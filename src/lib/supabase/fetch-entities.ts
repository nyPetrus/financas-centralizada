import type { SupabaseClient } from "@supabase/supabase-js";
import { entityDefaults, NO_DEFAULTS } from "@/lib/rules";
import { fetchAllPages } from "./fetch-pages";
import { fetchRules } from "./fetch-rules";
import type { Entity, Rule } from "./types";

type EntityRow = Omit<Entity, "inherited_names"> & { entity_names: { name: string }[] };

/**
 * Every entity by name, with its inherited names (entity_names) and what its
 * "if the entity is" rule fills in. Pass `rules` when they're already loaded.
 */
export async function fetchEntities(supabase: SupabaseClient, rules?: Rule[]): Promise<Entity[]> {
  const [rows, allRules] = await Promise.all([
    fetchAllPages<EntityRow>((from, to) =>
      supabase
        .from("entities")
        .select("*, entity_names(name)")
        .order("name")
        .order("id")
        .order("name", { referencedTable: "entity_names" })
        .range(from, to),
    ),
    rules ?? fetchRules(supabase),
  ]);
  const defaults = entityDefaults(allRules);
  return rows.map(({ entity_names, ...entity }) => ({
    ...entity,
    ...(defaults.get(entity.id) ?? NO_DEFAULTS),
    inherited_names: entity_names.map(({ name }) => name),
  }));
}
