-- P2-4 · Memories: the shared bulletin board
--
-- Decisions (2026-12-12, docs/phase-2/architecture.md):
--   * The board replaces the gallery and albums as the Memories page (D-3).
--     `memories`, `albums` and `memory_albums` are NOT dropped here: their
--     rows stay until a separate, confirmed clean-up migration.
--   * Both members have full control of the board (D-4): either may add,
--     edit, arrange or delete any element.
--   * One board per space. Every element is one row; its kind decides what
--     `content` holds (text, note style, shape, sticker, pen strokes, frame).
--   * Photos are ordinary `media_assets` (source "board") in the existing
--     relationship-media bucket. Drawings are vector strokes in `content`,
--     not files.
--   * Live collaboration: row changes over postgres_changes (RLS applies);
--     drags in progress and presence over a private Realtime channel
--     `board:{space_id}`, which only members of that space may join.

-- 1. boards ---------------------------------------------------------------------

create table public.boards (
  id          uuid        primary key default gen_random_uuid(),
  space_id    uuid        not null unique references public.couple_spaces(id) on delete cascade,
  background  text        not null default 'cork',
  created_by  uuid        not null references auth.users(id),
  updated_by  uuid        references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint boards_background check (background in ('cork', 'cream', 'linen', 'dotted', 'kraft', 'wine'))
);

-- 2. board_items ------------------------------------------------------------------
-- Geometry is in board units (the board is 3200 × 2200). (x, y) is the
-- top-left corner before rotation; rotation is in degrees about the centre.
-- `z` orders the layers: fractional, so an element can move between two
-- others without renumbering the rest.

create table public.board_items (
  id              uuid             primary key default gen_random_uuid(),
  board_id        uuid             not null references public.boards(id) on delete cascade,
  space_id        uuid             not null references public.couple_spaces(id) on delete cascade,
  kind            text             not null,
  media_asset_id  uuid             references public.media_assets(id) on delete cascade,
  x               real             not null,
  y               real             not null,
  width           real             not null,
  height          real             not null,
  rotation        real             not null default 0,
  z               double precision not null default 0,
  content         jsonb            not null default '{}'::jsonb,
  created_by      uuid             not null references auth.users(id),
  updated_by      uuid             references auth.users(id),
  created_at      timestamptz      not null default now(),
  updated_at      timestamptz      not null default now(),
  constraint board_items_kind check (kind in ('photo', 'text', 'note', 'shape', 'sticker', 'drawing')),
  constraint board_items_photo_media check ((kind = 'photo') = (media_asset_id is not null)),
  -- NaN and infinities fail these comparisons too.
  constraint board_items_position check (x between -2000 and 5200 and y between -2000 and 4200),
  constraint board_items_size check (width between 4 and 8000 and height between 4 and 8000),
  constraint board_items_rotation check (rotation between -360 and 360),
  constraint board_items_z check (z between -1e12 and 1e12),
  constraint board_items_content check (
        jsonb_typeof(content) = 'object'
    and pg_column_size(content) <= 65536
    and (content->'text' is null or (jsonb_typeof(content->'text') = 'string' and char_length(content->>'text') <= 2000))
    and (content->'caption' is null or (jsonb_typeof(content->'caption') = 'string' and char_length(content->>'caption') <= 200))
    and (content->'color' is null or (content->>'color') ~ '^#[0-9a-f]{6}$')
    and (content->'points' is null or (jsonb_typeof(content->'points') = 'array' and jsonb_array_length(content->'points') <= 8000))
  )
);

create index board_items_board_z_idx on public.board_items (board_id, z);
create index board_items_space_idx on public.board_items (space_id);
create index board_items_media_idx on public.board_items (media_asset_id) where media_asset_id is not null;
create index board_items_created_by_idx on public.board_items (created_by);
create index board_items_updated_by_idx on public.board_items (updated_by);
create index boards_created_by_idx on public.boards (created_by);
create index boards_updated_by_idx on public.boards (updated_by);

-- 3. Integrity --------------------------------------------------------------------

