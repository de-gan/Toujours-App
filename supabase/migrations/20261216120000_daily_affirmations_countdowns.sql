-- P2-2 + P2-3 · Phase 2.3: daily affirmations and multiple countdowns
--
--   * The space gets its own calendar: couple_spaces.day_timezone (default
--     America/New_York, what the weekly affirmation used), set by the owner.
--     "Today" for anything shared is the date there (space_today()).
--   * Countdowns are events (P2-2): show_countdown, plus an optional icon and
--     accent colour. The event type is the category; the description and the
--     date (an instant plus the zone it happens in) already exist. The
--     reunion is now one countdown among others; existing reunions keep
--     theirs. Either partner may now delete a date both of you can see
--     (D-5). Events are published to Realtime so changes reach both.
--   * One affirmation a day for the space (P2-3): affirmation_days holds the
--     day's own affirmation and the one both of you see now. Revealing
--     another is shared (D-6): it changes the row for both, never repeats one
--     already shown today, and "today's" can always be brought back. Only the
--     security-definer functions write; members read. Published to Realtime.
--   * The library grows from 52 to 202 affirmations, in English and French.
--
-- Nothing is renamed or dropped. affirmation_weeks and weekly_affirmation()
-- stay until the daily version is confirmed (P2-9).

-- 1. The space's calendar ---------------------------------------------------------
alter table public.couple_spaces
  add column day_timezone text not null default 'America/New_York';

create function public.check_space_day_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.day_timezone) then
    raise exception 'Unknown time zone "%"', new.day_timezone using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger check_day_timezone
before insert or update of day_timezone on public.couple_spaces
for each row execute function public.check_space_day_timezone();

-- The owner changes it (existing "Owner can update space" policy).
grant update (day_timezone) on public.couple_spaces to authenticated;

-- Today's date where the space keeps its calendar. Internal: used by the
-- definer functions below.
create function public.space_today(p_space uuid)
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone s.day_timezone)::date
  from public.couple_spaces s
  where s.id = p_space;
$$;
revoke execute on function public.space_today(uuid) from public, anon, authenticated;

-- 2. Countdowns -----------------------------------------------------------------------
alter table public.events
  add column show_countdown boolean not null default false,
  add column icon   text,
  add column accent text,
  add constraint events_icon check (
    icon is null or icon in (
      'heart', 'plane', 'gift', 'cake', 'star', 'sparkles', 'tree', 'sun', 'home', 'gem', 'party', 'flower'
    )
  ),
  add constraint events_accent check (accent is null or accent ~ '^#[0-9a-f]{6}$');

-- The reunion was the only countdown: keep counting down to it.
update public.events set show_countdown = true where event_type = 'reunion';

create index events_countdown_idx on public.events (space_id, start_at) where show_countdown;

