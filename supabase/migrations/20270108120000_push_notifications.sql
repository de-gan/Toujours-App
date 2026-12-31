-- Notifications to iPhones (docs/mobile/native-plan.md §13.0).
--
--   1. push_settings: the switch. Off until on_since is set, by an administrator.
--   2. push_devices: each person's iPhones. Written by register_push_device() and
--      unregister_push_device(); a person sees and removes only their own.
--   3. notification_outbox: what to tell whom. Kinds and ids, never content.
--      Closed to the app.
--   4. user_preferences.reminder_time: midday unless they choose otherwise.
--   5. push_tick(): once a minute, finds what is new, drops what no longer
--      applies, and hands the rest to the "push" Edge Function through pg_net.
--      push_settle() takes in what Apple answered on the next turn.
--   6. A trigger for shared colourings, which don't record when they were shared.
--      Nothing else is attached to anyone's content: the news is found by reading.
--   7. delete_my_account() also erases the person's iPhones and notifications.
--   8. The job: the approved exception to "no jobs" (N-6). No service role anywhere.
--
-- Only adds: no existing row is changed. The dispatch secret is put in Vault by
-- hand as "push_secret", never here. Without it, or switched off, nothing is sent.

set local lock_timeout = '5s';

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- 1. The switch --------------------------------------------------------------------

create table public.push_settings (
  only_row boolean primary key default true check (only_row),
  -- News from before this moment is never sent.
  on_since timestamptz
);
insert into public.push_settings default values;
alter table public.push_settings enable row level security;
revoke all on public.push_settings from public, anon, authenticated, service_role;

-- 2. iPhones -----------------------------------------------------------------------

create table public.push_devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  token        text not null unique check (token ~ '^[0-9a-f]{64,200}$'),
  environment  text not null check (environment in ('sandbox', 'production')),
  -- The iPhone's own zone: when midday and night are for this person.
  timezone     text not null check (length(timezone) <= 64),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_devices_user_idx on public.push_devices (user_id);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public, anon, authenticated, service_role;
grant select, delete on public.push_devices to authenticated;
create policy "People see their own iPhones" on public.push_devices
  for select to authenticated using (user_id = (select auth.uid()));
create policy "People remove their own iPhones" on public.push_devices
  for delete to authenticated using (user_id = (select auth.uid()));

-- 3. What to tell whom -------------------------------------------------------------

create table public.notification_outbox (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  space_id     uuid not null references public.couple_spaces (id) on delete cascade,
  event        text not null check (event in
    ('letter', 'letter_unlocked', 'note', 'mood', 'connection', 'countdown', 'coloring', 'reminder')),
  -- The letter, note, mood, event or colouring it is about.
  subject_id   uuid,
  -- A reminder's: what is still waiting today.
  parts        text[] not null default '{}' check (parts <@ array['mood', 'connection', 'tree']),
  -- Nothing is told twice.
  dedupe_key   text not null unique,
  happened_at  timestamptz not null,
  created_at   timestamptz not null default now(),
  status       text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'dropped', 'failed')),
  attempts     smallint not null default 0,
  request_id   bigint,
  tried_at     timestamptz,
  last_error   text check (length(last_error) <= 80)
);
create index notification_outbox_open_idx on public.notification_outbox (created_at) where status in ('waiting', 'sending');
create index notification_outbox_recipient_idx on public.notification_outbox (recipient_id, event, tried_at);
create index notification_outbox_space_idx on public.notification_outbox (space_id);
alter table public.notification_outbox enable row level security;
revoke all on public.notification_outbox from public, anon, authenticated, service_role;

-- 4. The time of the daily reminder ------------------------------------------------

alter table public.user_preferences add column reminder_time time not null default '12:00';

-- 5. Registering, finding, sending -------------------------------------------------

