import { createClient } from "@/lib/supabase/server";
import { fetchClasses } from "@/lib/supabase/fetch-classes";
import { fetchEntities } from "@/lib/supabase/fetch-entities";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category, Entity } from "@/lib/supabase/types";
import { AUTONOMY_LABELS } from "@/lib/classification";
import { EntitiesTable } from "./entities-table";
import { isSortKey, type SortKey } from "./sort";

// Transactions per entity, and how many of those have no category. Paged: see
// PITFALLS.md.
async function countTransactionsByEntity(supabase: SupabaseClient) {
  const pageSize = 1000;
  const total: Record<string, number> = {};
  const uncategorized: Record<string, number> = {};
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("transactions")
      .select("entity_id, category_id")
      .not("entity_id", "is", null)
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message);
    for (const { entity_id, category_id } of data ?? []) {
      total[entity_id] = (total[entity_id] ?? 0) + 1;
      if (!category_id) uncategorized[entity_id] = (uncategorized[entity_id] ?? 0) + 1;
    }
    if (!data || data.length < pageSize) return { total, uncategorized };
  }
}

export default async function EntitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string }>;
}) {
  const { sort: sortParam, dir: dirParam } = await searchParams;
  const sortKey: SortKey = isSortKey(sortParam) ? sortParam : "name";
  const sortDir: "asc" | "desc" = dirParam === "desc" ? "desc" : "asc";

  const supabase = await createClient();
  const [entities, { data: categories, error: catError }, classes, counts] = await Promise.all([
    fetchEntities(supabase),
    supabase.from("categories").select("*").order("name"),
    fetchClasses(supabase),
    countTransactionsByEntity(supabase),
  ]);
  if (catError) throw new Error(catError.message);

  const allCategories = (categories ?? []) as Category[];
  const categoryNames = new Map(allCategories.map((c) => [c.id, c.name]));
  const classNames = new Map(classes.map((c) => [c.id, c.name]));

  function sortText(entity: Entity): string {
    switch (sortKey) {
      case "category":
        return (entity.category_id && categoryNames.get(entity.category_id)) || "";
      case "class":
        return (entity.class_id && classNames.get(entity.class_id)) || "";
      case "autonomy":
        return entity.autonomy ? AUTONOMY_LABELS[entity.autonomy] : "";
      case "patterns":
        return entity.patterns[0]?.text ?? "";
      default:
        return entity.name;
    }
  }

  const sortedEntities = [...entities].sort((a, b) => {
    const cmp =
      sortKey === "transactions"
        ? (counts.total[a.id] ?? 0) - (counts.total[b.id] ?? 0)
        : sortText(a).localeCompare(sortText(b));
    return (sortDir === "asc" ? cmp : -cmp) || a.name.localeCompare(b.name);
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold max-md:text-lg">Entidades</h1>

      <EntitiesTable
        entities={sortedEntities}
        categories={allCategories}
        classes={classes}
        transactionCounts={counts.total}
        uncategorizedCounts={counts.uncategorized}
        sortKey={sortKey}
        sortDir={sortDir}
      />
    </div>
  );
}
