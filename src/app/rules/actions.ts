"use server";

import { revalidatePath } from "next/cache";
import { describeConditions } from "@/lib/describe-rule";
import { copySource, fileChange, FROM_ORIGINAL } from "@/lib/filled-by";
import { isoToBRDate } from "@/lib/locale-format";
import { normalizeRule, ruleProblem, type RuleInput } from "@/lib/rule-input";
import { classifyPendingTransactions, isFilledBy, previewClassification } from "@/lib/supabase/classify-pending";
import { fetchClasses } from "@/lib/supabase/fetch-classes";
import { fetchEntities } from "@/lib/supabase/fetch-entities";
import { fetchRules } from "@/lib/supabase/fetch-rules";
import { requireUser } from "@/lib/supabase/require-user";
import type { Entity, Rule } from "@/lib/supabase/types";
import { findNameConflict } from "@/lib/merge-entities";

// Errors are returned as values rather than thrown: Next.js hides thrown
// server-action messages in production.

const UNIQUE_VIOLATION = "23505";
const SAME_CONDITIONS = "Já existe uma regra ativa com essa descrição e essa conta.";
const money = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DRAFT_ID = "draft";
const DRAFT_ENTITY_ID = "draft-entity";

// Rules show on /rules; what they fill in shows everywhere.
function revalidateAll() {
  for (const path of ["/rules", "/search", "/budget", "/"]) revalidatePath(path);
}

/** "Aplicar regras": fills in what is missing, and never changes the rest. */
export async function applyRules(): Promise<number> {
  const { supabase, userId } = await requireUser();
  const filled = await classifyPendingTransactions(supabase, userId);
  revalidateAll();
  return filled;
}

export type SaveRuleResult = {
  error: string | null;
  /** How many transactions it filled in. */
  filled: number;
};

/**
 * Creates a rule, or replaces the one with `id`, and fills in what is missing
 * on the transactions it wins. The others stay for "Aplicar regras".
 */
export async function saveRule(input: RuleInput, id: string | null): Promise<SaveRuleResult> {
  const { supabase, userId } = await requireUser();
  const fail = (error: string): SaveRuleResult => ({ error, filled: 0 });

  const rule = normalizeRule(input);
  const problem = ruleProblem(rule, await fetchClasses(supabase));
  if (problem) return fail(problem);
  const newEntity = rule.entity_action === "set" ? rule.new_entity : null;
  if (newEntity) {
    const conflict = findNameConflict(await fetchEntities(supabase), newEntity);
    if (conflict) return fail(conflict);
  }

  const { texts, account_ids, ...fields } = rule;
  const { data: savedId, error } = await supabase.rpc("save_rule", {
    p_id: id,
    p_rule: { ...fields, set_entity_id: newEntity ? null : fields.set_entity_id },
    p_texts: texts,
    p_account_ids: account_ids,
    // Conditions that rules no longer have.
    p_entity_ids: [],
    p_category_ids: [],
    p_class_ids: [],
    p_new_entity: newEntity,
  });
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return fail(SAME_CONDITIONS);
    if (error.code === "P0002") return fail("Esta regra não existe mais. Recarregue a página.");
    return fail(error.message);
  }

  try {
    return { error: null, filled: await classifyPendingTransactions(supabase, userId, { ruleId: savedId as string }) };
  } catch (err) {
    console.error("Classification failed after saving a rule:", err);
    return fail("A regra foi salva, mas não foi possível classificar. Use “Aplicar regras” para tentar de novo.");
  } finally {
    revalidateAll();
  }
}

export type RulePreview = {
  /** How many transactions it would fill in. */
  filled: number;
  newEntities: number;
};

/** What saving the rule would do. Changes nothing. */
export async function previewRule(input: RuleInput, id: string | null): Promise<RulePreview> {
  const { supabase, userId } = await requireUser();
  const { new_entity, ...fields } = normalizeRule(input);
  const newEntity: Entity | null =
    fields.entity_action === "set" && new_entity
      ? {
          id: DRAFT_ENTITY_ID,
          user_id: userId,
          name: new_entity,
          category_id: null,
          class_id: null,
          autonomy: null,
          is_active: true,
          is_generated: false,
          source_name: null,
          created_at: new Date().toISOString(),
          inherited_names: [],
        }
      : null;

  let created_at = new Date().toISOString();
  if (id) {
    const { data, error } = await supabase.from("rules").select("created_at").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    created_at = data?.created_at ?? created_at;
  }
  const rule: Rule = {
    ...fields,
    set_entity_id: newEntity?.id ?? fields.set_entity_id,
    id: id ?? DRAFT_ID,
    user_id: userId,
    is_active: true,
    created_at,
  };

  const { patches, created } = await previewClassification(supabase, userId, { rule, newEntity });
  const filled = [...patches.values()].filter((patch) => isFilledBy(patch, rule.id));
  const used = new Set(filled.map((patch) => patch.entity_id));
  return {
    filled: filled.length,
    newEntities: created.filter((entity) => used.has(entity.id)).length + (newEntity ? 1 : 0),
  };
}

