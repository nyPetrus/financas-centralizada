---
name: symbol-display
description: Use when showing a category, class, transaction type, autonomy or account anywhere (table cell, chip, tree row, dropdown, filter list) — whether to show the icon, the name or both, which shared component renders it, and how to center it.
---

# Symbol display

**A value's name appears only in its own original table. Everywhere else, a
value that has a symbol shows only the symbol, with the name as a `title`
tooltip.** App-wide rule set by the user. Values without a symbol
("Sem grupo", descriptions) keep their text. A missing class is "—" in a
table cell and "Sem subgrupo" in Search's filters.

| Value | Symbol | Source | Render with | Original table |
|---|---|---|---|---|
| Category | its icon | `categories.icon` | `CategoryIcon` | Groups |
| Class | its icon | `classes.icon` | `CategoryIcon` | Groups |
| Type | `➔` rotated: income up, expense down, transfer right | `TRANSACTION_TYPE_SYMBOLS` + `TRANSACTION_TYPE_SYMBOL_ROTATION` (`@/lib/transaction-type`) | inline-block/flex wrapper, or rotation is ignored | none |
| Autonomy | closed padlock = Baixa, open = Alta | `AUTONOMY_ICONS` (`@/lib/classification`) | `AutonomyIcon` | none |
| Account type | bank / piggy bank / card / ellipsis | `account-type-icon.tsx` | `AccountTypeIcon` | none |

Alta's padlock is custom-drawn, opening to the left, at the user's request; the
Autonomy column header keeps lucide's `LockOpenIcon`.

Entities have no icon: show the name. Accounts themselves have no icon: show the account's type icon, then its name.
Icons always sit left of names. The stored account type `manual` is labeled
"Outra".

## Exceptions (both confirmed by the user)

- **Pickers** (dropdowns, checkbox lists, filter suggestions) show symbol
  **and** name, because choosing from bare icons is error-prone. Use
  `CategoryOptionLabel` (categories and classes), `AccountOptionLabel`,
  `AccountTypeOptionLabel`, `AutonomyOptionLabel`,
  `TransactionTypeOptionLabel`. Options with no symbol ("Nenhum", "Sem alteração")
  stay text.
- **The bypass list** (Rules) shows symbol and name, since the user picks what to
  approve by them.
- **Budget** shows icon + name: the category is each row's only label.

If it's unclear whether something is a picker or a display, ask.

## Icons, not colors

Categories and classes are identified by an icon key into `CATEGORY_ICON_MAP`
(`src/lib/category-icons.ts`). Don't add a per-category color. Always render
through `CategoryIcon`, which handles unknown keys, and pick with
`IconSwatchPicker`.

## Category or class as a table column

Icon only, centered, no `Badge`:

```tsx
<span title={category.name} className="inline-flex">
  <CategoryIcon icon={category.icon} className="size-4" />
</span>
```

with `cellClassName: "text-center"`. Keep the `inline-flex` span: Tailwind
makes `svg` `display: block`, so `text-center` alone doesn't move a bare icon.
