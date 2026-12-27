---
name: budget-conventions
description: Use when touching the Budget page (src/app/budget/) or planned vs. actual numbers — how planned and actual amounts are computed, what is excluded, the variance and its colors, the yearly grid form, or the R$ and category-name formatting used only here.
---

# Budget conventions

`/budget?year=` has two tabs: **Yearly plan** (`yearly-grid.tsx`, a form) and
**Monthly execution** (`monthly-execution.tsx`, planned vs. actual for one
month). `page.tsx` computes both maps on the server, keyed by category, with 12
months each.

## Numbers

- **Planned**: `budget_items.planned_amount`, one row per
  (user, year, month, category), typed as a **positive** number for expenses
  too.
- **Actual**: the signed sum of the month's transactions in that category, so
  expenses are **negative**.
- **Transfer categories are left out**: moving money between own accounts isn't
  income or expense.
- **Transactions with no category don't count anywhere on this page.**
- Deactivated transactions still count.
- Budgeting is per category; class and autonomy play no part.
- The year's transactions come from `fetchAllTransactionsInRange` (more than
  1000 rows a year; see `PITFALLS.md`).

**Known problem, not fixed yet:** variance is `planned - actual`, which adds the
two for expenses: 500 planned and 600 spent gives +1.100 in green instead of
−100 in red. The Total row has the same flaw and also sums income and expenses
together. The progress bar is right, since it uses `Math.abs(actual)`. Changing
this needs its own approved spec.

## Display

- Variance is red below zero and green otherwise. This is over/under budget, not
  the income/expense rule in `amount-color-conventions`. The bar turns red when
  spending passes the plan.
- Monthly execution hides categories with neither a plan nor an actual.
- Amounts keep the `R$` symbol, and categories show icon + name. Both are
  deliberate exceptions, here only (see `transactions-column-formatting` and
  `symbol-display`).

## Yearly grid form

- One "Save budget" button posts every cell as `amount__<categoryId>__<month>`;
  `saveBudgetYear` upserts them all. An empty cell saves as 0.
- Cells are `AmountInput` with `fixed={false}` (no forced decimals). Totals
  refresh only after saving.
- The grid uses `table-fixed` with a `colgroup`. It isn't one of the list pages
  in `table-page-conventions`.
