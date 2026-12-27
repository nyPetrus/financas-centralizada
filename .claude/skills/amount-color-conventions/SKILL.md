---
name: amount-color-conventions
description: Use when coloring an income or expense amount anywhere — the transactions table, Search's total, the Dashboard's monthly tree or a future chart. The rule differs by place, and Budget's variance colors are a separate concept.
---

# Amount color conventions

- **Transactions table and totals (Search, Dashboard panel): only amounts of
  zero or more get a color**, `text-emerald-600`. Negative amounts use the default
  text color. Rows in a transfer category are `text-muted-foreground` whatever
  their sign.
- **The Dashboard's monthly tree is the exception**: income is always
  `text-emerald-600` and expenses always `text-destructive` (`TYPE_COLOR`, see
  `dashboard-monthly-table`). Don't copy this to other tables.
- **Budget's variance** is over/under budget, not income/expense, and has its
  own red and green (see `budget-conventions`).
- **Charts**: there are none today. If one comes back, take its colors from
  `src/lib/chart-colors.ts` (`EXPENSE_HUE`, `INCOME_HUE`, `TRANSFER_HUE`, their
  `_FLAT` versions and `sequentialColor`), which match the app's red, green and
  gray. The file is kept for this although nothing uses it.
