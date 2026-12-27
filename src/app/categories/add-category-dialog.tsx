"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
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
import { IconSwatchPicker } from "@/components/icon-swatch-picker";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { addCategory } from "./actions";
import { TransactionTypeOptionLabel } from "@/components/transaction-type-option-label";
import { errorMessage } from "@/lib/error-message";

// Opened from the Categories & Classes page's "+" menu, which owns `open`.
export function AddCategoryDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [icon, setIcon] = useState(CATEGORY_ICONS[0]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (next) {
          setError(null);
          setIcon(CATEGORY_ICONS[0]);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova categoria</DialogTitle>
        </DialogHeader>
        <form
          id="add-category-form"
          action={async (formData) => {
            try {
              await addCategory(formData);
              onOpenChange(false);
            } catch (err) {
              setError(errorMessage(err, "Não foi possível criar a categoria."));
            }
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">Nome</Label>
            <Input id="name" name="name" required autoFocus />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="kind">Tipo</Label>
            <Select name="kind" defaultValue="expense">
              <SelectTrigger id="kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="expense"><TransactionTypeOptionLabel kind="expense" /></SelectItem>
                <SelectItem value="income"><TransactionTypeOptionLabel kind="income" /></SelectItem>
                <SelectItem value="transfer"><TransactionTypeOptionLabel kind="transfer" /></SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label>Ícone</Label>
            <IconSwatchPicker name="icon" value={icon} onChange={setIcon} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" form="add-category-form">
              Criar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
