-- M-25: Together (moods, bucket list, distance, realtime).
-- Implements M-13 (distance without raw coordinates), the bucket-list part of
-- M-17 and M-20 (realtime), with the decisions taken on 2026-12-10:
--   - bucket list: only the person who added an experience edits or deletes
--     it; both may mark it done or not done and set the completion date;
--   - locations are chosen by city search (city centre, never a device
--     position); the partner sees the city and the distance, never the
--     coordinates.
-- No table is created, dropped or renamed. All three tables hold 0 rows.

-- 1. Moods --------------------------------------------------------------------

alter table public.mood_checkins
  add constraint mood_checkins_note_length check (note is null or char_length(note) <= 500);

-- 2. Bucket list ----------------------------------------------------------------

alter table public.bucket_list_items
  add constraint bucket_list_items_title_length check (char_length(title) between 1 and 200),
  add constraint bucket_list_items_description_length check (description is null or char_length(description) <= 2000),
  -- Completed exactly when it has a completion time.
  add constraint bucket_list_items_completion check ((status = 'completed') = (completed_at is not null));

-- Both members may still update a row (to complete it), but only its creator
-- may change what the experience is.
create or replace function public.guard_bucket_list_edits()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and (select auth.uid()) <> old.created_by
     and (new.title is distinct from old.title
          or new.description is distinct from old.description
          or new.target_date is distinct from old.target_date) then
    raise exception 'Only the person who added this experience can change it'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_bucket_list_edits() from public, anon, authenticated;

create trigger guard_edits before update on public.bucket_list_items
  for each row execute function public.guard_bucket_list_edits();

drop policy "Members can delete bucket items" on public.bucket_list_items;
create policy "Creators can delete bucket items" on public.bucket_list_items
  for delete to authenticated
  using (created_by = (select auth.uid()) and public.is_space_member(space_id));

-- 3. Locations ------------------------------------------------------------------

alter table public.member_locations
  add column timezone text,
  add constraint member_locations_label_length check (char_length(location_label) between 1 and 160),
  add constraint member_locations_timezone_length check (timezone is null or char_length(timezone) <= 64);

create trigger set_updated_at before update on public.member_locations
  for each row execute function public.set_updated_at();

-- Coordinates stay with their owner. The partner gets the city and the
-- distance through get_together_distance(), and only while both share.
drop policy "Members can view shared locations" on public.member_locations;
create policy "Users can view their own location" on public.member_locations
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.get_together_distance()
returns table (
  partner_shares   boolean,
  partner_label    text,
  partner_timezone text,
  distance_km      integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select l.space_id, l.latitude, l.longitude, l.share_distance
    from public.member_locations l
    where l.user_id = (select auth.uid()) and public.is_space_member(l.space_id)
  ),
  partner as (
    select l.location_label, l.timezone, l.latitude, l.longitude, l.share_distance
    from public.member_locations l
    join public.space_memberships s on s.space_id = l.space_id and s.user_id = (select auth.uid())
    where l.user_id <> (select auth.uid())
  ),
  pair as (
    select p.*, m.latitude as my_lat, m.longitude as my_lng,
           coalesce(m.share_distance, false) and p.share_distance as both_share
    from partner p left join me m on true
  )
  select
    pair.share_distance,
    case when pair.both_share then pair.location_label end,
    case when pair.both_share then pair.timezone end,
    case when pair.both_share then round(6371 * 2 * asin(least(1, sqrt(
        power(sin(radians(pair.latitude - pair.my_lat) / 2), 2)
      + cos(radians(pair.my_lat)) * cos(radians(pair.latitude))
      * power(sin(radians(pair.longitude - pair.my_lng) / 2), 2)))))::integer end
  from pair;
$$;

revoke execute on function public.get_together_distance() from public, anon;
grant  execute on function public.get_together_distance() to authenticated;

-- 4. Realtime -------------------------------------------------------------------
-- postgres_changes applies each subscriber's RLS, so private moods never reach
-- the partner. Locations are not published: the partner cannot read the row.

alter publication supabase_realtime add table public.mood_checkins, public.bucket_list_items;
