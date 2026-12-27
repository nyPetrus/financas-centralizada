"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { AccountOptionLabel } from "@/components/account-type-icon";
import { CategoryOptionLabel } from "@/components/category-icon";
import { ClassificationFields } from "@/components/classification-fields";
import { EntityPicker } from "@/components/entity-picker";
import { AmountInput, DateInput } from "@/components/locale-inputs";
import { MultiPicker, type PickerOption } from "@/components/multi-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CHECK_TYPES, CHECK_TYPE_LABELS } from "@/lib/check-types";
import { CONDITION_LABELS } from "@/lib/describe-rule";
import { errorMessage } from "@/lib/error-message";
import { isoToBRDate } from "@/lib/locale-format";
import { EMPTY_RULE, normalizeRule, ruleProblem, type RuleInput } from "@/lib/rule-input";
import { conditionFields, type ConditionField } from "@/lib/rules";
import type { Account, Category, CheckType, Class, Entity, Rule, RuleText } from "@/lib/supabase/types";
import { previewRule, saveRule, type RulePreview } from "./actions";

const PREVIEW_DELAY_MS = 500;
// The order "Adicionar condição" offers them in.
const FIELD_ORDER: ConditionField[] = ["description", "entity", "account", "amount", "date", "category", "class"];

// What removing a condition puts back.
const EMPTY_CONDITION: Record<ConditionField, Partial<RuleInput>> = {
  description: { texts: [] },
  entity: { entity_ids: [] },
  account: { account_ids: [] },
  category: { category_ids: [] },
  class: { class_ids: [] },
  amount: { direction: null, amount_op: null, amount: null, amount_max: null },
  date: { date_from: null, date_to: null },
};

const AMOUNT_OPTIONS = {
  any: "Qualquer valor",
  equal_to: "Igual a",
  greater_than: "Maior que",
  less_than: "Menor que",
  between: "Entre",
};
const DIRECTION_OPTIONS = { any: "Entradas e saídas", in: "Só entradas", out: "Só saídas" };

const ENTITY_OPTIONS = {
  none: "Não preencher",
  set: "Uma da lista",
  new: "Uma nova",
  name_after: "O nome que vem depois do texto",
  ignore: "Não gerar entidade",
};
type EntityOption = keyof typeof ENTITY_OPTIONS;

const EMPTY_TEXT: RuleText = { text: "", check_type: "contains" };

const transactionsLabel = (count: number) => (count === 1 ? "1 transação" : `${count} transações`);

