"use client";

import { useEffect, useState, useTransition } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { AccountOptionLabel } from "@/components/account-type-icon";
import { ClassificationFields } from "@/components/classification-fields";
import { EntityPicker } from "@/components/entity-picker";
import { MultiPicker, type PickerOption } from "@/components/multi-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CHECK_TYPES, CHECK_TYPE_LABELS } from "@/lib/check-types";
import { errorMessage } from "@/lib/error-message";
import { EMPTY_RULE, normalizeRule, ruleProblem, type RuleInput } from "@/lib/rule-input";
import type { Account, Category, CheckType, Class, Entity, Rule, RuleText } from "@/lib/supabase/types";
import { previewRule, saveRule, type RulePreview } from "./actions";

const PREVIEW_DELAY_MS = 500;
const EMPTY_TEXT: RuleText = { text: "", check_type: "contains" };

// The entity field's options besides the entities themselves.
const NO_ENTITY_OPTION = [{ value: "", label: "Não preencher" }];
const NAME_AFTER = { value: "name_after", label: "O nome que vem depois do texto" };
const IGNORE = { value: "ignore", label: "Não gerar entidade" };
const SPECIAL_OPTIONS = [NAME_AFTER, IGNORE];

const transactionsLabel = (count: number) => (count === 1 ? "1 transação" : `${count} transações`);

/**
 * Creates a rule, or edits `rule` when given, showing how many transactions it
 * would fill in. Mount it only while it's open: its fields start from the
 * props once. `defaults` prefills a new one (a transaction's "Criar regra").
 */
