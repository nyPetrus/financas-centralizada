import { describe, expect, it } from "vitest";
import type { Transaction } from "pluggy-sdk";
import { counterpartyCoverage } from "./counterparty-coverage";

const transaction = (fields: object) => fields as unknown as Transaction;

describe("counterpartyCoverage", () => {
  const result = counterpartyCoverage([
    transaction({
      type: "CREDIT",
      description: "Transferência Recebida",
      paymentData: { payer: { name: "Empresa X", documentNumber: { type: "CNPJ", value: "123" } } },
    }),
    // The receiver of money that came in is the account's owner, not the other side.
    transaction({ type: "CREDIT", description: "Transferência Recebida", paymentData: { receiver: { name: "Dono" } } }),
    transaction({ type: "DEBIT", description: "Pagamento efetuado|Loja", paymentData: { receiver: { name: "Loja" } } }),
    transaction({ type: "DEBIT", description: "Compra", merchant: { name: "Loja", cnpj: "456" } }),
  ]);

  it("counts the other side of each transaction", () => {
    expect(result.all).toMatchObject({ total: 4, paymentData: 3, name: 2, cnpj: 1, merchantName: 1, merchantCnpj: 1 });
    expect(result.nameless).toMatchObject({ total: 2, name: 1, cnpj: 1 });
  });

  it("never returns a name or a document", () => {
    expect(JSON.stringify(result)).not.toMatch(/Empresa|Dono|Loja|123|456/);
  });
});
