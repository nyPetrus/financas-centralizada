import { describe, expect, it } from "vitest";
import {
  classifyTransactions,
  pairKey,
  withEntityDefaults,
  type ClassifiableTransaction,
  type ClassificationPatch,
} from "./classify-transactions";
import { makeEntity, makeRule, makeTransaction, text } from "./test-factories";
import type { Entity, Rule } from "@/lib/supabase/types";

function classify(
  pending: ClassifiableTransaction[],
  rules: Rule[],
  entities: Entity[] = [],
  nearby: ClassifiableTransaction[] = pending,
) {
  return classifyTransactions({
    pending,
    nearby,
    rules,
    entities,
    creditCardIds: new Set(),
    categoryClasses: new Set([pairKey("mobilidade", "combustivel"), pairKey("lazer", "cinema")]),
    userId: "user",
  });
}

// Only the values, without which rule gave them.
function valuesOf(patch: ClassificationPatch | undefined) {
  if (!patch) return undefined;
  const { entity_id, category_id, class_id, autonomy } = patch;
  return Object.fromEntries(
    Object.entries({ entity_id, category_id, class_id, autonomy }).filter(([, value]) => value !== undefined),
  );
}

const classifyOne = (transaction: ClassifiableTransaction, rules: Rule[], entities: Entity[] = []) =>
  classify([transaction], rules, entities).patches.get(transaction.id);

const shop = makeEntity("loja");
const toShop = makeRule({ id: "texto", texts: [text("contains", "loja x")], entity_action: "set", set_entity_id: "loja" });
const shopDefault = makeRule({
  id: "padrão",
  entity_ids: ["loja"],
  set_category_id: "compras",
  set_class_id: "outros",
  set_autonomy: "low",
});

describe("regras combinadas", () => {
  it("descrição e conta preenchem entidade, grupo e subgrupo só nessa conta", () => {
    const rule = makeRule({
      texts: [text("contains", "x")],
      account_ids: ["cartao"],
      entity_action: "set",
      set_entity_id: "loja",
      set_category_id: "compras",
      set_class_id: "outros",
    });
    expect(classifyOne(makeTransaction("x", { account_id: "cartao" }), [rule], [shop])).toEqual({
      entity_id: "loja",
      entity_filled_by: "regra",
      category_id: "compras",
      category_filled_by: "regra",
      class_id: "outros",
      class_filled_by: "regra",
    });
    expect(classifyOne(makeTransaction("x"), [rule], [shop])).toBeUndefined();
  });

  it("uma regra dá a entidade e outra, a partir dela, o grupo", () => {
    const patch = classifyOne(makeTransaction("loja x"), [shopDefault, toShop], [shop]);
    expect(valuesOf(patch)).toEqual({ entity_id: "loja", category_id: "compras", class_id: "outros", autonomy: "low" });
    expect(patch).toMatchObject({ entity_filled_by: "texto", category_filled_by: "padrão", autonomy_filled_by: "padrão" });
  });

  it("uma regra dá o grupo e outra, a partir dele, o subgrupo", () => {
    const rules = [
      makeRule({ id: "grupo", texts: [text("contains", "posto")], set_category_id: "mobilidade" }),
      makeRule({ id: "subgrupo", category_ids: ["mobilidade"], set_class_id: "combustivel" }),
    ];
    const patch = classifyOne(makeTransaction("posto b"), rules);
    expect(valuesOf(patch)).toEqual({ category_id: "mobilidade", class_id: "combustivel" });
    expect(patch?.class_filled_by).toBe("subgrupo");
  });

  it("uma entidade pode vir do grupo que outra regra deu", () => {
    const rules = [
      makeRule({ id: "a", texts: [text("contains", "posto")], set_category_id: "mobilidade" }),
      makeRule({ id: "b", category_ids: ["mobilidade"], entity_action: "set", set_entity_id: "loja" }),
    ];
    expect(classifyOne(makeTransaction("posto b"), rules, [shop])?.entity_id).toBe("loja");
  });

  it("não dá um subgrupo que não é do grupo da transação", () => {
    const rule = makeRule({ texts: [text("contains", "x")], set_class_id: "cinema" });
    expect(classifyOne(makeTransaction("x", { category_id: "mobilidade" }), [rule])).toBeUndefined();
    expect(classifyOne(makeTransaction("x", { category_id: "lazer" }), [rule])?.class_id).toBe("cinema");
  });
});

describe("quem dá o grupo", () => {
  const byText = makeRule({ id: "descrição", texts: [text("contains", "farmacia")], set_category_id: "saude" });

  it("a descrição vence a entidade, e a autonomia vem da próxima regra que serve", () => {
    const patch = classifyOne(makeTransaction("loja x farmácia"), [toShop, shopDefault, byText], [shop]);
    expect(valuesOf(patch)).toEqual({ entity_id: "loja", category_id: "saude", class_id: null, autonomy: "low" });
    expect(patch).toMatchObject({ category_filled_by: "descrição", class_filled_by: null, autonomy_filled_by: "padrão" });
  });

  it("a autonomia da regra que deu o grupo vem antes", () => {
    const patch = classifyOne(
      makeTransaction("loja x farmácia"),
      [toShop, shopDefault, { ...byText, set_autonomy: "high" }],
      [shop],
    );
    expect(patch).toMatchObject({ autonomy: "high", autonomy_filled_by: "descrição" });
  });

  it("deixa sem grupo quando nenhuma regra serve", () => {
    expect(valuesOf(classifyOne(makeTransaction("loja x"), [toShop, byText], [shop]))).toEqual({ entity_id: "loja" });
  });
});

