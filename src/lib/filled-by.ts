// What the *_filled_by columns of a transaction hold, besides the id of a rule.
// Not foreign keys: what they name may be gone.

/** The value came from the transaction that a refund or a tax belongs to. */
export const FROM_ORIGINAL = "original";

const COPY_PREFIX = "copy:";

/** The value was copied from the last transaction like this one. */
export const copiedFrom = (transactionId: string) => `${COPY_PREFIX}${transactionId}`;

/** The id of the transaction it was copied from, or null. */
export const copySource = (filledBy: string) =>
  filledBy.startsWith(COPY_PREFIX) ? filledBy.slice(COPY_PREFIX.length) : null;

const FILE_PREFIX = "file:";

/** The id of the classification_changes row that a rule file led to, or null. */
export const fileChange = (filledBy: string) =>
  filledBy.startsWith(FILE_PREFIX) ? filledBy.slice(FILE_PREFIX.length) : null;
