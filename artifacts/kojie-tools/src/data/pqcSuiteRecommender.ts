// PQC Hybrid Suite Recommender data + scoring.
//
// Reuses the algorithm-byte catalogue from `pqcBandwidth.ts` so there is
// ONE canonical source of FIPS 203/204/205 sizes. We layer
// regulatory-regime, NIST-PQ-category, and interop-maturity metadata on
// top of curated (KEM, leaf-sig, CA-sig) suites and score them against
// caller-supplied constraints (link bandwidth, MTU, latency budget,
// regime, FIPS-only, hardware tier).

import {
  KEMS, SIGS, lookupKem, lookupSig,
  handshakeBytes, bandwidthImpact,
  type ProtocolModel, type BandwidthInputs,
} from "@/data/pqcBandwidth";

export type Regime = "general" | "fips-only" | "csfc" | "cnsa-2.0";
export type Maturity = "stable" | "draft" | "experimental";
export type HardwareTier = "server" | "rmt-jumphost" | "scada-plc" | "rtu-serial";

export interface SuiteCandidate {
  id: string;
  label: string;
  kemId: string;
  leafSigId: string;
  caSigId: string;
  /** Regimes this suite is permitted under. */
  regimes: Regime[];
  /** Effective NIST PQ category (the weakest of KEM and signature). null = classical-only. */
  pqCategory: 1 | 2 | 3 | 5 | null;
  /** Interop maturity (RFC stage / ecosystem support). */
  maturity: Maturity;
  /**
   * Hardware tiers this suite is realistically deployable on. Excludes
   * tiers where the handshake would not fit a typical MTU or where a
   * common firmware does not yet ship the algorithm.
   */
  hardwareTiers: HardwareTier[];
  /** Plain-English rationale for why a planner might pick this suite. */
  rationale: string;
  /** Citations a defender can quote in a Cyber Security Plan. */
  cite: string[];
}

// ── Curated suite catalog ──────────────────────────────────────────────────
//
// Categories chosen to span the realistic decision space without being
// combinatorial. Every suite cites a real standard or implementation.