describe("o que já está preenchido", () => {
  const rules = [toShop, shopDefault];

  it("não muda grupo, subgrupo nem autonomia de quem já tem grupo", () => {
    expect(valuesOf(classifyOne(makeTransaction("loja x", { category_id: "lazer" }), rules, [shop]))).toEqual({
      entity_id: "loja",
    });
  });

  it("não troca a entidade escolhida e usa a regra dela", () => {
    const chosen = makeEntity("escolhida");
    const chosenDefault = makeRule({ id: "outra", entity_ids: ["escolhida"], set_category_id: "saude" });
    expect(
      valuesOf(
        classifyOne(makeTransaction("loja x", { entity_id: "escolhida" }), [...rules, chosenDefault], [shop, chosen]),
      ),
    ).toEqual({ category_id: "saude", class_id: null });
  });

  it("não troca a autonomia nem o subgrupo", () => {
    expect(classifyOne(makeTransaction("loja x", { autonomy: "high" }), rules, [shop])).not.toHaveProperty("autonomy");
    const onlyClass = makeRule({ texts: [text("contains", "x")], set_class_id: "cinema" });
    const full = makeTransaction("x", { category_id: "lazer", class_id: "show" });
    expect(classifyOne(full, [onlyClass])).toBeUndefined();
  });

  it("uma regra que dá só a autonomia preenche a que está vazia", () => {
    const rule = makeRule({ texts: [text("contains", "x")], set_autonomy: "low" });
    expect(valuesOf(classifyOne(makeTransaction("x", { category_id: "lazer" }), [rule]))).toEqual({ autonomy: "low" });
  });

  it("diz a quem a regra se aplica, mesmo sem preencher", () => {
    const { matched, patches } = classify([makeTransaction("loja x", { entity_id: "loja", category_id: "lazer" })], [toShop], [shop]);
    expect([...(matched.get("texto") ?? [])]).toEqual(["loja x"]);
    expect(patches.size).toBe(0);
  });
});

describe("o que está desligado", () => {
  it("regra inativa não preenche nem conta no desempate", () => {
    const specific = makeRule({
      id: "inativa",
      is_active: false,
      texts: [text("equal_to", "loja x")],
      set_category_id: "saude",
    });
    const general = makeRule({ id: "ativa", texts: [text("contains", "loja")], set_category_id: "compras" });
    expect(classifyOne(makeTransaction("loja x"), [specific])).toBeUndefined();
    expect(classifyOne(makeTransaction("loja x"), [specific, general])?.category_filled_by).toBe("ativa");
    expect(classifyOne(makeTransaction("loja x"), [{ ...specific, is_active: true }, general])?.category_id).toBe("saude");
  });

  it("entidade inativa não é preenchida nem dá o grupo", () => {
    const inactive = makeEntity("loja", { is_active: false });
    expect(classifyOne(makeTransaction("loja x"), [toShop, shopDefault], [inactive])).toBeUndefined();
    expect(classifyOne(makeTransaction("loja x", { entity_id: "loja" }), [shopDefault], [inactive])).toBeUndefined();
  });
});

describe("estornos e impostos", () => {
  const purchase = makeTransaction("app x", {
    id: "compra",
    amount: -100,
    entity_id: "app",
    category_id: "assinaturas",
    class_id: "ferramentas",
    autonomy: "low",
  });
  const refund = makeTransaction("estorno de app x", { id: "estorno", date: "2026-05-20", amount: 100 });
  const byText = makeRule({ texts: [text("contains", "estorno")], set_category_id: "outros", set_autonomy: "high" });

  it("seguem a original, acima de qualquer regra", () => {
    const { patches } = classify([refund], [byText], [], [purchase]);
    expect(patches.get("estorno")).toEqual({
      entity_id: "app",
      entity_filled_by: "original",
      category_id: "assinaturas",
      category_filled_by: "original",
      class_id: "ferramentas",
      class_filled_by: "original",
      autonomy: "low",
      autonomy_filled_by: "original",
    });
  });

  it("seguem uma original classificada agora", () => {
    const fresh = { ...purchase, entity_id: null, category_id: null, class_id: null, autonomy: null };
    const rule = makeRule({ texts: [text("equal_to", "app x")], set_category_id: "lazer" });
    expect(classify([fresh, refund], [rule]).patches.get("estorno")).toMatchObject({
      category_id: "lazer",
      category_filled_by: "original",
    });
  });

  it("esperam a original que ainda não tem grupo, e sem original usam as regras", () => {
    const pending = { ...purchase, category_id: null, class_id: null, autonomy: null };
    expect(valuesOf(classify([refund], [byText], [], [pending]).patches.get("estorno"))).toEqual({ entity_id: "app" });
    expect(valuesOf(classify([refund], [byText]).patches.get("estorno"))).toMatchObject({ category_id: "outros" });
  });
});

describe("escolher a entidade em um formulário", () => {
  const chosen = makeEntity("loja", { category_id: "compras", class_id: "outros", autonomy: "low" });

  it("preenche os campos vazios", () => {
    expect(withEntityDefaults({ category_id: null, class_id: null, autonomy: null }, chosen)).toEqual({
      category_id: "compras",
      class_id: "outros",
      autonomy: "low",
    });
  });

  it("completa o subgrupo só quando o grupo é o mesmo", () => {
    expect(withEntityDefaults({ category_id: "compras", class_id: null, autonomy: null }, chosen).class_id).toBe("outros");
    const other = { category_id: "lazer", class_id: null, autonomy: null };
    expect(withEntityDefaults(other, chosen)).toEqual(other);
  });

  it("não muda nada sem entidade ou sem padrão", () => {
    const current = { category_id: null, class_id: null, autonomy: null };
    expect(withEntityDefaults(current, null)).toEqual(current);
    expect(withEntityDefaults(current, makeEntity("sem-padrao"))).toEqual(current);
  });
});
