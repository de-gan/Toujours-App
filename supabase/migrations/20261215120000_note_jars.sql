-- P2-5 · Letters: the note jars
--
-- Each partner has a jar holding the notes the other wrote for them. A note
-- comes out of the jar at random, unread ones first; once opened it stays
-- readable (an archive), and when every note has been read the jar keeps
-- giving them back, avoiding the ones drawn most recently.
--
-- Decisions (docs/phase-2/architecture.md, 4.4 and D-7):
--   * A recipient never sees a note before drawing it: unopened notes are
--     invisible to them (RLS), so the jar can't be browsed. They learn only
--     how many are waiting (jar_state()).
--   * Read status belongs to the recipient. Only draw_jar_note(), run by the
--     recipient, sets first_opened_at; nobody can write the read columns
--     directly (column grants).
--   * The author sees their own notes and whether each has been found, may
--     change a note until it is opened, and may delete it at any time.
--   * Notes are written once in the author's language and translated once
--     into the other language (jar_note_translations, written by the
--     author's server action; source_hash ties it to the words it was made
--     from).
--   * Live updates: postgres_changes can't tell a recipient about notes they
--     may not see, so a trigger sends a content-free "changed" broadcast on
--     the private channel `jar:{space_id}`, which only members may join.

-- 1. jar_notes ------------------------------------------------------------------

create table public.jar_notes (
  id               uuid        primary key default gen_random_uuid(),
  space_id         uuid        not null references public.couple_spaces(id) on delete cascade,
  author_id        uuid        not null references auth.users(id),
  recipient_id     uuid        not null references auth.users(id),
  title            text,
  body             text        not null,
  paper            text        not null default 'cream',
  -- The language it was written in, once known (detected by the translation).
  source_locale    text,
  -- Read status: set the first time the recipient draws it, never cleared.
  first_opened_at  timestamptz,
  is_read          boolean     generated always as (first_opened_at is not null) stored,
  -- For variety once everything has been read.
  last_drawn_at    timestamptz,
  times_drawn      integer     not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint jar_notes_people check (author_id <> recipient_id),
  constraint jar_notes_title check (title is null or char_length(btrim(title)) between 1 and 120),
  constraint jar_notes_body check (char_length(btrim(body)) between 1 and 2000),
  constraint jar_notes_paper check (paper in ('cream', 'blush', 'sage', 'mist', 'butter', 'lilac')),
  constraint jar_notes_locale check (source_locale is null or source_locale in ('en', 'fr')),
  constraint jar_notes_drawn check (
    times_drawn >= 0 and (first_opened_at is null) = (last_drawn_at is null) and (first_opened_at is null) = (times_drawn = 0)
  )
);

comment on table public.jar_notes is
  'Notes one partner leaves in the other''s jar. Unopened notes are hidden from their recipient; draw_jar_note() opens them.';

create index jar_notes_recipient on public.jar_notes (recipient_id, first_opened_at);
create index jar_notes_author on public.jar_notes (author_id, created_at desc);
create index jar_notes_space on public.jar_notes (space_id);

-- updated_at follows the words, not the draws.
create trigger jar_notes_updated_at
  before update of title, body, paper on public.jar_notes
  for each row execute function public.set_updated_at();

-- 2. jar_note_translations ------------------------------------------------------

create table public.jar_note_translations (
  note_id      uuid        not null references public.jar_notes(id) on delete cascade,
  locale       text        not null,
  title        text,
  body         text        not null,
  -- sourceFingerprint([title, body]) of the note when this was made.
  source_hash  text        not null,
  created_at   timestamptz not null default now(),
  primary key (note_id, locale),
  constraint jar_note_translations_locale check (locale in ('en', 'fr')),
  constraint jar_note_translations_title check (title is null or char_length(title) <= 240),
  constraint jar_note_translations_body check (char_length(body) between 1 and 4000),
  constraint jar_note_translations_hash check (source_hash ~ '^[0-9a-f]{64}$')
);

-- 3. Row level security -------------------------------------------------------

alter table public.jar_notes enable row level security;
alter table public.jar_note_translations enable row level security;

revoke all on public.jar_notes, public.jar_note_translations from anon, authenticated;
-- Members write only the words and who they're for; the read columns are
-- changed by draw_jar_note() alone.
grant select, delete on public.jar_notes to authenticated;
grant insert (space_id, author_id, recipient_id, title, body, paper, source_locale) on public.jar_notes to authenticated;
grant update (title, body, paper, source_locale) on public.jar_notes to authenticated;
grant select, insert, update, delete on public.jar_note_translations to authenticated;

create policy "Authors see their notes; recipients see the ones they opened" on public.jar_notes
  for select to authenticated
  using (
    public.is_space_member(space_id)
    and (
      author_id = (select auth.uid())
      or (recipient_id = (select auth.uid()) and first_opened_at is not null)
    )
  );

