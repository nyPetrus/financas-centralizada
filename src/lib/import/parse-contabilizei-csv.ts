// Parser for Contabilizei Bank's exported statement CSV:
//   Data,Categoria,Lançamento,Descrição,Entrada,Saída,Saldo do dia
//   02/04/2026,Pessoa Jurídica,TED,ECUSTOMIZE ...,"R$ 5.000,00",-,"R$ 5.000,00"
// Since late 2026 the description has several lines, and rows that never
// happened (a pix that failed) come marked "[Não contabilizado]":
//   "Pix enviado - FULANO\r\n00.000.000/0001-00\r\nAgência: 1 / Conta: 1"
//   "Transferência recebida\r\n00.000.000/0001-00\r\nAgência: 1 / Conta: 1"
// Pure string-in/rows-out so it stays independent of Drive and Supabase.

import { normalizeHeader, parseCsv } from "./csv-utils";
import type { ParsedStatementRow } from "./parsed-statement-row";

// "R$ 5.000,00" / "-R$ 4.000,00" / "-" → number | null. The space after
// "R$" is a non-breaking space in the real files; stripping everything but
// digits, comma and minus handles it.
function parseBrl(value: string): number | null {
  const cleaned = value.replace(/[^\d,-]/g, "");
  if (!/\d/.test(cleaned)) return null;
  const parsed = Number(cleaned.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

const NOT_POSTED = "[não contabilizado]";

// Just the name, as the older statements had it, so that the copy of the last
// equal transaction and the rules keep matching. Without a name, the CNPJ or
// CPF tells who it was. Branch and account number are left out.
function cleanDescription(value: string) {
  const [first = "", document] = value
    .toLowerCase()
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const name = first.replace(/^(?:pix|ted|transferência) (?:enviad[oa]|recebid[oa]) - /, "");
  if (name !== first || !document || !/^[\d*./-]+$/.test(document)) return name;
  return `${name} ${document}`;
}

export function parseContabilizeiCsv(text: string): ParsedStatementRow[] {
  const [header, ...records] = parseCsv(text.replace(/^﻿/, ""));
  if (!header) throw new Error("O arquivo está vazio.");

  const columns = header.map(normalizeHeader);
  const dateIndex = columns.indexOf("data");
  const descriptionIndex = columns.indexOf("descricao");
  const incomeIndex = columns.indexOf("entrada");
  const expenseIndex = columns.indexOf("saida");
  const balanceIndex = columns.indexOf("saldo do dia");

  if ([dateIndex, descriptionIndex, incomeIndex, expenseIndex, balanceIndex].includes(-1)) {
    throw new Error("Colunas não reconhecidas. O arquivo precisa ter Data, Descrição, Entrada, Saída e Saldo do dia.");
  }

  return records.flatMap((record, index) => {
    if (record[descriptionIndex]?.trim().toLowerCase().startsWith(NOT_POSTED)) return [];

    const line = index + 2;
    const dateMatch = record[dateIndex]?.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!dateMatch) throw new Error(`Linha ${line}: data inválida "${record[dateIndex] ?? ""}".`);

    const income = parseBrl(record[incomeIndex] ?? "") ?? 0;
    const expense = parseBrl(record[expenseIndex] ?? "") ?? 0;
    if (income === 0 && expense === 0) throw new Error(`Linha ${line}: sem valor de Entrada ou Saída.`);

    return {
      date: `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`,
      description: cleanDescription(record[descriptionIndex] ?? ""),
      amount: income - Math.abs(expense),
      balance: parseBrl(record[balanceIndex] ?? ""),
    };
  });
}
