/**
 * PCM-CIII · FAM-AD: Legal Engine Configuration Receipt (LECR)
 * PCM-CIV  · FAM-AD: Regulatory Corpus Freshness Receipt (RCFR)
 * PCM-CV   · FAM-AD: Agent Quorum Integrity Receipt (AQIR)
 *
 * Three inventions sealing the Verified Legal AI engine's trust chain:
 *
 * LECR — seals the engine configuration at deployment time:
 *   lecrRoot = sha256(modelId ∥ promptHash ∥ tempThreshold
 *                     ∥ calibrationParamHash ∥ engineVersion ∥ deployedAt)
 *   lecrTag  = HMAC-SHA-256(key, lecrRoot ∥ issuedAt ∥ prevLecrTag)
 *   Any post-deployment model swap, prompt injection, or calibration drift
 *   is detected by lecrRoot divergence.
 *   → Strengthens Invention #04 (replay-identity) and NIST AI RMF GOVERN.
 *
 * RCFR — seals each regulatory corpus version when it changes:
 *   rcfrRoot = sha256(corpusId ∥ corpusVersion ∥ rulesHash
 *                     ∥ effectiveDate ∥ jurisdiction)
 *   rcfrTag  = HMAC-SHA-256(key, rcfrRoot ∥ issuedAt ∥ prevRcfrTag)
 *   Proves WHICH version of a regulation (ABA, NIST AI RMF, EU AI Act, etc.)
 *   governed a specific run. ABA 1.1 (current law) + EU AI Act Art. 13
 *   (transparency about applicable rules).
 *
 * AQIR — seals the multi-agent quorum configuration per run:
 *   aqirRoot = sha256(runId ∥ agentCount ∥ kappaThreshold
 *                     ∥ outlierCutoff ∥ quorumAlgorithm ∥ quorumResult)
 *   aqirTag  = HMAC-SHA-256(key, aqirRoot ∥ issuedAt ∥ prevAqirTag)
 *   The quorum gate parameters (Fleiss' κ, outlier rejection, agent count)
 *   are sealed alongside the result — closes the trust gap in Invention #13.
 *
 * Shared key: LEGAL_PCM_HMAC_KEY — dormant-until-keyed; unkeyed runs are
 * tamper-evident (root) but not HMAC-authenticated (tag = null).
 *
 * Browser-safe: Web Crypto API only.
 */

export const GENESIS_LECR_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";
export const GENESIS_RCFR_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";
export const GENESIS_AQIR_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

// ── Types — LECR ─────────────────────────────────────────────────────────────

export interface LecrInput {
  modelId: string;             // e.g. "gemini-2.5-flash"
  promptHash: string;          // sha256(JSON.stringify(prompt templates))
  tempThreshold: string;       // e.g. "0.1" — temperature + abstain threshold
  calibrationParamHash: string; // sha256(Platt params)
  engineVersion: string;       // e.g. "v4.2.0"
  deployedAt: string;          // ISO-8601 deploy timestamp
}

export interface LecrResult {
  lecrRoot: string;
  lecrTag: string;
  prevLecrTag: string;
  issuedAt: string;
}

// ── Types — RCFR ─────────────────────────────────────────────────────────────

export interface RcfrInput {
  corpusId: string;      // e.g. "aba-model-rules" | "nist-ai-rmf-1.0" | "eu-ai-act-2024"
  corpusVersion: string; // e.g. "2024-08-01" or semantic version
  rulesHash: string;     // sha256(full corpus text or canonical JSON)
  effectiveDate: string; // ISO-8601 date this version became effective
  jurisdiction: string;  // e.g. "US-Federal" | "EU" | "US-CA"
}

export interface RcfrResult {
  rcfrRoot: string;
  rcfrTag: string;
  prevRcfrTag: string;
  issuedAt: string;
}

// ── Types — AQIR ─────────────────────────────────────────────────────────────

export interface AqirInput {
  runId: string;           // legal verify run ID this quorum sealed
  agentCount: number;      // e.g. 4
  kappaThreshold: string;  // Fleiss' κ threshold, e.g. "0.6"
  outlierCutoff: string;   // e.g. "1.5" standard deviations
  quorumAlgorithm: string; // e.g. "fleiss-kappa-outlier-rejection-v1"
  quorumResult: string;    // "pass" | "fail" | "abstain"
}

export interface AqirResult {
  aqirRoot: string;
  aqirTag: string;
  prevAqirTag: string;
  issuedAt: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(msg: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(msg)));
}

async function hmacSha256(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}

// ── LECR construction ─────────────────────────────────────────────────────────

/**
 * Build a Legal Engine Configuration Receipt.
 * Call at each deployment; chain prevLecrTag across deployments.
 */
export async function buildLecrResult(
  key: string,
  input: LecrInput,
  prevLecrTag: string = GENESIS_LECR_TAG,
): Promise<LecrResult> {
  const issuedAt = new Date().toISOString();
  const lecrRoot = await sha256(
    [
      input.modelId,
      input.promptHash,
      input.tempThreshold,
      input.calibrationParamHash,
      input.engineVersion,
      input.deployedAt,
    ].join("|"),
  );
  const lecrTag = await hmacSha256(
    key,
    [lecrRoot, issuedAt, prevLecrTag].join("|"),
  );
  return { lecrRoot, lecrTag, prevLecrTag, issuedAt };
}

// ── RCFR construction ─────────────────────────────────────────────────────────

/**
 * Hash a regulatory corpus text/JSON into a 64-char rulesHash.
 */
export async function hashCorpus(corpus: unknown): Promise<string> {
  return sha256(typeof corpus === "string" ? corpus : JSON.stringify(corpus));
}

/**
 * Build a Regulatory Corpus Freshness Receipt.
 * Call when a new version of a regulation becomes effective.
 */
export async function buildRcfrResult(
  key: string,
  input: RcfrInput,
  prevRcfrTag: string = GENESIS_RCFR_TAG,
): Promise<RcfrResult> {
  const issuedAt = new Date().toISOString();
  const rcfrRoot = await sha256(
    [
      input.corpusId,
      input.corpusVersion,
      input.rulesHash,
      input.effectiveDate,
      input.jurisdiction,
    ].join("|"),
  );
  const rcfrTag = await hmacSha256(
    key,
    [rcfrRoot, issuedAt, prevRcfrTag].join("|"),
  );
  return { rcfrRoot, rcfrTag, prevRcfrTag, issuedAt };
}

// ── AQIR construction ─────────────────────────────────────────────────────────

/**
 * Build an Agent Quorum Integrity Receipt.
 * Call once per verification run after the quorum resolves.
 */
export async function buildAqirResult(
  key: string,
  input: AqirInput,
  prevAqirTag: string = GENESIS_AQIR_TAG,
): Promise<AqirResult> {
  const issuedAt = new Date().toISOString();
  const aqirRoot = await sha256(
    [
      input.runId,
      String(input.agentCount),
      input.kappaThreshold,
      input.outlierCutoff,
      input.quorumAlgorithm,
      input.quorumResult,
    ].join("|"),
  );
  const aqirTag = await hmacSha256(
    key,
    [aqirRoot, issuedAt, prevAqirTag].join("|"),
  );
  return { aqirRoot, aqirTag, prevAqirTag, issuedAt };
}
