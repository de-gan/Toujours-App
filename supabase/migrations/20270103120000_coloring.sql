-- The colouring book, which takes the Canvas's place in the app.
--
--   coloring_pages   photos turned into colouring pages (the drawing, not the photo)
--   coloring_works   a colouring under way or finished: which areas are filled
--
-- The built-in illustrations are in the app's code, like other drawn art; a
-- work names one by its id. Nothing here stores a finished picture: it is
-- drawn again from the page and what is filled.
--
-- Who may do what:
--   * A colouring is private to whoever started it until they share it. The
--     partner then sees it and colours it as an equal. Only its owner shares
--     it, stops sharing it or removes it.
--   * A photo page is visible to the partner only while its colouring is
--     shared. The photo itself is hidden media, visible to its uploader only,
--     and sharing the page doesn't change that.
--   * Works are written only through the functions below. They lock the row,
--     so two people colouring at once are joined and never overwrite each
--     other. `round` counts fresh starts: a fill sent before one is dropped.
--   * Live: `coloring:{space_id}` carries only which work changed, and only
--     for shared works.
--
-- The Canvas's tables (boards, board_items) stay as they are, so it can return.

-- 1. Photo pages ----------------------------------------------------------------

create table public.coloring_pages (
  id              uuid        primary key default gen_random_uuid(),
  space_id        uuid        not null references public.couple_spaces(id) on delete cascade,
  created_by      uuid        not null references auth.users(id),
  title           text        not null check (char_length(btrim(title)) between 1 and 60),
  preset          text        not null check (preset in ('simple', 'standard', 'detailed')),
  -- { w, h, palette: [hex], regions: [{ c, d, x, y, r }] }: src/features/coloring/geometry.ts
  geometry        jsonb       not null check (jsonb_typeof(geometry -> 'regions') = 'array' and octet_length(geometry::text) <= 400000),
  region_count    integer     not null check (region_count between 2 and 400),
  color_count     integer     not null check (color_count between 2 and 40),
  -- A small picture of it for the gallery (a data URL), so a list needn't load every drawing.
  thumb           text        not null check (thumb ~ '^data:image/(png|jpeg|webp);base64,' and octet_length(thumb) <= 80000),
  source_media_id uuid        references public.media_assets(id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint coloring_pages_regions_match check (jsonb_array_length(geometry -> 'regions') = region_count)
);

create index coloring_pages_space_idx  on public.coloring_pages (space_id);
create index coloring_pages_author_idx on public.coloring_pages (created_by, created_at desc);
create index coloring_pages_source_idx on public.coloring_pages (source_media_id);

-- 2. Colourings -----------------------------------------------------------------

create table public.coloring_works (
  id              uuid        primary key default gen_random_uuid(),
  space_id        uuid        not null references public.couple_spaces(id) on delete cascade,
  created_by      uuid        not null references auth.users(id),
  page_id         uuid        references public.coloring_pages(id) on delete cascade,
  illustration_id text        check (illustration_id ~ '^[a-z][a-z0-9-]{1,40}$'),
  shared          boolean     not null default false,
  region_count    integer     not null check (region_count between 2 and 400),
  -- The areas filled, by their place in the page, in order and without repeats.
  filled          integer[]   not null default '{}',
  round           integer     not null default 1,
  version         integer     not null default 1,
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint coloring_works_one_source check (num_nonnulls(page_id, illustration_id) = 1),
  constraint coloring_works_filled_fits check (cardinality(filled) <= region_count)
);

-- One colouring per photo page; of an illustration, one of your own and one for the two of you.
create unique index coloring_works_page_key   on public.coloring_works (page_id) where page_id is not null;
create unique index coloring_works_own_key    on public.coloring_works (created_by, illustration_id) where illustration_id is not null and not shared;
create unique index coloring_works_shared_key on public.coloring_works (space_id, illustration_id) where illustration_id is not null and shared;
create index coloring_works_space_idx on public.coloring_works (space_id, updated_at desc);

-- 3. Row level security ---------------------------------------------------------

alter table public.coloring_pages enable row level security;
alter table public.coloring_works enable row level security;

revoke all on public.coloring_pages, public.coloring_works from anon, authenticated;
grant select, delete on public.coloring_pages to authenticated;
grant insert (space_id, created_by, title, preset, geometry, region_count, color_count, thumb, source_media_id)
  on public.coloring_pages to authenticated;
grant update (title) on public.coloring_pages to authenticated;
grant select on public.coloring_works to authenticated;

create policy "Members see their own colourings and shared ones"
  on public.coloring_works for select to authenticated
  using (public.is_space_member(space_id) and (created_by = (select auth.uid()) or shared));

create policy "Members see their own photo pages and shared ones"
  on public.coloring_pages for select to authenticated
  using (
    public.is_space_member(space_id)
    and (
      created_by = (select auth.uid())
      or exists (select 1 from public.coloring_works w where w.page_id = coloring_pages.id and w.shared)
    )
  );

create policy "Members make photo pages of their own"
  on public.coloring_pages for insert to authenticated
  with check (
    public.is_space_member(space_id)
    and created_by = (select auth.uid())
    and (
      source_media_id is null
      or exists (
        select 1 from public.media_assets m
        where m.id = source_media_id and m.space_id = coloring_pages.space_id and m.uploaded_by = (select auth.uid())
      )
    )
  );

create policy "Authors rename their photo pages"
  on public.coloring_pages for update to authenticated
  using (public.is_space_member(space_id) and created_by = (select auth.uid()))
  with check (public.is_space_member(space_id) and created_by = (select auth.uid()));

create policy "Authors delete their photo pages"
  on public.coloring_pages for delete to authenticated
  using (public.is_space_member(space_id) and created_by = (select auth.uid()));

-- 4. Functions --------------------------------------------------------------------

-- What the app reads back after a change.
create function public.coloring_state(p_work public.coloring_works)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_work.id, 'filled', to_jsonb(p_work.filled), 'round', p_work.round, 'version', p_work.version,
    'shared', p_work.shared, 'completedAt', p_work.completed_at
  );
