-- Our Little World · The Heartwood: moments, visitors and secrets.
--
-- Small, optional reasons to visit the Grove (decisions M-1…M-5, approved
-- 2026-12-20). Nothing here can be missed or lost, and nothing repeats for
-- rewards.
--
-- Moments (M-1, M-3). Each day the Grove offers a few moments, the same for
-- both of you: 2 a day at stages 1–2, 3 from stage 3 (setting
-- heartwood.moments, by stage). At most one is a visitor (a creature you have
-- unlocked); the others are glowing dew, a flower to help bloom, or new growth.
-- The choice depends only on the space and its day (like the daily finds), so
-- it never depends on when you log in. Each of you can do each moment once a
-- day, at any time it is out (its phases), without the other online.
--
-- Rewards (M-2). Every moment adds growth for the person who did it (source
-- `moment`, inside the daily cap). A moment's own reward (only glowing dew has
-- one: 10 dew) pays once per world per day, to whoever is first
-- (claim daily:<day>:moment:<id>). Meeting a creature for the first time puts
-- it in the Collection (kind `creature`) and pays its reward once
-- (claim creature:<id>); later meetings only count.
--
-- Secrets (M-4: no hidden path). Four one-time finds for later stages, each
-- found once by either of you and kept for ever (kind `secret`, claim
-- secret:<id>): the hollow's acorn, the nest's feather, the moonflower that
-- opens at night, the stone that shows your first constellation.
--
-- Weekly: two templates, chosen only once the tree can take part. Counters:
-- grove_moments, creatures_met (each meeting), creature_kinds (different
-- ones), grove_secrets.
--
-- New RPCs: heartwood_moment(id) and heartwood_secret(id). They take only an
-- id; the server decides availability, time of day, limits and rewards.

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
               'heartwood_stage', 'heartwood_lights', 'heartwood_milestones',
               'grove_moments', 'creatures_met', 'creature_kinds', 'grove_secrets');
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
  'heartwood_opened', 'heartwood_lit', 'heartwood_milestone', 'heartwood_stage',
  'grove_moment', 'grove_secret'));

alter table public.world_collection drop constraint world_collection_kind_check;
alter table public.world_collection add constraint world_collection_kind_check
  check (kind in ('species', 'decor', 'discovery', 'celestial', 'bouquet', 'keepsake', 'creature', 'secret'));

alter table public.world_challenge_templates drop constraint world_challenge_templates_metric_check;
alter table public.world_challenge_templates add constraint world_challenge_templates_metric_check
  check (metric in ('plants_planted', 'waterings', 'plants_matured', 'dew_collected', 'daily_activities', 'discoveries', 'minigames',
                    'heartwood_lights', 'grove_discoveries', 'grove_moments', 'creatures_met'));

-- ================================================================ 2. Catalog

-- The Grove's creatures. A visitor once its milestone is reached (null: from
-- the start). Its reward is paid the first time you meet it.
create table public.world_grove_creatures (
  id        text     primary key check (public.world_id_valid(id)),
  milestone text     references public.world_heartwood_milestones (id),
  -- Where it may appear (the app draws these places).
  spots     text[]   not null check (cardinality(spots) between 1 and 6 and array_position(spots, null) is null),
  phases    text[]   not null check (cardinality(phases) between 1 and 3 and phases <@ array['day', 'evening', 'night']),
  -- Relative chance of being the day's visitor; 0 retires it.
  weight    smallint not null check (weight between 0 and 1000),
  reward    jsonb    not null default '{}' check (public.world_reward_valid(reward) and not reward ? 'star'),
  sort      smallint not null
);
create index world_grove_creatures_milestone_idx on public.world_grove_creatures (milestone);

-- The other moments: glowing dew, a flower to help bloom, new growth.
create table public.world_grove_moments (
  id        text     primary key check (public.world_id_valid(id)),
  kind      text     not null check (kind in ('dew', 'bloom', 'sprig')),
  milestone text     references public.world_heartwood_milestones (id),
  spots     text[]   not null check (cardinality(spots) between 1 and 6 and array_position(spots, null) is null),
  phases    text[]   not null check (cardinality(phases) between 1 and 3 and phases <@ array['day', 'evening', 'night']),
  weight    smallint not null check (weight between 0 and 1000),
  -- Paid once per world per day, to whoever is first.
  reward    jsonb    not null default '{}' check (public.world_reward_valid(reward) and not reward ? 'star'),
  sort      smallint not null
);
create index world_grove_moments_milestone_idx on public.world_grove_moments (milestone);

