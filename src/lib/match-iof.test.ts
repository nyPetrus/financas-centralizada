import { describe, expect, it } from "vitest";
import { classifyIof, iofSearchRange, type CardTransaction } from "./match-iof";

function card(id: string, date: string, description: string, amount: number, fields: Partial<CardTransaction> = {}) {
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
  } satisfies CardTransaction;
}

const classified = { entity_id: "app", category_id: "assinaturas", class_id: "ferramentas", autonomy: "low" } as const;
const purchase = card("compra", "2026-05-14", "app x", -100, classified);
const iof = card("iof", "2026-05-15", "iof de compra internacional", -3.5);

function classifyOne(charge: CardTransaction, others: CardTransaction[]) {
  return classifyIof([charge], [charge, ...others]).get(charge.id);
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

it("busca as compras desde 3 dias antes do primeiro IOF", () => {
  expect(iofSearchRange([])).toBeNull();
  expect(iofSearchRange([iof, { ...iof, date: "2026-03-02" }])).toEqual({ from: "2026-02-27", before: "2026-05-16" });
});
