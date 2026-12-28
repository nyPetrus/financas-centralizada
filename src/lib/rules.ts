import { CHECK_TYPES } from "@/lib/check-types";
import { comparisonKey, textMatches } from "@/lib/text-match";
import type { CheckType, Entity, Rule, RuleText, Transaction } from "@/lib/supabase/types";

// When a rule applies to a transaction, and which one wins. Free of the
// database so it can be tested. See the transaction-description-rules skill.

type CompiledText = RuleText & { key: string };

/** A rule ready to be compared to many transactions. */
export type CompiledRule = { rule: Rule; texts: CompiledText[] };

/** A rule that applies, with the text that matched. */
export type RuleMatch = { rule: Rule; text: CompiledText };

export function compileRules(rules: Rule[]): CompiledRule[] {
  return rules.map((rule) => ({
    rule,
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

/** `descriptionKey` is the description through comparisonKey. */
export function matchRule(
  { rule, texts }: CompiledRule,
  { account_id }: Pick<Transaction, "account_id">,
  descriptionKey: string,
): RuleMatch | null {
  if (rule.account_ids.length > 0 && !rule.account_ids.includes(account_id)) return null;
  const text = texts.find((candidate) => textMatches(descriptionKey, candidate.key, candidate.check_type));
  return text ? { rule, text } : null;
}

// Rules without an account go after those with one.
const compareAccounts = (a: Rule, b: Rule) => Number(b.account_ids.length > 0) - Number(a.account_ids.length > 0);

// Compared as dates, since a new rule's differs in format from the database's.
const compareAge = (a: Rule, b: Rule) =>
  Date.parse(a.created_at) - Date.parse(b.created_at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Negative when `a` wins: with an account, then the better text, then older. */
export function compareMatches(a: RuleMatch, b: RuleMatch): number {
  return compareAccounts(a.rule, b.rule) || compareTexts(a.text, b.text) || compareAge(a.rule, b.rule);
}

/** The winner among the matches that `accepts` lets in. */
export function bestMatch(matches: RuleMatch[], accepts: (rule: Rule) => boolean): RuleMatch | null {
  let best: RuleMatch | null = null;
  for (const match of matches) {
    if (accepts(match.rule) && (!best || compareMatches(match, best) < 0)) best = match;
  }
  return best;
}

export type EntityDefaults = Pick<Entity, "category_id" | "class_id" | "autonomy">;

export const NO_DEFAULTS: EntityDefaults = { category_id: null, class_id: null, autonomy: null };

/**
 * The rule that says which category each entity usually has: the oldest active
 * one that gives both and is for every account. The later ones are its
 * exceptions. `merge_entities_and_rules` picks it the same way.
 */
export function entityDefaultRules(rules: Rule[]): Map<string, Rule> {
  const defaults = new Map<string, Rule>();
  for (const rule of rules) {
    if (!rule.is_active || rule.account_ids.length > 0) continue;
    if (rule.entity_action !== "set" || !rule.set_entity_id || !rule.set_category_id) continue;
    const current = defaults.get(rule.set_entity_id);
    if (!current || compareAge(rule, current) < 0) defaults.set(rule.set_entity_id, rule);
  }
  return defaults;
}

/** What `entityDefaultRules` gives each entity. */
export function entityDefaults(rules: Rule[]): Map<string, EntityDefaults> {
  return new Map(
    [...entityDefaultRules(rules)].map(([id, { set_category_id, set_class_id, set_autonomy }]) => [
      id,
      { category_id: set_category_id, class_id: set_class_id, autonomy: set_autonomy },
    ]),
  );
}

/** The rules that deleting these entities deletes too (see delete_entities). */
export function rulesDeletedWith(entityIds: ReadonlySet<string>, rules: Rule[]): Rule[] {
  return rules.filter((rule) => rule.set_entity_id !== null && entityIds.has(rule.set_entity_id));
}
