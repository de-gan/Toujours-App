-- Presents as interactive experiences (Surprises, Christmas).
--
-- A present now holds one experience of one type, instead of a list of
-- notes, letters, photos and films:
--
--   letter · photo · media (video or audio) · quiz · puzzle · scratch
--   wheel · mystery · fortune
--
-- 1. surprises.present_type: which experience a present holds (null until
--    the owner chooses; only presents, never the occasion row, have one).
-- 2. surprise_items.config: the experience's structured content, as JSON
--    validated by the app (an object, at most 64 KiB). Media stays in
--    media_assets / Storage through surprise_items.media_asset_id, so the
--    existing rule (hidden until the present is open, is_media_revealed)
--    keeps protecting it unchanged.
-- 3. surprise_item_secrets: what the recipient must not read before
--    answering: a quiz's correct answers and explanations, a mystery's
--    accepted answers and its reveal. Owner only (read and write). The
--    recipient checks a guess through check_present_answer(), a definer
--    function that answers only for a present that is open to them.
-- 4. Existing presents are converted: one with a photo becomes a Photo
--    (its notes and letters become the caption), one with a film becomes a
--    Video, one with only notes or letters becomes a Letter. Empty ones
--    wait for the owner to choose a type. The standalone note is gone.
--
-- Policies on surprises and surprise_items are unchanged: only the space
-- owner creates, changes or deletes; members read a present once it is open.

/* ------------------------------------------------------------ 1. type */

alter table public.surprises
  add column present_type text;

alter table public.surprises
  add constraint surprises_present_type check (
    present_type is null
    or (parent_id is not null
        and present_type = any (array[
          'letter', 'photo', 'media', 'quiz', 'puzzle', 'scratch', 'wheel', 'mystery', 'fortune'
        ]::text[]))
  );

/* ---------------------------------------------------------- 2. config */

alter table public.surprise_items
  add column config jsonb;

alter table public.surprise_items
  add constraint surprise_items_config_shape check (
    config is null or (jsonb_typeof(config) = 'object' and pg_column_size(config) <= 65536)
  );

alter table public.surprise_items drop constraint surprise_items_item_type_check;
alter table public.surprise_items
  add constraint surprise_items_item_type_check check (
    item_type = any (array[
      'text', 'photo', 'video', 'audio', 'letter', 'link', 'game',
      'quiz', 'puzzle', 'scratch', 'wheel', 'mystery', 'fortune'
    ]::text[])
  );

/* --------------------------------------------------------- 3. secrets */

create table public.surprise_item_secrets (
  item_id uuid primary key references public.surprise_items (id) on delete cascade,
  secret jsonb not null check (jsonb_typeof(secret) = 'object' and pg_column_size(secret) <= 32768),
  updated_at timestamptz not null default now()
);

alter table public.surprise_item_secrets enable row level security;

create or replace function public.is_surprise_item_owner(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.surprise_items i
    join public.surprises s on s.id = i.surprise_id
    where i.id = p_item and public.is_space_owner(s.space_id)
  );
$$;

revoke all on function public.is_surprise_item_owner(uuid) from public, anon;
grant execute on function public.is_surprise_item_owner(uuid) to authenticated;

create policy "Owner can view present secrets"
  on public.surprise_item_secrets for select to authenticated
  using (public.is_surprise_item_owner(item_id));
create policy "Owner can create present secrets"
  on public.surprise_item_secrets for insert to authenticated
  with check (public.is_surprise_item_owner(item_id));
create policy "Owner can update present secrets"
  on public.surprise_item_secrets for update to authenticated
  using (public.is_surprise_item_owner(item_id))
  with check (public.is_surprise_item_owner(item_id));
create policy "Owner can delete present secrets"
  on public.surprise_item_secrets for delete to authenticated
  using (public.is_surprise_item_owner(item_id));

revoke all on public.surprise_item_secrets from anon;
revoke truncate, references, trigger on public.surprise_item_secrets from authenticated;
grant select, insert, update, delete on public.surprise_item_secrets to authenticated;

create trigger set_updated_at before update on public.surprise_item_secrets
  for each row execute function public.set_updated_at();

/*
 * A guess at a quiz question or a mystery. Answers only to a member of the
 * space, for an item the caller may see: the owner always (to preview), the
 * partner once its present is open. Never returns the secret wholesale:
 *   quiz    → { correct, answer (the right option), explanation }
 *   mystery → { correct, reveal (only when correct) }
 * Null for anything else (unknown item, not open, malformed guess).
 */
