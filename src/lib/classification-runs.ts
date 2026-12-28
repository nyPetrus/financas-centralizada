import { isFollowUp } from "@/lib/match-original";
import type { ClassificationChange, ClassificationRun } from "@/lib/supabase/types";

// What the requests to Claude mean, free of the database so it can be tested.
// See claude-files.md in the transaction-description-rules skill.

const ANSWER_LIMIT_MS = 30 * 60_000;

type RunState = Pick<ClassificationRun, "status" | "created_at">;

/** Claude is still expected to answer. */
export const isWaiting = (run: RunState, now: Date) =>
  run.status === "pending" && now.getTime() - Date.parse(run.created_at) < ANSWER_LIMIT_MS;

/** It couldn't start, or never answered. */
export const hasFailed = (run: RunState, now: Date) =>
  run.status === "failed" || (run.status === "pending" && !isWaiting(run, now));

/** What to tell the user about a request, or null when there's nothing to do about it. */
export function runState(run: RunState, now: Date): "waiting" | "failed" | "ready" | null {
  if (isWaiting(run, now)) return "waiting";
  if (hasFailed(run, now)) return "failed";
  return run.status === "ready" ? "ready" : null;
}

export type UncategorizedTransaction = { id: string; description: string };

/** The ones to ask Claude about. Refunds and taxes wait for their original instead. */
export function transactionsForClaude(uncategorized: UncategorizedTransaction[]): string[] {
  return [...new Set(uncategorized.filter(({ description }) => !isFollowUp(description)).map(({ id }) => id))];
}

const ORIGIN_ORDER: ClassificationChange["origin"][] = ["hand", "unknown", "app"];

/** Changes to what the user filled in by hand first, then the newest. */
export function compareChanges(
  a: Pick<ClassificationChange, "origin"> & { date: string },
  b: Pick<ClassificationChange, "origin"> & { date: string },
) {
  return ORIGIN_ORDER.indexOf(a.origin) - ORIGIN_ORDER.indexOf(b.origin) || b.date.localeCompare(a.date);
}
