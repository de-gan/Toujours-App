-- Widgets: keys, and what a key shows, as each member, as a stranger and with
-- wrong keys (rolled back: nothing persists).
--
--   supabase db query --remote=<ref> -f supabase/tests/widgets/01_widgets.sql
--   → ERROR: WIDGETS n=… failed=0: {}
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); o uuid := gen_random_uuid(); s uuid; s2 uuid;
  ka jsonb; kb jsonb; ko jsonb; v jsonb; w jsonb; e text; x uuid; t timestamptz := now(); f text[] := '{}'; k int := 0; c text;
begin
  insert into auth.users (id, email, aud, role) values
    (a, 'wid-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'wid-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'wid-o-' || o || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by) values ('Widget test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('Widget test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');
  insert into public.profiles (user_id, display_name, preferred_language) values (a, 'Ada', 'en'), (b, 'Bo', 'fr'), (o, 'Oz', 'en')
    on conflict (user_id) do update set display_name = excluded.display_name, preferred_language = excluded.preferred_language;

  ------------------------------------------------------------------ keys
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  foreach e in array array['select public.create_widget_key()', 'select public.cancel_widget_key(gen_random_uuid())',
    'select public.widget_countdown(gen_random_uuid())', 'select 1 from public.widget_keys'] loop
    k := k + 1; begin execute e; f := f || ('anon:' || e); exception when insufficient_privilege then null; end;
  end loop;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  ka := public.create_widget_key();
  foreach e in array array['select 1 from public.widget_keys', 'delete from public.widget_keys', 'select public.widget_countdown(gen_random_uuid())',
    'select public.widget_state(repeat(''a'', 64))'] loop
    k := k + 1; begin execute e; f := f || ('member:' || e); exception when insufficient_privilege then null; end;
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); kb := public.create_widget_key();
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true); ko := public.create_widget_key();
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  k := k + 1; begin perform public.create_widget_key(); f := f || text 'nobody'; exception when insufficient_privilege then null; end;
  reset role;
  k := k + 1; if ka ->> 'key' !~ '^[0-9a-f]{64}$' or ka ->> 'key' = kb ->> 'key' then f := f || text 'key'; end if;
  k := k + 1; if exists (select 1 from public.widget_keys q where to_jsonb(q)::text like '%' || (ka ->> 'key') || '%') then f := f || text 'key.stored'; end if;

  ------------------------------------------------------------------ nothing yet
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  v := public.widget_state(ka ->> 'key');
  c := current_setting('request.jwt.claims', true);
  reset role;
  k := k + 1; if v ->> 'partner' <> 'Bo' or v ->> 'locale' <> 'en' or v -> 'mood' <> 'null' or v -> 'countdown' <> 'null' or v -> 'distance' <> 'null' then f := f || text 'empty'; end if;
  k := k + 1; if c::jsonb <> '{"role":"anon"}' then f := f || text 'identity.kept'; end if;

  ------------------------------------------------------------------ with news
  insert into public.mood_checkins (space_id, user_id, mood, note, visibility, created_at) values
    (s, b, 'calm', 'SECRETNOTE', 'shared', t - interval '2 hours'), (s, b, 'sad', 'SECRETNOTE', 'private', t), (s, a, 'happy', 'SECRETNOTE', 'shared', t),
    (s2, o, 'lonely', 'SECRETNOTE', 'shared', t);
  insert into public.member_locations (space_id, user_id, location_label, latitude, longitude, timezone, share_distance) values
    (s, a, 'Lyon, France', 45.77, 4.83, 'Europe/Paris', true), (s, b, 'Paris, France', 48.86, 2.35, 'Europe/Paris', true);
  insert into public.affirmations (space_id, created_by, status, publish_at) values (s, a, 'published', t - interval '1 day') returning id into x;
  insert into public.affirmation_translations (affirmation_id, locale, content) values (x, 'en', 'Words'), (x, 'fr', 'Mots');
  insert into public.events (space_id, event_type, title, description, start_at, timezone, status, publish_at, created_by, show_countdown) values
    (s, 'custom', 'Soonest', 'SECRETNOTE', t + interval '2 days', 'UTC', 'published', t, a, true),
    (s, 'custom', 'Hidden', null, t + interval '1 day', 'UTC', 'published', t, a, false),
    (s, 'custom', 'Draft', null, t + interval '1 day', 'UTC', 'draft', t, a, true),
    (s, 'custom', 'Over', null, t - interval '3 days', 'UTC', 'published', t - interval '9 days', a, true),
    (s2, 'custom', 'Theirs', null, t + interval '1 hour', 'UTC', 'published', t, o, true);
  set local role anon;
  v := public.widget_state(ka ->> 'key'); w := public.widget_state(kb ->> 'key');
  reset role;
  k := k + 1; if v -> 'mood' ->> 'mood' <> 'calm' or w -> 'mood' ->> 'mood' <> 'happy' then f := f || text 'mood'; end if;
  k := k + 1; if v -> 'countdown' ->> 'title' is distinct from 'Soonest' then f := f || ('countdown:' || coalesce(v -> 'countdown' ->> 'title', 'none')); end if;
  k := k + 1; if (v -> 'distance' ->> 'km')::int not between 380 and 400 or v -> 'distance' ->> 'mine' <> 'Lyon, France' or w -> 'distance' ->> 'theirs' <> 'Lyon, France' then f := f || text 'distance'; end if;
  k := k + 1; if v -> 'affirmation' ->> 'text' is distinct from 'Words' or w -> 'affirmation' ->> 'text' is distinct from 'Mots' or (v -> 'affirmation' ->> 'until')::timestamptz <= t then f := f || ('words:' || coalesce(v ->> 'affirmation', 'none')); end if;
  k := k + 1; if (v || w)::text ~ 'SECRETNOTE|45\.77|48\.86|example\.invalid' or v::text like '%' || a || '%' or v::text like '%' || s || '%' then f := f || text 'leak'; end if;
  k := k + 1; if exists (select 1 from jsonb_object_keys(v) y where y not in ('version', 'locale', 'partner', 'mood', 'countdown', 'distance', 'affirmation'))
    or exists (select 1 from jsonb_object_keys(v -> 'mood') y where y not in ('mood', 'at')) or exists (select 1 from jsonb_object_keys(v -> 'distance') y where y not in ('km', 'unit', 'mine', 'theirs')) then f := f || text 'extra'; end if;
  -- "Reveal another" changes the words for both, and for the widgets.
  insert into public.affirmations (space_id, created_by, status, publish_at) values (s, a, 'published', t - interval '1 day') returning id into x;
  insert into public.affirmation_translations (affirmation_id, locale, content) values (x, 'en', 'Other words');
  update public.affirmation_days set current_id = x where space_id = s;
  set local role anon; v := public.widget_state(ka ->> 'key'); w := public.widget_state(kb ->> 'key'); reset role;
  k := k + 1; if v -> 'affirmation' ->> 'text' <> 'Other words' or w -> 'affirmation' ->> 'text' <> 'Other words' then f := f || text 'another'; end if;
  -- A stranger's key shows the stranger's own space.
  set local role anon; w := public.widget_state(ko ->> 'key'); reset role;
  k := k + 1; if w -> 'countdown' ->> 'title' <> 'Theirs' or w -> 'mood' <> 'null' or w -> 'distance' <> 'null' or w ->> 'partner' is not null then f := f || text 'stranger'; end if;
  -- The distance only while both share.
  update public.member_locations set share_distance = false where user_id = b;
  set local role anon; v := public.widget_state(ka ->> 'key'); reset role;
  k := k + 1; if v -> 'distance' <> 'null' then f := f || text 'not.shared'; end if;

  ------------------------------------------------------------------ which countdown, as Home chooses it
  insert into public.events (space_id, event_type, title, start_at, timezone, status, publish_at, created_by, show_countdown) values (s, 'reunion', 'Reunion', t + interval '30 days', 'UTC', 'published', t, a, true);
  k := k + 1; if public.widget_countdown(s) ->> 'title' <> 'Reunion' then f := f || text 'reunion'; end if;
  insert into public.events (space_id, event_type, title, start_at, timezone, status, publish_at, created_by, show_countdown, is_main) values (s, 'custom', 'Main', t + interval '60 days', 'UTC', 'published', t, a, true, true) returning id into x;
  k := k + 1; if public.widget_countdown(s) ->> 'title' <> 'Main' then f := f || text 'main'; end if;
  update public.events set start_at = t - interval '400 days', repeats_yearly = true where id = x;
  k := k + 1; if (public.widget_countdown(s) ->> 'start_at')::timestamptz not between t + interval '320 days' and t + interval '340 days' then f := f || ('yearly:' || (public.widget_countdown(s) ->> 'start_at')); end if;
  update public.events set start_at = t - interval '2 days', end_at = t + interval '2 days', repeats_yearly = false where id = x;
  k := k + 1; if public.widget_countdown(s) ->> 'title' <> 'Main' then f := f || text 'ongoing'; end if;
  update public.events set end_at = t - interval '1 day' where id = x;
  k := k + 1; if public.widget_countdown(s) ->> 'title' <> 'Reunion' then f := f || text 'past'; end if;

  ------------------------------------------------------------------ wrong, cancelled, forgotten
  set local role anon;
  foreach e in array array[null, '', 'x', repeat('0', 64), upper(ka ->> 'key'), ka ->> 'id', (ka ->> 'key') || ' '] loop
    k := k + 1; if public.widget_state(e) is not null then f := f || ('wrong:' || coalesce(e, 'null')); end if;
  end loop;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.cancel_widget_key((ka ->> 'id')::uuid);
  reset role;
  k := k + 1; if public.widget_state(ka ->> 'key') is null then f := f || text 'cancel.partner'; end if;
  update public.widget_keys set last_used_at = t - interval '2 days' where id = (ka ->> 'id')::uuid; perform public.widget_state(ka ->> 'key');
  k := k + 1; if (select last_used_at from public.widget_keys where id = (ka ->> 'id')::uuid) <> t then f := f || text 'used'; end if;
  update public.widget_keys set last_used_at = t - interval '91 days' where id = (ka ->> 'id')::uuid;
  k := k + 1; if public.widget_state(ka ->> 'key') is not null then f := f || text 'forgotten'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  for i in 1..6 loop ka := public.create_widget_key(); end loop;
  reset role;
  k := k + 1; if (select count(*) from public.widget_keys where user_id = a) <> 5 or public.widget_state(ka ->> 'key') is null then f := f || text 'five'; end if;
  set local role authenticated; perform public.cancel_widget_key((ka ->> 'id')::uuid); reset role;
  k := k + 1; if public.widget_state(ka ->> 'key') is not null then f := f || text 'cancelled'; end if;

  ------------------------------------------------------------------ leaving
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.delete_my_account(false);
  reset role;
  k := k + 1; if exists (select 1 from public.widget_keys where user_id = b) or public.widget_state(kb ->> 'key') is not null then f := f || text 'leave'; end if;

  raise exception 'WIDGETS n=% failed=%: %', k, coalesce(array_length(f, 1), 0), f;
end $$;
