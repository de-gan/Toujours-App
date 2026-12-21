-- Our Little World · The Heartwood: growth and progression.
--
-- The ancient tree at the heart of the Moonlit Grove (HW-1). It opens the
-- first time either partner acts in the world after the Grove opens
-- (level 5 + first-bloom, HW-3), and from then on it only grows.
--
-- Growth (never shown as a number, never spent):
--   effective growth = recorded growth + (days since it opened / passive_every)
-- Recorded growth comes from qualifying actions across the world, each a row
-- in world_heartwood_growth with a unique claim key, so nothing counts twice:
--   - each day's activities (water, collect dew, discover, the puzzle, the
--     Grove's find) once each, and each partner's light at the tree;
--   - blooms, the day's planting, a sky visitor (limited per day);
--   - achievements, levels, restored rooms, weekly challenges (once each).
-- Daily sources share a daily cap (setting heartwood.daily_cap); one-off
-- milestones are not capped. Doing different things grows the tree more
-- than repeating one: each daily source counts once (or a few times) a day.
--
-- Stages (world_heartwood_stages) and milestones (world_heartwood_milestones)
-- are catalog rows: a growth threshold, a minimum age in days (so it can't
-- be rushed) and the usual requirement shape (achievements unlock special
-- milestones). They settle lazily (world_begin, and after each growth), are
-- paid once each by claim key (heartwood:stage:n, heartwood:<milestone>),
-- and are kept for ever. Stage achievements grant the stars.
--
-- New: heartwood_light() (once per person per day) and heartwood_find(spot)
-- (the Grove's own daily find, claim daily:<day>:grove). Weekly challenge
-- templates gain a requirement, so Heartwood weeks are only picked once the
-- tree exists. A fifth star style, heartwood (HW-9), for stage 5's star.

-- ====================================================== 1. Checks and lists

create or replace function public.world_counter_valid(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p in ('plants_planted', 'waterings', 'plants_matured', 'species_grown', 'dew_collected',
               'decorations_placed', 'level', 'challenges_completed', 'daily_activities',
               'discoveries', 'grove_discoveries', 'constellations',
               'rare_finds', 'locations', 'celestials',
               'roses_bloomed', 'night_waterings', 'night_finds', 'minigames',
               'projects_done', 'rooms_restored', 'fires_lit', 'furnishings_bought',
               'bouquets_found', 'tables_shared', 'keepsakes_found', 'notes_left',
               'heartwood_stage', 'heartwood_lights', 'heartwood_milestones');
$$;

alter table public.world_events drop constraint world_events_kind_check;
alter table public.world_events add constraint world_events_kind_check check (kind in (
  'world_created', 'planted', 'watered', 'bloomed', 'flourished', 'moved', 'removed', 'dew_collected',
  'purchased', 'arranged', 'level_up', 'achievement', 'star_earned', 'star_updated', 'sky_saved',
  'challenge_completed', 'discovered', 'celestial_found', 'constellation_updated',
  'puzzle_solved', 'cosmetic_bought', 'cosmetic_used',
  'room_opened', 'renovation_started', 'renovated', 'room_restored', 'house_finished', 'fire_lit',
  'furnishing_bought', 'house_arranged',
  'flowers_arranged', 'bouquet_found', 'note_left', 'tea_made', 'table_set', 'keepsake_found',
  'heartwood_opened', 'heartwood_lit', 'heartwood_milestone', 'heartwood_stage'));

alter table public.world_ledger drop constraint world_ledger_reason_check;
alter table public.world_ledger add constraint world_ledger_reason_check
  check (reason in ('starter', 'daily', 'bloom', 'achievement', 'challenge', 'purchase', 'seed', 'level', 'renovation', 'house', 'heartwood'));

-- The Grove's find is the fifth daily activity (the same tracker, HW-5).
alter table public.world_day_activities drop constraint world_day_activities_activity_check;
alter table public.world_day_activities add constraint world_day_activities_activity_check
  check (activity in ('water', 'care', 'discovery', 'challenge', 'grove'));

alter table public.world_achievements drop constraint world_achievements_category_check;
alter table public.world_achievements add constraint world_achievements_category_check
  check (category in ('garden', 'care', 'discovery', 'sky', 'together', 'world', 'home', 'heartwood'));

alter table public.world_challenge_templates drop constraint world_challenge_templates_metric_check;
alter table public.world_challenge_templates add constraint world_challenge_templates_metric_check
  check (metric in ('plants_planted', 'waterings', 'plants_matured', 'dew_collected', 'daily_activities', 'discoveries', 'minigames',
                    'heartwood_lights', 'grove_discoveries'));
-- What a world must have before this week's challenge can be this one.
alter table public.world_challenge_templates
  add column requirement jsonb not null default '{}' check (public.world_requirement_valid(requirement));

alter table public.world_stars drop constraint world_stars_style_check;
alter table public.world_stars add constraint world_stars_style_check
  check (style in ('ordinary', 'binary', 'nova', 'comet', 'crowned', 'moon', 'bloom', 'aurora', 'heartwood'));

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
                and (p -> 'star' ->> 'style') in ('ordinary', 'binary', 'nova', 'comet', 'crowned', 'moon', 'bloom', 'aurora', 'heartwood')
                and ((p -> 'star' ->> 'style') = 'ordinary') = not (p -> 'star' ->> 'special')::boolean end
  end;
$$;

-- ================================================================ 2. Catalog

-- The five stages. Stage 1 is where the tree starts.
create table public.world_heartwood_stages (
  stage       smallint primary key check (stage between 1 and 5),
  -- Effective growth needed.
  growth      integer  not null check (growth between 0 and 1000000),
  -- Days since the Heartwood opened (the space's calendar).
  min_days    integer  not null check (min_days between 0 and 3650),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  -- Dew and XP; the stars come with the stage achievements.
  reward      jsonb    not null default '{}' check (public.world_reward_valid(reward) and not reward ? 'star'),
  constraint world_heartwood_stages_first check (stage <> 1 or (growth = 0 and min_days = 0 and requirement = '{}'::jsonb))
);

-- The smaller changes: each one permanent, drawn by the scene under its id.
-- Reached once the tree is at `stage` (or beyond), with this much growth, this
-- old, and its requirement met.
create table public.world_heartwood_milestones (
  id          text     primary key check (public.world_id_valid(id)),
  stage       smallint not null references public.world_heartwood_stages (stage),
  growth      integer  not null check (growth between 0 and 1000000),
  min_days    integer  not null default 0 check (min_days between 0 and 3650),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  reward      jsonb    not null default '{}' check (public.world_reward_valid(reward) and not reward ? 'star'),
  sort        smallint not null
);
create index world_heartwood_milestones_stage_idx on public.world_heartwood_milestones (stage);

-- What feeds the tree, how much, and how often a day.
create table public.world_heartwood_sources (
  id      text     primary key check (public.world_id_valid(id)),
  amount  smallint not null check (amount between 1 and 50),
  -- Counted at most this many times a day (a claim key also counts once ever).
  per_day smallint not null check (per_day between 1 and 20),
  -- Shares the daily cap (heartwood.daily_cap). One-off milestones don't.
  capped  boolean  not null,
  sort    smallint not null
);

-- ================================================================== 3. State

create table public.world_heartwood (
  space_id   uuid        primary key references public.worlds (space_id) on delete cascade,
  opened_at  timestamptz not null default now(),
  -- The space's day it opened: ages and passive growth count from here.
  opened_on  date        not null,
  opened_by  uuid        references auth.users (id) on delete set null,
  -- Recorded growth (passive growth is added on read). Only ever rises.
  growth     integer     not null default 0 check (growth between 0 and 1000000),
  -- Only ever rises.
  stage      smallint    not null default 1 references public.world_heartwood_stages (stage),
  stage_at   timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Every contribution, by whom: also what makes each one count only once.
create table public.world_heartwood_growth (
  id         bigint      generated always as identity primary key,
  space_id   uuid        not null references public.world_heartwood (space_id) on delete cascade,
  source     text        not null references public.world_heartwood_sources (id),
  claim_key  text        not null check (char_length(claim_key) between 1 and 120),
  user_id    uuid        references auth.users (id) on delete set null,
  -- 0 once the day's cap is reached (the claim is still used).
  amount     smallint    not null check (amount >= 0),
  day        date        not null,
  created_at timestamptz not null default now(),
  constraint world_heartwood_growth_once unique (space_id, claim_key)
);
create index world_heartwood_growth_day_idx on public.world_heartwood_growth (space_id, day);
create index world_heartwood_growth_source_idx on public.world_heartwood_growth (source);

create table public.world_heartwood_reached (
  space_id     uuid        not null references public.world_heartwood (space_id) on delete cascade,
  milestone_id text        not null references public.world_heartwood_milestones (id),
  reached_at   timestamptz not null default now(),
  -- Whose action it came with (shown as "together"; kept for the history).
  reached_by   uuid        references auth.users (id) on delete set null,
  primary key (space_id, milestone_id)
);
create index world_heartwood_reached_milestone_idx on public.world_heartwood_reached (milestone_id);

-- ============================================================ RLS and grants

do $$
declare
  t text;
begin
  foreach t in array array['world_heartwood_stages', 'world_heartwood_milestones', 'world_heartwood_sources'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can read the world catalog" on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['world_heartwood', 'world_heartwood_growth', 'world_heartwood_reached'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can view their world" on public.%I for select to authenticated using (public.is_space_member(space_id))', t);
  end loop;
end;
$$;

-- ============================================================= 4. Functions

-- Recorded growth plus the gentle growth of time.
create function public.world_heartwood_effective(p_space uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select h.growth + greatest(public.space_today(p_space) - h.opened_on, 0)
                    / greatest(coalesce((public.world_setting('heartwood') ->> 'passive_every')::int, 2), 1)
  from public.world_heartwood h
  where h.space_id = p_space;
$$;

-- Opens the Heartwood once the Grove is open, then reaches every stage and
-- milestone now due, paying each once. Rewards can unlock achievements,
-- which feed the tree again: it repeats until nothing more is due. Growth
-- added meanwhile (inside a reward) waits for the next round instead of
-- settling again (the transaction-local flag).
create function public.world_heartwood_settle(p_space uuid, p_actor uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_today  date := public.space_today(p_space);
  v_growth int;
  v_days   int;
  v_stage  smallint;
  v_opened date;
  v_more   boolean;
  v_round  int := 0;
  s        record;
  m        record;
begin
  if coalesce(current_setting('world.heartwood_settling', true), '') = 'on' then
    return;
  end if;
  perform set_config('world.heartwood_settling', 'on', true);

  if not exists (select 1 from public.world_heartwood h where h.space_id = p_space)
     and exists (select 1 from public.world_locations l
                 where l.id = 'grove' and public.world_requirement_met(p_space, l.requirement)) then
    insert into public.world_heartwood (space_id, opened_on, opened_by)
    values (p_space, v_today, p_actor)
    on conflict (space_id) do nothing;
    if found then
      perform public.world_event(p_space, p_actor, 'heartwood_opened', 'grove', '{}'::jsonb);
      perform public.world_bump(p_space, p_actor, 'heartwood_stage', 1, true);
    end if;
  end if;

  loop
    select h.stage, h.opened_on into v_stage, v_opened from public.world_heartwood h where h.space_id = p_space;
    exit when not found;
    v_round := v_round + 1;
    exit when v_round > 40;
    v_growth := public.world_heartwood_effective(p_space);
    v_days := v_today - v_opened;
    v_more := false;

    select x.stage, x.reward into s
    from public.world_heartwood_stages x
    where x.stage = v_stage + 1
      and v_growth >= x.growth and v_days >= x.min_days
      and public.world_requirement_met(p_space, x.requirement);
    if found then
      update public.world_heartwood h set stage = s.stage, stage_at = now(), updated_at = now() where h.space_id = p_space;
      v_stage := s.stage;
      perform public.world_event(p_space, p_actor, 'heartwood_stage', s.stage::text, '{}'::jsonb);
      perform public.world_grant(p_space, p_actor, coalesce((s.reward ->> 'dew')::int, 0),
        coalesce((s.reward ->> 'xp')::int, 0), 'heartwood', 'heartwood:stage:' || s.stage, s.stage::text);
      perform public.world_bump(p_space, p_actor, 'heartwood_stage', s.stage, true);
      v_more := true;
    end if;

    for m in
      select x.id, x.stage, x.reward
      from public.world_heartwood_milestones x
      where x.stage <= v_stage
        and v_growth >= x.growth and v_days >= x.min_days
        and not exists (select 1 from public.world_heartwood_reached r where r.space_id = p_space and r.milestone_id = x.id)
        and public.world_requirement_met(p_space, x.requirement)
      order by x.sort, x.id
    loop
      insert into public.world_heartwood_reached (space_id, milestone_id, reached_by)
      values (p_space, m.id, p_actor)
      on conflict do nothing;
      continue when not found;
      perform public.world_event(p_space, p_actor, 'heartwood_milestone', m.id, jsonb_build_object('stage', m.stage));
      perform public.world_grant(p_space, p_actor, coalesce((m.reward ->> 'dew')::int, 0),
        coalesce((m.reward ->> 'xp')::int, 0), 'heartwood', 'heartwood:' || m.id, m.id);
      perform public.world_bump(p_space, p_actor, 'heartwood_milestones', 1, false);
      v_more := true;
    end loop;

    exit when not v_more;
  end loop;

  perform set_config('world.heartwood_settling', 'off', true);
end;
$$;

-- Records one contribution: once per claim key, at most per_day times a day
-- for its source, and for daily sources within the day's cap. Returns the
-- growth it added (0 if none). Nothing before the Heartwood exists.
create function public.world_heartwood_add(p_space uuid, p_actor uuid, p_source text, p_claim text)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_today  date := public.space_today(p_space);
  v_amount int;
  v_used   int;
  v_id     bigint;
  src      record;
begin
  if not exists (select 1 from public.world_heartwood h where h.space_id = p_space) then
    return 0;
  end if;
  select x.amount, x.per_day, x.capped into src from public.world_heartwood_sources x where x.id = p_source;
  if not found or p_claim is null then
    return 0;
  end if;
  if exists (select 1 from public.world_heartwood_growth g where g.space_id = p_space and g.claim_key = p_claim) then
    return 0;
  end if;
  if (select count(*) from public.world_heartwood_growth g
      where g.space_id = p_space and g.day = v_today and g.source = p_source) >= src.per_day then
    return 0;
  end if;

  v_amount := src.amount;
  if src.capped then
    select coalesce(sum(g.amount), 0) into v_used
    from public.world_heartwood_growth g
    join public.world_heartwood_sources x on x.id = g.source
    where g.space_id = p_space and g.day = v_today and x.capped;
    v_amount := greatest(least(v_amount, coalesce((public.world_setting('heartwood') ->> 'daily_cap')::int, 12) - v_used), 0);
  end if;

  insert into public.world_heartwood_growth (space_id, source, claim_key, user_id, amount, day)
  values (p_space, p_source, p_claim, p_actor, v_amount, v_today)
  on conflict on constraint world_heartwood_growth_once do nothing
  returning id into v_id;
  if v_id is null then
    return 0;
  end if;
  if v_amount > 0 then
    update public.world_heartwood h
    set growth = least(h.growth + v_amount, 1000000), updated_at = now()
    where h.space_id = p_space;
    perform public.world_heartwood_settle(p_space, p_actor);
  end if;
  return v_amount;
end;
$$;

-- The day's activities feed the tree, each once a day.
create function public.world_heartwood_on_activity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_source text := case new.activity
    when 'water' then 'water' when 'care' then 'dew' when 'discovery' then 'discovery'
    when 'challenge' then 'puzzle' when 'grove' then 'grove-find' end;
begin
  if v_source is not null then
    perform public.world_heartwood_add(new.space_id, new.user_id, v_source, v_source || ':' || new.day);
  end if;
  return null;
end;
$$;

create trigger world_day_activities_heartwood
  after insert on public.world_day_activities
  for each row execute function public.world_heartwood_on_activity();

-- What else feeds it, read from the history (no action had to change).
create function public.world_heartwood_on_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_today date := public.space_today(new.space_id);
begin
  if new.kind = 'bloomed' then
    perform public.world_heartwood_add(new.space_id,
      (select p.planted_by from public.world_plants p where p.id = (new.data ->> 'plant')::uuid),
      'bloom', 'bloom:' || coalesce(new.data ->> 'plant', new.id::text));
  elsif new.kind = 'planted' then
    perform public.world_heartwood_add(new.space_id, new.actor_id, 'planting', 'planting:' || v_today);
  elsif new.kind = 'celestial_found' then
    perform public.world_heartwood_add(new.space_id, new.actor_id, 'sky-visitor', 'sky-visitor:' || v_today);
  elsif new.kind = 'challenge_completed' then
    perform public.world_heartwood_add(new.space_id, new.actor_id, 'challenge',
      'challenge:' || coalesce(new.data ->> 'week', new.subject));
  elsif new.kind = 'room_restored' then
    perform public.world_heartwood_add(new.space_id, new.actor_id, 'room', 'room:' || new.subject);
  elsif new.kind = 'level_up' then
    perform public.world_heartwood_add(new.space_id, new.actor_id, 'level', 'level:' || new.subject);
  elsif new.kind = 'achievement'
        and not exists (select 1 from public.world_achievements a where a.id = new.subject and a.category = 'heartwood') then
    perform public.world_heartwood_add(new.space_id, new.actor_id, 'achievement', 'achievement:' || new.subject);
  end if;
  return null;
end;
$$;

create trigger world_events_heartwood
  after insert on public.world_events
  for each row
  when (new.kind in ('bloomed', 'planted', 'celestial_found', 'challenge_completed', 'room_restored', 'level_up', 'achievement'))
  execute function public.world_heartwood_on_event();

-- The Grove's find today: like the Meadow's, a weighted choice that depends
-- only on the space and the day, among Grove finds the world has opened.
create function public.world_today_grove_find(p_space uuid)
returns table (id text, spot text, phases text[], reward jsonb, seed text)
language sql
stable
set search_path = ''
as $$
  with today as (select public.space_today(p_space)::text as day)
  select d.id,
         d.spots[1 + floor(public.world_hash_unit(p_space::text || ':grove-spot:' || t.day) * cardinality(d.spots))::int],
         d.phases, d.reward, d.seed
  from public.world_discoveries d
  cross join today t
  where d.weight > 0 and d.location_id = 'grove' and public.world_requirement_met(p_space, d.requirement)
  order by -ln(public.world_hash_unit(p_space::text || ':grove:' || d.id || ':' || t.day)) / d.weight, d.id
  limit 1;
$$;

-- The Heartwood as its members see it; null before it opens. No growth
-- numbers (HW-7): only whether the next stage is near.
create function public.world_snapshot_heartwood(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_today  date := public.space_today(p_space);
  v_growth int;
  v_next   int;
  h        record;
  f        record;
  v_found  record;
begin
  select * into h from public.world_heartwood x where x.space_id = p_space;
  if not found then
    return null;
  end if;
  v_growth := public.world_heartwood_effective(p_space);
  select x.growth into v_next from public.world_heartwood_stages x where x.stage = h.stage + 1;
  select * into f from public.world_today_grove_find(p_space);
  select a.user_id, a.completed_at into v_found
  from public.world_day_activities a where a.space_id = p_space and a.day = v_today and a.activity = 'grove';

  return jsonb_build_object(
    'opened_at', h.opened_at,
    'opened_by', h.opened_by,
    'days', v_today - h.opened_on,
    'stage', h.stage,
    'stage_at', h.stage_at,
    'near', v_next is not null
            and v_growth >= ceil(v_next * coalesce((public.world_setting('heartwood') ->> 'near')::numeric, 0.85)),
    'milestones', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.milestone_id, 'by', r.reached_by, 'at', r.reached_at) order by r.reached_at, m.sort)
      from public.world_heartwood_reached r
      join public.world_heartwood_milestones m on m.id = r.milestone_id
      where r.space_id = p_space), '[]'::jsonb),
    'lights', coalesce((
      select jsonb_agg(jsonb_build_object('by', g.user_id, 'at', g.created_at) order by g.created_at)
      from public.world_heartwood_growth g
      where g.space_id = p_space and g.day = v_today and g.source = 'light'), '[]'::jsonb),
    'find', case when f.id is null then null else jsonb_build_object(
      'id', f.id, 'spot', f.spot, 'phases', to_jsonb(f.phases),
      'found', v_found.completed_at is not null, 'found_by', v_found.user_id, 'found_at', v_found.completed_at) end,
    -- Who helped lately, for a gentle history (never totals).
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('source', x.source, 'by', x.user_id, 'at', x.created_at) order by x.id desc)
      from (select g.id, g.source, g.user_id, g.created_at from public.world_heartwood_growth g
            where g.space_id = p_space and g.amount > 0 order by g.id desc limit 12) x), '[]'::jsonb));
end;
$$;

create or replace function public.world_snapshot(p_space uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select public.world_snapshot_progress(p_space)
         || jsonb_build_object('house', public.world_snapshot_house(p_space),
                               'heartwood', public.world_snapshot_heartwood(p_space));
$$;

-- Every action and read also settles the Heartwood (opening it, and what
-- time alone made due).
create or replace function public.world_begin()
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
  perform public.world_house_settle(v_space);
  perform public.world_heartwood_settle(v_space, (select auth.uid()));
  return v_space;
end;
$$;

-- The week's challenge, now only among those the world can take part in.
create or replace function public.world_prepare(p_space uuid)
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
    where t.weight > 0 and public.world_requirement_met(p_space, t.requirement)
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

-- A star's words and look, as before; the Heartwood's look stays its own
-- star's (it can't be chosen for another).
create or replace function public.world_edit_star(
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
     or (p_style is not null and p_style not in ('binary', 'nova', 'comet', 'crowned', 'moon', 'bloom', 'aurora', 'heartwood')) then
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
  if p_style = 'heartwood' and s.style <> 'heartwood' then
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

do $$
declare
  f text;
begin
  foreach f in array array[
    'world_counter_valid(text)', 'world_reward_valid(jsonb)',
    'world_heartwood_effective(uuid)', 'world_heartwood_settle(uuid, uuid)',
    'world_heartwood_add(uuid, uuid, text, text)', 'world_heartwood_on_activity()', 'world_heartwood_on_event()',
    'world_today_grove_find(uuid)', 'world_snapshot_heartwood(uuid)', 'world_snapshot(uuid)',
    'world_begin()', 'world_prepare(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

-- ================================================================ 5. Actions

-- Leaves your light at the tree: once a day for each of you.
create function public.heartwood_light()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_today date := public.space_today(v_space);
begin
  if not exists (select 1 from public.world_heartwood h where h.space_id = v_space) then
    perform public.world_fail('locked');
  end if;
  if exists (select 1 from public.world_heartwood_growth g
             where g.space_id = v_space and g.claim_key = 'light:' || v_today || ':' || v_uid) then
    perform public.world_fail('already_done');
  end if;
  perform public.world_event(v_space, v_uid, 'heartwood_lit', null, '{}'::jsonb);
  perform public.world_bump(v_space, v_uid, 'heartwood_lights', 1, false);
  perform public.world_heartwood_add(v_space, v_uid, 'light', 'light:' || v_today || ':' || v_uid);
  return public.world_snapshot(v_space);
end;
$$;

-- Finds the Grove's thing of the day at its spot: once per world per day,
-- while it is out. Refused alike whether nothing is there or not now.
create function public.heartwood_find(p_spot text)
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
  if not exists (select 1 from public.world_heartwood h where h.space_id = v_space) then
    perform public.world_fail('locked');
  end if;
  if exists (select 1 from public.world_day_activities a
             where a.space_id = v_space and a.day = v_today and a.activity = 'grove') then
    perform public.world_fail('already_claimed');
  end if;

  select * into d from public.world_today_grove_find(v_space);
  if d.id is null or d.spot <> p_spot or not (v_phase = any (d.phases)) then
    perform public.world_fail('not_found');
  end if;

  insert into public.world_day_activities (space_id, day, activity, user_id)
  values (v_space, v_today, 'grove', v_uid);
  perform public.world_event(v_space, v_uid, 'discovered', d.id, jsonb_build_object('spot', d.spot, 'location', 'grove'));
  perform public.world_collect(v_space, v_uid, 'discovery', d.id);
  if d.seed is not null then
    insert into public.world_inventory as i (space_id, species_id, quantity)
    values (v_space, d.seed, 1)
    on conflict (space_id, species_id) do update set quantity = least(i.quantity + 1, 999);
  end if;
  perform public.world_grant(v_space, v_uid, coalesce((d.reward ->> 'dew')::int, 0),
    coalesce((d.reward ->> 'xp')::int, 0), 'daily', 'daily:' || v_today || ':grove', d.id);
  perform public.world_bump(v_space, v_uid, 'discoveries', 1, false);
  perform public.world_bump(v_space, v_uid, 'grove_discoveries', 1, false);
  perform public.world_bump(v_space, v_uid, 'daily_activities', 1, false);
  return public.world_snapshot(v_space);
end;
$$;

revoke execute on function public.heartwood_light() from public, anon;
grant execute on function public.heartwood_light() to authenticated;
revoke execute on function public.heartwood_find(text) from public, anon;
grant execute on function public.heartwood_find(text) to authenticated;

-- ============================================================= Catalog data

insert into public.world_settings (key, value, description) values
  ('heartwood', '{"daily_cap": 12, "passive_every": 2, "near": 0.85}',
   'The Heartwood: growth a day from daily sources at most (daily_cap), one point of growth by itself every passive_every days, and how close (a fraction of the next stage) counts as near.');

-- Draft pacing (HW-6): with both of you visiting most days, about 8 a day.
insert into public.world_heartwood_stages (stage, growth, min_days, requirement, reward) values
  (1, 0,    0,   '{}',            '{}'),
  (2, 60,   10,  '{}',            '{"dew": 40, "xp": 60}'),
  (3, 220,  35,  '{}',            '{"dew": 60, "xp": 100}'),
  (4, 500,  80,  '{}',            '{"dew": 80, "xp": 150}'),
  (5, 1000, 160, '{"level": 10}', '{"dew": 120, "xp": 200}');

insert into public.world_heartwood_sources (id, amount, per_day, capped, sort) values
  ('light',       2, 2, true,  1),
  ('grove-find',  2, 1, true,  2),
  ('water',       1, 1, true,  3),
  ('dew',         1, 1, true,  4),
  ('discovery',   1, 1, true,  5),
  ('puzzle',      1, 1, true,  6),
  ('planting',    1, 1, true,  7),
  ('bloom',       1, 3, true,  8),
  ('sky-visitor', 1, 1, true,  9),
  ('achievement', 2, 5, false, 10),
  ('level',       3, 3, false, 11),
  ('room',        4, 3, false, 12),
  ('challenge',   6, 1, false, 13);

-- Each stage's changes, in the order they come. A milestone at a stage's own
-- threshold appears with the stage. The last five wait for something you did
-- elsewhere in your world.
insert into public.world_heartwood_milestones (id, stage, growth, min_days, requirement, reward, sort) values
  ('first-leaves',       1, 0,    0,   '{}', '{}',                    1),
  ('glowing-stone',      1, 0,    0,   '{}', '{}',                    2),
  ('grass-tufts',        1, 10,   1,   '{}', '{"dew": 5}',            3),
  ('wild-violets',       1, 25,   3,   '{}', '{"dew": 5}',            4),
  ('second-branch',      1, 42,   6,   '{}', '{"dew": 10, "xp": 10}', 5),
  ('sturdy-trunk',       2, 60,   10,  '{}', '{}',                    10),
  ('root-flowers',       2, 85,   13,  '{}', '{"dew": 10}',           11),
  ('first-visitors',     2, 115,  17,  '{}', '{"dew": 10, "xp": 10}', 12),
  ('moss-carpet',        2, 150,  22,  '{}', '{"dew": 10}',           13),
  ('reaching-branches',  2, 185,  28,  '{}', '{"dew": 15, "xp": 15}', 14),
  ('little-pond',        3, 220,  35,  '{}', '{}',                    20),
  ('mushroom-ring',      3, 270,  41,  '{}', '{"dew": 10}',           21),
  ('nesting-birds',      3, 320,  48,  '{}', '{"dew": 15, "xp": 10}', 22),
  ('night-glow',         3, 380,  57,  '{}', '{"dew": 15}',           23),
  ('reed-bank',          3, 440,  68,  '{}', '{"dew": 15, "xp": 15}', 24),
  ('full-canopy',        4, 500,  80,  '{}', '{}',                    30),
  ('fireflies',          4, 580,  92,  '{}', '{"dew": 15}',           31),
  ('rare-blooms',        4, 670,  106, '{}', '{"dew": 15, "xp": 15}', 32),
  ('stone-bench',        4, 770,  122, '{}', '{"dew": 20}',           33),
  ('hanging-lanterns',   4, 880,  140, '{}', '{"dew": 20, "xp": 20}', 34),
  ('golden-crown',       5, 1000, 160, '{}', '{}',                    40),
  ('branch-hollows',     5, 1120, 180, '{}', '{"dew": 20}',           41),
  ('rare-visitors',      5, 1260, 205, '{}', '{"dew": 25, "xp": 20}', 42),
  ('starlit-roots',      5, 1420, 235, '{}', '{"dew": 25}',           43),
  ('heart-of-the-wood',  5, 1600, 270, '{}', '{"dew": 40, "xp": 40}', 44),
  ('wishing-ribbons',    2, 60,   10,  '{"achievements": ["weekly-explorer"]}',     '{"dew": 15}',           50),
  ('cottage-lanterns',   2, 60,   10,  '{"achievements": ["room-of-our-own"]}',     '{"dew": 15}',           51),
  ('moonflowers',        3, 220,  35,  '{"achievements": ["celestial-gardener"]}',  '{"dew": 20, "xp": 15}', 52),
  ('star-blossoms',      3, 220,  35,  '{"achievements": ["star-patterns"]}',       '{"dew": 20, "xp": 15}', 53),
  ('rose-arbour',        4, 500,  80,  '{"achievements": ["rose-collector"]}',      '{"dew": 25, "xp": 20}', 54);

insert into public.world_achievements (id, counter, threshold, reward, secret, sort, category) values
  ('a-little-beginning',  'heartwood_stage',      1,   '{"dew": 20}', false, 120, 'heartwood'),
  ('taking-root',         'heartwood_stage',      2,   '{"star": {"special": false, "style": "ordinary"}}', false, 121, 'heartwood'),
  ('coming-to-life',      'heartwood_stage',      3,   '{"star": {"special": true, "style": "bloom"}}', false, 122, 'heartwood'),
  ('flourishing',         'heartwood_stage',      4,   '{"star": {"special": true, "style": "aurora"}}', false, 123, 'heartwood'),
  ('a-world-of-its-own',  'heartwood_stage',      5,   '{"star": {"special": true, "style": "heartwood"}}', true, 124, 'heartwood'),
  ('kindled',             'heartwood_lights',     30,  '{"dew": 30, "xp": 40}', false, 125, 'heartwood'),
  ('evergreen',           'heartwood_lights',     150, '{"dew": 60, "xp": 60, "star": {"special": false, "style": "ordinary"}}', false, 126, 'heartwood'),
  ('little-wonders',      'heartwood_milestones', 12,  '{"dew": 30, "xp": 40}', false, 127, 'heartwood');

insert into public.world_challenge_templates (id, metric, target, reward, weight, requirement) values
  ('heartwood-lights', 'heartwood_lights',  6, '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1, '{"achievements": ["a-little-beginning"]}'),
  ('grove-finds',      'grove_discoveries', 3, '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1, '{"achievements": ["a-little-beginning"]}');

-- The Grove's finds pay a modest daily reward (HW-5).
update public.world_discoveries set reward = '{"dew": 20, "xp": 20}' where id in ('glow-mushroom', 'firefly-jar');
update public.world_discoveries set reward = '{"dew": 25, "xp": 20}' where id = 'moonstone';
