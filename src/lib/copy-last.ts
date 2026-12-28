import type { ClassifiableTransaction, ClassificationPatch } from "@/lib/classify-transactions";
import { copiedFrom } from "@/lib/filled-by";
import { isFollowUp } from "@/lib/match-original";
import { comparisonKey } from "@/lib/text-match";
import type { Entity } from "@/lib/supabase/types";

// The first step of the classification: a transaction gets what the last one
// with the same description and account has. Free of the database so it can be
// tested. See the transaction-description-rules skill.

const groupKey = ({ account_id, description }: ClassifiableTransaction) =>
  `${account_id} ${comparisonKey(description)}`;

// The oldest first. The date column may come with a time, which doesn't matter.
function compareAge(a: ClassifiableTransaction, b: ClassifiableTransaction) {
  return (
    a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) ||
    Date.parse(a.created_at) - Date.parse(b.created_at) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * What to copy to each pending transaction with no category, by id. `history`
 * holds the transactions of the same accounts, pending ones included. Refunds
 * and taxes are left out: they follow their original.
 */
export function copyLast(
  pending: ClassifiableTransaction[],
  history: ClassifiableTransaction[],
  entitiesById: ReadonlyMap<string, Entity>,
): Map<string, ClassificationPatch> {
  const classified = new Map<string, ClassifiableTransaction[]>();
  for (const transaction of history) {
    if (!transaction.category_id) continue;
    const key = groupKey(transaction);
    const group = classified.get(key);
    if (group) group.push(transaction);
    else classified.set(key, [transaction]);
  }

  const patches = new Map<string, ClassificationPatch>();
  for (const transaction of pending) {
    if (transaction.category_id || isFollowUp(transaction.description)) continue;
    let last: ClassifiableTransaction | null = null;
    for (const candidate of classified.get(groupKey(transaction)) ?? []) {
      if (compareAge(candidate, transaction) < 0 && (!last || compareAge(candidate, last) > 0)) last = candidate;
    }
    // One with another entity, chosen by hand, isn't a case like the last.
    if (!last?.category_id || (transaction.entity_id && transaction.entity_id !== last.entity_id)) continue;

    const source = copiedFrom(last.id);
    const patch: ClassificationPatch = {
      category_id: last.category_id,
      category_filled_by: source,
      class_id: last.class_id,
      class_filled_by: last.class_id ? source : null,
    };
    if (!transaction.entity_id && last.entity_id && entitiesById.get(last.entity_id)?.is_active) {
      patch.entity_id = last.entity_id;
      patch.entity_filled_by = source;
    }
    if (!transaction.autonomy && last.autonomy) {
      patch.autonomy = last.autonomy;
      patch.autonomy_filled_by = source;
    }
    patches.set(transaction.id, patch);
  }
  return patches;
}
