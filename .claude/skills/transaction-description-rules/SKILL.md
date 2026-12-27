---
name: transaction-description-rules
description: Use when code inserts or edits a transaction's description, or when touching description rules and automatic categorization (src/app/descriptions/, mapped_descriptions) — the lowercase rule, how rules match, "Apply rules", "Create rule", "Save and map description" and "Sort unmapped".
---

# Transaction description rules

- **`transactions.description` is always stored lowercase.** Manual add and
  edit, Pluggy sync and the CSV parsers all do it; any new path that writes a
  description must too.

## Automatic categorization

A rule (`mapped_descriptions`) gives a category and class to descriptions that
match its text. In the UI it's called a "mapping" or a "rule".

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
- It runs from: "Apply rules" (Search and Descriptions), "Create rule" in "⋮",
  "Create and sort unmapped" (new rule) and "Sort unmapped" (edited rule).
- "Create" and "Save" alone only store the rule and change no transaction.
- **"Create rule"** (`syncDescriptionsFromTransactions`) saves the row's exact
  description as an `equal_to` rule, replacing any rule for the same
  description, then runs the categorization.

## Rule dialogs

- The key is `(user_id, description)`. A repeated description gives Postgres
  error `23505`, which `throwFriendlyError` turns into "A mapping for this
  description already exists."
- `AddMappingDialog` can be opened from elsewhere with `open`/`onOpenChange`,
  `defaultDescription`, `defaultCategoryId`, `defaultClassId` and
  `showTrigger={false}`.
- **"Save and map description"** in the transaction edit dialog saves the
  transaction, then opens `AddMappingDialog` filled with the saved (lowercase)
  description and the chosen category and class. It mounts only when needed, so
  it always starts from fresh values. The user picks the operator.
- The edit dialog's button says "Sort unmapped", not "Create and sort unmapped",
  since nothing is created.
