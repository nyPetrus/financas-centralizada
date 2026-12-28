"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { describeFilledBy, type FilledBy } from "@/app/rules/actions";

const FIELD_LABELS: Record<FilledBy["field"], string> = {
  entity: "Entidade",
  category: "Grupo",
  class: "Subgrupo",
  autonomy: "Autonomia",
};

/**
 * Where each field that the app filled in came from, with a link to the rule.
 * Shows nothing when the app filled in none.
 */
export function FilledByNotes({ transactionId }: { transactionId: string }) {
  const [items, setItems] = useState<FilledBy[]>([]);

  useEffect(() => {
    let cancelled = false;
    describeFilledBy(transactionId)
      .then((loaded) => {
        if (!cancelled) setItems(loaded);
      })
      // Only extra information: the form works without it.
      .catch((err) => console.error("Could not load what filled in the transaction:", err));
    return () => {
      cancelled = true;
    };
  }, [transactionId]);

  if (items.length === 0) return null;
  return (
    <section aria-label="Preenchido pelo app" className="flex min-w-0 flex-col gap-1 rounded-md border px-3 py-2 text-sm">
      <p className="font-medium">Preenchido pelo app</p>
      <dl className="flex flex-col gap-1">
        {items.map(({ field, ruleId, text }) => (
          <div key={field} className="flex gap-2">
            <dt className="shrink-0 text-muted-foreground">{FIELD_LABELS[field]}:</dt>
            <dd className="min-w-0 break-words">
              {ruleId ? (
                <Link href={`/rules?rule=${ruleId}`} title="Abrir a regra" className="underline underline-offset-4">
                  {text}
                </Link>
              ) : (
                text
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