create policy "Members leave notes for their partner" on public.jar_notes
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.is_space_member(space_id)
    and public.is_space_member_for_user(space_id, recipient_id)
  );

create policy "Authors change a note until it is opened" on public.jar_notes
  for update to authenticated
  using (author_id = (select auth.uid()) and first_opened_at is null and public.is_space_member(space_id))
  with check (author_id = (select auth.uid()) and first_opened_at is null);

create policy "Authors delete their notes" on public.jar_notes
  for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_space_member(space_id));

create policy "Translations are seen by whoever may see the note" on public.jar_note_translations
  for select to authenticated
  using (
    exists (
      select 1 from public.jar_notes n
      where n.id = note_id
        and public.is_space_member(n.space_id)
        and (
          n.author_id = (select auth.uid())
          or (n.recipient_id = (select auth.uid()) and n.first_opened_at is not null)
        )
    )
  );

create policy "Authors add translations of their notes" on public.jar_note_translations
  for insert to authenticated
  with check (
    exists (
      select 1 from public.jar_notes n
      where n.id = note_id and n.author_id = (select auth.uid()) and public.is_space_member(n.space_id)
    )
  );

create policy "Authors replace translations of their notes" on public.jar_note_translations
  for update to authenticated
  using (
    exists (
      select 1 from public.jar_notes n
      where n.id = note_id and n.author_id = (select auth.uid()) and public.is_space_member(n.space_id)
    )
  )
  with check (
    exists (
      select 1 from public.jar_notes n
      where n.id = note_id and n.author_id = (select auth.uid()) and public.is_space_member(n.space_id)
    )
  );

create policy "Authors remove translations of their notes" on public.jar_note_translations
  for delete to authenticated
  using (
    exists (
      select 1 from public.jar_notes n
      where n.id = note_id and n.author_id = (select auth.uid()) and public.is_space_member(n.space_id)
    )
  );

-- 4. Drawing a note -------------------------------------------------------------

-- A random note from the caller's own jar, marked as opened. Unread notes
-- come first. When all have been read, it picks among the half drawn least
-- recently, so the same note never comes out twice in a row while others are
-- there. Returns no row when the jar is empty.
create function public.draw_jar_note()
returns table (
  id              uuid,
  title           text,
  body            text,
  paper           text,
  source_locale   text,
  author_id       uuid,
  created_at      timestamptz,
  first_opened_at timestamptz,
  was_unread      boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid    uuid := (select auth.uid());
  v_id     uuid;
  v_unread boolean := true;
  v_total  integer;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;

  select n.id into v_id
  from public.jar_notes n
  where n.recipient_id = v_uid
    and n.first_opened_at is null
    and public.is_space_member(n.space_id)
  order by random()
  limit 1
  for update skip locked;

  if v_id is null then
    v_unread := false;
    select count(*) into v_total
    from public.jar_notes n
    where n.recipient_id = v_uid and n.first_opened_at is not null and public.is_space_member(n.space_id);
    if v_total = 0 then
      return;
    end if;

    select r.id into v_id
    from (
      select n.id
      from public.jar_notes n
      where n.recipient_id = v_uid and n.first_opened_at is not null and public.is_space_member(n.space_id)
      order by n.last_drawn_at asc, n.id
      limit greatest(v_total - v_total / 2, 1)
    ) r
    order by random()
    limit 1;
  end if;

  return query
  update public.jar_notes n
  -- clock_timestamp(): each draw its own moment, even within one transaction.
  set first_opened_at = coalesce(n.first_opened_at, clock_timestamp()),
      last_drawn_at   = clock_timestamp(),
      times_drawn     = n.times_drawn + 1
  where n.id = v_id
  returning n.id, n.title, n.body, n.paper, n.source_locale, n.author_id, n.created_at, n.first_opened_at, v_unread;
end;
$$;

revoke execute on function public.draw_jar_note() from public, anon;
grant execute on function public.draw_jar_note() to authenticated;

-- What the two jars hold, as counts: never any words. `papers` are the paper
-- colours of the notes in the caller's jar (to draw them), oldest first.
create function public.jar_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'mine', jsonb_build_object(
      'total',  count(*) filter (where n.recipient_id = (select auth.uid())),
      'unread', count(*) filter (where n.recipient_id = (select auth.uid()) and n.first_opened_at is null),
      'papers', coalesce(
        (select jsonb_agg(m.paper order by m.created_at)
         from (
           select p.paper, p.created_at from public.jar_notes p
           where p.recipient_id = (select auth.uid()) and public.is_space_member(p.space_id)
           order by p.created_at desc
           limit 40
         ) m),
        '[]'::jsonb)
    ),
    'theirs', jsonb_build_object(
      'total',  count(*) filter (where n.author_id = (select auth.uid())),
      'unread', count(*) filter (where n.author_id = (select auth.uid()) and n.first_opened_at is null)
    )
  )
  from public.jar_notes n
  where (n.recipient_id = (select auth.uid()) or n.author_id = (select auth.uid()))
    and public.is_space_member(n.space_id);
