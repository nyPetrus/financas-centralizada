# Entities

An entity is who the money went to or came from: a shop, a company, a person.
It's optional on a transaction (`transactions.entity_id`). The bank's
description is never changed.

- **The name is always stored lowercase**, by the user's choice.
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
