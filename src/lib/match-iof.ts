import type { ClassifiableTransaction, ClassificationPatch } from "@/lib/classify-transactions";
import { normalizeText } from "@/lib/classify-transactions";
import type { Transaction } from "@/lib/supabase/types";

// Finds the purchase a credit card's IOF charge belongs to, so both get the
// same classification. Free of the database so it can be tested. See the
// transaction-description-rules skill.

// Tax on international card purchases, set by the federal government.
const IOF_RATE = 0.035;
const MAX_DAYS_NAMED = 3;
const MAX_DAYS_UNNAMED = 1;

const UNNAMED_IOF = ["iof de compra internacional", "iof gerado por compra em moeda estrangeira"];
const NAMED_IOF = [/^iof de volta de "?(.+?)"?$/, /^iof de "?(.+?)"?$/, /^(.+) \(iof\)$/];
const CREDIT_ADJUSTMENT = /^ajuste a cr[eé]dito$/;

export type CardTransaction = ClassifiableTransaction &
  Pick<Transaction, "account_id" | "date" | "amount" | "class_id">;

type IofKind = { type: "unnamed" } | { type: "named"; purchase: string } | { type: "adjustment" };

function iofKind(description: string): IofKind | null {
  const text = normalizeText(description);
  if (UNNAMED_IOF.includes(text)) return { type: "unnamed" };
  if (CREDIT_ADJUSTMENT.test(text)) return { type: "adjustment" };
  for (const pattern of NAMED_IOF) {
    const purchase = pattern.exec(text)?.[1];
    if (purchase) return { type: "named", purchase };
  }
  return null;
}

export function isIofRelated(description: string) {
  return iofKind(description) !== null;
}

const DAY_MS = 86_400_000;
// The date column may come with a time, which doesn't matter here.
const dayTime = (date: string) => Date.parse(date.slice(0, 10));
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

const toCents = (amount: number) => Math.round(Math.abs(amount) * 100);

// Whether `purchase` happened on the day of `charge` or up to `maxDays` before.
function isWithinDays(purchase: CardTransaction, charge: CardTransaction, maxDays: number) {
  const days = (dayTime(charge.date) - dayTime(purchase.date)) / DAY_MS;
  return days >= 0 && days <= maxDays;
}

function findPurchases(charge: CardTransaction, card: CardTransaction[]): CardTransaction[] {
  const kind = iofKind(charge.description);
  if (!kind) return [];

  if (kind.type === "adjustment") {
    return card
      .filter(
        (other) =>
          iofKind(other.description)?.type === "unnamed" &&
          dayTime(other.date) === dayTime(charge.date) &&
          Math.sign(other.amount) === -Math.sign(charge.amount) &&
          toCents(other.amount) === toCents(charge.amount),
      )
      .flatMap((iof) => findPurchases(iof, card));
  }

  const purchases = card.filter((other) => other.amount < 0 && !isIofRelated(other.description));
  if (kind.type === "named") {
    return purchases.filter(
      (purchase) =>
        normalizeText(purchase.description) === kind.purchase && isWithinDays(purchase, charge, MAX_DAYS_NAMED),
    );
  }
  return purchases.filter(
    (purchase) =>
      isWithinDays(purchase, charge, MAX_DAYS_UNNAMED) &&
      Math.abs(Math.round(toCents(purchase.amount) * IOF_RATE) - toCents(charge.amount)) <= 1,
  );
}

/**
 * What to fill in on each pending IOF charge, and on the credit that cancels
 * it, from the purchase it belongs to. By id; the ones without a clear
 * purchase are left out.
 *
 * `cardTransactions` are the credit card transactions around the pending ones,
 * with the purchases already classified. Whatever is already filled in on a
 * charge never changes.
 */
export function classifyIof(
  pending: CardTransaction[],
  cardTransactions: CardTransaction[],
): Map<string, ClassificationPatch> {
  const byAccount = new Map<string, CardTransaction[]>();
  for (const transaction of cardTransactions) {
    const card = byAccount.get(transaction.account_id) ?? [];
    card.push(transaction);
    byAccount.set(transaction.account_id, card);
  }

  const patches = new Map<string, ClassificationPatch>();
  for (const charge of pending) {
    const purchases = findPurchases(charge, byAccount.get(charge.account_id) ?? []);
    const classifications = new Set(
      purchases.map((p) => JSON.stringify([p.entity_id, p.category_id, p.class_id, p.autonomy])),
    );
    // None, or purchases that disagree: left for the user to decide.
    if (classifications.size !== 1) continue;

    const [purchase] = purchases;
    const patch: ClassificationPatch = {};
    if (!charge.entity_id && purchase.entity_id) patch.entity_id = purchase.entity_id;
    if (!charge.category_id && purchase.category_id) {
      patch.category_id = purchase.category_id;
      patch.class_id = purchase.class_id;
      if (!charge.autonomy && purchase.autonomy) patch.autonomy = purchase.autonomy;
    }
    if (Object.keys(patch).length > 0) patches.set(charge.id, patch);
  }
  return patches;
}

// The days that hold every purchase the pending charges could belong to:
// `from` included, `before` not.
export function iofSearchRange(pending: CardTransaction[]): { from: string; before: string } | null {
  if (pending.length === 0) return null;
  const days = pending.map((transaction) => dayTime(transaction.date)).sort((a, b) => a - b);
  return { from: toDay(days[0] - MAX_DAYS_NAMED * DAY_MS), before: toDay(days[days.length - 1] + DAY_MS) };
}
