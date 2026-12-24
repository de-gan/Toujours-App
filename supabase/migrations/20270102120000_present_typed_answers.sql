-- Quiz and lesson questions: a typed answer.
--
-- Besides picking an option or true/false, a question can now ask for the
-- answer to be typed. The owner gives one or more accepted answers; like
-- the right option, they live in surprise_item_secrets (owner only), in
-- that question's entry: { correct: 0, accepted: [...], explanation }.
--
-- check_present_answer() matches a typed guess against them, trimmed,
-- inner spaces collapsed and capitals ignored, and returns whether it was
-- right with the first accepted answer and the explanation (as it returns
-- the right option for a choice). A question with accepted answers is only
-- ever matched against them. Nothing else changes; no data is touched.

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
  v_entry jsonb;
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

  if v_type in ('quiz', 'lesson') then
    if p_step is null or p_step < 0 or p_step >= jsonb_array_length(coalesce(v_secret -> 'answers', '[]'::jsonb)) then
      return null;
    end if;
    v_entry := v_secret -> 'answers' -> p_step;
    -- A typed question: the guess against the owner's accepted answers,
    -- spaces collapsed and capitals ignored (like a mystery's default).
    if jsonb_typeof(v_entry -> 'accepted') = 'array' and jsonb_array_length(v_entry -> 'accepted') > 0 then
      return jsonb_build_object(
        'correct', exists (
          select 1
          from jsonb_array_elements_text(v_entry -> 'accepted') as a(accepted)
          where lower(regexp_replace(btrim(a.accepted), '\s+', ' ', 'g')) = lower(v_guess)
        ),
        'expected', v_entry -> 'accepted' -> 0,
        'explanation', v_entry -> 'explanation'
      );
    end if;
    return jsonb_build_object(
      'correct', (v_entry ->> 'correct') = v_guess,
      'answer', v_entry -> 'correct',
      'explanation', v_entry -> 'explanation'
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
