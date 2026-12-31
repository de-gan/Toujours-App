-- The two of you by the tree · characters (rolled back: nothing persists).
--
--   supabase db query --remote=<ref> -f supabase/tests/tree/02_characters.sql --output-format json --yes
--   → ERROR: CHARACTERS n=… failed=0: {}
do $$
declare
  a  uuid := gen_random_uuid();
  b  uuid := gen_random_uuid();
  o  uuid := gen_random_uuid();
  n  uuid := gen_random_uuid();
  s  uuid; s2 uuid;
  st jsonb; sb jsonb;
  e  text; q text; r text;
  f  text[] := '{}';
  k  int := 0;
  i  int;
  v_msgs bigint;
  good constant text[] := array['woman', 'braids', 'brown', 'caramel', 'trousers', 'long', 'cream', 'denim'];
  look text[];
  choices constant jsonb := '[["woman","man"],["bald","buzz","short","curly","bun","ponytail","long","braids"],["black","brown","auburn","blond","grey"],["fair","olive","caramel","brown","deep"],["trousers","shorts","skirt","dress"],["long","short"],["cream","burgundy","rose","gold","sage","blue","lilac","charcoal"],["denim","navy","sand","olive","burgundy","white"]]';
  call constant text := 'select public.tree_save_character($1[1],$1[2],$1[3],$1[4],$1[5],$1[6],$1[7],$1[8])';
