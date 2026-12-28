import type { SupabaseClient } from "@supabase/supabase-js";
import { startClaudeTask } from "@/lib/claude-task";
import { hasFailed, transactionsForClaude, type UncategorizedTransaction } from "@/lib/classification-runs";
import { fetchAllPages } from "./fetch-pages";
import type { ClassificationRun, RuleFile, RuleFileKind } from "./types";

export async function fetchRuleFiles(supabase: SupabaseClient): Promise<Partial<Record<RuleFileKind, RuleFile>>> {
  const { data, error } = await supabase.from("rule_files").select("*");
  if (error) throw new Error(error.message);
  return Object.fromEntries((data as RuleFile[]).map((file) => [file.kind, file]));
}

export type LatestRuns = {
  new: ClassificationRun | null;
  bypass: ClassificationRun | null;
  /** The last bypass applied and not undone, the only one that can be undone. */
  applied: ClassificationRun | null;
};

export async function fetchLatestRuns(supabase: SupabaseClient): Promise<LatestRuns> {
  const runs = () => supabase.from("classification_runs").select("*");
  const [latestNew, latestBypass, applied] = await Promise.all([
    runs().eq("kind", "new").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    runs().eq("kind", "bypass").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    runs().eq("status", "applied").order("applied_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  for (const { error } of [latestNew, latestBypass, applied]) if (error) throw new Error(error.message);
  return { new: latestNew.data, bypass: latestBypass.data, applied: applied.data };
}

/** Records the request and starts Claude. Returns why it couldn't, or null. */
export async function startRun(
  supabase: SupabaseClient,
  userId: string,
  run: Pick<ClassificationRun, "kind" | "rules"> & { transaction_ids?: string[] },
): Promise<string | null> {
  const { data, error } = await supabase
    .from("classification_runs")
    .insert({ ...run, user_id: userId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const problem = await startClaudeTask();
  if (problem) {
    const { error: updateError } = await supabase
      .from("classification_runs")
      .update({ status: "failed", error: problem })
      .eq("id", data.id)
      .eq("status", "pending");
    if (updateError) throw new Error(updateError.message);
  }
  return problem;
}

// Ids travel in the request's URL, which has a length limit.
const ID_CHUNK_SIZE = 200;

/**
 * The third step of the classification: asks Claude about the transactions
 * without a category that arrived since the last request, and about those of
 * the requests that failed. Does nothing when there are none, or when the rule
 * file is empty. Returns why Claude couldn't be started, or null.
 */
export async function requestNewRun(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { rules: file } = await fetchRuleFiles(supabase);
  if (!file?.content.trim()) return null;

  const newRuns = () => supabase.from("classification_runs").select("*").eq("user_id", userId).eq("kind", "new");
  const [last, unfinished] = await Promise.all([
    newRuns().order("created_at", { ascending: false }).limit(1).maybeSingle(),
    newRuns().in("status", ["pending", "failed"]).order("created_at", { ascending: false }).limit(50),
  ]);
  if (last.error) throw new Error(last.error.message);
  if (unfinished.error) throw new Error(unfinished.error.message);
  const now = new Date();
  const failed = (unfinished.data as ClassificationRun[]).filter((run) => hasFailed(run, now));

  const uncategorized = () =>
    supabase.from("transactions").select("id, description").eq("user_id", userId).is("category_id", null);
  // Those from before the file existed were left for the user.
  const since: string = last.data?.created_at ?? file.created_at;
  const pending = await fetchAllPages<UncategorizedTransaction>((from, to) =>
    uncategorized().gt("created_at", since).order("id").range(from, to),
  );
  const failedIds = [...new Set(failed.flatMap((run) => run.transaction_ids))];
  for (let i = 0; i < failedIds.length; i += ID_CHUNK_SIZE) {
    const { data, error } = await uncategorized().in("id", failedIds.slice(i, i + ID_CHUNK_SIZE));
    if (error) throw new Error(error.message);
    pending.push(...data);
  }

  const transaction_ids = transactionsForClaude(pending);
  const problem =
    transaction_ids.length > 0
      ? await startRun(supabase, userId, { kind: "new", rules: file.content, transaction_ids })
      : null;
  // The new request took their place.
  await discardRuns(supabase, userId, failed);
  return problem;
}

export async function discardRuns(supabase: SupabaseClient, userId: string, runs: Pick<ClassificationRun, "id">[]) {
  if (runs.length === 0) return;
  const { error } = await supabase
    .from("classification_runs")
    .update({ status: "discarded" })
    .in("id", runs.map((run) => run.id))
    .eq("user_id", userId)
    .in("status", ["pending", "ready", "failed"]);
  if (error) throw new Error(error.message);
}
