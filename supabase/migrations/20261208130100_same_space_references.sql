-- M-09 · Same-space reference integrity (SECURITY_AUDIT S-09)
--
-- These columns are plain foreign keys on id, so nothing stopped a row from
-- pointing at media (or an event) that belongs to another space:
--   albums.cover_media_id, events.cover_media_id, surprises.cover_media_id,
--   surprises.event_id, home_updates.media_asset_id, surprise_items.media_asset_id
--
-- The check runs SECURITY DEFINER so it tests the real data (not what the
-- current user's RLS lets them see) and only when a reference is set or changed.
-- Each table gets its own small function: PL/pgSQL resolves every NEW.<column>
-- in an expression when it is prepared, so one shared CASE would fail on tables
-- that lack one of the columns.

create or replace function public.assert_media_in_space(p_media_id uuid, p_space_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_media_id is not null
     and not exists (select 1 from public.media_assets where id = p_media_id and space_id = p_space_id) then
    raise exception 'Media % does not belong to this space', p_media_id
      using errcode = 'foreign_key_violation';
  end if;
end;
$$;

revoke execute on function public.assert_media_in_space(uuid, uuid) from public, anon, authenticated;

-- albums / events: cover_media_id -------------------------------------------------
create or replace function public.check_cover_media_space()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.cover_media_id is distinct from old.cover_media_id then
    perform public.assert_media_in_space(new.cover_media_id, new.space_id);
  end if;
  return new;
end;
$$;

revoke execute on function public.check_cover_media_space() from public, anon, authenticated;

create trigger check_same_space before insert or update on public.albums
  for each row execute function public.check_cover_media_space();

create trigger check_same_space before insert or update on public.events
  for each row execute function public.check_cover_media_space();

-- surprises: cover_media_id + event_id -------------------------------------------
create or replace function public.check_surprise_references()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.cover_media_id is distinct from old.cover_media_id then
    perform public.assert_media_in_space(new.cover_media_id, new.space_id);
  end if;

  if new.event_id is not null
     and (tg_op = 'INSERT' or new.event_id is distinct from old.event_id)
     and not exists (select 1 from public.events where id = new.event_id and space_id = new.space_id) then
    raise exception 'Event % does not belong to this space', new.event_id
      using errcode = 'foreign_key_violation';
  end if;

  return new;
end;
$$;

revoke execute on function public.check_surprise_references() from public, anon, authenticated;

create trigger check_same_space before insert or update on public.surprises
  for each row execute function public.check_surprise_references();

-- home_updates: media_asset_id ----------------------------------------------------
create or replace function public.check_home_update_media_space()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.media_asset_id is distinct from old.media_asset_id then
    perform public.assert_media_in_space(new.media_asset_id, new.space_id);
  end if;
  return new;
end;
$$;

revoke execute on function public.check_home_update_media_space() from public, anon, authenticated;

create trigger check_same_space before insert or update on public.home_updates
  for each row execute function public.check_home_update_media_space();

-- surprise_items: media_asset_id (space comes from the parent surprise) -----------
create or replace function public.check_surprise_item_media_space()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.media_asset_id is not null
     and (tg_op = 'INSERT'
          or new.media_asset_id is distinct from old.media_asset_id
          or new.surprise_id is distinct from old.surprise_id) then
    perform public.assert_media_in_space(
      new.media_asset_id,
      (select space_id from public.surprises where id = new.surprise_id)
    );
  end if;
  return new;
end;
$$;

revoke execute on function public.check_surprise_item_media_space() from public, anon, authenticated;

create trigger check_same_space before insert or update on public.surprise_items
  for each row execute function public.check_surprise_item_media_space();
