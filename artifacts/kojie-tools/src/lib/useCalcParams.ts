import { useState } from "react";

/**
 * useCalcParams — reads ALL URL search params on load.
 * Returns a plain key→value map. No React state; safe to call anywhere.
 * Used by older calculators to pre-fill inputs when launched from Guardian QS.
 *
 *   const params = useCalcParams();
 *   // params.isotope, params.projectId, …
 */
export function useCalcParams(): Record<string, string> {
  try {
    return Object.fromEntries(new URLSearchParams(window.location.search).entries());
  } catch {
    return {};
  }
}

/**
 * useCalcParam — single-param state hook (useState initialised from URL).
 * Drop-in replacement for useState that also reads the matching URL search
 * param at first render, enabling deep-linking from Guardian QS.
 *
 *   const [drives, setDrives] = useCalcParam("drives", "4");
 */
export function useCalcParam<T extends string>(key: string, defaultValue: T): [T, (v: T) => void] {
  const initial = (() => {
    try {
      return (new URLSearchParams(window.location.search).get(key) as T | null) ?? defaultValue;
    } catch {
      return defaultValue;
    }
  })();
  return useState<T>(initial);
}

/** Convenience: get a single param with an optional fallback. No React state. */
export function getCalcParam(key: string, fallback = ""): string {
  try {
    return new URLSearchParams(window.location.search).get(key) ?? fallback;
  } catch {
    return fallback;
  }
}
