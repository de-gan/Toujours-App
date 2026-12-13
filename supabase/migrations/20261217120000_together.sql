-- P2-6 + P2-7 + P2-8 · Phase 2.4: the Together page
--
--   * Check In (P2-7): a check-in is a mood_checkins row. It gains three
--     optional lines, what I want / need / would like. Each submission is a
--     new row, so the latest is "now" and the rest are the history. The mood
--     list becomes the one the page offers; the existing rows are converted
--     to the closest new mood (amazing → excited, good → happy, okay → calm,
--     low → sad, difficult → overwhelmed).
--   * Bucket list: an optional category and photo. Either partner may now
--     change or remove any item (the creator-only guard and delete policy
--     are replaced); a photo can only be attached by the person who uploaded
--     it, from this space.
--   * Daily Connection (P2-6): one activity a day for the space, in its
--     calendar (space_today()). Chosen on the first read of the day, least
--     recently used first and never the same kind two days running. Each of
--     you answers on your own; your partner's answer becomes readable once
--     you have answered (D-8). Days stay, so past activities can be revisited.
--   * Conversation cards (P2-8): one shared table per space (the card on it,
--     face down or turned over), the least recently drawn card next, and
--     favourites saved for both of you.
--   * Libraries: 124 activities and 160 cards, in English and French, read
--     only through the functions. Changes to the day's answers and to the
--     card table are announced on the private `together:{space}` topic.
--
-- Nothing is renamed or dropped except the bucket list's creator-only guard
-- (trigger, function and delete policy), which "either partner" replaces.

-- 1. Check In: moods and what each of you needs ----------------------------------

alter table public.mood_checkins drop constraint mood_checkins_mood_check;

update public.mood_checkins
set mood = case mood
  when 'amazing'   then 'excited'
  when 'good'      then 'happy'
  when 'okay'      then 'calm'
  when 'low'       then 'sad'
  when 'difficult' then 'overwhelmed'
end
where mood in ('amazing', 'good', 'okay', 'low', 'difficult');

alter table public.mood_checkins
  add constraint mood_checkins_mood_check check (mood in (
    'happy', 'loved', 'excited', 'calm', 'tired', 'stressed',
    'sad', 'overwhelmed', 'lonely', 'frustrated', 'other')),
  add column want       text,
  add column need       text,
  add column would_like text,
  add constraint mood_checkins_want_length       check (want       is null or char_length(btrim(want))       between 1 and 500),
  add constraint mood_checkins_need_length       check (need       is null or char_length(btrim(need))       between 1 and 500),
  add constraint mood_checkins_would_like_length check (would_like is null or char_length(btrim(would_like)) between 1 and 500);

-- 2. Bucket list: category, photo, either partner edits ---------------------------

alter table public.bucket_list_items
  add column category text,
  add column media_asset_id uuid references public.media_assets (id) on delete set null,
  add constraint bucket_list_items_category_check check (category is null or category in (
    'travel', 'food', 'adventure', 'experience', 'home', 'romantic', 'future', 'other'));

create index bucket_list_items_media_idx on public.bucket_list_items (media_asset_id) where media_asset_id is not null;

-- A new photo must be a photo of this space, uploaded by whoever attaches it.
create function public.check_bucket_media()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.media_asset_id is not null
     and (tg_op = 'INSERT' or new.media_asset_id is distinct from old.media_asset_id)
     and not exists (
       select 1 from public.media_assets m
       where m.id = new.media_asset_id
         and m.space_id = new.space_id
         and m.media_type in ('photo', 'drawing')
         and m.visibility = 'shared'
         and m.uploaded_by = coalesce((select auth.uid()), m.uploaded_by)
     ) then
    raise exception 'This photo can''t be attached here' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger check_media
  before insert or update of media_asset_id on public.bucket_list_items
  for each row execute function public.check_bucket_media();

drop trigger guard_edits on public.bucket_list_items;
drop function public.guard_bucket_list_edits();

drop policy "Creators can delete bucket items" on public.bucket_list_items;
create policy "Members can delete bucket items" on public.bucket_list_items
  for delete to authenticated
  using (public.is_space_member(space_id));

-- 3. Daily Connection ---------------------------------------------------------------

create table public.connection_activities (
  id          uuid        primary key default gen_random_uuid(),
  kind        text        not null,
  response    text        not null,
  prompt_en   text        not null,
  prompt_fr   text        not null,
  option_a_en text,
  option_a_fr text,
  option_b_en text,
  option_b_fr text,
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  constraint connection_activities_kind check (kind in (
    'question', 'challenge', 'would_you_rather', 'finish_sentence', 'memory', 'appreciation', 'creative')),
  constraint connection_activities_response check (response in ('text', 'choice', 'done')),
  constraint connection_activities_prompts check (
    char_length(prompt_en) between 1 and 500 and char_length(prompt_fr) between 1 and 500),
  constraint connection_activities_options check (
    (response = 'choice'
      and option_a_en is not null and option_a_fr is not null
      and option_b_en is not null and option_b_fr is not null)
    or (response <> 'choice'
      and option_a_en is null and option_a_fr is null
      and option_b_en is null and option_b_fr is null)),
  constraint connection_activities_prompt_en_key unique (prompt_en)
);

create table public.connection_days (
  space_id    uuid        not null references public.couple_spaces (id) on delete cascade,
  day         date        not null,
  activity_id uuid        not null references public.connection_activities (id),
  chosen_at   timestamptz not null default now(),
  primary key (space_id, day)
);
create index connection_days_activity_idx on public.connection_days (activity_id);

create table public.connection_responses (
  space_id   uuid        not null,
  day        date        not null,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  answer     text,
  choice     smallint,
  done_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (space_id, day, user_id),
  foreign key (space_id, day) references public.connection_days (space_id, day) on delete cascade,
  constraint connection_responses_answer check (answer is null or char_length(btrim(answer)) between 1 and 1000),
  constraint connection_responses_choice check (choice is null or choice in (0, 1)),
  constraint connection_responses_something check (answer is not null or choice is not null or done_at is not null)
);
create index connection_responses_user_idx on public.connection_responses (user_id);

alter table public.connection_activities enable row level security;
alter table public.connection_days       enable row level security;
alter table public.connection_responses  enable row level security;
revoke all on public.connection_activities, public.connection_days, public.connection_responses from anon, authenticated;
grant select on public.connection_days, public.connection_responses to authenticated;

