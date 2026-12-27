import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entity } from "./types";

/**
 * Every entity by name, with its recognition texts (entity_patterns) folded
 * into `patterns`. Paged: see PITFALLS.md.
 */
export async function fetchEntities(supabase: SupabaseClient): Promise<Entity[]> {
  const pageSize = 1000;
  const rows: Entity[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("entities")
      .select("*, entity_patterns(text, check_type)")
      .order("name")
      .order("id")
      .order("text", { referencedTable: "entity_patterns" })
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);

    rows.push(...(data ?? []).map(({ entity_patterns, ...entity }) => ({ ...entity, patterns: entity_patterns }) as Entity));

    if (!data || data.length < pageSize) break;
  }

  return rows;
}
