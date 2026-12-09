-- M-06 · Space membership rules (SECURITY_AUDIT S-06)
--
-- Decisions (2026-12-08):
--   * A space has exactly two participants; there is no invitation flow.
--     The space is bootstrapped once with supabase/bootstrap/bootstrap_space.sql.
--   * A user belongs to one space for now. To allow several spaces later,
--     drop the index `space_memberships_one_space_per_user` (the existing
--     non-unique `idx_memberships_user` index is kept for that case).

-- At most two members per space -----------------------------------------------
create or replace function public.enforce_two_member_space()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Serialize concurrent inserts into the same space.
  perform 1 from public.couple_spaces where id = new.space_id for update;

  if (select count(*) from public.space_memberships where space_id = new.space_id) >= 2 then
    raise exception 'A relationship space can only have two members'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_two_member_space() from public, anon, authenticated;

create trigger enforce_two_member_space
before insert on public.space_memberships
for each row
execute function public.enforce_two_member_space();

-- One space per user ------------------------------------------------------------
create unique index space_memberships_one_space_per_user
on public.space_memberships (user_id);
