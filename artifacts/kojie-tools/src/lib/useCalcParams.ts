import { useState } from "react";

/**
 * useCalcParams — two call signatures:
 *
 * 1. useCalcParams()                    → Record<string, string>  (full params map)
 *    Used by older calculators to pre-fill inputs on mount from Guardian QS links.
 *
 * 2. useCalcParams(key, defaultValue)   → [value, setter]  (React-state tuple)
 *    Used by newer calculators as a drop-in for useState that is also initialised
 *    from the URL search param at page load (enables deep-linking from Guardian QS).
 */
export function useCalcParams(): Record<string, string>;
export function useCalcParams<T extends string>(key: string, defaultValue: T): [T, (v: T) => void];
export function useCalcParams<T extends string>(
  key?: string,
  defaultValue?: T,
): Record<string, string> | [T, (v: T) => void] {
  // ── Overload 1: no args → return full params map ─────────────────────────
  if (key === undefined) {
    try {
      return Object.fromEntries(new URLSearchParams(window.location.search).entries());
    } catch {
      return {};
    }
  }

  // ── Overload 2: (key, default) → useState tuple ──────────────────────────
  // Read the initial value from the URL; fall back to defaultValue.
  const initial = (() => {
    try {
      return (new URLSearchParams(window.location.search).get(key) as T | null) ?? (defaultValue as T);
    } catch {
      return defaultValue as T;
    }
  })();

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const [value, setValue] = useState<T>(initial);
  return [value, setValue];
}

/** Convenience: get a single param with an optional fallback */
export function getCalcParam(key: string, fallback = ""): string {
  try {
    return new URLSearchParams(window.location.search).get(key) ?? fallback;
  } catch {
    return fallback;
  }
}
