import { describe, expect, it } from "vitest";
import { classifyTransactions } from "./classify-transactions";
import { cleanName, extractName, groupByName, nameOutcome, planGeneratedEntities } from "./entity-rules";
import type { Entity, EntityRule, MappedDescription } from "@/lib/supabase/types";

const nameAfter = (text: string): EntityRule => ({
  id: text,
  user_id: "user",
  kind: "name_after",
  text,
  check_type: "starts_with",
  created_at: "2026-01-01",
});
const ignore = (text: string, check_type: EntityRule["check_type"] = "contains"): EntityRule => ({
  ...nameAfter(text),
  kind: "ignore",
  check_type,
});

function entity(name: string, fields: Partial<Entity> = {}): Entity {
  return {
    id: name,
    user_id: "user",
    name,
    category_id: null,
    class_id: null,
    autonomy: null,
    is_active: true,
    is_generated: false,
    source_name: null,
    created_at: "2026-01-01",
    patterns: [],
    inherited_names: [],
    ...fields,
  };
}

const transactions = (...descriptions: string[]) =>
  descriptions.map((description, index) => ({
    id: String(index),
    description,
    entity_id: null as string | null,
    category_id: null as string | null,
    autonomy: null,
  }));

const RULES = [nameAfter("compra no débito|"), nameAfter("pix enviado para"), nameAfter("transferência enviada -")];

function plan(descriptions: string[], entities: Entity[] = [], rules = RULES) {
  let next = 0;
  return planGeneratedEntities(groupByName(transactions(...descriptions), entities, rules), "user", () => `new-${next++}`);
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
  it("usa a regra de texto mais longo, sem diferenciar maiúsculas e acentos", () => {
    const rules = [nameAfter("pix"), nameAfter("pix para")];
    expect(extractName("PIX para Loja X", rules)).toMatchObject({ name: "loja x", rule: rules[1] });
    expect(extractName("compra no debito|josé", RULES)?.name).toBe("josé");
    expect(extractName("compra no débito|josé", [nameAfter("compra no debito|")])?.name).toBe("josé");
  });

  it("não gera nome com menos de 3 letras nem sem regra", () => {
    expect(extractName("compra no débito|a1", RULES)).toBeNull();
    expect(extractName("loja x", RULES)).toBeNull();
  });
});

