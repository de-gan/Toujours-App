-- Our Little World · Phase 1: the foundation (docs/our-little-world/architecture.md)
--
-- A shared world for each space: progression, currency, the garden, the
-- constellation and its history. Nothing existing is renamed or dropped.
--
--   1. Catalog: the game's rules (levels, places, plots, slots, plants,
--      decorations, achievements, weekly challenges) and world_settings
--      (rewards, the starter kit, the day's phases). Read-only for members;
--      changed only by migrations. Display names live in the app's
--      dictionaries, keyed by these ids.
--   2. World state, keyed by the space (couple_spaces.id). The two members
--      are the space's members (space_memberships): no second membership
--      model. Members may read their world; nobody writes a table directly.
--   3. The engine: internal functions (no grants) that every action goes
--      through: one world-row lock per action, an idempotent ledger
--      (unique claim keys) for every reward, counters that unlock
--      achievements, advance the weekly challenge and earn stars.
--   4. Actions: security-definer RPCs for members. The space comes from the
--      session (my_space_id()); amounts, prices, rewards, growth and unlocks
--      are never arguments. Each returns the whole new world state.
--   5. Time: "today" and the week (Monday) follow couple_spaces.day_timezone,
--      the space's single calendar (space_today()). Growth is computed from
--      timestamps: no jobs, no polling, and nothing ever decays.
--   6. Live: every history row announces {kind, version} on the private
--      topic `world:{space_id}` (members only); clients re-read.
--   7. delete_my_account(): with "delete my content", star messages that
--      person wrote are cleared (decision W-10). World progress stays.
--
-- The world is created on the first world_state() call of either member
-- (insert ... on conflict do nothing on the space's primary key), so spaces
-- made later get theirs the same way.

-- ============================================================== 1. Catalog

create function public.world_id_valid(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p ~ '^[a-z][a-z0-9-]{1,39}$';
$$;

-- {"level": n, "achievements": ["id", ...]}: both optional.
create function public.world_requirement_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when pg_catalog.jsonb_typeof(p) <> 'object' then false
    else (select count(*) from pg_catalog.jsonb_object_keys(p) k where k not in ('level', 'achievements')) = 0
      and case when not p ? 'level' then true
               when pg_catalog.jsonb_typeof(p -> 'level') <> 'number' then false
               else (p ->> 'level')::numeric between 1 and 100 end
      and case when not p ? 'achievements' then true
               else pg_catalog.jsonb_typeof(p -> 'achievements') = 'array' end
  end;
$$;

-- {"xp": n, "dew": n, "star": {"special": bool, "style": "..."}}: all optional.
create function public.world_reward_valid(p jsonb)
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
                and (p -> 'star' ->> 'style') in ('ordinary', 'binary', 'nova', 'comet', 'crowned', 'moon') end
  end;
$$;

-- Growth stages after the seedling: [{"care": n, "hours": n}, ...], 2 or 3
-- of them (growing, mature, special), never decreasing.
create function public.world_stages_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when pg_catalog.jsonb_typeof(p) <> 'array' then false
              when pg_catalog.jsonb_array_length(p) not between 2 and 3 then false
    else coalesce((
      select bool_and(
        pg_catalog.jsonb_typeof(s -> 'care') = 'number' and pg_catalog.jsonb_typeof(s -> 'hours') = 'number'
        and (s ->> 'care')::int >= 0 and (s ->> 'hours')::int >= 0
        and (i = 1 or ((s ->> 'care')::int >= (p -> (i::int - 2) ->> 'care')::int
                   and (s ->> 'hours')::int >= (p -> (i::int - 2) ->> 'hours')::int)))
      from pg_catalog.jsonb_array_elements(p) with ordinality as e(s, i)
    ), false)
  end;
$$;

create table public.world_settings (
  key         text  primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  value       jsonb not null,
  description text  not null
);

create table public.world_levels (
  level       smallint primary key check (level between 1 and 100),
  xp_required integer  not null unique check (xp_required >= 0),
  constraint world_levels_first check (level <> 1 or xp_required = 0)
);

create table public.world_locations (
  id          text     primary key check (public.world_id_valid(id)),
  sort        smallint not null,
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement))
);

create table public.world_plots (
  id          text     primary key check (public.world_id_valid(id)),
  location_id text     not null references public.world_locations (id),
  kind        text     not null check (kind in ('bed', 'pond', 'orchard')),
  capacity    smallint not null check (capacity between 1 and 12),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  sort        smallint not null
);
create index world_plots_location_idx on public.world_plots (location_id);

create table public.world_decor_slots (
  id          text     primary key check (public.world_id_valid(id)),
  location_id text     not null references public.world_locations (id),
  accepts     text[]   not null check (cardinality(accepts) between 1 and 12),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  sort        smallint not null
);
create index world_decor_slots_location_idx on public.world_decor_slots (location_id);

create table public.world_species (
  id             text     primary key check (public.world_id_valid(id)),
  category       text     not null check (category in ('rose', 'lotus', 'tulip', 'lavender', 'sunflower', 'hydrangea', 'daisy', 'shrub', 'tree')),
  rarity         text     not null check (rarity in ('common', 'uncommon', 'rare', 'legendary')),
  seed_cost      integer  not null check (seed_cost between 0 and 10000),
  plot_kinds     text[]   not null check (cardinality(plot_kinds) >= 1 and plot_kinds <@ array['bed', 'pond', 'orchard']),
  stages         jsonb    not null check (public.world_stages_valid(stages)),
  care_per_water smallint not null check (care_per_water between 1 and 10),
  -- One care point accrues by itself every passive_hours (gentle growth even when nobody waters).
  passive_hours  integer  not null check (passive_hours between 1 and 1000),
  mature_reward  jsonb    not null default '{}' check (public.world_reward_valid(mature_reward) and not mature_reward ? 'star'),
  requirement    jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  sort           smallint not null
);

create table public.world_decor_types (
  id          text     primary key check (public.world_id_valid(id)),
  category    text     not null check (category in ('bench', 'swing', 'lantern', 'fountain', 'arch', 'stones', 'birdhouse', 'statue', 'fence', 'pond', 'furniture')),
  rarity      text     not null check (rarity in ('common', 'uncommon', 'rare', 'legendary')),
  cost        integer  not null check (cost between 0 and 100000),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  sort        smallint not null
);

-- What the engine counts. Achievements and weekly challenges name one.
create function public.world_counter_valid(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p in ('plants_planted', 'waterings', 'plants_matured', 'species_grown', 'dew_collected',
               'decorations_placed', 'level', 'challenges_completed', 'daily_activities',
               'discoveries', 'grove_discoveries', 'constellations');
$$;

create table public.world_achievements (
  id        text     primary key check (public.world_id_valid(id)),
  counter   text     not null check (public.world_counter_valid(counter)),
  threshold integer  not null check (threshold >= 1),
  reward    jsonb    not null default '{}' check (public.world_reward_valid(reward)),
  -- Collection shows a hint, not the condition.
  secret    boolean  not null default false,
  sort      smallint not null
);
create index world_achievements_counter_idx on public.world_achievements (counter, threshold);

create table public.world_challenge_templates (
  id     text     primary key check (public.world_id_valid(id)),
  -- Counters that only ever grow (never level, species_grown, decorations_placed, constellations).
  metric text     not null check (metric in ('plants_planted', 'waterings', 'plants_matured', 'dew_collected', 'daily_activities', 'discoveries')),
  target integer  not null check (target between 1 and 10000),
  reward jsonb    not null default '{}' check (public.world_reward_valid(reward)),
  -- 0 = never chosen.
  weight smallint not null default 1 check (weight >= 0)
);

-- ========================================================== 2. World state

create table public.worlds (
  space_id            uuid        primary key references public.couple_spaces (id) on delete cascade,
  xp                  integer     not null default 0 check (xp >= 0),
  level               smallint    not null default 1 references public.world_levels (level),
  dewdrops            integer     not null default 0 constraint worlds_dewdrops_range check (dewdrops between 0 and 1000000),
  -- Moves on with every recorded change (world_events.version).
  version             bigint      not null default 0,
  -- Optimistic checks for the two editors (decorations, the sky).
  arrangement_version integer     not null default 0,
  sky_version         integer     not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on table public.worlds is
  'Our Little World: one per space, shared by its two members. Written only by the world_* functions.';

create table public.world_plants (
  id          uuid        primary key default gen_random_uuid(),
  space_id    uuid        not null references public.worlds (space_id) on delete cascade,
  plot_id     text        not null references public.world_plots (id),
  slot        smallint    not null check (slot between 0 and 11),
  species_id  text        not null references public.world_species (id),
  planted_by  uuid        references auth.users (id) on delete set null,
  planted_at  timestamptz not null default now(),
  care        integer     not null default 0 check (care between 0 and 100000),
  watered_on  date,
  watered_by  uuid        references auth.users (id) on delete set null,
  -- 0 seedling, 1 growing, 2 mature, 3 special. Only ever rises.
  stage       smallint    not null default 0 check (stage between 0 and 3),
  stage_at    timestamptz not null default now(),
  moved_at    timestamptz,
  constraint world_plants_one_per_slot unique (space_id, plot_id, slot)
);
create index world_plants_species_idx on public.world_plants (species_id);

create table public.world_decorations (
  id          uuid        primary key default gen_random_uuid(),
  space_id    uuid        not null references public.worlds (space_id) on delete cascade,
  decor_id    text        not null references public.world_decor_types (id),
  -- Null: in storage.
  slot_id     text        references public.world_decor_slots (id),
  acquired_by uuid        references auth.users (id) on delete set null,
  acquired_at timestamptz not null default now(),
  placed_by   uuid        references auth.users (id) on delete set null,
  placed_at   timestamptz,
  constraint world_decorations_placed check ((slot_id is null) = (placed_at is null))
);
create index world_decorations_space_idx on public.world_decorations (space_id);
create index world_decorations_decor_idx on public.world_decorations (decor_id);
create unique index world_decorations_one_per_slot on public.world_decorations (space_id, slot_id) where slot_id is not null;

-- Seeds the world owns (decorations are rows of their own).
create table public.world_inventory (
  space_id   uuid    not null references public.worlds (space_id) on delete cascade,
  species_id text    not null references public.world_species (id),
  quantity   integer not null check (quantity between 0 and 999),
  primary key (space_id, species_id)
);
create index world_inventory_species_idx on public.world_inventory (species_id);

-- Every change to dewdrops and XP. A reward carries a claim key: unique per
-- world, so it can only ever be granted once.
create table public.world_ledger (
  id         bigint      generated always as identity primary key,
  space_id   uuid        not null references public.worlds (space_id) on delete cascade,
  actor_id   uuid        references auth.users (id) on delete set null,
  dew        integer     not null,
  xp         integer     not null default 0 check (xp >= 0),
  reason     text        not null check (reason in ('starter', 'daily', 'bloom', 'achievement', 'challenge', 'purchase', 'seed')),
  claim_key  text        check (char_length(claim_key) between 1 and 120),
  ref        text        check (char_length(ref) <= 120),
  created_at timestamptz not null default now(),
  constraint world_ledger_claim unique (space_id, claim_key)
);
create index world_ledger_space_idx on public.world_ledger (space_id, created_at desc);

-- The day's four activities, done once per world per day (space calendar).
create table public.world_day_activities (
  space_id     uuid        not null references public.worlds (space_id) on delete cascade,
  day          date        not null,
  activity     text        not null check (activity in ('water', 'care', 'discovery', 'challenge')),
  user_id      uuid        references auth.users (id) on delete set null,
  completed_at timestamptz not null default now(),
  primary key (space_id, day, activity)
);

create table public.world_weeks (
  space_id      uuid        not null references public.worlds (space_id) on delete cascade,
  week_start    date        not null check (extract(isodow from week_start) = 1),
  template_id   text        not null references public.world_challenge_templates (id),
  target        integer     not null check (target >= 1),
  progress      integer     not null default 0 check (progress >= 0),
  -- {user id: amount}: who helped, for display. The progress is shared.
  contributions jsonb       not null default '{}' check (pg_catalog.jsonb_typeof(contributions) = 'object'),
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  primary key (space_id, week_start)
);
create index world_weeks_template_idx on public.world_weeks (template_id);

create table public.world_counters (
  space_id   uuid        not null references public.worlds (space_id) on delete cascade,
  counter    text        not null check (public.world_counter_valid(counter)),
  value      bigint      not null check (value >= 0),
  updated_at timestamptz not null default now(),
  primary key (space_id, counter)
);

create table public.world_achievement_unlocks (
  space_id       uuid        not null references public.worlds (space_id) on delete cascade,
  achievement_id text        not null references public.world_achievements (id),
  unlocked_at    timestamptz not null default now(),
  unlocked_by    uuid        references auth.users (id) on delete set null,
  primary key (space_id, achievement_id)
);
create index world_achievement_unlocks_achievement_idx on public.world_achievement_unlocks (achievement_id);

-- What the world has grown (species, at first bloom) and owned (decorations).
create table public.world_collection (
  space_id uuid        not null references public.worlds (space_id) on delete cascade,
  kind     text        not null check (kind in ('species', 'decor')),
  item_id  text        not null check (public.world_id_valid(item_id)),
  first_at timestamptz not null default now(),
  first_by uuid        references auth.users (id) on delete set null,
  count    integer     not null default 1 check (count >= 1),
  primary key (space_id, kind, item_id)
);

-- The sky is 10,000 × 10,000 units, whatever the screen.
create table public.world_constellations (
  id          uuid        primary key default gen_random_uuid(),
  space_id    uuid        not null references public.worlds (space_id) on delete cascade,
  name        text        not null check (char_length(btrim(name)) between 1 and 60),
  description text        check (char_length(description) <= 600),
  dated       date        check (dated between '1900-01-01' and '2200-12-31'),
  created_by  uuid        references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint world_constellations_space_id unique (space_id, id)
);

create table public.world_stars (
  id               uuid        primary key default gen_random_uuid(),
  space_id         uuid        not null references public.worlds (space_id) on delete cascade,
  source           text        not null check (source in ('origin', 'achievement', 'challenge')),
  source_id        text        not null check (char_length(source_id) between 1 and 60),
  special          boolean     not null default false,
  style            text        not null default 'ordinary' check (style in ('ordinary', 'binary', 'nova', 'comet', 'crowned', 'moon')),
  title            text        check (char_length(title) between 1 and 80),
  description      text        check (char_length(description) <= 600),
  star_date        date        check (star_date between '1900-01-01' and '2200-12-31'),
  message          text        check (char_length(message) between 1 and 280),
  message_by       uuid        references auth.users (id) on delete set null,
  x                integer     check (x between 0 and 10000),
  y                integer     check (y between 0 and 10000),
  constellation_id uuid,
  earned_at        timestamptz not null default now(),
  updated_by       uuid        references auth.users (id) on delete set null,
  updated_at       timestamptz not null default now(),
  constraint world_stars_once unique (space_id, source, source_id),
  constraint world_stars_space_id unique (space_id, id),
  constraint world_stars_position check ((x is null) = (y is null)),
  constraint world_stars_placed_in_constellation check (constellation_id is null or x is not null),
  constraint world_stars_constellation foreign key (space_id, constellation_id)
    references public.world_constellations (space_id, id) on delete set null (constellation_id)
);
create index world_stars_constellation_idx on public.world_stars (space_id, constellation_id);

create table public.world_star_links (
  space_id         uuid not null,
  constellation_id uuid not null,
  star_a           uuid not null,
  star_b           uuid not null,
  constraint world_star_links_order check (star_a < star_b),
  primary key (space_id, star_a, star_b),
  constraint world_star_links_constellation foreign key (space_id, constellation_id)
    references public.world_constellations (space_id, id) on delete cascade,
  constraint world_star_links_a foreign key (space_id, star_a) references public.world_stars (space_id, id) on delete cascade,
  constraint world_star_links_b foreign key (space_id, star_b) references public.world_stars (space_id, id) on delete cascade
);
create index world_star_links_constellation_idx on public.world_star_links (space_id, constellation_id);
create index world_star_links_b_idx on public.world_star_links (space_id, star_b);

-- The shared history: who did what, when. Also what Realtime announces.
create table public.world_events (
  id         bigint      generated always as identity primary key,
  space_id   uuid        not null references public.worlds (space_id) on delete cascade,
  actor_id   uuid        references auth.users (id) on delete set null,
  kind       text        not null check (kind in (
    'world_created', 'planted', 'watered', 'bloomed', 'flourished', 'moved', 'removed', 'dew_collected',
    'purchased', 'arranged', 'level_up', 'achievement', 'star_earned', 'star_updated', 'sky_saved',
    'challenge_completed')),
  subject    text        check (char_length(subject) <= 60),
  data       jsonb       not null default '{}' check (pg_catalog.jsonb_typeof(data) = 'object' and pg_catalog.octet_length(data::text) <= 1024),
  version    bigint      not null,
  created_at timestamptz not null default now()
);
create index world_events_space_idx on public.world_events (space_id, id desc);

-- ============================================================ RLS and grants

do $$
declare
  t text;
begin
  -- The catalog: rules are not secret. Read-only.
  foreach t in array array['world_settings', 'world_levels', 'world_locations', 'world_plots', 'world_decor_slots',
                           'world_species', 'world_decor_types', 'world_achievements', 'world_challenge_templates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can read the world catalog" on public.%I for select to authenticated using (true)', t);
  end loop;

  -- World state: the space's members read it. No write grants: the world_* functions write.
  foreach t in array array['worlds', 'world_plants', 'world_decorations', 'world_inventory', 'world_ledger',
                           'world_day_activities', 'world_weeks', 'world_counters', 'world_achievement_unlocks',
                           'world_collection', 'world_constellations', 'world_stars', 'world_star_links', 'world_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can view their world" on public.%I for select to authenticated using (public.is_space_member(space_id))', t);
  end loop;
end;
$$;

-- ================================================================ 3. Engine
-- Internal: no grants. Callers (the actions below) hold the world-row lock.

create function public.world_fail(p_code text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'world:%', p_code using errcode = 'P0001';
end;
$$;

create function public.world_setting(p_key text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select s.value from public.world_settings s where s.key = p_key;
$$;

-- The Monday of the space's current week.
create function public.world_week_start(p_space uuid)
returns date
language sql
stable
set search_path = ''
as $$
  select pg_catalog.date_trunc('week', public.space_today(p_space)::timestamp)::date;
$$;

-- Day, evening or night where the space keeps its calendar, and when that changes.
create function public.world_phase(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_zone    text;
  v_local   timestamp;
  v_midnight timestamp;
  v_hour    int;
  v_cfg     jsonb := public.world_setting('time');
  v_day     int := (v_cfg ->> 'day_starts')::int;
  v_evening int := (v_cfg ->> 'evening_starts')::int;
  v_night   int := (v_cfg ->> 'night_starts')::int;
  v_phase   text;
  v_next    timestamp;
begin
  select s.day_timezone into v_zone from public.couple_spaces s where s.id = p_space;
  v_local := now() at time zone v_zone;
  v_midnight := pg_catalog.date_trunc('day', v_local);
  v_hour := extract(hour from v_local)::int;
  if v_hour >= v_day and v_hour < v_evening then
    v_phase := 'day';
    v_next := v_midnight + make_interval(hours => v_evening);
  elsif v_hour >= v_evening and v_hour < v_night then
    v_phase := 'evening';
    v_next := v_midnight + make_interval(hours => v_night);
  else
    v_phase := 'night';
    v_next := case when v_hour >= v_night then v_midnight + interval '1 day' else v_midnight end
              + make_interval(hours => v_day);
  end if;
  return jsonb_build_object('phase', v_phase, 'next_at', v_next at time zone v_zone);
end;
$$;

-- Care including what has accrued by itself since planting.
create function public.world_effective_care(p_care integer, p_passive_hours integer, p_planted timestamptz, p_at timestamptz)
returns integer
language sql
immutable
set search_path = ''
as $$
  select p_care + floor(greatest(extract(epoch from (p_at - p_planted)), 0) / 3600.0 / p_passive_hours)::int;
$$;

-- The stage a plant has reached at p_at: the highest stage whose care and
-- age thresholds are both met. Deterministic; never depends on missed days.
create function public.world_growth_stage(p_stages jsonb, p_care integer, p_passive_hours integer, p_planted timestamptz, p_at timestamptz)
returns smallint
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_care  int := public.world_effective_care(p_care, p_passive_hours, p_planted, p_at);
  v_hours numeric := greatest(extract(epoch from (p_at - p_planted)), 0) / 3600.0;
  v_stage smallint := 0;
  i int;
begin
  for i in 0 .. pg_catalog.jsonb_array_length(p_stages) - 1 loop
    exit when v_care < (p_stages -> i ->> 'care')::int or v_hours < (p_stages -> i ->> 'hours')::int;
    v_stage := i + 1;
  end loop;
  return v_stage;
end;
$$;

-- The one place unlock conditions are evaluated.
create function public.world_requirement_met(p_space uuid, p_requirement jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((p_requirement ->> 'level')::int, 1) <= w.level
     and not exists (
       select 1
       from pg_catalog.jsonb_array_elements_text(coalesce(p_requirement -> 'achievements', '[]'::jsonb)) as a(id)
       where not exists (
         select 1 from public.world_achievement_unlocks u
         where u.space_id = p_space and u.achievement_id = a.id
       )
     )
  from public.worlds w
  where w.space_id = p_space;
$$;

-- Records a change in the history (and so announces it); returns the new version.
create function public.world_event(p_space uuid, p_actor uuid, p_kind text, p_subject text, p_data jsonb)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_version bigint;
begin
  update public.worlds w set version = w.version + 1, updated_at = now()
  where w.space_id = p_space
  returning w.version into v_version;
  insert into public.world_events (space_id, actor_id, kind, subject, data, version)
  values (p_space, p_actor, p_kind, p_subject, coalesce(p_data, '{}'::jsonb), v_version);
  return v_version;
end;
$$;

-- Adds to the collection; true the first time.
create function public.world_collect(p_space uuid, p_actor uuid, p_kind text, p_item text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_count int;
begin
  insert into public.world_collection as c (space_id, kind, item_id, first_by)
  values (p_space, p_kind, p_item, p_actor)
  on conflict (space_id, kind, item_id) do update set count = c.count + 1
  returning c.count into v_count;
  return v_count = 1;
end;
$$;

-- A star, once per source.
create function public.world_earn_star(p_space uuid, p_actor uuid, p_source text, p_source_id text, p_special boolean, p_style text, p_date date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.world_stars (space_id, source, source_id, special, style, star_date)
  values (p_space, p_source, p_source_id, p_special, p_style, p_date)
  on conflict on constraint world_stars_once do nothing
  returning id into v_id;
  if v_id is not null then
    perform public.world_event(p_space, p_actor, 'star_earned', p_source || ':' || left(p_source_id, 40),
      jsonb_build_object('star', v_id, 'special', p_special, 'style', p_style));
  end if;
end;
$$;

-- Spends dewdrops, or fails without changing anything.
create function public.world_spend(p_space uuid, p_actor uuid, p_cost integer, p_reason text, p_ref text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_cost <= 0 then
    return;
  end if;
  update public.worlds w set dewdrops = w.dewdrops - p_cost
  where w.space_id = p_space and w.dewdrops >= p_cost;
  if not found then
    perform public.world_fail('insufficient_funds');
  end if;
  insert into public.world_ledger (space_id, actor_id, dew, reason, ref)
  values (p_space, p_actor, -p_cost, p_reason, p_ref);
end;
$$;

-- Grants a reward. With a claim key, at most once per world: false if it
-- was already granted. Recomputes the level.
create function public.world_grant(p_space uuid, p_actor uuid, p_dew integer, p_xp integer, p_reason text, p_claim text, p_ref text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_id     bigint;
  v_old    smallint;
  v_xp     int;
  v_level  smallint;
begin
  insert into public.world_ledger (space_id, actor_id, dew, xp, reason, claim_key, ref)
  values (p_space, p_actor, greatest(p_dew, 0), greatest(p_xp, 0), p_reason, p_claim, p_ref)
  on conflict on constraint world_ledger_claim do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;

  select w.level into v_old from public.worlds w where w.space_id = p_space;
  update public.worlds w
  set dewdrops = least(w.dewdrops + greatest(p_dew, 0), 1000000),
      xp = w.xp + greatest(p_xp, 0)
  where w.space_id = p_space
  returning w.xp into v_xp;

  select max(l.level) into v_level from public.world_levels l where l.xp_required <= v_xp;
  if v_level > v_old then
    update public.worlds w set level = v_level where w.space_id = p_space;
    perform public.world_event(p_space, p_actor, 'level_up', v_level::text, jsonb_build_object('from', v_old));
    perform public.world_bump(p_space, p_actor, 'level', v_level, true);
  end if;
  return true;
end;
$$;

-- Moves a counter (by p_amount, or to it when p_absolute), then: advances
-- this week's challenge if it counts this, and unlocks every achievement the
-- new value reaches (once: primary key), with its reward and star.
-- (world_grant and world_bump call each other: a reward can raise the
-- level, and a level can unlock an achievement. Levels are finite, so it ends.)
create function public.world_bump(p_space uuid, p_actor uuid, p_counter text, p_amount bigint, p_absolute boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_value  bigint;
  v_week   record;
  v_new    int;
  a        record;
begin
  if not p_absolute and p_amount <= 0 then
    return;
  end if;

  insert into public.world_counters as c (space_id, counter, value)
  values (p_space, p_counter, greatest(p_amount, 0))
  on conflict (space_id, counter) do update
    set value = case when p_absolute then excluded.value else c.value + excluded.value end,
        updated_at = now()
  returning c.value into v_value;

  if not p_absolute then
    select w.week_start, w.template_id, w.target, w.progress, t.reward into v_week
    from public.world_weeks w
    join public.world_challenge_templates t on t.id = w.template_id
    where w.space_id = p_space
      and w.week_start = public.world_week_start(p_space)
      and w.completed_at is null
      and t.metric = p_counter
    for update of w;
    if found then
      v_new := least(v_week.target, v_week.progress + p_amount)::int;
      update public.world_weeks w
      set progress = v_new,
          contributions = case when p_actor is null then w.contributions
            else pg_catalog.jsonb_set(w.contributions, array[p_actor::text],
                   to_jsonb(coalesce((w.contributions ->> p_actor::text)::int, 0) + p_amount)) end,
          completed_at = case when v_new >= w.target then now() end
      where w.space_id = p_space and w.week_start = v_week.week_start;
      if v_new >= v_week.target then
        perform public.world_event(p_space, p_actor, 'challenge_completed', v_week.template_id,
          jsonb_build_object('week', v_week.week_start));
        perform public.world_grant(p_space, p_actor, coalesce((v_week.reward ->> 'dew')::int, 0),
          coalesce((v_week.reward ->> 'xp')::int, 0), 'challenge', 'week:' || v_week.week_start, v_week.template_id);
        if v_week.reward ? 'star' then
          perform public.world_earn_star(p_space, p_actor, 'challenge', v_week.week_start::text,
            (v_week.reward -> 'star' ->> 'special')::boolean, v_week.reward -> 'star' ->> 'style', v_week.week_start);
        end if;
        perform public.world_bump(p_space, p_actor, 'challenges_completed', 1, false);
      end if;
    end if;
  end if;

  for a in
    select ach.id, ach.reward
    from public.world_achievements ach
    where ach.counter = p_counter
      and ach.threshold <= v_value
      and not exists (select 1 from public.world_achievement_unlocks u where u.space_id = p_space and u.achievement_id = ach.id)
    order by ach.threshold, ach.sort
  loop
    insert into public.world_achievement_unlocks (space_id, achievement_id, unlocked_by)
    values (p_space, a.id, p_actor)
    on conflict do nothing;
    continue when not found;
    perform public.world_event(p_space, p_actor, 'achievement', a.id, '{}'::jsonb);
    perform public.world_grant(p_space, p_actor, coalesce((a.reward ->> 'dew')::int, 0),
      coalesce((a.reward ->> 'xp')::int, 0), 'achievement', 'achievement:' || a.id, a.id);
    if a.reward ? 'star' then
      perform public.world_earn_star(p_space, p_actor, 'achievement', a.id,
        (a.reward -> 'star' ->> 'special')::boolean, a.reward -> 'star' ->> 'style', null);
    end if;
  end loop;
end;
$$;

-- Creates the space's world the first time (idempotent: the primary key
-- decides; a second, simultaneous first call waits and then does nothing).
create function public.world_ensure(p_space uuid, p_actor uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_created uuid;
  v_starter jsonb := public.world_setting('starter');
  v_since   date;
  s         record;
  d         text;
begin
  insert into public.worlds (space_id) values (p_space)
  on conflict (space_id) do nothing
  returning space_id into v_created;
  if v_created is null then
    return;
  end if;

  perform public.world_event(p_space, p_actor, 'world_created', null, '{}'::jsonb);
  perform public.world_grant(p_space, p_actor, coalesce((v_starter ->> 'dew')::int, 0), 0, 'starter', 'starter', null);

  for s in select key as species, value::int as quantity from pg_catalog.jsonb_each_text(coalesce(v_starter -> 'seeds', '{}'::jsonb)) loop
    insert into public.world_inventory (space_id, species_id, quantity) values (p_space, s.species, s.quantity);
  end loop;

  for d in select pg_catalog.jsonb_array_elements_text(coalesce(v_starter -> 'decorations', '[]'::jsonb)) loop
    insert into public.world_decorations (space_id, decor_id, acquired_by) values (p_space, d, p_actor);
    perform public.world_collect(p_space, p_actor, 'decor', d);
  end loop;

  -- The first star: the two of you, dated from when you were together, if set.
  select c.together_since into v_since from public.couple_spaces c where c.id = p_space;
  perform public.world_earn_star(p_space, p_actor, 'origin', 'origin', true, 'crowned', v_since);
end;
$$;

-- Plants whose time has come move on. Runs before every read and action.
create function public.world_settle(p_space uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  r       record;
  v_stage smallint;
begin
  for r in
    select p.id, p.species_id, p.planted_by, p.planted_at, p.care, p.stage, s.stages, s.passive_hours, s.mature_reward
    from public.world_plants p
    join public.world_species s on s.id = p.species_id
    where p.space_id = p_space
    order by p.planted_at, p.id
  loop
    v_stage := public.world_growth_stage(r.stages, r.care, r.passive_hours, r.planted_at, now());
    continue when v_stage <= r.stage;
    update public.world_plants p set stage = v_stage, stage_at = now() where p.id = r.id;
    if r.stage < 2 and v_stage >= 2 then
      perform public.world_event(p_space, null, 'bloomed', r.species_id, jsonb_build_object('plant', r.id));
      perform public.world_grant(p_space, r.planted_by, coalesce((r.mature_reward ->> 'dew')::int, 0),
        coalesce((r.mature_reward ->> 'xp')::int, 0), 'bloom', 'bloom:' || r.id, r.species_id);
      perform public.world_collect(p_space, r.planted_by, 'species', r.species_id);
      perform public.world_bump(p_space, r.planted_by, 'plants_matured', 1, false);
      perform public.world_bump(p_space, r.planted_by, 'species_grown',
        (select count(*) from public.world_collection c where c.space_id = p_space and c.kind = 'species'), true);
    end if;
    if r.stage < 3 and v_stage = 3 then
      perform public.world_event(p_space, null, 'flourished', r.species_id, jsonb_build_object('plant', r.id));
    end if;
  end loop;
end;
$$;

-- Locks the world for this transaction (both members' actions take turns),
-- opens this week's challenge if needed, and settles growth.
create function public.world_prepare(p_space uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_week date := public.world_week_start(p_space);
  v_last text;
  v_template record;
begin
  perform 1 from public.worlds w where w.space_id = p_space for update;

  if not exists (select 1 from public.world_weeks w where w.space_id = p_space and w.week_start = v_week) then
    select w.template_id into v_last from public.world_weeks w
    where w.space_id = p_space order by w.week_start desc limit 1;
    -- Not last week's again; otherwise a stable choice for this world and week.
    select t.id, t.target into v_template
    from public.world_challenge_templates t
    where t.weight > 0
    order by (t.id is not distinct from v_last), pg_catalog.md5(p_space::text || t.id || v_week::text)
    limit 1;
    if found then
      insert into public.world_weeks (space_id, week_start, template_id, target)
      values (p_space, v_week, v_template.id, v_template.target)
      on conflict do nothing;
    end if;
  end if;

  perform public.world_settle(p_space);
end;
$$;

-- What collecting dew gives today: more as the garden matures.
create function public.world_care_amount(p_space uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select least((c ->> 'cap')::int,
               (c ->> 'base')::int + (c ->> 'per_mature')::int *
                 (select count(*)::int from public.world_plants p where p.space_id = p_space and p.stage >= 2))
  from (select public.world_setting('daily_care') as c) s;
$$;

-- The whole world as its members see it.
create function public.world_snapshot(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_today date := public.space_today(p_space);
  v_week  date := public.world_week_start(p_space);
  v_zone  text;
  w       public.worlds;
begin
  select s.day_timezone into v_zone from public.couple_spaces s where s.id = p_space;
  select * into w from public.worlds x where x.space_id = p_space;

  return jsonb_build_object(
    'world', jsonb_build_object(
      'level', w.level,
      'xp', w.xp,
      'dewdrops', w.dewdrops,
      'version', w.version,
      'arrangement_version', w.arrangement_version,
      'sky_version', w.sky_version,
      'level_xp', (select l.xp_required from public.world_levels l where l.level = w.level),
      'next_level_xp', (select l.xp_required from public.world_levels l where l.level = w.level + 1),
      'created_at', w.created_at
    ),
    'time', jsonb_build_object(
      'timezone', v_zone,
      'today', v_today,
      'next_day_at', ((v_today + 1)::timestamp at time zone v_zone),
      'week_start', v_week,
      'week_ends_at', ((v_week + 7)::timestamp at time zone v_zone)
    ) || (select jsonb_build_object('phase', ph ->> 'phase', 'next_phase_at', ph -> 'next_at')
          from (select public.world_phase(p_space) as ph) x),
    'today', jsonb_build_object(
      'activities', coalesce((
        select jsonb_agg(jsonb_build_object('activity', a.activity, 'user_id', a.user_id, 'completed_at', a.completed_at)
                         order by a.completed_at)
        from public.world_day_activities a where a.space_id = p_space and a.day = v_today), '[]'::jsonb),
      'dew_available', public.world_care_amount(p_space)
    ),
    'week', (
      select jsonb_build_object('week_start', k.week_start, 'template_id', k.template_id, 'metric', t.metric,
        'target', k.target, 'progress', k.progress, 'contributions', k.contributions,
        'completed_at', k.completed_at, 'reward', t.reward)
      from public.world_weeks k join public.world_challenge_templates t on t.id = k.template_id
      where k.space_id = p_space and k.week_start = v_week
    ),
    'unlocked', jsonb_build_object(
      'locations', coalesce((select jsonb_agg(l.id order by l.sort) from public.world_locations l
                             where public.world_requirement_met(p_space, l.requirement)), '[]'::jsonb),
      'plots', coalesce((select jsonb_agg(p.id order by p.sort) from public.world_plots p
                         join public.world_locations l on l.id = p.location_id
                         where public.world_requirement_met(p_space, l.requirement)
                           and public.world_requirement_met(p_space, p.requirement)), '[]'::jsonb),
      'slots', coalesce((select jsonb_agg(s.id order by s.sort) from public.world_decor_slots s
                         join public.world_locations l on l.id = s.location_id
                         where public.world_requirement_met(p_space, l.requirement)
                           and public.world_requirement_met(p_space, s.requirement)), '[]'::jsonb),
      'species', coalesce((select jsonb_agg(s.id order by s.sort) from public.world_species s
                           where public.world_requirement_met(p_space, s.requirement)), '[]'::jsonb),
      'decorations', coalesce((select jsonb_agg(d.id order by d.sort) from public.world_decor_types d
                               where public.world_requirement_met(p_space, d.requirement)), '[]'::jsonb)
    ),
    'plants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'plot_id', p.plot_id, 'slot', p.slot, 'species_id', p.species_id,
        'planted_by', p.planted_by, 'planted_at', p.planted_at,
        'care', p.care,
        'effective_care', public.world_effective_care(p.care, s.passive_hours, p.planted_at, now()),
        'stage', p.stage, 'stage_at', p.stage_at,
        'watered_today', coalesce(p.watered_on = v_today, false),
        'watered_by', case when p.watered_on = v_today then p.watered_by end,
        'next', case when p.stage < pg_catalog.jsonb_array_length(s.stages) then jsonb_build_object(
          'stage', p.stage + 1,
          'care', (s.stages -> p.stage::int ->> 'care')::int,
          'ready_at', p.planted_at + make_interval(hours => (s.stages -> p.stage::int ->> 'hours')::int)) end
      ) order by p.plot_id, p.slot)
      from public.world_plants p join public.world_species s on s.id = p.species_id
      where p.space_id = p_space), '[]'::jsonb),
    'decorations', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'decor_id', d.decor_id, 'slot_id', d.slot_id,
        'acquired_by', d.acquired_by, 'acquired_at', d.acquired_at, 'placed_by', d.placed_by, 'placed_at', d.placed_at)
        order by d.acquired_at, d.id)
      from public.world_decorations d where d.space_id = p_space), '[]'::jsonb),
    'inventory', coalesce((
      select jsonb_agg(jsonb_build_object('species_id', i.species_id, 'quantity', i.quantity) order by i.species_id)
      from public.world_inventory i where i.space_id = p_space and i.quantity > 0), '[]'::jsonb),
    'counters', coalesce((
      select jsonb_object_agg(c.counter, c.value) from public.world_counters c where c.space_id = p_space), '{}'::jsonb),
    'achievements', coalesce((
      select jsonb_agg(jsonb_build_object('id', u.achievement_id, 'unlocked_at', u.unlocked_at, 'unlocked_by', u.unlocked_by)
        order by u.unlocked_at)
      from public.world_achievement_unlocks u where u.space_id = p_space), '[]'::jsonb),
    'collection', coalesce((
      select jsonb_agg(jsonb_build_object('kind', c.kind, 'item_id', c.item_id, 'first_at', c.first_at,
        'first_by', c.first_by, 'count', c.count) order by c.first_at)
      from public.world_collection c where c.space_id = p_space), '[]'::jsonb),
    'stars', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'source', s.source, 'source_id', s.source_id,
        'special', s.special, 'style', s.style, 'title', s.title, 'description', s.description,
        'star_date', s.star_date, 'message', s.message, 'message_by', s.message_by,
        'x', s.x, 'y', s.y, 'constellation_id', s.constellation_id,
        'earned_at', s.earned_at, 'updated_at', s.updated_at) order by s.earned_at, s.id)
      from public.world_stars s where s.space_id = p_space), '[]'::jsonb),
    'constellations', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'description', c.description,
        'dated', c.dated, 'created_by', c.created_by, 'created_at', c.created_at, 'updated_at', c.updated_at)
        order by c.created_at, c.id)
      from public.world_constellations c where c.space_id = p_space), '[]'::jsonb),
    'links', coalesce((
      select jsonb_agg(jsonb_build_object('constellation_id', l.constellation_id, 'a', l.star_a, 'b', l.star_b))
      from public.world_star_links l where l.space_id = p_space), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(e.j order by e.id desc) from (
        select v.id, jsonb_build_object('id', v.id, 'kind', v.kind, 'actor_id', v.actor_id, 'subject', v.subject,
          'data', v.data, 'version', v.version, 'created_at', v.created_at) as j
        from public.world_events v where v.space_id = p_space order by v.id desc limit 20) e), '[]'::jsonb)
  );
