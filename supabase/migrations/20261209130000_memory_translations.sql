-- M-23 · Memory translations
--
-- memories.title / memories.caption stay the author's original text, which is
-- never overwritten. memories.source_locale records which language that
-- original is in. The other language is stored in memory_translations, one
-- row per (memory, locale), with:
--   origin      'author'  = written by the memory's creator (never replaced
--                           by a machine translation)
--               'machine' = produced by the server-side translation service
--   source_hash fingerprint of the original it was made from; when the
--               original is edited the hash no longer matches and the row is
--               treated as stale until it is regenerated
--   translated_by the member whose session stored the row (provenance)
--
-- memories.caption_fr is left in place (no data, no longer written).

-- memories.source_locale ----------------------------------------------------
alter table public.memories
  add column source_locale text
  constraint memories_source_locale_check check (source_locale in ('en', 'fr'));

comment on column public.memories.source_locale is
  'Language of the original title/caption (en|fr). Null = not yet detected.';

-- Best-effort backfill for existing rows: the author''s preferred language.
-- The translation service corrects it the next time the text is processed.
update public.memories m
set source_locale = p.preferred_language
from public.profiles p
where p.user_id = m.created_by
  and m.source_locale is null
  and p.preferred_language in ('en', 'fr');

-- memory_translations --------------------------------------------------------
create table public.memory_translations (
  memory_id     uuid not null references public.memories (id) on delete cascade,
  locale        text not null constraint memory_translations_locale_check check (locale in ('en', 'fr')),
  title         text constraint memory_translations_title_length check (char_length(title) <= 240),
  caption       text constraint memory_translations_caption_length check (char_length(caption) <= 4000),
  origin        text not null constraint memory_translations_origin_check check (origin in ('author', 'machine')),
  source_hash   text not null constraint memory_translations_source_hash_check check (source_hash ~ '^[0-9a-f]{64}$'),
  translated_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (memory_id, locale)
);

comment on table public.memory_translations is
  'Stored translations of memories.title/caption. The original stays on memories.';

create trigger set_updated_at before update on public.memory_translations
  for each row execute function public.set_updated_at();

create trigger lock_ownership before update on public.memory_translations
  for each row execute function public.lock_ownership_columns('memory_id', 'locale');

alter table public.memory_translations enable row level security;

revoke all on public.memory_translations from anon;
grant select, insert, update, delete on public.memory_translations to authenticated;

-- Members of the memory's space can read its translations.
create policy "Members can view memory translations"
on public.memory_translations
for select
to authenticated
using (
  exists (
    select 1 from public.memories m
    where m.id = memory_translations.memory_id
      and public.is_space_member(m.space_id)
  )
);

-- The creator may write any translation of their memory (author or machine).
create policy "Creators can write memory translations"
on public.memory_translations
for insert
to authenticated
with check (
  translated_by = (select auth.uid())
  and exists (
    select 1 from public.memories m
    where m.id = memory_translations.memory_id
      and m.created_by = (select auth.uid())
      and public.is_space_member(m.space_id)
  )
);

create policy "Creators can update memory translations"
on public.memory_translations
for update
to authenticated
using (
  exists (
    select 1 from public.memories m
    where m.id = memory_translations.memory_id
      and m.created_by = (select auth.uid())
      and public.is_space_member(m.space_id)
  )
)
with check (translated_by = (select auth.uid()));

-- The other member may store or refresh machine translations only, and never
-- replace a translation the author wrote.
create policy "Members can store machine translations"
on public.memory_translations
for insert
to authenticated
with check (
  origin = 'machine'
  and translated_by = (select auth.uid())
  and exists (
    select 1 from public.memories m
    where m.id = memory_translations.memory_id
      and public.is_space_member(m.space_id)
  )
);

create policy "Members can refresh machine translations"
on public.memory_translations
for update
to authenticated
using (
  origin = 'machine'
  and exists (
    select 1 from public.memories m
    where m.id = memory_translations.memory_id
      and public.is_space_member(m.space_id)
  )
)
with check (origin = 'machine' and translated_by = (select auth.uid()));

create policy "Creators can delete memory translations"
on public.memory_translations
for delete
to authenticated
using (
  exists (
    select 1 from public.memories m
    where m.id = memory_translations.memory_id
      and m.created_by = (select auth.uid())
      and public.is_space_member(m.space_id)
  )
);