export const SUITE_CANDIDATES: SuiteCandidate[] = [
  {
    id: "classical-web",
    label: "Classical Web baseline — X25519 + ECDSA P-256",
    kemId: "x25519",
    leafSigId: "ecdsa-p256",
    caSigId: "ecdsa-p256",
    regimes: ["general"],
    pqCategory: null,
    maturity: "stable",
    hardwareTiers: ["server", "rmt-jumphost", "scada-plc", "rtu-serial"],
    rationale: "Smallest classical handshake. Universally supported. Shor-vulnerable; useful only as a before/after baseline.",
    cite: ["RFC 7748", "FIPS 186-5"],
  },
  {
    id: "classical-enterprise",
    label: "Classical Enterprise — ECDH P-256 + RSA-2048",
    kemId: "ecdh-p256",
    leafSigId: "rsa-2048",
    caSigId: "rsa-2048",
    regimes: ["general"],
    pqCategory: null,
    maturity: "stable",
    hardwareTiers: ["server", "rmt-jumphost", "scada-plc"],
    rationale: "Default for most legacy OT/Enterprise stacks. RSA-2048 keys are big; Shor-vulnerable.",
    cite: ["RFC 8017", "NSA CNSA 1.0 (deprecated)"],
  },
  {
    id: "hybrid-128",
    label: "Hybrid 128-bit — X25519+ML-KEM-768 + ML-DSA-65",
    kemId: "x25519+ml-kem-768",
    leafSigId: "ml-dsa-65",
    caSigId: "ml-dsa-65",
    regimes: ["general", "fips-only"],
    pqCategory: 3,
    maturity: "stable",
    hardwareTiers: ["server", "rmt-jumphost"],
    rationale: "Recommended interim per draft-ietf-tls-hybrid-design and Chrome 116+ default (X25519MLKEM768). Crypto fails only if BOTH classical AND PQC break.",
    cite: ["draft-ietf-tls-hybrid-design", "Chrome 116 release notes (Aug 2023)", "CISA QR §4"],
  },
  {
    id: "hybrid-csfc-128",
    label: "Hybrid CSfC 128-bit — P-256+ML-KEM-768 + ECDSA-P256 + ML-DSA-65 CA",
    kemId: "p256+ml-kem-768",
    leafSigId: "ecdsa-p256",
    caSigId: "ml-dsa-65",
    regimes: ["general", "fips-only", "csfc"],
    pqCategory: 3,
    maturity: "draft",
    hardwareTiers: ["server", "rmt-jumphost"],
    rationale: "NSA CSfC composition: classical leaf signed by PQC CA; satisfies dual-layer separation requirement during transition.",
    cite: ["CSfC Components List (2024)", "draft-ietf-tls-hybrid-design"],
  },
  {
    id: "hybrid-csfc-192",
    label: "Hybrid CSfC 192-bit — P-384+ML-KEM-1024 + ECDSA-P384 + ML-DSA-87 CA",
    kemId: "p384+ml-kem-1024",
    leafSigId: "ecdsa-p384",
    caSigId: "ml-dsa-87",
    regimes: ["fips-only", "csfc"],
    pqCategory: 5,
    maturity: "draft",
    hardwareTiers: ["server"],
    rationale: "CSfC top-secret tier: P-384 + ML-KEM-1024 hybrid + ML-DSA-87 CA. Largest CSfC-permitted suite.",
    cite: ["CSfC Components List (2024)", "NSA CNSA 2.0"],
  },
  {
    id: "pure-pqc-128",
    label: "Pure-PQC 128-bit — ML-KEM-768 + ML-DSA-65",
    kemId: "ml-kem-768",
    leafSigId: "ml-dsa-65",
    caSigId: "ml-dsa-65",
    regimes: ["fips-only"],
    pqCategory: 3,
    maturity: "stable",
    hardwareTiers: ["server", "rmt-jumphost"],
    rationale: "Pure-PQC, NIST PQ Category 3. FIPS-only. NOT CNSA 2.0 compliant — NSA CNSA 2.0 specifies ML-KEM-1024 / ML-DSA-87 (Category V) for NSS.",
    cite: ["FIPS 203", "FIPS 204", "NSA CSA U/OO/194427-22 (CNSA 2.0)"],
  },
  {
    id: "cnsa-2-192",
    label: "CNSA 2.0 NSS — ML-KEM-1024 + ML-DSA-87",
    kemId: "ml-kem-1024",
    leafSigId: "ml-dsa-87",
    caSigId: "ml-dsa-87",
    regimes: ["fips-only", "cnsa-2.0"],
    pqCategory: 5,
    maturity: "stable",
    hardwareTiers: ["server"],
    rationale: "NSA CNSA 2.0 maximum: required for National Security Systems handling TS/SCI by 2030 software / 2033 hardware.",
    cite: ["FIPS 203", "FIPS 204", "NSA CNSA 2.0 timeline"],
  },
  {
    id: "hash-conservative-small",
    label: "Hash-conservative slow — X25519+ML-KEM-768 + SLH-DSA-128s",
    kemId: "x25519+ml-kem-768",
    leafSigId: "slh-dsa-sha2-128s",
    caSigId: "slh-dsa-sha2-128s",
    regimes: ["general", "fips-only"],
    pqCategory: 1,
    maturity: "stable",
    hardwareTiers: ["server"],
    rationale: "Hash-only signature (no lattice assumption). Smallest SLH-DSA σ (7856 B) but signing is the slowest of the FIPS 205 parameter set.",
    cite: ["FIPS 205 Table 1 (SLH-DSA-SHA2-128s)"],
  },
  {
    id: "hash-conservative-fast",
    label: "Hash-conservative fast — X25519+ML-KEM-768 + SLH-DSA-128f",
    kemId: "x25519+ml-kem-768",
    leafSigId: "slh-dsa-sha2-128f",
    caSigId: "slh-dsa-sha2-128f",
    regimes: ["general", "fips-only"],
    pqCategory: 1,
    maturity: "stable",
    hardwareTiers: ["server"],
    rationale: "Hash-only with the 'fast' tradeoff: 17 088 B σ (≈2× the 's' size) but ~10× faster signing. Use when CPU is tight but bandwidth is plentiful.",
    cite: ["FIPS 205 Table 1 (SLH-DSA-SHA2-128f)"],
  },
  {
    id: "compact-falcon",
    label: "Compact lattice — X25519+ML-KEM-768 + Falcon-512",
    kemId: "x25519+ml-kem-768",
    leafSigId: "falcon-512",
    caSigId: "falcon-512",
    regimes: ["general"],
    pqCategory: 1,
    maturity: "draft",
    hardwareTiers: ["server", "rmt-jumphost"],
    rationale: "Falcon σ avg ≈666 B is the most compact PQC signature — useful when bandwidth is the binding constraint, but variable-length and NOT in the FIPS 204 standard set.",
    cite: ["NIST PQC Round 3 (Falcon spec)", "FIPS 206 (FN-DSA, draft)"],
  },
];