begin
  insert into auth.users (id, email, aud, role)
  select x, 'tree-test-' || x || '@example.invalid', 'authenticated', 'authenticated' from unnest(array[a, b, o, n]) x;
  insert into public.couple_spaces (name, created_by) values ('Tree test', a) returning id into s;
  insert into public.couple_spaces (name, created_by) values ('Tree test 2', o) returning id into s2;
  insert into public.space_memberships (space_id, user_id, role) values (s, a, 'owner'), (s, b, 'partner'), (s2, o, 'owner');

  ---------------------------------------------------------------- who may save
  execute 'set local role anon';
  begin execute call using good; e := 'ok'; exception when others then e := sqlstate; end;
  execute 'reset role';
  k := k + 1; if e <> '42501' then f := f || ('anon:' || e); end if;
  perform set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin execute call using good; e := 'ok'; exception when others then e := sqlerrm; end;
  execute 'reset role';
  k := k + 1; if e <> 'tree:not_member' then f := f || ('nospace:' || e); end if;

  ---------------------------------------------------------------- before the tree is planted, and nobody has chosen
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  k := k + 1; if public.tree_state() -> 'characters' <> '[]'::jsonb then f := f || text 'none'; end if;
  execute call into st using good;
  k := k + 1; if st -> 'characters' <> jsonb_build_array(jsonb_build_object('user_id', a, 'gender', 'woman', 'hair', 'braids', 'hair_colour', 'brown',
                 'skin', 'caramel', 'outfit', 'trousers', 'sleeves', 'long', 'top', 'cream', 'bottom', 'denim'))
                 or st -> 'tree' <> 'null'::jsonb then f := f || ('first:' || st::text); end if;

  ---------------------------------------------------------------- the partner sees it, and has their own
  st := public.tree_plant();
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  k := k + 1; if public.tree_summary() -> 'characters' <> st -> 'characters' then f := f || text 'partner.sees'; end if;
  execute call into sb using array['man', 'bald', 'black', 'fair', 'trousers', 'long', 'burgundy', 'navy'];
  k := k + 1; if jsonb_array_length(sb -> 'characters') <> 2 or not sb -> 'characters' @> (st -> 'characters') then f := f || ('second:' || sb::text); end if;
  k := k + 1; if (sb -> 'tree' ->> 'version')::int <> (st -> 'tree' ->> 'version')::int + 1
                 or (sb -> 'tree') - 'version' <> (st -> 'tree') - 'version' then f := f || text 'tree.changed'; end if;

  ---------------------------------------------------------------- the same look again is no change; another one is
  execute 'reset role';
  select count(*) into v_msgs from realtime.messages m where m.topic = 'tree:' || s;
  execute 'set local role authenticated';
  execute call into st using array['man', 'bald', 'black', 'fair', 'trousers', 'long', 'burgundy', 'navy'];
  k := k + 1; if st <> sb then f := f || text 'same'; end if;
  execute 'reset role';
  k := k + 1; if (select count(*) from realtime.messages m where m.topic = 'tree:' || s) <> v_msgs then f := f || text 'same.announced'; end if;
  execute 'set local role authenticated';
  execute call into st using array['man', 'short', 'black', 'fair', 'shorts', 'short', 'sage', 'sand'];
  execute 'reset role';
  k := k + 1; if (select hair || outfit || sleeves || top || bottom from public.tree_characters where user_id = b) <> 'shortshortsshortsagesand' then f := f || text 'change'; end if;
  k := k + 1; if (select array[gender, hair, hair_colour, skin, outfit, sleeves, top, bottom] from public.tree_characters where user_id = a) <> good then f := f || text 'change.partner'; end if;
  k := k + 1; if (select count(*) from realtime.messages m where m.topic = 'tree:' || s) <> v_msgs + 1 then f := f || text 'change.announced'; end if;
  k := k + 1; if exists (select 1 from realtime.messages m where m.topic = 'tree:' || s
                         and (select count(*) from jsonb_object_keys(m.payload) x where x not in ('kind', 'version', 'id')) > 0) then f := f || text 'announced.contents'; end if;

  ---------------------------------------------------------------- every choice is taken; anything else, or nothing, is refused whole
  execute 'set local role authenticated';
  for i in 1..8 loop
    for q in select jsonb_array_elements_text(choices -> (i - 1)) loop
      look := good; look[i] := q;
      begin execute call using look; e := 'ok'; exception when others then e := sqlerrm; end;
      k := k + 1; if e <> 'ok' then f := f || ('choice.' || i || '.' || q || ':' || e); end if;
    end loop;
    foreach q in array array['nope', '', null] loop
      look := good; look[i] := q;
      begin execute call using look; e := 'ok'; exception when others then e := sqlerrm; end;
      k := k + 1; if e <> 'tree:invalid_character' then f := f || ('refuse.' || i || '.' || coalesce(q, 'null') || ':' || e); end if;
    end loop;
  end loop;
  execute 'reset role';
  k := k + 1; if (select bottom from public.tree_characters where user_id = b) <> 'white' then f := f || text 'refused.kept'; end if;

  ---------------------------------------------------------------- direct access: read your space's, write nothing
  foreach q in array array[
    'update public.tree_characters set hair = ''bald''', 'delete from public.tree_characters',
    format('insert into public.tree_characters (space_id, user_id) values (%L, %L)', s, b)] loop
    execute 'set local role authenticated';
    begin execute q; r := 'ok'; exception when others then r := sqlstate; end;
    execute 'reset role';
    k := k + 1; if r <> '42501' then f := f || ('write:' || r); end if;
  end loop;
  execute 'set local role authenticated';
  select count(*) into i from public.tree_characters;
  execute 'reset role';
  k := k + 1; if i <> 2 then f := f || ('read.member:' || i); end if;
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into i from public.tree_characters;
  st := public.tree_state();
  execute 'reset role';
  k := k + 1; if i <> 0 or st -> 'characters' <> '[]'::jsonb then f := f || text 'read.outsider'; end if;
  execute 'set local role anon';
  begin select count(*) into i from public.tree_characters; e := 'ok'; exception when others then e := sqlstate; end;
  execute 'reset role';
  k := k + 1; if e <> '42501' then f := f || ('read.anon:' || e); end if;
  -- not a member of that space: no character there, even for the database's own code
  begin insert into public.tree_characters values (s, o, 'woman', 'long', 'grey', 'deep', 'dress', 'short', 'blue', 'white'); e := 'ok'; exception when others then e := sqlstate; end;
  k := k + 1; if e <> '23503' then f := f || ('not.member:' || e); end if;

  ---------------------------------------------------------------- leaving takes your character with you, and only yours
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.delete_my_account(false);
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.tree_characters where user_id = a) or not exists (select 1 from public.tree_characters where user_id = b) then f := f || text 'leave.one'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.delete_my_account(false);
  execute 'reset role';
  k := k + 1; if exists (select 1 from public.tree_characters where space_id = s) then f := f || text 'leave.both'; end if;

  raise exception 'CHARACTERS n=% failed=%: %', k, cardinality(f), f;
end;
$$;
