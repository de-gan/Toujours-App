-- Our Little World · life in the house: database tests (rolled back:
-- nothing persists). Same method as the other suites:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/08_house_life.sql
--   → ERROR: WORLD-LIFE n=… failed=0: {}
--
-- Two partners (a, b) and an outsider (o) in another space. Funds, finished
-- steps and grown species are set directly, as the other suites do.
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
  lamp uuid; candle uuid; pot uuid; tbl uuid; vase uuid; bud uuid; bowl uuid; jug uuid; board uuid; stored uuid; 
  note_a uuid; note_b uuid;
  dew0 int;
  v0 bigint;
  i int;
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
  k := k + 1; if (select count(*) from public.world_bouquets) <> 9 then f := f || text 'cat.bouquets'; end if;
  k := k + 1; if (select count(*) from public.world_house_keepsakes) <> 4 then f := f || text 'cat.keepsakes'; end if;
  k := k + 1; if (select count(*) from public.world_furnishing_types where vessel is not null) <> 5 then f := f || text 'cat.vessels'; end if;
  k := k + 1; if not exists (select 1 from public.world_furnishing_types where id = 'bowl-floating' and vessel -> 'kinds' ? 'lotus')
                 or exists (select 1 from public.world_furnishing_types where id <> 'bowl-floating' and vessel -> 'kinds' ? 'lotus') then f := f || text 'cat.lotus-bowl'; end if;
  k := k + 1; if exists (select 1 from public.world_rooms where not actions ? 'window' or not actions ? 'mood') then f := f || text 'cat.room-actions'; end if;
  k := k + 1; if (select gives from public.world_house_projects where id = 'living-door') -> 0 ->> 'type' <> 'board-notes' then f := f || text 'cat.board-gift'; end if;
  -- Descriptions are checked.
  begin update public.world_furnishing_types set actions = '{"on": {"kind": "spin"}}' where id = 'candles'; e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '23514' then f := f || ('cat.action-shape:' || e); end if;
  begin update public.world_furnishing_types set vessel = '{"stems": 20, "kinds": ["rose"]}' where id = 'vase-bud'; e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '23514' then f := f || ('cat.vessel-shape:' || e); end if;
  -- The matcher.
  k := k + 1; if not public.world_bouquet_matches('{"only": ["rose-blue"], "max": 1, "min": 1}', 'vase-bud', array['rose-blue'])
                 or public.world_bouquet_matches('{"only": ["rose-blue"], "max": 1, "min": 1}', 'vase-bud', array['rose-blue', 'rose-blue']) then f := f || text 'match.single'; end if;
  k := k + 1; if not public.world_bouquet_matches('{"categories": {"rose": 2, "lavender": 1}}', 'vase-ceramic', array['rose-white', 'rose-blue', 'lavender'])
                 or public.world_bouquet_matches('{"categories": {"rose": 2, "lavender": 1}}', 'vase-ceramic', array['rose-white', 'lavender']) then f := f || text 'match.categories'; end if;
  k := k + 1; if public.world_bouquet_matches('{"species": ["cherry-tree"], "vessels": ["vase-crystal"]}', 'vase-ceramic', array['cherry-tree']) then f := f || text 'match.vessel'; end if;

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform public.house_use(gen_random_uuid(), 'on', 'true'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.use'; end if;
  begin perform public.house_note_write(null, 'hi'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.note'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_bouquet_matches('{"min": 1}', 'vase-bud', array['daisy']); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.match'; end if;
  begin insert into public.world_house_notes (space_id, author_id, body) values (s, a, 'x'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'rls.no-insert-note'; end if;
  st := public.world_state();
  k := k + 1; if st -> 'house' -> 'notes' <> '[]'::jsonb or st -> 'house' -> 'rooms' -> 0 -> 'state' <> '{}'::jsonb then f := f || text 'new.empty'; end if;

  -- The board comes with the front door, by the door.
  st := public.house_restore('living-door');
  select id into board from public.world_furnishings where space_id = s and type_id = 'board-notes';
  k := k + 1; if board is null or (select room_id || ':' || layer || ':' || col || ':' || "row" from public.world_furnishings where id = board) <> 'living:wall:1:0' then f := f || text 'board.given'; end if;
  execute 'reset role';
  update public.worlds set dewdrops = 3000 where space_id = s;

  ---------------------------------------------------------------- fixtures: the room's window and lamp
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.house_set('living', 'window', 'true'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('room.window-first:' || e); end if;
  perform public.house_restore('living-window');
  v0 := (select version from public.worlds where space_id = s);
  i := (select count(*) from public.world_events where space_id = s);
  st := public.house_set('living', 'window', 'true');
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 -> 'state' ->> 'window')::boolean is not true then f := f || text 'room.window-open'; end if;
  k := k + 1; if (select version from public.worlds where space_id = s) <> v0 + 1 then f := f || text 'room.announced'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s) <> i then f := f || text 'room.no-history'; end if;
  -- The same again changes nothing.
  v0 := (select version from public.worlds where space_id = s);
  perform public.house_set('living', 'window', 'true');
  k := k + 1; if (select version from public.worlds where space_id = s) <> v0 then f := f || text 'room.idempotent'; end if;
  begin perform public.house_set('living', 'window', '"wide"'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('room.bad-value:' || e); end if;
  begin perform public.house_set('living', 'curtains', 'true'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('room.bad-key:' || e); end if;
  begin perform public.house_set('attic', 'window', 'true'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('room.unknown:' || e); end if;
  begin perform public.house_set('living', 'mood', '"cozy"'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('room.mood-needs-lamp:' || e); end if;
  perform public.house_restore('living-lighting');
  st := public.house_set('living', 'mood', '"cozy"');
  k := k + 1; if st -> 'house' -> 'rooms' -> 0 -> 'state' ->> 'mood' <> 'cozy' then f := f || text 'room.mood'; end if;
  begin perform public.house_set('living', 'mood', '"disco"'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('room.mood-option:' || e); end if;
  st := public.house_set('living', 'mood', 'null');
  k := k + 1; if st -> 'house' -> 'rooms' -> 0 -> 'state' ? 'mood' then f := f || text 'room.mood-reset'; end if;
  -- The kitchen isn't open yet.
  begin perform public.house_set('kitchen', 'window', 'true'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('room.kitchen-locked:' || e); end if;

  ---------------------------------------------------------------- the fire, out by hand
  execute 'reset role';
  insert into public.world_house_progress (space_id, project_id, done_by, settled)
  select s, x, a, true from unnest(array['living-hearth-1', 'living-hearth-2', 'exterior-chimney', 'living-details']) x
  on conflict do nothing;
  execute 'set local role authenticated';
  st := public.house_light_fire('living');
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 ->> 'fire_until') is null then f := f || text 'fire.lit'; end if;
  st := public.house_put_out_fire('living');
  k := k + 1; if (st -> 'house' -> 'rooms' -> 0 ->> 'fire_until') is not null then f := f || text 'fire.out'; end if;
  begin perform public.house_put_out_fire('bedroom'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('fire.no-hearth:' || e); end if;

  ---------------------------------------------------------------- pieces
  perform public.house_buy('lamp-table');
  perform public.house_buy('candles');
  perform public.house_buy('teapot');
  perform public.house_buy('table-bistro');
  perform public.house_buy('vase-ceramic');
  perform public.house_buy('vase-bud');
  perform public.house_buy('bowl-floating');
  st := public.house_buy('jug-stoneware');
  execute 'reset role';
  select id into lamp from public.world_furnishings where space_id = s and type_id = 'lamp-table';
  select id into candle from public.world_furnishings where space_id = s and type_id = 'candles';
  select id into pot from public.world_furnishings where space_id = s and type_id = 'teapot';
  select id into tbl from public.world_furnishings where space_id = s and type_id = 'table-bistro';
  select id into vase from public.world_furnishings where space_id = s and type_id = 'vase-ceramic';
  select id into bud from public.world_furnishings where space_id = s and type_id = 'vase-bud';
  select id into bowl from public.world_furnishings where space_id = s and type_id = 'bowl-floating';
  select id into jug from public.world_furnishings where space_id = s and type_id = 'jug-stoneware';
  -- Placed directly (arranging is suite 07's): the table in the living room, the rest on it and the mantel.
  update public.world_furnishings set room_id = 'living', layer = 'floor', col = 8, "row" = 2 where id = tbl;
  update public.world_furnishings set room_id = 'living', layer = 'surface', shelf = 'mantel', spot = 0 where id = lamp;
  update public.world_furnishings set room_id = 'living', layer = 'surface', shelf = 'mantel', spot = 1 where id = candle;
  update public.world_furnishings set room_id = 'living', layer = 'surface', parent_id = tbl, spot = 0 where id = pot;
  update public.world_furnishings set room_id = 'living', layer = 'surface', shelf = 'mantel', spot = 2 where id = vase;
  execute 'set local role authenticated';

  st := public.house_use(lamp, 'on', 'true');
  k := k + 1; if (select (state ->> 'on')::boolean from public.world_furnishings where id = lamp) is not true then f := f || text 'use.lamp-on'; end if;
  st := public.house_use(lamp, 'on', 'false');
  k := k + 1; if (select state ->> 'on' from public.world_furnishings where id = lamp) <> 'false' then f := f || text 'use.lamp-off'; end if;
  begin perform public.house_use(lamp, 'lit', 'true'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('use.wrong-key:' || e); end if;
  begin perform public.house_use(lamp, 'on', '"yes"'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('use.wrong-value:' || e); end if;
  begin perform public.house_use(vase, 'on', 'true'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('use.no-actions:' || e); end if;
  begin perform public.house_use(bud, 'on', 'true'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('use.bud:' || e); end if;
  st := public.house_use(candle, 'lit', 'true');
  k := k + 1; if (select (state ->> 'lit')::boolean from public.world_furnishings where id = candle) is not true then f := f || text 'use.candles'; end if;

  -- Tea: warm for two hours, one history line however often it's made.
  st := public.house_use(pot, 'tea', 'true');
  k := k + 1; if (select (state ->> 'tea')::timestamptz from public.world_furnishings where id = pot) not between now() + interval '119 minutes' and now() + interval '121 minutes' then f := f || text 'tea.timed'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'tea_made' and actor_id = a) <> 1 then f := f || text 'tea.event'; end if;
  perform public.house_use(pot, 'tea', 'false');
  perform public.house_use(pot, 'tea', 'true');
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'tea_made') <> 1 then f := f || text 'tea.once'; end if;

  -- The table: a place each, and a shared supper the first time both are set.
  st := public.house_use(tbl, 'places', '"supper"');
  k := k + 1; if (select state -> 'places' ->> a::text from public.world_furnishings where id = tbl) <> 'supper' then f := f || text 'table.mine'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'table_set') <> 1 then f := f || text 'table.event'; end if;
  begin perform public.house_use(tbl, 'places', '"banquet"'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('table.option:' || e); end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.house_use(tbl, 'places', '"tea"');
  k := k + 1; if (select state -> 'places' ->> a::text from public.world_furnishings where id = tbl) <> 'supper'
                 or (select state -> 'places' ->> b::text from public.world_furnishings where id = tbl) <> 'tea' then f := f || text 'table.both'; end if;
  k := k + 1; if (st -> 'counters' ->> 'tables_shared')::int <> 1
                 or not exists (select 1 from jsonb_array_elements(st -> 'achievements') x where x ->> 'id' = 'supper-for-two') then f := f || text 'table.supper-for-two'; end if;
  -- B's changes leave A's place alone; clearing one's own only.
  st := public.house_use(tbl, 'places', 'null');
  k := k + 1; if (select state -> 'places' from public.world_furnishings where id = tbl) <> jsonb_build_object(a::text, 'supper') then f := f || text 'table.clear-mine'; end if;
  perform public.house_use(tbl, 'places', '"breakfast"');
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'tables_shared') <> 2 then f := f || text 'table.counted-again'; end if;
  -- B sees A's lamp and candles: one world.
  k := k + 1; if (select (x -> 'state' ->> 'lit')::boolean from jsonb_array_elements(st -> 'house' -> 'furnishings') x where (x ->> 'id')::uuid = candle) is not true then f := f || text 'shared.candles'; end if;

  -- A stored piece can't be used.
  execute 'reset role';
  insert into public.world_furnishings (space_id, type_id, acquired_by) values (s, 'lamp-floor', a) returning id into stored;
  execute 'set local role authenticated';
  begin perform public.house_use(stored, 'on', 'true'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('use.stored:' || e); end if;

  ---------------------------------------------------------------- flowers
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.house_flowers(vase, array['rose-blue']); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('flowers.not-grown:' || e); end if;
  execute 'reset role';
  insert into public.world_collection (space_id, kind, item_id, first_by)
  select s, 'species', x, a from unnest(array['rose-blue', 'rose-white', 'lavender', 'lotus-white', 'lotus-pink', 'daisy', 'cherry-tree']) x;
  execute 'set local role authenticated';
  dew0 := (select dewdrops from public.worlds where space_id = s);
  v0 := (select count(*) from public.world_plants where space_id = s);
  st := public.house_flowers(vase, array['rose-blue', 'rose-white', 'lavender']);
  k := k + 1; if (select flowers from public.world_furnishings where id = vase) <> array['rose-blue', 'rose-white', 'lavender'] or (select flowers_by from public.world_furnishings where id = vase) <> a then f := f || text 'flowers.set'; end if;
  -- Two recipes at once (moonlit, garden of love), each paid once.
  k := k + 1; if (select count(*) from public.world_collection where space_id = s and kind = 'bouquet') <> 2
                 or not exists (select 1 from public.world_collection where space_id = s and kind = 'bouquet' and item_id = 'moonlit') then f := f || text 'flowers.bouquets'; end if;
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> dew0 + 35 + 20 then f := f || text 'flowers.paid'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'bouquet_found') <> 2
                 or (select count(*) from public.world_events where space_id = s and kind = 'flowers_arranged') <> 1 then f := f || text 'flowers.events'; end if;
  -- Again, or rearranged into the same recipe: no second reward.
  perform public.house_flowers(vase, array['lavender', 'rose-blue', 'rose-white']);
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> dew0 + 55 or (select count(*) from public.world_collection where space_id = s and kind = 'bouquet') <> 2 then f := f || text 'flowers.once'; end if;
  -- The garden is untouched.
  k := k + 1; if (select count(*) from public.world_plants where space_id = s) <> v0 then f := f || text 'flowers.garden'; end if;
  -- Limits: stems, kinds, vessels.
  begin perform public.house_flowers(vase, array['daisy', 'daisy', 'daisy', 'daisy', 'daisy', 'daisy']); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('flowers.too-many:' || e); end if;
  begin perform public.house_flowers(vase, array['lotus-white']); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('flowers.lotus-in-vase:' || e); end if;
  begin perform public.house_flowers(vase, array['cherry-tree']); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('flowers.branch-in-vase:' || e); end if;
  begin perform public.house_flowers(vase, array['no-such-flower']); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('flowers.unknown:' || e); end if;
  begin perform public.house_flowers(lamp, array['daisy']); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || ('flowers.not-a-vessel:' || e); end if;
  -- Stored vessels can be filled; the lotus bowl and the jug make their recipes.
  st := public.house_flowers(bowl, array['lotus-white', 'lotus-pink']);
  k := k + 1; if not exists (select 1 from public.world_collection where space_id = s and kind = 'bouquet' and item_id = 'lotus-pond') then f := f || text 'flowers.lotus-pond'; end if;
  st := public.house_flowers(jug, array['cherry-tree']);
  st := public.house_flowers(bud, array['rose-blue']);
  k := k + 1; if (select count(*) from public.world_collection where space_id = s and kind = 'bouquet') <> 5
                 or (st -> 'counters' ->> 'bouquets_found')::int <> 5
                 or not exists (select 1 from jsonb_array_elements(st -> 'achievements') x where x ->> 'id' = 'florist') then f := f || text 'flowers.florist'; end if;
  -- Emptied: no line, nothing paid.
  dew0 := (select dewdrops from public.worlds where space_id = s);
  st := public.house_flowers(bud, '{}');
  k := k + 1; if (select cardinality(flowers) from public.world_furnishings where id = bud) <> 0 or (select flowers_by from public.world_furnishings where id = bud) is not null
                 or (select dewdrops from public.worlds where space_id = s) <> dew0 then f := f || text 'flowers.empty'; end if;
  k := k + 1; if (select x -> 'flowers' from jsonb_array_elements(st -> 'house' -> 'furnishings') x where (x ->> 'id')::uuid = vase) <> '["lavender", "rose-blue", "rose-white"]'::jsonb then f := f || text 'flowers.snapshot'; end if;

  ---------------------------------------------------------------- keepsakes
  st := public.house_keepsake('carved-initials');
  k := k + 1; if not exists (select 1 from public.world_collection where space_id = s and kind = 'keepsake' and item_id = 'carved-initials') then f := f || text 'keep.found'; end if;
  dew0 := (select dewdrops from public.worlds where space_id = s);
  perform public.house_keepsake('carved-initials');
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) <> dew0 or (select count from public.world_collection where space_id = s and kind = 'keepsake' and item_id = 'carved-initials') <> 1 then f := f || text 'keep.once'; end if;
  begin perform public.house_keepsake('mouse-hole'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:locked' then f := f || ('keep.kitchen-closed:' || e); end if;
  -- Seven species grown: the pressed flower (five needed).
  st := public.house_keepsake('pressed-flower');
  k := k + 1; if (st -> 'counters' ->> 'keepsakes_found')::int <> 2 then f := f || text 'keep.pressed'; end if;
  begin perform public.house_keepsake('nothing-here'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('keep.unknown:' || e); end if;

  ---------------------------------------------------------------- notes
  st := public.house_note_write(null, '  Back by six. Soup on the stove.  ');
  select id into note_a from public.world_house_notes where space_id = s and author_id = a;
  k := k + 1; if (select body from public.world_house_notes where id = note_a) <> 'Back by six. Soup on the stove.' then f := f || text 'note.trimmed'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'note_left' and actor_id = a) <> 1 then f := f || text 'note.event'; end if;
  k := k + 1; if st -> 'house' -> 'notes' -> 0 ->> 'body' <> 'Back by six. Soup on the stove.' then f := f || text 'note.snapshot'; end if;
  begin perform public.house_note_write(null, repeat('x', 141)); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('note.too-long:' || e); end if;
  begin perform public.house_note_write(null, '   '); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || ('note.empty:' || e); end if;
  -- Translation: only for the words it was made from.
  perform public.house_note_translation(note_a, md5('something else'), 'en', 'fr', 'Autre chose');
  k := k + 1; if (select translation from public.world_house_notes where id = note_a) is not null then f := f || text 'note.translation-stale'; end if;
  perform public.house_note_translation(note_a, md5('Back by six. Soup on the stove.'), 'en', 'fr', 'De retour à six heures. La soupe est sur le feu.');
  k := k + 1; if (select translation ->> 'locale' from public.world_house_notes where id = note_a) <> 'fr' or (select source_locale from public.world_house_notes where id = note_a) <> 'en' then f := f || text 'note.translation'; end if;
  -- Edited: the translation and the seen mark go.
  perform public.house_note_write(note_a, 'Back by seven.');
  k := k + 1; if (select body from public.world_house_notes where id = note_a) <> 'Back by seven.' or (select translation from public.world_house_notes where id = note_a) is not null then f := f || text 'note.edit'; end if;
  k := k + 1; if (select count(*) from public.world_events where space_id = s and kind = 'note_left') <> 1 then f := f || text 'note.edit-no-line'; end if;
  -- Six each.
  for i in 1..5 loop perform public.house_note_write(null, 'note ' || i); end loop;
  begin perform public.house_note_write(null, 'one more'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:full' then f := f || ('note.full:' || e); end if;

  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  -- B may write (six of their own), see A's note, but not change or take it down.
  st := public.house_note_write(null, 'Je prends le pain.');
  select id into note_b from public.world_house_notes where space_id = s and author_id = b;
  begin perform public.house_note_write(note_a, 'Changed by B'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('note.edit-others:' || e); end if;
  begin perform public.house_note_remove(note_a); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('note.remove-others:' || e); end if;
  begin perform public.house_note_translation(note_a, md5('Back by seven.'), 'en', 'fr', 'x'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if (select translation from public.world_house_notes where id = note_a) is not null then f := f || text 'note.translate-others'; end if;
  st := public.house_note_seen(note_a);
  k := k + 1; if (select seen_at from public.world_house_notes where id = note_a) is null then f := f || text 'note.seen'; end if;
  begin perform public.house_note_seen(note_b); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('note.seen-own:' || e); end if;
  -- The board shows the latest twelve, newest first.
  k := k + 1; if jsonb_array_length(st -> 'house' -> 'notes') <> 7 or (st -> 'house' -> 'notes' -> 0 ->> 'id')::uuid <> note_b then f := f || text 'note.order'; end if;
  st := public.house_note_remove(note_b);
  k := k + 1; if exists (select 1 from public.world_house_notes where id = note_b) then f := f || text 'note.removed'; end if;

  ---------------------------------------------------------------- another space
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  k := k + 1; if (select count(*) from public.world_house_notes where space_id = s) <> 0 then f := f || text 'rls.notes'; end if;
  begin perform public.house_use(candle, 'lit', 'false'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('rls.use:' || e); end if;
  begin perform public.house_flowers(vase, '{}'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('rls.flowers:' || e); end if;
  begin perform public.house_note_remove(note_a); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('rls.note:' || e); end if;
  begin perform public.house_note_seen(note_a); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || ('rls.seen:' || e); end if;
  execute 'reset role';
  k := k + 1; if (select (state ->> 'lit')::boolean from public.world_furnishings where id = candle) is not true
                 or (select cardinality(flowers) from public.world_furnishings where id = vase) <> 3 then f := f || text 'rls.untouched'; end if;

  ---------------------------------------------------------------- the ledger still balances
  k := k + 1; if (select dewdrops from public.worlds where space_id = s) < 0 then f := f || text 'ledger.negative'; end if;

  raise exception 'WORLD-LIFE n=% failed=%: %', k, cardinality(f), f;
end;
$$;
