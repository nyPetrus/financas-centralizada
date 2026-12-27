import { CHECK_TYPES } from "@/lib/check-types";
import type { Autonomy, Entity, MappedDescription, Transaction } from "@/lib/supabase/types";

// The one rule for automatic classification, kept free of the database so it
// can be tested. See the transaction-description-rules skill.

type CheckType = MappedDescription["check_type"];

export function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

function textMatches(description: string, text: string, checkType: CheckType) {
  if (checkType === "equal_to") return description === text;
  if (checkType === "starts_with") return description.startsWith(text);
  return description.includes(text);
}

type Matcher<T> = { text: string; checkType: CheckType; target: T };

// The target of the most specific matcher: the best check type, then the
// longest text. Null when nothing matches.
function findBestMatch<T>(description: string, matchers: Matcher<T>[]): T | null {
  const normalized = normalizeText(description);
  let best: Matcher<T> | null = null;
  for (const matcher of matchers) {
    if (!matcher.text || !textMatches(normalized, matcher.text, matcher.checkType)) continue;
    if (best) {
      const priority = CHECK_TYPES.indexOf(matcher.checkType) - CHECK_TYPES.indexOf(best.checkType);
      if (priority > 0 || (priority === 0 && matcher.text.length <= best.text.length)) continue;
    }
    best = matcher;
  }
  return best?.target ?? null;
}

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
 * - An empty entity gets the active entity whose text matches.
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
): Map<string, ClassificationPatch> {
  const activeEntities = entities.filter((entity) => entity.is_active);
  const activeEntitiesById = new Map(activeEntities.map((entity) => [entity.id, entity]));
  const entityMatchers = activeEntities.flatMap((entity) =>
    entity.patterns.map((pattern) => ({
      text: normalizeText(pattern.text),
      checkType: pattern.check_type,
      target: entity,
    })),
  );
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
      : findBestMatch(transaction.description, entityMatchers);
    if (entity && !transaction.entity_id) patch.entity_id = entity.id;

    if (!transaction.category_id) {
      const source = entity?.category_id ? entity : findBestMatch(transaction.description, ruleMatchers);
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
