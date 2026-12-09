-- M-08 · Immutable ownership columns (SECURITY_AUDIT S-08)
--
-- Reuses public.lock_ownership_columns() (created in
-- 20261208120600_shared_events_reunion, already applied to events).
--
-- Why: some UPDATE policies only require space membership (albums, bucket list),
-- so a member could rewrite created_by and gain the creator's rights (e.g. the
-- albums DELETE rule trusts created_by). Locking space_id everywhere also stops a
-- row from being moved between spaces. media_assets.storage_path is locked
-- because it must keep matching the Storage object it describes.

create trigger lock_ownership before update on public.albums
  for each row execute function public.lock_ownership_columns('space_id', 'created_by');

create trigger lock_ownership before update on public.bucket_list_items
  for each row execute function public.lock_ownership_columns('space_id', 'created_by');

create trigger lock_ownership before update on public.memories
  for each row execute function public.lock_ownership_columns('space_id', 'created_by');

create trigger lock_ownership before update on public.media_assets
  for each row execute function public.lock_ownership_columns('space_id', 'uploaded_by', 'storage_path');

create trigger lock_ownership before update on public.letters
  for each row execute function public.lock_ownership_columns('space_id', 'author_id');

create trigger lock_ownership before update on public.affirmations
  for each row execute function public.lock_ownership_columns('space_id', 'created_by');

create trigger lock_ownership before update on public.mood_checkins
  for each row execute function public.lock_ownership_columns('space_id', 'user_id');

create trigger lock_ownership before update on public.member_locations
  for each row execute function public.lock_ownership_columns('space_id', 'user_id');

create trigger lock_ownership before update on public.surprises
  for each row execute function public.lock_ownership_columns('space_id', 'created_by');

create trigger lock_ownership before update on public.home_updates
  for each row execute function public.lock_ownership_columns('space_id', 'created_by');
