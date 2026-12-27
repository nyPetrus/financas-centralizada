"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-start gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Algo deu errado</h1>
      <p className="text-sm text-muted-foreground">Não foi possível carregar esta página.</p>
      <Button onClick={() => unstable_retry()}>Tentar de novo</Button>
    </div>
  );
}
