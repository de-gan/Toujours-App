-- Our Little World, Phase 3: the constellation.
--
-- Phase 1 already keeps stars, constellations and lines, and saves the
-- whole sky in one call against worlds.sky_version. This adds what the
-- constellation view needs on top:
--
--   * Stars: a category and an optional photo (special stars), two more
--     special styles (bloom, aurora), and edits that refuse stale writes
--     (world_edit_star, world_set_star_image: expected updated_at).
--   * Constellations: a line colour (hue), and their own edit
--     (world_edit_constellation), which moves sky_version so a whole-sky
--     save made from an older sky is refused rather than undoing it.
--   * Milestone stars, configured as achievement rewards: first sprout,
--     the first bigger garden, the first weekly challenge, the first rare
--     find, the first new place, patterns in the sky, sky-watching. Their
--     counters (rare_finds, locations, celestials) are kept by triggers, so
--     no action has to remember them.
--   * The celestial visitor: on some days something crosses the sky (a
--     comet, a meteor shower, a lost star). Like the meadow discovery it is
--     decided by a hash of the space and the day, found once per world per
--     day (claim key daily:{day}:celestial), and nothing is stored until then.
--
-- world_personalize_star is replaced by world_edit_star. world_snapshot()
-- is extended again (the previous one is kept as world_snapshot_meadow).

-- ================================================================ Columns

alter table public.world_stars drop constraint world_stars_source_check;
alter table public.world_stars add constraint world_stars_source_check
  check (source in ('origin', 'achievement', 'challenge', 'celestial'));

alter table public.world_stars drop constraint world_stars_style_check;
alter table public.world_stars add constraint world_stars_style_check
  check (style in ('ordinary', 'binary', 'nova', 'comet', 'crowned', 'moon', 'bloom', 'aurora'));
-- Ordinary stars look ordinary; special ones never do.
alter table public.world_stars add constraint world_stars_style_special
  check ((style = 'ordinary') = (not special));

alter table public.world_stars
  add column category text check (category in ('milestone', 'memory', 'adventure', 'home', 'promise', 'celebration')),
  add column image_media_id uuid references public.media_assets (id) on delete set null;
alter table public.world_stars add constraint world_stars_special_details
  check (special or (category is null and image_media_id is null));
create index world_stars_image_idx on public.world_stars (image_media_id) where image_media_id is not null;

-- A star's photo belongs to the same space (the same check as every other media reference).
create function public.world_stars_check_media()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.image_media_id is distinct from old.image_media_id then
    perform public.assert_media_in_space(new.image_media_id, new.space_id);
  end if;
  return new;
end;
$$;
revoke execute on function public.world_stars_check_media() from public, anon, authenticated;
create trigger world_stars_media_space
  before insert or update of image_media_id on public.world_stars
  for each row execute function public.world_stars_check_media();

alter table public.world_constellations
  add column hue text not null default 'gold' check (hue in ('gold', 'silver', 'rose', 'dawn', 'sea'));

alter table public.world_collection drop constraint world_collection_kind_check;
alter table public.world_collection add constraint world_collection_kind_check
  check (kind in ('species', 'decor', 'discovery', 'celestial'));

alter table public.world_events drop constraint world_events_kind_check;
alter table public.world_events add constraint world_events_kind_check check (kind in (
  'world_created', 'planted', 'watered', 'bloomed', 'flourished', 'moved', 'removed', 'dew_collected',
  'purchased', 'arranged', 'level_up', 'achievement', 'star_earned', 'star_updated', 'sky_saved',
  'challenge_completed', 'discovered', 'celestial_found', 'constellation_updated'));

