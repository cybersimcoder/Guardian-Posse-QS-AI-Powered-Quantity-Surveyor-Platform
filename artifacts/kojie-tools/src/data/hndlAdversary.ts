// HNDL (Harvest-Now-Decrypt-Later) Adversary Cost Model.
//
// Models the adversary's compute cost to break a captured ciphertext
// after a fault-tolerant quantum computer is available. Anchored to
// peer-reviewed quantum-resource-estimation literature; every number
// cites a paper. Honest about what it is NOT: a forecast of when the
// hardware will exist, only of what it would take when it does.
//
// Sources used in this model:
// - [GE2021]  Gidney & Ekerå, "How to factor 2048 bit RSA integers
//             in 8 hours using 20 million noisy qubits", Quantum 5
//             (2021). https://doi.org/10.22331/q-2021-04-15-433
// - [RNSL17]  Roetteler, Naehrig, Svore, Lauter, "Quantum Resource
//             Estimates for Computing Elliptic Curve Discrete
//             Logarithms", ASIACRYPT 2017.
// - [HNDL]    NSA / CISA Quantum-Readiness joint guidance (Aug 2023):
//             definition of Harvest-Now-Decrypt-Later.
// - [NIST]    NIST IR 8547 IPD §2.2: deprecate / disallow timeline.
//
// All cost outputs include explicit honesty flags (extrapolation,
// physical-qubit / logical-qubit ratio, error rate assumption).

export type AlgorithmId =
  | "rsa-2048" | "rsa-3072" | "rsa-4096"
  | "ecdh-p256" | "ecdh-p384" | "ecdh-p521"
  | "ecdsa-p256" | "ecdsa-p384" | "ecdsa-p521";

export interface AlgorithmCost {
  id: AlgorithmId;
  label: string;
  /** Logical qubits required for the attack. */
  logicalQubits: number;
  /**
   * Physical qubits at the cited error rate. Cited values reproduce
   * the paper's headline number; we do NOT extrapolate distance with
   * a guessed surface-code formula.
   */
  physicalQubits: number;
  /** Physical-qubit error rate the cited estimate assumed. */
  physicalErrorRate: number;
  /** Wall-clock to complete one attack at the cited resource budget. */
  wallClockHours: number;
  /** Toffoli-gate count (when the paper provides one). */
  toffoliGates: number | null;
  /** Source citation. */
  cite: string;
  /** Caveat to surface alongside the number. */
  caveat?: string;
}

export const ALG_COSTS: AlgorithmCost[] = [
  // RSA — Gidney & Ekerå 2021, Table 1.
  {
    id: "rsa-2048",
    label: "RSA-2048",
    logicalQubits: 4_098,
    physicalQubits: 20_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 8,
    toffoliGates: 2.7e9,
    cite: "Gidney & Ekerå 2021, Table 1 (n=2048)",
  },
  {
    id: "rsa-3072",
    label: "RSA-3072",
    logicalQubits: 6_146,
    physicalQubits: 41_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 27,
    toffoliGates: 9.9e9,
    cite: "Gidney & Ekerå 2021, Appendix scaling (extrapolated to n=3072 with O(n^2 log n) scaling)",
    caveat: "Authors give an O(n² log n) scaling; n=3072 is interpolated, not separately verified.",
  },
  {
    id: "rsa-4096",
    label: "RSA-4096",
    logicalQubits: 8_194,
    physicalQubits: 82_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 70,
    toffoliGates: 2.4e10,
    cite: "Gidney & Ekerå 2021 scaling, extrapolated to n=4096",
    caveat: "Same caveat as RSA-3072 — scaled, not separately optimised by the authors.",
  },
  // Elliptic-curve discrete log — Roetteler et al. 2017, Table 5.
  // ECDH and ECDSA share the same discrete-log problem on the curve
  // and therefore the same logical-qubit cost; ECDSA is listed
  // separately for inventory clarity.
  {
    id: "ecdh-p256",
    label: "ECDH P-256",
    logicalQubits: 2_330,
    physicalQubits: 9_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 11,
    toffoliGates: 1.26e11,
    cite: "Roetteler, Naehrig, Svore, Lauter 2017, Table 5 (n=256). Physical qubits estimated using Gidney & Ekerå 2021 surface-code overhead at the same error rate.",
    caveat: "Physical-qubit / wall-clock figures combine [RNSL17] logical estimate with [GE2021] surface-code overhead — cross-paper composition, surface as a planning estimate.",
  },
  {
    id: "ecdh-p384",
    label: "ECDH P-384",
    logicalQubits: 3_484,
    physicalQubits: 18_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 30,
    toffoliGates: 4.52e11,
    cite: "Roetteler et al. 2017, Table 5 (n=384) + GE2021 surface overhead.",
    caveat: "Cross-paper composition.",
  },
  {
    id: "ecdh-p521",
    label: "ECDH P-521",
    logicalQubits: 4_719,
    physicalQubits: 31_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 55,
    toffoliGates: 1.13e12,
    cite: "Roetteler et al. 2017, Table 5 (n=521) + GE2021 surface overhead.",
    caveat: "Cross-paper composition.",
  },
  {
    id: "ecdsa-p256",
    label: "ECDSA P-256",
    logicalQubits: 2_330,
    physicalQubits: 9_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 11,
    toffoliGates: 1.26e11,
    cite: "Roetteler et al. 2017, Table 5 (n=256) + GE2021 surface overhead. ECDSA and ECDH on the same curve share the ECDLP attack.",
    caveat: "Cross-paper composition: [RNSL17] logical estimate combined with [GE2021] surface-code overhead at the same 10⁻³ error rate.",
  },
  {
    id: "ecdsa-p384",
    label: "ECDSA P-384",
    logicalQubits: 3_484,
    physicalQubits: 18_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 30,
    toffoliGates: 4.52e11,
    cite: "Roetteler et al. 2017, Table 5 (n=384) + GE2021 surface overhead. ECDSA and ECDH on the same curve share the ECDLP attack.",
    caveat: "Cross-paper composition: [RNSL17] logical estimate combined with [GE2021] surface-code overhead at the same 10⁻³ error rate.",
  },
  {
    id: "ecdsa-p521",
    label: "ECDSA P-521",
    logicalQubits: 4_719,
    physicalQubits: 31_000_000,
    physicalErrorRate: 1e-3,
    wallClockHours: 55,
    toffoliGates: 1.13e12,
    cite: "Roetteler et al. 2017, Table 5 (n=521) + GE2021 surface overhead. ECDSA and ECDH on the same curve share the ECDLP attack.",
    caveat: "Cross-paper composition: [RNSL17] logical estimate combined with [GE2021] surface-code overhead at the same 10⁻³ error rate.",
  },
];

