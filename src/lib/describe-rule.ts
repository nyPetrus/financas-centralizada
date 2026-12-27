import { AUTONOMY_LABELS } from "@/lib/classification";
import { isoToBRDate } from "@/lib/locale-format";
import { conditionFields, type ConditionField, type RuleConditions } from "@/lib/rules";
import type { CheckType, Rule } from "@/lib/supabase/types";

// Rules in words. Free of the database and of the screen.

export type RuleNames = Record<"accounts" | "entities" | "categories" | "classes", ReadonlyMap<string, string>>;

export const CONDITION_LABELS: Record<ConditionField, string> = {
  description: "Descrição",
  entity: "Entidade",
  account: "Conta",
  amount: "Valor",
  date: "Data",
  category: "Grupo",
  class: "Subgrupo",
};

const CHECK_WORDS: Record<CheckType, string> = {
  equal_to: "é igual a",
  starts_with: "começa com",
  contains: "contém",
};

const orList = (items: string[]) => new Intl.ListFormat("pt-BR", { type: "disjunction" }).format(items);
const money = (value: number | null) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value ?? 0);

/** The words that go after "Valor". */
export function describeAmount({ amount_op, amount, amount_max, direction }: RuleConditions): string {
  const side = direction === "in" ? "só entradas" : direction === "out" ? "só saídas" : null;
  const limit = {
    equal_to: `é ${money(amount)}`,
    greater_than: `maior que ${money(amount)}`,
    less_than: `menor que ${money(amount)}`,
    between: `entre ${money(amount)} e ${money(amount_max)}`,
  };
  return [amount_op && limit[amount_op], side].filter(Boolean).join(", ");
}

/** The words that go after "Data". */
export function describePeriod({ date_from, date_to }: RuleConditions): string {
  if (date_from && date_to) return `de ${isoToBRDate(date_from)} a ${isoToBRDate(date_to)}`;
  return date_from ? `a partir de ${isoToBRDate(date_from)}` : `até ${isoToBRDate(date_to ?? "")}`;
}

/** The words that go after "Descrição". */
export function describeTexts(texts: Rule["texts"]): string {
  const groups = new Map<CheckType, string[]>();
  for (const { text, check_type } of texts) groups.set(check_type, [...(groups.get(check_type) ?? []), `“${text}”`]);
  return [...groups].map(([checkType, items]) => `${CHECK_WORDS[checkType]} ${orList(items)}`).join(" ou ");
}

const namesOf = (ids: string[], names: ReadonlyMap<string, string>) =>
  orList(ids.map((id) => names.get(id) ?? "?").sort((a, b) => a.localeCompare(b)));

/** "Descrição contém “x” e Conta é y". */
export function describeConditions(rule: RuleConditions, names: RuleNames): string {
  return conditionFields(rule)
    .map((field) => {
      const label = CONDITION_LABELS[field];
      switch (field) {
        case "description":
          return `${label} ${describeTexts(rule.texts)}`;
        case "amount":
          return `${label} ${describeAmount(rule)}`;
        case "date":
          return `${label} ${describePeriod(rule)}`;
        case "entity":
          return `${label} é ${namesOf(rule.entity_ids, names.entities)}`;
        case "account":
          return `${label} é ${namesOf(rule.account_ids, names.accounts)}`;
        case "category":
          return `${label} é ${namesOf(rule.category_ids, names.categories)}`;
        case "class":
          return `${label} é ${namesOf(rule.class_ids, names.classes)}`;
      }
    })
    .join(" e ");
}

/** "x, Lazer, Cinema, autonomia Baixa". */
export function describeResults(rule: Rule, names: RuleNames): string {
  return [
    rule.entity_action === "set" && (names.entities.get(rule.set_entity_id ?? "") ?? "?"),
    rule.entity_action === "name_after" && "o nome que vem depois do texto",
    rule.entity_action === "ignore" && "não gerar entidade",
    rule.set_category_id && (names.categories.get(rule.set_category_id) ?? "?"),
    rule.set_class_id && (names.classes.get(rule.set_class_id) ?? "?"),
    rule.set_autonomy && `autonomia ${AUTONOMY_LABELS[rule.set_autonomy]}`,
  ]
    .filter(Boolean)
    .join(", ");
}
