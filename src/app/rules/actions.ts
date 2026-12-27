"use server";

import { revalidatePath } from "next/cache";
import { describeConditions, type RuleNames } from "@/lib/describe-rule";
import { FROM_ORIGINAL } from "@/lib/match-original";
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
const SAME_CONDITIONS = "Já existe uma regra ativa com essas mesmas condições.";
const PREVIEW_ROWS = 50;
const DRAFT_ID = "draft";
const DRAFT_ENTITY_ID = "draft-entity";

// Rules show on /rules; what they fill in shows everywhere.
function revalidateAll() {
  for (const path of ["/rules", "/search", "/budget", "/"]) revalidatePath(path);
}

/** "Aplicar regras": fills in what is missing, and never changes the rest. */
export async function applyRules(): Promise<number> {
  const { supabase, userId } = await requireUser();
  const { total } = await classifyPendingTransactions(supabase, userId);
  revalidateAll();
  return total;
}

export type SaveRuleResult = {
  error: string | null;
  /** The transactions it filled in, when asked to classify. */
  filled: number | null;
};

/** Creates a rule, or replaces the one with `id`. */
export async function saveRule(input: RuleInput, id: string | null, classify: boolean): Promise<SaveRuleResult> {
  const { supabase, userId } = await requireUser();
  const fail = (error: string): SaveRuleResult => ({ error, filled: null });

  const rule = normalizeRule(input);
  const problem = ruleProblem(rule, await fetchClasses(supabase));
  if (problem) return fail(problem);
  const newEntity = rule.entity_action === "set" ? rule.new_entity : null;
  if (newEntity) {
    const conflict = findNameConflict(await fetchEntities(supabase), newEntity);
    if (conflict) return fail(conflict);
  }

  const { texts, account_ids, entity_ids, category_ids, class_ids, ...fields } = rule;
  const { data: savedId, error } = await supabase.rpc("save_rule", {
    p_id: id,
    p_rule: { ...fields, set_entity_id: newEntity ? null : fields.set_entity_id },
    p_texts: texts,
    p_account_ids: account_ids,
    p_entity_ids: entity_ids,
    p_category_ids: category_ids,
    p_class_ids: class_ids,
    p_new_entity: newEntity,
  });
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return fail(SAME_CONDITIONS);
    if (error.code === "P0002") return fail("Esta regra não existe mais. Recarregue a página.");
    return fail(error.message);
  }

  try {
    const filled = classify ? (await classifyPendingTransactions(supabase, userId, savedId as string)).byRule : null;
    return { error: null, filled };
  } catch (err) {
    console.error("Classification failed after saving a rule:", err);
    return fail("A regra foi salva, mas não foi possível classificar. Use “Aplicar regras” para tentar de novo.");
  } finally {
    revalidateAll();
  }
}

export type PreviewRow = {
  id: string;
  description: string;
  date: string;
  amount: number;
  /** The entity it would get from this rule. */
  entity: string | null;
};

export type RulePreview = {
  /** The transactions the rule applies to. */
  found: number;
  /** Those it would fill in. The others are filled in already, or another rule wins. */
  filled: number;
  newEntities: number;
  /** The first ones it would fill in, the latest first. */
  rows: PreviewRow[];
};

/** What saving the rule and applying it would do. Changes nothing. */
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

  const { result, transactions, entities } = await previewClassification(supabase, userId, { rule, newEntity });
  const names = new Map([...entities, ...result.created].map((entity) => [entity.id, entity.name]));
  const createdIds = new Set(result.created.map((entity) => entity.id));
  const usedCreated = new Set<string>();
  const filled = transactions.filter((transaction) => {
    const patch = result.patches.get(transaction.id);
    if (!patch || !isFilledBy(patch, rule.id)) return false;
    if (patch.entity_filled_by === rule.id && patch.entity_id && createdIds.has(patch.entity_id)) {
      usedCreated.add(patch.entity_id);
    }
    return true;
  });

  return {
    found: result.matched.get(rule.id)?.size ?? 0,
    filled: filled.length,
    newEntities: usedCreated.size + (newEntity ? 1 : 0),
    rows: filled
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, PREVIEW_ROWS)
      .map(({ id: transactionId, description, date, amount }) => {
        const patch = result.patches.get(transactionId);
        const entityId = patch?.entity_filled_by === rule.id ? patch.entity_id : null;
        return { id: transactionId, description, date, amount, entity: (entityId && names.get(entityId)) || null };
      }),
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
  /** Null when the value came from the original or the rule is gone. */
  ruleId: string | null;
  text: string;
};

/** Where each field of a transaction came from, for those a rule filled in. */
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

  const rules = sources.some(({ source }) => source !== FROM_ORIGINAL) ? await fetchRules(supabase) : [];
  const names = rules.length > 0 ? await fetchRuleNames(supabase, rules) : null;
  return sources.map(({ field, source }) => {
    if (source === FROM_ORIGINAL) return { field, ruleId: null, text: "Veio da transação original" };
    const rule = rules.find((candidate) => candidate.id === source);
    return rule && names
      ? { field, ruleId: rule.id, text: describeConditions(rule, names) }
      : { field, ruleId: null, text: "Regra excluída" };
  });
}

async function fetchRuleNames(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  rules: Rule[],
): Promise<RuleNames> {
  const [accounts, entities, categories, classes] = await Promise.all([
    supabase.from("accounts").select("id, name"),
    fetchEntities(supabase, rules),
    supabase.from("categories").select("id, name"),
    fetchClasses(supabase),
  ]);
  const toMap = (rows: { id: string; name: string }[] | null) => new Map((rows ?? []).map(({ id, name }) => [id, name]));
  return {
    accounts: toMap(accounts.data),
    entities: toMap(entities),
    categories: toMap(categories.data),
    classes: toMap(classes),
  };
}
