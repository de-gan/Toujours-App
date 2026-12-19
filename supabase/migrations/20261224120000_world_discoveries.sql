-- Our Little World, Phase 2: the daily discovery.
--
-- Each day, each world has one small thing hidden somewhere in the Meadow
-- (a butterfly on the fence, a bottle in the reeds, a shooting star at
-- night). Which one, and where, is decided by the day itself: a stable
-- hash of the space and the date, weighted by rarity. Nothing is stored
-- until it is found, and nothing runs in the background.
--
-- Finding it is the daily "discovery" activity: once per world per day
-- (claim key daily:{day}:discovery), only at its spot, and only while it
-- is out (night things show from evening on). It joins the collection,
-- may bring a seed, and counts towards achievements and weekly challenges.
--
-- New: the catalog table world_discoveries, world_discover(spot), two
-- achievements and a weekly challenge template. Changed: the collection and
-- history accept discoveries; world_snapshot() adds today.discovery (the
-- previous body is kept as world_snapshot_base and extended, not copied).

-- ================================================================ Catalog

create table public.world_discoveries (
  id          text     primary key check (public.world_id_valid(id)),
  location_id text     not null references public.world_locations (id),
  rarity      text     not null check (rarity in ('common', 'uncommon', 'rare', 'legendary')),
  -- Where it may appear (the app draws these places).
  spots       text[]   not null check (cardinality(spots) between 1 and 12 and array_position(spots, null) is null),
  -- When it is out: night things also show in the evening.
  phases      text[]   not null default array['day', 'evening', 'night']
                       check (cardinality(phases) between 1 and 3 and phases <@ array['day', 'evening', 'night']),
  reward      jsonb    not null default '{}' check (public.world_reward_valid(reward)),
  seed        text     references public.world_species (id),
  -- Relative chance of being the day's discovery; 0 retires it.
  weight      smallint not null check (weight between 0 and 1000),
  sort        smallint not null
);
create index world_discoveries_location_idx on public.world_discoveries (location_id);
create index world_discoveries_seed_idx on public.world_discoveries (seed);

alter table public.world_discoveries enable row level security;
revoke all on public.world_discoveries from anon, authenticated;
grant select on public.world_discoveries to authenticated;
create policy "Members can read the world catalog" on public.world_discoveries for select to authenticated using (true);

-- Spot ids are kebab-case too.
alter table public.world_discoveries add constraint world_discoveries_spots_valid
  check (array_to_string(spots, ',') ~ '^[a-z][a-z0-9-]{1,39}(,[a-z][a-z0-9-]{1,39})*$');

alter table public.world_collection drop constraint world_collection_kind_check;
alter table public.world_collection add constraint world_collection_kind_check
  check (kind in ('species', 'decor', 'discovery'));

alter table public.world_events drop constraint world_events_kind_check;
alter table public.world_events add constraint world_events_kind_check check (kind in (
  'world_created', 'planted', 'watered', 'bloomed', 'flourished', 'moved', 'removed', 'dew_collected',
  'purchased', 'arranged', 'level_up', 'achievement', 'star_earned', 'star_updated', 'sky_saved',
  'challenge_completed', 'discovered'));

-- ================================================================= Engine

-- A number in (0, 1) from a text, the same every time.
create function public.world_hash_unit(p text)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select (('x' || substr(pg_catalog.md5(p), 1, 8))::bit(32)::bigint + 1)::double precision / 4294967297;
$$;

-- Today's discovery for a world: a weighted choice that depends only on the
-- space and the day (Efraimidis–Spirakis keys), and its spot that day.
create function public.world_today_discovery(p_space uuid)
returns table (id text, spot text, phases text[], reward jsonb, seed text)
language sql
stable
set search_path = ''
as $$
  with today as (select public.space_today(p_space)::text as day)
  select d.id,
         d.spots[1 + floor(public.world_hash_unit(p_space::text || ':spot:' || t.day) * cardinality(d.spots))::int],
         d.phases, d.reward, d.seed
  from public.world_discoveries d
  cross join today t
  where d.weight > 0 and d.location_id = 'meadow'
  order by -ln(public.world_hash_unit(p_space::text || ':' || d.id || ':' || t.day)) / d.weight, d.id
  limit 1;
$$;

-- The previous snapshot, with today's discovery added.
alter function public.world_snapshot(uuid) rename to world_snapshot_base;

