"use server";

import { revalidatePath } from "next/cache";
import { isWaiting } from "@/lib/classification-runs";
import { discardRuns, fetchLatestRuns, fetchRuleFiles, requestNewRun, startRun } from "@/lib/supabase/classification-runs";
import { requireUser } from "@/lib/supabase/require-user";
import type { RuleFileKind } from "@/lib/supabase/types";

// The rule files that Claude applies, and its requests. Errors are returned as
// values: Next.js hides thrown server-action messages in production.

type Result = { error: string | null };

function revalidateAll() {
  for (const path of ["/rules", "/accounts", "/search", "/budget", "/"]) revalidatePath(path);
}

export async function saveRuleFile(kind: RuleFileKind, content: string): Promise<Result> {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("rule_files").upsert({
    user_id: userId,
    kind,
    content: content.replace(/\r\n/g, "\n").trim(),
    updated_at: new Date().toISOString(),
  });
  revalidatePath("/rules");
  return { error: error?.message ?? null };
}

/**
 * The third step, after a sync or an import. The transactions are already
 * saved, so a failure doesn't fail that; the pages show it (RunNotice).
 */
export async function requestNewClassification(): Promise<Result> {
  try {
    const { supabase, userId } = await requireUser();
    return { error: await requestNewRun(supabase, userId) };
  } catch (err) {
    console.error("Could not ask Claude to classify the new transactions:", err);
    return { error: "Não foi possível pedir a classificação ao Claude." };
  } finally {
    revalidatePath("/rules");
    revalidatePath("/accounts");
  }
}

/** Asks Claude for the bypass list. Nothing changes until the user approves it. */
export async function requestBypass(): Promise<Result> {
  const { supabase, userId } = await requireUser();
  const [{ bypass: file }, { bypass: last }] = await Promise.all([fetchRuleFiles(supabase), fetchLatestRuns(supabase)]);
  if (!file?.content.trim()) return { error: "Escreva e salve as regras do bypass antes." };
  if (last && isWaiting(last, new Date())) return { error: "O Claude já está montando uma lista." };
  // A new list replaces the one not approved.
  if (last) await discardRuns(supabase, userId, [last]);
  const error = await startRun(supabase, userId, { kind: "bypass", rules: file.content });
  revalidateAll();
  return { error };
}

/** Puts away a bypass list, or the notice of a request that failed. */
export async function discardRun(id: string): Promise<Result> {
  const { supabase, userId } = await requireUser();
  await discardRuns(supabase, userId, [{ id }]);
  revalidateAll();
  return { error: null };
}

export type ApplyResult = { error: string; applied?: never } | { error: null; applied: number; skipped: number };

/** Applies the changes chosen from a bypass list, and rejects the others. */
export async function applyBypass(runId: string, changeIds: string[]): Promise<ApplyResult> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("apply_classification_changes", { p_run_id: runId, p_ids: changeIds });
  revalidateAll();
  if (error?.code === "P0002") return { error: "Esta lista já foi aplicada ou descartada. Recarregue a página." };
  if (error) return { error: error.message };
  return { error: null, ...(data as { applied: number; skipped: number }) };
}

export type UndoResult = { error: string; undone?: never } | { error: null; undone: number; kept: number };

/** Gives the transactions of the last bypass applied what they had before. */
export async function undoBypass(runId: string): Promise<UndoResult> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("undo_classification_run", { p_run_id: runId });
  revalidateAll();
  if (error?.code === "P0002") return { error: "Só dá para desfazer a última aplicação. Recarregue a página." };
  if (error) return { error: error.message };
  return { error: null, ...(data as { undone: number; kept: number }) };
}
