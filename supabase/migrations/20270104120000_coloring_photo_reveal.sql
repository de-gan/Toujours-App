-- The photo a colouring was made from, for both of them once it is finished.
--
-- Until now a kept photo was visible to its uploader only. Now the partner
-- sees it too, while the colouring is both shared and finished. Sharing it is
-- its owner's choice, and the app says so there. Starting over or no longer
-- sharing hides the photo again.
--
-- is_media_revealed() is what the media_assets policy and (through
-- can_view_media) the Storage policy already ask. It gains one case; the
-- others are unchanged. No data changes.

CREATE OR REPLACE FUNCTION public.is_media_revealed(p_media_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    -- revealed surprise cover
    exists (
      select 1 from public.surprises s
      where s.cover_media_id = p_media_id
        and public.surprise_is_open(s.id)
    )
    -- revealed surprise item
    or exists (
      select 1
      from public.surprise_items i
      where i.media_asset_id = p_media_id
        and public.surprise_is_open(i.surprise_id)
        and i.status = 'published'
        and (i.reveal_at is null or i.reveal_at <= now())
    )
    -- live home update
    or exists (
      select 1 from public.home_updates h
      where h.media_asset_id = p_media_id
        and h.status in ('scheduled', 'published')
        and h.publish_at <= now()
        and (h.expires_at is null or h.expires_at > now())
    )
    -- visible event cover
    or exists (
      select 1 from public.events e
      where e.cover_media_id = p_media_id
        and (
             e.created_by = (select auth.uid())
          or (e.status in ('scheduled', 'published') and e.publish_at <= now())
        )
    )
    -- the photo behind a shared colouring, once it is finished
    or exists (
      select 1
      from public.coloring_pages p
      join public.coloring_works w on w.page_id = p.id
      where p.source_media_id = p_media_id
        and w.shared
        and w.completed_at is not null
        and public.is_space_member(w.space_id)
    );
$function$;
