import type { ClassifiableTransaction, ClassificationPatch } from "@/lib/classify-transactions";
import { comparisonKey } from "@/lib/text-match";

// Finds the transaction that a refund, a return or a tax belongs to, so both
// get the same classification. Free of the database so it can be tested. See
// the transaction-description-rules skill.

// Tax on international purchases, set by the federal government.
const IOF_RATE = 0.035;
// The rate before that one, still found in old purchases outside credit cards.
const FORMER_IOF_RATE = 0.0338;
const MAX_DAYS_NAMED_IOF = 3;
const MAX_DAYS_UNNAMED_IOF = 1;
const MAX_DAYS_REFUND = 120;
// Banks sometimes date a refund the day before its purchase.
const DAYS_REFUND_BEFORE_PURCHASE = 1;

// All compared through comparisonKey, so without accents.
const UNNAMED_IOF = [
  "iof de compra internacional",
  "iof gerado por compra em moeda estrangeira",
  "iof transacoes exterior r$",
];
const NAMED_IOF = [/^iof de volta de "?(.+?)"?$/, /^iof de "?(.+?)"?$/, /^(.+) \(iof\)$/];
const REDEMPTION_TAX = /^(?:iof|irrf) s\/ ?resgate fundos - (.+)$/;
const CREDIT_ADJUSTMENT = "ajuste a credito";
const UNNAMED_REFUND = ["estorno", "estorno de compra", "devolucao de compra"];
const NAMED_REFUND = [
  /^estorno de "?(.+?)"?(?: - nupay)?$/,
  /^credito de confianca de "?(.+?)"?$/,
  // Only in quotes: "crédito de" starts other descriptions too.
  /^credito de "(.+)"$/,
  /^(?:pix devolvido|devolucao|reembolso)(?: recebid[oa]| enviad[oa])?(?: pelo pix)?(?: de | - |\|)(.+)$/,
];
// What comes before the name in the original of a returned payment.
const PAYMENT_PREFIX =
  /^(?:pix enviado para |pix recebido de |transferencia (?:enviada|recebida)(?: pelo pix)?(?: - |\|)|compra no debito(?: via nupay)?\|)/;

/** Fills the *_filled_by columns when the value came from the original. */
export const FROM_ORIGINAL = "original";

export type AccountTransaction = ClassifiableTransaction;

type FollowUpKind =
  | { type: "unnamed-iof" | "adjustment" | "unnamed-refund" }
  | { type: "named-iof" | "redemption-tax" | "named-refund"; name: string };

function firstGroup(text: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const name = pattern.exec(text)?.[1];
    if (name) return name;
  }
  return null;
}

function followUpKind(description: string): FollowUpKind | null {
  const text = comparisonKey(description);
  if (UNNAMED_IOF.includes(text)) return { type: "unnamed-iof" };
  if (text === CREDIT_ADJUSTMENT) return { type: "adjustment" };
  if (UNNAMED_REFUND.includes(text)) return { type: "unnamed-refund" };
  const redemption = firstGroup(text, [REDEMPTION_TAX]);
  if (redemption) return { type: "redemption-tax", name: redemption };
  const iof = firstGroup(text, NAMED_IOF);
  if (iof) return { type: "named-iof", name: iof };
  const refund = firstGroup(text, NAMED_REFUND);
  if (refund) return { type: "named-refund", name: refund };
  return null;
}

export function isFollowUp(description: string) {
  return followUpKind(description) !== null;
}

const DAY_MS = 86_400_000;
// The date column may come with a time, which doesn't matter here.
const dayTime = (date: string) => Date.parse(date.slice(0, 10));
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

const toCents = (amount: number) => Math.round(Math.abs(amount) * 100);
const sameAmount = (a: AccountTransaction, b: AccountTransaction) => toCents(a.amount) === toCents(b.amount);
const oppositeSigns = (a: AccountTransaction, b: AccountTransaction) => Math.sign(a.amount) === -Math.sign(b.amount);

// Days from `original` to `followUp`; negative when the original came later.
const daysBetween = (original: AccountTransaction, followUp: AccountTransaction) =>
  (dayTime(followUp.date) - dayTime(original.date)) / DAY_MS;

function isWithinDays(original: AccountTransaction, followUp: AccountTransaction, maxDays: number) {
  const days = daysBetween(original, followUp);
  return days >= 0 && days <= maxDays;
}

const isIofOf = (charge: AccountTransaction, purchase: AccountTransaction, rate: number) =>
  Math.abs(Math.round(toCents(purchase.amount) * rate) - toCents(charge.amount)) <= 1;

// Whether `original` is written as `name`, installment and payment prefix
// aside. After a bank transfer's name comes the document and the bank.
function hasName(original: AccountTransaction, name: string) {
  const text = comparisonKey(original.description).replace(/\s+\d{1,2}\/\d{1,2}$/, "");
  if (text === name) return true;
  if (!PAYMENT_PREFIX.test(text)) return false;
  const payee = text.replace(PAYMENT_PREFIX, "");
  return payee === name || payee.split(" - ")[0] === name.split(" - ")[0];
}

