import type { SupabaseClient } from "@supabase/supabase-js";
import {
  classifyTransactions,
  type ClassifiableTransaction,
  type ClassificationPatch,
  type ClassificationResult,
} from "@/lib/classify-transactions";
import { fetchEntities } from "./fetch-entities";
import { fetchAllPages } from "./fetch-pages";
import { fetchRules } from "./fetch-rules";
import type { Entity, Rule } from "./types";

// Postgres' unique_violation.
const UNIQUE_VIOLATION = "23505";
const COLUMNS = "id, account_id, date, created_at, description, amount, entity_id, category_id, class_id, autonomy";
// Ids travel in the request's URL, which has a length limit.
const UPDATE_CHUNK_SIZE = 200;
// The app's clock and the database's, which stamps created_at, can differ.
const CLOCK_MARGIN_MS = 60_000;

async function fetchCreditCardIds(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("accounts").select("id").eq("user_id", userId).eq("type", "credit_card");
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((card) => card.id as string));
}

// Transactions missing something that a rule can fill in.
function fetchPendingTransactions(supabase: SupabaseClient, userId: string, rules: Rule[]) {
  const missing = ["entity_id.is.null", "category_id.is.null"];
  // Almost every transaction lacks it, so they're only read when a rule fills
  // it in without a category.
  if (rules.some((rule) => rule.is_active && !rule.set_category_id && rule.set_autonomy)) {
    missing.push("autonomy.is.null");
  }
  return fetchAllPages<ClassifiableTransaction>((from, to) =>
    supabase.from("transactions").select(COLUMNS).eq("user_id", userId).or(missing.join(",")).order("id").range(from, to),
  );
}

// Everything in the accounts of the pending transactions: the ones to copy
// from, and the ones that refunds and taxes belong to.
async function fetchHistory(supabase: SupabaseClient, userId: string, pending: ClassifiableTransaction[]) {
  if (pending.length === 0) return [];
  const accountIds = [...new Set(pending.map((transaction) => transaction.account_id))];
  return fetchAllPages<ClassifiableTransaction>((from, to) =>
    supabase
      .from("transactions")
      .select(COLUMNS)
      .eq("user_id", userId)
      .in("account_id", accountIds)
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
 * every transaction, and saves nothing. For the rule dialog's preview, so it
 * must match what `classifyPendingTransactions` does with `ruleId`.
 */
export async function previewClassification(
  supabase: SupabaseClient,
  userId: string,
  draft: { rule: Rule; newEntity: Entity | null },
): Promise<ClassificationResult> {
  const rules = (await fetchRules(supabase)).filter((rule) => rule.id !== draft.rule.id);
  const [saved, transactions, creditCardIds] = await Promise.all([
    fetchEntities(supabase, rules),
    fetchAllPages<ClassifiableTransaction>((from, to) =>
      supabase.from("transactions").select(COLUMNS).eq("user_id", userId).order("id").range(from, to),
    ),
    fetchCreditCardIds(supabase, userId),
  ]);
  const entities = draft.newEntity ? [...saved, draft.newEntity] : saved;
  return classifyTransactions({
    pending: transactions,
    history: transactions,
    canCopy: () => false,
    rules: [...rules, draft.rule],
    entities,
    creditCardIds,
    userId,
  });
}

/** Whether the rule filled in any of the patch's fields. */
export function isFilledBy(patch: ClassificationPatch, ruleId: string) {
  return [patch.entity_filled_by, patch.category_filled_by, patch.class_filled_by, patch.autonomy_filled_by].includes(
    ruleId,
  );
}

/**
 * Fills in what is missing on every transaction, following
 * `classifyTransactions`, and creates the entities that the rules find.
 * Returns how many changed.
 *
 * - `newSince`: only the transactions added since then copy the last one like
 *   them. Older ones may have been left without a category on purpose.
 * - `ruleId`: only what this rule fills in, and nothing is copied.
 */
export async function classifyPendingTransactions(
  supabase: SupabaseClient,
  userId: string,
  { ruleId, newSince }: { ruleId?: string; newSince?: Date } = {},
): Promise<number> {
  const rules = await fetchRules(supabase);
  const [pending, creditCardIds] = await Promise.all([
    fetchPendingTransactions(supabase, userId, rules),
    fetchCreditCardIds(supabase, userId),
  ]);
  const history = await fetchHistory(supabase, userId, pending);

  const classify = async () => {
    const result = classifyTransactions({
      pending,
      history,
      canCopy: ({ created_at }) => !ruleId && (!newSince || Date.parse(created_at) >= newSince.getTime()),
      rules,
      entities: await fetchEntities(supabase, rules),
      creditCardIds,
      userId,
    });
    if (!ruleId) return result;
    const patches = new Map([...result.patches].filter(([, patch]) => isFilledBy(patch, ruleId)));
    const used = new Set([...patches.values()].map((patch) => patch.entity_id));
    return { patches, created: result.created.filter((entity) => used.has(entity.id)) };
  };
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

  let total = 0;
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
      total += count ?? 0;
    }
  }
  return total;
}

/**
 * Same, for the end of a sync or an import: those are already saved, so a
 * failure here is only logged. `startedAt` is when the loading began, which
 * tells the new transactions. "Aplicar regras" can run it again.
 */
export async function classifyAfterLoad(supabase: SupabaseClient, userId: string, startedAt: Date): Promise<void> {
  try {
    const newSince = new Date(startedAt.getTime() - CLOCK_MARGIN_MS);
    await classifyPendingTransactions(supabase, userId, { newSince });
  } catch (err) {
    console.error("Automatic classification failed after loading transactions:", err);
  }
}
