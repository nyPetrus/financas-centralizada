import { CHECK_TYPES } from "@/lib/check-types";
import { comparisonKey, textMatches } from "@/lib/text-match";
import type { CheckType, Entity, Rule, RuleText, Transaction } from "@/lib/supabase/types";

// When a rule applies to a transaction, and which one wins. Free of the
// database so it can be tested. See the transaction-description-rules skill.

export type RuleFacts = Pick<
  Transaction,
  "description" | "account_id" | "amount" | "date" | "entity_id" | "category_id" | "class_id"
>;

export type ConditionField = "description" | "entity" | "amount" | "class" | "category" | "date" | "account";

// The most specific first: with the same number of conditions, it decides
// which rule wins.
export const CONDITION_FIELDS: ConditionField[] = [
  "description",
  "entity",
  "amount",
  "class",
  "category",
  "date",
  "account",
];

export type RuleConditions = Pick<
  Rule,
  | "texts"
  | "account_ids"
  | "entity_ids"
  | "category_ids"
  | "class_ids"
  | "direction"
  | "amount_op"
  | "amount"
  | "amount_max"
  | "date_from"
  | "date_to"
>;

/** The fields a rule has conditions on, the most specific first. */
export function conditionFields(rule: RuleConditions): ConditionField[] {
  const has: Record<ConditionField, boolean> = {
    description: rule.texts.length > 0,
    entity: rule.entity_ids.length > 0,
    amount: rule.amount_op !== null || rule.direction !== null,
    class: rule.class_ids.length > 0,
    category: rule.category_ids.length > 0,
    date: rule.date_from !== null || rule.date_to !== null,
    account: rule.account_ids.length > 0,
  };
  return CONDITION_FIELDS.filter((field) => has[field]);
}

type CompiledText = RuleText & { key: string };

/** A rule ready to be compared to many transactions. */
export type CompiledRule = { rule: Rule; fields: ConditionField[]; texts: CompiledText[] };

/** A rule that applies, with the text that matched, if it has any. */
export type RuleMatch = { compiled: CompiledRule; text: CompiledText | null };

export function compileRules(rules: Rule[]): CompiledRule[] {
  return rules.map((rule) => ({
    rule,
    fields: conditionFields(rule),
    // The best text first, so the first one that matches is the one to use.
    texts: rule.texts
      .map((text) => ({ ...text, key: comparisonKey(text.text) }))
      .filter((text) => text.key !== "")
      .sort(compareTexts),
  }));
}

const checkOrder = (checkType: CheckType) => CHECK_TYPES.indexOf(checkType);

function compareTexts(a: CompiledText, b: CompiledText) {
  return checkOrder(a.check_type) - checkOrder(b.check_type) || b.key.length - a.key.length;
}

const toCents = (amount: number) => Math.round(Math.abs(amount) * 100);

function amountMatches({ amount_op, amount, amount_max, direction }: Rule, value: number) {
  if (direction === "in" && value <= 0) return false;
  if (direction === "out" && value >= 0) return false;
  if (amount_op === null || amount === null) return true;
  const cents = toCents(value);
  const limit = toCents(amount);
  switch (amount_op) {
    case "equal_to":
      return cents === limit;
    case "greater_than":
      return cents > limit;
    case "less_than":
      return cents < limit;
    case "between":
      return cents >= limit && cents <= toCents(amount_max ?? amount);
  }
}

/**
 * Whether every condition of a rule holds. `descriptionKey` is the description
 * through comparisonKey. An inactive entity doesn't satisfy a condition.
 */
