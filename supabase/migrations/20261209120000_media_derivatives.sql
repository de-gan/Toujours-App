-- M-22 · Readable media derivatives (thumbnails, display copies, video posters)
--
-- The upload flow makes smaller copies of each photo, and a still frame of each
-- video, in the browser. They are stored next to the original, in the
-- uploader's folder, named after it:
--
--   {space}/{user}/{uuid}.jpg                  original  (media_assets.storage_path)
--   {space}/{user}/{uuid}.jpg.thumb.webp       grid thumbnail
--   {space}/{user}/{uuid}.jpg.display.webp     full-screen copy
--   {space}/{user}/{uuid}.mp4.poster.webp      video still
--
-- Before: a member could read an object only if a media_assets row had exactly
-- that name, so the partner could not read derivatives.
-- After: a derivative is readable exactly when its original is
-- (can_view_media), so hidden surprise media keeps its derivatives hidden too.
--
-- Nothing else changes: uploads, updates and deletes are still limited to the
-- uploader's own folder, and an object with no media_assets row (original or
-- derivative) is still visible only to its uploader.

create or replace function public.media_original_path(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '\.(thumb|display|poster)\.(webp|jpg)$'
      then regexp_replace(p_name, '\.(thumb|display|poster)\.(webp|jpg)$', '')
  end;
$$;

revoke execute on function public.media_original_path(text) from public, anon;
grant execute on function public.media_original_path(text) to authenticated, service_role;

alter policy "Members can view relationship media"
on storage.objects
using (
      bucket_id = 'relationship-media'
  and public.is_space_member(public.path_space_id(name))
  and (
       (storage.foldername(name))[2] = (select auth.uid())::text
    or exists (
         select 1
         from public.media_assets m
         where m.storage_path in (objects.name, public.media_original_path(objects.name))
           and public.can_view_media(m.id)
       )
  )
);
