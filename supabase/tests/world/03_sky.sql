-- Our Little World · Phase 3 database tests: the constellation
-- (rolled back: nothing persists). Same method as 01_foundation.sql:
--
--   supabase db query --remote=<ref> -f supabase/tests/world/03_sky.sql
--   → ERROR: WORLD-SKY n=… failed=0: {}
--
-- Milestones are reached by the real actions where that is quick (planting)
-- and otherwise through the internal engine as the owner (XP, a collected
-- rare flower), which is what those actions call. The celestial visitor is
-- forced through world_settings and the catalog weights.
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
  origin uuid;
  plain  uuid;
  other  uuid;
  c1 uuid := gen_random_uuid();
  c2 uuid := gen_random_uuid();
  c3 uuid := gen_random_uuid();
  m_ok uuid;
  m_hidden uuid;
  m_away uuid;
  stamp timestamptz;
  v int;
  dew0 int;
  day0 date;
  r record;
begin
  ---------------------------------------------------------------- fixtures
  insert into auth.users (id, email, aud, role) values
    (a, 'world-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'world-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'world-test-o-' || o || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by) values ('World test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('World test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');
  -- No visitor unless a test asks for one.
  update public.world_settings set value = '{"chance": 0}' where key = 'celestial';

  ---------------------------------------------------------------- catalog and rules
  k := k + 1; if (select count(*) from public.world_celestials) <> 6 then f := f || text 'cat.count'; end if;
  k := k + 1; if public.world_reward_valid('{"star": {"special": true, "style": "ordinary"}}')
                 or public.world_reward_valid('{"star": {"special": false, "style": "nova"}}')
                 or not public.world_reward_valid('{"star": {"special": true, "style": "bloom"}}') then f := f || text 'cat.reward'; end if;
  k := k + 1; if (select count(*) from public.world_achievements
                  where id in ('first-sprout', 'first-challenge', 'bigger-garden', 'first-rare', 'new-horizons', 'sky-watchers')
                    and (reward -> 'star' ->> 'special')::boolean) <> 6 then f := f || text 'cat.milestones'; end if;

  ---------------------------------------------------------------- access
  execute 'set local role anon';
  begin perform public.world_find_celestial('comet'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.find'; end if;
  begin perform public.world_edit_star(gen_random_uuid(), 't', null, null, null, null, null, now()); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'anon.edit'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_today_celestial(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.today'; end if;
  begin perform public.world_sync_locations(s, a); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.sync'; end if;
  begin perform public.world_snapshot_meadow(s); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || text 'internal.meadow'; end if;

  ---------------------------------------------------------------- the snapshot
  st := public.world_state();
  select (x ->> 'id')::uuid into origin from jsonb_array_elements(st -> 'stars') x where x ->> 'source' = 'origin';
  k := k + 1; if origin is null then f := f || text 'snap.origin'; end if;
  k := k + 1; if not (st -> 'stars' -> 0 ? 'category' and st -> 'stars' -> 0 ? 'image_media_id' and st -> 'stars' -> 0 ? 'updated_by') then f := f || text 'snap.star-keys'; end if;
  k := k + 1; if not (st -> 'today' ? 'celestial' and st -> 'today' ? 'discovery' and st ? 'plants') then f := f || text 'snap.keys'; end if;
  k := k + 1; if jsonb_typeof(st -> 'today' -> 'celestial') <> 'null' then f := f || text 'snap.no-visitor'; end if;

  ---------------------------------------------------------------- milestone: first sprout
  st := public.world_plant('meadow-bed-1', 0, 'tulip-red');
  st := public.world_plant('meadow-bed-1', 1, 'tulip-red');
  k := k + 1; if (select count(*) from jsonb_array_elements(st -> 'stars') x
                  where x ->> 'source_id' = 'first-sprout' and (x ->> 'special')::boolean and x ->> 'style' = 'bloom') <> 1
                 then f := f || text 'mile.sprout'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- milestones through the engine
  -- Level 2: the garden grows (a bed and the pond open).
  perform public.world_grant(s, a, 0, 100, 'daily', 'test:xp-2', null);
  k := k + 1; if not exists (select 1 from public.world_stars where space_id = s and source_id = 'bigger-garden' and style = 'binary' and special)
                 then f := f || text 'mile.bigger'; end if;
  -- A rare flower in the collection, once.
  perform public.world_collect(s, b, 'species', 'rose-blue');
  perform public.world_collect(s, b, 'species', 'rose-blue');
  k := k + 1; if (select count(*) from public.world_stars where space_id = s and source_id = 'first-rare' and style = 'aurora') <> 1
                 or (select value from public.world_counters where space_id = s and counter = 'rare_finds') <> 1
                 then f := f || text 'mile.rare'; end if;
  k := k + 1; if (select unlocked_by from public.world_achievement_unlocks where space_id = s and achievement_id = 'first-rare') <> b
                 then f := f || text 'mile.rare-by'; end if;
  -- A common flower is not rare.
  perform public.world_collect(s, b, 'species', 'tulip-red');
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'rare_finds') <> 1 then f := f || text 'mile.common'; end if;
  -- The grove opens at level 5 with the first bloom: a second place.
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'locations') <> 1 then f := f || text 'loc.one'; end if;
  perform public.world_grant(s, a, 0, 900, 'daily', 'test:xp-5', null);
  k := k + 1; if exists (select 1 from public.world_stars where space_id = s and source_id = 'new-horizons') then f := f || text 'loc.early'; end if;
  perform public.world_bump(s, a, 'plants_matured', 1, false);
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'locations') <> 2
                 or not exists (select 1 from public.world_stars where space_id = s and source_id = 'new-horizons' and style = 'comet')
                 then f := f || text 'loc.grove'; end if;
  -- Every star once: nothing earned twice.
  k := k + 1; if exists (select 1 from public.world_stars where space_id = s group by source, source_id having count(*) > 1)
                 then f := f || text 'stars.once'; end if;
  -- The other world is untouched.
  k := k + 1; if exists (select 1 from public.world_stars where space_id = s2 and source <> 'origin') then f := f || text 'stars.other-world'; end if;
  -- Constraint: special stars are never "ordinary" (and the reverse).
  begin
    insert into public.world_stars (space_id, source, source_id, special, style) values (s, 'challenge', 'bad', true, 'ordinary');
    e := 'ok';
  exception when check_violation then e := 'refused';
  end;
  k := k + 1; if e <> 'refused' then f := f || text 'stars.style-rule'; end if;
  select id into plain from public.world_stars where space_id = s and not special limit 1;
  k := k + 1; if plain is null then f := f || text 'stars.plain'; end if;

  ---------------------------------------------------------------- editing a star
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select updated_at into stamp from public.world_stars where id = origin;
  st := public.world_edit_star(origin, '  The two of us  ', 'Where it began.', '2020-06-21', 'Hello you', 'promise', 'aurora', stamp);
  execute 'reset role';
  select * into r from public.world_stars where id = origin;
  k := k + 1; if r.title <> 'The two of us' or r.category <> 'promise' or r.style <> 'aurora' or r.star_date <> '2020-06-21'
                 or r.message_by <> b or r.updated_by <> b then f := f || text 'edit.saved'; end if;
  k := k + 1; if not exists (select 1 from public.world_events where space_id = s and kind = 'star_updated' and actor_id = b) then f := f || text 'edit.event'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  -- A form opened before B saved is refused, not applied over it.
  begin perform public.world_edit_star(origin, 'Stale', null, null, null, null, null, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:conflict' then f := f || text 'edit.stale'; end if;
  select updated_at into stamp from public.world_stars where id = origin;
  -- Same words, other writer: the message keeps its author.
  st := public.world_edit_star(origin, 'The two of us', null, null, 'Hello you', 'promise', null, stamp);
  k := k + 1; if (select message_by from public.world_stars where id = origin) <> b
                 or (select style from public.world_stars where id = origin) <> 'aurora'
                 or (select description from public.world_stars where id = origin) is not null then f := f || text 'edit.keep'; end if;
  select updated_at into stamp from public.world_stars where id = plain;
  begin perform public.world_edit_star(plain, 'A', null, null, null, 'memory', null, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || text 'edit.plain-category'; end if;
  st := public.world_edit_star(plain, 'A small one', null, null, null, null, null, stamp);
  k := k + 1; if (select title from public.world_stars where id = plain) <> 'A small one' then f := f || text 'edit.plain'; end if;
  select updated_at into stamp from public.world_stars where id = origin;
  begin perform public.world_edit_star(origin, 'x', null, null, null, 'Nonsense', null, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'edit.bad-category'; end if;
  begin perform public.world_edit_star(origin, 'x', null, null, null, null, 'ordinary', stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'edit.ordinary-style'; end if;
  begin perform public.world_edit_star(origin, repeat('x', 81), null, null, null, null, null, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'edit.long'; end if;
  begin perform public.world_edit_star(origin, 'x', null, null, null, null, null, null); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'edit.no-stamp'; end if;
  execute 'reset role';
  -- Someone else's star.
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.world_state();
  begin perform public.world_edit_star(origin, 'Mine now', null, null, null, null, null, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'edit.other-world'; end if;
  execute 'reset role';
  select id into other from public.world_stars where space_id = s2 and source = 'origin';

  ---------------------------------------------------------------- a special star's photo
  insert into public.media_assets (space_id, uploaded_by, storage_path, media_type, mime_type, metadata)
  values (s, a, s || '/' || a || '/' || gen_random_uuid() || '.jpg', 'photo', 'image/jpeg', '{}') returning id into m_ok;
  insert into public.media_assets (space_id, uploaded_by, storage_path, media_type, mime_type, metadata, visibility)
  values (s, a, s || '/' || a || '/' || gen_random_uuid() || '.jpg', 'photo', 'image/jpeg', '{}', 'hidden') returning id into m_hidden;
  insert into public.media_assets (space_id, uploaded_by, storage_path, media_type, mime_type, metadata)
  values (s2, o, s2 || '/' || o || '/' || gen_random_uuid() || '.jpg', 'photo', 'image/jpeg', '{}') returning id into m_away;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select updated_at into stamp from public.world_stars where id = origin;
  begin perform public.world_set_star_image(origin, m_away, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'img.other-space'; end if;
  begin perform public.world_set_star_image(origin, m_hidden, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'img.hidden'; end if;
  select updated_at into stamp from public.world_stars where id = plain;
  begin perform public.world_set_star_image(plain, m_ok, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_eligible' then f := f || text 'img.plain'; end if;
  select updated_at into stamp from public.world_stars where id = origin;
  st := public.world_set_star_image(origin, m_ok, stamp);
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'stars') x where (x ->> 'id')::uuid = origin and (x ->> 'image_media_id')::uuid = m_ok)
                 then f := f || text 'img.set'; end if;
  begin perform public.world_set_star_image(origin, null, stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:conflict' then f := f || text 'img.stale'; end if;
  execute 'reset role';
  -- Directly, the same-space rule holds too.
  begin update public.world_stars set image_media_id = m_away where id = origin; e := 'ok'; exception when foreign_key_violation then e := 'refused'; end;
  k := k + 1; if e <> 'refused' then f := f || text 'img.trigger'; end if;
  -- The photo going away clears the star, nothing else.
  delete from public.media_assets where id = m_ok;
  k := k + 1; if (select image_media_id from public.world_stars where id = origin) is not null
                 or (select title from public.world_stars where id = origin) <> 'The two of us' then f := f || text 'img.gone'; end if;

  ---------------------------------------------------------------- the sky: placing, lines, colours
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  v := (st -> 'world' ->> 'sky_version')::int;
  begin
    perform public.world_save_sky(jsonb_build_object(
      'stars', jsonb_build_array(jsonb_build_object('id', origin, 'x', 10, 'y', 10, 'constellation_id', c1)),
      'constellations', jsonb_build_array(jsonb_build_object('id', c1, 'name', 'Us', 'description', null, 'dated', null, 'hue', 'purple')),
      'links', '[]'::jsonb), v);
    e := 'ok';
  exception when others then e := sqlerrm;
  end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'sky.bad-hue'; end if;
  -- Three constellations, two of them drawn; one only named.
  st := public.world_save_sky(jsonb_build_object(
    'stars', (select jsonb_agg(jsonb_build_object('id', x.id, 'x', 1000 + 400 * x.n, 'y', 2000 + 100 * x.n,
                'constellation_id', case when x.n <= 2 then c1::text when x.n <= 4 then c2::text when x.n = 5 then c3::text end))
              from (select id, row_number() over (order by earned_at, id) as n from public.world_stars where space_id = s) x),
    'constellations', jsonb_build_array(
      jsonb_build_object('id', c1, 'name', 'Us', 'description', null, 'dated', '2020-06-21', 'hue', 'rose'),
      jsonb_build_object('id', c2, 'name', 'The garden', 'description', 'Where we grow things', 'dated', null, 'hue', 'sea'),
      jsonb_build_object('id', c3, 'name', 'Just a name', 'description', null, 'dated', null)),
    'links', (select jsonb_agg(jsonb_build_object('constellation_id', case when x.n = 1 then c1 else c2 end, 'a', x.a, 'b', x.b))
              from (select 1 as n, (select id from public.world_stars where space_id = s order by earned_at, id offset 0 limit 1) as a,
                                   (select id from public.world_stars where space_id = s order by earned_at, id offset 1 limit 1) as b
                    union all
                    select 2, (select id from public.world_stars where space_id = s order by earned_at, id offset 2 limit 1),
                              (select id from public.world_stars where space_id = s order by earned_at, id offset 3 limit 1)) x)), v);
  k := k + 1; if (select hue from public.world_constellations where id = c1) <> 'rose'
                 or (select hue from public.world_constellations where id = c3) <> 'gold' then f := f || text 'sky.hues'; end if;
  k := k + 1; if (select value from public.world_counters where space_id = s and counter = 'constellations') <> 2 then f := f || text 'sky.drawn-count'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'constellations') x where (x ->> 'id')::uuid = c2 and x ->> 'hue' = 'sea')
                 then f := f || text 'sky.snap-hue'; end if;
  v := (st -> 'world' ->> 'sky_version')::int;

  -- Naming a constellation moves the sky version: an older whole-sky save is refused.
  select updated_at into stamp from public.world_constellations where id = c3;
  st := public.world_edit_constellation(c3, '  Small things  ', 'All the little ones', '2024-02-02', 'dawn', stamp);
  k := k + 1; if (select name from public.world_constellations where id = c3) <> 'Small things'
                 or (select hue from public.world_constellations where id = c3) <> 'dawn'
                 or (st -> 'world' ->> 'sky_version')::int <> v + 1 then f := f || text 'const.edit'; end if;
  begin
    perform public.world_save_sky('{"stars": [], "constellations": [], "links": []}'::jsonb, v);
    e := 'ok';
  exception when others then e := sqlerrm;
  end;
  k := k + 1; if e <> 'world:conflict' or not exists (select 1 from public.world_constellations where id = c3) then f := f || text 'const.stale-sky'; end if;
  begin perform public.world_edit_constellation(c3, 'Again', null, null, 'gold', stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:conflict' then f := f || text 'const.stale'; end if;
  select updated_at into stamp from public.world_constellations where id = c3;
  begin perform public.world_edit_constellation(c3, '   ', null, null, 'gold', stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'const.blank'; end if;
  begin perform public.world_edit_constellation(c3, 'Fine', null, null, 'plaid', stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'const.bad-hue'; end if;
  begin perform public.world_edit_constellation(gen_random_uuid(), 'Fine', null, null, 'gold', stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'const.unknown'; end if;
  execute 'reset role';
  -- The partner in the other world can't touch it.
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.world_edit_constellation(c3, 'Ours', null, null, 'gold', stamp); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'const.other-world'; end if;
  st := public.world_state();
  begin
    perform public.world_save_sky(jsonb_build_object(
      'stars', jsonb_build_array(jsonb_build_object('id', origin, 'x', 10, 'y', 10, 'constellation_id', null)),
      'constellations', '[]'::jsonb, 'links', '[]'::jsonb), (st -> 'world' ->> 'sky_version')::int);
    e := 'ok';
  exception when others then e := sqlerrm;
  end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'sky.other-star'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- the celestial visitor
  update public.world_settings set value = '{"chance": 1}' where key = 'celestial';
  update public.world_celestials set weight = case when id = 'lost-star' then 1 else 0 end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  dew0 := (st -> 'world' ->> 'dewdrops')::int;
  day0 := (st -> 'time' ->> 'today')::date;
  k := k + 1; if st -> 'today' -> 'celestial' ->> 'id' <> 'lost-star' or (st -> 'today' -> 'celestial' ->> 'found')::boolean
                 or (st -> 'today' -> 'celestial' ->> 'x')::int not between 1500 and 8500
                 or (st -> 'today' -> 'celestial' ->> 'y')::int not between 1500 and 8500 then f := f || text 'cel.today'; end if;
  begin perform public.world_find_celestial('comet'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:not_found' then f := f || text 'cel.wrong'; end if;
  begin perform public.world_find_celestial('Comet!'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:invalid_input' then f := f || text 'cel.invalid'; end if;
  st := public.world_find_celestial('lost-star');
  k := k + 1; if not (st -> 'today' -> 'celestial' ->> 'found')::boolean or (st -> 'today' -> 'celestial' ->> 'found_by')::uuid <> a
                 then f := f || text 'cel.found'; end if;
  k := k + 1; if (st -> 'world' ->> 'dewdrops')::int <> dew0 + 20 then f := f || ('cel.reward:' || ((st -> 'world' ->> 'dewdrops')::int - dew0)); end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'stars') x
                             where x ->> 'source' = 'celestial' and x ->> 'source_id' = day0::text and x ->> 'star_date' = day0::text)
                 then f := f || text 'cel.star'; end if;
  execute 'reset role';
  k := k + 1; if not exists (select 1 from public.world_collection where space_id = s and kind = 'celestial' and item_id = 'lost-star')
                 or (select value from public.world_counters where space_id = s and counter = 'celestials') <> 1
                 or (select value from public.world_counters where space_id = s and counter = 'rare_finds') <> 2
                 then f := f || text 'cel.collected'; end if;
  k := k + 1; if (select count(*) from public.world_ledger where space_id = s and claim_key = 'daily:' || day0 || ':celestial') <> 1
                 then f := f || text 'cel.claim'; end if;
  k := k + 1; if not exists (select 1 from public.world_events where space_id = s and kind = 'celestial_found' and subject = 'lost-star')
                 then f := f || text 'cel.event'; end if;
  -- Once per world per day, whoever tries.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_state();
  k := k + 1; if not (st -> 'today' -> 'celestial' ->> 'found')::boolean or (st -> 'today' -> 'celestial' ->> 'found_by')::uuid <> a
                 then f := f || text 'cel.partner-sees'; end if;
  begin perform public.world_find_celestial('lost-star'); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'world:already_claimed' then f := f || text 'cel.twice'; end if;
  k := k + 1; if (select count(*) from public.world_stars where space_id = s and source = 'celestial') <> 1 then f := f || text 'cel.one-star'; end if;
  execute 'reset role';
  -- The other world has its own sky.
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.world_find_celestial('lost-star');
  k := k + 1; if not exists (select 1 from jsonb_array_elements(st -> 'stars') x where x ->> 'source' = 'celestial') then f := f || text 'cel.other-world'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from public.world_stars where space_id = s and source = 'celestial') <> 1 then f := f || text 'cel.other-separate'; end if;
  -- Roughly the chance of days with a visitor.
  update public.world_settings set value = '{"chance": 0.45}' where key = 'celestial';
  select count(*) filter (where public.world_hash_unit('x:' || g || ':celestial') < 0.45) into v from generate_series(1, 2000) g;
  k := k + 1; if v not between 800 and 1000 then f := f || ('cel.chance:' || v); end if;

  raise exception 'WORLD-SKY n=% failed=%: %', k, cardinality(f), f;
end;
$$;
