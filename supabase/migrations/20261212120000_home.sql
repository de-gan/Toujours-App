-- M-27 · Home: the weekly affirmation, its library, and event integrity
--
-- Decisions (2026-12-11):
--   * One affirmation a week, the same for both members. It changes on Monday
--     at 00:00 Eastern time (America/New_York, so it follows daylight saving).
--   * The library: 52 affirmations in English and French, written for
--     Toujours and stored in the space's existing `affirmations` table
--     (attributed to the space owner, who may edit or archive them).
--     Affirmations either member adds later join the same rotation.
--   * The reunion date and other upcoming dates are `events` (M-16 option B),
--     set from Home by either member.
--
-- Nothing is renamed or dropped. `events` and `affirmations` held 0 rows
-- when this was written.

-- 1. events: input checks ------------------------------------------------------
alter table public.events
  add constraint events_title_length       check (char_length(btrim(title)) between 1 and 200),
  add constraint events_description_length check (description is null or char_length(description) <= 2000);

-- The time zone an event happens in must be a real IANA zone (it is used to
-- show the date where it happens, for both members).
create or replace function public.check_event_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.timezone) then
    raise exception 'Unknown time zone "%"', new.timezone using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_event_timezone() from public, anon, authenticated;

create trigger check_timezone
before insert or update of timezone on public.events
for each row execute function public.check_event_timezone();

-- 2. affirmation_weeks: which affirmation each week showed ------------------------
-- One row per space and week, written only by weekly_affirmation(). Keeping
-- the choice (instead of recomputing it) means adding or archiving an
-- affirmation never changes the current week's, and the history lets the
-- rotation go through the whole library before repeating.
create table public.affirmation_weeks (
  space_id       uuid        not null references public.couple_spaces(id) on delete cascade,
  week_start     date        not null,
  affirmation_id uuid        not null references public.affirmations(id) on delete cascade,
  chosen_at      timestamptz not null default now(),
  primary key (space_id, week_start),
  constraint affirmation_weeks_monday check (extract(isodow from week_start) = 1)
);

create index affirmation_weeks_affirmation_idx on public.affirmation_weeks (affirmation_id);

alter table public.affirmation_weeks enable row level security;

revoke all on public.affirmation_weeks from anon, authenticated;
grant select on public.affirmation_weeks to authenticated;

create policy "Members can view affirmation weeks"
on public.affirmation_weeks
for select
to authenticated
using (public.is_space_member(space_id));

