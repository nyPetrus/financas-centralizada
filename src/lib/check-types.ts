import type { MappedDescription } from "@/lib/supabase/types";

// How a description rule's or an entity's text is compared to a transaction's
// description, best match first (see classifyTransactions).
export const CHECK_TYPES = ["equal_to", "starts_with", "contains"] as const;

export const CHECK_TYPE_LABELS: Record<MappedDescription["check_type"], string> = {
  equal_to: "Igual a",
  starts_with: "Começa com",
  contains: "Contém",
};

export function isCheckType(value: unknown): value is MappedDescription["check_type"] {
  return typeof value === "string" && (CHECK_TYPES as readonly string[]).includes(value);
}
