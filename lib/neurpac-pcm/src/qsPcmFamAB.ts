/**
 * PCM-XCIX · FAM-AB: Site Photo Evidence Receipt (SPER)
 * PCM-C    · FAM-AB: Site Survey Video Receipt (SSVR)
 *
 * Two complementary inventions: SPER seals a nuclear decommissioning site photo
 * at capture time into a CRTA chain; SSVR seals a full video survey session's
 * frame-sequence Merkle root into a chain.
 *
 * SPER three-way composition:
 *   BPAR (device identity at boot) ∘ VeriGate image anchor (pHash + SHA-256)
 *   ∘ survey plan reference → single chain link
 *
 *   sperRoot = sha256(deviceId ∥ imagePhash ∥ imageSha256
 *                     ∥ surveyPlanRef ∥ captureTimestamp ∥ geoTag)
 *   sperTag  = HMAC-SHA-256(key, sperRoot ∥ issuedAt ∥ prevSperTag)
 *
 * SSVR frame-sequence Merkle composition (extends GBC/PCM-XXI):
 *   framesMerkleRoot = sha256(frame0Hash ∥ frame1Hash ∥ … ∥ frameNHash)
 *   ssvrRoot = sha256(deviceId ∥ sessionStart ∥ sessionEnd
 *                     ∥ framesMerkleRoot ∥ surveyZoneId)
 *   ssvrTag  = HMAC-SHA-256(key, ssvrRoot ∥ issuedAt ∥ prevSsvrTag)
 *
 * CMMC: SI.1-3.14.1 (image integrity), AU.2-3.3.1 (capture audit anchor),
 *       IA.3-3.5.3 (device identity from BPAR)
 * NRC:  NUREG-1757 Vol.1 §4.3, MARSSIM Ch.5 §5.5.2, 10 CFR 20.1501
 *
 * Browser-safe: Web Crypto API only — no Node.js imports.
 */

export const GENESIS_SPER_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

export const GENESIS_SSVR_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

// ── Types — SPER ─────────────────────────────────────────────────────────────

export interface SperInput {
  deviceId: string;          // from BPAR — identifies the field instrument at boot
  imagePhash: string;        // perceptual hash of the photo (any hex string, caller-computed)
  imageSha256: string;       // sha256 of the raw image bytes (64-char hex)
  surveyPlanRef: string;     // MARSSIM/MARSAME survey plan identifier
  captureTimestamp: string;  // ISO-8601 timestamp of photo capture (RTOS clock if available)
  geoTag: string;            // "lat,lon" or building/zone identifier if GPS unavailable
}

export interface SperResult {
  sperRoot: string;
  sperTag: string;
  prevSperTag: string;
  issuedAt: string;
  keyed: boolean;
}

// ── Types — SSVR ─────────────────────────────────────────────────────────────

export interface SsvrInput {
  deviceId: string;          // from BPAR — field camera/instrument identity
  sessionStart: string;      // ISO-8601 survey session start (RTOS clock)
  sessionEnd: string;        // ISO-8601 survey session end
  frameHashes: string[];     // ordered array of sha256 hashes for each frame
  surveyZoneId: string;      // room/zone identifier from the survey plan
}

export interface SsvrResult {
  framesMerkleRoot: string;  // sha256(frame0Hash ∥ frame1Hash ∥ … ∥ frameNHash)
  ssvrRoot: string;
  ssvrTag: string;
  prevSsvrTag: string;
  issuedAt: string;
  keyed: boolean;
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

// ── SPER construction ────────────────────────────────────────────────────────

/**
 * Build a Site Photo Evidence Receipt.
 *
 * @param key         HMAC key (any string in tests; 32-byte hex in production)
 * @param input       Photo capture parameters
 * @param prevSperTag Previous chain tag (GENESIS_SPER_TAG for the first receipt)
 */
export async function buildSperResult(
  key: string,
  input: SperInput,
  prevSperTag: string = GENESIS_SPER_TAG,
): Promise<SperResult> {
  const issuedAt = new Date().toISOString();
  const sperRoot = await sha256(
    [
      input.deviceId,
      input.imagePhash,
      input.imageSha256,
      input.surveyPlanRef,
      input.captureTimestamp,
      input.geoTag,
    ].join("|"),
  );
  const sperTag = await hmacSha256(
    key,
    [sperRoot, issuedAt, prevSperTag].join("|"),
  );
  return { sperRoot, sperTag, prevSperTag, issuedAt, keyed: true };
}

// ── SSVR construction ────────────────────────────────────────────────────────

/**
 * Compute the frames Merkle root for a video survey session.
 * framesMerkleRoot = sha256(frame0Hash ∥ frame1Hash ∥ … ∥ frameNHash)
 */
export async function computeFramesMerkleRoot(frameHashes: string[]): Promise<string> {
  if (frameHashes.length === 0) return await sha256("EMPTY_SESSION");
  return sha256(frameHashes.join("|"));
}

/**
 * Build a Site Survey Video Receipt.
 *
 * @param key         HMAC key
 * @param input       Video session parameters (includes ordered frame hashes)
 * @param prevSsvrTag Previous chain tag (GENESIS_SSVR_TAG for the first receipt)
 */
export async function buildSsvrResult(
  key: string,
  input: SsvrInput,
  prevSsvrTag: string = GENESIS_SSVR_TAG,
): Promise<SsvrResult> {
  const issuedAt       = new Date().toISOString();
  const framesMerkleRoot = await computeFramesMerkleRoot(input.frameHashes);
  const ssvrRoot       = await sha256(
    [
      input.deviceId,
      input.sessionStart,
      input.sessionEnd,
      framesMerkleRoot,
      input.surveyZoneId,
    ].join("|"),
  );
  const ssvrTag = await hmacSha256(
    key,
    [ssvrRoot, issuedAt, prevSsvrTag].join("|"),
  );
  return { framesMerkleRoot, ssvrRoot, ssvrTag, prevSsvrTag, issuedAt, keyed: true };
}
