import type { Entity } from "@/lib/supabase/types";
import { comparisonKey } from "@/lib/text-match";

/** The inherited names that say more than the entity's own. */
export function extraNames(entity: Entity): string[] {
  const own = comparisonKey(entity.name);
  return entity.inherited_names.filter((name) => name !== own);
}
