import type { SupabaseClient } from "@supabase/supabase-js";
import {
  classifyTransactions,
  type ClassifiableTransaction,
  type ClassificationPatch,
} from "@/lib/classify-transactions";
import { fetchEntities } from "./fetch-entities";
import type { MappedDescription } from "./types";

const PAGE_SIZE = 1000;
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

/**
 * Fills in the entity, category and class of every transaction missing an
 * entity or a category, following `classifyTransactions`. Returns how many
 * transactions changed.
 */
export async function classifyPendingTransactions(supabase: SupabaseClient, userId: string): Promise<number> {
  const [entities, rules, pending] = await Promise.all([
    fetchEntities(supabase),
    fetchAllPages<MappedDescription>((from, to) =>
      supabase.from("mapped_descriptions").select("*").eq("user_id", userId).order("description").range(from, to),
    ),
    fetchAllPages<ClassifiableTransaction>((from, to) =>
      supabase
        .from("transactions")
        .select("id, description, entity_id, category_id, autonomy")
        .eq("user_id", userId)
        .or("entity_id.is.null,category_id.is.null")
        .order("id")
        .range(from, to),
    ),
  ]);

  // One update per distinct patch rather than one per transaction.
  const groups = new Map<string, { patch: ClassificationPatch; ids: string[] }>();
  for (const [id, patch] of classifyTransactions(pending, entities, rules)) {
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
