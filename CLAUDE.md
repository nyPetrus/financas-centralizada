@AGENTS.md
@PITFALLS.md

# Project notes

Personal finance & budget app. Stack: Next.js 16 (App Router) + TypeScript +
Tailwind v4 + shadcn/ui, Supabase (Postgres + Auth, RLS per user), Pluggy
(Open Finance aggregator for Nubank/XP sync), CSV import of bank statements.
A Google Drive integration exists but is parked: no page shows it.

- **Next.js 16 renamed `middleware.ts` to `proxy.ts`.** This project's is at
  `src/proxy.ts` — it refreshes the Supabase session and redirects
  unauthenticated requests to `/login`.
- **shadcn/ui here is built on Base UI, not Radix.** Composing a trigger with
  a custom element uses `render={<Button />}`, not `asChild`. E.g.
  `<DialogTrigger render={<Button />}>Open</DialogTrigger>`.
- Database schema lives in `supabase/migrations/*.sql`, applied manually via
  the Supabase SQL Editor (no CLI link set up) — when adding a migration,
  tell the user to run the new file there.
- `.env.local` (gitignored) holds `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `PLUGGY_CLIENT_ID`,
  `PLUGGY_CLIENT_SECRET`, `CLAUDE_TASK_URL`, `CLAUDE_TASK_TOKEN`,
  `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Same
  values are set in Vercel's project env vars for production.
  The Google ones are only for the parked Drive integration (see
  `google-drive-conventions`).
- Deployed on Vercel, auto-deploys on push to `main`
  (https://github.com/nyPetrus/financas-centralizada). Live at
  https://financascentralizada.vercel.app.
- **Body font is Inter** (`src/app/layout.tsx`, loaded via `next/font/google`
  as `--font-inter`, wired to Tailwind's `--font-sans` in `globals.css`),
  chosen for a numbers-heavy app because of its legibility at small sizes and
  true tabular figures. `Geist_Mono` is still used for `--font-mono`. The
  `body` rule in `globals.css` applies Tailwind's `tabular-nums` globally so
  digits always align in columns — don't remove it, and don't override it
  with `proportional-nums` in a table/dashboard context.

- **Brazilian number/date formats everywhere, including form fields** —
  comma decimals, day-first dates. Never use native `<input type="number">`
  or `type="date"` (browsers format those from their own UI language, which
  a page can't override); use `AmountInput`/`DateInput` from
  `src/components/locale-inputs.tsx`, which post canonical values
  (`-1234.56`, `2026-10-05`) so server actions parse them unchanged.

- **Everything the user sees is in Portuguese**: labels, tooltips,
  `aria-label`s, messages and errors. Code, URLs and stored values stay in
  English, and so do the page names in skills: Dashboard is "Painel", Budget
  "Orçamento", Search "Busca", Groups "Grupos", Rules "Regras" (with the tab Entities "Entidades"),
  Accounts "Contas". A category is "Grupo" on screen and a class is "Subgrupo".
  Browser translation is turned off in `src/app/layout.tsx`, because it
  mistranslates Portuguese abbreviations ("ago" became "atrás").

- **Deactivated transactions (`is_hidden`) still count in every total**:
  Dashboard, Budget, Search and Accounts.

- **Never read, quote or store secret values** (API keys, connection strings,
  passwords, tokens), including when browsing the Supabase, Vercel, Pluggy or
  Google dashboards. Tell the user where the value is and let them copy it. This
  repository is public: no personal or financial data in files either.

## How work is done

Nayme, the owner, writes in Portuguese. New features and anything that changes
the app's numbers (sync, import, budget, calculations) follow a light
Spec-Driven Development, in `specs/NNN-name/`, written in Portuguese:

1. `spec.md`: goal, rules and done criteria. Nayme approves it.
2. `plano.md`: screens, data and steps affected. Nayme approves it.
3. Code and tests, in one pull request. `npm test` runs the tests (vitest,
   `src/**/*.test.ts`).
4. Check the result against the spec's criteria.

Small changes, such as a color or a text, go straight to a pull request.

Every pull request is merged without asking Nayme once its checks pass. One that
needs a migration waits until the migration has been run.

## Where knowledge lives

Each fact has one home; other files point to it.

| What | Where |
|---|---|
| Rules for every task, and this index | `CLAUDE.md` |
| Mistakes that must not happen again | `PITFALLS.md` |
| Rules for one screen or subject | a skill in `.claude/skills/` |
| What will change and why | `specs/` |
| Nayme's to-do list (synced with Todoist) and technical debt | `TODO.md` |

**A change that makes a written rule wrong updates that rule in the same pull
request.** When a skill and the code disagree, trust the code and fix the skill;
if the code looks like the mistake, ask Nayme.

Writing a skill: describe the app as it is now, not its history. Keep a decision
of Nayme's that someone could undo by accident, in one sentence. Give a reason
only when it prevents a mistake. `SKILL.md` stays under 10 KB, with rare details
in a file beside it, and its description under 400 characters. English for
skills, Portuguese for specs.

## Skills

| Skill | Subject |
|---|---|
| `table-page-conventions` | structure shared by every list page; `groups.md` for the Groups tree |
| `symbol-display` | when to show an icon, a name or both |
| `amount-color-conventions` | green and red on amounts |
| `button-hover-names` | every button shows its name on hover |
| `transactions-column-formatting` | transactions table columns; money format app-wide |
| `dashboard-conventions` | Dashboard page and its transactions panel |
| `dashboard-monthly-table` | the Dashboard's monthly tree, "the dynamic table" |
| `search-page-conventions` | Search page; `filters.md` for URL params |
| `budget-conventions` | Budget page and its numbers |
| `accounts-page` | Accounts page |
| `transaction-description-rules` | Rules page and automatic classification; lowercase descriptions; `entities.md` for entities; `claude-files.md` for the files Claude applies and the bypass |
| `pluggy-sync` | bank sync |
| `statement-import` | CSV statement import |
| `google-drive-conventions` | parked Google Drive integration |