$$;

revoke execute on function public.jar_state() from public, anon;
grant execute on function public.jar_state() to authenticated;

-- 5. Live updates ---------------------------------------------------------------

-- The private channel `jar:{space_id}` joins `board:{space_id}` as a topic
-- members of the space may use.
create or replace function public.realtime_topic_space(p_topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_topic ~ '^(board|jar):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substring(p_topic from position(':' in p_topic) + 1)::uuid
  end;
$$;

-- The two realtime.messages policies from the board migration use this
-- function, so they now cover `jar:` too. (Their names still say "board":
-- realtime.messages belongs to Supabase, so they can't be renamed here.)

-- Something changed in a jar: tell the space's channel, with no content.
create function public.announce_jar_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'jar:' || coalesce(new.space_id, old.space_id)::text, true);
  return null;
end;
$$;

revoke execute on function public.announce_jar_change() from public, anon, authenticated;

create trigger jar_notes_announce
  after insert or update or delete on public.jar_notes
  for each row execute function public.announce_jar_change();

-- 6. Leaving: a member who deletes their content takes their notes with them --

create or replace function public.delete_my_account(p_delete_content boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid   uuid := (select auth.uid());
  v_space uuid;
  v_role  text;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;

  select m.space_id, m.role into v_space, v_role
  from public.space_memberships m
  where m.user_id = v_uid;

  if v_space is not null then
    -- Serialise with anything else changing this space's members.
    perform 1 from public.couple_spaces s where s.id = v_space for update;

    -- Personal data, always.
    delete from public.mood_checkins    where user_id = v_uid;
    delete from public.member_locations where user_id = v_uid;
    delete from public.letter_reads     where user_id = v_uid;
    delete from public.surprise_openings where user_id = v_uid;
    delete from public.game_progress    where user_id = v_uid;
    -- Unsent letters were never shared.
    delete from public.letters where author_id = v_uid and status = 'draft';

    if p_delete_content then
      -- Everything they made in the space. Their files in Storage are removed
      -- by the app, with their own session, before this runs.
      delete from public.board_items       where created_by = v_uid;
      delete from public.jar_notes         where author_id = v_uid;   -- translations cascade
      delete from public.memories          where created_by = v_uid;  -- album links, translations cascade
      delete from public.albums            where created_by = v_uid;
      delete from public.letters           where author_id = v_uid;   -- translations, reads cascade
      delete from public.surprises         where created_by = v_uid;  -- items, openings, games cascade
      delete from public.events            where created_by = v_uid;
      delete from public.bucket_list_items where created_by = v_uid;
      delete from public.home_updates      where created_by = v_uid;
      -- Their photos go too, with any element still showing them.
      delete from public.media_assets a
      where a.uploaded_by = v_uid
        and not exists (select 1 from public.memories m where m.media_asset_id = a.id);
      -- affirmations are kept: they are the space's words, not anyone's writing.
    end if;

    delete from public.space_memberships where user_id = v_uid;

    if not exists (select 1 from public.space_memberships m where m.space_id = v_space) then
      -- Nobody is left to see it: the space goes, with everything in it.
      delete from public.couple_spaces where id = v_space;
    elsif v_role = 'owner' then
      update public.space_memberships set role = 'owner' where space_id = v_space;
    end if;
  end if;

  delete from public.user_preferences where user_id = v_uid;
  delete from public.profiles         where user_id = v_uid;

  -- The sign-in itself. The auth.users row stays as an anonymous tombstone,
  -- because content they leave behind still points to it.
  delete from auth.mfa_factors     where user_id = v_uid;
  delete from auth.one_time_tokens where user_id = v_uid;
  delete from auth.refresh_tokens  where user_id = v_uid::text;
  delete from auth.sessions        where user_id = v_uid;
  delete from auth.identities      where user_id = v_uid;
  update auth.users set
    email = v_uid::text || '@deleted.invalid',
    phone = null,
    encrypted_password = '',
    email_change = '',
    phone_change = '',
    confirmation_token = '',
    recovery_token = '',
    email_change_token_new = '',
    email_change_token_current = '',
    raw_user_meta_data = '{}'::jsonb,
    raw_app_meta_data = jsonb_build_object('deleted', true),
    banned_until = 'infinity',
    deleted_at = now(),
    updated_at = now()
  where id = v_uid;
end;
$function$;
