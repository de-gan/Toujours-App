-- Toujours: baseline of the public schema (M-00).
--
-- Produced 2026-12-11 with `supabase db dump --remote --schema public` from the
-- production project after all 21 migrations in supabase/migrations/ were
-- applied. Structure only: no rows, no user data.
--
-- Use it to build a NEW project (staging, disaster recovery) in one step:
--   1. this file, then 02_storage_auth_realtime.sql;
--   2. `supabase migration repair --status applied <each version>` so the
--      migration history matches (the migrations are already included here);
--   3. supabase/bootstrap/bootstrap_space.sql to create the space and members.
--   4. the weekly affirmations are data, not structure: copy the 52 affirmations
--      and their translations from production (or re-run the library part of
--      20261212120000_home.sql) once the space exists.
-- Checked 2026-12-11: loaded into an empty local Supabase database, the result
-- matched production exactly (tables, columns, constraints, indexes, policies,
-- functions, triggers, Realtime, bucket, and table/column/function grants).
-- Do not run it against production. Regenerate it after each new migration.




SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."are_space_members"("p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.space_memberships a
        JOIN public.space_memberships b
          ON a.space_id = b.space_id
        WHERE a.user_id = (SELECT auth.uid())
          AND b.user_id = p_user_id
    );
$$;