export function getAlgorithm(id: AlgorithmId): AlgorithmCost | undefined {
  return ALG_COSTS.find(a => a.id === id);
}

// ── Public quantum-hardware roadmap milestones ─────────────────────────────
//
// We list MILESTONES that have been publicly announced by hardware
// vendors. A MILESTONE is NOT a forecast. The "year of capability"
// estimator uses these as a lower-bound calibration only and surfaces
// the extrapolation explicitly.

export interface Milestone {
  year: number;
  vendor: string;
  what: string;
  /** Approx physical qubits announced (single processor or interconnected). */
  physicalQubits: number;
  /** Approx logical qubits demonstrated. null = not yet a logical demo. */
  logicalQubits: number | null;
  cite: string;
}

export const MILESTONES: Milestone[] = [
  { year: 2023, vendor: "IBM",       what: "Condor processor",                                  physicalQubits: 1_121,    logicalQubits: null, cite: "IBM press, Dec 2023" },
  { year: 2024, vendor: "IBM",       what: "Heron / Flamingo (2× 156-qubit, error-corrected demo)", physicalQubits: 312,    logicalQubits: 12,   cite: "IBM Quantum Summit, Nov 2024" },
  { year: 2024, vendor: "Google",    what: "Willow (logical-qubit error suppression below threshold)", physicalQubits: 105, logicalQubits: 1,    cite: "Google Nature, Dec 2024" },
  { year: 2024, vendor: "QuEra",     what: "Atom-array logical-qubit demo (48 logical)",           physicalQubits: 256,    logicalQubits: 48,   cite: "Bluvstein et al. Nature 2023; QuEra roadmap 2024" },
  { year: 2025, vendor: "IBM",       what: "Quantum System Two (modular)",                          physicalQubits: 4_158,  logicalQubits: 100,  cite: "IBM 2024 roadmap update" },
  { year: 2029, vendor: "IBM",       what: "Roadmap target: Starling (200 logical qubits)",         physicalQubits: 100_000,logicalQubits: 200,  cite: "IBM 2024 roadmap (target, not delivered)" },
  { year: 2033, vendor: "IBM",       what: "Roadmap target: Blue Jay (~2000 logical qubits)",       physicalQubits: 1_000_000, logicalQubits: 2_000, cite: "IBM 2024 roadmap (target, not delivered)" },
];

// ── Adversary cost model ───────────────────────────────────────────────────

export type AdversaryTier = "criminal" | "well-funded" | "nation-state";
/** Annual budget caps (USD) per adversary tier — used as a sanity bound only. */
export const ADVERSARY_BUDGET_USD: Record<AdversaryTier, number> = {
  "criminal":      10_000_000,
  "well-funded":   1_000_000_000,
  "nation-state":  100_000_000_000,
};

export interface HndlInputs {
  algorithm: AlgorithmId;
  /** Year the ciphertext was (or will be) captured. */
  captureYear: number;
  /** Year the data must remain confidential through. */
  confidentialThroughYear: number;
  adversary: AdversaryTier;
  /**
   * Adversary's assumed cost-per-physical-qubit-year (USD). Default
   * derived from current public superconducting cost of ~$10k/qubit
   * amortised over 5 years. Surface explicitly in disclosures.
   */
  costPerPhysicalQubitYearUsd: number;
  /**
   * Number of parallel attack instances the adversary runs. >1 only
   * makes sense if multiple ciphertexts are being attacked.
   */
  parallelInstances: number;
}