-- D-5: either partner removes a date you can both see (drafts stay the creator's).
drop policy "Creators or owner can delete events" on public.events;
create policy "Members can delete shared events"
on public.events
for delete
to authenticated
using (
  public.is_space_member(space_id)
  and (
    created_by = (select auth.uid())
    or (status in ('scheduled', 'published') and publish_at <= now())
  )
);

-- 3. affirmation_days: the day's affirmation, and the one showing now -------------------
create table public.affirmation_days (
  space_id       uuid        not null references public.couple_spaces(id) on delete cascade,
  day            date        not null,
  -- Chosen once for the day; the same for both of you.
  affirmation_id uuid        not null references public.affirmations(id) on delete cascade,
  -- What both of you see now: the day's, or one revealed after it.
  current_id     uuid        not null references public.affirmations(id) on delete cascade,
  -- Revealed today, in order, so none comes back the same day.
  shown          uuid[]      not null default '{}',
  changed_by     uuid        references auth.users(id) on delete set null,
  chosen_at      timestamptz not null default now(),
  changed_at     timestamptz not null default now(),
  primary key (space_id, day),
  constraint affirmation_days_shown_size check (cardinality(shown) <= 500)
);

create index affirmation_days_affirmation_idx on public.affirmation_days (affirmation_id);
create index affirmation_days_current_idx on public.affirmation_days (current_id);

alter table public.affirmation_days enable row level security;
revoke all on public.affirmation_days from anon, authenticated;
grant select on public.affirmation_days to authenticated;

create policy "Members can view affirmation days"
on public.affirmation_days
for select
to authenticated
using (public.is_space_member(space_id));

-- 4. The functions ------------------------------------------------------------------
-- An affirmation both of you can read (the same rule as the library's policy).
create function public.affirmation_is_live(p_id uuid, p_space uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.affirmations a
    where a.id = p_id
      and a.space_id = p_space
      and a.status in ('scheduled', 'published')
      and a.publish_at <= now()
      and (a.expires_at is null or a.expires_at > now())
  );
$$;

-- {id, en, fr} for one affirmation.
create function public.affirmation_texts(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('id', p_id)
    || coalesce((select jsonb_object_agg(t.locale, t.content)
                 from public.affirmation_translations t
                 where t.affirmation_id = p_id), '{}'::jsonb);
$$;

-- The day as both of you see it.
create function public.affirmation_day_state(p_space uuid, p_day date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'day',            d.day,
    'next_change_at', ((d.day + 1)::timestamp at time zone s.day_timezone),
    'daily',          public.affirmation_texts(d.affirmation_id),
    'current',        public.affirmation_texts(d.current_id),
    'changed_by',     d.changed_by,
    'changed_at',     d.changed_at
  )
  from public.affirmation_days d
  join public.couple_spaces s on s.id = d.space_id
  where d.space_id = p_space and d.day = p_day;
$$;

revoke execute on function public.affirmation_is_live(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.affirmation_texts(uuid) from public, anon, authenticated;
revoke execute on function public.affirmation_day_state(uuid, date) from public, anon, authenticated;

-- The caller's space, or null.
create function public.my_space_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.space_id from public.space_memberships m where m.user_id = (select auth.uid());
$$;
revoke execute on function public.my_space_id() from public, anon, authenticated;

-- Today's affirmation for the caller's space, chosen on the first call of
-- the day: never shown before, else the one seen longest ago, with an
-- md5(id || day) tie-break so two simultaneous first calls agree. The
-- primary key is the guarantee; a day whose affirmation stopped being
-- readable is chosen again, and one whose current affirmation did goes back
-- to the day's.
create function public.daily_affirmation()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_space uuid := public.my_space_id();
  v_day   date;
  v_row   public.affirmation_days;
  v_id    uuid;
begin
  if v_space is null then
    return null;
  end if;
  v_day := public.space_today(v_space);

  select * into v_row from public.affirmation_days d where d.space_id = v_space and d.day = v_day;
  if found and public.affirmation_is_live(v_row.affirmation_id, v_space) then
    if not public.affirmation_is_live(v_row.current_id, v_space) then
      update public.affirmation_days d
      set current_id = d.affirmation_id, changed_by = null, changed_at = now()
      where d.space_id = v_space and d.day = v_day;
    end if;
    return public.affirmation_day_state(v_space, v_day);
  end if;

  select a.id into v_id
  from public.affirmations a
  left join lateral (
    select max(d.day) as last_seen
    from public.affirmation_days d
    where d.space_id = v_space and d.day < v_day and (d.affirmation_id = a.id or a.id = any (d.shown))
  ) seen on true
  where public.affirmation_is_live(a.id, v_space)
  order by seen.last_seen nulls first, md5(a.id::text || v_day::text)
  limit 1;

  if v_id is null then
    return null;
  end if;

  insert into public.affirmation_days as d (space_id, day, affirmation_id, current_id)
  values (v_space, v_day, v_id, v_id)
  on conflict on constraint affirmation_days_pkey do update
    set affirmation_id = excluded.affirmation_id,
        current_id     = excluded.current_id,
        shown          = '{}',
        changed_by     = null,
        chosen_at      = now(),
        changed_at     = now()
    where not public.affirmation_is_live(d.affirmation_id, v_space);

  return public.affirmation_day_state(v_space, v_day);
end;
$$;

-- Reveals another affirmation for both of you. `p_from` is the one the
-- caller was looking at: if the other partner already changed it, nothing
-- moves and the caller gets what is showing now, so two taps at once don't
-- skip one. Never the day's own or one already shown today (until all have
-- been), preferring those seen longest ago.
create function public.another_affirmation(p_from uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_space uuid := public.my_space_id();
  v_day   date;
  v_row   public.affirmation_days;
  v_id    uuid;
begin
  if v_space is null or public.daily_affirmation() is null then
    return null;
  end if;
  v_day := public.space_today(v_space);

  select * into v_row from public.affirmation_days d where d.space_id = v_space and d.day = v_day for update;
  if not found or v_row.current_id is distinct from p_from then
    return public.affirmation_day_state(v_space, v_day);
  end if;

  select a.id into v_id
  from public.affirmations a
  left join lateral (
    select max(d.day) as last_seen
    from public.affirmation_days d
    where d.space_id = v_space and d.day < v_day and (d.affirmation_id = a.id or a.id = any (d.shown))
  ) seen on true
  where public.affirmation_is_live(a.id, v_space)
    and a.id <> v_row.current_id
    and a.id <> v_row.affirmation_id
    and not (a.id = any (v_row.shown))
  order by seen.last_seen nulls first, random()
  limit 1;

  if v_id is null then
    -- Everything has been shown today: anything but the one on screen.
    select a.id into v_id
    from public.affirmations a
    where public.affirmation_is_live(a.id, v_space) and a.id <> v_row.current_id
    order by random()
    limit 1;
  end if;

  if v_id is not null then
    update public.affirmation_days d
    set current_id = v_id,
        shown      = (case when cardinality(d.shown) >= 500 then d.shown[2:] else d.shown end) || v_id,
        changed_by = (select auth.uid()),
        changed_at = now()
    where d.space_id = v_space and d.day = v_day;
  end if;

  return public.affirmation_day_state(v_space, v_day);
end;
$$;

-- Brings both of you back to today's own affirmation.
create function public.show_daily_affirmation()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_space uuid := public.my_space_id();
  v_day   date;
begin
  if v_space is null or public.daily_affirmation() is null then
    return null;
  end if;
  v_day := public.space_today(v_space);

  update public.affirmation_days d
  set current_id = d.affirmation_id, changed_by = (select auth.uid()), changed_at = now()
  where d.space_id = v_space and d.day = v_day and d.current_id <> d.affirmation_id;

  return public.affirmation_day_state(v_space, v_day);
end;
$$;

revoke execute on function public.daily_affirmation() from public, anon;
revoke execute on function public.another_affirmation(uuid) from public, anon;
revoke execute on function public.show_daily_affirmation() from public, anon;
grant execute on function public.daily_affirmation() to authenticated;
grant execute on function public.another_affirmation(uuid) to authenticated;
grant execute on function public.show_daily_affirmation() to authenticated;

-- 5. Realtime ------------------------------------------------------------------------
-- Subscribers only receive rows their select policies allow.
alter publication supabase_realtime add table public.events, public.affirmation_days;

-- 6. The library: 150 more, in English and French --------------------------------------
create temporary table affirmation_library (n int primary key, en text not null, fr text not null);

insert into affirmation_library (n, en, fr) values
  (1, 'We are each other’s safe place.', 'Nous sommes l’un pour l’autre un refuge.'),
  (2, 'A good morning message is a small way of holding hands.', 'Un message du matin, c’est une petite façon de se tenir la main.'),
  (3, 'We don’t need to be perfect to be good for each other.', 'Nous n’avons pas besoin d’être parfaits pour être bons l’un pour l’autre.'),
  (4, 'Today, we choose softness.', 'Aujourd’hui, nous choisissons la douceur.'),
  (5, 'Every day apart is a day we chose to keep going.', 'Chaque jour loin l’un de l’autre est un jour où nous avons choisi de continuer.'),
  (6, 'Love grows in the time we make for it.', 'L’amour grandit dans le temps que nous lui consacrons.'),
  (7, 'We hold on to the good, especially on the hard days.', 'Nous gardons le meilleur, surtout les jours difficiles.'),
  (8, 'Distance tests us, and we keep passing.', 'La distance nous met à l’épreuve, et nous la réussissons encore.'),
  (9, 'We are learning each other by heart.', 'Nous apprenons l’autre par cœur.'),
  (10, 'A shared joke can cross any ocean.', 'Une blague partagée peut traverser n’importe quel océan.'),
  (11, 'We save our best stories for each other.', 'Nous gardons nos plus belles histoires pour l’autre.'),
  (12, 'Being heard is a kind of being held.', 'Être écouté, c’est une façon d’être serré dans les bras.'),
  (13, 'We are building something that lasts.', 'Nous construisons quelque chose qui dure.'),
  (14, 'We can be tired and still be tender.', 'On peut être fatigués et rester tendres.'),
  (15, 'Love lives in the details we remember.', 'L’amour se loge dans les détails dont on se souvient.'),
  (16, 'We are each other’s biggest fans.', 'Nous sommes les plus grands admirateurs l’un de l’autre.'),
  (17, 'The next hug is already on its way.', 'Le prochain câlin est déjà en route.'),
  (18, 'We make the ordinary feel special.', 'Nous rendons l’ordinaire un peu extraordinaire.'),
  (19, 'Asking for what we need is a kindness.', 'Demander ce dont on a besoin est une forme de bienveillance.'),
  (20, 'Even our silences feel like company.', 'Même nos silences ressemblent à de la compagnie.'),
  (21, 'We keep choosing each other, on purpose.', 'Nous continuons de nous choisir, délibérément.'),
  (22, 'Our love is steady, not loud.', 'Notre amour est constant, pas bruyant.'),
  (23, 'Today is one page of a long and lovely story.', 'Aujourd’hui est une page d’une longue et belle histoire.'),
  (24, 'We are proud of how far we have come.', 'Nous sommes fiers du chemin parcouru.'),
  (25, 'We don’t keep score; we keep each other.', 'Nous ne tenons pas les comptes : nous nous gardons l’un l’autre.'),
  (26, 'A little patience goes a long way between us.', 'Un peu de patience va loin entre nous.'),
  (27, 'We can disagree and still be on the same side.', 'Nous pouvons être en désaccord et rester du même côté.'),
  (28, 'Our hearts keep the same time, whatever the clock says.', 'Nos cœurs battent à la même heure, quoi qu’en dise l’horloge.'),
  (29, 'We are allowed to miss each other out loud.', 'Nous avons le droit de nous manquer à voix haute.'),
  (30, 'Love is the reason the distance is worth it.', 'L’amour est la raison pour laquelle la distance en vaut la peine.'),
  (31, 'We bring out the best in each other.', 'Nous faisons ressortir le meilleur l’un de l’autre.'),
  (32, 'Every plan we make is a promise to the future.', 'Chaque projet que nous faisons est une promesse faite à l’avenir.'),
  (33, 'There is room in our love for bad days.', 'Notre amour a de la place pour les mauvais jours.'),
  (34, 'We notice the effort, and we say so.', 'Nous remarquons les efforts, et nous le disons.'),
  (35, 'We collect moments, not things.', 'Nous collectionnons les moments, pas les choses.'),
  (36, 'A kind word today can carry us all week.', 'Un mot gentil aujourd’hui peut nous porter toute la semaine.'),
  (37, 'We are gentle with each other’s hearts.', 'Nous prenons soin du cœur de l’autre.'),
  (38, 'We celebrate each other out loud.', 'Nous nous célébrons l’un l’autre, haut et fort.'),
  (39, 'The best conversations are the ones that run late.', 'Les meilleures conversations sont celles qui finissent tard.'),
  (40, 'We trust the timing of our story.', 'Nous faisons confiance au rythme de notre histoire.'),
  (41, 'Love is a verb, and we practise it daily.', 'Aimer est un verbe, et nous le conjuguons chaque jour.'),
  (42, 'We can always start again, together.', 'Nous pouvons toujours recommencer, ensemble.'),
  (43, 'Our love is a quiet kind of brave.', 'Notre amour est une forme de courage tranquille.'),
  (44, 'We make each other’s worries lighter.', 'Nous rendons les soucis de l’autre plus légers.'),
  (45, 'We hold space for each other’s feelings.', 'Nous faisons de la place aux émotions de l’autre.'),
  (46, 'Laughter is our favourite shortcut.', 'Le rire est notre raccourci préféré.'),
  (47, 'Our next reunion is already being written.', 'Nos prochaines retrouvailles s’écrivent déjà.'),
  (48, 'We say “I love you” as if it were news.', 'Nous disons « je t’aime » comme si c’était une nouvelle.'),
  (49, 'We are worth slowing down for.', 'Nous valons la peine de ralentir.'),
  (50, 'Our love is a habit we never want to break.', 'Notre amour est une habitude que nous ne voulons jamais perdre.'),
  (51, 'We are better together than apart, and we know it.', 'Nous sommes mieux ensemble que séparés, et nous le savons.'),
  (52, 'Little rituals keep us close.', 'Les petits rituels nous gardent proches.'),
  (53, 'Today we look for one thing we are grateful for in each other.', 'Aujourd’hui, nous cherchons une chose qui nous rend reconnaissants envers l’autre.'),
  (54, 'We can be soft and strong at the same time.', 'Nous pouvons être doux et forts à la fois.'),
  (55, 'Our love has room to grow.', 'Notre amour a de la place pour grandir.'),
  (56, 'We share the weight and double the joy.', 'Nous partageons le poids et doublons la joie.'),
  (57, 'We are each other’s good news.', 'Nous sommes la bonne nouvelle l’un de l’autre.'),
  (58, 'Even far apart, we move forward together.', 'Même loin, nous avançons ensemble.'),
  (59, 'We keep our promises simple and our love immense.', 'Nous gardons nos promesses simples et notre amour immense.'),
  (60, 'A thoughtful question is a gift.', 'Une question attentionnée est un cadeau.'),
  (61, 'We think the best of each other.', 'Nous pensons le meilleur l’un de l’autre.'),
  (62, 'We are never too busy for us.', 'Nous ne sommes jamais trop occupés pour nous.'),
  (63, 'Love is in how we say goodnight.', 'L’amour est dans notre façon de nous dire bonne nuit.'),
  (64, 'Tomorrow is another chance to be kind.', 'Demain est une nouvelle occasion d’être bienveillants.'),
  (65, 'We let each other be fully ourselves.', 'Nous nous laissons être pleinement nous-mêmes.'),
  (66, 'The miles between us are only miles.', 'Les kilomètres entre nous ne sont que des kilomètres.'),
  (67, 'We find home in each other’s voice.', 'Nous trouvons un foyer dans la voix de l’autre.'),
  (68, 'We make room for rest, and for each other.', 'Nous faisons de la place au repos, et à l’autre.'),
  (69, 'Our love is worth protecting.', 'Notre amour vaut la peine d’être protégé.'),
  (70, 'A long day ends better with us.', 'Une longue journée se termine mieux avec nous.'),
  (71, 'We are still discovering how much we love each other.', 'Nous découvrons encore à quel point nous nous aimons.'),
  (72, 'We are patient with the way the other grows.', 'Nous sommes patients avec la façon dont l’autre grandit.'),
  (73, 'We know how to say sorry, and we mean it.', 'Nous savons nous excuser, et nous le pensons.'),
  (74, 'Good things are coming, and we will share them.', 'De belles choses arrivent, et nous les partagerons.'),
  (75, 'We remind each other to breathe.', 'Nous nous rappelons l’un l’autre de respirer.'),
  (76, 'Our love is the calm in a busy week.', 'Notre amour est le calme d’une semaine chargée.'),
  (77, 'We dream out loud, together.', 'Nous rêvons à voix haute, ensemble.'),
  (78, 'Being apart has taught us how to stay close.', 'Être séparés nous a appris à rester proches.'),
  (79, 'We are grateful for the ordinary days too.', 'Nous sommes reconnaissants aussi pour les jours ordinaires.'),
  (80, 'We meet hard moments with soft hearts.', 'Nous affrontons les moments difficiles avec un cœur tendre.'),
  (81, 'A photo can say “I thought of you”.', 'Une photo peut dire « j’ai pensé à toi ».'),
  (82, 'We always keep a little light on for each other.', 'Nous laissons toujours une petite lumière allumée pour l’autre.'),
  (83, 'We know how to make each other smile.', 'Nous savons nous faire sourire.'),
  (84, 'There is nothing we cannot talk about.', 'Il n’y a rien dont nous ne puissions parler.'),
  (85, 'Love looks ahead, and so do we.', 'L’amour regarde devant, et nous aussi.'),
  (86, 'Together, we make the waiting lighter.', 'Ensemble, nous rendons l’attente plus légère.'),
  (87, 'We honour the effort it takes to love from afar.', 'Nous honorons l’effort qu’il faut pour aimer de loin.'),
  (88, 'We are kind to each other first.', 'Nous sommes d’abord bienveillants l’un envers l’autre.'),
  (89, 'Every small yes builds a big us.', 'Chaque petit oui construit un grand nous.'),
  (90, 'We give each other the benefit of the doubt.', 'Nous nous accordons le bénéfice du doute.'),
  (91, 'Our favourite plans have both our names on them.', 'Nos projets préférés portent nos deux noms.'),
  (92, 'We are proud to be us.', 'Nous sommes fiers d’être nous.'),
  (93, 'Today, love goes first.', 'Aujourd’hui, l’amour passe en premier.'),
  (94, 'We make room for joy, even on busy days.', 'Nous faisons de la place à la joie, même les jours chargés.'),
  (95, 'We are a work in progress, and a beautiful one.', 'Nous sommes une œuvre en cours, et elle est belle.'),
  (96, 'Love is remembering what matters to the other.', 'Aimer, c’est se souvenir de ce qui compte pour l’autre.'),
  (97, 'We stay curious about each other’s days.', 'Nous restons curieux de la journée de l’autre.'),
  (98, 'We know the way back to each other.', 'Nous connaissons le chemin qui nous ramène l’un à l’autre.'),
  (99, 'One day, this distance will be a story we tell.', 'Un jour, cette distance sera une histoire que nous raconterons.'),
  (100, 'We hold hands across the miles.', 'Nous nous tenons la main par-delà les kilomètres.'),
  (101, 'We bring each other peace.', 'Nous nous apportons la paix.'),
  (102, 'Every “goodnight” also means “see you soon”.', 'Chaque « bonne nuit » veut aussi dire « à bientôt ».'),
  (103, 'We are lucky, and we know it.', 'Nous avons de la chance, et nous le savons.'),
  (104, 'Our love speaks softly and stays.', 'Notre amour parle doucement et reste.'),
  (105, 'Together, we grow braver.', 'Ensemble, nous devenons plus courageux.'),
  (106, 'We know when to talk and when to simply listen.', 'Nous savons quand parler et quand simplement écouter.'),
  (107, 'We are each other’s calm after the storm.', 'Nous sommes l’un pour l’autre le calme après la tempête.'),
  (108, 'We treat each other’s hearts like treasure.', 'Nous traitons le cœur de l’autre comme un trésor.'),
  (109, 'Our love is a choice we are glad to make.', 'Notre amour est un choix que nous sommes heureux de faire.'),
  (110, 'We send love in small doses, all day long.', 'Nous nous envoyons de l’amour par petites touches, toute la journée.'),
  (111, 'We look after each other, even from far away.', 'Nous veillons l’un sur l’autre, même de loin.'),
  (112, 'We let each other surprise us.', 'Nous nous laissons surprendre l’un par l’autre.'),
  (113, 'We are the best part of each other’s day.', 'Nous sommes le meilleur moment de la journée de l’autre.'),
  (114, 'We know how to forgive ourselves too.', 'Nous savons aussi nous pardonner à nous-mêmes.'),
  (115, 'We are still falling for each other.', 'Nous continuons de tomber amoureux l’un de l’autre.'),
  (116, 'We take care of us.', 'Nous prenons soin de nous.'),
  (117, 'Our future has room for every dream we share.', 'Notre avenir a de la place pour chacun de nos rêves communs.'),
  (118, 'We are thankful for the time we are given.', 'Nous sommes reconnaissants pour le temps qui nous est donné.'),
  (119, 'We make memories, even at a distance.', 'Nous créons des souvenirs, même à distance.'),
  (120, 'We keep each other’s secrets safe.', 'Nous gardons précieusement les secrets de l’autre.'),
  (121, 'We are allowed to need each other.', 'Nous avons le droit d’avoir besoin l’un de l’autre.'),
  (122, 'Love is the reason we keep showing up.', 'L’amour est la raison pour laquelle nous sommes toujours là.'),
  (123, 'We choose words that soothe.', 'Nous choisissons des mots qui apaisent.'),
  (124, 'Our love is in no hurry; it is here to stay.', 'Notre amour n’est pas pressé : il est là pour rester.'),
  (125, 'We find each other in every song we share.', 'Nous nous retrouvons dans chaque chanson que nous partageons.'),
  (126, 'We truly see each other.', 'Nous nous voyons vraiment.'),
  (127, 'We stay steady when the other is shaken.', 'Nous restons solides quand l’autre vacille.'),
  (128, 'Our love is generous with second chances.', 'Notre amour est généreux en secondes chances.'),
  (129, 'We are our own kind of family.', 'Nous sommes notre propre famille.'),
  (130, 'We share the little things and the big ones.', 'Nous partageons les petites choses comme les grandes.'),
  (131, 'Today is a good day to plan something together.', 'Aujourd’hui est un bon jour pour préparer quelque chose ensemble.'),
  (132, 'We keep learning how to love each other better.', 'Nous apprenons sans cesse à mieux nous aimer.'),
  (133, 'We are proof that love can travel.', 'Nous sommes la preuve que l’amour sait voyager.'),
  (134, 'We carry each other everywhere, one message at a time.', 'Nous nous emportons partout, un message à la fois.'),
  (135, 'Together, we are gentler.', 'Ensemble, nous sommes plus doux.'),
  (136, 'We are worth every mile.', 'Nous valons chaque kilomètre.'),
  (137, 'We give each other our best, not what is left over.', 'Nous nous donnons le meilleur de nous, pas ce qu’il en reste.'),
  (138, 'Love makes the time difference feel smaller.', 'L’amour rend le décalage horaire plus petit.'),
  (139, 'We hold our plans lightly and each other closely.', 'Nous tenons nos projets avec légèreté, et l’un l’autre avec force.'),
  (140, 'We let ourselves be loved.', 'Nous nous laissons aimer.'),
  (141, 'A slow evening together is a treasure.', 'Une soirée tranquille ensemble est un trésor.'),
  (142, 'We are building a life we both want to live.', 'Nous construisons une vie que nous voulons vivre tous les deux.'),
  (143, 'In hard moments, we turn towards each other.', 'Dans les moments difficiles, nous nous tournons l’un vers l’autre.'),
  (144, 'Our love is the best thing we have made.', 'Notre amour est la plus belle chose que nous ayons créée.'),
  (145, 'We know that we are loved.', 'Nous savons que nous sommes aimés.'),
  (146, 'Every day of our story counts.', 'Chaque jour de notre histoire compte.'),
  (147, 'We dance badly, and happily.', 'Nous dansons mal, et avec bonheur.'),
  (148, 'We cheer each other on.', 'Nous nous encourageons l’un l’autre.'),
  (149, 'Our love fits in a message and fills a whole day.', 'Notre amour tient dans un message et remplit une journée entière.'),
  (150, 'We are looking towards the same future.', 'Nous regardons vers le même avenir.');

-- Into every space, as its owner (like the first 52), skipping any text the
-- space already has.
create temporary table affirmation_seed as
select gen_random_uuid() as id, m.space_id, m.user_id, l.en, l.fr
from public.space_memberships m
cross join affirmation_library l
where m.role = 'owner'
  and not exists (
    select 1
    from public.affirmations a
    join public.affirmation_translations t on t.affirmation_id = a.id and t.locale = 'en'
    where a.space_id = m.space_id and t.content = l.en
  );

insert into public.affirmations (id, space_id, created_by, status, publish_at)
select id, space_id, user_id, 'published', now() from affirmation_seed;

insert into public.affirmation_translations (affirmation_id, locale, content)
select id, 'en', en from affirmation_seed
union all
select id, 'fr', fr from affirmation_seed;

drop table affirmation_seed;
drop table affirmation_library;
