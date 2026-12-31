-- Home Screen widgets that stay fresh without the app being opened
-- (docs/mobile/native-plan.md §12.3).
--
-- A widget can't use the person's session, so each iPhone gets a key of its own:
-- 1. widget_keys: whose key it is, as a hash. The key itself is never stored.
-- 2. create_widget_key() and cancel_widget_key(), for the signed-in person.
-- 3. widget_state(key): the only function here that needs no session. It returns
--    what the four widgets show and nothing else: never a mood's note, a letter,
--    a photo or coordinates. A wrong, cancelled or forgotten key gets null.
-- Nothing that exists is changed. Deleting an account deletes its profile, and
-- the keys go with it.

create table public.widget_keys (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (user_id) on delete cascade,
  key_hash     bytea not null unique check (octet_length(key_hash) = 32),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);
create index widget_keys_user_idx on public.widget_keys (user_id, last_used_at desc);
alter table public.widget_keys enable row level security;
revoke all on public.widget_keys from public, anon, authenticated, service_role;

create function public.create_widget_key()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_key text := encode(extensions.gen_random_bytes(32), 'hex');
  v_id  uuid;
begin
  if v_uid is null or public.my_space_id() is null then
    raise exception 'widgets:not_member' using errcode = 'insufficient_privilege';
  end if;
  insert into public.widget_keys (user_id, key_hash) values (v_uid, sha256(convert_to(v_key, 'UTF8'))) returning id into v_id;
  -- iPhones that never said goodbye.
  delete from public.widget_keys w
  where w.user_id = v_uid and w.id <> v_id
    and w.id not in (select k.id from public.widget_keys k where k.user_id = v_uid and k.id <> v_id order by k.last_used_at desc, k.id limit 4);
  return jsonb_build_object('id', v_id, 'key', v_key);
end;
$$;

create function public.cancel_widget_key(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.widget_keys w where w.id = p_id and w.user_id = (select auth.uid());
$$;

-- The countdown Home features (features/countdowns/time.ts): the main one, else the
-- next reunion, else the soonest, among those whose last day isn't over where they
-- happen. A yearly one is at its next date; 29 February falls on the 28th.
create function public.widget_countdown(p_space uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('title', c.title, 'start_at', c.starts, 'end_at', c.ends, 'timezone', c.timezone, 'icon', c.icon)
  from (
    select e.title, e.timezone, e.icon, e.is_main, e.event_type, o.starts, o.starts + (e.end_at - e.start_at) as ends
    from public.events e
    cross join lateral (
      select case when not e.repeats_yearly or e.start_at > now() or y.n = 0 then e.start_at
        else ((e.start_at at time zone e.timezone) + make_interval(years => y.n)) at time zone e.timezone end as starts
      from (
        select extract(year from now() at time zone e.timezone)::integer
             - extract(year from e.start_at at time zone e.timezone)::integer + i as n
        from generate_series(0, 1) i
      ) y
    ) o
    where e.space_id = p_space and e.show_countdown and e.status in ('scheduled', 'published') and e.publish_at <= now()
  ) c
  where (coalesce(c.ends, c.starts) at time zone c.timezone)::date >= (now() at time zone c.timezone)::date
    and (c.ends is null or c.ends > now() or (c.starts at time zone c.timezone)::date = (now() at time zone c.timezone)::date)
  order by c.is_main desc, (c.event_type = 'reunion') desc, c.starts
  limit 1;
$$;

create function public.widget_state(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     uuid;
  v_user   uuid;
  v_space  uuid;
  v_used   timestamptz;
  v_claims text := current_setting('request.jwt.claims', true);
  v_sub    text := current_setting('request.jwt.claim.sub', true);
  v_locale text;
  v_words  jsonb;
  v_far    record;
  v_result jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then return null; end if;
  select w.id, w.user_id, m.space_id, w.last_used_at into v_id, v_user, v_space, v_used
  from public.widget_keys w
  join public.space_memberships m on m.user_id = w.user_id
  where w.key_hash = sha256(convert_to(p_key, 'UTF8')) and w.last_used_at > now() - interval '90 days';
  if v_id is null then return null; end if;
  if v_used < now() - interval '1 day' then
    update public.widget_keys w set last_used_at = now() where w.id = v_id;
  end if;

  -- The day's words and the distance have rules of their own (chosen once a day; only
  -- while both share). Ask those functions as this person, and no longer than that.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated')::text, true),
          set_config('request.jwt.claim.sub', '', true);
  v_words := public.daily_affirmation();
  select * into v_far from public.get_together_distance();
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true),
          set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);

  select case when p.preferred_language = 'fr' then 'fr' else 'en' end into v_locale
  from public.profiles p where p.user_id = v_user;

  select jsonb_build_object(
    'version', 1,
    'locale', v_locale,
    'partner', (
      select p.display_name from public.space_memberships m join public.profiles p on p.user_id = m.user_id
      where m.space_id = v_space and m.user_id <> v_user),
    'mood', (
      select jsonb_build_object('mood', c.mood, 'at', c.created_at)
      from public.mood_checkins c
      join public.space_memberships m on m.space_id = c.space_id and m.user_id = c.user_id
      where c.space_id = v_space and c.user_id <> v_user and c.visibility = 'shared'
      order by c.created_at desc, c.id limit 1),
    'countdown', public.widget_countdown(v_space),
    'distance', case when v_far.distance_km is not null then (
      select jsonb_build_object('km', v_far.distance_km, 'unit', s.distance_unit, 'mine', l.location_label, 'theirs', v_far.partner_label)
      from public.couple_spaces s
      join public.member_locations l on l.space_id = s.id and l.user_id = v_user
      where s.id = v_space) end,
    'affirmation', case when v_words is not null then jsonb_build_object(
      'text', coalesce(v_words -> 'current' ->> v_locale, v_words -> 'current' ->> 'en', v_words -> 'current' ->> 'fr'),
      'until', v_words ->> 'next_change_at') end
  ) into v_result;
  return v_result;
end;
$$;

revoke execute on function
  public.create_widget_key(), public.cancel_widget_key(uuid), public.widget_countdown(uuid), public.widget_state(text)
from public, anon, authenticated, service_role;
grant execute on function public.create_widget_key(), public.cancel_widget_key(uuid) to authenticated;
grant execute on function public.widget_state(text) to anon;
