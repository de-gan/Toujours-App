-- Our Little World · Phase 1 database tests (rolled back: nothing persists).
--
-- Creates its own people and spaces inside the transaction (partners A and
-- B in one space, O alone in another, N in none), acts as each of them
-- (request.jwt.claims + role authenticated), and ends by raising its
-- summary, which rolls everything back:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/01_foundation.sql
--   → ERROR: WORLD n=… failed=0: {}
--
-- Before the migration is applied, prepend it so both run (and roll back) together:
--   cat supabase/migrations/20261223120000_world_foundation.sql supabase/tests/world/01_foundation.sql > /tmp/t.sql
do $$
declare
  a  uuid := gen_random_uuid();
  b  uuid := gen_random_uuid();
  o  uuid := gen_random_uuid();
  n  uuid := gen_random_uuid();
  s  uuid;
  s2 uuid;
  st jsonb;
  e  text;
  f  text[] := '{}';
  k  int := 0;
  v  int;
  w  int;
  t1 text;
  d1 date;
  d2 date;
  p1 uuid; p2 uuid; p3 uuid; p4 uuid;
  dec1 uuid; dec2 uuid;
  star0 uuid; star1 uuid; ostar uuid;
  c1 uuid := gen_random_uuid();
  oc uuid := gen_random_uuid();
  created timestamptz;
