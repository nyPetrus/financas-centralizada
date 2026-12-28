"use client";

import { useEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { discardRun, requestBypass, requestNewClassification } from "@/app/rules/claude-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage } from "@/lib/error-message";

const REFRESH_MS = 15_000;

export type RunNoticeProps = {
  id: string;
  kind: "new" | "bypass";
  state: "waiting" | "failed" | "ready";
  error: string | null;
};

const MESSAGES = {
  new: { waiting: "O Claude está classificando as transações novas.", failed: "O Claude não classificou as transações novas." },
  bypass: { waiting: "O Claude está montando a lista do bypass.", failed: "O Claude não montou a lista do bypass." },
};

/** What the user should know about a request to Claude. While it waits for an answer, the page refreshes. */
export function RunNotice({ id, kind, state, error }: RunNoticeProps) {
  const router = useRouter();
  const [isBusy, startAction] = useTransition();

  useEffect(() => {
    if (state !== "waiting") return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [state, router]);

  function run(action: () => Promise<{ error: string | null }>) {
    startAction(async () => {
      try {
        const result = await action();
        if (result.error) toast.error(result.error);
      } catch (err) {
        toast.error(errorMessage(err, "Não foi possível concluir."));
      }
    });
  }

  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
      <p className="min-w-0">
        {state === "ready" && "A lista do bypass está pronta. Nada muda até você aprovar."}
        {state === "waiting" && `${MESSAGES[kind].waiting} Leva alguns minutos.`}
        {state === "failed" && `${MESSAGES[kind].failed} ${error ?? "Ele não respondeu em 30 minutos."}`}
      </p>
      {state === "ready" && (
        <Link href="/rules?tab=bypass" className={buttonVariants({ size: "sm" })}>
          Ver a lista
        </Link>
      )}
      {state === "failed" && (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => run(() => discardRun(id))}>
            Dispensar
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => run(kind === "new" ? requestNewClassification : requestBypass)}
          >
            Tentar de novo
          </Button>
        </div>
      )}
    </div>
  );
}
