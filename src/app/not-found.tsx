import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-start gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <Button render={<Link href="/" />}>Ir para o Painel</Button>
    </div>
  );
}