begin
  ---------------------------------------------------------------- fixtures
  insert into auth.users (id, email, aud, role) values
    (a, 'world-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'world-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'world-test-o-' || o || '@example.invalid', 'authenticated', 'authenticated'),
    (n, 'world-test-n-' || n || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by, together_since, day_timezone)
  values ('World test', a, '2023-05-01', 'Etc/GMT+12') returning id into s;
  insert into public.couple_spaces (name, created_by) values ('World test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');

  ---------------------------------------------------------------- growth (pure)
  t1 := '[{"care": 2, "hours": 12}, {"care": 5, "hours": 48}]';
  k := k + 1; if public.world_growth_stage(t1::jsonb, 0, 48, now(), now()) <> 0 then f := f || text 'g.0'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 2, 48, now() - interval '11 hours', now()) <> 0 then f := f || text 'g.age'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 2, 48, now() - interval '12 hours', now()) <> 1 then f := f || text 'g.1'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 4, 48, now() - interval '47 hours', now()) <> 1 then f := f || text 'g.47h'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 4, 48, now() - interval '48 hours', now()) <> 2 then f := f || text 'g.passive'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 0, 48, now() - interval '96 hours', now()) <> 1 then f := f || text 'g.96h'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 0, 48, now() - interval '240 hours', now()) <> 2 then f := f || text 'g.unwatered'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 999, 48, now() - interval '9999 hours', now()) <> 2 then f := f || text 'g.cap'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 9, 48, now() + interval '5 hours', now()) <> 0 then f := f || text 'g.future'; end if;
  k := k + 1; if public.world_growth_stage(t1::jsonb, 3, 48, now() - interval '30 hours', now() - interval '30 hours')
                  <> public.world_growth_stage(t1::jsonb, 3, 48, now() - interval '30 hours', now() - interval '30 hours') then f := f || text 'g.determ'; end if;

  ---------------------------------------------------------------- access
  -- anon can't call or read.
  execute 'set local role anon';
  begin perform public.world_state(); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.rpc'; end if;
  begin perform 1 from public.worlds; e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.select'; end if;
  execute 'reset role';

  -- Someone without a space gets nothing, and no world appears.
  perform set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_state(); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_member' then f := f || text 'nospace'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- initialization
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  created := (st -> 'world' ->> 'created_at')::timestamptz;
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> 60 or (st -> 'world' ->> 'level')::int <> 1 then f := f || text 'init.dew'; end if;
  k := k + 1; if st -> 'inventory' <> '[{"quantity": 2, "species_id": "tulip-red"}, {"quantity": 1, "species_id": "tulip-yellow"}]'::jsonb then f := f || text 'init.seeds'; end if;
  k := k + 1; if jsonb_array_length(st -> 'decorations') <> 1 or st -> 'decorations' -> 0 ->> 'slot_id' is not null then f := f || text 'init.decor'; end if;
  k := k + 1; if jsonb_array_length(st -> 'stars') <> 1 or st -> 'stars' -> 0 ->> 'star_date' <> '2023-05-01'
                 or (st -> 'stars' -> 0 ->> 'special')::boolean is not true then f := f || text 'init.star'; end if;
  k := k + 1; if st -> 'week' is null or extract(isodow from (st -> 'week' ->> 'week_start')::date) <> 1 then f := f || text 'init.week'; end if;
  k := k + 1; if (st -> 'time' ->> 'today')::date <> (now() at time zone 'Etc/GMT+12')::date then f := f || text 'init.today'; end if;
  k := k + 1; if st -> 'time' ->> 'phase' not in ('day', 'evening', 'night') then f := f || text 'init.phase'; end if;
  k := k + 1; if not (st -> 'unlocked' -> 'locations') = '["meadow"]'::jsonb then f := f || text 'init.locations'; end if;
  k := k + 1; if (st -> 'unlocked' -> 'plots') <> '["meadow-bed-1", "meadow-bed-2"]'::jsonb then f := f || text 'init.plots'; end if;
  star0 := (st -> 'stars' -> 0 ->> 'id')::uuid;
  dec1 := (st -> 'decorations' -> 0 ->> 'id')::uuid;
  -- Again, and again: still one world, one starter grant, one first star.
  perform public.world_state();
  perform public.world_state();
  execute 'reset role';
  -- The partner opens the same world.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if (st -> 'world' ->> 'created_at')::timestamptz <> created or (st -> 'world' ->> 'dewdrops')::int <> 60 then f := f || text 'init.shared'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.worlds where space_id = s) <> 1 then f := f || text 'init.one'; end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and reason = 'starter') <> 1 then f := f || text 'init.grant'; end if;
  k := k + 1; if (select count(*) from public.world_stars where space_id = s) <> 1 then f := f || text 'init.star1'; end if;
  k := k + 1; if (select count(*) from public.world_weeks where space_id = s) <> 1 then f := f || text 'init.week1'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'world_created') <> 1 then f := f || text 'init.event'; end if;

  -- O's own world, in the other space.
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  ostar := (st -> 'stars' -> 0 ->> 'id')::uuid;
  execute 'reset role';

  ---------------------------------------------------------------- planting
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_plant('meadow-bed-1', 0, 'tulip-red');
  p1 := (st -> 'plants' -> 0 ->> 'id')::uuid;
  -- A seed from the inventory (not paid), and the first-sprout reward (+10).
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> 70 then f := f || text 'plant.dew'; end if;
  k := k + 1; if (select i ->> 'quantity' from jsonb_array_elements(st -> 'inventory') i where i ->> 'species_id' = 'tulip-red') <> '1' then f := f || text 'plant.seed'; end if;
  k := k + 1; if not (st -> 'achievements') @> '[{"id": "first-sprout"}]' then f := f || text 'plant.ach'; end if;
  begin perform public.world_plant('meadow-bed-1', 0, 'tulip-pink'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:slot_taken' then f := f || text 'plant.taken'; end if;
  begin perform public.world_plant('meadow-bed-1', 5, 'tulip-pink'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || text 'plant.slot'; end if;
  begin perform public.world_plant('meadow-bed-3', 0, 'tulip-pink'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || text 'plant.lockedplot'; end if;
  begin perform public.world_plant('meadow-bed-1', 1, 'rose-blue'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || text 'plant.lockedspecies'; end if;
  begin perform public.world_plant('meadow-bed-1', 1, 'lotus-white'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || text 'plant.kind'; end if;
  begin perform public.world_plant('meadow-bed-1', 1, 'no-such-flower'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'plant.unknown'; end if;
  -- Nothing was charged by the refusals.
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> 70 then f := f || text 'plant.nocharge'; end if;
  -- Direct writes are refused, even to one's own world.
  begin update public.worlds set dewdrops = 99999 where space_id = s; e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'direct.update'; end if;
  begin insert into public.world_ledger (space_id, dew, reason) values (s, 500, 'daily'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'direct.insert'; end if;
  begin insert into public.world_plants (space_id, plot_id, slot, species_id) values (s, 'meadow-bed-2', 0, 'rose-blue'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'direct.plant'; end if;
  -- Internal functions are not callable.
  begin perform public.world_grant(s, a, 1000, 1000, 'daily', 'x', null); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.grant'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- watering and daily activities
  d1 := (now() at time zone 'Etc/GMT+12')::date;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_plant('meadow-bed-1', 1, 'tulip-yellow');
  p2 := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'plants') x where x ->> 'slot' = '1');
  v := (st -> 'world' ->> 'dewdrops')::int;
  st := public.world_water(p1);
  -- The day's first watering: +10 dew; first-watering adds XP only.
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> v + 10 then f := f || text 'water.reward'; end if;
  k := k + 1; if (select (x ->> 'care')::int from jsonb_array_elements(st -> 'plants') x where (x ->> 'id')::uuid = p1) <> 1 then f := f || text 'water.care'; end if;
  k := k + 1; if not (st -> 'today' -> 'activities') @> jsonb_build_array(jsonb_build_object('activity', 'water', 'user_id', b)) then f := f || text 'water.activity'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_water(p1); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_watered' then f := f || text 'water.twice'; end if;
  v := (public.world_state() -> 'world' ->> 'dewdrops')::int;
  st := public.world_water(p2);
  -- Another plant the same day: no second daily reward.
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> v then f := f || text 'water.once'; end if;
  st := public.world_collect_dew();
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> v + 5 then f := f || text 'dew.amount'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_collect_dew(); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_claimed' then f := f || text 'dew.twice'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key = 'daily:' || d1 || ':water') <> 1 then f := f || text 'water.ledger'; end if;
  k := k + 1; if (select count(*) from public.world_day_activities where space_id = s and day = d1) <> 2 then f := f || text 'daily.rows'; end if;

  -- A new day in the space's calendar (its zone moves 26 hours ahead):
  -- everything is available again, once.
  update public.couple_spaces set day_timezone = 'Pacific/Kiritimati' where id = s;
  d2 := (now() at time zone 'Pacific/Kiritimati')::date;
  k := k + 1; if d2 <= d1 then f := f || text 'day.fixture'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v := (public.world_state() -> 'world' ->> 'dewdrops')::int;
  st := public.world_water(p1);
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> v + 10 then f := f || text 'day.water'; end if;
  st := public.world_collect_dew();
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> v + 15 then f := f || text 'day.dew'; end if;
  k := k + 1; if (st -> 'time' ->> 'today')::date <> d2 then f := f || text 'day.today'; end if;
  begin perform public.world_collect_dew(); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_claimed' then f := f || text 'day.twice'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- growth persisted, once
  update public.world_plants set planted_at = now() - interval '100 hours', care = 5 where id = p1;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if (select (x ->> 'stage')::int from jsonb_array_elements(st -> 'plants') x where (x ->> 'id')::uuid = p1) <> 2 then f := f || text 'grow.stage'; end if;
  k := k + 1; if not (st -> 'achievements') @> '[{"id": "first-bloom"}]' then f := f || text 'grow.ach'; end if;
  k := k + 1; if not (st -> 'collection') @> '[{"kind": "species", "item_id": "tulip-red"}]' then f := f || text 'grow.collect'; end if;
  -- The origin star, first bloom's, and (Phase 3) the milestone stars for the first
  -- sprout and the bigger garden (level 2 is reached by now).
  k := k + 1; if jsonb_array_length(st -> 'stars') <> 4 then f := f || text 'grow.star'; end if;
  star1 := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'stars') x where x ->> 'source_id' = 'first-bloom');
  perform public.world_state();
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key = 'bloom:' || p1) <> 1 then f := f || text 'grow.once'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'bloomed') <> 1 then f := f || text 'grow.event'; end if;
  -- Never backwards: even if its timestamps said otherwise.
  update public.world_plants set planted_at = now(), care = 0 where id = p1;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if (select (x ->> 'stage')::int from jsonb_array_elements(st -> 'plants') x where (x ->> 'id')::uuid = p1) <> 2 then f := f || text 'grow.never_back'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- weekly challenge
  update public.world_weeks set template_id = 'water-together', target = 2, progress = 0, contributions = '{}'
  where space_id = s;
  update public.couple_spaces set day_timezone = 'Etc/GMT+12' where id = s;  -- back to d1: p1, p2 were watered on d2 only
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  -- The week may have moved with the zone change; make sure this week's row exists and is the forced one.
  perform public.world_state();
  execute 'reset role';
  update public.world_weeks set template_id = 'water-together', target = 2, progress = 0, contributions = '{}', completed_at = null
  where space_id = s and week_start = public.world_week_start(s);
  update public.world_plants set watered_on = null where space_id = s;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.world_water(p1);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_water(p2);
  k := k + 1; if (st -> 'week' ->> 'progress')::int <> 2 or st -> 'week' ->> 'completed_at' is null then f := f || text 'week.done'; end if;
  k := k + 1; if (st -> 'week' -> 'contributions' ->> a::text)::int <> 1 or (st -> 'week' -> 'contributions' ->> b::text)::int <> 1 then f := f || text 'week.contrib'; end if;
  k := k + 1; if not (st -> 'achievements') @> '[{"id": "first-challenge"}]' then f := f || text 'week.ach'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'stars') x where x ->> 'source' = 'challenge') then f := f || text 'week.star'; end if;
  execute 'reset role';
  update public.world_plants set watered_on = null where space_id = s;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_water(p1);
  k := k + 1; if (st -> 'week' ->> 'progress')::int <> 2 then f := f || text 'week.capped'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key like 'week:%') <> 1 then f := f || text 'week.once'; end if;

  ---------------------------------------------------------------- levels and unlocks
  -- (as the database itself: an internal grant of 300 XP from a test claim)
  perform public.world_grant(s, a, 0, 300, 'achievement', 'test:xp', null);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if (st -> 'world' ->> 'level')::int < 3 then f := f || text 'level.up'; end if;
  k := k + 1; if not (st -> 'achievements') @> '[{"id": "level-3"}]' then f := f || text 'level.ach'; end if;
  k := k + 1; if not (st -> 'unlocked' -> 'plots') ? 'meadow-bed-3' or not (st -> 'unlocked' -> 'species') ? 'rose-blue' then f := f || text 'level.unlock'; end if;
  k := k + 1; if (st -> 'unlocked' -> 'locations') <> '["meadow"]'::jsonb then f := f || text 'level.grove_locked'; end if;
  st := public.world_plant('meadow-bed-3', 0, 'tulip-pink');
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'plants') x where x ->> 'plot_id' = 'meadow-bed-3') then f := f || text 'level.plant'; end if;

  ---------------------------------------------------------------- spending
  -- Buy lanterns until the dew runs out: the last one is refused, nothing goes negative.
  w := 0;
  loop
    begin
      perform public.world_buy_decoration('lantern-brass');
      w := w + 1;
    exception when others then
      e := sqlerrm;
      exit;
    end;
    exit when w > 100;
  end loop;
  k := k + 1; if e <> 'world:insufficient_funds' or w = 0 then f := f || text 'spend.stop'; end if;
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) not between 0 and 34 then f := f || text 'spend.balance'; end if;
  begin perform public.world_buy_decoration('fountain-stone'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || text 'spend.locked'; end if;
  execute 'reset role';
  -- The ledger explains every dewdrop and every point of XP.
  k := k + 1; if (select sum(dew) from public.world_ledger where space_id = s) <> (select dewdrops from public.worlds where space_id = s)
                 or (select sum(xp) from public.world_ledger where space_id = s) <> (select xp from public.worlds where space_id = s) then f := f || text 'ledger.sum'; end if;

  ---------------------------------------------------------------- arranging
  select id into dec2 from public.world_decorations where space_id = s and decor_id = 'lantern-brass' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_arrange(jsonb_build_array(jsonb_build_object('id', dec1, 'slot', 'meadow-porch')), 0);
  k := k + 1; if (st -> 'world' ->> 'arrangement_version')::int <> 1 then f := f || text 'arr.version'; end if;
  k := k + 1; if not (st -> 'achievements') @> '[{"id": "first-decoration"}]' then f := f || text 'arr.ach'; end if;
  begin perform public.world_arrange(jsonb_build_array(jsonb_build_object('id', dec2, 'slot', 'meadow-path-1')), 0); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:conflict' then f := f || text 'arr.conflict'; end if;
  begin perform public.world_arrange(jsonb_build_array(jsonb_build_object('id', dec2, 'slot', 'meadow-fence-line')), 1); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || text 'arr.kind'; end if;
  begin perform public.world_arrange(jsonb_build_array(jsonb_build_object('id', dec2, 'slot', 'meadow-porch')), 1); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:slot_taken' then f := f || text 'arr.taken'; end if;
  begin perform public.world_arrange(jsonb_build_array(jsonb_build_object('id', dec1, 'slot', 'meadow-oak'), jsonb_build_object('id', dec2, 'slot', 'meadow-oak')), 1); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'arr.dup'; end if;
  begin perform public.world_arrange(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'slot', null)), 1); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'arr.unknown'; end if;
  -- One save: the bench leaves the porch and the lantern takes it (all lift, then all set down).
  st := public.world_arrange(jsonb_build_array(jsonb_build_object('id', dec1, 'slot', 'meadow-lawn-1'), jsonb_build_object('id', dec2, 'slot', 'meadow-porch')), 1);
  k := k + 1; if (select x ->> 'slot_id' from jsonb_array_elements(st -> 'decorations') x where (x ->> 'id')::uuid = dec2) <> 'meadow-porch' then f := f || text 'arr.swap'; end if;
  -- Refusals changed nothing: the porch holds exactly one.
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_decorations where space_id = s and slot_id = 'meadow-porch') <> 1 then f := f || text 'arr.unique'; end if;

  ---------------------------------------------------------------- the sky
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_save_sky(jsonb_build_object(
    'stars', jsonb_build_array(
      jsonb_build_object('id', star0, 'x', 5000, 'y', 5000.4, 'constellation_id', c1),
      jsonb_build_object('id', star1, 'x', 5600, 'y', 4800, 'constellation_id', c1)),
    'constellations', jsonb_build_array(jsonb_build_object('id', c1, 'name', '  Us  ', 'description', null, 'dated', '2023-05-01')),
    'links', jsonb_build_array(jsonb_build_object('constellation_id', c1, 'a', star1, 'b', star0))), 0);
  k := k + 1; if (st -> 'world' ->> 'sky_version')::int <> 1 or jsonb_array_length(st -> 'links') <> 1
                 or st -> 'constellations' -> 0 ->> 'name' <> 'Us' then f := f || text 'sky.save'; end if;
  k := k + 1; if (select y from public.world_stars where id = star0) <> 5000 then f := f || text 'sky.round'; end if;
  k := k + 1; if not (st -> 'achievements') @> '[{"id": "first-constellation"}]' then f := f || text 'sky.ach'; end if;
  begin perform public.world_save_sky('{"stars": [], "constellations": [], "links": []}', 0); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:conflict' then f := f || text 'sky.conflict'; end if;
  begin perform public.world_save_sky(jsonb_build_object('stars', jsonb_build_array(jsonb_build_object('id', star0, 'x', 20000, 'y', 1, 'constellation_id', null)), 'constellations', '[]'::jsonb, 'links', '[]'::jsonb), 1);
    e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'sky.bounds'; end if;
  begin perform public.world_save_sky(jsonb_build_object('stars', jsonb_build_array(jsonb_build_object('id', ostar, 'x', 1, 'y', 1, 'constellation_id', null)), 'constellations', '[]'::jsonb, 'links', '[]'::jsonb), 1);
    e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'sky.otherstar'; end if;
  begin perform public.world_save_sky(jsonb_build_object(
      'stars', jsonb_build_array(jsonb_build_object('id', star0, 'x', 1, 'y', 1, 'constellation_id', c1), jsonb_build_object('id', star1, 'x', 2, 'y', 2, 'constellation_id', null)),
      'constellations', jsonb_build_array(jsonb_build_object('id', c1, 'name', 'Us', 'description', null, 'dated', null)),
      'links', jsonb_build_array(jsonb_build_object('constellation_id', c1, 'a', star0, 'b', star1))), 1);
    e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'sky.linkoutside'; end if;
  execute 'reset role';
  -- O can't take over A's constellation id, or see A's stars.
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_save_sky(jsonb_build_object('stars', '[]'::jsonb,
      'constellations', jsonb_build_array(jsonb_build_object('id', c1, 'name', 'Mine', 'description', null, 'dated', null)), 'links', '[]'::jsonb), 0);
    e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'sky.otherconst'; end if;
  k := k + 1; if (select count(*) from public.world_stars where space_id = s) <> 0 then f := f || text 'rls.stars'; end if;
  k := k + 1; if (select count(*) from public.worlds) <> 1 then f := f || text 'rls.worlds'; end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s) + (select count(*) from public.world_events where space_id = s)
                 + (select count(*) from public.world_plants where space_id = s) <> 0 then f := f || text 'rls.rows'; end if;
  begin perform public.world_water(p1); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'rls.water'; end if;
  begin perform public.world_remove_plant(p1); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'rls.remove'; end if;
  begin perform public.world_edit_star(star0, 'Mine', null, null, null, null, null, now()); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'rls.star'; end if;
  begin perform public.world_arrange(jsonb_build_array(jsonb_build_object('id', dec1, 'slot', null)), 0); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'rls.arrange'; end if;
  execute 'reset role';
  -- The partner reads everything A does.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  k := k + 1; if (select count(*) from public.world_stars where space_id = s) < 3 or (select count(*) from public.world_events where space_id = s) < 10 then f := f || text 'rls.partner'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- personalizing a star
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_edit_star(star0, repeat('x', 81), null, null, null, null, null, (select updated_at from public.world_stars where id = star0)); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'star.long'; end if;
  perform public.world_edit_star(star0, 'The two of us', 'Where it began', '2023-05-01', 'Toujours', null, null, (select updated_at from public.world_stars where id = star0));
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_edit_star(star0, 'Us two', 'Where it began', '2023-05-01', 'Toujours', null, null, (select updated_at from public.world_stars where id = star0));
  k := k + 1; if (select x ->> 'message_by' from jsonb_array_elements(st -> 'stars') x where (x ->> 'id')::uuid = star0) <> a::text then f := f || text 'star.author'; end if;
  -- History pages.
  st := public.world_history(null, 5);
  k := k + 1; if jsonb_array_length(st) <> 5 or (st -> 0 ->> 'id')::bigint <= (st -> 4 ->> 'id')::bigint then f := f || text 'history.page'; end if;
  k := k + 1; if (st -> 0 ->> 'kind') <> 'star_updated' then f := f || text 'history.latest'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- realtime
  k := k + 1; if not exists (select 1 from realtime.messages m where m.topic = 'world:' || s and m.private and m.event = 'changed') then f := f || text 'rt.sent'; end if;
  k := k + 1; if public.realtime_topic_space('world:' || s) <> s or public.realtime_topic_space('board:' || s) <> s
                 or public.realtime_topic_space('worlds:' || s) is not null then f := f || text 'rt.topic'; end if;

  ---------------------------------------------------------------- leaving with one's content
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.delete_my_account(true);
  execute 'reset role';
  k := k + 1; if (select message from public.world_stars where id = star0) is not null then f := f || text 'leave.message'; end if;
  k := k + 1; if (select count(*) from public.worlds where space_id = s) <> 1 or (select title from public.world_stars where id = star0) <> 'Us two' then f := f || text 'leave.world'; end if;

  raise exception 'WORLD n=% failed=%: %', k, cardinality(f), f;
end;
$$;
