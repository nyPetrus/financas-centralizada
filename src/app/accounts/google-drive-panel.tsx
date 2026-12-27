"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CloudCheckIcon, CloudIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DriveFile } from "@/lib/google-drive/client";
import {
  disconnectGoogleDrive,
  importAccountFolderFromDrive,
  listGoogleDriveFolderFiles,
  type DriveImportResult,
} from "./google-drive-actions";
import { errorMessage } from "@/lib/error-message";

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

// A minimal, on-demand validation of the Google OAuth + Drive-read flow —
// connect once, then list one folder's files by pasting its link/ID. This
// is parked: no page renders it (see google-drive-conventions).
export function GoogleDrivePanel({
  connected,
  email,
  manualAccounts,
}: {
  connected: boolean;
  email: string | null;
  manualAccounts: { id: string; name: string; google_drive_folder_id: string | null }[];
}) {
  const [isPending, startTransition] = useTransition();
  const [importAccountId, setImportAccountId] = useState(manualAccounts[0]?.id ?? "");
  // Empty means "reuse the folder already linked to the selected account".
  const [importFolderInput, setImportFolderInput] = useState("");
  const [importResult, setImportResult] = useState<DriveImportResult | null>(null);
  const importAccount = manualAccounts.find((account) => account.id === importAccountId);
  const [folderInput, setFolderInput] = useState("");
  const [files, setFiles] = useState<DriveFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleListFiles() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await listGoogleDriveFolderFiles(folderInput);
        setFiles(result);
      } catch (err) {
        setFiles(null);
        setError(errorMessage(err, "Não foi possível listar essa pasta."));
      }
    });
  }

  function handleImport() {
    setError(null);
    setImportResult(null);
    startTransition(async () => {
      try {
        const result = await importAccountFolderFromDrive(importAccountId, importFolderInput);
        if ("error" in result) {
          setError(result.error);
          return;
        }
        setImportResult(result);
        setImportFolderInput("");
      } catch (err) {
        setError(errorMessage(err, "Não foi possível importar do Drive."));
      }
    });
  }

  function handleDisconnect() {
    setError(null);
    startTransition(async () => {
      try {
        await disconnectGoogleDrive();
      } catch (err) {
        setError(errorMessage(err, "Não foi possível desconectar."));
      }
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {connected ? <CloudCheckIcon className="size-4 text-emerald-600" /> : <CloudIcon className="size-4 text-muted-foreground" />}
          <span className="font-medium">Google Drive</span>
          {connected && email && <span className="text-sm text-muted-foreground">Conectado como {email}</span>}
        </div>
        {connected ? (
          <Button variant="outline" size="sm" onClick={handleDisconnect} disabled={isPending}>
            Desconectar
          </Button>
        ) : (
          <Button size="sm" render={<Link href="/api/google-drive/authorize" />}>
            Conectar o Google Drive
          </Button>
        )}
      </div>

      {connected && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Input
              placeholder="Cole o link ou o ID de uma pasta do Google Drive"
              value={folderInput}
              onChange={(e) => setFolderInput(e.target.value)}
              className="flex-1"
            />
            <Button onClick={handleListFiles} disabled={isPending || !folderInput.trim()}>
              {isPending ? "Listando…" : "Listar arquivos"}
            </Button>
          </div>

          <div className="flex flex-col gap-2 border-t pt-3">
            <span className="text-sm font-medium">Importar extratos para uma conta</span>
            {manualAccounts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Adicione uma conta manual para receber a importação.</p>
            ) : (
              <div className="flex items-center gap-2">
                <select
                  value={importAccountId}
                  onChange={(e) => {
                    setImportAccountId(e.target.value);
                    setImportFolderInput("");
                    setImportResult(null);
                  }}
                  className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
                >
                  {manualAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
                <Input
                  placeholder={
                    importAccount?.google_drive_folder_id
                      ? "Pasta vinculada. Cole um novo link para trocar"
                      : "Cole o link ou o ID da pasta do Drive desta conta"
                  }
                  value={importFolderInput}
                  onChange={(e) => setImportFolderInput(e.target.value)}
                  className="flex-1"
                />
                <Button
                  onClick={handleImport}
                  disabled={isPending || !importAccountId || (!importFolderInput.trim() && !importAccount?.google_drive_folder_id)}
                >
                  {isPending ? "Importando…" : "Importar do Drive"}
                </Button>
              </div>
            )}

            {importResult && (
              <div className="flex flex-col gap-1 text-sm">
                <p>
                  {importResult.inserted === 1
                    ? "1 transação nova importada"
                    : `${importResult.inserted} transações novas importadas`}
                  , {importResult.skipped} já {importResult.skipped === 1 ? "existia" : "existiam"}.
                </p>
                {importResult.files.length === 0 && (
                  <p className="text-muted-foreground">Nenhum arquivo .csv encontrado nessa pasta.</p>
                )}
                <ul className="flex flex-col gap-1">
                  {importResult.files.map((file) => (
                    <li key={file.name} className="flex items-center justify-between gap-4">
                      <span className="truncate">{file.name}</span>
                      {file.error ? (
                        <span className="shrink-0 text-destructive">{file.error}</span>
                      ) : (
                        <span className="shrink-0 text-muted-foreground">
                          {file.inserted} de {file.rows} novas
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          {files &&
            (files.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum arquivo encontrado nessa pasta.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {files.map((file) => (
                  <li key={file.id} className="flex items-center justify-between gap-4">
                    <span className="truncate">{file.name}</span>
                    <span className="shrink-0 text-muted-foreground">{formatDateTime(file.modifiedTime)}</span>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}
    </div>
  );
}
