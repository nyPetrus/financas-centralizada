"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isCheckType } from "@/lib/check-types";
import { isAutonomy } from "@/lib/classification";
import { comparisonKey, normalizeText } from "@/lib/text-match";
import { deleteIfUnused, type DeleteResult } from "@/lib/supabase/delete-if-unused";
import { fetchEntities } from "@/lib/supabase/fetch-entities";
import { createClient } from "@/lib/supabase/server";
import { namesToInherit, type EntityDefaults } from "@/lib/merge-entities";
import type { Entity, EntityPattern } from "@/lib/supabase/types";

// Errors are returned as values rather than thrown: Next.js hides thrown
// server-action messages in production.
export type EntityActionResult = { error: string | null };

export type EntityInput = Pick<Entity, "name" | "category_id" | "class_id" | "autonomy" | "patterns"> & {
  // Editing only: inherited names that stop recognizing the entity.
  removedNames?: string[];
};

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");
  return { supabase, userId: user.id };
}

function revalidateEntityPages() {
  revalidatePath("/entities");
  revalidatePath("/search");
  revalidatePath("/");
}

function friendlyError(error: { message: string; code?: string }) {
  if (error.code === "23505") return "Já existe uma entidade com esse nome ou com um desses textos.";
  return error.message;
}

function parseDefaults(input: EntityDefaults): EntityDefaults {
  return {
    category_id: input.category_id || null,
    class_id: (input.category_id && input.class_id) || null,
    autonomy: isAutonomy(input.autonomy) ? input.autonomy : null,
  };
}

// The name and texts are stored the way descriptions are: trimmed and
// lowercase. A text repeated in the form keeps its last operator.
function parseInput(input: EntityInput) {
  const patterns = new Map<string, EntityPattern>();
  for (const pattern of input.patterns) {
    const text = normalizeText(pattern.text);
    if (text && isCheckType(pattern.check_type)) patterns.set(text, { text, check_type: pattern.check_type });
  }
  return {
    fields: { name: normalizeText(input.name), ...parseDefaults(input) },
    patterns: [...patterns.values()],
  };
}

// A text recognizes one entity only. Checked before anything is saved, so the
// user learns which entity has it.
async function findTextConflict(supabase: SupabaseClient, userId: string, patterns: EntityPattern[], entityId?: string) {
  if (patterns.length === 0) return null;
  let query = supabase
    .from("entity_patterns")
    .select("text, entities(name)")
    .eq("user_id", userId)
    .in(
      "text",
      patterns.map((pattern) => pattern.text),
    )
    .limit(1);
  if (entityId) query = query.neq("entity_id", entityId);
  const { data, error } = await query;
  if (error) return error.message;
  if (data.length === 0) return null;
  const owner = (data[0].entities as unknown as { name: string } | null)?.name ?? "outra entidade";
  return `O texto "${data[0].text}" já é de "${owner}".`;
}

// Names that differ only by accents are the same entity. `ownIds` are the
// entities being saved, which can't conflict with themselves.
function findNameConflict(entities: Entity[], name: string, ownIds: string[] = []) {
  const key = comparisonKey(name);
  const others = entities.filter((entity) => !ownIds.includes(entity.id));
  const owner = others.find((entity) => comparisonKey(entity.name) === key);
  if (owner) return `Já existe a entidade "${owner.name}".`;
  const heir = others.find((entity) => entity.inherited_names.includes(key));
  return heir ? `O nome "${name}" foi juntado à entidade "${heir.name}".` : null;
}

function savePatterns(supabase: SupabaseClient, userId: string, entityId: string, patterns: EntityPattern[]) {
  return supabase
    .from("entity_patterns")
    .upsert(
      patterns.map((pattern) => ({ user_id: userId, entity_id: entityId, ...pattern })),
      { onConflict: "user_id,text" },
    );
}