create function public.world_snapshot(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_today date := public.space_today(p_space);
  v_found record;
  d       record;
begin
  select * into d from public.world_today_discovery(p_space);
  select a.user_id, a.completed_at into v_found
  from public.world_day_activities a
  where a.space_id = p_space and a.day = v_today and a.activity = 'discovery';

  return pg_catalog.jsonb_set(public.world_snapshot_base(p_space), '{today,discovery}',
    case when d.id is null then 'null'::jsonb else jsonb_build_object(
      'id', d.id,
      'spot', d.spot,
      'phases', to_jsonb(d.phases),
      'found', v_found.completed_at is not null,
      'found_by', v_found.user_id,
      'found_at', v_found.completed_at) end);
end;
$$;

revoke execute on function public.world_hash_unit(text) from public, anon, authenticated;
revoke execute on function public.world_today_discovery(uuid) from public, anon, authenticated;
revoke execute on function public.world_snapshot_base(uuid) from public, anon, authenticated;
revoke execute on function public.world_snapshot(uuid) from public, anon, authenticated;

-- ================================================================ Actions

-- Finds the day's discovery at its spot: once per world per day, and only
-- while it is out (its phases).
create function public.world_discover(p_spot text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_today date := public.space_today(v_space);
  v_phase text := public.world_phase(v_space) ->> 'phase';
  d       record;
begin
  if p_spot is null or not public.world_id_valid(p_spot) then
    perform public.world_fail('invalid_input');
  end if;
  if exists (select 1 from public.world_day_activities a
             where a.space_id = v_space and a.day = v_today and a.activity = 'discovery') then
    perform public.world_fail('already_claimed');
  end if;

  select * into d from public.world_today_discovery(v_space);
  -- Nothing there (or not now): the same answer either way.
  if d.id is null or d.spot <> p_spot or not (v_phase = any (d.phases)) then
    perform public.world_fail('not_found');
  end if;

  insert into public.world_day_activities (space_id, day, activity, user_id)
  values (v_space, v_today, 'discovery', v_uid);

  perform public.world_event(v_space, v_uid, 'discovered', d.id, jsonb_build_object('spot', d.spot));
  perform public.world_collect(v_space, v_uid, 'discovery', d.id);
  if d.seed is not null then
    insert into public.world_inventory as i (space_id, species_id, quantity)
    values (v_space, d.seed, 1)
    on conflict (space_id, species_id) do update set quantity = least(i.quantity + 1, 999);
  end if;
  perform public.world_grant(v_space, v_uid, coalesce((d.reward ->> 'dew')::int, 0),
    coalesce((d.reward ->> 'xp')::int, 0), 'daily', 'daily:' || v_today || ':discovery', d.id);
  perform public.world_bump(v_space, v_uid, 'discoveries', 1, false);
  perform public.world_bump(v_space, v_uid, 'daily_activities', 1, false);
  return public.world_snapshot(v_space);
end;
$$;

revoke execute on function public.world_discover(text) from public, anon;
grant execute on function public.world_discover(text) to authenticated;

-- ================================================================== Seeds
-- Spots are drawn by the app (src/features/world/scene/meadow.ts):
-- sky, roof, hill, grass, reeds, fence.

insert into public.world_discoveries (id, location_id, rarity, spots, phases, reward, seed, weight, sort) values
  ('four-leaf-clover', 'meadow', 'common',   array['grass', 'hill', 'fence'],  array['day', 'evening'],          '{"dew": 15, "xp": 20}', null,        30, 1),
  ('robin-feather',    'meadow', 'common',   array['roof', 'fence'],           array['day', 'evening', 'night'], '{"dew": 15, "xp": 20}', null,        30, 2),
  ('snail-shell',      'meadow', 'common',   array['reeds', 'fence', 'grass'], array['day', 'evening', 'night'], '{"dew": 15, "xp": 20}', null,        25, 3),
  ('blue-butterfly',   'meadow', 'uncommon', array['grass', 'fence', 'hill'],  array['day'],                     '{"dew": 25, "xp": 20}', null,        15, 4),
  ('golden-acorn',     'meadow', 'uncommon', array['hill', 'grass'],           array['day', 'evening', 'night'], '{"dew": 25, "xp": 20}', null,        12, 5),
  ('message-bottle',   'meadow', 'uncommon', array['reeds'],                   array['day', 'evening', 'night'], '{"dew": 25, "xp": 20}', null,        10, 6),
  ('rare-seed',        'meadow', 'rare',     array['reeds', 'grass'],          array['day', 'evening'],          '{"dew": 15, "xp": 20}', 'rose-blue', 5,  7),
  ('shooting-star',    'meadow', 'rare',     array['sky'],                     array['evening', 'night'],        '{"dew": 40, "xp": 20}', null,        5,  8);

insert into public.world_achievements (id, counter, threshold, reward, secret, sort) values
  ('first-discovery', 'discoveries', 1,  '{"xp": 20, "dew": 10}', false, 95),
  ('curious-minds',   'discoveries', 10, '{"xp": 60, "dew": 30, "star": {"special": false, "style": "ordinary"}}', false, 96);

insert into public.world_challenge_templates (id, metric, target, reward, weight) values
  ('little-finds', 'discoveries', 4, '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1);
