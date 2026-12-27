"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ApplyRulesButton } from "@/components/apply-rules-button";
import { AutonomyIcon } from "@/components/autonomy-icon";
import { CategoryIcon } from "@/components/category-icon";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { SortableTableHead } from "@/components/sortable-table-head";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInactiveFilter } from "@/hooks/use-inactive-filter";
import { useRowSelection } from "@/hooks/use-row-selection";
import { AUTONOMY_LABELS } from "@/lib/classification";
import { CONDITION_LABELS } from "@/lib/describe-rule";
import { errorMessage } from "@/lib/error-message";
import { conditionFields } from "@/lib/rules";
import type { Account, Category, Class, Entity, Rule } from "@/lib/supabase/types";
import { comparisonKey } from "@/lib/text-match";
import { deleteRules, setRulesActive } from "./actions";
import { RuleDialog } from "./rule-dialog";
import type { RuleSortKey, SortDir } from "./sort";

export type RuleRow = { rule: Rule; condition: string; result: string };

const COLUMNS: { key: RuleSortKey; label: string }[] = [
  { key: "condition", label: "Se" },
  { key: "result", label: "Então" },
];

// A rule belongs to a field when it checks it or fills it in.
const FIELD_LABELS = { all: "Todos os campos", ...CONDITION_LABELS, autonomy: "Autonomia" };
type FieldFilter = keyof typeof FIELD_LABELS;

function usesField(rule: Rule, field: FieldFilter) {
  if (field === "all") return true;
  if (field === "autonomy") return rule.set_autonomy !== null;
  if (conditionFields(rule).includes(field)) return true;
  return (
    (field === "entity" && rule.entity_action !== "none") ||
    (field === "category" && rule.set_category_id !== null) ||
    (field === "class" && rule.set_class_id !== null)
  );
}

