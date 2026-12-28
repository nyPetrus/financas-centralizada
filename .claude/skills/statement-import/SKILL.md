---
name: statement-import
description: Use when touching bank statement CSV import (src/lib/import/, src/app/accounts/import-actions.ts, import-transactions-dialog.tsx) — supported bank formats, adding a new one, format detection, duplicate detection (import_hash), or how imported rows are stored.
---

# Statement import

Accounts' "⋮" → **Importar** uploads one or more CSV files from disk for the one
selected account: `import-transactions-dialog.tsx` →
`importTransactionsFromFiles` (`import-actions.ts`). The parked Drive path
shares the insert code (see `google-drive-conventions`).

- **Available for every account, Pluggy-connected ones included.** Import only
  adds new rows, so it can backfill history the bank no longer returns.
  `pluggy-sync` only ever deletes `source = 'pluggy'` rows, so it can't undo
  an import. Overlap between the two sources is *not* deduplicated: import
  hashes are only compared with other imports.
- **Parsers are pure** (string in, `ParsedStatementRow[]` out; no Supabase or
  Drive) and live in `src/lib/import/`. They share `parseCsv()` and
  `normalizeHeader()` from `csv-utils.ts`.

| Format | Header | Amount | Balance | `externalId` |
|---|---|---|---|---|
| Contabilizei | `Data,Categoria,Lançamento,Descrição,Entrada,Saída,Saldo do dia` | Entrada − Saída, `"R$ 1.234,56"` | yes | none |
| Nubank | `Data,Valor,Identificador,Descrição` | plain signed decimal | none | `Identificador` |

- **`detectParser()` decides from the header alone.** Don't try parsers until
  one works: a bad row must surface its own "Linha N: …" error, not "formato não
  reconhecido".
- **Adding a bank**: write a parser that maps its columns, add its header check
  to `detectParser()`, and update the "Formato de arquivo não reconhecido" message.
- **Stored as**: `source = 'csv'`, lowercase description (see
  `transaction-description-rules`), date at naive midnight
  (`YYYY-MM-DDT00:00:00`, like the manual form), `balance` as the file reports.
- **Duplicates** (`statement-import.ts`): `transactions.import_hash` is the
  hash of `externalId` when there is one, else of
  date + amount + description + occurrence within the file, so two identical
  purchases on one day both stay. Known hashes load with `.range()` paging
  (see `PITFALLS.md`) and are shared across the files of a run.
- **Errors are per file**; one bad file doesn't stop the others. The action
  returns `{ error }` instead of throwing, because production builds hide the
  message of a thrown server-action error.
- `markAccountImported` stamps `accounts.last_imported_at` when at least one
  file was read, even if every row was already known.
- After a run that inserted rows, `classifyAfterLoad` classifies them, then Claude is asked about the rest (see
  `transaction-description-rules`).
