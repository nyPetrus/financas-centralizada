# Entities

An entity is who the money went to or came from: a shop, a company, a person.
It's optional on a transaction (`transactions.entity_id`). The bank's
description is never changed.

- **The name is always stored lowercase**, by the user's choice. Accents are kept,
  but ignored when comparing, so two names can't differ only by accents
  (`findNameConflict`).
- **An entity is only a name.** What leads to it and what it gives are rules.
  `fetchEntities` works out `category_id`, `class_id` and `autonomy` from the "Se a
  entidade é" rules (`entityDefaults`); the columns with those names in the table
  are not used.
- **Picking an entity in a form** fills in the category and class if empty
  (`withEntityDefaults`). The batch editor does the same on the server
  (`fillEntityDefaults`), unless the edit sets a category or class.
- A company's subscription is an entity of its own, apart from its other sales;
  the longer text tells them apart.
- **Inactive entities** stay on their transactions, but no rule fills them in or
  matches on them, and pickers don't offer them.
- `EntityPicker` picks one, everywhere: a list with a search box, since there can
  be hundreds. `MultiPicker` picks several, in a rule's conditions.
- **An iFood order's entity is ifood, whatever the shop**, by the user's choice.
  The subscription is another entity, ifood club.

## The tab

- The transaction count comes from the view `entity_transaction_counts`, never
  from a stored number, and links to the entity in Search. An entity with none
  isn't in the view.
- **"Sem transações" includes inactive entities**, so that all can be selected
  and deleted at once.
- **Only entities with no transactions can be deleted** (`delete_entities`), one
  or many. Rules that fill in the entity, or check only for it, go too; from
  other rules it's just removed. `rulesDeletedWith` gives the dialog the same
  count: keep both in step.

## Names from descriptions

The logic of `name_after` is in `lib/entity-names.ts`.

- `cleanName` drops what isn't the name: installment, CPF or CNPJ, bank, branch.
- **An entity is created from the first transaction with the name**, by the user's
  choice. It shows "Automática" (`is_generated`) until someone edits it.
- **`source_name` is the name as the bank writes it, without accents.** It keeps
  recognizing the entity after a rename and must not be edited.
- A name that belongs to an inactive entity is neither filled in nor created
  again. That's why the delete dialog suggests deactivating.
- **Inherited names** (`entity_names`, `inherited_names` in the code) also
  recognize the entity. The current name wins over `source_name`, which wins
  over an inherited one. No other entity can take an inherited name.
- Refunds and taxes never create entities; they follow their original.

## Merging

"Juntar" in "⋮", with two or more entities selected, makes them one
(`MergeDialog`, `mergeEntities`, `lib/merge-entities.ts`). It can't be undone.

- **The database function `merge_entities_and_rules` does it all or nothing.** The
  entity with the most transactions stays, and gets the transactions, rules and
  names of the others, which are deleted.
- The category picked in the dialog becomes its "Se a entidade é" rule, in place
  of the previous ones. If two rules end up with the same conditions, the newer
  is turned off and the user is told.
- **Every name is inherited**, current and `source_name`. Without that, a rule
  would create the merged entity again on its next transaction.
- Nothing else on the transactions changes. The category fills in the ones
  without a category on the next classification run; the dialog says how many.
- "Editar" removes an inherited name, which is how a wrong merge is corrected for
  the next transactions.
