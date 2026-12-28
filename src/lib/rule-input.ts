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

/** Why a normalized rule can't be saved, or null. */
export function ruleProblem(input: RuleInput, classes: Pick<Class, "id" | "category_ids">[]): string | null {
  if (input.texts.length === 0) return "Informe a descrição.";
  if (input.new_entity === "") return "Informe o nome da entidade.";
  if (input.entity_action === "set" && !input.set_entity_id && !input.new_entity) return "Escolha a entidade.";
  if (input.entity_action === "none" && !input.set_category_id && !input.set_autonomy) {
    return "Escolha o que a regra preenche.";
  }
  if (input.entity_action === "name_after" && input.texts.some((text) => text.check_type !== "starts_with")) {
    return "Para usar o nome que vem depois do texto, todos os textos precisam ser “Começa com”.";
  }
  if (input.set_class_id) {
    if (!input.set_category_id) return "Para preencher o subgrupo, escolha também o grupo.";
    const linked = classes.find((item) => item.id === input.set_class_id)?.category_ids ?? [];
    if (!linked.includes(input.set_category_id)) return "Este subgrupo não pertence ao grupo da regra.";
  }
  return null;
}
