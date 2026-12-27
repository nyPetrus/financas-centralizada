import { conditionFields } from "@/lib/rules";
import { comparisonKey, normalizeText } from "@/lib/text-match";
import type { Class, Rule } from "@/lib/supabase/types";

// What the rule dialog sends, and what makes it a rule that can work. Checked
// on the server, and in the dialog before asking for a preview.

export type RuleInput = Omit<Rule, "id" | "user_id" | "is_active" | "created_at"> & {
  /** Creates this entity and fills it in, instead of `set_entity_id`. */
  new_entity: string | null;
};

export const EMPTY_RULE: RuleInput = {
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
  entity_action: "none",
  set_entity_id: null,
  set_category_id: null,
  set_class_id: null,
  set_autonomy: null,
  new_entity: null,
};

/** Trims, lowercases and drops what is empty or repeated. */
export function normalizeRule(input: RuleInput): RuleInput {
  const texts = new Map(
    input.texts
      .map(({ text, check_type }) => ({ text: normalizeText(text), check_type }))
      .filter(({ text }) => text !== "")
      .map((item) => [`${item.check_type} ${comparisonKey(item.text)}`, item]),
  );
  return {
    ...input,
    texts: [...texts.values()],
    new_entity: input.new_entity === null ? null : normalizeText(input.new_entity),
  };
}

/** The categories a rule's class can go with. */
export function categoriesForClass(input: Pick<RuleInput, "set_category_id" | "category_ids">): string[] {
  return input.set_category_id ? [input.set_category_id] : input.category_ids;
}

/** Why a normalized rule can't be saved, or null. */
export function ruleProblem(input: RuleInput, classes: Pick<Class, "id" | "category_ids">[]): string | null {
  const fields = conditionFields(input);
  if (fields.length === 0) return "Preencha pelo menos uma condição.";
  if (input.amount_op !== null && input.amount === null) return "Informe o valor.";
  if (input.amount_op === "between" && (input.amount_max === null || input.amount_max < (input.amount ?? 0))) {
    return "Informe os dois valores, o menor primeiro.";
  }
  if (input.date_from && input.date_to && input.date_from > input.date_to) {
    return "A data inicial precisa vir antes da final.";
  }

  if (input.new_entity === "") return "Informe o nome da entidade.";
  if (input.entity_action === "set" && !input.set_entity_id && !input.new_entity) return "Escolha a entidade.";
  if (input.entity_action === "none" && !input.set_category_id && !input.set_class_id && !input.set_autonomy) {
    return "Escolha o que a regra preenche.";
  }
  if (
    input.entity_action === "name_after" &&
    (input.texts.length === 0 || input.texts.some((text) => text.check_type !== "starts_with"))
  ) {
    return "Para usar o nome que vem depois do texto, todos os textos precisam ser “Começa com”.";
  }
  // A rule only fills in what is empty, so it can't depend on the same field.
  if (input.entity_action !== "none" && fields.includes("entity")) {
    return "Uma regra com condição de entidade não pode preencher a entidade.";
  }
  if (input.set_category_id && (fields.includes("category") || fields.includes("class"))) {
    return "Uma regra com condição de grupo ou subgrupo não pode preencher o grupo.";
  }
  if (input.set_class_id) {
    if (fields.includes("class")) return "Uma regra com condição de subgrupo não pode preencher o subgrupo.";
    const categoryIds = categoriesForClass(input);
    if (categoryIds.length === 0) return "Para preencher só o subgrupo, coloque o grupo nas condições.";
    const linked = classes.find((item) => item.id === input.set_class_id)?.category_ids ?? [];
    if (!categoryIds.every((id) => linked.includes(id))) return "Este subgrupo não pertence a todos os grupos da regra.";
  }
  return null;
}
