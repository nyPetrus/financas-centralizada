import { describe, expect, it } from "vitest";
import {
  classifyTransactions,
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
  history: ClassifiableTransaction[] = pending,
) {
  return classifyTransactions({
    pending,
    history,
    canCopy: ({ id }) => id !== "antiga",
    rules,
    entities,
    creditCardIds: new Set(),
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
const toShop = makeRule({
  id: "loja",
  texts: [text("contains", "loja x")],
  entity_action: "set",
  set_entity_id: "loja",
  set_category_id: "compras",
  set_class_id: "outros",
  set_autonomy: "low",
});

describe("regras", () => {
  it("descrição e conta preenchem entidade, grupo e subgrupo só nessa conta", () => {
    const rule = { ...toShop, account_ids: ["cartao"], set_autonomy: null };
    expect(classifyOne(makeTransaction("loja x", { account_id: "cartao" }), [rule], [shop])).toEqual({
      entity_id: "loja",
      entity_filled_by: "loja",
      category_id: "compras",
      category_filled_by: "loja",
      class_id: "outros",
      class_filled_by: "loja",
    });
    expect(classifyOne(makeTransaction("loja x"), [rule], [shop])).toBeUndefined();
  });

  it("cada campo vem da melhor regra que o preenche", () => {
    const pharmacy = makeRule({ id: "farmácia", texts: [text("contains", "x farmacia")], set_category_id: "saude" });
    const patch = classifyOne(makeTransaction("loja x farmácia"), [toShop, pharmacy], [shop]);
    expect(valuesOf(patch)).toEqual({ entity_id: "loja", category_id: "saude", class_id: null, autonomy: "low" });
    expect(patch).toMatchObject({ category_filled_by: "farmácia", class_filled_by: null, autonomy_filled_by: "loja" });
  });

  it("quem fica com a entidade e sem grupo recebe o grupo dela", () => {
    const byName = makeRule({ id: "nome", texts: [text("starts_with", "pix")], entity_action: "name_after" });
    expect(classifyOne(makeTransaction("pix loja"), [byName, toShop], [shop])).toMatchObject({
      entity_id: "loja",
      entity_filled_by: "nome",
      category_id: "compras",
      category_filled_by: "loja",
      autonomy: "low",
    });
    expect(valuesOf(classifyOne(makeTransaction("y", { entity_id: "loja" }), [toShop], [shop]))).toEqual({
      category_id: "compras",
      class_id: "outros",
      autonomy: "low",
    });
  });

  it("deixa sem grupo quando nenhuma regra dá um", () => {
    const onlyEntity = { ...toShop, set_category_id: null, set_class_id: null, set_autonomy: null };
    expect(valuesOf(classifyOne(makeTransaction("loja x"), [onlyEntity], [shop]))).toEqual({ entity_id: "loja" });
  });
});

describe("o que já está preenchido", () => {
  it("não muda grupo, subgrupo nem autonomia de quem já tem grupo", () => {
    expect(valuesOf(classifyOne(makeTransaction("loja x", { category_id: "lazer" }), [toShop], [shop]))).toEqual({
      entity_id: "loja",
    });
  });

  it("não troca a entidade nem a autonomia escolhidas", () => {
    const chosen = makeTransaction("loja x", { entity_id: "escolhida", autonomy: "high" });
    expect(valuesOf(classifyOne(chosen, [toShop], [shop, makeEntity("escolhida")]))).toEqual({
      category_id: "compras",
      class_id: "outros",
    });
  });

  it("uma regra que dá só a autonomia preenche a que está vazia", () => {
    const rule = makeRule({ texts: [text("contains", "x")], set_autonomy: "low" });
    expect(valuesOf(classifyOne(makeTransaction("x", { category_id: "lazer" }), [rule]))).toEqual({ autonomy: "low" });
  });
});

describe("a ordem das triagens", () => {
  const last = makeTransaction("loja x", { id: "última", date: "2026-05-01", category_id: "lazer", class_id: "cinema" });
  const fresh = makeTransaction("loja x", { id: "nova" });

  it("a cópia da última igual vence a regra, que só completa o que falta", () => {
    expect(classify([fresh], [toShop], [shop], [last, fresh]).patches.get("nova")).toEqual({
      category_id: "lazer",
      category_filled_by: "copy:última",
      class_id: "cinema",
      class_filled_by: "copy:última",
      entity_id: "loja",
      entity_filled_by: "loja",
    });
  });

  it("quem não pode copiar usa a regra", () => {
    const older = { ...fresh, id: "antiga" };
    expect(classify([older], [toShop], [shop], [last, older]).patches.get("antiga")?.category_filled_by).toBe("loja");
  });

  it("sem última igual na mesma conta, vale a regra", () => {
    const elsewhere = { ...last, account_id: "outra" };
    expect(classify([fresh], [toShop], [shop], [elsewhere, fresh]).patches.get("nova")?.category_filled_by).toBe("loja");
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

  it("entidade inativa não é preenchida nem dá o grupo dela", () => {
    const inactive = makeEntity("loja", { is_active: false });
    expect(classifyOne(makeTransaction("loja x"), [toShop], [inactive])).not.toHaveProperty("entity_id");
    expect(classifyOne(makeTransaction("y", { entity_id: "loja" }), [toShop], [inactive])).toBeUndefined();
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
