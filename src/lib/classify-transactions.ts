import { copyLast } from "@/lib/copy-last";
import { EntityNamer, nameAfter } from "@/lib/entity-names";
import { classifyFollowUps, isFollowUp } from "@/lib/match-original";
import { bestMatch, compileRules, entityDefaultRules, matchRule, type CompiledRule, type RuleMatch } from "@/lib/rules";
import { comparisonKey } from "@/lib/text-match";
import type { Autonomy, Entity, Rule, Transaction } from "@/lib/supabase/types";

// The one place that decides what fills in a transaction, kept free of the
// database so it can be tested. The rule dialog's preview uses it too, so both
// give the same numbers. See the transaction-description-rules skill.

export type ClassifiableTransaction = Pick<
  Transaction,
  | "id"
  | "account_id"
  | "date"
  | "created_at"
  | "description"
  | "amount"
  | "entity_id"
  | "category_id"
  | "class_id"
  | "autonomy"
>;

// Only the fields to fill in; the ones left out stay as they are. Each comes
// with where it came from (filled-by.ts).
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

export type ClassificationInput = {
  /** The transactions to fill in. */
  pending: ClassifiableTransaction[];
  /** Every transaction of the pending ones' accounts, including them. */
  history: ClassifiableTransaction[];
  /** Whether a pending transaction may copy the last one like it. */
  canCopy: (transaction: ClassifiableTransaction) => boolean;
  rules: Rule[];
  entities: Entity[];
  creditCardIds: ReadonlySet<string>;
  userId: string;
  newId?: () => string;
};

export type ClassificationResult = {
  /** The entities to create first. */
  created: Entity[];
  /** What to fill in on each transaction; the ones with nothing are left out. */
  patches: Map<string, ClassificationPatch>;
};

const isEmptyPatch = (patch: ClassificationPatch) => Object.keys(patch).length === 0;

/** What the rules fill in on one transaction. What is already filled in never changes. */
function applyRules(
  transaction: ClassifiableTransaction,
  rules: CompiledRule[],
  defaultRules: ReadonlyMap<string, Rule>,
  entitiesById: Map<string, Entity>,
  namer: EntityNamer,
): ClassificationPatch {
  const patch: ClassificationPatch = {};
  const descriptionKey = comparisonKey(transaction.description);
  const matches = rules
    .map((compiled) => matchRule(compiled, transaction, descriptionKey))
    .filter((match): match is RuleMatch => match !== null);

  let entityId = transaction.entity_id;
  if (!entityId) {
    const found = findEntity(transaction.description, matches, entitiesById, namer);
    if (found) {
      entityId = patch.entity_id = found.entity.id;
      patch.entity_filled_by = found.rule.id;
    }
  }

  // With no category of its own, it gets the usual one of its entity.
  const entityRule =
    !transaction.category_id && entityId && entitiesById.get(entityId)?.is_active
      ? defaultRules.get(entityId)
      : undefined;
  if (!transaction.category_id) {
    const own = bestMatch(matches, (rule) => rule.set_category_id !== null)?.rule;
    const rule = own ?? entityRule;
    if (rule?.set_category_id) {
      patch.category_id = rule.set_category_id;
      patch.category_filled_by = rule.id;
      patch.class_id = rule.set_class_id;
      patch.class_filled_by = rule.set_class_id ? rule.id : null;
      if (!transaction.autonomy && rule.set_autonomy) {
        patch.autonomy = rule.set_autonomy;
        patch.autonomy_filled_by = rule.id;
      }
    }
  }

  if (!transaction.autonomy && !patch.autonomy) {
    const rule =
      bestMatch(
        matches,
        (candidate) => candidate.set_autonomy !== null && (!candidate.set_category_id || Boolean(patch.category_id)),
      )?.rule ?? entityRule;
    if (rule?.set_autonomy) {
      patch.autonomy = rule.set_autonomy;
      patch.autonomy_filled_by = rule.id;
    }
  }
  return patch;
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
    const { rule } = picked;
    return { entity: entitiesById.get(rule.set_entity_id!)!, rule };
  }
  if (matches.some((match) => match.rule.entity_action === "ignore")) return null;
  // Refunds and taxes follow another transaction instead.
  if (isFollowUp(description)) return null;
  const named = bestMatch(matches, (rule) => rule.entity_action === "name_after");
  if (!named) return null;
  const name = nameAfter(description, named.text.key);
  const entity = name ? namer.resolve(name) : null;
  if (!entity) return null;
  entitiesById.set(entity.id, entity);
  return { entity, rule: named.rule };
}

/**
 * What to fill in on each transaction: refunds and taxes follow their
 * original, the others copy the last one like them, and the rules fill in what
 * is still empty.
 */
export function classifyTransactions({
  pending,
  history,
  canCopy,
  rules,
  entities,
  creditCardIds,
  userId,
  newId,
}: ClassificationInput): ClassificationResult {
  const compiled = compileRules(rules.filter((rule) => rule.is_active));
  const defaultRules = entityDefaultRules(rules);
  const entitiesById = new Map(entities.map((entity) => [entity.id, entity]));
  const namer = new EntityNamer(entities, userId, newId);
  const patches = new Map<string, ClassificationPatch>();

  const copies = copyLast(pending.filter(canCopy), history, entitiesById);
  for (const transaction of pending) {
    const copied = copies.get(transaction.id) ?? {};
    const current = { ...transaction, ...copied };
    const fromRules = applyRules(current, compiled, defaultRules, entitiesById, namer);
    const patch = { ...copied, ...fromRules };
    if (!isEmptyPatch(patch)) patches.set(transaction.id, patch);
  }

  const followUps = pending.filter((transaction) => isFollowUp(transaction.description));
  // An original classified just now counts.
  const originals = history.map((transaction) => ({ ...transaction, ...patches.get(transaction.id) }));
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
  return { created: namer.created, patches };
}

export type Classification = Pick<Transaction, "category_id" | "class_id" | "autonomy">;

// What picking an entity in a form does to the fields next to it: fills in
// the empty ones with what its rules give it and leaves the rest alone.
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
