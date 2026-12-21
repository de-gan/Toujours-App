-- House XP (decision H-9). The house shipped before the Grove, so its rewards
-- paid dew only. The Grove is built now, so the house pays XP too:
--
--   1. Every renovation step pays XP from its cost: cost × 0.8, rounded to 5,
--      kept between 10 and 40 (the house design's 10–40). 965 XP in all.
--   2. The nine home achievements pay XP (600 in all). Rooms stay dew only.
--   3. Once, for what is already done: each settled step and each unlocked
--      home achievement is paid its XP now, under its own claim key
--      (renovation-xp:<step>, achievement-xp:<id>), so nothing pays twice and
--      the earlier dew claims are untouched. world_grant raises the level and
--      unlocks what a level brings, as for any grant.
--
-- Data and one-time grants only: no function or table changes. Steps still
-- waiting (not settled) pay the new XP through their own claim when they settle.
-- worlds.dewdrops still equals the ledger's dew (the new rows carry 0 dew).

-- 1. Renovation steps.
update public.world_house_projects p
set reward = p.reward || jsonb_build_object('xp', greatest(10, least(40, (round(p.cost * 0.8 / 5) * 5)::int)));

-- 2. Home achievements.
update public.world_achievements a
set reward = a.reward || jsonb_build_object('xp', x.xp)
from (values
  ('first-renovation', 20),
  ('handy-pair',       60),
  ('hearth-and-home',  40),
  ('room-of-our-own',  80),
  ('home-at-last',     150),
  ('homemakers',       60),
  ('florist',          100),
  ('supper-for-two',   30),
  ('little-secrets',   60)
) as x(id, xp)
where a.id = x.id and a.category = 'home';

do $$
begin
  if (select count(*) from public.world_achievements where category = 'home' and (reward ->> 'xp')::int > 0) <> 9 then
    raise exception 'house xp: expected nine home achievements';
  end if;
end;
$$;

-- 3. The XP already earned, once per world, in the order it was earned.
do $$
declare
  r record;
begin
  for r in
    select h.space_id, h.done_by as actor, (p.reward ->> 'xp')::int as xp, 'renovation' as reason,
           'renovation-xp:' || p.id as claim, p.id as ref, h.ready_at as at
    from public.world_house_progress h
    join public.world_house_projects p on p.id = h.project_id
    where h.settled
    union all
    select u.space_id, u.unlocked_by, (a.reward ->> 'xp')::int, 'achievement',
           'achievement-xp:' || a.id, a.id, u.unlocked_at
    from public.world_achievement_unlocks u
    join public.world_achievements a on a.id = u.achievement_id
    where a.category = 'home'
    order by 1, 7, 5
  loop
    perform 1 from public.worlds w where w.space_id = r.space_id for update;
    perform public.world_grant(r.space_id, r.actor, 0, r.xp, r.reason, r.claim, r.ref);
  end loop;
end;
$$;
