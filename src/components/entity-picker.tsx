"use client";

import { useMemo, useState } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import type { Entity } from "@/lib/supabase/types";
import { comparisonKey } from "@/lib/text-match";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string };

export const NO_ENTITY: Option = { value: "", label: "Sem entidade" };
const DEFAULT_OPTIONS = [NO_ENTITY];
const NO_OPTIONS: Option[] = [];
// The value of the option that offers to create what was typed.
const CREATE = "__create__";

/**
 * The entity picker: looks like a Select, but its list has a search box,
 * since entities can be in the hundreds. `value` is an entity id or the value
 * of one of the `extraOptions` listed first ("Sem entidade" by default).
 * Inactive entities are offered only while selected. With `name` it posts the
 * value along with the form. With `onCreate` the list also offers to create an
 * entity with the name typed in the search box.
 */
export function EntityPicker({
  id = "entity_id",
  name,
  entities,
  value,
  onValueChange,
  extraOptions = DEFAULT_OPTIONS,
  lastOptions = NO_OPTIONS,
  newName = null,
  onCreate,
}: {
  id?: string;
  name?: string;
  entities: Entity[];
  value: string;
  onValueChange: (value: string) => void;
  extraOptions?: Option[];
  /** Listed after the entities. */
  lastOptions?: Option[];
  /** The entity about to be created, shown in place of `value`. */
  newName?: string | null;
  onCreate?: (name: string) => void;
}) {
  const [query, setQuery] = useState("");
  const typed = onCreate ? query.trim() : "";
  const options = useMemo<Option[]>(() => {
    const isTaken = entities.some((entity) => comparisonKey(entity.name) === comparisonKey(typed));
    return [
      ...extraOptions,
      ...entities
        .filter((entity) => entity.is_active || entity.id === value)
        .map((entity) => ({ value: entity.id, label: entity.name })),
      ...lastOptions,
      ...(typed && !isTaken ? [{ value: CREATE, label: `Criar “${typed}”` }] : []),
    ];
  }, [entities, extraOptions, lastOptions, value, typed]);
  const selected = newName === null ? (options.find((option) => option.value === value) ?? null) : null;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>Entidade</Label>
      {name && <input type="hidden" name={name} value={value} />}
      <Combobox.Root
        items={options}
        value={selected}
        onValueChange={(option) => {
          if (option?.value === CREATE) onCreate?.(typed);
          else if (option) onValueChange(option.value);
        }}
        // Closing the list clears it, after the choice above has used it.
        onInputValueChange={setQuery}
        isItemEqualToValue={(a, b) => a.value === b.value}
      >
        <Combobox.Trigger
          id={id}
          className="flex h-8 w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent pr-2 pl-2.5 text-sm transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:h-10 dark:bg-input/30 dark:hover:bg-input/50"
        >
          <span className={cn("min-w-0 truncate", !value && newName === null && "text-muted-foreground")}>
            {newName === null ? selected?.label : `${newName} (nova)`}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
        </Combobox.Trigger>
        <Combobox.Portal>
          <Combobox.Positioner sideOffset={4} className="isolate z-50">
            <Combobox.Popup
              aria-label="Escolher entidade"
              className="flex max-h-[min(20rem,var(--available-height))] w-(--anchor-width) min-w-48 flex-col rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
            >
              <Combobox.Input
                placeholder="Buscar entidade…"
                aria-label="Buscar entidade"
                className="h-9 shrink-0 border-b bg-transparent px-2.5 text-base outline-none placeholder:text-muted-foreground md:text-sm"
              />
              <Combobox.Empty className="px-2.5 py-2 text-sm text-muted-foreground empty:hidden">
                Nenhuma entidade encontrada.
              </Combobox.Empty>
              <Combobox.List className="overflow-y-auto p-1 empty:hidden">
                {(option: Option) => (
                  <Combobox.Item
                    key={option.value}
                    value={option}
                    className="flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground pointer-coarse:py-2.5"
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    <Combobox.ItemIndicator>
                      <CheckIcon className="size-4" />
                    </Combobox.ItemIndicator>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  );
}
