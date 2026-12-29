---
name: pluggy-sync
description: Use when touching bank sync through Pluggy (src/app/accounts/pluggy-actions.ts, src/lib/pluggy/) or investigating a wrong, missing or duplicated synced transaction or balance — amount signs, currency, pending cutoff, credit card duplicates, end-of-day balance, deletions, and what sync may not overwrite.
---

# Pluggy sync

`syncPluggyItem(itemId)` syncs one bank connection (an "item" holds one or more
accounts). It runs only when the user presses Sync on Accounts or finishes
connecting a bank; there is no background job. This code sets the numbers the
whole app shows and only the reversed-installments step has tests, so check
changes against real data.

## Order of work

1. `waitForPluggyUpdate`: asks the bank for fresh data (`updateItem`), then
   polls for up to 40 s. Reading without this returns Pluggy's cache, which can
   be days old. The page sets `maxDuration = 60` to fit it; keep headroom. If a
   connector rejects on-demand updates, the cached data is used.
2. Bank still updating, login error, confirmation needed and outdated each
   throw their own message, before anything is written.
3. For each account: update or insert it, fetch all its transactions, filter,
   upsert by `pluggy_transaction_id`, then delete stale rows.

## Amounts

- **Everything is BRL.** `accountAmount()` prefers `amountInAccountCurrency`;
  `amount` alone is in the purchase's original currency.
- **Sign comes from `type`**: `DEBIT` negative, anything else positive,
  whatever sign Pluggy sends.
- **A credit card's `current_balance` is stored negative** (it's debt), so it
  sums correctly with bank balances.

## Which transactions are kept

- **Pending** ones only through tomorrow (UTC). Later ones are forecasts, such
  as future installments, and wait until they post.
- **`dropBillLineDuplicates`**: cards on Nubank and XP report some transactions
  twice, live and again as a bill line (a `billId` and no `cardNumber`). The
  bill copy is dropped when a live twin has the same day in Brasília time,
  amount and type. Descriptions differ between copies, so don't match on them.
  With no twin, the bill copy stays.
- **`dropReversedInstallments`** (`src/lib/pluggy/reversed-installments.ts`, cards
  only): after a purchase in installments is refunded, Pluggy keeps sending its
  later installments, which no bill has. They are dropped when a refund equal to
  installment 1 came within 60 days of it. The charge and the refund stay.
- **Stale rows are deleted.** Pluggy silently stops returning canceled
  transactions, so any `source = 'pluggy'` row of the account missing from the
  current fetch is removed. Existing ids load with `.range()` paging (see
  `PITFALLS.md`). Rows with source `csv` or `manual` are never touched. An
  account that returns zero transactions is skipped, so nothing is deleted.

## Balance per transaction

`endOfDayBalances()` works back from the account's current balance, one day at a
time, and gives every transaction of a day the same end-of-day value. It's per
day because `transactions.date` has no time, so order within a day is unknown.
Left empty for credit cards and for accounts whose current balance is 0 (XP
reports 0 for all). A transaction missing from Pluggy skews every earlier day.

## What sync may overwrite

- **Never the account's `name`**: it belongs to the user after the first insert.
  That's why accounts use separate update and insert, not an upsert.
- It does overwrite the account's source, type, balance and `updated_at` (see
  `accounts-page`).
- Transactions keep `entity_id`, `category_id`, `class_id`, `autonomy` and `is_hidden`, but
  their date, description, amount and account are rewritten, so a manual edit to
  those on a synced row is lost at the next sync.
- At the end, `classifyAfterLoad` fills in empty entities and categories (see
  `transaction-description-rules`). The caller then calls
  `requestNewClassification` once for all the banks.
- Descriptions are stored lowercase (see `transaction-description-rules`).
