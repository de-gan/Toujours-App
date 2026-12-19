-- Our Little World, Phase 4: progression, puzzles, weather and cosmetics.
--
-- Everything here extends the Phase 1–3 engine instead of adding a second
-- one: rewards still go through world_grant (claim keys in the ledger, so
-- nothing is paid twice), spending through world_spend (one guarded
-- update, so the balance can't go below zero), and counters through
-- world_bump (which advances the weekly challenge and unlocks
-- achievements exactly once).
--
-- New:
--   * Level rewards: world_levels.reward, paid once per level (level:{n})
--     when the world reaches it, also when several levels come at once.
--   * Achievement categories and the Phase 4 achievements, with three new
--     counters kept by one trigger on world_events (night waterings,
--     finds after dark, roses in bloom) and one by the puzzles.
--   * Discoveries that an achievement unlocks (world_discoveries.requirement),
--     and the Grove's and Sanctuary's finds, listed for the collection
--     before those places can be visited.
--   * The daily puzzle (the fourth daily activity): a catalog of games,
--     today's game and its board chosen by the day, world_play(game,
--     answer) checking the answer on the server and paying once per day
--     (daily:{day}:challenge). A weekly template counts puzzles.
--   * Cosmetic weather: on some days a few hours of rain, chosen by the day,
--     the same for both partners (time.weather in the snapshot).
--   * Cottage paints, bought once with dewdrops and chosen freely after.
--
-- The snapshot gains today.minigame, time.weather, world.cosmetics and
-- cosmetics_owned (the Phase 3 body is kept as world_snapshot_sky).

-- ================================================================ Catalog

-- Levels give a little something of their own.
alter table public.world_levels
  add column reward jsonb not null default '{}' check (public.world_reward_valid(reward));
update public.world_levels set reward = jsonb_build_object('dew', 10 * level, 'xp', 0) where level >= 2;

-- Achievements by theme, for the collection.
alter table public.world_achievements
  add column category text not null default 'garden'
  check (category in ('garden', 'care', 'discovery', 'sky', 'together', 'world'));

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
               'roses_bloomed', 'night_waterings', 'night_finds', 'minigames');
$$;

alter table public.world_challenge_templates drop constraint world_challenge_templates_metric_check;
alter table public.world_challenge_templates add constraint world_challenge_templates_metric_check
  check (metric in ('plants_planted', 'waterings', 'plants_matured', 'dew_collected', 'daily_activities', 'discoveries', 'minigames'));

alter table public.world_ledger drop constraint world_ledger_reason_check;
alter table public.world_ledger add constraint world_ledger_reason_check
  check (reason in ('starter', 'daily', 'bloom', 'achievement', 'challenge', 'purchase', 'seed', 'level'));

alter table public.world_events drop constraint world_events_kind_check;
alter table public.world_events add constraint world_events_kind_check check (kind in (
  'world_created', 'planted', 'watered', 'bloomed', 'flourished', 'moved', 'removed', 'dew_collected',
  'purchased', 'arranged', 'level_up', 'achievement', 'star_earned', 'star_updated', 'sky_saved',
  'challenge_completed', 'discovered', 'celestial_found', 'constellation_updated',
  'puzzle_solved', 'cosmetic_bought', 'cosmetic_used'));

-- Discoveries an achievement opens, and the other places' finds.
alter table public.world_discoveries
  add column requirement jsonb not null default '{}' check (public.world_requirement_valid(requirement));

-- The daily puzzles. `config` is the game's own rules (which flowers, how many).
create table public.world_minigames (
  id     text     primary key check (public.world_id_valid(id)),
  reward jsonb    not null default '{}' check (public.world_reward_valid(reward)),
  config jsonb    not null default '{}' check (pg_catalog.jsonb_typeof(config) = 'object'),
  -- Relative chance of being the day's puzzle; 0 retires it.
  weight smallint not null check (weight between 0 and 1000),
  sort   smallint not null
);

-- Cosmetic variations: bought once, chosen freely. One slot for now.
create table public.world_cosmetics (
  id          text     primary key check (public.world_id_valid(id)),
  slot        text     not null check (slot in ('cottage')),
  cost        integer  not null check (cost between 0 and 100000),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  sort        smallint not null
);
create index world_cosmetics_slot_idx on public.world_cosmetics (slot);

