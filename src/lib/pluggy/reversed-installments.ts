type CardTransaction = {
  id: string;
  date: Date;
  description: string;
  type: string;
};

const DAY = 24 * 60 * 60 * 1000;
// Installments of one purchase differ by a few cents, the first being larger.
const CENTS_APART = 5;
const REFUND_WINDOW_DAYS = 60;

function parseInstallment(description: string) {
  const match = description.trim().match(/^(.*?)\s+(\d{1,2})\/(\d{1,2})$/);
  if (!match) return null;
  return { merchant: match[1].toLowerCase(), number: Number(match[2]), total: Number(match[3]) };
}

/**
 * When a purchase in installments is reversed, the card refunds what was
 * charged, but Pluggy keeps sending the later installments as they come due,
 * although no bill has them. This drops them.
 *
 * A purchase counts as reversed when a refund equal to its first installment
 * arrives within 60 days, while later installments are still to come. Only the
 * installments dated after the refund are dropped, so the charge and its refund
 * stay and cancel out.
 */
export function dropReversedInstallments<T extends CardTransaction>(transactions: T[], amountOf: (transaction: T) => number): T[] {
  const cents = (transaction: T) => Math.round(Math.abs(amountOf(transaction)) * 100);

  const installments = transactions.flatMap((transaction) => {
    const parsed = transaction.type === "DEBIT" ? parseInstallment(transaction.description) : null;
    return parsed ? [{ ...parsed, transaction }] : [];
  });
  const refunds = transactions
    .filter((transaction) => transaction.type === "CREDIT")
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const dropped = new Set<string>();

  for (const refund of refunds) {
    for (const first of installments) {
      if (first.number !== 1) continue;
      const wait = refund.date.getTime() - first.transaction.date.getTime();
      if (wait < 0 || wait > REFUND_WINDOW_DAYS * DAY) continue;
      if (cents(refund) !== cents(first.transaction)) continue;

      for (const later of installments) {
        if (
          later.number > 1 &&
          later.merchant === first.merchant &&
          later.total === first.total &&
          Math.abs(cents(later.transaction) - cents(first.transaction)) <= CENTS_APART &&
          later.transaction.date > refund.date
        ) {
          dropped.add(later.transaction.id);
        }
      }
    }
  }

  return transactions.filter((transaction) => !dropped.has(transaction.id));
}
