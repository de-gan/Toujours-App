-- M-26: Surprise experiences and presents (Christmas first).
--
-- Reuses the existing surprise tables. An *experience* (Christmas 2026) is a
-- top-level `surprises` row; each *present* under its tree is a `surprises`
-- row whose parent_id is the experience; what a present holds is its
-- `surprise_items` (notes, letters, photos, videos), in order.
--
-- Decisions taken 2026-12-11: the scene is drawn in code; questions and
-- games come later; present text is shown as the owner wrote it.
--
-- Only the space owner writes (existing policies). The partner reads a
-- present, its items and its media only while the present AND its
-- experience are published and unlocked. A locked present shows only its
-- wrapping, label and unlock time (list_wrapped_presents), never its title
-- or contents. All surprise tables held 0 rows when this was written.

-- 1. Presents --------------------------------------------------------------------

alter table public.surprises
  add column parent_id uuid references public.surprises(id) on delete cascade,
  add column label     text,
  add column wrapping  text,
  add column position  integer not null default 0;

alter table public.surprises
  add constraint surprises_title_length       check (char_length(title) between 1 and 200),
  add constraint surprises_description_length check (description is null or char_length(description) <= 2000),
  add constraint surprises_label_length       check (label is null or char_length(label) between 1 and 40),
  -- The allowed wrappings live in the app (per theme), so a new one needs no migration.
  add constraint surprises_wrapping_format    check (wrapping is null or wrapping ~ '^[a-z][a-z0-9_]{0,39}$'),
  add constraint surprises_position_range     check (position between 0 and 999),
  add constraint surprises_not_own_parent     check (parent_id is distinct from id);

alter table public.surprise_items
  add constraint surprise_items_content_length check (content is null or char_length(content) <= 20000),
  add constraint surprise_items_position_range check (position between 0 and 999);

create index surprises_parent_position_idx on public.surprises (parent_id, position) where parent_id is not null;

-- A present belongs to an experience of the same space and kind, one level
-- deep, and never moves to another experience.
create or replace function public.check_surprise_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent public.surprises%rowtype;
begin
  if tg_op = 'UPDATE' and new.parent_id is distinct from old.parent_id then
    raise exception 'A present cannot move to another experience'
      using errcode = 'check_violation';
  end if;
  if new.parent_id is not null and tg_op = 'INSERT' then
    select * into v_parent from public.surprises where id = new.parent_id;
    if not found
       or v_parent.space_id <> new.space_id
       or v_parent.parent_id is not null
       or v_parent.surprise_type <> new.surprise_type then
      raise exception 'Invalid experience for this present'
        using errcode = 'foreign_key_violation';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.check_surprise_parent() from public, anon, authenticated;

create trigger check_parent before insert or update on public.surprises
  for each row execute function public.check_surprise_parent();

-- 2. One rule for "may the partner see this surprise now" ----------------------
-- True when the caller is a member of its space, it is published and
-- unlocked, and so is its experience (for a present). Used by every read
-- policy below and by is_media_revealed(), so the rule lives in one place.

create or replace function public.surprise_is_open(p_surprise_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.surprises s
    left join public.surprises p on p.id = s.parent_id
    where s.id = p_surprise_id
      and public.is_space_member(s.space_id)
      and s.status in ('scheduled', 'published')
      and s.publish_at <= now()
      and (s.reveal_at is null or s.reveal_at <= now())
      and (s.parent_id is null
           or (p.status in ('scheduled', 'published')
               and p.publish_at <= now()
               and (p.reveal_at is null or p.reveal_at <= now())))
  );
$$;
revoke execute on function public.surprise_is_open(uuid) from public, anon;
grant  execute on function public.surprise_is_open(uuid) to authenticated;

drop policy "Members can view published surprises" on public.surprises;
create policy "Members can view open surprises" on public.surprises
  for select to authenticated
  using (public.is_space_member(space_id)
         and (public.is_space_owner(space_id) or public.surprise_is_open(id)));

drop policy "Members can view surprise translations" on public.surprise_translations;
create policy "Members can view open surprise translations" on public.surprise_translations
  for select to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = surprise_translations.surprise_id
                   and public.is_space_member(s.space_id)
                   and (public.is_space_owner(s.space_id) or public.surprise_is_open(s.id))));

drop policy "Members can view revealed surprise items" on public.surprise_items;
create policy "Members can view revealed surprise items" on public.surprise_items
  for select to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = surprise_items.surprise_id
                   and public.is_space_member(s.space_id)
                   and (public.is_space_owner(s.space_id)
                        or (public.surprise_is_open(s.id)
                            and surprise_items.status = 'published'
                            and (surprise_items.reveal_at is null or surprise_items.reveal_at <= now())))));

