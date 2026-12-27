import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "./fetch-pages";
import type { Rule, RuleText } from "./types";

type RuleTarget = {
  account_id: string | null;
  entity_id: string | null;
  category_id: string | null;
  class_id: string | null;
};
type RuleRow = Omit<Rule, "texts" | "account_ids" | "entity_ids" | "category_ids" | "class_ids"> & {
  rule_texts: RuleText[];
  rule_targets: RuleTarget[];
};

const isId = (id: string | null): id is string => id !== null;

/** Every rule, active or not, the oldest first, with its conditions folded in. */
export async function fetchRules(supabase: SupabaseClient): Promise<Rule[]> {
  const rows = await fetchAllPages<RuleRow>((from, to) =>
    supabase
      .from("rules")
      .select("*, rule_texts(text, check_type), rule_targets(account_id, entity_id, category_id, class_id)")
      .order("created_at")
      .order("id")
      .order("text", { referencedTable: "rule_texts" })
      .range(from, to),
  );
  return rows.map(({ rule_texts, rule_targets, ...rule }) => ({
    ...rule,
    texts: rule_texts,
    account_ids: rule_targets.map((target) => target.account_id).filter(isId),
    entity_ids: rule_targets.map((target) => target.entity_id).filter(isId),
    category_ids: rule_targets.map((target) => target.category_id).filter(isId),
    class_ids: rule_targets.map((target) => target.class_id).filter(isId),
  }));
}
