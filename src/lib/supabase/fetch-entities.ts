import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entity } from "./types";

/**
 * Every entity by name, with its recognition texts (entity_patterns) folded
 * into `patterns` and its
 * inherited names (entity_names) into `inherited_names`. Paged: see PITFALLS.md.
 */
export async function fetchEntities(supabase: SupabaseClient): Promise<Entity[]> {
  const pageSize = 1000;
  const rows: Entity[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("entities")
      .select("*, entity_patterns(text, check_type), entity_names(name)")
      .order("name")
      .order("id")
      .order("text", { referencedTable: "entity_patterns" })
      .order("name", { referencedTable: "entity_names" })
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);

    for (const { entity_patterns, entity_names, ...entity } of data ?? []) {
      rows.push({
        ...entity,
        patterns: entity_patterns,
        inherited_names: entity_names.map(({ name }: { name: string }) => name),
      } as Entity);
    }

    if (!data || data.length < pageSize) break;
  }

  return rows;
}
