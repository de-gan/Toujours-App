-- P2-9: drop the weekly affirmation, superseded by the daily one
-- (affirmation_days and daily_affirmation(), 20261216120000).
--
-- Safe once no deployed code calls weekly_affirmation(): main stopped at
-- a446998 (2026-12-13). Nothing in the database refers to either object
-- (checked: no functions, views, foreign keys into the table, or
-- Realtime publication). Plain drops, no cascade: if something did depend
-- on them, this fails instead of taking it along.

drop function public.weekly_affirmation();
drop table public.affirmation_weeks;
