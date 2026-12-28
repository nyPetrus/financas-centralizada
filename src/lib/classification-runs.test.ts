import { describe, expect, it } from "vitest";
import { compareChanges, runState, transactionsForClaude } from "./classification-runs";

const now = new Date("2026-05-10T12:00:00Z");

describe("runState", () => {
  it("waits up to 30 minutes for an answer", () => {
    expect(runState({ status: "pending", created_at: "2026-05-10T11:31:00Z" }, now)).toBe("waiting");
    expect(runState({ status: "pending", created_at: "2026-05-10T11:30:00Z" }, now)).toBe("failed");
  });

  it("only asks for attention when there is something to do", () => {
    const created_at = "2026-05-01T00:00:00Z";
    expect(runState({ status: "failed", created_at }, now)).toBe("failed");
    expect(runState({ status: "ready", created_at }, now)).toBe("ready");
    for (const status of ["done", "applied", "discarded", "undone"] as const) {
      expect(runState({ status, created_at }, now)).toBeNull();
    }
  });
});

describe("transactionsForClaude", () => {
  it("leaves out refunds and taxes, and repeats none", () => {
    expect(
      transactionsForClaude([
        { id: "a", description: "loja" },
        { id: "b", description: "estorno" },
        { id: "a", description: "loja" },
      ]),
    ).toEqual(["a"]);
  });
});

describe("compareChanges", () => {
  it("puts what was filled in by hand first, then the newest", () => {
    const rows = [
      { origin: "app", date: "2026-05-03" },
      { origin: "unknown", date: "2026-05-01" },
      { origin: "hand", date: "2026-01-01" },
      { origin: "unknown", date: "2026-05-02" },
    ] as const;
    expect([...rows].sort(compareChanges).map(({ origin, date }) => `${origin} ${date}`)).toEqual([
      "hand 2026-01-01",
      "unknown 2026-05-02",
      "unknown 2026-05-01",
      "app 2026-05-03",
    ]);
  });
});
