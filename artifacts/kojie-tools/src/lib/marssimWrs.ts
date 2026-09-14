/**
 * MARSSIM WRS calculation primitives.
 *
 * The WRS comparison is made between survey-unit measurements and the
 * adjusted reference background: R_adj,i = R_i + DCGL_W.  Keep the raw and
 * adjusted values separate so a reviewer can audit the input transformation.
 * This module deliberately does not derive DCGLs or make release decisions;
 * those remain site- and license-specific.
 */

export interface MarssimWrsInput {
  dcglW: number;
  reference: number[];
  survey: number[];
}

export interface MarssimWrsResult {
  reference: number[];
  adjustedReference: number[];
  survey: number[];
  W_s: number;
  W_critical: number;
  Z: number;
  Z_critical: number;
  mu_W: number;
  sigma_W: number;
  pValue: number;
  pass: boolean;
  n: number;
  m: number;
  N: number;
  ranked: Array<{ value: number; type: "R" | "S"; rank: number }>;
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

export function calculateMarssimWrs(input: MarssimWrsInput): MarssimWrsResult | null {
  const { dcglW, reference, survey } = input;
  if (
    !Number.isFinite(dcglW) || dcglW < 0 ||
    reference.length < 1 || survey.length < 1 ||
    [...reference, ...survey].some((value) => !Number.isFinite(value))
  ) {
    return null;
  }

  const adjustedReference = adjustedReferenceBackground(reference, dcglW);
  const n = adjustedReference.length;
  const m = survey.length;
  const all = [
    ...adjustedReference.map((value) => ({ value, type: "R" as const })),
    ...survey.map((value) => ({ value, type: "S" as const })),
  ].sort((a, b) => a.value - b.value || (a.type === "R" ? -1 : 1));

  const ranked: Array<{ value: number; type: "R" | "S"; rank: number }> = [];
  let i = 0;
  while (i < all.length) {
    let j = i;
    while (j < all.length && all[j].value === all[i].value) j += 1;
    const midRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k += 1) ranked.push({ ...all[k], rank: midRank });
    i = j;
  }

  const W_s = ranked.filter((row) => row.type === "S").reduce((sum, row) => sum + row.rank, 0);
  const N = n + m;
  const mu_W = m * (N + 1) / 2;
  const ties = new Map<number, number>();
  all.forEach(({ value }) => ties.set(value, (ties.get(value) ?? 0) + 1));
  const tieCorrection = [...ties.values()].reduce((sum, count) => sum + count ** 3 - count, 0);
  const sigma2_W = n * m / 12 * (N + 1 - tieCorrection / (N * (N - 1)));
  const sigma_W = Math.sqrt(sigma2_W);
  const Z = sigma_W === 0 ? 0 : (W_s - mu_W) / sigma_W;
  const Z_critical = -1.645;
  const W_critical = mu_W + Z_critical * sigma_W;
  const pValue = sigma_W === 0 ? 0.5 : normCdf(Z);

  return {
    reference,
    adjustedReference,
    survey,
    W_s,
    W_critical,
    Z,
    Z_critical,
    mu_W,
    sigma_W,
    pValue,
    pass: sigma_W > 0 && W_s <= W_critical,
    n,
    m,
    N,
    ranked,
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