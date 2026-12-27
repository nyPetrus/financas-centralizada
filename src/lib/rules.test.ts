import { describe, expect, it } from "vitest";
import { bestMatch, compileRules, conditionFields, entityDefaults, matchRule, rulesDeletedWith } from "./rules";
import { makeEntity, makeRule, makeTransaction, text } from "./test-factories";
import { comparisonKey } from "./text-match";
import type { ClassifiableTransaction } from "./classify-transactions";
import type { Rule } from "@/lib/supabase/types";

const entities = new Map([makeEntity("loja"), makeEntity("antiga", { is_active: false })].map((e) => [e.id, e]));

function matches(fields: Partial<Rule>, transaction: ClassifiableTransaction) {
  const [compiled] = compileRules([makeRule(fields)]);
  return matchRule(compiled, transaction, comparisonKey(transaction.description), entities) !== null;
}

function winner(transaction: ClassifiableTransaction, ...rules: Partial<Rule>[]) {
  const pick = (list: Rule[]) => {
    const found = compileRules(list).flatMap(
      (compiled) => matchRule(compiled, transaction, comparisonKey(transaction.description), entities) ?? [],
    );
    return bestMatch(found, () => true)?.compiled.rule.id;
  };
  const list = rules.map(makeRule);
  const id = pick(list);
  // The order the rules come in must not matter.
  expect(pick([...list].reverse())).toBe(id);
  return id;
}

describe("condições", () => {
  it("compara a descrição sem diferenciar maiúsculas e acentos, e basta um texto", () => {
    const texts = [text("equal_to", "outra"), text("contains", "Pão")];
    expect(matches({ texts }, makeTransaction("CASA DO PAO"))).toBe(true);
    expect(matches({ texts }, makeTransaction("casa do bolo"))).toBe(false);
    expect(matches({ texts: [text("starts_with", "casa")] }, makeTransaction("na casa"))).toBe(false);
  });

  it("compara entidade, conta, grupo e subgrupo com qualquer um dos escolhidos", () => {
    const transaction = makeTransaction("x", { entity_id: "loja", category_id: "lazer", class_id: "cinema" });
    expect(matches({ entity_ids: ["outra", "loja"] }, transaction)).toBe(true);
    expect(matches({ entity_ids: ["outra"] }, transaction)).toBe(false);
    expect(matches({ account_ids: ["conta"] }, transaction)).toBe(true);
    expect(matches({ account_ids: ["cartao"] }, transaction)).toBe(false);
    expect(matches({ category_ids: ["lazer"] }, transaction)).toBe(true);
    expect(matches({ category_ids: ["lazer"] }, makeTransaction("x"))).toBe(false);
    expect(matches({ class_ids: ["cinema"] }, transaction)).toBe(true);
    expect(matches({ class_ids: ["show"] }, transaction)).toBe(false);
  });

  it("não vale para entidade inativa", () => {
    expect(matches({ entity_ids: ["antiga"] }, makeTransaction("x", { entity_id: "antiga" }))).toBe(false);
  });

  it.each([
    ["equal_to", 10, null, [10, -10], [10.01, 9.99]],
    ["greater_than", 10, null, [10.01, -11], [10, -10]],
    ["less_than", 10, null, [9.99, -1], [10, -10]],
    ["between", 10, 20, [10, -20, 15], [9.99, 20.01]],
  ] as const)("compara o valor sem o sinal: %s", (amount_op, amount, amount_max, inside, outside) => {
    const rule = { amount_op, amount, amount_max };
    for (const value of inside) expect(matches(rule, makeTransaction("x", { amount: value }))).toBe(true);
    for (const value of outside) expect(matches(rule, makeTransaction("x", { amount: value }))).toBe(false);
  });

  it("vale só para entradas ou só para saídas", () => {
    expect(matches({ direction: "in" }, makeTransaction("x", { amount: 5 }))).toBe(true);
    expect(matches({ direction: "in" }, makeTransaction("x", { amount: -5 }))).toBe(false);
    expect(matches({ direction: "out", amount_op: "equal_to", amount: 5 }, makeTransaction("x", { amount: -5 }))).toBe(true);
    expect(matches({ direction: "out", amount_op: "equal_to", amount: 5 }, makeTransaction("x", { amount: 5 }))).toBe(false);
  });

  it("compara o período com os dois dias das pontas, ou só com um deles", () => {
    const on = (date: string) => makeTransaction("x", { date });
    const period = { date_from: "2026-03-01", date_to: "2026-03-31" };
    expect(matches(period, on("2026-03-01"))).toBe(true);
    expect(matches(period, on("2026-03-31T23:00:00+00:00"))).toBe(true);
    expect(matches(period, on("2026-02-28"))).toBe(false);
    expect(matches(period, on("2026-04-01"))).toBe(false);
    expect(matches({ date_from: "2026-03-01" }, on("2030-01-01"))).toBe(true);
    expect(matches({ date_from: "2026-03-01" }, on("2026-02-28"))).toBe(false);
    expect(matches({ date_to: "2026-03-31" }, on("2020-01-01"))).toBe(true);
    expect(matches({ date_to: "2026-03-31" }, on("2026-04-01"))).toBe(false);
  });

  it("exige todas as condições, e sem nenhuma não vale", () => {
    const rule = { texts: [text("contains", "loja")], account_ids: ["cartao"] };
    expect(matches(rule, makeTransaction("loja x", { account_id: "cartao" }))).toBe(true);
    expect(matches(rule, makeTransaction("loja x"))).toBe(false);
    expect(matches({}, makeTransaction("loja x"))).toBe(false);
    expect(matches({ texts: [text("contains", "  ")] }, makeTransaction("loja x"))).toBe(false);
  });
});