$$;

-- Locks a colouring the caller may touch: their own, or a shared one in their space.
create function public.coloring_lock(p_work uuid, p_owner_only boolean)
returns public.coloring_works
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.coloring_works;
begin
  select * into v from public.coloring_works w
  where w.id = p_work
    and w.space_id = public.my_space_id()
    and (w.created_by = (select auth.uid()) or (w.shared and not p_owner_only))
  for update;
  if v.id is null then
    raise exception 'coloring:not_found';
  end if;
  return v;
end;
$$;

-- Starts a colouring, or gives back the one already started.
create function public.coloring_start(p_illustration text, p_page uuid, p_regions integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_space   uuid := public.my_space_id();
  v_regions integer := p_regions;
  v_id      uuid;
begin
  if v_space is null then raise exception 'coloring:not_found'; end if;
  if num_nonnulls(p_illustration, p_page) <> 1 then raise exception 'coloring:invalid'; end if;

  if p_page is not null then
    select p.region_count into v_regions from public.coloring_pages p
    where p.id = p_page and p.space_id = v_space and p.created_by = v_uid;
    if v_regions is null then raise exception 'coloring:not_found'; end if;
  end if;

  insert into public.coloring_works (space_id, created_by, page_id, illustration_id, region_count)
  values (v_space, v_uid, p_page, p_illustration, v_regions)
  on conflict do nothing
  returning id into v_id;

  if v_id is null then
    select w.id into v_id from public.coloring_works w
    where w.created_by = v_uid
      and ((p_page is not null and w.page_id = p_page) or (p_illustration is not null and w.illustration_id = p_illustration and not w.shared));
  end if;
  return v_id;
end;
$$;

-- Fills and clears areas. Areas join what is already filled, whoever filled it.
create function public.coloring_fill(p_work uuid, p_round integer, p_add integer[], p_remove integer[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v      public.coloring_works;
  v_next integer[];
begin
  if coalesce(cardinality(p_add), 0) > 400 or coalesce(cardinality(p_remove), 0) > 400 then
    raise exception 'coloring:invalid';
  end if;
  v := public.coloring_lock(p_work, false);
  -- Sent before a fresh start, or after the picture was finished: nothing to add.
  if v.round is distinct from p_round or v.completed_at is not null then
    return public.coloring_state(v);
  end if;

  select coalesce(array_agg(distinct r order by r), '{}') into v_next
  from unnest(v.filled || coalesce(p_add, '{}')) as r
  where r between 0 and v.region_count - 1
    and r <> all (coalesce(p_remove, '{}'));

  if v_next is distinct from v.filled then
    update public.coloring_works w
    set filled = v_next,
        version = w.version + 1,
        updated_at = now(),
        completed_at = case when cardinality(v_next) = w.region_count then now() end
    where w.id = v.id
    returning * into v;
  end if;
  return public.coloring_state(v);
end;
$$;

-- A fresh start. On a shared colouring either of the two may, as with everything they colour.
create function public.coloring_reset(p_work uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.coloring_works;
begin
  v := public.coloring_lock(p_work, false);
  update public.coloring_works w
  set filled = '{}', round = w.round + 1, version = w.version + 1, completed_at = null, updated_at = now()
  where w.id = v.id
  returning * into v;
  return public.coloring_state(v);
end;
$$;

create function public.coloring_share(p_work uuid, p_shared boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.coloring_works;
begin
  if p_shared is null then raise exception 'coloring:invalid'; end if;
  v := public.coloring_lock(p_work, true);
  if v.shared is distinct from p_shared then
    begin
      update public.coloring_works w
      set shared = p_shared, version = w.version + 1, updated_at = now()
      where w.id = v.id
      returning * into v;
    exception when unique_violation then
      -- The two of you already share this illustration (or you have one of your own again).
      raise exception 'coloring:exists';
    end;
  end if;
  return public.coloring_state(v);
end;
$$;

-- Removes a colouring of an illustration. (A photo page is deleted itself; its colouring goes with it.)
create function public.coloring_remove(p_work uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.coloring_works;
begin
  v := public.coloring_lock(p_work, true);
  if v.page_id is not null then raise exception 'coloring:invalid'; end if;
  delete from public.coloring_works w where w.id = v.id;
end;
$$;

revoke execute on function
  public.coloring_state(public.coloring_works), public.coloring_lock(uuid, boolean),
  public.coloring_start(text, uuid, integer), public.coloring_fill(uuid, integer, integer[], integer[]),
  public.coloring_reset(uuid), public.coloring_share(uuid, boolean), public.coloring_remove(uuid)
from public, anon, authenticated;
grant execute on function
  public.coloring_start(text, uuid, integer), public.coloring_fill(uuid, integer, integer[], integer[]),
  public.coloring_reset(uuid), public.coloring_share(uuid, boolean), public.coloring_remove(uuid)
to authenticated;

-- 5. Live updates -----------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.realtime_topic_space(p_topic text)
 RETURNS uuid
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when p_topic ~ '^(board|jar|together|world|coloring):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substring(p_topic from position(':' in p_topic) + 1)::uuid
  end;
$function$;

-- Which work changed and to which version, never what is in it. Private works say nothing.
create function public.announce_coloring_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.coloring_works := coalesce(new, old);
begin
  if coalesce(new.shared, false) or coalesce(old.shared, false) then
    perform realtime.send(jsonb_build_object('work', v.id, 'version', v.version), 'changed', 'coloring:' || v.space_id::text, true);
  end if;
  return null;
end;
$$;

revoke execute on function public.announce_coloring_change() from public, anon, authenticated;

create trigger coloring_works_announce
  after insert or update or delete on public.coloring_works
  for each row execute function public.announce_coloring_change();

-- 6. Leaving: private colourings always go; shared ones with "delete what I made" --

CREATE OR REPLACE FUNCTION public.delete_my_account(p_delete_content boolean DEFAULT false)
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
    -- Nor was a colouring kept private. A photo page goes with its colouring.
    delete from public.coloring_pages p
    where p.created_by = v_uid
      and not exists (select 1 from public.coloring_works w where w.page_id = p.id and w.shared);
    delete from public.coloring_works where created_by = v_uid and not shared;

    if p_delete_content then
      -- Everything they made in the space. Their files in Storage are removed
      -- by the app, with their own session, before this runs.
      delete from public.board_items       where created_by = v_uid;
      delete from public.coloring_pages    where created_by = v_uid;  -- their colourings cascade
      delete from public.coloring_works    where created_by = v_uid;
      delete from public.jar_notes         where author_id = v_uid;   -- translations cascade
      delete from public.memories          where created_by = v_uid;  -- album links, translations cascade
      delete from public.albums            where created_by = v_uid;
      delete from public.letters           where author_id = v_uid;   -- translations, reads cascade
      delete from public.surprises         where created_by = v_uid;  -- items, openings, games cascade
      delete from public.events            where created_by = v_uid;
      delete from public.bucket_list_items where created_by = v_uid;
      delete from public.home_updates      where created_by = v_uid;
      -- Their words on the shared stars (the world and its stars stay).
      update public.world_stars set message = null, message_by = null where message_by = v_uid;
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
