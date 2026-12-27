export type Category = {
  id: string;
  user_id: string;
  name: string;
  kind: "income" | "expense" | "transfer";
  icon: string;
  is_default: boolean;
  is_active: boolean;
  created_at: string;
};

// How long a financial commitment lasts: "high" = finite (ends on its own,
// e.g. a loan installment), "low" = recurs indefinitely (rent, insurance).
export type Autonomy = "high" | "low";

export type Class = {
  id: string;
  user_id: string;
  name: string;
  autonomy: Autonomy | null;
  icon: string;
  is_active: boolean;
  created_at: string;
  // Categories this class is linked to (category_classes rows), filled in by
  // fetchClasses — not a real column.
  category_ids: string[];
};

export type CheckType = "equal_to" | "starts_with" | "contains";

// Who the money went to or came from.
export type Entity = {
  id: string;
  user_id: string;
  name: string;
  // What its "if the entity is" rule fills in, set by fetchEntities. Not the
  // columns with these names, which are a copy from before the rules.
  category_id: string | null;
  class_id: string | null;
  autonomy: Autonomy | null;
  is_active: boolean;
  // Created by a rule and not edited by the user yet.
  is_generated: boolean;
  // The name as the bank writes it, through comparisonKey. Null when the user
  // created the entity.
  source_name: string | null;
  created_at: string;
  // entity_names rows, filled in by fetchEntities — not a real column: the names of the entities
  // merged into this one, through comparisonKey.
  inherited_names: string[];
};

// How a rule fills in the entity: "set" picks one, "name_after" creates it from
// the name after the description's text, "ignore" stops that.
export type EntityAction = "none" | "set" | "name_after" | "ignore";

export type RuleText = { text: string; check_type: CheckType };

// "If every condition holds, then fill in these fields." An empty list or a
// null means there's no such condition.
export type Rule = {
  id: string;
  user_id: string;
  is_active: boolean;
  created_at: string;
  // rule_texts and rule_targets rows, filled in by fetchRules — not real columns.
  texts: RuleText[];
  account_ids: string[];
  entity_ids: string[];
  category_ids: string[];
  class_ids: string[];
  direction: "in" | "out" | null;
  // Compared without the sign.
  amount_op: "equal_to" | "greater_than" | "less_than" | "between" | null;
  amount: number | null;
  amount_max: number | null;
  // ISO days, both included.
  date_from: string | null;
  date_to: string | null;
  entity_action: EntityAction;
  set_entity_id: string | null;
  set_category_id: string | null;
  set_class_id: string | null;
  set_autonomy: Autonomy | null;
};

export type Account = {
  id: string;
  user_id: string;
  name: string;
  source: string | null;
  // "manual" is labeled "Other" in the UI.
  type: "checking" | "investment" | "manual" | "credit_card";
  is_automatic: boolean;
  is_active: boolean;
  pluggy_item_id: string | null;
  pluggy_account_id: string | null;
  current_balance: number;
  google_drive_folder_id: string | null;
  // Last statement file import (manual accounts); null if never imported.
  last_imported_at: string | null;
  updated_at: string;
  created_at: string;
};

export type Transaction = {
  id: string;
  user_id: string;
  account_id: string;
  entity_id: string | null;
  category_id: string | null;
  class_id: string | null;
  date: string;
  description: string;
  amount: number;
  source: "manual" | "pluggy" | "csv";
  pluggy_transaction_id: string | null;
  import_hash: string | null;
  // Bank-reported end-of-day balance from an imported statement; null otherwise.
  balance: number | null;
  // Manual override only; see effectiveAutonomy for the value to display.
  autonomy: Autonomy | null;
  is_hidden: boolean;
  // The rule that filled in each field, or "original" (see migration 0029).
  entity_filled_by: string | null;
  category_filled_by: string | null;
  class_filled_by: string | null;
  autonomy_filled_by: string | null;
  created_at: string;
};

export type BudgetItem = {
  id: string;
  user_id: string;
  year: number;
  month: number;
  category_id: string;
  planned_amount: number;
  created_at: string;
};
