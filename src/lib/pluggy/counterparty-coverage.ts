import type { Transaction } from "pluggy-sdk";

// Counts how often the bank fills in who is on the other side of a
// transaction. Temporary: it answers whether sync can use these fields to set
// the entity. Returns counts only, never names or documents, because the
// result goes to the server log.
export function counterpartyCoverage(transactions: Transaction[]) {
  const count = (list: Transaction[]) => {
    const other = (t: Transaction) => (t.type === "CREDIT" ? t.paymentData?.payer : t.paymentData?.receiver);
    return {
      total: list.length,
      paymentData: list.filter((t) => t.paymentData).length,
      name: list.filter((t) => other(t)?.name).length,
      cnpj: list.filter((t) => other(t)?.documentNumber?.type === "CNPJ" && other(t)?.documentNumber?.value).length,
      cpf: list.filter((t) => other(t)?.documentNumber?.type === "CPF" && other(t)?.documentNumber?.value).length,
      bank: list.filter((t) => other(t)?.routingNumber || other(t)?.routingNumberISPB).length,
      boleto: list.filter((t) => t.paymentData?.boletoMetadata?.digitableLine || t.paymentData?.boletoMetadata?.barcode).length,
      merchantName: list.filter((t) => t.merchant?.name || t.merchant?.businessName).length,
      merchantCnpj: list.filter((t) => t.merchant?.cnpj).length,
    };
  };
  // Nubank puts the name after a "|"; these are the ones that come without it.
  const nameless = /^(transferência (enviada|recebida)( pelo pix)?|pagamento efetuado)$/i;
  return { all: count(transactions), nameless: count(transactions.filter((t) => nameless.test(t.description.trim()))) };
}