end;
$$;

-- A plot the world may plant in now, with room at that slot for this species.
create function public.world_check_plot(p_space uuid, p_plot text, p_slot integer, p_species text)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_plot    record;
  v_species record;
begin
  select p.kind, p.capacity, p.requirement, l.requirement as location_requirement into v_plot
  from public.world_plots p join public.world_locations l on l.id = p.location_id
  where p.id = p_plot;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if not public.world_requirement_met(p_space, v_plot.location_requirement)
     or not public.world_requirement_met(p_space, v_plot.requirement) then
    perform public.world_fail('locked');
  end if;
  if p_slot is null or p_slot < 0 or p_slot >= v_plot.capacity then
    perform public.world_fail('invalid_slot');
  end if;

  select s.plot_kinds into v_species from public.world_species s where s.id = p_species;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if not (v_plot.kind = any (v_species.plot_kinds)) then
    perform public.world_fail('not_eligible');
  end if;
  if exists (select 1 from public.world_plants p where p.space_id = p_space and p.plot_id = p_plot and p.slot = p_slot) then
    perform public.world_fail('slot_taken');
  end if;
end;
$$;

-- The caller's world, ready for an action: created if needed, locked, settled.
create function public.world_begin()
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_id();
begin
  if v_space is null then
    raise exception 'world:not_member' using errcode = 'insufficient_privilege';
  end if;
  perform public.world_ensure(v_space, (select auth.uid()));
  perform public.world_prepare(v_space);
  return v_space;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'world_id_valid(text)', 'world_requirement_valid(jsonb)', 'world_reward_valid(jsonb)', 'world_stages_valid(jsonb)',
    'world_counter_valid(text)', 'world_fail(text)', 'world_setting(text)', 'world_week_start(uuid)', 'world_phase(uuid)',
    'world_effective_care(integer, integer, timestamptz, timestamptz)',
    'world_growth_stage(jsonb, integer, integer, timestamptz, timestamptz)',
    'world_requirement_met(uuid, jsonb)', 'world_event(uuid, uuid, text, text, jsonb)',
    'world_collect(uuid, uuid, text, text)', 'world_earn_star(uuid, uuid, text, text, boolean, text, date)',
    'world_spend(uuid, uuid, integer, text, text)', 'world_bump(uuid, uuid, text, bigint, boolean)',
    'world_grant(uuid, uuid, integer, integer, text, text, text)', 'world_ensure(uuid, uuid)',
    'world_settle(uuid)', 'world_prepare(uuid)', 'world_care_amount(uuid)', 'world_snapshot(uuid)',
    'world_check_plot(uuid, text, integer, text)', 'world_begin()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