-- 3. weekly_affirmation(): this week's affirmation for the caller's space ------
-- Chooses only among affirmations both members can read (scheduled or
-- published, publish_at passed, not expired): never a draft. The first call
-- of the week records the choice; every later call, by either member,
-- returns the same one. If that affirmation is archived or deleted during
-- the week, the next call chooses again.
-- Order: never shown first, then the longest ago; ties are broken by a hash
-- of the id and the week, so two simultaneous first calls agree.
create or replace function public.weekly_affirmation()
returns table (affirmation_id uuid, week_start date, next_change_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_space uuid;
  v_week  date := (date_trunc('week', now() at time zone 'America/New_York'))::date;
  v_id    uuid;
begin
  select m.space_id into v_space
  from public.space_memberships m
  where m.user_id = (select auth.uid());
  if v_space is null then
    return;
  end if;

  select w.affirmation_id into v_id
  from public.affirmation_weeks w
  join public.affirmations a on a.id = w.affirmation_id
  where w.space_id = v_space
    and w.week_start = v_week
    and a.status in ('scheduled', 'published')
    and a.publish_at <= now()
    and (a.expires_at is null or a.expires_at > now());

  if v_id is null then
    select a.id into v_id
    from public.affirmations a
    left join lateral (
      select max(w.week_start) as last_shown
      from public.affirmation_weeks w
      where w.space_id = v_space and w.affirmation_id = a.id and w.week_start < v_week
    ) seen on true
    where a.space_id = v_space
      and a.status in ('scheduled', 'published')
      and a.publish_at <= now()
      and (a.expires_at is null or a.expires_at > now())
    order by seen.last_shown nulls first, md5(a.id::text || v_week::text)
    limit 1;

    if v_id is null then
      return;
    end if;

    -- Keep a concurrent first call's choice unless it is no longer readable.
    insert into public.affirmation_weeks as w (space_id, week_start, affirmation_id)
    values (v_space, v_week, v_id)
    on conflict on constraint affirmation_weeks_pkey do update
      set affirmation_id = excluded.affirmation_id, chosen_at = now()
      where not exists (
        select 1 from public.affirmations a
        where a.id = w.affirmation_id
          and a.status in ('scheduled', 'published')
          and a.publish_at <= now()
          and (a.expires_at is null or a.expires_at > now())
      );

    select w.affirmation_id into v_id
    from public.affirmation_weeks w
    where w.space_id = v_space and w.week_start = v_week;
  end if;

  return query
  select v_id, v_week, ((v_week + 7)::timestamp at time zone 'America/New_York');
end;
$$;

revoke execute on function public.weekly_affirmation() from public, anon;
grant execute on function public.weekly_affirmation() to authenticated;

-- 4. The library -------------------------------------------------------------------
create temporary table affirmation_library (n int primary key, en text not null, fr text not null);

insert into affirmation_library (n, en, fr) values
  (1, 'We are closer than any map can show.', 'Nous sommes plus proches qu’aucune carte ne peut le montrer.'),
  (2, 'Love is a daily choice, and we keep making it.', 'L’amour est un choix de chaque jour, et nous continuons de le faire.'),
  (3, 'Small gestures carry the furthest.', 'Ce sont les petits gestes qui portent le plus loin.'),
  (4, 'Every goodbye brings us one day closer to the next hello.', 'Chaque au revoir nous rapproche d’un jour de nos prochaines retrouvailles.'),
  (5, 'We grow best side by side, even from afar.', 'Nous grandissons mieux côte à côte, même de loin.'),
  (6, 'Patience is its own kind of tenderness.', 'La patience est une forme de tendresse.'),
  (7, 'Our story is written in the little things.', 'Notre histoire s’écrit dans les petites choses.'),
  (8, 'There is no rush. We have all the time we choose to give each other.', 'Rien ne presse. Nous avons tout le temps que nous choisissons de nous donner.'),
  (9, 'Home is not a place; it is the two of us.', 'Notre maison n’est pas un lieu : c’est nous deux.'),
  (10, 'We listen to understand, not to answer.', 'Nous écoutons pour comprendre, pas pour répondre.'),
  (11, 'Kindness on a hard day counts double.', 'La douceur, un jour difficile, compte double.'),
  (12, 'Trust is built one kept promise at a time.', 'La confiance se construit une promesse tenue à la fois.'),
  (13, 'The best is not behind us; it is waiting for us.', 'Le meilleur n’est pas derrière nous : il nous attend.'),
  (14, 'We laugh more when we laugh together.', 'On rit davantage quand on rit ensemble.'),
  (15, 'Our differences make every conversation worth having.', 'Nos différences donnent du prix à chaque conversation.'),
  (16, 'Love is noticing, again and again.', 'Aimer, c’est remarquer, encore et encore.'),
  (17, 'We are a team, even across time zones.', 'Nous formons une équipe, même d’un fuseau horaire à l’autre.'),
  (18, 'Saying thank you never gets old.', 'Dire merci ne se démode jamais.'),
  (19, 'Some days we carry each other. That is the promise, and it is a good one.', 'Certains jours, on se porte l’un l’autre. C’est notre promesse, et elle est belle.'),
  (20, 'Our future is a place we are building together.', 'Notre avenir est un lieu que nous bâtissons ensemble.'),
  (21, 'Ordinary moments are where love lives.', 'C’est dans les moments ordinaires que l’amour habite.'),
  (22, 'We forgive quickly and remember the good.', 'Nous pardonnons vite et nous gardons le meilleur en mémoire.'),
  (23, 'Missing each other is proof of what we have.', 'Se manquer, c’est la preuve de ce que nous avons.'),
  (24, 'We make room for each other’s dreams.', 'Nous faisons de la place aux rêves de l’autre.'),
  (25, 'A message at the right moment can change a whole day.', 'Un message au bon moment peut changer toute une journée.'),
  (26, 'We choose curiosity over assumptions.', 'Nous choisissons la curiosité plutôt que les suppositions.'),
  (27, 'Rest is part of love too.', 'Se reposer fait aussi partie de l’amour.'),
  (28, 'We are allowed to go slowly.', 'Nous avons le droit d’aller lentement.'),
  (29, 'Our reunions are always worth the wait.', 'Nos retrouvailles valent toujours l’attente.'),
  (30, 'Understanding each other is a gift we give every day.', 'Se comprendre est un cadeau que nous nous faisons chaque jour.'),
  (31, 'Our love speaks both our languages.', 'Notre amour parle nos deux langues.'),
  (32, 'We celebrate the small wins, together.', 'Nous célébrons les petites victoires, ensemble.'),
  (33, 'Honesty is a form of closeness.', 'L’honnêteté est une forme de proximité.'),
  (34, 'The moon we see tonight is the same one.', 'La lune que nous voyons ce soir est la même.'),
  (35, 'We make plans, we hope, and we stay open to surprises.', 'Nous faisons des projets, nous espérons, et nous restons ouverts aux surprises.'),
  (36, 'Gentleness is strength, held with care.', 'La douceur est une force, tenue avec soin.'),
  (37, 'The promises that matter most are the small, daily ones.', 'Les promesses qui comptent le plus sont les petites, celles de chaque jour.'),
  (38, 'Love is a place we always come back to.', 'L’amour est un endroit où l’on revient toujours.'),
  (39, 'When something happens, we want to tell each other first.', 'Quand il se passe quelque chose, c’est à l’autre que nous voulons le dire en premier.'),
  (40, 'Hard conversations are a sign of a strong bond.', 'Les conversations difficiles sont le signe d’un lien solide.'),
  (41, 'We give each other space, and we always come back.', 'Nous nous laissons de l’espace, et nous revenons toujours.'),
  (42, 'Today is a good day to say what we admire in each other.', 'Aujourd’hui est un bon jour pour dire ce que nous admirons chez l’autre.'),
  (43, 'Together is where we like to be most.', 'C’est ensemble que nous aimons le plus être.'),
  (44, 'We keep our memories close and make room for new ones.', 'Nous gardons nos souvenirs près de nous et faisons de la place pour de nouveaux.'),
  (45, 'Love does not need perfect conditions.', 'L’amour n’a pas besoin de conditions parfaites.'),
  (46, 'Each week brings us a little closer.', 'Chaque semaine nous rapproche un peu plus.'),
  (47, 'We believe in us.', 'Nous croyons en nous.'),
  (48, 'Tenderness is never wasted.', 'La tendresse n’est jamais perdue.'),
  (49, 'We meet each other where we are.', 'Nous nous rejoignons là où nous en sommes.'),
  (50, 'There is always something new to discover in each other.', 'Il y a toujours quelque chose de nouveau à découvrir chez l’autre.'),
  (51, 'We are worth the effort, always.', 'Nous valons l’effort, toujours.'),
  (52, 'The waiting is part of the story, and the story is ours.', 'L’attente fait partie de l’histoire, et cette histoire est la nôtre.');

create temporary table affirmation_seed as
select gen_random_uuid() as id, m.space_id, m.user_id, l.en, l.fr
from public.space_memberships m
cross join affirmation_library l
where m.role = 'owner';

insert into public.affirmations (id, space_id, created_by, status, publish_at)
select id, space_id, user_id, 'published', now() from affirmation_seed;

insert into public.affirmation_translations (affirmation_id, locale, content)
select id, 'en', en from affirmation_seed
union all
select id, 'fr', fr from affirmation_seed;

drop table affirmation_seed;
drop table affirmation_library;
