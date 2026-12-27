"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/error-message";
import { rulesDeletedWith } from "@/lib/rules";
import type { Entity, Rule } from "@/lib/supabase/types";
import { deleteEntities } from "./entity-actions";

const entitiesLabel = (count: number) => (count === 1 ? "1 entidade" : `${count} entidades`);
const rulesLabel = (count: number) => (count === 1 ? "1 regra" : `${count} regras`);
const listNames = (names: string[]) => new Intl.ListFormat("pt-BR").format(names);

/** Shows what deleting these entities takes along, and what stays. */
export function DeleteEntitiesDialog({
  entities,
  rules,
  transactionCounts,
  onClose,
  onDeleted,
}: {
  entities: Entity[];
  rules: Rule[];
  transactionCounts: Record<string, number>;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, startDelete] = useTransition();

  const unused = entities.filter((entity) => !transactionCounts[entity.id]);
  const inUse = entities.filter((entity) => transactionCounts[entity.id]);
  const ruleCount = rulesDeletedWith(new Set(unused.map((entity) => entity.id)), rules).length;

  function confirm() {
    setError(null);
    startDelete(async () => {
      try {
        const result = await deleteEntities(unused.map((entity) => entity.id));
        if (result.error) {
          setError(result.error);
          return;
        }
        toast.success(result.deleted === 1 ? "1 entidade excluída." : `${result.deleted} entidades excluídas.`);
        // Got a transaction after the page was loaded.
        if (result.inUse.length > 0) toast.info(`Com transações, continuam na lista: ${listNames(result.inUse)}.`);
        if (result.deactivated > 0) {
          toast.info(`${rulesLabel(result.deactivated)} com condições iguais às de outra: desativação automática.`);
        }
        onDeleted();
      } catch (err) {
        setError(errorMessage(err, "Não foi possível excluir."));
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir entidades</DialogTitle>
        </DialogHeader>
        <div className="flex min-w-0 flex-col gap-3 text-sm">
          {unused.length > 0 && (
            <>
              <p>
                {ruleCount > 0
                  ? `${entitiesLabel(unused.length)} e ${rulesLabel(ruleCount)} serão excluídas.`
                  : unused.length === 1
                    ? "1 entidade será excluída."
                    : `${entitiesLabel(unused.length)} serão excluídas.`}{" "}
                <strong className="font-medium">Não dá para desfazer.</strong>
              </p>
              <ul className="max-h-40 divide-y overflow-y-auto rounded-md border">
                {unused.map((entity) => (
                  <li key={entity.id} className="truncate px-3 py-1.5" title={entity.name}>
                    {entity.name}
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground">
                Se o nome aparecer em uma transação nova, uma regra “o nome que vem depois” cria a entidade de novo. Para
                impedir, desative em vez de excluir.
              </p>
            </>
          )}
          {inUse.length > 0 && (
            <p>
              {inUse.length === 1 ? "Tem transações e não será excluída: " : "Têm transações e não serão excluídas: "}
              {listNames(inUse.map((entity) => entity.name))}.
            </p>
          )}
          {error && <p className="text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          {unused.length > 0 && (
            <Button type="button" variant="destructive" disabled={isDeleting} onClick={confirm}>
              {isDeleting ? "Excluindo…" : `Excluir ${entitiesLabel(unused.length)}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
