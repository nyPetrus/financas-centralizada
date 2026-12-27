---
name: transaction-description-rules
description: Use when code inserts or edits a transaction's description, or when touching description rules and automatic categorization (src/app/descriptions/, mapped_descriptions) — the lowercase rule, how rules match, "Aplicar regras", "Criar regra", "Salvar e criar regra" and "Categorizar pendentes".
---

# Transaction description rules

- **`transactions.description` is always stored lowercase.** Manual add and
  edit, Pluggy sync and the CSV parsers all do it; any new path that writes a
  description must too.

## Automatic categorization

A rule (`mapped_descriptions`) gives a category and class to descriptions that
match its text. The UI calls it "regra"; the code also says "mapping".

- **`syncMappedDescriptions()` (`descriptions/actions.ts`) is the only bulk
  categorization, and it touches only transactions with no category.** The user
  had the version that overrode existing categories removed; don't bring it back
  without a new request.
- **Matching** (`applyMappingSet`): `equal_to` beats `starts_with`, which beats
  `contains`. Within one, the longest text wins. Case is ignored. Each
  transaction gets at most one rule.
- The query isn't paged, which holds only while there are fewer than 1000
  uncategorized transactions. A version that reads all transactions must use
  `.range()` (see `PITFALLS.md`).
- It runs from: "Aplicar regras" (Search and Descriptions), "Criar regra" in "⋮",
  "Criar e categorizar pendentes" (new rule) and "Categorizar pendentes" (edited rule).
- "Criar" and "Salvar" alone only store the rule and change no transaction.
- **"Criar regra"** (`syncDescriptionsFromTransactions`) saves the row's exact
  description as an `equal_to` rule, replacing any rule for the same
  description, then runs the categorization.

## Rule dialogs

- The key is `(user_id, description)`. A repeated description gives Postgres
  error `23505`, which `throwFriendlyError` turns into "Já existe uma
  regra para essa descrição."
- `AddMappingDialog` can be opened from elsewhere with `open`/`onOpenChange`,
  `defaultDescription`, `defaultCategoryId`, `defaultClassId` and
  `showTrigger={false}`.
- **"Salvar e criar regra"** in the transaction edit dialog saves the
  transaction, then opens `AddMappingDialog` filled with the saved (lowercase)
  description and the chosen category and class. It mounts only when needed, so
  it always starts from fresh values. The user picks the operator.
- The edit dialog's button says "Categorizar pendentes", not "Criar e categorizar pendentes",
  since nothing is created.
