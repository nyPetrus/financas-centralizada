"use server";

import { revalidatePath } from "next/cache";
import { isCheckType } from "@/lib/check-types";
import { findIgnoreRule, groupByName, isRuleKind, nameOutcome, type NameOutcome } from "@/lib/entity-rules";
import { fetchEntityRules, fetchPendingTransactions } from "@/lib/supabase/classify-pending";
import { fetchEntities } from "@/lib/supabase/fetch-entities";
import { createClient } from "@/lib/supabase/server";
import type { EntityRule } from "@/lib/supabase/types";
import { comparisonKey, normalizeText } from "@/lib/text-match";

export type EntityRuleInput = Pick<EntityRule, "kind" | "text" | "check_type">;

// Errors are returned as values rather than thrown: Next.js hides thrown
// server-action messages in production.
export type EntityRuleResult = { error: string | null };

export type PreviewRow = {
  name: string;
  count: number;
  outcome: NameOutcome | "ignored";
  /** The existing entity's current name, when it isn't `name`. */
  entityName: string | null;
};

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");
  return { supabase, userId: user.id };
}

function parseInput(input: EntityRuleInput): EntityRuleInput | null {
  const text = normalizeText(input.text);
  if (!text || !isRuleKind(input.kind)) return null;
  const isIgnore = input.kind === "ignore";
  return { kind: input.kind, text, check_type: isIgnore && isCheckType(input.check_type) ? input.check_type : "starts_with" };
}

/** Creates a rule, or edits the one with `id`. Changes no transaction. */
export async function saveEntityRule(input: EntityRuleInput, id?: string): Promise<EntityRuleResult> {
  const { supabase, userId } = await requireUser();
  const fields = parseInput(input);
  if (!fields) return { error: "Informe um texto." };

  const { error } = id
    ? await supabase.from("entity_rules").update(fields).eq("id", id).eq("user_id", userId)
    : await supabase.from("entity_rules").insert({ user_id: userId, ...fields });
  if (error) return { error: error.code === "23505" ? "Já existe uma regra desse tipo com esse texto." : error.message };

  revalidatePath("/entities/rules");
  return { error: null };
}

// The entities a rule created stay.
export async function deleteEntityRules(ids: string[]): Promise<EntityRuleResult> {
  const { supabase, userId } = await requireUser();
  if (ids.length === 0) return { error: null };

  const { error } = await supabase.from("entity_rules").delete().in("id", ids).eq("user_id", userId);
  if (error) return { error: error.message };

  revalidatePath("/entities/rules");
  return { error: null };
}

/**
 * What the rule would do to the transactions without an entity, along with the
 * other rules, if it were saved now. `id` is the rule being edited.
 */
export async function previewEntityRule(input: EntityRuleInput, id?: string): Promise<PreviewRow[]> {
  const { supabase, userId } = await requireUser();
  const fields = parseInput(input);
  if (!fields) return [];

  const [entities, savedRules, pending] = await Promise.all([
    fetchEntities(supabase),
    fetchEntityRules(supabase, userId),
    fetchPendingTransactions(supabase, userId),
  ]);
  const rule: EntityRule = { id: id ?? "", user_id: userId, created_at: "", ...fields };
  const otherRules = savedRules.filter((saved) => saved.id !== rule.id);

  // An "ignore" rule is shown by the names it takes away from the others.
  const isIgnore = rule.kind === "ignore";
  const transactions = isIgnore
    ? pending.filter((transaction) => findIgnoreRule(transaction.description, [rule]))
    : pending;
  const groups = groupByName(transactions, entities, isIgnore ? otherRules : [rule, ...otherRules]);

  return groups
    .filter((group) => isIgnore || group.rules.includes(rule))
    .map((group) => ({
      name: group.name,
      count: group.transactionIds.length,
      outcome: isIgnore ? ("ignored" as const) : nameOutcome(group),
      entityName: group.entity && comparisonKey(group.entity.name) !== group.key ? group.entity.name : null,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