export function RuleDialog({
  rule,
  defaults,
  accounts,
  categories,
  classes,
  entities,
  onClose,
}: {
  rule?: Rule;
  defaults?: Partial<RuleInput>;
  accounts: Account[];
  categories: Category[];
  classes: Class[];
  entities: Entity[];
  onClose: () => void;
}) {
  const [input, setInput] = useState<RuleInput>(() =>
    rule ? pickRuleFields(rule) : { ...EMPTY_RULE, ...defaults },
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSave] = useTransition();

  const change = (changes: Partial<RuleInput>) => setInput((current) => ({ ...current, ...changes }));

  const normalized = normalizeRule(input);
  const problem = ruleProblem(normalized, classes);

  function changeEntity(value: string) {
    const isSpecial = value === NAME_AFTER.value || value === IGNORE.value;
    change({
      entity_action: value === NAME_AFTER.value ? "name_after" : value === IGNORE.value ? "ignore" : value ? "set" : "none",
      set_entity_id: isSpecial || !value ? null : value,
      new_entity: null,
    });
  }

  function save() {
    setError(problem);
    if (problem) return;
    startSave(async () => {
      try {
        const result = await saveRule(input, rule?.id ?? null);
        if (result.error) {
          setError(result.error);
          return;
        }
        toast.success(
          result.filled > 0 ? `Regra salva: preencheu ${transactionsLabel(result.filled)}.` : "Regra salva.",
        );
        onClose();
      } catch (err) {
        setError(errorMessage(err, "Não foi possível salvar a regra."));
      }
    });
  }

  const accountOptions = accounts
    .filter((account) => account.is_active || input.account_ids.includes(account.id))
    .map((account): PickerOption => ({
      value: account.id,
      label: account.name,
      node: <AccountOptionLabel account={account} />,
    }));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{rule ? "Editar regra" : "Nova regra"}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          <fieldset className="flex min-w-0 flex-col gap-4">
            <legend className="mb-2 text-sm font-semibold">Se</legend>
            <div role="group" aria-label="Descrição" className="flex min-w-0 flex-col gap-2">
              <span className="text-sm leading-none font-medium">Descrição</span>
              <TextsEditor texts={input.texts} onChange={(texts) => change({ texts })} />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-sm leading-none font-medium">Conta</span>
              <MultiPicker
                label="Conta"
                options={accountOptions}
                values={input.account_ids}
                onValuesChange={(account_ids) => change({ account_ids })}
                emptyLabel="Todas as contas"
              />
            </div>
          </fieldset>

          <fieldset className="flex min-w-0 flex-col gap-4 border-t pt-4">
            <legend className="float-left text-sm font-semibold">Então</legend>
            <div className="clear-both">
              <EntityPicker
                id="rule-entity"
                entities={entities}
                value={
                  input.entity_action === "name_after" || input.entity_action === "ignore"
                    ? input.entity_action
                    : (input.set_entity_id ?? "")
                }
                onValueChange={changeEntity}
                extraOptions={NO_ENTITY_OPTION}
                lastOptions={SPECIAL_OPTIONS}
                newName={input.new_entity}
                onCreate={(new_entity) => change({ entity_action: "set", set_entity_id: null, new_entity })}
              />
            </div>
            <ClassificationFields
              categories={categories}
              classes={classes}
              categoryId={input.set_category_id}
              classId={input.set_class_id}
              onCategoryChange={(set_category_id) => change({ set_category_id })}
              onClassChange={(set_class_id) => change({ set_class_id })}
              autonomy={input.set_autonomy}
              onAutonomyChange={(set_autonomy) => change({ set_autonomy })}
              clearable
              emptyLabel="Não preencher"
            />
          </fieldset>

          <Preview input={normalized} ruleId={rule?.id ?? null} problem={problem} />

          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Only the rule's own fields: the row also carries columns such as its key.
function pickRuleFields(source: Rule): RuleInput {
  const picked = { ...EMPTY_RULE };
  for (const key of Object.keys(EMPTY_RULE) as (keyof RuleInput)[]) {
    if (key in source) Object.assign(picked, { [key]: source[key as keyof typeof source] });
  }
  return picked;
}

// One line per text, always with at least one to type in.
function TextsEditor({ texts, onChange }: { texts: RuleText[]; onChange: (texts: RuleText[]) => void }) {
  const rows = texts.length > 0 ? texts : [EMPTY_TEXT];
  const setRow = (index: number, changes: Partial<RuleText>) =>
    onChange(rows.map((row, other) => (other === index ? { ...row, ...changes } : row)));

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-2">
          <Select
            value={row.check_type}
            onValueChange={(check_type) => check_type && setRow(index, { check_type: check_type as CheckType })}
          >
            <SelectTrigger className="w-32 shrink-0" aria-label={`Operador do texto ${index + 1}`}>
              <SelectValue>{CHECK_TYPE_LABELS[row.check_type]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {CHECK_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {CHECK_TYPE_LABELS[type]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={row.text}
            onChange={(event) => setRow(index, { text: event.target.value })}
            placeholder={index === 0 ? "ex.: mercado" : "ou este texto"}
            aria-label={`Texto ${index + 1}`}
          />
          {rows.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onChange(rows.filter((_, other) => other !== index))}
              aria-label={`Remover texto ${index + 1}`}
              title={`Remover texto ${index + 1}`}
            >
              <XIcon />
            </Button>
          )}
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onChange([...rows, EMPTY_TEXT])}
        className="self-start"
      >
        <PlusIcon />
        Ou outro texto
      </Button>
    </div>
  );
}

function previewText({ filled, newEntities }: RulePreview) {
  if (filled === 0) return "Não preenche nenhuma transação agora. Vale para as próximas.";
  const created = newEntities === 1 ? ", com 1 entidade nova" : `, com ${newEntities} entidades novas`;
  return `Preenche ${transactionsLabel(filled)}${newEntities > 0 ? created : ""}.`;
}

function Preview({ input, ruleId, problem }: { input: RuleInput; ruleId: string | null; problem: string | null }) {
  const [loaded, setLoaded] = useState<{ key: string; text: string } | null>(null);
  const key = JSON.stringify(input);

  useEffect(() => {
    if (problem) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let text: string;
      try {
        text = previewText(await previewRule(JSON.parse(key) as RuleInput, ruleId));
      } catch (err) {
        text = errorMessage(err, "Não foi possível montar a prévia.");
      }
      if (!cancelled) setLoaded({ key, text });
    }, PREVIEW_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, ruleId, problem]);

  return (
    <p aria-live="polite" className="border-t pt-4 text-sm text-muted-foreground">
      {problem ?? (loaded?.key === key ? loaded.text : "Contando as transações…")}
    </p>
  );
}
