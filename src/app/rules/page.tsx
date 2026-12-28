import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describeAccounts, describeResults, describeTexts, type RuleNames } from "@/lib/describe-rule";
import { fetchLatestRuns } from "@/lib/supabase/classification-runs";
import { fetchClasses } from "@/lib/supabase/fetch-classes";
import { fetchEntities } from "@/lib/supabase/fetch-entities";
import { fetchAllPages } from "@/lib/supabase/fetch-pages";
import { fetchRules } from "@/lib/supabase/fetch-rules";
import { createClient } from "@/lib/supabase/server";
import type { Account, Category } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import { RunNotices } from "@/components/run-notices";
import { BypassContent, FilesContent } from "./claude-content";
import { EntitiesTable } from "./entities-table";
import { RulesTable } from "./rules-table";
import { ENTITY_SORT_KEYS, parseSortKey, RULE_SORT_KEYS, type SortDir } from "./sort";

type EntityCount = { entity_id: string; transactions: number; uncategorized: number };

// Transactions per entity, and how many of those have no category.
async function fetchEntityCounts(supabase: SupabaseClient) {
  const rows = await fetchAllPages<EntityCount>((from, to) =>
    supabase.from("entity_transaction_counts").select("*").order("entity_id").range(from, to),
  );
  return {
    total: Object.fromEntries(rows.map((row) => [row.entity_id, row.transactions])),
    uncategorized: Object.fromEntries(rows.map((row) => [row.entity_id, row.uncategorized])),
  };
}

const TABS = [
  { href: "/rules", label: "Regras", key: "rules" },
  { href: "/rules?tab=entities", label: "Entidades", key: "entities" },
  { href: "/rules?tab=files", label: "Arquivos", key: "files" },
];

export default async function RulesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; sort?: string; dir?: string; rule?: string }>;
}) {
  const { tab, sort, dir, rule: openRuleId } = await searchParams;
  // The bypass list comes from the "Arquivos" tab.
  const isBypassList = tab === "bypass";
  const activeTab = isBypassList ? "files" : (TABS.find(({ key }) => key === tab)?.key ?? "rules");
  const sortDir: SortDir = dir === "desc" ? "desc" : "asc";

  const supabase = await createClient();
  const rulesPromise = fetchRules(supabase);
  const [rules, entities, categoriesResult, classes, accountsResult, counts, runs] = await Promise.all([
    rulesPromise,
    rulesPromise.then((loaded) => fetchEntities(supabase, loaded)),
    supabase.from("categories").select("*").order("name"),
    fetchClasses(supabase),
    supabase.from("accounts").select("*").order("name"),
    activeTab === "entities" ? fetchEntityCounts(supabase) : null,
    fetchLatestRuns(supabase),
  ]);
  if (categoriesResult.error) throw new Error(categoriesResult.error.message);
  if (accountsResult.error) throw new Error(accountsResult.error.message);
  const categories = (categoriesResult.data ?? []) as Category[];
  const accounts = (accountsResult.data ?? []) as Account[];

  let content;
  if (isBypassList) {
    content = (
      <BypassContent
        supabase={supabase}
        run={runs.bypass}
        accounts={accounts}
        entities={entities}
        categories={categories}
        classes={classes}
      />
    );
  } else if (activeTab === "files") {
    content = <FilesContent supabase={supabase} runs={runs} />;
  } else if (counts) {
    const sortKey = parseSortKey(ENTITY_SORT_KEYS, sort);
    const sorted = [...entities].sort((a, b) => {
      const cmp =
        sortKey === "transactions"
          ? (counts.total[a.id] ?? 0) - (counts.total[b.id] ?? 0)
          : sortKey === "names"
            ? (a.inherited_names[0] ?? "").localeCompare(b.inherited_names[0] ?? "")
            : a.name.localeCompare(b.name);
      return (sortDir === "asc" ? cmp : -cmp) || a.name.localeCompare(b.name);
    });
    content = (
      <EntitiesTable
        entities={sorted}
        rules={rules}
        categories={categories}
        classes={classes}
        transactionCounts={counts.total}
        uncategorizedCounts={counts.uncategorized}
        sortKey={sortKey}
        sortDir={sortDir}
      />
    );
  } else {
    const toMap = (rows: { id: string; name: string }[]) => new Map(rows.map(({ id, name }) => [id, name]));
    const names: RuleNames = {
      accounts: toMap(accounts),
      entities: toMap(entities),
      categories: toMap(categories),
      classes: toMap(classes),
    };
    const sortKey = parseSortKey(RULE_SORT_KEYS, sort);
    const rows = rules
      .map((rule) => ({
        rule,
        description: describeTexts(rule.texts),
        account: describeAccounts(rule, names) ?? "",
        result: describeResults(rule, names),
      }))
      .sort((a, b) => {
        const cmp = a[sortKey].localeCompare(b[sortKey]);
        return (sortDir === "asc" ? cmp : -cmp) || a.description.localeCompare(b.description);
      });
    content = (
      <RulesTable
        // Following a link to another rule opens that one.
        key={openRuleId ?? "list"}
        rows={rows}
        openRuleId={openRuleId ?? null}
        accounts={accounts}
        categories={categories}
        classes={classes}
        entities={entities}
        sortKey={sortKey}
        sortDir={sortDir}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold max-md:text-lg">Regras</h1>
      <nav aria-label="Abas" className="flex gap-4 border-b">
        {TABS.map(({ href, label, key }) => (
          <Link
            key={key}
            href={href}
            aria-current={key === activeTab ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-1 py-2 text-sm",
              key === activeTab
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {!isBypassList && <RunNotices runs={runs} />}
      {content}
    </div>
  );
}
