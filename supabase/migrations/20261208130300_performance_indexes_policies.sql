-- M-12 · Indexes and RLS performance
--
-- 1. Indexes for foreign keys used in joins, cascades and the media-visibility
--    lookups (is_media_revealed checks covers / items / home updates / events
--    by media id), plus the Home "latest memories" query.
-- 2. Drop idx_game_clues_order: it duplicates the UNIQUE (game_id, clue_number) index.
-- 3. auth_rls_initplan: wrap auth.uid() in (select ...) so it is evaluated once
--    per query instead of once per row.
-- 4. multiple_permissive_policies: each owner "FOR ALL" policy is split into
--    INSERT / UPDATE / DELETE with identical conditions. The table's existing
--    SELECT policy already includes an owner branch, so what anyone can see or
--    change is unchanged; Postgres just evaluates one SELECT policy per row.
--    (game_clue_answers keeps its FOR ALL policy: it has no other SELECT policy.)

-- 1 · Indexes ----------------------------------------------------------------------
create index idx_letters_space          on public.letters (space_id);
create index idx_memory_albums_memory   on public.memory_albums (memory_id);
create index idx_memories_media         on public.memories (media_asset_id);
create index idx_memories_space_created on public.memories (space_id, created_at desc);
create index idx_media_uploader         on public.media_assets (uploaded_by);
create index idx_games_surprise         on public.games (surprise_id);
create index idx_game_progress_user     on public.game_progress (user_id);
create index idx_letter_reads_user      on public.letter_reads (user_id);
create index idx_moods_user             on public.mood_checkins (user_id, created_at desc);
create index idx_surprises_event        on public.surprises (event_id)         where event_id is not null;
create index idx_albums_cover           on public.albums (cover_media_id)      where cover_media_id is not null;
create index idx_events_cover           on public.events (cover_media_id)      where cover_media_id is not null;
create index idx_surprises_cover        on public.surprises (cover_media_id)   where cover_media_id is not null;
create index idx_home_updates_media     on public.home_updates (media_asset_id) where media_asset_id is not null;
create index idx_surprise_items_media   on public.surprise_items (media_asset_id) where media_asset_id is not null;

-- 2 · Duplicate index ----------------------------------------------------------------
drop index public.idx_game_clues_order;

-- 3 · auth.uid() evaluated once per query --------------------------------------------
alter policy "Creators or owners can delete albums" on public.albums
  using (public.is_space_member(space_id)
         and (created_by = (select auth.uid()) or public.is_space_owner(space_id)));

alter policy "Uploaders can delete media metadata" on public.media_assets
  using (public.is_space_member(space_id) and uploaded_by = (select auth.uid()));

alter policy "Uploaders can update media metadata" on public.media_assets
  using (public.is_space_member(space_id) and uploaded_by = (select auth.uid()))
  with check (public.is_space_member(space_id) and uploaded_by = (select auth.uid()));

alter policy "Creators can delete their memories" on public.memories
  using (public.is_space_member(space_id) and created_by = (select auth.uid()));

-- 4 · Split owner FOR ALL policies -----------------------------------------------------

-- surprises
drop policy "Owner can manage surprises" on public.surprises;
create policy "Owner can create surprises" on public.surprises for insert to authenticated
  with check (public.is_space_owner(space_id) and created_by = (select auth.uid()));
create policy "Owner can update surprises" on public.surprises for update to authenticated
  using (public.is_space_owner(space_id))
  with check (public.is_space_owner(space_id) and created_by = (select auth.uid()));
create policy "Owner can delete surprises" on public.surprises for delete to authenticated
  using (public.is_space_owner(space_id));

-- surprise_translations
drop policy "Owner can manage surprise translations" on public.surprise_translations;
create policy "Owner can create surprise translations" on public.surprise_translations for insert to authenticated
  with check (exists (select 1 from public.surprises s
                      where s.id = surprise_translations.surprise_id and public.is_space_owner(s.space_id)));
create policy "Owner can update surprise translations" on public.surprise_translations for update to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = surprise_translations.surprise_id and public.is_space_owner(s.space_id)))
  with check (exists (select 1 from public.surprises s
                      where s.id = surprise_translations.surprise_id and public.is_space_owner(s.space_id)));
create policy "Owner can delete surprise translations" on public.surprise_translations for delete to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = surprise_translations.surprise_id and public.is_space_owner(s.space_id)));

-- surprise_items
drop policy "Owner can manage surprise items" on public.surprise_items;
create policy "Owner can create surprise items" on public.surprise_items for insert to authenticated
  with check (exists (select 1 from public.surprises s
                      where s.id = surprise_items.surprise_id and public.is_space_owner(s.space_id)));