ALTER FUNCTION "public"."are_space_members"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."assert_media_in_space"("p_media_id" "uuid", "p_space_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if p_media_id is not null
     and not exists (select 1 from public.media_assets where id = p_media_id and space_id = p_space_id) then
    raise exception 'Media % does not belong to this space', p_media_id
      using errcode = 'foreign_key_violation';
  end if;
end;
$$;


ALTER FUNCTION "public"."assert_media_in_space"("p_media_id" "uuid", "p_space_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."can_view_media"("p_media_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (
    select 1
    from public.media_assets m
    where m.id = p_media_id
      and public.is_space_member(m.space_id)
      and (
           m.visibility = 'shared'
        or m.uploaded_by = (select auth.uid())
        or public.is_media_revealed(m.id)
      )
  );
$$;


ALTER FUNCTION "public"."can_view_media"("p_media_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_cover_media_space"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if tg_op = 'INSERT' or new.cover_media_id is distinct from old.cover_media_id then
    perform public.assert_media_in_space(new.cover_media_id, new.space_id);
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."check_cover_media_space"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_event_timezone"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.timezone) then
    raise exception 'Unknown time zone "%"', new.timezone using errcode = 'check_violation';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."check_event_timezone"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_home_update_media_space"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if tg_op = 'INSERT' or new.media_asset_id is distinct from old.media_asset_id then
    perform public.assert_media_in_space(new.media_asset_id, new.space_id);
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."check_home_update_media_space"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_surprise_item_media_space"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if new.media_asset_id is not null
     and (tg_op = 'INSERT'
          or new.media_asset_id is distinct from old.media_asset_id
          or new.surprise_id is distinct from old.surprise_id) then
    perform public.assert_media_in_space(
      new.media_asset_id,
      (select space_id from public.surprises where id = new.surprise_id)
    );
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."check_surprise_item_media_space"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_surprise_parent"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_parent public.surprises%rowtype;
begin
  if tg_op = 'UPDATE' and new.parent_id is distinct from old.parent_id then
    raise exception 'A present cannot move to another experience'
      using errcode = 'check_violation';
  end if;
  if new.parent_id is not null and tg_op = 'INSERT' then
    select * into v_parent from public.surprises where id = new.parent_id;
    if not found
       or v_parent.space_id <> new.space_id
       or v_parent.parent_id is not null
       or v_parent.surprise_type <> new.surprise_type then
      raise exception 'Invalid experience for this present'
        using errcode = 'foreign_key_violation';
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."check_surprise_parent"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_surprise_references"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if tg_op = 'INSERT' or new.cover_media_id is distinct from old.cover_media_id then
    perform public.assert_media_in_space(new.cover_media_id, new.space_id);
  end if;

  if new.event_id is not null
     and (tg_op = 'INSERT' or new.event_id is distinct from old.event_id)
     and not exists (select 1 from public.events where id = new.event_id and space_id = new.space_id) then
    raise exception 'Event % does not belong to this space', new.event_id
      using errcode = 'foreign_key_violation';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."check_surprise_references"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_my_account"("p_delete_content" boolean DEFAULT false) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_uid   uuid := (select auth.uid());
  v_space uuid;
  v_role  text;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = 'insufficient_privilege';
  end if;

  select m.space_id, m.role into v_space, v_role
  from public.space_memberships m
  where m.user_id = v_uid;

  if v_space is not null then
    -- Serialise with anything else changing this space's members.
    perform 1 from public.couple_spaces s where s.id = v_space for update;

    -- Personal data, always.
    delete from public.mood_checkins    where user_id = v_uid;
    delete from public.member_locations where user_id = v_uid;
    delete from public.letter_reads     where user_id = v_uid;
    delete from public.surprise_openings where user_id = v_uid;
    delete from public.game_progress    where user_id = v_uid;
    -- Unsent letters were never shared.
    delete from public.letters where author_id = v_uid and status = 'draft';

    if p_delete_content then
      -- Everything they made in the space. Their files in Storage are removed
      -- by the app, with their own session, before this runs.
      delete from public.memories          where created_by = v_uid;  -- album links, translations cascade
      delete from public.albums            where created_by = v_uid;
      delete from public.letters           where author_id = v_uid;   -- translations, reads cascade
      delete from public.surprises         where created_by = v_uid;  -- items, openings, games cascade
      delete from public.events            where created_by = v_uid;
      delete from public.bucket_list_items where created_by = v_uid;
      delete from public.home_updates      where created_by = v_uid;
      delete from public.media_assets a
      where a.uploaded_by = v_uid
        and not exists (select 1 from public.memories m where m.media_asset_id = a.id);
      -- affirmations are kept: they are the space's weekly words, not anyone's writing.
    end if;

    delete from public.space_memberships where user_id = v_uid;

    if not exists (select 1 from public.space_memberships m where m.space_id = v_space) then
      -- Nobody is left to see it: the space goes, with everything in it.
      delete from public.couple_spaces where id = v_space;
    elsif v_role = 'owner' then
      update public.space_memberships set role = 'owner' where space_id = v_space;
    end if;
  end if;

  delete from public.user_preferences where user_id = v_uid;
  delete from public.profiles         where user_id = v_uid;

  -- The sign-in itself. The auth.users row stays as an anonymous tombstone,
  -- because content they leave behind still points to it.
  delete from auth.mfa_factors     where user_id = v_uid;
  delete from auth.one_time_tokens where user_id = v_uid;
  delete from auth.refresh_tokens  where user_id = v_uid::text;
  delete from auth.sessions        where user_id = v_uid;
  delete from auth.identities      where user_id = v_uid;
  update auth.users set
    email = v_uid::text || '@deleted.invalid',
    phone = null,
    encrypted_password = '',
    email_change = '',
    phone_change = '',
    confirmation_token = '',
    recovery_token = '',
    email_change_token_new = '',
    email_change_token_current = '',
    raw_user_meta_data = '{}'::jsonb,
    raw_app_meta_data = jsonb_build_object('deleted', true),
    banned_until = 'infinity',
    deleted_at = now(),
    updated_at = now()
  where id = v_uid;
end;
$$;


ALTER FUNCTION "public"."delete_my_account"("p_delete_content" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enforce_two_member_space"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."enforce_two_member_space"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_together_distance"() RETURNS TABLE("partner_shares" boolean, "partner_label" "text", "partner_timezone" "text", "distance_km" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  with me as (
    select l.space_id, l.latitude, l.longitude, l.share_distance
    from public.member_locations l
    where l.user_id = (select auth.uid()) and public.is_space_member(l.space_id)
  ),
  partner as (
    select l.location_label, l.timezone, l.latitude, l.longitude, l.share_distance
    from public.member_locations l
    join public.space_memberships s on s.space_id = l.space_id and s.user_id = (select auth.uid())
    where l.user_id <> (select auth.uid())
  ),
  pair as (
    select p.*, m.latitude as my_lat, m.longitude as my_lng,
           coalesce(m.share_distance, false) and p.share_distance as both_share
    from partner p left join me m on true
  )
  select
    pair.share_distance,
    case when pair.both_share then pair.location_label end,
    case when pair.both_share then pair.timezone end,
    case when pair.both_share then round(6371 * 2 * asin(least(1, sqrt(
        power(sin(radians(pair.latitude - pair.my_lat) / 2), 2)
      + cos(radians(pair.my_lat)) * cos(radians(pair.latitude))
      * power(sin(radians(pair.longitude - pair.my_lng) / 2), 2)))))::integer end
  from pair;
$$;


ALTER FUNCTION "public"."get_together_distance"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_bucket_list_edits"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if (select auth.uid()) is not null
     and (select auth.uid()) <> old.created_by
     and (new.title is distinct from old.title
          or new.description is distinct from old.description
          or new.target_date is distinct from old.target_date) then
    raise exception 'Only the person who added this experience can change it'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."guard_bucket_list_edits"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    INSERT INTO public.profiles (
        user_id,
        display_name,
        preferred_language
    )
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data ->> 'display_name', ''),
        COALESCE(NEW.raw_user_meta_data ->> 'preferred_language', 'en')
    )
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.user_preferences (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_media_revealed"("p_media_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select
    -- revealed surprise cover
    exists (
      select 1 from public.surprises s
      where s.cover_media_id = p_media_id
        and public.surprise_is_open(s.id)
    )
    -- revealed surprise item
    or exists (
      select 1
      from public.surprise_items i
      where i.media_asset_id = p_media_id
        and public.surprise_is_open(i.surprise_id)
        and i.status = 'published'
        and (i.reveal_at is null or i.reveal_at <= now())
    )
    -- live home update
    or exists (
      select 1 from public.home_updates h
      where h.media_asset_id = p_media_id
        and h.status in ('scheduled', 'published')
        and h.publish_at <= now()
        and (h.expires_at is null or h.expires_at > now())
    )
    -- visible event cover
    or exists (
      select 1 from public.events e
      where e.cover_media_id = p_media_id
        and (
             e.created_by = (select auth.uid())
          or (e.status in ('scheduled', 'published') and e.publish_at <= now())
        )
    );
$$;


ALTER FUNCTION "public"."is_media_revealed"("p_media_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_space_member"("p_space_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.space_memberships
        WHERE space_id = p_space_id
          AND user_id = (SELECT auth.uid())
    );
$$;


ALTER FUNCTION "public"."is_space_member"("p_space_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_space_member_for_user"("p_space_id" "uuid", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.space_memberships
        WHERE space_id = p_space_id
          AND user_id = p_user_id
    );
$$;


ALTER FUNCTION "public"."is_space_member_for_user"("p_space_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_space_owner"("p_space_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.space_memberships
        WHERE space_id = p_space_id
          AND user_id = (SELECT auth.uid())
          AND role = 'owner'
    );
$$;


ALTER FUNCTION "public"."is_space_owner"("p_space_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."list_sealed_letters"() RETURNS TABLE("id" "uuid", "author_id" "uuid", "letter_type" "text", "category" "text", "publish_at" timestamp with time zone, "unlock_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select l.id, l.author_id, l.letter_type, l.category, l.publish_at, l.unlock_at
  from public.letters l
  where l.recipient_id = (select auth.uid())
    and public.is_space_member(l.space_id)
    and l.status in ('scheduled', 'published')
    and l.publish_at <= now()
    and l.unlock_at > now()
  order by l.unlock_at;
$$;


ALTER FUNCTION "public"."list_sealed_letters"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."list_wrapped_presents"() RETURNS TABLE("id" "uuid", "parent_id" "uuid", "label" "text", "wrapping" "text", "position" integer, "reveal_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select s.id, s.parent_id, s.label, s.wrapping, s.position, s.reveal_at
  from public.surprises s
  where s.parent_id is not null
    and public.is_space_member(s.space_id)
    and public.surprise_is_open(s.parent_id)
    and s.status in ('scheduled', 'published')
    and s.publish_at <= now()
    and s.reveal_at > now();
$$;


ALTER FUNCTION "public"."list_wrapped_presents"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."lock_ownership_columns"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."lock_ownership_columns"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."media_original_path"("p_name" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $_$
  select case
    when p_name ~ '\.(thumb|display|poster)\.(webp|jpg)$'
      then regexp_replace(p_name, '\.(thumb|display|poster)\.(webp|jpg)$', '')
  end;
$_$;


ALTER FUNCTION "public"."media_original_path"("p_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."only_boolean_values"("p" "jsonb") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select coalesce(bool_and(pg_catalog.jsonb_typeof(e.value) = 'boolean'), true)
  from pg_catalog.jsonb_each(p) as e;
$$;


ALTER FUNCTION "public"."only_boolean_values"("p" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."path_space_id"("p_name" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
begin
  return ((storage.foldername(p_name))[1])::uuid;
exception
  when invalid_text_representation then
    return null;
end;
$$;


ALTER FUNCTION "public"."path_space_id"("p_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_letter"("p_letter_id" "uuid", "p_space_id" "uuid", "p_recipient_id" "uuid", "p_letter_type" "text", "p_category" "text", "p_status" "text", "p_publish_at" timestamp with time zone, "p_unlock_at" timestamp with time zone, "p_source_locale" "text", "p_title" "text", "p_body" "text", "p_translation" "jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_id     uuid;
  v_locale text := p_translation ->> 'locale';
begin
  if p_translation is not null and (v_locale is null or v_locale = p_source_locale) then
    raise exception 'A translation must be in the other language' using errcode = 'check_violation';
  end if;

  if p_letter_id is null then
    insert into public.letters
      (space_id, author_id, recipient_id, letter_type, category, status, publish_at, unlock_at)
    values
      (p_space_id, (select auth.uid()), p_recipient_id, p_letter_type, p_category, p_status, p_publish_at, p_unlock_at)
    returning id into v_id;
  else
    update public.letters
       set recipient_id = p_recipient_id,
           letter_type  = p_letter_type,
           category     = p_category,
           status       = p_status,
           publish_at   = p_publish_at,
           unlock_at    = p_unlock_at
     where id = p_letter_id
       and author_id = (select auth.uid())
    returning id into v_id;
    if v_id is null then
      raise exception 'Letter not found' using errcode = 'no_data_found';
    end if;
  end if;

  -- The original: one row, in the language it was written in.
  delete from public.letter_translations
   where letter_id = v_id and is_source and locale <> p_source_locale;
  insert into public.letter_translations (letter_id, locale, title, body, is_source, origin, source_hash)
  values (v_id, p_source_locale, p_title, p_body, true, 'author', null)
  on conflict (letter_id, locale) do update
     set title = excluded.title, body = excluded.body,
         is_source = true, origin = 'author', source_hash = null
   -- Unchanged words keep their updated_at, which marks a letter "edited".
   where letter_translations.title is distinct from excluded.title
      or letter_translations.body  is distinct from excluded.body
      or not letter_translations.is_source;

  -- The reviewed translation, if any: every other row goes.
  delete from public.letter_translations
   where letter_id = v_id and not is_source
     and (p_translation is null or locale <> v_locale);
  if p_translation is not null then
    insert into public.letter_translations (letter_id, locale, title, body, is_source, origin, source_hash)
    values (v_id, v_locale, p_translation ->> 'title', p_translation ->> 'body', false,
            p_translation ->> 'origin', p_translation ->> 'source_hash')
    on conflict (letter_id, locale) do update
       set title = excluded.title, body = excluded.body, is_source = false,
           origin = excluded.origin, source_hash = excluded.source_hash;
  end if;

  return v_id;
end;
$$;


ALTER FUNCTION "public"."save_letter"("p_letter_id" "uuid", "p_space_id" "uuid", "p_recipient_id" "uuid", "p_letter_type" "text", "p_category" "text", "p_status" "text", "p_publish_at" timestamp with time zone, "p_unlock_at" timestamp with time zone, "p_source_locale" "text", "p_title" "text", "p_body" "text", "p_translation" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."surprise_is_open"("p_surprise_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1
    from public.surprises s
    left join public.surprises p on p.id = s.parent_id
    where s.id = p_surprise_id
      and public.is_space_member(s.space_id)
      and s.status in ('scheduled', 'published')
      and s.publish_at <= now()
      and (s.reveal_at is null or s.reveal_at <= now())
      and (s.parent_id is null
           or (p.status in ('scheduled', 'published')
               and p.publish_at <= now()
               and (p.reveal_at is null or p.reveal_at <= now())))
  );
$$;


ALTER FUNCTION "public"."surprise_is_open"("p_surprise_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."weekly_affirmation"() RETURNS TABLE("affirmation_id" "uuid", "week_start" "date", "next_change_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_space uuid;
  v_week  date := (date_trunc('week', now() at time zone 'America/New_York'))::date;
  v_id    uuid;
begin
  select m.space_id into v_space
  from public.space_memberships m
  where m.user_id = (select auth.uid());
  if v_space is null then
    return;
  end if;

  select w.affirmation_id into v_id
  from public.affirmation_weeks w
  join public.affirmations a on a.id = w.affirmation_id
  where w.space_id = v_space
    and w.week_start = v_week
    and a.status in ('scheduled', 'published')
    and a.publish_at <= now()
    and (a.expires_at is null or a.expires_at > now());

  if v_id is null then
    select a.id into v_id
    from public.affirmations a
    left join lateral (
      select max(w.week_start) as last_shown
      from public.affirmation_weeks w
      where w.space_id = v_space and w.affirmation_id = a.id and w.week_start < v_week
    ) seen on true
    where a.space_id = v_space
      and a.status in ('scheduled', 'published')
      and a.publish_at <= now()
      and (a.expires_at is null or a.expires_at > now())
    order by seen.last_shown nulls first, md5(a.id::text || v_week::text)
    limit 1;

    if v_id is null then
      return;
    end if;

    -- Keep a concurrent first call's choice unless it is no longer readable.
    insert into public.affirmation_weeks as w (space_id, week_start, affirmation_id)
    values (v_space, v_week, v_id)
    on conflict on constraint affirmation_weeks_pkey do update
      set affirmation_id = excluded.affirmation_id, chosen_at = now()
      where not exists (
        select 1 from public.affirmations a
        where a.id = w.affirmation_id
          and a.status in ('scheduled', 'published')
          and a.publish_at <= now()
          and (a.expires_at is null or a.expires_at > now())
      );

    select w.affirmation_id into v_id
    from public.affirmation_weeks w
    where w.space_id = v_space and w.week_start = v_week;
  end if;

  return query
  select v_id, v_week, ((v_week + 7)::timestamp at time zone 'America/New_York');
end;
$$;


ALTER FUNCTION "public"."weekly_affirmation"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."affirmation_translations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "affirmation_id" "uuid" NOT NULL,
    "locale" "text" NOT NULL,
    "content" "text" NOT NULL,
    CONSTRAINT "affirmation_translations_locale_check" CHECK (("locale" = ANY (ARRAY['en'::"text", 'fr'::"text"])))
);


ALTER TABLE "public"."affirmation_translations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."affirmation_weeks" (
    "space_id" "uuid" NOT NULL,
    "week_start" "date" NOT NULL,
    "affirmation_id" "uuid" NOT NULL,
    "chosen_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "affirmation_weeks_monday" CHECK ((EXTRACT("isodow" FROM "week_start") = (1)::numeric))
);


ALTER TABLE "public"."affirmation_weeks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."affirmations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "publish_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "affirmations_check" CHECK ((("expires_at" IS NULL) OR ("expires_at" > "publish_at"))),
    CONSTRAINT "affirmations_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'scheduled'::"text", 'published'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."affirmations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."albums" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "cover_media_id" "uuid",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."albums" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."bucket_list_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'planned'::"text" NOT NULL,
    "target_date" "date",
    "completed_at" timestamp with time zone,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "bucket_list_items_completion" CHECK ((("status" = 'completed'::"text") = ("completed_at" IS NOT NULL))),
    CONSTRAINT "bucket_list_items_description_length" CHECK ((("description" IS NULL) OR ("char_length"("description") <= 2000))),
    CONSTRAINT "bucket_list_items_status_check" CHECK (("status" = ANY (ARRAY['planned'::"text", 'in_progress'::"text", 'completed'::"text"]))),
    CONSTRAINT "bucket_list_items_title_length" CHECK ((("char_length"("title") >= 1) AND ("char_length"("title") <= 200)))
);


ALTER TABLE "public"."bucket_list_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."couple_spaces" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" DEFAULT 'Our Space'::"text" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "together_since" "date",
    "distance_unit" "text" DEFAULT 'km'::"text" NOT NULL,
    CONSTRAINT "couple_spaces_distance_unit" CHECK (("distance_unit" = ANY (ARRAY['km'::"text", 'mi'::"text"]))),
    CONSTRAINT "couple_spaces_name_length" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 60))),
    CONSTRAINT "couple_spaces_together_since_range" CHECK ((("together_since" IS NULL) OR ("together_since" >= '1900-01-01'::"date")))
);


ALTER TABLE "public"."couple_spaces" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_translations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "locale" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    CONSTRAINT "event_translations_locale_check" CHECK (("locale" = ANY (ARRAY['en'::"text", 'fr'::"text"])))
);


ALTER TABLE "public"."event_translations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "event_type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "start_at" timestamp with time zone NOT NULL,
    "end_at" timestamp with time zone,
    "timezone" "text" DEFAULT 'UTC'::"text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "publish_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "cover_media_id" "uuid",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "events_check" CHECK ((("end_at" IS NULL) OR ("end_at" >= "start_at"))),
    CONSTRAINT "events_description_length" CHECK ((("description" IS NULL) OR ("char_length"("description") <= 2000))),
    CONSTRAINT "events_event_type_check" CHECK (("event_type" = ANY (ARRAY['christmas'::"text", 'birthday'::"text", 'anniversary'::"text", 'holiday'::"text", 'milestone'::"text", 'reunion'::"text", 'custom'::"text"]))),
    CONSTRAINT "events_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'scheduled'::"text", 'published'::"text", 'archived'::"text"]))),
    CONSTRAINT "events_title_length" CHECK ((("char_length"("btrim"("title")) >= 1) AND ("char_length"("btrim"("title")) <= 200)))
);


ALTER TABLE "public"."events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."game_clue_answers" (
    "clue_id" "uuid" NOT NULL,
    "answer_hash" "text" NOT NULL
);


ALTER TABLE "public"."game_clue_answers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."game_clues" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "game_id" "uuid" NOT NULL,
    "clue_number" integer NOT NULL,
    "clue_text" "text" NOT NULL,
    "unlock_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."game_clues" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."game_progress" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "game_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "current_clue" integer DEFAULT 0 NOT NULL,
    "completed_at" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."game_progress" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."games" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "surprise_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "instructions" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "games_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'published'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."games" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."home_update_translations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "home_update_id" "uuid" NOT NULL,
    "locale" "text" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text",
    CONSTRAINT "home_update_translations_locale_check" CHECK (("locale" = ANY (ARRAY['en'::"text", 'fr'::"text"])))
);


ALTER TABLE "public"."home_update_translations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."home_updates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "update_type" "text" NOT NULL,
    "media_asset_id" "uuid",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "publish_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "home_updates_check" CHECK ((("expires_at" IS NULL) OR ("expires_at" > "publish_at"))),
    CONSTRAINT "home_updates_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'scheduled'::"text", 'published'::"text", 'archived'::"text"]))),
    CONSTRAINT "home_updates_update_type_check" CHECK (("update_type" = ANY (ARRAY['announcement'::"text", 'featured_memory'::"text", 'custom_message'::"text"])))
);


ALTER TABLE "public"."home_updates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."letter_reads" (
    "letter_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "read_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."letter_reads" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."letter_translations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "letter_id" "uuid" NOT NULL,
    "locale" "text" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "is_source" boolean DEFAULT false NOT NULL,
    "origin" "text" DEFAULT 'author'::"text" NOT NULL,
    "source_hash" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "letter_translations_body_length" CHECK (("char_length"("body") <= 20000)),
    CONSTRAINT "letter_translations_locale_check" CHECK (("locale" = ANY (ARRAY['en'::"text", 'fr'::"text"]))),
    CONSTRAINT "letter_translations_origin_check" CHECK (("origin" = ANY (ARRAY['author'::"text", 'machine'::"text"]))),
    CONSTRAINT "letter_translations_source_hash_check" CHECK ((("source_hash" IS NULL) OR ("source_hash" ~ '^[0-9a-f]{64}$'::"text"))),
    CONSTRAINT "letter_translations_source_shape" CHECK ((("is_source" AND ("origin" = 'author'::"text") AND ("source_hash" IS NULL)) OR ((NOT "is_source") AND ("source_hash" IS NOT NULL)))),
    CONSTRAINT "letter_translations_title_length" CHECK (("char_length"("title") <= 200))
);


ALTER TABLE "public"."letter_translations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."letters" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "author_id" "uuid" NOT NULL,
    "recipient_id" "uuid" NOT NULL,
    "letter_type" "text" NOT NULL,
    "category" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "publish_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "unlock_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "letters_category_format" CHECK ((("category" IS NULL) OR ("category" ~ '^[a-z][a-z_]{0,39}$'::"text"))),
    CONSTRAINT "letters_check" CHECK (("author_id" <> "recipient_id")),
    CONSTRAINT "letters_check1" CHECK ((("unlock_at" IS NULL) OR ("publish_at" IS NULL) OR ("unlock_at" >= "publish_at"))),
    CONSTRAINT "letters_letter_type_check" CHECK (("letter_type" = ANY (ARRAY['personalized'::"text", 'scheduled'::"text", 'open_when'::"text", 'note'::"text"]))),
    CONSTRAINT "letters_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'scheduled'::"text", 'published'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."letters" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."media_assets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "storage_path" "text" NOT NULL,
    "media_type" "text" NOT NULL,
    "mime_type" "text" NOT NULL,
    "file_size" bigint,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "uploaded_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "visibility" "text" DEFAULT 'shared'::"text" NOT NULL,
    CONSTRAINT "media_assets_file_size_check" CHECK ((("file_size" IS NULL) OR ("file_size" >= 0))),
    CONSTRAINT "media_assets_media_type_check" CHECK (("media_type" = ANY (ARRAY['photo'::"text", 'video'::"text", 'drawing'::"text", 'audio'::"text"]))),
    CONSTRAINT "media_assets_mime_type_matches_media_type" CHECK (((("media_type" = ANY (ARRAY['photo'::"text", 'drawing'::"text"])) AND ("mime_type" ~ '^image/[a-z0-9.+-]+$'::"text")) OR (("media_type" = 'video'::"text") AND ("mime_type" ~ '^video/[a-z0-9.+-]+$'::"text")) OR (("media_type" = 'audio'::"text") AND ("mime_type" ~ '^audio/[a-z0-9.+-]+$'::"text")))),
    CONSTRAINT "media_assets_storage_path_format" CHECK (("storage_path" ~~ (((("space_id")::"text" || '/'::"text") || ("uploaded_by")::"text") || '/_%'::"text"))),
    CONSTRAINT "media_assets_visibility_check" CHECK (("visibility" = ANY (ARRAY['shared'::"text", 'hidden'::"text"])))
);


ALTER TABLE "public"."media_assets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."member_locations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "location_label" "text" NOT NULL,
    "latitude" numeric(9,6) NOT NULL,
    "longitude" numeric(9,6) NOT NULL,
    "share_distance" boolean DEFAULT false NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "timezone" "text",
    CONSTRAINT "member_locations_label_length" CHECK ((("char_length"("location_label") >= 1) AND ("char_length"("location_label") <= 160))),
    CONSTRAINT "member_locations_latitude_check" CHECK ((("latitude" >= ('-90'::integer)::numeric) AND ("latitude" <= (90)::numeric))),
    CONSTRAINT "member_locations_longitude_check" CHECK ((("longitude" >= ('-180'::integer)::numeric) AND ("longitude" <= (180)::numeric))),
    CONSTRAINT "member_locations_timezone_length" CHECK ((("timezone" IS NULL) OR ("char_length"("timezone") <= 64)))
);


ALTER TABLE "public"."member_locations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."memories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "media_asset_id" "uuid" NOT NULL,
    "title" "text",
    "caption" "text",
    "caption_fr" "text",
    "event_date" "date",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "source_locale" "text",
    CONSTRAINT "memories_source_locale_check" CHECK (("source_locale" = ANY (ARRAY['en'::"text", 'fr'::"text"])))
);


ALTER TABLE "public"."memories" OWNER TO "postgres";


COMMENT ON COLUMN "public"."memories"."source_locale" IS 'Language of the original title/caption (en|fr). Null = not yet detected.';



CREATE TABLE IF NOT EXISTS "public"."memory_albums" (
    "album_id" "uuid" NOT NULL,
    "memory_id" "uuid" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "added_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."memory_albums" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."memory_translations" (
    "memory_id" "uuid" NOT NULL,
    "locale" "text" NOT NULL,
    "title" "text",
    "caption" "text",
    "origin" "text" NOT NULL,
    "source_hash" "text" NOT NULL,
    "translated_by" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "memory_translations_caption_length" CHECK (("char_length"("caption") <= 4000)),
    CONSTRAINT "memory_translations_locale_check" CHECK (("locale" = ANY (ARRAY['en'::"text", 'fr'::"text"]))),
    CONSTRAINT "memory_translations_origin_check" CHECK (("origin" = ANY (ARRAY['author'::"text", 'machine'::"text"]))),
    CONSTRAINT "memory_translations_source_hash_check" CHECK (("source_hash" ~ '^[0-9a-f]{64}$'::"text")),
    CONSTRAINT "memory_translations_title_length" CHECK (("char_length"("title") <= 240))
);


ALTER TABLE "public"."memory_translations" OWNER TO "postgres";


COMMENT ON TABLE "public"."memory_translations" IS 'Stored translations of memories.title/caption. The original stays on memories.';



CREATE TABLE IF NOT EXISTS "public"."mood_checkins" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "mood" "text" NOT NULL,
    "note" "text",
    "visibility" "text" DEFAULT 'shared'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "mood_checkins_mood_check" CHECK (("mood" = ANY (ARRAY['amazing'::"text", 'happy'::"text", 'good'::"text", 'okay'::"text", 'low'::"text", 'sad'::"text", 'stressed'::"text", 'tired'::"text", 'difficult'::"text"]))),
    CONSTRAINT "mood_checkins_note_length" CHECK ((("note" IS NULL) OR ("char_length"("note") <= 500))),
    CONSTRAINT "mood_checkins_visibility_check" CHECK (("visibility" = ANY (ARRAY['shared'::"text", 'private'::"text"])))
);


