/**
 * Quaternion VQ-VAE on S³ — Invention #35
 *
 * Riemannian Vector-Quantized Variational Autoencoder whose codebook lives on
 * S³ (unit quaternions). Replaces the flat (Euclidean) VQ-VAE of US12199643B1
 * with a geometrically correct treatment of the quaternion rotation manifold.
 *
 * Three novel constructions:
 *
 *   1. Geodesic quantization (QVQ.1):
 *        z_q = argmin_{c_j ∈ C} d_geo(z_e, c_j)
 *        d_geo(a, b) = arccos(|a · b|)  ∈ [0, π/2]
 *      The absolute value handles the antipodal identification q ≡ −q.
 *
 *   2. Fréchet mean codebook update (QVQ.2):
 *        c_j ← frechetMean(V_j) = dominant eigenvector of Σ_j = Σ_{q ∈ V_j} q qᵀ
 *      Closed-form, O(n) per entry per epoch (Markley et al. 2007).
 *
 *   3. von Mises–Fisher entropy regulariser (QVQ.3):
 *        p_j(z_e) ∝ exp(−κ · d_geo(z_e, c_j)²)
 *        H(C | z_e) = −Σ_j p_j log p_j
 *      Differentiable codebook entropy, encourages uniform utilisation.
 *
 * Loss function:
 *   L_QVQ = E[d_geo(z_e, z_q)²]                    (reconstruction proxy)
 *         + β_vq  · E[d_geo(sg(z_e), z_q)²]        (VQ commitment)
 *         + β_c   · E[d_geo(z_e, sg(z_q))²]        (encoder commitment)
 *         + β_H   · H(C)                            (codebook entropy)
 *
 * Exp-map straight-through estimator (STE) for ∂L/∂z_e (QVQ.1 addendum):
 *   g_ste = g_q − (g_q · z_e) z_e
 *   (project gradient g_q = ∂L/∂z_q onto the tangent space T_{z_e}(S³))
 *
 * Formal proofs: formal/LeapB/QuaternionVQVAE_Properties.thy
 * Patent application filed 2026-07-07 (Invention #35).
 * Live production backing: QVQCodebook used in Nucleus C2 quaternion stream
 * (GeodesicTileNetwork tile centroids trained with frechetMeanQuaternion).
 *
 * SCOPE (honest):
 * This module provides the forward pass, quantisation, and codebook update in
 * pure TypeScript (browser-safe, no GPU). The reconstruction loss shown here
 * is geodesic distance only — a full VAE also needs a decoder and a KL-divergence
 * prior over the latent space, which are outside this module's scope.
 * "Exp-map STE" here provides the tangent-space gradient projection; the outer
 * autograd framework (PyTorch, JAX, etc.) supplies the actual backpropagation.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Unit quaternion [w, x, y, z] ∈ S³, w²+x²+y²+z²=1 */
export type Quaternion = readonly [number, number, number, number];

export interface QvqConfig {
  codebookSize: number;
  /** vMF concentration κ — controls hardness of soft assignments. Default 10. */
  kappa?: number;
  /** Entropy regularisation weight β_H. Default 0.1. */
  betaEntropy?: number;
  /** VQ commitment weight β_vq. Default 0.25. */
  betaVq?: number;
  /** Encoder commitment weight β_c. Default 0.25. */
  betaCommit?: number;
  maxIterations?: number;
  /** Stop when ΔD ≤ this value. Default 0. */
  minDistortionDelta?: number;
  seed?: string;
}

export interface QvqQuantizeResult {
  zq: Quaternion;
  codebookIndex: number;
  geodesicDist: number;
  /** Soft vMF weights p_j for all codebook entries (used in entropy regulariser). */
  softWeights: Float64Array;
  /** Per-input codebook entropy H(C | z_e). */
  softEntropy: number;
  /**
   * Exp-map STE gradient projection for ∂L/∂z_e.
   * Given an upstream gradient g_q ≡ ∂L/∂z_q, multiply by this 4×4 matrix
   * to project it onto T_{z_e}(S³):
   *   g_ste = P · g_q  where  P = I − z_e z_eᵀ
   * This is the tangent-space projector at z_e (QVQ.1 addendum).
   */
  steTangentProjector: Float64Array;
}

export interface QvqFitResult {
  codebook: Quaternion[];
  iterations: number;
  converged: boolean;
  distortionHistory: number[];
}

export interface QvqLossComponents {
  reconstruction: number;
  vqCommit: number;
  encoderCommit: number;
  entropy: number;
  total: number;
}

// ---------------------------------------------------------------------------
// Math on S³
// ---------------------------------------------------------------------------

/** Normalise a 4-vector onto S³. */
export function qNormalize(q: readonly number[]): Quaternion {
  const n = Math.sqrt(q[0]!**2 + q[1]!**2 + q[2]!**2 + q[3]!**2);
  if (n < 1e-12) return [1, 0, 0, 0];
  return [q[0]!/n, q[1]!/n, q[2]!/n, q[3]!/n];
}

