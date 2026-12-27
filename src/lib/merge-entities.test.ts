import { describe, expect, it } from "vitest";
import { namesToInherit, sharedDefaults, suggestedName } from "./merge-entities";
import type { Entity } from "@/lib/supabase/types";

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

describe("juntar entidades", () => {
  it("sugere o nome da que tem mais transações", () => {
    expect(suggestedName([entity("a"), entity("b"), entity("c")], { a: 1, b: 3 })).toBe("b");
  });

  it("herda o nome atual, o do banco e os já herdados, sem acento e sem repetir", () => {
    const names = namesToInherit([
      entity("Cartório", { source_name: "cartorio", inherited_names: ["oficio a"] }),
      entity("apelido", { source_name: "oficio b" }),
      entity("ofício a"),
    ]);
    expect(names).toEqual(["cartorio", "oficio a", "apelido", "oficio b"]);
  });

  it("só sugere o padrão quando é o mesmo em todas as que têm um", () => {
    const casa = { category_id: "moradia", class_id: "impostos", autonomy: null };
    const vazio = { category_id: null, class_id: null, autonomy: null };
    expect(sharedDefaults([entity("a", casa), entity("b"), entity("c", casa)])).toEqual(casa);
    expect(sharedDefaults([entity("a", casa), entity("b", { ...casa, class_id: null })])).toEqual(vazio);
    expect(sharedDefaults([entity("a"), entity("b")])).toEqual(vazio);
  });
});
