-- Our Little World: daytime finds in the Moonlit Grove.
--
-- Until now the Grove's three finds (glow-mushroom, firefly-jar, moonstone)
-- came out only in the evening or at night, so a daytime visit had nothing
-- to find. Two more join them:
--
--   heart-leaf  common    any time of day   among the roots or on the stump
--   dragonfly   uncommon  day and evening   by the stream
--
-- Data only: world_today_grove_find() already draws from every Grove row
-- (weighted, one a day, the same for both of you), heartwood_find() checks
-- spot and phase from the row, and the counters (grove_discoveries,
-- night_finds), grove-wanderer and the Grove's growth source count any of
-- them. The weights give a find that can be picked up by day on about half
-- of all days (36 of 77). Rewards follow the Grove's (20261231120000).
--
-- No live world has a Heartwood yet (it opens with the Grove), so no
-- world's find for today changes.

insert into public.world_discoveries (id, location_id, rarity, spots, phases, reward, seed, weight, sort, requirement) values
  ('heart-leaf', 'grove', 'common',   array['roots', 'stump'], array['day', 'evening', 'night'], '{"dew": 15, "xp": 15}', null, 22, 23, '{}'),
  ('dragonfly',  'grove', 'uncommon', array['stream'],         array['day', 'evening'],          '{"dew": 20, "xp": 20}', null, 14, 24, '{}');
