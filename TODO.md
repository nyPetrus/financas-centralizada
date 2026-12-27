# TODO

Everything still to be done in the app, in one place: Nayme's list and the
technical debt.

## Nayme's list

Synced with Todoist: project **Tasks**, label **📈**. Each item's
`<!-- todoist:ID -->` tag links it to its Todoist task — keep the tag when
editing an item. Ask Claude to "sync TODO" to reconcile both sides.

### Open

- [ ] Contagem registros categorias e classes <!-- todoist:6hWj7GG8fvFR9wRV -->
- [ ] Column Reference in the Transaction table <!-- todoist:6hfCwVHp622CfmWF -->

### Done

- [x] Remove Recycle Bin buttons on menus of table where rows are transactions or accounts. For safe reasons, could be deactivated but not deleted. Only rows of category class and description tables could be deleted. <!-- todoist:6hfRXFG4gR793J6m -->
- [x] Remover o cursor do mouse nas células da tabela dinâmica da página Dashboard <!-- todoist:6hchg25Vrm4MM7XF -->
- [x] remover botão 3 pontos das linhas das tabelas <!-- todoist:6hfHC87FFq8p8mPm -->
- [x] melhorar o visual dos campos de filtros <!-- todoist:6hfHCWfC97Q6jRQF -->
- [x] remover a página transações e deixar a página Search com o mês vigente setado <!-- todoist:6hfHCJmPmHh9QJQm -->
- [x] Conferir valores em dólar <!-- todoist:6hcQQqGgPGgVPR7m -->
- [x] Conferir valores futuros e valores cancelados <!-- todoist:6hcQQqHq7Gr6MHVm -->
- [x] App, conferir duplicidades <!-- todoist:6hWj767QM585GHhV -->
- [x] ~~App, alterar categoria para grupo~~ (dropped — no longer needed) <!-- todoist:6hWj7MV6QjwJ8XwV -->

## Technical debt

Not synced with Todoist. From a review of the repo on 2026-09-15. Remove an
item when it's done.

**Known problems**

- [ ] Budget's monthly variance is wrong for expenses (see
      `budget-conventions`). Changes the app's numbers, so it needs a spec.
- [ ] Search's paged query has no `.order()`, so past 1000 results pages can
      repeat or skip rows (`runSearch` in `src/app/search/page.tsx`).
- [ ] "Apply rules" reads at most 1000 uncategorized transactions per run
      (`syncMappedDescriptions` in `src/app/descriptions/actions.ts`).
- [ ] Most server actions throw their error text, which production hides, so the
      user sees only a general message such as "Não foi possível sincronizar."
      Return `{ error }` instead, as CSV import does.

**Testing**

- [ ] Add a handful of tests around the Pluggy sync logic in
      `src/app/accounts/pluggy-actions.ts` — the credit-card balance
      negation (`-Math.abs(...)`), the pending-transaction date cutoff, and
      the stale-transaction dedup/delete loop. This is exactly the kind of
      silent-failure math a refactor can break without showing up in a
      diff.
- [ ] Add a test for the budget-vs-actual calculation once it's not a
      one-off — money math bugs don't announce themselves.

**Input validation**

- [ ] Introduce a schema validation library (zod is the natural fit here)
      for the transaction and budget forms. Right now `FormData` values are
      cast with `as string` and checked manually
      (`if (!account_id || !dateInput...) return`) — invalid input just
      silently no-ops instead of telling the user what's wrong.
- [ ] Audit other `as string` casts in `src/app/*/actions.ts` for the same
      pattern.

**Git hygiene**

- [ ] Add a `.gitattributes` with `* text=auto eol=lf`. Right now `git
      status` shows every tracked file as modified (confirmed: `git diff`
      on `package.json` shows every line removed and re-added — a
      line-ending rewrite, not real changes). This matters more for vibe
      coding than normal dev, since it kills your ability to glance at
      `git status`/`git diff` and see what the AI actually touched before
      committing.

**Migrations & deploy safety**

- [ ] Consider wiring up the Supabase CLI (`supabase db push`) instead of
      applying `supabase/migrations/*.sql` by hand in the SQL editor — right
      now nothing enforces that the repo's migration files match what's
      actually running in production.
- [ ] Add a GitHub Action that runs `npm run lint` and `npm run build` on
      push/PR. Currently every push to `main` auto-deploys via Vercel with
      no build gate — fine solo, risky once a broken build can reach a live
      finance app.

**Small robustness fix**

- [ ] Replace the non-null assertions on env vars
      (`process.env.NEXT_PUBLIC_SUPABASE_URL!`) with a small startup check
      that throws a clear "missing env var X" error instead of a cryptic
      runtime crash if Vercel's env config ever drifts.
