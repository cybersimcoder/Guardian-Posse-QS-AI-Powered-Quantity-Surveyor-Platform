/**
 * MARSSIM Wilcoxon Rank Sum primitives.
 *
 * For a single radionuclide, raw concentrations can be ranked after adding
 * DCGL_W to each reference result. For multiple unrelated radionuclides,
 * MARSSIM first forms a location-level unity-rule value:
 *
 *   T = Σ(C_i / DCGL_i)
 *
 * The WRS test then compares survey T values with reference T values adjusted
 * by the unity-rule DCGL of 1.0.
 */

export interface MarssimWrsInput {
  dcglW: number;
  reference: number[];
  survey: number[];
}

export type WrsCriticalSource =
  | "appendix-table-exact"
  | "conditional-permutation-exact"
  | "equation-i-2-no-ties"
  | "equation-i-3-tie-corrected";

export interface RankedWrsValue {
  value: number;
  type: "R" | "S";
  rank: number;
  id?: string;
}

export interface MarssimWrsResult {
  reference: number[];
  adjustedReference: number[];
  survey: number[];
  W_r: number;
  W_s: number;
  W_critical: number;
  criticalSource: WrsCriticalSource;
  Z: number;
  Z_critical: number;
  mu_W: number;
  sigma_W: number;
  pValue: number;
  pass: boolean;
  rejectNull: boolean;
  n: number;
  m: number;
  N: number;
  rankSumCheck: number;
  expectedRankSum: number;
  tieGroupSizes: number[];
  ranked: RankedWrsValue[];
}

export interface MultiNuclideWrsInput extends MarssimWrsInput {
  nuclide: string;
}

export interface MultiNuclideWrsResult {
  nuclide: string;
  dcglW: number;
  result: MarssimWrsResult | null;
  error?: string;
}

export interface MarssimRoc {
  id: string;
  label: string;
  dcgl: number;
}

export interface MarssimLocation {
  id: string;
  values: Record<string, number>;
}

export interface MarssimTValue {
  id: string;
  value: number;
  fractions: Record<string, number>;
}

export interface MultiRocMarssimInput {
  radionuclides: MarssimRoc[];
  reference: MarssimLocation[];
  survey: MarssimLocation[];
  alpha?: 0.05;
}

export interface MultiRocMarssimResult {
  referenceT: MarssimTValue[];
  adjustedReferenceT: MarssimTValue[];
  surveyT: MarssimTValue[];
  wrs: MarssimWrsResult;
}

function normCdf(z: number): number {
  if (z < -8) return 0;
  if (z > 8) return 1;
  const a1 = 0.319381530, a2 = -0.356563782, a3 = 1.781477937;
  const a4 = -1.821255978, a5 = 1.330274429;
  const k = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = k * (a1 + k * (a2 + k * (a3 + k * (a4 + k * a5))));
  const pdf = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  const p = 1 - pdf * poly;
  return z >= 0 ? p : 1 - p;
}

export function adjustedReferenceBackground(reference: number[], dcglW: number): number[] {
  return reference.map((value) => value + dcglW);
}

function rankValues(
  adjustedReference: number[],
  survey: number[],
  referenceIds?: string[],
  surveyIds?: string[],
): RankedWrsValue[] {
  const all = [
    ...adjustedReference.map((value, index) => ({ value, type: "R" as const, id: referenceIds?.[index] })),
    ...survey.map((value, index) => ({ value, type: "S" as const, id: surveyIds?.[index] })),
  ].sort((a, b) => a.value - b.value || (a.type === "R" ? -1 : 1));

  const ranked: RankedWrsValue[] = [];
  let i = 0;
  while (i < all.length) {
    let j = i + 1;
    while (j < all.length && all[j].value === all[i].value) j += 1;
    const midRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k += 1) ranked.push({ ...all[k], rank: midRank });
    i = j;
  }
  return ranked;
}

/**
 * Conditional label-permutation distribution, indexed by twice the rank sum.
 * Doubling midranks preserves half-rank ties exactly. Without ties this
 * reproduces the Appendix distribution; with ties it is a distinct conditional
 * permutation calculation, not an untied Appendix-table lookup.
 */
function exactRankDistribution(referenceCount: number, ranks: number[]): bigint[] {
  const scaledRanks = ranks.map(rank => Math.round(rank * 2));
  const N = ranks.length;
  const counts: bigint[][] = Array.from(
    { length: referenceCount + 1 },
    () => Array<bigint>(referenceCount * N * 2 + 1).fill(0n),
  );
  counts[0][0] = 1n;
  for (let index = 0; index < N; index += 1) {
    const rank = scaledRanks[index];
    for (let chosen = Math.min(referenceCount, index + 1); chosen >= 1; chosen -= 1) {
      for (let sum = referenceCount * N * 2; sum >= rank; sum -= 1) {
        counts[chosen][sum] += counts[chosen - 1][sum - rank];
      }
    }
  }
  return counts[referenceCount];
}

function exactCriticalAndTail(referenceCount: number, ranks: number[], observed: number, alpha: number) {
  const distribution = exactRankDistribution(referenceCount, ranks);
  const total = distribution.reduce((sum, count) => sum + count, 0n);
  let cumulative = 0n;
  const scale = 1_000_000_000n;
  const target = BigInt(Math.round((1 - alpha) * Number(scale)));
  for (let sum = 0; sum < distribution.length; sum += 1) {
    cumulative += distribution[sum];
    if (cumulative * scale >= target * total) {
      const tail = distribution.slice(Math.round(observed * 2)).reduce((a, b) => a + b, 0n);
      return { critical: sum / 2, pValue: Number(tail) / Number(total) };
    }
  }
  throw new Error("wrs_exact_distribution_incomplete");
}

