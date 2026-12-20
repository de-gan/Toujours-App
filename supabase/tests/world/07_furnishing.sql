-- Our Little World · furnishing the house: database tests (rolled back:
-- nothing persists). Same method as the other suites:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/07_furnishing.sql
--   → ERROR: WORLD-FURNISH n=… failed=0: {}
--
-- Two partners (a, b) and an outsider (o) in another space. Funds are set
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
  m  int;
  bk uuid; chair uuid; settee uuid; tbl uuid; vase uuid; vase2 uuid; bed uuid; curt uuid; art uuid; foreign_piece uuid;
  ver int;
  dew0 int;
  base jsonb;
  t  text;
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
  k := k + 1; if (select count(*) from public.world_furnishing_types) < 50 then f := f || text 'cat.types'; end if;
  k := k + 1; if (select count(*) from public.world_swatches) <> 26 then f := f || text 'cat.swatches'; end if;
  -- Every category the brief names has something; every family has a free swatch.
  k := k + 1; if (select count(distinct category) from public.world_furnishing_types) < 20 then f := f || text 'cat.categories'; end if;
  k := k + 1; if exists (select fam from unnest(array['wood', 'fabric', 'paint', 'metal', 'ceramic']) fam
                         where not exists (select 1 from public.world_swatches w where w.family = fam and w.requirement = '{}')) then f := f || text 'cat.free-swatches'; end if;
  -- Every room has a grid, and the living room's fabrics are now each piece's own.
  k := k + 1; if exists (select 1 from public.world_rooms where not grid ? 'project') then f := f || text 'cat.grids'; end if;
  k := k + 1; if (select surfaces ? 'textile' from public.world_rooms where id = 'living') then f := f || text 'cat.no-living-textile'; end if;
  -- Shapes are checked.
  begin
    insert into public.world_furnishing_types (id, category, layer, w, d, surfaces, cost, sort) values ('bad-vase', 'vase', 'surface', 2, 1, 0, 1, 1);
    e := 'ok';
  exception when others then e := sqlstate; end;
  k := k + 1; if e <> '23514' then f := f || ('cat.shape:' || e); end if;
  begin
    insert into public.world_furnishing_types (id, category, layer, cost, requirement, sort) values ('bad-month', 'decor', 'wall', 1, '{"months": [13]}', 1);
    e := 'ok';
  exception when others then e := sqlstate; end;
  k := k + 1; if e <> '23514' then f := f || ('cat.months-shape:' || e); end if;

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform public.house_buy('vase-bud'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.buy'; end if;
  begin perform public.house_arrange('living', 0, '[]'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.arrange'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_house_check(s, 'living', '[]'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.check'; end if;
  begin perform public.world_house_give(s, a, 'living-armchair'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.give'; end if;
  begin insert into public.world_furnishings (space_id, type_id) values (s, 'vase-bud'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'rls.no-insert'; end if;

  st := public.world_state();
  k := k + 1; if st -> 'house' -> 'furnishings' <> '[]'::jsonb or (st -> 'house' -> 'rooms' -> 0 ->> 'version')::int <> 0 then f := f || text 'new.empty'; end if;
  k := k + 1; if not (st -> 'house' -> 'furnishings_open') ? 'settee-linen' or (st -> 'house' -> 'furnishings_open') ? 'sofa-camelback'
                 or not (st -> 'house' -> 'swatches_open') ? 'rose' or (st -> 'house' -> 'swatches_open') ? 'midnight' then f := f || text 'new.open'; end if;
  execute 'reset role';
  update public.worlds set dewdrops = 3000 where space_id = s;
  -- Months: met in one of them (the space's own calendar), not otherwise.
  m := pg_catalog.date_part('month', public.space_today(s))::int;
  k := k + 1; if not public.world_requirement_met(s, jsonb_build_object('months', jsonb_build_array(m)))
                 or public.world_requirement_met(s, jsonb_build_object('months', jsonb_build_array(m % 12 + 1))) then f := f || text 'cat.months'; end if;
  execute 'set local role authenticated';

  ---------------------------------------------------------------- buying
  st := public.house_buy('settee-linen');
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> 2945 then f := f || ('buy.spent:' || (st -> 'world' ->> 'dewdrops')); end if;
  k := k + 1; if jsonb_array_length(st -> 'house' -> 'furnishings') <> 1 or (st -> 'house' -> 'furnishings' -> 0 ->> 'room') is not null
                 or st -> 'house' -> 'furnishings' -> 0 ->> 'by' <> a::text then f := f || text 'buy.stored'; end if;
  settee := (st -> 'house' -> 'furnishings' -> 0 ->> 'id')::uuid;
  k := k + 1; if (st -> 'counters' ->> 'furnishings_bought')::int <> 1 then f := f || text 'buy.counter'; end if;
  begin perform public.house_buy('sofa-camelback'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('buy.level:' || e); end if;
  begin perform public.house_buy('frame-butterfly'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('buy.discovery:' || e); end if;
  begin perform public.house_buy('no-such-thing'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('buy.unknown:' || e); end if;
  -- The season's piece is in its months only.
  t := case when m in (12, 1, 2) then 'wreath-winter' when m in (6, 7, 8) then 'garland-summer' end;
  if t is not null then
    st := public.house_buy(t);
    k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = t) then f := f || text 'buy.season'; end if;
  end if;
  t := case when m in (12, 1, 2) then 'garland-summer' else 'wreath-winter' end;
  begin perform public.house_buy(t); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('buy.out-of-season:' || e); end if;
  -- Not enough dewdrops: nothing changes.
  execute 'reset role';
  update public.worlds set dewdrops = 5 where space_id = s;
  execute 'set local role authenticated';
  begin perform public.house_buy('bed-brass'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:insufficient_funds' then f := f || ('buy.funds:' || e); end if;
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.world_furnishings where space_id = s and type_id = 'bed-brass') then f := f || text 'buy.funds-kept'; end if;
  update public.worlds set dewdrops = 3000 where space_id = s;
  execute 'set local role authenticated';

  ---------------------------------------------------------------- the room opens for arranging with its furniture step
  begin perform public.house_arrange('living', 0, '[]'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('open.before-armchair:' || e); end if;
  perform public.house_restore('living-door');
  perform public.house_restore('living-sheets');
  st := public.house_restore('living-armchair');
  bk := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = 'bookshelf-tall');
  chair := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = 'armchair-wingback');
  k := k + 1; if bk is null or chair is null
                 or not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'furnishings') x
                                where x ->> 'type' = 'bookshelf-tall' and x ->> 'room' = 'living' and (x ->> 'col')::int = 2 and (x ->> 'row')::int = 0) then f := f || text 'give.placed'; end if;
  ver := (st -> 'house' -> 'rooms' -> 0 ->> 'version')::int;
  -- (2: the front door's board, then the armchair's pieces)
  k := k + 1; if ver <> 2 then f := f || ('give.version:' || ver); end if;

  st := public.house_buy('table-coffee');
  tbl := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = 'table-coffee');
  st := public.house_buy('vase-ceramic');
  vase := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = 'vase-ceramic');
  st := public.house_buy('vase-bud');
  vase2 := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = 'vase-bud');
  st := public.house_buy('bed-brass');
  bed := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = 'bed-brass');
  st := public.house_buy('curtains-linen');
  curt := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = 'curtains-linen');
  st := public.house_buy('painting-still-life');
  art := (select (x ->> 'id')::uuid from jsonb_array_elements(st -> 'house' -> 'furnishings') x where x ->> 'type' = 'painting-still-life');

  base := jsonb_build_array(
    jsonb_build_object('id', bk, 'layer', 'floor', 'col', 2, 'row', 0),
    jsonb_build_object('id', chair, 'layer', 'floor', 'col', 1, 'row', 2));

  ---------------------------------------------------------------- the rules
  begin perform public.house_arrange('living', ver + 1, base); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:conflict' then f := f || ('rule.version:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'floor', 'col', 2, 'row', 2))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:slot_taken' then f := f || ('rule.overlap:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'floor', 'col', 4, 'row', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || ('rule.hearth:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'floor', 'col', 11, 'row', 2))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || ('rule.bounds:' || e); end if;
  begin perform public.house_arrange('living', ver, jsonb_build_array(jsonb_build_object('id', bk, 'layer', 'floor', 'col', 7, 'row', 1))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('rule.backed:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'floor', 'col', 6, 'row', 2, 'flipped', true))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('rule.no-flip:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'wall', 'col', 6, 'row', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('rule.layer:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', bed, 'layer', 'floor', 'col', 7, 'row', 1))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('rule.room:' || e); end if;
  begin perform public.house_arrange('living', ver, base || base); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('rule.twice:' || e); end if;
  begin perform public.house_arrange('living', ver, '[{"id": "not-a-uuid"}]'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('rule.garbage:' || e); end if;
  begin perform public.house_arrange('living', ver, '{"id": 1}'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('rule.not-array:' || e); end if;
  -- Materials: of the part's family, and open.
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'floor', 'col', 6, 'row', 2, 'materials', '{"primary": "oak"}'::jsonb))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('rule.family:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'floor', 'col', 6, 'row', 2, 'materials', '{"tertiary": "rose"}'::jsonb))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('rule.part:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'floor', 'col', 6, 'row', 2, 'materials', '{"primary": "midnight"}'::jsonb))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('rule.swatch-locked:' || e); end if;
  -- Surfaces: on a placed piece with spots, within them, once each; fixtures once restored.
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(
    jsonb_build_object('id', settee, 'layer', 'floor', 'col', 6, 'row', 2),
    jsonb_build_object('id', vase, 'layer', 'surface', 'parent', settee, 'spot', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || ('rule.no-spots:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(
    jsonb_build_object('id', tbl, 'layer', 'floor', 'col', 6, 'row', 2),
    jsonb_build_object('id', vase, 'layer', 'surface', 'parent', tbl, 'spot', 2))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || ('rule.spot-range:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(
    jsonb_build_object('id', tbl, 'layer', 'floor', 'col', 6, 'row', 2),
    jsonb_build_object('id', vase, 'layer', 'surface', 'parent', tbl, 'spot', 0),
    jsonb_build_object('id', vase2, 'layer', 'surface', 'parent', tbl, 'spot', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:slot_taken' then f := f || ('rule.spot-taken:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', vase, 'layer', 'surface', 'parent', tbl, 'spot', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || ('rule.parent-stored:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', vase, 'layer', 'surface', 'shelf', 'mantel', 'spot', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('rule.mantel-unrestored:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', vase, 'layer', 'surface', 'shelf', 'worktop', 'spot', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || ('rule.other-shelf:' || e); end if;
  -- The window: restored first. The wall behind a tall piece is taken.
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', curt, 'layer', 'window'))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('rule.window-unrestored:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', art, 'layer', 'wall', 'col', 3, 'row', 1))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:slot_taken' then f := f || ('rule.behind-tall:' || e); end if;
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', art, 'layer', 'wall', 'col', 5, 'row', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || ('rule.chimney-breast:' || e); end if;
  begin perform public.house_arrange('living', ver, jsonb_build_array(jsonb_build_object('id', bk, 'layer', 'floor', 'col', 7, 'row', 0))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_slot' then f := f || ('rule.tall-at-window:' || e); end if;
  -- Another world's piece.
  execute 'reset role';
  perform public.world_ensure(s2, o);
  insert into public.world_furnishings (space_id, type_id) values (s2, 'settee-linen') returning id into foreign_piece;
  execute 'set local role authenticated';
  begin perform public.house_arrange('living', ver, base || jsonb_build_array(jsonb_build_object('id', foreign_piece, 'layer', 'floor', 'col', 6, 'row', 2))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('rule.foreign:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select version from public.world_house_rooms where space_id = s and room_id = 'living') <> ver
                 or (select count(*) from public.world_furnishings where space_id = s and room_id is not null) <> 3 then f := f || text 'rule.nothing-changed'; end if;
  execute 'set local role authenticated';

  ---------------------------------------------------------------- a good arrangement
  st := public.house_arrange('living', ver, base || jsonb_build_array(
    jsonb_build_object('id', settee, 'layer', 'floor', 'col', 7, 'row', 1, 'materials', '{"primary": "rose", "secondary": "walnut"}'::jsonb),
    jsonb_build_object('id', tbl, 'layer', 'floor', 'col', 7, 'row', 2),
    jsonb_build_object('id', vase, 'layer', 'surface', 'parent', tbl, 'spot', 1),
    jsonb_build_object('id', art, 'layer', 'wall', 'col', 2, 'row', 0)));
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 ->> 'version')::int <> ver + 1 then f := f || text 'save.version'; end if;
  k := k + 1; if jsonb_array_length(st -> 'house' -> 'rooms' -> 0 -> 'previous') <> 3 then f := f || text 'save.previous'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'furnishings') x
                             where (x ->> 'id')::uuid = settee and x ->> 'room' = 'living' and x -> 'materials' ->> 'primary' = 'rose') then f := f || text 'save.materials'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'house' -> 'furnishings') x
                             where (x ->> 'id')::uuid = vase and (x ->> 'parent')::uuid = tbl and (x ->> 'spot')::int = 1) then f := f || text 'save.surface'; end if;
  ver := ver + 1;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'house_arranged' and subject = 'living') <> 1 then f := f || text 'save.event'; end if;
  -- Saving the same arrangement again changes nothing.
  base := (select jsonb_agg(jsonb_build_object('id', x.id, 'layer', x.layer, 'col', x.col, 'row', x."row", 'flipped', x.flipped,
                     'parent', x.parent_id, 'shelf', x.shelf, 'spot', x.spot, 'materials', x.materials))
           from public.world_furnishings x where x.space_id = s and x.room_id = 'living');
  execute 'set local role authenticated';
  st := public.house_arrange('living', ver, base);
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 ->> 'version')::int <> ver then f := f || text 'save.same-no-op'; end if;

  ---------------------------------------------------------------- the partner
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  -- B's draft started before A's save: refused, nothing overwritten.
  begin perform public.house_arrange('living', ver - 1, '[]'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:conflict' then f := f || ('partner.conflict:' || e); end if;
  -- B turns the armchair and puts the coffee table away: the vase on it goes too.
  st := public.house_arrange('living', ver, jsonb_build_array(
    jsonb_build_object('id', bk, 'layer', 'floor', 'col', 2, 'row', 0),
    jsonb_build_object('id', chair, 'layer', 'floor', 'col', 1, 'row', 2, 'flipped', true),
    jsonb_build_object('id', settee, 'layer', 'floor', 'col', 7, 'row', 1, 'materials', '{"primary": "rose", "secondary": "walnut"}'::jsonb),
    jsonb_build_object('id', art, 'layer', 'wall', 'col', 2, 'row', 0)));
  ver := ver + 1;
  execute 'reset role';
  k := k + 1; if (select room_id from public.world_furnishings where id = tbl) is not null
                 or (select room_id from public.world_furnishings where id = vase) is not null
                 or (select parent_id from public.world_furnishings where id = vase) is not null then f := f || text 'partner.stored'; end if;
  k := k + 1; if (select placed_by from public.world_furnishings where id = chair) <> b
                 or (select placed_by from public.world_furnishings where id = bk) <> a
                 or (select placed_by from public.world_furnishings where id = settee) <> a then f := f || text 'partner.placed-by'; end if;
  k := k + 1; if not (select flipped from public.world_furnishings where id = chair) then f := f || text 'partner.flipped'; end if;
  -- Pieces trade places in one save.
  execute 'set local role authenticated';
  st := public.house_arrange('living', ver, jsonb_build_array(
    jsonb_build_object('id', bk, 'layer', 'floor', 'col', 2, 'row', 0),
    jsonb_build_object('id', chair, 'layer', 'floor', 'col', 7, 'row', 1),
    jsonb_build_object('id', settee, 'layer', 'floor', 'col', 1, 'row', 2)));
  ver := ver + 1;
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 ->> 'version')::int <> ver then f := f || text 'partner.swap'; end if;

  ---------------------------------------------------------------- textiles and achievements
  begin perform public.house_finish('living', 'textile', 'textile-rose'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e not in ('world:not_eligible', 'world:not_found') then f := f || ('textile.living:' || e); end if;
  perform public.house_buy('books-stack');
  st := public.house_buy('candles');
  k := k + 1; if (st -> 'counters' ->> 'furnishings_bought')::int < 8
                 or not exists (select 1 from jsonb_array_elements(st -> 'achievements') x where x ->> 'id' = 'homemakers') then f := f || text 'homemakers'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_furnishings where space_id = s and acquired_by is null) <> 0 then f := f || text 'books.by'; end if;

  ---------------------------------------------------------------- another space
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  k := k + 1; if (select count(*) from public.world_furnishings where space_id = s) <> 0 then f := f || text 'rls.read'; end if;
  begin perform public.house_arrange('living', 0, jsonb_build_array(jsonb_build_object('id', settee, 'layer', 'floor', 'col', 6, 'row', 2))); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' and e <> 'world:not_found' then f := f || ('rls.arrange:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select room_id from public.world_furnishings where id = settee) <> 'living' then f := f || text 'rls.untouched'; end if;

  raise exception 'WORLD-FURNISH n=% failed=%: %', k, cardinality(f), f;
end;
$$;
