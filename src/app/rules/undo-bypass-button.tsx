"use client";

import { useTransition } from "react";
import { Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/error-message";
import { undoBypass } from "./claude-actions";

export function UndoBypassButton({ runId }: { runId: string }) {
  const [isBusy, startUndo] = useTransition();

  function undo() {
    if (!window.confirm("Desfazer o bypass? As transações voltam a ter a classificação de antes.")) return;
    startUndo(async () => {
      try {
        const result = await undoBypass(runId);
        if (result.error !== null) {
          toast.error(result.error);
          return;
        }
        const undone = result.undone === 1 ? "1 transação voltou" : `${result.undone} transações voltaram`;
        const kept =
          result.kept === 0
            ? ""
            : result.kept === 1
              ? " 1 ficou como está, porque mudou depois."
              : ` ${result.kept} ficaram como estão, porque mudaram depois.`;
        toast.success(`${undone} ao que era antes.${kept}`);
      } catch (err) {
        toast.error(errorMessage(err, "Não foi possível desfazer."));
      }
    });
  }

  return (
    <Button variant="outline" size="sm" disabled={isBusy} onClick={undo}>
      <Undo2Icon />
      Desfazer
    </Button>
  );
}
