"use client";

import { useMemo, type ReactNode } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type PickerOption = { value: string; label: string; node?: ReactNode };

/**
 * Picks any number of options from a list with a search box. Looks like
 * EntityPicker, which picks one.
 */
export function MultiPicker({
  label,
  options,
  values,
  onValuesChange,
  emptyLabel = "Escolher…",
}: {
  /** Names the field for screen readers, such as "Conta". */
  label: string;
  options: PickerOption[];
  values: string[];
  onValuesChange: (values: string[]) => void;
  /** Shown while nothing is picked. */
  emptyLabel?: string;
}) {
  const selected = useMemo(() => options.filter((option) => values.includes(option.value)), [options, values]);
  const summary = selected.map((option) => option.label).join(", ");

  return (
    <Combobox.Root
      multiple
      items={options}
      value={selected}
      onValueChange={(next: PickerOption[]) => onValuesChange(next.map((option) => option.value))}
      isItemEqualToValue={(a, b) => a.value === b.value}
    >
      <Combobox.Trigger
        aria-label={summary ? `${label}: ${summary}` : label}
        title={summary || undefined}
        className="flex h-8 w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent pr-2 pl-2.5 text-sm transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:h-10 dark:bg-input/30 dark:hover:bg-input/50"
      >
        <span className={cn("min-w-0 truncate", !summary && "text-muted-foreground")}>{summary || emptyLabel}</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className="isolate z-50">
          <Combobox.Popup
            aria-label={label}
            className="flex max-h-[min(20rem,var(--available-height))] w-(--anchor-width) min-w-48 flex-col rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
          >
            <Combobox.Input
              placeholder="Buscar…"
              aria-label={`Buscar em ${label}`}
              className="h-9 shrink-0 border-b bg-transparent px-2.5 text-base outline-none placeholder:text-muted-foreground md:text-sm"
            />
            <Combobox.Empty className="px-2.5 py-2 text-sm text-muted-foreground empty:hidden">
              Nada encontrado.
            </Combobox.Empty>
            <Combobox.List className="overflow-y-auto p-1 empty:hidden">
              {(option: PickerOption) => (
                <Combobox.Item
                  key={option.value}
                  value={option}
                  className="flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground pointer-coarse:py-2.5"
                >
                  <span className="min-w-0 flex-1 truncate">{option.node ?? option.label}</span>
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
  );
}
