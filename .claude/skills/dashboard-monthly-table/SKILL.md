---
name: dashboard-monthly-table
description: Use when touching the Dashboard's monthly breakdown tree (dashboard-monthly-breakdown.ts, dashboard-monthly-table.tsx, dashboard-months-menu.tsx), which the user calls "the dynamic table" — its levels, totals, number format, colors, expand/collapse, click-to-filter cells, month columns, phone stepper or frozen header and columns.
---

# Dashboard monthly table ("the dynamic table")

`buildMonthlyBreakdown()` (`dashboard-monthly-breakdown.ts`, pure) builds the
tree; `MonthlyBreakdownTable` (`dashboard-monthly-table.tsx`) renders it;
`dashboard-explorer.tsx` owns the state and builds the tree in the browser,
because the chosen levels are a browser preference.

**"The dynamic table" means this one**, not the transactions table that opens
below it (see `dashboard-conventions`). They've been mixed up before; ask if a
request is unclear.

## Levels

- Type, Autonomy, Category and Class can each be hidden and reordered in the
  "Levels" menu, saved per browser (`dashboard-monthly-table-levels-v2`). Type
  gets no special place in the tree code. With every level hidden, only the
  footer shows.
- Since order varies, style rows by `row.level`, never by depth.
- Keys chain `level:id` onto the parent's key, so expand state is separate per
  branch.
- A row exists only if it has at least one transaction.
- **Type** order: Income, Expenses, Transfers, Uncategorized. Uncategorized
  holds transactions with no category and never has children.
- **Autonomy** order: Baixa, Alta. It uses `effectiveAutonomy()`: the
  transaction's own value, else its class's, else Alta. There's no "none".
- Categories and classes sort by size, largest first, ignoring sign.

## Totals

- **A parent's months come from its own transactions, not from its children.** A
  transaction with no class or category gets no row at that level, so a parent
  can exceed the sum of its visible children. That's intended.
- **Amounts are summed with their sign**, transfers included, so a transfer out
  and back nets to 0.
- The footer comes from `buildMonthTotals(transactions)`, not from the rows,
  which can leave transactions out.
- The last column is labeled with the year and **always sums all 12 months**,
  whichever are visible.
- Deactivated transactions still count.

## Cells

- Whole numbers, no `R$`. Exactly 0 renders empty, footer included.
- Rows with an icon or symbol show only that, with the name as tooltip (see
  `symbol-display`). Uncategorized has none, so it keeps its text. The type
  arrow is `text-base`, muted and not bold.
- **Color comes from the Type row down**: income green, expenses red, the rest
  plain. Rows above Type, or all rows when Type is hidden, have no color. Type
  rows also get a light background and bold numbers. Header and footer have no
  background tint.
- `MONTH_LABELS` is a fixed lowercase pt-BR list, capitalized by CSS. `Intl`
  would add a period ("jan.").

## Clicks

- **Label cell**: expands or collapses, if it has children. It never filters.
- **Month cell**: filters to that row and month. **Year cell**: that row, whole
  year.
- **Header or footer**: that month (or the year) across all rows.
- Clicking the same cell again clears the filter. The selected cell gets a ring;
  the label shows it too when the whole row is selected.
- `MonthlySelection` carries only the fields its row defines (`kind`,
  `autonomy`, `categoryId`, `classId`, `month`), each filtering independently.
- **No hand cursor and no text selection** (`cursor-default select-none`):
  clickable cells only darken on hover, at the user's request.

## Toolbar

- Expand/collapse all, Months, Levels. Starts collapsed. `expanded` lives in
  `DashboardExplorer`, so the button and the rows share it.
- The Months menu hides month columns, saved per browser. Months can't be
  reordered.
- **Phones** show one month at a time with a ‹ › stepper instead of the Months
  menu. Stepping past January or December loads the other year;
  `pendingStep` holds the target month until its data arrives. This is the only
  year control on phones.

## Layout

- Plain `<table>`, auto layout: columns fit their content and may shift as rows
  expand, which the user accepted. The label cell caps at `max-w-56`
  (`max-sm:max-w-36`) and keeps its tight right padding (`pr-0.5`), so there's no
  gap before the first month; amounts are `whitespace-nowrap`.
- **Header, footer, label column and year column stay frozen** inside a
  scrolling box (`max-h-[70vh]`, taller on phones). `sticky` goes on each cell,
  not on `<tr>`. Every sticky cell needs an opaque background, or content shows
  through. Layers: body `z-10`, header and footer `z-20`, corners `z-30`.