-- Whether the caller has answered that day (used by the reveal policy; a
-- policy on connection_responses can't query the table itself).
create function public.connection_answered(p_space uuid, p_day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.connection_responses r
    where r.space_id = p_space and r.day = p_day and r.user_id = (select auth.uid())
  );
$$;
revoke execute on function public.connection_answered(uuid, date) from public, anon;
grant execute on function public.connection_answered(uuid, date) to authenticated;

create policy "Members can view connection days" on public.connection_days
  for select to authenticated
  using (public.is_space_member(space_id));

create policy "Members see their answers, and their partner's once they answered" on public.connection_responses
  for select to authenticated
  using (
    public.is_space_member(space_id)
    and (user_id = (select auth.uid()) or public.connection_answered(space_id, day))
  );

-- The activity, in both languages, as the page shows it.
create function public.connection_activity_json(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id',       a.id,
    'kind',     a.kind,
    'response', a.response,
    'prompt',   jsonb_build_object('en', a.prompt_en, 'fr', a.prompt_fr),
    'options',  case when a.response = 'choice' then jsonb_build_array(
                  jsonb_build_object('en', a.option_a_en, 'fr', a.option_a_fr),
                  jsonb_build_object('en', a.option_b_en, 'fr', a.option_b_fr)) end
  )
  from public.connection_activities a
  where a.id = p_id;
$$;

-- One day as `p_user` may see it: their own answer, and the partner's only
-- once they have answered themselves (otherwise just whether they have).
create function public.connection_day_state(p_space uuid, p_day date, p_user uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'day',            d.day,
    'next_change_at', ((d.day + 1)::timestamp at time zone s.day_timezone),
    'activity',       public.connection_activity_json(d.activity_id),
    'mine', (
      select jsonb_build_object('answer', r.answer, 'choice', r.choice, 'done_at', r.done_at, 'updated_at', r.updated_at)
      from public.connection_responses r
      where r.space_id = d.space_id and r.day = d.day and r.user_id = p_user),
    'partner', (
      select jsonb_build_object(
        'user_id',    r.user_id,
        'revealed',   mine.answered,
        'answer',     case when mine.answered then r.answer end,
        'choice',     case when mine.answered then r.choice end,
        'done_at',    case when mine.answered then r.done_at end,
        'updated_at', r.updated_at)
      from public.connection_responses r
      where r.space_id = d.space_id and r.day = d.day and r.user_id <> p_user)
  )
  from public.connection_days d
  join public.couple_spaces s on s.id = d.space_id
  cross join lateral (
    select exists (
      select 1 from public.connection_responses x
      where x.space_id = d.space_id and x.day = d.day and x.user_id = p_user
    ) as answered
  ) mine
  where d.space_id = p_space and d.day = p_day;
$$;

revoke execute on function public.connection_activity_json(uuid) from public, anon, authenticated;
revoke execute on function public.connection_day_state(uuid, date, uuid) from public, anon, authenticated;

-- Today's activity for the caller's space, chosen on the first call of the
-- day: never used before, else the one used longest ago, never the same kind
-- as the day before (unless nothing else is left), with an md5(id || day)
-- tie-break so two simultaneous first calls agree. The primary key is the
-- guarantee.
create function public.daily_connection()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_space uuid := public.my_space_id();
  v_day   date;
  v_prev  text;
  v_id    uuid;
begin
  if v_space is null then
    return null;
  end if;
  v_day := public.space_today(v_space);

  if not exists (select 1 from public.connection_days d where d.space_id = v_space and d.day = v_day) then
    select a.kind into v_prev
    from public.connection_days d
    join public.connection_activities a on a.id = d.activity_id
    where d.space_id = v_space and d.day < v_day
    order by d.day desc
    limit 1;

    select a.id into v_id
    from public.connection_activities a
    left join lateral (
      select max(d.day) as last_used
      from public.connection_days d
      where d.space_id = v_space and d.activity_id = a.id
    ) used on true
    where a.active
    order by (a.kind = v_prev) nulls first, used.last_used nulls first, md5(a.id::text || v_day::text)
    limit 1;

    if v_id is null then
      return null;
    end if;

    insert into public.connection_days (space_id, day, activity_id)
    values (v_space, v_day, v_id)
    on conflict on constraint connection_days_pkey do nothing;
  end if;

  return public.connection_day_state(v_space, v_day, (select auth.uid()));
end;
$$;

-- Answers a day's activity (today's or an earlier one), or changes the
-- answer. What counts as an answer depends on the activity: words, one of
-- the two choices (words optional), or "done" (words optional).
create function public.answer_connection(p_day date, p_answer text, p_choice smallint, p_done boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space    uuid := public.my_space_id();
  v_uid      uuid := (select auth.uid());
  v_response text;
  v_answer   text := nullif(btrim(coalesce(p_answer, '')), '');
begin
  if v_space is null then
    raise exception 'Not a member of a space' using errcode = 'insufficient_privilege';
  end if;

  select a.response into v_response
  from public.connection_days d
  join public.connection_activities a on a.id = d.activity_id
  where d.space_id = v_space and d.day = p_day and d.day <= public.space_today(v_space);
  if v_response is null then
    raise exception 'No activity that day' using errcode = 'no_data_found';
  end if;

  if (v_response = 'text' and (v_answer is null or p_choice is not null or p_done))
     or (v_response = 'choice' and (p_choice is null or p_done))
     or (v_response = 'done' and (p_choice is not null or not coalesce(p_done, false))) then
    raise exception 'That answer doesn''t fit this activity' using errcode = 'check_violation';
  end if;

  insert into public.connection_responses as r (space_id, day, user_id, answer, choice, done_at)
  values (v_space, p_day, v_uid, v_answer, p_choice, case when p_done then now() end)
  on conflict (space_id, day, user_id) do update
    set answer     = excluded.answer,
        choice     = excluded.choice,
        done_at    = coalesce(r.done_at, excluded.done_at),
        updated_at = now();

  return public.connection_day_state(v_space, p_day, v_uid);
end;
$$;

-- Earlier days, newest first, as the caller may see them.
create function public.connection_history(p_before date default null, p_limit integer default 14)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.connection_day_state(d.space_id, d.day, (select auth.uid())) order by d.day desc), '[]'::jsonb)
  from (
    select d.space_id, d.day
    from public.connection_days d
    where d.space_id = public.my_space_id()
      and d.day < coalesce(p_before, public.space_today(d.space_id))
    order by d.day desc
    limit least(greatest(coalesce(p_limit, 14), 1), 60)
  ) d;
$$;

revoke execute on function public.daily_connection() from public, anon;
revoke execute on function public.answer_connection(date, text, smallint, boolean) from public, anon;
revoke execute on function public.connection_history(date, integer) from public, anon;
grant execute on function public.daily_connection() to authenticated;
grant execute on function public.answer_connection(date, text, smallint, boolean) to authenticated;
grant execute on function public.connection_history(date, integer) to authenticated;

-- 4. Conversation cards ---------------------------------------------------------------

create table public.conversation_cards (
  id         uuid        primary key default gen_random_uuid(),
  category   text        not null,
  prompt_en  text        not null,
  prompt_fr  text        not null,
  active     boolean     not null default true,
  created_at timestamptz not null default now(),
  constraint conversation_cards_category check (category in (
    'getting_to_know', 'relationship', 'memories', 'love', 'dreams', 'deep', 'fun', 'hypothetical')),
  constraint conversation_cards_prompts check (
    char_length(prompt_en) between 1 and 300 and char_length(prompt_fr) between 1 and 300),
  constraint conversation_cards_prompt_en_key unique (prompt_en)
);

-- The card on the table: shared, so a draw or a flip shows on both screens.
create table public.conversation_tables (
  space_id   uuid        primary key references public.couple_spaces (id) on delete cascade,
  card_id    uuid        references public.conversation_cards (id),
  category   text,
  flipped    boolean     not null default false,
  drawn_by   uuid        references auth.users (id) on delete set null,
  drawn_at   timestamptz,
  flipped_at timestamptz,
  constraint conversation_tables_category check (category is null or category in (
    'getting_to_know', 'relationship', 'memories', 'love', 'dreams', 'deep', 'fun', 'hypothetical'))
);

create table public.conversation_draws (
  space_id      uuid        not null references public.couple_spaces (id) on delete cascade,
  card_id       uuid        not null references public.conversation_cards (id) on delete cascade,
  last_drawn_at timestamptz not null default now(),
  times         integer     not null default 1,
  primary key (space_id, card_id)
);

create table public.conversation_favourites (
  space_id uuid        not null references public.couple_spaces (id) on delete cascade,
  card_id  uuid        not null references public.conversation_cards (id) on delete cascade,
  saved_by uuid        references auth.users (id) on delete set null,
  saved_at timestamptz not null default now(),
  primary key (space_id, card_id)
);
create index conversation_favourites_card_idx on public.conversation_favourites (card_id);
create index conversation_draws_card_idx on public.conversation_draws (card_id);
create index conversation_tables_card_idx on public.conversation_tables (card_id);

alter table public.conversation_cards      enable row level security;
alter table public.conversation_tables     enable row level security;
alter table public.conversation_draws      enable row level security;
alter table public.conversation_favourites enable row level security;
revoke all on public.conversation_cards, public.conversation_tables, public.conversation_draws,
  public.conversation_favourites from anon, authenticated;
grant select on public.conversation_tables, public.conversation_favourites to authenticated;

create policy "Members can view their card table" on public.conversation_tables
  for select to authenticated
  using (public.is_space_member(space_id));
create policy "Members can view their saved cards" on public.conversation_favourites
  for select to authenticated
  using (public.is_space_member(space_id));