ALTER TABLE "public"."mood_checkins" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "user_id" "uuid" NOT NULL,
    "display_name" "text",
    "avatar_url" "text",
    "preferred_language" "text" DEFAULT 'en'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "profiles_display_name_length" CHECK ((("display_name" IS NULL) OR ("char_length"("display_name") <= 60))),
    CONSTRAINT "profiles_preferred_language_check" CHECK (("preferred_language" = ANY (ARRAY['en'::"text", 'fr'::"text"])))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."space_memberships" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "text" NOT NULL,
    "joined_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "space_memberships_role_check" CHECK (("role" = ANY (ARRAY['owner'::"text", 'partner'::"text"])))
);


ALTER TABLE "public"."space_memberships" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."surprise_item_translations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "surprise_item_id" "uuid" NOT NULL,
    "locale" "text" NOT NULL,
    "title" "text",
    "content" "text",
    CONSTRAINT "surprise_item_translations_locale_check" CHECK (("locale" = ANY (ARRAY['en'::"text", 'fr'::"text"])))
);


ALTER TABLE "public"."surprise_item_translations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."surprise_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "surprise_id" "uuid" NOT NULL,
    "item_type" "text" NOT NULL,
    "content" "text",
    "media_asset_id" "uuid",
    "position" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "reveal_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "surprise_items_content_length" CHECK ((("content" IS NULL) OR ("char_length"("content") <= 20000))),
    CONSTRAINT "surprise_items_item_type_check" CHECK (("item_type" = ANY (ARRAY['text'::"text", 'photo'::"text", 'video'::"text", 'audio'::"text", 'letter'::"text", 'link'::"text", 'game'::"text"]))),
    CONSTRAINT "surprise_items_position_range" CHECK ((("position" >= 0) AND ("position" <= 999))),
    CONSTRAINT "surprise_items_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'published'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."surprise_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."surprise_openings" (
    "surprise_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "opened_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."surprise_openings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."surprise_translations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "surprise_id" "uuid" NOT NULL,
    "locale" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    CONSTRAINT "surprise_translations_locale_check" CHECK (("locale" = ANY (ARRAY['en'::"text", 'fr'::"text"])))
);