-- One-time finds, waiting at a spot once their milestone (and requirement) is reached.
create table public.world_grove_secrets (
  id          text     primary key check (public.world_id_valid(id)),
  milestone   text     not null references public.world_heartwood_milestones (id),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  spot        text     not null check (public.world_id_valid(spot)),
  phases      text[]   not null check (cardinality(phases) between 1 and 3 and phases <@ array['day', 'evening', 'night']),
  reward      jsonb    not null default '{}' check (public.world_reward_valid(reward) and not reward ? 'star'),
  sort        smallint not null
);
create index world_grove_secrets_milestone_idx on public.world_grove_secrets (milestone);

-- ================================================================== 3. State

-- Who did which of the day's moments: each person once per moment per day.
create table public.world_grove_moment_log (
  space_id  uuid        not null references public.world_heartwood (space_id) on delete cascade,
  day       date        not null,
  moment_id text        not null check (public.world_id_valid(moment_id)),
  kind      text        not null check (kind in ('dew', 'bloom', 'sprig', 'visitor')),
  user_id   uuid        not null references auth.users (id) on delete cascade,
  done_at   timestamptz not null default now(),
  primary key (space_id, day, moment_id, user_id)
);
create index world_grove_moment_log_user_idx on public.world_grove_moment_log (user_id);

create table public.world_grove_secrets_found (
  space_id  uuid        not null references public.world_heartwood (space_id) on delete cascade,
  secret_id text        not null references public.world_grove_secrets (id),
  found_by  uuid        references auth.users (id) on delete set null,
  found_at  timestamptz not null default now(),
  primary key (space_id, secret_id)
);
create index world_grove_secrets_found_secret_idx on public.world_grove_secrets_found (secret_id);
create index world_grove_secrets_found_by_idx on public.world_grove_secrets_found (found_by);

-- ============================================================ RLS and grants

do $$
declare
  t text;
begin
  foreach t in array array['world_grove_creatures', 'world_grove_moments', 'world_grove_secrets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can read the world catalog" on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['world_grove_moment_log', 'world_grove_secrets_found'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can view their world" on public.%I for select to authenticated using (public.is_space_member(space_id))', t);
  end loop;
end;
$$;

-- ============================================================= 4. Functions

-- Today's moments: at most one visitor, then the rest, each a weighted
-- choice that depends only on the space and the day, among what the tree
-- has reached. Empty before the Heartwood exists.
create function public.world_today_grove_moments(p_space uuid)
returns table (id text, kind text, spot text, phases text[], rank int)
language sql
stable
set search_path = ''
as $$
  with t as (
    select public.space_today(p_space)::text as day,
           coalesce((public.world_setting('heartwood') -> 'moments' ->> (h.stage - 1))::int, 2) as n
    from public.world_heartwood h
    where h.space_id = p_space
  ),
  reached as (
    select r.milestone_id from public.world_heartwood_reached r where r.space_id = p_space
  ),
  visitor as (
    select c.id, 'visitor'::text as kind, c.spots, c.phases, 0 as rank
    from public.world_grove_creatures c
    cross join t
    where c.weight > 0 and (c.milestone is null or c.milestone in (select milestone_id from reached))
    order by -ln(public.world_hash_unit(p_space::text || ':visitor:' || c.id || ':' || t.day)) / c.weight, c.id
    limit 1
  ),
  others as (
    select m.id, m.kind, m.spots, m.phases,
           row_number() over (
             order by -ln(public.world_hash_unit(p_space::text || ':moment:' || m.id || ':' || t.day)) / m.weight, m.id)::int as rank
    from public.world_grove_moments m
    cross join t
    where m.weight > 0 and (m.milestone is null or m.milestone in (select milestone_id from reached))
  ),
  picked as (
    select v.id, v.kind, v.spots, v.phases, v.rank from visitor v
    union all
    select o.id, o.kind, o.spots, o.phases, o.rank from others o
    where o.rank <= (select t.n from t) - (select count(*) from visitor)
  )
  select p.id, p.kind,
         p.spots[1 + floor(public.world_hash_unit(p_space::text || ':moment-spot:' || p.id || ':' || t.day) * cardinality(p.spots))::int],
         p.phases, p.rank
  from picked p
  cross join t
  order by p.rank, p.id;
