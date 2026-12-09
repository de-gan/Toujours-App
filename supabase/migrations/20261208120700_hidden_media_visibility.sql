-- M-02 · Hidden media (SECURITY_AUDIT S-02)
--
-- Before: every space member could read every media_assets row and download
-- every object in the space, including media prepared for unrevealed
-- surprises, draft home updates and unpublished events.
--
-- After: media_assets.visibility = 'hidden' marks media that only its uploader
-- can see until something that uses it becomes visible:
--   * a surprise cover / surprise item that is revealed,
--   * a home update that is live,
--   * an event that is visible.
-- One function, can_view_media(), decides this for both the media_assets table
-- and the Storage objects, so the two can never disagree.
--
-- Depends on:
--   20261208120300_security_hygiene   (public.path_space_id)
--   20261208120500_media_validation   (storage_path = object name)
--   20261208120600_shared_events_reunion (event visibility rule)
--
-- Upload flow for hidden media: upload the object, then insert media_assets with
-- visibility = 'hidden'. Memories may only use 'shared' media.

alter table public.media_assets
  add column visibility text not null default 'shared'
  constraint media_assets_visibility_check check (visibility in ('shared', 'hidden'));

create or replace function public.can_view_media(p_media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.media_assets m
    where m.id = p_media_id
      and public.is_space_member(m.space_id)
      and (
           m.visibility = 'shared'
        or m.uploaded_by = (select auth.uid())
        -- revealed surprise cover
        or exists (
             select 1 from public.surprises s
             where s.cover_media_id = m.id
               and s.status in ('scheduled', 'published')
               and s.publish_at <= now()
               and (s.reveal_at is null or s.reveal_at <= now())
           )
        -- revealed surprise item
        or exists (
             select 1
             from public.surprise_items i
             join public.surprises s on s.id = i.surprise_id
             where i.media_asset_id = m.id
               and s.status in ('scheduled', 'published')
               and s.publish_at <= now()
               and (s.reveal_at is null or s.reveal_at <= now())
               and i.status = 'published'
               and (i.reveal_at is null or i.reveal_at <= now())
           )
        -- live home update
        or exists (
             select 1 from public.home_updates h
             where h.media_asset_id = m.id
               and h.status in ('scheduled', 'published')
               and h.publish_at <= now()
               and (h.expires_at is null or h.expires_at > now())
           )
        -- visible event cover
        or exists (
             select 1 from public.events e
             where e.cover_media_id = m.id
               and (
                    e.created_by = (select auth.uid())
                 or (e.status in ('scheduled', 'published') and e.publish_at <= now())
               )
           )
      )
  );
$$;

revoke execute on function public.can_view_media(uuid) from public, anon;
grant execute on function public.can_view_media(uuid) to authenticated, service_role;

-- media_assets ------------------------------------------------------------------
alter policy "Members can view media"
on public.media_assets
using (public.can_view_media(id));

-- storage.objects ---------------------------------------------------------------
-- The uploader branch covers the moment between uploading an object and
-- inserting its media_assets row.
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
         where m.storage_path = objects.name
           and public.can_view_media(m.id)
       )
  )
);

-- memories may only reference shared media ---------------------------------------
alter policy "Members can upload memories"
on public.memories
with check (
      public.is_space_member(space_id)
  and created_by = (select auth.uid())
  and exists (
        select 1
        from public.media_assets ma
        where ma.id = memories.media_asset_id
          and ma.space_id = memories.space_id
          and ma.uploaded_by = (select auth.uid())
          and ma.visibility = 'shared'
      )
);

alter policy "Creators can edit their memories"
on public.memories
using (
      public.is_space_member(space_id)
  and created_by = (select auth.uid())
)
with check (
      public.is_space_member(space_id)
  and created_by = (select auth.uid())
  and exists (
        select 1
        from public.media_assets ma
        where ma.id = memories.media_asset_id
          and ma.space_id = memories.space_id
          and ma.uploaded_by = (select auth.uid())
          and ma.visibility = 'shared'
      )
);
