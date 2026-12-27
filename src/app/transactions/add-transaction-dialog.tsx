"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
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
import { ClassificationFields } from "@/components/classification-fields";
import { AmountInput, DateInput } from "@/components/locale-inputs";
import { EntityPicker } from "@/components/entity-picker";
import { withEntityDefaults } from "@/lib/classify-transactions";
import type { Account, Category, Class, Autonomy, Entity } from "@/lib/supabase/types";
import { addTransaction } from "./actions";
import { AccountOptionLabel } from "@/components/account-type-icon";

// Local date, not UTC — toISOString() rolls over to tomorrow in the evening in Brazil.
function todayISO() {
  return new Date().toLocaleDateString("en-CA");
}

export function AddTransactionDialog({
  accounts,
  categories,
  classes,
  entities,
}: {
  accounts: Account[];
  categories: Category[];
  classes: Class[];
  entities: Entity[];
}) {
  const [open, setOpen] = useState(false);
  const [entityId, setEntityId] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [autonomy, setAutonomy] = useState<Autonomy | null>(null);

  function handleEntityChange(id: string) {
    const entity = entities.find((e) => e.id === id) ?? null;
    const next = withEntityDefaults({ category_id: categoryId, class_id: classId, autonomy }, entity);
    setEntityId(id);
    setCategoryId(next.category_id);
    setClassId(next.class_id);
    setAutonomy(next.autonomy);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setEntityId("");
          setCategoryId(null);
          setClassId(null);
          setAutonomy(null);
        }
      }}
    >
      <DialogTrigger render={<Button variant="ghost" size="icon" aria-label="Adicionar transação" title="Adicionar transação" />}>
        <PlusIcon />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova transação</DialogTitle>
        </DialogHeader>
        <form
          id="add-transaction-form"
          action={async (formData) => {
            await addTransaction(formData);
            setOpen(false);
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="description">Descrição</Label>
            <Input id="description" name="description" required autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="date">Data</Label>
              <DateInput id="date" name="date" defaultValue={todayISO()} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="amount">Valor</Label>
              <AmountInput id="amount" name="amount" placeholder="-50,00" required />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="account_id">Conta</Label>
            <Select name="account_id" required>
              <SelectTrigger id="account_id">
                <SelectValue placeholder="Selecione uma conta" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    <AccountOptionLabel account={account} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <EntityPicker name="entity_id" entities={entities} value={entityId} onValueChange={handleEntityChange} />
          <ClassificationFields
            categories={categories}
            classes={classes}
            categoryId={categoryId}
            classId={classId}
            onCategoryChange={setCategoryId}
            onClassChange={setClassId}
            autonomy={autonomy}
            onAutonomyChange={setAutonomy}
          />
          <DialogFooter>
            <Button type="submit" form="add-transaction-form">
              Criar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
