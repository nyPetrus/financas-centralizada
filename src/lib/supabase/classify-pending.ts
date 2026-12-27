import type { SupabaseClient } from "@supabase/supabase-js";
import {
  classifyTransactions,
  pairKey,
  type ClassifiableTransaction,
  type ClassificationPatch,
  type ClassificationResult,
} from "@/lib/classify-transactions";
import { isFollowUp, originalSearchRange } from "@/lib/match-original";
import { fetchEntities } from "./fetch-entities";
import { fetchAllPages } from "./fetch-pages";
import { fetchRules } from "./fetch-rules";
import type { Entity, Rule } from "./types";

// Postgres' unique_violation.
const UNIQUE_VIOLATION = "23505";
const COLUMNS = "id, account_id, date, description, amount, entity_id, category_id, class_id, autonomy";
// Ids travel in the request's URL, which has a length limit.
const UPDATE_CHUNK_SIZE = 200;

async function fetchCreditCardIds(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("accounts").select("id").eq("user_id", userId).eq("type", "credit_card");
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((card) => card.id as string));
}

async function fetchCategoryClasses(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  const rows = await fetchAllPages<{ category_id: string; class_id: string }>((from, to) =>
    supabase
      .from("category_classes")
      .select("category_id, class_id")
      .eq("user_id", userId)
      .order("category_id")
      .order("class_id")
      .range(from, to),
  );
  return new Set(rows.map((row) => pairKey(row.category_id, row.class_id)));
}

// Transactions missing something that a rule can fill in.
function fetchPendingTransactions(supabase: SupabaseClient, userId: string, rules: Rule[]) {
  const missing = ["entity_id.is.null", "category_id.is.null"];
  // Almost every transaction lacks one of these, so they're only read when a
  // rule fills them in without a category.
  const withoutCategory = rules.filter((rule) => rule.is_active && rule.set_category_id === null);
  if (withoutCategory.some((rule) => rule.set_class_id !== null)) missing.push("class_id.is.null");
  if (withoutCategory.some((rule) => rule.set_autonomy !== null)) missing.push("autonomy.is.null");
  return fetchAllPages<ClassifiableTransaction>((from, to) =>
    supabase.from("transactions").select(COLUMNS).eq("user_id", userId).or(missing.join(",")).order("id").range(from, to),
  );
}

// The transactions that the pending refunds and taxes can belong to.
async function fetchNearby(supabase: SupabaseClient, userId: string, pending: ClassifiableTransaction[]) {
  const followUps = pending.filter((transaction) => isFollowUp(transaction.description));
  const range = originalSearchRange(followUps);
  if (!range) return [];
  return fetchAllPages<ClassifiableTransaction>((from, to) =>
    supabase
      .from("transactions")
      .select(COLUMNS)
      .eq("user_id", userId)
      .in("account_id", [...new Set(followUps.map((transaction) => transaction.account_id))])
      .gte("date", range.from)
      .lt("date", range.before)
      .order("id")
      .range(from, to),
  );
}

// Saves the entities the rules create. False when one of them already exists,
// which happens when two runs overlap.
async function saveCreatedEntities(supabase: SupabaseClient, entities: Entity[]): Promise<boolean> {
  if (entities.length === 0) return true;
  const { error } = await supabase.from("entities").insert(
    entities.map(({ id, user_id, name, is_generated, source_name }) => ({
      id,
      user_id,
      name,
      is_generated,
      source_name,
    })),
  );
  if (error?.code === UNIQUE_VIOLATION) return false;
  if (error) throw new Error(error.message);
  return true;
}

/**
 * Runs the rules, with `draft` in place of the saved one with its id, over
 * every transaction, and saves nothing. For the rule dialog's preview.
 */