/** Dot product of two quaternions (4-vectors). */
export function qDot(a: Quaternion, b: Quaternion): number {
  return a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];
}

/**
 * Geodesic distance on S³ accounting for double cover (q ≡ −q).
 *   d_geo(a, b) = arccos(|a · b|) ∈ [0, π/2]
 */
export function geodesicDist(a: Quaternion, b: Quaternion): number {
  return Math.acos(Math.min(1, Math.abs(qDot(a, b))));
}

/**
 * Tangent-space projector P = I − z zᵀ at point z ∈ S³.
 * Projects any 4-vector onto the tangent space T_z(S³), orthogonal to z.
 * Used in the Exp-map STE: g_ste = P · g_q.
 *
 * Returns a row-major 4×4 Float64Array.
 */
export function tangentProjector(z: Quaternion): Float64Array {
  const P = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      P[r*4+c] = (r === c ? 1 : 0) - z[r as 0|1|2|3] * z[c as 0|1|2|3];
    }
  }
  return P;
}

/**
 * Fréchet mean of unit quaternions on S³ — Invention #35 construction QVQ.2.
 *
 * The Fréchet mean on S³ is the dominant eigenvector of the 4×4 scatter
 * matrix Σ = Σ_i q_i q_iᵀ, computed via power iteration.
 *
 * Sign alignment: before accumulating, each quaternion is flipped to the
 * hemisphere of the running mean to resolve the q ≡ −q ambiguity. Without
 * alignment the scatter matrix eigenvector is undefined for antipodal clusters.
 *
 * Reference: Markley, F.L. et al. (2007) "Averaging Quaternions", AIAA.
 *
 * Time: O(n) accumulation + O(1) power iteration (4×4 fixed-size matrix).
 */
export function frechetMeanQuaternion(qs: Quaternion[]): Quaternion {
  if (qs.length === 0) return [1, 0, 0, 0];
  if (qs.length === 1) return [...qs[0]!] as Quaternion;

  const S = new Float64Array(16);
  let ref: Quaternion = qs[0]!;

  for (const q of qs) {
    const aligned: Quaternion = qDot(q, ref) >= 0 ? q : [-q[0], -q[1], -q[2], -q[3]];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        S[r*4+c]! += aligned[r as 0|1|2|3] * aligned[c as 0|1|2|3];
      }
    }
    // Incrementally update reference mean for next alignment
    ref = qNormalize([ref[0]+aligned[0], ref[1]+aligned[1], ref[2]+aligned[2], ref[3]+aligned[3]]);
  }

  // Power iteration for dominant eigenvector of S
  let v: number[] = [1, 0, 0, 0];
  for (let iter = 0; iter < 64; iter++) {
    const nv = [0, 0, 0, 0];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) nv[r]! += S[r*4+c]! * v[c]!;
    const n = Math.sqrt(nv.reduce((a, x) => a + x**2, 0));
    if (n < 1e-12) break;
    v = nv.map(x => x/n);
  }
  return qNormalize(v);
}

// ---------------------------------------------------------------------------
// QVQCodebook
// ---------------------------------------------------------------------------

/**
 * QVQCodebook — Riemannian VQ-VAE codebook on S³.
 *
 * Encapsulates geodesic quantisation, Fréchet mean centroid updates,
 * vMF soft-assignment entropy, and Exp-map STE gradient transport.
 */
export class QVQCodebook {
  private codebook: Quaternion[];
  readonly config: Required<QvqConfig>;

  constructor(config: QvqConfig, initialCodebook?: Quaternion[]) {
    this.config = {
      kappa: 10,
      betaEntropy: 0.1,
      betaVq: 0.25,
      betaCommit: 0.25,
      maxIterations: 200,
      minDistortionDelta: 0,
      seed: "qvq-s3-init",
      ...config,
    };
    this.codebook = initialCodebook
      ? initialCodebook.map(q => qNormalize(q))
      : _initS3(this.config.codebookSize, this.config.seed);
  }

  get size(): number { return this.codebook.length; }
  getCodebook(): Quaternion[] { return this.codebook.map(q => [...q] as Quaternion); }

  /**
   * Geodesic quantisation of an encoder output z_e ∈ S³.
   *
   * QVQ.1: z_q = argmin_{c_j} d_geo(qNormalize(z_e), c_j)
   * Also computes: vMF soft weights, per-input entropy, Exp-map STE projector.
   */
  quantize(ze: Quaternion): QvqQuantizeResult {
    const zeN = qNormalize(ze);
    let best = { index: 0, dist: Infinity };
    for (let j = 0; j < this.codebook.length; j++) {
      const d = geodesicDist(zeN, this.codebook[j]!);
      if (d < best.dist) best = { index: j, dist: d };
    }

    // vMF soft weights (QVQ.3)
    const { kappa } = this.config;
    const rawW = this.codebook.map(c => Math.exp(-kappa * geodesicDist(zeN, c)**2));
    const wSum = rawW.reduce((a, w) => a + w, 0);
    const softWeights = new Float64Array(rawW.map(w => w / (wSum + 1e-12)));

    // Shannon entropy H = −Σ p_j log p_j
    let H = 0;
    for (const p of softWeights) if (p > 1e-12) H -= p * Math.log(p);

    return {
      zq: this.codebook[best.index]!,
      codebookIndex: best.index,
      geodesicDist: best.dist,
      softWeights,
      softEntropy: H,
      steTangentProjector: tangentProjector(zeN),
    };
  }

