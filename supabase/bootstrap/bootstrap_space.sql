-- One-time bootstrap of the Toujours relationship space (production).
--
-- NOT a migration: it contains production user ids and must run exactly once,
-- after the migrations in supabase/migrations/ have been applied.
-- Run it in the Supabase SQL editor (runs as postgres, so RLS does not block
-- creating the space), or with:
--   supabase db query --remote=trndmtzrrvohnolvzoos -f supabase/bootstrap/bootstrap_space.sql
--
-- Owner = the designated space owner (CLAUDE.md §4: owner-controlled features
-- such as Surprises and home updates). Partner = the other participant.

do $$
declare
  v_owner   uuid := 'b4204271-691a-45f6-9630-f3ab885d59b8';  -- account created 2026-12-05
  v_partner uuid := '2ddd432b-3536-4316-8560-ef649e13fcac';  -- account created 2026-12-08
  v_space   uuid;
begin
  if exists (select 1 from public.space_memberships where user_id in (v_owner, v_partner)) then
    raise exception 'One of these users already belongs to a space; bootstrap already ran?';
  end if;

  insert into public.couple_spaces (name, created_by)
  values ('Our Space', v_owner)
  returning id into v_space;

  insert into public.space_memberships (space_id, user_id, role)
  values (v_space, v_owner, 'owner'),
         (v_space, v_partner, 'partner');

  raise notice 'Created space % with owner % and partner %', v_space, v_owner, v_partner;
end;
$$;
