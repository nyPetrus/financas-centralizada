"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { MergeIcon, PlusIcon, StoreIcon, type LucideIcon } from "lucide-react";
import { ColumnHeaderIcon } from "@/components/column-header-icon";
import { ColumnsMenu } from "@/components/columns-menu";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { SortableTableHead } from "@/components/sortable-table-head";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useColumnPreferences } from "@/hooks/use-column-preferences";
import { useInactiveFilter } from "@/hooks/use-inactive-filter";
import { useRowSelection } from "@/hooks/use-row-selection";
import { errorMessage } from "@/lib/error-message";
import type { Category, Class, Entity, Rule } from "@/lib/supabase/types";
import { DeleteEntitiesDialog } from "./delete-entities-dialog";
import { setEntitiesActive } from "./entity-actions";
import { EntityDialog } from "./entity-dialog";
import { extraNames } from "./extra-names";
import { MergeDialog } from "./merge-dialog";
import type { EntitySortKey, SortDir } from "./sort";

const COLUMNS: {
  key: EntitySortKey;
  label: string;
  cellClassName?: string;
  headerIcon?: LucideIcon;
}[] = [
  { key: "name", label: "Nome", cellClassName: "max-w-64 truncate font-medium", headerIcon: StoreIcon },
  { key: "names", label: "Nomes herdados", cellClassName: "max-w-72 truncate text-muted-foreground" },
  { key: "transactions", label: "Transações", cellClassName: "text-right" },
];

const DEFAULT_COLUMN_ORDER = COLUMNS.map((column) => column.key);
// Hidden by default on phone-width screens (still toggleable via Columns).
const MOBILE_HIDDEN_COLUMNS: EntitySortKey[] = ["names"];

const EMPTY_CELL = <span className="text-sm text-muted-foreground">—</span>;

type Filter = "all" | "generated" | "unused";

