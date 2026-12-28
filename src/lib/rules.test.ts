import { describe, expect, it } from "vitest";
import { bestMatch, compileRules, entityDefaults, matchRule, rulesDeletedWith } from "./rules";
import { makeRule, makeTransaction, text } from "./test-factories";
import { comparisonKey } from "./text-match";
import type { ClassifiableTransaction } from "./classify-transactions";
import type { Rule } from "@/lib/supabase/types";

function matches(fields: Partial<Rule>, transaction: ClassifiableTransaction) {
  const [compiled] = compileRules([makeRule(fields)]);
  return matchRule(compiled, transaction, comparisonKey(transaction.description)) !== null;
}

function winner(transaction: ClassifiableTransaction, ...rules: Partial<Rule>[]) {
  const pick = (list: Rule[]) => {
    const found = compileRules(list).flatMap(
      (compiled) => matchRule(compiled, transaction, comparisonKey(transaction.description)) ?? [],
    );
    return bestMatch(found, () => true)?.rule.id;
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

  it("com conta, vale só para ela; sem conta, vale para todas", () => {
    const rule = { texts: [text("contains", "loja")], account_ids: ["cartao", "outra"] };
    expect(matches(rule, makeTransaction("loja x", { account_id: "cartao" }))).toBe(true);
    expect(matches(rule, makeTransaction("loja x"))).toBe(false);
    expect(matches({ ...rule, account_ids: [] }, makeTransaction("loja x"))).toBe(true);
  });

  it("não vale sem descrição", () => {
    expect(matches({}, makeTransaction("loja x"))).toBe(false);
    expect(matches({ account_ids: ["conta"] }, makeTransaction("loja x"))).toBe(false);
    expect(matches({ texts: [text("contains", "  ")] }, makeTransaction("loja x"))).toBe(false);
  });
});

describe("quando duas regras servem", () => {
  const transaction = makeTransaction("loja x centro");

  it("a que tem conta vence a que não tem, mesmo com um texto pior", () => {
    expect(
      winner(
        transaction,
        { id: "sem conta", texts: [text("equal_to", "loja x centro")] },
        { id: "com conta", texts: [text("contains", "loja")], account_ids: ["conta"] },
      ),
    ).toBe("com conta");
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

describe("o grupo de cada entidade", () => {
  const usual = makeRule({
    id: "a",
    texts: [text("contains", "loja")],
    entity_action: "set",
    set_entity_id: "loja",
    set_category_id: "compras",
    set_class_id: "casa",
  });
  const later = { ...usual, id: "b", created_at: "2026-02-01", set_category_id: "saude", set_class_id: null };

  it("vem da regra ativa mais antiga que dá a entidade e o grupo", () => {
    expect(entityDefaults([later, usual]).get("loja")).toEqual({ category_id: "compras", class_id: "casa", autonomy: null });
    expect(entityDefaults([{ ...usual, is_active: false }, later]).get("loja")?.category_id).toBe("saude");
    expect(entityDefaults([{ ...usual, set_category_id: null, set_class_id: null }]).size).toBe(0);
  });

  it("não vem de uma regra que vale só para uma conta", () => {
    expect(entityDefaults([{ ...usual, account_ids: ["conta"] }]).size).toBe(0);
  });
});

it("diz quais regras saem junto com as entidades excluídas", () => {
  const rules = [
    makeRule({ id: "leva", entity_action: "set", set_entity_id: "a" }),
    makeRule({ id: "outra", entity_action: "set", set_entity_id: "b" }),
    makeRule({ id: "sem entidade", set_category_id: "lazer" }),
  ];
  expect(rulesDeletedWith(new Set(["a"]), rules).map((rule) => rule.id)).toEqual(["leva"]);
});
