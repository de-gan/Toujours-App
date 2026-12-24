-- Presents: the Lesson replaces the Fortune cookie.
--
-- A lesson is a long message to read (the letters' own marks), then a few
-- questions, then the owner's closing words. Its questions work exactly
-- like a quiz's: the public config holds the prompts and options, the
-- owner-only surprise_item_secrets row holds the right answers and
-- explanations, and the recipient's guesses are checked by
-- check_present_answer().
--
-- 1. The two type checks swap 'fortune' for 'lesson'. No present had used
--    the fortune type when this was written; if one had, re-adding the
--    checks fails and the whole migration rolls back, so nothing is lost.
-- 2. check_present_answer() checks a lesson's questions as it checks a
--    quiz's. Otherwise unchanged.

/* ------------------------------------------------------------ 1. types */

alter table public.surprises drop constraint surprises_present_type;
alter table public.surprises
  add constraint surprises_present_type check (
    present_type is null
    or (parent_id is not null
        and present_type = any (array[
          'letter', 'photo', 'media', 'quiz', 'puzzle', 'scratch', 'wheel', 'mystery', 'lesson'
        ]::text[]))
  );

alter table public.surprise_items drop constraint surprise_items_item_type_check;
alter table public.surprise_items
  add constraint surprise_items_item_type_check check (
    item_type = any (array[
      'text', 'photo', 'video', 'audio', 'letter', 'link', 'game',
      'quiz', 'puzzle', 'scratch', 'wheel', 'mystery', 'lesson'
    ]::text[])
  );

/* ---------------------------------------------------------- 2. answers */

/*
 * A guess at a quiz or lesson question, or at a mystery. Answers only to a
 * member of the space, for an item the caller may see: the owner always
 * (to preview), the partner once its present is open. Never returns the
 * secret wholesale:
 *   quiz, lesson → { correct, answer (the right option), explanation }
 *   mystery      → { correct, reveal (only when correct) }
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

  if v_type in ('quiz', 'lesson') then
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