export function EntitiesTable({
  entities,
  rules,
  categories,
  classes,
  transactionCounts,
  uncategorizedCounts,
  sortKey,
  sortDir,
}: {
  entities: Entity[];
  rules: Rule[];
  categories: Category[];
  classes: Class[];
  transactionCounts: Record<string, number>;
  uncategorizedCounts: Record<string, number>;
  sortKey: EntitySortKey;
  sortDir: SortDir;
}) {
  const [isBusy, startMutate] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingEntity, setEditingEntity] = useState<Entity | null>(null);
  const [mergingEntities, setMergingEntities] = useState<Entity[] | null>(null);
  const [deletingEntities, setDeletingEntities] = useState<Entity[] | null>(null);
  const { hidden: hiddenColumns, order: columnOrder, toggle: toggleColumn, move: moveColumn } =
    useColumnPreferences<EntitySortKey>("entities-table", DEFAULT_COLUMN_ORDER, MOBILE_HIDDEN_COLUMNS);
  const [filter, setFilter] = useState<Filter>("all");
  const isUnused = (entity: Entity) => !transactionCounts[entity.id];
  const generatedCount = entities.filter((entity) => entity.is_generated).length;
  const unusedCount = entities.filter(isUnused).length;
  // Emptying a filter (checking or deleting its last one) shows all again.
  const activeFilter: Filter =
    (filter === "generated" && generatedCount === 0) || (filter === "unused" && unusedCount === 0) ? "all" : filter;
  const { showInactive, setShowInactive, inactiveCount, visibleRows: activeRows } = useInactiveFilter(
    activeFilter === "generated" ? entities.filter((entity) => entity.is_generated) : entities,
    (entity) => entity.is_active,
  );
  // To be deleted at once, so inactive ones are in it too.
  const visibleRows = activeFilter === "unused" ? entities.filter(isUnused) : activeRows;
  const {
    selected,
    allSelected,
    someSelected,
    toggleAll,
    toggleOne,
    soleSelectedRow,
    clear: clearSelection,
    selectedRows,
  } = useRowSelection(visibleRows, (entity) => entity.id);

  function changeFilter(next: Filter) {
    setFilter(next);
    clearSelection();
  }

  function sortHref(column: EntitySortKey) {
    const nextDir: SortDir = sortKey === column && sortDir === "asc" ? "desc" : "asc";
    return `/rules?${new URLSearchParams({ tab: "entities", sort: column, dir: nextDir })}`;
  }

  function renderCell(entity: Entity, key: EntitySortKey) {
    switch (key) {
      case "name":
        return (
          <div className="flex items-center gap-2">
            <span className="min-w-0 truncate" title={entity.name}>
              {entity.name}
            </span>
            {!entity.is_active && (
              <Badge variant="outline" className="shrink-0">
                Inativa
              </Badge>
            )}
            {entity.is_generated && (
              <Badge variant="secondary" className="shrink-0" title="Criada por uma regra. Editar tira esta marca.">
                Automática
              </Badge>
            )}
          </div>
        );
      case "names": {
        const names = extraNames(entity);
        return names.length > 0 ? <span title={names.join("\n")}>{names.join(", ")}</span> : EMPTY_CELL;
      }
      case "transactions": {
        const count = transactionCounts[entity.id] ?? 0;
        return count > 0 ? (
          <Link
            href={`/search?entity=${entity.id}`}
            title={`Ver as transações de ${entity.name}`}
            className="underline-offset-4 hover:underline"
          >
            {count}
          </Link>
        ) : (
          <span className="text-muted-foreground">0</span>
        );
      }
    }
  }

  function setActive(isActive: boolean) {
    setActionError(null);
    startMutate(async () => {
      try {
        const { error } = await setEntitiesActive(
          selectedRows.map((entity) => entity.id),
          isActive,
        );
        if (error) setActionError(error);
        else clearSelection();
      } catch (err) {
        setActionError(errorMessage(err, "Não foi possível atualizar."));
      }
    });
  }

  const columnsByKey = new Map(COLUMNS.map((column) => [column.key, column]));
  const visibleColumns = columnOrder
    .map((key) => columnsByKey.get(key)!)
    .filter((column) => !hiddenColumns.has(column.key));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {selectedRows.length > 0 ? (
            <span className="text-sm text-muted-foreground">
              {selectedRows.length === 1 ? "1 selecionada" : `${selectedRows.length} selecionadas`}
            </span>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setAdding(true)}
              aria-label="Adicionar entidade"
              title="Adicionar entidade"
            >
              <PlusIcon />
            </Button>
          )}
          {selectedRows.length > 0 && (
            <RowActionsMenu
              onEdit={soleSelectedRow ? () => setEditingEntity(soleSelectedRow) : undefined}
              extraActions={
                selectedRows.length > 1
                  ? [{ label: "Juntar", icon: MergeIcon, onClick: () => setMergingEntities(selectedRows) }]
                  : []
              }
              onDeactivate={selectedRows.some((entity) => entity.is_active) ? () => setActive(false) : undefined}
              onActivate={selectedRows.some((entity) => !entity.is_active) ? () => setActive(true) : undefined}
              onDelete={() => setDeletingEntities(selectedRows)}
              disabled={isBusy}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {unusedCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => changeFilter(activeFilter === "unused" ? "all" : "unused")}
            >
              {activeFilter === "unused" ? "Mostrar todas" : `Sem transações (${unusedCount})`}
            </Button>
          )}
          {generatedCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => changeFilter(activeFilter === "generated" ? "all" : "generated")}
            >
              {activeFilter === "generated" ? "Mostrar todas" : `Só automáticas (${generatedCount})`}
            </Button>
          )}
          {activeFilter !== "unused" && inactiveCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowInactive(!showInactive);
                clearSelection();
              }}
            >
              {showInactive ? "Ocultar inativas" : `Mostrar inativas (${inactiveCount})`}
            </Button>
          )}
          <ColumnsMenu columns={COLUMNS} order={columnOrder} hidden={hiddenColumns} onToggle={toggleColumn} onMove={moveColumn} />
        </div>
      </div>
      {actionError && <p className="text-sm text-destructive">{actionError}</p>}

      {visibleRows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {entities.length === 0 ? "Nenhuma entidade ainda." : "Nenhuma entidade ativa."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-0">
                <Checkbox
                  checked={allSelected}
                  indeterminate={someSelected}
                  onCheckedChange={toggleAll}
                  aria-label="Selecionar todas as entidades"
                />
              </TableHead>
              {visibleColumns.map((column) => (
                <SortableTableHead
                  key={column.key}
                  href={sortHref(column.key)}
                  active={sortKey === column.key}
                  dir={sortDir}
                >
                  {column.headerIcon ? (
                    <ColumnHeaderIcon icon={column.headerIcon} label={column.label} />
                  ) : (
                    column.label
                  )}
                </SortableTableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((entity) => (
              <TableRow key={entity.id} className={entity.is_active ? "group" : "group text-muted-foreground"}>
                <TableCell>
                  <Checkbox
                    checked={selected.has(entity.id)}
                    onCheckedChange={() => toggleOne(entity.id)}
                    aria-label={`Selecionar ${entity.name}`}
                    className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[checked]:opacity-100 pointer-coarse:opacity-100"
                  />
                </TableCell>
                {visibleColumns.map((column) => (
                  <TableCell key={column.key} className={column.cellClassName}>
                    {renderCell(entity, column.key)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {adding && <EntityDialog onClose={() => setAdding(false)} />}
      {editingEntity && <EntityDialog entity={editingEntity} onClose={() => setEditingEntity(null)} />}
      {deletingEntities && (
        <DeleteEntitiesDialog
          entities={deletingEntities}
          rules={rules}
          transactionCounts={transactionCounts}
          onClose={() => setDeletingEntities(null)}
          onDeleted={() => {
            setDeletingEntities(null);
            clearSelection();
          }}
        />
      )}
      {mergingEntities && (
        <MergeDialog
          entities={mergingEntities}
          categories={categories}
          classes={classes}
          transactionCounts={transactionCounts}
          uncategorizedCounts={uncategorizedCounts}
          onClose={() => setMergingEntities(null)}
          onMerged={() => {
            setMergingEntities(null);
            clearSelection();
          }}
        />
      )}
    </div>
  );
}
