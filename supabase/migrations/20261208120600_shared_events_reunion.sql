-- M-16 (option B) · Shared events and the 'reunion' event type
--
-- Decisions (2026-12-08):
--   * Both partners can create and edit events (previously owner-only).
--   * The reunion countdown is the next event with event_type = 'reunion':
--       select * from events
--       where event_type = 'reunion' and start_at > now()
--       order by start_at limit 1;
--     (served by idx_events_upcoming (space_id, start_at)).
--
-- Visibility: an event is visible to its creator always, and to the other
-- member once status is 'scheduled'/'published' and publish_at has passed.
-- So either partner can prepare a draft event as a surprise.
-- Editing: any member can edit an event they can see.
-- Deleting: the creator, or the space owner (same rule as albums).
-- space_id and created_by become immutable, otherwise a member could take over
-- an event's authorship (and with it, the right to delete it).

-- Event type --------------------------------------------------------------------
alter table public.events drop constraint events_event_type_check;
alter table public.events
  add constraint events_event_type_check
  check (event_type in ('christmas', 'birthday', 'anniversary', 'holiday', 'milestone', 'reunion', 'custom'));

-- Immutable ownership columns (reusable; see PROPOSED_MIGRATIONS M-08) ----------
create or replace function public.lock_ownership_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  col text;
begin
  foreach col in array tg_argv loop
    if (to_jsonb(new) ->> col) is distinct from (to_jsonb(old) ->> col) then
      raise exception 'Column "%" cannot be changed', col
        using errcode = 'check_violation';
    end if;
  end loop;
  return new;
end;
$$;

revoke execute on function public.lock_ownership_columns() from public, anon, authenticated;

create trigger lock_ownership
before update on public.events
for each row
execute function public.lock_ownership_columns('space_id', 'created_by');

-- events policies ---------------------------------------------------------------
drop policy "Owner can manage events" on public.events;
drop policy "Members can view published events" on public.events;

create policy "Members can view visible events"
on public.events
for select
to authenticated
using (
      public.is_space_member(space_id)
  and (
       created_by = (select auth.uid())
    or (status in ('scheduled', 'published') and publish_at <= now())
  )
);

create policy "Members can create events"
on public.events
for insert
to authenticated
with check (
      public.is_space_member(space_id)
  and created_by = (select auth.uid())
);

create policy "Members can update visible events"
on public.events
for update
to authenticated
using (
      public.is_space_member(space_id)
  and (
       created_by = (select auth.uid())
    or (status in ('scheduled', 'published') and publish_at <= now())
  )
)
with check (public.is_space_member(space_id));

create policy "Creators or owner can delete events"
on public.events
for delete
to authenticated
using (
      public.is_space_member(space_id)
  and (created_by = (select auth.uid()) or public.is_space_owner(space_id))
);

-- event_translations policies ---------------------------------------------------
-- A member can read and write translations of any event they can see.
drop policy "Owner can manage event translations" on public.event_translations;
drop policy "Members can view event translations" on public.event_translations;

create policy "Members can view translations of visible events"
on public.event_translations
for select
to authenticated
using (
  exists (
    select 1
    from public.events e
    where e.id = event_translations.event_id
      and public.is_space_member(e.space_id)
      and (
           e.created_by = (select auth.uid())
        or (e.status in ('scheduled', 'published') and e.publish_at <= now())
      )
  )
);

create policy "Members can add translations to visible events"
on public.event_translations
for insert
to authenticated
with check (
  exists (
    select 1
    from public.events e
    where e.id = event_translations.event_id
      and public.is_space_member(e.space_id)
      and (
           e.created_by = (select auth.uid())
        or (e.status in ('scheduled', 'published') and e.publish_at <= now())
      )
  )
);

create policy "Members can update translations of visible events"
on public.event_translations
for update
to authenticated
using (
  exists (
    select 1
    from public.events e
    where e.id = event_translations.event_id
      and public.is_space_member(e.space_id)
      and (
           e.created_by = (select auth.uid())
        or (e.status in ('scheduled', 'published') and e.publish_at <= now())
      )
  )
)
with check (
  exists (
    select 1
    from public.events e
    where e.id = event_translations.event_id
      and public.is_space_member(e.space_id)
      and (
           e.created_by = (select auth.uid())
        or (e.status in ('scheduled', 'published') and e.publish_at <= now())
      )
  )
);

create policy "Members can delete translations of visible events"
on public.event_translations
for delete
to authenticated
using (
  exists (
    select 1
    from public.events e
    where e.id = event_translations.event_id
      and public.is_space_member(e.space_id)
      and (
           e.created_by = (select auth.uid())
        or (e.status in ('scheduled', 'published') and e.publish_at <= now())
      )
  )
);