export function matchRule(
  compiled: CompiledRule,
  facts: RuleFacts,
  descriptionKey: string,
  entitiesById: ReadonlyMap<string, Entity>,
): RuleMatch | null {
  const { rule, fields, texts } = compiled;
  // Such a rule would apply to everything. The database refuses it too.
  if (fields.length === 0) return null;
  let text: CompiledText | null = null;
  for (const field of fields) {
    switch (field) {
      case "description":
        text = texts.find((candidate) => textMatches(descriptionKey, candidate.key, candidate.check_type)) ?? null;
        if (!text) return null;
        break;
      case "entity":
        if (!facts.entity_id || !rule.entity_ids.includes(facts.entity_id)) return null;
        if (!entitiesById.get(facts.entity_id)?.is_active) return null;
        break;
      case "amount":
        if (!amountMatches(rule, facts.amount)) return null;
        break;
      case "class":
        if (!facts.class_id || !rule.class_ids.includes(facts.class_id)) return null;
        break;
      case "category":
        if (!facts.category_id || !rule.category_ids.includes(facts.category_id)) return null;
        break;
      case "date": {
        // The column may come with a time.
        const day = facts.date.slice(0, 10);
        if (rule.date_from && day < rule.date_from) return null;
        if (rule.date_to && day > rule.date_to) return null;
        break;
      }
      case "account":
        if (!rule.account_ids.includes(facts.account_id)) return null;
        break;
    }
  }
  return { compiled, text };
}

/** Negative when `a` wins: more conditions, then more specific, then older. */
export function compareMatches(a: RuleMatch, b: RuleMatch): number {
  const byCount = b.compiled.fields.length - a.compiled.fields.length;
  if (byCount !== 0) return byCount;
  for (let i = 0; i < a.compiled.fields.length; i++) {
    const byField =
      CONDITION_FIELDS.indexOf(a.compiled.fields[i]) - CONDITION_FIELDS.indexOf(b.compiled.fields[i]);
    if (byField !== 0) return byField;
  }
  if (a.text && b.text) {
    const byText = compareTexts(a.text, b.text);
    if (byText !== 0) return byText;
  }
  const ruleA = a.compiled.rule;
  const ruleB = b.compiled.rule;
  // Compared as dates, since a new rule's differs in format from the database's.
  const byAge = Date.parse(ruleA.created_at) - Date.parse(ruleB.created_at);
  return byAge || (ruleA.id < ruleB.id ? -1 : ruleA.id > ruleB.id ? 1 : 0);
}

/** The winner among the matches that `accepts` lets in. */
export function bestMatch(matches: RuleMatch[], accepts: (rule: Rule) => boolean): RuleMatch | null {
  let best: RuleMatch | null = null;
  for (const match of matches) {
    if (accepts(match.compiled.rule) && (!best || compareMatches(match, best) < 0)) best = match;
  }
  return best;
}

/** Whether the rule's only condition is the entity: it gives entities a default. */
export function isEntityDefault(rule: Rule) {
  const fields = conditionFields(rule);
  return fields.length === 1 && fields[0] === "entity";
}

export type EntityDefaults = Pick<Entity, "category_id" | "class_id" | "autonomy">;

export const NO_DEFAULTS: EntityDefaults = { category_id: null, class_id: null, autonomy: null };

/** What the active "if the entity is" rules give each entity. */
export function entityDefaults(rules: Rule[]): Map<string, EntityDefaults> {
  const matches = compileRules(rules.filter((rule) => rule.is_active && isEntityDefault(rule)))
    .map((compiled): RuleMatch => ({ compiled, text: null }))
    .sort(compareMatches);
  const defaults = new Map<string, EntityDefaults>();
  for (const { compiled } of matches) {
    const { entity_ids, set_category_id, set_class_id, set_autonomy } = compiled.rule;
    for (const id of entity_ids) {
      const current = defaults.get(id) ?? NO_DEFAULTS;
      const takesCategory = !current.category_id && set_category_id !== null;
      defaults.set(id, {
        category_id: takesCategory ? set_category_id : current.category_id,
        class_id: takesCategory ? set_class_id : current.class_id,
        autonomy: current.autonomy ?? set_autonomy,
      });
    }
  }
  return defaults;
}

/** The rules that deleting these entities deletes too (see delete_entities). */
export function rulesDeletedWith(entityIds: ReadonlySet<string>, rules: Rule[]): Rule[] {
  return rules.filter(
    (rule) =>
      (rule.set_entity_id !== null && entityIds.has(rule.set_entity_id)) ||
      (rule.entity_ids.length > 0 && rule.entity_ids.every((id) => entityIds.has(id))),
  );
}
