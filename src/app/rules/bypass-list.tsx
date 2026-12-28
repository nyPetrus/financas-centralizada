"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightIcon } from "lucide-react";
import { toast } from "sonner";
import { AutonomyOptionLabel } from "@/components/autonomy-icon";
import { CategoryOptionLabel } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { errorMessage } from "@/lib/error-message";
import type { Autonomy, ClassificationChange } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import { applyBypass, discardRun } from "./claude-actions";

type Side = { name: string; icon?: string; autonomy?: Autonomy } | null;

/** One transaction of the list, with what changes on it. */
export type BypassRow = Pick<ClassificationChange, "id" | "origin"> & {
  title: string;
  date: string;
  description: string;
  amount: string;
  account: string;
  fields: { label: string; from: Side; to: Side }[];
};

const ORIGIN_LABELS: Partial<Record<BypassRow["origin"], string>> = {
  hand: "Preenchido à mão",
  unknown: "Origem desconhecida",
};

const transactionsLabel = (count: number) => (count === 1 ? "1 transação" : `${count} transações`);

/** The changes that Claude proposes. Every one starts checked; only the checked ones are applied. */
export function BypassList({ runId, rows }: { runId: string; rows: BypassRow[] }) {
  const router = useRouter();
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [isBusy, startAction] = useTransition();
  const chosen = rows.filter(({ id }) => !excluded.has(id));

  function toggle(id: string) {
    setExcluded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function apply() {
    setError(null);
    startAction(async () => {
      try {
        const result = await applyBypass(runId, chosen.map(({ id }) => id));
        if (result.error !== null) {
          setError(result.error);
          return;
        }
        const skipped =
          result.skipped > 0
            ? ` ${transactionsLabel(result.skipped)} sem mudança, porque algo mudou depois da lista.`
            : "";
        toast.success(`Bypass aplicado em ${transactionsLabel(result.applied)}.${skipped}`);
        router.push("/rules?tab=files");
      } catch (err) {
        setError(errorMessage(err, "Não foi possível aplicar o bypass."));
      }
    });
  }

  function discard() {
    if (!window.confirm("Descartar a lista? Nenhuma transação muda.")) return;
    setError(null);
    startAction(async () => {
      try {
        await discardRun(runId);
        router.push("/rules?tab=files");
      } catch (err) {
        setError(errorMessage(err, "Não foi possível descartar a lista."));
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={chosen.length === rows.length}
            indeterminate={chosen.length > 0 && chosen.length < rows.length}
            onCheckedChange={() =>
              setExcluded(chosen.length === rows.length ? new Set(rows.map(({ id }) => id)) : new Set())
            }
          />
          {chosen.length} de {transactionsLabel(rows.length)}
        </label>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={isBusy} onClick={discard}>
            Descartar
          </Button>
          <Button disabled={isBusy || chosen.length === 0} onClick={apply}>
            {isBusy ? "Aplicando…" : "Aplicar"}
          </Button>
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}

      <ul className="divide-y rounded-md border">
        {rows.map((row) => (
          <li key={row.id} className={cn(row.origin === "hand" && "bg-amber-500/10")}>
            <label className="flex gap-3 px-3 py-2 text-sm">
              <Checkbox checked={!excluded.has(row.id)} onCheckedChange={() => toggle(row.id)} className="mt-0.5" />
              <span className="grid min-w-0 flex-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="break-words">{row.description}</span>
                  <span className="text-muted-foreground">
                    {row.date} · {row.amount} · {row.account}
                  </span>
                  {ORIGIN_LABELS[row.origin] && (
                    <Badge variant={row.origin === "hand" ? "default" : "outline"}>{ORIGIN_LABELS[row.origin]}</Badge>
                  )}
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  {row.fields.map(({ label, from, to }) => (
                    <span key={label} className="flex flex-wrap items-center gap-x-1.5">
                      <span className="text-muted-foreground">{label}:</span>
                      <Value side={from} />
                      <ArrowRightIcon aria-label="muda para" className="size-3.5 shrink-0 text-muted-foreground" />
                      <Value side={to} />
                    </span>
                  ))}
                  <span className="break-words text-muted-foreground">Regra: {row.title}</span>
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Value({ side }: { side: Side }) {
  if (!side) return <span className="text-muted-foreground">vazio</span>;
  if (side.autonomy) return <AutonomyOptionLabel autonomy={side.autonomy} />;
  if (side.icon) return <CategoryOptionLabel icon={side.icon} name={side.name} />;
  return <span className="break-words">{side.name}</span>;
}
