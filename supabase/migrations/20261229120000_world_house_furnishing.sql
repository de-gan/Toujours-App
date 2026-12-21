-- Our Little World: furnishing the shared house.
--
-- A catalog of furniture and decorations bought with the world's dewdrops,
-- placed by either partner on each room's grids (the floor, the back wall,
-- a rug layer, the window, and spots on furniture and fixtures), turned,
-- recoloured with curated materials, moved, swapped and put away. A room's
-- arrangement is saved whole from the editor's draft against the room's
-- version: if the other partner saved meanwhile, the save is refused
-- (conflict) and nothing is overwritten.
--
-- Placement rules live here and are checked under the world's row lock:
-- bounds, the cells each room's fixtures take (door, hearth, range,
-- windows, the slope of the roof), collisions, pieces that must stand
-- against the wall, tall pieces covering the wall behind them, surface
-- spots and their parents, the one window slot, and materials of the right
-- family that are unlocked. The client runs the same rules only to light
-- valid cells (features/world/house/grid.ts).
--
-- The furniture each room's renovation restores (the living room's
-- armchair and bookshelf, the kitchen table and its chairs, the plate rack,
-- the bed) becomes furnishings when that step is done, placed where it
-- stood, so every arrangement can change. Decorating a room opens with
-- that step (world_rooms.grid.project).
--
-- Seasonal pieces use a new requirement key, `months`: buyable every year
-- in their months, kept for good once bought. No XP (decision H-9).

-- ============================================================ 1. Rules

