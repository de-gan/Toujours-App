-- M-11 · Function and Storage policy hygiene (SECURITY_AUDIT S-10)
--
-- 1. Safe extraction of the space id from a Storage object name. Casting
--    foldername(name)[1] to uuid directly raises an error for any object whose
--    first segment is not a uuid, which could break listing for everyone.
-- 2. Storage policies on relationship-media are recreated for role
--    `authenticated` only (two previously targeted `public`), using the safe
--    helper and `(select auth.uid())` (advisor: auth_rls_initplan).
--    Rules are otherwise unchanged; the SELECT rule is tightened again in the
--    hidden-media migration.
-- 3. RLS helper functions are no longer executable by anon over /rest/v1/rpc.
--    `authenticated` keeps its explicit grant (verified in pg_proc.proacl), so
--    policy evaluation is unaffected.
-- 4. set_updated_at() gets a fixed search_path (advisor: function_search_path_mutable).

-- 1 ---------------------------------------------------------------------------
create or replace function public.path_space_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return ((storage.foldername(p_name))[1])::uuid;
exception
  when invalid_text_representation then
    return null;
end;
$$;

revoke execute on function public.path_space_id(text) from public, anon;
grant execute on function public.path_space_id(text) to authenticated, service_role;

-- 2 ---------------------------------------------------------------------------
drop policy "Members can view relationship media" on storage.objects;
drop policy "Members can upload their own media" on storage.objects;
drop policy "Uploaders can update their media" on storage.objects;
drop policy "Uploaders can delete their media" on storage.objects;

create policy "Members can view relationship media"
on storage.objects
for select
to authenticated
using (
      bucket_id = 'relationship-media'
  and public.is_space_member(public.path_space_id(name))
);

create policy "Members can upload their own media"
on storage.objects
for insert
to authenticated
with check (
      bucket_id = 'relationship-media'
  and public.is_space_member(public.path_space_id(name))
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy "Uploaders can update their media"
on storage.objects
for update
to authenticated
using (
      bucket_id = 'relationship-media'
  and public.is_space_member(public.path_space_id(name))
  and (storage.foldername(name))[2] = (select auth.uid())::text
)
with check (
      bucket_id = 'relationship-media'
  and public.is_space_member(public.path_space_id(name))
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy "Uploaders can delete their media"
on storage.objects
for delete
to authenticated
using (
      bucket_id = 'relationship-media'
  and public.is_space_member(public.path_space_id(name))
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

-- 3 ---------------------------------------------------------------------------
revoke execute on function public.is_space_member(uuid) from public, anon;
revoke execute on function public.is_space_owner(uuid) from public, anon;
revoke execute on function public.is_space_member_for_user(uuid, uuid) from public, anon;
revoke execute on function public.are_space_members(uuid) from public, anon;
-- Trigger-only function: trigger execution does not need EXECUTE privilege.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 4 ---------------------------------------------------------------------------
alter function public.set_updated_at() set search_path = '';
