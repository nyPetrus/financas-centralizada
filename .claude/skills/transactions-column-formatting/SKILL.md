---
name: transactions-column-formatting
description: Use when touching how the transactions table (src/components/transactions-table.tsx, shared by Search and the Dashboard) shows Date, Amount, Balance, Account or Description, or when formatting money anywhere in the app (R$ symbol, decimals).
---

# Transactions table column formatting

## Money, app-wide

`pt-BR` format through each file's own `formatCurrency`:

| Where | Format |
|---|---|
| Transactions, Accounts, Search total | `1.234,56`, no `R$` |
| Dashboard monthly tree | `1.235`, no decimals, no `R$` |
| Budget | `R$ 1.234,56`, the only place with the symbol |

Colors are in `amount-color-conventions`.

## Columns

- **Date**: `11 set 26` on Search, `11 set` on the Dashboard (`showYear`), which
  always shows one year. Don't make them match without asking. Fixed month list
  with no periods, read with `getUTC*`, and `whitespace-nowrap`.
- **Description**: `max-w-64 truncate`.
- **Entity**: its name, left-aligned under a centered title, `max-w-40 truncate`;
  "—" when there is none. The description stays in its own column.
- **Account**: a `Badge` with the type icon, then the name. `max-w-40` on the
  cell and `min-w-0 truncate` on the name, so the name gives way, not the icon.
- **Category and Class**: icon only (see `symbol-display`). No category shows
  "Sem grupo" in orange; no class shows "—".
- **Amount**: right-aligned.
- **Balance**: right-aligned, muted, empty when null. It holds the statement's
  own value for CSV imports (`statement-import`) or the end-of-day value for
  synced bank accounts (`pluggy-sync`).

All sorting goes through `sortTransactions()` in `lib/transaction-sort.ts`, used
by both pages. Date, Entity, Account, Category, Class and Amount have icon-only headers
(see `table-page-conventions`).
