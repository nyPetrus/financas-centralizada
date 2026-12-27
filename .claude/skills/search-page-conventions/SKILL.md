---
name: search-page-conventions
description: Use when touching the Search page (src/app/search/) — the filter bar, its chips, suggestions and editors, the default month, the query and its paging, the results summary, the phone cards — or the batch editor for selected transactions (components/bulk-edit-dialog.tsx). For URL params and matching rules of each filter, also read filters.md in this folder.
---

# Search page conventions

`/search` is the app's transactions page: seven optional filters (Account,
Category, Class, Autonomy, Description, Date, Amount), combined with AND, over
all history. `/transactions` only redirects here, turning `?month=` into a date
filter.

## When it queries

- **Opens on the current month**: with no filter in the URL, `page.tsx` applies
  a date filter, shown as a normal removable chip.
- **Clearing every chip pushes `/search?cleared=1`**, which stays empty instead
  of going back to the month.
- **With no filters, nothing is queried and nothing renders below the bar.**
  Keep this guard: without it a bare load reads the whole history. The user had
  the hint text for this state removed.
- **Results page through `.range()`** (see `PITFALLS.md`). `buildQuery()` runs
  again for each page, because a Supabase query builder can be executed only
  once. The query has no `.order()` today, so page boundaries aren't guaranteed
  past 1000 results.

## State

The URL holds everything. `filters.ts` is the only place that knows its shape
(`parseFilters` and `filtersToSearchParams`, see [filters.md](filters.md)). The
bar pushes a new URL and the server runs the query again; results aren't
re-filtered in the browser. Sorting and filtering each keep the other's params.

## Filter bar (`filter-bar.tsx`, `filter-editors.tsx`)

- One line: a chip per active filter in `FIELDS` order, then a text input.
- **Chips**: click to edit, ✕ to remove, a last ✕ to clear all. Values with a
  symbol show only it, up to 5; names show up to 2, then `+N`. A colon appears
  only before list-style values (`Account: …`), not phrases (`Amount > -50`).
- **Input**: empty, it lists the fields. Typing offers ready filters: Amount if
  the text is a number, `Description contains "…"`, and up to 6 matching values.
  Text that starts a field name lists fields first. Enter takes the highlighted
  one, Backspace on an empty input removes the last chip, Escape closes.
- **Every finished edit applies at once.** There's no overall Apply. A local copy
  of the filters updates the chips before the server answers.
- **Editors**: `CheckboxEditor` (search box above 8 options; applying none
  removes the filter), `OperatorEditor` (visible operator choice; don't replace
  it with typed prefixes, which the user rejected as hidden) and `DateEditor`
  (Year, Month or Day, plus shortcuts). Changing the date level clears its value.
- The panel is an inline `div`, not a portal; the outside-click check relies on
  that.
- **On phones** an open editor becomes a bottom sheet; suggestions stay a
  dropdown. The checkbox search box focuses itself only with a mouse, so the
  keyboard doesn't cover the list. `interactiveWidget: "resizes-content"` in
  `layout.tsx` keeps the sheet above the keyboard.

## Results

- **Summary**: the count and the signed total, green when zero or more (see
  `amount-color-conventions`). It includes deactivated transactions.
- **Table**: the shared `TransactionsTable` (`src/components/`), also used by
  the Dashboard, so changes there affect both. `search-table.tsx` adds only URL
  sorting, dates with the year, the "Apply rules" button and the empty message.
- **Phone cards** (`TransactionCardList`, shared too): description over date and
  account on the left; amount over category and class icons on the right. No
  category shows "Uncategorized" in orange.

## Batch edit

With several rows selected, Edit opens `BulkEditDialog` →
`bulkUpdateClassification` (`transactions/actions.ts`).

- Category, Class and Autonomy each start at **"No change", which is different
  from clearing**. Only fields present in `updates` are written; clearing
  ("Uncategorized", "No class", "Class default") sends `null`.
- Picking a category limits Class to its classes and drops one that no longer
  fits.
- Success clears the selection.

There's no `search/actions.ts`: this page uses `transactions/actions.ts`. Any
action elsewhere that changes what a transaction shows must also
`revalidatePath("/search")`.
