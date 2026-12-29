import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ParsedStatementRow } from "./parsed-statement-row";
import { dayAmountKey, selectNewRows, type KnownTransactions } from "./select-new-rows";

// What this account already has, from any source. Paged with .range() since
// an account's history can pass PostgREST's 1000-row cap (see PITFALLS.md).
export async function loadKnownTransactions(supabase: SupabaseClient, accountId: string): Promise<KnownTransactions> {
  const known: KnownTransactions = { hashes: new Set(), counts: new Map() };
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data: page, error } = await supabase
      .from("transactions")
      .select("date, amount, import_hash")
      .eq("account_id", accountId)
      .order("id")
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);
    if (!page || page.length === 0) break;

    for (const row of page) {
      if (row.import_hash) known.hashes.add(row.import_hash as string);
      const key = dayAmountKey(row.date as string, Number(row.amount));
      known.counts.set(key, (known.counts.get(key) ?? 0) + 1);
    }

    if (page.length < pageSize) break;
  }

  return known;
}

// Inserts the rows of one parsed statement that the account doesn't have yet
// (see selectNewRows), and adds them to `known`, which the files of a run
// share: overlapping statements repeat rows.
export async function insertNewStatementRows(
  supabase: SupabaseClient,
  {
    userId,
    accountId,
    rows,
    known,
  }: { userId: string; accountId: string; rows: ParsedStatementRow[]; known: KnownTransactions },
): Promise<{ inserted: number; skipped: number }> {
  const newRows = selectNewRows(rows, known).map(({ row, importHash }) => ({
    user_id: userId,
    account_id: accountId,
    // Same naive-midnight format the manual add form produces.
    date: `${row.date}T00:00:00`,
    description: row.description,
    amount: row.amount,
    balance: row.balance,
    source: "csv" as const,
    import_hash: importHash,
  }));

  const insertChunkSize = 500;
  for (let i = 0; i < newRows.length; i += insertChunkSize) {
    const { error } = await supabase.from("transactions").insert(newRows.slice(i, i + insertChunkSize));
    if (error) throw new Error(error.message);
  }

  return { inserted: newRows.length, skipped: rows.length - newRows.length };
}

// Stamps the account's "Last update" (shown for manual accounts on the
// Accounts page). Called once per import run that read at least one file
// without error — even if every row was already known, the file was still
// imported up to that point.
export async function markAccountImported(supabase: SupabaseClient, accountId: string) {
  const { error } = await supabase
    .from("accounts")
    .update({ last_imported_at: new Date().toISOString() })
    .eq("id", accountId);
  if (error) throw new Error(error.message);
}
