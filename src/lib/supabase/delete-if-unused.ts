import type { SupabaseClient } from "@supabase/supabase-js";

// Postgres foreign_key_violation — raised when a delete would orphan rows
// that still reference the target (see migration 0018).
const FOREIGN_KEY_VIOLATION = "23503";

export type DeleteResult = {
  // User-facing summary of what couldn't be deleted, or null if everything was.
  error: string | null;
  // Rows skipped because something still references them — candidates for
  // "deactivate instead".
  inUseIds: string[];
};

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

const REFERENCE_COLUMNS = { categories: "category_id", classes: "class_id" } as const;
type ReferenceColumn = (typeof REFERENCE_COLUMNS)[keyof typeof REFERENCE_COLUMNS];

async function countReferences(supabase: SupabaseClient, table: string, column: string, id: string) {
  const { count } = await supabase.from(table).select("*", { count: "exact", head: true }).eq(column, id);
  return count ?? 0;
}

// Rules that fill it in or check for it.
async function countRules(supabase: SupabaseClient, column: ReferenceColumn, id: string) {
  const [results, conditions] = await Promise.all([
    supabase.from("rules").select("id").eq(`set_${column}`, id),
    supabase.from("rule_targets").select("rule_id").eq(column, id),
  ]);
  return new Set([
    ...(results.data ?? []).map((rule) => rule.id as string),
    ...(conditions.data ?? []).map((target) => target.rule_id as string),
  ]).size;
}

async function describeUsage(supabase: SupabaseClient, column: ReferenceColumn, id: string) {
  const [transactions, rules, budgetItems] = await Promise.all([
    countReferences(supabase, "transactions", column, id),
    countRules(supabase, column, id),
    column === "category_id" ? countReferences(supabase, "budget_items", column, id) : 0,
  ]);
  const parts = [
    transactions > 0 && plural(transactions, "transação", "transações"),
    rules > 0 && plural(rules, "regra", "regras"),
    budgetItems > 0 && "o orçamento",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "outros registros";
}

/**
 * Deletes categories or classes one at a time, so a row the database refuses
 * to delete because it's still in use doesn't block the rest. Returned as a
 * value rather than thrown, since Next.js hides thrown server-action error
 * messages in production.
 */
export async function deleteIfUnused(
  supabase: SupabaseClient,
  table: keyof typeof REFERENCE_COLUMNS,
  userId: string,
  ids: string[],
): Promise<DeleteResult> {
  const column = REFERENCE_COLUMNS[table];
  const messages: string[] = [];
  const inUseIds: string[] = [];

  for (const id of ids) {
    const { error } = await supabase.from(table).delete().eq("id", id).eq("user_id", userId);

    if (!error) continue;

    if (error.code !== FOREIGN_KEY_VIOLATION) {
      messages.push(error.message);
      continue;
    }

    inUseIds.push(id);
    const { data: row } = await supabase.from(table).select("name").eq("id", id).single();
    const name = (row?.name as string | undefined) ?? "Este item";
    messages.push(`"${name}" está em uso (${await describeUsage(supabase, column, id)}). Desative em vez de excluir.`);
  }

  return { error: messages.length > 0 ? messages.join(" ") : null, inUseIds };
}