create function public.conversation_card_json(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('id', c.id, 'category', c.category,
                            'prompt', jsonb_build_object('en', c.prompt_en, 'fr', c.prompt_fr))
  from public.conversation_cards c
  where c.id = p_id;
$$;

-- The table and the saved cards, newest saved first.
create function public.conversation_space_state(p_space uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'table', (
      select jsonb_build_object(
        'card',       case when t.card_id is not null then public.conversation_card_json(t.card_id) end,
        'category',   t.category,
        'flipped',    t.flipped,
        'drawn_by',   t.drawn_by,
        'drawn_at',   t.drawn_at,
        'flipped_at', t.flipped_at)
      from public.conversation_tables t where t.space_id = p_space),
    'favourites', coalesce((
      select jsonb_agg(public.conversation_card_json(f.card_id)
               || jsonb_build_object('saved_by', f.saved_by, 'saved_at', f.saved_at)
               order by f.saved_at desc)
      from public.conversation_favourites f
      join public.conversation_cards c on c.id = f.card_id and c.active
      where f.space_id = p_space), '[]'::jsonb)
  );
$$;

revoke execute on function public.conversation_card_json(uuid) from public, anon, authenticated;
revoke execute on function public.conversation_space_state(uuid) from public, anon, authenticated;

create function public.conversation_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.my_space_id() is not null then public.conversation_space_state(public.my_space_id()) end;
$$;

-- Draws the next card, face down, for both of you: the least recently drawn
-- in the chosen category (or any), never the one on the table, ties at
-- random. `p_from` is the card the caller was looking at: if the other
-- partner already drew, nothing moves and the caller gets the table as it is.
create function public.draw_conversation_card(p_category text, p_from uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_id();
  v_table public.conversation_tables;
  v_id    uuid;
begin
  if v_space is null then
    raise exception 'Not a member of a space' using errcode = 'insufficient_privilege';
  end if;
  if p_category is not null and p_category not in (
    'getting_to_know', 'relationship', 'memories', 'love', 'dreams', 'deep', 'fun', 'hypothetical') then
    raise exception 'Unknown category' using errcode = 'check_violation';
  end if;

  insert into public.conversation_tables (space_id) values (v_space) on conflict (space_id) do nothing;
  select * into v_table from public.conversation_tables t where t.space_id = v_space for update;
  if v_table.card_id is distinct from p_from then
    return public.conversation_space_state(v_space);
  end if;

  select c.id into v_id
  from public.conversation_cards c
  left join public.conversation_draws d on d.space_id = v_space and d.card_id = c.id
  where c.active
    and (p_category is null or c.category = p_category)
    and c.id is distinct from v_table.card_id
  order by d.last_drawn_at nulls first, random()
  limit 1;
  if v_id is null then
    return public.conversation_space_state(v_space);
  end if;

  update public.conversation_tables t
  set card_id = v_id, category = p_category, flipped = false,
      drawn_by = (select auth.uid()), drawn_at = clock_timestamp(), flipped_at = null
  where t.space_id = v_space;

  insert into public.conversation_draws as d (space_id, card_id, last_drawn_at) values (v_space, v_id, clock_timestamp())
  on conflict (space_id, card_id) do update set last_drawn_at = excluded.last_drawn_at, times = d.times + 1;

  return public.conversation_space_state(v_space);
end;
$$;

-- Turns the card on the table over (once; it stays face up until the next draw).
create function public.flip_conversation_card(p_card uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_id();
begin
  if v_space is null then
    raise exception 'Not a member of a space' using errcode = 'insufficient_privilege';
  end if;
  update public.conversation_tables t
  set flipped = true, flipped_at = now()
  where t.space_id = v_space and t.card_id = p_card and not t.flipped;
  return public.conversation_space_state(v_space);
end;
$$;

-- Saves a card for both of you, or takes it out of the saved ones.
create function public.save_conversation_card(p_card uuid, p_saved boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_id();
begin
  if v_space is null then
    raise exception 'Not a member of a space' using errcode = 'insufficient_privilege';
  end if;
  if p_saved then
    if not exists (select 1 from public.conversation_cards c where c.id = p_card and c.active) then
      raise exception 'Unknown card' using errcode = 'no_data_found';
    end if;
    insert into public.conversation_favourites (space_id, card_id, saved_by)
    values (v_space, p_card, (select auth.uid()))
    on conflict (space_id, card_id) do nothing;
  else
    delete from public.conversation_favourites f where f.space_id = v_space and f.card_id = p_card;
  end if;
  return public.conversation_space_state(v_space);
end;
$$;

revoke execute on function public.conversation_state() from public, anon;
revoke execute on function public.draw_conversation_card(text, uuid) from public, anon;
revoke execute on function public.flip_conversation_card(uuid) from public, anon;
revoke execute on function public.save_conversation_card(uuid, boolean) from public, anon;
grant execute on function public.conversation_state() to authenticated;
grant execute on function public.draw_conversation_card(text, uuid) to authenticated;
grant execute on function public.flip_conversation_card(uuid) to authenticated;
grant execute on function public.save_conversation_card(uuid, boolean) to authenticated;

-- 5. Live: announce changes on the space's private `together:` topic ----------------

create or replace function public.realtime_topic_space(p_topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_topic ~ '^(board|jar|together):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substring(p_topic from position(':' in p_topic) + 1)::uuid
  end;
$$;

-- Only "something changed": clients re-read through the functions above,
-- which apply the reveal rule. TG_ARGV[0] names what changed.
create function public.announce_together_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('what', tg_argv[0]),
    tg_argv[0],
    'together:' || coalesce(new.space_id, old.space_id)::text,
    true);
  return null;
end;
$$;
revoke execute on function public.announce_together_change() from public, anon, authenticated;

create trigger announce_change
  after insert or update or delete on public.connection_responses
  for each row execute function public.announce_together_change('connection');
create trigger announce_change
  after insert on public.connection_days
  for each row execute function public.announce_together_change('connection');
create trigger announce_change
  after insert or update or delete on public.conversation_tables
  for each row execute function public.announce_together_change('cards');
create trigger announce_change
  after insert or update or delete on public.conversation_favourites
  for each row execute function public.announce_together_change('cards');

-- 6. Libraries ------------------------------------------------------------------------
insert into public.connection_activities (kind, response, prompt_en, prompt_fr, option_a_en, option_a_fr, option_b_en, option_b_fr) values
  ('question', 'text', 'What made you smile today, even for a second?', 'Qu’est-ce qui vous a fait sourire aujourd’hui, même une seconde ?', null, null, null, null),
  ('question', 'text', 'What is one small thing that always makes your day better?', 'Quelle petite chose rend toujours votre journée meilleure ?', null, null, null, null),
  ('question', 'text', 'Which song would you play to describe how you feel this week?', 'Quelle chanson mettriez-vous pour dire comment vous vous sentez cette semaine ?', null, null, null, null),
  ('question', 'text', 'What are you most looking forward to this month?', 'Qu’attendez-vous le plus ce mois-ci ?', null, null, null, null),
  ('question', 'text', 'If we had a free afternoon together right now, how would you spend it?', 'Si nous avions un après-midi libre ensemble maintenant, comment le passeriez-vous ?', null, null, null, null),
  ('question', 'text', 'What is something you learned recently that surprised you?', 'Qu’avez-vous appris récemment qui vous a surpris ?', null, null, null, null),
  ('question', 'text', 'Which place in the world do you most want us to see together?', 'Quel endroit du monde voulez-vous le plus que nous découvrions ensemble ?', null, null, null, null),
  ('question', 'text', 'What is a habit of yours you are quietly proud of?', 'De quelle habitude êtes-vous secrètement fier ou fière ?', null, null, null, null),
  ('question', 'text', 'What does a perfect lazy Sunday look like for you?', 'À quoi ressemble pour vous un dimanche paresseux parfait ?', null, null, null, null),
  ('question', 'text', 'What is the best thing you ate this week?', 'Quelle est la meilleure chose que vous avez mangée cette semaine ?', null, null, null, null),
  ('question', 'text', 'Which word describes us best right now, and why?', 'Quel mot nous décrit le mieux en ce moment, et pourquoi ?', null, null, null, null),
  ('question', 'text', 'What is one thing you would like to do more of together?', 'Que voudriez-vous faire davantage ensemble ?', null, null, null, null),
  ('question', 'text', 'What has been on your mind more than usual lately?', 'Qu’est-ce qui vous occupe l’esprit plus que d’habitude ces temps-ci ?', null, null, null, null),
  ('question', 'text', 'What childhood dream do you still think about sometimes?', 'Quel rêve d’enfant vous revient encore parfois ?', null, null, null, null),
  ('question', 'text', 'What is a small luxury you would never give up?', 'À quel petit luxe ne renonceriez-vous jamais ?', null, null, null, null),
  ('question', 'text', 'Which season feels most like us, and why?', 'Quelle saison nous ressemble le plus, et pourquoi ?', null, null, null, null),
  ('question', 'text', 'What is a compliment you received that you still remember?', 'Quel compliment reçu vous reste encore en mémoire ?', null, null, null, null),
  ('question', 'text', 'What would you like our home to feel like one day?', 'Quelle atmosphère aimeriez-vous que notre maison ait un jour ?', null, null, null, null),
  ('question', 'text', 'What is something you want to get better at this year?', 'Dans quoi aimeriez-vous progresser cette année ?', null, null, null, null),
  ('question', 'text', 'Which film or series would you happily watch together again tonight?', 'Quel film ou quelle série regarderiez-vous volontiers encore ensemble ce soir ?', null, null, null, null),
  ('question', 'text', 'What does feeling at home mean to you?', 'Que signifie pour vous se sentir chez soi ?', null, null, null, null),
  ('question', 'text', 'What is a tradition you would love us to start?', 'Quelle tradition aimeriez-vous que nous commencions ?', null, null, null, null),
  ('question', 'text', 'What helps you most after a difficult day?', 'Qu’est-ce qui vous aide le plus après une journée difficile ?', null, null, null, null),
  ('question', 'text', 'What is the last thing that made you laugh out loud?', 'Quelle est la dernière chose qui vous a fait rire aux éclats ?', null, null, null, null),
  ('question', 'text', 'If you could master any skill overnight, which would it be?', 'Si vous pouviez maîtriser un talent du jour au lendemain, lequel choisiriez-vous ?', null, null, null, null),
  ('question', 'text', 'Which part of your day would you most like to share with your partner?', 'Quel moment de votre journée aimeriez-vous le plus partager avec l’autre ?', null, null, null, null),
  ('question', 'text', 'What is something you have never told your partner about your hometown?', 'Que n’avez-vous jamais raconté à l’autre sur votre ville d’origine ?', null, null, null, null),
  ('question', 'text', 'What is your favourite way to be surprised?', 'Quelle est votre façon préférée d’être surpris ou surprise ?', null, null, null, null),
  ('question', 'text', 'Which of your friends would you most like your partner to know better?', 'Lequel de vos amis aimeriez-vous que l’autre connaisse mieux ?', null, null, null, null),
  ('question', 'text', 'What does a good week look like for you right now?', 'À quoi ressemble une bonne semaine pour vous en ce moment ?', null, null, null, null),
  ('challenge', 'done', 'Tell your partner three things you appreciate about them today.', 'Dites à l’autre trois choses que vous appréciez chez lui ou chez elle aujourd’hui.', null, null, null, null),
  ('challenge', 'done', 'Send a voice message instead of a text, just to say hello.', 'Envoyez un message vocal plutôt qu’un texto, juste pour dire bonjour.', null, null, null, null),
  ('challenge', 'done', 'Share a photo of something that reminded you of your partner today.', 'Partagez la photo de quelque chose qui vous a fait penser à l’autre aujourd’hui.', null, null, null, null),
  ('challenge', 'done', 'Make a playlist of five songs for each other.', 'Composez-vous mutuellement une playlist de cinq chansons.', null, null, null, null),
  ('challenge', 'done', 'Call each other for ten minutes with no phones in hand for anything else.', 'Appelez-vous dix minutes, sans rien faire d’autre sur votre téléphone.', null, null, null, null),
  ('challenge', 'done', 'Write a short note and leave it in your partner’s jar.', 'Écrivez un petit mot et glissez-le dans le pot de l’autre.', null, null, null, null),
  ('challenge', 'done', 'Plan a date for next week, even a simple one.', 'Prévoyez un rendez-vous pour la semaine prochaine, même tout simple.', null, null, null, null),
  ('challenge', 'done', 'Describe your favourite memory together in a message.', 'Racontez votre souvenir préféré ensemble dans un message.', null, null, null, null),
  ('challenge', 'done', 'Say good morning and good night with something more than the usual words.', 'Dites bonjour et bonne nuit avec autre chose que les mots habituels.', null, null, null, null),
  ('challenge', 'done', 'Cook or order the same dinner and eat it together on a call.', 'Cuisinez ou commandez le même dîner et mangez-le ensemble en appel.', null, null, null, null),
  ('challenge', 'done', 'Pin a new photo of the two of you to the Canvas.', 'Épinglez une nouvelle photo de vous deux sur la Toile.', null, null, null, null),
  ('challenge', 'done', 'Ask your partner about their day and only listen, no advice.', 'Demandez à l’autre comment s’est passée sa journée et écoutez seulement, sans conseil.', null, null, null, null),
  ('challenge', 'done', 'Send your partner a song that feels like them.', 'Envoyez à l’autre une chanson qui lui ressemble.', null, null, null, null),
  ('challenge', 'done', 'Write down one thing you want to do together this year and add it to the bucket list.', 'Notez une chose que vous voulez faire ensemble cette année et ajoutez-la à la liste.', null, null, null, null),
  ('challenge', 'done', 'Watch the sunset or the sky at the same moment and share what you see.', 'Regardez le coucher du soleil ou le ciel au même moment et partagez ce que vous voyez.', null, null, null, null),
  ('challenge', 'done', 'Tell each other one thing you are proud of the other for.', 'Dites-vous une chose dont vous êtes fier ou fière chez l’autre.', null, null, null, null),
  ('challenge', 'done', 'Take a walk at the same time and send each other one photo from it.', 'Faites une promenade en même temps et envoyez-vous une photo chacun.', null, null, null, null),
  ('challenge', 'done', 'Read the same short poem and tell each other which line stayed with you.', 'Lisez le même petit poème et dites-vous quel vers vous a marqué.', null, null, null, null),
  ('challenge', 'done', 'Do one small thing today that makes your partner’s day easier.', 'Faites aujourd’hui une petite chose qui facilite la journée de l’autre.', null, null, null, null),
  ('challenge', 'done', 'Go to bed at the same time tonight and say good night on a call.', 'Couchez-vous à la même heure ce soir et dites-vous bonne nuit en appel.', null, null, null, null),
  ('would_you_rather', 'choice', 'Would you rather spend a week in a cabin in the mountains or spend a week in a small house by the sea?', 'Préféreriez-vous passer une semaine dans un chalet à la montagne ou passer une semaine dans une petite maison au bord de la mer ?', 'Spend a week in a cabin in the mountains', 'Passer une semaine dans un chalet à la montagne', 'Spend a week in a small house by the sea', 'Passer une semaine dans une petite maison au bord de la mer'),
  ('would_you_rather', 'choice', 'Would you rather have breakfast in bed together or have a midnight picnic together?', 'Préféreriez-vous prendre le petit-déjeuner au lit ensemble ou faire un pique-nique à minuit ensemble ?', 'Have breakfast in bed together', 'Prendre le petit-déjeuner au lit ensemble', 'Have a midnight picnic together', 'Faire un pique-nique à minuit ensemble'),
  ('would_you_rather', 'choice', 'Would you rather relive our first date or see one day of our future?', 'Préféreriez-vous revivre notre premier rendez-vous ou voir une journée de notre avenir ?', 'Relive our first date', 'Revivre notre premier rendez-vous', 'See one day of our future', 'Voir une journée de notre avenir'),
  ('would_you_rather', 'choice', 'Would you rather travel without a plan or travel with every day planned?', 'Préféreriez-vous voyager sans programme ou voyager avec chaque journée prévue ?', 'Travel without a plan', 'Voyager sans programme', 'Travel with every day planned', 'Voyager avec chaque journée prévue'),
  ('would_you_rather', 'choice', 'Would you rather receive a handwritten letter or receive a surprise visit?', 'Préféreriez-vous recevoir une lettre écrite à la main ou recevoir une visite surprise ?', 'Receive a handwritten letter', 'Recevoir une lettre écrite à la main', 'Receive a surprise visit', 'Recevoir une visite surprise'),
  ('would_you_rather', 'choice', 'Would you rather cook dinner together or try a new restaurant together?', 'Préféreriez-vous cuisiner le dîner ensemble ou essayer un nouveau restaurant ensemble ?', 'Cook dinner together', 'Cuisiner le dîner ensemble', 'Try a new restaurant together', 'Essayer un nouveau restaurant ensemble'),
  ('would_you_rather', 'choice', 'Would you rather dance in the kitchen or sing loudly in the car?', 'Préféreriez-vous danser dans la cuisine ou chanter à tue-tête en voiture ?', 'Dance in the kitchen', 'Danser dans la cuisine', 'Sing loudly in the car', 'Chanter à tue-tête en voiture'),
  ('would_you_rather', 'choice', 'Would you rather live in a big city or live in a quiet village?', 'Préféreriez-vous vivre dans une grande ville ou vivre dans un village tranquille ?', 'Live in a big city', 'Vivre dans une grande ville', 'Live in a quiet village', 'Vivre dans un village tranquille'),
  ('would_you_rather', 'choice', 'Would you rather watch the sunrise together or watch the stars together?', 'Préféreriez-vous regarder le lever du soleil ensemble ou regarder les étoiles ensemble ?', 'Watch the sunrise together', 'Regarder le lever du soleil ensemble', 'Watch the stars together', 'Regarder les étoiles ensemble'),
  ('would_you_rather', 'choice', 'Would you rather have a rainy day indoors or have a sunny day outdoors?', 'Préféreriez-vous passer une journée de pluie à l’intérieur ou passer une journée de soleil dehors ?', 'Have a rainy day indoors', 'Passer une journée de pluie à l’intérieur', 'Have a sunny day outdoors', 'Passer une journée de soleil dehors'),
  ('would_you_rather', 'choice', 'Would you rather have a long weekend away or have a whole week at home together?', 'Préféreriez-vous partir pour un long week-end ou passer une semaine entière ensemble à la maison ?', 'Have a long weekend away', 'Partir pour un long week-end', 'Have a whole week at home together', 'Passer une semaine entière ensemble à la maison'),
  ('would_you_rather', 'choice', 'Would you rather go on a road trip or take a long train journey?', 'Préféreriez-vous partir en road trip ou faire un long voyage en train ?', 'Go on a road trip', 'Partir en road trip', 'Take a long train journey', 'Faire un long voyage en train'),
  ('would_you_rather', 'choice', 'Would you rather learn a dance together or learn a language together?', 'Préféreriez-vous apprendre une danse ensemble ou apprendre une langue ensemble ?', 'Learn a dance together', 'Apprendre une danse ensemble', 'Learn a language together', 'Apprendre une langue ensemble'),
  ('would_you_rather', 'choice', 'Would you rather have a cosy night in or have a night out in town?', 'Préféreriez-vous passer une soirée douillette à la maison ou sortir en ville le soir ?', 'Have a cosy night in', 'Passer une soirée douillette à la maison', 'Have a night out in town', 'Sortir en ville le soir'),
  ('would_you_rather', 'choice', 'Would you rather get one long letter a year or get one short note every day?', 'Préféreriez-vous recevoir une longue lettre par an ou recevoir un petit mot chaque jour ?', 'Get one long letter a year', 'Recevoir une longue lettre par an', 'Get one short note every day', 'Recevoir un petit mot chaque jour'),
  ('would_you_rather', 'choice', 'Would you rather explore a museum together or explore a forest together?', 'Préféreriez-vous explorer un musée ensemble ou explorer une forêt ensemble ?', 'Explore a museum together', 'Explorer un musée ensemble', 'Explore a forest together', 'Explorer une forêt ensemble'),
  ('would_you_rather', 'choice', 'Would you rather have a dog together or have a cat together?', 'Préféreriez-vous avoir un chien ensemble ou avoir un chat ensemble ?', 'Have a dog together', 'Avoir un chien ensemble', 'Have a cat together', 'Avoir un chat ensemble'),
  ('would_you_rather', 'choice', 'Would you rather celebrate with a big party or celebrate with just the two of us?', 'Préféreriez-vous fêter avec une grande soirée ou fêter rien que tous les deux ?', 'Celebrate with a big party', 'Fêter avec une grande soirée', 'Celebrate with just the two of us', 'Fêter rien que tous les deux'),
  ('would_you_rather', 'choice', 'Would you rather read the same book at the same time or watch the same series at the same time?', 'Préféreriez-vous lire le même livre en même temps ou regarder la même série en même temps ?', 'Read the same book at the same time', 'Lire le même livre en même temps', 'Watch the same series at the same time', 'Regarder la même série en même temps'),
  ('would_you_rather', 'choice', 'Would you rather spend a winter somewhere snowy or spend a winter somewhere warm?', 'Préféreriez-vous passer un hiver dans la neige ou passer un hiver au chaud ?', 'Spend a winter somewhere snowy', 'Passer un hiver dans la neige', 'Spend a winter somewhere warm', 'Passer un hiver au chaud'),
  ('finish_sentence', 'text', 'I feel closest to you when…', 'Je me sens le plus proche de toi quand…', null, null, null, null),
  ('finish_sentence', 'text', 'The first thing I noticed about you was…', 'La première chose que j’ai remarquée chez toi, c’est…', null, null, null, null),
  ('finish_sentence', 'text', 'One day I want us to…', 'Un jour, je veux que nous…', null, null, null, null),
  ('finish_sentence', 'text', 'You make ordinary days better by…', 'Tu rends les jours ordinaires meilleurs en…', null, null, null, null),
  ('finish_sentence', 'text', 'I knew I was falling for you when…', 'J’ai su que je tombais amoureux ou amoureuse de toi quand…', null, null, null, null),
  ('finish_sentence', 'text', 'A perfect day with you would start with…', 'Une journée parfaite avec toi commencerait par…', null, null, null, null),
  ('finish_sentence', 'text', 'Something I want you to know today is…', 'Une chose que je veux que tu saches aujourd’hui, c’est…', null, null, null, null),
  ('finish_sentence', 'text', 'I laugh the most with you when…', 'Je ris le plus avec toi quand…', null, null, null, null),
  ('finish_sentence', 'text', 'When I miss you, I…', 'Quand tu me manques, je…', null, null, null, null),
  ('finish_sentence', 'text', 'Our relationship taught me that…', 'Notre relation m’a appris que…', null, null, null, null),
  ('finish_sentence', 'text', 'If I could give you one thing right now, it would be…', 'Si je pouvais t’offrir une chose maintenant, ce serait…', null, null, null, null),
  ('finish_sentence', 'text', 'I feel most like myself when…', 'Je me sens le plus moi-même quand…', null, null, null, null),
  ('finish_sentence', 'text', 'The song that will always remind me of you is…', 'La chanson qui me fera toujours penser à toi, c’est…', null, null, null, null),
  ('finish_sentence', 'text', 'Home, to me, is…', 'Pour moi, la maison, c’est…', null, null, null, null),
  ('finish_sentence', 'text', 'This week, I would love it if we…', 'Cette semaine, j’aimerais beaucoup que nous…', null, null, null, null),
  ('memory', 'text', 'Describe the moment you first felt completely comfortable with each other.', 'Décrivez le moment où vous vous êtes sentis complètement à l’aise l’un avec l’autre pour la première fois.', null, null, null, null),
  ('memory', 'text', 'What is a trip or outing together you would relive tomorrow?', 'Quel voyage ou quelle sortie ensemble revivriez-vous dès demain ?', null, null, null, null),
  ('memory', 'text', 'Recall a time we laughed until it hurt. What happened?', 'Souvenez-vous d’une fois où nous avons ri aux larmes. Que s’était-il passé ?', null, null, null, null),
  ('memory', 'text', 'What do you remember most about our first conversation?', 'De quoi vous souvenez-vous le plus de notre première conversation ?', null, null, null, null),
  ('memory', 'text', 'Which meal we shared do you still think about?', 'À quel repas partagé repensez-vous encore ?', null, null, null, null),
  ('memory', 'text', 'Describe a small, ordinary moment together that you treasure.', 'Décrivez un petit moment ordinaire ensemble auquel vous tenez.', null, null, null, null),
  ('memory', 'text', 'When did you feel most proud of us as a couple?', 'Quand avez-vous été le plus fier ou la plus fière de nous deux ?', null, null, null, null),
  ('memory', 'text', 'What is a photo of us that tells a story only we know?', 'Quelle photo de nous raconte une histoire que nous seuls connaissons ?', null, null, null, null),
  ('memory', 'text', 'Remember a goodbye that was hard. What helped you through it?', 'Souvenez-vous d’un au revoir difficile. Qu’est-ce qui vous a aidé à le traverser ?', null, null, null, null),
  ('memory', 'text', 'What was the best surprise we ever gave each other?', 'Quelle a été la plus belle surprise que nous nous soyons faite ?', null, null, null, null),
  ('memory', 'text', 'Describe a place that will always feel like ours.', 'Décrivez un endroit qui sera toujours un peu le nôtre.', null, null, null, null),
  ('memory', 'text', 'What is a moment you wish you had filmed?', 'Quel moment auriez-vous aimé filmer ?', null, null, null, null),
  ('appreciation', 'text', 'What is something your partner did recently that you never thanked them for?', 'Qu’est-ce que l’autre a fait récemment et dont vous ne l’avez jamais remercié ?', null, null, null, null),
  ('appreciation', 'text', 'Which quality of your partner do you admire most?', 'Quelle qualité admirez-vous le plus chez l’autre ?', null, null, null, null),
  ('appreciation', 'text', 'How has your partner made your life gentler?', 'Comment l’autre a-t-il ou a-t-elle rendu votre vie plus douce ?', null, null, null, null),
  ('appreciation', 'text', 'What is a little habit of your partner that you secretly love?', 'Quelle petite habitude de l’autre aimez-vous en secret ?', null, null, null, null),
  ('appreciation', 'text', 'When did your partner make you feel truly understood?', 'Quand l’autre vous a-t-il ou vous a-t-elle fait vous sentir vraiment compris ?', null, null, null, null),
  ('appreciation', 'text', 'What does your partner do better than anyone you know?', 'Que fait l’autre mieux que quiconque ?', null, null, null, null),
  ('appreciation', 'text', 'Name one way your partner has helped you grow.', 'Nommez une façon dont l’autre vous a aidé à grandir.', null, null, null, null),
  ('appreciation', 'text', 'What do you love about the way your partner sees the world?', 'Qu’aimez-vous dans la manière dont l’autre voit le monde ?', null, null, null, null),
  ('appreciation', 'text', 'What is something about your partner that always makes you feel safe?', 'Qu’y a-t-il chez l’autre qui vous fait toujours vous sentir en sécurité ?', null, null, null, null),
  ('appreciation', 'text', 'Which of your partner’s dreams do you believe in the most?', 'En quel rêve de l’autre croyez-vous le plus ?', null, null, null, null),
  ('appreciation', 'text', 'What would you thank your partner for if today were their day?', 'De quoi remercieriez-vous l’autre si aujourd’hui était sa journée ?', null, null, null, null),
  ('appreciation', 'text', 'What makes your partner beautiful to you, beyond appearance?', 'Qu’est-ce qui rend l’autre beau ou belle à vos yeux, au-delà de l’apparence ?', null, null, null, null),
  ('creative', 'text', 'Describe your partner using only three words.', 'Décrivez l’autre en trois mots seulement.', null, null, null, null),
  ('creative', 'text', 'Invent a dream date for us, with no limits on money or distance.', 'Inventez notre rendez-vous de rêve, sans limite d’argent ni de distance.', null, null, null, null),
  ('creative', 'text', 'Describe our relationship as a weather forecast.', 'Décrivez notre relation comme un bulletin météo.', null, null, null, null),
  ('creative', 'text', 'If we opened a little café together, what would it be called and what would it serve?', 'Si nous ouvrions un petit café ensemble, comment s’appellerait-il et que servirait-il ?', null, null, null, null),
  ('creative', 'text', 'Write a six-word story about us.', 'Racontez notre histoire en six mots.', null, null, null, null),
  ('creative', 'text', 'If our love story were a film, what would the title be?', 'Si notre histoire d’amour était un film, quel en serait le titre ?', null, null, null, null),
  ('creative', 'text', 'Invent a secret word that only the two of us will understand.', 'Inventez un mot secret que nous serons seuls à comprendre.', null, null, null, null),
  ('creative', 'text', 'Describe your ideal weekend together as a menu: a starter, a main and a dessert.', 'Décrivez votre week-end idéal ensemble comme un menu : une entrée, un plat et un dessert.', null, null, null, null),
  ('creative', 'text', 'If we were two animals, which would we be?', 'Si nous étions deux animaux, lesquels serions-nous ?', null, null, null, null),
  ('creative', 'text', 'Plan an imaginary trip: three cities, in order.', 'Prévoyez un voyage imaginaire : trois villes, dans l’ordre.', null, null, null, null),
  ('creative', 'text', 'Write the first line of a love letter you have not written yet.', 'Écrivez la première phrase d’une lettre d’amour que vous n’avez pas encore écrite.', null, null, null, null),
  ('creative', 'done', 'Draw your partner from memory on the Canvas, then compare drawings.', 'Dessinez l’autre de mémoire sur la Toile, puis comparez vos dessins.', null, null, null, null),
  ('creative', 'done', 'Draw our future home on the Canvas in under two minutes.', 'Dessinez notre future maison sur la Toile en moins de deux minutes.', null, null, null, null),
  ('creative', 'done', 'Draw a small map of our favourite place together on the Canvas.', 'Dessinez sur la Toile une petite carte de notre endroit préféré ensemble.', null, null, null, null),
  ('creative', 'text', 'Name a cocktail or a dish after us and describe it.', 'Donnez notre nom à un cocktail ou à un plat et décrivez-le.', null, null, null, null)
on conflict (prompt_en) do nothing;

insert into public.conversation_cards (category, prompt_en, prompt_fr) values
  ('getting_to_know', 'What did you want to be when you were little, and why?', 'Que vouliez-vous faire quand vous étiez petit ou petite, et pourquoi ?'),
  ('getting_to_know', 'What is a smell that instantly takes you back somewhere?', 'Quelle odeur vous ramène instantanément quelque part ?'),
  ('getting_to_know', 'Which teacher or mentor changed the way you think?', 'Quel professeur ou quel mentor a changé votre façon de penser ?'),
  ('getting_to_know', 'What is something you were afraid of as a child?', 'De quoi aviez-vous peur quand vous étiez enfant ?'),
  ('getting_to_know', 'What is your earliest happy memory?', 'Quel est votre plus ancien souvenir heureux ?'),
  ('getting_to_know', 'What do you do when you need to be alone?', 'Que faites-vous quand vous avez besoin d’être seul ou seule ?'),
  ('getting_to_know', 'Which book or film shaped you more than you expected?', 'Quel livre ou quel film vous a marqué plus que prévu ?'),
  ('getting_to_know', 'What is a belief you held strongly and then changed?', 'Quelle conviction forte avez-vous fini par changer ?'),
  ('getting_to_know', 'What were you like as a teenager?', 'Comment étiez-vous à l’adolescence ?'),
  ('getting_to_know', 'What does your ideal morning routine look like?', 'À quoi ressemble votre routine du matin idéale ?'),
  ('getting_to_know', 'Which family tradition do you want to keep, and which would you leave behind?', 'Quelle tradition familiale voulez-vous garder, et laquelle laisseriez-vous ?'),
  ('getting_to_know', 'What is something people often get wrong about you?', 'Qu’est-ce que les gens comprennent souvent mal chez vous ?'),
  ('getting_to_know', 'What is a talent you have that few people know about?', 'Quel talent avez-vous que peu de gens connaissent ?'),
  ('getting_to_know', 'What do you find beautiful that others might overlook?', 'Que trouvez-vous beau que d’autres pourraient ne pas remarquer ?'),
  ('getting_to_know', 'Which moment in your life are you most proud of?', 'De quel moment de votre vie êtes-vous le plus fier ou la plus fière ?'),
  ('getting_to_know', 'What makes you feel instantly calm?', 'Qu’est-ce qui vous apaise instantanément ?'),
  ('getting_to_know', 'What is your love language when you are tired?', 'Comment exprimez-vous l’amour quand vous êtes fatigué ou fatiguée ?'),
  ('getting_to_know', 'Who in your family are you most like?', 'À qui ressemblez-vous le plus dans votre famille ?'),
  ('getting_to_know', 'What is a small decision that ended up changing your life?', 'Quelle petite décision a fini par changer votre vie ?'),
  ('getting_to_know', 'What did you dream about last night, or the last time you remember?', 'De quoi avez-vous rêvé cette nuit, ou la dernière fois dont vous vous souvenez ?'),
  ('relationship', 'What do you think we do really well as a couple?', 'Que faisons-nous vraiment bien en tant que couple, selon vous ?'),
  ('relationship', 'What is one thing we could do to feel closer during busy weeks?', 'Que pourrions-nous faire pour nous sentir plus proches pendant les semaines chargées ?'),
  ('relationship', 'How do you like to make up after a disagreement?', 'Comment aimez-vous vous réconcilier après un désaccord ?'),
  ('relationship', 'What makes you feel most loved by me?', 'Qu’est-ce qui vous fait vous sentir le plus aimé ou aimée par moi ?'),
  ('relationship', 'Which of our routines would you never want to lose?', 'Laquelle de nos habitudes ne voudriez-vous jamais perdre ?'),
  ('relationship', 'What is something new you would like us to try together?', 'Quelle nouveauté aimeriez-vous que nous essayions ensemble ?'),
  ('relationship', 'How has our relationship changed you?', 'Comment notre relation vous a-t-elle changé ?'),
  ('relationship', 'What is a promise you would like us to make to each other?', 'Quelle promesse aimeriez-vous que nous nous fassions ?'),
  ('relationship', 'When do you feel we are the best version of us?', 'Quand avez-vous l’impression que nous sommes la meilleure version de nous-mêmes ?'),
  ('relationship', 'What does a good apology look like to you?', 'À quoi ressemblent de bonnes excuses pour vous ?'),
  ('relationship', 'How can I support you better when you are stressed?', 'Comment puis-je mieux vous soutenir quand vous êtes stressé ou stressée ?'),
  ('relationship', 'What is something you want us to protect, no matter what?', 'Que voulez-vous que nous protégions, quoi qu’il arrive ?'),
  ('relationship', 'What do you think our friends see in us?', 'Que voient nos amis en nous, selon vous ?'),
  ('relationship', 'How do you feel about the distance between us right now?', 'Que ressentez-vous en ce moment face à la distance entre nous ?'),
  ('relationship', 'What is a small gesture of mine that means more than I know?', 'Quel petit geste de ma part compte plus que je ne l’imagine ?'),
  ('relationship', 'Which challenge did we get through that made us stronger?', 'Quelle épreuve avons-nous traversée qui nous a rendus plus forts ?'),
  ('relationship', 'What do you need more of from me, and what less?', 'De quoi avez-vous besoin de ma part en plus, et en moins ?'),
  ('relationship', 'How do you like to be comforted when you are sad?', 'Comment aimez-vous être réconforté ou réconfortée quand vous êtes triste ?'),
  ('relationship', 'What does trust mean to you in a relationship?', 'Que signifie la confiance pour vous dans une relation ?'),
  ('relationship', 'What would you like our relationship to feel like in ten years?', 'Comment aimeriez-vous que notre relation soit dans dix ans ?'),
  ('memories', 'What is the first thing you remember thinking about me?', 'Quelle est la première chose que vous vous souvenez avoir pensée de moi ?'),
  ('memories', 'Which day together would you want to live again exactly as it was?', 'Quelle journée ensemble voudriez-vous revivre exactement comme elle était ?'),
  ('memories', 'What is a moment when you were really proud of me?', 'À quel moment avez-vous été vraiment fier ou fière de moi ?'),
  ('memories', 'What is the silliest thing we have ever done together?', 'Quelle est la chose la plus bête que nous ayons faite ensemble ?'),
  ('memories', 'Which message from me do you remember the most?', 'De quel message de ma part vous souvenez-vous le plus ?'),
  ('memories', 'What was going through your mind on our first date?', 'À quoi pensiez-vous pendant notre premier rendez-vous ?'),
  ('memories', 'Which of our trips taught you something about me?', 'Lequel de nos voyages vous a appris quelque chose sur moi ?'),
  ('memories', 'What is a memory of us that always makes you smile?', 'Quel souvenir de nous vous fait toujours sourire ?'),
  ('memories', 'When did you first say “I love you” in your head?', 'Quand avez-vous dit « je t’aime » dans votre tête pour la première fois ?'),
  ('memories', 'What is a gift from me that you still keep close?', 'Quel cadeau de ma part gardez-vous encore près de vous ?'),
  ('memories', 'Which reunion after time apart stays with you the most?', 'Quelles retrouvailles après une séparation vous ont le plus marqué ?'),
  ('memories', 'What was the hardest goodbye for you, and why?', 'Quel au revoir a été le plus dur pour vous, et pourquoi ?'),
  ('memories', 'What is a song that will always remind you of a moment with me?', 'Quelle chanson vous rappellera toujours un moment avec moi ?'),
  ('memories', 'What did we do on the most ordinary day you still remember?', 'Qu’avons-nous fait lors du jour le plus ordinaire dont vous vous souvenez encore ?'),
  ('memories', 'Which of our photos would you frame first?', 'Laquelle de nos photos encadreriez-vous en premier ?'),
  ('memories', 'What did you learn about love from your parents or grandparents?', 'Qu’avez-vous appris sur l’amour de vos parents ou de vos grands-parents ?'),
  ('memories', 'What is a meal we made together that went wrong in the best way?', 'Quel repas préparé ensemble a raté de la meilleure façon ?'),
  ('memories', 'When did you feel we became a real team?', 'Quand avez-vous senti que nous formions une vraie équipe ?'),
  ('memories', 'Which surprise from me did you not see coming at all?', 'Quelle surprise de ma part n’aviez-vous pas du tout vue venir ?'),
  ('memories', 'What is a small detail from our early days that you never forgot?', 'Quel petit détail de nos débuts n’avez-vous jamais oublié ?'),
  ('love', 'What is something about me you hope never changes?', 'Qu’y a-t-il chez moi que vous espérez ne jamais voir changer ?'),
  ('love', 'When do you feel the most appreciated by me?', 'Quand vous sentez-vous le plus apprécié ou appréciée par moi ?'),
  ('love', 'What is your favourite way to show love without words?', 'Quelle est votre façon préférée de montrer votre amour sans mots ?'),
  ('love', 'Which compliment from me do you remember best?', 'De quel compliment de ma part vous souvenez-vous le mieux ?'),
  ('love', 'What do you love most about how we talk to each other?', 'Qu’aimez-vous le plus dans notre façon de nous parler ?'),
  ('love', 'What is a quality of mine you would like to have yourself?', 'Quelle qualité chez moi aimeriez-vous avoir vous-même ?'),
  ('love', 'How do you know when I am thinking of you?', 'Comment savez-vous que je pense à vous ?'),
  ('love', 'What do you want to thank me for that you have never said?', 'De quoi voulez-vous me remercier sans l’avoir jamais dit ?'),
  ('love', 'What does being loved well feel like to you?', 'Que ressentez-vous quand vous êtes bien aimé ou bien aimée ?'),
  ('love', 'Which of my habits makes you feel at home?', 'Laquelle de mes habitudes vous fait vous sentir chez vous ?'),
  ('love', 'What do you love about me when I am not at my best?', 'Qu’aimez-vous chez moi quand je ne suis pas au meilleur de moi-même ?'),
  ('love', 'What is the most romantic thing I have done, in your eyes?', 'Quelle est la chose la plus romantique que j’ai faite, à vos yeux ?'),
  ('love', 'What do you love about our differences?', 'Qu’aimez-vous dans nos différences ?'),
  ('love', 'Which words from me do you need to hear more often?', 'Quels mots de ma part avez-vous besoin d’entendre plus souvent ?'),
  ('love', 'What is something I do that you find irresistible?', 'Que fais-je que vous trouvez irrésistible ?'),
  ('love', 'How has loving me surprised you?', 'En quoi m’aimer vous a-t-il surpris ?'),
  ('love', 'What do you admire about the way I treat other people?', 'Qu’admirez-vous dans ma façon de traiter les autres ?'),
  ('love', 'Which moment made you sure about us?', 'Quel moment vous a rendu sûr ou sûre de nous ?'),
  ('love', 'What do you love about our life right now?', 'Qu’aimez-vous dans notre vie en ce moment ?'),
  ('love', 'If you wrote me a love note today, how would it begin?', 'Si vous m’écriviez un mot d’amour aujourd’hui, comment commencerait-il ?'),
  ('dreams', 'Where do you see us living in five years?', 'Où nous voyez-vous vivre dans cinq ans ?'),
  ('dreams', 'What is a dream you have never said out loud?', 'Quel rêve n’avez-vous jamais dit à voix haute ?'),
  ('dreams', 'What kind of home do you imagine us building?', 'Quel genre de maison nous imaginez-vous construire ?'),
  ('dreams', 'What adventure do you want us to have before we are old?', 'Quelle aventure voulez-vous que nous vivions avant d’être vieux ?'),
  ('dreams', 'What does a successful life look like to you?', 'À quoi ressemble une vie réussie pour vous ?'),
  ('dreams', 'Which skill would you love us to learn together?', 'Quel savoir-faire aimeriez-vous que nous apprenions ensemble ?'),
  ('dreams', 'What would you do if you knew you could not fail?', 'Que feriez-vous si vous saviez que vous ne pouviez pas échouer ?'),
  ('dreams', 'Which country would you move to with me for a year?', 'Dans quel pays partiriez-vous vivre un an avec moi ?'),
  ('dreams', 'What do you hope people say about us one day?', 'Qu’espérez-vous que les gens disent de nous un jour ?'),
  ('dreams', 'What tradition would you like us to pass on?', 'Quelle tradition aimeriez-vous que nous transmettions ?'),
  ('dreams', 'What is one thing you want to change in your life this year?', 'Que voulez-vous changer dans votre vie cette année ?'),
  ('dreams', 'How do you picture an ordinary Tuesday with me in the future?', 'Comment imaginez-vous un mardi ordinaire avec moi à l’avenir ?'),
  ('dreams', 'What would our perfect retirement look like?', 'À quoi ressemblerait notre retraite parfaite ?'),
  ('dreams', 'Which project would you love us to build side by side?', 'Quel projet aimeriez-vous que nous menions côte à côte ?'),
  ('dreams', 'What are you most excited about in our future?', 'Qu’est-ce qui vous enthousiasme le plus dans notre avenir ?'),
  ('dreams', 'What is a fear about the future you would like to share?', 'Quelle crainte pour l’avenir aimeriez-vous partager ?'),
  ('dreams', 'What would you like to have done by the time you are fifty?', 'Qu’aimeriez-vous avoir fait à cinquante ans ?'),
  ('dreams', 'What kind of celebration would you want for a big milestone of ours?', 'Quelle fête voudriez-vous pour l’une de nos grandes étapes ?'),
  ('dreams', 'Where would you go if we had a whole month off together?', 'Où iriez-vous si nous avions un mois entier de vacances ensemble ?'),
  ('dreams', 'What does a peaceful life look like to you?', 'À quoi ressemble une vie paisible pour vous ?'),
  ('deep', 'What is something you are still learning to forgive yourself for?', 'Qu’apprenez-vous encore à vous pardonner ?'),
  ('deep', 'When do you feel most vulnerable, and how can I make that easier?', 'Quand vous sentez-vous le plus vulnérable, et comment puis-je rendre cela plus facile ?'),
  ('deep', 'What is a fear that you rarely talk about?', 'Quelle peur évoquez-vous rarement ?'),
  ('deep', 'What part of yourself are you still getting to know?', 'Quelle part de vous-même découvrez-vous encore ?'),
  ('deep', 'What does it mean to you to be a good person?', 'Que signifie pour vous être une bonne personne ?'),
  ('deep', 'When did you last feel truly free?', 'Quand vous êtes-vous senti vraiment libre pour la dernière fois ?'),
  ('deep', 'What is something you wish you had been told when you were younger?', 'Qu’auriez-vous aimé qu’on vous dise quand vous étiez plus jeune ?'),
  ('deep', 'How do you want to be remembered?', 'Comment voulez-vous qu’on se souvienne de vous ?'),
  ('deep', 'What gives your life the most meaning right now?', 'Qu’est-ce qui donne le plus de sens à votre vie en ce moment ?'),
  ('deep', 'Which experience shaped how you love?', 'Quelle expérience a façonné votre façon d’aimer ?'),
  ('deep', 'What is a question you are afraid to ask me?', 'Quelle question avez-vous peur de me poser ?'),
  ('deep', 'What do you find hardest to ask for?', 'Qu’est-ce que vous trouvez le plus difficile à demander ?'),
  ('deep', 'What has been the most difficult season of your life so far?', 'Quelle a été la période la plus difficile de votre vie jusqu’ici ?'),
  ('deep', 'What do you need to hear when you doubt yourself?', 'Qu’avez-vous besoin d’entendre quand vous doutez de vous ?'),
  ('deep', 'Is there something you want to change about how we communicate?', 'Y a-t-il quelque chose que vous voudriez changer dans notre façon de communiquer ?'),
  ('deep', 'What are you grateful for that you rarely mention?', 'De quoi êtes-vous reconnaissant ou reconnaissante sans le dire souvent ?'),
  ('deep', 'What does loneliness feel like for you, and what helps?', 'Que ressentez-vous quand vous vous sentez seul ou seule, et qu’est-ce qui aide ?'),
  ('deep', 'How have your priorities changed in the last few years?', 'Comment vos priorités ont-elles changé ces dernières années ?'),
  ('deep', 'What is a moment you felt deeply seen by someone?', 'Quand vous êtes-vous senti profondément vu par quelqu’un ?'),
  ('deep', 'What would you want me to do if you were going through a hard time and not saying it?', 'Que voudriez-vous que je fasse si vous traversiez une période difficile sans le dire ?'),
  ('fun', 'What is the strangest food combination you secretly enjoy?', 'Quel mélange d’aliments étrange aimez-vous en secret ?'),
  ('fun', 'If you had a theme song that played when you walked in, what would it be?', 'Si une musique jouait à chaque fois que vous entrez dans une pièce, laquelle serait-ce ?'),
  ('fun', 'Which fictional character would you want as a best friend?', 'Quel personnage de fiction voudriez-vous comme meilleur ami ?'),
  ('fun', 'What is the most useless talent you have?', 'Quel est votre talent le plus inutile ?'),
  ('fun', 'What would your perfect pizza have on it?', 'Que mettriez-vous sur votre pizza parfaite ?'),
  ('fun', 'Which emoji describes you best?', 'Quel émoji vous décrit le mieux ?'),
  ('fun', 'What is the funniest thing that happened to you this year?', 'Quelle est la chose la plus drôle qui vous soit arrivée cette année ?'),
  ('fun', 'If you could only eat one dessert forever, which would it be?', 'Si vous ne pouviez manger qu’un seul dessert pour toujours, lequel serait-ce ?'),
  ('fun', 'What is a word you love the sound of?', 'Quel mot aimez-vous pour sa sonorité ?'),
  ('fun', 'Which celebrity would play you in a film about your life?', 'Quelle célébrité jouerait votre rôle dans un film sur votre vie ?'),
  ('fun', 'What would you name a boat if you had one?', 'Quel nom donneriez-vous à un bateau si vous en aviez un ?'),
  ('fun', 'What is your most-used phrase, according to you?', 'Quelle est votre expression la plus utilisée, selon vous ?'),
  ('fun', 'Which animal do you think would be the rudest if it could talk?', 'Quel animal serait le plus impoli s’il pouvait parler, selon vous ?'),
  ('fun', 'What is the best smell in the world?', 'Quelle est la meilleure odeur du monde ?'),
  ('fun', 'What would you do with a free day and no phone?', 'Que feriez-vous d’une journée libre sans téléphone ?'),
  ('fun', 'Which song can you not help dancing to?', 'Sur quelle chanson ne pouvez-vous pas vous empêcher de danser ?'),
  ('fun', 'What is the most embarrassing thing you did to impress someone?', 'Quelle est la chose la plus gênante que vous avez faite pour impressionner quelqu’un ?'),
  ('fun', 'If your favourite animal could talk, what would it complain about?', 'Si votre animal préféré pouvait parler, de quoi se plaindrait-il ?'),
  ('fun', 'What is a snack you would bring to a desert island?', 'Quel en-cas emporteriez-vous sur une île déserte ?'),
  ('fun', 'Which board game brings out your competitive side?', 'Quel jeu de société réveille votre esprit de compétition ?'),
  ('hypothetical', 'If we could teleport anywhere for one evening, where would we go?', 'Si nous pouvions nous téléporter n’importe où pour une soirée, où irions-nous ?'),
  ('hypothetical', 'If you could live in any decade, which would you choose?', 'Si vous pouviez vivre à n’importe quelle époque, laquelle choisiriez-vous ?'),
  ('hypothetical', 'If we swapped lives for a day, what would surprise you most?', 'Si nous échangions nos vies pour une journée, qu’est-ce qui vous surprendrait le plus ?'),
  ('hypothetical', 'If you could ask your future self one question, what would it be?', 'Si vous pouviez poser une question à votre futur vous, laquelle serait-ce ?'),
  ('hypothetical', 'If we won the lottery tomorrow, what is the first thing we would do?', 'Si nous gagnions au loto demain, que ferions-nous en premier ?'),
  ('hypothetical', 'If you could have dinner with anyone, living or not, who would it be?', 'Si vous pouviez dîner avec n’importe qui, vivant ou non, qui serait-ce ?'),
  ('hypothetical', 'If you could relive one year of your life, which would it be?', 'Si vous pouviez revivre une année de votre vie, laquelle serait-ce ?'),
  ('hypothetical', 'If we opened a shop together, what would we sell?', 'Si nous ouvrions une boutique ensemble, que vendrions-nous ?'),
  ('hypothetical', 'If you could instantly speak any language, which would you pick?', 'Si vous pouviez parler une langue instantanément, laquelle choisiriez-vous ?'),
  ('hypothetical', 'If our relationship had a motto, what would it be?', 'Si notre relation avait une devise, quelle serait-elle ?'),
  ('hypothetical', 'If you had to live in a film’s world for a week, which would you choose?', 'Si vous deviez vivre une semaine dans l’univers d’un film, lequel choisiriez-vous ?'),
  ('hypothetical', 'If you could have any superpower only for our relationship, what would it be?', 'Si vous pouviez avoir un super-pouvoir réservé à notre relation, lequel serait-ce ?'),
  ('hypothetical', 'If we had a year with no work, how would we spend it?', 'Si nous avions une année sans travailler, comment la passerions-nous ?'),
  ('hypothetical', 'If you could change one thing about the world, what would it be?', 'Si vous pouviez changer une chose dans le monde, laquelle serait-ce ?'),
  ('hypothetical', 'If we were characters in a novel, what genre would it be?', 'Si nous étions les personnages d’un roman, de quel genre serait-il ?'),
  ('hypothetical', 'If you could keep only five things you own, what would they be?', 'Si vous ne pouviez garder que cinq de vos affaires, lesquelles seraient-ce ?'),
  ('hypothetical', 'If we could add one room to our home, what would it be?', 'Si nous pouvions ajouter une pièce à notre maison, laquelle serait-ce ?'),
  ('hypothetical', 'If you could master one instrument overnight, which would it be?', 'Si vous pouviez maîtriser un instrument du jour au lendemain, lequel serait-ce ?'),
  ('hypothetical', 'If you could know one thing about our future, what would you want to know?', 'Si vous pouviez savoir une chose sur notre avenir, que voudriez-vous savoir ?'),
  ('hypothetical', 'If we had to describe each other to a stranger in one sentence, what would we say?', 'Si nous devions nous décrire l’un l’autre à un inconnu en une phrase, que dirions-nous ?')
on conflict (prompt_en) do nothing;
