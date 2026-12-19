-- Our Little World · Home widget summary tests (rolled back: nothing persists).
--
--   supabase db query --remote=<ref> -f supabase/tests/world/05_summary.sql
--   → ERROR: WORLD-SUMMARY n=… failed=0: {}
--
-- world_summary() must agree with world_state() on everything it shows,
-- never create or change a world, and show nothing of another space's.
do $$
declare
  a  uuid := gen_random_uuid();
  b  uuid := gen_random_uuid();
  o  uuid := gen_random_uuid();
  n  uuid := gen_random_uuid();
  s  uuid;
  s2 uuid;
  st jsonb;
  sm jsonb;
  sb jsonb;
  e  text;
  f  text[] := '{}';
  k  int := 0;
  v_version bigint;
begin
  insert into auth.users (id, email, aud, role) values
    (a, 'world-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'world-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'world-test-o-' || o || '@example.invalid', 'authenticated', 'authenticated'),
    (n, 'world-test-n-' || n || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by) values ('World test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('World test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform public.world_summary(); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('anon:' || e); end if;
  execute 'reset role';

  -- Signed in, in no space.
  perform set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_summary(); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_member' then f := f || ('nospace:' || e); end if;
  execute 'reset role';

  ---------------------------------------------------------------- before the world exists
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  sm := public.world_summary();
  execute 'reset role';
  k := k + 1; if sm <> '{"exists": false}'::jsonb then f := f || ('none:' || sm::text); end if;
  k := k + 1; if exists (select 1 from public.worlds where space_id = s) then f := f || text 'none.created'; end if;

  ---------------------------------------------------------------- agrees with world_state
  execute 'set local role authenticated';
  st := public.world_state();
  perform public.world_plant('meadow-bed-1', 0, 'tulip-red');
  st := public.world_water((select id from public.world_plants where space_id = s limit 1));
  st := public.world_state();
  execute 'reset role';
  v_version := (select version from public.worlds where space_id = s);
  execute 'set local role authenticated';
  sm := public.world_summary();
  execute 'reset role';

  k := k + 1; if not (sm ->> 'exists')::boolean then f := f || text 'exists'; end if;
  k := k + 1; if (sm -> 'level') <> (st -> 'world' -> 'level') or (sm -> 'xp') <> (st -> 'world' -> 'xp')
                 or (sm -> 'dewdrops') <> (st -> 'world' -> 'dewdrops') then f := f || text 'level'; end if;
  k := k + 1; if (sm -> 'level_xp') <> (st -> 'world' -> 'level_xp')
                 or (sm -> 'next_level_xp') is distinct from (st -> 'world' -> 'next_level_xp') then f := f || text 'level.xp'; end if;
  k := k + 1; if (sm ->> 'phase') <> (st -> 'time' ->> 'phase') then f := f || text 'phase'; end if;
  k := k + 1; if (sm ->> 'weather') <> (st -> 'time' -> 'weather' ->> 'kind') then f := f || text 'weather'; end if;
  k := k + 1; if (sm -> 'today' ->> 'day') <> (st -> 'time' ->> 'today') then f := f || text 'today.day'; end if;
  k := k + 1; if (sm -> 'today' -> 'done') <> coalesce((
                    select jsonb_agg(x ->> 'activity' order by x ->> 'activity')
                    from jsonb_array_elements(st -> 'today' -> 'activities') x), '[]'::jsonb) then f := f || ('today.done:' || (sm -> 'today' -> 'done')::text); end if;
  k := k + 1; if not ((sm -> 'today' -> 'done') ? 'water') then f := f || text 'today.water'; end if;
  k := k + 1; if (sm -> 'today' ->> 'puzzle')::boolean <> (st -> 'today' -> 'minigame' <> 'null'::jsonb) then f := f || text 'today.puzzle'; end if;
  k := k + 1; if (sm -> 'today' ->> 'discovery_waiting')::boolean <> (
                    st -> 'today' -> 'discovery' <> 'null'::jsonb
                    and (st -> 'today' -> 'discovery' -> 'phases') ? (st -> 'time' ->> 'phase')
                    and not (st -> 'today' -> 'discovery' ->> 'found')::boolean) then f := f || text 'today.discovery'; end if;
  k := k + 1; if (sm -> 'today' ->> 'celestial_waiting')::boolean <> (
                    st -> 'today' -> 'celestial' <> 'null'::jsonb
                    and not (st -> 'today' -> 'celestial' ->> 'found')::boolean) then f := f || text 'today.celestial'; end if;
  k := k + 1; if (sm ->> 'stars_to_place')::int <> (select count(*) from jsonb_array_elements(st -> 'stars') x where x -> 'x' = 'null'::jsonb) then f := f || text 'stars'; end if;
  k := k + 1; if (sm -> 'week' -> 'template_id') <> (st -> 'week' -> 'template_id')
                 or (sm -> 'week' -> 'progress') <> (st -> 'week' -> 'progress') then f := f || text 'week'; end if;
  k := k + 1; if jsonb_array_length(sm -> 'plants') <> 1 or (sm -> 'plants' -> 0 ->> 'species') <> 'tulip-red' then f := f || ('plants:' || (sm -> 'plants')::text); end if;
  -- Read-only: the world didn't change.
  k := k + 1; if (select version from public.worlds where space_id = s) <> v_version then f := f || text 'readonly'; end if;

  ---------------------------------------------------------------- partners see the same; others don't
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  sb := public.world_summary();
  execute 'reset role';
  k := k + 1; if sb <> sm then f := f || text 'partner'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  sb := public.world_summary();
  execute 'reset role';
  k := k + 1; if sb <> '{"exists": false}'::jsonb then f := f || text 'other'; end if;

  -- Six plants at most, the most grown first.
  insert into public.world_plants (space_id, plot_id, slot, species_id, planted_by, stage)
  select s, 'meadow-bed-2', g, 'daisy', a, 2 from generate_series(0, 4) g;
  insert into public.world_plants (space_id, plot_id, slot, species_id, planted_by)
  values (s, 'meadow-bed-1', 1, 'tulip-pink', a);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  sm := public.world_summary();
  execute 'reset role';
  k := k + 1; if jsonb_array_length(sm -> 'plants') <> 6 then f := f || text 'plants.max'; end if;
  k := k + 1; if (sm -> 'plants' -> 0 ->> 'stage')::int <> 2 then f := f || text 'plants.order'; end if;

  raise exception 'WORLD-SUMMARY n=% failed=%: %', k, cardinality(f), f;
end;
$$;