export function RulesTable({
  rows,
  openRuleId,
  accounts,
  categories,
  classes,
  entities,
  sortKey,
  sortDir,
}: {
  rows: RuleRow[];
  /** The rule to open for editing, from a link on a transaction. */
  openRuleId: string | null;
  accounts: Account[];
  categories: Category[];
  classes: Class[];
  entities: Entity[];
  sortKey: RuleSortKey;
  sortDir: SortDir;
}) {
  const router = useRouter();
  const [isBusy, startMutate] = useTransition();
  const [adding, setAdding] = useState(false);
  const [editingRule, setEditingRule] = useState<Rule | null>(
    () => rows.find(({ rule }) => rule.id === openRuleId)?.rule ?? null,
  );
  const [actionError, setActionError] = useState<string | null>(() =>
    openRuleId && !rows.some(({ rule }) => rule.id === openRuleId) ? "Esta regra foi excluída." : null,
  );
  const [query, setQuery] = useState("");
  const [field, setField] = useState<FieldFilter>("all");

  const matchingRows = useMemo(() => {
    const words = comparisonKey(query).split(" ").filter(Boolean);
    return rows.filter(({ rule, condition, result }) => {
      if (!usesField(rule, field)) return false;
      const text = comparisonKey(`${condition} ${result}`);
      return words.every((word) => text.includes(word));
    });
  }, [rows, query, field]);
  const { showInactive, setShowInactive, inactiveCount, visibleRows } = useInactiveFilter(
    matchingRows,
    ({ rule }) => rule.is_active,
  );
  const {
    selected,
    allSelected,
    someSelected,
    toggleAll,
    toggleOne,
    clear: clearSelection,
    selectedRows,
    soleSelectedRow,
  } = useRowSelection(visibleRows, ({ rule }) => rule.id);

  const entitiesById = useMemo(() => new Map(entities.map((item) => [item.id, item])), [entities]);
  const categoriesById = useMemo(() => new Map(categories.map((item) => [item.id, item])), [categories]);
  const classesById = useMemo(() => new Map(classes.map((item) => [item.id, item])), [classes]);

  function sortHref(column: RuleSortKey) {
    const nextDir: SortDir = sortKey === column && sortDir === "asc" ? "desc" : "asc";
    return `/rules?${new URLSearchParams({ sort: column, dir: nextDir })}`;
  }

  function closeEditor() {
    setEditingRule(null);
    clearSelection();
    if (openRuleId) router.replace("/rules", { scroll: false });
  }

  const selectedIds = selectedRows.map(({ rule }) => rule.id);

  function mutate(action: () => Promise<{ error: string | null }>, fallback: string) {
    setActionError(null);
    startMutate(async () => {
      try {
        const { error } = await action();
        if (error) setActionError(error);
        else clearSelection();
      } catch (err) {
        setActionError(errorMessage(err, fallback));
      }
    });
  }

  function handleDelete() {
    const label = selectedIds.length === 1 ? "esta regra" : `estas ${selectedIds.length} regras`;
    if (!window.confirm(`Excluir ${label}? O que já foi preenchido continua como está.`)) return;
    mutate(async () => {
      const result = await deleteRules(selectedIds);
      if (!result.error) toast.success(selectedIds.length === 1 ? "Regra excluída." : "Regras excluídas.");
      return result;
    }, "Não foi possível excluir.");
  }

  function renderIcon(item: { name: string; icon: string } | undefined) {
    return (
      item && (
        <span title={item.name} className="inline-flex shrink-0">
          <CategoryIcon icon={item.icon} className="size-4" />
          <span className="sr-only">{item.name}</span>
        </span>
      )
    );
  }

  function renderResult(rule: Rule) {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
        {rule.entity_action === "set" && (
          <span className="break-words">{entitiesById.get(rule.set_entity_id ?? "")?.name ?? "?"}</span>
        )}
        {rule.entity_action === "name_after" && <span className="text-muted-foreground">o nome que vem depois</span>}
        {rule.entity_action === "ignore" && <span className="text-muted-foreground">não gerar entidade</span>}
        {renderIcon(categoriesById.get(rule.set_category_id ?? ""))}
        {renderIcon(classesById.get(rule.set_class_id ?? ""))}
        {rule.set_autonomy && (
          <span title={AUTONOMY_LABELS[rule.set_autonomy]} className="inline-flex shrink-0">
            <AutonomyIcon autonomy={rule.set_autonomy} className="size-4" />
            <span className="sr-only">{AUTONOMY_LABELS[rule.set_autonomy]}</span>
          </span>
        )}
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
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
              aria-label="Adicionar regra"
              title="Adicionar regra"
            >
              <PlusIcon />
            </Button>
          )}
          <ApplyRulesButton />
          {selectedRows.length > 0 && (
            <RowActionsMenu
              onEdit={soleSelectedRow ? () => setEditingRule(soleSelectedRow.rule) : undefined}
              onDeactivate={
                selectedRows.some(({ rule }) => rule.is_active)
                  ? () => mutate(() => setRulesActive(selectedIds, false), "Não foi possível desativar.")
                  : undefined
              }
              onActivate={
                selectedRows.some(({ rule }) => !rule.is_active)
                  ? () => mutate(() => setRulesActive(selectedIds, true), "Não foi possível ativar.")
                  : undefined
              }
              onDelete={handleDelete}
              disabled={isBusy}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full">
          {inactiveCount > 0 && (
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
          <Select
            value={field}
            onValueChange={(value) => {
              setField(value as FieldFilter);
              clearSelection();
            }}
          >
            <SelectTrigger aria-label="Filtrar por campo" className="w-40">
              <SelectValue>{FIELD_LABELS[field]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(FIELD_LABELS) as FieldFilter[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {FIELD_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              clearSelection();
            }}
            placeholder="Buscar regra…"
            aria-label="Buscar regra"
            className="w-48 max-sm:min-w-0 max-sm:flex-1"
          />
        </div>
      </div>
      {actionError && <p className="text-sm text-destructive">{actionError}</p>}

      {visibleRows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {rows.length === 0 ? "Nenhuma regra ainda." : "Nenhuma regra corresponde a esses filtros."}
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
              {COLUMNS.map(({ key, label }) => (
                <SortableTableHead key={key} href={sortHref(key)} active={sortKey === key} dir={sortDir}>
                  {label}
                </SortableTableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map(({ rule, condition }) => (
              <TableRow key={rule.id} className={rule.is_active ? "group" : "group text-muted-foreground"}>
                <TableCell>
                  <Checkbox
                    checked={selected.has(rule.id)}
                    onCheckedChange={() => toggleOne(rule.id)}
                    aria-label={`Selecionar a regra: ${condition}`}
                    className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[checked]:opacity-100 pointer-coarse:opacity-100"
                  />
                </TableCell>
                {/* A rule only makes sense whole, so its text wraps. */}
                <TableCell className="w-3/5 break-words whitespace-normal">
                  {condition}
                  {!rule.is_active && (
                    <Badge variant="outline" className="ml-2">
                      Inativa
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal">{renderResult(rule)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {(adding || editingRule) && (
        <RuleDialog
          rule={editingRule ?? undefined}
          accounts={accounts}
          categories={categories}
          classes={classes}
          entities={entities}
          onClose={() => {
            setAdding(false);
            closeEditor();
          }}
        />
      )}
    </div>
  );
}