create function public.register_push_device(p_token text, p_environment text, p_timezone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or public.my_space_id() is null then
    raise exception 'push:not_member' using errcode = 'insufficient_privilege';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64,200}$' or p_environment is null or p_environment not in ('sandbox', 'production')
     or p_timezone is null or p_timezone !~ '^[A-Za-z0-9_+/-]{1,64}$' then
    raise exception 'push:invalid' using errcode = 'check_violation';
  end if;
  begin
    perform now() at time zone p_timezone;
  exception when invalid_parameter_value then
    raise exception 'push:invalid' using errcode = 'check_violation';
  end;

  -- An iPhone belongs to whoever signed in on it last. For someone new it starts
  -- afresh, so they aren't sent what happened before.
  insert into public.push_devices as d (user_id, token, environment, timezone)
  values (v_uid, p_token, p_environment, p_timezone)
  on conflict (token) do update
    set user_id      = excluded.user_id,
        environment  = excluded.environment,
        timezone     = excluded.timezone,
        created_at   = case when d.user_id = excluded.user_id then d.created_at else now() end,
        last_seen_at = now();

  -- Old iPhones that never said goodbye.
  delete from public.push_devices d
  where d.user_id = v_uid
    and d.id not in (select k.id from public.push_devices k where k.user_id = v_uid order by k.last_seen_at desc, k.id limit 5);
end;
$$;

create function public.unregister_push_device(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_devices d where d.token = p_token and d.user_id = (select auth.uid());
$$;

-- Had this person an iPhone registered by then? News from before isn't for it.
create function public.push_reaches(p_user uuid, p_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.push_devices d where d.user_id = p_user and d.created_at <= p_at);
$$;

-- The choice behind an event. News is on unless turned off; reminders the opposite.
create function public.push_wants(p_user uuid, p_key text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select (u.notification_preferences ->> p_key)::boolean from public.user_preferences u where u.user_id = p_user),
    p_key not like 'reminder\_%');
$$;

