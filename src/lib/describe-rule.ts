import { AUTONOMY_LABELS } from "@/lib/classification";
import type { CheckType, Rule } from "@/lib/supabase/types";

// Rules in words. Free of the database and of the screen.

export type RuleNames = Record<"accounts" | "entities" | "categories" | "classes", ReadonlyMap<string, string>>;

const CHECK_WORDS: Record<CheckType, string> = {
  equal_to: "é igual a",
  starts_with: "começa com",
  contains: "contém",
};

const orList = (items: string[]) => new Intl.ListFormat("pt-BR", { type: "disjunction" }).format(items);

/** The words that go after "Descrição". */
export function describeTexts(texts: Rule["texts"]): string {
  const groups = new Map<CheckType, string[]>();
  for (const { text, check_type } of texts) groups.set(check_type, [...(groups.get(check_type) ?? []), `“${text}”`]);
  return [...groups].map(([checkType, items]) => `${CHECK_WORDS[checkType]} ${orList(items)}`).join(" ou ");
}

/** "Cartão ou Conta", or null when the rule is for every account. */
export function describeAccounts(rule: Pick<Rule, "account_ids">, names: Pick<RuleNames, "accounts">): string | null {
  if (rule.account_ids.length === 0) return null;
  return orList(rule.account_ids.map((id) => names.accounts.get(id) ?? "?").sort((a, b) => a.localeCompare(b)));
}

/** "Descrição contém “x” e Conta é y". */
export function describeConditions(
  rule: Pick<Rule, "texts" | "account_ids">,
  names: Pick<RuleNames, "accounts">,
): string {
  const accounts = describeAccounts(rule, names);
  return `Descrição ${describeTexts(rule.texts)}${accounts ? ` e Conta é ${accounts}` : ""}`;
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