ALTER TABLE "public"."surprise_translations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."surprises" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "space_id" "uuid" NOT NULL,
    "event_id" "uuid",
    "surprise_type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "cover_media_id" "uuid",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "publish_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reveal_at" timestamp with time zone,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "parent_id" "uuid",
    "label" "text",
    "wrapping" "text",
    "position" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "surprises_description_length" CHECK ((("description" IS NULL) OR ("char_length"("description") <= 2000))),
    CONSTRAINT "surprises_label_length" CHECK ((("label" IS NULL) OR (("char_length"("label") >= 1) AND ("char_length"("label") <= 40)))),
    CONSTRAINT "surprises_not_own_parent" CHECK (("parent_id" IS DISTINCT FROM "id")),
    CONSTRAINT "surprises_position_range" CHECK ((("position" >= 0) AND ("position" <= 999))),
    CONSTRAINT "surprises_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'scheduled'::"text", 'published'::"text", 'archived'::"text"]))),
    CONSTRAINT "surprises_surprise_type_check" CHECK (("surprise_type" = ANY (ARRAY['christmas'::"text", 'birthday'::"text", 'anniversary'::"text", 'game'::"text", 'hidden_content'::"text", 'custom'::"text"]))),
    CONSTRAINT "surprises_title_length" CHECK ((("char_length"("title") >= 1) AND ("char_length"("title") <= 200))),
    CONSTRAINT "surprises_wrapping_format" CHECK ((("wrapping" IS NULL) OR ("wrapping" ~ '^[a-z][a-z0-9_]{0,39}$'::"text")))
);


ALTER TABLE "public"."surprises" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_preferences" (
    "user_id" "uuid" NOT NULL,
    "timezone" "text" DEFAULT 'UTC'::"text" NOT NULL,
    "notification_preferences" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "display_preferences" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "user_preferences_display_shape" CHECK ((("jsonb_typeof"("display_preferences") = 'object'::"text") AND ((NOT ("display_preferences" ? 'theme'::"text")) OR (("display_preferences" ->> 'theme'::"text") = ANY (ARRAY['system'::"text", 'light'::"text", 'dark'::"text"]))))),
    CONSTRAINT "user_preferences_notification_shape" CHECK ((("jsonb_typeof"("notification_preferences") = 'object'::"text") AND "public"."only_boolean_values"("notification_preferences")))
);


ALTER TABLE "public"."user_preferences" OWNER TO "postgres";


ALTER TABLE ONLY "public"."affirmation_translations"
    ADD CONSTRAINT "affirmation_translations_affirmation_id_locale_key" UNIQUE ("affirmation_id", "locale");



ALTER TABLE ONLY "public"."affirmation_translations"
    ADD CONSTRAINT "affirmation_translations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."affirmation_weeks"
    ADD CONSTRAINT "affirmation_weeks_pkey" PRIMARY KEY ("space_id", "week_start");



ALTER TABLE ONLY "public"."affirmations"
    ADD CONSTRAINT "affirmations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."albums"
    ADD CONSTRAINT "albums_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."bucket_list_items"
    ADD CONSTRAINT "bucket_list_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."couple_spaces"
    ADD CONSTRAINT "couple_spaces_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_translations"
    ADD CONSTRAINT "event_translations_event_id_locale_key" UNIQUE ("event_id", "locale");



ALTER TABLE ONLY "public"."event_translations"
    ADD CONSTRAINT "event_translations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."game_clue_answers"
    ADD CONSTRAINT "game_clue_answers_pkey" PRIMARY KEY ("clue_id");



ALTER TABLE ONLY "public"."game_clues"
    ADD CONSTRAINT "game_clues_game_id_clue_number_key" UNIQUE ("game_id", "clue_number");



ALTER TABLE ONLY "public"."game_clues"
    ADD CONSTRAINT "game_clues_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."game_progress"
    ADD CONSTRAINT "game_progress_game_id_user_id_key" UNIQUE ("game_id", "user_id");



ALTER TABLE ONLY "public"."game_progress"
    ADD CONSTRAINT "game_progress_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."games"
    ADD CONSTRAINT "games_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."home_update_translations"
    ADD CONSTRAINT "home_update_translations_home_update_id_locale_key" UNIQUE ("home_update_id", "locale");



ALTER TABLE ONLY "public"."home_update_translations"
    ADD CONSTRAINT "home_update_translations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."home_updates"
    ADD CONSTRAINT "home_updates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."letter_reads"
    ADD CONSTRAINT "letter_reads_pkey" PRIMARY KEY ("letter_id", "user_id");



ALTER TABLE ONLY "public"."letter_translations"
    ADD CONSTRAINT "letter_translations_letter_id_locale_key" UNIQUE ("letter_id", "locale");



ALTER TABLE ONLY "public"."letter_translations"
    ADD CONSTRAINT "letter_translations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."letters"
    ADD CONSTRAINT "letters_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."media_assets"
    ADD CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."media_assets"
    ADD CONSTRAINT "media_assets_storage_path_key" UNIQUE ("storage_path");



ALTER TABLE ONLY "public"."member_locations"
    ADD CONSTRAINT "member_locations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."member_locations"
    ADD CONSTRAINT "member_locations_space_id_user_id_key" UNIQUE ("space_id", "user_id");



ALTER TABLE ONLY "public"."memories"
    ADD CONSTRAINT "memories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."memory_albums"
    ADD CONSTRAINT "memory_albums_pkey" PRIMARY KEY ("album_id", "memory_id");



ALTER TABLE ONLY "public"."memory_translations"
    ADD CONSTRAINT "memory_translations_pkey" PRIMARY KEY ("memory_id", "locale");



ALTER TABLE ONLY "public"."mood_checkins"
    ADD CONSTRAINT "mood_checkins_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."space_memberships"
    ADD CONSTRAINT "space_memberships_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."space_memberships"
    ADD CONSTRAINT "space_memberships_space_id_user_id_key" UNIQUE ("space_id", "user_id");



ALTER TABLE ONLY "public"."surprise_item_translations"
    ADD CONSTRAINT "surprise_item_translations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."surprise_item_translations"
    ADD CONSTRAINT "surprise_item_translations_surprise_item_id_locale_key" UNIQUE ("surprise_item_id", "locale");



ALTER TABLE ONLY "public"."surprise_items"
    ADD CONSTRAINT "surprise_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."surprise_openings"
    ADD CONSTRAINT "surprise_openings_pkey" PRIMARY KEY ("surprise_id", "user_id");



ALTER TABLE ONLY "public"."surprise_translations"
    ADD CONSTRAINT "surprise_translations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."surprise_translations"
    ADD CONSTRAINT "surprise_translations_surprise_id_locale_key" UNIQUE ("surprise_id", "locale");



ALTER TABLE ONLY "public"."surprises"
    ADD CONSTRAINT "surprises_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_preferences"
    ADD CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_id");



CREATE INDEX "affirmation_weeks_affirmation_idx" ON "public"."affirmation_weeks" USING "btree" ("affirmation_id");



CREATE INDEX "idx_affirmations_schedule" ON "public"."affirmations" USING "btree" ("space_id", "publish_at" DESC);



CREATE INDEX "idx_albums_cover" ON "public"."albums" USING "btree" ("cover_media_id") WHERE ("cover_media_id" IS NOT NULL);



CREATE INDEX "idx_albums_space" ON "public"."albums" USING "btree" ("space_id");



CREATE INDEX "idx_bucket_list_space" ON "public"."bucket_list_items" USING "btree" ("space_id", "status");



CREATE INDEX "idx_events_cover" ON "public"."events" USING "btree" ("cover_media_id") WHERE ("cover_media_id" IS NOT NULL);



CREATE INDEX "idx_events_upcoming" ON "public"."events" USING "btree" ("space_id", "start_at");



CREATE INDEX "idx_game_progress_user" ON "public"."game_progress" USING "btree" ("user_id");



CREATE INDEX "idx_games_surprise" ON "public"."games" USING "btree" ("surprise_id");



CREATE INDEX "idx_home_updates_media" ON "public"."home_updates" USING "btree" ("media_asset_id") WHERE ("media_asset_id" IS NOT NULL);



CREATE INDEX "idx_home_updates_schedule" ON "public"."home_updates" USING "btree" ("space_id", "publish_at" DESC);



CREATE INDEX "idx_letter_reads_user" ON "public"."letter_reads" USING "btree" ("user_id");



CREATE INDEX "idx_letters_author" ON "public"."letters" USING "btree" ("author_id", "created_at" DESC);



