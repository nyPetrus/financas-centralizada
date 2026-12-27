---
name: dashboard-conventions
description: Use when touching the Dashboard page (src/app/page.tsx, dashboard-explorer.tsx) or the transactions panel that opens when a cell is clicked (dashboard-transactions-table.tsx) — page layout, year navigation, click-to-filter state, or the phone bottom sheet. For the monthly tree itself, use dashboard-monthly-table.
---

# Dashboard conventions

`page.tsx` loads one year (`?year=`) and passes it to `DashboardExplorer`, which
holds the monthly tree (see `dashboard-monthly-table`) and the transactions
panel under it.

- **Page**: `max-w-6xl`. The year nav shows only `<` and `>`, with the year in
  their tooltips. On phones the nav is hidden and the tree's month stepper
  changes the year.
- **No charts and no summary cards.** The user had both removed, since the tree
  covers them. Don't add either without a new request. `src/lib/chart-colors.ts`
  is unused but kept for a future chart.
- **Click-to-filter**: one `selection` state, set only by the tree. The panel
  filters the year's transactions in the browser. With nothing selected, nothing
  renders below the tree, not even a hint.
- **The panel is the shared `TransactionsTable`** (`src/components/`), so a
  change there affects Search too. `dashboard-transactions-table.tsx` sets only
  the differences: sorting in local state (a URL sort would lose the filter),
  dates without the year, smaller rows (`compactRows`), its own column
  preferences, no empty message and no "Apply rules" button.
- **On phones the panel is a bottom sheet** (a restyled `Dialog`), titled with
  the selection's symbols plus the month or year, then the count and signed
  total. Closing it clears the selection. Keep
  `grid-cols-[minmax(0,1fr)]` on it, or long descriptions push amounts off
  screen.