-- Rewards may give the new styles; counters for the new milestones.
create or replace function public.world_reward_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when pg_catalog.jsonb_typeof(p) <> 'object' then false
    else (select count(*) from pg_catalog.jsonb_object_keys(p) k where k not in ('xp', 'dew', 'star')) = 0
      and case when not p ? 'xp' then true
               when pg_catalog.jsonb_typeof(p -> 'xp') <> 'number' then false
               else (p ->> 'xp')::numeric between 0 and 100000 end
      and case when not p ? 'dew' then true
               when pg_catalog.jsonb_typeof(p -> 'dew') <> 'number' then false
               else (p ->> 'dew')::numeric between 0 and 100000 end
      and case when not p ? 'star' then true
               when pg_catalog.jsonb_typeof(p -> 'star') <> 'object' then false
               else pg_catalog.jsonb_typeof(p -> 'star' -> 'special') = 'boolean'
                and (p -> 'star' ->> 'style') in ('ordinary', 'binary', 'nova', 'comet', 'crowned', 'moon', 'bloom', 'aurora')
                and ((p -> 'star' ->> 'style') = 'ordinary') = not (p -> 'star' ->> 'special')::boolean end
  end;
$$;

create or replace function public.world_counter_valid(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p in ('plants_planted', 'waterings', 'plants_matured', 'species_grown', 'dew_collected',
               'decorations_placed', 'level', 'challenges_completed', 'daily_activities',
               'discoveries', 'grove_discoveries', 'constellations',
               'rare_finds', 'locations', 'celestials');
$$;

-- ================================================================ Catalog

create table public.world_celestials (
  id     text     primary key check (public.world_id_valid(id)),
  rarity text     not null check (rarity in ('common', 'uncommon', 'rare', 'legendary')),
  reward jsonb    not null default '{}' check (public.world_reward_valid(reward) and not reward ? 'star'),
  -- A lost star stays: it becomes one of your stars.
  star   jsonb    check (star is null or public.world_reward_valid(jsonb_build_object('star', star))),
  weight smallint not null check (weight between 0 and 1000),
  sort   smallint not null
);
alter table public.world_celestials enable row level security;
revoke all on public.world_celestials from anon, authenticated;
grant select on public.world_celestials to authenticated;
create policy "Members can read the world catalog" on public.world_celestials for select to authenticated using (true);

-- On how many days something crosses the sky.
insert into public.world_settings (key, value, description) values
  ('celestial', '{"chance": 0.45}', 'Share of days on which a celestial visitor crosses the sky (0 to 1).');

-- ================================================================= Engine

-- Today's celestial visitor, if any: whether one comes, which one (weighted,
-- Efraimidis–Spirakis), and where it crosses, all from the space and the day.
create function public.world_today_celestial(p_space uuid)
returns table (id text, x integer, y integer, reward jsonb, star jsonb)
language sql
stable
set search_path = ''
as $$
  with t as (select p_space::text || ':' || public.space_today(p_space)::text as k)
  select c.id,
         (1500 + floor(public.world_hash_unit(t.k || ':celestial-x') * 7000))::int,
         (1500 + floor(public.world_hash_unit(t.k || ':celestial-y') * 7000))::int,
         c.reward, c.star
  from public.world_celestials c
  cross join t
  where c.weight > 0
    and public.world_hash_unit(t.k || ':celestial')
        < coalesce((public.world_setting('celestial') ->> 'chance')::double precision, 0)
  order by -ln(public.world_hash_unit(t.k || ':' || c.id)) / c.weight, c.id
  limit 1;
$$;

-- How many places are open; moves the counter only when that changes.
create function public.world_sync_locations(p_space uuid, p_actor uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_open bigint;
begin
  select count(*) into v_open from public.world_locations l where public.world_requirement_met(p_space, l.requirement);
  if v_open is distinct from (select c.value from public.world_counters c where c.space_id = p_space and c.counter = 'locations') then
    perform public.world_bump(p_space, p_actor, 'locations', v_open, true);
  end if;
end;
$$;

-- A new rare thing in the collection: a rare flower grown, a rare find.
create function public.world_on_collect()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.kind = 'species' and exists (select 1 from public.world_species s where s.id = new.item_id and s.rarity in ('rare', 'legendary')))
     or (new.kind = 'discovery' and exists (select 1 from public.world_discoveries d where d.id = new.item_id and d.rarity in ('rare', 'legendary')))
     or (new.kind = 'celestial' and exists (select 1 from public.world_celestials c where c.id = new.item_id and c.rarity in ('rare', 'legendary'))) then
    perform public.world_bump(new.space_id, new.first_by, 'rare_finds', 1, false);
  end if;
  return null;
