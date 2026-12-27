import { describe, expect, it } from "vitest";
import { EMPTY_RULE, normalizeRule, ruleProblem, type RuleInput } from "./rule-input";
import { describeConditions, describeResults } from "./describe-rule";
import { makeRule, text } from "./test-factories";

const classes = [{ id: "cinema", category_ids: ["lazer"] }];
const valid: Partial<RuleInput> = { texts: [text("contains", "x")], set_category_id: "lazer" };
const problem = (fields: Partial<RuleInput>) => ruleProblem(normalizeRule({ ...EMPTY_RULE, ...fields }), classes);

describe("o que impede de salvar", () => {
  it("aceita uma regra completa", () => {
    expect(problem(valid)).toBeNull();
    expect(problem({ ...valid, set_class_id: "cinema" })).toBeNull();
    expect(problem({ category_ids: ["lazer"], set_class_id: "cinema" })).toBeNull();
    expect(problem({ texts: [text("contains", "x")], entity_action: "set", new_entity: "Loja" })).toBeNull();
    expect(problem({ date_from: "2026-01-01", set_autonomy: "low" })).toBeNull();
  });

  it.each<[string, Partial<RuleInput>]>([
    ["sem condição", { ...valid, texts: [text("contains", "  ")] }],
    ["sem nada a preencher", { texts: valid.texts }],
    ["valor faltando", { ...valid, amount_op: "equal_to" }],
    ["valores trocados", { ...valid, amount_op: "between", amount: 10, amount_max: 5 }],
    ["datas trocadas", { ...valid, date_from: "2026-02-01", date_to: "2026-01-01" }],
    ["entidade não escolhida", { ...valid, entity_action: "set" }],
    ["entidade nova sem nome", { ...valid, entity_action: "set", new_entity: " " }],
    ["nome depois de 'contém'", { ...valid, entity_action: "name_after" }],
    ["entidade nas duas partes", { ...valid, entity_ids: ["a"], entity_action: "set", set_entity_id: "b" }],
    ["grupo nas duas partes", { ...valid, category_ids: ["outro"] }],
    ["subgrupo sem grupo", { texts: valid.texts, set_class_id: "cinema" }],
    ["subgrupo de outro grupo", { category_ids: ["lazer", "saude"], set_class_id: "cinema" }],
  ])("%s", (_, fields) => expect(problem(fields)).not.toBeNull());

  it("limpa os textos vazios e repetidos", () => {
    const { texts } = normalizeRule({
      ...EMPTY_RULE,
      texts: [text("contains", " Pão "), text("contains", "pao"), text("equal_to", "pao"), text("contains", "")],
    });
    expect(texts).toHaveLength(2);
  });
});

it("descreve a regra em palavras", () => {
  const names = {
    accounts: new Map([["c", "Cartão"]]),
    entities: new Map([["e", "loja"]]),
    categories: new Map([["lazer", "Lazer"]]),
    classes: new Map([["cinema", "Cinema"]]),
  };
  const rule = makeRule({
    texts: [text("contains", "x"), text("contains", "y"), text("equal_to", "z")],
    account_ids: ["c"],
    direction: "out",
    amount_op: "between",
    amount: 10,
    amount_max: 1200.5,
    date_from: "2026-01-02",
    entity_action: "set",
    set_entity_id: "e",
    set_category_id: "lazer",
    set_class_id: "cinema",
    set_autonomy: "low",
  });
  expect(describeConditions(rule, names)).toBe(
    "Descrição contém “x” ou “y” ou é igual a “z” e Valor entre 10,00 e 1.200,50, só saídas e Data a partir de 02/01/2026 e Conta é Cartão",
  );
  expect(describeResults(rule, names)).toBe("loja, Lazer, Cinema, autonomia Baixa");
});
