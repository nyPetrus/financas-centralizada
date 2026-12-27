import { describe, expect, it } from "vitest";
import { classifyTransactions, withEntityDefaults, type ClassifiableTransaction } from "./classify-transactions";
import type { Entity, EntityPattern, MappedDescription } from "@/lib/supabase/types";

function entity(
  id: string,
  patterns: [EntityPattern["check_type"], string][],
  fields: Partial<Entity> = {},
): Entity {
  return {
    id,
    user_id: "user",
    name: id,
    category_id: null,
    class_id: null,
    autonomy: null,
    is_active: true,
    is_generated: false,
    source_name: null,
    created_at: "2026-01-01",
    patterns: patterns.map(([check_type, text]) => ({ check_type, text })),
    inherited_names: [],
    ...fields,
  };
}

function rule(
  check_type: MappedDescription["check_type"],
  description: string,
  category_id: string,
  class_id: string | null = null,
): MappedDescription {
  return { user_id: "user", description, category_id, class_id, check_type, created_at: "2026-01-01" };
}

function transaction(description: string, fields: Partial<ClassifiableTransaction> = {}): ClassifiableTransaction {
  return { id: description, description, entity_id: null, category_id: null, autonomy: null, ...fields };
}

function classifyOne(target: ClassifiableTransaction, entities: Entity[], rules: MappedDescription[] = []) {
  return classifyTransactions([target], entities, rules).get(target.id);
}

describe("reconhecimento da entidade", () => {
  it("junta grafias diferentes na mesma entidade", () => {
    const shop = entity("loja-x", [
      ["equal_to", "loja x"],
      ["starts_with", "dl*lojax"],
      ["contains", "loja x 2"],
    ]);
    const patches = classifyTransactions(
      [transaction("LOJA X"), transaction("dl*lojax sao paulo"), transaction("compra loja x 2/4"), transaction("loja y")],
      [shop],
      [],
    );
    expect([...patches.values()].map((patch) => patch.entity_id)).toEqual(["loja-x", "loja-x", "loja-x"]);
    expect(patches.has("loja y")).toBe(false);
  });

  it("escolhe o texto mais longo no mesmo modo", () => {
    const store = entity("loja", [["starts_with", "loja"]], { category_id: "compras" });
    const club = entity("clube", [["starts_with", "loja clube"]], { category_id: "assinaturas" });
    for (const entities of [[store, club], [club, store]]) {
      expect(classifyOne(transaction("loja clube mensal"), entities)).toMatchObject({
        entity_id: "clube",
        category_id: "assinaturas",
      });
      expect(classifyOne(transaction("loja centro"), entities)).toMatchObject({
        entity_id: "loja",
        category_id: "compras",
      });
    }
  });

  it("prefere igual a começa com, e começa com a contém, mesmo com texto menor", () => {
    const equal = entity("igual", [["equal_to", "app corrida"]]);
    const starts = entity("comeca", [["starts_with", "app"]]);
    const contains = entity("contem", [["contains", "app corrida"]]);
    for (const entities of [[equal, starts, contains], [contains, starts, equal]]) {
      expect(classifyOne(transaction("app corrida"), entities)?.entity_id).toBe("igual");
      expect(classifyOne(transaction("app corrida sp"), entities)?.entity_id).toBe("comeca");
      expect(classifyOne(transaction("pg app corrida"), entities)?.entity_id).toBe("contem");
    }
  });

  it("não usa entidade desativada", () => {
    const inactive = entity("antiga", [["contains", "loja"]], { category_id: "compras", is_active: false });
    expect(classifyOne(transaction("loja x"), [inactive])).toBeUndefined();
    expect(classifyOne(transaction("loja x", { entity_id: "antiga" }), [inactive])).toBeUndefined();
  });

  it("ignora texto vazio", () => {
    expect(classifyOne(transaction("qualquer"), [entity("vazia", [["contains", "  "]])])).toBeUndefined();
  });
});

