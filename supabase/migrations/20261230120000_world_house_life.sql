-- Our Little World: life in the shared house.
--
-- Things in the house can be used, not only placed. One small, data-driven
-- interaction system covers furniture and the rooms' own fixtures:
--
--   * world_furnishing_types.actions and world_rooms.actions describe what
--     can be done to a piece or a room, by key: a toggle (a lamp, candles,
--     the window), a choice among options (the room's light), a timed toggle
--     (a pot of tea, warm for two hours), or a choice each partner makes for
--     themselves (their place at the table). house_use and house_set check a
--     value against that description and keep it in a `state` object.
--   * Only what is worth keeping is stored: who switched what, and where it
--     stands. Animations, music and the kettle stay on the screen. Most
--     changes are announced live without a history line (as the lamp is);
--     a few gestures write one (tea made, a place set), at most once in six
--     hours each.
--
-- Flowers come indoors without being cut: any species you have grown to
-- bloom (the collection) can go into a vessel, as often as you like, and
-- the garden is untouched. Vessels hold so many stems of some kinds of
-- flower (lotuses float in a bowl). Some arrangements are recipes, found
-- once each (world_bouquets), and join the collection. This replaces the
-- plan's cut-and-store stems (H-6): no cooldown and no inventory to tend.
--
-- Also: notes on a board by the door (short, edited or taken down by their
-- author, translated once like the jar's notes), the fire put out by hand,
-- and four small keepsakes hidden in the rooms and in the herbarium.
-- No XP (decision H-9).

-- ============================================================ 1. Rules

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
               'projects_done', 'rooms_restored', 'fires_lit', 'furnishings_bought',
               'bouquets_found', 'tables_shared', 'keepsakes_found', 'notes_left');
$$;

alter table public.world_events drop constraint world_events_kind_check;
alter table public.world_events add constraint world_events_kind_check check (kind in (
  'world_created', 'planted', 'watered', 'bloomed', 'flourished', 'moved', 'removed', 'dew_collected',
  'purchased', 'arranged', 'level_up', 'achievement', 'star_earned', 'star_updated', 'sky_saved',
  'challenge_completed', 'discovered', 'celestial_found', 'constellation_updated',
  'puzzle_solved', 'cosmetic_bought', 'cosmetic_used',
  'room_opened', 'renovation_started', 'renovated', 'room_restored', 'house_finished', 'fire_lit',
  'furnishing_bought', 'house_arranged',
  'flowers_arranged', 'bouquet_found', 'note_left', 'tea_made', 'table_set', 'keepsake_found'));

alter table public.world_ledger drop constraint world_ledger_reason_check;
alter table public.world_ledger add constraint world_ledger_reason_check
  check (reason in ('starter', 'daily', 'bloom', 'achievement', 'challenge', 'purchase', 'seed', 'level', 'renovation', 'house'));

alter table public.world_collection drop constraint world_collection_kind_check;
alter table public.world_collection add constraint world_collection_kind_check
  check (kind in ('species', 'decor', 'discovery', 'celestial', 'bouquet', 'keepsake'));

-- What can be done to a piece or a room, by key:
--   {"kind": "toggle"}                      true or false
--   {"kind": "timed", "hours": 2}           true (until now + hours) or false
--   {"kind": "choice", "options": [...]}    one option, or null (the default)
--   {"kind": "mine", "options": [...]}      one option for each partner, or null
-- with "event": a history kind written when it is switched on or chosen, and
-- for a room's fixtures "needs": the surface that must be restored first.
create function public.world_house_actions_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'object'
    and not exists (
      select 1 from pg_catalog.jsonb_each(p) e(k, v)
      where not public.world_id_valid(e.k)
         or pg_catalog.jsonb_typeof(e.v) <> 'object'
         or (select count(*) from pg_catalog.jsonb_object_keys(e.v) x where x not in ('kind', 'options', 'hours', 'event', 'needs')) > 0
         or coalesce(e.v ->> 'kind', '') not in ('toggle', 'timed', 'choice', 'mine')
         or (e.v ->> 'kind' in ('choice', 'mine')) <> (e.v ? 'options')
         or (e.v ? 'options' and (pg_catalog.jsonb_typeof(e.v -> 'options') <> 'array'
               or pg_catalog.jsonb_array_length(e.v -> 'options') not between 2 and 8
               or exists (select 1 from pg_catalog.jsonb_array_elements(e.v -> 'options') o
                          where pg_catalog.jsonb_typeof(o) <> 'string' or not public.world_id_valid(o #>> '{}'))))
         or (e.v ->> 'kind' = 'timed') <> (e.v ? 'hours')
         or (e.v ? 'hours' and (pg_catalog.jsonb_typeof(e.v -> 'hours') <> 'number' or (e.v ->> 'hours')::numeric not between 1 and 24))
         or (e.v ? 'event' and e.v ->> 'event' not in ('tea_made', 'table_set'))
         or (e.v ? 'needs' and pg_catalog.jsonb_typeof(e.v -> 'needs') <> 'string'));
$$;

-- Whether a value suits an action's description (null clears a choice).
create function public.world_house_value_ok(p_spec jsonb, p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_spec ->> 'kind'
    when 'toggle' then coalesce(pg_catalog.jsonb_typeof(p_value) = 'boolean', false)
    when 'timed'  then coalesce(pg_catalog.jsonb_typeof(p_value) = 'boolean', false)
    when 'choice' then p_value is null or p_value = 'null'::jsonb
                       or (pg_catalog.jsonb_typeof(p_value) = 'string' and (p_spec -> 'options') ? (p_value #>> '{}'))
    when 'mine'   then p_value is null or p_value = 'null'::jsonb
                       or (pg_catalog.jsonb_typeof(p_value) = 'string' and (p_spec -> 'options') ? (p_value #>> '{}'))
    else false
  end;
$$;

-- A vessel: {"stems": n, "kinds": [species categories]}.
create function public.world_vessel_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or (
    pg_catalog.jsonb_typeof(p) = 'object'
    and (select count(*) from pg_catalog.jsonb_object_keys(p) k where k not in ('stems', 'kinds')) = 0
    and pg_catalog.jsonb_typeof(p -> 'stems') = 'number' and (p ->> 'stems')::numeric between 1 and 9
    and pg_catalog.jsonb_typeof(p -> 'kinds') = 'array' and pg_catalog.jsonb_array_length(p -> 'kinds') >= 1
    and not exists (
      select 1 from pg_catalog.jsonb_array_elements(p -> 'kinds') k
      where k #>> '{}' not in ('rose', 'lotus', 'tulip', 'lavender', 'sunflower', 'hydrangea', 'daisy', 'shrub', 'tree')));
$$;

-- A bouquet recipe, every key optional:
--   species [ids]: each at least once;   categories {category: n}: at least n of each;
--   only [ids]: nothing else;            min, max: stems;   distinct: different species;
--   vessels [type ids]: in one of these.
create function public.world_bouquet_rule_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'object'
    and p <> '{}'::jsonb
    and (select count(*) from pg_catalog.jsonb_object_keys(p) k where k not in ('species', 'categories', 'only', 'min', 'max', 'distinct', 'vessels')) = 0
    and (not p ? 'species' or pg_catalog.jsonb_typeof(p -> 'species') = 'array')
    and (not p ? 'only' or pg_catalog.jsonb_typeof(p -> 'only') = 'array')
    and (not p ? 'vessels' or pg_catalog.jsonb_typeof(p -> 'vessels') = 'array')
    and (not p ? 'categories' or pg_catalog.jsonb_typeof(p -> 'categories') = 'object')
    and (not p ? 'min' or pg_catalog.jsonb_typeof(p -> 'min') = 'number')
    and (not p ? 'max' or pg_catalog.jsonb_typeof(p -> 'max') = 'number')
    and (not p ? 'distinct' or pg_catalog.jsonb_typeof(p -> 'distinct') = 'number');
$$;

create function public.world_bouquet_matches(p_rule jsonb, p_vessel text, p_stems text[])
returns boolean
language sql
stable
set search_path = ''
as $$
  select (not p_rule ? 'vessels' or (p_rule -> 'vessels') ? p_vessel)
    and (not p_rule ? 'min' or pg_catalog.cardinality(p_stems) >= (p_rule ->> 'min')::int)
    and (not p_rule ? 'max' or pg_catalog.cardinality(p_stems) <= (p_rule ->> 'max')::int)
    and (not p_rule ? 'distinct' or (select count(distinct s) from pg_catalog.unnest(p_stems) s) >= (p_rule ->> 'distinct')::int)
    and not exists (
      select 1 from pg_catalog.jsonb_array_elements_text(coalesce(p_rule -> 'species', '[]'::jsonb)) x(id)
      where not (x.id = any (p_stems)))
    and not exists (
      select 1 from pg_catalog.unnest(p_stems) s
      where p_rule ? 'only' and not ((p_rule -> 'only') ? s))
    and not exists (
      select 1 from pg_catalog.jsonb_each_text(coalesce(p_rule -> 'categories', '{}'::jsonb)) c(cat, n)
      where (select count(*) from pg_catalog.unnest(p_stems) s join public.world_species sp on sp.id = s where sp.category = c.cat) < c.n::int);
$$;

-- ============================================================ 2. Catalog

alter table public.world_furnishing_types
  add column actions jsonb not null default '{}' check (public.world_house_actions_valid(actions)),
  add column vessel jsonb check (public.world_vessel_valid(vessel)),
  -- What the page offers with it, beyond actions: music, books to read, the notes board.
  add column features text[] not null default '{}' check (features <@ array['music', 'books', 'notes']);

alter table public.world_rooms
  add column actions jsonb not null default '{}' check (public.world_house_actions_valid(actions));

create table public.world_bouquets (
  id     text     primary key check (public.world_id_valid(id)),
  rarity text     not null check (rarity in ('common', 'uncommon', 'rare', 'legendary')),
  rule   jsonb    not null check (public.world_bouquet_rule_valid(rule)),
  reward jsonb    not null default '{}' check (public.world_reward_valid(reward) and not reward ? 'star' and not reward ? 'xp'),
  -- The collection shows a hint, never the recipe, until it is made.
  secret boolean  not null default false,
  sort   smallint not null
);

-- Small things hidden in the house. `room` null: found in a book.
create table public.world_house_keepsakes (
  id          text     primary key check (public.world_id_valid(id)),
  room        text     references public.world_rooms (id),
  requirement jsonb    not null default '{}' check (public.world_requirement_valid(requirement)),
  -- Species grown to bloom, for the one in the herbarium.
  min_species smallint not null default 0 check (min_species between 0 and 50),
  reward      jsonb    not null default '{}' check (public.world_reward_valid(reward) and not reward ? 'star' and not reward ? 'xp'),
  sort        smallint not null
);

-- ============================================================ 3. State

alter table public.world_furnishings
  add column state jsonb not null default '{}' check (pg_catalog.jsonb_typeof(state) = 'object' and pg_catalog.octet_length(state::text) <= 1024),
  -- The flowers in a vessel: species ids, one per stem.
  add column flowers text[] not null default '{}' check (pg_catalog.cardinality(flowers) <= 9),
  add column flowers_by uuid references auth.users (id) on delete set null,
  add column flowers_at timestamptz;

alter table public.world_house_rooms
  add column state jsonb not null default '{}' check (pg_catalog.jsonb_typeof(state) = 'object' and pg_catalog.octet_length(state::text) <= 1024);

create table public.world_house_notes (
  id            uuid        primary key default gen_random_uuid(),
  space_id      uuid        not null references public.worlds (space_id) on delete cascade,
  author_id     uuid        not null references auth.users (id) on delete cascade,
  body          text        not null check (char_length(btrim(body)) between 1 and 140 and body = btrim(body)),
  -- Detected by the translation, with the words in the other language.
  source_locale text        check (source_locale in ('en', 'fr')),
  translation   jsonb       check (translation is null or (
                                pg_catalog.jsonb_typeof(translation) = 'object'
                                and translation ->> 'locale' in ('en', 'fr')
                                and char_length(coalesce(translation ->> 'body', '')) between 1 and 400)),
  -- When the other partner saw it.
  seen_at       timestamptz,
  -- The clock, not the transaction's start: notes keep their order.
  created_at    timestamptz not null default clock_timestamp(),
  updated_at    timestamptz not null default clock_timestamp()
);
create index world_house_notes_space_idx on public.world_house_notes (space_id, created_at desc);
create index world_house_notes_author_idx on public.world_house_notes (author_id);

do $$
declare
  t text;
begin
  foreach t in array array['world_bouquets', 'world_house_keepsakes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Members can read the world catalog" on public.%I for select to authenticated using (true)', t);
  end loop;
  alter table public.world_house_notes enable row level security;
  revoke all on public.world_house_notes from anon, authenticated;
  grant select on public.world_house_notes to authenticated;
  create policy "Members can view their world" on public.world_house_notes for select to authenticated using (public.is_space_member(space_id));
end;
$$;

-- ============================================================ 4. Engine

-- A step's furniture, as before, except that a piece whose place is taken
-- (someone arranged the room before the step was done) goes to storage.
create or replace function public.world_house_give(p_space uuid, p_actor uuid, p_project text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  j  record;
  g  jsonb;
  t  record;
  c  int;
  r  int;
  taken boolean;
begin
  select x.area, x.gives into j from public.world_house_projects x where x.id = p_project;
  if j.gives is null or pg_catalog.jsonb_array_length(j.gives) = 0 then
    return;
  end if;
  for g in select * from pg_catalog.jsonb_array_elements(j.gives) loop
    select x.w, x.d into t from public.world_furnishing_types x where x.id = g ->> 'type';
    c := (g ->> 'col')::int;
    r := (g ->> 'row')::int;
    taken := exists (
      select 1 from public.world_furnishings f
      join public.world_furnishing_types y on y.id = f.type_id
      where f.space_id = p_space and f.room_id = j.area and f.layer = g ->> 'layer'
        and f.col < c + t.w and c < f.col + y.w and f."row" < r + t.d and r < f."row" + y.d);
    if taken then
      insert into public.world_furnishings (space_id, type_id, acquired_by)
      values (p_space, g ->> 'type', p_actor);
    else
      insert into public.world_furnishings (space_id, type_id, room_id, layer, col, "row", flipped, acquired_by, placed_by, placed_at)
      values (p_space, g ->> 'type', j.area, g ->> 'layer', c, r, coalesce((g ->> 'flipped')::boolean, false), p_actor, p_actor, now());
    end if;
  end loop;
  insert into public.world_house_rooms (space_id, room_id, version) values (p_space, j.area, 1)
  on conflict (space_id, room_id) do update set version = public.world_house_rooms.version + 1;
end;
$$;

-- The house's part of the snapshot: as before, with each piece's state and
-- flowers, each room's state, and the notes (the latest twelve).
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
        'previous', coalesce(h.previous, '[]'::jsonb),
        'state', coalesce(h.state, '{}'::jsonb))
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
        'by', f.acquired_by, 'at', f.acquired_at, 'placed_by', f.placed_by, 'placed_at', f.placed_at,
        'state', f.state, 'flowers', pg_catalog.to_jsonb(f.flowers), 'flowers_by', f.flowers_by, 'flowers_at', f.flowers_at)
        order by f.acquired_at, f.id)
      from public.world_furnishings f where f.space_id = p_space), '[]'::jsonb),
    'furnishings_open', coalesce((
      select jsonb_agg(t.id order by t.sort)
      from public.world_furnishing_types t
      where public.world_requirement_met(p_space, t.requirement)), '[]'::jsonb),
    'swatches_open', coalesce((
      select jsonb_agg(s.id order by s.sort)
      from public.world_swatches s
      where public.world_requirement_met(p_space, s.requirement)), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'by', n.author_id, 'body', n.body, 'at', n.created_at, 'edited_at', n.updated_at,
        'seen_at', n.seen_at, 'locale', n.source_locale, 'translation', n.translation)
        order by n.created_at desc)
      from (select * from public.world_house_notes n where n.space_id = p_space order by n.created_at desc limit 12) n), '[]'::jsonb)
  );
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'world_counter_valid(text)', 'world_house_actions_valid(jsonb)', 'world_house_value_ok(jsonb, jsonb)',
    'world_vessel_valid(jsonb)', 'world_bouquet_rule_valid(jsonb)', 'world_bouquet_matches(jsonb, text, text[])',
    'world_house_give(uuid, uuid, text)', 'world_snapshot_house(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

-- ============================================================ 5. Actions

-- Uses a placed piece: one of its type's actions, by key.
create function public.house_use(p_piece uuid, p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  r       record;
  v_spec  jsonb;
  v_new   jsonb;
  v_val   jsonb;
  v_mine  jsonb;
  v_on    boolean;
begin
  select f.id, f.type_id, f.room_id, f.state, t.actions into r
  from public.world_furnishings f
  join public.world_furnishing_types t on t.id = f.type_id
  where f.id = p_piece and f.space_id = v_space
  for update of f;
  if not found then
    perform public.world_fail('not_found');
  end if;
  v_spec := r.actions -> p_key;
  if p_key is null or v_spec is null or not public.world_house_value_ok(v_spec, p_value) then
    perform public.world_fail('invalid_input');
  end if;
  if r.room_id is null then
    perform public.world_fail('not_eligible');
  end if;

  v_on := p_value is not null and p_value not in ('null'::jsonb, 'false'::jsonb);
  case v_spec ->> 'kind'
    when 'timed' then
      v_val := case when v_on then pg_catalog.to_jsonb(now() + pg_catalog.make_interval(hours => (v_spec ->> 'hours')::int)) end;
    when 'mine' then
      v_mine := coalesce(r.state -> p_key, '{}'::jsonb);
      v_mine := case when v_on then v_mine || jsonb_build_object(v_uid::text, p_value) else v_mine - v_uid::text end;
      v_val := case when v_mine = '{}'::jsonb then null else v_mine end;
    else
      v_val := case when p_value = 'null'::jsonb then null else p_value end;
  end case;
  v_new := case when v_val is null then r.state - p_key else pg_catalog.jsonb_set(r.state, array[p_key], v_val) end;
  if v_new = r.state then
    return public.world_snapshot(v_space);
  end if;
  update public.world_furnishings f set state = v_new where f.id = r.id;

  -- A shared table: both places set.
  if v_spec ->> 'kind' = 'mine' and v_on
     and (select count(*) from pg_catalog.jsonb_object_keys(coalesce(v_new -> p_key, '{}'::jsonb))) >= 2
     and (select count(*) from pg_catalog.jsonb_object_keys(coalesce(r.state -> p_key, '{}'::jsonb))) < 2 then
    perform public.world_bump(v_space, v_uid, 'tables_shared', 1, false);
  end if;

  if v_on and v_spec ? 'event' and not exists (
       select 1 from public.world_events e
       where e.space_id = v_space and e.kind = v_spec ->> 'event' and e.actor_id = v_uid and e.subject = r.type_id
         and e.created_at > now() - interval '6 hours') then
    perform public.world_event(v_space, v_uid, v_spec ->> 'event', r.type_id,
      jsonb_build_object('piece', r.id, 'room', r.room_id, 'value', p_value));
  else
    perform public.world_announce(v_space, 'house');
  end if;
  return public.world_snapshot(v_space);
end;
$$;

-- Uses a room's fixture (the window, the light): one of the room's actions.
create function public.house_set(p_room text, p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_room  record;
  v_spec  jsonb;
  v_old   jsonb;
  v_new   jsonb;
begin
  select x.id, x.requirement, x.actions into v_room from public.world_rooms x where x.id = p_room;
  if not found then
    perform public.world_fail('not_found');
  end if;
  v_spec := v_room.actions -> p_key;
  if p_key is null or v_spec is null or v_spec ->> 'kind' not in ('toggle', 'choice')
     or not public.world_house_value_ok(v_spec, p_value) then
    perform public.world_fail('invalid_input');
  end if;
  if not public.world_requirement_met(v_space, v_room.requirement)
     or (v_spec ? 'needs' and not public.world_house_ready(v_space, p_room, v_spec ->> 'needs')) then
    perform public.world_fail('locked');
  end if;
  v_old := coalesce((select h.state from public.world_house_rooms h where h.space_id = v_space and h.room_id = p_room), '{}'::jsonb);
  v_new := case when p_value is null or p_value = 'null'::jsonb then v_old - p_key else pg_catalog.jsonb_set(v_old, array[p_key], p_value) end;
  if v_new = v_old then
    return public.world_snapshot(v_space);
  end if;
  insert into public.world_house_rooms (space_id, room_id, state) values (v_space, p_room, v_new)
  on conflict (space_id, room_id) do update set state = excluded.state;
  perform public.world_announce(v_space, 'house');
  return public.world_snapshot(v_space);
end;
$$;

-- Puts out a fire before it burns down.
create function public.house_put_out_fire(p_room text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_room  record;
begin
  select x.id, x.requirement into v_room from public.world_rooms x where x.id = p_room;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if not public.world_requirement_met(v_space, v_room.requirement) or not public.world_house_ready(v_space, p_room, 'fire') then
    perform public.world_fail('locked');
  end if;
  update public.world_house_rooms h set fire_lit_at = null
  where h.space_id = v_space and h.room_id = p_room
    and h.fire_lit_at + pg_catalog.make_interval(hours => coalesce((public.world_setting('hearth') ->> 'burn_hours')::int, 3)) > now();
  if found then
    perform public.world_announce(v_space, 'house');
  end if;
  return public.world_snapshot(v_space);
end;
$$;

-- Arranges flowers in a vessel: species you have grown to bloom, of the
-- kinds it holds, up to its stems. An empty list empties it. The garden is
-- not touched. An arrangement that makes a bouquet for the first time
-- pays once and joins the collection.
create function public.house_flowers(p_piece uuid, p_stems text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  r       record;
  b       record;
  s       text;
begin
  select f.id, f.type_id, f.room_id, f.flowers, t.vessel into r
  from public.world_furnishings f
  join public.world_furnishing_types t on t.id = f.type_id
  where f.id = p_piece and f.space_id = v_space
  for update of f;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if r.vessel is null then
    perform public.world_fail('not_eligible');
  end if;
  if p_stems is null or pg_catalog.cardinality(p_stems) > (r.vessel ->> 'stems')::int or array_position(p_stems, null) is not null then
    perform public.world_fail('invalid_input');
  end if;
  foreach s in array p_stems loop
    if not exists (select 1 from public.world_species x where x.id = s) then
      perform public.world_fail('not_found');
    end if;
    if not ((r.vessel -> 'kinds') ? (select x.category from public.world_species x where x.id = s)) then
      perform public.world_fail('not_eligible');
    end if;
    if not exists (select 1 from public.world_collection c where c.space_id = v_space and c.kind = 'species' and c.item_id = s) then
      perform public.world_fail('locked');
    end if;
  end loop;
  if p_stems = r.flowers then
    return public.world_snapshot(v_space);
  end if;

  update public.world_furnishings f
  set flowers = p_stems, flowers_by = case when pg_catalog.cardinality(p_stems) = 0 then null else v_uid end,
      flowers_at = case when pg_catalog.cardinality(p_stems) = 0 then null else now() end
  where f.id = r.id;
  if pg_catalog.cardinality(p_stems) = 0 then
    perform public.world_announce(v_space, 'house');
    return public.world_snapshot(v_space);
  end if;

  perform public.world_event(v_space, v_uid, 'flowers_arranged', r.type_id,
    jsonb_build_object('piece', r.id, 'room', r.room_id, 'stems', pg_catalog.to_jsonb(p_stems)));
  for b in select x.id, x.reward, x.rule from public.world_bouquets x order by x.sort loop
    continue when not public.world_bouquet_matches(b.rule, r.type_id, p_stems);
    if public.world_grant(v_space, v_uid, coalesce((b.reward ->> 'dew')::int, 0), 0, 'house', 'bouquet:' || b.id, b.id) then
      perform public.world_collect(v_space, v_uid, 'bouquet', b.id);
      perform public.world_event(v_space, v_uid, 'bouquet_found', b.id, jsonb_build_object('piece', r.id));
      perform public.world_bump(v_space, v_uid, 'bouquets_found',
        (select count(*) from public.world_collection c where c.space_id = v_space and c.kind = 'bouquet'), true);
    end if;
  end loop;
  return public.world_snapshot(v_space);
end;
$$;

-- Finds a keepsake, once.
create function public.house_keepsake(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  k       record;
begin
  select x.id, x.room, x.requirement, x.min_species, x.reward into k from public.world_house_keepsakes x where x.id = p_id;
  if not found then
    perform public.world_fail('not_found');
  end if;
  if exists (select 1 from public.world_collection c where c.space_id = v_space and c.kind = 'keepsake' and c.item_id = k.id) then
    return public.world_snapshot(v_space);
  end if;
  if not public.world_requirement_met(v_space, k.requirement)
     or (k.room is not null and not public.world_requirement_met(v_space, (select r.requirement from public.world_rooms r where r.id = k.room)))
     or (select count(*) from public.world_collection c where c.space_id = v_space and c.kind = 'species') < k.min_species then
    perform public.world_fail('locked');
  end if;
  perform public.world_grant(v_space, v_uid, coalesce((k.reward ->> 'dew')::int, 0), 0, 'house', 'keepsake:' || k.id, k.id);
  perform public.world_collect(v_space, v_uid, 'keepsake', k.id);
  perform public.world_event(v_space, v_uid, 'keepsake_found', k.id, jsonb_build_object('room', k.room));
  perform public.world_bump(v_space, v_uid, 'keepsakes_found',
    (select count(*) from public.world_collection c where c.space_id = v_space and c.kind = 'keepsake'), true);
  return public.world_snapshot(v_space);
end;
$$;

-- Leaves a note on the board (p_id null), or changes one of your own.
-- At most six notes each; a new one writes a history line.
create function public.house_note_write(p_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
  v_body  text := btrim(coalesce(p_body, ''));
  v_id    uuid;
begin
  if char_length(v_body) not between 1 and 140 then
    perform public.world_fail('invalid_input');
  end if;
  if p_id is null then
    if (select count(*) from public.world_house_notes n where n.space_id = v_space and n.author_id = v_uid) >= 6 then
      perform public.world_fail('full');
    end if;
    insert into public.world_house_notes (space_id, author_id, body) values (v_space, v_uid, v_body) returning id into v_id;
    perform public.world_event(v_space, v_uid, 'note_left', null, jsonb_build_object('note', v_id));
    perform public.world_bump(v_space, v_uid, 'notes_left', 1, false);
    return public.world_snapshot(v_space);
  end if;
  update public.world_house_notes n
  set body = v_body, updated_at = now(), translation = null, source_locale = null, seen_at = null
  where n.id = p_id and n.space_id = v_space and n.author_id = v_uid and n.body <> v_body;
  if not found and not exists (select 1 from public.world_house_notes n where n.id = p_id and n.space_id = v_space and n.author_id = v_uid) then
    perform public.world_fail('not_found');
  end if;
  perform public.world_announce(v_space, 'house');
  return public.world_snapshot(v_space);
end;
$$;

-- Takes one of your own notes down.
create function public.house_note_remove(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
begin
  delete from public.world_house_notes n where n.id = p_id and n.space_id = v_space and n.author_id = v_uid;
  if not found then
    perform public.world_fail('not_found');
  end if;
  perform public.world_announce(v_space, 'house');
  return public.world_snapshot(v_space);
end;
$$;

-- The other partner saw a note (once).
create function public.house_note_seen(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
begin
  if not exists (select 1 from public.world_house_notes n where n.id = p_id and n.space_id = v_space and n.author_id <> v_uid) then
    perform public.world_fail('not_found');
  end if;
  update public.world_house_notes n set seen_at = now() where n.id = p_id and n.seen_at is null;
  if found then
    perform public.world_announce(v_space, 'house');
  end if;
  return public.world_snapshot(v_space);
end;
$$;

-- Stores a note's translation (the author's server action, once, after
-- writing). Kept only if the note still has the words it was made from.
create function public.house_note_translation(p_id uuid, p_hash text, p_source text, p_locale text, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.world_begin();
  v_uid   uuid := (select auth.uid());
begin
  if p_source not in ('en', 'fr') or p_locale not in ('en', 'fr') or p_source = p_locale
     or char_length(coalesce(p_body, '')) not between 1 and 400 then
    perform public.world_fail('invalid_input');
  end if;
  update public.world_house_notes n
  set source_locale = p_source, translation = jsonb_build_object('locale', p_locale, 'body', p_body)
  where n.id = p_id and n.space_id = v_space and n.author_id = v_uid and pg_catalog.md5(n.body) = p_hash;
  if found then
    perform public.world_announce(v_space, 'house');
  end if;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'house_use(uuid, text, jsonb)', 'house_set(text, text, jsonb)', 'house_put_out_fire(text)',
    'house_flowers(uuid, text[])', 'house_keepsake(text)',
    'house_note_write(uuid, text)', 'house_note_remove(uuid)', 'house_note_seen(uuid)',
    'house_note_translation(uuid, text, text, text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- ============================================================ Catalog data

insert into public.world_furnishing_types (id, category, layer, w, d, backed, tall, flip, surfaces, glow, materials, rooms, cost, requirement, sort) values
  ('music-box',     'decor', 'surface', 1, 1, false, false, false, 0, false, '{"primary": "wood"}',    null, 30, '{}', 95),
  ('jug-stoneware', 'vase',  'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}', null, 25, '{}', 96),
  ('vase-crystal',  'vase',  'surface', 1, 1, false, false, false, 0, false, '{}',                     null, 60, '{"level": 3}', 97),
  ('bowl-floating', 'vase',  'surface', 1, 1, false, false, false, 0, false, '{"primary": "ceramic"}', null, 35, '{}', 98),
  ('board-notes',   'decor', 'wall',    1, 1, false, false, false, 0, false, '{"primary": "wood"}',    null, 20, '{}', 99);

update public.world_furnishing_types set actions = '{"on": {"kind": "toggle"}}'
where id in ('lamp-floor', 'lamp-table', 'lamp-sconce', 'lantern-star', 'jar-fireflies');
update public.world_furnishing_types set actions = '{"lit": {"kind": "toggle"}}' where id = 'candles';
update public.world_furnishing_types set actions = '{"tea": {"kind": "timed", "hours": 2, "event": "tea_made"}}' where id = 'teapot';
update public.world_furnishing_types set actions = '{"places": {"kind": "mine", "options": ["tea", "breakfast", "supper"], "event": "table_set"}}'
where id in ('table-farmhouse', 'table-bistro');

update public.world_furnishing_types set vessel = '{"stems": 2, "kinds": ["rose", "tulip", "daisy", "lavender", "shrub"]}' where id = 'vase-bud';
update public.world_furnishing_types set vessel = '{"stems": 5, "kinds": ["rose", "tulip", "daisy", "lavender", "sunflower", "hydrangea", "shrub"]}' where id = 'vase-ceramic';
update public.world_furnishing_types set vessel = '{"stems": 5, "kinds": ["rose", "tulip", "daisy", "lavender", "sunflower", "hydrangea", "shrub", "tree"]}' where id = 'jug-stoneware';
update public.world_furnishing_types set vessel = '{"stems": 7, "kinds": ["rose", "tulip", "daisy", "lavender", "sunflower", "hydrangea", "shrub", "tree"]}' where id = 'vase-crystal';
update public.world_furnishing_types set vessel = '{"stems": 3, "kinds": ["lotus", "shrub"]}' where id = 'bowl-floating';

update public.world_furnishing_types set features = '{music}' where id in ('music-box', 'cabinet-record');
update public.world_furnishing_types set features = '{books}' where id in ('bookshelf-tall', 'books-stack');
update public.world_furnishing_types set features = '{notes}' where id = 'board-notes';

update public.world_rooms set actions =
  '{"window": {"kind": "toggle", "needs": "window"}, "mood": {"kind": "choice", "options": ["bright", "warm", "cozy"], "needs": "lamp"}}';

-- The board hangs by the living-room door once the door is eased.
update public.world_house_projects set gives = '[{"type": "board-notes", "layer": "wall", "col": 1, "row": 0}]' where id = 'living-door';

insert into public.world_bouquets (id, rarity, rule, reward, secret, sort) values
  ('sunny-day',      'common',    '{"species": ["sunflower", "tulip-yellow", "daisy"]}', '{"dew": 15}', false, 10),
  ('garden-of-love', 'uncommon',  '{"categories": {"rose": 2, "lavender": 1}}', '{"dew": 20}', false, 11),
  ('tulip-rainbow',  'uncommon',  '{"species": ["tulip-red", "tulip-pink", "tulip-yellow", "tulip-white", "tulip-purple"]}', '{"dew": 25}', false, 12),
  ('white-garden',   'uncommon',  '{"species": ["rose-white", "tulip-white", "daisy"], "only": ["rose-white", "tulip-white", "daisy"]}', '{"dew": 20}', false, 13),
  ('hydrangea-cloud','uncommon',  '{"categories": {"hydrangea": 3}}', '{"dew": 20}', false, 14),
  ('lotus-pond',     'rare',      '{"species": ["lotus-white", "lotus-pink"], "vessels": ["bowl-floating"]}', '{"dew": 30}', false, 15),
  ('single-blue',    'rare',      '{"only": ["rose-blue"], "max": 1, "min": 1}', '{"dew": 30}', true, 16),
  ('moonlit',        'rare',      '{"species": ["rose-blue", "rose-white"], "categories": {"lavender": 1}}', '{"dew": 35}', true, 17),
  ('blossom-branch', 'legendary', '{"species": ["cherry-tree"], "vessels": ["vase-crystal", "jug-stoneware"]}', '{"dew": 40}', true, 18);

insert into public.world_house_keepsakes (id, room, requirement, min_species, reward, sort) values
  ('carved-initials', 'living',  '{"projects": ["living-details"]}', 0, '{"dew": 15}', 10),
  ('mouse-hole',      'kitchen', '{"projects": ["kitchen-range-1"]}', 0, '{"dew": 15}', 11),
  ('old-letters',     'bedroom', '{"projects": ["bedroom-floor-1"]}', 0, '{"dew": 15}', 12),
  ('pressed-flower',  null,      '{}', 5, '{"dew": 20}', 13);

insert into public.world_achievements (id, counter, threshold, reward, secret, sort, category) values
  ('florist',        'bouquets_found',  3, '{"dew": 30, "star": {"special": true, "style": "bloom"}}', false, 116, 'home'),
  ('supper-for-two', 'tables_shared',   1, '{"dew": 20, "star": {"special": false, "style": "ordinary"}}', false, 117, 'home'),
  ('little-secrets', 'keepsakes_found', 4, '{"dew": 40}', true, 118, 'home');

-- Worlds that eased the door already get their board: by the door, or in
-- storage if someone hung something there.
insert into public.world_furnishings (space_id, type_id, room_id, layer, col, "row", acquired_by, placed_by, placed_at)
select h.space_id, 'board-notes', 'living', 'wall', 1, 0, h.done_by, h.done_by, now()
from public.world_house_progress h
where h.project_id = 'living-door' and h.ready_at <= now()
  and not exists (
    select 1 from public.world_furnishings f join public.world_furnishing_types t on t.id = f.type_id
    where f.space_id = h.space_id and f.room_id = 'living' and f.layer = 'wall'
      and f.col < 2 and 1 < f.col + t.w and f."row" < 1 and 0 < f."row" + t.d);
insert into public.world_furnishings (space_id, type_id, acquired_by)
select h.space_id, 'board-notes', h.done_by
from public.world_house_progress h
where h.project_id = 'living-door' and h.ready_at <= now()
  and not exists (select 1 from public.world_furnishings f where f.space_id = h.space_id and f.type_id = 'board-notes');
update public.world_house_rooms r set version = r.version + 1
where r.room_id = 'living' and exists (
  select 1 from public.world_furnishings f where f.space_id = r.space_id and f.type_id = 'board-notes' and f.room_id = 'living');

-- Every vessel, bouquet and keepsake agrees with the catalog.
do $$
begin
  if exists (
    select 1 from public.world_bouquets b
    where exists (
      select 1 from pg_catalog.jsonb_array_elements_text(coalesce(b.rule -> 'species', '[]'::jsonb) || coalesce(b.rule -> 'only', '[]'::jsonb)) s(id)
      where not exists (select 1 from public.world_species x where x.id = s.id))
    or exists (
      select 1 from pg_catalog.jsonb_array_elements_text(coalesce(b.rule -> 'vessels', '[]'::jsonb)) v(id)
      where not exists (select 1 from public.world_furnishing_types t where t.id = v.id and t.vessel is not null))
  ) then
    raise exception 'world_bouquets: unknown species or vessel';
  end if;
  if exists (select 1 from public.world_house_keepsakes k
             where exists (select 1 from pg_catalog.jsonb_array_elements_text(coalesce(k.requirement -> 'projects', '[]'::jsonb)) p(id)
                           where not exists (select 1 from public.world_house_projects x where x.id = p.id))) then
    raise exception 'world_house_keepsakes: unknown project';
  end if;
end;
$$;
