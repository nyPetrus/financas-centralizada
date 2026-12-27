import type { CheckType } from "@/lib/supabase/types";

// How texts are compared to transaction descriptions. Free of the database.

export function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

// Names and texts are compared ignoring accents too: "joão" and "joao" are the
// same. Only for comparing; what is stored keeps its accents.
export function comparisonKey(value: string) {
  return normalizeText(value).normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export function textMatches(description: string, text: string, checkType: CheckType) {
  if (checkType === "equal_to") return description === text;
  if (checkType === "starts_with") return description.startsWith(text);
  return description.includes(text);
}
