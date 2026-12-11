-- M-28 Settings: personal preferences, the space's shared settings, and
-- leaving Toujours (account deletion).
--
-- 1. user_preferences: display preferences (theme), checked notification
--    choices and a checked time zone. Still self-only (existing policies).
-- 2. profiles: display names have a length limit.
-- 3. couple_spaces: "together since" and the distance unit, shared by both
--    and changed only by the owner (existing "Owner can update space"
--    policy). Column grants stop anyone changing id, created_by, created_at.
-- 4. delete_my_account(p_delete_content): erases the caller's personal data,
--    signs them out everywhere, makes their sign-in unusable, removes them
--    from the space and hands ownership to the partner. Their shared content
--    stays (credited to "a former member") unless they ask for it to go too.
--    The partner's own content is never touched.

-- 1. user_preferences -----------------------------------------------------------
create or replace function public.only_boolean_values(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(pg_catalog.jsonb_typeof(e.value) = 'boolean'), true)
  from pg_catalog.jsonb_each(p) as e;
$$;

alter table public.user_preferences
  add column display_preferences jsonb not null default '{}'::jsonb;

alter table public.user_preferences
  add constraint user_preferences_display_shape check (
    jsonb_typeof(display_preferences) = 'object'
    and (not display_preferences ? 'theme' or display_preferences ->> 'theme' in ('system', 'light', 'dark'))
  ),
  add constraint user_preferences_notification_shape check (
    jsonb_typeof(notification_preferences) = 'object'
    and public.only_boolean_values(notification_preferences)
  );

-- The same check as events.timezone (M-27): a name Postgres knows.
create trigger check_timezone
before insert or update of timezone on public.user_preferences
for each row execute function public.check_event_timezone();

-- 2. profiles -------------------------------------------------------------------
alter table public.profiles
  add constraint profiles_display_name_length check (display_name is null or char_length(display_name) <= 60);

-- 3. couple_spaces --------------------------------------------------------------
alter table public.couple_spaces
  add column together_since date,
  add column distance_unit text not null default 'km';

alter table public.couple_spaces
  add constraint couple_spaces_name_length check (char_length(btrim(name)) between 1 and 60),
  add constraint couple_spaces_together_since_range check (together_since is null or together_since >= date '1900-01-01'),
  add constraint couple_spaces_distance_unit check (distance_unit in ('km', 'mi'));

revoke update on public.couple_spaces from anon, authenticated;
grant update (name, together_since, distance_unit) on public.couple_spaces to authenticated;

-- 4. delete_my_account ----------------------------------------------------------
-- Runs as the table owner because it must reach rows the caller cannot
-- (the partner's membership, auth.*). Every row it touches is the caller's
-- own, except the partner's membership role (partner -> owner).
create or replace function public.delete_my_account(p_delete_content boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
      delete from public.memories          where created_by = v_uid;  -- album links, translations cascade
      delete from public.albums            where created_by = v_uid;
      delete from public.letters           where author_id = v_uid;   -- translations, reads cascade
      delete from public.surprises         where created_by = v_uid;  -- items, openings, games cascade
      delete from public.events            where created_by = v_uid;
      delete from public.bucket_list_items where created_by = v_uid;
      delete from public.home_updates      where created_by = v_uid;
      delete from public.media_assets a
      where a.uploaded_by = v_uid
        and not exists (select 1 from public.memories m where m.media_asset_id = a.id);
      -- affirmations are kept: they are the space's weekly words, not anyone's writing.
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
$$;

revoke execute on function public.delete_my_account(boolean) from public, anon;
grant execute on function public.delete_my_account(boolean) to authenticated;
