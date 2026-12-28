"use server";

import { revalidatePath } from "next/cache";
import { isAutonomy } from "@/lib/classification";
import { findNameConflict, namesToInherit } from "@/lib/merge-entities";
import type { EntityDefaults } from "@/lib/rules";
import { fetchEntities } from "@/lib/supabase/fetch-entities";
import { requireUser } from "@/lib/supabase/require-user";
import { normalizeText } from "@/lib/text-match";

// Errors are returned as values rather than thrown: Next.js hides thrown
// server-action messages in production.
export type EntityActionResult = { error: string | null };

const NAME_TAKEN = "Já existe uma entidade com esse nome.";

function revalidateEntityPages() {
  for (const path of ["/rules", "/search", "/"]) revalidatePath(path);
}

const friendlyError = (error: { code: string; message: string }) =>
  error.code === "23505" ? NAME_TAKEN : error.message;

export async function addEntity(name: string): Promise<EntityActionResult> {
  const { supabase, userId } = await requireUser();
  const normalized = normalizeText(name);
  if (!normalized) return { error: "Informe um nome." };
  const conflict = findNameConflict(await fetchEntities(supabase), normalized);
  if (conflict) return { error: conflict };

  const { error } = await supabase.from("entities").insert({ user_id: userId, name: normalized });
  revalidateEntityPages();
  return { error: error && friendlyError(error) };
}

/** Renames an entity and drops the inherited names in `removedNames`. */
export async function updateEntity(id: string, name: string, removedNames: string[]): Promise<EntityActionResult> {
  const { supabase, userId } = await requireUser();
  const normalized = normalizeText(name);
  if (!normalized) return { error: "Informe um nome." };
  const conflict = findNameConflict(await fetchEntities(supabase), normalized, [id]);
  if (conflict) return { error: conflict };

  const { error } = await supabase
    .from("entities")
    // Edited by the user, so no longer an automatic one to check.
    .update({ name: normalized, is_generated: false })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) return { error: friendlyError(error) };

  if (removedNames.length > 0) {
    const { error: namesError } = await supabase
      .from("entity_names")
      .delete()
      .eq("entity_id", id)
      .eq("user_id", userId)
      .in("name", removedNames);
    if (namesError) return { error: namesError.message };
  }
  revalidateEntityPages();
  return { error: null };
}

export type MergeResult = EntityActionResult & {
  /** Rules turned off for having the same conditions as another. */
  deactivated: number;
};

/**
 * Merges the entities into one, which keeps the transactions, rules and names
 * of all of them. The database function does it all or nothing.
 */
export async function mergeEntities(ids: string[], input: { name: string } & EntityDefaults): Promise<MergeResult> {
  const { supabase } = await requireUser();
  const fail = (error: string): MergeResult => ({ error, deactivated: 0 });
  const name = normalizeText(input.name);
  if (!name) return fail("Informe um nome.");
  if (new Set(ids).size < 2) return fail("Escolha pelo menos duas entidades.");

  const entities = await fetchEntities(supabase);
  const conflict = findNameConflict(entities, name, ids);
  if (conflict) return fail(conflict);

  const { data, error } = await supabase.rpc("merge_entities_and_rules", {
    p_ids: ids,
    p_name: name,
    p_names: namesToInherit(entities.filter((entity) => ids.includes(entity.id))),
    p_category_id: input.category_id,
    // A class only makes sense along with its category.
    p_class_id: input.category_id ? input.class_id : null,
    p_autonomy: isAutonomy(input.autonomy) ? input.autonomy : null,
  });
  if (error) {
    // Raised by the function when one of them no longer exists.
    if (error.code === "P0002") return fail("Uma das entidades não existe mais. Recarregue a página.");
    if (error.code === "P0003") {
      return fail(`Já existe uma regra para a descrição igual a “${name}”. Mude o texto dela antes de juntar.`);
    }
    return fail(friendlyError(error));
  }
  revalidateEntityPages();
  return { error: null, deactivated: data as number };
}

export type DeleteEntitiesResult = EntityActionResult & {
  deleted: number;
  /** The names of those that stay because they have transactions. */
  inUse: string[];
  deactivated: number;
};

/** Deletes the entities with no transactions, along with their rules. */
export async function deleteEntities(ids: string[]): Promise<DeleteEntitiesResult> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("delete_entities", { p_ids: ids });
  if (error) return { error: error.message, deleted: 0, inUse: [], deactivated: 0 };
  revalidateEntityPages();
  const result = data as { deleted: number; in_use: string[]; deactivated: number };
  return { error: null, deleted: result.deleted, inUse: result.in_use, deactivated: result.deactivated };
}

// Inactive entities stay on their transactions but aren't filled in on new
// ones or offered in pickers.
export async function setEntitiesActive(ids: string[], isActive: boolean): Promise<EntityActionResult> {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("entities")
    .update({ is_active: isActive })
    .in("id", ids)
    .eq("user_id", userId);
  revalidateEntityPages();
  return { error: error?.message ?? null };
}
