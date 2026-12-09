-- M-03 · Self-service profiles and preferences (SECURITY_AUDIT S-03)
--
-- Before: profiles UPDATE and all user_preferences access were gated on
-- is_relationship_owner(), which is not scoped to a space. The partner could
-- not change their own name, language or preferences, and any space owner
-- could read/write every user's preferences.
-- After: each user manages their own rows. Reading partner profiles is
-- unchanged ("Members can view profiles").

-- profiles -------------------------------------------------------------------
drop policy "Owner can manage profiles" on public.profiles;

create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- user_preferences -----------------------------------------------------------
drop policy "Owner can view preferences" on public.user_preferences;
drop policy "Owner can manage preferences" on public.user_preferences;

create policy "Users can view their own preferences"
on public.user_preferences
for select
to authenticated
using (user_id = (select auth.uid()));

-- Rows are normally created by handle_new_user(); this covers a missing row.
create policy "Users can create their own preferences"
on public.user_preferences
for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "Users can update their own preferences"
on public.user_preferences
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- is_relationship_owner() was only used by the policies dropped above and is
-- not scoped to a space; remove it so it cannot be reused by mistake.
drop function public.is_relationship_owner();