CREATE INDEX "idx_letters_recipient" ON "public"."letters" USING "btree" ("recipient_id", "publish_at");



CREATE INDEX "idx_letters_space" ON "public"."letters" USING "btree" ("space_id");



CREATE INDEX "idx_media_space" ON "public"."media_assets" USING "btree" ("space_id", "created_at" DESC);



CREATE INDEX "idx_media_uploader" ON "public"."media_assets" USING "btree" ("uploaded_by");



CREATE INDEX "idx_memberships_user" ON "public"."space_memberships" USING "btree" ("user_id");



CREATE INDEX "idx_memories_author" ON "public"."memories" USING "btree" ("created_by");



CREATE INDEX "idx_memories_media" ON "public"."memories" USING "btree" ("media_asset_id");



CREATE INDEX "idx_memories_space_created" ON "public"."memories" USING "btree" ("space_id", "created_at" DESC);



CREATE INDEX "idx_memories_space_date" ON "public"."memories" USING "btree" ("space_id", "event_date" DESC);



CREATE INDEX "idx_memory_albums_memory" ON "public"."memory_albums" USING "btree" ("memory_id");



CREATE INDEX "idx_moods_space_date" ON "public"."mood_checkins" USING "btree" ("space_id", "created_at" DESC);



CREATE INDEX "idx_moods_user" ON "public"."mood_checkins" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "idx_surprise_items_media" ON "public"."surprise_items" USING "btree" ("media_asset_id") WHERE ("media_asset_id" IS NOT NULL);



CREATE INDEX "idx_surprise_items_order" ON "public"."surprise_items" USING "btree" ("surprise_id", "position");



CREATE INDEX "idx_surprises_cover" ON "public"."surprises" USING "btree" ("cover_media_id") WHERE ("cover_media_id" IS NOT NULL);



CREATE INDEX "idx_surprises_event" ON "public"."surprises" USING "btree" ("event_id") WHERE ("event_id" IS NOT NULL);



CREATE INDEX "idx_surprises_schedule" ON "public"."surprises" USING "btree" ("space_id", "publish_at");



CREATE UNIQUE INDEX "letter_translations_one_source" ON "public"."letter_translations" USING "btree" ("letter_id") WHERE "is_source";



CREATE UNIQUE INDEX "one_owner_per_space" ON "public"."space_memberships" USING "btree" ("space_id") WHERE ("role" = 'owner'::"text");



CREATE UNIQUE INDEX "space_memberships_one_space_per_user" ON "public"."space_memberships" USING "btree" ("user_id");



CREATE INDEX "surprise_openings_user_idx" ON "public"."surprise_openings" USING "btree" ("user_id");



CREATE INDEX "surprises_parent_position_idx" ON "public"."surprises" USING "btree" ("parent_id", "position") WHERE ("parent_id" IS NOT NULL);



CREATE OR REPLACE TRIGGER "check_parent" BEFORE INSERT OR UPDATE ON "public"."surprises" FOR EACH ROW EXECUTE FUNCTION "public"."check_surprise_parent"();



CREATE OR REPLACE TRIGGER "check_same_space" BEFORE INSERT OR UPDATE ON "public"."albums" FOR EACH ROW EXECUTE FUNCTION "public"."check_cover_media_space"();



CREATE OR REPLACE TRIGGER "check_same_space" BEFORE INSERT OR UPDATE ON "public"."events" FOR EACH ROW EXECUTE FUNCTION "public"."check_cover_media_space"();



CREATE OR REPLACE TRIGGER "check_same_space" BEFORE INSERT OR UPDATE ON "public"."home_updates" FOR EACH ROW EXECUTE FUNCTION "public"."check_home_update_media_space"();



CREATE OR REPLACE TRIGGER "check_same_space" BEFORE INSERT OR UPDATE ON "public"."surprise_items" FOR EACH ROW EXECUTE FUNCTION "public"."check_surprise_item_media_space"();



CREATE OR REPLACE TRIGGER "check_same_space" BEFORE INSERT OR UPDATE ON "public"."surprises" FOR EACH ROW EXECUTE FUNCTION "public"."check_surprise_references"();



CREATE OR REPLACE TRIGGER "check_timezone" BEFORE INSERT OR UPDATE OF "timezone" ON "public"."events" FOR EACH ROW EXECUTE FUNCTION "public"."check_event_timezone"();



CREATE OR REPLACE TRIGGER "check_timezone" BEFORE INSERT OR UPDATE OF "timezone" ON "public"."user_preferences" FOR EACH ROW EXECUTE FUNCTION "public"."check_event_timezone"();



CREATE OR REPLACE TRIGGER "enforce_two_member_space" BEFORE INSERT ON "public"."space_memberships" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_two_member_space"();



CREATE OR REPLACE TRIGGER "guard_edits" BEFORE UPDATE ON "public"."bucket_list_items" FOR EACH ROW EXECUTE FUNCTION "public"."guard_bucket_list_edits"();



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."affirmations" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'created_by');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."albums" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'created_by');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."bucket_list_items" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'created_by');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."events" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'created_by');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."home_updates" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'created_by');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."letter_translations" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('letter_id');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."letters" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'author_id');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."media_assets" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'uploaded_by', 'storage_path');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."member_locations" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'user_id');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."memories" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'created_by');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."memory_translations" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('memory_id', 'locale');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."mood_checkins" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'user_id');



CREATE OR REPLACE TRIGGER "lock_ownership" BEFORE UPDATE ON "public"."surprises" FOR EACH ROW EXECUTE FUNCTION "public"."lock_ownership_columns"('space_id', 'created_by');



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."affirmations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."albums" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."bucket_list_items" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."events" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."home_updates" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."letter_translations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."letters" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."member_locations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."memories" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."memory_translations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."surprises" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."user_preferences" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



ALTER TABLE ONLY "public"."affirmation_translations"
    ADD CONSTRAINT "affirmation_translations_affirmation_id_fkey" FOREIGN KEY ("affirmation_id") REFERENCES "public"."affirmations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."affirmation_weeks"
    ADD CONSTRAINT "affirmation_weeks_affirmation_id_fkey" FOREIGN KEY ("affirmation_id") REFERENCES "public"."affirmations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."affirmation_weeks"
    ADD CONSTRAINT "affirmation_weeks_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."affirmations"
    ADD CONSTRAINT "affirmations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."affirmations"
    ADD CONSTRAINT "affirmations_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."albums"
    ADD CONSTRAINT "albums_cover_media_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_assets"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."albums"
    ADD CONSTRAINT "albums_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."albums"
    ADD CONSTRAINT "albums_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."bucket_list_items"
    ADD CONSTRAINT "bucket_list_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."bucket_list_items"
    ADD CONSTRAINT "bucket_list_items_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."couple_spaces"
    ADD CONSTRAINT "couple_spaces_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."event_translations"
    ADD CONSTRAINT "event_translations_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_cover_media_id_fkey" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_assets"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."game_clue_answers"
    ADD CONSTRAINT "game_clue_answers_clue_id_fkey" FOREIGN KEY ("clue_id") REFERENCES "public"."game_clues"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."game_clues"
    ADD CONSTRAINT "game_clues_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."game_progress"
    ADD CONSTRAINT "game_progress_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."game_progress"
    ADD CONSTRAINT "game_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."games"
    ADD CONSTRAINT "games_surprise_id_fkey" FOREIGN KEY ("surprise_id") REFERENCES "public"."surprises"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."home_update_translations"
    ADD CONSTRAINT "home_update_translations_home_update_id_fkey" FOREIGN KEY ("home_update_id") REFERENCES "public"."home_updates"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."home_updates"
    ADD CONSTRAINT "home_updates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."home_updates"
    ADD CONSTRAINT "home_updates_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."home_updates"
    ADD CONSTRAINT "home_updates_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."letter_reads"
    ADD CONSTRAINT "letter_reads_letter_id_fkey" FOREIGN KEY ("letter_id") REFERENCES "public"."letters"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."letter_reads"
    ADD CONSTRAINT "letter_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."letter_translations"
    ADD CONSTRAINT "letter_translations_letter_id_fkey" FOREIGN KEY ("letter_id") REFERENCES "public"."letters"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."letters"
    ADD CONSTRAINT "letters_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."letters"
    ADD CONSTRAINT "letters_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."letters"
    ADD CONSTRAINT "letters_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."media_assets"
    ADD CONSTRAINT "media_assets_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."media_assets"
    ADD CONSTRAINT "media_assets_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."member_locations"
    ADD CONSTRAINT "member_locations_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."member_locations"
    ADD CONSTRAINT "member_locations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."memories"
    ADD CONSTRAINT "memories_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."memories"
    ADD CONSTRAINT "memories_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id");



ALTER TABLE ONLY "public"."memories"
    ADD CONSTRAINT "memories_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."memory_albums"
    ADD CONSTRAINT "memory_albums_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."memory_albums"
    ADD CONSTRAINT "memory_albums_memory_id_fkey" FOREIGN KEY ("memory_id") REFERENCES "public"."memories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."memory_translations"
    ADD CONSTRAINT "memory_translations_memory_id_fkey" FOREIGN KEY ("memory_id") REFERENCES "public"."memories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."memory_translations"
    ADD CONSTRAINT "memory_translations_translated_by_fkey" FOREIGN KEY ("translated_by") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."mood_checkins"
    ADD CONSTRAINT "mood_checkins_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."mood_checkins"
    ADD CONSTRAINT "mood_checkins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."space_memberships"
    ADD CONSTRAINT "space_memberships_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."space_memberships"
    ADD CONSTRAINT "space_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."surprise_item_translations"
    ADD CONSTRAINT "surprise_item_translations_surprise_item_id_fkey" FOREIGN KEY ("surprise_item_id") REFERENCES "public"."surprise_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."surprise_items"
    ADD CONSTRAINT "surprise_items_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."surprise_items"
    ADD CONSTRAINT "surprise_items_surprise_id_fkey" FOREIGN KEY ("surprise_id") REFERENCES "public"."surprises"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."surprise_openings"
    ADD CONSTRAINT "surprise_openings_surprise_id_fkey" FOREIGN KEY ("surprise_id") REFERENCES "public"."surprises"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."surprise_openings"
    ADD CONSTRAINT "surprise_openings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."surprise_translations"
    ADD CONSTRAINT "surprise_translations_surprise_id_fkey" FOREIGN KEY ("surprise_id") REFERENCES "public"."surprises"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."surprises"
    ADD CONSTRAINT "surprises_cover_media_id_fkey" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_assets"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."surprises"
    ADD CONSTRAINT "surprises_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."surprises"
    ADD CONSTRAINT "surprises_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."surprises"
    ADD CONSTRAINT "surprises_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."surprises"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."surprises"
    ADD CONSTRAINT "surprises_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "public"."couple_spaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_preferences"
    ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Authors and eligible recipients can view letters" ON "public"."letters" FOR SELECT TO "authenticated" USING ((("author_id" = ( SELECT "auth"."uid"() AS "uid")) OR (("recipient_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id") AND ("status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("publish_at" <= "now"()) AND (("unlock_at" IS NULL) OR ("unlock_at" <= "now"())))));



