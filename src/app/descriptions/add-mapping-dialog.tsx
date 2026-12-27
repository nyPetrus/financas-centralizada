"use client";

import { useRef, useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pickableCategories, pickableClasses } from "@/lib/classification";
import type { Category, Class } from "@/lib/supabase/types";
import { addMappedDescription, syncMappedDescriptions } from "./actions";
import { CategoryOptionLabel } from "@/components/category-icon";
import { errorMessage } from "@/lib/error-message";

export function AddMappingDialog({
  categories,
  classes,
  open: openProp,
  onOpenChange: onOpenChangeProp,
  defaultDescription,
  defaultCategoryId,
  defaultClassId,
  showTrigger = true,
}: {
  categories: Category[];
  classes: Class[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultDescription?: string;
  defaultCategoryId?: string | null;
  defaultClassId?: string | null;
  showTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChangeProp ?? setInternalOpen;
  const [error, setError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(defaultCategoryId ?? null);
  const [classId, setClassId] = useState<string | null>(defaultClassId ?? null);
  const [isSyncingUnmapped, startSyncUnmapped] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  const classesForCategory = pickableClasses(classes, categoryId, classId);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setError(null);
      setCategoryId(null);
      setClassId(null);
    }
  }

  function handleCreateAndSortUnmapped() {
    const form = formRef.current;
    if (!form) return;
    if (!form.reportValidity()) return;
    const formData = new FormData(form);
    setError(null);
    startSyncUnmapped(async () => {
      try {
        await addMappedDescription(formData);
        const count = await syncMappedDescriptions();
        setOpen(false);
        toast.success(
          count === 1 ? "Regra criada: 1 transação categorizada." : `Regra criada: ${count} transações categorizadas.`,
        );
      } catch (err) {
        setError(errorMessage(err, "Não foi possível criar a regra."));
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {showTrigger && (
        <DialogTrigger render={<Button variant="ghost" size="icon" aria-label="Adicionar regra" title="Adicionar regra" />}>
          <PlusIcon />
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova regra de descrição</DialogTitle>
        </DialogHeader>
        <form
          id="add-mapping-form"
          ref={formRef}
          action={async (formData) => {
            try {
              await addMappedDescription(formData);
              setOpen(false);
            } catch (err) {
              setError(errorMessage(err, "Não foi possível criar a regra."));
            }
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="description">Descrição</Label>
            <Input
              id="description"
              name="description"
              required
              autoFocus
              placeholder="ex.: mercado"
              defaultValue={defaultDescription}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="check_type">Operador</Label>
            <Select name="check_type" defaultValue="equal_to">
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
              value={categoryId}
              onValueChange={(value) => {
                setCategoryId(value);
                setClassId(null);
              }}
              required
            >
              <SelectTrigger id="category_id">
                <SelectValue placeholder="Selecione uma categoria" />
              </SelectTrigger>
              <SelectContent>
                {pickableCategories(categories, categoryId).map((category) => (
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
              value={classId}
              onValueChange={setClassId}
              disabled={!categoryId || classesForCategory.length === 0}
            >
              <SelectTrigger id="class_id">
                <SelectValue
                  placeholder={
                    !categoryId
                      ? "Escolha a categoria antes"
                      : classesForCategory.length === 0
                        ? "Sem classes"
                        : "Nenhuma"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {classesForCategory.map((classItem) => (
                  <SelectItem key={classItem.id} value={classItem.id}>
                    <CategoryOptionLabel icon={classItem.icon} name={classItem.name} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleCreateAndSortUnmapped} disabled={isSyncingUnmapped}>
              {isSyncingUnmapped ? "Categorizando…" : "Criar e categorizar pendentes"}
            </Button>
            <Button type="submit" form="add-mapping-form" disabled={isSyncingUnmapped}>
              Criar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
