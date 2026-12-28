import type { SupabaseClient } from "@supabase/supabase-js";
import { compareChanges, hasFailed, isWaiting } from "@/lib/classification-runs";
import { isoToBRDate } from "@/lib/locale-format";
import { fetchRuleFiles, type LatestRuns } from "@/lib/supabase/classification-runs";
import { fetchAllPages } from "@/lib/supabase/fetch-pages";
import type {
  Account,
  Category,
  Class,
  ClassificationChange,
  ClassificationRun,
  Entity,
  Transaction,
} from "@/lib/supabase/types";
import { BypassList, type BypassRow } from "./bypass-list";
import { FilesTab, RunSummaryNote, type RunSummary } from "./files-tab";

// The server side of the "Arquivos" tab and of the bypass list.

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const money = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatTime = (iso: string) => dateTime.format(new Date(iso));

async function countApplied(supabase: SupabaseClient, runId: string): Promise<number> {
  const { count, error } = await supabase
    .from("classification_changes")
    .select("id", { count: "exact", head: true })
    .eq("run_id", runId)
    .eq("status", "applied");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

const transactionsLabel = (count: number) => (count === 1 ? "1 transação" : `${count} transações`);

/** What came of the last request. The notice at the top covers those waiting, failed or to approve. */
async function summarize(supabase: SupabaseClient, run: ClassificationRun | null): Promise<RunSummary | null> {
  const now = new Date();
  if (!run?.finished_at || isWaiting(run, now) || hasFailed(run, now)) return null;
  const { kind, status, warnings, summary, finished_at } = run;
  let outcome: string | null = null;
  if (kind === "new") {
    outcome = `o Claude preencheu ${transactionsLabel(await countApplied(supabase, run.id))} de ${run.transaction_ids.length}.`;
  } else if (status === "done") outcome = "nenhuma transação precisa mudar.";
  else if (status === "applied") outcome = `mudança em ${transactionsLabel(await countApplied(supabase, run.id))}.`;
  else if (status === "undone") outcome = "aplicado e desfeito.";
  else if (status === "discarded") outcome = "lista descartada.";
  return outcome ? { result: `Último pedido, ${formatTime(finished_at)}: ${outcome}`, warnings, summary } : null;
}

export async function FilesContent({ supabase, runs }: { supabase: SupabaseClient; runs: LatestRuns }) {
  const [files, rules, bypass] = await Promise.all([
    fetchRuleFiles(supabase),
    summarize(supabase, runs.new),
    summarize(supabase, runs.bypass),
  ]);
  return (
    <FilesTab
      contents={{ rules: files.rules?.content ?? "", bypass: files.bypass?.content ?? "" }}
      summaries={{ rules, bypass }}
      isBypassWaiting={runs.bypass !== null && isWaiting(runs.bypass, new Date())}
      undoable={runs.applied?.applied_at ? { id: runs.applied.id, appliedAt: formatTime(runs.applied.applied_at) } : null}
    />
  );
}

type ChangeWithTransaction = ClassificationChange & {
  transactions: Pick<Transaction, "date" | "description" | "amount" | "account_id">;
};

export async function BypassContent({
  supabase,
  run,
  accounts,
  entities,
  categories,
  classes,
}: {
  supabase: SupabaseClient;
  run: ClassificationRun | null;
  accounts: Account[];
  entities: Entity[];
  categories: Category[];
  classes: Class[];
}) {
  if (run?.status !== "ready") {
    return <p className="text-sm text-muted-foreground">Nenhuma lista para aprovar.</p>;
  }
  const changes = await fetchAllPages<ChangeWithTransaction>((from, to) =>
    supabase
      .from("classification_changes")
      .select("*, transactions(date, description, amount, account_id)")
      .eq("run_id", run.id)
      .eq("status", "proposed")
      .order("id")
      .range(from, to),
  );

  const byId = <T extends { id: string }>(items: T[]) => {
    const map = new Map(items.map((item) => [item.id, item]));
    // Deleted since: applying skips it.
    return (id: string | null) => (id ? (map.get(id) ?? { name: "?", icon: "" }) : null);
  };
  const account = byId(accounts);
  const entity = byId(entities);
  const category = byId(categories);
  const classItem = byId(classes);
  const autonomy = (value: ClassificationChange["old_autonomy"]) => (value ? { name: value, autonomy: value } : null);
  const pick = (item: { name: string; icon?: string } | null) => item && { name: item.name, icon: item.icon };

  const rows: BypassRow[] = changes
    .map((change) => ({ change, origin: change.origin, date: change.transactions.date }))
    .sort(compareChanges)
    .map(({ change, origin, date }) => ({
      id: change.id,
      origin,
      title: change.rule_title,
      date: isoToBRDate(date.slice(0, 10)),
      description: change.transactions.description,
      amount: money.format(change.transactions.amount),
      account: account(change.transactions.account_id)?.name ?? "?",
      fields: [
        (change.new_entity_name !== null || change.old_entity_id !== change.new_entity_id) && {
          label: "Entidade",
          from: pick(entity(change.old_entity_id)),
          to: change.new_entity_name ? { name: `${change.new_entity_name} (nova)` } : pick(entity(change.new_entity_id)),
        },
        change.old_category_id !== change.new_category_id && {
          label: "Grupo",
          from: pick(category(change.old_category_id)),
          to: pick(category(change.new_category_id)),
        },
        change.old_class_id !== change.new_class_id && {
          label: "Subgrupo",
          from: pick(classItem(change.old_class_id)),
          to: pick(classItem(change.new_class_id)),
        },
        change.old_autonomy !== change.new_autonomy && {
          label: "Autonomia",
          from: autonomy(change.old_autonomy),
          to: autonomy(change.new_autonomy),
        },
      ].filter((field) => field !== false),
    }));

  return (
    <div className="flex flex-col gap-4">
      <RunSummaryNote
        result="Desmarque o que não deve mudar. O que foi preenchido à mão vem destacado, no começo."
        warnings={run.warnings}
        summary={run.summary}
      />
      <BypassList key={run.id} runId={run.id} rows={rows} />
    </div>
  );
}
