-- Phase 2.5: the Home dashboard.
--
-- 1. Dates that come back every year (birthdays, anniversaries, Christmas):
--    events.repeats_yearly. Home shows their next occurrence, worked out
--    from the stored day and time where the date happens.
-- 2. The main countdown, shown first on Home: events.is_main, at most one per
--    space, only on countdowns. set_main_countdown() pins or unpins it in one
--    step, as the caller: it is security invoker, so the existing events
--    policies decide (both members may change any date they can both see).
--
-- Existing birthdays, anniversaries and Christmas dates are marked yearly,
-- as new ones of those kinds will be by default.

alter table public.events
  add column repeats_yearly boolean not null default false,
  add column is_main boolean not null default false;

alter table public.events
  add constraint events_main_is_countdown check (not is_main or show_countdown);

create unique index events_one_main_per_space on public.events (space_id) where is_main;

update public.events
set repeats_yearly = true
where event_type in ('birthday', 'anniversary', 'christmas');

create function public.set_main_countdown(p_event uuid, p_main boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_space uuid;
begin
  select space_id into v_space
  from public.events
  where id = p_event and show_countdown;
  if v_space is null then
    raise exception 'countdown not found' using errcode = 'P0002';
  end if;

  if p_main then
    update public.events set is_main = false
    where space_id = v_space and is_main and id <> p_event;
  end if;

  update public.events set is_main = p_main where id = p_event;
  if not found then
    raise exception 'countdown not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.set_main_countdown(uuid, boolean) from public, anon;
grant execute on function public.set_main_countdown(uuid, boolean) to authenticated;
