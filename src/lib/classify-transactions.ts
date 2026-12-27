import { EntityNamer, nameAfter } from "@/lib/entity-names";
import { classifyFollowUps, isFollowUp } from "@/lib/match-original";
import { bestMatch, compileRules, matchRule, type CompiledRule, type RuleMatch } from "@/lib/rules";
import { comparisonKey } from "@/lib/text-match";
import type { Autonomy, Entity, Rule, Transaction } from "@/lib/supabase/types";

// The one place that decides what fills in a transaction, kept free of the
// database so it can be tested. The rule dialog's preview uses it too, so both
// give the same numbers. See the transaction-description-rules skill.

export type ClassifiableTransaction = Pick<
  Transaction,
  "id" | "account_id" | "date" | "description" | "amount" | "entity_id" | "category_id" | "class_id" | "autonomy"
>;

// Only the fields to fill in; the ones left out stay as they are. Each comes
// with the rule that gave it, or FROM_ORIGINAL (match-original.ts).
export type ClassificationPatch = {
  entity_id?: string;
  entity_filled_by?: string;
  category_id?: string;
  category_filled_by?: string;
  class_id?: string | null;
  class_filled_by?: string | null;
  autonomy?: Autonomy;
  autonomy_filled_by?: string;
};

export const pairKey = (categoryId: string, classId: string) => `${categoryId} ${classId}`;

export type ClassificationInput = {
  /** The transactions to fill in. */
  pending: ClassifiableTransaction[];
  /** Those that a pending refund or tax can belong to; may include pending ones. */
  nearby: ClassifiableTransaction[];
  rules: Rule[];
  entities: Entity[];
  creditCardIds: ReadonlySet<string>;
  /** The classes of each category, as pairKey. */
  categoryClasses: ReadonlySet<string>;
  userId: string;
  newId?: () => string;
};

export type ClassificationResult = {
  /** The entities to create first. */
  created: Entity[];
  /** What to fill in on each transaction; the ones with nothing are left out. */
  patches: Map<string, ClassificationPatch>;
  /** The transactions each rule applies to, whether or not it filled them in. */
  matched: Map<string, Set<string>>;
};

type State = ClassifiableTransaction & { patch: ClassificationPatch };

const isEmptyPatch = (patch: ClassificationPatch) => Object.keys(patch).length === 0;

/**
 * Fills in one transaction. What is already filled in never changes, so each
 * round fills at least one more field or is the last.
 */
function applyRules(
  transaction: ClassifiableTransaction,
  rules: CompiledRule[],
  entitiesById: Map<string, Entity>,
  namer: EntityNamer,
  categoryClasses: ReadonlySet<string>,
  onMatch: (rule: Rule) => void,
): ClassificationPatch {
  const state: State = { ...transaction, patch: {} };
  const { patch } = state;
  const descriptionKey = comparisonKey(transaction.description);
  // A rule's category, class and autonomy go in together, only when the
  // category is empty.
  const startsWithoutCategory = !transaction.category_id;

  let matches: RuleMatch[] = [];
  // Again after each field, since the others may have conditions on it.
  const updateMatches = () => {
    matches = rules
      .map((compiled) => matchRule(compiled, state, descriptionKey, entitiesById))
      .filter((match): match is RuleMatch => match !== null);
    for (const match of matches) onMatch(match.compiled.rule);
  };

  updateMatches();
  for (;;) {
    let changed = false;

    if (!state.entity_id) {
      const found = findEntity(transaction.description, matches, entitiesById, namer);
      if (found) {
        state.entity_id = patch.entity_id = found.entity.id;
        patch.entity_filled_by = found.rule.id;
        updateMatches();
        changed = true;
      }
    }

    if (!state.category_id) {
      const rule = bestMatch(matches, (candidate) => candidate.set_category_id !== null)?.compiled.rule;
      if (rule?.set_category_id) {
        state.category_id = patch.category_id = rule.set_category_id;
        state.class_id = patch.class_id = rule.set_class_id;
        patch.category_filled_by = rule.id;
        patch.class_filled_by = rule.set_class_id ? rule.id : null;
        if (!state.autonomy && rule.set_autonomy) {
          state.autonomy = patch.autonomy = rule.set_autonomy;
          patch.autonomy_filled_by = rule.id;
        }
        updateMatches();
        changed = true;
      }
    }

    if (state.category_id && !state.class_id) {
      const categoryId = state.category_id;
      const rule = bestMatch(
        matches,
        (candidate) =>
          candidate.set_category_id === null &&
          candidate.set_class_id !== null &&
          categoryClasses.has(pairKey(categoryId, candidate.set_class_id)),
      )?.compiled.rule;
      if (rule?.set_class_id) {
        state.class_id = patch.class_id = rule.set_class_id;
        patch.class_filled_by = rule.id;
        updateMatches();
        changed = true;
      }
    }

    if (!state.autonomy) {
      const categoryIsNew = startsWithoutCategory && state.category_id !== null;
      const rule = bestMatch(
        matches,
        (candidate) => candidate.set_autonomy !== null && (candidate.set_category_id === null || categoryIsNew),
      )?.compiled.rule;
      if (rule?.set_autonomy) {
        state.autonomy = patch.autonomy = rule.set_autonomy;
        patch.autonomy_filled_by = rule.id;
        changed = true;
      }
    }

    if (!changed) return patch;
  }
}

