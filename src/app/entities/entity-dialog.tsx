"use client";

import { useState, useTransition } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { ClassificationFields } from "@/components/classification-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { syncMappedDescriptions } from "@/app/descriptions/actions";
import { CHECK_TYPES, CHECK_TYPE_LABELS } from "@/lib/check-types";
import { errorMessage } from "@/lib/error-message";
import type { Category, Class, Entity, EntityPattern } from "@/lib/supabase/types";
import { comparisonKey } from "@/lib/text-match";
import { addEntity, updateEntity, type EntityInput } from "./actions";

const EMPTY_PATTERN: EntityPattern = { text: "", check_type: "contains" };

/**
 * Creates an entity, or edits `entity` when given. Mount it only while it's
 * open: its fields start from the props once. `defaults` prefills a new one
 * (the transactions table's "Criar entidade").
 */
export function EntityDialog({
  entity,
  defaults,
  categories,
  classes,
  onClose,
}: {
  entity?: Entity;
  defaults?: Partial<EntityInput>;
  categories: Category[];
  classes: Class[];
  onClose: () => void;
}) {
  const initial = entity ?? defaults;
  const [name, setName] = useState(initial?.name ?? "");
  const [patterns, setPatterns] = useState(() =>
    (initial?.patterns?.length ? initial.patterns : [EMPTY_PATTERN]).map((pattern, key) => ({ ...pattern, key })),
  );
  const [nextKey, setNextKey] = useState(patterns.length);
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? null);
  const [classId, setClassId] = useState(initial?.class_id ?? null);
  const [autonomy, setAutonomy] = useState(initial?.autonomy ?? null);
  const [removedNames, setRemovedNames] = useState<string[]>([]);
  const inheritedNames = (entity?.inherited_names ?? []).filter(
    (inherited) => !removedNames.includes(inherited) && inherited !== comparisonKey(entity?.name ?? ""),
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSave] = useTransition();

  function setPattern(key: number, changes: Partial<EntityPattern>) {
    setPatterns((prev) => prev.map((pattern) => (pattern.key === key ? { ...pattern, ...changes } : pattern)));
  }

  function addPattern() {
    setPatterns((prev) => [...prev, { ...EMPTY_PATTERN, key: nextKey }]);
    setNextKey(nextKey + 1);
  }

  function save(classifyPending: boolean) {
    setError(null);
    startSave(async () => {
      try {
        const input: EntityInput = {
          name,
          patterns: patterns.map(({ text, check_type }) => ({ text, check_type })),
          category_id: categoryId,
          class_id: classId,
          autonomy,
          removedNames,
        };
        const result = await (entity ? updateEntity(entity.id, input) : addEntity(input));
        if (result.error) {
          setError(result.error);
          return;
        }
        if (classifyPending) {
          const count = await syncMappedDescriptions();
          toast.success(count === 1 ? "Entidade salva: 1 transação classificada." : `Entidade salva: ${count} transações classificadas.`);
        }
        onClose();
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
          id="entity-form"
          onSubmit={(event) => {
            event.preventDefault();
            save(false);
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="entity-name">Nome</Label>
            <Input id="entity-name" value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Como o banco escreve</legend>
            {patterns.map((pattern, index) => (
              <div key={pattern.key} className="flex items-center gap-2">
                <Select
                  value={pattern.check_type}
                  onValueChange={(value) => value && setPattern(pattern.key, { check_type: value as EntityPattern["check_type"] })}
                >
                  <SelectTrigger className="w-32 shrink-0" aria-label={`Operador do texto ${index + 1}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CHECK_TYPES.map((checkType) => (
                      <SelectItem key={checkType} value={checkType}>
                        {CHECK_TYPE_LABELS[checkType]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={pattern.text}
                  onChange={(event) => setPattern(pattern.key, { text: event.target.value })}
                  placeholder="ex.: mercado"
                  aria-label={`Texto ${index + 1}`}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPatterns((prev) => prev.filter(({ key }) => key !== pattern.key))}
                  aria-label={`Remover texto ${index + 1}`}
                  title={`Remover texto ${index + 1}`}
                >
                  <XIcon />
                </Button>
              </div>
            ))}
            <Button type="button" variant="ghost" size="sm" onClick={addPattern} className="self-start">
              <PlusIcon />
              Adicionar texto
            </Button>
            {entity?.source_name && (
              <p className="text-sm text-muted-foreground">
                As regras também a reconhecem pelo nome &quot;{entity.source_name}&quot;, mesmo se você a renomear.
              </p>
            )}
          </fieldset>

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

          <p className="text-sm text-muted-foreground">
            Opcional: o que as próximas transações desta entidade recebem.
          </p>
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

          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={(event) => {
                if (event.currentTarget.form?.reportValidity()) save(true);
              }}
            >
              {entity ? "Salvar e classificar pendentes" : "Criar e classificar pendentes"}
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Salvando…" : entity ? "Salvar" : "Criar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
