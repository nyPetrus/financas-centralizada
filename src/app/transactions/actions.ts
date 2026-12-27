"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isAutonomy } from "@/lib/classification";
import { entityDefaults } from "@/lib/rules";
import { fetchRules } from "@/lib/supabase/fetch-rules";
import type { Autonomy, Transaction } from "@/lib/supabase/types";

function combineDateAndTime(dateInput: string, timeInput: string) {
  return `${dateInput}T${timeInput || "00:00"}:00`;
}

// "default" (or anything else) clears the override so the class default applies.
function parseAutonomy(formData: FormData) {
  const value = formData.get("autonomy");
  return isAutonomy(value) ? value : null;
}

export async function addTransaction(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  const account_id = formData.get("account_id") as string;
  const entity_id = (formData.get("entity_id") as string) || null;
  const category_id = (formData.get("category_id") as string) || null;
  const class_id = (formData.get("class_id") as string) || null;
  const dateInput = formData.get("date") as string;
  const timeInput = formData.get("time") as string;
  const description = (formData.get("description") as string).trim().toLowerCase();
  const amount = Number(formData.get("amount"));

  if (!account_id || !dateInput || !description || !Number.isFinite(amount)) return;

  const date = combineDateAndTime(dateInput, timeInput);

  const { error } = await supabase.from("transactions").insert({
    user_id: user.id,
    account_id,
    entity_id,
    category_id,
    class_id,
    autonomy: parseAutonomy(formData),
    date,
    description,
    amount,
    source: "manual",
  });

  if (error) throw new Error(error.message);

  revalidatePath("/search");
}

export async function updateTransaction(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  const id = formData.get("id") as string;
  const account_id = formData.get("account_id") as string;
  const category_id = (formData.get("category_id") as string) || null;
  const class_id = (formData.get("class_id") as string) || null;
  const dateInput = formData.get("date") as string;
  const timeInput = formData.get("time") as string;
  const description = (formData.get("description") as string).trim().toLowerCase();
  const amount = Number(formData.get("amount"));

  if (!dateInput || !description || !Number.isFinite(amount)) return;

  const date = combineDateAndTime(dateInput, timeInput);

  const { error } = await supabase
    .from("transactions")
    .update({
      account_id,
      category_id,
      class_id,
      date,
      description,
      amount,
      ...(formData.has("entity_id") && { entity_id: (formData.get("entity_id") as string) || null }),
      ...(formData.has("autonomy") && { autonomy: parseAutonomy(formData) }),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/search");
}

// Batch-edits entity/category/class/autonomy across many transactions at once — the
// Search page's selection toolbar ("Edit" button). Each field is applied
// only when the caller includes its key at all: an omitted key leaves every
// selected transaction's existing value alone, while an included key
// (even `null`, for "clear category"/"clear class"/"clear autonomy
// override") overwrites it on every one of them. This mirrors
// updateTransaction's own `formData.has("autonomy")` presence check for the
// same "did the user actually touch this field" distinction, just across
// several fields and many rows instead of one.
//
// Choosing an entity also gives what its "if the entity is" rule fills in to
// the selected transactions with no category, unless the same edit sets one of those.
export type BulkClassificationUpdate = {
  entity_id?: string | null;
  category_id?: string | null;
  class_id?: string | null;
  autonomy?: Autonomy | null;
};

async function fillEntityDefaults(supabase: SupabaseClient, userId: string, ids: string[], entityId: string) {
  const defaults = entityDefaults(await fetchRules(supabase)).get(entityId);
  if (!defaults?.category_id) return;

  const { category_id, class_id, autonomy } = defaults;
  const uncategorized = (patch: Partial<Transaction>) =>
    supabase.from("transactions").update(patch).in("id", ids).eq("user_id", userId).is("category_id", null);

  // Those with an autonomy of their own keep it: the first update skips them
  // and the second gives them only the category and class.
  if (autonomy) {
    const { error } = await uncategorized({ category_id, class_id, autonomy }).is("autonomy", null);
    if (error) throw new Error(error.message);
  }
  const { error } = await uncategorized({ category_id, class_id });
  if (error) throw new Error(error.message);
}

export async function bulkUpdateClassification(ids: string[], updates: BulkClassificationUpdate) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  if (ids.length === 0) return;

  const patch: Partial<Record<"entity_id" | "category_id" | "class_id" | "autonomy", string | null>> = {};
  if ("entity_id" in updates) patch.entity_id = updates.entity_id ?? null;
  if ("category_id" in updates) patch.category_id = updates.category_id ?? null;
  if ("class_id" in updates) patch.class_id = updates.class_id ?? null;
  if ("autonomy" in updates) patch.autonomy = updates.autonomy ?? null;

  if (Object.keys(patch).length === 0) return;

  const { error } = await supabase.from("transactions").update(patch).in("id", ids).eq("user_id", user.id);

  if (error) throw new Error(error.message);

  if (updates.entity_id && !("category_id" in updates) && !("class_id" in updates)) {
    await fillEntityDefaults(supabase, user.id, ids, updates.entity_id);
  }

  revalidatePath("/search");
  revalidatePath("/budget");
  revalidatePath("/");
}

// Transactions have no delete path at all any more, for safety — only
// deactivate/reactivate via the existing is_hidden column. Presented in the
// UI as "Deactivate"/"Activate", same vocabulary as categories/classes/
// accounts, even though the underlying column is named is_hidden rather
// than is_active.
export async function setTransactionsActive(ids: string[], isActive: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  if (ids.length === 0) return;

  const { error } = await supabase
    .from("transactions")
    .update({ is_hidden: !isActive })
    .in("id", ids)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/search");
  revalidatePath("/budget");
  revalidatePath("/");
}
