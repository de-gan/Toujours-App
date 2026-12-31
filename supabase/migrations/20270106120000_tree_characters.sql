-- The two of you by the tree: how each partner's character looks.
--
-- One row per person, made the first time they save a look. Until then they
-- have none, and the app decides what to show. Both partners see both
-- characters; each can change only their own, through tree_save_character(),
-- which takes the choices and nothing else: whose they are comes from the session.
--
-- Only adds: one table and one function, and `characters` beside what
-- tree_snapshot() already returns. No existing row is read into it or changed.

-- 1. A character belongs to a membership: it leaves with the person who leaves ------

create table public.tree_characters (
  space_id    uuid        not null,
  user_id     uuid        not null,
  gender      text        not null constraint tree_characters_gender      check (gender in ('woman', 'man')),
  hair        text        not null constraint tree_characters_hair        check (hair in ('bald', 'short', 'curly', 'bun', 'ponytail', 'long', 'braids')),
  hair_colour text        not null constraint tree_characters_hair_colour check (hair_colour in ('black', 'brown', 'auburn', 'blond', 'grey')),
  skin        text        not null constraint tree_characters_skin        check (skin in ('fair', 'olive', 'caramel', 'brown', 'deep')),
  outfit      text        not null constraint tree_characters_outfit      check (outfit in ('trousers', 'shorts', 'skirt', 'dress')),
  sleeves     text        not null constraint tree_characters_sleeves     check (sleeves in ('long', 'short')),
  top         text        not null constraint tree_characters_top         check (top in ('cream', 'burgundy', 'rose', 'gold', 'sage', 'blue', 'lilac', 'charcoal')),
  bottom      text        not null constraint tree_characters_bottom      check (bottom in ('denim', 'navy', 'sand', 'olive', 'burgundy', 'white')),
  updated_at  timestamptz not null default now(),
  primary key (space_id, user_id),
  constraint tree_characters_member foreign key (space_id, user_id)
    references public.space_memberships (space_id, user_id) on delete cascade
);
comment on table public.tree_characters is 'How each partner''s character by the tree looks. Written only by tree_save_character().';

alter table public.tree_characters enable row level security;
create policy "Members read their characters" on public.tree_characters for select to authenticated using (public.is_space_member(space_id));
revoke all on public.tree_characters from public, anon, authenticated;
grant select on public.tree_characters to authenticated;

-- 2. The tree's picture includes the two of you -------------------------------------

create or replace function public.tree_snapshot(p_space uuid)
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
    'tree', v_tree,
    'characters', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', c.user_id, 'gender', c.gender, 'hair', c.hair, 'hair_colour', c.hair_colour, 'skin', c.skin,
        'outfit', c.outfit, 'sleeves', c.sleeves, 'top', c.top, 'bottom', c.bottom) order by c.user_id), '[]'::jsonb)
      from public.tree_characters c where c.space_id = p_space));
end;
$$;

-- 3. Saving your own ----------------------------------------------------------------

-- The table's checks decide what is a choice; anything else is refused whole.
-- Saving the look you already have changes nothing and tells nobody.
create function public.tree_save_character(
  p_gender text, p_hair text, p_hair_colour text, p_skin text,
  p_outfit text, p_sleeves text, p_top text, p_bottom text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.tree_space();
begin
  begin
    insert into public.tree_characters as c (space_id, user_id, gender, hair, hair_colour, skin, outfit, sleeves, top, bottom)
    values (v_space, (select auth.uid()), p_gender, p_hair, p_hair_colour, p_skin, p_outfit, p_sleeves, p_top, p_bottom)
    on conflict (space_id, user_id) do update
      set gender = excluded.gender, hair = excluded.hair, hair_colour = excluded.hair_colour, skin = excluded.skin,
          outfit = excluded.outfit, sleeves = excluded.sleeves, top = excluded.top, bottom = excluded.bottom, updated_at = now()
      where (c.gender, c.hair, c.hair_colour, c.skin, c.outfit, c.sleeves, c.top, c.bottom)
        is distinct from (excluded.gender, excluded.hair, excluded.hair_colour, excluded.skin, excluded.outfit, excluded.sleeves, excluded.top, excluded.bottom);
  exception when check_violation or not_null_violation then
    raise exception 'tree:invalid_character' using errcode = 'P0001';
  end;
  if found then
    perform public.tree_announce(v_space, 'character');
  end if;
  return public.tree_snapshot(v_space);
end;
$$;

revoke execute on function public.tree_save_character(text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.tree_save_character(text, text, text, text, text, text, text, text) to authenticated;
