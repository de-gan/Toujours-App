-- Fix for 20261208120700_hidden_media_visibility
--
-- Problem (found by post-deploy RLS tests): the media_assets SELECT policy was
-- `can_view_media(id)`, which looks the row up by id. For INSERT ... RETURNING
-- (supabase-js `.insert().select()`), Postgres checks the new row against the
-- SELECT policy before that row is visible to the function's snapshot, so
-- every insert-with-return was rejected, even for the uploader.
--
-- Fix: the policy checks the row's own columns (space, visibility, uploader)
-- directly; only the "has hidden media been revealed?" question needs a lookup,
-- and that lookup is by references *to* the media, which never involves the
-- row being inserted. can_view_media(id) keeps its meaning for the Storage
-- policy (objects always have an existing media_assets row by then).

create or replace function public.is_media_revealed(p_media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    -- revealed surprise cover
    exists (
      select 1 from public.surprises s
      where s.cover_media_id = p_media_id
        and s.status in ('scheduled', 'published')
        and s.publish_at <= now()
        and (s.reveal_at is null or s.reveal_at <= now())
    )
    -- revealed surprise item
    or exists (
      select 1
      from public.surprise_items i
      join public.surprises s on s.id = i.surprise_id
      where i.media_asset_id = p_media_id
        and s.status in ('scheduled', 'published')
        and s.publish_at <= now()
        and (s.reveal_at is null or s.reveal_at <= now())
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
    );
$$;

revoke execute on function public.is_media_revealed(uuid) from public, anon;
grant execute on function public.is_media_revealed(uuid) to authenticated, service_role;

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
        or public.is_media_revealed(m.id)
      )
  );
$$;

alter policy "Members can view media"
on public.media_assets
using (
      public.is_space_member(space_id)
  and (
       visibility = 'shared'
    or uploaded_by = (select auth.uid())
    or public.is_media_revealed(id)
  )
);
