/**
 * Nucleus for Data Centers — customer-input business-case projection.
 * Pure, browser-only. No defaults, no network. Monthly USD, decimal GB (1 GB = 10^9 bytes).
 * This is a projection from customer-supplied figures, NOT a measured result or a quote.
 */

export type BusinessCaseField =
  | "storedGbMonth"
  | "transferredGbMonth"
  | "reductionPercent"
  | "storageRateUsdPerGbMonth"
  | "transferRateUsdPerGb"
  | "operationsUsdPerMonth"
  | "licenseUsdPerMonth";

export type BusinessCaseInput = Record<BusinessCaseField, string | number | null | undefined>;

export const BUSINESS_CASE_FIELDS: readonly BusinessCaseField[] = [
  "storedGbMonth",
  "transferredGbMonth",
  "reductionPercent",
  "storageRateUsdPerGbMonth",
  "transferRateUsdPerGb",
  "operationsUsdPerMonth",
  "licenseUsdPerMonth",
] as const;

/** Inputs above this magnitude are rejected to keep arithmetic finite and readable. */
export const BUSINESS_CASE_MAX_INPUT = 1e15;

export interface BusinessCaseResult {
  storedGbMonth: number;
  transferredGbMonth: number;
  reductionPercent: number;
  storageRateUsdPerGbMonth: number;
  transferRateUsdPerGb: number;
  operationsUsdPerMonth: number;
  licenseUsdPerMonth: number;
  /** stored * storageRate + transferred * transferRate (USD/month) */
  baselineVariableUsdPerMonth: number;
  /** baseline * reduction/100; negative = added cost from expansion */
  grossAvoidedUsdPerMonth: number;
  /** gross - operations - license */
  netProjectedUsdPerMonth: number;
  outcome: "savings" | "zero" | "expansion";
}

export type BusinessCaseOutcome =
  | { ok: true; value: BusinessCaseResult }
  | { ok: false; errors: Partial<Record<BusinessCaseField | "volumes" | "result", string>> };

function parse(raw: string | number | null | undefined): number | null | "invalid" {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : "invalid";
  const t = raw.trim();
  if (t === "") return null;
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(t)) return "invalid";
  const n = Number(t);
  return Number.isFinite(n) ? n : "invalid";
}

export function computeBusinessCase(input: BusinessCaseInput): BusinessCaseOutcome {
  const errors: Partial<Record<BusinessCaseField | "volumes" | "result", string>> = {};
  const v = {} as Record<BusinessCaseField, number>;
  for (const f of BUSINESS_CASE_FIELDS) {
    const p = parse(input[f]);
    if (p === null) { errors[f] = "Required."; continue; }
    if (p === "invalid") { errors[f] = "Enter a finite number."; continue; }
    if (Math.abs(p) > BUSINESS_CASE_MAX_INPUT) { errors[f] = "Value is too large."; continue; }
    if (f === "reductionPercent") {
      if (p > 100) { errors[f] = "Reduction cannot exceed 100%."; continue; }
    } else if (p < 0) {
      errors[f] = "Must be zero or greater."; continue;
    }
    v[f] = p === 0 ? 0 : p; // normalise -0
  }
  if (!errors.storedGbMonth && !errors.transferredGbMonth && v.storedGbMonth === 0 && v.transferredGbMonth === 0) {
    errors.volumes = "At least one volume must be greater than zero.";
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  const baseline = v.storedGbMonth * v.storageRateUsdPerGbMonth + v.transferredGbMonth * v.transferRateUsdPerGb;
  const gross = (baseline * v.reductionPercent) / 100;
  const net = gross - v.operationsUsdPerMonth - v.licenseUsdPerMonth;
  if (![baseline, gross, net].every(Number.isFinite)) {
    return { ok: false, errors: { result: "Result overflows; reduce the inputs." } };
  }
  const norm = (n: number) => (n === 0 ? 0 : n);
  const netN = norm(net);
  return {
    ok: true,
    value: {
      ...v,
      baselineVariableUsdPerMonth: norm(baseline),
      grossAvoidedUsdPerMonth: norm(gross),
      netProjectedUsdPerMonth: netN,
      outcome: netN > 0 ? "savings" : netN < 0 ? "expansion" : "zero",
    },
  };
}

export function formatSignedUsd(n: number): string {
  const s = Math.abs(n).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}
