"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { BoxIcon, ListChecksIcon, LockOpenIcon, MergeIcon, PlusIcon, StoreIcon, TagIcon, type LucideIcon } from "lucide-react";
import { AutonomyIcon } from "@/components/autonomy-icon";
import { CategoryIcon } from "@/components/category-icon";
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
import { SyncButton } from "@/app/descriptions/sync-button";
import { useColumnPreferences } from "@/hooks/use-column-preferences";
import { useInactiveFilter } from "@/hooks/use-inactive-filter";
import { useRowSelection } from "@/hooks/use-row-selection";
import { CHECK_TYPE_LABELS } from "@/lib/check-types";
import { AUTONOMY_LABELS } from "@/lib/classification";
import { errorMessage } from "@/lib/error-message";
import type { Category, Class, Entity } from "@/lib/supabase/types";
import { comparisonKey } from "@/lib/text-match";
import { deleteEntities, setEntitiesActive } from "./actions";
import { EntityDialog } from "./entity-dialog";
import { MergeDialog } from "./merge-dialog";
import { type SortKey } from "./sort";

const COLUMNS: {
  key: SortKey;
  label: string;
  align?: "right" | "center";
  cellClassName?: string;
  headerIcon?: LucideIcon;
  headerIconOnly?: boolean;
}[] = [
  { key: "name", label: "Nome", cellClassName: "max-w-56 truncate font-medium", headerIcon: StoreIcon },
  { key: "patterns", label: "Textos", cellClassName: "max-w-72 truncate text-muted-foreground" },
  { key: "category", label: "Grupo", align: "center", cellClassName: "text-center", headerIcon: BoxIcon, headerIconOnly: true },
  { key: "class", label: "Subgrupo", align: "center", cellClassName: "text-center", headerIcon: TagIcon, headerIconOnly: true },
  {
    key: "autonomy",
    label: "Autonomia",
    align: "center",
    cellClassName: "text-center",
    headerIcon: LockOpenIcon,
    headerIconOnly: true,
  },
  { key: "transactions", label: "Transações", align: "right", cellClassName: "text-right" },
];

const DEFAULT_COLUMN_ORDER = COLUMNS.map((column) => column.key);
// Hidden by default on phone-width screens (still toggleable via Columns).
const MOBILE_HIDDEN_COLUMNS: SortKey[] = ["patterns", "class", "autonomy"];

// Everything the entity is recognized by: `text` for the cell, `hint` for its
// tooltip. Names only show when they add something to the current one.
function recognizedBy(entity: Entity): { text: string; hint: string }[] {
  const names = entity.source_name && entity.patterns.length === 0 ? [entity.source_name] : [];
  const inherited = entity.inherited_names.filter((name) => name !== comparisonKey(entity.name));
  return [
    ...entity.patterns.map(({ text, check_type }) => ({ text, hint: `${CHECK_TYPE_LABELS[check_type]} "${text}"` })),
    ...names.map((text) => ({ text, hint: `Reconhecida pelas regras, com o nome "${text}"` })),
    ...inherited.map((text) => ({ text, hint: `Nome herdado: "${text}"` })),
  ];
}

const EMPTY_CELL = <span className="text-sm text-muted-foreground">—</span>;

