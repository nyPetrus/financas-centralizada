import { classifyTransactions, type ClassifiableTransaction } from "@/lib/classify-transactions";
import { comparisonKey } from "@/lib/text-match";
import type { Autonomy, CheckType, Entity, Rule } from "@/lib/supabase/types";

// Turns what the app had before spec 007 (entity texts and defaults,
// description rules, entity rules) into rules. Temporary: it goes away with
// the old tables, in migration 0030.

type OldText = { text: string; check_type: CheckType };
export type OldEntity = Entity & {
  patterns: OldText[];
  default_category_id: string | null;
  default_class_id: string | null;
  default_autonomy: Autonomy | null;
};
export type OldMapping = {
  description: string;
  check_type: CheckType;
  category_id: string;
  class_id: string | null;
  created_at: string;
};
export type OldEntityRule = OldText & { kind: "name_after" | "ignore"; created_at: string };

export type OldData = { entities: OldEntity[]; mappings: OldMapping[]; entityRules: OldEntityRule[] };

const NO_CONDITIONS = {
  texts: [],
  account_ids: [],
  entity_ids: [],
  category_ids: [],
  class_ids: [],
  direction: null,
  amount_op: null,
  amount: null,
  amount_max: null,
  date_from: null,
  date_to: null,
};
const NO_RESULTS = {
  entity_action: "none" as const,
  set_entity_id: null,
  set_category_id: null,
  set_class_id: null,
  set_autonomy: null,
};

const conditionKey = (rule: Rule) =>
  JSON.stringify([
    [...new Set(rule.texts.map((text) => `${text.check_type} ${comparisonKey(text.text)}`))].sort(),
    [...rule.entity_ids].sort(),
  ]);

// Two rules with the same conditions become one, since the app refuses both.
function combine(a: Rule, b: Rule): Rule {
  const conflict =
    (a.entity_action !== "none" && b.entity_action !== "none") ||
    (a.set_category_id !== null && b.set_category_id !== null) ||
    (a.set_autonomy !== null && b.set_autonomy !== null);
  if (conflict) throw new Error(`Regras incompatíveis: ${JSON.stringify(a.texts)}`);
  const entity = a.entity_action !== "none" ? a : b;
  const category = a.set_category_id !== null ? a : b;
  return {
    ...a,
    entity_action: entity.entity_action,
    set_entity_id: entity.set_entity_id,
    set_category_id: category.set_category_id,
    set_class_id: category.set_class_id,
    set_autonomy: a.set_autonomy ?? b.set_autonomy,
  };
}

export function convertRules(
  { entities, mappings, entityRules }: OldData,
  userId: string,
  newId: () => string = () => crypto.randomUUID(),
): Rule[] {
  const base = (created_at: string): Rule => ({
    id: newId(),
    user_id: userId,
    is_active: true,
    created_at,
    ...NO_CONDITIONS,
    ...NO_RESULTS,
  });
  const rules: Rule[] = [];
  for (const entity of entities) {
    if (entity.patterns.length > 0) {
      rules.push({
        ...base(entity.created_at),
        texts: entity.patterns.map(({ text, check_type }) => ({ text, check_type })),
        entity_action: "set",
        set_entity_id: entity.id,
      });
    }
    if (entity.default_category_id || entity.default_autonomy) {
      rules.push({
        ...base(entity.created_at),
        entity_ids: [entity.id],
        set_category_id: entity.default_category_id,
        set_class_id: entity.default_class_id,
        set_autonomy: entity.default_autonomy,
      });
    }
  }
  for (const { kind, text, check_type, created_at } of entityRules) {
    rules.push({ ...base(created_at), texts: [{ text, check_type }], entity_action: kind });
  }
  for (const { description, check_type, category_id, class_id, created_at } of mappings) {
    rules.push({
      ...base(created_at),
      texts: [{ text: description.trim().toLowerCase(), check_type }],
      set_category_id: category_id,
      set_class_id: class_id,
    });
  }

  const byConditions = new Map<string, Rule>();
  for (const rule of rules) {
    const key = conditionKey(rule);
    const same = byConditions.get(key);
    byConditions.set(key, same ? combine(same, rule) : rule);
  }
  return [...byConditions.values()];
}

/** The category and class each transaction would get from nothing but its entity. */
export function categoriesFromRules(
  old: OldData,
  transactions: ClassifiableTransaction[],
  userId: string,
): Map<string, string> {
  const { patches } = classifyTransactions({
    pending: transactions.map((transaction) => ({ ...transaction, category_id: null, class_id: null, autonomy: null })),
    nearby: [],
    rules: convertRules(old, userId),
    entities: old.entities,
    creditCardIds: new Set(),
    categoryClasses: new Set(),
    userId,
  });
  return new Map([...patches].map(([id, patch]) => [id, `${patch.category_id ?? ""} ${patch.class_id ?? ""}`]));
}

/**
 * The description rules worth keeping. One goes away when it repeats an
 * entity's text and category and no transaction needs it, or when it makes
 * transactions get a category other than the one they have.
 */
export function neededMappings(old: OldData, transactions: ClassifiableTransaction[], userId: string): OldMapping[] {
  const expected = new Map(
    transactions
      .filter((transaction) => transaction.category_id)
      .map((transaction) => [transaction.id, `${transaction.category_id} ${transaction.class_id ?? ""}`]),
  );
  const mismatches = (mappings: OldMapping[]) => {
    const got = categoriesFromRules({ ...old, mappings }, transactions, userId);
    let count = 0;
    for (const [id, category] of expected) if (got.get(id) !== category) count++;
    return count;
  };
  const repeatsEntity = (mapping: OldMapping) =>
    old.entities.some(
      (entity) =>
        entity.is_active &&
        entity.default_category_id === mapping.category_id &&
        entity.default_class_id === mapping.class_id &&
        entity.patterns.some(
          (pattern) =>
            pattern.check_type === mapping.check_type && comparisonKey(pattern.text) === comparisonKey(mapping.description),
        ),
    );

  let kept = old.mappings;
  let current = mismatches(kept);
  for (let changed = true; changed; ) {
    changed = false;
    for (const mapping of kept) {
      const without = kept.filter((other) => other !== mapping);
      const count = mismatches(without);
      if (count > current || (count === current && !repeatsEntity(mapping))) continue;
      kept = without;
      current = count;
      changed = true;
    }
  }
  return kept;
}
