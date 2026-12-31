-- The growing tree, phase 1: one tree per space, watered by either partner.
--
-- It takes Our Little World's place in the app. The world's tables, rows and
-- functions are left exactly as they are (decision G-1); nothing here reads
-- or changes them.
--
-- Rules, all decided here and never by the client:
--   * One watering per space per shared day (couple_spaces.day_timezone), by
--     whichever partner comes first: the primary key (space_id, day).
--   * That watering brings exactly one Dewdrop, in the same transaction, with
--     a ledger row whose claim key can exist only once.
--   * A watered day is one growth cycle, once the day is over. Cycles are
--     counted from the waterings, never stored, so growth needs no job, can't
--     be applied twice and is right after any absence.
--   * The tree's day only moves forward (trees.clock_day), so changing the
--     shared time zone can neither take growth back nor open a day twice.
--   * Nothing is ever lost: no function here deletes or lowers anything.
--
-- The caller's space comes from the session (my_space_id()); no function takes
-- a space, a user, an amount or a date.

-- 1. What the tree grows by (changed by migration, never in the app's code) -------

create table public.tree_settings (
  key   text  primary key check (key ~ '^[a-z][a-z_]*$'),
  value jsonb not null
);
comment on table public.tree_settings is 'How the tree grows and when the light changes. Read by the app; changed only by migration.';

insert into public.tree_settings (key, value) values
  -- height = seed + reach * (c / (c + half)) ^ ease, in art pixels; it always rises and never arrives.
  -- girth = 1 + girth * height ^ girth_ease. ripen: days for a new limb, twig or root to fill out.
  ('growth', '{"seed_height": 13, "reach": 232, "half": 240, "ease": 0.82, "girth": 0.00135, "girth_ease": 1.86, "ripen": {"limb": 95, "twig": 80, "root": 170}}'),
  ('time', '{"day_starts": 6, "evening_starts": 17, "night_starts": 20}');

create table public.tree_stages (
  stage       smallint primary key check (stage between 1 and 20),
  id          text     not null unique check (id ~ '^[a-z][a-z-]*$'),
  from_cycles integer  not null unique check (from_cycles >= 0)
);
comment on table public.tree_stages is 'Names for how far the tree has come. They never change its size: growth is continuous.';

insert into public.tree_stages (stage, id, from_cycles) values
  (1, 'sapling', 0), (2, 'taking-root', 10), (3, 'growing-strong', 45),
  (4, 'flourishing', 120), (5, 'majestic', 300), (6, 'eternal', 730);

-- 2. The tree, its waterings and its Dewdrops --------------------------------------

create table public.trees (
  space_id   uuid        primary key references public.couple_spaces (id) on delete cascade,
  -- The shape it will always have; both partners draw the same tree from it.
  seed       integer     not null check (seed > 0),
  planted_by uuid        references auth.users (id) on delete set null,
  planted_at timestamptz not null default now(),
  planted_day date       not null,
  -- The latest shared day it has seen.
  clock_day  date        not null,
  dewdrops   integer     not null default 0 constraint trees_dewdrops_range check (dewdrops >= 0),
  -- Moves on with every change; live updates carry only this.
  version    bigint      not null default 1,
  updated_at timestamptz not null default now()
);
comment on table public.trees is 'The one tree of a space. Written only by the tree_* functions.';

create table public.tree_waterings (
  space_id   uuid        not null references public.trees (space_id) on delete cascade,
  day        date        not null,
  watered_by uuid        references auth.users (id) on delete set null,
  watered_at timestamptz not null default now(),
  primary key (space_id, day)
);
comment on table public.tree_waterings is 'One row per watered shared day: one Dewdrop, and one growth cycle once the day is over.';

create table public.tree_ledger (
  id         bigint      generated always as identity primary key,
  space_id   uuid        not null references public.trees (space_id) on delete cascade,
  actor_id   uuid        references auth.users (id) on delete set null,
  amount     integer     not null check (amount <> 0),
  reason     text        not null check (reason in ('watering')),
  claim_key  text        not null check (char_length(claim_key) between 1 and 100),
  created_at timestamptz not null default now(),
  constraint tree_ledger_claim unique (space_id, claim_key)
);
comment on table public.tree_ledger is 'Every Dewdrop earned or spent. trees.dewdrops is always its sum.';

create index trees_planted_by_idx on public.trees (planted_by);
create index tree_waterings_watered_by_idx on public.tree_waterings (watered_by);
create index tree_ledger_actor_id_idx on public.tree_ledger (actor_id);

alter table public.tree_settings  enable row level security;
alter table public.tree_stages    enable row level security;
alter table public.trees          enable row level security;
alter table public.tree_waterings enable row level security;
alter table public.tree_ledger    enable row level security;

create policy "Signed-in people read the tree's settings" on public.tree_settings for select to authenticated using (true);
create policy "Signed-in people read the tree's stages" on public.tree_stages for select to authenticated using (true);
create policy "Members read their tree" on public.trees for select to authenticated using (public.is_space_member(space_id));
create policy "Members read their waterings" on public.tree_waterings for select to authenticated using (public.is_space_member(space_id));
create policy "Members read their ledger" on public.tree_ledger for select to authenticated using (public.is_space_member(space_id));

revoke all on public.tree_settings, public.tree_stages, public.trees, public.tree_waterings, public.tree_ledger from public, anon, authenticated;
grant select on public.tree_settings, public.tree_stages, public.trees, public.tree_waterings, public.tree_ledger to authenticated;

-- 3. Helpers (never callable from outside) -----------------------------------------

create function public.tree_space()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_id();
begin
  if v_space is null then
    raise exception 'tree:not_member' using errcode = 'insufficient_privilege';
  end if;
  return v_space;
end;
$$;

-- The tree's day: the shared calendar's, but never one before the last it saw.
create function public.tree_today(p_space uuid)
returns date
language sql
stable
set search_path = ''
as $$
  select greatest(public.space_today(p_space), (select t.clock_day from public.trees t where t.space_id = p_space));
$$;

-- Watered days that are over.
create function public.tree_cycles(p_space uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::int from public.tree_waterings w
  where w.space_id = p_space and w.day < public.tree_today(p_space);
$$;

-- Day, evening or night on the shared clock, and when that and the day change.
create function public.tree_clock(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_zone     text;
  v_cfg      jsonb;
  v_local    timestamp;
  v_midnight timestamp;
  v_hour     int;
  v_phase    text;
  v_next     timestamp;
  v_today    date := public.tree_today(p_space);
begin
  select s.day_timezone into v_zone from public.couple_spaces s where s.id = p_space;
  select s.value into v_cfg from public.tree_settings s where s.key = 'time';
  v_local := now() at time zone v_zone;
  v_midnight := pg_catalog.date_trunc('day', v_local);
  v_hour := extract(hour from v_local)::int;
  if v_hour >= (v_cfg ->> 'day_starts')::int and v_hour < (v_cfg ->> 'evening_starts')::int then
    v_phase := 'day';
    v_next := v_midnight + make_interval(hours => (v_cfg ->> 'evening_starts')::int);
  elsif v_hour >= (v_cfg ->> 'evening_starts')::int and v_hour < (v_cfg ->> 'night_starts')::int then
    v_phase := 'evening';
    v_next := v_midnight + make_interval(hours => (v_cfg ->> 'night_starts')::int);
  else
    v_phase := 'night';
    v_next := case when v_hour >= (v_cfg ->> 'night_starts')::int then v_midnight + interval '1 day' else v_midnight end
              + make_interval(hours => (v_cfg ->> 'day_starts')::int);
  end if;
  return jsonb_build_object(
    'now', now(),
    'today', v_today,
    'next_day_at', (v_today + 1)::timestamp at time zone v_zone,
    'phase', v_phase,
    'next_phase_at', v_next at time zone v_zone);
end;
$$;

-- Everything the page shows. Reads only.
create function public.tree_snapshot(p_space uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  t        public.trees;
  v_today  date := public.tree_today(p_space);
  v_cycles int;
  v_tree   jsonb;
begin
  select * into t from public.trees x where x.space_id = p_space;
  if found then
    v_cycles := public.tree_cycles(p_space);
    v_tree := jsonb_build_object(
      'seed', t.seed,
      'planted_by', t.planted_by,
      'planted_at', t.planted_at,
      'planted_day', t.planted_day,
      'dewdrops', t.dewdrops,
      'version', t.version,
      'cycles', v_cycles,
      'stage', (select s.id from public.tree_stages s where s.from_cycles <= v_cycles order by s.from_cycles desc limit 1),
      'days_watered', (select count(*) from public.tree_waterings w where w.space_id = p_space),
      'watered_today', (select jsonb_build_object('by', w.watered_by, 'at', w.watered_at)
                        from public.tree_waterings w where w.space_id = p_space and w.day = v_today));
  end if;
  return jsonb_build_object(
    'clock', public.tree_clock(p_space),
    'growth', (select s.value from public.tree_settings s where s.key = 'growth'),
    'tree', v_tree);
end;
$$;

-- Records a change and tells the space's open pages: a version, never contents.
create function public.tree_announce(p_space uuid, p_kind text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_version bigint;
begin
  update public.trees t set version = t.version + 1, updated_at = now()
  where t.space_id = p_space returning t.version into v_version;
  perform realtime.send(jsonb_build_object('kind', p_kind, 'version', v_version), 'changed', 'tree:' || p_space::text, true);
end;
$$;

-- 4. What the app may call ----------------------------------------------------------

create function public.tree_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.tree_space();
begin
  update public.trees t set clock_day = public.space_today(v_space)
  where t.space_id = v_space and t.clock_day < public.space_today(v_space);
  return public.tree_snapshot(v_space);
end;
$$;

-- For Home: the same picture, without touching anything.
create function public.tree_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public.tree_snapshot(public.tree_space());
end;
$$;

-- Plants the sapling. If your partner just did, you get the one already there.
create function public.tree_plant()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.tree_space();
  v_today date := public.space_today(v_space);
begin
  insert into public.trees (space_id, seed, planted_by, planted_day, clock_day)
  values (v_space, 1 + floor(random() * 2000000000)::int, (select auth.uid()), v_today, v_today)
  on conflict (space_id) do nothing;
  if found then
    perform public.tree_announce(v_space, 'planted');
  end if;
  return public.tree_snapshot(v_space);
end;
$$;

-- Waters the tree: `granted` is whether this call was the day's one watering.
-- A repeat, a retry or a partner a moment later changes nothing.
create function public.tree_water()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space   uuid := public.tree_space();
  v_uid     uuid := (select auth.uid());
  v_today   date;
  v_granted boolean;
begin
  -- Both partners' presses take turns.
  perform 1 from public.trees t where t.space_id = v_space for update;
  if not found then
    raise exception 'tree:not_planted' using errcode = 'P0001';
  end if;
  update public.trees t set clock_day = public.space_today(v_space)
  where t.space_id = v_space and t.clock_day < public.space_today(v_space);
  v_today := public.tree_today(v_space);

  insert into public.tree_waterings (space_id, day, watered_by) values (v_space, v_today, v_uid)
  on conflict (space_id, day) do nothing;
  v_granted := found;
  if v_granted then
    insert into public.tree_ledger (space_id, actor_id, amount, reason, claim_key)
    values (v_space, v_uid, 1, 'watering', 'watering:' || v_today);
    update public.trees t set dewdrops = t.dewdrops + 1 where t.space_id = v_space;
    perform public.tree_announce(v_space, 'watered');
  end if;
  return public.tree_snapshot(v_space) || jsonb_build_object('granted', v_granted);
end;
$$;

revoke execute on function
  public.tree_space(), public.tree_today(uuid), public.tree_cycles(uuid), public.tree_clock(uuid),
  public.tree_snapshot(uuid), public.tree_announce(uuid, text),
  public.tree_state(), public.tree_summary(), public.tree_plant(), public.tree_water()
from public, anon, authenticated;
grant execute on function public.tree_state(), public.tree_summary(), public.tree_plant(), public.tree_water() to authenticated;

-- 5. Live updates: `tree:<space>` joins the topics only members can enter ------------

create or replace function public.realtime_topic_space(p_topic text)
returns uuid
language sql
immutable
set search_path to ''
as $function$
  select case
    when p_topic ~ '^(board|jar|together|world|coloring|tree):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substring(p_topic from position(':' in p_topic) + 1)::uuid
  end;
$function$;