CREATE POLICY "Authors and recipients can view read receipts" ON "public"."letter_reads" FOR SELECT TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
   FROM "public"."letters" "l"
  WHERE (("l"."id" = "letter_reads"."letter_id") AND ("l"."author_id" = ( SELECT "auth"."uid"() AS "uid")))))));



CREATE POLICY "Authors can create affirmation translations" ON "public"."affirmation_translations" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."affirmations" "a"
  WHERE (("a"."id" = "affirmation_translations"."affirmation_id") AND ("a"."created_by" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Authors can create letter translations" ON "public"."letter_translations" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."letters" "l"
  WHERE (("l"."id" = "letter_translations"."letter_id") AND ("l"."author_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Authors can delete affirmation translations" ON "public"."affirmation_translations" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."affirmations" "a"
  WHERE (("a"."id" = "affirmation_translations"."affirmation_id") AND ("a"."created_by" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Authors can delete affirmations" ON "public"."affirmations" FOR DELETE TO "authenticated" USING (("created_by" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Authors can delete letter translations" ON "public"."letter_translations" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."letters" "l"
  WHERE (("l"."id" = "letter_translations"."letter_id") AND ("l"."author_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Authors can delete letters" ON "public"."letters" FOR DELETE TO "authenticated" USING (("author_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Authors can update affirmation translations" ON "public"."affirmation_translations" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."affirmations" "a"
  WHERE (("a"."id" = "affirmation_translations"."affirmation_id") AND ("a"."created_by" = ( SELECT "auth"."uid"() AS "uid")))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."affirmations" "a"
  WHERE (("a"."id" = "affirmation_translations"."affirmation_id") AND ("a"."created_by" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Authors can update affirmations" ON "public"."affirmations" FOR UPDATE TO "authenticated" USING (("created_by" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ((("created_by" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id")));



CREATE POLICY "Authors can update letter translations" ON "public"."letter_translations" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."letters" "l"
  WHERE (("l"."id" = "letter_translations"."letter_id") AND ("l"."author_id" = ( SELECT "auth"."uid"() AS "uid")))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."letters" "l"
  WHERE (("l"."id" = "letter_translations"."letter_id") AND ("l"."author_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Authors can update letters" ON "public"."letters" FOR UPDATE TO "authenticated" USING (("author_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ((("author_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("recipient_id" <> ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id") AND "public"."is_space_member_for_user"("space_id", "recipient_id")));



CREATE POLICY "Creators can delete bucket items" ON "public"."bucket_list_items" FOR DELETE TO "authenticated" USING ((("created_by" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id")));



CREATE POLICY "Creators can delete memory translations" ON "public"."memory_translations" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."memories" "m"
  WHERE (("m"."id" = "memory_translations"."memory_id") AND ("m"."created_by" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("m"."space_id")))));



CREATE POLICY "Creators can delete their memories" ON "public"."memories" FOR DELETE TO "authenticated" USING (("public"."is_space_member"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Creators can edit their memories" ON "public"."memories" FOR UPDATE TO "authenticated" USING (("public"."is_space_member"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid")))) WITH CHECK (("public"."is_space_member"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM "public"."media_assets" "ma"
  WHERE (("ma"."id" = "memories"."media_asset_id") AND ("ma"."space_id" = "memories"."space_id") AND ("ma"."uploaded_by" = ( SELECT "auth"."uid"() AS "uid")) AND ("ma"."visibility" = 'shared'::"text"))))));



CREATE POLICY "Creators can update memory translations" ON "public"."memory_translations" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."memories" "m"
  WHERE (("m"."id" = "memory_translations"."memory_id") AND ("m"."created_by" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("m"."space_id"))))) WITH CHECK (("translated_by" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Creators can write memory translations" ON "public"."memory_translations" FOR INSERT TO "authenticated" WITH CHECK ((("translated_by" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM "public"."memories" "m"
  WHERE (("m"."id" = "memory_translations"."memory_id") AND ("m"."created_by" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("m"."space_id"))))));



CREATE POLICY "Creators or owner can delete events" ON "public"."events" FOR DELETE TO "authenticated" USING (("public"."is_space_member"("space_id") AND (("created_by" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_space_owner"("space_id"))));



CREATE POLICY "Creators or owners can delete albums" ON "public"."albums" FOR DELETE TO "authenticated" USING (("public"."is_space_member"("space_id") AND (("created_by" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_space_owner"("space_id"))));



CREATE POLICY "Members can add translations to visible events" ON "public"."event_translations" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."events" "e"
  WHERE (("e"."id" = "event_translations"."event_id") AND "public"."is_space_member"("e"."space_id") AND (("e"."created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("e"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("e"."publish_at" <= "now"())))))));



CREATE POLICY "Members can assign memories to albums" ON "public"."memory_albums" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."albums" "a"
     JOIN "public"."memories" "m" ON (("m"."id" = "memory_albums"."memory_id")))
  WHERE (("a"."id" = "memory_albums"."album_id") AND ("a"."space_id" = "m"."space_id") AND "public"."is_space_member"("a"."space_id")))));



CREATE POLICY "Members can create affirmations" ON "public"."affirmations" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_member"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Members can create albums" ON "public"."albums" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_member"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Members can create bucket items" ON "public"."bucket_list_items" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_member"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Members can create events" ON "public"."events" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_member"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Members can create letters" ON "public"."letters" FOR INSERT TO "authenticated" WITH CHECK ((("author_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("recipient_id" <> ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id") AND "public"."is_space_member_for_user"("space_id", "recipient_id")));



CREATE POLICY "Members can delete translations of visible events" ON "public"."event_translations" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."events" "e"
  WHERE (("e"."id" = "event_translations"."event_id") AND "public"."is_space_member"("e"."space_id") AND (("e"."created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("e"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("e"."publish_at" <= "now"())))))));



CREATE POLICY "Members can record their own openings" ON "public"."surprise_openings" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."surprise_is_open"("surprise_id")));



CREATE POLICY "Members can refresh machine translations" ON "public"."memory_translations" FOR UPDATE TO "authenticated" USING ((("origin" = 'machine'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."memories" "m"
  WHERE (("m"."id" = "memory_translations"."memory_id") AND "public"."is_space_member"("m"."space_id")))))) WITH CHECK ((("origin" = 'machine'::"text") AND ("translated_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Members can remove album assignments" ON "public"."memory_albums" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."albums" "a"
  WHERE (("a"."id" = "memory_albums"."album_id") AND "public"."is_space_member"("a"."space_id")))));



CREATE POLICY "Members can reorder album assignments" ON "public"."memory_albums" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."albums" "a"
  WHERE (("a"."id" = "memory_albums"."album_id") AND "public"."is_space_member"("a"."space_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."albums" "a"
     JOIN "public"."memories" "m" ON (("m"."id" = "memory_albums"."memory_id")))
  WHERE (("a"."id" = "memory_albums"."album_id") AND ("a"."space_id" = "m"."space_id") AND "public"."is_space_member"("a"."space_id")))));



CREATE POLICY "Members can store machine translations" ON "public"."memory_translations" FOR INSERT TO "authenticated" WITH CHECK ((("origin" = 'machine'::"text") AND ("translated_by" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM "public"."memories" "m"
  WHERE (("m"."id" = "memory_translations"."memory_id") AND "public"."is_space_member"("m"."space_id"))))));



CREATE POLICY "Members can update albums" ON "public"."albums" FOR UPDATE TO "authenticated" USING ("public"."is_space_member"("space_id")) WITH CHECK ("public"."is_space_member"("space_id"));



CREATE POLICY "Members can update bucket items" ON "public"."bucket_list_items" FOR UPDATE TO "authenticated" USING ("public"."is_space_member"("space_id")) WITH CHECK ("public"."is_space_member"("space_id"));



CREATE POLICY "Members can update translations of visible events" ON "public"."event_translations" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."events" "e"
  WHERE (("e"."id" = "event_translations"."event_id") AND "public"."is_space_member"("e"."space_id") AND (("e"."created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("e"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("e"."publish_at" <= "now"()))))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."events" "e"
  WHERE (("e"."id" = "event_translations"."event_id") AND "public"."is_space_member"("e"."space_id") AND (("e"."created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("e"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("e"."publish_at" <= "now"())))))));



CREATE POLICY "Members can update visible events" ON "public"."events" FOR UPDATE TO "authenticated" USING (("public"."is_space_member"("space_id") AND (("created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("publish_at" <= "now"()))))) WITH CHECK ("public"."is_space_member"("space_id"));



CREATE POLICY "Members can upload media" ON "public"."media_assets" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_member"("space_id") AND ("uploaded_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Members can upload memories" ON "public"."memories" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_member"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM "public"."media_assets" "ma"
  WHERE (("ma"."id" = "memories"."media_asset_id") AND ("ma"."space_id" = "memories"."space_id") AND ("ma"."uploaded_by" = ( SELECT "auth"."uid"() AS "uid")) AND ("ma"."visibility" = 'shared'::"text"))))));



CREATE POLICY "Members can view affirmation weeks" ON "public"."affirmation_weeks" FOR SELECT TO "authenticated" USING ("public"."is_space_member"("space_id"));



CREATE POLICY "Members can view album assignments" ON "public"."memory_albums" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."albums" "a"
  WHERE (("a"."id" = "memory_albums"."album_id") AND "public"."is_space_member"("a"."space_id")))));



CREATE POLICY "Members can view albums" ON "public"."albums" FOR SELECT TO "authenticated" USING ("public"."is_space_member"("space_id"));



CREATE POLICY "Members can view bucket list" ON "public"."bucket_list_items" FOR SELECT TO "authenticated" USING ("public"."is_space_member"("space_id"));



CREATE POLICY "Members can view eligible affirmation translations" ON "public"."affirmation_translations" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."affirmations" "a"
  WHERE (("a"."id" = "affirmation_translations"."affirmation_id") AND "public"."is_space_member"("a"."space_id") AND (("a"."created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("a"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("a"."publish_at" <= "now"()) AND (("a"."expires_at" IS NULL) OR ("a"."expires_at" > "now"()))))))));



CREATE POLICY "Members can view game progress" ON "public"."game_progress" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."games" "g"
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("g"."id" = "game_progress"."game_id") AND "public"."is_space_member"("s"."space_id")))));



CREATE POLICY "Members can view home update translations" ON "public"."home_update_translations" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."home_updates" "h"
  WHERE (("h"."id" = "home_update_translations"."home_update_id") AND "public"."is_space_member"("h"."space_id") AND ("public"."is_space_owner"("h"."space_id") OR (("h"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("h"."publish_at" <= "now"()) AND (("h"."expires_at" IS NULL) OR ("h"."expires_at" > "now"()))))))));



CREATE POLICY "Members can view media" ON "public"."media_assets" FOR SELECT TO "authenticated" USING (("public"."is_space_member"("space_id") AND (("visibility" = 'shared'::"text") OR ("uploaded_by" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_media_revealed"("id"))));



CREATE POLICY "Members can view memberships" ON "public"."space_memberships" FOR SELECT TO "authenticated" USING ("public"."is_space_member"("space_id"));



CREATE POLICY "Members can view memory translations" ON "public"."memory_translations" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."memories" "m"
  WHERE (("m"."id" = "memory_translations"."memory_id") AND "public"."is_space_member"("m"."space_id")))));



CREATE POLICY "Members can view open surprise translations" ON "public"."surprise_translations" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_translations"."surprise_id") AND "public"."is_space_member"("s"."space_id") AND ("public"."is_space_owner"("s"."space_id") OR "public"."surprise_is_open"("s"."id"))))));



CREATE POLICY "Members can view open surprises" ON "public"."surprises" FOR SELECT TO "authenticated" USING (("public"."is_space_member"("space_id") AND ("public"."is_space_owner"("space_id") OR "public"."surprise_is_open"("id"))));



CREATE POLICY "Members can view openings" ON "public"."surprise_openings" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_openings"."surprise_id") AND "public"."is_space_member"("s"."space_id")))));



CREATE POLICY "Members can view permitted moods" ON "public"."mood_checkins" FOR SELECT TO "authenticated" USING (("public"."is_space_member"("space_id") AND (("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("visibility" = 'shared'::"text"))));



CREATE POLICY "Members can view profiles" ON "public"."profiles" FOR SELECT TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."are_space_members"("user_id")));



CREATE POLICY "Members can view published affirmations" ON "public"."affirmations" FOR SELECT TO "authenticated" USING (("public"."is_space_member"("space_id") AND (("created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("publish_at" <= "now"()) AND (("expires_at" IS NULL) OR ("expires_at" > "now"()))))));



CREATE POLICY "Members can view published games" ON "public"."games" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "games"."surprise_id") AND "public"."is_space_member"("s"."space_id") AND ("public"."is_space_owner"("s"."space_id") OR ("public"."surprise_is_open"("s"."id") AND ("games"."status" = 'published'::"text")))))));



CREATE POLICY "Members can view published home updates" ON "public"."home_updates" FOR SELECT TO "authenticated" USING (("public"."is_space_member"("space_id") AND ("public"."is_space_owner"("space_id") OR (("status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("publish_at" <= "now"()) AND (("expires_at" IS NULL) OR ("expires_at" > "now"()))))));



CREATE POLICY "Members can view revealed surprise items" ON "public"."surprise_items" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_items"."surprise_id") AND "public"."is_space_member"("s"."space_id") AND ("public"."is_space_owner"("s"."space_id") OR ("public"."surprise_is_open"("s"."id") AND ("surprise_items"."status" = 'published'::"text") AND (("surprise_items"."reveal_at" IS NULL) OR ("surprise_items"."reveal_at" <= "now"()))))))));



CREATE POLICY "Members can view revealed surprise translations" ON "public"."surprise_item_translations" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."surprise_items" "i"
     JOIN "public"."surprises" "s" ON (("s"."id" = "i"."surprise_id")))
  WHERE (("i"."id" = "surprise_item_translations"."surprise_item_id") AND "public"."is_space_member"("s"."space_id") AND ("public"."is_space_owner"("s"."space_id") OR ("public"."surprise_is_open"("s"."id") AND ("i"."status" = 'published'::"text") AND (("i"."reveal_at" IS NULL) OR ("i"."reveal_at" <= "now"()))))))));



CREATE POLICY "Members can view shared memories" ON "public"."memories" FOR SELECT TO "authenticated" USING ("public"."is_space_member"("space_id"));



CREATE POLICY "Members can view their space" ON "public"."couple_spaces" FOR SELECT TO "authenticated" USING ("public"."is_space_member"("id"));



CREATE POLICY "Members can view translations of visible events" ON "public"."event_translations" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."events" "e"
  WHERE (("e"."id" = "event_translations"."event_id") AND "public"."is_space_member"("e"."space_id") AND (("e"."created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("e"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("e"."publish_at" <= "now"())))))));



CREATE POLICY "Members can view unlocked clues" ON "public"."game_clues" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."games" "g"
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("g"."id" = "game_clues"."game_id") AND "public"."is_space_member"("s"."space_id") AND ("public"."is_space_owner"("s"."space_id") OR ("public"."surprise_is_open"("s"."id") AND ("g"."status" = 'published'::"text") AND (("game_clues"."unlock_at" IS NULL) OR ("game_clues"."unlock_at" <= "now"()))))))));



CREATE POLICY "Members can view visible events" ON "public"."events" FOR SELECT TO "authenticated" USING (("public"."is_space_member"("space_id") AND (("created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (("status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("publish_at" <= "now"())))));



CREATE POLICY "Owner can add memberships" ON "public"."space_memberships" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_owner"("space_id") AND ("role" = 'partner'::"text")));



CREATE POLICY "Owner can create clues" ON "public"."game_clues" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."games" "g"
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("g"."id" = "game_clues"."game_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can create games" ON "public"."games" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "games"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can create home update translations" ON "public"."home_update_translations" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."home_updates" "h"
  WHERE (("h"."id" = "home_update_translations"."home_update_id") AND "public"."is_space_owner"("h"."space_id")))));



CREATE POLICY "Owner can create home updates" ON "public"."home_updates" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_owner"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Owner can create surprise item translations" ON "public"."surprise_item_translations" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."surprise_items" "i"
     JOIN "public"."surprises" "s" ON (("s"."id" = "i"."surprise_id")))
  WHERE (("i"."id" = "surprise_item_translations"."surprise_item_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can create surprise items" ON "public"."surprise_items" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_items"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can create surprise translations" ON "public"."surprise_translations" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_translations"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can create surprises" ON "public"."surprises" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_space_owner"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Owner can delete clues" ON "public"."game_clues" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."games" "g"
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("g"."id" = "game_clues"."game_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can delete games" ON "public"."games" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "games"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can delete home update translations" ON "public"."home_update_translations" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."home_updates" "h"
  WHERE (("h"."id" = "home_update_translations"."home_update_id") AND "public"."is_space_owner"("h"."space_id")))));



CREATE POLICY "Owner can delete home updates" ON "public"."home_updates" FOR DELETE TO "authenticated" USING ("public"."is_space_owner"("space_id"));



CREATE POLICY "Owner can delete surprise item translations" ON "public"."surprise_item_translations" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."surprise_items" "i"
     JOIN "public"."surprises" "s" ON (("s"."id" = "i"."surprise_id")))
  WHERE (("i"."id" = "surprise_item_translations"."surprise_item_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can delete surprise items" ON "public"."surprise_items" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_items"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can delete surprise translations" ON "public"."surprise_translations" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_translations"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can delete surprises" ON "public"."surprises" FOR DELETE TO "authenticated" USING ("public"."is_space_owner"("space_id"));



CREATE POLICY "Owner can manage clue answers" ON "public"."game_clue_answers" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM (("public"."game_clues" "c"
     JOIN "public"."games" "g" ON (("g"."id" = "c"."game_id")))
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("c"."id" = "game_clue_answers"."clue_id") AND "public"."is_space_owner"("s"."space_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM (("public"."game_clues" "c"
     JOIN "public"."games" "g" ON (("g"."id" = "c"."game_id")))
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("c"."id" = "game_clue_answers"."clue_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can remove partner membership" ON "public"."space_memberships" FOR DELETE TO "authenticated" USING (("public"."is_space_owner"("space_id") AND ("role" = 'partner'::"text")));



CREATE POLICY "Owner can update clues" ON "public"."game_clues" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."games" "g"
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("g"."id" = "game_clues"."game_id") AND "public"."is_space_owner"("s"."space_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."games" "g"
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("g"."id" = "game_clues"."game_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can update games" ON "public"."games" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "games"."surprise_id") AND "public"."is_space_owner"("s"."space_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "games"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can update home update translations" ON "public"."home_update_translations" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."home_updates" "h"
  WHERE (("h"."id" = "home_update_translations"."home_update_id") AND "public"."is_space_owner"("h"."space_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."home_updates" "h"
  WHERE (("h"."id" = "home_update_translations"."home_update_id") AND "public"."is_space_owner"("h"."space_id")))));



CREATE POLICY "Owner can update home updates" ON "public"."home_updates" FOR UPDATE TO "authenticated" USING ("public"."is_space_owner"("space_id")) WITH CHECK (("public"."is_space_owner"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Owner can update space" ON "public"."couple_spaces" FOR UPDATE TO "authenticated" USING ("public"."is_space_owner"("id")) WITH CHECK ("public"."is_space_owner"("id"));



CREATE POLICY "Owner can update surprise item translations" ON "public"."surprise_item_translations" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."surprise_items" "i"
     JOIN "public"."surprises" "s" ON (("s"."id" = "i"."surprise_id")))
  WHERE (("i"."id" = "surprise_item_translations"."surprise_item_id") AND "public"."is_space_owner"("s"."space_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."surprise_items" "i"
     JOIN "public"."surprises" "s" ON (("s"."id" = "i"."surprise_id")))
  WHERE (("i"."id" = "surprise_item_translations"."surprise_item_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can update surprise items" ON "public"."surprise_items" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_items"."surprise_id") AND "public"."is_space_owner"("s"."space_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_items"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can update surprise translations" ON "public"."surprise_translations" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_translations"."surprise_id") AND "public"."is_space_owner"("s"."space_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."surprises" "s"
  WHERE (("s"."id" = "surprise_translations"."surprise_id") AND "public"."is_space_owner"("s"."space_id")))));



CREATE POLICY "Owner can update surprises" ON "public"."surprises" FOR UPDATE TO "authenticated" USING ("public"."is_space_owner"("space_id")) WITH CHECK (("public"."is_space_owner"("space_id") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Recipients can mark letters as read" ON "public"."letter_reads" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM "public"."letters" "l"
  WHERE (("l"."id" = "letter_reads"."letter_id") AND ("l"."recipient_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("l"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("l"."publish_at" <= "now"()) AND (("l"."unlock_at" IS NULL) OR ("l"."unlock_at" <= "now"())))))));



CREATE POLICY "Uploaders can delete media metadata" ON "public"."media_assets" FOR DELETE TO "authenticated" USING (("public"."is_space_member"("space_id") AND ("uploaded_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Uploaders can update media metadata" ON "public"."media_assets" FOR UPDATE TO "authenticated" USING (("public"."is_space_member"("space_id") AND ("uploaded_by" = ( SELECT "auth"."uid"() AS "uid")))) WITH CHECK (("public"."is_space_member"("space_id") AND ("uploaded_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Users can create their own game progress" ON "public"."game_progress" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM ("public"."games" "g"
     JOIN "public"."surprises" "s" ON (("s"."id" = "g"."surprise_id")))
  WHERE (("g"."id" = "game_progress"."game_id") AND "public"."is_space_member"("s"."space_id") AND ("g"."status" = 'published'::"text"))))));



CREATE POLICY "Users can create their own location" ON "public"."member_locations" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id")));



CREATE POLICY "Users can create their own moods" ON "public"."mood_checkins" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id")));



CREATE POLICY "Users can create their own preferences" ON "public"."user_preferences" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can delete their own location" ON "public"."member_locations" FOR DELETE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can delete their own moods" ON "public"."mood_checkins" FOR DELETE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update their own game progress" ON "public"."game_progress" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update their own location" ON "public"."member_locations" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id")));



CREATE POLICY "Users can update their own moods" ON "public"."mood_checkins" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("space_id")));



CREATE POLICY "Users can update their own preferences" ON "public"."user_preferences" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update their own profile" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view eligible letter translations" ON "public"."letter_translations" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."letters" "l"
  WHERE (("l"."id" = "letter_translations"."letter_id") AND (("l"."author_id" = ( SELECT "auth"."uid"() AS "uid")) OR (("l"."recipient_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."is_space_member"("l"."space_id") AND ("l"."status" = ANY (ARRAY['scheduled'::"text", 'published'::"text"])) AND ("l"."publish_at" <= "now"()) AND (("l"."unlock_at" IS NULL) OR ("l"."unlock_at" <= "now"()))))))));



CREATE POLICY "Users can view their own location" ON "public"."member_locations" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view their own preferences" ON "public"."user_preferences" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."affirmation_translations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."affirmation_weeks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."affirmations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."albums" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."bucket_list_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."couple_spaces" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_translations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."game_clue_answers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."game_clues" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."game_progress" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."games" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."home_update_translations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."home_updates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."letter_reads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."letter_translations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."letters" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."media_assets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."member_locations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."memories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."memory_albums" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."memory_translations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."mood_checkins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."space_memberships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."surprise_item_translations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."surprise_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."surprise_openings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."surprise_translations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."surprises" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_preferences" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."are_space_members"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."are_space_members"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."are_space_members"("p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."assert_media_in_space"("p_media_id" "uuid", "p_space_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."assert_media_in_space"("p_media_id" "uuid", "p_space_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."can_view_media"("p_media_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."can_view_media"("p_media_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_view_media"("p_media_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_cover_media_space"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_cover_media_space"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_event_timezone"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_event_timezone"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_home_update_media_space"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_home_update_media_space"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_surprise_item_media_space"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_surprise_item_media_space"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_surprise_parent"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_surprise_parent"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_surprise_references"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_surprise_references"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."delete_my_account"("p_delete_content" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."delete_my_account"("p_delete_content" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."delete_my_account"("p_delete_content" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."enforce_two_member_space"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."enforce_two_member_space"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_together_distance"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_together_distance"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_together_distance"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."guard_bucket_list_edits"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."guard_bucket_list_edits"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_media_revealed"("p_media_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_media_revealed"("p_media_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_media_revealed"("p_media_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_space_member"("p_space_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_space_member"("p_space_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_space_member"("p_space_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_space_member_for_user"("p_space_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_space_member_for_user"("p_space_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_space_member_for_user"("p_space_id" "uuid", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_space_owner"("p_space_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_space_owner"("p_space_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_space_owner"("p_space_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_sealed_letters"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_sealed_letters"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."list_sealed_letters"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_wrapped_presents"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_wrapped_presents"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."list_wrapped_presents"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."lock_ownership_columns"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."lock_ownership_columns"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."media_original_path"("p_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."media_original_path"("p_name" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."media_original_path"("p_name" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."only_boolean_values"("p" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."only_boolean_values"("p" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."only_boolean_values"("p" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."path_space_id"("p_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."path_space_id"("p_name" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."path_space_id"("p_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_letter"("p_letter_id" "uuid", "p_space_id" "uuid", "p_recipient_id" "uuid", "p_letter_type" "text", "p_category" "text", "p_status" "text", "p_publish_at" timestamp with time zone, "p_unlock_at" timestamp with time zone, "p_source_locale" "text", "p_title" "text", "p_body" "text", "p_translation" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_letter"("p_letter_id" "uuid", "p_space_id" "uuid", "p_recipient_id" "uuid", "p_letter_type" "text", "p_category" "text", "p_status" "text", "p_publish_at" timestamp with time zone, "p_unlock_at" timestamp with time zone, "p_source_locale" "text", "p_title" "text", "p_body" "text", "p_translation" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."save_letter"("p_letter_id" "uuid", "p_space_id" "uuid", "p_recipient_id" "uuid", "p_letter_type" "text", "p_category" "text", "p_status" "text", "p_publish_at" timestamp with time zone, "p_unlock_at" timestamp with time zone, "p_source_locale" "text", "p_title" "text", "p_body" "text", "p_translation" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."surprise_is_open"("p_surprise_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."surprise_is_open"("p_surprise_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."surprise_is_open"("p_surprise_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."weekly_affirmation"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."weekly_affirmation"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."weekly_affirmation"() TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."affirmation_translations" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."affirmation_translations" TO "authenticated";
GRANT ALL ON TABLE "public"."affirmation_translations" TO "service_role";



GRANT ALL ON TABLE "public"."affirmation_weeks" TO "service_role";
GRANT SELECT ON TABLE "public"."affirmation_weeks" TO "authenticated";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."affirmations" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."affirmations" TO "authenticated";
GRANT ALL ON TABLE "public"."affirmations" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."albums" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."albums" TO "authenticated";
GRANT ALL ON TABLE "public"."albums" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."bucket_list_items" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."bucket_list_items" TO "authenticated";
GRANT ALL ON TABLE "public"."bucket_list_items" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN ON TABLE "public"."couple_spaces" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN ON TABLE "public"."couple_spaces" TO "authenticated";
GRANT ALL ON TABLE "public"."couple_spaces" TO "service_role";



GRANT UPDATE("name") ON TABLE "public"."couple_spaces" TO "authenticated";



GRANT UPDATE("together_since") ON TABLE "public"."couple_spaces" TO "authenticated";



GRANT UPDATE("distance_unit") ON TABLE "public"."couple_spaces" TO "authenticated";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."event_translations" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."event_translations" TO "authenticated";
GRANT ALL ON TABLE "public"."event_translations" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."events" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."events" TO "authenticated";
GRANT ALL ON TABLE "public"."events" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."game_clue_answers" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."game_clue_answers" TO "authenticated";
GRANT ALL ON TABLE "public"."game_clue_answers" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."game_clues" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."game_clues" TO "authenticated";
GRANT ALL ON TABLE "public"."game_clues" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."game_progress" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."game_progress" TO "authenticated";
GRANT ALL ON TABLE "public"."game_progress" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."games" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."games" TO "authenticated";
GRANT ALL ON TABLE "public"."games" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."home_update_translations" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."home_update_translations" TO "authenticated";
GRANT ALL ON TABLE "public"."home_update_translations" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."home_updates" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."home_updates" TO "authenticated";
GRANT ALL ON TABLE "public"."home_updates" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."letter_reads" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."letter_reads" TO "authenticated";
GRANT ALL ON TABLE "public"."letter_reads" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."letter_translations" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."letter_translations" TO "authenticated";
GRANT ALL ON TABLE "public"."letter_translations" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."letters" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."letters" TO "authenticated";
GRANT ALL ON TABLE "public"."letters" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."media_assets" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."media_assets" TO "authenticated";
GRANT ALL ON TABLE "public"."media_assets" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."member_locations" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."member_locations" TO "authenticated";
GRANT ALL ON TABLE "public"."member_locations" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."memories" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."memories" TO "authenticated";
GRANT ALL ON TABLE "public"."memories" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."memory_albums" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."memory_albums" TO "authenticated";
GRANT ALL ON TABLE "public"."memory_albums" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."memory_translations" TO "authenticated";
GRANT ALL ON TABLE "public"."memory_translations" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."mood_checkins" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."mood_checkins" TO "authenticated";
GRANT ALL ON TABLE "public"."mood_checkins" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."profiles" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."space_memberships" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."space_memberships" TO "authenticated";
GRANT ALL ON TABLE "public"."space_memberships" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."surprise_item_translations" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."surprise_item_translations" TO "authenticated";
GRANT ALL ON TABLE "public"."surprise_item_translations" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."surprise_items" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."surprise_items" TO "authenticated";
GRANT ALL ON TABLE "public"."surprise_items" TO "service_role";



GRANT SELECT,INSERT,MAINTAIN ON TABLE "public"."surprise_openings" TO "authenticated";
GRANT ALL ON TABLE "public"."surprise_openings" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."surprise_translations" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."surprise_translations" TO "authenticated";
GRANT ALL ON TABLE "public"."surprise_translations" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."surprises" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."surprises" TO "authenticated";
GRANT ALL ON TABLE "public"."surprises" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."user_preferences" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."user_preferences" TO "authenticated";
GRANT ALL ON TABLE "public"."user_preferences" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







