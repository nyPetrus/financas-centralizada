export const RULE_SORT_KEYS = ["description", "account", "result"] as const;
export type RuleSortKey = (typeof RULE_SORT_KEYS)[number];

export const ENTITY_SORT_KEYS = ["name", "names", "transactions"] as const;
export type EntitySortKey = (typeof ENTITY_SORT_KEYS)[number];

export type SortDir = "asc" | "desc";

/** The sort key in the URL, or the first one. */
export function parseSortKey<K extends string>(keys: readonly K[], value: string | undefined): K {
  return keys.find((key) => key === value) ?? keys[0];
}
