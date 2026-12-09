-- M-17 · Reorder memories within an album
--
-- memory_albums had SELECT / INSERT / DELETE policies but no UPDATE policy, so
-- `position` could never change. Both members may reorder (CLAUDE.md §4: both
-- participants can edit shared albums). The check keeps the album and memory
-- in the same space, as the INSERT policy does.

create policy "Members can reorder album assignments"
on public.memory_albums
for update
to authenticated
using (
  exists (
    select 1
    from public.albums a
    where a.id = memory_albums.album_id
      and public.is_space_member(a.space_id)
  )
)
with check (
  exists (
    select 1
    from public.albums a
    join public.memories m on m.id = memory_albums.memory_id
    where a.id = memory_albums.album_id
      and a.space_id = m.space_id
      and public.is_space_member(a.space_id)
  )
);