end;
$$;
create trigger world_collection_rare after insert on public.world_collection
  for each row execute function public.world_on_collect();

-- Places open with a level and with achievements. (Two functions: PL/pgSQL
-- resolves every NEW.<column> it is given, and the tables differ.)
create function public.world_on_level()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.world_sync_locations(new.space_id, null);
  return null;
end;
$$;
create function public.world_on_unlock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.world_sync_locations(new.space_id, new.unlocked_by);
  return null;
end;
$$;
create trigger world_level_locations after update of level on public.worlds
  for each row when (new.level is distinct from old.level) execute function public.world_on_level();
create trigger world_unlock_locations after insert on public.world_achievement_unlocks
  for each row execute function public.world_on_unlock();

-- The previous snapshot, with the stars' new details, constellation colours
-- and today's celestial visitor.
alter function public.world_snapshot(uuid) rename to world_snapshot_meadow;

create function public.world_snapshot(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claim text := 'daily:' || public.space_today(p_space) || ':celestial';
  v_found record;
  c       record;
begin
  select * into c from public.world_today_celestial(p_space);
  select l.actor_id, l.created_at into v_found
  from public.world_ledger l where l.space_id = p_space and l.claim_key = v_claim;

  return pg_catalog.jsonb_set(
    public.world_snapshot_meadow(p_space) || jsonb_build_object(
      'stars', coalesce((
        select jsonb_agg(jsonb_build_object('id', s.id, 'source', s.source, 'source_id', s.source_id,
          'special', s.special, 'style', s.style, 'category', s.category, 'image_media_id', s.image_media_id,
          'title', s.title, 'description', s.description,
          'star_date', s.star_date, 'message', s.message, 'message_by', s.message_by,
          'x', s.x, 'y', s.y, 'constellation_id', s.constellation_id,
          'earned_at', s.earned_at, 'updated_by', s.updated_by, 'updated_at', s.updated_at) order by s.earned_at, s.id)
        from public.world_stars s where s.space_id = p_space), '[]'::jsonb),
      'constellations', coalesce((
        select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'description', k.description,
          'dated', k.dated, 'hue', k.hue, 'created_by', k.created_by, 'created_at', k.created_at, 'updated_at', k.updated_at)
          order by k.created_at, k.id)
        from public.world_constellations k where k.space_id = p_space), '[]'::jsonb)),
    '{today,celestial}',
    case when c.id is null then 'null'::jsonb else jsonb_build_object(
      'id', c.id, 'x', c.x, 'y', c.y,
      'found', v_found.created_at is not null,
      'found_by', v_found.actor_id,
      'found_at', v_found.created_at) end);
end;
$$;

