-- M-24: Letters experience (M-10 for letters, M-18, atomic save).
-- Additive only: no table, column or policy is dropped or renamed.
--
-- 1. letter_translations gets translation metadata. A letter's words live
--    only in letter_translations (letters holds no text): the author's
--    original is the row with is_source = true; at most one other row is a
--    translation the author reviewed, stamped with the fingerprint of the
--    original it was made from (stale when the original changes).
-- 2. letters.category gets a format check (the allowed keys live in the app).
-- 3. list_sealed_letters(): the recipient may see that a time-locked letter
--    exists (sender, kind, occasion, dates), never its title or body.
-- 4. save_letter(): writes the letter and its text in one transaction, as the
--    caller (SECURITY INVOKER), so every existing RLS policy still applies.

-- 1. Translation metadata --------------------------------------------------

alter table public.letter_translations
  add column is_source   boolean     not null default false,
  add column origin      text        not null default 'author',
  add column source_hash text,
  add column created_at  timestamptz not null default now(),
  add column updated_at  timestamptz not null default now();

alter table public.letter_translations
  add constraint letter_translations_origin_check
    check (origin in ('author', 'machine')),
  add constraint letter_translations_source_hash_check
    check (source_hash is null or source_hash ~ '^[0-9a-f]{64}$'),
  -- The original is always the author's own words; a translation always
  -- records which version of the original it was checked against.
  add constraint letter_translations_source_shape
    check ((is_source and origin = 'author' and source_hash is null)
        or (not is_source and source_hash is not null)),
  add constraint letter_translations_title_length check (char_length(title) <= 200),
  add constraint letter_translations_body_length  check (char_length(body) <= 20000);

create unique index letter_translations_one_source
  on public.letter_translations (letter_id) where is_source;

create trigger set_updated_at before update on public.letter_translations
  for each row execute function public.set_updated_at();
create trigger lock_ownership before update on public.letter_translations
  for each row execute function public.lock_ownership_columns('letter_id');

-- 2. Category keys ---------------------------------------------------------

alter table public.letters
  add constraint letters_category_format
    check (category is null or category ~ '^[a-z][a-z_]{0,39}$');

-- 3. Sealed envelopes (M-18) -----------------------------------------------

create or replace function public.list_sealed_letters()
returns table (
  id          uuid,
  author_id   uuid,
  letter_type text,
  category    text,
  publish_at  timestamptz,
  unlock_at   timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.author_id, l.letter_type, l.category, l.publish_at, l.unlock_at
  from public.letters l
  where l.recipient_id = (select auth.uid())
    and public.is_space_member(l.space_id)
    and l.status in ('scheduled', 'published')
    and l.publish_at <= now()
    and l.unlock_at > now()
  order by l.unlock_at;
$$;

revoke execute on function public.list_sealed_letters() from public, anon;
grant  execute on function public.list_sealed_letters() to authenticated;

-- 4. Atomic save -----------------------------------------------------------

create or replace function public.save_letter(
  p_letter_id      uuid,
  p_space_id       uuid,
  p_recipient_id   uuid,
  p_letter_type    text,
  p_category       text,
  p_status         text,
  p_publish_at     timestamptz,
  p_unlock_at      timestamptz,
  p_source_locale  text,
  p_title          text,
  p_body           text,
  p_translation    jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id     uuid;
  v_locale text := p_translation ->> 'locale';
begin
  if p_translation is not null and (v_locale is null or v_locale = p_source_locale) then
    raise exception 'A translation must be in the other language' using errcode = 'check_violation';
  end if;

  if p_letter_id is null then
    insert into public.letters
      (space_id, author_id, recipient_id, letter_type, category, status, publish_at, unlock_at)
    values
      (p_space_id, (select auth.uid()), p_recipient_id, p_letter_type, p_category, p_status, p_publish_at, p_unlock_at)
    returning id into v_id;
  else
    update public.letters
       set recipient_id = p_recipient_id,
           letter_type  = p_letter_type,
           category     = p_category,
           status       = p_status,
           publish_at   = p_publish_at,
           unlock_at    = p_unlock_at
     where id = p_letter_id
       and author_id = (select auth.uid())
    returning id into v_id;
    if v_id is null then
      raise exception 'Letter not found' using errcode = 'no_data_found';
    end if;
  end if;

  -- The original: one row, in the language it was written in.
  delete from public.letter_translations
   where letter_id = v_id and is_source and locale <> p_source_locale;
  insert into public.letter_translations (letter_id, locale, title, body, is_source, origin, source_hash)
  values (v_id, p_source_locale, p_title, p_body, true, 'author', null)
  on conflict (letter_id, locale) do update
     set title = excluded.title, body = excluded.body,
         is_source = true, origin = 'author', source_hash = null
   -- Unchanged words keep their updated_at, which marks a letter "edited".
   where letter_translations.title is distinct from excluded.title
      or letter_translations.body  is distinct from excluded.body
      or not letter_translations.is_source;

  -- The reviewed translation, if any: every other row goes.
  delete from public.letter_translations
   where letter_id = v_id and not is_source
     and (p_translation is null or locale <> v_locale);
  if p_translation is not null then
    insert into public.letter_translations (letter_id, locale, title, body, is_source, origin, source_hash)
    values (v_id, v_locale, p_translation ->> 'title', p_translation ->> 'body', false,
            p_translation ->> 'origin', p_translation ->> 'source_hash')
    on conflict (letter_id, locale) do update
       set title = excluded.title, body = excluded.body, is_source = false,
           origin = excluded.origin, source_hash = excluded.source_hash;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.save_letter(uuid, uuid, uuid, text, text, text, timestamptz, timestamptz, text, text, text, jsonb) from public, anon;
grant  execute on function public.save_letter(uuid, uuid, uuid, text, text, text, timestamptz, timestamptz, text, text, text, jsonb) to authenticated;