function OptionSelect<K extends string>({
  options,
  value,
  onChange,
  label,
  id,
  className = "w-full",
}: {
  options: Record<K, string>;
  value: K;
  onChange: (value: K) => void;
  label?: string;
  id?: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => next && onChange(next as K)}>
      <SelectTrigger id={id} className={className} aria-label={label}>
        <SelectValue>{options[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(options) as K[]).map((key) => (
          <SelectItem key={key} value={key}>
            {options[key]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Creates a rule, or edits `rule` when given, showing what it would do before
 * saving. Mount it only while it's open: its fields start from the props once.
 * `defaults` prefills a new one (a transaction's "Criar regra").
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
  const [fields, setFields] = useState<ConditionField[]>(() => {
    const used = conditionFields(input);
    return used.length > 0 ? FIELD_ORDER.filter((field) => used.includes(field)) : ["description"];
  });
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSave] = useTransition();

  const change = (changes: Partial<RuleInput>) => setInput((current) => ({ ...current, ...changes }));

  function removeField(field: ConditionField) {
    setFields((current) => current.filter((other) => other !== field));
    change(EMPTY_CONDITION[field]);
  }

  const normalized = normalizeRule(input);
  const filledFields = conditionFields(normalized);
  // Saving without it would make the rule wider than it looks.
  const emptyField = filledFields.length > 0 && fields.find((field) => !filledFields.includes(field));
  const problem = emptyField
    ? `Preencha a condição ${CONDITION_LABELS[emptyField]}, ou remova-a.`
    : ruleProblem(normalized, classes);
  const entityOption: EntityOption =
    input.entity_action === "set" && input.new_entity !== null ? "new" : input.entity_action;

  function changeEntityOption(option: EntityOption) {
    change({
      entity_action: option === "new" ? "set" : option,
      set_entity_id: option === "set" ? input.set_entity_id : null,
      new_entity: option === "new" ? "" : null,
    });
  }

  function save(classify: boolean) {
    setError(problem);
    if (problem) return;
    startSave(async () => {
      try {
        const result = await saveRule(input, rule?.id ?? null, classify);
        if (result.error) {
          setError(result.error);
          return;
        }
        const saved = rule ? "Regra salva" : "Regra criada";
        toast.success(result.filled === null ? `${saved}.` : `${saved}: preencheu ${transactionsLabel(result.filled)}.`);
        onClose();
      } catch (err) {
        setError(errorMessage(err, "Não foi possível salvar a regra."));
      }
    });
  }

  const pickable = {
    accounts: accounts
      .filter((account) => account.is_active || input.account_ids.includes(account.id))
      .map((account): PickerOption => ({
        value: account.id,
        label: account.name,
        node: <AccountOptionLabel account={account} />,
      })),
    entities: entities
      .filter((entity) => entity.is_active || input.entity_ids.includes(entity.id))
      .map((entity): PickerOption => ({ value: entity.id, label: entity.name })),
    categories: categories
      .filter((category) => category.is_active || input.category_ids.includes(category.id))
      .map((category): PickerOption => ({
        value: category.id,
        label: category.name,
        node: <CategoryOptionLabel icon={category.icon} name={category.name} />,
      })),
    classes: classes
      .filter((item) => item.is_active || input.class_ids.includes(item.id))
      .map((item): PickerOption => ({
        value: item.id,
        label: item.name,
        node: <CategoryOptionLabel icon={item.icon} name={item.name} />,
      })),
  };

  const editors: Record<ConditionField, ReactNode> = {
    description: <TextsEditor texts={input.texts} onChange={(texts) => change({ texts })} />,
    entity: (
      <MultiPicker
        label="Entidade"
        options={pickable.entities}
        values={input.entity_ids}
        onValuesChange={(entity_ids) => change({ entity_ids })}
      />
    ),
    account: (
      <MultiPicker
        label="Conta"
        options={pickable.accounts}
        values={input.account_ids}
        onValuesChange={(account_ids) => change({ account_ids })}
      />
    ),
    category: (
      <MultiPicker
        label="Grupo"
        options={pickable.categories}
        values={input.category_ids}
        onValuesChange={(category_ids) => change({ category_ids })}
      />
    ),
    class: (
      <MultiPicker
        label="Subgrupo"
        options={pickable.classes}
        values={input.class_ids}
        onValuesChange={(class_ids) => change({ class_ids })}
      />
    ),
    amount: (
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <OptionSelect
            label="Comparação do valor"
            options={AMOUNT_OPTIONS}
            value={input.amount_op ?? "any"}
            onChange={(option) =>
              change({
                amount_op: option === "any" ? null : option,
                amount: option === "any" ? null : input.amount,
                amount_max: option === "between" ? input.amount_max : null,
              })
            }
          />
          <OptionSelect
            label="Entradas ou saídas"
            options={DIRECTION_OPTIONS}
            value={input.direction ?? "any"}
            onChange={(option) => change({ direction: option === "any" ? null : option })}
          />
        </div>
        {input.amount_op && (
          <div className="flex items-center gap-2">
            <AmountInput
              aria-label={input.amount_op === "between" ? "Menor valor" : "Valor"}
              placeholder="50,00"
              defaultValue={input.amount}
              // The sign is a separate choice.
              onValueChange={(value) => change({ amount: value === null ? null : Math.abs(value) })}
            />
            {input.amount_op === "between" && (
              <>
                <span className="text-muted-foreground">e</span>
                <AmountInput
                  aria-label="Maior valor"
                  placeholder="100,00"
                  defaultValue={input.amount_max}
                  onValueChange={(value) => change({ amount_max: value === null ? null : Math.abs(value) })}
                />
              </>
            )}
          </div>
        )}
      </div>
    ),
    date: (
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="rule-date-from" className="text-xs text-muted-foreground">
            A partir de
          </Label>
          <DateInput
            id="rule-date-from"
            defaultValue={input.date_from ?? undefined}
            onValueChange={(date_from) => change({ date_from })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="rule-date-to" className="text-xs text-muted-foreground">
            Até
          </Label>
          <DateInput
            id="rule-date-to"
            defaultValue={input.date_to ?? undefined}
            onValueChange={(date_to) => change({ date_to })}
          />
        </div>
      </div>
    ),
  };
  const unusedFields = FIELD_ORDER.filter((field) => !fields.includes(field));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{rule ? "Editar regra" : "Nova regra"}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save(false);
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          <fieldset className="flex min-w-0 flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">Se</legend>
            {fields.map((field, index) => (
              <div key={field} role="group" aria-label={CONDITION_LABELS[field]} className="flex min-w-0 flex-col gap-1.5">
                <div className="flex h-6 items-center justify-between">
                  <span className="text-sm font-medium">
                    {index > 0 && <span className="font-normal text-muted-foreground">e </span>}
                    {CONDITION_LABELS[field]}
                  </span>
                  {fields.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => removeField(field)}
                      aria-label={`Remover a condição ${CONDITION_LABELS[field]}`}
                      title={`Remover a condição ${CONDITION_LABELS[field]}`}
                    >
                      <XIcon />
                    </Button>
                  )}
                </div>
                {editors[field]}
              </div>
            ))}
            {unusedFields.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className="self-start" />}>
                  <PlusIcon />
                  Adicionar condição
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {unusedFields.map((field) => (
                    <DropdownMenuItem key={field} onClick={() => setFields((current) => [...current, field])}>
                      {CONDITION_LABELS[field]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </fieldset>

          <fieldset className="flex min-w-0 flex-col gap-3 border-t pt-4">
            <legend className="float-left text-sm font-semibold">Então</legend>
            <div className="clear-both flex flex-col gap-2">
              <Label htmlFor="rule-entity-action">Entidade</Label>
              <OptionSelect
                id="rule-entity-action"
                options={ENTITY_OPTIONS}
                value={entityOption}
                onChange={changeEntityOption}
              />
              {entityOption === "set" && (
                <EntityPicker
                  id="rule-entity"
                  hideLabel
                  entities={entities}
                  value={input.set_entity_id ?? ""}
                  onValueChange={(id) => change({ set_entity_id: id || null })}
                  extraOptions={CHOOSE_ENTITY}
                />
              )}
              {entityOption === "new" && (
                <Input
                  value={input.new_entity ?? ""}
                  onChange={(event) => change({ new_entity: event.target.value })}
                  placeholder="Nome da entidade"
                  aria-label="Nome da entidade nova"
                />
              )}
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
              classCategoryIds={input.category_ids}
              emptyLabel="Não preencher"
            />
          </fieldset>

          <Preview input={normalized} ruleId={rule?.id ?? null} problem={problem} />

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
              {rule ? "Salvar e classificar pendentes" : "Criar e classificar pendentes"}
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Salvando…" : rule ? "Salvar" : "Criar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const CHOOSE_ENTITY = [{ value: "", label: "Escolher…" }];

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
          <OptionSelect<CheckType>
            className="w-32 shrink-0"
            label={`Operador do texto ${index + 1}`}
            options={CHECK_OPTIONS}
            value={row.check_type}
            onChange={(check_type) => setRow(index, { check_type })}
          />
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

const CHECK_OPTIONS = Object.fromEntries(CHECK_TYPES.map((type) => [type, CHECK_TYPE_LABELS[type]])) as Record<
  CheckType,
  string
>;

const money = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Preview({ input, ruleId, problem }: { input: RuleInput; ruleId: string | null; problem: string | null }) {
  const [loaded, setLoaded] = useState<{ key: string; preview: RulePreview | null; error: string | null } | null>(null);
  const key = JSON.stringify(input);

  useEffect(() => {
    if (problem) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let next: { key: string; preview: RulePreview | null; error: string | null };
      try {
        next = { key, preview: await previewRule(JSON.parse(key) as RuleInput, ruleId), error: null };
      } catch (err) {
        next = { key, preview: null, error: errorMessage(err, "Não foi possível montar a prévia.") };
      }
      if (!cancelled) setLoaded(next);
    }, PREVIEW_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, ruleId, problem]);

  const current = !problem && loaded?.key === key ? loaded : null;
  const preview = current?.preview;

  return (
    <section aria-label="Prévia" aria-live="polite" className="flex min-w-0 flex-col gap-2 border-t pt-4 text-sm">
      {problem ? (
        <p className="text-muted-foreground">{problem}</p>
      ) : !current ? (
        <p className="text-muted-foreground">Montando a prévia…</p>
      ) : !preview ? (
        <p className="text-destructive">{current.error}</p>
      ) : preview.found === 0 ? (
        <p className="text-muted-foreground">Nenhuma transação encontrada. A regra vale para as próximas.</p>
      ) : (
        <>
          <p>
            {preview.found === 1 ? "Encontra 1 transação" : `Encontra ${preview.found} transações`}:{" "}
            <strong className="font-medium">
              {preview.filled === 1 ? "1 seria preenchida" : `${preview.filled} seriam preenchidas`}
            </strong>
            {preview.newEntities > 0 &&
              (preview.newEntities === 1 ? ", com 1 entidade nova" : `, com ${preview.newEntities} entidades novas`)}
            {preview.found > preview.filled && (
              <span className="text-muted-foreground">
                . {preview.found - preview.filled === 1 ? "1 fica" : `${preview.found - preview.filled} ficam`} como{" "}
                {preview.found - preview.filled === 1 ? "está" : "estão"}, porque já{" "}
                {preview.found - preview.filled === 1 ? "tem" : "têm"} os campos preenchidos ou outra regra vence
              </span>
            )}
            .
          </p>
          {preview.rows.length > 0 && (
            <ul className="max-h-48 divide-y overflow-y-auto rounded-md border">
              {preview.rows.map((row) => (
                <li key={row.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="shrink-0 text-muted-foreground">{isoToBRDate(row.date.slice(0, 10))}</span>
                  <span className="min-w-0 flex-1 truncate" title={row.description}>
                    {row.description}
                    {row.entity && <span className="text-muted-foreground"> → {row.entity}</span>}
                  </span>
                  <span className="shrink-0">{money.format(row.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {preview.filled > preview.rows.length && (
            <p className="text-muted-foreground">Mostrando as {preview.rows.length} mais recentes.</p>
          )}
        </>
      )}
    </section>
  );
}
