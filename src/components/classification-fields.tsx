"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEFAULT_AUTONOMY, pickableCategories, pickableClasses } from "@/lib/classification";
import { AutonomyOptionLabel } from "@/components/autonomy-icon";
import type { Category, Class, Autonomy } from "@/lib/supabase/types";
import { CategoryOptionLabel } from "@/components/category-icon";

// Never reaches the form: it becomes null as soon as it's picked.
const NONE = "__none__";

// The Category + Class (+ optional Autonomy override) pickers shared by every
// transaction and rule dialog. Posts `category_id`,
// `class_id` and — when `autonomy` is passed — `autonomy` ("default" | "high"
// | "low"; "default" means no override). `clearable` adds an option that
// empties each picker.
export function ClassificationFields({
  categories,
  classes,
  categoryId,
  classId,
  onCategoryChange,
  onClassChange,
  autonomy,
  onAutonomyChange,
  clearable = false,
  classCategoryIds = [],
  autonomyEmptyLabel,
}: {
  categories: Category[];
  classes: Class[];
  categoryId: string | null;
  classId: string | null;
  onCategoryChange: (value: string | null) => void;
  onClassChange: (value: string | null) => void;
  autonomy?: Autonomy | null;
  onAutonomyChange?: (value: Autonomy | null) => void;
  clearable?: boolean;
  // With no category picked, offer the classes that belong to all of these.
  classCategoryIds?: string[];
  // Names the empty autonomy option, "Padrão do subgrupo" by default.
  autonomyEmptyLabel?: string;
}) {
  const categoryOptions = pickableCategories(categories, categoryId);
  const classOptions = categoryId
    ? pickableClasses(classes, categoryId, classId)
    : classCategoryIds.length > 0
      ? pickableClasses(classes, classCategoryIds[0], classId).filter((classItem) =>
          classCategoryIds.every((id) => classItem.category_ids.includes(id)),
        )
      : [];
  const canPickClass = categoryId !== null || classCategoryIds.length > 0;
  const selectedClass = classId ? classes.find((c) => c.id === classId) : undefined;
  const classDefault = selectedClass?.autonomy;

  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="category_id">Grupo</Label>
          <Select
            name="category_id"
            value={categoryId}
            onValueChange={(value) => {
              onCategoryChange(value === NONE ? null : value);
              onClassChange(null);
            }}
          >
            <SelectTrigger id="category_id" className="max-w-full">
              <SelectValue placeholder="Sem grupo" />
            </SelectTrigger>
            <SelectContent>
              {clearable && <SelectItem value={NONE}>Sem grupo</SelectItem>}
              {categoryOptions.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  <CategoryOptionLabel icon={category.icon} name={category.name} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="class_id">Subgrupo</Label>
          <Select
            name="class_id"
            value={classId}
            onValueChange={(value) => onClassChange(value === NONE ? null : value)}
            disabled={!canPickClass || classOptions.length === 0}
          >
            <SelectTrigger id="class_id" className="max-w-full">
              <SelectValue
                placeholder={!canPickClass ? "Escolha o grupo antes" : classOptions.length === 0 ? "Sem subgrupos" : "Nenhum"}
              />
            </SelectTrigger>
            <SelectContent>
              {clearable && <SelectItem value={NONE}>Sem subgrupo</SelectItem>}
              {classOptions.map((classItem) => (
                <SelectItem key={classItem.id} value={classItem.id}>
                  <CategoryOptionLabel icon={classItem.icon} name={classItem.name} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {onAutonomyChange && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="autonomy">Autonomia</Label>
          <Select
            name="autonomy"
            value={autonomy ?? "default"}
            onValueChange={(value) => onAutonomyChange(value === "high" || value === "low" ? value : null)}
          >
            <SelectTrigger id="autonomy">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">
                {autonomyEmptyLabel ?? (
                  <>
                    Padrão do subgrupo (<AutonomyOptionLabel autonomy={classDefault ?? DEFAULT_AUTONOMY} />)
                  </>
                )}
              </SelectItem>
              <SelectItem value="high"><AutonomyOptionLabel autonomy="high" /></SelectItem>
              <SelectItem value="low"><AutonomyOptionLabel autonomy="low" /></SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
    </>
  );
}
