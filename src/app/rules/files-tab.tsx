"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/error-message";
import type { ClassificationRun, RuleFileKind } from "@/lib/supabase/types";
import { requestBypass, saveRuleFile } from "./claude-actions";
import { UndoBypassButton } from "./undo-bypass-button";

const EXAMPLE = `## Mercado durante a viagem
Se a descrição contém "mercado", a conta é Cartão Viagem e a data é de julho de 2026,
então grupo Lazer e subgrupo Viagens.`;

const FILES = {
  rules: {
    title: "Regras do Claude",
    description:
      "Para as transações novas que a cópia e as regras simples não classificaram. O Claude só preenche campos vazios e só aplica o que está escrito aqui.",
  },
  bypass: {
    title: "Bypass",
    description:
      "Para todas as transações, inclusive as que já têm grupo. O Claude monta uma lista de mudanças, e nada muda até você aprovar.",
  },
};

/** The last answer to a request, in words. Dates are formatted on the server. */
export type RunSummary = Pick<ClassificationRun, "warnings" | "summary"> & { result: string };

export type FilesTabProps = {
  contents: Record<RuleFileKind, string>;
  summaries: Record<RuleFileKind, RunSummary | null>;
  isBypassWaiting: boolean;
  /** The bypass that can be undone. */
  undoable: { id: string; appliedAt: string } | null;
};

/** The two texts with the rules that Claude applies. */
export function FilesTab({ contents, summaries, isBypassWaiting, undoable }: FilesTabProps) {
  return (
    <div className="flex flex-col gap-8">
      <RuleFileEditor kind="rules" saved={contents.rules} summary={summaries.rules} />
      <RuleFileEditor kind="bypass" saved={contents.bypass} summary={summaries.bypass} isWaiting={isBypassWaiting}>
        {undoable && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>Última aplicação: {undoable.appliedAt}.</span>
            <UndoBypassButton runId={undoable.id} />
          </div>
        )}
      </RuleFileEditor>
    </div>
  );
}

function RuleFileEditor({
  kind,
  saved,
  summary,
  isWaiting = false,
  children,
}: {
  kind: RuleFileKind;
  saved: string;
  summary: RunSummary | null;
  isWaiting?: boolean;
  children?: React.ReactNode;
}) {
  const id = useId();
  const [content, setContent] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, startAction] = useTransition();
  const { title, description } = FILES[kind];
  const isChanged = content.trim() !== saved;

  function run(action: () => Promise<{ error: string | null }>, success: string) {
    setError(null);
    startAction(async () => {
      try {
        const result = await action();
        if (result.error) setError(result.error);
        else toast.success(success);
      } catch (err) {
        setError(errorMessage(err, "Não foi possível concluir."));
      }
    });
  }

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-2">
      <h2 id={`${id}-title`} className="font-medium">
        {title}
      </h2>
      <p id={`${id}-description`} className="text-sm text-muted-foreground">
        {description}
      </p>
      <Textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        rows={12}
        placeholder={EXAMPLE}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        className="font-mono"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={isBusy || !isChanged}
          onClick={() => run(() => saveRuleFile(kind, content), `${title}: texto salvo.`)}
        >
          Salvar
        </Button>
        {kind === "bypass" && (
          <Button
            variant="outline"
            disabled={isBusy || isChanged || isWaiting || saved === ""}
            onClick={() => run(requestBypass, "Pedido enviado ao Claude.")}
          >
            Aplicar bypass
          </Button>
        )}
        {isChanged && <span className="text-sm text-muted-foreground">Há mudanças não salvas.</span>}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {summary && <RunSummaryNote {...summary} />}
      {children}
    </section>
  );
}

export function RunSummaryNote({ result, warnings, summary }: RunSummary) {
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <p>{result}</p>
      {warnings.length > 0 && (
        <ul className="list-disc pl-5 text-foreground">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      {summary && <p className="whitespace-pre-line">{summary}</p>}
    </div>
  );
}
