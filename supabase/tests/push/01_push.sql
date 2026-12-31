-- Notifications, as each member and as an outsider (rolled back: nothing
-- persists, and what pg_net queues in a rolled-back transaction never leaves).
--
--   supabase db query --remote=<ref> -f supabase/tests/push/01_push.sql
--   → ERROR: PUSH n=… failed=0: {}
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); o uuid := gen_random_uuid();
  s uuid; s2 uuid; l uuid; l2 uuid; l3 uuid; n uuid; w uuid; x uuid; act uuid; e text; c int; h int; z int; t timestamptz := now();
  ta text := repeat('a', 64); tb text := repeat('b', 64); tb2 text := repeat('c', 64); tos text := repeat('d', 64);
  noon text; night text; v jsonb; q bigint; r record;
  f text[] := '{}'; k int := 0;
begin
  -- Zones where it is now between 12 and 13, and between 23 and midnight.
  h := extract(hour from now() at time zone 'UTC');
  z := 12 - h; noon := 'Etc/GMT' || case when z > 0 then '-' || z when z < 0 then '+' || -z else '' end;
  z := case when 23 - h > 14 then -1 - h else 23 - h end; night := 'Etc/GMT' || case when z > 0 then '-' || z when z < 0 then '+' || -z else '' end;

  insert into auth.users (id, email, aud, role) values
    (a, 'push-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'push-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (o, 'push-o-' || o || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.couple_spaces (name, created_by) values ('Push test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('Push test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');
  insert into public.profiles (user_id, display_name, preferred_language) values (a, 'Ada', 'en'), (b, 'Bo', 'fr'), (o, 'Oz', 'en')
    on conflict (user_id) do update set display_name = excluded.display_name, preferred_language = excluded.preferred_language;
  insert into public.user_preferences (user_id) values (a), (b), (o) on conflict (user_id) do nothing;
  -- Only this test's people and iPhones. The secret is the real one, or a stand-in.
  delete from public.push_devices; delete from public.notification_outbox;
  if not exists (select 1 from vault.decrypted_secrets where name = 'push_secret') then perform vault.create_secret('test', 'push_secret'); end if;

  k := k + 1; if (select count(*) from cron.job where jobname = 'push' and schedule = '* * * * *') <> 1 then f := f || text 'job'; end if;
  k := k + 1; if (select reminder_time from public.user_preferences where user_id = a) <> '12:00' then f := f || text 'midday'; end if;
  update public.push_settings set on_since = null;

  ------------------------------------------------------------------ registering
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.register_push_device(tb, 'sandbox', noon);
  perform public.register_push_device(tb, 'sandbox', noon);
  k := k + 1; if (select count(*) from public.push_devices) <> 1 then f := f || text 'register.once'; end if;
  foreach e in array array['token', 'environment', 'zone', 'null'] loop
    k := k + 1;
    begin
      perform public.register_push_device(
        case e when 'token' then 'nope' when 'null' then null else tb2 end,
        case e when 'environment' then 'moon' else 'sandbox' end, case e when 'zone' then 'Not/AZone' else 'UTC' end);
      f := f || ('register.' || e);
    exception when check_violation then null; end;
  end loop;
  e := null; begin insert into public.push_devices (user_id, token, environment, timezone) values (b, tb2, 'sandbox', 'UTC'); exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'device.insert'; end if;
  e := null; begin update public.push_devices set user_id = a; exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'device.update'; end if;
  foreach e in array array['select 1 from public.notification_outbox', 'select 1 from public.push_settings', 'update public.push_settings set on_since = now()',
    'select public.push_tick()', 'select public.push_collect(now())', 'select public.push_settle(1, null)', 'select public.push_wants(gen_random_uuid(), ''letters'')',
    'select public.push_reaches(gen_random_uuid(), now())', 'select 1 from cron.job', 'select 1 from vault.decrypted_secrets'] loop
    k := k + 1; begin execute e; f := f || ('open:' || e); exception when insufficient_privilege then null; end;
  end loop;

  -- A sees nothing of B's iPhone, and can't remove it.
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  k := k + 1; if exists (select 1 from public.push_devices) then f := f || text 'device.partner.seen'; end if;
  perform public.unregister_push_device(tb); delete from public.push_devices where token = tb;
  perform public.register_push_device(ta, 'sandbox', noon);
  reset role; perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.unregister_push_device(tb); perform public.register_push_device(tos, 'production', noon);
  reset role;
  k := k + 1; if (select count(*) from public.push_devices) <> 3 then f := f || text 'device.removed.by.other'; end if;
  perform set_config('request.jwt.claims', '', true); set local role anon;
  e := null; begin perform public.register_push_device(tb2, 'sandbox', 'UTC'); exception when others then e := sqlstate; end;
  k := k + 1; if e is distinct from '42501' then f := f || text 'anon.register'; end if;
  reset role;
  update public.push_devices set created_at = t - interval '2 hours';

  ------------------------------------------------------------------ switched off, then what is old
  insert into public.letters (space_id, author_id, recipient_id, letter_type, category, status, publish_at)
    select s, a, b, 'personalized', null, 'published', t - interval '90 minutes' returning id into l;
  k := k + 1; if public.push_tick() <> 0 or exists (select 1 from public.notification_outbox) then f := f || text 'off'; end if;
  update public.push_settings set on_since = t - interval '1 hour';
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'before.switch'; end if;

  ------------------------------------------------------------------ news, once, to the partner only
  insert into public.letters (space_id, author_id, recipient_id, letter_type, status, publish_at) values (s, a, b, 'personalized', 'published', t) returning id into l;
  insert into public.letters (space_id, author_id, recipient_id, letter_type, status, publish_at) values (s, a, b, 'personalized', 'scheduled', t + interval '1 day') returning id into l2;
  insert into public.letters (space_id, author_id, recipient_id, letter_type, status, publish_at) values (s, a, b, 'personalized', 'draft', t) returning id into l3;
  insert into public.jar_notes (space_id, author_id, recipient_id, title, body, paper, source_locale, created_at)
    select s, a, b, 'T', 'B', 'cream', 'en', t - make_interval(secs => i) from generate_series(1, 3) i;
  insert into public.mood_checkins (space_id, user_id, mood, visibility) select s, a, 'happy', y from unnest(array['private', 'shared']) y;
  insert into public.events (space_id, event_type, title, start_at, timezone, status, publish_at, created_by, show_countdown)
    select s, 'custom', 'E', t + interval '9 days', 'UTC', 'published', t, a, y from unnest(array[true, false]) y;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  w := public.coloring_start('peony', null, 5); perform public.coloring_share(w, true);
  perform public.daily_connection();
  reset role;
  insert into public.connection_responses (space_id, day, user_id, done_at) values (s, public.space_today(s), a, t);
  -- The outsider's own space says nothing to these two.
  insert into public.mood_checkins (space_id, user_id, mood) values (s2, o, 'calm');

  c := public.push_tick();
  k := k + 1; if c <> 6 then f := f || ('news:' || c || ':' || (select string_agg(event || '=' || status, ',') from public.notification_outbox)); end if;
  k := k + 1; if exists (select 1 from public.notification_outbox where recipient_id <> b) then f := f || text 'news.actor'; end if;
  k := k + 1; if (select count(*) from public.notification_outbox where event = 'note' and status = 'dropped') <> 2 then f := f || text 'notes.merge'; end if;
  k := k + 1; if exists (select 1 from public.notification_outbox where subject_id in (l2, l3)) then f := f || text 'letter.early'; end if;
  -- Later checks count on these being right: stop here if they aren't.
  if f <> '{}' then raise exception 'PUSH n=% failed=%: %', k, array_length(f, 1), f; end if;
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'twice'; end if;
  select convert_from(body, 'UTF8')::jsonb -> 'messages', id into v, q from net.http_request_queue order by id desc limit 1;
  k := k + 1; if exists (select 1 from jsonb_array_elements(v) m where m ->> 'token' <> tb or m ->> 'name' <> 'Ada' or m ->> 'locale' <> 'fr' or (m ->> 'quiet')::boolean) then f := f || text 'message'; end if;
  k := k + 1; if not exists (select 1 from jsonb_array_elements(v) m where m ->> 'event' = 'letter' and m ->> 'path' = '/letters/' || l) then f := f || text 'path'; end if;
  k := k + 1; if exists (select 1 from jsonb_array_elements(v) m, jsonb_object_keys(m) y where y not in ('id', 'device', 'token', 'environment', 'locale', 'event', 'parts', 'name', 'path', 'quiet')) then f := f || text 'message.extra'; end if;

  ------------------------------------------------------------------ what Apple answers
  perform public.push_settle(q, jsonb_build_object('results', (select jsonb_agg(jsonb_build_object('id', m ->> 'id', 'device', m ->> 'device', 'ok', m ->> 'event' <> 'mood', 'status', 200, 'reason', null)) from jsonb_array_elements(v) m))::text);
  k := k + 1; if (select count(*) from public.notification_outbox where status = 'sent') <> 5 then f := f || text 'settle.sent'; end if;
  k := k + 1; if (select status from public.notification_outbox where event = 'mood') <> 'waiting' then f := f || text 'settle.retry'; end if;
  k := k + 1; if public.push_tick() <> 1 then f := f || text 'retry.sends'; end if;
  perform public.push_settle((select request_id from public.notification_outbox where event = 'mood'), 'not json');
  perform public.push_tick();
  perform public.push_settle((select request_id from public.notification_outbox where event = 'mood'), null);
  k := k + 1; if (select status || attempts from public.notification_outbox where event = 'mood') <> 'failed3' then f := f || text 'retry.stops'; end if;

  ------------------------------------------------------------------ within ten minutes: each coloring, but no more notes
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  x := public.coloring_start('owl', null, 5); perform public.coloring_share(x, true);
  reset role;
  insert into public.jar_notes (space_id, author_id, recipient_id, title, body, paper, source_locale) values (s, a, b, 'T', 'B', 'cream', 'en');
  c := public.push_tick();
  k := k + 1; if c <> 1 or (select status from public.notification_outbox where subject_id = x) <> 'sending' then f := f || text 'coloring.each'; end if;
  k := k + 1; if (select count(*) from public.notification_outbox where event = 'note' and status = 'dropped') <> 3 then f := f || text 'notes.still.merge'; end if;
  -- Two shared before the same turn are one.
  set local role authenticated;
  perform public.coloring_share(public.coloring_start('test-1', null, 5), true); perform public.coloring_share(public.coloring_start('test-2', null, 5), true);
  reset role;
  c := public.push_tick();
  k := k + 1; if c <> 1 or (select count(*) from public.notification_outbox where event = 'coloring' and status = 'dropped') <> 1 then f := f || text 'coloring.together'; end if;

  ------------------------------------------------------------------ what no longer applies
  delete from public.notification_outbox;
  update public.push_settings set on_since = t;  -- the earlier news is the same moment, so clear it
  delete from public.jar_notes where space_id = s; delete from public.mood_checkins where space_id = s; delete from public.events where space_id = s;
  delete from public.connection_responses where space_id = s; delete from public.letters where space_id = s;
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'cleared'; end if;
  -- Read already; and a choice turned off.
  insert into public.letters (space_id, author_id, recipient_id, letter_type, status, publish_at) values (s, a, b, 'personalized', 'published', t) returning id into l;
  insert into public.letter_reads (letter_id, user_id) values (l, b);
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'read.already'; end if;
  update public.user_preferences set notification_preferences = '{"notes": false}' where user_id = b;
  insert into public.jar_notes (space_id, author_id, recipient_id, title, body, paper, source_locale) select s, a, b, 'T', 'B', 'cream', 'en';
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'turned.off'; end if;
  update public.user_preferences set notification_preferences = '{}' where user_id = b;
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'turned.on.late'; end if;
  -- A sealed letter: when it arrives, and when it can be opened.
  insert into public.letters (space_id, author_id, recipient_id, letter_type, status, publish_at, unlock_at) values (s, a, b, 'scheduled', 'published', t, t + interval '1 day') returning id into l;
  k := k + 1; if public.push_tick() <> 1 then f := f || text 'sealed.arrives'; end if;
  update public.push_settings set on_since = t - interval '3 hours';
  update public.letters set publish_at = t - interval '30 hours', unlock_at = t where id = l;
  perform public.push_tick();
  k := k + 1; if not exists (select 1 from public.notification_outbox where event = 'letter_unlocked' and subject_id = l and status = 'sending') then f := f || text 'sealed.opens'; end if;
  -- An iPhone registered after the news isn't sent it.
  update public.push_devices set created_at = t + interval '1 minute' where user_id = b;
  insert into public.mood_checkins (space_id, user_id, mood) values (s, a, 'calm');
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'new.iphone'; end if;
  delete from public.mood_checkins where space_id = s;

  ------------------------------------------------------------------ one reminder, at their midday
  update public.push_devices set created_at = t - interval '2 hours';
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'reminder.default.off'; end if;
  insert into public.trees (space_id, seed, planted_by, planted_day, clock_day) values (s, 1, a, public.space_today(s), public.space_today(s));
  update public.user_preferences set notification_preferences = '{"reminder_mood": true, "reminder_connection": true, "reminder_tree": true}' where user_id in (a, b);
  -- A has shared a mood today: that part is left out for them.
  update public.user_preferences set notification_preferences = notification_preferences || '{"moods": false}' where user_id = b;
  insert into public.mood_checkins (space_id, user_id, mood) values (s, a, 'calm');
  k := k + 1; if public.push_tick() <> 2 then f := f || ('reminder:' || (select string_agg(event || '=' || status || parts::text, ',') from public.notification_outbox where happened_at > t - interval '1 hour')); end if;
  k := k + 1; if (select parts from public.notification_outbox where event = 'reminder' and recipient_id = b) <> array['mood', 'connection', 'tree'] then f := f || text 'reminder.parts'; end if;
  k := k + 1; if (select parts from public.notification_outbox where event = 'reminder' and recipient_id = a) <> array['connection', 'tree'] then f := f || text 'reminder.done'; end if;
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'reminder.once'; end if;
  delete from public.notification_outbox where event = 'reminder';
  update public.push_devices set timezone = night;
  k := k + 1; if public.push_tick() <> 0 then f := f || text 'reminder.hour'; end if;
  update public.user_preferences set reminder_time = '23:00' where user_id = b;
  k := k + 1; if public.push_tick() <> 1 then f := f || text 'reminder.chosen'; end if;
  select convert_from(body, 'UTF8')::jsonb -> 'messages' into v from net.http_request_queue order by id desc limit 1;
  k := k + 1; if not (v -> 0 ->> 'quiet')::boolean then f := f || text 'quiet.night'; end if;

  ------------------------------------------------------------------ iPhones that change hands, go, or are gone
  select o2.request_id, o2.id, d.id as device into r from public.notification_outbox o2 join public.push_devices d on d.user_id = o2.recipient_id where o2.event = 'reminder';
  update public.push_devices set last_seen_at = t + interval '1 minute' where id = r.device;
  e := jsonb_build_object('results', jsonb_build_array(jsonb_build_object('id', r.id, 'device', r.device, 'ok', false, 'status', 410, 'reason', 'Unregistered')))::text;
  perform public.push_settle(r.request_id, e);
  k := k + 1; if not exists (select 1 from public.push_devices where id = r.device) then f := f || text 'gone.but.back'; end if;
  update public.push_devices set last_seen_at = t - interval '1 minute' where id = r.device;
  update public.notification_outbox set status = 'sending' where id = r.id;
  perform public.push_settle(r.request_id, e);
  k := k + 1; if exists (select 1 from public.push_devices where id = r.device) then f := f || text 'gone'; end if;
  -- A signs in on what was the outsider's iPhone: it is A's alone, from now on.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.register_push_device(tos, 'sandbox', 'Europe/Paris');
  k := k + 1; if (select count(*) from public.push_devices) <> 2 then f := f || text 'hands'; end if;
  reset role;
  k := k + 1; if (select created_at from public.push_devices where token = tos) <> t then f := f || text 'hands.afresh'; end if;
  set local role authenticated;
  for z in 1..7 loop perform public.register_push_device(lpad(to_hex(z), 64, '0'), 'sandbox', 'UTC'); end loop;
  k := k + 1; if (select count(*) from public.push_devices) <> 5 then f := f || text 'five'; end if;
  perform public.unregister_push_device((select token from public.push_devices limit 1));
  k := k + 1; if (select count(*) from public.push_devices) <> 4 then f := f || text 'unregister'; end if;

  ------------------------------------------------------------------ leaving
  perform public.delete_my_account(false);
  reset role;
  k := k + 1; if exists (select 1 from public.push_devices where user_id = a) or exists (select 1 from public.notification_outbox where recipient_id = a) then f := f || text 'leave'; end if;
  k := k + 1; if not exists (select 1 from public.couple_spaces where id = s) then f := f || text 'leave.space'; end if;

  raise exception 'PUSH n=% failed=%: %', k, coalesce(array_length(f, 1), 0), f;
end $$;