revoke execute on function public.world_today_celestial(uuid) from public, anon, authenticated;
revoke execute on function public.world_sync_locations(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.world_on_collect() from public, anon, authenticated;
revoke execute on function public.world_on_level() from public, anon, authenticated;
revoke execute on function public.world_on_unlock() from public, anon, authenticated;
revoke execute on function public.world_snapshot_meadow(uuid) from public, anon, authenticated;
revoke execute on function public.world_snapshot(uuid) from public, anon, authenticated;

-- ================================================================ Actions
-- Edits stamp updated_at with clock_timestamp(), not now(): the stamp is what
-- a later edit must match, so it has to differ even within one transaction.

drop function public.world_personalize_star(uuid, text, text, date, text);

-- A star's words, and for a special star its category and look. Refused
-- (conflict) if the star changed since p_expected, so an older form never
-- overwrites what the partner wrote meanwhile. Empty text clears a field.
create function public.world_edit_star(
  p_star uuid, p_title text, p_description text, p_date date, p_message text,
  p_category text, p_style text, p_expected timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space   uuid := public.world_begin();
  v_uid     uuid := (select auth.uid());
  v_title   text := nullif(btrim(coalesce(p_title, '')), '');
  v_desc    text := nullif(btrim(coalesce(p_description, '')), '');
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
  s         record;
begin
  if char_length(v_title) > 80 or char_length(v_desc) > 600 or char_length(v_message) > 280
     or p_date not between '1900-01-01' and '2200-12-31' or p_expected is null
     or (p_category is not null and p_category not in ('milestone', 'memory', 'adventure', 'home', 'promise', 'celebration'))
     or (p_style is not null and p_style not in ('binary', 'nova', 'comet', 'crowned', 'moon', 'bloom', 'aurora')) then
    perform public.world_fail('invalid_input');
  end if;
  select * into s from public.world_stars x where x.id = p_star and x.space_id = v_space for update;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if s.updated_at <> p_expected then
    perform public.world_fail('conflict');
  end if;
  -- Category and look are for special stars.
  if not s.special and (p_category is not null or p_style is not null) then
    perform public.world_fail('not_eligible');
  end if;

  update public.world_stars x
  set title = v_title,
      description = v_desc,
      star_date = p_date,
      message_by = case when v_message is distinct from x.message then case when v_message is null then null else v_uid end
                        else x.message_by end,
      message = v_message,
      category = p_category,
      style = coalesce(p_style, x.style),
      updated_by = v_uid,
      updated_at = clock_timestamp()
  where x.id = p_star;
  perform public.world_event(v_space, v_uid, 'star_updated', null, jsonb_build_object('star', p_star));
  return public.world_snapshot(v_space);
end;
$$;

-- A special star's photo (a shared photo of this space), or none.
create function public.world_set_star_image(p_star uuid, p_media uuid, p_expected timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  s       record;
begin
  if p_expected is null then
    perform public.world_fail('invalid_input');
  end if;
  select * into s from public.world_stars x where x.id = p_star and x.space_id = v_space for update;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if s.updated_at <> p_expected then
    perform public.world_fail('conflict');
  end if;
  if not s.special then
    perform public.world_fail('not_eligible');
  end if;
  if p_media is not null and not exists (
       select 1 from public.media_assets m
       where m.id = p_media and m.space_id = v_space and m.media_type = 'photo' and m.visibility = 'shared') then
    perform public.world_fail('not_found');
  end if;

  update public.world_stars x
  set image_media_id = p_media, updated_by = v_uid, updated_at = clock_timestamp()
  where x.id = p_star;
  perform public.world_event(v_space, v_uid, 'star_updated', null, jsonb_build_object('star', p_star, 'image', p_media is not null));
  return public.world_snapshot(v_space);
end;
$$;

-- A constellation's name, words, date and colour. Refused if it changed
-- since p_expected. Moves sky_version: a whole-sky save prepared before this
-- is refused (and the app re-applies its edit on top) instead of undoing it.
create function public.world_edit_constellation(
  p_id uuid, p_name text, p_description text, p_dated date, p_hue text, p_expected timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_name  text := btrim(coalesce(p_name, ''));
  v_desc  text := nullif(btrim(coalesce(p_description, '')), '');
  k       record;
begin
  if char_length(v_name) not between 1 and 60 or char_length(v_desc) > 600
     or p_dated not between '1900-01-01' and '2200-12-31' or p_expected is null
     or p_hue is null or p_hue not in ('gold', 'silver', 'rose', 'dawn', 'sea') then
    perform public.world_fail('invalid_input');
  end if;
  select * into k from public.world_constellations x where x.id = p_id and x.space_id = v_space for update;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if k.updated_at <> p_expected then
    perform public.world_fail('conflict');
  end if;

  update public.world_constellations x
  set name = v_name, description = v_desc, dated = p_dated, hue = p_hue, updated_at = clock_timestamp()
  where x.id = p_id;
  update public.worlds w set sky_version = w.sky_version + 1 where w.space_id = v_space;
  perform public.world_event(v_space, v_uid, 'constellation_updated', left(v_name, 60), jsonb_build_object('constellation', p_id));
  return public.world_snapshot(v_space);
end;
$$;

-- Saves the whole sky (unchanged contract, see Phase 1), now with each
-- constellation's colour. A constellation counts for achievements once it
-- has a line: a name alone is not a pattern.
create or replace function public.world_save_sky(p_sky jsonb, p_version integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space   uuid := public.world_begin();
  v_uid     uuid := (select auth.uid());
  v_uuid    text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_stars   jsonb := p_sky -> 'stars';
  v_consts  jsonb := p_sky -> 'constellations';
  v_links   jsonb := p_sky -> 'links';
  v_named   int;
  v_drawn   int;
begin
  if (select w.sky_version from public.worlds w where w.space_id = v_space) is distinct from p_version then
    perform public.world_fail('conflict');
  end if;
  if pg_catalog.jsonb_typeof(p_sky) is distinct from 'object'
     or pg_catalog.jsonb_typeof(v_stars) is distinct from 'array'
     or pg_catalog.jsonb_typeof(v_consts) is distinct from 'array'
     or pg_catalog.jsonb_typeof(v_links) is distinct from 'array'
     or pg_catalog.jsonb_array_length(v_stars) > 1000
     or pg_catalog.jsonb_array_length(v_consts) > 40
     or pg_catalog.jsonb_array_length(v_links) > 2400 then
    perform public.world_fail('invalid_input');
  end if;

  -- Shapes and bounds.
  if exists (
       select 1 from pg_catalog.jsonb_array_elements(v_consts) c
       where pg_catalog.jsonb_typeof(c) <> 'object'
          or coalesce(c ->> 'id', '') !~ v_uuid
          or pg_catalog.jsonb_typeof(c -> 'name') is distinct from 'string'
          or char_length(btrim(c ->> 'name')) not between 1 and 60
          or pg_catalog.jsonb_typeof(c -> 'description') not in ('string', 'null')
          or char_length(c ->> 'description') > 600
          or pg_catalog.jsonb_typeof(c -> 'dated') not in ('string', 'null')
          or (c ->> 'dated') !~ '^\d{4}-\d{2}-\d{2}$'
          or (c ? 'hue' and coalesce(c ->> 'hue', '') not in ('gold', 'silver', 'rose', 'dawn', 'sea')))
     or exists (
       select 1 from pg_catalog.jsonb_array_elements(v_stars) s
       where pg_catalog.jsonb_typeof(s) <> 'object'
          or coalesce(s ->> 'id', '') !~ v_uuid
          or pg_catalog.jsonb_typeof(s -> 'x') is distinct from 'number'
          or pg_catalog.jsonb_typeof(s -> 'y') is distinct from 'number'
          or (s ->> 'x')::numeric not between 0 and 10000
          or (s ->> 'y')::numeric not between 0 and 10000
          or pg_catalog.jsonb_typeof(s -> 'constellation_id') not in ('string', 'null')
          or (s ->> 'constellation_id') !~ v_uuid)
     or exists (
       select 1 from pg_catalog.jsonb_array_elements(v_links) l
       where pg_catalog.jsonb_typeof(l) <> 'object'
          or coalesce(l ->> 'constellation_id', '') !~ v_uuid
          or coalesce(l ->> 'a', '') !~ v_uuid
          or coalesce(l ->> 'b', '') !~ v_uuid
          or l ->> 'a' = l ->> 'b')
     or (select count(distinct s ->> 'id') from pg_catalog.jsonb_array_elements(v_stars) s) <> pg_catalog.jsonb_array_length(v_stars)
     or (select count(distinct c ->> 'id') from pg_catalog.jsonb_array_elements(v_consts) c) <> pg_catalog.jsonb_array_length(v_consts) then
    perform public.world_fail('invalid_input');
  end if;

  -- Every star is this world's; every constellation named is new or this world's.
  if exists (select 1 from pg_catalog.jsonb_array_elements(v_stars) s
             where not exists (select 1 from public.world_stars x where x.id = (s ->> 'id')::uuid and x.space_id = v_space))
     or exists (select 1 from pg_catalog.jsonb_array_elements(v_consts) c
                join public.world_constellations x on x.id = (c ->> 'id')::uuid
                where x.space_id <> v_space) then
    perform public.world_fail('not_found');
  end if;
  -- A star's constellation is one of those given; a line joins two stars of its constellation.
  if exists (select 1 from pg_catalog.jsonb_array_elements(v_stars) s
             where s ->> 'constellation_id' is not null
               and not exists (select 1 from pg_catalog.jsonb_array_elements(v_consts) c where c ->> 'id' = s ->> 'constellation_id'))
     or exists (select 1 from pg_catalog.jsonb_array_elements(v_links) l
                where not exists (select 1 from pg_catalog.jsonb_array_elements(v_stars) s
                                  where s ->> 'id' = l ->> 'a' and s ->> 'constellation_id' = l ->> 'constellation_id')
                   or not exists (select 1 from pg_catalog.jsonb_array_elements(v_stars) s
                                  where s ->> 'id' = l ->> 'b' and s ->> 'constellation_id' = l ->> 'constellation_id'))
     or exists (select 1 from pg_catalog.jsonb_array_elements(v_links) l
                group by l ->> 'constellation_id' having count(*) > 60) then
    perform public.world_fail('invalid_input');
  end if;

  -- Apply: constellations, then stars, then lines.
  delete from public.world_star_links l where l.space_id = v_space;
  update public.world_stars s set x = null, y = null, constellation_id = null where s.space_id = v_space;
  delete from public.world_constellations c
  where c.space_id = v_space
    and c.id not in (select (e ->> 'id')::uuid from pg_catalog.jsonb_array_elements(v_consts) e);

  insert into public.world_constellations as c (id, space_id, name, description, dated, hue, created_by)
  select (e ->> 'id')::uuid, v_space, btrim(e ->> 'name'), nullif(btrim(coalesce(e ->> 'description', '')), ''),
         (e ->> 'dated')::date, coalesce(e ->> 'hue', 'gold'), v_uid
  from pg_catalog.jsonb_array_elements(v_consts) e
  on conflict (id) do update
    set name = excluded.name, description = excluded.description, dated = excluded.dated, hue = excluded.hue, updated_at = clock_timestamp()
    where c.space_id = v_space
      and (c.name, c.description, c.dated, c.hue) is distinct from (excluded.name, excluded.description, excluded.dated, excluded.hue);

  update public.world_stars s
  set x = round((e ->> 'x')::numeric)::int,
      y = round((e ->> 'y')::numeric)::int,
      constellation_id = (e ->> 'constellation_id')::uuid
  from pg_catalog.jsonb_array_elements(v_stars) e
  where s.space_id = v_space and s.id = (e ->> 'id')::uuid;

  insert into public.world_star_links (space_id, constellation_id, star_a, star_b)
  select distinct v_space, (l ->> 'constellation_id')::uuid,
         least((l ->> 'a')::uuid, (l ->> 'b')::uuid), greatest((l ->> 'a')::uuid, (l ->> 'b')::uuid)
  from pg_catalog.jsonb_array_elements(v_links) l
  on conflict do nothing;

  update public.worlds w set sky_version = w.sky_version + 1 where w.space_id = v_space;
  select count(*) into v_named from public.world_constellations c where c.space_id = v_space;
  select count(distinct l.constellation_id) into v_drawn from public.world_star_links l where l.space_id = v_space;
  perform public.world_event(v_space, v_uid, 'sky_saved', null,
    jsonb_build_object('placed', pg_catalog.jsonb_array_length(v_stars), 'constellations', v_named));
  perform public.world_bump(v_space, v_uid, 'constellations', v_drawn, true);
  return public.world_snapshot(v_space);
end;
$$;

-- Today's celestial visitor, found where it crosses: once per world per
-- day. A lost star joins your stars.
create function public.world_find_celestial(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_today date := public.space_today(v_space);
  c       record;
begin
  if p_id is null or not public.world_id_valid(p_id) then
    perform public.world_fail('invalid_input');
  end if;
  select * into c from public.world_today_celestial(v_space);
  if c.id is null or c.id <> p_id then
    perform public.world_fail('not_found');
  end if;
  if not public.world_grant(v_space, v_uid, coalesce((c.reward ->> 'dew')::int, 0), coalesce((c.reward ->> 'xp')::int, 0),
                            'daily', 'daily:' || v_today || ':celestial', c.id) then
    perform public.world_fail('already_claimed');
  end if;

  perform public.world_event(v_space, v_uid, 'celestial_found', c.id, '{}'::jsonb);
  perform public.world_collect(v_space, v_uid, 'celestial', c.id);
  if c.star is not null then
    perform public.world_earn_star(v_space, v_uid, 'celestial', v_today::text,
      (c.star ->> 'special')::boolean, c.star ->> 'style', v_today);
  end if;
  perform public.world_bump(v_space, v_uid, 'celestials', 1, false);
  return public.world_snapshot(v_space);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'world_edit_star(uuid, text, text, date, text, text, text, timestamptz)',
    'world_set_star_image(uuid, uuid, timestamptz)',
    'world_edit_constellation(uuid, text, text, date, text, timestamptz)',
    'world_save_sky(jsonb, integer)',
    'world_find_celestial(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- ================================================================== Seeds

insert into public.world_celestials (id, rarity, reward, star, weight, sort) values
  ('comet',         'common',    '{"dew": 20, "xp": 15}', null,                                       30, 1),
  ('meteor-shower', 'common',    '{"dew": 20, "xp": 15}', null,                                       25, 2),
  ('moon-halo',     'uncommon',  '{"dew": 30, "xp": 20}', null,                                       15, 3),
  ('nebula',        'uncommon',  '{"dew": 30, "xp": 20}', null,                                       12, 4),
  ('aurora',        'rare',      '{"dew": 40, "xp": 30}', null,                                       6,  5),
  ('lost-star',     'rare',      '{"dew": 20, "xp": 30}', '{"special": false, "style": "ordinary"}', 8,  6);

-- Milestones: special stars for the firsts that matter.
update public.world_achievements set reward = '{"xp": 20, "dew": 10, "star": {"special": true, "style": "bloom"}}'
  where id = 'first-sprout';
update public.world_achievements set reward = '{"xp": 40, "star": {"special": true, "style": "nova"}}'
  where id = 'first-challenge';

insert into public.world_achievements (id, counter, threshold, reward, secret, sort) values
  ('bigger-garden', 'level',          2, '{"xp": 0, "dew": 20, "star": {"special": true, "style": "binary"}}',  false, 79),
  ('first-rare',    'rare_finds',     1, '{"xp": 40, "dew": 20, "star": {"special": true, "style": "aurora"}}', true,  97),
  ('new-horizons',  'locations',      2, '{"xp": 60, "dew": 30, "star": {"special": true, "style": "comet"}}',  false, 98),
  ('star-patterns', 'constellations', 3, '{"xp": 60, "dew": 30, "star": {"special": false, "style": "ordinary"}}', false, 91),
  ('sky-watchers',  'celestials',     5, '{"xp": 60, "dew": 30, "star": {"special": true, "style": "moon"}}',  false, 99);

-- Worlds that already passed these milestones get them now: the star for an
-- achievement they already hold, and the new counters from where they stand.
do $$
declare
  w record;
  u record;
begin
  for w in select x.space_id, x.level from public.worlds x loop
    for u in
      select a.achievement_id, a.unlocked_by, ach.reward
      from public.world_achievement_unlocks a
      join public.world_achievements ach on ach.id = a.achievement_id
      where a.space_id = w.space_id and a.achievement_id in ('first-sprout', 'first-challenge')
    loop
      perform public.world_earn_star(w.space_id, u.unlocked_by, 'achievement', u.achievement_id,
        (u.reward -> 'star' ->> 'special')::boolean, u.reward -> 'star' ->> 'style', null);
    end loop;
    perform public.world_bump(w.space_id, null, 'level', w.level, true);
    perform public.world_bump(w.space_id, null, 'rare_finds',
      (select count(*) from public.world_collection c
       where c.space_id = w.space_id
         and ((c.kind = 'species' and c.item_id in (select s.id from public.world_species s where s.rarity in ('rare', 'legendary')))
           or (c.kind = 'discovery' and c.item_id in (select d.id from public.world_discoveries d where d.rarity in ('rare', 'legendary'))))),
      true);
    perform public.world_sync_locations(w.space_id, null);
  end loop;
end;
$$;
