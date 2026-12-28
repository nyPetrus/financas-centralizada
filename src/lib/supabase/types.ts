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
  // What its rules give along with it (entityDefaults), set by fetchEntities.
  // Not real columns.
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

// "If the description is X and the account is Y, then fill in these fields."
// No accounts means every account.
export type Rule = {
  id: string;
  user_id: string;
  is_active: boolean;
  created_at: string;
  // rule_texts and rule_targets rows, filled in by fetchRules — not real columns.
  texts: RuleText[];
  account_ids: string[];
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
  // Where each field came from: a rule's id, "original", "copy:<id>" or "file:<id>" (see lib/filled-by.ts).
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

// "rules" is for new transactions, "bypass" for every one.
export type RuleFileKind = "rules" | "bypass";

export type RuleFile = {
  user_id: string;
  kind: RuleFileKind;
  content: string;
  created_at: string;
  updated_at: string;
};

// A request to Claude. A "new" run goes from pending to done; a bypass, to
// ready (a list to approve) and then applied, discarded or undone.
export type ClassificationRun = {
  id: string;
  user_id: string;
  kind: "new" | "bypass";
  status: "pending" | "done" | "ready" | "applied" | "discarded" | "undone" | "failed";
  rules: string;
  transaction_ids: string[];
  // Problems the database found, such as a category that doesn't exist.
  warnings: string[];
  // What Claude wrote for the user.
  summary: string | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
  applied_at: string | null;
};

export type ClassificationChange = {
  id: string;
  user_id: string;
  run_id: string;
  transaction_id: string;
  rule_title: string;
  // Who filled in what it replaces.
  origin: "hand" | "unknown" | "app";
  status: "proposed" | "applied" | "rejected" | "skipped" | "undone" | "kept";
  old_entity_id: string | null;
  old_category_id: string | null;
  old_class_id: string | null;
  old_autonomy: Autonomy | null;
  new_entity_id: string | null;
  // An entity to create when it's applied.
  new_entity_name: string | null;
  new_category_id: string | null;
  new_class_id: string | null;
  new_autonomy: Autonomy | null;
};
