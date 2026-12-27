import type { SupabaseClient } from "@supabase/supabase-js";
import { classifyTransactions, type ClassificationPatch } from "@/lib/classify-transactions";
import { classifyIof, iofSearchRange, isIofRelated, type CardTransaction } from "@/lib/match-iof";
import { fetchEntities } from "./fetch-entities";
import type { MappedDescription } from "./types";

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

// The pending IOF charges on credit cards, classified like their purchases.
// `patches` is what this run fills in, so a purchase classified just now counts.
async function classifyPendingIof(
  supabase: SupabaseClient,
  userId: string,
  pending: CardTransaction[],
  patches: Map<string, ClassificationPatch>,
): Promise<Map<string, ClassificationPatch>> {
  const candidates = pending.filter((transaction) => isIofRelated(transaction.description));
  if (candidates.length === 0) return new Map();

  const { data: cards, error } = await supabase
    .from("accounts")
    .select("id")
    .eq("user_id", userId)
    .eq("type", "credit_card");
  if (error) throw new Error(error.message);
  const cardIds = (cards ?? []).map((card) => card.id as string);

  const charges = candidates.filter((transaction) => cardIds.includes(transaction.account_id));
  const range = iofSearchRange(charges);
  if (!range) return new Map();

  const nearby = await fetchAllPages<CardTransaction>((from, to) =>
    supabase
      .from("transactions")
      .select(COLUMNS)
      .eq("user_id", userId)
      .in("account_id", cardIds)
      .gte("date", range.from)
      .lt("date", range.before)
      .order("id")
      .range(from, to),
  );
  return classifyIof(
    charges,
    nearby.map((transaction) => ({ ...transaction, ...patches.get(transaction.id) })),
  );
}

/**
 * Fills in the entity, category and class of every transaction missing an
 * entity or a category, following `classifyTransactions` and, for IOF charges,
 * `classifyIof`. Returns how many transactions changed.
 */
export async function classifyPendingTransactions(supabase: SupabaseClient, userId: string): Promise<number> {
  const [entities, rules, pending] = await Promise.all([
    fetchEntities(supabase),
    fetchAllPages<MappedDescription>((from, to) =>
      supabase.from("mapped_descriptions").select("*").eq("user_id", userId).order("description").range(from, to),
    ),
    fetchAllPages<CardTransaction>((from, to) =>
      supabase
        .from("transactions")
        .select(COLUMNS)
        .eq("user_id", userId)
        .or("entity_id.is.null,category_id.is.null")
        .order("id")
        .range(from, to),
    ),
  ]);

  const patches = classifyTransactions(pending, entities, rules);
  // The purchase's classification wins over what the charge's own text gives.
  for (const [id, patch] of await classifyPendingIof(supabase, userId, pending, patches)) {
    const fromText = patches.get(id);
    patches.set(id, patch.category_id ? { entity_id: fromText?.entity_id, ...patch } : { ...fromText, ...patch });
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
