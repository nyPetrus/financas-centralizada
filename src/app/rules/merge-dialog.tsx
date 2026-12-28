"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ClassificationFields } from "@/components/classification-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/error-message";
import { sharedDefaults, suggestedName } from "@/lib/merge-entities";
import type { Category, Class, Entity } from "@/lib/supabase/types";
import { mergeEntities } from "./entity-actions";

const transactionsLabel = (count: number) => (count === 1 ? "1 transação" : `${count} transações`);

/**
 * Merges the given entities into one. Mount it only while it's open: its
 * fields start from the entities once.
 */
export function MergeDialog({
  entities,
  categories,
  classes,
  transactionCounts,
  uncategorizedCounts,
  onClose,
  onMerged,
}: {
  entities: Entity[];
  categories: Category[];
  classes: Class[];
  transactionCounts: Record<string, number>;
  uncategorizedCounts: Record<string, number>;
  onClose: () => void;
  onMerged: () => void;
}) {
  const [initialDefaults] = useState(() => sharedDefaults(entities));
  const [name, setName] = useState(() => suggestedName(entities, transactionCounts));
  const [categoryId, setCategoryId] = useState(initialDefaults.category_id);
  const [classId, setClassId] = useState(initialDefaults.class_id);
  const [autonomy, setAutonomy] = useState(initialDefaults.autonomy);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSave] = useTransition();

  const total = entities.reduce((sum, entity) => sum + (transactionCounts[entity.id] ?? 0), 0);
  const uncategorized = entities.reduce((sum, entity) => sum + (uncategorizedCounts[entity.id] ?? 0), 0);
  const categoryName = categories.find((category) => category.id === categoryId)?.name;

  function merge() {
    setError(null);
    startSave(async () => {
      try {
        const result = await mergeEntities(
          entities.map((entity) => entity.id),
          { name, category_id: categoryId, class_id: classId, autonomy },
        );
        if (result.error) setError(result.error);
        else {
          if (result.deactivated > 0) {
            toast.info(
              result.deactivated === 1
                ? "1 regra ficou igual a outra e foi desativada."
                : `${result.deactivated} regras ficaram iguais a outras e foram desativadas.`,
            );
          }
          onMerged();
        }
      } catch (err) {
        setError(errorMessage(err, "Não foi possível juntar as entidades."));
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Juntar entidades</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            merge();
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="merge-name">Nome da entidade que fica</Label>
            <Input id="merge-name" value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
          </div>

          <section aria-label="Entidades marcadas" className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">Clique em uma para usar o nome dela.</p>
            <ul className="max-h-48 divide-y overflow-y-auto rounded-md border text-sm">
              {entities.map((entity) => (
                <li key={entity.id}>
                  <button
                    type="button"
                    onClick={() => setName(entity.name)}
                    title={`Usar o nome "${entity.name}"`}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted pointer-coarse:py-3"
                  >
                    <span className="min-w-0 flex-1 truncate">{entity.name}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {transactionsLabel(transactionCounts[entity.id] ?? 0)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <p className="text-sm text-muted-foreground">Opcional: vai para as regras de descrição dela. As exceções, com outro grupo, continuam como estão.</p>
          <ClassificationFields
            categories={categories}
            classes={classes}
            categoryId={categoryId}
            classId={classId}
            onCategoryChange={setCategoryId}
            onClassChange={setClassId}
            autonomy={autonomy}
            onAutonomyChange={setAutonomy}
            clearable
          />
          {categoryName && uncategorized > 0 && (
            <p className="text-sm text-muted-foreground">
              {uncategorized === 1
                ? `1 transação está sem grupo e vai receber ${categoryName}`
                : `${uncategorized} transações estão sem grupo e vão receber ${categoryName}`}{" "}
              na próxima sincronização, importação ou em &quot;Aplicar regras&quot;.
            </p>
          )}

          <p className="text-sm">
            {total === 1 ? "1 transação fica" : `${total} transações ficam`} na entidade &quot;{name.trim().toLowerCase()}
            &quot;. <strong className="font-medium">Não dá para desfazer.</strong>
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Juntando…" : `Juntar ${entities.length} entidades`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
