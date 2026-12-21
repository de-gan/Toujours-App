-- Our Little World · Phase 4 database tests: progression, puzzles, weather,
-- cosmetics (rolled back: nothing persists). Same method as 01_foundation.sql:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/04_progress.sql
--   → ERROR: WORLD-PROGRESS n=… failed=0: {}
--
-- The day's puzzle, discovery and weather are forced through the catalog
-- weights and world_settings; night is forced through the `time` setting.
do $$
declare
  a  uuid := gen_random_uuid();
  b  uuid := gen_random_uuid();
  o  uuid := gen_random_uuid();
  s  uuid;
  s2 uuid;
  st jsonb;
  board jsonb;
  flips jsonb;
  e  text;
  f  text[] := '{}';
  k  int := 0;
  v  int;
  dew0 int;
  plant uuid;
  spot text;
  w  jsonb;
begin
  ---------------------------------------------------------------- fixtures
  insert into auth.users (id, email, aud, role) values
    (a, 'world-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'world-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'world-test-o-' || o || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by) values ('World test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('World test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');
  update public.world_settings set value = '{"chance": 0}' where key = 'celestial';
  -- Today's puzzle is the memory game, unless a test says otherwise.
  update public.world_minigames set weight = case when id = 'flower-pairs' then 1 else 0 end;

  ---------------------------------------------------------------- catalog
  k := k + 1; if (select count(*) from public.world_minigames) <> 2 then f := f || text 'cat.games'; end if;
  k := k + 1; if (select count(*) from public.world_cosmetics where slot = 'cottage') <> 4 then f := f || text 'cat.cosmetics'; end if;
  k := k + 1; if (select (reward ->> 'dew')::int from public.world_levels where level = 2) <> 20
                 or (select reward from public.world_levels where level = 1) <> '{}'::jsonb then f := f || text 'cat.levels'; end if;
  k := k + 1; if (select count(*) from public.world_achievements
                  where id in ('first-sprout', 'first-bloom', 'rose-collector', 'garden-enthusiast', 'night-explorer',
                               'celestial-gardener', 'weekly-explorer', 'master-of-the-meadow')) <> 8 then f := f || text 'cat.named'; end if;
  k := k + 1; if exists (select 1 from public.world_achievements where category is null) then f := f || text 'cat.categories'; end if;
  k := k + 1; if not exists (select 1 from public.world_challenge_templates where id = 'puzzle-week' and metric = 'minigames') then f := f || text 'cat.week'; end if;

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform public.world_play('flower-pairs', '{}'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.play'; end if;
  begin perform public.world_buy_cosmetic('cottage-sky'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.buy'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_minigame_board(s, 'flower-pairs', current_date); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.board'; end if;
  begin perform public.world_weather(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.weather'; end if;
  begin perform public.world_snapshot_sky(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.snapshot'; end if;

  ---------------------------------------------------------------- the snapshot
  st := public.world_state();
  k := k + 1; if st -> 'today' -> 'minigame' ->> 'id' <> 'flower-pairs'
                 or jsonb_array_length(st -> 'today' -> 'minigame' -> 'board' -> 'cards') <> 12
                 or (st -> 'today' -> 'minigame' ->> 'done')::boolean then f := f || text 'snap.game'; end if;
  k := k + 1; if (st -> 'time' -> 'weather' ->> 'kind') not in ('clear', 'rain') or not (st -> 'time' -> 'weather' ? 'next_at') then f := f || text 'snap.weather'; end if;
  k := k + 1; if st -> 'world' -> 'cosmetics' <> '{}'::jsonb or st -> 'cosmetics_owned' <> '[]'::jsonb then f := f || text 'snap.cosmetics'; end if;
  k := k + 1; if not (st -> 'today' ? 'celestial' and st -> 'today' ? 'discovery' and st ? 'stars') then f := f || text 'snap.kept'; end if;
  -- The same board every time today.
  board := st -> 'today' -> 'minigame' -> 'board';
  k := k + 1; if (public.world_state() -> 'today' -> 'minigame' -> 'board') <> board then f := f || text 'snap.stable'; end if;
  -- Each flower twice.
  k := k + 1; if exists (select 1 from jsonb_array_elements_text(board -> 'cards') c group by c having count(*) <> 2) then f := f || text 'snap.pairs'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- puzzle: answers
  -- A perfect game: each flower's two cards in turn.
  select jsonb_agg(x.i order by x.c, x.i) into flips
  from (select c, (ord - 1)::int as i from jsonb_array_elements_text(board -> 'cards') with ordinality as t(c, ord)) x;
  k := k + 1; if not public.world_minigame_solved('flower-pairs', board, jsonb_build_object('flips', flips)) then f := f || text 'solve.perfect'; end if;
  -- Misses on the way are fine; stopping early is not.
  select (ord - 1)::int into v from jsonb_array_elements_text(board -> 'cards') with ordinality as t(c, ord)
  where c <> board -> 'cards' ->> 0 order by ord limit 1;
  k := k + 1; if not public.world_minigame_solved('flower-pairs', board, jsonb_build_object('flips', jsonb_build_array(0, v) || flips))
                 then f := f || text 'solve.misses'; end if;
  k := k + 1; if public.world_minigame_solved('flower-pairs', board, jsonb_build_object('flips', flips - (jsonb_array_length(flips) - 1) - (jsonb_array_length(flips) - 2)))
                 then f := f || text 'solve.early'; end if;
  k := k + 1; if public.world_minigame_solved('flower-pairs', board, jsonb_build_object('flips', flips || flips)) then f := f || text 'solve.reflip'; end if;
  k := k + 1; if public.world_minigame_solved('flower-pairs', board, jsonb_build_object('flips', '[0, 0]'::jsonb)) then f := f || text 'solve.same'; end if;
  k := k + 1; if public.world_minigame_solved('flower-pairs', board, jsonb_build_object('flips', '[0, 99]'::jsonb)) then f := f || text 'solve.range'; end if;
  k := k + 1; if public.world_minigame_solved('flower-pairs', board, jsonb_build_object('flips', '[0]'::jsonb)) then f := f || text 'solve.odd'; end if;
  k := k + 1; if public.world_minigame_solved('flower-pairs', board, jsonb_build_object('flips', '["0", "1"]'::jsonb)) then f := f || text 'solve.type'; end if;
  k := k + 1; if public.world_minigame_solved('flower-pairs', board, '{"solved": true}') then f := f || text 'solve.flag'; end if;
  -- Seed sorting: every seed in its own flower's pot.
  board := public.world_minigame_board(s, 'seed-sort', current_date);
  k := k + 1; if jsonb_array_length(board -> 'seeds') <> 8 or jsonb_array_length(board -> 'kinds') <> 4 then f := f || text 'seed.board'; end if;
  k := k + 1; if not public.world_minigame_solved('seed-sort', board, jsonb_build_object('pots', board -> 'seeds')) then f := f || text 'seed.right'; end if;
  k := k + 1; if public.world_minigame_solved('seed-sort', board, jsonb_build_object('pots', board -> 'kinds')) then f := f || text 'seed.wrong'; end if;
  board := public.world_minigame_board(s, 'flower-pairs', public.space_today(s));

  ---------------------------------------------------------------- puzzle: playing
  -- This week's challenge counts puzzles.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  update public.world_weeks set template_id = 'puzzle-week', target = 4, progress = 0, contributions = '{}', completed_at = null
  where space_id = s and week_start = public.world_week_start(s);
  select dewdrops into dew0 from public.worlds where space_id = s;
  select jsonb_agg(x.i order by x.c, x.i) into flips
  from (select c, (ord - 1)::int as i from jsonb_array_elements_text(board -> 'cards') with ordinality as t(c, ord)) x;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_play('flower-pairs', '{"flips": [0, 1]}'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:wrong_answer' then f := f || ('play.wrong:' || e); end if;
  begin perform public.world_play('seed-sort', jsonb_build_object('flips', flips)); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('play.other-game:' || e); end if;
  begin perform public.world_play('flower-pairs', jsonb_build_object('flips', (select jsonb_agg(1) from generate_series(1, 3000)))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('play.huge:' || e); end if;
  st := public.world_play('flower-pairs', jsonb_build_object('flips', flips));
  k := k + 1; if not (st -> 'today' -> 'minigame' ->> 'done')::boolean or (st -> 'today' -> 'minigame' ->> 'done_by')::uuid <> b then f := f || text 'play.done'; end if;
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> dew0 + 20 then f := f || ('play.dew:' || ((st -> 'world' ->> 'dewdrops')::int - dew0)); end if;
  k := k + 1; if (st -> 'week' ->> 'progress')::int <> 1 or (st -> 'week' -> 'contributions' ->> b::text)::int <> 1 then f := f || text 'play.week'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_play('flower-pairs', jsonb_build_object('flips', flips)); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_claimed' then f := f || ('play.twice:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key like 'daily:%:challenge') <> 1 then f := f || text 'play.ledger'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'minigames') <> 1 then f := f || text 'play.counter'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'puzzle_solved' and actor_id = b) <> 1 then f := f || text 'play.event'; end if;
  -- The other world plays its own board.
  k := k + 1; if public.world_minigame_board(s2, 'flower-pairs', public.space_today(s)) = board then f := f || text 'play.other-board'; end if;

  ---------------------------------------------------------------- levels
  update public.worlds set xp = 0, level = 1 where space_id = s;
  delete from public.world_ledger where space_id = s and reason = 'level';
  select dewdrops into dew0 from public.worlds where space_id = s;
  perform public.world_grant(s, a, 0, 300, 'daily', 'test:xp', null);
  k := k + 1; if (select level from public.worlds where space_id = s) <> 3 then f := f || text 'level.reached'; end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and reason = 'level' and claim_key in ('level:2', 'level:3')) <> 2
                 then f := f || text 'level.paid'; end if;
  -- 20 + 30 for the levels; achievements for levels 2 and 3 add their own.
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) - dew0
                 <> 50 + (select coalesce(sum((reward ->> 'dew')::int), 0) from public.world_achievements where counter = 'level' and threshold between 2 and 3)
                 then f := f || text 'level.dew'; end if;
  perform public.world_grant(s, a, 0, 1, 'daily', 'test:xp2', null);
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and reason = 'level') <> 2 then f := f || text 'level.once'; end if;

  ---------------------------------------------------------------- night, finds and roses
  update public.world_settings set value = '{"day_starts": 24, "evening_starts": 24, "night_starts": 0}' where key = 'time';
  update public.world_discoveries set weight = case when id = 'robin-feather' then 1 else 0 end where location_id = 'meadow';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_plant('meadow-bed-1', 0, 'tulip-red');
  select (x ->> 'id')::uuid into plant from jsonb_array_elements(st -> 'plants') x limit 1;
  st := public.world_water(plant);
  execute 'reset role';
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'night_waterings') <> 1 then f := f || text 'night.water'; end if;
  select d.spot into spot from public.world_today_discovery(s) d;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_discover(spot);
  execute 'reset role';
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'night_finds') <> 1 then f := f || text 'night.find'; end if;
  perform public.world_event(s, null, 'bloomed', 'rose-white', jsonb_build_object('plant', plant));
  perform public.world_event(s, null, 'bloomed', 'tulip-red', jsonb_build_object('plant', plant));
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'roses_bloomed') <> 1 then f := f || text 'night.roses'; end if;
  -- Daytime waterings don't count.
  update public.world_settings set value = '{"day_starts": 0, "evening_starts": 24, "night_starts": 24}' where key = 'time';
  perform public.world_event(s, a, 'watered', 'tulip-red', jsonb_build_object('plant', plant));
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'night_waterings') <> 1 then f := f || text 'night.day'; end if;

  ---------------------------------------------------------------- discoveries opened by achievements
  update public.world_discoveries set weight = case when id = 'moon-moth' then 1 else 0 end where location_id = 'meadow';
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.world_today_discovery(s2)) then f := f || text 'disc.locked'; end if;
  perform public.world_bump(s2, o, 'night_finds', 3, false);
  k := k + 1; if (select id from public.world_today_discovery(s2)) is distinct from 'moon-moth' then f := f || text 'disc.opened'; end if;
  k := k + 1; if not exists (select 1 from public.world_achievement_unlocks where space_id = s2 and achievement_id = 'night-explorer') then f := f || text 'disc.achievement'; end if;
  -- The Grove's finds never appear in the Meadow.
  update public.world_discoveries set weight = 0 where location_id = 'meadow';
  k := k + 1; if exists (select 1 from public.world_today_discovery(s2)) then f := f || text 'disc.grove'; end if;

  ---------------------------------------------------------------- weather
  update public.world_settings set value = '{"rain_chance": 0}' where key = 'weather';
  k := k + 1; if public.world_weather(s) ->> 'kind' <> 'clear' then f := f || text 'weather.never'; end if;
  update public.world_settings set value = '{"rain_chance": 1, "min_hours": 2, "max_hours": 5, "earliest": 6, "latest": 22}' where key = 'weather';
  w := public.world_weather(s);
  k := k + 1; if (w ->> 'next_at')::timestamptz <= now() or (w ->> 'next_at')::timestamptz > now() + interval '25 hours' then f := f || text 'weather.next'; end if;
  k := k + 1; if public.world_weather(s) <> w then f := f || text 'weather.stable'; end if;
  select count(*) filter (where public.world_hash_unit(g || ':rain') < 0.22) into v from generate_series(1, 2000) g;
  k := k + 1; if v not between 360 and 520 then f := f || ('weather.share:' || v); end if;

  ---------------------------------------------------------------- cosmetics
  update public.worlds set dewdrops = 100, level = 3 where space_id = s;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_buy_cosmetic('cottage-sky');
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> 60 or st -> 'world' -> 'cosmetics' ->> 'cottage' <> 'cottage-sky'
                 or st -> 'cosmetics_owned' <> '["cottage-sky"]'::jsonb then f := f || text 'cos.buy'; end if;
  begin perform public.world_buy_cosmetic('cottage-plum'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('cos.locked:' || e); end if;
  begin perform public.world_buy_cosmetic('cottage-nowhere'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('cos.unknown:' || e); end if;
  st := public.world_use_cosmetic('cottage', null);
  k := k + 1; if st -> 'world' -> 'cosmetics' <> '{}'::jsonb then f := f || text 'cos.reset'; end if;
  begin perform public.world_use_cosmetic('cottage', 'cottage-rose'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('cos.not-owned:' || e); end if;
  begin perform public.world_use_cosmetic('roof', null); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('cos.slot:' || e); end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_buy_cosmetic('cottage-sky'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_owned' then f := f || ('cos.twice:' || e); end if;
  st := public.world_use_cosmetic('cottage', 'cottage-sky');
  k := k + 1; if st -> 'world' -> 'cosmetics' ->> 'cottage' <> 'cottage-sky' then f := f || text 'cos.partner-uses'; end if;
  -- Not enough dewdrops: nothing changes.
  execute 'reset role';
  update public.worlds set dewdrops = 10 where space_id = s;
  execute 'set local role authenticated';
  begin perform public.world_buy_cosmetic('cottage-rose'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:insufficient_funds' then f := f || ('cos.funds:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> 10
                 or exists (select 1 from public.world_cosmetics_owned where space_id = s and cosmetic_id = 'cottage-rose') then f := f || text 'cos.funds-kept'; end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and reason = 'purchase' and ref = 'cottage-sky') <> 1 then f := f || text 'cos.ledger'; end if;

  -- Someone else's world: can't read or use what this one owns.
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  k := k + 1; if (select count(*) from public.world_cosmetics_owned) <> 0 then f := f || text 'rls.owned'; end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s) <> 0 then f := f || text 'rls.ledger'; end if;
  begin perform public.world_use_cosmetic('cottage', 'cottage-sky'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('rls.use:' || e); end if;
  execute 'reset role';

  raise exception 'WORLD-PROGRESS n=% failed=%: %', k, cardinality(f), f;
end;
$$;