create table public.world_cosmetics_owned (
  space_id    uuid        not null references public.worlds (space_id) on delete cascade,
  cosmetic_id text        not null references public.world_cosmetics (id),
  acquired_by uuid        references auth.users (id) on delete set null,
  acquired_at timestamptz not null default now(),
  primary key (space_id, cosmetic_id)
);
create index world_cosmetics_owned_item_idx on public.world_cosmetics_owned (cosmetic_id);

-- {slot: cosmetic id}: what is in use. Nothing means the original look.
alter table public.worlds
  add column cosmetics jsonb not null default '{}' check (pg_catalog.jsonb_typeof(cosmetics) = 'object');

do $$
declare
  t text;
begin
  foreach t in array array['world_minigames', 'world_cosmetics'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can read the world catalog" on public.%I for select to authenticated using (true)', t);
  end loop;
end;
$$;

alter table public.world_cosmetics_owned enable row level security;
revoke all on public.world_cosmetics_owned from anon, authenticated;
grant select on public.world_cosmetics_owned to authenticated;
create policy "Members can view their world" on public.world_cosmetics_owned
  for select to authenticated using (public.is_space_member(space_id));

-- ================================================================ Engine

-- world_grant, as before, and now paying each level reached once.
create or replace function public.world_grant(p_space uuid, p_actor uuid, p_dew integer, p_xp integer, p_reason text, p_claim text, p_ref text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_id     bigint;
  v_old    smallint;
  v_xp     int;
  v_level  smallint;
  l        record;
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

  select max(x.level) into v_level from public.world_levels x where x.xp_required <= v_xp;
  if v_level > v_old then
    update public.worlds w set level = v_level where w.space_id = p_space;
    perform public.world_event(p_space, p_actor, 'level_up', v_level::text, jsonb_build_object('from', v_old));
    -- Level rewards carry no XP, so this never climbs further by itself.
    for l in
      select x.level, x.reward from public.world_levels x
      where x.level > v_old and x.level <= v_level and x.reward <> '{}'::jsonb
      order by x.level
    loop
      perform public.world_grant(p_space, p_actor, coalesce((l.reward ->> 'dew')::int, 0), 0, 'level', 'level:' || l.level, l.level::text);
    end loop;
    perform public.world_bump(p_space, p_actor, 'level', v_level, true);
  end if;
  return true;
end;
$$;

-- The counters that depend on when and what: kept from the history itself,
-- so no action had to change. Night is the world's own night.
create function public.world_on_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_phase text;
begin
  if new.kind = 'watered' then
    v_phase := public.world_phase(new.space_id) ->> 'phase';
    if v_phase = 'night' then
      perform public.world_bump(new.space_id, new.actor_id, 'night_waterings', 1, false);
    end if;
  elsif new.kind in ('discovered', 'celestial_found') then
    v_phase := public.world_phase(new.space_id) ->> 'phase';
    if v_phase <> 'day' then
      perform public.world_bump(new.space_id, new.actor_id, 'night_finds', 1, false);
    end if;
  elsif new.kind = 'bloomed' and new.subject like 'rose-%' then
    perform public.world_bump(new.space_id,
      (select p.planted_by from public.world_plants p where p.id = (new.data ->> 'plant')::uuid),
      'roses_bloomed', 1, false);
  end if;
  return null;
end;
$$;

create trigger world_events_counters
  after insert on public.world_events
  for each row
  when (new.kind in ('watered', 'discovered', 'celestial_found', 'bloomed'))
  execute function public.world_on_event();

-- Today's discovery, now only among those the world has opened.
create or replace function public.world_today_discovery(p_space uuid)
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
  where d.weight > 0 and d.location_id = 'meadow' and public.world_requirement_met(p_space, d.requirement)
  order by -ln(public.world_hash_unit(p_space::text || ':' || d.id || ':' || t.day)) / d.weight, d.id
  limit 1;
$$;

-- ---------------------------------------------------------------- puzzles

-- Today's puzzle: a weighted choice that depends only on the space and the day.
create function public.world_today_minigame(p_space uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select g.id
  from public.world_minigames g
  where g.weight > 0
  order by -ln(public.world_hash_unit(p_space::text || ':game:' || g.id || ':' || public.space_today(p_space))) / g.weight, g.id
  limit 1;
$$;

-- A game's board for a world and a day, the same every time it is asked for.
--   flower-pairs: {cards: [flower, …]}, each flower twice, shuffled.
--   seed-sort:    {kinds: [flower, …], seeds: [flower, …]}, `per` seeds of each kind, shuffled.
create function public.world_minigame_board(p_space uuid, p_game text, p_day date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_cfg jsonb;
  v_key text := p_space::text || ':' || p_game || ':' || p_day::text;
begin
  select g.config into v_cfg from public.world_minigames g where g.id = p_game;
  if v_cfg is null then
    return null;
  end if;
  if p_game = 'flower-pairs' then
    return jsonb_build_object('cards', (
      select jsonb_agg(to_jsonb(p.f) order by public.world_hash_unit(v_key || ':card:' || p.f || ':' || n), p.f, n)
      from (
        select f.f from pg_catalog.jsonb_array_elements_text(v_cfg -> 'flowers') as f(f)
        order by public.world_hash_unit(v_key || ':pick:' || f.f), f.f
        limit (v_cfg ->> 'pairs')::int) p
      cross join generate_series(1, 2) as n));
  elsif p_game = 'seed-sort' then
    return (
      with kinds as (
        select f.f from pg_catalog.jsonb_array_elements_text(v_cfg -> 'flowers') as f(f)
        order by public.world_hash_unit(v_key || ':pick:' || f.f), f.f
        limit (v_cfg ->> 'kinds')::int)
      select jsonb_build_object(
        'kinds', (select jsonb_agg(to_jsonb(k.f) order by k.f) from kinds k),
        'seeds', (select jsonb_agg(to_jsonb(k.f) order by public.world_hash_unit(v_key || ':seed:' || k.f || ':' || n), k.f, n)
                  from kinds k cross join generate_series(1, (v_cfg ->> 'per')::int) as n)));
  end if;
  return null;
end;
$$;

-- Whether an answer solves a board. Checked by replaying it, never trusting
-- a "solved" flag from the device.
--   flower-pairs: {flips: [i, j, i, j, …]}: cards turned two at a time; a
--     pair that matches stays up. Solved when every card is up.
--   seed-sort: {pots: [flower, …]}: where each seed went, in seed order.
create function public.world_minigame_solved(p_game text, p_board jsonb, p_answer jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_cards text[];
  v_up    boolean[];
  v_flips int[];
  v_n     int;
  i       int;
  a       int;
  b       int;
begin
  if p_board is null or pg_catalog.jsonb_typeof(p_answer) <> 'object' then
    return false;
  end if;
  if p_game = 'flower-pairs' then
    if pg_catalog.jsonb_typeof(p_answer -> 'flips') <> 'array' then
      return false;
    end if;
    v_cards := array(select pg_catalog.jsonb_array_elements_text(p_board -> 'cards'));
    v_n := cardinality(v_cards);
    if exists (select 1 from pg_catalog.jsonb_array_elements(p_answer -> 'flips') x
               where pg_catalog.jsonb_typeof(x) <> 'number' or x::text !~ '^\d{1,3}$') then
      return false;
    end if;
    v_flips := array(select x::text::int from pg_catalog.jsonb_array_elements(p_answer -> 'flips') x);
    if cardinality(v_flips) % 2 <> 0 or cardinality(v_flips) > v_n * 8 then
      return false;
    end if;
    v_up := array_fill(false, array[v_n]);
    i := 1;
    while i < cardinality(v_flips) loop
      a := v_flips[i] + 1;
      b := v_flips[i + 1] + 1;
      if a = b or a > v_n or b > v_n or v_up[a] or v_up[b] then
        return false;
      end if;
      if v_cards[a] = v_cards[b] then
        v_up[a] := true;
        v_up[b] := true;
      end if;
      i := i + 2;
    end loop;
    return not (false = any (v_up));
  elsif p_game = 'seed-sort' then
    if pg_catalog.jsonb_typeof(p_answer -> 'pots') <> 'array' then
      return false;
    end if;
    return (p_answer -> 'pots') = (p_board -> 'seeds');
  end if;
  return false;
end;
$$;

-- ---------------------------------------------------------------- weather

-- Today's weather: on some days a few hours of rain, all decided by the
-- space and the day. Cosmetic only. Returns the weather now and when it
-- next changes.
create function public.world_weather(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_cfg   jsonb := public.world_setting('weather');
  v_zone  text;
  v_local timestamp;
  v_day   date;
  v_key   text;
  v_len   int;
  v_from  timestamp;
  v_until timestamp;
  v_min   int := coalesce((v_cfg ->> 'min_hours')::int, 2);
  v_max   int := coalesce((v_cfg ->> 'max_hours')::int, 5);
  v_first int := coalesce((v_cfg ->> 'earliest')::int, 6);
  v_last  int := coalesce((v_cfg ->> 'latest')::int, 22);
begin
  select s.day_timezone into v_zone from public.couple_spaces s where s.id = p_space;
  v_local := now() at time zone v_zone;
  v_day := v_local::date;
  v_key := p_space::text || ':' || v_day::text || ':rain';
  if public.world_hash_unit(v_key) >= coalesce((v_cfg ->> 'rain_chance')::numeric, 0) then
    return jsonb_build_object('kind', 'clear', 'next_at', (v_day + 1)::timestamp at time zone v_zone);
  end if;
  v_len := v_min + floor(public.world_hash_unit(v_key || ':length') * (v_max - v_min + 1))::int;
  v_from := v_day + make_interval(hours => v_first + floor(public.world_hash_unit(v_key || ':start') * greatest(v_last - v_first - v_len + 1, 1))::int);
  v_until := v_from + make_interval(hours => v_len);
  if v_local < v_from then
    return jsonb_build_object('kind', 'clear', 'next_at', v_from at time zone v_zone);
  elsif v_local < v_until then
    return jsonb_build_object('kind', 'rain', 'next_at', v_until at time zone v_zone);
  end if;
  return jsonb_build_object('kind', 'clear', 'next_at', (v_day + 1)::timestamp at time zone v_zone);
end;
$$;

-- ---------------------------------------------------------------- snapshot

alter function public.world_snapshot(uuid) rename to world_snapshot_sky;

create function public.world_snapshot(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_today date := public.space_today(p_space);
  v_game  text := public.world_today_minigame(p_space);
  v_done  record;
  v_snap  jsonb := public.world_snapshot_sky(p_space);
begin
  select a.user_id, a.completed_at into v_done
  from public.world_day_activities a
  where a.space_id = p_space and a.day = v_today and a.activity = 'challenge';

  v_snap := pg_catalog.jsonb_set(v_snap, '{today,minigame}',
    case when v_game is null then 'null'::jsonb else jsonb_build_object(
      'id', v_game,
      'board', public.world_minigame_board(p_space, v_game, v_today),
      'done', v_done.completed_at is not null,
      'done_by', v_done.user_id,
      'done_at', v_done.completed_at) end);
  v_snap := pg_catalog.jsonb_set(v_snap, '{time,weather}', public.world_weather(p_space));
  v_snap := pg_catalog.jsonb_set(v_snap, '{world,cosmetics}',
    coalesce((select w.cosmetics from public.worlds w where w.space_id = p_space), '{}'::jsonb));
  return v_snap || jsonb_build_object('cosmetics_owned', coalesce((
    select jsonb_agg(o.cosmetic_id order by o.acquired_at, o.cosmetic_id)
    from public.world_cosmetics_owned o where o.space_id = p_space), '[]'::jsonb));
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'world_on_event()', 'world_today_minigame(uuid)', 'world_minigame_board(uuid, text, date)',
    'world_minigame_solved(text, jsonb, jsonb)', 'world_weather(uuid)',
    'world_snapshot_sky(uuid)', 'world_snapshot(uuid)', 'world_grant(uuid, uuid, integer, integer, text, text, text)',
    'world_today_discovery(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

-- ================================================================ Actions

-- Today's puzzle, solved. Once per world per day: the first correct answer
-- by either partner completes the activity and is paid; a wrong one is
-- refused and changes nothing.
create function public.world_play(p_game text, p_answer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_today date := public.space_today(v_space);
  v_game  text := public.world_today_minigame(v_space);
  v_board jsonb;
  v_reward jsonb;
begin
  if p_game is null or not public.world_id_valid(p_game) or p_answer is null
     or pg_catalog.octet_length(p_answer::text) > 4096 then
    perform public.world_fail('invalid_input');
  end if;
  if v_game is null or v_game <> p_game then
    perform public.world_fail('not_found');
  end if;
  if exists (select 1 from public.world_day_activities a
             where a.space_id = v_space and a.day = v_today and a.activity = 'challenge') then
    perform public.world_fail('already_claimed');
  end if;

  v_board := public.world_minigame_board(v_space, v_game, v_today);
  if not public.world_minigame_solved(v_game, v_board, p_answer) then
    perform public.world_fail('wrong_answer');
  end if;

  select g.reward into v_reward from public.world_minigames g where g.id = v_game;
  insert into public.world_day_activities (space_id, day, activity, user_id)
  values (v_space, v_today, 'challenge', v_uid);
  perform public.world_event(v_space, v_uid, 'puzzle_solved', v_game, '{}'::jsonb);
  perform public.world_grant(v_space, v_uid, coalesce((v_reward ->> 'dew')::int, 0),
    coalesce((v_reward ->> 'xp')::int, 0), 'daily', 'daily:' || v_today || ':challenge', v_game);
  perform public.world_bump(v_space, v_uid, 'minigames', 1, false);
  perform public.world_bump(v_space, v_uid, 'daily_activities', 1, false);
  return public.world_snapshot(v_space);
end;
$$;

-- A cosmetic, bought once and put to use straight away.
create function public.world_buy_cosmetic(p_cosmetic text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  c       record;
begin
  select x.slot, x.cost, x.requirement into c from public.world_cosmetics x where x.id = p_cosmetic;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if exists (select 1 from public.world_cosmetics_owned o where o.space_id = v_space and o.cosmetic_id = p_cosmetic) then
    perform public.world_fail('already_owned');
  end if;
  if not public.world_requirement_met(v_space, c.requirement) then
    perform public.world_fail('locked');
  end if;
  perform public.world_spend(v_space, v_uid, c.cost, 'purchase', p_cosmetic);
  insert into public.world_cosmetics_owned (space_id, cosmetic_id, acquired_by) values (v_space, p_cosmetic, v_uid);
  update public.worlds w set cosmetics = w.cosmetics || jsonb_build_object(c.slot, p_cosmetic) where w.space_id = v_space;
  perform public.world_event(v_space, v_uid, 'cosmetic_bought', p_cosmetic, jsonb_build_object('slot', c.slot));
  return public.world_snapshot(v_space);
end;
$$;

-- Which owned cosmetic a slot uses; null goes back to the original look.
create function public.world_use_cosmetic(p_slot text, p_cosmetic text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
begin
  if p_slot is null or p_slot not in ('cottage') then
    perform public.world_fail('invalid_input');
  end if;
  if p_cosmetic is not null and not exists (
       select 1 from public.world_cosmetics_owned o
       join public.world_cosmetics x on x.id = o.cosmetic_id
       where o.space_id = v_space and o.cosmetic_id = p_cosmetic and x.slot = p_slot) then
    perform public.world_fail('not_found');
  end if;
  if (select w.cosmetics ->> p_slot from public.worlds w where w.space_id = v_space) is not distinct from p_cosmetic then
    return public.world_snapshot(v_space);
  end if;
  update public.worlds w
  set cosmetics = case when p_cosmetic is null then w.cosmetics - p_slot else w.cosmetics || jsonb_build_object(p_slot, p_cosmetic) end
  where w.space_id = v_space;
  perform public.world_event(v_space, v_uid, 'cosmetic_used', coalesce(p_cosmetic, p_slot), jsonb_build_object('slot', p_slot));
  return public.world_snapshot(v_space);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['world_play(text, jsonb)', 'world_buy_cosmetic(text)', 'world_use_cosmetic(text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- ================================================================== Seeds

insert into public.world_settings (key, value, description) values
  ('weather', '{"rain_chance": 0.22, "min_hours": 2, "max_hours": 5, "earliest": 6, "latest": 22}',
   'Cosmetic rain: the share of days with a shower, and its length and hours (space time zone).');

update public.world_achievements set category = case
  when id in ('first-sprout', 'green-thumbs', 'first-bloom', 'blooming-five', 'three-varieties', 'florilegium', 'first-decoration') then 'garden'
  when id in ('first-watering', 'devoted-gardeners', 'dew-gatherers') then 'care'
  when id in ('first-discovery', 'curious-minds', 'first-rare', 'grove-wanderer') then 'discovery'
  when id in ('first-constellation', 'star-patterns', 'sky-watchers') then 'sky'
  when id in ('first-challenge') then 'together'
  else 'world' end;

insert into public.world_achievements (id, counter, threshold, reward, secret, sort, category) values
  ('rose-collector',       'roses_bloomed',        3,  '{"xp": 60, "dew": 30, "star": {"special": true, "style": "bloom"}}', false, 32, 'garden'),
  ('master-of-the-meadow', 'plants_matured',       15, '{"xp": 150, "dew": 100, "star": {"special": true, "style": "crowned"}}', false, 33, 'garden'),
  ('garden-enthusiast',    'daily_activities',     20, '{"xp": 80, "dew": 40}', false, 22, 'care'),
  ('celestial-gardener',   'night_waterings',      7,  '{"xp": 60, "dew": 30, "star": {"special": true, "style": "moon"}}', false, 23, 'care'),
  ('night-explorer',       'night_finds',          3,  '{"xp": 60, "dew": 30}', false, 97, 'discovery'),
  ('puzzle-lovers',        'minigames',            5,  '{"xp": 50, "dew": 30}', false, 98, 'together'),
  ('weekly-explorer',      'challenges_completed', 3,  '{"xp": 100, "dew": 60, "star": {"special": true, "style": "nova"}}', false, 71, 'together');

insert into public.world_discoveries (id, location_id, rarity, spots, phases, reward, seed, weight, sort, requirement) values
  -- The Meadow: opened by achievements.
  ('moon-moth',      'meadow',    'rare',      array['fence', 'roof', 'reeds'], array['evening', 'night'],        '{"dew": 40, "xp": 30}', null, 8,  9,  '{"achievements": ["night-explorer"]}'),
  ('fairy-ring',     'meadow',    'uncommon',  array['grass', 'hill'],          array['day', 'evening'],          '{"dew": 30, "xp": 25}', null, 10, 10, '{"achievements": ["garden-enthusiast"]}'),
  -- The Grove and the Sanctuary: findable once those places can be visited.
  ('glow-mushroom',  'grove',     'uncommon',  array['roots', 'stump'],         array['evening', 'night'],        '{"dew": 30, "xp": 25}', null, 20, 20, '{}'),
  ('firefly-jar',    'grove',     'uncommon',  array['stream', 'roots'],        array['night'],                   '{"dew": 30, "xp": 25}', null, 15, 21, '{}'),
  ('moonstone',      'grove',     'rare',      array['stream', 'stump'],        array['night'],                   '{"dew": 50, "xp": 30}', null, 6,  22, '{}'),
  ('star-chart',     'sanctuary', 'rare',      array['dome', 'steps'],          array['day', 'evening', 'night'], '{"dew": 50, "xp": 30}', null, 10, 30, '{}'),
  ('meteorite',      'sanctuary', 'legendary', array['steps', 'garden'],        array['night'],                   '{"dew": 80, "xp": 40}', null, 4,  31, '{}');

insert into public.world_minigames (id, reward, config, weight, sort) values
  ('flower-pairs', '{"dew": 20, "xp": 25}',
   '{"pairs": 6, "flowers": ["tulip-red", "tulip-pink", "tulip-yellow", "tulip-white", "tulip-purple", "daisy", "lavender", "sunflower", "hydrangea", "rose-white", "rose-blue", "lotus-pink"]}', 1, 1),
  ('seed-sort', '{"dew": 20, "xp": 25}',
   '{"kinds": 4, "per": 2, "flowers": ["tulip-red", "tulip-yellow", "tulip-purple", "daisy", "lavender", "sunflower", "hydrangea", "rose-white"]}', 1, 2);

insert into public.world_challenge_templates (id, metric, target, reward, weight) values
  ('puzzle-week', 'minigames', 4, '{"xp": 60, "dew": 80, "star": {"special": false, "style": "ordinary"}}', 1);

insert into public.world_cosmetics (id, slot, cost, requirement, sort) values
  ('cottage-sky',   'cottage', 40, '{}', 1),
  ('cottage-rose',  'cottage', 40, '{}', 2),
  ('cottage-honey', 'cottage', 60, '{"level": 3}', 3),
  ('cottage-plum',  'cottage', 90, '{"level": 5}', 4);

-- ================================================================ Backfill
-- Worlds that already passed a level are paid its reward, and achievements
-- whose counters are already high enough unlock now (once, as always).
do $$
declare
  w record;
  c record;
begin
  for w in select x.space_id, x.level from public.worlds x for update loop
    perform public.world_grant(w.space_id, null, coalesce((l.reward ->> 'dew')::int, 0), 0, 'level', 'level:' || l.level, l.level::text)
    from public.world_levels l where l.level between 2 and w.level and l.reward <> '{}'::jsonb;
    for c in select k.counter, k.value from public.world_counters k
             where k.space_id = w.space_id and k.counter in ('plants_matured', 'daily_activities', 'challenges_completed') loop
      perform public.world_bump(w.space_id, null, c.counter, c.value, true);
    end loop;
  end loop;
end;
$$;
