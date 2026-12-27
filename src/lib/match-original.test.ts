import { describe, expect, it } from "vitest";
import { classifyFollowUps, isFollowUp, originalSearchRange, type AccountTransaction } from "./match-original";

function card(id: string, date: string, description: string, amount: number, fields: Partial<AccountTransaction> = {}) {
  return {
    id,
    account_id: "cartao",
    date,
    description,
    amount,
    entity_id: null,
    category_id: null,
    class_id: null,
    autonomy: null,
    ...fields,
  } satisfies AccountTransaction;
}

const classified = { entity_id: "app", category_id: "assinaturas", class_id: "ferramentas", autonomy: "low" } as const;
const purchase = card("compra", "2026-05-14", "app x", -100, classified);
const iof = card("iof", "2026-05-15", "iof de compra internacional", -3.5);

function classifyOne(charge: AccountTransaction, others: AccountTransaction[]) {
  const result = classifyFollowUps([charge], [charge, ...others], new Set(["cartao", "outro"])).get(charge.id);
  if (!result) return undefined;
  // The values alone; where they came from is checked apart.
  const values = Object.fromEntries(Object.entries(result.patch).filter(([field]) => !field.endsWith("_filled_by")));
  return Object.keys(values).length > 0 ? values : undefined;
}

describe("IOF sem o nome da compra", () => {
  it("segue a compra do dia anterior ou do mesmo dia", () => {
    expect(classifyOne(iof, [purchase])).toEqual(classified);
    expect(classifyOne({ ...iof, date: "2026-05-14" }, [purchase])).toEqual(classified);
    expect(classifyOne({ ...iof, description: "iof gerado por compra em moeda estrangeira" }, [purchase])).toEqual(
      classified,
    );
  });

  it("compara só o dia, mesmo quando a data vem com hora", () => {
    const evening = { ...purchase, date: "2026-05-14T22:00:00+00:00" };
    expect(classifyOne({ ...iof, date: "2026-05-15T03:00:00+00:00" }, [evening])).toEqual(classified);
    expect(classifyOne({ ...iof, date: "2026-05-14T03:00:00+00:00" }, [evening])).toEqual(classified);
  });

  it("não procura mais longe nem depois do IOF", () => {
    expect(classifyOne({ ...iof, date: "2026-05-16" }, [purchase])).toBeUndefined();
    expect(classifyOne({ ...iof, date: "2026-05-13" }, [purchase])).toBeUndefined();
  });

  it("aceita diferença de 1 centavo, e não mais", () => {
    expect(classifyOne({ ...iof, amount: -3.51 }, [purchase])).toEqual(classified);
    expect(classifyOne({ ...iof, amount: -3.49 }, [purchase])).toEqual(classified);
    expect(classifyOne({ ...iof, amount: -3.52 }, [purchase])).toBeUndefined();
  });

  it("ignora outro cartão", () => {
    expect(classifyOne(iof, [{ ...purchase, account_id: "outro" }])).toBeUndefined();
  });

  it("fica sem grupo quando duas compras têm classificações diferentes", () => {
    const other = card("outra", "2026-05-15", "loja y", -100, { category_id: "pessoal" });
    expect(classifyOne(iof, [purchase, other])).toBeUndefined();
    expect(classifyOne(iof, [purchase, { ...purchase, id: "igual" }])).toEqual(classified);
  });
});

describe("IOF com o nome da compra", () => {
  it.each(["iof de volta de app x", 'iof de "app x"', "app x (iof)"])("reconhece %s", (description) => {
    const charge = card("iof", "2026-05-17", description, 9.99);
    expect(classifyOne(charge, [purchase])).toEqual(classified);
    expect(classifyOne({ ...charge, date: "2026-05-18" }, [purchase])).toBeUndefined();
  });

  it("não usa uma compra de outro nome", () => {
    expect(classifyOne(card("iof", "2026-05-15", "iof de volta de loja y", 3.5), [purchase])).toBeUndefined();
  });
});

describe("ajuste a crédito", () => {
  const adjustment = card("ajuste", "2026-05-15", "ajuste a crédito", 3.5);

  it("segue a compra do IOF que ele anula", () => {
    expect(classifyOne(adjustment, [iof, purchase])).toEqual(classified);
  });

  it("fica sem grupo quando não anula um IOF", () => {
    expect(classifyOne(adjustment, [purchase])).toBeUndefined();
    expect(classifyOne({ ...adjustment, amount: 3.4 }, [iof, purchase])).toBeUndefined();
    expect(classifyOne({ ...adjustment, date: "2026-05-16" }, [iof, purchase])).toBeUndefined();
  });
});

describe("o que preencher", () => {
  it("espera quando a compra ainda não tem grupo", () => {
    expect(classifyOne(iof, [card("compra", "2026-05-14", "app x", -100)])).toBeUndefined();
    expect(classifyOne(iof, [card("compra", "2026-05-14", "app x", -100, { entity_id: "app" })])).toEqual({
      entity_id: "app",
    });
  });

  it("não muda o que já está preenchido", () => {
    expect(classifyOne({ ...iof, category_id: "outro" }, [purchase])).toEqual({ entity_id: "app" });
    expect(classifyOne({ ...iof, entity_id: "outra", autonomy: "high" }, [purchase])).toEqual({
      category_id: "assinaturas",
      class_id: "ferramentas",
    });
  });
});

