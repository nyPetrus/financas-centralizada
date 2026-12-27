"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { classifyPendingTransactions } from "@/lib/supabase/classify-pending";
import { isCheckType } from "@/lib/check-types";

// mapped_descriptions' primary key is (user_id, description) — a duplicate
// description hits Postgres' unique_violation (23505) rather than any
// application-level check, so translate that into a message worth showing
// instead of the raw constraint error.
function throwFriendlyError(message: string, code?: string): never {
  if (code === "23505") throw new Error("Já existe uma regra para essa descrição.");
  throw new Error(message);
}

export async function addMappedDescription(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  const description = (formData.get("description") as string).trim();
  const categoryId = formData.get("category_id") as string;
  const classId = (formData.get("class_id") as string) || null;
  const checkTypeInput = formData.get("check_type") as string | null;
  const checkType = isCheckType(checkTypeInput) ? checkTypeInput : "equal_to";

  if (!description || !categoryId) return;

  const { error } = await supabase.from("mapped_descriptions").insert({
    user_id: user.id,
    description,
    category_id: categoryId,
    class_id: classId,
    check_type: checkType,
  });

  if (error) throwFriendlyError(error.message, error.code);

  revalidatePath("/descriptions");
}

export async function updateMappedDescription(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  const originalDescription = formData.get("original_description") as string;
  const description = (formData.get("description") as string).trim();
  const categoryId = formData.get("category_id") as string;
  const classId = (formData.get("class_id") as string) || null;
  const checkTypeInput = formData.get("check_type") as string | null;
  const checkType = isCheckType(checkTypeInput) ? checkTypeInput : "equal_to";

  if (!description || !categoryId) return;

  const { error } = await supabase
    .from("mapped_descriptions")
    .update({ description, category_id: categoryId, class_id: classId, check_type: checkType })
    .eq("user_id", user.id)
    .eq("description", originalDescription);

  if (error) throwFriendlyError(error.message, error.code);

  revalidatePath("/descriptions");
}

export async function deleteMappedDescriptions(descriptions: string[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  if (descriptions.length === 0) return;

  const { error } = await supabase
    .from("mapped_descriptions")
    .delete()
    .eq("user_id", user.id)
    .in("description", descriptions);

  if (error) throw new Error(error.message);

  revalidatePath("/descriptions");
}

// "Aplicar regras": classifies every transaction still missing an entity or a
// category (see classifyTransactions), and never changes what is filled in.
export async function syncMappedDescriptions() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");

  const updatedCount = await classifyPendingTransactions(supabase, user.id);

  revalidatePath("/search");
  revalidatePath("/descriptions");
  revalidatePath("/entities");
  revalidatePath("/budget");
  revalidatePath("/");

  return updatedCount;
}
