# Search filters: URL params and matching

`src/app/search/filters.ts` parses and builds these; `buildQuery()` in
`page.tsx` applies them.

| Filter | Params | Values |
|---|---|---|
| Account | `account`, repeated | ids |
| Entity | `entity`, repeated | ids or `none` |
| Category | `category`, repeated | ids or `uncategorized` |
| Class | `class`, repeated | ids or `unclassed` |
| Autonomy | `autonomy`, repeated | `low`, `high` |
| Description | `description`, `descriptionOp` | text; `contains` (default), `starts_with`, `equal_to` |
| Date | `dateValue`, `dateGranularity`, `dateOp` | `2026`, `2026-09` or `2026-09-15`; `year`, `month`, `day`; `on` (default), `before`, `after` |
| Amount | `amount`, `amountOp` | number; `equal_to` (default), `greater_than`, `less_than` |

`sort` and `dir` share the URL.

- **Checkbox filters** (the first five) match any checked value. An empty list
  means no filter. They have no is/is-not operator; the checkboxes replaced it
  at the user's request.
- **"Sem entidade", "Sem grupo" and "Sem subgrupo"** mean the column is null. `.in()` never
  matches null, so mixing one with real ids uses `.or()`. Several `.or()` calls
  on one query combine with AND.
- **Autonomy is filtered in code after the query**, because it's the
  *effective* value (`effectiveAutonomy()`, see `dashboard-monthly-table`). This
  is safe only because all pages were loaded first. There's no "unset" option.
- **Description** uses `.ilike()`, with `%` and `_` escaped. Its operators match
  those of description rules on purpose.
- **Date** becomes a half-open `[start, end)` range (`dateRangeFor`): on is
  inside it, before is `< start`, after is `>= end`. There's no "between".
- **Amount compares the signed value**, as the table shows it: "greater than
  -50" includes income and small expenses. Text that isn't a number means no
  filter.
- Month names in chips and in the month picker come from a fixed pt-BR list, so
  server and browser render the same text.
