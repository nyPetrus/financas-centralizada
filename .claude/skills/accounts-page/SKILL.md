---
name: accounts-page
description: Use when touching the Accounts page (src/app/accounts/accounts-table.tsx, add-account-menu.tsx, actions.ts) — the Account, Last update, Transactions and Balance columns, the phone cards, the "+" menu for adding or connecting an account, the Sync button, or who owns the account name.
---

# Accounts page

Follows `table-page-conventions`, plus what's specific to this page. Bank sync
is in `pluggy-sync`; CSV import is in `statement-import`.

## Columns

- **Account** (key `name`): type icon, name, then an "Inativa" badge. `max-w-56`
  on the cell and `min-w-0 truncate` on the name, so only the name shrinks and
  the table never scrolls sideways. There's no separate Type column.
- **Last update** (key `lastSync`, kept so saved preferences survive): a source
  icon, then `DD/MM/YY HH:mm` in local time, or "—".
  - Synced accounts show `updated_at`, which only bank sync writes. Editing an
    account must not touch it.
  - Manual accounts show `last_imported_at`, set by CSV import.
  - `AccountSourceIcon` depends on `is_automatic` (plug or file), not on the
    free-text `source`. There's no separate Source column.
- **Transactions**: the signed sum of all the account's transactions, whatever
  their date.
- **Balance**: `current_balance`. Money format is in
  `transactions-column-formatting`.

**The name belongs to the user.** The bank's name is only the starting value,
and sync never overwrites it. It's the only name an account has; there's no
alias field.

## Toolbar

- **"+" is a menu** (`AddAccountMenu`): "Manualmente" opens the form; "Conectar"
  gets a Pluggy token and opens the bank connection, then syncs. There's no
  separate "Connect bank" button; don't add one. `PluggyConnect` must load with
  `ssr: false`, since it touches `window` on import.
- **Sync is a visible button**, the one selection action outside "⋮", at the
  user's request. It shows only while a bank-connected account is selected and
  syncs each distinct `pluggy_item_id` once. "⋮" therefore has no Sync item.
- Deactivating an account hides it on this page only. Its transactions still
  count everywhere, and account pickers still list it.

## Phone cards

Checkbox; type icon and name over source icon and last update; on the right, the
balance over the transactions total marked `Σ` (touch has no tooltips). A manual
account never imported shows no last update. Tapping opens the edit dialog.
