"use client";

import { useState, useTransition } from "react";
import { WandSparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { syncMappedDescriptions } from "./actions";

export function SyncButton() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-2">
      {message && <span className="text-sm text-muted-foreground">{message}</span>}
      <Button
        variant="outline"
        size="icon"
        disabled={pending}
        onClick={() => {
          setMessage(null);
          startTransition(async () => {
            const count = await syncMappedDescriptions();
            setMessage(count === 1 ? "1 transação categorizada." : `${count} transações categorizadas.`);
          });
        }}
        aria-label="Aplicar regras"
        title="Aplicar regras"
      >
        <WandSparklesIcon className={pending ? "animate-pulse" : undefined} />
      </Button>
    </div>
  );
}
