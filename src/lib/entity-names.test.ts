import { describe, expect, it } from "vitest";
import { classifyTransactions } from "./classify-transactions";
import { cleanName, nameAfter } from "./entity-names";
import { makeEntity, makeRule, makeTransaction, text } from "./test-factories";
import type { CheckType, Entity, Rule } from "@/lib/supabase/types";

const nameRule = (value: string) =>
  makeRule({ id: value, texts: [text("starts_with", value)], entity_action: "name_after" });
const ignore = (value: string, checkType: CheckType = "contains") =>
  makeRule({ id: `ignorar ${value}`, texts: [text(checkType, value)], entity_action: "ignore" });

const RULES = [nameRule("compra no débito|"), nameRule("pix enviado para"), nameRule("transferência enviada -")];

function classify(descriptions: string[], entities: Entity[] = [], rules: Rule[] = RULES) {
  let next = 0;
  const { created, patches } = classifyTransactions({
    pending: descriptions.map((description, index) => makeTransaction(description, { id: String(index) })),
    nearby: [],
    rules,
    entities,
    creditCardIds: new Set(),
    categoryClasses: new Set(),
    userId: "user",
    newId: () => `new-${next++}`,
  });
  return { created, entityOf: (index: number) => patches.get(String(index))?.entity_id };
}

describe("limpeza do nome", () => {
  it.each([
    ["Loja X 2/4", "loja x"],
    ['"loja x"', "loja x"],
    ["  loja   x ", "loja x"],
    ["fulano de tal - •••.111.222-•• - banco (0000) agência: 1 conta: 2-3", "fulano de tal"],
    ["12 345 678 fulano de tal", "fulano de tal"],
    ["12.345.678 fulano", "fulano"],
    ["12345678 fulano", "fulano"],
    ["fulano de tal 12345678901", "fulano de tal"],
    ["loja x 12.345.678/0001-90", "loja x"],
    ["99 lanches", "99 lanches"],
    ["loja 24", "loja 24"],
    ["pão de açúcar", "pão de açúcar"],
    ["silva-souza advocacia", "silva-souza advocacia"],
    ["silva &amp; souza ltda", "silva & souza ltda"],
  ])("%s", (raw, name) => expect(cleanName(raw)).toBe(name));
});

describe("onde está o nome", () => {
  it("corta o texto sem diferenciar maiúsculas e acentos", () => {
    expect(nameAfter("compra no débito|josé", "compra no debito|")).toBe("josé");
    expect(nameAfter("COMPRA NO DEBITO|José", "compra no debito|")).toBe("josé");
  });

  it("não gera nome com menos de 3 letras", () => {
    expect(nameAfter("compra no débito|a1", "compra no debito|")).toBeNull();
  });

  it("usa a regra de texto mais longo", () => {
    expect(classify(["pix para loja x"], [], [nameRule("pix"), nameRule("pix para")]).created[0].name).toBe("loja x");
  });
});

describe("entidades criadas", () => {
  it("cria já na primeira transação e junta origens e acentos", () => {
    const { created, entityOf } = classify([
      "pix enviado para jose da silva",
      "compra no débito|josé da silva 1/2",
      "compra no débito|loja única",
    ]);
    expect(created).toHaveLength(2);
    expect(created[0]).toMatchObject({ name: "josé da silva", source_name: "jose da silva", is_generated: true });
    expect(created[1]).toMatchObject({ name: "loja única", source_name: "loja unica" });
    expect([0, 1, 2].map(entityOf)).toEqual(["new-0", "new-0", "new-1"]);
  });

  it("usa a entidade que já tem o nome, sem mudar o nome dela", () => {
    const known = makeEntity("jose");
    const { created, entityOf } = classify(["pix enviado para josé"], [known]);
    expect(created).toEqual([]);
    expect(entityOf(0)).toBe("jose");
    expect(known.name).toBe("jose");
  });

  it("encontra a entidade renomeada", () => {
    const renamed = makeEntity("apelido", { source_name: "fulano" });
    expect(classify(["pix enviado para fulano"], [renamed]).entityOf(0)).toBe("apelido");
  });

  it("encontra a entidade por um nome herdado, que perde para o nome atual de outra", () => {
    const merged = makeEntity("cartório", { inherited_names: ["oficio a", "oficio b"] });
    const descriptions = ["pix enviado para ofício a", "compra no débito|oficio b"];
    const { created, entityOf } = classify(descriptions, [merged]);
    expect(created).toEqual([]);
    expect([0, 1].map(entityOf)).toEqual(["cartório", "cartório"]);

    expect(classify(descriptions, [makeEntity("ofício b"), merged]).entityOf(1)).toBe("ofício b");
  });

  it("volta a criar a entidade de um nome herdado que foi removido", () => {
    const merged = makeEntity("cartório", { inherited_names: ["oficio a"] });
    expect(classify(["pix enviado para oficio b"], [merged]).created.map(({ name }) => name)).toEqual(["oficio b"]);
  });

  it("não preenche nem cria de novo a desativada", () => {
    const { created, entityOf } = classify(["pix enviado para fulano"], [makeEntity("fulano", { is_active: false })]);
    expect(created).toEqual([]);
    expect(entityOf(0)).toBeUndefined();
  });

  it("entidade escolhida vence 'não gerar entidade', que vence o nome, seja qual for o número de condições", () => {
    const pick = makeRule({ id: "loja", texts: [text("contains", "lojá x")], entity_action: "set", set_entity_id: "loja" });
    const precise = { ...nameRule("pix enviado para"), id: "precisa", account_ids: ["conta"], date_from: "2026-01-01" };
    const { created, entityOf } = classify(
      ["compra no débito|loja x", "pix enviado para eu mesmo"],
      [makeEntity("loja")],
      [...RULES, precise, pick, ignore("eu mesmo"), { ...ignore("loja x"), account_ids: ["conta"] }],
    );
    expect(created).toEqual([]);
    expect([0, 1].map(entityOf)).toEqual(["loja", undefined]);
  });

  it("um estorno não cria entidade", () => {
    expect(classify(["estorno de loja"], [], [nameRule("estorno de")]).created).toEqual([]);
  });
});