-- Who changed a row last, from the session (not from the request).
create or replace function public.stamp_board_editor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    new.updated_by := (select auth.uid());
  end if;
  return new;
end;
$$;
revoke execute on function public.stamp_board_editor() from public, anon, authenticated;

-- An element belongs to its board's space, and a photo to shared media of
-- that same space (never hidden surprise media).
create or replace function public.check_board_item_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.boards b where b.id = new.board_id and b.space_id = new.space_id) then
    raise exception 'Board element and board are in different spaces' using errcode = 'foreign_key_violation';
  end if;
  if new.media_asset_id is not null
     and not exists (
       select 1 from public.media_assets m
       where m.id = new.media_asset_id
         and m.space_id = new.space_id
         and m.visibility = 'shared'
         and m.media_type in ('photo', 'drawing')
     ) then
    raise exception 'Media % cannot be pinned to this board', new.media_asset_id using errcode = 'foreign_key_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_board_item_refs() from public, anon, authenticated;

create trigger set_updated_at before update on public.boards
  for each row execute function public.set_updated_at();
create trigger stamp_editor before insert or update on public.boards
  for each row execute function public.stamp_board_editor();
create trigger lock_ownership before update on public.boards
  for each row execute function public.lock_ownership_columns('space_id', 'created_by', 'created_at');

create trigger set_updated_at before update on public.board_items
  for each row execute function public.set_updated_at();
create trigger stamp_editor before insert or update on public.board_items
  for each row execute function public.stamp_board_editor();
create trigger lock_ownership before update on public.board_items
  for each row execute function public.lock_ownership_columns('board_id', 'space_id', 'kind', 'created_by', 'created_at');
create trigger check_refs before insert or update of board_id, space_id, media_asset_id on public.board_items
  for each row execute function public.check_board_item_refs();

-- 4. RLS ------------------------------------------------------------------------------

alter table public.boards enable row level security;
alter table public.board_items enable row level security;

revoke all on public.boards, public.board_items from anon, authenticated;
grant select, insert, update on public.boards to authenticated;
grant select, insert, update, delete on public.board_items to authenticated;

create policy "Members can view their board" on public.boards
  for select to authenticated
  using (public.is_space_member(space_id));

create policy "Members can create their board" on public.boards
  for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = (select auth.uid()));

create policy "Members can update their board" on public.boards
  for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

create policy "Members can view board elements" on public.board_items
  for select to authenticated
  using (public.is_space_member(space_id));

create policy "Members can add board elements" on public.board_items
  for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = (select auth.uid()));

create policy "Members can edit board elements" on public.board_items
  for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

create policy "Members can delete board elements" on public.board_items
  for delete to authenticated
  using (public.is_space_member(space_id));

-- 5. Realtime --------------------------------------------------------------------------

alter publication supabase_realtime add table public.boards, public.board_items;

-- The space a private channel topic belongs to: "board:{uuid}" → uuid, else null.
create or replace function public.realtime_topic_space(p_topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_topic ~ '^board:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substring(p_topic from 7)::uuid
  end;
$$;
revoke execute on function public.realtime_topic_space(text) from public, anon;
grant execute on function public.realtime_topic_space(text) to authenticated;

create policy "Members can receive their board channel" on realtime.messages
  for select to authenticated
  using (
        realtime.messages.extension in ('broadcast', 'presence')
    and public.is_space_member(public.realtime_topic_space(realtime.topic()))
  );

create policy "Members can send on their board channel" on realtime.messages
  for insert to authenticated
  with check (
        realtime.messages.extension in ('broadcast', 'presence')
    and public.is_space_member(public.realtime_topic_space(realtime.topic()))
  );

-- 6. The board for each existing space --------------------------------------------------

insert into public.boards (space_id, created_by)
select s.id, s.created_by from public.couple_spaces s
on conflict (space_id) do nothing;

-- 7. Leaving with one's content also removes one's board elements -------------------------
-- Same function as in 20261213120000_settings.sql, plus board_items.

create or replace function public.delete_my_account(p_delete_content boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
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
