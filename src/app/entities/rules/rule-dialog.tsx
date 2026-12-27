"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CHECK_TYPES, CHECK_TYPE_LABELS } from "@/lib/check-types";
import { RULE_KIND_LABELS } from "@/lib/entity-rules";
import { errorMessage } from "@/lib/error-message";
import type { EntityRule } from "@/lib/supabase/types";
import { previewEntityRule, saveEntityRule, type PreviewRow } from "./actions";

const RULE_KINDS = Object.keys(RULE_KIND_LABELS) as EntityRule["kind"][];
const PREVIEW_DELAY_MS = 400;

function outcomeLabel(row: PreviewRow) {
  switch (row.outcome) {
    case "new":
      return "Vira entidade";
    case "existing":
      return row.entityName ? `Entra em ${row.entityName}` : "Entra na que já existe";
    case "waiting":
      return "Espera a 2ª transação";
    case "inactive":
      return "Entidade inativa";
    case "ignored":
      return "Fica sem entidade";
  }
}

type Preview = { key: string; rows: PreviewRow[]; error: string | null };

/**
 * Creates a rule, or edits `rule` when given, showing what it finds before
 * saving. Mount it only while it's open: its fields start from the props once.
 */
export function RuleDialog({ rule, onClose }: { rule?: EntityRule; onClose: () => void }) {
  const ruleId = rule?.id;
  const [kind, setKind] = useState<EntityRule["kind"]>(rule?.kind ?? "name_after");
  const [checkType, setCheckType] = useState<EntityRule["check_type"]>(rule?.check_type ?? "starts_with");
  const [text, setText] = useState(rule?.text ?? "");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSave] = useTransition();

  const hasText = text.trim() !== "";
  const previewKey = JSON.stringify([kind, checkType, text]);
  const isPreviewCurrent = preview?.key === previewKey;

  useEffect(() => {
    if (!hasText) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let next: Preview;
      try {
        next = { key: previewKey, rows: await previewEntityRule({ kind, text, check_type: checkType }, ruleId), error: null };
      } catch (err) {
        next = { key: previewKey, rows: [], error: errorMessage(err, "Não foi possível montar a prévia.") };
      }
      if (!cancelled) setPreview(next);
    }, PREVIEW_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasText, previewKey, kind, checkType, text, ruleId]);

  function save() {
    setError(null);
    startSave(async () => {
      try {
        const result = await saveEntityRule({ kind, text, check_type: checkType }, ruleId);
        if (result.error) setError(result.error);
        else onClose();
      } catch (err) {
        setError(errorMessage(err, "Não foi possível salvar a regra."));
      }
    });
  }

  const newCount = preview?.rows.filter((row) => row.outcome === "new").length ?? 0;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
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
          <div className="flex flex-col gap-2">
            <Label htmlFor="rule-kind">Tipo</Label>
            <Select value={kind} onValueChange={(value) => value && setKind(value as EntityRule["kind"])}>
              <SelectTrigger id="rule-kind" className="w-full">
                <SelectValue>{RULE_KIND_LABELS[kind]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {RULE_KINDS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {RULE_KIND_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="rule-text">Texto da descrição</Label>
            <div className="flex items-center gap-2">
              {kind === "ignore" && (
                <Select
                  value={checkType}
                  onValueChange={(value) => value && setCheckType(value as EntityRule["check_type"])}
                >
                  <SelectTrigger className="w-32 shrink-0" aria-label="Operador">
                    <SelectValue>{CHECK_TYPE_LABELS[checkType]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {CHECK_TYPES.map((option) => (
                      <SelectItem key={option} value={option}>
                        {CHECK_TYPE_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Input
                id="rule-text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={kind === "name_after" ? "ex.: compra no débito|" : "ex.: meu nome"}
                required
                autoFocus
              />
            </div>
          </div>

          {hasText && (
            <section aria-label="Prévia" aria-live="polite" className="flex flex-col gap-2">
              {!isPreviewCurrent ? (
                <p className="text-sm text-muted-foreground">Montando a prévia…</p>
              ) : preview.error ? (
                <p className="text-sm text-destructive">{preview.error}</p>
              ) : preview.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum nome encontrado nas transações sem entidade.</p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    {preview.rows.length === 1 ? "1 nome encontrado" : `${preview.rows.length} nomes encontrados`}
                    {kind === "name_after" && (newCount === 1 ? ", 1 vira entidade" : `, ${newCount} viram entidade`)}
                  </p>
                  <ul className="max-h-60 divide-y overflow-y-auto rounded-md border text-sm">
                    {preview.rows.map((row) => (
                      <li key={row.name} className="flex items-center gap-3 px-3 py-2">
                        <span className="min-w-0 flex-1 truncate" title={row.name}>
                          {row.name}
                        </span>
                        <span className="shrink-0 text-muted-foreground" title="Transações sem entidade com este nome">
                          {row.count}
                        </span>
                        <span
                          className={`w-40 shrink-0 truncate text-right ${row.outcome === "new" ? "font-medium" : "text-muted-foreground"}`}
                          title={outcomeLabel(row)}
                        >
                          {outcomeLabel(row)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          <p className="text-sm text-muted-foreground">
            Salvar não muda nenhuma transação. A regra vale na próxima sincronização, importação ou em &quot;Aplicar
            regras&quot;.
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Salvando…" : rule ? "Salvar" : "Criar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