drop policy "Members can view revealed surprise translations" on public.surprise_item_translations;
create policy "Members can view revealed surprise translations" on public.surprise_item_translations
  for select to authenticated
  using (exists (select 1 from public.surprise_items i
                 join public.surprises s on s.id = i.surprise_id
                 where i.id = surprise_item_translations.surprise_item_id
                   and public.is_space_member(s.space_id)
                   and (public.is_space_owner(s.space_id)
                        or (public.surprise_is_open(s.id)
                            and i.status = 'published'
                            and (i.reveal_at is null or i.reveal_at <= now())))));

drop policy "Members can view published games" on public.games;
create policy "Members can view published games" on public.games
  for select to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = games.surprise_id
                   and public.is_space_member(s.space_id)
                   and (public.is_space_owner(s.space_id)
                        or (public.surprise_is_open(s.id) and games.status = 'published'))));

drop policy "Members can view unlocked clues" on public.game_clues;
create policy "Members can view unlocked clues" on public.game_clues
  for select to authenticated
  using (exists (select 1 from public.games g
                 join public.surprises s on s.id = g.surprise_id
                 where g.id = game_clues.game_id
                   and public.is_space_member(s.space_id)
                   and (public.is_space_owner(s.space_id)
                        or (public.surprise_is_open(s.id)
                            and g.status = 'published'
                            and (game_clues.unlock_at is null or game_clues.unlock_at <= now())))));

-- Media follows its surprise: same rule, including the experience.
create or replace function public.is_media_revealed(p_media_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    -- revealed surprise cover
    exists (
      select 1 from public.surprises s
      where s.cover_media_id = p_media_id
        and public.surprise_is_open(s.id)
    )
    -- revealed surprise item
    or exists (
      select 1
      from public.surprise_items i
      where i.media_asset_id = p_media_id
        and public.surprise_is_open(i.surprise_id)
        and i.status = 'published'
        and (i.reveal_at is null or i.reveal_at <= now())
    )
    -- live home update
    or exists (
      select 1 from public.home_updates h
      where h.media_asset_id = p_media_id
        and h.status in ('scheduled', 'published')
        and h.publish_at <= now()
        and (h.expires_at is null or h.expires_at > now())
    )
    -- visible event cover
    or exists (
      select 1 from public.events e
      where e.cover_media_id = p_media_id
        and (
             e.created_by = (select auth.uid())
          or (e.status in ('scheduled', 'published') and e.publish_at <= now())
        )
    );
$$;

-- 3. Wrapped presents --------------------------------------------------------------
-- The partner may see that a locked present is waiting (its wrapping, tag
-- and unlock time) once it has appeared under an open experience's tree,
-- never its title or what is inside.

create or replace function public.list_wrapped_presents()
returns table (
  id         uuid,
  parent_id  uuid,
  label      text,
  wrapping   text,
  "position" integer,
  reveal_at  timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.parent_id, s.label, s.wrapping, s.position, s.reveal_at
  from public.surprises s
  where s.parent_id is not null
    and public.is_space_member(s.space_id)
    and public.surprise_is_open(s.parent_id)
    and s.status in ('scheduled', 'published')
    and s.publish_at <= now()
    and s.reveal_at > now();
$$;
revoke execute on function public.list_wrapped_presents() from public, anon;
grant  execute on function public.list_wrapped_presents() to authenticated;

-- 4. Openings ------------------------------------------------------------------------
-- When each person first opened a present ("Opened on 25 December").

create table public.surprise_openings (
  surprise_id uuid        not null references public.surprises(id) on delete cascade,
  user_id     uuid        not null references auth.users(id) on delete cascade,
  opened_at   timestamptz not null default now(),
  primary key (surprise_id, user_id)
);
create index surprise_openings_user_idx on public.surprise_openings (user_id);

alter table public.surprise_openings enable row level security;

create policy "Members can view openings" on public.surprise_openings
  for select to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = surprise_openings.surprise_id and public.is_space_member(s.space_id)));

-- You can record only your own opening, of a present you are allowed to open.
create policy "Members can record their own openings" on public.surprise_openings
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.surprise_is_open(surprise_id));

revoke all on public.surprise_openings from anon;
revoke update, delete, truncate, references, trigger on public.surprise_openings from authenticated;
grant select, insert on public.surprise_openings to authenticated;