export async function previewClassification(
  supabase: SupabaseClient,
  userId: string,
  draft: { rule: Rule; newEntity: Entity | null },
): Promise<{ result: ClassificationResult; transactions: ClassifiableTransaction[]; entities: Entity[] }> {
  const rules = (await fetchRules(supabase)).filter((rule) => rule.id !== draft.rule.id);
  const [saved, transactions, creditCardIds, categoryClasses] = await Promise.all([
    fetchEntities(supabase, rules),
    fetchAllPages<ClassifiableTransaction>((from, to) =>
      supabase.from("transactions").select(COLUMNS).eq("user_id", userId).order("id").range(from, to),
    ),
    fetchCreditCardIds(supabase, userId),
    fetchCategoryClasses(supabase, userId),
  ]);
  const entities = draft.newEntity ? [...saved, draft.newEntity] : saved;
  const result = classifyTransactions({
    pending: transactions,
    nearby: transactions,
    rules: [...rules, draft.rule],
    entities,
    creditCardIds,
    categoryClasses,
    userId,
  });
  return { result, transactions, entities };
}

/** Whether the rule filled in any of the patch's fields. */
export function isFilledBy(patch: ClassificationPatch, ruleId: string) {
  return [patch.entity_filled_by, patch.category_filled_by, patch.class_filled_by, patch.autonomy_filled_by].includes(
    ruleId,
  );
}

export type ClassifiedCount = {
  /** The transactions that changed. */
  total: number;
  /** Those that the rule asked about filled in. */
  byRule: number;
};

/**
 * Fills in what is missing on every transaction, following
 * `classifyTransactions`, and creates the entities that the rules find.
 */
export async function classifyPendingTransactions(
  supabase: SupabaseClient,
  userId: string,
  ruleId?: string,
): Promise<ClassifiedCount> {
  const rules = await fetchRules(supabase);
  const [pending, creditCardIds, categoryClasses] = await Promise.all([
    fetchPendingTransactions(supabase, userId, rules),
    fetchCreditCardIds(supabase, userId),
    fetchCategoryClasses(supabase, userId),
  ]);
  const nearby = await fetchNearby(supabase, userId, pending);

  const classify = async () =>
    classifyTransactions({
      pending,
      nearby,
      rules,
      entities: await fetchEntities(supabase, rules),
      creditCardIds,
      categoryClasses,
      userId,
    });
  let result = await classify();
  if (!(await saveCreatedEntities(supabase, result.created))) {
    // Another run created some of them first: read again and use those.
    result = await classify();
    if (!(await saveCreatedEntities(supabase, result.created))) {
      throw new Error("Outra classificação está em andamento. Tente de novo.");
    }
  }

  // One update per distinct patch rather than one per transaction.
  const groups = new Map<string, { patch: ClassificationPatch; ids: string[] }>();
  for (const [id, patch] of result.patches) {
    const key = JSON.stringify(Object.entries(patch).sort(([a], [b]) => (a < b ? -1 : 1)));
    const group = groups.get(key) ?? { patch, ids: [] };
    group.ids.push(id);
    groups.set(key, group);
  }

  const counts: ClassifiedCount = { total: 0, byRule: 0 };
  for (const { patch, ids } of groups.values()) {
    for (let i = 0; i < ids.length; i += UPDATE_CHUNK_SIZE) {
      let query = supabase
        .from("transactions")
        .update(patch, { count: "exact" })
        .in("id", ids.slice(i, i + UPDATE_CHUNK_SIZE))
        .eq("user_id", userId);
      // Checked again here, so a choice made since the read above isn't
      // overwritten. A row skipped for this is picked up by the next run.
      if (patch.entity_id) query = query.is("entity_id", null);
      if (patch.category_id) query = query.is("category_id", null);
      if (patch.class_id) query = query.is("class_id", null);
      if (patch.autonomy) query = query.is("autonomy", null);

      const { count, error } = await query;
      if (error) throw new Error(error.message);
      counts.total += count ?? 0;
      if (ruleId && isFilledBy(patch, ruleId)) counts.byRule += count ?? 0;
    }
  }
  return counts;
}

/**
 * Same, for the end of a sync or an import: those are already saved, so a
 * failure here is only logged. "Aplicar regras" can run it again.
 */
export async function classifyAfterLoad(supabase: SupabaseClient, userId: string): Promise<void> {
  try {
    await classifyPendingTransactions(supabase, userId);
  } catch (err) {
    console.error("Automatic classification failed after loading transactions:", err);
  }
}
