---
name: table-page-conventions
description: Use when adding a list page or changing the structure of an existing table (Search's results, Groups, Entities, Descriptions, Accounts) — table markup, truncation, row selection, toolbar layout, the "⋮" actions menu, column show/hide and order, sorting, add/edit dialogs, phone behavior, or bulk server actions. For the Groups category/class tree, also read groups.md in this folder.
---

# Table page conventions

Each list page is a server `page.tsx` that fetches the rows and a client
`<X>Table` that owns selection, column preferences and row actions. Match this
instead of inventing a layout.

| Page | Table | Page width |
|---|---|---|
| Search (and the Dashboard's panel) | `components/transactions-table.tsx`, shared | `max-w-6xl` |
| Groups (`/categories`; `/classes` redirects there) | `categories/categories-table.tsx`, see [groups.md](groups.md) | `max-w-3xl` |
| Entities | `entities/entities-table.tsx`, rules in `transaction-description-rules` | `max-w-5xl` |
| Entity rules (`/entities/rules`) | `entities/rules/rules-table.tsx` | `max-w-4xl` |
| Descriptions | `descriptions/descriptions-table.tsx` | `max-w-4xl` |
| Accounts | `accounts/accounts-table.tsx`, see `accounts-page` | `max-w-5xl` |

How values look (icons vs. names) is in `symbol-display`.

## Markup

- shadcn `Table` in **auto layout: no `table-fixed`, no `<colgroup>`**, since
  columns can be hidden and reordered. One flat sortable table by default.
- The first column is an unlabeled `<TableHead className="w-0">` with the
  select-all `Checkbox`.
- Each page declares `COLUMNS` (`key`, `label`, `align?`, `cellClassName?`,
  `headerIcon?`, `headerIconOnly?`) and a render function that switches on the
  key. Header and cells both map over `visibleColumns`, so they can't get out of
  step.
- **`truncate` needs a `max-w-*` on the same cell.** In auto layout, `nowrap`
  text makes the column as wide as its content, so `truncate` alone widens the
  table instead of clipping. A `max-w-full` on an inner `Badge` isn't enough. A
  truncating child inside a flex row also needs `min-w-0`.
- `TableCell` wraps by default; that's fine for a column that needn't stay on
  one line.

## Headers

- Titles are centered by default (`SortableTableHead`'s `align`). This doesn't
  affect cells; numbers use `cellClassName: "text-right"`.
- A column that refers to another entity has an icon-only header, using that
  entity's icon from `sidebar-nav.tsx` or below, through `ColumnHeaderIcon`
  (it adds the tooltip and screen-reader text): Category `BoxIcon`, Class
  `TagIcon`, Entity `StoreIcon`, Account `LandmarkIcon`, Autonomy `LockOpenIcon`, Amount
  `BanknoteIcon`, Date `CalendarIcon`.
- An entity's own Name column shows icon and text.

## Selection

- `useRowSelection(rows, getId)`. Descriptions uses `description` as the id,
  since `mapped_descriptions` has no `id` column.
- Row checkboxes stay hidden until hover, focus or checked, and are **always
  visible on touch** (`pointer-coarse:opacity-100`). Keep that class: on a phone
  the checkbox is the only way to reach "⋮". The row needs
  `className="group"`. Base UI marks a checked box with `data-[checked]`.

## Toolbar

`flex items-center justify-between`, two groups:

- **Left**: the "+" (replaced in place by "N selecionadas" when rows are selected),
  then page-wide buttons, then "⋮" while anything is selected.
- **Right**: "Mostrar/Ocultar inativas" when there are inactive rows, then
  `ColumnsMenu` at the far right.

The toolbar renders even with no rows, so "+" stays reachable; the empty message
replaces only the table.

**Page-wide actions are toolbar buttons; actions on selected rows live only in
"⋮"** (`RowActionsMenu`). No action appears in both, and there's no per-row menu
column. The one exception is Accounts' Sync button (see `accounts-page`).

"⋮" shows only the handlers it's given, in this order:

| Item | When |
|---|---|
| Editar | one row; the transactions table also takes several (batch editor) |
| page-specific `extraActions` | Groups; "Criar entidade" for one transaction with no entity; "Juntar" for two or more entities |
| Criar regra | one transaction that has a category |
| Importar | one account |
| Desativar / Ativar | some selected row is active / inactive |
| Excluir | last, red, after a separator; confirm with the count first |

- **The user can't delete transactions or accounts, only deactivate them**, for
  safety. (Bank sync does remove canceled ones, see `pluggy-sync`.)
  Delete exists only for categories, classes, entities and descriptions. Don't add a
  delete path without a new request. Transactions store this as `is_hidden`, but
  the UI says Desativar/Ativar.
- **"Aplicar regras" and "Criar regra" are different.** Apply rules (`SyncButton`,
  on Search, Descriptions and Entities) runs the automatic classification on
  every transaction missing an entity or a category. Create rule turns one row's category and class into a rule, then
  applies the rules.

## Columns menu

`useColumnPreferences(storageKey, defaultOrder, mobileHidden?)` keeps visibility
and order per browser. Use a unique `storageKey` per table. Phones (below `sm`)
keep their own hidden set, starting from `mobileHidden`; order is shared. Use
this, not `hidden sm:table-cell`, which the menu can't override. Hidden on
phones by default: Descriptions' Operator and Class; Entities' Texts, Class and
Autonomy; Groups' Classes and
Autonomy.

## Sorting

- In the URL (`?sort=&dir=`). `sort.ts` exports `SORT_KEYS`, `SortKey` and
  `isSortKey`; the transactions table's is `lib/transaction-sort.ts`. Rows are
  sorted in code, not by the query's `.order()`: on the server for Search,
  Groups, Entities and Descriptions, in the client table for Accounts.
- `sortHref` is built in the client component (functions can't cross the server
  boundary) and must keep the other URL params.
- `SortableTableHead` takes `href` or `onSort`. Only the Dashboard's panel uses
  `onSort`, because a URL change would lose its filter.

## Add and edit dialogs

- "+" is a ghost icon button naming what it adds, such as "Adicionar grupo" (see
  `button-hover-names`). It's rendered inside the table component. With no
  accounts, the transactions table shows "Crie uma conta primeiro" instead.
- An edit dialog opens from its own `editing<X>` state, copied from the selected
  row, and is rendered only while that is set, so it prefills and unmounts
  cleanly.
- Edit errors use the table's one `actionError` paragraph; don't repeat it in
  the dialog. Add dialogs keep their own error.
- Server actions throw `Error`s written for the user (see `throwFriendlyError`
  in `descriptions/actions.ts`), but production hides their text. Show caught
  errors with `errorMessage(err, "…")` (`lib/error-message.ts`), which falls back
  to the given Portuguese text instead of Next.js's English one. A message the
  user must read is returned as `{ error }`, not thrown.

## Phones and touch

- Search, the Dashboard panel and Accounts swap the table for cards below `sm`,
  with `CardListHeader` for select-all and sorting. Both layouts render and are
  toggled with CSS, so hydration doesn't flash. **Tapping a card opens its edit
  dialog**, the one exception to "Edit lives in ⋮".
- Touch sizes live in `components/ui/` under `pointer-coarse:`. Don't add
  padding per page.
- Page padding is `p-4 sm:p-6`. Pages with their own bottom-bar tab hide the
  `<h1>` on phones (`max-md:sr-only`); Budget, Entities and Descriptions, under
  "Mais", keep it (`max-md:text-lg`).
- `useIsMobile()` is false on the server; use `sm:` classes for anything that
  must be right before hydration.

## Bulk server actions

- Take an array, filter with `.in(...)` and `.eq("user_id", user.id)`.
- `revalidatePath` every page that shows the changed data, not just the current
  one. Anything that changes a transaction's data or labels affects `/search`,
  and amounts or categories affect `/budget` and `/` too.
