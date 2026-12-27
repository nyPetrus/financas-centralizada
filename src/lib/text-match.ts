import { CHECK_TYPES } from "@/lib/check-types";
import type { MappedDescription } from "@/lib/supabase/types";

// How texts are compared to transaction descriptions. Free of the database.

export type CheckType = MappedDescription["check_type"];

export function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

// Entity names and texts are compared ignoring accents too: "joão" and "joao"
// are the same entity. Only for comparing; what is stored keeps its accents.
export function comparisonKey(value: string) {
  return normalizeText(value).normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export function textMatches(description: string, text: string, checkType: CheckType) {
  if (checkType === "equal_to") return description === text;
  if (checkType === "starts_with") return description.startsWith(text);
  return description.includes(text);
}

export type Matcher<T> = { text: string; checkType: CheckType; target: T };

// The target of the most specific matcher: the best check type, then the
// longest text. Null when nothing matches. `description` and the texts must
// have been through the same normalization.
export function findBestMatch<T>(description: string, matchers: Matcher<T>[]): T | null {
  let best: Matcher<T> | null = null;
  for (const matcher of matchers) {
    if (!matcher.text || !textMatches(description, matcher.text, matcher.checkType)) continue;
    if (best) {
      const priority = CHECK_TYPES.indexOf(matcher.checkType) - CHECK_TYPES.indexOf(best.checkType);
      if (priority > 0 || (priority === 0 && matcher.text.length <= best.text.length)) continue;
    }
    best = matcher;
  }
  return best?.target ?? null;
}
