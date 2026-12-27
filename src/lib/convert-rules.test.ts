import { describe, expect, it } from "vitest";
import { convertRules, neededMappings, type OldData, type OldEntity, type OldMapping } from "./convert-rules";
import { classifyTransactions } from "./classify-transactions";
import { makeEntity, makeTransaction, text } from "./test-factories";

const oldEntity = (name: string, patterns: string[], category: string | null = null, className: string | null = null): OldEntity => ({
  ...makeEntity(name),
  patterns: patterns.map((value) => text("contains", value)),
  default_category_id: category,
  default_class_id: className,
  default_autonomy: null,
});
const mapping = (description: string, category_id: string, fields: Partial<OldMapping> = {}): OldMapping => ({
  description,
  check_type: "contains",
  category_id,
  class_id: null,
  created_at: "2026-01-01",
  ...fields,
});
const summary = (old: OldData) =>
  convertRules(old, "user").map((rule) => ({
    texts: rule.texts.map((item) => item.text),
    entities: rule.entity_ids,
    action: rule.entity_action,
    entity: rule.set_entity_id,
    category: rule.set_category_id,
    class: rule.set_class_id,
  }));

const EMPTY = { action: "none", entity: null, category: null, class: null };

describe("conversão", () => {
  it("converte cada tipo de cadastro", () => {
    const old: OldData = {
      entities: [oldEntity("loja", ["loja x", "lojax"], "compras", "casa"), oldEntity("só nome", [])],
      mappings: [mapping("Posto", "mobilidade")],
      entityRules: [
        { kind: "name_after", ...text("starts_with", "pix para"), created_at: "2026-01-01" },
        { kind: "ignore", ...text("contains", "eu"), created_at: "2026-01-01" },
      ],
    };
    expect(summary(old)).toEqual([
      { ...EMPTY, texts: ["loja x", "lojax"], entities: [], action: "set", entity: "loja" },
      { ...EMPTY, texts: [], entities: ["loja"], category: "compras", class: "casa" },
      { ...EMPTY, texts: ["pix para"], entities: [], action: "name_after" },
      { ...EMPTY, texts: ["eu"], entities: [], action: "ignore" },
      { ...EMPTY, texts: ["posto"], entities: [], category: "mobilidade" },
    ]);
  });

  it("junta as que ficariam com as mesmas condições", () => {
    const old: OldData = {
      entities: [oldEntity("farmácia", ["farmácia"])],
      mappings: [mapping("farmacia", "saude")],
      entityRules: [],
    };
    expect(summary(old)).toEqual([
      { ...EMPTY, texts: ["farmácia"], entities: [], action: "set", entity: "farmácia", category: "saude" },
    ]);
    expect(() => convertRules({ ...old, mappings: [mapping("a", "x"), mapping("á", "y")] }, "user")).toThrow();
  });
});

describe("regras de Descrições que ficam", () => {
  const app = { ...oldEntity("app", [], "lazer"), patterns: [text("starts_with", "app*"), text("contains", "appx")] };
  const club: OldEntity = { ...oldEntity("clube", [], "assinaturas"), patterns: [text("starts_with", "app*appx clube")] };
  const pharmacy = oldEntity("farmácia", ["farmacia"], "saude");
  const shop = oldEntity("loja", ["loja"], "compras");
  const old: OldData = {
    entities: [app, club, pharmacy, shop],
    mappings: [
      mapping("appx", "lazer"),
      mapping("app*", "lazer"),
      mapping("farmacia", "saude"),
      mapping("loja", "compras"),
      mapping("posto", "mobilidade"),
    ],
    entityRules: [],
  };
  const transactions = [
    makeTransaction("app*restaurante", { entity_id: "app", category_id: "lazer" }),
    makeTransaction("app*farmacia y", { entity_id: "app", category_id: "saude" }),
    makeTransaction("app*appx clube", { entity_id: "clube", category_id: "assinaturas" }),
    makeTransaction("farmacia y", { entity_id: "farmácia", category_id: "saude" }),
    makeTransaction("loja z", { entity_id: "loja", category_id: "compras" }),
  ];

  it("tira a que repete a entidade e a que daria o grupo errado, e mantém a que ainda decide", () => {
    const kept = neededMappings(old, transactions, "user");
    expect(kept.map((item) => item.description)).toEqual(["farmacia", "posto"]);

    const { patches } = classifyTransactions({
      pending: transactions.map((transaction) => ({ ...transaction, entity_id: null, category_id: null })),
      nearby: [],
      rules: convertRules({ ...old, mappings: kept }, "user"),
      entities: old.entities,
      creditCardIds: new Set(),
      categoryClasses: new Set(),
      userId: "user",
    });
    for (const { id, entity_id, category_id } of transactions) {
      expect(patches.get(id)).toMatchObject({ entity_id, category_id });
    }
  });
});
