import { describe, expect, it } from "vitest";
import { parseContabilizeiCsv } from "./parse-contabilizei-csv";
import type { ParsedStatementRow } from "./parsed-statement-row";
import { dayAmountKey, selectNewRows, type KnownTransactions } from "./select-new-rows";

const HEADER = "Data,Categoria,Lançamento,Descrição,Entrada,Saída,Saldo do dia";
const parse = (...lines: string[]) => parseContabilizeiCsv([HEADER, ...lines].join("\r\n"));

const row = (description: string, amount: number, extra: Partial<ParsedStatementRow> = {}): ParsedStatementRow => ({
  date: "2026-10-01",
  description,
  amount,
  balance: null,
  ...extra,
});
const known = (...amounts: number[]): KnownTransactions => {
  const counts = new Map<string, number>();
  for (const amount of amounts) {
    const key = dayAmountKey("2026-10-01T00:00:00+00:00", amount);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return { hashes: new Set(), counts };
};
const picked = (rows: ParsedStatementRow[], from: KnownTransactions) =>
  selectNewRows(rows, from).map((item) => item.row.description);

describe("parseContabilizeiCsv", () => {
  it("reads the one-line descriptions of older files", () => {
    expect(parse('02/04/2026,Pessoa Jurídica,TED,LOJA EXEMPLO,"R$ 5.000,00",-,"R$ 5.000,00"')).toEqual([
      { date: "2026-04-02", description: "loja exemplo", amount: 5000, balance: 5000 },
    ]);
  });

  it("keeps the name of a several-line description, or the CNPJ without a name", () => {
    const rows = parse(
      '01/10/2026,Pix,Pix,"Pix enviado - FULANO DE TAL\r\n00.000.000/0001-00\r\nAgência: 1 / Conta: 2",-,"-R$ 10,00","R$ 0,00"',
      '01/10/2026,TED,TED,"Transferência recebida\r\n00.000.000/0001-00\r\nAgência: 1 / Conta: 2","R$ 10,00",-,"R$ 0,00"',
    );
    expect(rows.map((item) => item.description)).toEqual(["fulano de tal", "transferência recebida 00.000.000/0001-00"]);
  });

  it("skips what was never posted", () => {
    expect(parse('05/10/2026,Pix,Pix,"[Não contabilizado] Pix não executado - FULANO",-,"-R$ 10,00","R$ 0,00"')).toEqual([]);
  });
});

describe("selectNewRows", () => {
  it("skips a transaction the account has under another description", () => {
    expect(picked([row("transferência recebida", 100), row("pix", -5)], known(100))).toEqual(["pix"]);
  });

  it("lets in the second equal purchase of a day", () => {
    expect(picked([row("a", -195), row("a", -195)], known(-195))).toHaveLength(1);
    expect(picked([row("a", -195), row("a", -195)], known())).toHaveLength(2);
  });

  it("adds nothing when the same file comes again", () => {
    const account = known();
    const file = [row("a", -195), row("a", -195), row("b", 10)];
    expect(picked(file, account)).toHaveLength(3);
    expect(picked(file, account)).toHaveLength(0);
  });

  it("matches known rows first, whatever their order in the file", () => {
    const account = known();
    picked([row("b", -20)], account);
    expect(picked([row("a", -20), row("b", -20)], account)).toEqual(["a"]);
  });

  it("goes only by the bank's own id when there is one", () => {
    expect(picked([row("a", 100, { externalId: "1" })], known(100))).toEqual(["a"]);
  });
});
