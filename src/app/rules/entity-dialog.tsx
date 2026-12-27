"use client";

import { useState, useTransition } from "react";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/error-message";
import type { Entity } from "@/lib/supabase/types";
import { addEntity, updateEntity } from "./entity-actions";
import { extraNames } from "./extra-names";

/**
 * Creates an entity, or renames `entity` when given. Mount it only while it's
 * open: its fields start from the props once.
 */
export function EntityDialog({ entity, onClose }: { entity?: Entity; onClose: () => void }) {
  const [name, setName] = useState(entity?.name ?? "");
  const [removedNames, setRemovedNames] = useState<string[]>([]);
  const inheritedNames = entity ? extraNames(entity).filter((inherited) => !removedNames.includes(inherited)) : [];
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSave] = useTransition();

  function save() {
    setError(null);
    startSave(async () => {
      try {
        const result = await (entity ? updateEntity(entity.id, name, removedNames) : addEntity(name));
        if (result.error) setError(result.error);
        else onClose();
      } catch (err) {
        setError(errorMessage(err, "Não foi possível salvar a entidade."));
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{entity ? "Editar entidade" : "Nova entidade"}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="entity-name">Nome</Label>
            <Input id="entity-name" value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
            {entity?.source_name && (
              <p className="text-sm text-muted-foreground">
                As regras também a reconhecem pelo nome &quot;{entity.source_name}&quot;, mesmo se você a renomear.
              </p>
            )}
          </div>

          {inheritedNames.length > 0 && (
            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Nomes herdados</legend>
              <ul className="max-h-40 divide-y overflow-y-auto rounded-md border text-sm">
                {inheritedNames.map((inherited) => (
                  <li key={inherited} className="flex items-center gap-2 py-1 pr-1 pl-3">
                    <span className="min-w-0 flex-1 truncate" title={inherited}>
                      {inherited}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setRemovedNames((prev) => [...prev, inherited])}
                      aria-label={`Remover o nome ${inherited}`}
                      title={`Remover o nome ${inherited}`}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted-foreground">
                Vieram das entidades juntadas a esta. Ao remover um, as próximas transações com ele deixam de entrar aqui.
              </p>
            </fieldset>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Salvando…" : entity ? "Salvar" : "Criar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