create or replace function public.check_present_answer(p_item uuid, p_step integer, p_answer text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_surprise uuid;
  v_status text;
  v_reveal_at timestamptz;
  v_space uuid;
  v_type text;
  v_secret jsonb;
  v_guess text := regexp_replace(btrim(coalesce(p_answer, '')), '\s+', ' ', 'g');
  v_case boolean;
begin
  if char_length(v_guess) = 0 or char_length(v_guess) > 200 then
    return null;
  end if;

  select i.surprise_id, i.status, i.reveal_at into v_surprise, v_status, v_reveal_at
  from public.surprise_items i where i.id = p_item;
  if v_surprise is null then
    return null;
  end if;

  select s.space_id, s.present_type into v_space, v_type from public.surprises s where s.id = v_surprise;
  if v_space is null or not public.is_space_member(v_space) then
    return null;
  end if;
  if not (
    public.is_space_owner(v_space)
    or (public.surprise_is_open(v_surprise)
        and v_status = 'published'
        and (v_reveal_at is null or v_reveal_at <= now()))
  ) then
    return null;
  end if;

  select x.secret into v_secret from public.surprise_item_secrets x where x.item_id = p_item;
  if v_secret is null then
    return null;
  end if;

  if v_type = 'quiz' then
    if p_step is null or p_step < 0 or p_step >= jsonb_array_length(coalesce(v_secret -> 'answers', '[]'::jsonb)) then
      return null;
    end if;
    return jsonb_build_object(
      'correct', (v_secret -> 'answers' -> p_step ->> 'correct') = v_guess,
      'answer', v_secret -> 'answers' -> p_step -> 'correct',
      'explanation', v_secret -> 'answers' -> p_step -> 'explanation'
    );
  elsif v_type = 'mystery' then
    v_case := coalesce((v_secret ->> 'caseSensitive')::boolean, false);
    if exists (
      select 1
      from jsonb_array_elements_text(coalesce(v_secret -> 'answers', '[]'::jsonb)) as a(accepted)
      where case
              when v_case then regexp_replace(btrim(a.accepted), '\s+', ' ', 'g') = v_guess
              else lower(regexp_replace(btrim(a.accepted), '\s+', ' ', 'g')) = lower(v_guess)
            end
    ) then
      return jsonb_build_object('correct', true, 'reveal', v_secret -> 'reveal');
    end if;
    return jsonb_build_object('correct', false);
  end if;
  return null;
end;
$$;

revoke all on function public.check_present_answer(uuid, integer, text) from public, anon;
grant execute on function public.check_present_answer(uuid, integer, text) to authenticated;

/* ---------------------------------------------- 4. existing presents */

do $$
declare
  p record;
  v_main uuid;
  v_words text;
  v_plain text;
begin
  for p in
    select s.id from public.surprises s
    where s.parent_id is not null and s.present_type is null
      and exists (select 1 from public.surprise_items i where i.surprise_id = s.id)
  loop
    select string_agg(i.content, E'\n\n' order by i.position, i.created_at)
      into v_words
      from public.surprise_items i
     where i.surprise_id = p.id and i.item_type in ('letter', 'text') and nullif(btrim(i.content), '') is not null;
    -- The words without the letter marks, for a caption.
    v_plain := nullif(left(btrim(regexp_replace(coalesce(v_words, ''), '\*+', '', 'g')), 500), '');

    select i.id into v_main from public.surprise_items i
     where i.surprise_id = p.id and i.item_type = 'photo' and i.media_asset_id is not null
     order by i.position, i.created_at limit 1;
    if v_main is not null then
      update public.surprise_items
         set config = jsonb_strip_nulls(jsonb_build_object('style', 'polaroid', 'caption', v_plain))
       where id = v_main;
      update public.surprises set present_type = 'photo' where id = p.id;
    else
      select i.id into v_main from public.surprise_items i
       where i.surprise_id = p.id and i.item_type = 'video' and i.media_asset_id is not null
       order by i.position, i.created_at limit 1;
      if v_main is not null then
        update public.surprise_items
           set config = jsonb_strip_nulls(jsonb_build_object('kind', 'video', 'description', v_plain))
         where id = v_main;
        update public.surprises set present_type = 'media' where id = p.id;
      else
        select i.id into v_main from public.surprise_items i
         where i.surprise_id = p.id and i.item_type in ('letter', 'text')
         order by i.position, i.created_at limit 1;
        if v_main is null or v_words is null then
          continue;
        end if;
        update public.surprise_items
           set item_type = 'letter', content = null,
               config = jsonb_build_object('body', left(v_words, 20000))
         where id = v_main;
        update public.surprises set present_type = 'letter' where id = p.id;
      end if;
    end if;

    -- The rest was folded into the main item (words) or is a second photo or film.
    -- Media rows are kept (hidden, the owner's); only the items go.
    update public.surprise_items set position = 0 where id = v_main;
    delete from public.surprise_items where surprise_id = p.id and id <> v_main;
  end loop;
end $$;