/** Turns rules on or off. What they filled in stays. */
export async function setRulesActive(ids: string[], isActive: boolean): Promise<{ error: string | null }> {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("rules").update({ is_active: isActive }).in("id", ids).eq("user_id", userId);
  revalidatePath("/rules");
  if (error?.code === UNIQUE_VIOLATION) return { error: `${SAME_CONDITIONS} Desative a outra antes.` };
  return { error: error?.message ?? null };
}

/** The transactions they filled in and the entities they created stay. */
export async function deleteRules(ids: string[]): Promise<{ error: string | null }> {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("rules").delete().in("id", ids).eq("user_id", userId);
  revalidatePath("/rules");
  return { error: error?.message ?? null };
}

export type FilledBy = {
  field: "entity" | "category" | "class" | "autonomy";
  /** Null when the value came from another transaction or the rule is gone. */
  ruleId: string | null;
  text: string;
};

/** Where each field of a transaction came from, for those the app filled in. */
export async function describeFilledBy(transactionId: string): Promise<FilledBy[]> {
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("transactions")
    .select("entity_filled_by, category_filled_by, class_filled_by, autonomy_filled_by")
    .eq("id", transactionId)
    .eq("user_id", userId)
    .single();
  if (error) throw new Error(error.message);
  const sources = (["entity", "category", "class", "autonomy"] as const).flatMap((field) => {
    const source = data[`${field}_filled_by`] as string | null;
    return source ? [{ field, source }] : [];
  });
  if (sources.length === 0) return [];

  // Every copied field comes from the same transaction.
  const copyId = sources.map(({ source }) => copySource(source)).find((id) => id !== null);
  const changeIds = [...new Set(sources.map(({ source }) => fileChange(source)).filter((id) => id !== null))];
  const [copied, rules, accounts, changes] = await Promise.all([
    copyId
      ? supabase.from("transactions").select("date, amount").eq("id", copyId).eq("user_id", userId).maybeSingle()
      : null,
    fetchRules(supabase),
    supabase.from("accounts").select("id, name"),
    supabase.from("classification_changes").select("id, rule_title, classification_runs(kind)").in("id", changeIds),
  ]);
  if (copied?.error) throw new Error(copied.error.message);
  if (accounts.error) throw new Error(accounts.error.message);
  if (changes.error) throw new Error(changes.error.message);
  const changeTexts = new Map(
    // To-one, though the client's types say it's a list.
    (changes.data as unknown as { id: string; rule_title: string; classification_runs: { kind: string } }[]).map(
      ({ id, rule_title, classification_runs: { kind } }) => [
        id,
        `${kind === "bypass" ? "Bypass" : "Regras do Claude"}: “${rule_title}”`,
      ],
    ),
  );
  const names = { accounts: new Map(accounts.data.map(({ id, name }) => [id as string, name as string])) };

  return sources.map(({ field, source }) => {
    if (source === FROM_ORIGINAL) return { field, ruleId: null, text: "Veio da transação original" };
    if (copySource(source)) {
      const text = copied?.data
        ? `Copiado da transação igual de ${isoToBRDate(copied.data.date.slice(0, 10))}, ${money.format(copied.data.amount)}`
        : "Copiado de uma transação que não existe mais";
      return { field, ruleId: null, text };
    }
    const changeId = fileChange(source);
    if (changeId) return { field, ruleId: null, text: changeTexts.get(changeId) ?? "Arquivo de regras" };
    const rule = rules.find((candidate) => candidate.id === source);
    return rule
      ? { field, ruleId: rule.id, text: describeConditions(rule, names) }
      : { field, ruleId: null, text: "Regra excluída" };
  });
}
