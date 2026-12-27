import type { SupabaseClient } from "@supabase/supabase-js";
import { classifyTransactions, type ClassificationPatch } from "@/lib/classify-transactions";
import { groupByName, planGeneratedEntities } from "@/lib/entity-rules";
import {
  classifyFollowUps,
  isFollowUp,
  originalSearchRange,
  type AccountTransaction,
  type FollowUpResult,
} from "@/lib/match-original";
import { fetchEntities } from "./fetch-entities";
import type { Entity, EntityRule, MappedDescription } from "./types";

// Postgres' unique_violation.
const UNIQUE_VIOLATION = "23505";
const PAGE_SIZE = 1000;
const COLUMNS = "id, account_id, date, description, amount, entity_id, category_id, class_id, autonomy";
// Ids travel in the request's URL, which has a length limit.
const UPDATE_CHUNK_SIZE = 200;

// Pages through a query in batches of 1000 (see PITFALLS.md). `page` must
// return a fresh, ordered query each time.
async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await page(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

// The pending refunds and taxes, classified like the transaction they belong
// to. `patches` is what this run fills in, so an original classified just now
// counts.
async function classifyPendingFollowUps(
  supabase: SupabaseClient,
  userId: string,
  pending: AccountTransaction[],
  patches: Map<string, ClassificationPatch>,
): Promise<Map<string, FollowUpResult>> {
  const followUps = pending.filter((transaction) => isFollowUp(transaction.description));
  const range = originalSearchRange(followUps);
  if (!range) return new Map();

  const { data: cards, error } = await supabase
    .from("accounts")
    .select("id")
    .eq("user_id", userId)
    .eq("type", "credit_card");
  if (error) throw new Error(error.message);

  const nearby = await fetchAllPages<AccountTransaction>((from, to) =>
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
  return classifyFollowUps(
    followUps,
    nearby.map((transaction) => ({ ...transaction, ...patches.get(transaction.id) })),
    new Set((cards ?? []).map((card) => card.id as string)),
  );
}

export function fetchEntityRules(supabase: SupabaseClient, userId: string): Promise<EntityRule[]> {
  return fetchAllPages<EntityRule>((from, to) =>
    supabase.from("entity_rules").select("*").eq("user_id", userId).order("text").order("id").range(from, to),
  );
}

// Transactions missing an entity or a category.
export function fetchPendingTransactions(supabase: SupabaseClient, userId: string): Promise<AccountTransaction[]> {
  return fetchAllPages<AccountTransaction>((from, to) =>
    supabase
      .from("transactions")
      .select(COLUMNS)
      .eq("user_id", userId)
      .or("entity_id.is.null,category_id.is.null")
      .order("id")
      .range(from, to),
  );
}

// Saves the entities the rules create. False when one of them already exists,
// which happens when two runs overlap.
async function saveGeneratedEntities(supabase: SupabaseClient, entities: Entity[]): Promise<boolean> {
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
 * Fills in the entity, category and class of every transaction missing an
 * entity or a category, following `classifyTransactions` and, for refunds and
 * taxes, `classifyFollowUps`. Creates the entities that the entity rules find.
 * Returns how many transactions changed.
 */
export async function classifyPendingTransactions(supabase: SupabaseClient, userId: string): Promise<number> {
  const [rules, entityRules, pending] = await Promise.all([
    fetchAllPages<MappedDescription>((from, to) =>
      supabase.from("mapped_descriptions").select("*").eq("user_id", userId).order("description").range(from, to),
    ),
    fetchEntityRules(supabase, userId),
    fetchPendingTransactions(supabase, userId),
  ]);

  let entities = await fetchEntities(supabase);
  let generated = planGeneratedEntities(groupByName(pending, entities, entityRules), userId);
  if (!(await saveGeneratedEntities(supabase, generated.created))) {
    // Another run created some of them first: read again and use those.
    entities = await fetchEntities(supabase);
    generated = planGeneratedEntities(groupByName(pending, entities, entityRules), userId);
    if (!(await saveGeneratedEntities(supabase, generated.created))) {
      throw new Error("Outra classificação está em andamento. Tente de novo.");
    }
  }

  const patches = classifyTransactions(pending, entities, rules, generated.entityByTransaction);
  // The original's classification wins over what the follow-up's own text gives.
  for (const [id, { patch, waitsForCategory }] of await classifyPendingFollowUps(supabase, userId, pending, patches)) {
    const fromText = patches.get(id);
    const merged =
      patch.category_id || waitsForCategory
        ? { ...(fromText?.entity_id && { entity_id: fromText.entity_id }), ...patch }
        : { ...fromText, ...patch };
    if (Object.keys(merged).length > 0) patches.set(id, merged);
    else patches.delete(id);
  }

  // One update per distinct patch rather than one per transaction.
  const groups = new Map<string, { patch: ClassificationPatch; ids: string[] }>();
  for (const [id, patch] of patches) {
    const key = JSON.stringify([patch.entity_id, patch.category_id, patch.class_id, patch.autonomy]);
    const group = groups.get(key) ?? { patch, ids: [] };
    group.ids.push(id);
    groups.set(key, group);
  }

  let updatedCount = 0;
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
      if (patch.autonomy) query = query.is("autonomy", null);

      const { count, error } = await query;
      if (error) throw new Error(error.message);
      updatedCount += count ?? 0;
    }
  }

  return updatedCount;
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
