"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

// Values the browser refused to store (blocked or full localStorage), kept
// here so the preference still works until the page is reloaded.
const unsaved = new Map<string, string>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Fires only for changes made in other tabs.
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function readLocalStorage(key: string): string | null {
  const value = unsaved.get(key);
  if (value !== undefined) return value;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Saves a value and re-renders every component reading it. */
export function writeLocalStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
  listeners.forEach((notify) => notify());
}

/**
 * The raw string stored under `key`, or null when there is none. Always null
 * during server rendering and hydration, so callers must render their default
 * for null.
 */
export function useLocalStorage(key: string) {
  return useSyncExternalStore(
    subscribe,
    () => readLocalStorage(key),
    () => null,
  );
}
