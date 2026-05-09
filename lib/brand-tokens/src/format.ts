/**
 * Number / unit formatters — older-eye friendly.
 *
 * - Always inserts thousands separators (12500 → "12,500")
 * - Hides spurious precision (584.0001 → "584")
 * - Returns "—" for non-finite, never "NaN" or "Infinity"
 * - Locale-aware (en-US default to keep regulator-facing reports stable)
 */

const LOCALE = "en-US";

function safe(n: unknown): number | null {
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  return n;
}

export const fmt = {
  /** Generic number with thousands separators and configurable decimals. */
  num(n: unknown, decimals = 0): string {
    const v = safe(n);
    if (v === null) return "—";
    return v.toLocaleString(LOCALE, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  },

  /** Pounds — "584 lb", "12,500 lb". */
  lb(n: unknown, decimals = 0): string {
    const v = safe(n);
    if (v === null) return "—";
    return `${fmt.num(v, decimals)} lb`;
  },

  /** Inches — "0.082 in", "1.250 in". Default 3 dp (engineering). */
  in(n: unknown, decimals = 3): string {
    const v = safe(n);
    if (v === null) return "—";
    return `${fmt.num(v, decimals)} in`;
  },

  /** Feet — "12.5 ft". */
  ft(n: unknown, decimals = 1): string {
    const v = safe(n);
    if (v === null) return "—";
    return `${fmt.num(v, decimals)} ft`;
  },

  /** Percent — "42.1 %", input is a fraction (0–1) OR already-pct number. */
  pct(n: unknown, decimals = 1, alreadyPct = false): string {
    const v = safe(n);
    if (v === null) return "—";
    const out = alreadyPct ? v : v * 100;
    return `${fmt.num(out, decimals)} %`;
  },

  /** PSI — "150 psi". */
  psi(n: unknown, decimals = 0): string {
    const v = safe(n);
    if (v === null) return "—";
    return `${fmt.num(v, decimals)} psi`;
  },

  /** Generic unit — pass any string suffix. */
  unit(n: unknown, unit: string, decimals = 0): string {
    const v = safe(n);
    if (v === null) return "—";
    return `${fmt.num(v, decimals)} ${unit}`;
  },
};