describe("estorno e devolução", () => {
  const refund = (description: string, amount = 100, date = "2026-06-01") => card("estorno", date, description, amount);

  it.each([
    "estorno de app x",
    "estorno de app x - nupay",
    'estorno de "app x"',
    'crédito de "app x"',
    "crédito de confiança de app x",
  ])("segue a compra com o nome: %s", (description) => {
    expect(classifyOne(refund(description), [purchase])).toEqual(classified);
  });

  it("ignora a parcela no nome da compra", () => {
    expect(classifyOne(refund("estorno de app x"), [{ ...purchase, description: "app x 1/6" }])).toEqual(classified);
  });

  it("prefere o mesmo valor e, sem ele, usa as que têm o nome", () => {
    const other = card("outra", "2026-05-20", "app x", -50, { category_id: "outro" });
    expect(classifyOne(refund("estorno de app x"), [other, purchase])).toEqual(classified);
    expect(classifyOne(refund("estorno de app x", 30), [purchase])).toEqual(classified);
    expect(classifyOne(refund("estorno de app x", 30), [other, purchase])).toBeUndefined();
  });

  it("sem o nome, segue a compra do mesmo valor", () => {
    expect(classifyOne(refund("estorno de compra"), [purchase])).toEqual(classified);
    expect(classifyOne(refund("estorno de compra", 99), [purchase])).toBeUndefined();
    const other = card("outra", "2026-05-20", "loja y", -100, { category_id: "outro" });
    expect(classifyOne(refund("estorno de compra"), [purchase, other])).toBeUndefined();
  });

  it("procura de 120 dias antes até o dia seguinte, com sinal contrário", () => {
    expect(classifyOne(refund("estorno de compra", 100, "2026-05-13"), [purchase])).toEqual(classified);
    expect(classifyOne(refund("estorno de compra", 100, "2026-05-12"), [purchase])).toBeUndefined();
    expect(classifyOne(refund("estorno de compra", 100, "2026-09-11"), [purchase])).toEqual(classified);
    expect(classifyOne(refund("estorno de compra", 100, "2026-09-12"), [purchase])).toBeUndefined();
    expect(classifyOne(refund("estorno de compra"), [{ ...purchase, amount: 100 }])).toBeUndefined();
  });

  it("um pix devolvido segue o pix enviado, com ou sem acento", () => {
    const pix = { ...purchase, description: "pix enviado para josé da silva" };
    expect(classifyOne(refund("pix devolvido de jose da silva"), [pix])).toEqual(classified);
    const transfer = { ...purchase, description: "transferência enviada pelo pix - josé da silva - •••.1-•• - banco" };
    expect(classifyOne(refund("devolução recebida pelo pix - josé da silva - •••.1-•• - outro"), [transfer])).toEqual(
      classified,
    );
  });

  it("não segue outro estorno", () => {
    const other = { ...purchase, description: "estorno de compra" };
    expect(classifyOne(refund("estorno de compra"), [other])).toBeUndefined();
  });

  it("não confunde outros créditos", () => {
    expect(isFollowUp("credito de jam 0,002466")).toBe(false);
    expect(isFollowUp("ipva 2026")).toBe(false);
  });

  it("avisa quando a original ainda não tem grupo", () => {
    const pending = { ...purchase, category_id: null, class_id: null, autonomy: null };
    const target = refund("estorno de app x");
    expect(classifyFollowUps([target], [pending], new Set()).get(target.id)).toEqual({
      patch: { entity_id: "app", entity_filled_by: "original" },
      waitsForCategory: true,
    });
  });
});

describe("imposto fora do cartão de crédito", () => {
  const onAccount = (transaction: AccountTransaction) => ({ ...transaction, account_id: "conta" });
  const charge = (amount: number, date = "2026-05-14") =>
    onAccount(card("iof", date, "iof transacoes exterior r$", amount));

  it("segue a compra do mesmo dia, pela taxa atual ou pela anterior", () => {
    expect(classifyOne(charge(-3.5), [onAccount(purchase)])).toEqual(classified);
    expect(classifyOne(charge(-3.38), [onAccount(purchase)])).toEqual(classified);
    expect(classifyOne(charge(-3.44), [onAccount(purchase)])).toBeUndefined();
    expect(classifyOne(charge(-3.5, "2026-05-15"), [onAccount(purchase)])).toBeUndefined();
  });

  it.each(["iof s/ resgate fundos - fundo y", "irrf s/resgate fundos - fundo y"])("segue o resgate: %s", (text) => {
    const redemption = onAccount(card("resgate", "2026-05-14", "resgate fundo y", 500, classified));
    expect(classifyOne(onAccount(card("imposto", "2026-05-14", text, -1)), [redemption])).toEqual(classified);
  });
});

it("busca as originais desde 120 dias antes até o dia seguinte", () => {
  expect(originalSearchRange([])).toBeNull();
  expect(originalSearchRange([iof, { ...iof, date: "2026-05-02" }])).toEqual({ from: "2026-01-02", before: "2026-05-17" });
});