describe("grupo e subgrupo", () => {
  const rules = [rule("contains", "posto", "mobilidade", "combustivel")];

  it("usa o padrão da entidade antes da regra de descrição", () => {
    const station = entity("posto-a", [["contains", "posto a"]], {
      category_id: "alimentacao",
      class_id: "conveniencia",
      autonomy: "low",
    });
    expect(classifyOne(transaction("posto a"), [station], rules)).toEqual({
      entity_id: "posto-a",
      category_id: "alimentacao",
      class_id: "conveniencia",
      autonomy: "low",
    });
  });

  it("usa a regra quando a entidade não tem padrão", () => {
    const station = entity("posto-a", [["contains", "posto a"]]);
    expect(classifyOne(transaction("posto a"), [station], rules)).toEqual({
      entity_id: "posto-a",
      category_id: "mobilidade",
      class_id: "combustivel",
    });
  });

  it("deixa sem grupo quando a entidade não tem padrão e nenhuma regra serve", () => {
    expect(classifyOne(transaction("loja x"), [entity("loja-x", [["contains", "loja x"]])], rules)).toEqual({
      entity_id: "loja-x",
    });
  });

  it("usa a regra quando não há entidade", () => {
    expect(classifyOne(transaction("posto b"), [], rules)).toEqual({
      category_id: "mobilidade",
      class_id: "combustivel",
    });
  });

  it("não mistura o subgrupo da regra com o grupo da entidade", () => {
    const station = entity("posto-a", [["contains", "posto a"]], { category_id: "alimentacao" });
    expect(classifyOne(transaction("posto a"), [station], rules)).toMatchObject({
      category_id: "alimentacao",
      class_id: null,
    });
  });
});

describe("o que já está preenchido", () => {
  const shop = entity("loja-x", [["contains", "loja x"]], {
    category_id: "compras",
    class_id: "outros",
    autonomy: "low",
  });

  it("não muda grupo, subgrupo nem autonomia de quem já tem grupo", () => {
    expect(classifyOne(transaction("loja x", { category_id: "lazer" }), [shop])).toEqual({ entity_id: "loja-x" });
  });

  it("não troca a entidade escolhida e usa o padrão dela", () => {
    const chosen = entity("escolhida", [], { category_id: "saude" });
    expect(classifyOne(transaction("loja x", { entity_id: "escolhida" }), [shop, chosen])).toEqual({
      category_id: "saude",
      class_id: null,
    });
  });

  it("não troca a autonomia escolhida", () => {
    expect(classifyOne(transaction("loja x", { autonomy: "high" }), [shop])).not.toHaveProperty("autonomy");
  });

  it("não devolve nada quando tudo está preenchido", () => {
    expect(classifyOne(transaction("loja x", { entity_id: "outra", category_id: "lazer" }), [shop])).toBeUndefined();
  });
});

describe("escolher a entidade em um formulário", () => {
  const shop = entity("loja-x", [], { category_id: "compras", class_id: "outros", autonomy: "low" });

  it("preenche os campos vazios", () => {
    expect(withEntityDefaults({ category_id: null, class_id: null, autonomy: null }, shop)).toEqual({
      category_id: "compras",
      class_id: "outros",
      autonomy: "low",
    });
  });

  it("completa o subgrupo só quando o grupo é o mesmo", () => {
    expect(withEntityDefaults({ category_id: "compras", class_id: null, autonomy: null }, shop).class_id).toBe("outros");
    const other = { category_id: "lazer", class_id: null, autonomy: null };
    expect(withEntityDefaults(other, shop)).toEqual(other);
  });

  it("não muda nada sem entidade ou sem padrão", () => {
    const current = { category_id: null, class_id: null, autonomy: null };
    expect(withEntityDefaults(current, null)).toEqual(current);
    expect(withEntityDefaults(current, entity("sem-padrao", []))).toEqual(current);
  });
});