function calculateFromTransformedValues(
  reference: number[],
  survey: number[],
  referenceAdjustment: number,
  referenceIds?: string[],
  surveyIds?: string[],
): MarssimWrsResult | null {
  if (
    !Number.isFinite(referenceAdjustment) || referenceAdjustment < 0 ||
    reference.length < 1 || survey.length < 1 ||
    [...reference, ...survey].some((value) => !Number.isFinite(value))
  ) return null;

  const adjustedReference = adjustedReferenceBackground(reference, referenceAdjustment);
  const n = adjustedReference.length;
  const m = survey.length;
  const N = n + m;
  const ranked = rankValues(adjustedReference, survey, referenceIds, surveyIds);
  const W_r = ranked.filter((row) => row.type === "R").reduce((sum, row) => sum + row.rank, 0);
  const W_s = ranked.filter((row) => row.type === "S").reduce((sum, row) => sum + row.rank, 0);
  const ties = new Map<number, number>();
  ranked.forEach(({ value }) => ties.set(value, (ties.get(value) ?? 0) + 1));
  const tieGroupSizes = [...ties.values()].filter((count) => count > 1);
  const tieCorrection = tieGroupSizes.reduce((sum, count) => sum + count ** 3 - count, 0);
  const mu_W = n * (N + 1) / 2;
  const sigma2_W = n * m / 12 * (N + 1 - tieCorrection / (N * (N - 1)));
  const sigma_W = Math.sqrt(Math.max(0, sigma2_W));
  const Z_critical = 1.645;
  const useTable = n <= 20 && m <= 20;
  const criticalSource: WrsCriticalSource = useTable
    ? tieGroupSizes.length ? "conditional-permutation-exact" : "appendix-table-exact"
    : tieGroupSizes.length > 0
      ? "equation-i-3-tie-corrected"
      : "equation-i-2-no-ties";
  const exact = useTable ? exactCriticalAndTail(n, ranked.map(row => row.rank), W_r, 0.05) : null;
  const W_critical = exact
    ? exact.critical
    : mu_W + Z_critical * sigma_W;
  const Z = sigma_W === 0 ? 0 : (W_r - mu_W) / sigma_W;
  const pValue = exact ? exact.pValue : sigma_W === 0 ? 1 : 1 - normCdf(Z);
  const rejectNull = sigma_W > 0 && W_r > W_critical;
  const expectedRankSum = N * (N + 1) / 2;

  return {
    reference,
    adjustedReference,
    survey,
    W_r,
    W_s,
    W_critical,
    criticalSource,
    Z,
    Z_critical,
    mu_W,
    sigma_W,
    pValue,
    pass: rejectNull,
    rejectNull,
    n,
    m,
    N,
    rankSumCheck: W_r + W_s,
    expectedRankSum,
    tieGroupSizes,
    ranked,
  };
}

export function calculateMarssimWrs(input: MarssimWrsInput): MarssimWrsResult | null {
  return calculateFromTransformedValues(input.reference, input.survey, input.dcglW);
}

export function calculateLocationT(location: MarssimLocation, radionuclides: MarssimRoc[]): MarssimTValue | null {
  if (radionuclides.length === 0) return null;
  const fractions: Record<string, number> = {};
  let value = 0;
  for (const roc of radionuclides) {
    const concentration = location.values[roc.id];
    if (!Number.isFinite(roc.dcgl) || roc.dcgl <= 0 || !Number.isFinite(concentration)) return null;
    fractions[roc.id] = concentration / roc.dcgl;
    value += fractions[roc.id];
  }
  return { id: location.id, value, fractions };
}

export function calculateMultiRocMarssim(input: MultiRocMarssimInput): MultiRocMarssimResult | null {
  if (input.alpha !== undefined && input.alpha !== 0.05) return null;
  const referenceT = input.reference.map((row) => calculateLocationT(row, input.radionuclides));
  const surveyT = input.survey.map((row) => calculateLocationT(row, input.radionuclides));
  if (referenceT.some((row) => row === null) || surveyT.some((row) => row === null)) return null;
  const completeReference = referenceT as MarssimTValue[];
  const completeSurvey = surveyT as MarssimTValue[];
  const wrs = calculateFromTransformedValues(
    completeReference.map((row) => row.value),
    completeSurvey.map((row) => row.value),
    1,
    completeReference.map((row) => row.id),
    completeSurvey.map((row) => row.id),
  );
  if (!wrs) return null;
  return {
    referenceT: completeReference,
    adjustedReferenceT: completeReference.map((row) => ({ ...row, value: row.value + 1 })),
    surveyT: completeSurvey,
    wrs,
  };
}

export function calculateMultiNuclideWrs(inputs: MultiNuclideWrsInput[]): MultiNuclideWrsResult[] {
  return inputs.map((input) => {
    const result = calculateMarssimWrs(input);
    return {
      nuclide: input.nuclide,
      dcglW: input.dcglW,
      result,
      ...(result ? {} : { error: "Enter a non-negative DCGL_W and at least one finite reference and survey value." }),
    };
  });
}