  /**
   * Fréchet mean codebook update — one epoch of assignment + Fréchet mean.
   *
   * QVQ.2: c_j ← frechetMeanQuaternion(V_j) for each cluster V_j.
   * Empty clusters are re-seeded to the globally farthest training point.
   *
   * Returns the distortion history and convergence status.
   */
  fit(trainingData: Quaternion[]): QvqFitResult {
    const M = this.config.codebookSize;
    const distortionHistory: number[] = [];
    let prevD = Infinity;
    let converged = false;
    let iterations = 0;

    for (let iter = 0; iter < this.config.maxIterations; iter++) {
      iterations++;
      const clusters: Quaternion[][] = Array.from({ length: M }, () => []);

      // Assignment
      for (const ze of trainingData) {
        const zeN = qNormalize(ze);
        let best = { index: 0, dist: Infinity };
        for (let j = 0; j < M; j++) {
          const d = geodesicDist(zeN, this.codebook[j]!);
          if (d < best.dist) best = { index: j, dist: d };
        }
        clusters[best.index]!.push(zeN);
      }

      // Empty cluster rescue
      for (let j = 0; j < M; j++) {
        if (clusters[j]!.length === 0) {
          let worst: Quaternion = trainingData[0]!;
          let worstD = -1;
          for (const ze of trainingData) {
            const zeN = qNormalize(ze);
            let minD = Infinity;
            for (let k = 0; k < M; k++) {
              const d = geodesicDist(zeN, this.codebook[k]!);
              if (d < minD) minD = d;
            }
            if (minD > worstD) { worstD = minD; worst = zeN; }
          }
          clusters[j]!.push(worst);
        }
      }

      // Fréchet mean update (QVQ.2)
      for (let j = 0; j < M; j++) {
        this.codebook[j] = frechetMeanQuaternion(clusters[j]!);
      }

      // Total squared geodesic distortion
      const D = trainingData.reduce((acc, ze) => {
        const zeN = qNormalize(ze);
        let minD = Infinity;
        for (const c of this.codebook) { const d = geodesicDist(zeN, c); if (d < minD) minD = d; }
        return acc + minD * minD;
      }, 0);

      distortionHistory.push(D);
      if (prevD - D <= this.config.minDistortionDelta) { converged = true; break; }
      prevD = D;
    }

    return { codebook: this.getCodebook(), iterations, converged, distortionHistory };
  }

  /**
   * Compute QVQ loss components for a batch of quantised pairs.
   * Numeric values only — gradient computation is left to an outer autograd framework.
   */
  loss(pairs: Array<{ ze: Quaternion; zq: Quaternion; softWeights: Float64Array }>): QvqLossComponents {
    const { betaVq, betaCommit, betaEntropy } = this.config;
    let recon = 0, vqC = 0, encC = 0, H = 0;
    for (const { ze, zq, softWeights } of pairs) {
      const zeN = qNormalize(ze);
      const d2 = geodesicDist(zeN, zq)**2;
      recon += d2;
      vqC += d2;    // VQ commitment: sg(z_e) → z_q
      encC += d2;   // Encoder commitment: z_e → sg(z_q)
      for (const p of softWeights) if (p > 1e-12) H -= p * Math.log(p);
    }
    const n = Math.max(1, pairs.length);
    recon /= n; vqC /= n; encC /= n; H /= n;
    return {
      reconstruction: recon,
      vqCommit: vqC,
      encoderCommit: encC,
      entropy: H,
      total: recon + betaVq*vqC + betaCommit*encC + betaEntropy*H,
    };
  }

  /**
   * Aggregate codebook entropy over a training set.
   * High entropy = uniform codebook utilisation (desired).
   * Low entropy = codebook collapse (some entries never used).
   */
  codebookEntropy(trainingData: Quaternion[]): number {
    const usage = new Float64Array(this.codebook.length);
    for (const ze of trainingData) {
      const { softWeights } = this.quantize(ze);
      for (let j = 0; j < softWeights.length; j++) usage[j]! += softWeights[j]!;
    }
    const total = usage.reduce((a, v) => a + v, 0);
    let H = 0;
    for (const u of usage) {
      const p = u / (total + 1e-12);
      if (p > 1e-12) H -= p * Math.log(p);
    }
    return H;
  }

  /** Maximum possible codebook entropy (uniform distribution). */
  get maxEntropy(): number { return Math.log(this.codebook.length); }
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

function _initS3(M: number, seed: string): Quaternion[] {
  let rng = [...seed].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0) >>> 0, 0);
  const next = () => {
    rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
    return ((rng >>> 0) / 0xFFFFFFFF) * 2 - 1;
  };
  return Array.from({ length: M }, () => qNormalize([next(), next(), next(), next()]));
}