// ── Constraint inputs ──────────────────────────────────────────────────────

export interface RecommenderConstraints {
  protocol: ProtocolModel;
  regime: Regime;
  hardwareTier: HardwareTier;
  /** Maximum acceptable handshake bytes (bytes). 0 = no cap. */
  maxHandshakeBytes: number;
  /** Maximum added handshake latency (ms). 0 = no cap. */
  maxLatencyMs: number;
  /** Maximum acceptable link utilisation (% 0–100). 0 = no cap. */
  maxLinkPct: number;
  /** Maximum tolerated maturity (stable | draft | experimental). */
  maxMaturity: Maturity;
  bandwidth: BandwidthInputs;
}

const MATURITY_RANK: Record<Maturity, number> = { stable: 0, draft: 1, experimental: 2 };

export interface ConstraintCheck {
  label: string;
  pass: boolean;
  detail: string;
}

export interface SuiteScoreRow {
  candidate: SuiteCandidate;
  totalBytes: number;
  pctOfLink: number;
  fragments: number;
  latencyMs: number;
  /** Composite score 0..100; 0 = disqualified (any hard fail). */
  score: number;
  hardFail: boolean;
  checks: ConstraintCheck[];
}

/**
 * Score every catalog suite against the constraints. Hard fails on
 * regime, FIPS algorithm membership, hardware tier, bandwidth, latency.
 * Soft scoring on maturity, bandwidth headroom, latency headroom.
 *
 * HONESTY rule: a hard-failed suite is reported with its failing checks
 * — it is NOT silently dropped. Caller decides whether to display.
 */