// An entity picked in a rule wins over "don't create an entity", which wins
// over a name found in the description.
function findEntity(
  description: string,
  matches: RuleMatch[],
  entitiesById: Map<string, Entity>,
  namer: EntityNamer,
): { entity: Entity; rule: Rule } | null {
  const isActive = (id: string | null) => id !== null && entitiesById.get(id)?.is_active === true;
  const picked = bestMatch(matches, (rule) => rule.entity_action === "set" && isActive(rule.set_entity_id));
  if (picked) {
    const { rule } = picked.compiled;
    return { entity: entitiesById.get(rule.set_entity_id!)!, rule };
  }
  if (matches.some((match) => match.compiled.rule.entity_action === "ignore")) return null;
  // Refunds and taxes follow another transaction instead.
  if (isFollowUp(description)) return null;
  const named = bestMatch(matches, (rule) => rule.entity_action === "name_after");
  if (!named?.text) return null;
  const name = nameAfter(description, named.text.key);
  const entity = name ? namer.resolve(name) : null;
  if (!entity) return null;
  entitiesById.set(entity.id, entity);
  return { entity, rule: named.compiled.rule };
}

/**
 * What to fill in on each transaction. Refunds and taxes take the
 * classification of their original over what the rules give them.
 */
export function classifyTransactions({
  pending,
  nearby,
  rules,
  entities,
  creditCardIds,
  categoryClasses,
  userId,
  newId,
}: ClassificationInput): ClassificationResult {
  const compiled = compileRules(rules.filter((rule) => rule.is_active));
  const entitiesById = new Map(entities.map((entity) => [entity.id, entity]));
  const namer = new EntityNamer(entities, userId, newId);
  const matched = new Map<string, Set<string>>();
  const patches = new Map<string, ClassificationPatch>();

  for (const transaction of pending) {
    const patch = applyRules(transaction, compiled, entitiesById, namer, categoryClasses, (rule) => {
      const ids = matched.get(rule.id);
      if (ids) ids.add(transaction.id);
      else matched.set(rule.id, new Set([transaction.id]));
    });
    if (!isEmptyPatch(patch)) patches.set(transaction.id, patch);
  }

  const followUps = pending.filter((transaction) => isFollowUp(transaction.description));
  // An original classified just now counts.
  const originals = nearby.map((transaction) => ({ ...transaction, ...patches.get(transaction.id) }));
  const followUpsById = new Map(followUps.map((followUp) => [followUp.id, followUp]));
  for (const [id, { patch, waitsForCategory }] of classifyFollowUps(followUps, originals, creditCardIds)) {
    const fromRules = patches.get(id) ?? {};
    const categoryIsOriginals = Boolean(patch.category_id) || (waitsForCategory && !followUpsById.get(id)?.category_id);
    const { entity_id, entity_filled_by } = fromRules;
    const merged: ClassificationPatch = {
      ...(categoryIsOriginals ? entity_id && { entity_id, entity_filled_by } : fromRules),
      ...patch,
    };
    if (isEmptyPatch(merged)) patches.delete(id);
    else patches.set(id, merged);
  }
  return { created: namer.created, patches, matched };
}

export type Classification = Pick<Transaction, "category_id" | "class_id" | "autonomy">;

// What picking an entity in a form does to the fields next to it: fills in
// the empty ones from its "if the entity is" rule and leaves the rest alone.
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
