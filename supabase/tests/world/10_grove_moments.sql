-- Our Little World · the Grove's moments, visitors and secrets (rolled back:
-- nothing persists). Same method as 01_foundation.sql:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/10_grove_moments.sql
--   → ERROR: WORLD-MOMENTS n=… failed=0: {}
--
-- Every moment, creature and secret is made out at any hour (so the time of
-- day the suite runs at doesn't matter), except where a test needs one that
-- isn't out now. Later stages are simulated by adding reached milestones.
do $$
declare
  a  uuid := gen_random_uuid();
  b  uuid := gen_random_uuid();
  o  uuid := gen_random_uuid();
  n  uuid := gen_random_uuid();
  s  uuid;
  s2 uuid;
  st jsonb;
  hw jsonb;
  e  text;
  f  text[] := '{}';
  k  int := 0;
  v_today date;
  v_phase text;
  v_other text[];
  dew0 int;
  lx0  int;
  ids text[];
begin
  ---------------------------------------------------------------- fixtures
  insert into auth.users (id, email, aud, role) values
    (a, 'world-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'world-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'world-test-o-' || o || '@example.invalid', 'authenticated', 'authenticated'),
    (n, 'world-test-n-' || n || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by) values ('World test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('World test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');
  update public.world_settings set value = '{"chance": 0}' where key = 'celestial';
  -- The only weekly challenge that can be chosen: the Grove's moments.
  update public.world_challenge_templates set weight = case when id = 'grove-moments' then 1 else 0 end;

  ---------------------------------------------------------------- catalog
  k := k + 1; if (select count(*) from public.world_grove_creatures) <> 10 or (select count(*) from public.world_grove_moments) <> 9
                 or (select count(*) from public.world_grove_secrets) <> 4 then f := f || text 'cat.counts'; end if;
  k := k + 1; if exists (select 1 from public.world_grove_creatures c join public.world_grove_moments m using (id)) then f := f || text 'cat.disjoint'; end if;
  -- Only glowing dew pays by itself, and modestly; every creature pays a first meeting.
  k := k + 1; if exists (select 1 from public.world_grove_moments where reward <> '{}'::jsonb and (kind <> 'dew' or (reward ->> 'dew')::int > 20))
                 then f := f || text 'cat.moment-rewards'; end if;
  k := k + 1; if exists (select 1 from public.world_grove_creatures where coalesce((reward ->> 'dew')::int, 0) not between 1 and 40)
                 then f := f || text 'cat.creature-rewards'; end if;
  k := k + 1; if jsonb_array_length(public.world_setting('heartwood') -> 'moments') <> 5 then f := f || text 'cat.setting'; end if;
  k := k + 1; if not exists (select 1 from public.world_heartwood_sources where id = 'moment' and capped and per_day = 6)
                 or not exists (select 1 from public.world_heartwood_sources where id = 'secret' and not capped) then f := f || text 'cat.sources'; end if;
  k := k + 1; if (select count(*) from public.world_achievements where id in ('tending', 'old-friends', 'naturalist', 'secrets-of-the-wood') and category = 'heartwood') <> 4
                 then f := f || text 'cat.achievements'; end if;

  -- From here, everything is out at any hour.
  update public.world_grove_moments set phases = array['day', 'evening', 'night'];
  update public.world_grove_creatures set phases = array['day', 'evening', 'night'];
  update public.world_grove_secrets set phases = array['day', 'evening', 'night'];
  v_today := public.space_today(s);
  v_phase := public.world_phase(s) ->> 'phase';
  v_other := array(select p from unnest(array['day', 'evening', 'night']) p where p <> v_phase);

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform count(*) from public.world_grove_moment_log; e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('anon.read:' || e); end if;
  begin perform public.heartwood_moment('glowing-dew'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('anon.moment:' || e); end if;
  begin perform public.heartwood_secret('hollow-acorn'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('anon.secret:' || e); end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.heartwood_moment('glowing-dew'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_member' then f := f || ('nospace.moment:' || e); end if;
  k := k + 1; if (select count(*) from public.world_grove_creatures) <> 10 then f := f || text 'auth.catalog'; end if;
  begin insert into public.world_grove_moment_log (space_id, day, moment_id, kind, user_id) values (s, v_today, 'glowing-dew', 'dew', n); e := 'ok';
  exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('auth.insert-log:' || e); end if;
  begin insert into public.world_grove_secrets_found (space_id, secret_id, found_by) values (s, 'hollow-acorn', n); e := 'ok';
  exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('auth.insert-secret:' || e); end if;
  begin perform * from public.world_today_grove_moments(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('auth.helper:' || e); end if;
  execute 'reset role';

  ---------------------------------------------------------------- before the Grove opens
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  begin perform public.heartwood_moment('glowing-dew'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('closed.moment:' || e); end if;
  begin perform public.heartwood_secret('stone-constellation'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('closed.secret:' || e); end if;
  -- Home's summary has no Heartwood until it opens.
  k := k + 1; if (public.world_summary() -> 'heartwood') <> 'null'::jsonb then f := f || text 'summary.closed'; end if;
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.world_today_grove_moments(s)) then f := f || text 'closed.none-today'; end if;

  ---------------------------------------------------------------- stage 1: two moments, no visitor yet
  -- XP is set directly to open the Grove: the ledger invariant counts from here.
  lx0 := (select coalesce(sum(xp), 0) from public.world_ledger where space_id = s);
  update public.worlds set level = 5, xp = 1000 where space_id = s;
  insert into public.world_achievement_unlocks (space_id, achievement_id, unlocked_by) values (s, 'first-bloom', a);
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  hw := st -> 'heartwood';
  ids := array(select x ->> 'id' from jsonb_array_elements(hw -> 'moments') x order by x ->> 'id');
  -- Stage 1 has the two moments that need no milestone; no creature is unlocked yet.
  k := k + 1; if ids <> array['glowing-dew', 'new-leaf'] then f := f || ('s1.moments:' || ids::text); end if;
  k := k + 1; if exists (select 1 from jsonb_array_elements(hw -> 'moments') x where jsonb_array_length(x -> 'done') <> 0 or x ->> 'spot' is null)
                 then f := f || text 's1.shape'; end if;
  k := k + 1; if hw -> 'creatures' <> '[]'::jsonb then f := f || text 's1.creatures'; end if;
  -- The stone's secret waits for a constellation: not shown, not even as a hint.
  k := k + 1; if hw -> 'secrets' <> '[]'::jsonb then f := f || ('s1.secrets:' || (hw -> 'secrets')::text); end if;
  -- The same two however often it is read (it depends only on the space and day).
  k := k + 1; if array(select id from public.world_today_grove_moments(s) order by id) <> ids then f := f || text 's1.stable'; end if;
  dew0 := (select dewdrops from public.worlds where space_id = s);

  ---------------------------------------------------------------- glowing dew, by each of you
  execute 'set local role authenticated';
  st := public.heartwood_moment('glowing-dew');
  execute 'reset role';
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> dew0 + 10 then f := f || ('dew.paid:' || ((select dewdrops from public.worlds where space_id = s) - dew0)); end if;
  k := k + 1; if (select dew from public.world_ledger where space_id = s and claim_key = 'daily:' || v_today || ':moment:glowing-dew') <> 10 then f := f || text 'dew.claim'; end if;
  k := k + 1; if (select amount from public.world_heartwood_growth where space_id = s and claim_key = 'moment:' || v_today || ':glowing-dew:' || a) <> 1 then f := f || text 'dew.growth'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'grove_moments') <> 1 then f := f || text 'dew.counter'; end if;
  k := k + 1; if not exists (select 1 from public.world_events where space_id = s and kind = 'grove_moment' and subject = 'glowing-dew' and actor_id = a and data ->> 'kind' = 'dew')
                 then f := f || text 'dew.event'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'heartwood' -> 'moments') x
                             where x ->> 'id' = 'glowing-dew' and x -> 'done' -> 0 ->> 'by' = a::text) then f := f || text 'dew.snapshot'; end if;
  -- The week's challenge is chosen once the tree exists (the call after it opened).
  k := k + 1; if not exists (select 1 from public.world_weeks where space_id = s and template_id = 'grove-moments') then f := f || text 's1.week'; end if;
  -- Once a day each.
  execute 'set local role authenticated';
  begin perform public.heartwood_moment('glowing-dew'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_done' then f := f || ('dew.twice:' || e); end if;
  -- Home's summary: the tree as the Grove has it, and your own count of today's moments.
  hw := public.world_summary() -> 'heartwood';
  k := k + 1; if (hw ->> 'stage')::int <> 1 or hw -> 'near' is null or hw ->> 'opened_at' is null
                 or hw -> 'milestones' <> (st -> 'heartwood' -> 'milestones') then f := f || ('summary.shape:' || hw::text); end if;
  k := k + 1; if hw -> 'moments' <> '{"total": 2, "done": 1}'::jsonb then f := f || ('summary.mine:' || (hw -> 'moments')::text); end if;
  -- Never growth, thresholds or what comes next (HW-7), nor anything of the day's finds and secrets.
  k := k + 1; if exists (select 1 from jsonb_object_keys(hw) x where x not in ('opened_at', 'stage', 'stage_at', 'near', 'milestones', 'moments'))
                 then f := f || ('summary.keys:' || hw::text); end if;
  -- The partner does it too, independently: growth for them, the dew only once a day.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  k := k + 1; if public.world_summary() -> 'heartwood' -> 'moments' <> '{"total": 2, "done": 0}'::jsonb then f := f || text 'summary.partner'; end if;
  st := public.heartwood_moment('glowing-dew');
  execute 'reset role';
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> dew0 + 10 then f := f || text 'dew.once-per-world'; end if;
  k := k + 1; if (select amount from public.world_heartwood_growth where space_id = s and claim_key = 'moment:' || v_today || ':glowing-dew:' || b) <> 1 then f := f || text 'dew.partner-growth'; end if;
  k := k + 1; if (select jsonb_array_length(x -> 'done') from jsonb_array_elements(st -> 'heartwood' -> 'moments') x where x ->> 'id' = 'glowing-dew') <> 2
                 then f := f || text 'dew.both'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'grove_moments') <> 2 then f := f || text 'dew.counter-2'; end if;
  -- A repeated insert can't slip past the key (two requests at once take turns under the world lock).
  begin insert into public.world_grove_moment_log (space_id, day, moment_id, kind, user_id) values (s, v_today, 'glowing-dew', 'dew', b); e := 'ok';
  exception when others then e := sqlstate; end;
  k := k + 1; if e <> '23505' then f := f || ('dew.key:' || e); end if;

  ---------------------------------------------------------------- refusals
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.heartwood_moment('violet-bud'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('ref.not-today:' || e); end if;
  begin perform public.heartwood_moment('no-such-moment'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('ref.unknown:' || e); end if;
  begin perform public.heartwood_moment('Not An Id'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('ref.invalid:' || e); end if;
  begin perform public.heartwood_moment(null); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('ref.null:' || e); end if;
  execute 'reset role';
  -- Out today, but not at this hour.
  update public.world_grove_moments set phases = v_other where id = 'new-leaf';
  execute 'set local role authenticated';
  begin perform public.heartwood_moment('new-leaf'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('ref.not-now:' || e); end if;
  execute 'reset role';
  update public.world_grove_moments set phases = array['day', 'evening', 'night'] where id = 'new-leaf';
  execute 'set local role authenticated';
  st := public.heartwood_moment('new-leaf');
  execute 'reset role';
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> dew0 + 10 then f := f || text 'sprig.no-dew'; end if;
  -- The week: three moments so far, by both of you.
  k := k + 1; if (select progress from public.world_weeks where space_id = s and template_id = 'grove-moments') <> 3
                 or (select (contributions ->> a::text)::int from public.world_weeks where space_id = s and template_id = 'grove-moments') <> 2
                 or (select (contributions ->> b::text)::int from public.world_weeks where space_id = s and template_id = 'grove-moments') <> 1
                 then f := f || ('week.progress:' || (select progress || ' ' || contributions::text from public.world_weeks where space_id = s and template_id = 'grove-moments')); end if;

  ---------------------------------------------------------------- stage 3: three moments, one a visitor
  insert into public.world_heartwood_reached (space_id, milestone_id, reached_by) values
    (s, 'wild-violets', a), (s, 'second-branch', a), (s, 'sturdy-trunk', a), (s, 'root-flowers', a), (s, 'first-visitors', a),
    (s, 'little-pond', a);
  update public.world_heartwood set stage = 3 where space_id = s;
  -- Today's visitor is the frog; the other two are the new bud and the violets.
  update public.world_grove_creatures set weight = case when id = 'frog' then 10 else 0 end;
  update public.world_grove_moments set weight = case when id in ('new-bud', 'violet-bud') then 10 else 0 end;
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  hw := st -> 'heartwood';
  k := k + 1; if jsonb_array_length(hw -> 'moments') <> 3
                 or (select count(*) from jsonb_array_elements(hw -> 'moments') x where x ->> 'kind' = 'visitor') <> 1
                 or hw -> 'moments' -> 0 ->> 'id' <> 'frog' or hw -> 'moments' -> 0 ->> 'spot' <> 'pond' then f := f || ('s3.moments:' || (hw -> 'moments')::text); end if;
  -- Only what the tree has reached.
  k := k + 1; if exists (select 1 from public.world_today_grove_moments(s) m
                         join public.world_grove_moments x on x.id = m.id
                         where x.milestone is not null and not exists (select 1 from public.world_heartwood_reached r where r.space_id = s and r.milestone_id = x.milestone))
                 then f := f || text 's3.reached'; end if;
  -- A creature not yet unlocked can't be met.
  update public.world_grove_creatures set weight = case when id in ('frog', 'owl') then 10 else 0 end;
  k := k + 1; if exists (select 1 from public.world_today_grove_moments(s) where id = 'owl') then f := f || text 's3.locked-creature'; end if;

  -- Meeting the frog: in the Collection the first time, paid once.
  dew0 := (select dewdrops from public.worlds where space_id = s);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.heartwood_moment('frog');
  execute 'reset role';
  k := k + 1; if (select count from public.world_collection where space_id = s and kind = 'creature' and item_id = 'frog') <> 1 then f := f || text 'frog.collection'; end if;
  k := k + 1; if (select dew from public.world_ledger where space_id = s and claim_key = 'creature:frog') <> 15
                 or (select dewdrops from public.worlds where space_id = s) <> dew0 + 15 then f := f || text 'frog.paid'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'creature_kinds') <> 1
                 or (select value from public.world_counters where space_id = s and counter = 'creatures_met') <> 1 then f := f || text 'frog.counters'; end if;
  k := k + 1; if (select (data ->> 'first')::boolean from public.world_events where space_id = s and kind = 'grove_moment' and subject = 'frog' and actor_id = a) is not true
                 then f := f || text 'frog.event'; end if;
  k := k + 1; if not ((st -> 'heartwood' -> 'creatures') @> jsonb_build_array(jsonb_build_object('id', 'frog', 'by', a))) then f := f || text 'frog.snapshot'; end if;
  -- The partner meets it too: it counts, it doesn't pay again.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.heartwood_moment('frog');
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key like 'creature:%') <> 1
                 or (select dewdrops from public.worlds where space_id = s) <> dew0 + 15 then f := f || text 'frog.once'; end if;
  k := k + 1; if (select count from public.world_collection where space_id = s and kind = 'creature' and item_id = 'frog') <> 2
                 or (select value from public.world_counters where space_id = s and counter = 'creatures_met') <> 2
                 or (select value from public.world_counters where space_id = s and counter = 'creature_kinds') <> 1 then f := f || text 'frog.counts'; end if;
  k := k + 1; if (select (data ->> 'first')::boolean from public.world_events where space_id = s and kind = 'grove_moment' and subject = 'frog' and actor_id = b) is not false
                 then f := f || text 'frog.event-again'; end if;

  ---------------------------------------------------------------- the daily cap still holds
  insert into public.world_heartwood_growth (space_id, source, claim_key, user_id, amount, day)
  values (s, 'water', 'test:fill-cap', a, 12, v_today);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select x ->> 'id' into e from jsonb_array_elements(public.world_state() -> 'heartwood' -> 'moments') x
  where x ->> 'kind' <> 'visitor' and not (x -> 'done') @> jsonb_build_array(jsonb_build_object('by', a)) limit 1;
  st := public.heartwood_moment(e);
  execute 'reset role';
  k := k + 1; if (select amount from public.world_heartwood_growth where space_id = s and claim_key = 'moment:' || v_today || ':' || e || ':' || a) <> 0
                 then f := f || ('cap.moment:' || e); end if;

  ---------------------------------------------------------------- secrets
  execute 'set local role authenticated';
  begin perform public.heartwood_secret('stone-constellation'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('secret.not-yet:' || e); end if;
  begin perform public.heartwood_secret('hollow-acorn'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('secret.not-reached:' || e); end if;
  begin perform public.heartwood_secret('Bad'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('secret.invalid:' || e); end if;
  execute 'reset role';
  -- Your first constellation wakes the stone.
  insert into public.world_achievement_unlocks (space_id, achievement_id, unlocked_by) values (s, 'first-constellation', b);
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if not ((st -> 'heartwood' -> 'secrets') @> '[{"id": "stone-constellation", "found": false, "spot": "stone"}]')
                 or jsonb_array_length(st -> 'heartwood' -> 'secrets') <> 1 then f := f || ('secret.waiting:' || (st -> 'heartwood' -> 'secrets')::text); end if;
  dew0 := (select dewdrops from public.worlds where space_id = s);
  execute 'set local role authenticated';
  st := public.heartwood_secret('stone-constellation');
  execute 'reset role';
  k := k + 1; if not exists (select 1 from public.world_grove_secrets_found where space_id = s and secret_id = 'stone-constellation' and found_by = a)
                 or not exists (select 1 from public.world_collection where space_id = s and kind = 'secret' and item_id = 'stone-constellation')
                 then f := f || text 'secret.found'; end if;
  k := k + 1; if (select dew from public.world_ledger where space_id = s and claim_key = 'secret:stone-constellation') <> 25
                 or (select dewdrops from public.worlds where space_id = s) <> dew0 + 25 then f := f || text 'secret.paid'; end if;
  -- Not capped: it adds growth even on a full day.
  k := k + 1; if (select amount from public.world_heartwood_growth where space_id = s and claim_key = 'secret:stone-constellation') <> 3 then f := f || text 'secret.growth'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'grove_secrets') <> 1 then f := f || text 'secret.counter'; end if;
  k := k + 1; if not ((st -> 'heartwood' -> 'secrets') @> jsonb_build_array(jsonb_build_object('id', 'stone-constellation', 'found', true, 'found_by', a)))
                 then f := f || text 'secret.snapshot'; end if;
  -- Once, by either of you.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.heartwood_secret('stone-constellation'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_claimed' then f := f || ('secret.twice:' || e); end if;
  execute 'reset role';
  -- A secret that isn't out at this hour.
  insert into public.world_heartwood_reached (space_id, milestone_id, reached_by) values (s, 'nesting-birds', a);
  update public.world_grove_secrets set phases = v_other where id = 'nest-feather';
  execute 'set local role authenticated';
  begin perform public.heartwood_secret('nest-feather'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('secret.not-now:' || e); end if;
  execute 'reset role';

  ---------------------------------------------------------------- achievements
  perform public.world_bump(s, a, 'creature_kinds', 6, true);
  k := k + 1; if not exists (select 1 from public.world_achievement_unlocks where space_id = s and achievement_id = 'naturalist')
                 or not exists (select 1 from public.world_stars where space_id = s and source = 'achievement' and source_id = 'naturalist' and style = 'bloom')
                 then f := f || text 'ach.naturalist'; end if;
  -- Its own achievements don't feed the tree.
  k := k + 1; if exists (select 1 from public.world_heartwood_growth where space_id = s and claim_key = 'achievement:naturalist') then f := f || text 'ach.no-feed'; end if;

  ---------------------------------------------------------------- integrity
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> (select sum(dew) from public.world_ledger where space_id = s)
                 or (select xp from public.worlds where space_id = s) <> 1000 + (select sum(xp) from public.world_ledger where space_id = s) - lx0
                 then f := f || text 'inv.ledger'; end if;
  -- Kept: the log and the found secret are still there on the next read.
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_grove_moment_log where space_id = s and day = v_today) <> 6
                 or not ((st -> 'heartwood' -> 'secrets') @> '[{"id": "stone-constellation", "found": true}]') then f := f || text 'inv.kept'; end if;

  ---------------------------------------------------------------- an outsider
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if (select count(*) from public.world_grove_moment_log) <> 0 or (select count(*) from public.world_grove_secrets_found) <> 0
                 then f := f || text 'out.read'; end if;
  begin perform public.heartwood_moment('glowing-dew'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('out.moment:' || e); end if;
  begin perform public.heartwood_secret('stone-constellation'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('out.secret:' || e); end if;
  -- Their Home sees only their own world, which has no tree.
  k := k + 1; if (public.world_summary() -> 'heartwood') <> 'null'::jsonb then f := f || text 'out.summary'; end if;
  execute 'reset role';
  k := k + 1; if st -> 'heartwood' <> 'null'::jsonb then f := f || text 'out.snapshot'; end if;

  raise exception 'WORLD-MOMENTS n=% failed=%: %', k, cardinality(f), f;
end;
$$;
