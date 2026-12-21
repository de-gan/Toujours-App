-- Our Little World: a summary of the world for Home's widget.
--
-- Only what the widget shows: level and XP, today's activities, whether
-- something is waiting to be found, the week's challenge, and a few of the
-- garden's plants for its little picture. Read-only: it never creates the
-- world, never locks it and never settles growth (stages are worked out on
-- the fly, the way world_settle would); the world itself is still created
-- and settled by world_state() when one of you opens it.
--
-- Same authorization as everything else: the caller's own space
-- (my_space_id()); a non-member gets world:not_member, a member whose world
-- doesn't exist yet gets {"exists": false}.

create function public.world_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_id();
  v_today date;
  v_phase jsonb;
  v_game  text;
  w       record;
  d       record;
  c       record;
begin
  if v_space is null then
    raise exception 'world:not_member' using errcode = 'insufficient_privilege';
  end if;

  select x.level, x.xp, x.dewdrops, x.cosmetics into w from public.worlds x where x.space_id = v_space;
  if not found then
    return jsonb_build_object('exists', false);
  end if;

  v_today := public.space_today(v_space);
  v_phase := public.world_phase(v_space);
  v_game := public.world_today_minigame(v_space);
  select * into d from public.world_today_discovery(v_space);
  select * into c from public.world_today_celestial(v_space);

  return jsonb_build_object(
    'exists', true,
    'level', w.level,
    'xp', w.xp,
    'dewdrops', w.dewdrops,
    'level_xp', (select l.xp_required from public.world_levels l where l.level = w.level),
    'next_level_xp', (select l.xp_required from public.world_levels l where l.level = w.level + 1),
    'phase', v_phase ->> 'phase',
    'next_phase_at', v_phase -> 'next_phase_at',
    'weather', public.world_weather(v_space) ->> 'kind',
    'cottage', w.cosmetics -> 'cottage',
    'today', jsonb_build_object(
      'day', v_today,
      'done', coalesce((
        select jsonb_agg(a.activity order by a.activity)
        from public.world_day_activities a where a.space_id = v_space and a.day = v_today), '[]'::jsonb),
      'puzzle', v_game is not null,
      -- Out now and not found yet: the widget's "something is hidden" cue (never what, or where).
      'discovery_waiting', d.id is not null
        and (v_phase ->> 'phase') = any (d.phases)
        and not exists (select 1 from public.world_day_activities a
                        where a.space_id = v_space and a.day = v_today and a.activity = 'discovery'),
      'celestial_waiting', c.id is not null
        and not exists (select 1 from public.world_ledger l
                        where l.space_id = v_space and l.claim_key = 'daily:' || v_today || ':celestial')),
    'stars_to_place', (select count(*) from public.world_stars s where s.space_id = v_space and s.x is null),
    'week', (
      select jsonb_build_object('template_id', k.template_id, 'progress', k.progress, 'target', k.target,
                                'completed', k.completed_at is not null)
      from public.world_weeks k where k.space_id = v_space and k.week_start = public.world_week_start(v_space)),
    -- Up to six plants for the picture: the most grown first.
    'plants', coalesce((
      select jsonb_agg(jsonb_build_object('species', p.species_id, 'stage', p.stage) order by p.stage desc, p.planted_at, p.id)
      from (
        select q.species_id, q.planted_at, q.id,
               greatest(q.stage, public.world_growth_stage(s.stages, q.care, s.passive_hours, q.planted_at, now())) as stage
        from public.world_plants q
        join public.world_species s on s.id = q.species_id
        where q.space_id = v_space
        order by 4 desc, q.planted_at, q.id
        limit 6) p), '[]'::jsonb));
end;
$$;

revoke execute on function public.world_summary() from public, anon;
grant execute on function public.world_summary() to authenticated;