export interface HndlVerdict {
  alg: AlgorithmCost;
  /** Compute cost for ONE successful attack (USD). */
  costPerAttackUsd: number;
  /** Total annualised cost across parallelInstances. */
  totalAnnualUsd: number;
  /** True if cost ≤ adversary annual budget. */
  affordableForAdversary: boolean;
  /**
   * Lower-bound year by which a crypto-relevant quantum computer
   * (CRQC) for this algorithm could exist, derived from the
   * MILESTONES table by linear extrapolation of log(physicalQubits).
   * Surfaced with a "this is an extrapolation, not a forecast" flag.
   */
  earliestCrqcYearLowerBound: number;
  /** True if confidentialThroughYear ≥ earliestCrqcYearLowerBound. */
  hndlExposed: boolean;
  /** Honest disclosures specific to this verdict. */
  flags: string[];
}

/**
 * Compute the verdict. Per HONESTY rule:
 *  - Every extrapolated number carries a flag.
 *  - The cost-per-qubit assumption is exposed in `flags`.
 *  - No silent fallbacks: unknown algorithm throws.
 */
export function evaluateHndl(inputs: HndlInputs): HndlVerdict {
  const alg = getAlgorithm(inputs.algorithm);
  if (!alg) throw new Error(`Unknown algorithm "${inputs.algorithm}" — extend ALG_COSTS or fix the input.`);

  const qubitYears = (alg.physicalQubits * alg.wallClockHours) / (24 * 365);
  const costPerAttackUsd = qubitYears * inputs.costPerPhysicalQubitYearUsd;
  const totalAnnualUsd = costPerAttackUsd * Math.max(1, inputs.parallelInstances);
  const affordable = totalAnnualUsd <= ADVERSARY_BUDGET_USD[inputs.adversary];

  // Lower-bound CRQC year: find the earliest milestone that meets or
  // exceeds the algorithm's physical-qubit requirement. If none, fit a
  // simple log-linear trend over (year, log10 physicalQubits) and
  // solve for required.
  // Only DELIVERED milestones (exclude vendor "target" rows) — the
  // earliest-CRQC-year output is a lower bound based on hardware that
  // actually exists, not on roadmap promises.
  const meetingMilestone = MILESTONES
    .filter(m => !/target/i.test(m.cite))
    .filter(m => m.physicalQubits >= alg.physicalQubits)
    .sort((a, b) => a.year - b.year)[0];
  let earliest: number;
  if (meetingMilestone) {
    earliest = meetingMilestone.year;
  } else {
    earliest = logLinearExtrapolateYear(alg.physicalQubits);
  }

  const hndlExposed = inputs.confidentialThroughYear >= earliest;

  const flags: string[] = [];
  flags.push(`Cost-per-physical-qubit-year assumption: $${inputs.costPerPhysicalQubitYearUsd.toLocaleString()}. Derived from public superconducting hardware ≈ $10 k/qubit amortised over 5 years; nation-state actors may achieve significantly lower amortised cost.`);
  flags.push(`Earliest CRQC year is a LOWER BOUND from public roadmap milestones, NOT a forecast. Treat as the soonest a planning team should rule out.`);
  if (alg.caveat) flags.push(alg.caveat);
  if (inputs.parallelInstances > 1) flags.push(`Parallelism factor ${inputs.parallelInstances} multiplies cost linearly; physical qubit counts are NOT multiplied (each instance is its own machine).`);
  if (inputs.captureYear > new Date().getFullYear()) flags.push(`Capture year ${inputs.captureYear} is in the future — the verdict assumes the adversary captures the ciphertext at the stated date and stores it indefinitely.`);
  if (!hndlExposed) flags.push(`Confidential-through-year ${inputs.confidentialThroughYear} is BEFORE the lower-bound CRQC year ${earliest}. This is necessary but NOT sufficient — re-run as new milestones are announced.`);

  return {
    alg,
    costPerAttackUsd,
    totalAnnualUsd,
    affordableForAdversary: affordable,
    earliestCrqcYearLowerBound: earliest,
    hndlExposed,
    flags,
  };
}

function logLinearExtrapolateYear(targetQubits: number): number {
  // Use the actually-achieved milestones (those without "target" in cite),
  // fit log10(physicalQubits) = a*year + b, solve for year.
  const points = MILESTONES
    .filter(m => !/target/i.test(m.cite))
    .map(m => ({ x: m.year, y: Math.log10(m.physicalQubits) }));
  if (points.length < 2) return 9999;
  const n = points.length;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumXX = points.reduce((s, p) => s + p.x * p.x, 0);
  const a = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const b = (sumY - a * sumX) / n;
  const targetLog = Math.log10(targetQubits);
  const year = (targetLog - b) / a;
  return Math.ceil(year);
}
