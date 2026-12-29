import { describe, expect, it } from "vitest";
import { dropReversedInstallments } from "./reversed-installments";

const row = (id: string, date: string, description: string, amount: number, type = "DEBIT") => ({
  id,
  date: new Date(`${date}T12:00:00Z`),
  description,
  amount,
  type,
});
const kept = (rows: ReturnType<typeof row>[]) => dropReversedInstallments(rows, (r) => r.amount).map((r) => r.id);

const reversed = [
  row("first", "2026-01-19", "Curso 1/12", 50),
  row("refund", "2026-01-28", "Estorno de compra", -50, "CREDIT"),
  row("fourth", "2026-04-19", "Curso 4/12", 50),
  row("fifth", "2026-05-19", "Curso 5/12", 49.98),
];

describe("dropReversedInstallments", () => {
  it("drops installments that come after the refund, keeping the charge and the refund", () => {
    expect(kept(reversed)).toEqual(["first", "refund"]);
  });

  it("keeps every installment when nothing was refunded", () => {
    expect(kept(reversed.filter((r) => r.id !== "refund"))).toEqual(["first", "fourth", "fifth"]);
  });

  it("keeps installments charged before the refund", () => {
    const rows = [row("a", "2026-01-19", "Curso 1/2", 50), row("b", "2026-01-20", "Curso 2/2", 50), row("r", "2026-01-28", "Estorno", -50, "CREDIT")];
    expect(kept(rows)).toEqual(["a", "b", "r"]);
  });

  it("ignores refunds of another amount or too long after the purchase", () => {
    const otherAmount = reversed.map((r) => (r.id === "refund" ? { ...r, amount: -49 } : r));
    const late = reversed.map((r) => (r.id === "refund" ? { ...r, date: new Date("2026-03-25T12:00:00Z") } : r));
    expect(kept(otherAmount)).toHaveLength(4);
    expect(kept(late)).toHaveLength(4);
  });

  it("doesn't touch another purchase or a purchase in a different number of installments", () => {
    const others = [row("x", "2026-04-19", "Loja 4/12", 50), row("y", "2026-04-19", "Curso 2/3", 50)];
    expect(kept([...reversed, ...others])).toEqual(["first", "refund", "x", "y"]);
  });
});
