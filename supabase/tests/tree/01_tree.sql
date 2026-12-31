-- The growing tree · foundation tests (rolled back: nothing persists).
--
--   supabase db query --remote=<ref> -f supabase/tests/tree/01_tree.sql --output-format json --yes
--   → ERROR: TREE n=… failed=0: {}
--
-- now() stands still inside a transaction, so "the next day" is made by
-- moving everything the tree remembers one day back.
do $$
declare
  a  uuid := gen_random_uuid();
  b  uuid := gen_random_uuid();
  o  uuid := gen_random_uuid();
  n  uuid := gen_random_uuid();
  s  uuid; s2 uuid;
  st jsonb; sb jsonb;
  e  text;
  f  text[] := '{}';
  k  int := 0;
  i  int;
  fn text;
  tb text;
  z  text;
  v_msgs bigint;
begin
  insert into auth.users (id, email, aud, role)
  select x, 'tree-test-' || x || '@example.invalid', 'authenticated', 'authenticated' from unnest(array[a, b, o, n]) x;
  insert into public.couple_spaces (name, created_by) values ('Tree test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('Tree test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');

  ---------------------------------------------------------------- who may call what
  foreach fn in array array['tree_state', 'tree_summary', 'tree_plant', 'tree_water'] loop
    execute 'set local role anon';
    begin execute format('select public.%I()', fn); e := 'ok'; exception when others then e := sqlstate; end;
    execute 'reset role';
    k := k + 1; if e <> '42501' then f := f || ('anon.' || fn || ':' || e); end if;
    perform set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin execute format('select public.%I()', fn); e := 'ok'; exception when others then e := sqlerrm; end;
    execute 'reset role';
    k := k + 1; if e <> 'tree:not_member' then f := f || ('nospace.' || fn || ':' || e); end if;
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  foreach fn in array array['tree_today', 'tree_cycles', 'tree_clock', 'tree_snapshot'] loop
    begin execute format('select public.%I(%L)', fn, s); e := 'ok'; exception when others then e := sqlstate; end;
    k := k + 1; if e <> '42501' then f := f || ('helper.' || fn || ':' || e); end if;
  end loop;
  begin perform public.tree_announce(s, 'x'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '42501' then f := f || ('helper.announce:' || e); end if;

  ---------------------------------------------------------------- before planting
  st := public.tree_state();
  k := k + 1; if st -> 'tree' <> 'null'::jsonb then f := f || text 'unplanted'; end if;
  begin perform public.tree_water(); e := 'ok'; exception when others then e := sqlerrm; end;
  k := k + 1; if e <> 'tree:not_planted' then f := f || ('water.unplanted:' || e); end if;

  ---------------------------------------------------------------- planting, once
  st := public.tree_plant();
  k := k + 1; if (st -> 'tree' ->> 'cycles')::int <> 0 or (st -> 'tree' ->> 'dewdrops')::int <> 0
                 or st -> 'tree' ->> 'stage' <> 'sapling' or st -> 'tree' -> 'watered_today' <> 'null'::jsonb
                 or st -> 'tree' ->> 'planted_by' <> a::text then f := f || ('planted:' || st::text); end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  sb := public.tree_plant();
  k := k + 1; if sb -> 'tree' <> st -> 'tree' then f := f || text 'planted.twice'; end if;

  ---------------------------------------------------------------- one watering, one Dewdrop
  sb := public.tree_water();
  k := k + 1; if not (sb ->> 'granted')::boolean or (sb -> 'tree' ->> 'dewdrops')::int <> 1
                 or (sb -> 'tree' ->> 'cycles')::int <> 0 or sb -> 'tree' -> 'watered_today' ->> 'by' <> b::text then f := f || ('water:' || sb::text); end if;
  for i in 1..3 loop
    st := public.tree_water();
    k := k + 1; if (st ->> 'granted')::boolean or st -> 'tree' <> sb -> 'tree' then f := f || ('water.repeat' || i); end if;
  end loop;
  execute 'reset role';
  select count(*) into v_msgs from realtime.messages m where m.topic = 'tree:' || s;
  k := k + 1; if v_msgs <> 2 then f := f || ('announced:' || v_msgs); end if;
  k := k + 1; if exists (select 1 from realtime.messages m where m.topic = 'tree:' || s
                         and (select count(*) from jsonb_object_keys(m.payload) x where x not in ('kind', 'version', 'id')) > 0) then f := f || text 'announced.contents'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.tree_water();
  k := k + 1; if (st ->> 'granted')::boolean or st -> 'tree' <> sb -> 'tree' then f := f || text 'water.partner'; end if;
  k := k + 1; if public.tree_state() -> 'tree' <> sb -> 'tree' then f := f || text 'partner.sees'; end if;
  k := k + 1; if public.tree_summary() -> 'tree' <> sb -> 'tree' then f := f || text 'summary'; end if;
  execute 'reset role';

  ---------------------------------------------------------------- overnight
  update public.tree_waterings set day = day - 1 where space_id = s;
  update public.tree_ledger set claim_key = 'watering:' || (public.space_today(s) - 1) where space_id = s;
  update public.trees set clock_day = clock_day - 1, planted_day = planted_day - 1 where space_id = s;
  execute 'set local role authenticated';
  -- Home's read alone already shows it; reading again and again grows nothing.
  st := public.tree_summary();
  k := k + 1; if (st -> 'tree' ->> 'cycles')::int <> 1 or st -> 'tree' -> 'watered_today' <> 'null'::jsonb
                 or (st -> 'tree' ->> 'dewdrops')::int <> 1 then f := f || ('overnight:' || st::text); end if;
  for i in 1..5 loop st := public.tree_state(); end loop;
  k := k + 1; if (st -> 'tree' ->> 'cycles')::int <> 1 then f := f || text 'overnight.once'; end if;
  st := public.tree_water();
  k := k + 1; if not (st ->> 'granted')::boolean or (st -> 'tree' ->> 'dewdrops')::int <> 2
                 or (st -> 'tree' ->> 'cycles')::int <> 1 or (st -> 'tree' ->> 'days_watered')::int <> 2 then f := f || ('nextday:' || st::text); end if;
  execute 'reset role';

  ---------------------------------------------------------------- the shared time zone changes
  -- Watered on a day that a zone further west hasn't reached: nothing goes back, nothing is paid twice.
  foreach z in array array['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/New_York', 'Pacific/Pago_Pago'] loop
    update public.couple_spaces set day_timezone = z where id = s;
    execute 'set local role authenticated';
    sb := public.tree_state();
    k := k + 1; if (sb -> 'tree' ->> 'cycles')::int < (st -> 'tree' ->> 'cycles')::int
                   or (sb -> 'tree' ->> 'dewdrops')::int < (st -> 'tree' ->> 'dewdrops')::int then f := f || ('zone.back:' || z); end if;
    st := public.tree_water();
    execute 'reset role';
  end loop;
  -- Kiritimati is a day ahead of New York for at most one extra day, ever.
  k := k + 1; if (st -> 'tree' ->> 'dewdrops')::int > 3 then f := f || ('zone.farm:' || (st -> 'tree' ->> 'dewdrops')); end if;
  update public.couple_spaces set day_timezone = 'America/New_York' where id = s;

  ---------------------------------------------------------------- a long time away: watered days only
  delete from public.tree_ledger where space_id = s;
  delete from public.tree_waterings where space_id = s;
  update public.trees set clock_day = public.space_today(s) - 400, planted_day = public.space_today(s) - 900, dewdrops = 0 where space_id = s;
  insert into public.tree_waterings (space_id, day, watered_by)
  select s, public.space_today(s) - 900 + g * 2, a from generate_series(0, 199) g;
  execute 'set local role authenticated';
  st := public.tree_state();
  execute 'reset role';
  k := k + 1; if (st -> 'tree' ->> 'cycles')::int <> 200 or st -> 'tree' ->> 'stage' <> 'flourishing' then f := f || ('away:' || (st -> 'tree')::text); end if;

  ---------------------------------------------------------------- books balance; the constraints hold
  execute 'set local role authenticated';
  perform public.tree_water();
  execute 'reset role';
  k := k + 1; if (select dewdrops from public.trees where space_id = s) <> (select sum(amount) from public.tree_ledger where space_id = s) then f := f || text 'ledger'; end if;
  begin insert into public.tree_ledger (space_id, amount, reason, claim_key) values (s, 1, 'watering', 'watering:' || public.space_today(s)); e := 'ok';
  exception when unique_violation then e := 'unique'; end;
  k := k + 1; if e <> 'unique' then f := f || text 'ledger.claim'; end if;

  ---------------------------------------------------------------- the clock
  st := public.tree_clock(s);
  k := k + 1; if (st ->> 'next_day_at')::timestamptz <= now() or (st ->> 'next_phase_at')::timestamptz <= now()
                 or (st ->> 'next_day_at')::timestamptz > now() + interval '26 hours' then f := f || ('clock:' || st::text); end if;

  ---------------------------------------------------------------- direct access: read your own, write nothing
  foreach tb in array array['trees', 'tree_waterings', 'tree_ledger'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    execute format('select count(*) from public.%I where space_id = %L', tb, s) into i;
    k := k + 1; if i = 0 then f := f || ('read.member.' || tb); end if;
    foreach e in array array[
      format('update public.%I set space_id = space_id', tb), format('delete from public.%I', tb),
      format('insert into public.%I (space_id) values (%L)', tb, s)] loop
      declare r text; begin
        begin execute e; r := 'ok'; exception when others then r := sqlstate; end;
        k := k + 1; if r <> '42501' then f := f || ('write.' || tb || ':' || r); end if;
      end;
    end loop;
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    execute format('select count(*) from public.%I', tb) into i;
    execute 'reset role';
    k := k + 1; if i <> 0 then f := f || ('read.outsider.' || tb); end if;
  end loop;
  foreach tb in array array['tree_settings', 'tree_stages'] loop
    execute 'set local role authenticated';
    begin execute format('delete from public.%I', tb); e := 'ok'; exception when others then e := sqlstate; end;
    execute 'reset role';
    k := k + 1; if e <> '42501' then f := f || ('write.' || tb); end if;
  end loop;
  execute 'set local role authenticated';
  st := public.tree_state();
  execute 'reset role';
  k := k + 1; if st -> 'tree' <> 'null'::jsonb then f := f || text 'outsider.state'; end if;

  ---------------------------------------------------------------- live topics
  k := k + 1; if public.realtime_topic_space('tree:' || s) is distinct from s then f := f || text 'topic'; end if;
  k := k + 1; if public.realtime_topic_space('world:' || s) is distinct from s or public.realtime_topic_space('coloring:' || s) is distinct from s
                 or public.realtime_topic_space('jar:' || s) is distinct from s or public.realtime_topic_space('nope:' || s) is not null then f := f || text 'topic.others'; end if;

  ---------------------------------------------------------------- one leaves: the tree stays; both leave: it goes
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.delete_my_account(true);
  execute 'reset role';
  k := k + 1; if (select count(*) from public.tree_waterings where space_id = s) < 200 then f := f || text 'leave.one'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.delete_my_account(true);
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.trees where space_id = s) or exists (select 1 from public.tree_ledger where space_id = s) then f := f || text 'leave.both'; end if;

  raise exception 'TREE n=% failed=%: %', k, cardinality(f), f;
end;
$$;
