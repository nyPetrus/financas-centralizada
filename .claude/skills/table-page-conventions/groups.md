# Groups page (`/categories`)

One tree table for categories and their classes
(`src/app/categories/categories-table.tsx`).

- **Rows**: categories, each expanding to its classes. A class row is one
  `category_classes` link, so a class shared by several categories appears under
  each, with a "também em" icon list. Classes with no link sit under a trailing
  "(Sem categoria)" group.
- **Keys**: `cat:<categoryId>` and `cls:<categoryId>:<classId>`. Collapsing a
  category unselects its class rows.
- **Expand** by clicking the name, with no chevron. Starts collapsed; "Expandir
  tudo" is in the right toolbar group.
- **Sorting** applies to the level a key belongs to: Name sorts both levels,
  Type and Classes sort categories, Autonomy sorts classes. The other level
  stays by name.
- **"+" is a menu**: Category or Class.
- **"⋮" extras**: on one category, "Adicionar classe" and "Vincular classe existente"; on
  class rows only, "Remover da categoria".
- **Delete** needs a selection of one kind. Items in use are skipped, and the
  error offers "Desativar em vez de excluir". Desativar/Ativar works on mixed
  selections.
- **Inactive** categories hide with everything under them. Inactive categories
  and classes stay on existing transactions but leave the pickers
  (`pickableCategories`, `pickableClasses`).
- **Changing a class's default autonomy doesn't change past transactions**:
  `updateClass` first writes the old value onto the transactions that relied on
  it.