create or replace function public.world_requirement_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when pg_catalog.jsonb_typeof(p) <> 'object' then false
    else (select count(*) from pg_catalog.jsonb_object_keys(p) k where k not in ('level', 'achievements', 'projects', 'discoveries', 'months')) = 0
      and case when not p ? 'level' then true
               when pg_catalog.jsonb_typeof(p -> 'level') <> 'number' then false
               else (p ->> 'level')::numeric between 1 and 100 end
      and case when not p ? 'achievements' then true else pg_catalog.jsonb_typeof(p -> 'achievements') = 'array' end
      and case when not p ? 'projects' then true else pg_catalog.jsonb_typeof(p -> 'projects') = 'array' end
      and case when not p ? 'discoveries' then true else pg_catalog.jsonb_typeof(p -> 'discoveries') = 'array' end
      and case when not p ? 'months' then true
               when pg_catalog.jsonb_typeof(p -> 'months') <> 'array' then false
               else not exists (
                 select 1 from pg_catalog.jsonb_array_elements(p -> 'months') m
                 where pg_catalog.jsonb_typeof(m) <> 'number' or (m #>> '{}')::numeric not between 1 and 12) end
  end;
$$;

-- Met, as before, and in one of its months (the space's own calendar).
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
     and (not p_requirement ? 'months'
          or pg_catalog.date_part('month', public.space_today(p_space))::int in (
               select (m #>> '{}')::int from pg_catalog.jsonb_array_elements(p_requirement -> 'months') m))
  from public.worlds w
  where w.space_id = p_space;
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
               'projects_done', 'rooms_restored', 'fires_lit', 'furnishings_bought');
$$;

alter table public.world_events drop constraint world_events_kind_check;
alter table public.world_events add constraint world_events_kind_check check (kind in (
  'world_created', 'planted', 'watered', 'bloomed', 'flourished', 'moved', 'removed', 'dew_collected',
  'purchased', 'arranged', 'level_up', 'achievement', 'star_earned', 'star_updated', 'sky_saved',
  'challenge_completed', 'discovered', 'celestial_found', 'constellation_updated',
  'puzzle_solved', 'cosmetic_bought', 'cosmetic_used',
  'room_opened', 'renovation_started', 'renovated', 'room_restored', 'house_finished', 'fire_lit',
  'furnishing_bought', 'house_arranged'));

-- ============================================================ 2. Catalog

-- Each room's grids, in cells (the drawing's geometry is scene/house.ts; a
-- unit test checks the two agree):
--   floor {cols, rows}, wall {cols, rows};
--   blocked {floor: [[c, r]…], wall: [[c, r]…]}: taken by fixtures for good;
--   until [{project, floor?, wall?}]: taken until that step is done;
--   shelves {id: {spots, project}}: the mantel, a sill, the worktop;
--   window: whether curtains can hang; project: the step decorating opens with.
alter table public.world_rooms add column grid jsonb not null default '{}' check (pg_catalog.jsonb_typeof(grid) = 'object');

-- What a renovation step gives, placed where it stood: [{type, layer, col, row, flipped?}].
alter table public.world_house_projects add column gives jsonb not null default '[]' check (pg_catalog.jsonb_typeof(gives) = 'array');

-- Materials: curated colours in families. Changing one is free; some open later.
create table public.world_swatches (
  id          text     primary key check (public.world_id_valid(id)),
  family      text     not null check (family in ('wood', 'fabric', 'paint', 'metal', 'ceramic')),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  sort        smallint not null
);

create table public.world_furnishing_types (
  id          text     primary key check (public.world_id_valid(id)),
  category    text     not null check (category in (
                'sofa', 'armchair', 'table', 'shelving', 'cabinet', 'lamp', 'rug', 'art', 'mirror', 'clock',
                'chair', 'tableware', 'appliance', 'bed', 'dresser', 'wardrobe', 'curtains',
                'vase', 'candles', 'books', 'plant', 'decor', 'seasonal')),
  -- floor and rug: w × d floor cells; wall: w × d wall cells (d is the height);
  -- surface: on a spot; window: the room's one window slot.
  layer       text     not null check (layer in ('floor', 'rug', 'wall', 'surface', 'window')),
  w           smallint not null default 1 check (w between 1 and 6),
  d           smallint not null default 1 check (d between 1 and 3),
  -- Stands against the back wall (back row only).
  backed      boolean  not null default false,
  -- So tall it covers the lower row of the wall behind it.
  tall        boolean  not null default false,
  -- Can face the other way (mirrored).
  flip        boolean  not null default false,
  -- Spots on it for surface pieces.
  surfaces    smallint not null default 0 check (surfaces between 0 and 4),
  -- Lit with the room's lamp.
  glow        boolean  not null default false,
  -- Its material parts and their families: {"primary": "fabric", "secondary": "wood"}.
  materials   jsonb    not null default '{}' check (pg_catalog.jsonb_typeof(materials) = 'object'),
  rooms       text[],
  cost        integer  not null check (cost between 0 and 100000),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  sort        smallint not null,
  constraint world_furnishing_types_shape check (
    (layer in ('floor', 'rug', 'wall') or (w = 1 and d = 1 and not backed and not tall and surfaces = 0))
    and (layer = 'floor' or not (backed or tall))
    and (layer in ('floor', 'wall') or surfaces = 0))
);

-- ============================================================ 3. State

-- A piece the world owns: in a room (placed) or in storage (all placement null).
create table public.world_furnishings (
  id          uuid        primary key default gen_random_uuid(),
  space_id    uuid        not null references public.worlds (space_id) on delete cascade,
  type_id     text        not null references public.world_furnishing_types (id),
  room_id     text        references public.world_rooms (id),
  layer       text        check (layer in ('floor', 'rug', 'wall', 'surface', 'window')),
  col         smallint    check (col between 0 and 40),
  "row"       smallint    check ("row" between 0 and 10),
  flipped     boolean     not null default false,
  parent_id   uuid,
  shelf       text        check (shelf is null or public.world_id_valid(shelf)),
  spot        smallint    check (spot between 0 and 9),
  materials   jsonb       not null default '{}' check (pg_catalog.jsonb_typeof(materials) = 'object'),
  acquired_by uuid        references auth.users (id) on delete set null,
  acquired_at timestamptz not null default now(),
  placed_by   uuid        references auth.users (id) on delete set null,
  placed_at   timestamptz,
  constraint world_furnishings_space_id unique (space_id, id),
  foreign key (space_id, parent_id) references public.world_furnishings (space_id, id),
  constraint world_furnishings_shape check (
    case
      when room_id is null then layer is null and col is null and "row" is null and parent_id is null and shelf is null and spot is null
      when layer in ('floor', 'rug', 'wall') then col is not null and "row" is not null and parent_id is null and shelf is null and spot is null
      when layer = 'surface' then col is null and "row" is null and spot is not null and ((parent_id is null) <> (shelf is null))
      when layer = 'window' then col is null and "row" is null and parent_id is null and shelf is null and spot is null
      else false
    end)
);
create index world_furnishings_space_idx on public.world_furnishings (space_id, room_id);
create index world_furnishings_type_idx on public.world_furnishings (type_id);
create index world_furnishings_room_idx on public.world_furnishings (room_id);
create index world_furnishings_parent_idx on public.world_furnishings (space_id, parent_id) where parent_id is not null;
create unique index world_furnishings_window on public.world_furnishings (space_id, room_id) where layer = 'window';
create unique index world_furnishings_parent_spot on public.world_furnishings (space_id, parent_id, spot) where parent_id is not null;
create unique index world_furnishings_shelf_spot on public.world_furnishings (space_id, room_id, shelf, spot) where shelf is not null;

-- Each room's arrangement version (the editor saves against it) and the
-- arrangement before the last save (the editor can go back to it).
alter table public.world_house_rooms add column version integer not null default 0;
alter table public.world_house_rooms add column previous jsonb not null default '[]' check (pg_catalog.jsonb_typeof(previous) = 'array');

do $$
declare
  t text;
begin
  foreach t in array array['world_swatches', 'world_furnishing_types'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can read the world catalog" on public.%I for select to authenticated using (true)', t);
  end loop;
  alter table public.world_furnishings enable row level security;
  revoke all on public.world_furnishings from anon, authenticated;
  grant select on public.world_furnishings to authenticated;
  create policy "Members can view their world" on public.world_furnishings for select to authenticated using (public.is_space_member(space_id));
end;
$$;

-- ============================================================ 4. Engine
-- Internal: no grants. Callers hold the world-row lock (world_begin).

-- A draft arrangement, read against the world's own pieces and their types.
create function public.world_house_draft(p_space uuid, p_items jsonb)
returns table (
  id uuid, layer text, col int, "row" int, flipped boolean, parent uuid, shelf text, spot int, materials jsonb,
  known boolean, f_room text, type_id text, t_layer text, w int, d int, backed boolean, tall boolean, flip boolean,
  surfaces int, t_materials jsonb, rooms text[])
language sql
stable
set search_path = ''
as $$
  select x.id, x.layer, x.col, x."row", coalesce(x.flipped, false), x.parent, x.shelf, x.spot, coalesce(x.materials, '{}'::jsonb),
         f.id is not null, f.room_id, t.id, t.layer, t.w, t.d, t.backed, t.tall, t.flip, t.surfaces, t.materials, t.rooms
  from pg_catalog.jsonb_to_recordset(p_items)
         as x(id uuid, layer text, col int, "row" int, flipped boolean, parent uuid, shelf text, spot int, materials jsonb)
  left join public.world_furnishings f on f.space_id = p_space and f.id = x.id
  left join public.world_furnishing_types t on t.id = f.type_id;
$$;

-- Every cell a draft's pieces take: on the floor, on the rug layer, on the
-- wall; and the wall's lower row behind a tall piece in the back row.
create function public.world_house_cells(p_space uuid, p_items jsonb)
returns table (id uuid, plane text, c int, r int)
language sql
stable
set search_path = ''
as $$
  select x.id, x.layer, x.col + i, x."row" + j
  from public.world_house_draft(p_space, p_items) x,
       pg_catalog.generate_series(0, x.w - 1) i,
       pg_catalog.generate_series(0, x.d - 1) j
  where x.layer in ('floor', 'rug', 'wall')
  union all
  select x.id, 'wall', x.col + i, 1
  from public.world_house_draft(p_space, p_items) x,
       pg_catalog.generate_series(0, x.w - 1) i
  where x.layer = 'floor' and x.tall and x."row" = 0;
$$;

-- The cells a room's fixtures take now: for good, and until a step is done.
create function public.world_house_blocked(p_space uuid, p_room text)
returns table (plane text, c int, r int)
language sql
stable
set search_path = ''
as $$
  select p.plane, (e ->> 0)::int, (e ->> 1)::int
  from public.world_rooms x,
       (values ('floor'), ('wall')) p(plane),
       pg_catalog.jsonb_array_elements(coalesce(x.grid -> 'blocked' -> p.plane, '[]'::jsonb)) e
  where x.id = p_room
  union all
  select p.plane, (e ->> 0)::int, (e ->> 1)::int
  from public.world_rooms x,
       pg_catalog.jsonb_array_elements(coalesce(x.grid -> 'until', '[]'::jsonb)) u,
       (values ('floor'), ('wall')) p(plane),
       pg_catalog.jsonb_array_elements(coalesce(u -> p.plane, '[]'::jsonb)) e
  where x.id = p_room
    and not exists (
      select 1 from public.world_house_progress h
      where h.space_id = p_space and h.project_id = u ->> 'project' and h.ready_at <= now());
$$;

-- Whether a step is done and ready.
create function public.world_house_done(p_space uuid, p_project text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_project is null or exists (
    select 1 from public.world_house_progress h
    where h.space_id = p_space and h.project_id = p_project and h.ready_at <= now());
$$;

-- Refuses a draft arrangement of a room that breaks any rule (world_fail).
create function public.world_house_check(p_space uuid, p_room text, p_items jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  g jsonb;
begin
  select x.grid into g from public.world_rooms x where x.id = p_room;

  if pg_catalog.jsonb_typeof(p_items) <> 'array' or pg_catalog.jsonb_array_length(p_items) > 120
     or pg_catalog.length(p_items::text) > 32768
     or exists (select 1 from pg_catalog.jsonb_array_elements(p_items) e where pg_catalog.jsonb_typeof(e) <> 'object') then
    perform public.world_fail('invalid_input');
  end if;
  begin
    perform count(*) from public.world_house_draft(p_space, p_items);
  exception when others then
    perform public.world_fail('invalid_input');
  end;

  -- Each piece once, the world's own, here or in storage.
  if exists (select 1 from public.world_house_draft(p_space, p_items) x where x.id is null)
     or exists (select x.id from public.world_house_draft(p_space, p_items) x group by x.id having count(*) > 1) then
    perform public.world_fail('invalid_input');
  end if;
  if exists (select 1 from public.world_house_draft(p_space, p_items) x where not x.known or (x.f_room is not null and x.f_room <> p_room)) then
    perform public.world_fail('not_found');
  end if;

  -- Its layer, its room, its facing, its shape.
  if exists (
    select 1 from public.world_house_draft(p_space, p_items) x
    where x.layer is distinct from x.t_layer
       or (x.flipped and not x.flip)
       or pg_catalog.jsonb_typeof(x.materials) <> 'object'
       or case
            when x.layer in ('floor', 'rug', 'wall') then x.col is null or x."row" is null or x.parent is not null or x.shelf is not null or x.spot is not null
            when x.layer = 'surface' then x.col is not null or x."row" is not null or x.spot is null or ((x.parent is null) = (x.shelf is null))
            else x.col is not null or x."row" is not null or x.parent is not null or x.shelf is not null or x.spot is not null
          end) then
    perform public.world_fail('invalid_input');
  end if;
  if exists (select 1 from public.world_house_draft(p_space, p_items) x where x.rooms is not null and not (p_room = any (x.rooms))) then
    perform public.world_fail('not_eligible');
  end if;

  -- Inside the grid, against the wall when it must be, clear of the fixtures.
  if exists (
    select 1 from public.world_house_draft(p_space, p_items) x
    where (x.layer in ('floor', 'rug')
           and (x.col < 0 or x."row" < 0 or x.col + x.w > (g #>> '{floor,cols}')::int or x."row" + x.d > (g #>> '{floor,rows}')::int))
       or (x.layer = 'wall'
           and (x.col < 0 or x."row" < 0 or x.col + x.w > (g #>> '{wall,cols}')::int or x."row" + x.d > (g #>> '{wall,rows}')::int))) then
    perform public.world_fail('invalid_slot');
  end if;
  if exists (select 1 from public.world_house_draft(p_space, p_items) x where x.backed and x."row" <> 0) then
    perform public.world_fail('not_eligible');
  end if;
  if exists (
    select 1
    from public.world_house_cells(p_space, p_items) c
    join public.world_house_blocked(p_space, p_room) b
      on b.c = c.c and b.r = c.r and (b.plane = c.plane or (c.plane = 'rug' and b.plane = 'floor'))) then
    perform public.world_fail('invalid_slot');
  end if;

  -- Nothing on top of anything else (rugs only collide with rugs).
  if exists (
    select 1 from public.world_house_cells(p_space, p_items) c
    group by c.plane, c.c, c.r having count(distinct c.id) > 1) then
    perform public.world_fail('slot_taken');
  end if;

  -- One pair of curtains, at a restored window that can take them.
  if (select count(*) from public.world_house_draft(p_space, p_items) x where x.layer = 'window') > 1 then
    perform public.world_fail('slot_taken');
  end if;
  if exists (select 1 from public.world_house_draft(p_space, p_items) x where x.layer = 'window') then
    if not coalesce((g ->> 'window')::boolean, false) then
      perform public.world_fail('not_eligible');
    end if;
    if not public.world_house_ready(p_space, p_room, 'window') then
      perform public.world_fail('locked');
    end if;
  end if;

  -- Surface pieces: on a spot of a piece placed here, or of a fixture's shelf.
  if exists (
    select 1 from public.world_house_draft(p_space, p_items) x
    left join public.world_house_draft(p_space, p_items) p on p.id = x.parent
    where x.layer = 'surface'
      and (x.spot < 0
           or (x.parent is not null and (p.id is null or p.layer not in ('floor', 'wall') or x.spot >= p.surfaces))
           or (x.shelf is not null and (not (g -> 'shelves') ? x.shelf or x.spot >= (g #>> array['shelves', x.shelf, 'spots'])::int)))) then
    perform public.world_fail('invalid_slot');
  end if;
  if exists (
    select 1 from public.world_house_draft(p_space, p_items) x
    where x.shelf is not null and not public.world_house_done(p_space, g #>> array['shelves', x.shelf, 'project'])) then
    perform public.world_fail('locked');
  end if;
  if exists (
    select 1 from public.world_house_draft(p_space, p_items) x
    where x.layer = 'surface'
    group by coalesce(x.parent::text, 'shelf:' || x.shelf), x.spot having count(*) > 1) then
    perform public.world_fail('slot_taken');
  end if;

  -- Materials: only the piece's own parts, each a swatch of its family, open to you.
  if exists (
    select 1
    from public.world_house_draft(p_space, p_items) x,
         pg_catalog.jsonb_each(x.materials) m(part, swatch)
    left join public.world_swatches s on s.id = m.swatch #>> '{}'
    where not (x.t_materials ? m.part) or s.id is null or s.family <> x.t_materials ->> m.part) then
    perform public.world_fail('not_eligible');
  end if;
  if exists (
    select 1
    from public.world_house_draft(p_space, p_items) x,
         pg_catalog.jsonb_each(x.materials) m(part, swatch)
    join public.world_swatches s on s.id = m.swatch #>> '{}'
    where not public.world_requirement_met(p_space, s.requirement)) then
    perform public.world_fail('locked');
  end if;
end;
$$;

-- What a renovation step gives: placed where it stood, in its room.
create function public.world_house_give(p_space uuid, p_actor uuid, p_project text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  j record;
  g jsonb;
begin
  select x.area, x.gives into j from public.world_house_projects x where x.id = p_project;
  if j.gives is null or pg_catalog.jsonb_array_length(j.gives) = 0 then
    return;
  end if;
  for g in select * from pg_catalog.jsonb_array_elements(j.gives) loop
    insert into public.world_furnishings (space_id, type_id, room_id, layer, col, "row", flipped, acquired_by, placed_by, placed_at)
    values (p_space, g ->> 'type', j.area, g ->> 'layer', (g ->> 'col')::int, (g ->> 'row')::int,
            coalesce((g ->> 'flipped')::boolean, false), p_actor, p_actor, now());
  end loop;
  insert into public.world_house_rooms (space_id, room_id, version) values (p_space, j.area, 1)
  on conflict (space_id, room_id) do update set version = public.world_house_rooms.version + 1;
end;
$$;

-- world_house_complete, as before, and giving the step's furniture.
create or replace function public.world_house_complete(p_space uuid, p_actor uuid, p_project text)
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
  perform public.world_house_give(p_space, p_actor, p_project);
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

-- The house as its members see it, now with its furnishings.
create or replace function public.world_snapshot_house(p_space uuid)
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
        'fire_until', h.fire_lit_at + pg_catalog.make_interval(hours => coalesce((public.world_setting('hearth') ->> 'burn_hours')::int, 3)),
        'version', coalesce(h.version, 0),
        'previous', coalesce(h.previous, '[]'::jsonb))
        order by x.sort)
      from public.world_rooms x
      left join public.world_house_rooms h on h.space_id = p_space and h.room_id = x.id), '[]'::jsonb),
    'progress', coalesce((
      select jsonb_agg(jsonb_build_object(
        'project', h.project_id, 'by', h.done_by, 'at', h.done_at, 'ready_at', h.ready_at, 'ready', h.ready_at <= now())
        order by h.done_at, h.project_id)
      from public.world_house_progress h where h.space_id = p_space), '[]'::jsonb),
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
    'finishes_open', coalesce((
      select jsonb_agg(c.id order by c.sort)
      from public.world_cosmetics c
      where c.slot <> 'cottage' and public.world_requirement_met(p_space, c.requirement)), '[]'::jsonb),
    'furnishings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'type', f.type_id, 'room', f.room_id, 'layer', f.layer, 'col', f.col, 'row', f."row",
        'flipped', f.flipped, 'parent', f.parent_id, 'shelf', f.shelf, 'spot', f.spot, 'materials', f.materials,
        'by', f.acquired_by, 'at', f.acquired_at, 'placed_by', f.placed_by, 'placed_at', f.placed_at)
        order by f.acquired_at, f.id)
      from public.world_furnishings f where f.space_id = p_space), '[]'::jsonb),
    'furnishings_open', coalesce((
      select jsonb_agg(t.id order by t.sort)
      from public.world_furnishing_types t
      where public.world_requirement_met(p_space, t.requirement)), '[]'::jsonb),
    'swatches_open', coalesce((
      select jsonb_agg(s.id order by s.sort)
      from public.world_swatches s
      where public.world_requirement_met(p_space, s.requirement)), '[]'::jsonb)
  );
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'world_requirement_valid(jsonb)', 'world_requirement_met(uuid, jsonb)', 'world_counter_valid(text)',
    'world_house_draft(uuid, jsonb)', 'world_house_cells(uuid, jsonb)', 'world_house_blocked(uuid, text)',
    'world_house_done(uuid, text)', 'world_house_check(uuid, text, jsonb)', 'world_house_give(uuid, uuid, text)',
    'world_house_complete(uuid, uuid, text)', 'world_snapshot_house(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

-- ============================================================ 5. Actions

-- Buys a piece: paid from the world's dewdrops, into storage.
create function public.house_buy(p_type text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  t       record;
  v_id    uuid;
begin
  select x.id, x.cost, x.requirement into t from public.world_furnishing_types x where x.id = p_type;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if not public.world_requirement_met(v_space, t.requirement) then
    perform public.world_fail('locked');
  end if;
  if (select count(*) from public.world_furnishings f where f.space_id = v_space) >= 300 then
    perform public.world_fail('not_eligible');
  end if;
  perform public.world_spend(v_space, v_uid, t.cost, 'purchase', t.id);
  insert into public.world_furnishings (space_id, type_id, acquired_by) values (v_space, t.id, v_uid)
  returning id into v_id;
  perform public.world_event(v_space, v_uid, 'furnishing_bought', t.id, jsonb_build_object('id', v_id));
  perform public.world_bump(v_space, v_uid, 'furnishings_bought', 1, false);
  return public.world_snapshot(v_space);
end;
$$;

-- Saves a room's whole arrangement from the editor: every piece that stays
-- or comes into the room, where, which way, in which materials. Pieces
-- that were here and aren't listed go to storage (with whatever stood on
-- them). Refused whole if the room changed since `p_version` (conflict) or
-- any rule is broken; the arrangement it replaces is kept as `previous`.
create function public.house_arrange(p_room text, p_version integer, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_room  record;
  v_prev  jsonb;
  v_next  jsonb;
begin
  select x.id, x.requirement, x.grid into v_room from public.world_rooms x where x.id = p_room;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if p_version is null or p_items is null then
    perform public.world_fail('invalid_input');
  end if;
  if not public.world_requirement_met(v_space, v_room.requirement)
     or not public.world_house_done(v_space, v_room.grid ->> 'project') then
    perform public.world_fail('locked');
  end if;
  if coalesce((select h.version from public.world_house_rooms h where h.space_id = v_space and h.room_id = p_room), 0) <> p_version then
    perform public.world_fail('conflict');
  end if;

  perform public.world_house_check(v_space, p_room, p_items);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', f.id, 'layer', f.layer, 'col', f.col, 'row', f."row", 'flipped', f.flipped,
           'parent', f.parent_id, 'shelf', f.shelf, 'spot', f.spot, 'materials', f.materials) order by f.id), '[]'::jsonb)
  into v_prev
  from public.world_furnishings f where f.space_id = v_space and f.room_id = p_room;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'layer', x.layer, 'col', x.col, 'row', x."row", 'flipped', x.flipped,
           'parent', x.parent, 'shelf', x.shelf, 'spot', x.spot, 'materials', x.materials) order by x.id), '[]'::jsonb)
  into v_next
  from public.world_house_draft(v_space, p_items) x;

  if v_prev = v_next then
    return public.world_snapshot(v_space);
  end if;

  -- Clear first (so pieces can trade places), then set what the draft says.
  -- A piece keeps who placed it unless it moved.
  update public.world_furnishings f
  set room_id = null, layer = null, col = null, "row" = null, parent_id = null, shelf = null, spot = null
  where f.space_id = v_space
    and (f.room_id = p_room or f.id in (select x.id from public.world_house_draft(v_space, p_items) x));
  update public.world_furnishings f
  set room_id = p_room, layer = x.layer, col = x.col, "row" = x."row", flipped = x.flipped,
      parent_id = x.parent, shelf = x.shelf, spot = x.spot, materials = x.materials,
      placed_by = case when exists (
                    select 1 from pg_catalog.jsonb_array_elements(v_prev) e
                    where (e ->> 'id')::uuid = x.id
                      and (e - 'materials') = (jsonb_build_object('id', x.id, 'layer', x.layer, 'col', x.col, 'row', x."row",
                            'flipped', x.flipped, 'parent', x.parent, 'shelf', x.shelf, 'spot', x.spot)))
                  then f.placed_by else v_uid end,
      placed_at = case when exists (
                    select 1 from pg_catalog.jsonb_array_elements(v_prev) e
                    where (e ->> 'id')::uuid = x.id
                      and (e - 'materials') = (jsonb_build_object('id', x.id, 'layer', x.layer, 'col', x.col, 'row', x."row",
                            'flipped', x.flipped, 'parent', x.parent, 'shelf', x.shelf, 'spot', x.spot)))
                  then f.placed_at else now() end
  from public.world_house_draft(v_space, p_items) x
  where f.space_id = v_space and f.id = x.id;

  insert into public.world_house_rooms (space_id, room_id, version, previous) values (v_space, p_room, 1, v_prev)
  on conflict (space_id, room_id) do update set version = public.world_house_rooms.version + 1, previous = excluded.previous;
  perform public.world_event(v_space, v_uid, 'house_arranged', p_room,
    jsonb_build_object('pieces', pg_catalog.jsonb_array_length(v_next)));
  return public.world_snapshot(v_space);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['house_buy(text)', 'house_arrange(text, integer, jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- ============================================================ Catalog data

-- The rooms' grids. Floor 12 × 3 cells, wall 12 × 2 (see scene/house.ts).
update public.world_rooms set grid = '{"floor":{"cols":12,"rows":3},"wall":{"cols":12,"rows":2},"project":"living-armchair","window":true,"blocked":{"floor":[[0,0],[1,0],[4,0],[5,0],[6,0]],"wall":[[0,1],[1,1],[4,0],[5,0],[6,0],[4,1],[5,1],[6,1],[7,0],[8,0],[9,0],[10,0],[8,1],[9,1],[10,1]]},"until":[],"shelves":{"mantel":{"spots":3,"project":"living-hearth-1"},"sill":{"spots":1,"project":"living-window"}}}' where id = 'living';
update public.world_rooms set grid = '{"floor":{"cols":12,"rows":3},"wall":{"cols":12,"rows":2},"project":"kitchen-table","window":true,"blocked":{"floor":[[0,0],[1,0],[2,0],[3,0],[4,0],[5,0],[6,0],[8,0],[9,0]],"wall":[[0,1],[1,1],[2,0],[3,0],[4,0],[2,1],[3,1],[4,1],[5,1],[6,1],[6,0],[8,0],[9,0],[8,1],[9,1]]},"until":[{"project":"kitchen-details","wall":[[10,0],[11,0],[10,1],[11,1]]}],"shelves":{"worktop":{"spots":2,"project":"kitchen-walls-1"},"sill":{"spots":1,"project":"kitchen-window"}}}' where id = 'kitchen';
update public.world_rooms set grid = '{"floor":{"cols":12,"rows":3},"wall":{"cols":12,"rows":2},"project":"bedroom-bed","window":true,"blocked":{"floor":[[0,0],[1,0],[2,0],[3,0],[8,0]],"wall":[[0,0],[1,0],[2,0],[9,0],[10,0],[11,0],[0,1],[11,1],[1,1],[2,1],[3,1],[3,0],[5,0],[6,0],[5,1],[6,1],[8,1]]},"until":[],"shelves":{}}' where id = 'bedroom';

-- The living room's and the bedroom's fabrics are now each piece's own
-- material; the textile finish stays for the kitchen's café curtain.
update public.world_rooms set surfaces = surfaces - 'textile' where id in ('living', 'bedroom');
update public.world_cosmetics set rooms = array['kitchen'] where slot = 'textile';
delete from public.world_house_finishes where slot = 'textile' and room_id in ('living', 'bedroom');

insert into public.world_swatches (id, family, requirement, sort) values
  ('oak',         'wood',    '{}', 10),
  ('honey-pine',  'wood',    '{}', 11),
  ('walnut',      'wood',    '{}', 12),
  ('limed-ash',   'wood',    '{"level": 2}', 13),
  ('ebony',       'wood',    '{"level": 3}', 14),
  ('oat',         'fabric',  '{}', 20),
  ('rose',        'fabric',  '{}', 21),
  ('moss',        'fabric',  '{}', 22),
  ('cornflower',  'fabric',  '{}', 23),
  ('mustard',     'fabric',  '{"level": 2}', 24),
  ('midnight',    'fabric',  '{"level": 3}', 25),
  ('plum',        'fabric',  '{"achievements": ["first-bloom"]}', 26),
  ('starlight',   'fabric',  '{"achievements": ["star-patterns"]}', 27),
  ('cream',       'paint',   '{}', 30),
  ('sage',        'paint',   '{}', 31),
  ('duck-egg',    'paint',   '{}', 32),
  ('blush',       'paint',   '{}', 33),
  ('charcoal',    'paint',   '{"level": 2}', 34),
  ('twilight',    'paint',   '{"level": 3}', 35),
  ('brass',       'metal',   '{}', 40),
  ('iron',        'metal',   '{}', 41),
  ('copper',      'metal',   '{"level": 2}', 42),
  ('white',       'ceramic', '{}', 50),
  ('celadon',     'ceramic', '{}', 51),
  ('cobalt',      'ceramic', '{}', 52),
  ('terracotta',  'ceramic', '{}', 53);

insert into public.world_furnishing_types (id, category, layer, w, d, backed, tall, flip, surfaces, glow, materials, rooms, cost, requirement, sort) values
  -- the living room
  ('settee-linen',       'sofa',      'floor',   2, 1, false, false, false, 0, false, '{"primary": "fabric", "secondary": "wood"}',  '{living,bedroom}', 55,  '{}', 10),
  ('sofa-camelback',     'sofa',      'floor',   3, 1, false, false, false, 0, false, '{"primary": "fabric", "secondary": "wood"}',  '{living}',         85,  '{"level": 2}', 11),
  ('sofa-chesterfield',  'sofa',      'floor',   3, 1, false, false, false, 0, false, '{"primary": "fabric", "secondary": "wood"}',  '{living}',         120, '{"achievements": ["handy-pair"]}', 12),
  ('armchair-wingback',  'armchair',  'floor',   2, 1, false, false, true,  0, false, '{"primary": "fabric", "secondary": "wood"}',  '{living,bedroom}', 50,  '{}', 13),
  ('armchair-cane',      'armchair',  'floor',   2, 1, false, false, true,  0, false, '{"primary": "wood", "secondary": "fabric"}',  '{living,bedroom}', 45,  '{"level": 2}', 14),
  ('table-coffee',       'table',     'floor',   2, 1, false, false, false, 2, false, '{"primary": "wood"}',                         '{living}',         35,  '{}', 15),
  ('table-side',         'table',     'floor',   1, 1, false, false, false, 1, false, '{"primary": "wood"}',                         '{living,bedroom}', 20,  '{}', 16),
  ('bookshelf-tall',     'shelving',  'floor',   2, 1, true,  true,  false, 0, false, '{"primary": "wood"}',                         '{living,bedroom}', 55,  '{}', 17),
  ('cabinet-record',     'cabinet',   'floor',   2, 1, true,  false, false, 2, false, '{"primary": "wood", "secondary": "metal"}',   '{living}',         50,  '{"level": 3}', 18),
  ('lamp-floor',         'lamp',      'floor',   1, 1, false, false, false, 0, true,  '{"primary": "metal", "secondary": "fabric"}', '{living,bedroom}', 35,  '{}', 19),
  ('rug-braided',        'rug',       'rug',     3, 2, false, false, false, 0, false, '{"primary": "fabric", "secondary": "fabric"}', null,             30,  '{}', 20),
  ('rug-runner',         'rug',       'rug',     4, 1, false, false, false, 0, false, '{"primary": "fabric", "secondary": "fabric"}', null,             45,  '{"level": 3}', 21),
  ('lamp-sconce',        'lamp',      'wall',    1, 1, false, false, false, 0, true,  '{"primary": "metal"}',                        null,               30,  '{}', 22),
  ('painting-meadow',    'art',       'wall',    2, 1, false, false, false, 0, false, '{"primary": "wood"}',                         null,               40,  '{}', 23),
  ('painting-still-life','art',       'wall',    1, 1, false, false, false, 0, false, '{"primary": "wood"}',                         null,               30,  '{}', 24),
  ('mirror-gilt',        'mirror',    'wall',    1, 1, false, false, false, 0, false, '{"primary": "metal"}',                        '{living,bedroom}', 55,  '{"level": 3}', 25),
  ('clock-wall',         'clock',     'wall',    1, 1, false, false, false, 0, false, '{"primary": "wood"}',                         null,               30,  '{}', 26),
  -- the kitchen and dining
  ('table-farmhouse',    'table',     'floor',   4, 1, false, false, false, 3, false, '{"primary": "wood", "secondary": "fabric"}',  '{kitchen}',        70,  '{}', 30),
  ('table-bistro',       'table',     'floor',   2, 1, false, false, false, 1, false, '{"primary": "paint"}',                        '{kitchen,living}', 40,  '{}', 31),
  ('chair-ladderback',   'chair',     'floor',   1, 1, false, false, true,  0, false, '{"primary": "wood", "secondary": "fabric"}',  '{kitchen,living,bedroom}', 20, '{}', 32),
  ('chair-spindle',      'chair',     'floor',   1, 1, false, false, true,  0, false, '{"primary": "paint"}',                        '{kitchen,living}', 25,  '{"level": 2}', 33),
  ('dresser-painted',    'cabinet',   'floor',   2, 1, true,  true,  false, 2, false, '{"primary": "paint", "secondary": "ceramic"}','{kitchen,living}', 80,  '{"level": 3}', 34),
  ('cabinet-kitchen',    'cabinet',   'floor',   2, 1, true,  false, false, 2, false, '{"primary": "paint", "secondary": "wood"}',   '{kitchen}',        55,  '{}', 35),
  ('shelf-wall',         'shelving',  'wall',    2, 1, false, false, false, 2, false, '{"primary": "wood"}',                         null,               25,  '{}', 36),
  ('plate-rack',         'shelving',  'wall',    2, 2, false, false, false, 0, false, '{"primary": "wood", "secondary": "ceramic"}', '{kitchen,living}', 40,  '{}', 37),
  ('rail-copper',        'decor',     'wall',    2, 1, false, false, false, 0, false, '{"primary": "metal"}',                        '{kitchen}',        35,  '{"level": 2}', 38),
  ('trolley-herbs',      'decor',     'floor',   1, 1, false, false, false, 0, false, '{"primary": "metal", "secondary": "ceramic"}', '{kitchen}',       35,  '{}', 39),
  -- the bedroom
  ('bed-brass',          'bed',       'floor',   4, 2, true,  false, false, 0, false, '{"primary": "metal", "secondary": "fabric"}', '{bedroom}',        90,  '{}', 50),
  ('bed-carved',         'bed',       'floor',   4, 2, true,  false, false, 0, false, '{"primary": "wood", "secondary": "fabric"}',  '{bedroom}',        110, '{"level": 4}', 51),
  ('bedside-table',      'table',     'floor',   1, 1, false, false, false, 1, false, '{"primary": "wood"}',                         '{bedroom,living}', 25,  '{}', 52),
  ('dresser-chest',      'dresser',   'floor',   2, 1, true,  false, false, 2, false, '{"primary": "wood", "secondary": "metal"}',   '{bedroom,living}', 60,  '{}', 53),
  ('wardrobe-painted',   'wardrobe',  'floor',   2, 1, true,  true,  false, 0, false, '{"primary": "paint", "secondary": "metal"}',  '{bedroom}',        80,  '{"level": 3}', 54),
  ('rug-sheepskin',      'rug',       'rug',     2, 1, false, false, false, 0, false, '{"primary": "fabric"}',                       '{bedroom,living}', 30,  '{}', 55),
  ('chest-blanket',      'cabinet',   'floor',   2, 1, false, false, false, 0, false, '{"primary": "wood", "secondary": "fabric"}',  '{bedroom}',        45,  '{}', 56),
  ('curtains-linen',     'curtains',  'window',  1, 1, false, false, false, 0, false, '{"primary": "fabric"}',                       null,               35,  '{}', 57),
  ('curtains-velvet',    'curtains',  'window',  1, 1, false, false, false, 0, false, '{"primary": "fabric", "secondary": "metal"}', null,               55,  '{"level": 3}', 58),
  -- on tables, shelves, the mantel, the sills
  ('vase-ceramic',       'vase',      'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      null,               15,  '{}', 70),
  ('vase-bud',           'vase',      'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      null,               10,  '{}', 71),
  ('candles',            'candles',   'surface', 1, 1, false, false, false, 0, true,  '{"primary": "metal"}',                        null,               15,  '{}', 72),
  ('books-stack',        'books',     'surface', 1, 1, false, false, false, 0, false, '{"primary": "fabric"}',                       null,               10,  '{}', 73),
  ('clock-mantel',       'clock',     'surface', 1, 1, false, false, false, 0, false, '{"primary": "wood"}',                         null,               30,  '{}', 74),
  ('lamp-table',         'lamp',      'surface', 1, 1, false, false, false, 0, true,  '{"primary": "ceramic", "secondary": "fabric"}', null,             35,  '{}', 75),
  ('teapot',             'tableware', 'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      '{kitchen,living}', 20,  '{}', 76),
  ('bowl-fruit',         'tableware', 'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      '{kitchen,living}', 15,  '{}', 77),
  ('table-setting',      'tableware', 'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      '{kitchen}',        20,  '{}', 78),
  ('kettle',             'appliance', 'surface', 1, 1, false, false, false, 0, false, '{"primary": "metal"}',                        '{kitchen}',        25,  '{}', 79),
  ('canisters',          'appliance', 'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      '{kitchen}',        20,  '{}', 80),
  ('plant-trailing',     'plant',     'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      null,               15,  '{}', 81),
  -- standing plants
  ('plant-fern',         'plant',     'floor',   1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      null,               25,  '{}', 85),
  ('plant-olive',        'plant',     'floor',   1, 1, false, false, false, 0, false, '{"primary": "ceramic"}',                      null,               45,  '{"level": 3}', 86),
  -- seasons, finds and the sky
  ('wreath-winter',      'seasonal',  'wall',    1, 1, false, false, false, 0, false, '{}',                                          null,               25,  '{"months": [12, 1, 2]}', 90),
  ('garland-summer',     'seasonal',  'wall',    2, 1, false, false, false, 0, false, '{"primary": "fabric"}',                       null,               30,  '{"months": [6, 7, 8]}', 91),
  ('lantern-star',       'lamp',      'surface', 1, 1, false, false, false, 0, true,  '{"primary": "metal"}',                        null,               40,  '{"achievements": ["star-patterns"]}', 92),
  ('frame-butterfly',    'art',       'wall',    1, 1, false, false, false, 0, false, '{"primary": "wood"}',                         null,               35,  '{"discoveries": ["blue-butterfly"]}', 93),
  ('jar-fireflies',      'decor',     'surface', 1, 1, false, false, false, 0, true,  '{}',                                          null,               30,  '{"achievements": ["night-explorer"]}', 94);

-- What each furniture step gives, where it stood.
update public.world_house_projects set gives =
  '[{"type": "bookshelf-tall", "layer": "floor", "col": 2, "row": 0}, {"type": "armchair-wingback", "layer": "floor", "col": 1, "row": 2}]'
  where id = 'living-armchair';
update public.world_house_projects set gives =
  '[{"type": "table-farmhouse", "layer": "floor", "col": 4, "row": 1}, {"type": "chair-ladderback", "layer": "floor", "col": 3, "row": 1}, {"type": "chair-ladderback", "layer": "floor", "col": 8, "row": 1, "flipped": true}]'
  where id = 'kitchen-table';
update public.world_house_projects set gives =
  '[{"type": "plate-rack", "layer": "wall", "col": 10, "row": 0}]'
  where id = 'kitchen-details';
update public.world_house_projects set gives =
  '[{"type": "bed-brass", "layer": "floor", "col": 4, "row": 0}]'
  where id = 'bedroom-bed';

insert into public.world_achievements (id, counter, threshold, reward, secret, sort, category) values
  ('homemakers', 'furnishings_bought', 8, '{"dew": 30}', false, 115, 'home');

-- Every grid, gift and type agrees with itself.
do $$
begin
  if exists (
    select 1 from public.world_house_projects p, pg_catalog.jsonb_array_elements(p.gives) g
    left join public.world_furnishing_types t on t.id = g ->> 'type'
    where t.id is null or t.layer <> g ->> 'layer' or (t.rooms is not null and not (p.area = any (t.rooms)))) then
    raise exception 'world_house_projects.gives names an unknown type, a wrong layer or a room it cannot go in';
  end if;
  if exists (
    select 1 from public.world_furnishing_types t, pg_catalog.jsonb_each_text(t.materials) m(part, family)
    where m.part not in ('primary', 'secondary') or m.family not in ('wood', 'fabric', 'paint', 'metal', 'ceramic')) then
    raise exception 'world_furnishing_types.materials names an unknown part or family';
  end if;
  if exists (select 1 from public.world_rooms r where not (r.grid ? 'floor' and r.grid ? 'wall' and r.grid ? 'project')) then
    raise exception 'world_rooms.grid is incomplete';
  end if;
end;
$$;

-- Steps already done in existing worlds give their furniture now.
do $$
declare
  h record;
begin
  for h in
    select x.space_id, x.done_by, x.project_id
    from public.world_house_progress x
    join public.world_house_projects p on p.id = x.project_id
    where x.settled and pg_catalog.jsonb_array_length(p.gives) > 0
  loop
    perform public.world_house_give(h.space_id, h.done_by, h.project_id);
  end loop;
end;
$$;