function isRefundOf(refund: AccountTransaction, original: AccountTransaction) {
  const days = daysBetween(original, refund);
  return oppositeSigns(original, refund) && days >= -DAYS_REFUND_BEFORE_PURCHASE && days <= MAX_DAYS_REFUND;
}

function findOriginals(
  followUp: AccountTransaction,
  account: AccountTransaction[],
  isCreditCard: boolean,
): AccountTransaction[] {
  const kind = followUpKind(followUp.description);
  if (!kind) return [];

  if (kind.type === "adjustment") {
    return account
      .filter(
        (other) =>
          followUpKind(other.description)?.type === "unnamed-iof" &&
          daysBetween(other, followUp) === 0 &&
          oppositeSigns(other, followUp) &&
          sameAmount(other, followUp),
      )
      .flatMap((iof) => findOriginals(iof, account, isCreditCard));
  }

  const others = account.filter((other) => other.id !== followUp.id && !isFollowUp(other.description));

  switch (kind.type) {
    case "named-iof":
      return others.filter(
        (other) =>
          other.amount < 0 &&
          comparisonKey(other.description) === kind.name &&
          isWithinDays(other, followUp, MAX_DAYS_NAMED_IOF),
      );
    case "unnamed-iof":
      return others.filter(
        (other) =>
          other.amount < 0 &&
          (isCreditCard
            ? isWithinDays(other, followUp, MAX_DAYS_UNNAMED_IOF) && isIofOf(followUp, other, IOF_RATE)
            : isWithinDays(other, followUp, 0) &&
              (isIofOf(followUp, other, IOF_RATE) || isIofOf(followUp, other, FORMER_IOF_RATE))),
      );
    case "redemption-tax":
      return others.filter(
        (other) => comparisonKey(other.description) === `resgate ${kind.name}` && isWithinDays(other, followUp, 0),
      );
    case "unnamed-refund":
      return others.filter((other) => isRefundOf(followUp, other) && sameAmount(other, followUp));
    case "named-refund": {
      const named = others.filter((other) => isRefundOf(followUp, other) && hasName(other, kind.name));
      const withAmount = named.filter((other) => sameAmount(other, followUp));
      // A partial refund has no purchase of the same amount.
      return withAmount.length > 0 ? withAmount : named;
    }
  }
}

export type FollowUpResult = {
  patch: ClassificationPatch;
  // The original was found but has no category yet: its follow-up must wait
  // for it rather than be classified by its own text.
  waitsForCategory: boolean;
};

/**
 * What to fill in on each pending refund, return or tax, from the transaction
 * it belongs to. By id; the ones without a clear original are left out.
 *
 * `accountTransactions` are the transactions around the pending ones, already
 * classified. Whatever is already filled in on a follow-up never changes.
 */
export function classifyFollowUps(
  pending: AccountTransaction[],
  accountTransactions: AccountTransaction[],
  creditCardIds: ReadonlySet<string>,
): Map<string, FollowUpResult> {
  const byAccount = new Map<string, AccountTransaction[]>();
  for (const transaction of accountTransactions) {
    const account = byAccount.get(transaction.account_id) ?? [];
    account.push(transaction);
    byAccount.set(transaction.account_id, account);
  }

  const results = new Map<string, FollowUpResult>();
  for (const followUp of pending) {
    const originals = findOriginals(
      followUp,
      byAccount.get(followUp.account_id) ?? [],
      creditCardIds.has(followUp.account_id),
    );
    const classifications = new Set(
      originals.map((o) => JSON.stringify([o.entity_id, o.category_id, o.class_id, o.autonomy])),
    );
    // None, or originals that disagree: nothing is copied.
    if (classifications.size !== 1) continue;

    const [original] = originals;
    const patch: ClassificationPatch = {};
    if (!followUp.entity_id && original.entity_id) {
      patch.entity_id = original.entity_id;
      patch.entity_filled_by = FROM_ORIGINAL;
    }
    if (!followUp.category_id && original.category_id) {
      patch.category_id = original.category_id;
      patch.category_filled_by = FROM_ORIGINAL;
      patch.class_id = original.class_id;
      patch.class_filled_by = original.class_id ? FROM_ORIGINAL : null;
      if (!followUp.autonomy && original.autonomy) {
        patch.autonomy = original.autonomy;
        patch.autonomy_filled_by = FROM_ORIGINAL;
      }
    }
    results.set(followUp.id, { patch, waitsForCategory: !original.category_id });
  }
  return results;
}

// The days that hold every original the pending ones could belong to: `from`
// included, `before` not.
export function originalSearchRange(pending: AccountTransaction[]): { from: string; before: string } | null {
  if (pending.length === 0) return null;
  const days = pending.map((transaction) => dayTime(transaction.date)).sort((a, b) => a - b);
  return {
    from: toDay(days[0] - MAX_DAYS_REFUND * DAY_MS),
    before: toDay(days[days.length - 1] + (DAYS_REFUND_BEFORE_PURCHASE + 1) * DAY_MS),
  };
}
