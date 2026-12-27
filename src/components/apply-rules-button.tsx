"use client";

import { useTransition } from "react";
import { WandSparklesIcon } from "lucide-react";
import { toast } from "sonner";
import { applyRules } from "@/app/rules/actions";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/error-message";

export function ApplyRulesButton() {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      size="icon"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            const count = await applyRules();
            toast.success(count === 1 ? "1 transação classificada." : `${count} transações classificadas.`);
          } catch (err) {
            toast.error(errorMessage(err, "Não foi possível aplicar as regras."));
          }
        })
      }
      aria-label="Aplicar regras"
      title="Aplicar regras"
    >
      <WandSparklesIcon className={pending ? "animate-pulse" : undefined} />
    </Button>
  );
}
