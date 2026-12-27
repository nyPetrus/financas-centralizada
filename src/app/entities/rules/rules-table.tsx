"use client";

import { useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { SyncButton } from "@/app/descriptions/sync-button";
import { ColumnsMenu } from "@/components/columns-menu";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { SortableTableHead } from "@/components/sortable-table-head";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useColumnPreferences } from "@/hooks/use-column-preferences";
import { useRowSelection } from "@/hooks/use-row-selection";
import { CHECK_TYPE_LABELS } from "@/lib/check-types";
import { RULE_KIND_LABELS } from "@/lib/entity-rules";
import { errorMessage } from "@/lib/error-message";
import type { EntityRule } from "@/lib/supabase/types";
import { deleteEntityRules } from "./actions";
import { RuleDialog } from "./rule-dialog";
import { type SortKey } from "./sort";

const COLUMNS: { key: SortKey; label: string; cellClassName?: string }[] = [
  { key: "kind", label: "Tipo" },
  { key: "check_type", label: "Operador" },
  { key: "text", label: "Texto", cellClassName: "max-w-64 truncate" },
];

const DEFAULT_COLUMN_ORDER = COLUMNS.map((column) => column.key);
// Hidden by default on phone-width screens (still toggleable via Columns).
const MOBILE_HIDDEN_COLUMNS: SortKey[] = ["check_type"];

export function RulesTable({
  rules,
  sortKey,
  sortDir,
}: {
  rules: EntityRule[];
  sortKey: SortKey;
  sortDir: "asc" | "desc";
}) {
  const [isDeleting, startDelete] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingRule, setEditingRule] = useState<EntityRule | null>(null);
  const { hidden: hiddenColumns, order: columnOrder, toggle: toggleColumn, move: moveColumn } =
    useColumnPreferences<SortKey>("entity-rules-table", DEFAULT_COLUMN_ORDER, MOBILE_HIDDEN_COLUMNS);
  const {
    selected,
    allSelected,
    someSelected,
    toggleAll,
    toggleOne,
    soleSelectedRow,
    clear: clearSelection,
  } = useRowSelection(rules, (rule) => rule.id);

  function sortHref(column: SortKey) {
    const nextDir: "asc" | "desc" = sortKey === column && sortDir === "asc" ? "desc" : "asc";
    return `/entities/rules?${new URLSearchParams({ sort: column, dir: nextDir }).toString()}`;
  }

  function renderCell(rule: EntityRule, key: SortKey) {
    switch (key) {
      case "kind":
        return RULE_KIND_LABELS[rule.kind];
      case "check_type":
        return <Badge variant="secondary">{CHECK_TYPE_LABELS[rule.check_type]}</Badge>;
      case "text":
        return <span title={rule.text}>{rule.text}</span>;
    }
  }

  function handleDelete() {
    const label = selected.size === 1 ? "esta regra" : `estas ${selected.size} regras`;
    if (!window.confirm(`Excluir ${label}? As entidades já criadas continuam.`)) return;
    setActionError(null);
    startDelete(async () => {
      try {
        const result = await deleteEntityRules(Array.from(selected));
        if (!result.error) clearSelection();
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
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {selected.size > 0 ? (
            <span className="text-sm text-muted-foreground">
              {selected.size === 1 ? "1 selecionada" : `${selected.size} selecionadas`}
            </span>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setAdding(true)}
              aria-label="Adicionar regra"
              title="Adicionar regra"
            >
              <PlusIcon />
            </Button>
          )}
          <SyncButton />
          {selected.size > 0 && (
            <RowActionsMenu
              onEdit={soleSelectedRow ? () => setEditingRule(soleSelectedRow) : undefined}
              onDelete={handleDelete}
              disabled={isDeleting}
            />
          )}
        </div>
        <ColumnsMenu columns={COLUMNS} order={columnOrder} hidden={hiddenColumns} onToggle={toggleColumn} onMove={moveColumn} />
      </div>
      {actionError && <p className="text-sm text-destructive">{actionError}</p>}

      {rules.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma regra ainda. Uma regra diz em que parte da descrição está o nome, e o app cria a entidade.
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
                  aria-label="Selecionar todas as regras"
                />
              </TableHead>
              {visibleColumns.map((column) => (
                <SortableTableHead key={column.key} href={sortHref(column.key)} active={sortKey === column.key} dir={sortDir}>
                  {column.label}
                </SortableTableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rules.map((rule) => (
              <TableRow key={rule.id} className="group">
                <TableCell>
                  <Checkbox
                    checked={selected.has(rule.id)}
                    onCheckedChange={() => toggleOne(rule.id)}
                    aria-label={`Selecionar regra ${rule.text}`}
                    className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[checked]:opacity-100 pointer-coarse:opacity-100"
                  />
                </TableCell>
                {visibleColumns.map((column) => (
                  <TableCell key={column.key} className={column.cellClassName}>
                    {renderCell(rule, column.key)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {adding && <RuleDialog onClose={() => setAdding(false)} />}
      {editingRule && <RuleDialog rule={editingRule} onClose={() => setEditingRule(null)} />}
    </div>
  );
}