export function EntitiesTable({
  entities,
  categories,
  classes,
  transactionCounts,
  uncategorizedCounts,
  sortKey,
  sortDir,
}: {
  entities: Entity[];
  categories: Category[];
  classes: Class[];
  transactionCounts: Record<string, number>;
  uncategorizedCounts: Record<string, number>;
  sortKey: SortKey;
  sortDir: "asc" | "desc";
}) {
  const [isBusy, startMutate] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingEntity, setEditingEntity] = useState<Entity | null>(null);
  const [mergingEntities, setMergingEntities] = useState<Entity[] | null>(null);
  const { hidden: hiddenColumns, order: columnOrder, toggle: toggleColumn, move: moveColumn } =
    useColumnPreferences<SortKey>("entities-table", DEFAULT_COLUMN_ORDER, MOBILE_HIDDEN_COLUMNS);
  const [onlyGenerated, setOnlyGenerated] = useState(false);
  const generatedCount = entities.filter((entity) => entity.is_generated).length;
  // Checking the last automatic one empties the filter, so show all again.
  const showOnlyGenerated = onlyGenerated && generatedCount > 0;
  const { showInactive, setShowInactive, inactiveCount, visibleRows } = useInactiveFilter(
    showOnlyGenerated ? entities.filter((entity) => entity.is_generated) : entities,
    (entity) => entity.is_active,
  );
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

  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const classesById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  function sortHref(column: SortKey) {
    const nextDir: "asc" | "desc" = sortKey === column && sortDir === "asc" ? "desc" : "asc";
    return `/entities?${new URLSearchParams({ sort: column, dir: nextDir }).toString()}`;
  }

  function renderIcon(item: { name: string; icon: string } | undefined) {
    if (!item) return EMPTY_CELL;
    return (
      <span title={item.name} className="inline-flex">
        <CategoryIcon icon={item.icon} className="size-4" />
      </span>
    );
  }

  function renderCell(entity: Entity, key: SortKey) {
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
      case "patterns": {
        const items = recognizedBy(entity);
        return items.length > 0 ? (
          <span title={items.map((item) => item.hint).join("\n")}>{items.map((item) => item.text).join(", ")}</span>
        ) : (
          EMPTY_CELL
        );
      }
      case "category":
        return renderIcon(entity.category_id ? categoriesById.get(entity.category_id) : undefined);
      case "class":
        return renderIcon(entity.class_id ? classesById.get(entity.class_id) : undefined);
      case "autonomy":
        return entity.autonomy ? (
          <span title={AUTONOMY_LABELS[entity.autonomy]} className="inline-flex">
            <AutonomyIcon autonomy={entity.autonomy} className="size-4" />
          </span>
        ) : (
          EMPTY_CELL
        );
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
        await setEntitiesActive(Array.from(selected), isActive);
        clearSelection();
      } catch (err) {
        setActionError(errorMessage(err, "Não foi possível atualizar."));
      }
    });
  }

  function handleDelete() {
    const label = selected.size === 1 ? "esta entidade" : `estas ${selected.size} entidades`;
    if (!window.confirm(`Excluir ${label}? O que ainda estiver em uso não será excluído.`)) return;
    setActionError(null);
    startMutate(async () => {
      try {
        const result = await deleteEntities(Array.from(selected));
        clearSelection();
        setActionError(result.error);
      } catch (err) {
        setActionError(errorMessage(err, "Não foi possível excluir."));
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
          {selected.size > 0 ? (
            <span className="text-sm text-muted-foreground">
              {selected.size === 1 ? "1 selecionada" : `${selected.size} selecionadas`}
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
          <SyncButton />
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/entities/rules" />}>
            <ListChecksIcon />
            Regras
          </Button>
          {selected.size > 0 && (
            <RowActionsMenu
              onEdit={soleSelectedRow ? () => setEditingEntity(soleSelectedRow) : undefined}
              extraActions={
                selectedRows.length > 1
                  ? [{ label: "Juntar", icon: MergeIcon, onClick: () => setMergingEntities(selectedRows) }]
                  : []
              }
              onDeactivate={selectedRows.some((entity) => entity.is_active) ? () => setActive(false) : undefined}
              onActivate={selectedRows.some((entity) => !entity.is_active) ? () => setActive(true) : undefined}
              onDelete={handleDelete}
              disabled={isBusy}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {generatedCount > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setOnlyGenerated(!showOnlyGenerated)}>
              {showOnlyGenerated ? "Mostrar todas" : `Só automáticas (${generatedCount})`}
            </Button>
          )}
          {inactiveCount > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setShowInactive(!showInactive)}>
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
                  align={column.align}
                >
                  {column.headerIcon ? (
                    <ColumnHeaderIcon icon={column.headerIcon} label={column.label} iconOnly={column.headerIconOnly} />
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

      {adding && <EntityDialog categories={categories} classes={classes} onClose={() => setAdding(false)} />}
      {editingEntity && (
        <EntityDialog
          entity={editingEntity}
          categories={categories}
          classes={classes}
          onClose={() => setEditingEntity(null)}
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
