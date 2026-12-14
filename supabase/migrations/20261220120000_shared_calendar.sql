-- The shared calendar on Home (replaces "Coming up").
--
-- The calendar reuses public.events: each row already belongs to one space,
-- records who created it (created_by, locked by lock_ownership), and its
-- policies let both members create, change and delete shared events while
-- nobody outside the space sees them. Countdowns are events too and show on
-- the calendar. This migration only adds what the calendar's form needs:
--
-- 1. events.location: optional, where it happens ("Café de Flore").
-- 2. Three categories: date_night, travel and special (a special occasion).
--    "General" is the existing 'custom'; existing values are kept.
--
-- Additive: no existing row or policy changes. The table's existing grants
-- cover the new column (no column-level grants on events).

alter table public.events
  add column location text;

alter table public.events
  add constraint events_location_length
  check (location is null or char_length(btrim(location)) between 1 and 200);

alter table public.events drop constraint events_event_type_check;
alter table public.events
  add constraint events_event_type_check check (
    event_type = any (array[
      'christmas', 'birthday', 'anniversary', 'holiday', 'milestone', 'reunion', 'custom',
      'date_night', 'travel', 'special'
    ]::text[])
  );
