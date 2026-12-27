import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHECK_TYPE_LABELS } from "@/lib/check-types";
import { RULE_KIND_LABELS } from "@/lib/entity-rules";
import { fetchEntityRules } from "@/lib/supabase/classify-pending";
import { createClient } from "@/lib/supabase/server";
import type { EntityRule } from "@/lib/supabase/types";
import { RulesTable } from "./rules-table";
import { isSortKey, type SortKey } from "./sort";

export default async function EntityRulesPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string }>;
}) {
  const { sort: sortParam, dir: dirParam } = await searchParams;
  const sortKey: SortKey = isSortKey(sortParam) ? sortParam : "text";
  const sortDir: "asc" | "desc" = dirParam === "desc" ? "desc" : "asc";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const rules = await fetchEntityRules(supabase, user.id);

  function sortText(rule: EntityRule): string {
    if (sortKey === "kind") return RULE_KIND_LABELS[rule.kind];
    if (sortKey === "check_type") return CHECK_TYPE_LABELS[rule.check_type];
    return rule.text;
  }
  const sortedRules = [...rules].sort((a, b) => {
    const cmp = sortText(a).localeCompare(sortText(b));
    return (sortDir === "asc" ? cmp : -cmp) || a.text.localeCompare(b.text);
  });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 sm:p-6">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          render={<Link href="/entities" />}
          aria-label="Voltar para Entidades"
          title="Voltar para Entidades"
        >
          <ArrowLeftIcon />
        </Button>
        <h1 className="text-2xl font-semibold max-md:text-lg">Regras de entidade</h1>
      </div>

      <RulesTable rules={sortedRules} sortKey={sortKey} sortDir={sortDir} />
    </div>
  );
}
