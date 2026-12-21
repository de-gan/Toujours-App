-- Our Little World · the Heartwood's growth and progression (rolled back:
-- nothing persists). Same method as 01_foundation.sql:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/09_heartwood.sql
--   → ERROR: WORLD-HEARTWOOD n=… failed=0: {}
--
-- Time is simulated by moving the tree's opening day back (its age and
-- passive growth count from there) and, for "the next day", by moving
-- today's contributions to yesterday. The day's Grove find is forced
-- through the catalog weights and phases.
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
  v  int;
  v_today date;
  v_week  date;
  plant uuid;
  spot text;
  star_h uuid;
  star_o uuid;
  stamp timestamptz;
  paid int;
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
  -- Only one weekly challenge can be chosen: the Heartwood's lights.
  update public.world_challenge_templates set weight = case when id = 'heartwood-lights' then 1 else 0 end;
  -- The Grove's find today is the glowing mushroom, out at any hour.
  update public.world_discoveries set weight = case when id = 'glow-mushroom' then 20 else 0 end, phases = array['day', 'evening', 'night']
  where location_id = 'grove';
  v_today := public.space_today(s);
  v_week := public.world_week_start(s);

  ---------------------------------------------------------------- catalog
  k := k + 1; if (select array_agg(stage order by stage) from public.world_heartwood_stages) <> '{1,2,3,4,5}' then f := f || text 'cat.stages'; end if;
  k := k + 1; if exists (select 1 from public.world_heartwood_stages x join public.world_heartwood_stages y on y.stage = x.stage + 1
                         where y.growth <= x.growth or y.min_days <= x.min_days) then f := f || text 'cat.monotonic'; end if;
  -- A milestone comes with or after its stage, and (unless it waits for an
  -- achievement) before the next stage.
  k := k + 1; if exists (select 1 from public.world_heartwood_milestones m join public.world_heartwood_stages x on x.stage = m.stage
                         left join public.world_heartwood_stages y on y.stage = m.stage + 1
                         where m.growth < x.growth or m.min_days < x.min_days
                            or (m.requirement = '{}'::jsonb and y.stage is not null and (m.growth >= y.growth or m.min_days >= y.min_days)))
                 then f := f || text 'cat.milestones'; end if;
  k := k + 1; if (select count(*) from public.world_heartwood_milestones) < 25
                 or exists (select 1 from public.world_heartwood_stages x where (select count(*) from public.world_heartwood_milestones m where m.stage = x.stage) < 4)
                 then f := f || text 'cat.per-stage'; end if;
  k := k + 1; if exists (select 1 from public.world_challenge_templates where weight > 0 and id not in ('heartwood-lights'))
                 then f := f || text 'cat.weights'; end if;

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform count(*) from public.world_heartwood; e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('anon.read:' || e); end if;
  begin perform public.heartwood_light(); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('anon.light:' || e); end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.heartwood_light(); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_member' then f := f || ('nospace.light:' || e); end if;
  -- Catalogs are readable; state can't be written; helpers can't be called.
  k := k + 1; if (select count(*) from public.world_heartwood_milestones) < 25 then f := f || text 'auth.catalog'; end if;
  begin insert into public.world_heartwood_growth (space_id, source, claim_key, amount, day) values (s, 'light', 'x', 1, v_today); e := 'ok';
  exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('auth.insert:' || e); end if;
  begin update public.world_heartwood set growth = 9999; e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('auth.update:' || e); end if;
  begin perform public.world_heartwood_add(s, n, 'light', 'x'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('auth.add:' || e); end if;
  begin perform public.world_heartwood_settle(s, n); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('auth.settle:' || e); end if;
  execute 'reset role';

  ---------------------------------------------------------------- before the Grove opens
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  begin perform public.heartwood_light(); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('closed.light:' || e); end if;
  begin perform public.heartwood_find('roots'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('closed.find:' || e); end if;
  execute 'reset role';
  k := k + 1; if st -> 'heartwood' <> 'null'::jsonb then f := f || text 'closed.snapshot'; end if;
  k := k + 1; if exists (select 1 from public.world_heartwood where space_id = s) then f := f || text 'closed.row'; end if;
  -- Nothing counts before it exists, and the Heartwood's weeks aren't chosen.
  k := k + 1; if public.world_heartwood_add(s, a, 'water', 'water:test') <> 0
                 or exists (select 1 from public.world_heartwood_growth where space_id = s) then f := f || text 'closed.add'; end if;
  k := k + 1; if exists (select 1 from public.world_weeks where space_id = s) then f := f || text 'closed.week'; end if;

  ---------------------------------------------------------------- opening
  update public.worlds set level = 5, xp = 1000 where space_id = s;
  insert into public.world_achievement_unlocks (space_id, achievement_id, unlocked_by) values (s, 'first-bloom', a);

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  hw := st -> 'heartwood';
  -- Members read their own tree's state.
  k := k + 1; if (select count(*) from public.world_heartwood where space_id = s) <> 1 then f := f || text 'open.read'; end if;
  execute 'reset role';
  k := k + 1; if hw = 'null'::jsonb or (hw ->> 'stage')::int <> 1 or (hw ->> 'opened_by')::uuid <> b or (hw ->> 'days')::int <> 0
                 then f := f || ('open.snapshot:' || coalesce(hw::text, 'null')); end if;
  k := k + 1; if hw ? 'growth' then f := f || text 'open.no-numbers'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'heartwood_opened') <> 1 then f := f || text 'open.event'; end if;
  k := k + 1; if not exists (select 1 from public.world_achievement_unlocks where space_id = s and achievement_id = 'a-little-beginning')
                 then f := f || text 'open.achievement'; end if;
  k := k + 1; if not (hw -> 'milestones') @> '[{"id": "first-leaves"}, {"id": "glowing-stone"}]'
                 or jsonb_array_length(hw -> 'milestones') <> 2 then f := f || ('open.milestones:' || (hw -> 'milestones')::text); end if;
  k := k + 1; if not exists (select 1 from public.world_ledger where space_id = s and claim_key = 'heartwood:first-leaves') then f := f || text 'open.claim'; end if;
  k := k + 1; if (hw -> 'find' ->> 'id') <> 'glow-mushroom' or (hw -> 'find' ->> 'found')::boolean then f := f || ('open.find:' || (hw -> 'find')::text); end if;
  -- Its own achievement doesn't feed it.
  k := k + 1; if exists (select 1 from public.world_heartwood_growth where space_id = s) then f := f || text 'open.self-feed'; end if;

  -- Opening is once.
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'heartwood_opened') <> 1 then f := f || text 'open.once'; end if;
  k := k + 1; if (select template_id from public.world_weeks where space_id = s and week_start = v_week) is distinct from 'heartwood-lights'
                 then f := f || text 'open.week'; end if;

  ---------------------------------------------------------------- lights: once a day for each of you
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.heartwood_light();
  begin perform public.heartwood_light(); e := 'ok'; exception when others then e := sqlerrm; end;
  execute 'reset role';
  k := k + 1; if e <> 'world:already_done' then f := f || ('light.twice:' || e); end if;
  k := k + 1; if not (st -> 'heartwood' -> 'lights') @> jsonb_build_array(jsonb_build_object('by', a)) then f := f || text 'light.snapshot'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.heartwood_light();
  execute 'reset role';
  k := k + 1; if jsonb_array_length(st -> 'heartwood' -> 'lights') <> 2 then f := f || text 'light.both'; end if;
  k := k + 1; if (select growth from public.world_heartwood where space_id = s) <> 4 then f := f || ('light.growth:' || (select growth from public.world_heartwood where space_id = s)); end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'heartwood_lights') <> 2 then f := f || text 'light.counter'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'heartwood_lit') <> 2 then f := f || text 'light.events'; end if;
  k := k + 1; if (select progress from public.world_weeks where space_id = s and week_start = v_week) <> 2
                 or (select contributions from public.world_weeks where space_id = s and week_start = v_week) <> jsonb_build_object(a, 1, b, 1)
                 then f := f || text 'light.week'; end if;
  -- Realtime: the light was announced on the space's private topic, kind and version only.
  k := k + 1; if not exists (select 1 from realtime.messages m where m.topic = 'world:' || s and m.private and m.event = 'changed'
                             and m.payload ->> 'kind' = 'heartwood_lit' and not m.payload ? 'by') then f := f || text 'light.realtime'; end if;

  ---------------------------------------------------------------- the day's activities: each once a day, and variety counts
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_plant('meadow-bed-1', 0, 'tulip-red');
  plant := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'plants') x limit 1);
  st := public.world_water(plant);
  st := public.world_collect_dew();
  st := public.world_plant('meadow-bed-1', 1, 'tulip-red');
  execute 'reset role';
  -- planting +1 (once a day, not per seed), water +1, dew +1; the first
  -- plant and watering achievements +2 each. Growth is the sum of its rows.
  k := k + 1; if (select count(*) from public.world_heartwood_growth where space_id = s and source in ('planting', 'water', 'dew') and amount = 1) <> 3
                 then f := f || text 'day.sources'; end if;
  k := k + 1; if not exists (select 1 from public.world_heartwood_growth where space_id = s and claim_key = 'achievement:first-sprout' and amount = 2)
                 then f := f || text 'day.achievement'; end if;
  k := k + 1; if (select growth from public.world_heartwood where space_id = s) <> (select sum(amount) from public.world_heartwood_growth where space_id = s)
                 then f := f || ('day.growth:' || (select growth from public.world_heartwood where space_id = s)); end if;
  k := k + 1; if (select count(*) from public.world_heartwood_growth where space_id = s and source = 'planting') <> 1 then f := f || text 'day.planting-once'; end if;
  k := k + 1; if (select user_id from public.world_heartwood_growth where space_id = s and source = 'water') <> a then f := f || text 'day.by'; end if;
  -- The same claim again counts nothing.
  k := k + 1; if public.world_heartwood_add(s, a, 'water', 'water:' || v_today) <> 0 then f := f || text 'day.duplicate'; end if;
  k := k + 1; if public.world_heartwood_add(s, a, 'not-a-source', 'x:1') <> 0 then f := f || text 'day.unknown'; end if;

  ---------------------------------------------------------------- the Grove's find
  spot := (select t.spot from public.world_today_grove_find(s) t);
  v := (select growth from public.world_heartwood where space_id = s);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.heartwood_find(null); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('find.null:' || e); end if;
  begin perform public.heartwood_find(case when spot = 'roots' then 'stump' else 'roots' end); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('find.elsewhere:' || e); end if;
  st := public.heartwood_find(spot);
  begin perform public.heartwood_find(spot); e := 'ok'; exception when others then e := sqlerrm; end;
  execute 'reset role';
  k := k + 1; if e <> 'world:already_claimed' then f := f || ('find.twice:' || e); end if;
  k := k + 1; if not (st -> 'heartwood' -> 'find' ->> 'found')::boolean or (st -> 'heartwood' -> 'find' ->> 'found_by')::uuid <> b then f := f || text 'find.snapshot'; end if;
  k := k + 1; if (select first_by from public.world_collection where space_id = s and kind = 'discovery' and item_id = 'glow-mushroom') <> b then f := f || text 'find.collection'; end if;
  k := k + 1; if (select dew from public.world_ledger where space_id = s and claim_key = 'daily:' || v_today || ':grove') <> 20 then f := f || text 'find.reward'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'grove_discoveries') <> 1 then f := f || text 'find.counter'; end if;
  k := k + 1; if not exists (select 1 from public.world_day_activities where space_id = s and day = v_today and activity = 'grove' and user_id = b) then f := f || text 'find.activity'; end if;
  -- +2 for the find (and +2 more for the first-discovery achievement).
  k := k + 1; if not exists (select 1 from public.world_heartwood_growth where space_id = s and claim_key = 'grove-find:' || v_today and amount = 2 and user_id = b)
                 or (select growth from public.world_heartwood where space_id = s) <> (select sum(amount) from public.world_heartwood_growth where space_id = s)
                 then f := f || ('find.growth:' || (select growth from public.world_heartwood where space_id = s) - v); end if;
  -- The Meadow's own find is still the Meadow's.
  k := k + 1; if exists (select 1 from public.world_today_discovery(s) t join public.world_discoveries d on d.id = t.id where d.location_id <> 'meadow')
                 then f := f || text 'find.meadow'; end if;

  ---------------------------------------------------------------- the daily cap
  -- Room for one more point today.
  v := (select sum(g.amount) from public.world_heartwood_growth g join public.world_heartwood_sources x on x.id = g.source
        where g.space_id = s and g.day = v_today and x.capped);
  update public.world_settings set value = jsonb_build_object('daily_cap', v + 1, 'passive_every', 2, 'near', 0.85) where key = 'heartwood';
  v := (select growth from public.world_heartwood where space_id = s);
  k := k + 1; if public.world_heartwood_add(s, a, 'bloom', 'bloom:t1') <> 1 then f := f || text 'cap.under'; end if;
  paid := public.world_heartwood_add(s, a, 'bloom', 'bloom:t2');
  k := k + 1; if paid <> 0 or not exists (select 1 from public.world_heartwood_growth where space_id = s and claim_key = 'bloom:t2' and amount = 0)
                 then f := f || ('cap.over:' || paid || ':' || coalesce((select amount from public.world_heartwood_growth where space_id = s and claim_key = 'bloom:t2')::text, 'none')); end if;
  k := k + 1; if public.world_heartwood_add(s, a, 'bloom', 'bloom:t3') <> 0
                 or exists (select 1 from public.world_heartwood_growth where space_id = s and claim_key = 'bloom:t3') then f := f || text 'cap.per-day'; end if;
  -- One-off milestones elsewhere aren't capped.
  k := k + 1; if public.world_heartwood_add(s, a, 'room', 'room:test') <> 4 then f := f || text 'cap.one-off'; end if;
  k := k + 1; if (select growth from public.world_heartwood where space_id = s) <> v + 5 then f := f || ('cap.growth:' || (select growth from public.world_heartwood where space_id = s)); end if;
  update public.world_settings set value = '{"daily_cap": 12, "passive_every": 2, "near": 0.85}' where key = 'heartwood';

  ---------------------------------------------------------------- stages wait for time as well as growth
  update public.world_heartwood set growth = 100 where space_id = s;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if (st -> 'heartwood' ->> 'stage')::int <> 1 then f := f || text 'time.too-soon'; end if;
  k := k + 1; if (st -> 'heartwood' -> 'milestones') @> '[{"id": "grass-tufts"}]' then f := f || text 'time.milestone-soon'; end if;
  k := k + 1; if not (st -> 'heartwood' ->> 'near')::boolean then f := f || text 'time.near'; end if;

  -- Ten days later (no one did anything meanwhile).
  update public.world_heartwood set opened_on = opened_on - 10 where space_id = s;
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  hw := st -> 'heartwood';
  k := k + 1; if (hw ->> 'stage')::int <> 2 or (hw ->> 'days')::int <> 10 then f := f || ('time.stage2:' || (hw ->> 'stage')); end if;
  k := k + 1; if public.world_heartwood_effective(s) <> (select growth from public.world_heartwood where space_id = s) + 5 then f := f || ('time.passive:' || public.world_heartwood_effective(s)); end if;
  k := k + 1; if not (hw -> 'milestones') @> '[{"id": "grass-tufts"}, {"id": "wild-violets"}, {"id": "second-branch"}, {"id": "sturdy-trunk"}]'
                 or (hw -> 'milestones') @> '[{"id": "root-flowers"}]' then f := f || ('time.milestones:' || (hw -> 'milestones')::text); end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'heartwood_stage' and subject = '2') <> 1 then f := f || text 'time.event'; end if;
  k := k + 1; if (select dew from public.world_ledger where space_id = s and claim_key = 'heartwood:stage:2') <> 40 then f := f || text 'time.reward'; end if;
  k := k + 1; if not exists (select 1 from public.world_stars where space_id = s and source = 'achievement' and source_id = 'taking-root') then f := f || text 'time.star'; end if;

  -- A special milestone waits for its achievement.
  k := k + 1; if (hw -> 'milestones') @> '[{"id": "wishing-ribbons"}]' then f := f || text 'special.early'; end if;
  insert into public.world_achievement_unlocks (space_id, achievement_id, unlocked_by) values (s, 'weekly-explorer', b);
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if not (st -> 'heartwood' -> 'milestones') @> '[{"id": "wishing-ribbons"}]' then f := f || text 'special.reached'; end if;

  -- Nothing is ever lost: growth falling (a catalog change, say) keeps what was reached.
  v := jsonb_array_length(st -> 'heartwood' -> 'milestones');
  update public.world_heartwood set growth = 0 where space_id = s;
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if (st -> 'heartwood' ->> 'stage')::int <> 2 or jsonb_array_length(st -> 'heartwood' -> 'milestones') <> v then f := f || text 'keep'; end if;

  -- A long quiet spell: everything due arrives at once, stage by stage, and
  -- stage 5 still waits for level 10.
  update public.world_heartwood set growth = 2000, opened_on = opened_on - 400 where space_id = s;
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  hw := st -> 'heartwood';
  k := k + 1; if (hw ->> 'stage')::int <> 4 then f := f || ('quiet.stage:' || (hw ->> 'stage')); end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'heartwood_stage') <> 3 then f := f || text 'quiet.each-stage'; end if;
  k := k + 1; if (hw -> 'milestones') @> '[{"id": "golden-crown"}]' then f := f || text 'quiet.stage5-early'; end if;
  k := k + 1; if not exists (select 1 from public.world_achievement_unlocks where space_id = s and achievement_id = 'flourishing') then f := f || text 'quiet.ach'; end if;
  update public.worlds set level = 10, xp = 4500 where space_id = s;
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  hw := st -> 'heartwood';
  k := k + 1; if (hw ->> 'stage')::int <> 5 or (hw ->> 'near')::boolean then f := f || text 'quiet.stage5'; end if;
  -- Every milestone without a missing requirement is reached (cottage-lanterns,
  -- moonflowers, star-blossoms and rose-arbour wait for their achievements).
  k := k + 1; if jsonb_array_length(hw -> 'milestones') <> (select count(*) from public.world_heartwood_milestones) - 4
                 then f := f || ('quiet.all:' || jsonb_array_length(hw -> 'milestones')); end if;
  k := k + 1; if not exists (select 1 from public.world_stars where space_id = s and style = 'heartwood' and source_id = 'a-world-of-its-own') then f := f || text 'quiet.star'; end if;
  k := k + 1; if not exists (select 1 from public.world_achievement_unlocks where space_id = s and achievement_id = 'little-wonders') then f := f || text 'quiet.wonders'; end if;
  -- Each stage and milestone paid exactly once.
  paid := (select count(*) from public.world_ledger where space_id = s and claim_key like 'heartwood:%');
  k := k + 1; if paid <> (select count(*) from public.world_heartwood_reached where space_id = s) + 4 then f := f || ('quiet.paid:' || paid); end if;
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key like 'heartwood:%') <> paid then f := f || text 'quiet.paid-once'; end if;
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> (select sum(dew) from public.world_ledger where space_id = s)
                 then f := f || text 'ledger.balance'; end if;

  ---------------------------------------------------------------- the next day, and the weekly challenge
  update public.world_heartwood_growth
  set day = day - 1, claim_key = replace(claim_key, v_today::text, (v_today - 1)::text)
  where space_id = s and day = v_today;
  update public.world_weeks set progress = 5 where space_id = s and week_start = v_week;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.heartwood_light();
  execute 'reset role';
  k := k + 1; if (select completed_at from public.world_weeks where space_id = s and week_start = v_week) is null then f := f || text 'week.complete'; end if;
  k := k + 1; if (select amount from public.world_heartwood_growth where space_id = s and claim_key = 'challenge:' || v_week) <> 6
                 then f := f || text 'week.growth'; end if;
  k := k + 1; if (select contributions ->> a::text from public.world_weeks where space_id = s and week_start = v_week)::int <> 2 then f := f || text 'week.contribution'; end if;
  k := k + 1; if (select count(*) from public.world_heartwood_growth where space_id = s and source = 'light' and day = v_today) <> 1 then f := f || text 'week.new-day'; end if;
  -- Recent help, by whom (no totals).
  k := k + 1; if not (st -> 'heartwood' -> 'recent') @> jsonb_build_array(jsonb_build_object('source', 'challenge', 'by', a)) then f := f || text 'recent'; end if;

  ---------------------------------------------------------------- the heartwood star keeps its look
  star_h := (select id from public.world_stars where space_id = s and style = 'heartwood');
  star_o := (select id from public.world_stars where space_id = s and special and style <> 'heartwood' limit 1);
  execute 'set local role authenticated';
  stamp := (select updated_at from public.world_stars where id = star_o);
  begin perform public.world_edit_star(star_o, 't', null, null, null, null, 'heartwood', stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('star.borrow:' || e); end if;
  stamp := (select updated_at from public.world_stars where id = star_h);
  begin perform public.world_edit_star(star_h, 'Our tree', null, null, null, null, 'heartwood', stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'ok' then f := f || ('star.own:' || e); end if;
  execute 'reset role';

  ---------------------------------------------------------------- an outsider
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if st -> 'heartwood' <> 'null'::jsonb then f := f || text 'out.snapshot'; end if;
  k := k + 1; if (select count(*) from public.world_heartwood) <> 0 or (select count(*) from public.world_heartwood_growth) <> 0
                 or (select count(*) from public.world_heartwood_reached) <> 0 then f := f || text 'out.read'; end if;
  begin perform public.heartwood_light(); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('out.light:' || e); end if;
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.world_heartwood where space_id = s2) then f := f || text 'out.row'; end if;

  raise exception 'WORLD-HEARTWOOD n=% failed=%: %', k, cardinality(f), f;
end;
$$;
