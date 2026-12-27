import type { ClassifiableTransaction } from "@/lib/classify-transactions";
import type { CheckType, Entity, Rule } from "@/lib/supabase/types";

// Objects for the tests, with only what each test cares about.

export function makeEntity(name: string, fields: Partial<Entity> = {}): Entity {
  return {
    id: name,
    user_id: "user",
    name,
    category_id: null,
    class_id: null,
    autonomy: null,
    is_active: true,
    is_generated: false,
    source_name: null,
    created_at: "2026-01-01",
    inherited_names: [],
    ...fields,
  };
}

export function makeRule(fields: Partial<Rule>): Rule {
  return {
    id: "regra",
    user_id: "user",
    is_active: true,
    created_at: "2026-01-01",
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
    ...fields,
  };
}

export const text = (check_type: CheckType, value: string) => ({ check_type, text: value });

export function makeTransaction(description: string, fields: Partial<ClassifiableTransaction> = {}): ClassifiableTransaction {
  return {
    id: description,
    account_id: "conta",
    date: "2026-05-10",
    description,
    amount: -10,
    entity_id: null,
    category_id: null,
    class_id: null,
    autonomy: null,
    ...fields,
  };
}
