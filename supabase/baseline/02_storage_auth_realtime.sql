-- Toujours: baseline outside the public schema (M-00), read from production
-- on 2026-12-11. Run after 01_public_schema.sql. Structure only.

set search_path = public, extensions;

-- Storage: the private media bucket and its object policies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('relationship-media', 'relationship-media', false, 52428800, '{image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/mp4,audio/aac,audio/webm,audio/ogg,audio/wav}') on conflict (id) do nothing;

create policy "Members can upload their own media" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'relationship-media'::text) AND is_space_member(path_space_id(name)) AND ((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text)));
create policy "Members can view relationship media" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'relationship-media'::text) AND is_space_member(path_space_id(name)) AND (((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM media_assets m
  WHERE ((m.storage_path = ANY (ARRAY[objects.name, media_original_path(objects.name)])) AND can_view_media(m.id)))))));
create policy "Uploaders can delete their media" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'relationship-media'::text) AND is_space_member(path_space_id(name)) AND ((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text)));
create policy "Uploaders can update their media" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'relationship-media'::text) AND is_space_member(path_space_id(name)) AND ((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text))) with check (((bucket_id = 'relationship-media'::text) AND is_space_member(path_space_id(name)) AND ((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text)));

-- Auth: every new user gets a profile and preferences row.
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Realtime: live moods and bucket list on Together (RLS still applies).
alter publication supabase_realtime add table public.bucket_list_items;
alter publication supabase_realtime add table public.mood_checkins;

-- Permissions, exactly as in production. A new project's default privileges
-- grant more than Toujours allows (M-21 revoked TRUNCATE, REFERENCES and TRIGGER;
-- M-28 limited couple_spaces updates to three columns), so reset, then grant.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT on public.couple_spaces to anon;
grant DELETE, INSERT, MAINTAIN, SELECT on public.couple_spaces to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.affirmation_translations to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.affirmation_translations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.affirmations to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.affirmations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.albums to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.albums to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.bucket_list_items to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.bucket_list_items to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.event_translations to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.event_translations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.events to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.events to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.game_clue_answers to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.game_clue_answers to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.game_clues to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.game_clues to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.game_progress to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.game_progress to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.games to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.games to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.home_update_translations to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.home_update_translations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.home_updates to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.home_updates to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.letter_reads to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.letter_reads to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.letter_translations to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.letter_translations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.letters to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.letters to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.media_assets to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.media_assets to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.member_locations to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.member_locations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.memories to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.memories to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.memory_albums to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.memory_albums to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.memory_translations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.mood_checkins to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.mood_checkins to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.profiles to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.profiles to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.space_memberships to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.space_memberships to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.surprise_item_translations to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.surprise_item_translations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.surprise_items to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.surprise_items to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.surprise_translations to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.surprise_translations to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.surprises to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.surprises to authenticated;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.user_preferences to anon;
grant DELETE, INSERT, MAINTAIN, SELECT, UPDATE on public.user_preferences to authenticated;
grant INSERT, MAINTAIN, SELECT on public.surprise_openings to authenticated;
grant SELECT on public.affirmation_weeks to authenticated;
grant UPDATE (name, together_since, distance_unit) on public.couple_spaces to authenticated;
grant execute on function public.are_space_members(p_user_id uuid) to authenticated;
grant execute on function public.can_view_media(p_media_id uuid) to authenticated;
grant execute on function public.delete_my_account(p_delete_content boolean) to authenticated;
grant execute on function public.get_together_distance() to authenticated;
grant execute on function public.is_media_revealed(p_media_id uuid) to authenticated;
grant execute on function public.is_space_member(p_space_id uuid) to authenticated;
grant execute on function public.is_space_member_for_user(p_space_id uuid, p_user_id uuid) to authenticated;
grant execute on function public.is_space_owner(p_space_id uuid) to authenticated;
grant execute on function public.list_sealed_letters() to authenticated;
grant execute on function public.list_wrapped_presents() to authenticated;
grant execute on function public.media_original_path(p_name text) to authenticated;
grant execute on function public.only_boolean_values(p jsonb) to anon, authenticated;
grant execute on function public.path_space_id(p_name text) to authenticated;
grant execute on function public.save_letter(p_letter_id uuid, p_space_id uuid, p_recipient_id uuid, p_letter_type text, p_category text, p_status text, p_publish_at timestamp with time zone, p_unlock_at timestamp with time zone, p_source_locale text, p_title text, p_body text, p_translation jsonb) to authenticated;
grant execute on function public.set_updated_at() to anon, authenticated;
grant execute on function public.surprise_is_open(p_surprise_id uuid) to authenticated;
grant execute on function public.weekly_affirmation() to authenticated;
