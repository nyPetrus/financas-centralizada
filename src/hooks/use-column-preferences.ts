"use client";

import { useMemo } from "react";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { readLocalStorage, useLocalStorage, writeLocalStorage } from "@/hooks/use-local-storage";

const NONE: readonly never[] = [];

function parseHidden<K extends string>(stored: string | null, fallback: readonly K[]): Set<K> {
  try {
    if (stored) return new Set<K>(JSON.parse(stored));
  } catch {
    // ignore malformed storage
  }
  return new Set(fallback);
}

function parseOrder<K extends string>(stored: string | null, defaultOrder: readonly K[]): K[] {
  try {
    if (stored) {
      const parsed = JSON.parse(stored) as K[];
      // Reconcile against the current column set, so a stored order from
      // before a column was added/removed doesn't drop or lose it.
      const known = parsed.filter((key) => defaultOrder.includes(key));
      const missing = defaultOrder.filter((key) => !known.includes(key));
      return [...known, ...missing];
    }
  } catch {
    // ignore malformed storage
  }
  return [...defaultOrder];
}

/**
 * Per-browser column visibility + order, persisted to localStorage under
 * `${storageKey}-hidden` / `${storageKey}-order`. `storageKey` should be
 * unique per table (e.g. "accounts-table", "transactions-table").
 *
 * On phone-width screens the hidden set is tracked separately (under
 * `${storageKey}-mobile-hidden-columns`) and defaults to `mobileHidden`, so
 * low-priority columns start hidden there without touching the desktop
 * preferences. Order is shared between the two.
 *
 * Pass `defaultOrder` and `mobileHidden` as module-level constants: the
 * returned `hidden`/`order` are memoized on them.
 */
export function useColumnPreferences<K extends string>(
  storageKey: string,
  defaultOrder: readonly K[],
  mobileHidden: readonly K[] = NONE,
) {
  const isMobile = useIsMobile();
  const hiddenStorageKey = isMobile ? `${storageKey}-mobile-hidden-columns` : `${storageKey}-hidden-columns`;
  const orderStorageKey = `${storageKey}-column-order`;

  const hiddenFallback = isMobile ? mobileHidden : NONE;

  const storedHidden = useLocalStorage(hiddenStorageKey);
  const storedOrder = useLocalStorage(orderStorageKey);
  const hidden = useMemo(() => parseHidden<K>(storedHidden, hiddenFallback), [storedHidden, hiddenFallback]);
  const order = useMemo(() => parseOrder(storedOrder, defaultOrder), [storedOrder, defaultOrder]);

  // Both start from the stored value rather than this render's, so several
  // calls in a row compose.
  function toggle(key: K) {
    const next = parseHidden<K>(readLocalStorage(hiddenStorageKey), hiddenFallback);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    writeLocalStorage(hiddenStorageKey, JSON.stringify(Array.from(next)));
  }

  function move(key: K, direction: -1 | 1) {
    const next = parseOrder(readLocalStorage(orderStorageKey), defaultOrder);
    const index = next.indexOf(key);
    const swapWith = index + direction;
    if (index === -1 || swapWith < 0 || swapWith >= next.length) return;
    [next[index], next[swapWith]] = [next[swapWith], next[index]];
    writeLocalStorage(orderStorageKey, JSON.stringify(next));
  }

  return { hidden, order, toggle, move };
}
