"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { classifyAfterLoad } from "@/lib/supabase/classify-pending";
import { requestNewClassification } from "@/app/rules/claude-actions";
import { normalizeHeader } from "@/lib/import/csv-utils";
import { parseContabilizeiCsv } from "@/lib/import/parse-contabilizei-csv";
import { parseNubankCsv } from "@/lib/import/parse-nubank-csv";
import { insertNewStatementRows, loadKnownImportHashes, markAccountImported } from "@/lib/import/statement-import";
import type { ParsedStatementRow } from "@/lib/import/parsed-statement-row";

// Auto-detects which bank's format a file is in from its header row alone,
// rather than trying each parser in turn — a header mismatch and a genuine
// row-level data error need to stay distinguishable (see the callers of
// this function), so only the header decides which parser owns the file.
function detectParser(text: string): ((text: string) => ParsedStatementRow[]) | null {
  const firstLine = text.replace(/^﻿/, "").split(/\r\n|\r|\n/)[0] ?? "";
  const columns = firstLine.split(",").map(normalizeHeader);
  if (columns.includes("entrada") && columns.includes("saida")) return parseContabilizeiCsv;
  if (columns.includes("valor") && columns.includes("identificador")) return parseNubankCsv;
  return null;
}

export type ImportFileResult = {
  name: string;
  rows: number;
  inserted: number;
  error?: string;
};

export type ImportResult = {
  files: ImportFileResult[];
  inserted: number;
  skipped: number;
};

async function runImport(formData: FormData): Promise<ImportResult> {
  const startedAt = new Date();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  const accountId = formData.get("account_id");
  const uploads = formData.getAll("files").filter((value): value is File => value instanceof File && value.size > 0);
  if (typeof accountId !== "string" || !accountId) throw new Error("Nenhuma conta selecionada.");
  if (uploads.length === 0) throw new Error("Escolha pelo menos um arquivo CSV.");

  const { data: account, error: accountError } = await supabase
    .from("accounts")
    .select("id")
    .eq("id", accountId)
    .maybeSingle();
  if (accountError) throw new Error(accountError.message);
  if (!account) throw new Error("Conta não encontrada.");

  const knownHashes = await loadKnownImportHashes(supabase, account.id);

  // Sorted by name so overlapping statements dedupe in a predictable order.
  const sortedUploads = [...uploads].sort((a, b) => a.name.localeCompare(b.name));

  const files: ImportFileResult[] = [];
  let skipped = 0;

  for (const upload of sortedUploads) {
    try {
      const text = await upload.text();
      const parser = detectParser(text);
      if (!parser) throw new Error("Formato de arquivo não reconhecido. Use um extrato CSV da Contabilizei ou do Nubank.");
      const parsed = parser(text);
      const { inserted, skipped: fileSkipped } = await insertNewStatementRows(supabase, {
        userId: user.id,
        accountId: account.id,
        rows: parsed,
        knownHashes,
      });

      skipped += fileSkipped;
      files.push({ name: upload.name, rows: parsed.length, inserted });
    } catch (err) {
      files.push({
        name: upload.name,
        rows: 0,
        inserted: 0,
        error: err instanceof Error ? err.message : "Não foi possível importar este arquivo.",
      });
    }
  }

  if (files.some((file) => !file.error)) await markAccountImported(supabase, account.id);
  if (files.some((file) => file.inserted > 0)) {
    await classifyAfterLoad(supabase, user.id, startedAt);
    await requestNewClassification();
  }

  revalidatePath("/accounts");
  revalidatePath("/search");
  revalidatePath("/rules");
  revalidatePath("/budget");
  revalidatePath("/");

  return { files, inserted: files.reduce((sum, file) => sum + file.inserted, 0), skipped };
}

// Thrown errors from a server action lose their message in production
// builds (the client only sees a generic "Server Components render" text),
// so failures are returned as a value for the dialog to display.
export async function importTransactionsFromFiles(formData: FormData): Promise<ImportResult | { error: string }> {
  try {
    return await runImport(formData);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Não foi possível importar o arquivo." };
  }
}
