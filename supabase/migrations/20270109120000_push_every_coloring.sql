-- Every coloring shared gets its own notification, also within ten minutes of
-- another. Notes, moods and countdowns keep that rule: theirs open a list.
-- Only push_tick() changes, in one condition; its grants stay as they are.
create or replace function public.push_tick()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_on       timestamptz;
  v_secret   text;
  v_ids      uuid[];
  v_messages jsonb;
  v_request  bigint;
  r          record;
begin
  -- Two turns never overlap.
  if not pg_try_advisory_xact_lock(hashtext('push_tick')) then return 0; end if;

  -- What Apple said about the last ones; or silence, after three minutes.
  for r in
    select o.request_id, max(h.content) as content
    from public.notification_outbox o
    left join net._http_response h on h.id = o.request_id
    where o.status = 'sending'
    group by o.request_id
    having bool_or(h.id is not null) or min(o.tried_at) < now() - interval '3 minutes'
  loop
    perform public.push_settle(r.request_id, r.content);
  end loop;

  if extract(minute from now()) = 0 then
    delete from public.notification_outbox where created_at < now() - interval '30 days';
    delete from cron.job_run_details where end_time < now() - interval '2 days';
  end if;

  select s.on_since into v_on from public.push_settings s;
  if v_on is null or not exists (select 1 from public.push_devices) then return 0; end if;
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'push_secret';
  if v_secret is null then return 0; end if;

  perform public.push_collect(greatest(v_on, now() - interval '24 hours'));

  update public.notification_outbox o set status = 'dropped' where o.status = 'waiting' and not public.push_applies(o);

  -- Five notes in a row are one piece of news: the first tells of them all.
  -- A coloring opens its own page, so one already told of doesn't speak for the next;
  -- only those shared within the same minute do.
  update public.notification_outbox o set status = 'dropped'
  where o.status = 'waiting' and o.event in ('note', 'mood', 'countdown', 'coloring')
    and exists (
      select 1 from public.notification_outbox p
      where p.recipient_id = o.recipient_id and p.event = o.event and p.id <> o.id
        and ((o.event <> 'coloring' and p.status in ('sending', 'sent') and p.tried_at > now() - interval '10 minutes')
          or (p.status = 'waiting' and (p.happened_at, p.id) < (o.happened_at, o.id))));

  select array_agg(w.id) into v_ids
  from (select o.id from public.notification_outbox o where o.status = 'waiting' order by o.created_at, o.id limit 20) w;
  if v_ids is null then return 0; end if;

  select jsonb_agg(jsonb_build_object(
    'id', o.id,
    'device', d.id,
    'token', d.token,
    'environment', d.environment,
    'locale', case when f.preferred_language = 'fr' then 'fr' else 'en' end,
    'event', o.event,
    'parts', o.parts,
    'name', (
      select g.display_name from public.space_memberships m join public.profiles g on g.user_id = m.user_id
      where m.space_id = o.space_id and m.user_id <> o.recipient_id limit 1),
    'path', case o.event
      when 'letter' then '/letters/' || o.subject_id
      when 'letter_unlocked' then '/letters/' || o.subject_id
      when 'note' then '/letters/notes'
      when 'mood' then '/together/check-ins'
      when 'connection' then '/together/connection'
      when 'coloring' then '/coloring/' || o.subject_id
      else ''
    end,
    -- At night it arrives without a sound.
    'quiet', extract(hour from now() at time zone d.timezone) >= 22 or extract(hour from now() at time zone d.timezone) < 8))
  into v_messages
  from public.notification_outbox o
  join public.push_devices d on d.user_id = o.recipient_id
  left join public.profiles f on f.user_id = o.recipient_id
  where o.id = any (v_ids);

  v_request := net.http_post(
    url := 'https://trndmtzrrvohnolvzoos.supabase.co/functions/v1/push',
    body := jsonb_build_object('messages', v_messages),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 20000);

  update public.notification_outbox o
  set status = 'sending', attempts = o.attempts + 1, request_id = v_request, tried_at = now()
  where o.id = any (v_ids);
  return jsonb_array_length(v_messages);
end;
$$;
