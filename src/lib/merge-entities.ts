import { comparisonKey } from "@/lib/text-match";
import type { Entity } from "@/lib/supabase/types";

// What merging entities into one suggests and keeps. Free of the database so
// it can be tested; merge_entities (migration 0028) does the merge itself.

export type EntityDefaults = Pick<Entity, "category_id" | "class_id" | "autonomy">;

const NO_DEFAULTS: EntityDefaults = { category_id: null, class_id: null, autonomy: null };

/** The name of the entity with the most transactions. */
export function suggestedName(entities: Entity[], transactionCounts: Record<string, number>): string {
  const count = (entity: Entity) => transactionCounts[entity.id] ?? 0;
  return entities.reduce((best, entity) => (count(entity) > count(best) ? entity : best)).name;
}

/** The defaults, when every entity that has some has the same ones. */
export function sharedDefaults(entities: Entity[]): EntityDefaults {
  const defaults = entities
    .map(({ category_id, class_id, autonomy }) => ({ category_id, class_id, autonomy }))
    .filter(({ category_id, autonomy }) => category_id || autonomy);
  const distinct = new Set(defaults.map((item) => JSON.stringify(item)));
  return distinct.size === 1 ? defaults[0] : NO_DEFAULTS;
}

/**
 * Every name the entities are recognized by: the current one, the bank's and
 * the inherited ones. The rules find the merged entity by any of them.
 */
export function namesToInherit(entities: Entity[]): string[] {
  const names = entities.flatMap((entity) => [
    comparisonKey(entity.name),
    ...(entity.source_name ? [entity.source_name] : []),
    ...entity.inherited_names,
  ]);
  return [...new Set(names)];
}
