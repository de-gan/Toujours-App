-- M-07 · Media validation (SECURITY_AUDIT S-07)
--
-- 1. storage_path must be the Storage object name, exactly
--    "{space_id}/{uploaded_by}/{filename}" (no "relationship-media/" prefix).
--    The hidden-media policy joins storage.objects.name = media_assets.storage_path.
-- 2. 'audio' becomes a valid media_type (surprise_items.item_type allows it).
-- 3. mime_type must be image/*, video/* or audio/* and agree with media_type.
-- 4. The bucket only accepts the listed MIME types (previously any type).
--    file_size_limit (50 MiB) is unchanged.

alter table public.media_assets
  add constraint media_assets_storage_path_format
  check (storage_path like space_id::text || '/' || uploaded_by::text || '/_%');

alter table public.media_assets drop constraint media_assets_media_type_check;
alter table public.media_assets
  add constraint media_assets_media_type_check
  check (media_type in ('photo', 'video', 'drawing', 'audio'));

alter table public.media_assets
  add constraint media_assets_mime_type_matches_media_type
  check (
       (media_type in ('photo', 'drawing') and mime_type ~ '^image/[a-z0-9.+-]+$')
    or (media_type = 'video'               and mime_type ~ '^video/[a-z0-9.+-]+$')
    or (media_type = 'audio'               and mime_type ~ '^audio/[a-z0-9.+-]+$')
  );

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
  'video/mp4', 'video/quicktime', 'video/webm',
  'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/wav'
]
where id = 'relationship-media';
