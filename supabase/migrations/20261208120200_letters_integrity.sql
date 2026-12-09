-- M-04 · Letter integrity (SECURITY_AUDIT S-04, S-13)
--
-- 1. publish_at becomes NOT NULL DEFAULT now(). With NULL, `publish_at <= now()`
--    is NULL, so a published letter was invisible to its recipient forever.
--    Drafts still stay hidden because visibility also requires status.
--    letters_check1 (unlock_at >= publish_at) remains valid.
-- 2. UPDATE re-validates that the recipient is a member of the space and is
--    not the author (previously only checked on INSERT).
-- 3. A recipient must still be a member of the space to read a letter.

alter table public.letters alter column publish_at set default now();
alter table public.letters alter column publish_at set not null;

alter policy "Authors can update letters"
on public.letters
using (author_id = (select auth.uid()))
with check (
      author_id = (select auth.uid())
  and recipient_id <> (select auth.uid())
  and public.is_space_member(space_id)
  and public.is_space_member_for_user(space_id, recipient_id)
);

alter policy "Authors and eligible recipients can view letters"
on public.letters
using (
     author_id = (select auth.uid())
  or (
        recipient_id = (select auth.uid())
    and public.is_space_member(space_id)
    and status in ('scheduled', 'published')
    and publish_at <= now()
    and (unlock_at is null or unlock_at <= now())
  )
);

alter policy "Users can view eligible letter translations"
on public.letter_translations
using (
  exists (
    select 1
    from public.letters l
    where l.id = letter_translations.letter_id
      and (
           l.author_id = (select auth.uid())
        or (
              l.recipient_id = (select auth.uid())
          and public.is_space_member(l.space_id)
          and l.status in ('scheduled', 'published')
          and l.publish_at <= now()
          and (l.unlock_at is null or l.unlock_at <= now())
        )
      )
  )
);
