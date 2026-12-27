# Entities

An entity is who the money went to or came from: a shop, a company, a person.
It's optional on a transaction (`transactions.entity_id`). The bank's
description is never changed.

- **The name is always stored lowercase**, by the user's choice. Accents are kept,
  but ignored when comparing, so two names can't differ only by accents
  (`findNameConflict`).
- **Texts** (`entity_patterns`) are the ways the bank writes the name, stored
  trimmed and lowercase. A text belongs to one entity only: `findTextConflict`
  (`entities/actions.ts`) names the one that has it.
- **Default category, class and autonomy** are optional: leave them empty for
  who sells a bit of everything. Changing them affects only transactions
  classified from then on.
- **The default autonomy is written on the transaction, and only along with a
  new category**, so an already classified transaction keeps its autonomy.
- A company's subscription is an entity of its own, apart from its other sales;
  the longer text tells them apart.
- **Inactive entities** stay on their transactions, but aren't recognized, don't
  give defaults and aren't offered in pickers. Deleting one in use is refused.
- **Picking an entity in a form** fills in the category and class if empty
  (`withEntityDefaults`). The batch editor does the same on the server
  (`fillEntityDefaults`), unless the edit sets a category or class.
- `EntityPicker` is the picker everywhere: a list with a search box, since there
  can be hundreds.
- `EntityDialog` creates and edits. "Criar entidade" in a transaction's "⋮" opens
  it with the description as name and text; it shows only for one transaction
  with no entity.
- **An iFood order's entity is ifood, whatever the shop**, by the user's choice.
  Its group comes from the description rules, so ifood has no default category.
  The subscription is another entity, ifood club.

## Entity rules

`/entities/rules` ("Regras" on the Entities page) holds the rules that create
entities (`entity_rules`). The logic is in `lib/entity-rules.ts`.

- **Kinds**: `name_after` ("O nome vem depois de": the description starts with
  the text and the rest is the name) and `ignore` ("Não gerar entidade"), which
  wins over it. The texts of existing entities win over both.
- `cleanName` drops what isn't the name: installment, CPF or CNPJ, bank, branch.
- **An entity is created from the 2nd transaction with the name**, counting old
  ones still without an entity. It has no defaults and shows "Automática"
  (`is_generated`) until someone edits it.
- **`source_name` is the name as the bank writes it, without accents.** It keeps
  recognizing the entity after a rename and must not be edited.
- A name that belongs to an inactive entity is neither filled in nor created
  again.
- Refunds and taxes never create entities; they follow their original.
- **Saving a rule changes no transaction.** The dialog's preview uses the same
  functions as the classification (`groupByName`, `nameOutcome`), so both give
  the same names; keep it so.
