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
  an import. A Nubank file is *not* compared with synced rows: with an
  `externalId`, only import hashes count.
- **Parsers are pure** (string in, `ParsedStatementRow[]` out; no Supabase or
  Drive) and live in `src/lib/import/`. They share `parseCsv()` and
  `normalizeHeader()` from `csv-utils.ts`.

| Format | Header | Amount | Balance | `externalId` |
|---|---|---|---|---|
| Contabilizei | `Data,Categoria,Lançamento,Descrição,Entrada,Saída,Saldo do dia` | Entrada − Saída, `"R$ 1.234,56"` | yes | none |
| Nubank | `Data,Valor,Identificador,Descrição` | plain signed decimal | none | `Identificador` |

- **Contabilizei's description** has several lines in newer files; the parser
  keeps the name, as in older ones, or the CNPJ when there's no name. It skips
  "[Não contabilizado]" rows, which never happened.
- **`detectParser()` decides from the header alone.** Don't try parsers until
  one works: a bad row must surface its own "Linha N: …" error, not "formato não
  reconhecido".
- **Adding a bank**: write a parser that maps its columns, add its header check
  to `detectParser()`, and update the "Formato de arquivo não reconhecido" message.
- **Stored as**: `source = 'csv'`, lowercase description (see
  `transaction-description-rules`), date at naive midnight
  (`YYYY-MM-DDT00:00:00`, like the manual form), `balance` as the file reports.
- **Duplicates** (`selectNewRows`, tested): `transactions.import_hash` is the
  hash of `externalId` when there is one, else of
  date + amount + description + occurrence within the file, so two identical
  purchases on one day both stay. Without an `externalId`, a row is also a
  duplicate when the account already has as many transactions with that date and
  amount, from any source: banks reword descriptions. What the account has loads with
  `.range()` paging (see `PITFALLS.md`) and is shared across the files of a run.
- **Errors are per file**; one bad file doesn't stop the others. The action
  returns `{ error }` instead of throwing, because production builds hide the
  message of a thrown server-action error.
- `markAccountImported` stamps `accounts.last_imported_at` when at least one
  file was read, even if every row was already known.
- After a run that inserted rows, `classifyAfterLoad` classifies them, then Claude is asked about the rest (see
  `transaction-description-rules`).
