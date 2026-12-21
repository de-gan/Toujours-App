-- Our Little World · Phase 2 database tests: the daily discovery
-- (rolled back: nothing persists). Same method as 01_foundation.sql:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/02_discoveries.sql
--   → ERROR: WORLD-DISCOVERY n=… failed=0: {}
--
-- To control what the day's discovery is and when it is out, the test
-- (as the owner, inside its transaction) zeroes every catalog weight but
-- one and moves the phase hours in world_settings.
do $$
declare
  a  uuid := gen_random_uuid();
  b  uuid := gen_random_uuid();
  o  uuid := gen_random_uuid();
  s  uuid;
  s2 uuid;
  st jsonb;
  st2 jsonb;
  e  text;
  f  text[] := '{}';
  k  int := 0;
  dew0 int;
  d1 date;
  d2 date;
  spot text;
  r record;
  all_day   constant jsonb := '{"day_starts": 0, "evening_starts": 24, "night_starts": 24}';
  all_night constant jsonb := '{"day_starts": 24, "evening_starts": 24, "night_starts": 0}';
  expected  int;
begin
  ---------------------------------------------------------------- fixtures
  insert into auth.users (id, email, aud, role) values
    (a, 'world-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'world-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'world-test-o-' || o || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by, day_timezone)
  values ('World test', a, 'Etc/GMT+12') returning id into s;
  insert into public.couple_spaces (name, created_by) values ('World test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');
  d1 := (now() at time zone 'Etc/GMT+12')::date;

  ---------------------------------------------------------------- catalog
  -- The Meadow's everyday finds (Phase 4 adds ones opened by achievements, and other places').
  k := k + 1; if (select count(*) from public.world_discoveries where location_id = 'meadow' and requirement = '{}') <> 8 then f := f || text 'cat.count'; end if;
  k := k + 1; if exists (select 1 from public.world_discoveries d, unnest(d.spots) x
                         where d.location_id = 'meadow' and x not in ('sky', 'roof', 'hill', 'grass', 'reeds', 'fence')) then f := f || text 'cat.spots'; end if;
  begin
    insert into public.world_discoveries (id, location_id, rarity, spots, reward, weight, sort)
    values ('bad-one', 'meadow', 'common', array['Not A Spot'], '{}', 1, 99);
    e := 'ok';
  exception when check_violation then e := 'refused';
  end;
  k := k + 1; if e <> 'refused' then f := f || text 'cat.spot-check'; end if;
  begin
    insert into public.world_discoveries (id, location_id, rarity, spots, phases, reward, weight, sort)
    values ('bad-two', 'meadow', 'common', array['sky'], array['noon'], '{}', 1, 99);
    e := 'ok';
  exception when check_violation then e := 'refused';
  end;
  k := k + 1; if e <> 'refused' then f := f || text 'cat.phase-check'; end if;

  -- The weighted choice favours common things (over 4,000 pretend days).
  with picks as (
    select (select d.id from public.world_discoveries d where d.weight > 0 and d.location_id = 'meadow' and d.requirement = '{}'
            order by -ln(public.world_hash_unit('x:' || d.id || ':' || g)) / d.weight, d.id limit 1) as id
    from generate_series(1, 4000) g
  ), by_rarity as (
    select d.rarity, count(*) as n from picks p join public.world_discoveries d on d.id = p.id group by d.rarity
  )
  select (select n from by_rarity where rarity = 'common') as common,
         (select n from by_rarity where rarity = 'rare') as rare,
         (select count(distinct id) from picks) as kinds
  into r;
  k := k + 1; if r.common <= r.rare * 4 or r.kinds <> 8 then f := f || ('cat.weights:' || r.common || '/' || r.rare || '/' || r.kinds); end if;
  k := k + 1; if public.world_hash_unit('a') <= 0 or public.world_hash_unit('a') >= 1
                 or public.world_hash_unit('a') <> public.world_hash_unit('a') then f := f || text 'cat.hash'; end if;

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform public.world_discover('sky'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.rpc'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_today_discovery(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.today'; end if;
  begin perform public.world_snapshot_base(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.base'; end if;

  ---------------------------------------------------------------- the snapshot
  st := public.world_state();
  st2 := public.world_state();
  k := k + 1; if st -> 'today' -> 'discovery' is null or jsonb_typeof(st -> 'today' -> 'discovery') <> 'object' then f := f || text 'snap.present'; end if;
  k := k + 1; if not (st ? 'plants' and st ? 'stars' and st -> 'today' ? 'activities' and st -> 'today' ? 'dew_available') then f := f || text 'snap.base'; end if;
  k := k + 1; if (st -> 'today' -> 'discovery' ->> 'found')::boolean then f := f || text 'snap.unfound'; end if;
  k := k + 1; if st -> 'today' -> 'discovery' -> 'id' <> st2 -> 'today' -> 'discovery' -> 'id'
                 or st -> 'today' -> 'discovery' -> 'spot' <> st2 -> 'today' -> 'discovery' -> 'spot' then f := f || text 'snap.stable'; end if;
  k := k + 1; if not exists (select 1 from public.world_discoveries d
                             where d.id = st -> 'today' -> 'discovery' ->> 'id'
                               and (st -> 'today' -> 'discovery' ->> 'spot') = any (d.spots)) then f := f || text 'snap.spot'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- only where and when it is
  -- Today: the shooting star, in the sky, out from the evening.
  update public.world_discoveries set weight = case when id = 'shooting-star' then 1 else 0 end;
  update public.world_weeks set template_id = 'little-finds', target = 4, progress = 0, contributions = '{}'
  where space_id = s;
  update public.world_settings set value = all_day where key = 'time';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  dew0 := (st -> 'world' ->> 'dewdrops')::int;
  k := k + 1; if st -> 'today' -> 'discovery' ->> 'id' <> 'shooting-star' or st -> 'today' -> 'discovery' ->> 'spot' <> 'sky' then f := f || text 'only.pick'; end if;
  begin perform public.world_discover('sky'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'when.day'; end if;
  begin perform public.world_discover('reeds'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'where.wrong'; end if;
  begin perform public.world_discover('Sky!'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'where.invalid'; end if;
  begin perform public.world_discover(null); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'where.null'; end if;
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.world_day_activities where space_id = s and activity = 'discovery') then f := f || text 'refused.nothing'; end if;

  update public.world_settings set value = all_night where key = 'time';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_discover('sky');
  execute 'reset role';
  k := k + 1; if not (st -> 'today' -> 'discovery' ->> 'found')::boolean or st -> 'today' -> 'discovery' ->> 'found_by' <> a::text then f := f || text 'found.snap'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'today' -> 'activities') x
                             where x ->> 'activity' = 'discovery' and x ->> 'user_id' = a::text) then f := f || text 'found.activity'; end if;
  -- 40 for the shooting star, 10 for first-discovery, 20 for first-rare (Phase 3: it is a rare find).
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> dew0 + 70 then f := f || ('found.dew:' || ((st -> 'world' ->> 'dewdrops')::int - dew0)); end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key = 'daily:' || d1 || ':discovery' and dew = 40 and xp = 20) <> 1 then f := f || text 'found.ledger'; end if;
  k := k + 1; if not exists (select 1 from public.world_collection where space_id = s and kind = 'discovery' and item_id = 'shooting-star' and first_by = a) then f := f || text 'found.collection'; end if;
  k := k + 1; if not exists (select 1 from public.world_events where space_id = s and kind = 'discovered' and subject = 'shooting-star' and actor_id = a) then f := f || text 'found.event'; end if;
  k := k + 1; if not exists (select 1 from public.world_achievement_unlocks where space_id = s and achievement_id = 'first-discovery') then f := f || text 'found.achievement'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'discoveries') <> 1 then f := f || text 'found.counter'; end if;
  k := k + 1; if (select progress from public.world_weeks where space_id = s and week_start = date_trunc('week', d1)::date) <> 1
                 or (select contributions ->> a::text from public.world_weeks where space_id = s and week_start = date_trunc('week', d1)::date) <> '1'
                 then f := f || text 'found.week'; end if;
  k := k + 1; if (select sum(dew) from public.world_ledger where space_id = s) <> (select dewdrops from public.worlds where space_id = s) then f := f || text 'ledger.sum'; end if;

  ---------------------------------------------------------------- once per world per day
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_discover('sky'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_claimed' then f := f || text 'once.partner'; end if;
  st := public.world_state();
  k := k + 1; if st -> 'today' -> 'discovery' ->> 'found_by' <> a::text then f := f || text 'once.partner-sees'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_discover('sky'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_claimed' then f := f || text 'once.again'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key like 'daily:%:discovery') <> 1 then f := f || text 'once.ledger'; end if;

  ---------------------------------------------------------------- another world is untouched
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if (st -> 'today' -> 'discovery' ->> 'found')::boolean then f := f || text 'other.unfound'; end if;
  k := k + 1; if (select count(*) from public.world_day_activities where space_id = s) <> 0
                 or (select count(*) from public.world_collection where space_id = s) <> 0 then f := f || text 'other.rls'; end if;
  -- O finds their own: their world only.
  st := public.world_discover('sky');
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key like 'daily:%:discovery') <> 1
                 or (select count(*) from public.world_ledger where space_id = s2 and claim_key like 'daily:%:discovery') <> 1 then f := f || text 'other.own'; end if;

  ---------------------------------------------------------------- the next day: a rare seed
  update public.couple_spaces set day_timezone = 'Pacific/Kiritimati' where id = s;
  d2 := (now() at time zone 'Pacific/Kiritimati')::date;
  update public.world_discoveries set weight = case when id = 'rare-seed' then 1 else 0 end;
  update public.world_settings set value = all_day where key = 'time';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  spot := st -> 'today' -> 'discovery' ->> 'spot';
  execute 'reset role';
  -- If the next day starts a new week, it counts finds too.
  update public.world_weeks set template_id = 'little-finds', target = 4
  where space_id = s and week_start = date_trunc('week', d2)::date and template_id <> 'little-finds';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  k := k + 1; if st -> 'today' -> 'discovery' ->> 'id' <> 'rare-seed' or (st -> 'today' -> 'discovery' ->> 'found')::boolean
                 or spot not in ('reeds', 'grass') then f := f || text 'next.fresh'; end if;
  st := public.world_discover(spot);
  execute 'reset role';
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'inventory') x
                             where x ->> 'species_id' = 'rose-blue' and (x ->> 'quantity')::int = 1) then f := f || text 'next.seed'; end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key = 'daily:' || d2 || ':discovery') <> 1 then f := f || text 'next.claim'; end if;
  expected := case when date_trunc('week', d2) = date_trunc('week', d1) then 2 else 1 end;
  k := k + 1; if (select progress from public.world_weeks where space_id = s and week_start = date_trunc('week', d2)::date) <> expected
                 or (select contributions ->> b::text from public.world_weeks where space_id = s and week_start = date_trunc('week', d2)::date) <> '1'
                 then f := f || text 'next.week'; end if;

  raise exception 'WORLD-DISCOVERY n=% failed=%: %', k, cardinality(f), f;
end;
$$;
