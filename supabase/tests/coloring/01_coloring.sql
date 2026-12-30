-- The colouring book, as each member and as an outsider (rolled back:
-- nothing persists). Same method as supabase/tests/world:
--
--   supabase db query --remote=<ref> -f supabase/tests/coloring/01_coloring.sql
--   → ERROR: COLORING n=… failed=0: {}
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); o uuid := gen_random_uuid();
  s uuid; s2 uuid; m uuid; p uuid; w uuid; wp uuid; wb uuid; ws uuid; st jsonb; e text;
  geo jsonb := '{"w":1000,"h":1000,"palette":["#ffffff","#000000"],"regions":[{"c":0,"d":"M0 0Z","x":1,"y":1,"r":9},{"c":1,"d":"M0 0Z","x":1,"y":1,"r":9},{"c":1,"d":"M0 0Z","x":1,"y":1,"r":9}]}';
  thumb text := 'data:image/png;base64,AAAA';
  f text[] := '{}'; k int := 0; c int;
begin
  insert into auth.users (id, email, aud, role) values
    (a, 'coloring-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'coloring-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'coloring-o-' || o || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by) values ('Coloring test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('Coloring test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');
  insert into public.media_assets (space_id, uploaded_by, storage_path, media_type, mime_type, file_size, visibility, metadata)
    values (s, a, s || '/' || a || '/' || gen_random_uuid() || '.jpg', 'photo', 'image/jpeg', 10, 'hidden', '{}') returning id into m;

  ------------------------------------------------------------------ A, alone
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  w := public.coloring_start('peony', null, 5);
  k := k + 1; if w is null then f := f || text 'start'; end if;
  k := k + 1; if public.coloring_start('peony', null, 5) <> w then f := f || text 'start.again'; end if;
  st := public.coloring_fill(w, 1, array[3, 1, 1, 99, -1], null);
  k := k + 1; if st -> 'filled' <> '[1, 3]' then f := f || ('fill:' || (st ->> 'filled')); end if;
  st := public.coloring_fill(w, 1, array[0], array[3]);
  k := k + 1; if st -> 'filled' <> '[0, 1]' then f := f || text 'undo'; end if;
  st := public.coloring_fill(w, 9, array[4], null);
  k := k + 1; if st -> 'filled' <> '[0, 1]' then f := f || text 'stale.round'; end if;
  insert into public.coloring_pages (space_id, created_by, title, preset, geometry, region_count, color_count, thumb, source_media_id)
    values (s, a, 'Us', 'simple', geo, 3, 2, thumb, m) returning id into p;
  wp := public.coloring_start(null, p, 77);
  k := k + 1; if (select region_count from public.coloring_works where id = wp) <> 3 then f := f || text 'page.count'; end if;
  e := null; begin insert into public.coloring_pages (space_id, created_by, title, preset, geometry, region_count, color_count, thumb)
    values (s, b, 'Not me', 'simple', geo, 3, 2, thumb); exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'page.forge'; end if;
  e := null; begin insert into public.coloring_pages (space_id, created_by, title, preset, geometry, region_count, color_count, thumb)
    values (s, a, 'Miscounted', 'simple', geo, 4, 2, thumb); exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '23514' then f := f || text 'page.miscount'; end if;
  e := null; begin update public.coloring_works set filled = '{0,1,2,3,4}' where id = w; exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'direct.write'; end if;
  e := null; begin update public.coloring_pages set geometry = geo where id = p; exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'page.geometry'; end if;
  e := null; begin perform public.coloring_lock(w, true); exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'helper.open'; end if;

  ------------------------------------------------------------------ B: private is private
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); set local role authenticated;
  k := k + 1; if exists (select 1 from public.coloring_works) or exists (select 1 from public.coloring_pages) then f := f || text 'private.seen'; end if;
  foreach e in array array['fill', 'reset', 'share', 'start'] loop
    k := k + 1;
    begin
      if e = 'fill' then perform public.coloring_fill(w, 1, array[2], null);
      elsif e = 'reset' then perform public.coloring_reset(w);
      elsif e = 'share' then perform public.coloring_share(w, true);
      else perform public.coloring_start(null, p, 3); end if;
      f := f || ('private.' || e);
    exception when others then if sqlerrm <> 'coloring:not_found' then f := f || ('private.' || e || ':' || sqlerrm); end if; end;
  end loop;
  -- A photo of A's can't be claimed as the source of B's page.
  e := null; begin insert into public.coloring_pages (space_id, created_by, title, preset, geometry, region_count, color_count, thumb, source_media_id)
    values (s, b, 'Theirs', 'simple', geo, 3, 2, thumb, m); exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'page.source'; end if;
  wb := public.coloring_start('peony', null, 5);
  k := k + 1; if wb = w then f := f || text 'own.each'; end if;

  ------------------------------------------------------------------ A shares both
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.coloring_share(w, true); perform public.coloring_share(wp, true);

  reset role;
  -- Two signals: the two shares. Everything before them was private, so silent.
  select count(*) into c from realtime.messages where topic = 'coloring:' || s;
  k := k + 1; if c <> 2 then f := f || ('signals:' || c); end if;
  k := k + 1; if public.realtime_topic_space('coloring:' || s) is distinct from s or public.realtime_topic_space('world:' || s) is distinct from s
                 or public.realtime_topic_space('other:' || s) is not null then f := f || text 'topic'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into c from public.coloring_works; k := k + 1; if c <> 3 then f := f || ('shared.seen:' || c); end if;
  k := k + 1; if not exists (select 1 from public.coloring_pages where id = p) then f := f || text 'page.shared'; end if;
  k := k + 1; if exists (select 1 from public.media_assets where id = m) then f := f || text 'photo.leaked'; end if;
  k := k + 1; if public.can_view_media(m) then f := f || text 'photo.file.leaked'; end if;
  -- Finished together: the photo behind it is for both, its file too. Not after a fresh start.
  perform public.coloring_fill(wp, 1, array[0, 1, 2], null);
  k := k + 1; if not exists (select 1 from public.media_assets where id = m) or not public.can_view_media(m) then f := f || text 'photo.finished'; end if;
  update public.media_assets set visibility = 'shared' where id = m; delete from public.media_assets where id = m;
  k := k + 1; if (select visibility from public.media_assets where id = m) is distinct from 'hidden' then f := f || text 'photo.partner.write'; end if;
  perform public.coloring_reset(wp);
  k := k + 1; if exists (select 1 from public.media_assets where id = m) or public.can_view_media(m) then f := f || text 'photo.reset'; end if;
  perform public.coloring_fill(wp, 2, array[0, 1, 2], null);
  st := public.coloring_fill(w, 1, array[2], null);
  k := k + 1; if st -> 'filled' <> '[0, 1, 2]' then f := f || text 'together'; end if;
  e := null; begin perform public.coloring_share(w, false); exception when others then e := sqlerrm; end;
  k := k + 1; if e is distinct from 'coloring:not_found' then f := f || text 'unshare.other'; end if;
  e := null; begin perform public.coloring_remove(w); exception when others then e := sqlerrm; end;
  k := k + 1; if e is distinct from 'coloring:not_found' then f := f || text 'remove.other'; end if;
  e := null; begin perform public.coloring_share(wb, true); exception when others then e := sqlerrm; end;
  k := k + 1; if e is distinct from 'coloring:exists' then f := f || text 'share.twice'; end if;
  delete from public.coloring_pages where id = p; update public.coloring_pages set title = 'Mine' where id = p;
  k := k + 1; if (select title from public.coloring_pages where id = p) is distinct from 'Us' then f := f || text 'page.partner.write'; end if;
  st := public.coloring_fill(w, 1, array[3, 4], null);
  k := k + 1; if st ->> 'completedAt' is null then f := f || text 'complete'; end if;
  st := public.coloring_fill(w, 1, null, array[1]);
  k := k + 1; if jsonb_array_length(st -> 'filled') <> 5 then f := f || text 'finished.kept'; end if;
  st := public.coloring_reset(w);
  k := k + 1; if st -> 'filled' <> '[]' or (st ->> 'round')::int <> 2 or st ->> 'completedAt' is not null then f := f || text 'reset'; end if;

  ------------------------------------------------------------------ an outsider
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true); set local role authenticated;
  k := k + 1; if exists (select 1 from public.coloring_works) or exists (select 1 from public.coloring_pages) then f := f || text 'outsider.seen'; end if;
  k := k + 1; if exists (select 1 from public.media_assets where id = m) or public.can_view_media(m) then f := f || text 'outsider.photo'; end if;
  e := null; begin perform public.coloring_fill(w, 2, array[1], null); exception when others then e := sqlerrm; end;
  k := k + 1; if e is distinct from 'coloring:not_found' then f := f || text 'outsider.fill'; end if;
  e := null; begin insert into public.coloring_pages (space_id, created_by, title, preset, geometry, region_count, color_count, thumb)
    values (s, o, 'In', 'simple', geo, 3, 2, thumb); exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'outsider.page'; end if;
  reset role; perform set_config('request.jwt.claims', '', true); set local role anon;
  e := null; begin perform 1 from public.coloring_works; exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'anon.read'; end if;
  e := null; begin perform public.coloring_reset(w); exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'anon.call'; end if;

  ------------------------------------------------------------------ taking things back, leaving
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.coloring_share(wp, false);
  -- Finished but no longer shared: the photo is its owner's alone again.
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); set local role authenticated;
  k := k + 1; if exists (select 1 from public.media_assets where id = m) or public.can_view_media(m) then f := f || text 'photo.unshared'; end if;
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  k := k + 1; if not exists (select 1 from public.media_assets where id = m) then f := f || text 'photo.owner'; end if;
  ws := public.coloring_start('owl', null, 9);
  e := null; begin perform public.coloring_remove(wp); exception when others then e := sqlerrm; end;
  k := k + 1; if e is distinct from 'coloring:invalid' then f := f || text 'remove.page'; end if;
  perform public.delete_my_account(false);
  reset role;
  k := k + 1; if exists (select 1 from public.coloring_works where id in (wp, ws)) or exists (select 1 from public.coloring_pages where id = p) then f := f || text 'leave.private'; end if;
  k := k + 1; if not exists (select 1 from public.coloring_works where id = w) then f := f || text 'leave.shared'; end if;

  raise exception 'COLORING n=% failed=%: %', k, coalesce(array_length(f, 1), 0), f;
end $$;