-- Puts what is new since p_from in the outbox. Reading only: no trigger on anyone's words.
create function public.push_collect(p_from timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.notification_outbox (recipient_id, space_id, event, subject_id, dedupe_key, happened_at)
  select l.recipient_id, l.space_id, 'letter', l.id, 'letter:' || l.id, l.publish_at
  from public.letters l
  where l.status in ('scheduled', 'published') and l.publish_at <= now() and l.publish_at >= p_from
    and public.push_reaches(l.recipient_id, l.publish_at)
  union all
  select l.recipient_id, l.space_id, 'letter_unlocked', l.id, 'letter_unlocked:' || l.id, l.unlock_at
  from public.letters l
  where l.status in ('scheduled', 'published') and l.unlock_at > l.publish_at and l.unlock_at <= now() and l.unlock_at >= p_from
    and public.push_reaches(l.recipient_id, l.unlock_at)
  union all
  select n.recipient_id, n.space_id, 'note', n.id, 'note:' || n.id, n.created_at
  from public.jar_notes n
  where n.created_at >= p_from and public.push_reaches(n.recipient_id, n.created_at)
  union all
  select p.user_id, c.space_id, 'mood', c.id, 'mood:' || c.id, c.created_at
  from public.mood_checkins c
  join public.space_memberships p on p.space_id = c.space_id and p.user_id <> c.user_id
  where c.created_at >= p_from and c.visibility = 'shared' and public.push_reaches(p.user_id, c.created_at)
  union all
  -- Today's question only, not one answered late.
  select p.user_id, r.space_id, 'connection', null, 'connection:' || r.space_id || ':' || r.day || ':' || p.user_id, r.created_at
  from public.connection_responses r
  join public.space_memberships p on p.space_id = r.space_id and p.user_id <> r.user_id
  where r.created_at >= p_from and r.day = public.space_today(r.space_id) and public.push_reaches(p.user_id, r.created_at)
  union all
  select p.user_id, e.space_id, 'countdown', e.id, 'countdown:' || e.id, e.created_at
  from public.events e
  join public.space_memberships p on p.space_id = e.space_id and p.user_id <> e.created_by
  where e.created_at >= p_from and e.show_countdown and e.status in ('scheduled', 'published') and e.publish_at <= now()
    and public.push_reaches(p.user_id, e.created_at)
  on conflict (dedupe_key) do nothing;

  -- One reminder a day at most, for whatever they asked about that is still waiting.
  -- Within the hour after their time, where their iPhone last was.
  insert into public.notification_outbox (recipient_id, space_id, event, parts, dedupe_key, happened_at)
  select w.user_id, w.space_id, 'reminder', w.parts, 'reminder:' || w.user_id || ':' || w.today, w.due
  from (
    select z.user_id, z.space_id, z.today, z.due,
      array_remove(array[
        case when public.push_wants(z.user_id, 'reminder_mood') and not exists (
          select 1 from public.mood_checkins c
          where c.user_id = z.user_id and (c.created_at at time zone z.timezone)::date = z.today) then 'mood' end,
        case when public.push_wants(z.user_id, 'reminder_connection') and not exists (
          select 1 from public.connection_responses r
          where r.space_id = z.space_id and r.user_id = z.user_id and r.day = public.space_today(z.space_id)) then 'connection' end,
        case when public.push_wants(z.user_id, 'reminder_tree')
          and exists (select 1 from public.trees t where t.space_id = z.space_id)
          and not exists (
            select 1 from public.tree_waterings t
            where t.space_id = z.space_id and t.day = public.tree_today(z.space_id)) then 'tree' end
      ], null) as parts
    from (
      select m.user_id, m.space_id, d.timezone, (now() at time zone d.timezone)::date as today,
        ((now() at time zone d.timezone)::date + u.reminder_time) at time zone d.timezone as due
      from public.space_memberships m
      join public.user_preferences u on u.user_id = m.user_id
      join lateral (
        select x.timezone from public.push_devices x where x.user_id = m.user_id order by x.last_seen_at desc, x.id limit 1
      ) d on true
    ) z
    where z.due <= now() and z.due > now() - interval '1 hour' and z.due >= p_from and public.push_reaches(z.user_id, z.due)
  ) w
  where w.parts <> '{}'
  on conflict (dedupe_key) do nothing;
end;
$$;

-- Does it still apply? Not once it is opened, taken back, turned off, or a day old.
create function public.push_applies(o public.notification_outbox)
returns boolean
language sql
stable
set search_path = ''
as $$
  select o.happened_at > now() - interval '24 hours'
    and exists (select 1 from public.space_memberships m where m.space_id = o.space_id and m.user_id = o.recipient_id)
    and exists (select 1 from public.push_devices d where d.user_id = o.recipient_id)
    and case o.event
      when 'letter' then public.push_wants(o.recipient_id, 'letters')
      when 'letter_unlocked' then public.push_wants(o.recipient_id, 'letters')
      when 'note' then public.push_wants(o.recipient_id, 'notes')
      when 'mood' then public.push_wants(o.recipient_id, 'moods')
      when 'connection' then public.push_wants(o.recipient_id, 'connection')
      when 'countdown' then public.push_wants(o.recipient_id, 'countdowns')
      when 'coloring' then public.push_wants(o.recipient_id, 'memories')
      else true
    end
    and case
      when o.event in ('letter', 'letter_unlocked') then exists (
        select 1 from public.letters l
        where l.id = o.subject_id and l.recipient_id = o.recipient_id and l.status in ('scheduled', 'published') and l.publish_at <= now()
          and (o.event = 'letter' or l.unlock_at <= now())
          and not exists (select 1 from public.letter_reads r where r.letter_id = l.id and r.user_id = o.recipient_id))
      when o.event = 'note' then exists (
        select 1 from public.jar_notes n where n.id = o.subject_id and n.first_opened_at is null)
      when o.event = 'mood' then exists (
        select 1 from public.mood_checkins c where c.id = o.subject_id and c.visibility = 'shared')
      when o.event = 'countdown' then exists (
        select 1 from public.events e where e.id = o.subject_id and e.show_countdown and e.status in ('scheduled', 'published'))
      when o.event = 'coloring' then exists (
        select 1 from public.coloring_works w where w.id = o.subject_id and w.shared)
      else true
    end;
$$;

-- Takes in the answer to one request: a list of {id, device, ok, status, reason},
-- or nothing usable when the sender couldn't be reached.
create function public.push_settle(p_request bigint, p_content text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_results jsonb := '[]';
begin
  begin
    v_results := coalesce(p_content::jsonb -> 'results', '[]');
    if jsonb_typeof(v_results) <> 'array' then v_results := '[]'; end if;
  exception when others then
    v_results := '[]';
  end;

  -- Apple no longer knows this iPhone. One registered again since then stays.
  delete from public.push_devices d
  using jsonb_array_elements(v_results) r, public.notification_outbox o
  where o.request_id = p_request and o.id::text = r ->> 'id' and d.id::text = r ->> 'device'
    and (r ->> 'status' = '410' or r ->> 'reason' in ('BadDeviceToken', 'Unregistered', 'ExpiredToken', 'DeviceTokenNotForTopic'))
    and d.last_seen_at <= o.tried_at;

  update public.notification_outbox o
  set status = case
        when a.sent then 'sent'
        when o.attempts >= 3 then 'failed'
        else 'waiting'  -- tried again; dropped if no iPhone is left
      end,
      last_error = case when not a.sent then left(coalesce(a.reason, 'no_answer'), 80) end
  from (
    select x.id,
      coalesce(bool_or((r.value ->> 'ok')::boolean), false) as sent,
      min(r.value ->> 'reason') as reason
    from public.notification_outbox x
    left join jsonb_array_elements(v_results) r on r.value ->> 'id' = x.id::text
    where x.request_id = p_request and x.status = 'sending'
    group by x.id
  ) a
  where o.id = a.id;
end;
$$;

-- One turn. Returns how many messages it handed over.
create function public.push_tick()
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
  update public.notification_outbox o set status = 'dropped'
  where o.status = 'waiting' and o.event in ('note', 'mood', 'countdown', 'coloring')
    and exists (
      select 1 from public.notification_outbox p
      where p.recipient_id = o.recipient_id and p.event = o.event and p.id <> o.id
        and ((p.status in ('sending', 'sent') and p.tried_at > now() - interval '10 minutes')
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

-- 6. Shared colourings -------------------------------------------------------------

create function public.push_coloring_shared()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.push_settings s where s.on_since is not null) then
    insert into public.notification_outbox (recipient_id, space_id, event, subject_id, dedupe_key, happened_at)
    select p.user_id, new.space_id, 'coloring', new.id, 'coloring:' || new.id, now()
    from public.space_memberships p
    where p.space_id = new.space_id and p.user_id <> new.created_by and public.push_reaches(p.user_id, now())
    on conflict (dedupe_key) do nothing;
  end if;
  return null;
exception when others then
  -- Sharing matters more than telling.
  raise warning 'push_coloring_shared: %', sqlstate;
  return null;
end;
$$;

create trigger coloring_works_push
  after update of shared on public.coloring_works
  for each row when (new.shared and not old.shared)
  execute function public.push_coloring_shared();

-- 7. Leaving -----------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_my_account(p_delete_content boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid   uuid := (select auth.uid());
  v_space uuid;
  v_role  text;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;

  select m.space_id, m.role into v_space, v_role
  from public.space_memberships m
  where m.user_id = v_uid;

  if v_space is not null then
    -- Serialise with anything else changing this space's members.
    perform 1 from public.couple_spaces s where s.id = v_space for update;

    -- Personal data, always.
    delete from public.mood_checkins    where user_id = v_uid;
    delete from public.member_locations where user_id = v_uid;
    delete from public.letter_reads     where user_id = v_uid;
    delete from public.surprise_openings where user_id = v_uid;
    delete from public.game_progress    where user_id = v_uid;
    -- Unsent letters were never shared.
    delete from public.letters where author_id = v_uid and status = 'draft';
    -- Nor was a colouring kept private. A photo page goes with its colouring.
    delete from public.coloring_pages p
    where p.created_by = v_uid
      and not exists (select 1 from public.coloring_works w where w.page_id = p.id and w.shared);
    delete from public.coloring_works where created_by = v_uid and not shared;

    if p_delete_content then
      -- Everything they made in the space. Their files in Storage are removed
      -- by the app, with their own session, before this runs.
      delete from public.board_items       where created_by = v_uid;
      delete from public.coloring_pages    where created_by = v_uid;  -- their colourings cascade
      delete from public.coloring_works    where created_by = v_uid;
      delete from public.jar_notes         where author_id = v_uid;   -- translations cascade
      delete from public.memories          where created_by = v_uid;  -- album links, translations cascade
      delete from public.albums            where created_by = v_uid;
      delete from public.letters           where author_id = v_uid;   -- translations, reads cascade
      delete from public.surprises         where created_by = v_uid;  -- items, openings, games cascade
      delete from public.events            where created_by = v_uid;
      delete from public.bucket_list_items where created_by = v_uid;
      delete from public.home_updates      where created_by = v_uid;
      -- Their words on the shared stars (the world and its stars stay).
      update public.world_stars set message = null, message_by = null where message_by = v_uid;
      -- Their photos go too, with any element still showing them.
      delete from public.media_assets a
      where a.uploaded_by = v_uid
        and not exists (select 1 from public.memories m where m.media_asset_id = a.id);
      -- affirmations are kept: they are the space's words, not anyone's writing.
    end if;

    delete from public.space_memberships where user_id = v_uid;

    if not exists (select 1 from public.space_memberships m where m.space_id = v_space) then
      -- Nobody is left to see it: the space goes, with everything in it.
      delete from public.couple_spaces where id = v_space;
    elsif v_role = 'owner' then
      update public.space_memberships set role = 'owner' where space_id = v_space;
    end if;
  end if;

  delete from public.push_devices       where user_id = v_uid;
  delete from public.notification_outbox where recipient_id = v_uid;
  delete from public.user_preferences where user_id = v_uid;
  delete from public.home_layouts     where user_id = v_uid;
  delete from public.profiles         where user_id = v_uid;

  -- The sign-in itself. The auth.users row stays as an anonymous tombstone,
  -- because content they leave behind still points to it.
  delete from auth.mfa_factors     where user_id = v_uid;
  delete from auth.one_time_tokens where user_id = v_uid;
  delete from auth.refresh_tokens  where user_id = v_uid::text;
  delete from auth.sessions        where user_id = v_uid;
  delete from auth.identities      where user_id = v_uid;
  update auth.users set
    email = v_uid::text || '@deleted.invalid',
    phone = null,
    encrypted_password = '',
    email_change = '',
    phone_change = '',
    confirmation_token = '',
    recovery_token = '',
    email_change_token_new = '',
    email_change_token_current = '',
    raw_user_meta_data = '{}'::jsonb,
    raw_app_meta_data = jsonb_build_object('deleted', true),
    banned_until = 'infinity',
    deleted_at = now(),
    updated_at = now()
  where id = v_uid;
end;
$function$;

-- 8. Who may call what, and the job ------------------------------------------------

revoke execute on function
  public.register_push_device(text, text, text), public.unregister_push_device(text),
  public.push_reaches(uuid, timestamptz), public.push_wants(uuid, text), public.push_collect(timestamptz),
  public.push_applies(public.notification_outbox), public.push_settle(bigint, text), public.push_tick(),
  public.push_coloring_shared()
from public, anon, authenticated, service_role;
grant execute on function public.register_push_device(text, text, text), public.unregister_push_device(text) to authenticated;

select cron.schedule('push', '* * * * *', 'select public.push_tick()');
