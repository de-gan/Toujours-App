-- Our Little World: the shared house (foundation and renovation).
--
-- The cottage in the Meadow, inside: a living room, a kitchen with its
-- dining nook, and a bedroom under the eaves, found tired and restored a
-- step at a time with the world's own dewdrops. Each step changes what the
-- room looks like, and restoring a surface opens its customization (paint
-- and wallpaper, floors, textiles, window glass).
--
-- Nothing new is invented around it: the house belongs to the world
-- (worlds.space_id), every write is a security-definer function that locks
-- the world first (world_begin), spending is world_spend, rewards are
-- world_grant with a claim key, finishes are world_cosmetics in new slots,
-- counters and achievements are world_bump, history and Realtime are
-- world_events. The house is part of world_snapshot(), so every world page
-- (and the new house pages) reads one state.
--
-- Renovation pays no XP for now (plan decision H-9): the Grove and the
-- Sanctuary scenes don't exist yet, and the house must not bring level 5
-- closer. Rooms pay dewdrops when finished; achievements pay dew and stars.

-- ============================================================ 1. Rules

-- Requirements may also name renovation steps (done and ready) and finds
-- (in the collection), besides a level and achievements.
create or replace function public.world_requirement_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when pg_catalog.jsonb_typeof(p) <> 'object' then false
    else (select count(*) from pg_catalog.jsonb_object_keys(p) k where k not in ('level', 'achievements', 'projects', 'discoveries')) = 0
      and case when not p ? 'level' then true
               when pg_catalog.jsonb_typeof(p -> 'level') <> 'number' then false
               else (p ->> 'level')::numeric between 1 and 100 end
      and case when not p ? 'achievements' then true else pg_catalog.jsonb_typeof(p -> 'achievements') = 'array' end
      and case when not p ? 'projects' then true else pg_catalog.jsonb_typeof(p -> 'projects') = 'array' end
      and case when not p ? 'discoveries' then true else pg_catalog.jsonb_typeof(p -> 'discoveries') = 'array' end
  end;
$$;