-- =============================================================== 4. Actions
-- Security definer, members only (authenticated). Each returns world_snapshot().

-- The world, created on the first visit; today's and this week's state.
create function public.world_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
begin
  return public.world_snapshot(v_space);
end;
$$;

-- Plants a seed: one from the world's seeds if it has one, else bought.
create function public.world_plant(p_plot text, p_slot integer, p_species text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_cost  int;
  v_req   jsonb;
  v_id    uuid;
begin
  perform public.world_check_plot(v_space, p_plot, p_slot, p_species);
  select s.seed_cost, s.requirement into v_cost, v_req from public.world_species s where s.id = p_species;
  if not public.world_requirement_met(v_space, v_req) then
    perform public.world_fail('locked');
  end if;

  update public.world_inventory i set quantity = i.quantity - 1
  where i.space_id = v_space and i.species_id = p_species and i.quantity > 0;
  if not found then
    perform public.world_spend(v_space, v_uid, v_cost, 'seed', p_species);
  end if;

  insert into public.world_plants (space_id, plot_id, slot, species_id, planted_by)
  values (v_space, p_plot, p_slot, p_species, v_uid)
  returning id into v_id;

  perform public.world_event(v_space, v_uid, 'planted', p_species, jsonb_build_object('plant', v_id, 'plot', p_plot, 'slot', p_slot));
  perform public.world_bump(v_space, v_uid, 'plants_planted', 1, false);
  return public.world_snapshot(v_space);
end;
$$;

-- Waters a plant: once per plant per day. The day's first watering is the
-- daily "water" activity.
create function public.world_water(p_plant uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space   uuid := public.world_begin();
  v_uid     uuid := (select auth.uid());
  v_today   date := public.space_today(v_space);
  v_species text;
  v_reward  jsonb := public.world_setting('daily_water');
begin
  update public.world_plants p
  set care = least(p.care + s.care_per_water, 100000), watered_on = v_today, watered_by = v_uid
  from public.world_species s
  where p.id = p_plant and p.space_id = v_space and s.id = p.species_id
    and p.watered_on is distinct from v_today
  returning p.species_id into v_species;
  if v_species is null then
    if exists (select 1 from public.world_plants p where p.id = p_plant and p.space_id = v_space) then
      perform public.world_fail('already_watered');
    end if;
    perform public.world_fail('not_found');
  end if;

  perform public.world_event(v_space, v_uid, 'watered', v_species, jsonb_build_object('plant', p_plant));
  perform public.world_bump(v_space, v_uid, 'waterings', 1, false);

  insert into public.world_day_activities (space_id, day, activity, user_id)
  values (v_space, v_today, 'water', v_uid)
  on conflict do nothing;
  if found then
    perform public.world_grant(v_space, v_uid, coalesce((v_reward ->> 'dew')::int, 0), coalesce((v_reward ->> 'xp')::int, 0),
      'daily', 'daily:' || v_today || ':water', null);
    perform public.world_bump(v_space, v_uid, 'daily_activities', 1, false);
  end if;

  perform public.world_settle(v_space);
  return public.world_snapshot(v_space);
end;
$$;

-- Collects the garden's dew: the daily "care" activity, once per world per day.
create function public.world_collect_dew()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space  uuid := public.world_begin();
  v_uid    uuid := (select auth.uid());
  v_today  date := public.space_today(v_space);
  v_amount int := public.world_care_amount(v_space);
  v_xp     int := coalesce((public.world_setting('daily_care') ->> 'xp')::int, 0);
begin
  insert into public.world_day_activities (space_id, day, activity, user_id)
  values (v_space, v_today, 'care', v_uid)
  on conflict do nothing;
  if not found then
    perform public.world_fail('already_claimed');
  end if;
  perform public.world_grant(v_space, v_uid, v_amount, v_xp, 'daily', 'daily:' || v_today || ':care', null);
  perform public.world_event(v_space, v_uid, 'dew_collected', null, jsonb_build_object('amount', v_amount));
  perform public.world_bump(v_space, v_uid, 'dew_collected', v_amount, false);
  perform public.world_bump(v_space, v_uid, 'daily_activities', 1, false);
  return public.world_snapshot(v_space);
end;
$$;

-- Moves a plant to another free slot it can grow in. It keeps its growth.
create function public.world_move_plant(p_plant uuid, p_plot text, p_slot integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space   uuid := public.world_begin();
  v_uid     uuid := (select auth.uid());
  v_species text;
begin
  select p.species_id into v_species from public.world_plants p where p.id = p_plant and p.space_id = v_space;
  if v_species is null then
    perform public.world_fail('not_found');
  end if;
  perform public.world_check_plot(v_space, p_plot, p_slot, v_species);
  update public.world_plants p set plot_id = p_plot, slot = p_slot, moved_at = now() where p.id = p_plant;
  perform public.world_event(v_space, v_uid, 'moved', v_species, jsonb_build_object('plant', p_plant, 'plot', p_plot, 'slot', p_slot));
  return public.world_snapshot(v_space);
end;
$$;

-- Removes a plant, deliberately. Nothing is refunded; the history keeps it.
create function public.world_remove_plant(p_plant uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space   uuid := public.world_begin();
  v_uid     uuid := (select auth.uid());
  v_species text;
begin
  delete from public.world_plants p where p.id = p_plant and p.space_id = v_space
  returning p.species_id into v_species;
  if v_species is null then
    perform public.world_fail('not_found');
  end if;
  perform public.world_event(v_space, v_uid, 'removed', v_species, jsonb_build_object('plant', p_plant));
  return public.world_snapshot(v_space);
end;
$$;

-- Buys a decoration into storage.
create function public.world_buy_decoration(p_decor text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_type  record;
  v_id    uuid;
begin
  select d.cost, d.requirement into v_type from public.world_decor_types d where d.id = p_decor;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if not public.world_requirement_met(v_space, v_type.requirement) then
    perform public.world_fail('locked');
  end if;
  perform public.world_spend(v_space, v_uid, v_type.cost, 'purchase', p_decor);
  insert into public.world_decorations (space_id, decor_id, acquired_by) values (v_space, p_decor, v_uid)
  returning id into v_id;
  perform public.world_collect(v_space, v_uid, 'decor', p_decor);
  perform public.world_event(v_space, v_uid, 'purchased', p_decor, jsonb_build_object('decoration', v_id));
  return public.world_snapshot(v_space);
end;
$$;

-- Saves an edit-mode session: [{"id": decoration, "slot": slot id or null}].
-- Rejected as a whole if someone arranged since p_version, or if any change
-- doesn't fit (unknown, locked, wrong kind of slot, slot taken).
create function public.world_arrange(p_changes jsonb, p_version integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  c       record;
  v_count int;
begin
  if (select w.arrangement_version from public.worlds w where w.space_id = v_space) is distinct from p_version then
    perform public.world_fail('conflict');
  end if;
  if pg_catalog.jsonb_typeof(p_changes) is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_changes) not between 1 and 100 then
    perform public.world_fail('invalid_input');
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_changes) e
    where pg_catalog.jsonb_typeof(e) <> 'object'
       or pg_catalog.jsonb_typeof(e -> 'id') is distinct from 'string'
       or (e ->> 'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or pg_catalog.jsonb_typeof(e -> 'slot') not in ('string', 'null')
  ) or (select count(distinct e ->> 'id') from pg_catalog.jsonb_array_elements(p_changes) e) <> pg_catalog.jsonb_array_length(p_changes)
    or (select count(e ->> 'slot') - count(distinct e ->> 'slot') from pg_catalog.jsonb_array_elements(p_changes) e) <> 0 then
    perform public.world_fail('invalid_input');
  end if;

  for c in
    select (e ->> 'id')::uuid as id, e ->> 'slot' as slot, t.category, d.id as found, s.accepts, s.requirement, l.requirement as location_requirement
    from pg_catalog.jsonb_array_elements(p_changes) e
    left join public.world_decorations d on d.id = (e ->> 'id')::uuid and d.space_id = v_space
    left join public.world_decor_types t on t.id = d.decor_id
    left join public.world_decor_slots s on s.id = e ->> 'slot'
    left join public.world_locations l on l.id = s.location_id
  loop
    if c.found is null or (c.slot is not null and c.accepts is null) then
      perform public.world_fail('not_found');
    end if;
    if c.slot is not null then
      if not public.world_requirement_met(v_space, c.location_requirement) or not public.world_requirement_met(v_space, c.requirement) then
        perform public.world_fail('locked');
      end if;
      if not (c.category = any (c.accepts)) then
        perform public.world_fail('not_eligible');
      end if;
    end if;
  end loop;

  -- Lift everything that moves, then set each down: a slot still held by a
  -- decoration that isn't moving is refused by the unique index.
  update public.world_decorations d set slot_id = null, placed_at = null, placed_by = null
  where d.space_id = v_space and d.id in (select (e ->> 'id')::uuid from pg_catalog.jsonb_array_elements(p_changes) e);
  begin
    update public.world_decorations d set slot_id = e ->> 'slot', placed_at = now(), placed_by = v_uid
    from pg_catalog.jsonb_array_elements(p_changes) e
    where d.space_id = v_space and d.id = (e ->> 'id')::uuid and e ->> 'slot' is not null;
  exception when unique_violation then
    perform public.world_fail('slot_taken');
  end;

  update public.worlds w set arrangement_version = w.arrangement_version + 1 where w.space_id = v_space;
  select count(*) into v_count from public.world_decorations d where d.space_id = v_space and d.slot_id is not null;
  perform public.world_event(v_space, v_uid, 'arranged', null,
    jsonb_build_object('changes', pg_catalog.jsonb_array_length(p_changes), 'placed', v_count));
  perform public.world_bump(v_space, v_uid, 'decorations_placed', v_count, true);
  return public.world_snapshot(v_space);
end;
$$;

-- A star's own words: title, description, date, and a message from whoever
-- writes it. Empty text clears a field.
create function public.world_personalize_star(p_star uuid, p_title text, p_description text, p_date date, p_message text)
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
begin
  if char_length(v_title) > 80 or char_length(v_desc) > 600 or char_length(v_message) > 280
     or p_date not between '1900-01-01' and '2200-12-31' then
    perform public.world_fail('invalid_input');
  end if;
  update public.world_stars s
  set title = v_title,
      description = v_desc,
      star_date = p_date,
      message_by = case when v_message is distinct from s.message then case when v_message is null then null else v_uid end
                        else s.message_by end,
      message = v_message,
      updated_by = v_uid,
      updated_at = now()
  where s.id = p_star and s.space_id = v_space;
  if not found then
    perform public.world_fail('not_found');
  end if;
  perform public.world_event(v_space, v_uid, 'star_updated', null, jsonb_build_object('star', p_star));
  return public.world_snapshot(v_space);
end;
$$;

-- Saves the whole sky, as one edit:
--   {"stars": [{"id", "x", "y", "constellation_id"}],      placed stars (others become unplaced)
--    "constellations": [{"id", "name", "description", "dated"}],   all of them (others are deleted)
--    "links": [{"constellation_id", "a", "b"}]}            all lines
-- Rejected as a whole if the sky changed since p_version, or anything is
-- out of bounds, unknown, or in another space.
create function public.world_save_sky(p_sky jsonb, p_version integer)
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
          or (c ->> 'dated') !~ '^\d{4}-\d{2}-\d{2}$')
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

  insert into public.world_constellations as c (id, space_id, name, description, dated, created_by)
  select (e ->> 'id')::uuid, v_space, btrim(e ->> 'name'), nullif(btrim(coalesce(e ->> 'description', '')), ''),
         (e ->> 'dated')::date, v_uid
  from pg_catalog.jsonb_array_elements(v_consts) e
  on conflict (id) do update
    set name = excluded.name, description = excluded.description, dated = excluded.dated, updated_at = now()
    where c.space_id = v_space
      and (c.name, c.description, c.dated) is distinct from (excluded.name, excluded.description, excluded.dated);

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
  perform public.world_event(v_space, v_uid, 'sky_saved', null,
    jsonb_build_object('placed', pg_catalog.jsonb_array_length(v_stars), 'constellations', v_named));
  perform public.world_bump(v_space, v_uid, 'constellations', v_named, true);
  return public.world_snapshot(v_space);
end;
$$;

-- Earlier history, newest first.
create function public.world_history(p_before bigint default null, p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_id();
begin
  if v_space is null then
    raise exception 'world:not_member' using errcode = 'insufficient_privilege';
  end if;
  return coalesce((
    select jsonb_agg(e.j order by e.id desc) from (
      select v.id, jsonb_build_object('id', v.id, 'kind', v.kind, 'actor_id', v.actor_id, 'subject', v.subject,
        'data', v.data, 'version', v.version, 'created_at', v.created_at) as j
      from public.world_events v
      where v.space_id = v_space and (p_before is null or v.id < p_before)
      order by v.id desc
      limit greatest(1, least(coalesce(p_limit, 30), 100))) e), '[]'::jsonb);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'world_state()', 'world_plant(text, integer, text)', 'world_water(uuid)', 'world_collect_dew()',
    'world_move_plant(uuid, text, integer)', 'world_remove_plant(uuid)', 'world_buy_decoration(text)',
    'world_arrange(jsonb, integer)', 'world_personalize_star(uuid, text, text, date, text)',
    'world_save_sky(jsonb, integer)', 'world_history(bigint, integer)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- ================================================================== 6. Live

create or replace function public.realtime_topic_space(p_topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_topic ~ '^(board|jar|together|world):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substring(p_topic from position(':' in p_topic) + 1)::uuid
  end;
$$;

-- Only "something changed" and the new version: clients re-read world_state().
create function public.announce_world_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('kind', new.kind, 'version', new.version),
    'changed',
    'world:' || new.space_id::text,
    true);
  return null;
end;
$$;
revoke execute on function public.announce_world_change() from public, anon, authenticated;

create trigger announce_change
  after insert on public.world_events
  for each row execute function public.announce_world_change();

-- ============================================================= Catalog data

insert into public.world_settings (key, value, description) values
  ('time', '{"day_starts": 6, "evening_starts": 17, "night_starts": 20}',
   'Hours (in couple_spaces.day_timezone) when day, evening and night begin.'),
  ('starter', '{"dew": 60, "seeds": {"tulip-red": 2, "tulip-yellow": 1}, "decorations": ["bench-garden"]}',
   'What a new world starts with.'),
  ('daily_water', '{"dew": 10, "xp": 10}',
   'Reward for the day''s first watering (the daily "water" activity).'),
  ('daily_care', '{"base": 5, "per_mature": 2, "cap": 20, "xp": 10}',
   'Collecting dew: base + per_mature × mature plants, at most cap; plus xp.');

-- xp_required(n) = 50 · n · (n − 1)
insert into public.world_levels (level, xp_required)
select n, 50 * n * (n - 1) from generate_series(1, 20) as n;

insert into public.world_achievements (id, counter, threshold, reward, secret, sort) values
  ('first-sprout',      'plants_planted',       1,   '{"xp": 20, "dew": 10}', false, 10),
  ('green-thumbs',      'plants_planted',       10,  '{"xp": 50, "dew": 25}', false, 11),
  ('first-watering',    'waterings',            1,   '{"xp": 10}', false, 20),
  ('devoted-gardeners', 'waterings',            50,  '{"xp": 80, "dew": 40, "star": {"special": true, "style": "binary"}}', false, 21),
  ('first-bloom',       'plants_matured',       1,   '{"xp": 40, "dew": 20, "star": {"special": false, "style": "ordinary"}}', false, 30),
  ('blooming-five',     'plants_matured',       5,   '{"xp": 60, "dew": 30, "star": {"special": false, "style": "ordinary"}}', false, 31),
  ('three-varieties',   'species_grown',        3,   '{"xp": 60, "dew": 30, "star": {"special": false, "style": "ordinary"}}', false, 40),
  ('florilegium',       'species_grown',        10,  '{"xp": 150, "dew": 80, "star": {"special": true, "style": "crowned"}}', false, 41),
  ('dew-gatherers',     'dew_collected',        200, '{"xp": 50, "star": {"special": false, "style": "ordinary"}}', false, 50),
  ('first-decoration',  'decorations_placed',   1,   '{"xp": 20, "dew": 10}', false, 60),
  ('first-challenge',   'challenges_completed', 1,   '{"xp": 40, "star": {"special": false, "style": "ordinary"}}', false, 70),
  ('level-3',           'level',                3,   '{"dew": 30, "star": {"special": false, "style": "ordinary"}}', false, 80),
  ('level-5',           'level',                5,   '{"dew": 50, "star": {"special": true, "style": "nova"}}', false, 81),
  ('level-9',           'level',                9,   '{"dew": 90, "star": {"special": true, "style": "moon"}}', false, 82),
  ('first-constellation', 'constellations',     1,   '{"xp": 30, "dew": 15}', false, 90),
  ('grove-wanderer',    'grove_discoveries',    3,   '{"xp": 80, "star": {"special": true, "style": "comet"}}', true, 100);

insert into public.world_locations (id, sort, requirement) values
  ('meadow',    1, '{}'),
  ('grove',     2, '{"level": 5, "achievements": ["first-bloom"]}'),
  ('sanctuary', 3, '{"level": 9, "achievements": ["grove-wanderer"]}');

insert into public.world_plots (id, location_id, kind, capacity, requirement, sort) values
  ('meadow-bed-1',   'meadow', 'bed',     5, '{}',            1),
  ('meadow-bed-2',   'meadow', 'bed',     5, '{}',            2),
  ('meadow-bed-3',   'meadow', 'bed',     4, '{"level": 2}',  3),
  ('meadow-pond',    'meadow', 'pond',    3, '{"level": 2}',  4),
  ('meadow-orchard', 'meadow', 'orchard', 2, '{"level": 3}',  5),
  ('meadow-bed-4',   'meadow', 'bed',     4, '{"level": 4}',  6);

insert into public.world_decor_slots (id, location_id, accepts, requirement, sort) values
  ('meadow-porch',      'meadow', array['bench', 'lantern', 'furniture'],                     '{}',           1),
  ('meadow-path-1',     'meadow', array['stones', 'lantern', 'arch'],                          '{}',           2),
  ('meadow-path-2',     'meadow', array['stones', 'lantern'],                                  '{}',           3),
  ('meadow-gate',       'meadow', array['arch', 'fence'],                                      '{}',           4),
  ('meadow-lawn-1',     'meadow', array['bench', 'swing', 'statue', 'furniture', 'fountain'], '{}',           5),
  ('meadow-lawn-2',     'meadow', array['bench', 'statue', 'furniture', 'fountain'],          '{}',           6),
  ('meadow-oak',        'meadow', array['swing', 'birdhouse', 'lantern'],                      '{}',           7),
  ('meadow-fence-line', 'meadow', array['fence'],                                              '{}',           8),
  ('meadow-pond-edge',  'meadow', array['pond', 'statue', 'bench'],                            '{"level": 2}', 9),
  ('meadow-pond-water', 'meadow', array['pond'],                                               '{"level": 2}', 10),
  ('meadow-corner',     'meadow', array['birdhouse', 'statue', 'lantern'],                     '{"level": 2}', 11),
  ('meadow-centre',     'meadow', array['fountain', 'statue'],                                 '{"level": 3}', 12);

insert into public.world_species (id, category, rarity, seed_cost, plot_kinds, stages, care_per_water, passive_hours, mature_reward, requirement, sort) values
  ('tulip-red',    'tulip',     'common',   10, array['bed'],     '[{"care": 2, "hours": 12}, {"care": 5, "hours": 48}]',                          1, 48, '{"xp": 15, "dew": 5}',  '{}',           1),
  ('tulip-pink',   'tulip',     'common',   10, array['bed'],     '[{"care": 2, "hours": 12}, {"care": 5, "hours": 48}]',                          1, 48, '{"xp": 15, "dew": 5}',  '{}',           2),
  ('tulip-yellow', 'tulip',     'common',   10, array['bed'],     '[{"care": 2, "hours": 12}, {"care": 5, "hours": 48}]',                          1, 48, '{"xp": 15, "dew": 5}',  '{}',           3),
  ('tulip-white',  'tulip',     'common',   12, array['bed'],     '[{"care": 2, "hours": 12}, {"care": 5, "hours": 48}]',                          1, 48, '{"xp": 15, "dew": 5}',  '{}',           4),
  ('tulip-purple', 'tulip',     'common',   12, array['bed'],     '[{"care": 2, "hours": 12}, {"care": 5, "hours": 48}]',                          1, 48, '{"xp": 15, "dew": 5}',  '{}',           5),
  ('daisy',        'daisy',     'common',   10, array['bed'],     '[{"care": 2, "hours": 12}, {"care": 4, "hours": 36}]',                          1, 48, '{"xp": 12, "dew": 4}',  '{}',           6),
  ('lavender',     'lavender',  'common',   15, array['bed'],     '[{"care": 2, "hours": 18}, {"care": 5, "hours": 60}]',                          1, 48, '{"xp": 18, "dew": 6}',  '{}',           7),
  ('sunflower',    'sunflower', 'uncommon', 25, array['bed'],     '[{"care": 3, "hours": 24}, {"care": 7, "hours": 72}]',                          1, 48, '{"xp": 25, "dew": 8}',  '{"level": 2}', 8),
  ('hydrangea',    'hydrangea', 'uncommon', 30, array['bed'],     '[{"care": 3, "hours": 24}, {"care": 7, "hours": 72}]',                          1, 48, '{"xp": 25, "dew": 10}', '{"level": 2}', 9),
  ('rose-white',   'rose',      'uncommon', 30, array['bed'],     '[{"care": 3, "hours": 24}, {"care": 7, "hours": 72}, {"care": 14, "hours": 240}]', 1, 48, '{"xp": 30, "dew": 10}', '{}',           10),
  ('rose-blue',    'rose',      'rare',     60, array['bed'],     '[{"care": 4, "hours": 36}, {"care": 9, "hours": 96}, {"care": 18, "hours": 336}]', 1, 48, '{"xp": 40, "dew": 15}', '{"level": 3}', 11),
  ('lotus-white',  'lotus',     'rare',     50, array['pond'],    '[{"care": 3, "hours": 24}, {"care": 8, "hours": 96}, {"care": 16, "hours": 288}]', 1, 48, '{"xp": 35, "dew": 12}', '{"level": 2}', 12),
  ('lotus-pink',   'lotus',     'rare',     50, array['pond'],    '[{"care": 3, "hours": 24}, {"care": 8, "hours": 96}, {"care": 16, "hours": 288}]', 1, 48, '{"xp": 35, "dew": 12}', '{"level": 2}', 13),
  ('camellia',     'shrub',     'uncommon', 35, array['orchard'], '[{"care": 4, "hours": 48}, {"care": 10, "hours": 120}]',                        1, 48, '{"xp": 30, "dew": 10}', '{"level": 3}', 14),
  ('cherry-tree',  'tree',      'rare',     60, array['orchard'], '[{"care": 5, "hours": 72}, {"care": 12, "hours": 168}, {"care": 24, "hours": 504}]', 1, 36, '{"xp": 50, "dew": 20}', '{"level": 4}', 15);

insert into public.world_decor_types (id, category, rarity, cost, requirement, sort) values
  ('bench-garden',      'bench',     'common',   30,  '{}',           1),
  ('bench-carved',      'bench',     'uncommon', 80,  '{"level": 3}', 2),
  ('swing-oak',         'swing',     'uncommon', 90,  '{"level": 2}', 3),
  ('lantern-brass',     'lantern',   'common',   35,  '{}',           4),
  ('lantern-paper',     'lantern',   'common',   40,  '{}',           5),
  ('fountain-stone',    'fountain',  'rare',     180, '{"level": 4}', 6),
  ('arch-roses',        'arch',      'uncommon', 110, '{"level": 3}', 7),
  ('stones-mossy',      'stones',    'common',   30,  '{}',           8),
  ('birdhouse-cottage', 'birdhouse', 'common',   45,  '{}',           9),
  ('statue-hare',       'statue',    'uncommon', 70,  '{"level": 2}', 10),
  ('fence-picket',      'fence',     'common',   35,  '{}',           11),
  ('pond-lilypads',     'pond',      'common',   40,  '{"level": 2}', 12),
  ('pond-footbridge',   'pond',      'uncommon', 120, '{"level": 3}', 13),
  ('table-bistro',      'furniture', 'uncommon', 75,  '{"level": 2}', 14),
  ('chair-wicker',      'furniture', 'common',   45,  '{}',           15);

insert into public.world_challenge_templates (id, metric, target, reward, weight) values
  ('water-together', 'waterings',        14, '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1),
  ('new-seeds',      'plants_planted',   4,  '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1),
  ('blossoms',       'plants_matured',   3,  '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1),
  ('gather-dew',     'dew_collected',    60, '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1),
  ('daily-rhythm',   'daily_activities', 8,  '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1);

-- ======================================================= 7. delete_my_account
-- As in 20261222120000_home_layouts.sql, plus: with p_delete_content, the
-- star messages this person wrote are cleared (the world itself stays).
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
