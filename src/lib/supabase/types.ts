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

export type MappedDescription = {
  user_id: string;
  description: string;
  category_id: string;
  class_id: string | null;
  check_type: "equal_to" | "starts_with" | "contains";
  created_at: string;
};

// How the bank writes an entity's name; matched like a description rule.
export type EntityPattern = {
  text: string;
  check_type: MappedDescription["check_type"];
};

// Who the money went to or came from. The classification is an optional
// default for its future transactions.
export type Entity = {
  id: string;
  user_id: string;
  name: string;
  category_id: string | null;
  class_id: string | null;
  autonomy: Autonomy | null;
  is_active: boolean;
  // Created by an entity rule and not edited by the user yet.
  is_generated: boolean;
  // The name as the bank writes it, through comparisonKey. Null when the user
  // created the entity.
  source_name: string | null;
  created_at: string;
  // entity_patterns rows, filled in by fetchEntities — not a real column.
  patterns: EntityPattern[];
  // entity_names rows, also from fetchEntities: the names of the entities
  // merged into this one, through comparisonKey.
  inherited_names: string[];
};

// Creates entities from descriptions: "name_after" says the name comes after
// `text`, "ignore" that matching descriptions never create one.
export type EntityRule = {
  id: string;
  user_id: string;
  kind: "name_after" | "ignore";
  text: string;
  check_type: MappedDescription["check_type"];
  created_at: string;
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
