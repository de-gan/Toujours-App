import "server-only";

/**
 * The catalog tables, read as the member (they are readable by any signed-in
 * person: rules aren't secret). Eighteen small reads, side by side with
 * world_state(); a table that fails to read leaves its part empty, so the
 * garden still draws and the database still decides every action.
 */
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";
import { parseCatalog, type WorldCatalog } from "../catalog";

export async function loadWorldCatalog(supabase: Supabase): Promise<WorldCatalog> {
  const results = await Promise.all([
    supabase.from("world_species").select("id, category, rarity, seed_cost, plot_kinds, stages, care_per_water, requirement, sort"),
    supabase.from("world_decor_types").select("id, category, rarity, cost, requirement, sort"),
    supabase.from("world_plots").select("id, kind, capacity, requirement"),
    supabase.from("world_decor_slots").select("id, accepts, requirement"),
    supabase.from("world_discoveries").select("id, location_id, rarity, phases, reward, requirement, seed, sort"),
    supabase.from("world_achievements").select("id, counter, threshold, reward, secret, sort, category"),
    supabase.from("world_levels").select("level, xp_required, reward"),
    supabase.from("world_locations").select("id, requirement, sort"),
    supabase.from("world_minigames").select("id, reward, sort"),
    supabase.from("world_cosmetics").select("id, slot, cost, requirement, sort, rooms"),
    supabase.from("world_celestials").select("id, rarity, reward, sort"),
    supabase.from("world_challenge_templates").select("id, metric, target, reward"),
    supabase.from("world_rooms").select("id, requirement, surfaces, reward, sort, grid, actions"),
    supabase.from("world_house_projects").select("id, area, category, step, cost, hours, requirement, reward, sort"),
    supabase.from("world_furnishing_types").select("id, category, layer, w, d, backed, tall, flip, surfaces, glow, materials, rooms, cost, requirement, sort, actions, vessel, features"),
    supabase.from("world_swatches").select("id, family, requirement, sort"),
    supabase.from("world_bouquets").select("id, rarity, rule, reward, secret, sort"),
    supabase.from("world_house_keepsakes").select("id, room, requirement, min_species, reward, sort"),
  ]);
  for (const result of results) {
    if (result.error) logError("world", result.error);
  }
  const [species, decorations, plots, slots, discoveries, achievements, levels, locations, minigames, cosmetics, celestials, challenges, rooms, projects, furnishings, swatches, bouquets, keepsakes] =
    results.map((result) => result.data);
  return parseCatalog({
    species, decorations, plots, slots, discoveries, achievements, levels, locations, minigames, cosmetics, celestials, challenges, rooms, projects, furnishings, swatches, bouquets, keepsakes,
  });
}
