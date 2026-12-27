"use client";

import { useRef, useState, useTransition } from "react";
import { BoxIcon, TagIcon, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SortableTableHead } from "@/components/sortable-table-head";
import { ColumnsMenu } from "@/components/columns-menu";
import { ColumnHeaderIcon } from "@/components/column-header-icon";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { CategoryIcon, CategoryOptionLabel } from "@/components/category-icon";
import { useRowSelection } from "@/hooks/use-row-selection";
import { useColumnPreferences } from "@/hooks/use-column-preferences";
import { pickableCategories, pickableClasses } from "@/lib/classification";
import type { Category, Class, MappedDescription } from "@/lib/supabase/types";
import {
  deleteMappedDescriptions,
  syncMappedDescriptions,
  updateMappedDescription,
} from "./actions";
import { AddMappingDialog } from "./add-mapping-dialog";
import { SyncButton } from "./sync-button";
import { type SortKey } from "./sort";
import { errorMessage } from "@/lib/error-message";

const checkTypeLabels: Record<MappedDescription["check_type"], string> = {
  equal_to: "Igual a",
  starts_with: "Começa com",
  contains: "Contém",
};

const COLUMNS: {
  key: SortKey;
  label: string;
  align?: "center";
  cellClassName?: string;
  headerIcon?: LucideIcon;
  headerIconOnly?: boolean;
}[] = [
  { key: "description", label: "Descrição", cellClassName: "max-w-64 truncate" },
  { key: "check_type", label: "Operador" },
  {
    key: "category",
    label: "Categoria",
    align: "center",
    cellClassName: "text-center",
    headerIcon: BoxIcon,
    headerIconOnly: true,
  },
  {
    key: "class",
    label: "Classe",
    align: "center",
    cellClassName: "text-center",
    headerIcon: TagIcon,
    headerIconOnly: true,
  },
];

const DEFAULT_COLUMN_ORDER = COLUMNS.map((column) => column.key);
// Hidden by default on phone-width screens (still toggleable via Columns).
const MOBILE_HIDDEN_COLUMNS: SortKey[] = ["check_type", "class"];