export async function addEntity(input: EntityInput): Promise<EntityActionResult> {
  const { supabase, userId } = await requireUser();
  const { fields, patterns } = parseInput(input);
  if (!fields.name) return { error: "Informe um nome." };

  const conflict =
    findNameConflict(await fetchEntities(supabase), fields.name) ?? (await findTextConflict(supabase, userId, patterns));
  if (conflict) return { error: conflict };

  const { data, error } = await supabase
    .from("entities")
    .insert({ user_id: userId, ...fields })
    .select("id")
    .single();
  if (error) return { error: friendlyError(error) };

  if (patterns.length > 0) {
    const { error: patternsError } = await savePatterns(supabase, userId, data.id, patterns);
    if (patternsError) {
      // Don't leave behind an entity that recognizes nothing.
      await supabase.from("entities").delete().eq("id", data.id).eq("user_id", userId);
      return { error: friendlyError(patternsError) };
    }
  }

  revalidateEntityPages();
  return { error: null };
}

// Changing the default classification affects only transactions classified
// from now on, never the ones already classified.
export async function updateEntity(id: string, input: EntityInput): Promise<EntityActionResult> {
  const { supabase, userId } = await requireUser();
  const { fields, patterns } = parseInput(input);
  if (!fields.name) return { error: "Informe um nome." };

  const conflict =
    findNameConflict(await fetchEntities(supabase), fields.name, [id]) ?? (await findTextConflict(supabase, userId, patterns, id));
  if (conflict) return { error: conflict };

  const { error } = await supabase
    .from("entities")
    // Edited by the user, so no longer an automatic one to check.
    .update({ ...fields, is_generated: false })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) return { error: friendlyError(error) };

  const { data: current, error: currentError } = await supabase
    .from("entity_patterns")
    .select("text")
    .eq("entity_id", id)
    .eq("user_id", userId);
  if (currentError) return { error: currentError.message };

  if (patterns.length > 0) {
    const { error: patternsError } = await savePatterns(supabase, userId, id, patterns);
    if (patternsError) return { error: friendlyError(patternsError) };
  }

  const kept = new Set(patterns.map((pattern) => pattern.text));
  const removed = current.map((row) => row.text as string).filter((text) => !kept.has(text));
  if (removed.length > 0) {
    const { error: removeError } = await supabase
      .from("entity_patterns")
      .delete()
      .eq("entity_id", id)
      .eq("user_id", userId)
      .in("text", removed);
    if (removeError) return { error: removeError.message };
  }

  if (input.removedNames?.length) {
    const { error: namesError } = await supabase
      .from("entity_names")
      .delete()
      .eq("entity_id", id)
      .eq("user_id", userId)
      .in("name", input.removedNames);
    if (namesError) return { error: namesError.message };
  }

  revalidateEntityPages();
  return { error: null };
}

/**
 * Merges the entities into one, which keeps the transactions, texts and names
 * of all of them. The database function does it all or nothing.
 */
export async function mergeEntities(
  ids: string[],
  input: { name: string } & EntityDefaults,
): Promise<EntityActionResult> {
  const { supabase } = await requireUser();
  const name = normalizeText(input.name);
  if (!name) return { error: "Informe um nome." };
  if (new Set(ids).size < 2) return { error: "Escolha pelo menos duas entidades." };

  const entities = await fetchEntities(supabase);
  const conflict = findNameConflict(entities, name, ids);
  if (conflict) return { error: conflict };

  const defaults = parseDefaults(input);
  const { error } = await supabase.rpc("merge_entities", {
    p_ids: ids,
    p_name: name,
    p_names: namesToInherit(entities.filter((entity) => ids.includes(entity.id))),
    p_category_id: defaults.category_id,
    p_class_id: defaults.class_id,
    p_autonomy: defaults.autonomy,
  });
  if (error) {
    // Raised by the function when one of them no longer exists.
    if (error.code === "P0002") return { error: "Uma das entidades não existe mais. Recarregue a página." };
    return { error: friendlyError(error) };
  }

  revalidateEntityPages();
  return { error: null };
}

export async function deleteEntities(ids: string[]): Promise<DeleteResult> {
  const { supabase, userId } = await requireUser();
  if (ids.length === 0) return { error: null, inUseIds: [] };

  const result = await deleteIfUnused(supabase, "entities", userId, ids);

  revalidateEntityPages();
  return result;
}

// Inactive entities stay on their transactions but aren't recognized in new
// ones or offered in pickers.
export async function setEntitiesActive(ids: string[], isActive: boolean) {
  const { supabase, userId } = await requireUser();
  if (ids.length === 0) return;

  const { error } = await supabase
    .from("entities")
    .update({ is_active: isActive })
    .in("id", ids)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  revalidateEntityPages();
}
