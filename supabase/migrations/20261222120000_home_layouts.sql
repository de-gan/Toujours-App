-- Customizable Home: each member's own arrangement of the Home widgets.
--
-- 1. home_layouts: one row per person, their widgets in order as a JSON list
--    of { id, widget, size, hidden, config? }. Personal: only its owner can
--    read or change it (RLS), so one partner's layout never touches the
--    other's. No row means "the default layout"; an empty list means they
--    took everything off. A layout only names widgets: removing one never
--    touches the content it shows.
--    Which widgets exist is the app's registry, not the database's, so new
--    widgets need no migration; the app ignores names it doesn't know.
-- Saving is one statement: the caller's row, created or replaced. Security
-- invoker, so the policies above decide (always the caller's own row).
create function public.save_home_layout(p_widgets jsonb)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at timestamptz;
begin
  insert into public.home_layouts as l (user_id, widgets)
  values ((select auth.uid()), p_widgets)
  on conflict (user_id) do update set widgets = excluded.widgets
  returning l.updated_at into v_at;
  return v_at;
end;
$$;

revoke execute on function public.save_home_layout(jsonb) from public, anon;
grant execute on function public.save_home_layout(jsonb) to authenticated;

--    save_home_layout() writes it in one step.
-- 2. Realtime: a save reaches the same person's other devices.
-- 3. delete_my_account() also erases the layout (personal data).

-- 1. home_layouts ---------------------------------------------------------------
create function public.home_layout_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'array'
    and pg_catalog.jsonb_array_length(p) <= 40
    and coalesce((
      select bool_and(
        pg_catalog.jsonb_typeof(w) = 'object'
        and (w ->> 'id') ~ '^[A-Za-z0-9_-]{1,64}$'
        and (w ->> 'widget') ~ '^[a-z][a-z0-9-]{0,39}$'
        and (w ->> 'size') in ('small', 'medium', 'large')
        and pg_catalog.jsonb_typeof(w -> 'hidden') = 'boolean'
        and (not w ? 'config' or (pg_catalog.jsonb_typeof(w -> 'config') = 'object'
                                  and pg_catalog.octet_length((w -> 'config')::text) <= 2048))
        and (select count(*) from pg_catalog.jsonb_object_keys(w) k
             where k not in ('id', 'widget', 'size', 'hidden', 'config')) = 0
      )
      from pg_catalog.jsonb_array_elements(p) as w
    ), true)
    -- Each widget's id appears once.
    and (select count(distinct w ->> 'id') from pg_catalog.jsonb_array_elements(p) as w)
        = pg_catalog.jsonb_array_length(p);
$$;

create table public.home_layouts (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  widgets    jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint home_layouts_widgets_shape check (public.home_layout_valid(widgets))
);

comment on table public.home_layouts is
  'Each member''s own Home: their widgets in order. Personal (owner-only RLS); no row = the default layout.';

create trigger set_updated_at
before update on public.home_layouts
for each row execute function public.set_updated_at();

alter table public.home_layouts enable row level security;

create policy "Users can view their own Home layout" on public.home_layouts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can create their own Home layout" on public.home_layouts
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their own Home layout" on public.home_layouts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- "Restore default" removes the row.
create policy "Users can delete their own Home layout" on public.home_layouts
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.home_layouts from anon, authenticated;
grant select, insert, delete on public.home_layouts to authenticated;
grant update (widgets) on public.home_layouts to authenticated;

-- 2. Realtime -------------------------------------------------------------------
alter publication supabase_realtime add table public.home_layouts;

-- 3. delete_my_account ----------------------------------------------------------
-- As in 20261215120000_note_jars.sql, with the Home layout erased too.
create or replace function public.delete_my_account(p_delete_content boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid   uuid := (select auth.uid());
  v_space uuid;
  v_role  text;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;

  select m.space_id, m.role into v_space, v_role
  from public.space_memberships m
  where m.user_id = v_uid;

  if v_space is not null then
    -- Serialise with anything else changing this space's members.
    perform 1 from public.couple_spaces s where s.id = v_space for update;

    -- Personal data, always.
    delete from public.mood_checkins    where user_id = v_uid;
    delete from public.member_locations where user_id = v_uid;
    delete from public.letter_reads     where user_id = v_uid;
    delete from public.surprise_openings where user_id = v_uid;
    delete from public.game_progress    where user_id = v_uid;
    -- Unsent letters were never shared.
    delete from public.letters where author_id = v_uid and status = 'draft';

    if p_delete_content then
      -- Everything they made in the space. Their files in Storage are removed
      -- by the app, with their own session, before this runs.
      delete from public.board_items       where created_by = v_uid;
      delete from public.jar_notes         where author_id = v_uid;   -- translations cascade
      delete from public.memories          where created_by = v_uid;  -- album links, translations cascade
      delete from public.albums            where created_by = v_uid;
      delete from public.letters           where author_id = v_uid;   -- translations, reads cascade
      delete from public.surprises         where created_by = v_uid;  -- items, openings, games cascade
      delete from public.events            where created_by = v_uid;
      delete from public.bucket_list_items where created_by = v_uid;
      delete from public.home_updates      where created_by = v_uid;
      -- Their photos go too, with any element still showing them.
      delete from public.media_assets a
      where a.uploaded_by = v_uid
        and not exists (select 1 from public.memories m where m.media_asset_id = a.id);
      -- affirmations are kept: they are the space's words, not anyone's writing.
    end if;

    delete from public.space_memberships where user_id = v_uid;

    if not exists (select 1 from public.space_memberships m where m.space_id = v_space) then
      -- Nobody is left to see it: the space goes, with everything in it.
      delete from public.couple_spaces where id = v_space;
    elsif v_role = 'owner' then
      update public.space_memberships set role = 'owner' where space_id = v_space;
    end if;
  end if;

  delete from public.user_preferences where user_id = v_uid;
  delete from public.home_layouts     where user_id = v_uid;
  delete from public.profiles         where user_id = v_uid;

  -- The sign-in itself. The auth.users row stays as an anonymous tombstone,
  -- because content they leave behind still points to it.
  delete from auth.mfa_factors     where user_id = v_uid;
  delete from auth.one_time_tokens where user_id = v_uid;
  delete from auth.refresh_tokens  where user_id = v_uid::text;
  delete from auth.sessions        where user_id = v_uid;
  delete from auth.identities      where user_id = v_uid;
  update auth.users set
    email = v_uid::text || '@deleted.invalid',
    phone = null,
    encrypted_password = '',
    email_change = '',
    phone_change = '',
    confirmation_token = '',
    recovery_token = '',
    email_change_token_new = '',
    email_change_token_current = '',
    raw_user_meta_data = '{}'::jsonb,
    raw_app_meta_data = jsonb_build_object('deleted', true),
    banned_until = 'infinity',
    deleted_at = now(),
    updated_at = now()
  where id = v_uid;
end;
$function$;