export function DescriptionsTable({
  mappings,
  categories,
  classes,
  sortKey,
  sortDir,
}: {
  mappings: MappedDescription[];
  categories: Category[];
  classes: Class[];
  sortKey: SortKey;
  sortDir: "asc" | "desc";
}) {
  const [isDeleting, startDelete] = useTransition();
  const [isSavingEdit, startSaveEdit] = useTransition();
  const [isSyncingUnmapped, startSyncUnmapped] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingMapping, setEditingMapping] = useState<MappedDescription | null>(null);
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null);
  const [editClassId, setEditClassId] = useState<string | null>(null);
  const editFormRef = useRef<HTMLFormElement>(null);
  const isEditBusy = isSavingEdit || isSyncingUnmapped;
  const { hidden: hiddenColumns, order: columnOrder, toggle: toggleColumn, move: moveColumn } =
    useColumnPreferences<SortKey>("descriptions-table", DEFAULT_COLUMN_ORDER, MOBILE_HIDDEN_COLUMNS);

  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const classesById = new Map(classes.map((c) => [c.id, c]));
  const editClassesForCategory = pickableClasses(classes, editCategoryId, editClassId);

  function sortHref(column: SortKey) {
    const nextDir: "asc" | "desc" = sortKey === column && sortDir === "asc" ? "desc" : "asc";
    return `/descriptions?${new URLSearchParams({ sort: column, dir: nextDir }).toString()}`;
  }

  function renderCell(mapping: MappedDescription, key: SortKey) {
    switch (key) {
      case "description":
        return <span title={mapping.description}>{mapping.description}</span>;
      case "check_type":
        return <Badge variant="secondary">{checkTypeLabels[mapping.check_type]}</Badge>;
      case "category": {
        const category = categoriesById.get(mapping.category_id);
        return category ? (
          <span title={category.name} className="inline-flex">
            <CategoryIcon icon={category.icon} className="size-4" />
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        );
      }
      case "class": {
        const classItem = mapping.class_id ? classesById.get(mapping.class_id) : null;
        return classItem ? (
          <span title={classItem.name} className="inline-flex">
            <CategoryIcon icon={classItem.icon} className="size-4" />
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        );
      }
    }
  }

  const {
    selected,
    allSelected,
    someSelected,
    toggleAll,
    toggleOne,
    soleSelectedRow,
    clear: clearSelection,
  } = useRowSelection(mappings, (mapping) => mapping.description);

  function openEditDialog(mapping: MappedDescription) {
    setActionError(null);
    setEditCategoryId(mapping.category_id);
    setEditClassId(mapping.class_id);
    setEditingMapping(mapping);
  }

  function handleSaveAndSortUnmapped() {
    const form = editFormRef.current;
    if (!form) return;
    if (!form.reportValidity()) return;
    const formData = new FormData(form);
    setActionError(null);
    startSyncUnmapped(async () => {
      try {
        await updateMappedDescription(formData);
        const count = await syncMappedDescriptions();
        setEditingMapping(null);
        toast.success(
          count === 1 ? "Regra salva: 1 transação categorizada." : `Regra salva: ${count} transações categorizadas.`,
        );
      } catch (err) {
        setActionError(errorMessage(err, "Não foi possível atualizar a regra."));
      }
    });
  }

  function handleDelete() {
    if (selected.size === 0) return;
    const label = selected.size === 1 ? "esta regra" : `estas ${selected.size} regras`;
    if (!window.confirm(`Excluir ${label}?`)) return;
    setActionError(null);
    startDelete(async () => {
      try {
        await deleteMappedDescriptions(Array.from(selected));
        clearSelection();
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
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {selected.size > 0 ? (
            <span className="text-sm text-muted-foreground">{selected.size === 1 ? "1 selecionada" : `${selected.size} selecionadas`}</span>
          ) : (
            <AddMappingDialog categories={categories} classes={classes} />
          )}
          <SyncButton />
          {selected.size > 0 && (
            <RowActionsMenu
              onEdit={soleSelectedRow ? () => openEditDialog(soleSelectedRow) : undefined}
              onDelete={handleDelete}
              disabled={isDeleting}
            />
          )}
        </div>
        <div className="flex items-center gap-2">
          <ColumnsMenu columns={COLUMNS} order={columnOrder} hidden={hiddenColumns} onToggle={toggleColumn} onMove={moveColumn} />
        </div>
      </div>
      {actionError && <p className="text-sm text-destructive">{actionError}</p>}

      {mappings.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma regra de descrição ainda.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-0">
                <Checkbox
                  checked={allSelected}
                  indeterminate={someSelected}
                  onCheckedChange={toggleAll}
                  aria-label="Selecionar todas as regras"
                />
              </TableHead>
              {visibleColumns.map((column) => (
                <SortableTableHead key={column.key} href={sortHref(column.key)} active={sortKey === column.key} dir={sortDir} align={column.align}>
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
            {mappings.map((mapping) => (
              <TableRow key={mapping.description} className="group">
                <TableCell>
                  <Checkbox
                    checked={selected.has(mapping.description)}
                    onCheckedChange={() => toggleOne(mapping.description)}
                    aria-label={`Selecionar regra de ${mapping.description}`}
                    className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[checked]:opacity-100 pointer-coarse:opacity-100"
                  />
                </TableCell>
                {visibleColumns.map((column) => (
                  <TableCell key={column.key} className={column.cellClassName}>
                    {renderCell(mapping, column.key)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {editingMapping && (
        <Dialog open={editingMapping !== null} onOpenChange={(open) => !open && setEditingMapping(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar regra</DialogTitle>
            </DialogHeader>
            <form
              id={`edit-mapping-${editingMapping.description}`}
              ref={editFormRef}
              action={(formData) => {
                setActionError(null);
                startSaveEdit(async () => {
                  try {
                    await updateMappedDescription(formData);
                    setEditingMapping(null);
                  } catch (err) {
                    setActionError(errorMessage(err, "Não foi possível atualizar a regra."));
                  }
                });
              }}
              className="flex flex-col gap-4"
            >
              <input type="hidden" name="original_description" value={editingMapping.description} />
              <div className="flex flex-col gap-2">
                <Label htmlFor="description">Descrição</Label>
                <Input
                  id="description"
                  name="description"
                  defaultValue={editingMapping.description}
                  required
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="check_type">Operador</Label>
                <Select name="check_type" defaultValue={editingMapping.check_type}>
                  <SelectTrigger id="check_type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="equal_to">Igual a</SelectItem>
                    <SelectItem value="starts_with">Começa com</SelectItem>
                    <SelectItem value="contains">Contém</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="category_id">Categoria</Label>
                <Select
                  name="category_id"
                  value={editCategoryId}
                  onValueChange={(value) => {
                    setEditCategoryId(value);
                    setEditClassId(null);
                  }}
                >
                  <SelectTrigger id="category_id">
                    <SelectValue placeholder="Selecione uma categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    {pickableCategories(categories, editCategoryId).map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        <CategoryOptionLabel icon={category.icon} name={category.name} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="class_id">Classe</Label>
                <Select
                  name="class_id"
                  value={editClassId}
                  onValueChange={setEditClassId}
                  disabled={!editCategoryId || editClassesForCategory.length === 0}
                >
                  <SelectTrigger id="class_id">
                    <SelectValue
                      placeholder={
                        !editCategoryId
                          ? "Escolha a categoria antes"
                          : editClassesForCategory.length === 0
                            ? "Sem classes"
                            : "Nenhuma"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {editClassesForCategory.map((classItem) => (
                      <SelectItem key={classItem.id} value={classItem.id}>
                        <CategoryOptionLabel icon={classItem.icon} name={classItem.name} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={handleSaveAndSortUnmapped} disabled={isEditBusy}>
                  {isSyncingUnmapped ? "Categorizando…" : "Categorizar pendentes"}
                </Button>
                <Button type="submit" form={`edit-mapping-${editingMapping.description}`} disabled={isEditBusy}>
                  {isSavingEdit ? "Salvando…" : "Salvar"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
