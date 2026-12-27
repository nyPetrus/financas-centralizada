---
name: transaction-description-rules
description: Use when code inserts or edits a transaction's description, or when touching the Rules page (src/app/rules/), entities or automatic classification — how a rule's conditions match, which rule wins, what is filled in and when, "Aplicar regras", "Criar regra", the preview, "Preenchido por regra". For the Entities tab, renaming, merging and deleting entities, also read entities.md.
---

# Rules

- **`transactions.description` is always stored lowercase.** Manual add and
  edit, Pluggy sync and the CSV parsers all do it; any new path that writes a
  description must too.
- **Rules are the only thing that fills in transactions**, by the user's choice:
  one place, "se… então…". Don't add defaults or texts to entities again.

## What a rule is

`rules`, plus `rule_texts` (description texts) and `rule_targets` (entities,
accounts, categories and classes of the conditions). `fetchRules` reads them as
one `Rule`.

- **All conditions must hold**; within one, any of its items is enough. A rule
  without conditions would apply to everything, so the database refuses it.
- Texts ignore case and accents (`comparisonKey`). Amounts are compared without
  the sign; `direction` limits the rule to money in or out. Both ends of a period
  count.
- It fills in entity, category, class and autonomy, never description, account,
  amount or date. `entity_action`: `set` (one from the list), `name_after` (the
  rest of the description is the name; needs "Começa com") or `ignore`.
- `ruleProblem` (`lib/rule-input.ts`) says why a rule can't work. The dialog and
  the server both use it.
- **Two active rules can't have the same conditions.** The database compares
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
- **Which rule wins**, field by field: more conditions; then the more specific
  field (`CONDITION_FIELDS`); then `equal_to`, `starts_with`, `contains`; then the
  longer text; then the older rule. For the entity, `set` wins over `ignore`,
  which wins over `name_after`, whatever the number of conditions.
- A description rule therefore beats "Se a entidade é": a pharmacy order through
  ifood goes to health, not to ifood's own category.
- **Category, class and autonomy of a rule go in together**, only when the
  category is empty. If that rule has no autonomy, the next one that matches
  gives it.
- It repeats until nothing changes, so a rule can depend on what another filled
  in.
- **Refunds, returns, credits and taxes follow their original** (`classifyFollowUps()`,
  `lib/match-original.ts`): they take its entity, category, class and autonomy,
  over what the rules would give. The user wants this always. The original
  is in the same account: a tax by name or by rate (`IOF_RATE`), a refund by
  name or by equal amount, up to 120 days before. The wordings and time limits
  are at the top of that file; a new bank wording goes there. With no original,
  or originals classified differently, nothing is copied. It runs after the
  rest, so a refund whose original has no category yet waits for a later run.
  Taxes with no purchase behind them, such as IPVA, are ordinary transactions.
- It runs at the end of bank sync and CSV import (`classifyAfterLoad`, where a
  failure is only logged), from "Aplicar regras" (Search and Rules) and from the
  rule dialog's "… e classificar pendentes". "Criar" and "Salvar" alone change no
  transaction.

## Which rule filled each field

- `transactions.*_filled_by` holds the rule's id, or `original` when the value
  came from the original transaction. The rule may be gone, so it's no foreign
  key.
- **A database trigger clears it when the value changes without it**, so every
  way of editing is covered. Code that edits transactions must not handle it.
- The edit dialog shows it (`FilledByNotes`), with links to `/rules?rule=<id>`,
  which opens the rule.

## The page and the dialog

- `/rules` has two tabs, as links: Regras and Entidades (`?tab=entities`).
- The rule text wraps instead of truncating: half a rule means something else.
  The words come from `lib/describe-rule.ts`, written on the server so that the
  list can be sorted and searched by them.
- `RuleDialog` is the same everywhere. "Criar regra" in a transaction's "⋮" and
  "Salvar e criar regra" open it filled in (`ruleFromTransaction`); nothing is
  saved until the user confirms.
- An added condition left empty blocks saving, since the rule would be wider than
  it looks.
- **The preview runs the same `classifyTransactions` with the draft rule**, so its
  numbers are those of the real run. Keep it so.
- Rules can be turned off. An inactive one fills in nothing and doesn't count
  when choosing the winner.

## Old tables

`mapped_descriptions`, `entity_patterns`, `entity_rules` and the default columns
of `entities` are an unused copy kept until the user checks the conversion.
`lib/convert-rules.ts` goes away with them, in migration 0030. Never read or write
them.
