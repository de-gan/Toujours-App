-- Our Little World · the shared house: database tests (rolled back:
-- nothing persists). Same method as the other suites:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/06_house.sql
--   → ERROR: WORLD-HOUSE n=… failed=0: {}
--
-- Two partners (a, b) and an outsider (o) in another space. Waits are
-- passed by moving ready_at into the past; funds and levels are set
-- directly, as the other suites do.
do $$
declare
  a  uuid := gen_random_uuid();
  b  uuid := gen_random_uuid();
  o  uuid := gen_random_uuid();
  s  uuid;
  s2 uuid;
  st jsonb;
  e  text;
  f  text[] := '{}';
  k  int := 0;
  v  bigint;
  n  int;
  dew0 int;
  p  text;
  l0 bigint;
begin
  ---------------------------------------------------------------- fixtures
  insert into auth.users (id, email, aud, role) values
    (a, 'world-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'world-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'world-test-o-' || o || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by) values ('World test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('World test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');

  ---------------------------------------------------------------- catalog
  k := k + 1; if (select count(*) from public.world_rooms) <> 3 then f := f || text 'cat.rooms'; end if;
  k := k + 1; if (select count(*) from public.world_house_projects) <> 36 then f := f || text 'cat.projects'; end if;
  -- Every room has every category of renovation.
  k := k + 1; if exists (
      select 1 from public.world_rooms r
      where (select count(distinct category) from public.world_house_projects p where p.area = r.id) <> 8) then f := f || text 'cat.categories'; end if;
  k := k + 1; if (select count(*) from public.world_cosmetics where slot <> 'cottage') <> 18 then f := f || text 'cat.finishes'; end if;
  k := k + 1; if (select count(*) from public.world_achievements where category = 'home') <> 9 then f := f || text 'cat.achievements'; end if;
  -- The house pays XP now the Grove is built (H-9): every step 10–40 (965 in all),
  -- the home achievements 600; rooms pay dew only.
  k := k + 1; if (select sum((reward ->> 'xp')::int) from public.world_house_projects) <> 965
                 or exists (select 1 from public.world_house_projects where coalesce((reward ->> 'xp')::int, 0) not between 10 and 40)
                 or exists (select 1 from public.world_rooms where coalesce((reward ->> 'xp')::int, 0) > 0)
                 or (select sum((reward ->> 'xp')::int) from public.world_achievements where category = 'home') <> 600 then f := f || text 'cat.xp'; end if;
  -- Every step after the first names what comes before it.
  k := k + 1; if exists (
      select 1 from public.world_house_projects p
      where p.step > 1 and not (p.requirement -> 'projects') ? (
        select q.id from public.world_house_projects q where q.area = p.area and q.category = p.category and q.step = p.step - 1)) then f := f || text 'cat.steps'; end if;
  begin
    insert into public.world_house_projects (id, area, category, step, cost, requirement, sort)
    values ('bad-project', 'living', 'door', 2, 0, '{"rooms": []}', 99);
    e := 'ok';
  exception when others then e := sqlstate; end;
  k := k + 1; if e <> '23514' then f := f || ('cat.requirement-shape:' || e); end if;

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform public.house_restore('living-door'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.restore'; end if;
  begin perform public.house_lamp('living', true); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.lamp'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_house_settle(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.settle'; end if;
  begin perform public.world_snapshot_house(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.snapshot'; end if;
  begin perform public.world_announce(s, 'x'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.announce'; end if;
  begin perform public.world_house_complete(s, a, 'living-door'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.complete'; end if;

  ---------------------------------------------------------------- a new world's house
  st := public.world_state();
  k := k + 1; if jsonb_array_length(st -> 'house' -> 'rooms') <> 3 then f := f || text 'new.rooms'; end if;
  k := k + 1; if not (st -> 'house' -> 'rooms' -> 0 ->> 'open')::boolean or (st -> 'house' -> 'rooms' -> 1 ->> 'open')::boolean
                 or (st -> 'house' -> 'rooms' -> 2 ->> 'open')::boolean then f := f || text 'new.open'; end if;
  k := k + 1; if st -> 'house' -> 'progress' <> '[]'::jsonb or st -> 'house' -> 'finishes' <> '[]'::jsonb then f := f || text 'new.empty'; end if;
  k := k + 1; if not ((st -> 'house' -> 'available') ? 'living-door' and (st -> 'house' -> 'available') ? 'exterior-chimney')
                 or (st -> 'house' -> 'available') ? 'living-floor-1' or (st -> 'house' -> 'available') ? 'kitchen-door' then f := f || text 'new.available'; end if;
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 ->> 'fire_until') is not null or (st -> 'house' -> 'rooms' -> 0 ->> 'lamp_on')::boolean then f := f || text 'new.unlit'; end if;
  k := k + 1; if (st -> 'house' -> 'finishes_open') ? 'wall-stars' or (st -> 'house' -> 'finishes_open') ? 'wall-twilight'
                 or not (st -> 'house' -> 'finishes_open') ? 'wall-sage' then f := f || text 'new.finishes-open'; end if;
  -- Opened once, with one line, even when read again.
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_house_rooms where space_id = s) <> 1
                 or (select count(*) from public.world_events where space_id = s and kind = 'room_opened') <> 1 then f := f || text 'new.opened-once'; end if;
  dew0 := (select dewdrops from public.worlds where space_id = s);
  execute 'set local role authenticated';

  ---------------------------------------------------------------- restoring
  -- Order: the floor's second step needs its first; the kitchen isn't open.
  begin perform public.house_restore('living-floor-1'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('order.door-first:' || e); end if;
  begin perform public.house_restore('kitchen-door'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('order.room-closed:' || e); end if;
  begin perform public.house_restore('no-such-step'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('order.unknown:' || e); end if;

  -- The free first step: done at once, counted, the first achievement.
  st := public.house_restore('living-door');
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'progress') x where x ->> 'project' = 'living-door' and (x ->> 'ready')::boolean and x ->> 'by' = a::text) then f := f || text 'door.progress'; end if;
  k := k + 1; if (st -> 'house' -> 'available') ? 'living-door' or not (st -> 'house' -> 'available') ? 'living-floor-1' then f := f || text 'door.available'; end if;
  k := k + 1; if (st -> 'counters' ->> 'projects_done')::int <> 1 then f := f || text 'door.counter'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'achievements') x where x ->> 'id' = 'first-renovation') then f := f || text 'door.achievement'; end if;
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> dew0 + 10 then f := f || ('door.dew:' || (st -> 'world' ->> 'dewdrops')); end if;
  -- 10 XP for the door, 20 for first-renovation: still level 1, the kitchen still closed.
  k := k + 1; if (st -> 'world' ->> 'xp')::int <> 30 or (st -> 'world' ->> 'level')::int <> 1 then f := f || ('door.xp:' || (st -> 'world' ->> 'xp')); end if;
  k := k + 1; if (st -> 'house' -> 'rooms' -> 1 ->> 'open')::boolean then f := f || text 'kitchen.closed-at-1'; end if;
  k := k + 1; if (select xp from public.world_ledger where space_id = s and claim_key = 'renovation:living-door') <> 10 then f := f || text 'door.claim-xp'; end if;
  -- Never twice, by either of you.
  begin perform public.house_restore('living-door'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_done' then f := f || ('door.twice:' || e); end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.house_restore('living-door'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_done' then f := f || ('door.partner-twice:' || e); end if;
  -- The partner sees the same house.
  st := public.world_state();
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'progress') x where x ->> 'project' = 'living-door') then f := f || text 'shared.progress'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'renovated' and subject = 'living-door') <> 1 then f := f || text 'door.event'; end if;

  -- Paid steps spend exactly their cost, once (A again from here).
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.worlds set dewdrops = 200 where space_id = s;
  execute 'set local role authenticated';
  st := public.house_restore('living-walls-1');
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> 170 then f := f || ('spend.walls:' || (st -> 'world' ->> 'dewdrops')); end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and reason = 'renovation' and ref = 'living-walls-1' and dew = -30) <> 1 then f := f || text 'spend.ledger'; end if;

  -- Not enough dewdrops: nothing changes.
  update public.worlds set dewdrops = 10 where space_id = s;
  execute 'set local role authenticated';
  begin perform public.house_restore('living-window'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:insufficient_funds' then f := f || ('funds.refused:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> 10
                 or exists (select 1 from public.world_house_progress where space_id = s and project_id = 'living-window') then f := f || text 'funds.kept'; end if;
  update public.worlds set dewdrops = 1000 where space_id = s;
  l0 := (select coalesce(max(id), 0) from public.world_ledger where space_id = s);
  execute 'set local role authenticated';

  ---------------------------------------------------------------- waits
  st := public.house_restore('living-walls-2');
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'progress') x
                             where x ->> 'project' = 'living-walls-2' and not (x ->> 'ready')::boolean) then f := f || text 'wait.pending'; end if;
  -- Paid for at once; what comes after waits; the finish can't be chosen yet.
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> 955 then f := f || text 'wait.paid'; end if;
  k := k + 1; if (st -> 'house' -> 'available') ? 'living-details' then f := f || text 'wait.details-later'; end if;
  begin perform public.house_finish('living', 'wall', 'wall-sage'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('wait.finish-locked:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'renovation_started' and subject = 'living-walls-2') <> 1
                 or exists (select 1 from public.world_events where space_id = s and kind = 'renovated' and subject = 'living-walls-2') then f := f || text 'wait.started'; end if;
  -- The plaster has dried: the next read settles it, once.
  update public.world_house_progress set done_at = now() - interval '9 hours', ready_at = now() - interval '1 hour'
  where space_id = s and project_id = 'living-walls-2';
  execute 'set local role authenticated';
  st := public.world_state();
  st := public.world_state();
  k := k + 1; if not (st -> 'house' -> 'available') ? 'living-details' then f := f || text 'wait.ready-opens'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'renovated' and subject = 'living-walls-2') <> 1
                 or not (select settled from public.world_house_progress where space_id = s and project_id = 'living-walls-2') then f := f || text 'wait.settled-once'; end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key = 'renovation:living-walls-2') <> 1 then f := f || text 'wait.claimed-once'; end if;
  execute 'set local role authenticated';

  ---------------------------------------------------------------- finishes
  st := public.house_finish('living', 'wall', 'wall-sage');
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> 925 then f := f || ('finish.bought:' || (st -> 'world' ->> 'dewdrops')); end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'finishes') x
                             where x ->> 'room' = 'living' and x ->> 'slot' = 'wall' and x ->> 'id' = 'wall-sage') then f := f || text 'finish.applied'; end if;
  k := k + 1; if not (st -> 'cosmetics_owned') ? 'wall-sage' or st -> 'world' -> 'cosmetics' ? 'wall' then f := f || text 'finish.owned'; end if;
  -- Choosing it again, or back after the original, costs nothing.
  st := public.house_finish('living', 'wall', null);
  k := k + 1; if exists (select 1 from jsonb_array_elements(st -> 'house' -> 'finishes') x where x ->> 'room' = 'living') then f := f || text 'finish.cleared'; end if;
  st := public.house_finish('living', 'wall', 'wall-sage');
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> 925 then f := f || text 'finish.free-again'; end if;
  -- Wrong surface, a surface not restored, a room that doesn't exist, a locked finish.
  begin perform public.house_finish('living', 'wall', 'floor-limed'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('finish.wrong-slot:' || e); end if;
  begin perform public.house_finish('living', 'floor', 'floor-limed'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('finish.floor-unrestored:' || e); end if;
  begin perform public.house_finish('attic', 'wall', 'wall-sage'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('finish.room:' || e); end if;
  begin perform public.house_finish('living', 'ceiling', 'wall-sage'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('finish.slot:' || e); end if;
  begin perform public.house_finish('living', 'wall', 'wall-twilight'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('finish.level:' || e); end if;
  begin perform public.house_finish('living', 'wall', 'wall-stars'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('finish.discovery:' || e); end if;
  -- A find opens its finish.
  execute 'reset role';
  insert into public.world_collection (space_id, kind, item_id, first_by) values (s, 'discovery', 'shooting-star', a);
  execute 'set local role authenticated';
  st := public.house_finish('living', 'wall', 'wall-stars');
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'finishes') x where x ->> 'id' = 'wall-stars') then f := f || text 'finish.found-opens'; end if;
  -- Bought from the garden's shop, a finish isn't painted on the cottage.
  st := public.world_buy_cosmetic('wall-rose');
  k := k + 1; if st -> 'world' -> 'cosmetics' ? 'wall' or not (st -> 'cosmetics_owned') ? 'wall-rose' then f := f || text 'finish.shop'; end if;

  ---------------------------------------------------------------- the lamp
  begin perform public.house_lamp('living', true); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('lamp.unrestored:' || e); end if;
  perform public.house_restore('living-lighting');
  execute 'reset role';
  v := (select version from public.worlds where space_id = s);
  n := (select count(*) from public.world_events where space_id = s);
  execute 'set local role authenticated';
  st := public.house_lamp('living', true);
  k := k + 1; if not (st -> 'house' -> 'rooms' -> 0 ->> 'lamp_on')::boolean or st -> 'house' -> 'rooms' -> 0 ->> 'lamp_by' <> a::text then f := f || text 'lamp.on'; end if;
  -- Announced (the version moved) without a history line.
  k := k + 1; if (st -> 'world' ->> 'version')::bigint <= v then f := f || text 'lamp.version'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s) <> n then f := f || text 'lamp.no-line'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.house_lamp('living', false);
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 ->> 'lamp_on')::boolean or st -> 'house' -> 'rooms' -> 0 ->> 'lamp_by' <> b::text then f := f || text 'lamp.partner-off'; end if;
  begin perform public.house_lamp('kitchen', true); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('lamp.kitchen:' || e); end if;

  ---------------------------------------------------------------- the fire
  begin perform public.house_light_fire('living'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('fire.cold:' || e); end if;
  perform public.house_restore('living-sheets');
  perform public.house_restore('living-hearth-1');
  begin perform public.house_restore('living-hearth-2'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('fire.chimney-first:' || e); end if;
  perform public.house_restore('exterior-chimney');
  perform public.house_restore('living-hearth-2');
  st := public.house_light_fire('living');
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 ->> 'fire_until')::timestamptz not between now() + interval '2 hours 59 minutes' and now() + interval '3 hours 1 minute'
                 or st -> 'house' -> 'rooms' -> 0 ->> 'fire_by' <> b::text then f := f || text 'fire.lit'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'achievements') x where x ->> 'id' = 'hearth-and-home') then f := f || text 'fire.achievement'; end if;
  st := public.house_light_fire('living');
  begin perform public.house_light_fire('kitchen'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('fire.kitchen:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'fire_lit') <> 1
                 or (select value from public.world_counters where space_id = s and counter = 'fires_lit') <> 1 then f := f || text 'fire.once-soon'; end if;
  k := k + 1; if (select count(*) from public.world_stars where space_id = s and source = 'achievement' and source_id = 'hearth-and-home' and special) <> 1 then f := f || text 'fire.star'; end if;

  ---------------------------------------------------------------- a whole room
  execute 'set local role authenticated';
  foreach p in array array['living-floor-1', 'living-window', 'living-armchair', 'living-details'] loop
    perform public.house_restore(p);
  end loop;
  st := public.house_restore('living-floor-2');
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.world_events where space_id = s and kind = 'room_restored') then f := f || text 'room.not-before-dry'; end if;
  update public.world_house_progress set done_at = now() - interval '9 hours', ready_at = now() - interval '1 hour'
  where space_id = s and project_id = 'living-floor-2';
  dew0 := (select dewdrops from public.worlds where space_id = s);
  execute 'set local role authenticated';
  st := public.world_state();
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'room_restored' and subject = 'living') <> 1 then f := f || text 'room.event'; end if;
  k := k + 1; if (select dew from public.world_ledger where space_id = s and claim_key = 'room:living') <> 60 then f := f || text 'room.reward'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'rooms_restored') <> 1
                 or not exists (select 1 from public.world_achievement_unlocks where space_id = s and achievement_id = 'room-of-our-own') then f := f || text 'room.achievement'; end if;
  -- 60 for the room and 40 for its achievement (handy-pair came with the twelfth step, before).
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> dew0 + 100 then f := f || ('room.dew:' || ((select dewdrops from public.worlds where space_id = s) - dew0)); end if;

  ---------------------------------------------------------------- the kitchen opens with the level
  -- The living room's own XP has passed level 2, which opens the kitchen.
  k := k + 1; if (select level from public.worlds where space_id = s) < 2 then f := f || text 'kitchen.house-levels'; end if;
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if not (st -> 'house' -> 'rooms' -> 1 ->> 'open')::boolean or not (st -> 'house' -> 'available') ? 'kitchen-door' then f := f || text 'kitchen.opens'; end if;
  st := public.house_restore('kitchen-door');
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'room_opened' and subject = 'kitchen') <> 1 then f := f || text 'kitchen.line'; end if;

  ---------------------------------------------------------------- the books balance
  -- Since funds were last set directly, every change is in the ledger.
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <>
                 1000 + (select coalesce(sum(dew), 0) from public.world_ledger where space_id = s and id > l0) then f := f || text 'books.balance'; end if;

  ---------------------------------------------------------------- another space
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  k := k + 1; if (select count(*) from public.world_house_progress) <> 0 or (select count(*) from public.world_house_finishes) <> 0
                 or (select count(*) from public.world_house_rooms where space_id = s) <> 0 then f := f || text 'rls.read'; end if;
  -- Their own world is untouched by this one: its door is still to do.
  st := public.world_state();
  k := k + 1; if st -> 'house' -> 'progress' <> '[]'::jsonb or not (st -> 'house' -> 'available') ? 'living-door' then f := f || text 'rls.own-world'; end if;
  begin perform public.house_finish('living', 'wall', 'wall-sage'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('rls.finish:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_house_progress where space_id = s2) <> 0 then f := f || text 'rls.nothing-written'; end if;

  raise exception 'WORLD-HOUSE n=% failed=%: %', k, cardinality(f), f;
end;
$$;
