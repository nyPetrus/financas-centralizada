import { describe, expect, it } from "vitest";
import { copyLast } from "./copy-last";
import { makeEntity, makeTransaction } from "./test-factories";
import type { ClassifiableTransaction } from "./classify-transactions";

const entities = new Map([makeEntity("padaria"), makeEntity("antiga", { is_active: false })].map((e) => [e.id, e]));
const classified = { entity_id: "padaria", category_id: "comida", class_id: "lanche", autonomy: "low" } as const;
const last = makeTransaction("pão quente", { id: "última", date: "2026-05-01", ...classified });
const fresh = makeTransaction("pão quente", { id: "nova" });

const copy = (transaction: ClassifiableTransaction, ...others: ClassifiableTransaction[]) =>
  copyLast([transaction], [transaction, ...others], entities).get(transaction.id);

describe("copiar a última transação igual", () => {
  it("copia os quatro campos e guarda de onde vieram", () => {
    expect(copy(fresh, last)).toEqual({
      ...classified,
      entity_filled_by: "copy:última",
      category_filled_by: "copy:última",
      class_filled_by: "copy:última",
      autonomy_filled_by: "copy:última",
    });
  });

  it("exige a mesma conta e a mesma descrição, sem diferenciar maiúsculas e acentos", () => {
    expect(copy({ ...fresh, description: "PAO QUENTE" }, last)?.category_id).toBe("comida");
    expect(copy({ ...fresh, description: "pão quente 2" }, last)).toBeUndefined();
    expect(copy(fresh, { ...last, account_id: "outra" })).toBeUndefined();
  });

  it("usa a mais recente entre as anteriores que têm grupo", () => {
    const corrected = { ...last, id: "corrigida", date: "2026-05-05", category_id: "lazer" };
    const empty = { ...last, id: "vazia", date: "2026-05-08", category_id: null };
    const later = { ...last, id: "posterior", date: "2026-05-11", category_id: "saude" };
    expect(copy(fresh, corrected, last, empty, later)?.category_id).toBe("lazer");
    expect(copy(fresh, later)).toBeUndefined();
  });

  it("no mesmo dia, a anterior é a que entrou antes", () => {
    const sameDay = { ...last, id: "mesmo dia", date: "2026-05-10T00:00:00", created_at: "2026-05-10T11:00:00Z" };
    expect(copy(fresh, sameDay)?.category_id).toBe("comida");
    expect(copy(fresh, { ...sameDay, created_at: "2026-05-10T13:00:00Z" })).toBeUndefined();
  });

  it("não mexe no que já está preenchido", () => {
    expect(copy({ ...fresh, category_id: "lazer" }, last)).toBeUndefined();
    expect(copy({ ...fresh, autonomy: "high" }, last)).not.toHaveProperty("autonomy");
    expect(copy({ ...fresh, entity_id: "padaria" }, last)).not.toHaveProperty("entity_id");
    // Another entity: not a case like the last one.
    expect(copy({ ...fresh, entity_id: "mercado" }, last)).toBeUndefined();
  });

  it("não copia uma entidade inativa", () => {
    const patch = copy(fresh, { ...last, entity_id: "antiga" });
    expect(patch).not.toHaveProperty("entity_id");
    expect(patch?.category_id).toBe("comida");
  });

  it("deixa estornos e IOF de fora", () => {
    const refund = { ...last, description: "estorno de compra" };
    expect(copy({ ...fresh, description: "estorno de compra" }, refund)).toBeUndefined();
  });
});