describe("entidades criadas", () => {
  it("cria já na primeira transação e junta origens e acentos", () => {
    const { created, entityByTransaction } = plan([
      "pix enviado para jose da silva",
      "compra no débito|josé da silva 1/2",
      "compra no débito|loja única",
    ]);
    expect(created).toHaveLength(2);
    expect(created[0]).toMatchObject({ name: "josé da silva", source_name: "jose da silva", is_generated: true });
    expect(created[1]).toMatchObject({ name: "loja única", source_name: "loja unica" });
    expect([...entityByTransaction.keys()]).toEqual(["0", "1", "2"]);
    expect(entityByTransaction.get("1")).toBe(created[0]);
  });

  it("usa a entidade que já tem o nome, mesmo com uma transação só", () => {
    const { created, entityByTransaction } = plan(["pix enviado para jose"], [entity("josé")]);
    expect(created).toEqual([]);
    expect(entityByTransaction.get("0")?.id).toBe("josé");
  });

  it("encontra a entidade renomeada", () => {
    const renamed = entity("apelido", { source_name: "fulano" });
    expect(plan(["pix enviado para fulano"], [renamed]).entityByTransaction.get("0")?.id).toBe("apelido");
  });

  it("encontra a entidade por um nome herdado, que perde para o nome atual de outra", () => {
    const merged = entity("cartório", { inherited_names: ["oficio a", "oficio b"] });
    const descriptions = ["pix enviado para ofício a", "compra no débito|oficio b"];
    const { created, entityByTransaction } = plan(descriptions, [merged]);
    expect(created).toEqual([]);
    expect([...entityByTransaction.values()]).toEqual([merged, merged]);

    const other = entity("ofício b");
    expect(plan(descriptions, [other, merged]).entityByTransaction.get("1")).toBe(other);
  });

  it("volta a criar a entidade de um nome herdado que foi removido", () => {
    const merged = entity("cartório", { inherited_names: ["oficio a"] });
    expect(plan(["pix enviado para oficio b"], [merged]).created.map(({ name }) => name)).toEqual(["oficio b"]);
  });

  it("não preenche nem cria de novo a desativada", () => {
    const inactive = entity("fulano", { is_active: false });
    const result = plan(["pix enviado para fulano", "pix enviado para fulano"], [inactive]);
    expect(result.created).toEqual([]);
    expect(result.entityByTransaction.size).toBe(0);
  });

  it("respeita os textos das entidades e depois 'não gerar entidade'", () => {
    const shop = entity("loja", { patterns: [{ text: "lojá x", check_type: "contains" }] });
    const descriptions = ["compra no débito|loja x", "compra no débito|loja x", "pix enviado para eu", "pix enviado para eu mesmo"];
    const rules = [...RULES, ignore("eu mesmo"), ignore("loja x")];
    expect(plan(descriptions, [shop], rules).created).toEqual([]);
    const patches = classifyTransactions(transactions(...descriptions), [shop], []);
    expect(patches.get("0")?.entity_id).toBe("loja");
  });

  it("ignora estornos e transações que já têm entidade", () => {
    const rules = [nameAfter("estorno de"), nameAfter("compra")];
    const list = transactions("estorno de loja", "estorno de loja", "compra loja", "compra loja");
    list[3].entity_id = "outra";
    const groups = groupByName(list, [], rules);
    expect(groups.map((group) => [group.name, group.transactionIds, nameOutcome(group)])).toEqual([["loja", ["2"], "new"]]);
  });

  it("aplica o padrão da entidade encontrada pelo nome", () => {
    const list = transactions("pix enviado para fulano");
    const known = entity("fulano", { category_id: "moradia", class_id: "diarista" });
    const { entityByTransaction } = planGeneratedEntities(groupByName(list, [known], RULES), "user");
    expect(classifyTransactions(list, [known], [], entityByTransaction).get("0")).toEqual({
      entity_id: "fulano",
      category_id: "moradia",
      class_id: "diarista",
    });
  });
});

describe("iFood", () => {
  const ifood = entity("ifood", {
    patterns: [
      { text: "ifood", check_type: "contains" },
      { text: "ifd*", check_type: "starts_with" },
      { text: 'crédito de "ifd*', check_type: "starts_with" },
    ],
  });
  const club = entity("ifood club", {
    category_id: "assinaturas",
    patterns: [
      { text: "ifood club", check_type: "contains" },
      { text: "ifd*ifood club", check_type: "starts_with" },
    ],
  });
  const shop = entity("loja", { category_id: "mercado", patterns: [{ text: "loja grande", check_type: "contains" }] });
  const rule = (description: string, category_id: string): MappedDescription => ({
    user_id: "user",
    description,
    category_id,
    class_id: null,
    check_type: "contains",
    created_at: "2026-01-01",
  });
  const rules = [rule("ifd*", "lazer"), rule("ifood", "lazer"), rule("drogaria", "saude")];

  it.each([
    ["ifd*loja grande", "ifood", "lazer"],
    ["ifd*drogaria z", "ifood", "saude"],
    ["ifood", "ifood", "lazer"],
    ['crédito de "ifd*loja grande"', "ifood", "lazer"],
    ["ifd*ifood club", "ifood club", "assinaturas"],
    ["ifood club", "ifood club", "assinaturas"],
    ["loja grande", "loja", "mercado"],
  ])("%s", (description, entityId, category) => {
    const patch = classifyTransactions(transactions(description), [shop, ifood, club], rules).get("0");
    expect(patch).toMatchObject({ entity_id: entityId, category_id: category });
  });
});