create or replace function public.world_counter_valid(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p in ('plants_planted', 'waterings', 'plants_matured', 'species_grown', 'dew_collected',
               'decorations_placed', 'level', 'challenges_completed', 'daily_activities',
               'discoveries', 'grove_discoveries', 'constellations',
               'rare_finds', 'locations', 'celestials',
               'roses_bloomed', 'night_waterings', 'night_finds', 'minigames',
               'projects_done', 'rooms_restored', 'fires_lit');
$$;

alter table public.world_achievements drop constraint world_achievements_category_check;
alter table public.world_achievements add constraint world_achievements_category_check
  check (category in ('garden', 'care', 'discovery', 'sky', 'together', 'world', 'home'));

alter table public.world_ledger drop constraint world_ledger_reason_check;
alter table public.world_ledger add constraint world_ledger_reason_check
  check (reason in ('starter', 'daily', 'bloom', 'achievement', 'challenge', 'purchase', 'seed', 'level', 'renovation'));

alter table public.world_events drop constraint world_events_kind_check;
alter table public.world_events add constraint world_events_kind_check check (kind in (
  'world_created', 'planted', 'watered', 'bloomed', 'flourished', 'moved', 'removed', 'dew_collected',
  'purchased', 'arranged', 'level_up', 'achievement', 'star_earned', 'star_updated', 'sky_saved',
  'challenge_completed', 'discovered', 'celestial_found', 'constellation_updated',
  'puzzle_solved', 'cosmetic_bought', 'cosmetic_used',
  'room_opened', 'renovation_started', 'renovated', 'room_restored', 'house_finished', 'fire_lit'));

-- Finishes are cosmetics: bought once for the world, then chosen per room.
-- `rooms` limits where one may go (null: any room).
alter table public.world_cosmetics drop constraint world_cosmetics_slot_check;
alter table public.world_cosmetics add constraint world_cosmetics_slot_check
  check (slot in ('cottage', 'wall', 'floor', 'textile', 'window'));
alter table public.world_cosmetics add column rooms text[];

-- ============================================================ 2. Catalog

create table public.world_rooms (
  id          text     primary key check (public.world_id_valid(id)),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  -- What each restored surface opens: {"wall": project, "floor": …, "textile": …,
  -- "window": …, "lamp": …, "fire"?: …, "stove"?: …}. The finish slots and
  -- interactions are only available once that project is done and ready.
  surfaces    jsonb    not null check (pg_catalog.jsonb_typeof(surfaces) = 'object'),
  -- Paid once, when every project in the room is done.
  reward      jsonb    not null default '{}' check (public.world_reward_valid(reward)),
  sort        smallint not null
);

-- One row per renovation step. A room's look for a category is the highest
-- step done (and ready). `hours` > 0: the step finishes on its own later
-- (plaster drying), evaluated on read, with no job.
create table public.world_house_projects (
  id          text     primary key check (public.world_id_valid(id)),
  area        text     not null check (area in ('living', 'kitchen', 'bedroom', 'exterior')),
  category    text     not null check (category in ('door', 'floor', 'walls', 'window', 'lighting', 'details', 'fixtures', 'furniture')),
  step        smallint not null check (step between 1 and 3),
  cost        integer  not null check (cost between 0 and 100000),
  hours       smallint not null default 0 check (hours between 0 and 72),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  reward      jsonb    not null default '{}' check (public.world_reward_valid(reward)),
  sort        smallint not null,
  constraint world_house_projects_step unique (area, category, step)
);

-- ============================================================ 3. State

create table public.world_house_progress (
  space_id   uuid        not null references public.worlds (space_id) on delete cascade,
  project_id text        not null references public.world_house_projects (id),
  done_by    uuid        references auth.users (id) on delete set null,
  done_at    timestamptz not null default now(),
  ready_at   timestamptz not null default now(),
  -- Paid and announced (at once, or when ready_at passed).
  settled    boolean     not null default false,
  primary key (space_id, project_id),
  constraint world_house_progress_ready check (ready_at >= done_at)
);
create index world_house_progress_project_idx on public.world_house_progress (project_id);
create index world_house_progress_pending_idx on public.world_house_progress (space_id) where not settled;

-- A room once it has opened, with what is lit in it.
create table public.world_house_rooms (
  space_id    uuid        not null references public.worlds (space_id) on delete cascade,
  room_id     text        not null references public.world_rooms (id),
  opened_at   timestamptz not null default now(),
  lamp_on     boolean     not null default false,
  lamp_by     uuid        references auth.users (id) on delete set null,
  lamp_at     timestamptz,
  fire_lit_at timestamptz,
  fire_lit_by uuid        references auth.users (id) on delete set null,
  primary key (space_id, room_id)
);
create index world_house_rooms_room_idx on public.world_house_rooms (room_id);

-- The finish in use on each surface of each room. Only owned finishes can be
-- used: the foreign key is to the world's own cosmetics.
create table public.world_house_finishes (
  space_id    uuid        not null references public.worlds (space_id) on delete cascade,
  room_id     text        not null references public.world_rooms (id),
  slot        text        not null check (slot in ('wall', 'floor', 'textile', 'window')),
  cosmetic_id text        not null,
  set_by      uuid        references auth.users (id) on delete set null,
  set_at      timestamptz not null default now(),
  primary key (space_id, room_id, slot),
  foreign key (space_id, cosmetic_id) references public.world_cosmetics_owned (space_id, cosmetic_id) on delete cascade
);
create index world_house_finishes_room_idx on public.world_house_finishes (room_id);
create index world_house_finishes_owned_idx on public.world_house_finishes (space_id, cosmetic_id);

do $$
declare
  t text;
begin
  foreach t in array array['world_rooms', 'world_house_projects'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can read the world catalog" on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['world_house_progress', 'world_house_rooms', 'world_house_finishes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can view their world" on public.%I for select to authenticated using (public.is_space_member(space_id))', t);
  end loop;
end;
$$;

-- ============================================================ 4. Engine
-- Internal: no grants. Callers hold the world-row lock (world_begin).

-- Met: the level, every achievement, every renovation step (done and ready)
-- and every find (in the collection).
create or replace function public.world_requirement_met(p_space uuid, p_requirement jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((p_requirement ->> 'level')::int, 1) <= w.level
     and not exists (
       select 1
       from pg_catalog.jsonb_array_elements_text(coalesce(p_requirement -> 'achievements', '[]'::jsonb)) as a(id)
       where not exists (
         select 1 from public.world_achievement_unlocks u
         where u.space_id = p_space and u.achievement_id = a.id
       )
     )
     and not exists (
       select 1
       from pg_catalog.jsonb_array_elements_text(coalesce(p_requirement -> 'projects', '[]'::jsonb)) as p(id)
       where not exists (
         select 1 from public.world_house_progress h
         where h.space_id = p_space and h.project_id = p.id and h.ready_at <= now()
       )
     )
     and not exists (
       select 1
       from pg_catalog.jsonb_array_elements_text(coalesce(p_requirement -> 'discoveries', '[]'::jsonb)) as d(id)
       where not exists (
         select 1 from public.world_collection c
         where c.space_id = p_space and c.kind = 'discovery' and c.item_id = d.id
       )
     )
  from public.worlds w
  where w.space_id = p_space;
$$;

-- A change worth showing live but not worth a history line (a lamp): moves
-- the world's version on and announces it, like world_event does.
create function public.world_announce(p_space uuid, p_kind text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_version bigint;
begin
  update public.worlds w set version = w.version + 1, updated_at = now()
  where w.space_id = p_space
  returning w.version into v_version;
  perform realtime.send(
    jsonb_build_object('kind', p_kind, 'version', v_version),
    'changed',
    'world:' || p_space::text,
    true);
  return v_version;
end;
$$;

-- Whether a room's surface (a key of world_rooms.surfaces) has been restored.
create function public.world_house_ready(p_space uuid, p_room text, p_surface text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.world_rooms r
    join public.world_house_progress h on h.project_id = r.surfaces ->> p_surface
    where r.id = p_room and h.space_id = p_space and h.ready_at <= now()
  );
$$;

-- Rooms whose requirement is met open (once), with a history line.
create function public.world_house_open_rooms(p_space uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select x.id from public.world_rooms x
    where not exists (select 1 from public.world_house_rooms h where h.space_id = p_space and h.room_id = x.id)
      and public.world_requirement_met(p_space, x.requirement)
    order by x.sort
  loop
    insert into public.world_house_rooms (space_id, room_id) values (p_space, r.id) on conflict do nothing;
    if found then
      perform public.world_event(p_space, null, 'room_opened', r.id, '{}'::jsonb);
    end if;
  end loop;
end;
$$;

-- A step is finished: its reward (once: claim renovation:<id>), its line,
-- the counter, and the room's reward if that was its last step.
create function public.world_house_complete(p_space uuid, p_actor uuid, p_project text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  j record;
  r record;
begin
  select x.area, x.category, x.reward into j from public.world_house_projects x where x.id = p_project;
  perform public.world_grant(p_space, p_actor, coalesce((j.reward ->> 'dew')::int, 0), coalesce((j.reward ->> 'xp')::int, 0),
    'renovation', 'renovation:' || p_project, p_project);
  perform public.world_event(p_space, p_actor, 'renovated', p_project, jsonb_build_object('area', j.area, 'category', j.category));
  perform public.world_bump(p_space, p_actor, 'projects_done', 1, false);

  if j.area <> 'exterior' and not exists (
    select 1 from public.world_house_projects x
    where x.area = j.area
      and not exists (select 1 from public.world_house_progress h where h.space_id = p_space and h.project_id = x.id and h.settled)
  ) then
    select x.reward into r from public.world_rooms x where x.id = j.area;
    if public.world_grant(p_space, p_actor, coalesce((r.reward ->> 'dew')::int, 0), coalesce((r.reward ->> 'xp')::int, 0),
         'renovation', 'room:' || j.area, j.area) then
      perform public.world_event(p_space, p_actor, 'room_restored', j.area, '{}'::jsonb);
      perform public.world_bump(p_space, p_actor, 'rooms_restored',
        (select count(*) from public.world_ledger l where l.space_id = p_space and l.claim_key like 'room:%'), true);
    end if;
  end if;
end;
$$;

-- Steps whose wait is over are paid and announced; rooms that can open, do.
-- Runs at the start of every read and action (world_begin).
create function public.world_house_settle(p_space uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select h.project_id, h.done_by from public.world_house_progress h
    where h.space_id = p_space and not h.settled and h.ready_at <= now()
    order by h.ready_at, h.project_id
  loop
    update public.world_house_progress h set settled = true
    where h.space_id = p_space and h.project_id = r.project_id;
    perform public.world_house_complete(p_space, r.done_by, r.project_id);
  end loop;
  perform public.world_house_open_rooms(p_space);
end;
$$;

-- world_begin, as before, and now settling the house.
create or replace function public.world_begin()
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_id();
begin
  if v_space is null then
    raise exception 'world:not_member' using errcode = 'insufficient_privilege';
  end if;
  perform public.world_ensure(v_space, (select auth.uid()));
  perform public.world_prepare(v_space);
  perform public.world_house_settle(v_space);
  return v_space;
end;
$$;

-- The house as its members see it.
create function public.world_snapshot_house(p_space uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id,
        'open', public.world_requirement_met(p_space, x.requirement),
        'lamp_on', coalesce(h.lamp_on, false),
        'lamp_by', h.lamp_by,
        'lamp_at', h.lamp_at,
        'fire_by', h.fire_lit_by,
        'fire_until', h.fire_lit_at + pg_catalog.make_interval(hours => coalesce((public.world_setting('hearth') ->> 'burn_hours')::int, 3)))
        order by x.sort)
      from public.world_rooms x
      left join public.world_house_rooms h on h.space_id = p_space and h.room_id = x.id), '[]'::jsonb),
    'progress', coalesce((
      select jsonb_agg(jsonb_build_object(
        'project', h.project_id, 'by', h.done_by, 'at', h.done_at, 'ready_at', h.ready_at, 'ready', h.ready_at <= now())
        order by h.done_at, h.project_id)
      from public.world_house_progress h where h.space_id = p_space), '[]'::jsonb),
    -- Steps either of you could do now.
    'available', coalesce((
      select jsonb_agg(x.id order by x.sort)
      from public.world_house_projects x
      where not exists (select 1 from public.world_house_progress h where h.space_id = p_space and h.project_id = x.id)
        and public.world_requirement_met(p_space, x.requirement)
        and (x.area = 'exterior'
             or public.world_requirement_met(p_space, (select r.requirement from public.world_rooms r where r.id = x.area)))), '[]'::jsonb),
    'finishes', coalesce((
      select jsonb_agg(jsonb_build_object('room', f.room_id, 'slot', f.slot, 'id', f.cosmetic_id, 'by', f.set_by, 'at', f.set_at)
        order by f.room_id, f.slot)
      from public.world_house_finishes f where f.space_id = p_space), '[]'::jsonb),
    -- House finishes whose requirement is met (owned or not).
    'finishes_open', coalesce((
      select jsonb_agg(c.id order by c.sort)
      from public.world_cosmetics c
      where c.slot <> 'cottage' and public.world_requirement_met(p_space, c.requirement)), '[]'::jsonb)
  );
$$;

alter function public.world_snapshot(uuid) rename to world_snapshot_progress;

create function public.world_snapshot(p_space uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select public.world_snapshot_progress(p_space) || jsonb_build_object('house', public.world_snapshot_house(p_space));
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'world_requirement_valid(jsonb)', 'world_counter_valid(text)', 'world_requirement_met(uuid, jsonb)',
    'world_announce(uuid, text)', 'world_house_ready(uuid, text, text)', 'world_house_open_rooms(uuid)',
    'world_house_complete(uuid, uuid, text)', 'world_house_settle(uuid)', 'world_begin()',
    'world_snapshot_house(uuid)', 'world_snapshot_progress(uuid)', 'world_snapshot(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

-- ============================================================ 5. Actions

-- Does a renovation step: in a room that is open, with its requirement
-- met, paid from the world's dewdrops. Once per world (primary key). A step
-- with a wait is paid for now and finishes on its own at ready_at.
create function public.house_restore(p_project text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  j       record;
begin
  select x.id, x.area, x.cost, x.hours, x.requirement into j from public.world_house_projects x where x.id = p_project;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if exists (select 1 from public.world_house_progress h where h.space_id = v_space and h.project_id = j.id) then
    perform public.world_fail('already_done');
  end if;
  if (j.area <> 'exterior' and not public.world_requirement_met(v_space, (select r.requirement from public.world_rooms r where r.id = j.area)))
     or not public.world_requirement_met(v_space, j.requirement) then
    perform public.world_fail('locked');
  end if;

  perform public.world_spend(v_space, v_uid, j.cost, 'renovation', j.id);
  insert into public.world_house_progress (space_id, project_id, done_by, ready_at, settled)
  values (v_space, j.id, v_uid, now() + pg_catalog.make_interval(hours => j.hours), j.hours = 0);

  if j.hours = 0 then
    perform public.world_house_complete(v_space, v_uid, j.id);
  else
    perform public.world_event(v_space, v_uid, 'renovation_started', j.id,
      jsonb_build_object('area', j.area, 'ready_at', now() + pg_catalog.make_interval(hours => j.hours)));
  end if;
  perform public.world_house_open_rooms(v_space);
  return public.world_snapshot(v_space);
end;
$$;

-- Chooses a finish for a restored surface of a room: buys it first if the
-- world doesn't own it yet (atomic with choosing it). Null goes back to the
-- room's plain restored look.
create function public.house_finish(p_room text, p_slot text, p_cosmetic text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_room  record;
  c       record;
begin
  select x.id, x.requirement, x.surfaces into v_room from public.world_rooms x where x.id = p_room;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if p_slot is null or p_slot not in ('wall', 'floor', 'textile', 'window') then
    perform public.world_fail('invalid_input');
  end if;
  if not (v_room.surfaces ? p_slot) then
    perform public.world_fail('not_eligible');
  end if;
  if not public.world_requirement_met(v_space, v_room.requirement) or not public.world_house_ready(v_space, p_room, p_slot) then
    perform public.world_fail('locked');
  end if;

  if p_cosmetic is null then
    delete from public.world_house_finishes f where f.space_id = v_space and f.room_id = p_room and f.slot = p_slot;
    if found then
      perform public.world_event(v_space, v_uid, 'house_finished', p_room, jsonb_build_object('slot', p_slot, 'finish', null));
    end if;
    return public.world_snapshot(v_space);
  end if;

  select x.id, x.slot, x.cost, x.requirement, x.rooms into c from public.world_cosmetics x where x.id = p_cosmetic;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if c.slot <> p_slot or (c.rooms is not null and not (p_room = any (c.rooms))) then
    perform public.world_fail('not_eligible');
  end if;
  if not exists (select 1 from public.world_cosmetics_owned o where o.space_id = v_space and o.cosmetic_id = c.id) then
    if not public.world_requirement_met(v_space, c.requirement) then
      perform public.world_fail('locked');
    end if;
    perform public.world_spend(v_space, v_uid, c.cost, 'purchase', c.id);
    insert into public.world_cosmetics_owned (space_id, cosmetic_id, acquired_by) values (v_space, c.id, v_uid);
    perform public.world_event(v_space, v_uid, 'cosmetic_bought', c.id, jsonb_build_object('slot', c.slot, 'room', p_room));
  end if;

  if exists (select 1 from public.world_house_finishes f
             where f.space_id = v_space and f.room_id = p_room and f.slot = p_slot and f.cosmetic_id = c.id) then
    return public.world_snapshot(v_space);
  end if;
  insert into public.world_house_finishes (space_id, room_id, slot, cosmetic_id, set_by)
  values (v_space, p_room, p_slot, c.id, v_uid)
  on conflict (space_id, room_id, slot) do update set cosmetic_id = excluded.cosmetic_id, set_by = excluded.set_by, set_at = now();
  perform public.world_event(v_space, v_uid, 'house_finished', p_room, jsonb_build_object('slot', p_slot, 'finish', c.id));
  return public.world_snapshot(v_space);
end;
$$;

-- Switches a room's lamp on or off, for both of you. Announced live, with
-- no history line.
create function public.house_lamp(p_room text, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_room  record;
begin
  select x.id, x.requirement into v_room from public.world_rooms x where x.id = p_room;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if p_on is null then
    perform public.world_fail('invalid_input');
  end if;
  if not public.world_requirement_met(v_space, v_room.requirement) or not public.world_house_ready(v_space, p_room, 'lamp') then
    perform public.world_fail('locked');
  end if;
  if (select h.lamp_on from public.world_house_rooms h where h.space_id = v_space and h.room_id = p_room) is not distinct from p_on then
    return public.world_snapshot(v_space);
  end if;
  insert into public.world_house_rooms (space_id, room_id, lamp_on, lamp_by, lamp_at)
  values (v_space, p_room, p_on, v_uid, now())
  on conflict (space_id, room_id) do update set lamp_on = excluded.lamp_on, lamp_by = excluded.lamp_by, lamp_at = excluded.lamp_at;
  perform public.world_announce(v_space, 'lamp');
  return public.world_snapshot(v_space);
end;
$$;

-- Lights the fire in a room that has a working hearth. It burns for the
-- `hearth` setting's hours, for both of you; lighting it again while it was
-- lit in the last ten minutes changes nothing.
create function public.house_light_fire(p_room text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_room  record;
begin
  select x.id, x.requirement, x.surfaces into v_room from public.world_rooms x where x.id = p_room;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if not (v_room.surfaces ? 'fire') then
    perform public.world_fail('not_eligible');
  end if;
  if not public.world_requirement_met(v_space, v_room.requirement) or not public.world_house_ready(v_space, p_room, 'fire') then
    perform public.world_fail('locked');
  end if;
  if (select h.fire_lit_at from public.world_house_rooms h where h.space_id = v_space and h.room_id = p_room) > now() - interval '10 minutes' then
    return public.world_snapshot(v_space);
  end if;
  insert into public.world_house_rooms (space_id, room_id, fire_lit_at, fire_lit_by)
  values (v_space, p_room, now(), v_uid)
  on conflict (space_id, room_id) do update set fire_lit_at = excluded.fire_lit_at, fire_lit_by = excluded.fire_lit_by;
  perform public.world_event(v_space, v_uid, 'fire_lit', p_room, '{}'::jsonb);
  perform public.world_bump(v_space, v_uid, 'fires_lit', 1, false);
  return public.world_snapshot(v_space);
end;
$$;

-- world_buy_cosmetic, as before, but applying only cottage colours at once:
-- a house finish is chosen for a room (house_finish).
create or replace function public.world_buy_cosmetic(p_cosmetic text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  c       record;
begin
  select x.slot, x.cost, x.requirement into c from public.world_cosmetics x where x.id = p_cosmetic;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if exists (select 1 from public.world_cosmetics_owned o where o.space_id = v_space and o.cosmetic_id = p_cosmetic) then
    perform public.world_fail('already_owned');
  end if;
  if not public.world_requirement_met(v_space, c.requirement) then
    perform public.world_fail('locked');
  end if;
  perform public.world_spend(v_space, v_uid, c.cost, 'purchase', p_cosmetic);
  insert into public.world_cosmetics_owned (space_id, cosmetic_id, acquired_by) values (v_space, p_cosmetic, v_uid);
  if c.slot = 'cottage' then
    update public.worlds w set cosmetics = w.cosmetics || jsonb_build_object(c.slot, p_cosmetic) where w.space_id = v_space;
  end if;
  perform public.world_event(v_space, v_uid, 'cosmetic_bought', p_cosmetic, jsonb_build_object('slot', c.slot));
  return public.world_snapshot(v_space);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['house_restore(text)', 'house_finish(text, text, text)', 'house_lamp(text, boolean)',
                           'house_light_fire(text)', 'world_buy_cosmetic(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- ============================================================== Catalog data

insert into public.world_settings (key, value, description) values
  ('hearth', '{"burn_hours": 3}', 'How long a fire lit in the house burns, for both partners.');

insert into public.world_rooms (id, requirement, surfaces, reward, sort) values
  ('living',  '{}',
   '{"wall": "living-walls-2", "floor": "living-floor-2", "textile": "living-armchair", "window": "living-window", "lamp": "living-lighting", "fire": "living-hearth-2"}',
   '{"dew": 60}', 1),
  ('kitchen', '{"level": 2, "projects": ["living-walls-1"]}',
   '{"wall": "kitchen-walls-2", "floor": "kitchen-floor-2", "textile": "kitchen-table", "window": "kitchen-window", "lamp": "kitchen-lighting", "stove": "kitchen-range-2"}',
   '{"dew": 60}', 2),
  ('bedroom', '{"level": 3, "projects": ["kitchen-walls-1"]}',
   '{"wall": "bedroom-walls-2", "floor": "bedroom-floor-2", "textile": "bedroom-bed", "window": "bedroom-window", "lamp": "bedroom-lighting"}',
   '{"dew": 80}', 3);

insert into public.world_house_projects (id, area, category, step, cost, hours, requirement, sort) values
  ('living-door',      'living',   'door',      1, 0,  0, '{}', 1),
  ('living-sheets',    'living',   'furniture', 1, 0,  0, '{"projects": ["living-door"]}', 2),
  ('living-lighting',  'living',   'lighting',  1, 35, 0, '{"projects": ["living-door"]}', 3),
  ('living-floor-1',   'living',   'floor',     1, 25, 0, '{"projects": ["living-door"]}', 4),
  ('living-floor-2',   'living',   'floor',     2, 40, 8, '{"projects": ["living-floor-1"]}', 5),
  ('living-walls-1',   'living',   'walls',     1, 30, 0, '{"projects": ["living-door"]}', 6),
  ('living-walls-2',   'living',   'walls',     2, 45, 8, '{"projects": ["living-walls-1"]}', 7),
  ('living-window',    'living',   'window',    1, 40, 0, '{"projects": ["living-door"]}', 8),
  ('living-armchair',  'living',   'furniture', 2, 35, 0, '{"projects": ["living-sheets"]}', 9),
  ('living-hearth-1',  'living',   'fixtures',  1, 30, 0, '{"projects": ["living-sheets"]}', 10),
  ('living-hearth-2',  'living',   'fixtures',  2, 50, 0, '{"projects": ["living-hearth-1", "exterior-chimney"]}', 11),
  ('living-details',   'living',   'details',   1, 30, 0, '{"projects": ["living-walls-2"]}', 12),
  ('exterior-chimney', 'exterior', 'fixtures',  1, 30, 0, '{}', 20),
  ('exterior-windows', 'exterior', 'window',    1, 25, 0, '{}', 21),
  ('exterior-roof',    'exterior', 'details',   1, 40, 0, '{}', 22),
  ('kitchen-door',     'kitchen',  'door',      1, 15, 0, '{}', 30),
  ('kitchen-lighting', 'kitchen',  'lighting',  1, 35, 0, '{"projects": ["kitchen-door"]}', 31),
  ('kitchen-floor-1',  'kitchen',  'floor',     1, 30, 0, '{"projects": ["kitchen-door"]}', 32),
  ('kitchen-floor-2',  'kitchen',  'floor',     2, 40, 8, '{"projects": ["kitchen-floor-1"]}', 33),
  ('kitchen-walls-1',  'kitchen',  'walls',     1, 25, 0, '{"projects": ["kitchen-door"]}', 34),
  ('kitchen-walls-2',  'kitchen',  'walls',     2, 40, 8, '{"projects": ["kitchen-walls-1"]}', 35),
  ('kitchen-window',   'kitchen',  'window',    1, 40, 0, '{"projects": ["kitchen-door"]}', 36),
  ('kitchen-table',    'kitchen',  'furniture', 1, 35, 0, '{"projects": ["kitchen-door"]}', 37),
  ('kitchen-range-1',  'kitchen',  'fixtures',  1, 35, 0, '{"projects": ["kitchen-door"]}', 38),
  ('kitchen-range-2',  'kitchen',  'fixtures',  2, 45, 0, '{"projects": ["kitchen-range-1", "exterior-chimney"]}', 39),
  ('kitchen-details',  'kitchen',  'details',   1, 30, 0, '{"projects": ["kitchen-walls-2"]}', 40),
  ('bedroom-door',     'bedroom',  'door',      1, 15, 0, '{}', 50),
  ('bedroom-lighting', 'bedroom',  'lighting',  1, 35, 0, '{"projects": ["bedroom-door"]}', 51),
  ('bedroom-floor-1',  'bedroom',  'floor',     1, 30, 0, '{"projects": ["bedroom-door"]}', 52),
  ('bedroom-floor-2',  'bedroom',  'floor',     2, 45, 8, '{"projects": ["bedroom-floor-1"]}', 53),
  ('bedroom-walls-1',  'bedroom',  'walls',     1, 25, 0, '{"projects": ["bedroom-door"]}', 54),
  ('bedroom-walls-2',  'bedroom',  'walls',     2, 45, 8, '{"projects": ["bedroom-walls-1"]}', 55),
  ('bedroom-window',   'bedroom',  'window',    1, 45, 0, '{"projects": ["bedroom-door"]}', 56),
  ('bedroom-bed',      'bedroom',  'furniture', 1, 50, 0, '{"projects": ["bedroom-door"]}', 57),
  ('bedroom-wardrobe', 'bedroom',  'fixtures',  1, 35, 0, '{"projects": ["bedroom-door"]}', 58),
  ('bedroom-details',  'bedroom',  'details',   1, 30, 0, '{"projects": ["bedroom-walls-2"]}', 59);

insert into public.world_cosmetics (id, slot, cost, requirement, sort) values
  ('wall-sage',        'wall',    30, '{}', 10),
  ('wall-rose',        'wall',    30, '{}', 11),
  ('wall-ochre',       'wall',    35, '{}', 12),
  ('wall-twilight',    'wall',    40, '{"level": 3}', 13),
  ('wall-sprig',       'wall',    55, '{}', 14),
  ('wall-wildrose',    'wall',    70, '{"level": 3}', 15),
  ('wall-stars',       'wall',    80, '{"discoveries": ["shooting-star"]}', 16),
  ('floor-limed',      'floor',   35, '{}', 20),
  ('floor-painted',    'floor',   40, '{}', 21),
  ('floor-chequer',    'floor',   50, '{"level": 2}', 22),
  ('floor-terracotta', 'floor',   45, '{}', 23),
  ('textile-rose',     'textile', 25, '{}', 30),
  ('textile-moss',     'textile', 25, '{}', 31),
  ('textile-gingham',  'textile', 30, '{}', 32),
  ('textile-midnight', 'textile', 40, '{"level": 3}', 33),
  ('textile-plum',     'textile', 45, '{"achievements": ["first-bloom"]}', 34),
  ('window-leaded',    'window',  40, '{}', 40),
  ('window-butterfly', 'window',  70, '{"discoveries": ["blue-butterfly"]}', 41);

insert into public.world_achievements (id, counter, threshold, reward, secret, sort, category) values
  ('first-renovation', 'projects_done',  1,  '{"dew": 10}', false, 110, 'home'),
  ('handy-pair',       'projects_done',  12, '{"dew": 40, "star": {"special": false, "style": "ordinary"}}', false, 111, 'home'),
  ('hearth-and-home',  'fires_lit',      1,  '{"dew": 20, "star": {"special": true, "style": "nova"}}', false, 112, 'home'),
  ('room-of-our-own',  'rooms_restored', 1,  '{"dew": 40, "star": {"special": true, "style": "bloom"}}', false, 113, 'home'),
  ('home-at-last',     'rooms_restored', 3,  '{"dew": 100, "star": {"special": true, "style": "crowned"}}', false, 114, 'home');

-- Every room's surfaces name its own projects.
do $$
begin
  if exists (
    select 1 from public.world_rooms r, pg_catalog.jsonb_each_text(r.surfaces) s(key, project)
    where s.key not in ('wall', 'floor', 'textile', 'window', 'lamp', 'fire', 'stove')
       or not exists (select 1 from public.world_house_projects p where p.id = s.project and p.area = r.id)
  ) then
    raise exception 'world_rooms.surfaces names an unknown surface or project';
  end if;
end;
$$;

-- Worlds that exist already get their living room now (the rest opens as it comes).
do $$
declare
  w uuid;
begin
  for w in select x.space_id from public.worlds x loop
    perform public.world_house_open_rooms(w);
  end loop;
end;
$$;
