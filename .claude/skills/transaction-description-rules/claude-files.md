# Rule files and Claude

Cases that need more than a description and an account are written by the user
as text, in the "Arquivos" tab of Rules, and applied by Claude. There are two
files (`rule_files`), kept in the database because this repository is public:

| File | `kind` | Transactions | What happens |
|---|---|---|---|
| Regras do Claude | `rules` | new ones that the app left without a category | fills in empty fields only, right away |
| Bypass | `bypass` | all | makes a list; nothing changes until the user approves it |

**Claude applies only what is written**, by the user's choice. It never suggests
a category for what no rule describes.

## A request

1. The app creates a row in `classification_runs`, with the file's text as it is
   then, and starts the user's scheduled task in Claude Code (`lib/claude-task.ts`,
   `CLAUDE_TASK_URL` and `CLAUDE_TASK_TOKEN`). The request carries no data. It uses
   their Claude subscription; the paid API was refused.
2. The task (its instructions are in `specs/008-triagens-e-bypass/tarefa-do-claude.md`;
   the user pastes changes into it by hand) reads the open runs and calls
   `claude.propose` once per rule and `claude.finish` once per run.
3. A `new` run is filled in by `finish`. A bypass becomes `ready`, a list at
   `/rules?tab=bypass`.

- **Claude only uses the database schema `claude`** (migration 0032), which the
  app's API doesn't serve. It never writes to `transactions`: the functions check
  each proposal. A change to a view or function there may need a change to the
  task's instructions.
- A name that doesn't exist, or two rules that give a transaction different
  results, changes nothing and becomes a warning on the run. An entity that
  doesn't exist is created when the change is applied.
- `requestNewRun` (`lib/supabase/classification-runs.ts`) is called once after a
  sync of any number of banks, or an import, and only if transactions came in.
  It asks about those since the last request plus those of requests that failed.
  With an empty file it does nothing.
- No answer in 30 minutes counts as a failure (`lib/classification-runs.ts`).
  `RunNotices`, on Rules and Accounts, shows it with "Tentar de novo".

## The bypass list

- Changes to what was filled in by hand come first, highlighted (`origin`).
  Transactions older than the `*_filled_by` columns are "Origem desconhecida".
- `apply_classification_changes` skips a transaction that changed since the list
  was made. A new category without a class clears the old class.
- `undo_classification_run` undoes the last bypass applied, except on
  transactions that changed since. Entities it created stay.
- Each field filled in gets `file:<classification_changes.id>`, so that the edit
  dialog can show the rule's title.
