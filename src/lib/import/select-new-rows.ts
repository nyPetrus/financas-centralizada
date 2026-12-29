import { createHash } from "node:crypto";
import type { ParsedStatementRow } from "./parsed-statement-row";

// Decides which rows of a statement the account doesn't have yet. Free of the
// database, so that it can be tested.

/** What an account already has. `selectNewRows` adds what it picks. */
export type KnownTransactions = {
  hashes: Set<string>;
  /** How many transactions there are for each day and amount. */
  counts: Map<string, number>;
};

export const dayAmountKey = (date: string, amount: number) => `${date.slice(0, 10)}|${amount.toFixed(2)}`;

// Most statement formats have no stable transaction id, so identity there is
// date + amount + description, plus a per-file occurrence counter so
// genuinely identical same-day rows (e.g. two R$ 195,00 card purchases) each
// get their own hash. When the parser did give us a stable id
// (`externalId`, e.g. Nubank's own transaction id), hash that directly
// instead — it's exact, not best-effort, and doesn't need an occurrence
// counter at all.
function hashStatementRow(row: ParsedStatementRow, occurrence: number) {
  const key = row.externalId
    ? `id:${row.externalId}`
    : `${row.date}|${row.amount.toFixed(2)}|${row.description}|${occurrence}`;
  return createHash("sha256").update(key).digest("hex");
}

/**
 * Drops the rows whose hash is known. A row without a stable id is also
 * dropped when the account already has it under another description: banks
 * reword their statements, and some rows were typed by hand. That compares how
 * many there are for the day and amount, so a second equal purchase still gets in.
 */
export function selectNewRows(rows: ParsedStatementRow[], known: KnownTransactions) {
  const occurrences = new Map<string, number>();
  const candidates: { row: ParsedStatementRow; importHash: string }[] = [];
  // Existing transactions that no row of this file has accounted for yet.
  const unmatched = new Map(known.counts);
  const takeOne = (key: string) => {
    const left = unmatched.get(key) ?? 0;
    if (left > 0) unmatched.set(key, left - 1);
    return left > 0;
  };

  for (const row of rows) {
    const key = `${dayAmountKey(row.date, row.amount)}|${row.description}`;
    const occurrence = occurrences.get(key) ?? 0;
    occurrences.set(key, occurrence + 1);

    const importHash = hashStatementRow(row, occurrence);
    if (known.hashes.has(importHash)) {
      takeOne(dayAmountKey(row.date, row.amount));
      continue;
    }
    known.hashes.add(importHash);
    candidates.push({ row, importHash });
  }

  // Only after every known hash took its own transaction.
  const selected = candidates.filter(({ row }) => row.externalId || !takeOne(dayAmountKey(row.date, row.amount)));
  for (const { row } of selected) {
    const key = dayAmountKey(row.date, row.amount);
    known.counts.set(key, (known.counts.get(key) ?? 0) + 1);
  }
  return selected;
}
