import { runState } from "@/lib/classification-runs";
import type { LatestRuns } from "@/lib/supabase/classification-runs";
import { RunNotice } from "./run-notice";

/** The requests to Claude that wait for something, on the pages where they start. */
export function RunNotices({ runs }: { runs: LatestRuns }) {
  const now = new Date();
  return [runs.new, runs.bypass].map((run) => {
    const state = run && runState(run, now);
    return state && <RunNotice key={run.id} id={run.id} kind={run.kind} state={state} error={run.error} />;
  });
}