describe("quando duas regras servem", () => {
  const transaction = makeTransaction("loja x centro", {
    entity_id: "loja",
    category_id: "lazer",
    class_id: "cinema",
  });

  it("vale a que tem mais condições", () => {
    expect(
      winner(
        transaction,
        { id: "uma", texts: [text("equal_to", "loja x centro")] },
        { id: "duas", account_ids: ["conta"], date_from: "2026-01-01" },
      ),
    ).toBe("duas");
  });

  it("com o mesmo número, vale a condição mais específica", () => {
    const byField: Partial<Rule>[] = [
      { id: "descrição", texts: [text("contains", "loja")] },
      { id: "entidade", entity_ids: ["loja"] },
      { id: "valor", direction: "out" },
      { id: "subgrupo", class_ids: ["cinema"] },
      { id: "grupo", category_ids: ["lazer"] },
      { id: "data", date_from: "2026-01-01" },
      { id: "conta", account_ids: ["conta"] },
    ];
    for (let i = 0; i < byField.length; i++) {
      expect(winner(transaction, ...byField.slice(i))).toBe(byField[i].id);
      expect(conditionFields(makeRule(byField[i]))).toHaveLength(1);
    }
    expect(
      winner(
        transaction,
        { id: "com data", texts: [text("contains", "loja")], date_from: "2026-01-01" },
        { id: "com conta", texts: [text("equal_to", "loja x centro")], account_ids: ["conta"] },
      ),
    ).toBe("com data");
  });

  it("entre descrições, igual a vence começa com, que vence contém, e depois o texto mais longo", () => {
    const contains = { id: "contém", texts: [text("contains", "loja x cent")] };
    const starts = { id: "começa", texts: [text("starts_with", "loja")] };
    const equal = { id: "igual", texts: [text("equal_to", "loja x centro")] };
    expect(winner(transaction, contains, starts, equal)).toBe("igual");
    expect(winner(transaction, contains, starts)).toBe("começa");
    expect(winner(transaction, contains, { id: "curto", texts: [text("contains", "loja")] })).toBe("contém");
    // What counts is the text that matched, not the best one of the rule.
    expect(
      winner(transaction, contains, { id: "lista", texts: [text("equal_to", "outra"), text("contains", "loja")] }),
    ).toBe("contém");
  });

  it("se ainda empatar, vale a mais antiga", () => {
    expect(
      winner(
        transaction,
        { id: "nova", texts: [text("contains", "loja")], created_at: "2026-01-02T00:00:00.000Z" },
        { id: "velha", texts: [text("contains", "ntro")], created_at: "2026-01-01T23:00:00+00:00" },
      ),
    ).toBe("velha");
  });
});

describe("o que a regra 'se a entidade é' dá a cada entidade", () => {
  const byEntity = makeRule({ entity_ids: ["loja"], set_category_id: "compras", set_class_id: "casa" });

  it("usa só as regras ativas que têm só essa condição", () => {
    expect(entityDefaults([byEntity]).get("loja")).toEqual({ category_id: "compras", class_id: "casa", autonomy: null });
    expect(entityDefaults([{ ...byEntity, is_active: false }]).size).toBe(0);
    expect(entityDefaults([{ ...byEntity, account_ids: ["conta"] }]).size).toBe(0);
  });

  it("junta o que duas regras dão, sem misturar o subgrupo de uma com o grupo da outra", () => {
    const wider = makeRule({
      id: "b",
      entity_ids: ["loja", "outra"],
      set_category_id: "lazer",
      set_class_id: "cinema",
      set_autonomy: "low",
      created_at: "2026-01-02",
    });
    const defaults = entityDefaults([wider, { ...byEntity, set_class_id: null }]);
    expect(defaults.get("loja")).toEqual({ category_id: "compras", class_id: null, autonomy: "low" });
    expect(defaults.get("outra")).toEqual({ category_id: "lazer", class_id: "cinema", autonomy: "low" });
  });
});

it("diz quais regras saem junto com as entidades excluídas", () => {
  const rules = [
    makeRule({ id: "leva", entity_action: "set", set_entity_id: "a" }),
    makeRule({ id: "só ela", entity_ids: ["a"] }),
    makeRule({ id: "e outra", entity_ids: ["a", "b"] }),
    makeRule({ id: "outra", entity_ids: ["b"] }),
    makeRule({ id: "sem entidade", account_ids: ["conta"] }),
  ];
  expect(rulesDeletedWith(new Set(["a"]), rules).map((rule) => rule.id)).toEqual(["leva", "só ela"]);
  expect(rulesDeletedWith(new Set(["a", "b"]), rules)).toHaveLength(4);
});
