import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "./fetch-pages";
import type { Rule, RuleText } from "./types";

type RuleRow = Omit<Rule, "texts" | "account_ids"> & {
  rule_texts: RuleText[];
  rule_targets: { account_id: string | null }[];
};

const COLUMNS =
  "id, user_id, is_active, created_at, entity_action, set_entity_id, set_category_id, set_class_id, set_autonomy, rule_texts(text, check_type), rule_targets(account_id)";

/** Every rule, active or not, the oldest first, with its texts and accounts folded in. */
export async function fetchRules(supabase: SupabaseClient): Promise<Rule[]> {
  const rows = await fetchAllPages<RuleRow>((from, to) =>
    supabase
      .from("rules")
      .select(COLUMNS)
      .order("created_at")
      .order("id")
      .order("text", { referencedTable: "rule_texts" })
      .range(from, to),
  );
  return rows.map(({ rule_texts, rule_targets, ...rule }) => ({
    ...rule,
    texts: rule_texts,
    account_ids: rule_targets.flatMap(({ account_id }) => account_id ?? []),
  }));
}