create policy "Owner can update surprise items" on public.surprise_items for update to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = surprise_items.surprise_id and public.is_space_owner(s.space_id)))
  with check (exists (select 1 from public.surprises s
                      where s.id = surprise_items.surprise_id and public.is_space_owner(s.space_id)));
create policy "Owner can delete surprise items" on public.surprise_items for delete to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = surprise_items.surprise_id and public.is_space_owner(s.space_id)));

-- surprise_item_translations
drop policy "Owner can manage surprise item translations" on public.surprise_item_translations;
create policy "Owner can create surprise item translations" on public.surprise_item_translations for insert to authenticated
  with check (exists (select 1 from public.surprise_items i join public.surprises s on s.id = i.surprise_id
                      where i.id = surprise_item_translations.surprise_item_id and public.is_space_owner(s.space_id)));
create policy "Owner can update surprise item translations" on public.surprise_item_translations for update to authenticated
  using (exists (select 1 from public.surprise_items i join public.surprises s on s.id = i.surprise_id
                 where i.id = surprise_item_translations.surprise_item_id and public.is_space_owner(s.space_id)))
  with check (exists (select 1 from public.surprise_items i join public.surprises s on s.id = i.surprise_id
                      where i.id = surprise_item_translations.surprise_item_id and public.is_space_owner(s.space_id)));
create policy "Owner can delete surprise item translations" on public.surprise_item_translations for delete to authenticated
  using (exists (select 1 from public.surprise_items i join public.surprises s on s.id = i.surprise_id
                 where i.id = surprise_item_translations.surprise_item_id and public.is_space_owner(s.space_id)));

-- games
drop policy "Owner can manage games" on public.games;
create policy "Owner can create games" on public.games for insert to authenticated
  with check (exists (select 1 from public.surprises s
                      where s.id = games.surprise_id and public.is_space_owner(s.space_id)));
create policy "Owner can update games" on public.games for update to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = games.surprise_id and public.is_space_owner(s.space_id)))
  with check (exists (select 1 from public.surprises s
                      where s.id = games.surprise_id and public.is_space_owner(s.space_id)));
create policy "Owner can delete games" on public.games for delete to authenticated
  using (exists (select 1 from public.surprises s
                 where s.id = games.surprise_id and public.is_space_owner(s.space_id)));

-- game_clues
drop policy "Owner can manage clues" on public.game_clues;
create policy "Owner can create clues" on public.game_clues for insert to authenticated
  with check (exists (select 1 from public.games g join public.surprises s on s.id = g.surprise_id
                      where g.id = game_clues.game_id and public.is_space_owner(s.space_id)));
create policy "Owner can update clues" on public.game_clues for update to authenticated
  using (exists (select 1 from public.games g join public.surprises s on s.id = g.surprise_id
                 where g.id = game_clues.game_id and public.is_space_owner(s.space_id)))
  with check (exists (select 1 from public.games g join public.surprises s on s.id = g.surprise_id
                      where g.id = game_clues.game_id and public.is_space_owner(s.space_id)));
create policy "Owner can delete clues" on public.game_clues for delete to authenticated
  using (exists (select 1 from public.games g join public.surprises s on s.id = g.surprise_id
                 where g.id = game_clues.game_id and public.is_space_owner(s.space_id)));

-- home_updates
drop policy "Owner can manage home updates" on public.home_updates;
create policy "Owner can create home updates" on public.home_updates for insert to authenticated
  with check (public.is_space_owner(space_id) and created_by = (select auth.uid()));
create policy "Owner can update home updates" on public.home_updates for update to authenticated
  using (public.is_space_owner(space_id))
  with check (public.is_space_owner(space_id) and created_by = (select auth.uid()));
create policy "Owner can delete home updates" on public.home_updates for delete to authenticated
  using (public.is_space_owner(space_id));

-- home_update_translations
drop policy "Owner can manage home update translations" on public.home_update_translations;
create policy "Owner can create home update translations" on public.home_update_translations for insert to authenticated
  with check (exists (select 1 from public.home_updates h
                      where h.id = home_update_translations.home_update_id and public.is_space_owner(h.space_id)));
create policy "Owner can update home update translations" on public.home_update_translations for update to authenticated
  using (exists (select 1 from public.home_updates h
                 where h.id = home_update_translations.home_update_id and public.is_space_owner(h.space_id)))
  with check (exists (select 1 from public.home_updates h
                      where h.id = home_update_translations.home_update_id and public.is_space_owner(h.space_id)));
create policy "Owner can delete home update translations" on public.home_update_translations for delete to authenticated
  using (exists (select 1 from public.home_updates h
                 where h.id = home_update_translations.home_update_id and public.is_space_owner(h.space_id)));