$$;

-- The Heartwood as its members see it (as before), with today's moments,
-- the creatures you have met and the secrets that are waiting or found.
-- A waiting secret shows only its spot and when; the app shows a hint.
create or replace function public.world_snapshot_heartwood(p_space uuid)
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
    'moments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'kind', m.kind, 'spot', m.spot, 'phases', to_jsonb(m.phases),
        'done', coalesce((
          select jsonb_agg(jsonb_build_object('by', l.user_id, 'at', l.done_at) order by l.done_at)
          from public.world_grove_moment_log l
          where l.space_id = p_space and l.day = v_today and l.moment_id = m.id), '[]'::jsonb))
        order by m.rank, m.id)
      from public.world_today_grove_moments(p_space) m), '[]'::jsonb),
    'creatures', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.item_id, 'by', c.first_by, 'at', c.first_at, 'count', c.count) order by c.first_at, c.item_id)
      from public.world_collection c
      where c.space_id = p_space and c.kind = 'creature'), '[]'::jsonb),
    'secrets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'spot', s.spot, 'phases', to_jsonb(s.phases),
        'found', x.found_at is not null, 'found_by', x.found_by, 'found_at', x.found_at) order by s.sort, s.id)
      from public.world_grove_secrets s
      left join public.world_grove_secrets_found x on x.space_id = p_space and x.secret_id = s.id
      where x.found_at is not null
         or (exists (select 1 from public.world_heartwood_reached r where r.space_id = p_space and r.milestone_id = s.milestone)
             and public.world_requirement_met(p_space, s.requirement))), '[]'::jsonb),
    -- Who helped lately, for a gentle history (never totals).
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('source', x.source, 'by', x.user_id, 'at', x.created_at) order by x.id desc)
      from (select g.id, g.source, g.user_id, g.created_at from public.world_heartwood_growth g
            where g.space_id = p_space and g.amount > 0 order by g.id desc limit 12) x), '[]'::jsonb));
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['world_counter_valid(text)', 'world_today_grove_moments(uuid)', 'world_snapshot_heartwood(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

-- ================================================================ 5. Actions

-- One of today's moments, by you: once a day each, while it is out.
-- Refused alike whether it isn't today's or isn't out now.
create function public.heartwood_moment(p_moment text)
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
  v_first boolean := false;
  v_reward jsonb;
  m       record;
begin
  if p_moment is null or not public.world_id_valid(p_moment) then
    perform public.world_fail('invalid_input');
  end if;
  if not exists (select 1 from public.world_heartwood h where h.space_id = v_space) then
    perform public.world_fail('locked');
  end if;
  select * into m from public.world_today_grove_moments(v_space) x where x.id = p_moment;
  if not found or not (v_phase = any (m.phases)) then
    perform public.world_fail('not_found');
  end if;

  insert into public.world_grove_moment_log (space_id, day, moment_id, kind, user_id)
  values (v_space, v_today, m.id, m.kind, v_uid)
  on conflict do nothing;
  if not found then
    perform public.world_fail('already_done');
  end if;

  perform public.world_bump(v_space, v_uid, 'grove_moments', 1, false);
  if m.kind = 'visitor' then
    v_first := public.world_collect(v_space, v_uid, 'creature', m.id);
    perform public.world_bump(v_space, v_uid, 'creatures_met', 1, false);
    if v_first then
      select c.reward into v_reward from public.world_grove_creatures c where c.id = m.id;
      perform public.world_grant(v_space, v_uid, coalesce((v_reward ->> 'dew')::int, 0),
        coalesce((v_reward ->> 'xp')::int, 0), 'heartwood', 'creature:' || m.id, m.id);
      perform public.world_bump(v_space, v_uid, 'creature_kinds',
        (select count(*) from public.world_collection c where c.space_id = v_space and c.kind = 'creature'), true);
    end if;
  else
    select x.reward into v_reward from public.world_grove_moments x where x.id = m.id;
    if coalesce((v_reward ->> 'dew')::int, 0) > 0 or coalesce((v_reward ->> 'xp')::int, 0) > 0 then
      perform public.world_grant(v_space, v_uid, coalesce((v_reward ->> 'dew')::int, 0),
        coalesce((v_reward ->> 'xp')::int, 0), 'daily', 'daily:' || v_today || ':moment:' || m.id, m.id);
    end if;
  end if;
  perform public.world_event(v_space, v_uid, 'grove_moment', m.id,
    jsonb_build_object('kind', m.kind, 'spot', m.spot, 'first', v_first));
  perform public.world_heartwood_add(v_space, v_uid, 'moment', 'moment:' || v_today || ':' || m.id || ':' || v_uid);
  return public.world_snapshot(v_space);
end;
$$;

-- A secret, found once by either of you, while it is out.
create function public.heartwood_secret(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_phase text := public.world_phase(v_space) ->> 'phase';
  s       record;
begin
  if p_secret is null or not public.world_id_valid(p_secret) then
    perform public.world_fail('invalid_input');
  end if;
  if not exists (select 1 from public.world_heartwood h where h.space_id = v_space) then
    perform public.world_fail('locked');
  end if;
  select * into s from public.world_grove_secrets x
  where x.id = p_secret
    and exists (select 1 from public.world_heartwood_reached r where r.space_id = v_space and r.milestone_id = x.milestone)
    and public.world_requirement_met(v_space, x.requirement);
  if not found or not (v_phase = any (s.phases)) then
    perform public.world_fail('not_found');
  end if;

  insert into public.world_grove_secrets_found (space_id, secret_id, found_by)
  values (v_space, s.id, v_uid)
  on conflict do nothing;
  if not found then
    perform public.world_fail('already_claimed');
  end if;

  perform public.world_collect(v_space, v_uid, 'secret', s.id);
  perform public.world_event(v_space, v_uid, 'grove_secret', s.id, jsonb_build_object('spot', s.spot));
  perform public.world_grant(v_space, v_uid, coalesce((s.reward ->> 'dew')::int, 0),
    coalesce((s.reward ->> 'xp')::int, 0), 'heartwood', 'secret:' || s.id, s.id);
  perform public.world_bump(v_space, v_uid, 'grove_secrets', 1, false);
  perform public.world_heartwood_add(v_space, v_uid, 'secret', 'secret:' || s.id);
  return public.world_snapshot(v_space);
end;
$$;

revoke execute on function public.heartwood_moment(text) from public, anon;
grant execute on function public.heartwood_moment(text) to authenticated;
revoke execute on function public.heartwood_secret(text) from public, anon;
grant execute on function public.heartwood_secret(text) to authenticated;

-- ============================================================= Catalog data

-- Moments a day, by stage (1…5).
update public.world_settings
set value = value || '{"moments": [2, 2, 3, 3, 3]}'::jsonb,
    description = description || ' moments: how many moments the Grove offers a day, by stage (1…5).'
where key = 'heartwood';

-- A moment adds 1 for each of you, up to 6 a day (inside the daily cap);
-- a secret adds 3, once each.
insert into public.world_heartwood_sources (id, amount, per_day, capped, sort) values
  ('moment', 1, 6, true,  14),
  ('secret', 3, 4, false, 15);

-- The six already in the scene, and four new ones (frog, wren, owl, moth).
insert into public.world_grove_creatures (id, milestone, spots, phases, weight, reward, sort) values
  ('butterfly', 'wild-violets',   array['violets', 'glade'],     array['day', 'evening'],          30, '{"dew": 10, "xp": 10}', 1),
  ('rabbit',    'first-visitors', array['glade'],                array['day', 'evening'],          24, '{"dew": 10, "xp": 10}', 2),
  ('squirrel',  'first-visitors', array['roots'],                array['day'],                     20, '{"dew": 10, "xp": 10}', 3),
  ('wren',      'root-flowers',   array['root-flowers'],         array['day'],                     22, '{"dew": 10, "xp": 10}', 4),
  ('frog',      'little-pond',    array['pond'],                 array['day', 'evening', 'night'], 22, '{"dew": 15, "xp": 15}', 5),
  ('songbird',  'nesting-birds',  array['nest'],                 array['day', 'evening'],          18, '{"dew": 15, "xp": 15}', 6),
  ('owl',       'night-glow',     array['crown'],                array['night'],                   14, '{"dew": 20, "xp": 20}', 7),
  ('firefly',   'fireflies',      array['pond-edge', 'glade'],   array['evening', 'night'],        18, '{"dew": 15, "xp": 15}', 8),
  ('moth',      'moonflowers',    array['moonflowers'],          array['evening', 'night'],        12, '{"dew": 20, "xp": 20}', 9),
  ('stag',      'rare-visitors',  array['clearing'],             array['day', 'evening'],          8,  '{"dew": 30, "xp": 30}', 10);

insert into public.world_grove_moments (id, kind, milestone, spots, phases, weight, reward, sort) values
  ('glowing-dew',     'dew',   null,            array['ferns', 'grass', 'roots'], array['day', 'evening', 'night'], 30, '{"dew": 10}', 1),
  ('new-leaf',        'sprig', null,            array['low-branch'],              array['day', 'evening', 'night'], 18, '{}', 2),
  ('new-bud',         'sprig', 'second-branch', array['high-branch'],             array['day', 'evening'],          16, '{}', 3),
  ('violet-bud',      'bloom', 'wild-violets',  array['violets'],                 array['day', 'evening'],          22, '{}', 4),
  ('root-flower-bud', 'bloom', 'root-flowers',  array['root-flowers'],            array['day', 'evening'],          20, '{}', 5),
  ('moss-sprout',     'sprig', 'moss-carpet',   array['moss'],                    array['day', 'evening', 'night'], 14, '{}', 6),
  ('mushroom-cap',    'sprig', 'mushroom-ring', array['mushrooms'],               array['evening', 'night'],        14, '{}', 7),
  ('reed-shoot',      'sprig', 'reed-bank',     array['reeds'],                   array['day', 'evening'],          12, '{}', 8),
  ('rare-bloom-bud',  'bloom', 'rare-blooms',   array['rare-blooms'],             array['day', 'evening'],          14, '{}', 9);

insert into public.world_grove_secrets (id, milestone, requirement, spot, phases, reward, sort) values
  ('stone-constellation', 'glowing-stone',  '{"achievements": ["first-constellation"]}', 'stone',       array['evening', 'night'],        '{"dew": 25, "xp": 25}', 1),
  ('nest-feather',        'nesting-birds',  '{}',                                         'nest-rim',    array['day', 'evening'],          '{"dew": 25, "xp": 25}', 2),
  ('moonflower-open',     'moonflowers',    '{}',                                         'moonflowers', array['night'],                   '{"dew": 30, "xp": 30}', 3),
  ('hollow-acorn',        'branch-hollows', '{}',                                         'hollow',      array['day', 'evening', 'night'], '{"dew": 30, "xp": 30}', 4);

insert into public.world_achievements (id, counter, threshold, reward, secret, sort, category) values
  ('tending',             'grove_moments',  40, '{"dew": 30, "xp": 40, "star": {"special": false, "style": "ordinary"}}', false, 128, 'heartwood'),
  ('old-friends',         'creatures_met',  30, '{"dew": 30, "xp": 40}', false, 129, 'heartwood'),
  ('naturalist',          'creature_kinds', 6,  '{"dew": 40, "xp": 50, "star": {"special": true, "style": "bloom"}}', false, 130, 'heartwood'),
  ('secrets-of-the-wood', 'grove_secrets',  4,  '{"dew": 50, "xp": 60, "star": {"special": true, "style": "moon"}}', true, 131, 'heartwood');

-- Visitors only once there are some (stage 2 always has the butterfly).
insert into public.world_challenge_templates (id, metric, target, reward, weight, requirement) values
  ('grove-moments',  'grove_moments', 8, '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1, '{"achievements": ["a-little-beginning"]}'),
  ('grove-visitors', 'creatures_met', 4, '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1, '{"achievements": ["taking-root"]}');
