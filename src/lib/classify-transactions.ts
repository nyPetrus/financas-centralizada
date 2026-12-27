import { entityMatchers } from "@/lib/entity-rules";
import { comparisonKey, findBestMatch, normalizeText } from "@/lib/text-match";
import type { Autonomy, Entity, MappedDescription, Transaction } from "@/lib/supabase/types";

// The one rule for automatic classification, kept free of the database so it
// can be tested. See the transaction-description-rules skill.

export type ClassifiableTransaction = Pick<
  Transaction,
  "id" | "description" | "entity_id" | "category_id" | "autonomy"
>;

// Only the fields to fill in; the ones left out stay as they are.
export type ClassificationPatch = {
  entity_id?: string;
  category_id?: string;
  class_id?: string | null;
  autonomy?: Autonomy;
};

/**
 * What to fill in on each transaction, by id. Transactions with nothing to
 * fill in are left out.
 *
 * - An empty entity gets the active entity whose text matches or, without one,
 *   the one a naming rule found (`entityByTransaction`, see entity-rules.ts).
 * - An empty category gets the entity's default (category and class). When the
 *   entity has none, or there is no entity, the description rules decide.
 * - The entity's default autonomy applies only along with a new category, so
 *   an already classified transaction keeps the autonomy it has.
 * - Whatever is already filled in never changes.
 */
export function classifyTransactions(
  transactions: ClassifiableTransaction[],
  entities: Entity[],
  rules: MappedDescription[],
  entityByTransaction: ReadonlyMap<string, Entity> = new Map(),
): Map<string, ClassificationPatch> {
  const activeEntitiesById = new Map(
    entities.filter((entity) => entity.is_active).map((entity) => [entity.id, entity]),
  );
  const matchers = entityMatchers(entities);
  const ruleMatchers = rules.map((rule) => ({
    text: normalizeText(rule.description),
    checkType: rule.check_type,
    target: rule,
  }));

  const patches = new Map<string, ClassificationPatch>();
  for (const transaction of transactions) {
    const patch: ClassificationPatch = {};

    const entity = transaction.entity_id
      ? (activeEntitiesById.get(transaction.entity_id) ?? null)
      : (findBestMatch(comparisonKey(transaction.description), matchers) ??
        entityByTransaction.get(transaction.id) ??
        null);
    if (entity && !transaction.entity_id) patch.entity_id = entity.id;

    if (!transaction.category_id) {
      const source = entity?.category_id ? entity : findBestMatch(normalizeText(transaction.description), ruleMatchers);
      if (source?.category_id) {
        patch.category_id = source.category_id;
        patch.class_id = source.class_id;
        if (entity?.autonomy && !transaction.autonomy) patch.autonomy = entity.autonomy;
      }
    }

    if (Object.keys(patch).length > 0) patches.set(transaction.id, patch);
  }
  return patches;
}

export type Classification = Pick<Transaction, "category_id" | "class_id" | "autonomy">;

// What picking an entity in a form does to the fields next to it: fills in
// the empty ones from its defaults and leaves the rest alone.
export function withEntityDefaults(current: Classification, entity: Entity | null): Classification {
  if (!entity?.category_id) return current;
  if (!current.category_id) {
    return {
      category_id: entity.category_id,
      class_id: entity.class_id,
      autonomy: current.autonomy ?? entity.autonomy,
    };
  }
  if (current.category_id === entity.category_id && !current.class_id) {
    return { ...current, class_id: entity.class_id };
  }
  return current;
}
