---
name: transaction-description-rules
description: Use when code inserts or edits a transaction's description, or when touching entities (src/app/entities/), description rules (src/app/descriptions/) or automatic classification — how texts match, what is filled in and when, "Aplicar regras", "Criar regra", "Criar entidade". For entities, also read entities.md.
---

# Transaction description rules

- **`transactions.description` is always stored lowercase.** Manual add and
  edit, Pluggy sync and the CSV parsers all do it; any new path that writes a
  description must too.

## Automatic classification

Two sources fill in a transaction: an **entity** (`entities`, which entity rules
can also create, see [entities.md](entities.md)) and a **description rule** (`mapped_descriptions`),
which gives a category and class to descriptions that match its text. The UI
calls it "regra"; the code also says "mapping".

- **`classifyTransactions()` (`lib/classify-transactions.ts`) decides by
  text**, free of the database and covered by `npm test`.
  `classifyPendingTransactions()` (`lib/supabase/classify-pending.ts`) reads the
  data in pages and saves the result.
- **It only fills in what's empty; what is filled in never changes.** The user
  had the version that overrode existing categories removed; don't bring it back
  without a new request. An emptied field counts as empty, so it can be filled
  in again.
- **Order**: the entity's default category and class; without one, the
  description rules.
- **Matching**, for entity texts and rules: `equal_to` beats `starts_with`, which
  beats `contains`. Within one, the longest text wins (`lib/text-match.ts`). Case
  is ignored. Accents are ignored only for entities (`comparisonKey`).
- **Refunds, returns, credits and taxes follow their original** (`classifyFollowUps()`,
  `lib/match-original.ts`): they take its entity, category, class and autonomy,
  over what their own text would give. The user wants this always. The original
  is in the same account: a tax by name or by rate (`IOF_RATE`), a refund by
  name or by equal amount, up to 120 days before. The wordings and time limits
  are at the top of that file; a new bank wording goes there. With no original,
  or originals classified differently, nothing is copied. It runs after the
  rest, so a refund whose original has no category yet waits for a later run.
  Taxes with no purchase behind them, such as IPVA, are ordinary transactions.
- It runs at the end of bank sync and CSV import (`classifyAfterLoad`, where a
  failure is only logged) and from: "Aplicar regras" (Search, Descriptions and
  Entities), "Criar regra" in "⋮", "Criar e classificar pendentes" (new rule or
  entity), "Classificar pendentes" (edited rule) and "Salvar e classificar
  pendentes" (edited entity).
- "Criar" and "Salvar" alone only store the rule and change no transaction.
- **"Criar regra"** (`syncDescriptionsFromTransactions`) saves the row's exact
  description as an `equal_to` rule, replacing any rule for the same
  description, then runs the classification.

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
- The edit dialog's button says "Classificar pendentes", not "Criar e classificar pendentes",
  since nothing is created.
