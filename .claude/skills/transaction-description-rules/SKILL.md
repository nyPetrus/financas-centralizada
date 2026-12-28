---
name: transaction-description-rules
description: Use when code inserts or edits a transaction's description, or when touching the Rules page (src/app/rules/), entities or automatic classification — copying the last equal one, how a rule matches, which rule wins, what is filled in and when, "Aplicar regras", "Criar regra", the preview, "Preenchido pelo app". Also read entities.md for entities, and claude-files.md for Claude's rule files and the bypass.
---

# Rules

- **`transactions.description` is always stored lowercase.** Manual add and
  edit, Pluggy sync and the CSV parsers all do it; any new path that writes a
  description must too.
- **The user wants rules simple**: one description, an optional account, one
  result. Don't add other conditions, or defaults and texts on entities.

## What a rule is

`rules`, plus `rule_texts` (description texts) and `rule_targets` (its accounts).
`fetchRules` reads them as one `Rule`. The database still has columns for
conditions that no longer exist (amount, date, entity, category, class); the app
neither reads nor writes them.

- The description is required, with one or more texts; any of them is enough.
  Texts ignore case and accents (`comparisonKey`). Without an account, the rule is
  for all of them.
- It fills in entity, category, class and autonomy, never description, account,
  amount or date. `entity_action`: `set` (one from the list), `name_after` (the
  rest of the description is the name; needs "Começa com") or `ignore`.
- `ruleProblem` (`lib/rule-input.ts`) says why a rule can't work. The dialog and
  the server both use it.
- **Two active rules can't have the same description and account.** The database compares
  `condition_key`, which `save_rule` writes. Save rules only through that
  function.

## Classification

- **`classifyTransactions()` (`lib/classify-transactions.ts`) decides**, free of
  the database and covered by `npm test`; matching and order are in
  `lib/rules.ts`. `classifyPendingTransactions()`
  (`lib/supabase/classify-pending.ts`) reads the data in pages and saves.
- **It only fills in what's empty; what is filled in never changes.** The user
  had the version that overrode existing categories removed; don't bring it back
  without a new request. An emptied field counts as empty.
- **The order of the steps is the user's choice**; each only gets what the one
  before left:
  1. Refunds and taxes follow their original (below).
  2. A transaction without a category copies entity, category, class and autonomy
     from the last earlier one with a category, the same description and the same
     account (`lib/copy-last.ts`). It copies nothing if its own entity is another.
  3. The rules fill in the rest.
  4. Claude gets the new ones still without a category; see [claude-files.md](claude-files.md).
- **Sync and import copy only to the transactions they just added** (`newSince`):
  older ones may have been left without a category on purpose. Rules apply to
  old ones too. "Aplicar regras" copies to all.
- **Which rule wins**, field by field: with an account; then `equal_to`,
  `starts_with`, `contains`; then the longer text; then the older rule. For the
  entity, `set` wins over `ignore`, which wins over `name_after`, whatever the rest.
- With no rule giving a category, the transaction gets the usual one of its
  entity (`entityDefaultRules`): that of the oldest active rule that fills in both
  and is for every account. Newer rules for the same entity are its exceptions,
  such as a pharmacy order through ifood, which goes to health.
- **Category, class and autonomy of a rule go in together**, only when the
  category is empty. If that rule has no autonomy, the next one that matches
  gives it.
- **Refunds, returns, credits and taxes follow their original** (`classifyFollowUps()`,
  `lib/match-original.ts`): they take its entity, category, class and autonomy,
  over what the rules would give. The user wants this always. The original
  is in the same account: a tax by name or by rate (`IOF_RATE`), a refund by
  name or by equal amount, up to 120 days before. The wordings and time limits
  are at the top of that file; a new bank wording goes there. With no original,
  or originals classified differently, nothing is copied. A
  refund whose original has no category yet waits for a later run.
  Taxes with no purchase behind them, such as IPVA, are ordinary transactions.
- It runs at the end of a bank sync or CSV import that added transactions
  (`classifyAfterLoad`, where a failure is only logged), from "Aplicar regras"
  (Search and Rules) and on saving a rule. **Saving fills in only what that rule
  wins** (`ruleId`), and copies nothing.

## What filled each field

- `transactions.*_filled_by` (`lib/filled-by.ts`) holds the rule's id, `original`
  when the value came from the original transaction, `copy:<transaction id>` or
  `file:<change id>`. What it names may be gone, so it's no foreign key.
- **A database trigger clears it when the value changes without it**, so every
  way of editing is covered. Code that edits transactions must not handle it.
- The edit dialog shows it (`FilledByNotes`, "Preenchido pelo app"), with links to `/rules?rule=<id>`,
  which opens the rule.

## The page and the dialog

- `/rules` has three tabs, as links: Regras, Entidades (`?tab=entities`) and
  Arquivos (`?tab=files`).
- The rule text wraps instead of truncating: half a rule means something else.
  The words come from `lib/describe-rule.ts`, written on the server so that the
  list can be sorted and searched by them.
- `RuleDialog` is the same everywhere. "Criar regra" in a transaction's "⋮" and
  "Salvar e criar regra" open it filled in (`ruleFromTransaction`); nothing is
  saved until the user confirms.
- One screen with every field, one "Salvar" button and a one-line preview, by the
  user's choice.
- **The preview runs the same `classifyTransactions` with the draft rule**, so its
  number is that of saving. Keep it so.
- Rules can be turned off. An inactive one fills in nothing and doesn't count
  when choosing the winner.