export function rankSuites(c: RecommenderConstraints): SuiteScoreRow[] {
  const rows: SuiteScoreRow[] = [];
  for (const cand of SUITE_CANDIDATES) {
    const kem = lookupKem(cand.kemId);
    const leaf = lookupSig(cand.leafSigId);
    const ca = lookupSig(cand.caSigId);
    if (!kem || !leaf || !ca) {
      // catalog data error — surface explicitly, never silently
      rows.push({
        candidate: cand,
        totalBytes: 0, pctOfLink: 0, fragments: 0, latencyMs: 0,
        score: 0, hardFail: true,
        checks: [{ label: "Catalog integrity", pass: false, detail: `Unknown algorithm id (kem=${cand.kemId} leaf=${cand.leafSigId} ca=${cand.caSigId})` }],
      });
      continue;
    }

    const hsResult = handshakeBytes(c.protocol.id, cand.kemId, cand.leafSigId, cand.caSigId);
    if ("error" in hsResult) {
      rows.push({
        candidate: cand,
        totalBytes: 0, pctOfLink: 0, fragments: 0, latencyMs: 0,
        score: 0, hardFail: true,
        checks: [{ label: "Handshake model", pass: false, detail: hsResult.error }],
      });
      continue;
    }
    const hs = hsResult;
    const bw = bandwidthImpact(hs, c.protocol, c.bandwidth);

    const checks: ConstraintCheck[] = [];

    // Hard fails
    const regimeOK = cand.regimes.includes(c.regime);
    checks.push({
      label: `Regime · ${c.regime}`,
      pass: regimeOK,
      detail: regimeOK ? `Permitted under ${c.regime}` : `Not permitted under ${c.regime} (allowed: ${cand.regimes.join(", ") || "none"})`,
    });

    const fipsOK = c.regime !== "fips-only" && c.regime !== "cnsa-2.0"
      ? true
      : isFipsAlgorithm(cand.kemId) && isFipsAlgorithm(cand.leafSigId) && isFipsAlgorithm(cand.caSigId);
    checks.push({
      label: "FIPS membership",
      pass: fipsOK,
      detail: fipsOK ? "All algorithms in FIPS 203 / 204 / 205 set" : "One or more algorithms outside FIPS 203 / 204 / 205 (e.g. Falcon, classical-only)",
    });

    const hwOK = cand.hardwareTiers.includes(c.hardwareTier);
    checks.push({
      label: `Hardware · ${c.hardwareTier}`,
      pass: hwOK,
      detail: hwOK ? "Realistically deployable on this tier" : `Not deployable on ${c.hardwareTier} (suite hw: ${cand.hardwareTiers.join(", ")})`,
    });

    const bytesOK = c.maxHandshakeBytes === 0 || hs.total <= c.maxHandshakeBytes;
    checks.push({
      label: c.maxHandshakeBytes ? `Handshake ≤ ${c.maxHandshakeBytes} B` : "Handshake size",
      pass: bytesOK,
      detail: `${hs.total} B`,
    });

    const latOK = c.maxLatencyMs === 0 || bw.handshakeLatencyMs <= c.maxLatencyMs;
    checks.push({
      label: c.maxLatencyMs ? `Latency ≤ ${c.maxLatencyMs} ms` : "Latency",
      pass: latOK,
      detail: `${bw.handshakeLatencyMs.toFixed(2)} ms`,
    });

    const linkOK = c.maxLinkPct === 0 || bw.pctOfLink <= c.maxLinkPct;
    checks.push({
      label: c.maxLinkPct ? `Link load ≤ ${c.maxLinkPct} %` : "Link load",
      pass: linkOK,
      detail: `${bw.pctOfLink.toFixed(2)} %`,
    });

    const matOK = MATURITY_RANK[cand.maturity] <= MATURITY_RANK[c.maxMaturity];
    checks.push({
      label: `Maturity ≤ ${c.maxMaturity}`,
      pass: matOK,
      detail: `Suite maturity: ${cand.maturity}`,
    });

    const hardFail = checks.some(ch => !ch.pass);

    // Soft scoring (only meaningful when no hard fail).
    let score = 0;
    if (!hardFail) {
      // Bandwidth headroom: lower pct = better. Cap to 100.
      const bwScore = Math.max(0, 100 - bw.pctOfLink);
      // Latency headroom (only counts when budget set)
      const latScore = c.maxLatencyMs > 0
        ? Math.max(0, 100 - (bw.handshakeLatencyMs / c.maxLatencyMs) * 100)
        : 50;
      // Maturity: stable=100, draft=60, experimental=20
      const matScore = cand.maturity === "stable" ? 100 : cand.maturity === "draft" ? 60 : 20;
      // PQ strength bonus: classical = 0, cat1 = 30, cat3 = 70, cat5 = 100. null = 0.
      const pqScore = cand.pqCategory === null ? 0
        : cand.pqCategory === 1 ? 30
        : cand.pqCategory === 2 ? 50
        : cand.pqCategory === 3 ? 70 : 100;
      // Weighted composite: bandwidth 30, latency 20, maturity 20, pq 30.
      score = 0.3 * bwScore + 0.2 * latScore + 0.2 * matScore + 0.3 * pqScore;
    }

    rows.push({
      candidate: cand,
      totalBytes: hs.total,
      pctOfLink: bw.pctOfLink,
      fragments: bw.fragmentsPerHandshake,
      latencyMs: bw.handshakeLatencyMs,
      score,
      hardFail,
      checks,
    });
  }
  // Eligible suites sorted by score desc. Hard-failed suites sorted by
  // count of failing checks ascending (closer to passing first).
  rows.sort((a, b) => {
    if (a.hardFail !== b.hardFail) return a.hardFail ? 1 : -1;
    if (!a.hardFail) return b.score - a.score;
    const af = a.checks.filter(c => !c.pass).length;
    const bf = b.checks.filter(c => !c.pass).length;
    return af - bf;
  });
  return rows;
}

// ── Helpers ────────────────────────────────────────────────────────────────

const FIPS_ALGORITHMS = new Set([
  // FIPS 203 (ML-KEM)
  "ml-kem-512", "ml-kem-768", "ml-kem-1024",
  // FIPS 204 (ML-DSA)
  "ml-dsa-44", "ml-dsa-65", "ml-dsa-87",
  // FIPS 205 (SLH-DSA) — both SHA2 and SHAKE families
  "slh-dsa-sha2-128s", "slh-dsa-sha2-128f",
  "slh-dsa-sha2-192s", "slh-dsa-sha2-192f",
  "slh-dsa-sha2-256s", "slh-dsa-sha2-256f",
]);

function isFipsAlgorithm(id: string): boolean {
  // Hybrid suites: split on "+" and require EVERY component to be FIPS.
  const parts = id.split("+");
  return parts.every(p => FIPS_ALGORITHMS.has(p));
}

// Convenience: catalog browsing
export function listKems() { return KEMS; }
export function listSigs() { return SIGS; }
