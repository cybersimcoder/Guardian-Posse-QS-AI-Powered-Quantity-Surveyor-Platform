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

type NumericInput = string | number | null | undefined;
export interface PricingTierInput {
  /** Cumulative upper bound; only the final tier must be blank (unlimited). */
  upToGb: NumericInput;
  usdPerGb: NumericInput;
}
export interface BusinessCaseContract {
  storageTiers: PricingTierInput[];
  transferTiers: PricingTierInput[];
  /** Shared monthly minimum across storage and transfer; enter zero for none. */
  committedMinimumUsdPerMonth: NumericInput;
}
export type BusinessCaseInput = Record<BusinessCaseField, NumericInput> & {
  contract?: BusinessCaseContract;
};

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
  billingMode: "simple" | "contract";
  reducedStoredGbMonth: number;
  reducedTransferredGbMonth: number;
  baselineBilledUsdPerMonth: number;
  reducedBilledUsdPerMonth: number;
  reducedVariableUsdPerMonth: number;
  committedMinimumUsdPerMonth: number;
  storedGbMonth: number;
  transferredGbMonth: number;
  reductionPercent: number;
  storageRateUsdPerGbMonth: number;
  transferRateUsdPerGb: number;
  operationsUsdPerMonth: number;
  licenseUsdPerMonth: number;
  /** stored * storageRate + transferred * transferRate (USD/month) */
  baselineVariableUsdPerMonth: number;
  /** Baseline bill minus reduced/expanded bill; negative = added cost. */
  grossAvoidedUsdPerMonth: number;
  /** gross - operations - license */
  netProjectedUsdPerMonth: number;
  outcome: "savings" | "zero" | "expansion";
}

type BusinessCaseErrors = Partial<Record<BusinessCaseField | "volumes" | "result" | "contract", string>>;
export type BusinessCaseOutcome =
  | { ok: true; value: BusinessCaseResult }
  | { ok: false; errors: BusinessCaseErrors };

interface PricingTier { upToGb: number; usdPerGb: number }

function parseTiers(tiers: PricingTierInput[]): PricingTier[] | null {
  if (!Array.isArray(tiers) || tiers.length === 0) return null;
  const result: PricingTier[] = [];
  let previous = 0;
  for (const [index, tier] of tiers.entries()) {
    if (!tier) return null;
    const rate = parse(tier.usdPerGb);
    const bound = parse(tier.upToGb);
    if (typeof rate !== "number" || rate < 0 || rate > BUSINESS_CASE_MAX_INPUT) return null;
    if (index === tiers.length - 1) {
      if (bound !== null) return null;
      result.push({ upToGb: Infinity, usdPerGb: rate });
    } else {
      if (typeof bound !== "number" || bound <= previous || bound > BUSINESS_CASE_MAX_INPUT) return null;
      result.push({ upToGb: bound, usdPerGb: rate });
      previous = bound;
    }
  }
  return result;
}

/** Graduated marginal tiers, not an all-units/volume discount. */
function tierCharge(volume: number, tiers: PricingTier[]): number {
  let previous = 0;
  let charge = 0;
  for (const tier of tiers) {
    charge += Math.max(0, Math.min(volume, tier.upToGb) - previous) * tier.usdPerGb;
    previous = tier.upToGb;
    if (volume <= previous) break;
  }
  return charge;
}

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
  const errors: BusinessCaseErrors = {};
  const v = {} as Record<BusinessCaseField, number>;
  for (const f of BUSINESS_CASE_FIELDS) {
    if (input.contract && (f === "storageRateUsdPerGbMonth" || f === "transferRateUsdPerGb")) {
      v[f] = 0; // Flat rates are unused in explicit contract mode.
      continue;
    }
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
  let storageTiers: PricingTier[] | null = null;
  let transferTiers: PricingTier[] | null = null;
  let minimum = 0;
  if (input.contract) {
    storageTiers = parseTiers(input.contract.storageTiers);
    transferTiers = parseTiers(input.contract.transferTiers);
    const floor = parse(input.contract.committedMinimumUsdPerMonth);
    if (typeof floor !== "number" || floor < 0 || floor > BUSINESS_CASE_MAX_INPUT) {
      errors.contract = "Enter a finite committed minimum from zero to 1e15; use zero for none.";
    } else minimum = floor;
    if (!storageTiers || !transferTiers) {
      errors.contract = "Each schedule needs increasing positive cumulative GB limits, a blank final unlimited limit, and finite nonnegative rates (at most 1e15).";
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  const factor = 1 - v.reductionPercent / 100;
  const reducedStored = v.storedGbMonth * factor;
  const reducedTransferred = v.transferredGbMonth * factor;
  const baseline = storageTiers && transferTiers
    ? tierCharge(v.storedGbMonth, storageTiers) + tierCharge(v.transferredGbMonth, transferTiers)
    : v.storedGbMonth * v.storageRateUsdPerGbMonth + v.transferredGbMonth * v.transferRateUsdPerGb;
  const reduced = storageTiers && transferTiers
    ? tierCharge(reducedStored, storageTiers) + tierCharge(reducedTransferred, transferTiers)
    : baseline * factor;
  const baselineBill = Math.max(minimum, baseline);
  const reducedBill = Math.max(minimum, reduced);
  // Preserve simple-mode arithmetic for existing callers.
  const gross = input.contract ? baselineBill - reducedBill : (baseline * v.reductionPercent) / 100;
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
      billingMode: input.contract ? "contract" : "simple",
      reducedStoredGbMonth: reducedStored,
      reducedTransferredGbMonth: reducedTransferred,
      baselineBilledUsdPerMonth: norm(baselineBill),
      reducedBilledUsdPerMonth: norm(reducedBill),
      reducedVariableUsdPerMonth: norm(reduced),
      committedMinimumUsdPerMonth: minimum,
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
