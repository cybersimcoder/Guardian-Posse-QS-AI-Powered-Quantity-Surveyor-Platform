/**
 * useCalcParams — reads URL search params on load, returns a map of key→value.
 * Calculators call this on mount to pre-fill inputs when launched from Guardian QS.
 *
 * Guardian QS encodes project context as query params, e.g.:
 *   /kojie-tools/dcgl-calculator?isotope=C-14&dcglw=5000&measured=2840&projectId=1&projectName=KUMC-SEL
 */
export function useCalcParams(): Record<string, string> {
  try {
    return Object.fromEntries(new URLSearchParams(window.location.search).entries());
  } catch {
    return {};
  }
}

/** Convenience: get a single param with an optional fallback */
export function getCalcParam(key: string, fallback = ""): string {
  try {
    return new URLSearchParams(window.location.search).get(key) ?? fallback;
  } catch {
    return fallback;
  }
}
