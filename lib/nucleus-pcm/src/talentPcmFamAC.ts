/**
 * PCM-CI  · FAM-AC: Recruiting Candidate Chain Receipt (RCCR)
 * PCM-CII · FAM-AC: Sequence Integrity Receipt (SIR)
 *
 * Two complementary inventions sealing the Talent Scout recruiting pipeline into
 * a CRTA chain — proving audit-trail integrity for every candidate pipeline event
 * and proving that the sequence configuration cannot be silently altered after launch.
 *
 * RCCR per-event seal:
 *   rccrRoot = sha256(candidateId ∥ sequenceId ∥ scoutId
 *                     ∥ eventType ∥ eventHash ∥ eventTimestamp)
 *   rccrTag  = HMAC-SHA-256(key, rccrRoot ∥ issuedAt ∥ prevRccrTag)
 *
 *   eventHash = sha256(JSON.stringify(event payload)) — seals the actual message
 *   or interview response content so any body change is detected.
 *
 *   eventType ∈ { "outreach_sent" | "reply_received" | "interview_scheduled"
 *                | "interview_completed" | "offer_extended" | "hired" | "declined" }
 *
 * SIR sequence-launch seal:
 *   configHash = sha256(JSON.stringify(sequenceConfig))
 *   sirRoot    = sha256(sequenceId ∥ scoutId ∥ configHash
 *                       ∥ launchTimestamp ∥ targetVertical)
 *   sirTag     = HMAC-SHA-256(key, sirRoot ∥ issuedAt ∥ prevSirTag)
 *
 *   Any post-launch template change, targeting-criteria drift, or scoring-threshold
 *   edit is detected by sirRoot divergence.
 *
 * EEOC / FTC: AU.2-3.3.1 audit anchor, AC.3-3.1.2 access scope, IA.3-3.5.3 identity.
 * GDPR Art. 22 / NY Local Law 144: documented automated-decision audit trail.
 *
 * Browser-safe: Web Crypto API only.
 */

export const GENESIS_RCCR_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

export const GENESIS_SIR_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

export type RccrEventType =
  | "outreach_sent"
  | "reply_received"
  | "interview_scheduled"
  | "interview_completed"
  | "offer_extended"
  | "hired"
  | "declined";

// ── Types — RCCR ─────────────────────────────────────────────────────────────

export interface RccrInput {
  candidateId: string;      // recruiting_contacts.id or external identifier
  sequenceId: string;       // recruiter_sequences.id
  scoutId: string;          // scout identifier (from recruiter_sequences.scout_name)
  eventType: RccrEventType;
  eventHash: string;        // sha256(JSON.stringify(event payload)) — caller-computed
  eventTimestamp: string;   // ISO-8601
}

export interface RccrResult {
  rccrRoot: string;
  rccrTag: string;
  prevRccrTag: string;
  issuedAt: string;
}

// ── Types — SIR ──────────────────────────────────────────────────────────────

export interface SirInput {
  sequenceId: string;
  scoutId: string;
  configHash: string;       // sha256(JSON.stringify(sequence config)) — caller-computed
  launchTimestamp: string;  // ISO-8601
  targetVertical: string;   // e.g. "nuclear" | "logistics" | "medical"
}

export interface SirResult {
  sirRoot: string;
  sirTag: string;
  prevSirTag: string;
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

// ── RCCR construction ─────────────────────────────────────────────────────────

/**
 * Hash an arbitrary event payload object into a 64-char hex eventHash.
 * Call this in the browser before passing to buildRccrResult.
 */
export async function hashEventPayload(payload: unknown): Promise<string> {
  return sha256(JSON.stringify(payload));
}

/**
 * Build a Recruiting Candidate Chain Receipt.
 *
 * @param key          HMAC key
 * @param input        Event parameters
 * @param prevRccrTag  Previous chain tag (GENESIS_RCCR_TAG for first receipt)
 */
export async function buildRccrResult(
  key: string,
  input: RccrInput,
  prevRccrTag: string = GENESIS_RCCR_TAG,
): Promise<RccrResult> {
  const issuedAt = new Date().toISOString();
  const rccrRoot = await sha256(
    [
      input.candidateId,
      input.sequenceId,
      input.scoutId,
      input.eventType,
      input.eventHash,
      input.eventTimestamp,
    ].join("|"),
  );
  const rccrTag = await hmacSha256(
    key,
    [rccrRoot, issuedAt, prevRccrTag].join("|"),
  );
  return { rccrRoot, rccrTag, prevRccrTag, issuedAt };
}

// ── SIR construction ──────────────────────────────────────────────────────────

/**
 * Hash a sequence configuration object into a 64-char hex configHash.
 */
export async function hashSequenceConfig(config: unknown): Promise<string> {
  return sha256(JSON.stringify(config));
}

/**
 * Build a Sequence Integrity Receipt.
 *
 * @param key         HMAC key
 * @param input       Sequence launch parameters
 * @param prevSirTag  Previous chain tag (GENESIS_SIR_TAG for first receipt)
 */
export async function buildSirResult(
  key: string,
  input: SirInput,
  prevSirTag: string = GENESIS_SIR_TAG,
): Promise<SirResult> {
  const issuedAt = new Date().toISOString();
  const sirRoot  = await sha256(
    [
      input.sequenceId,
      input.scoutId,
      input.configHash,
      input.launchTimestamp,
      input.targetVertical,
    ].join("|"),
  );
  const sirTag = await hmacSha256(
    key,
    [sirRoot, issuedAt, prevSirTag].join("|"),
  );
  return { sirRoot, sirTag, prevSirTag, issuedAt };
}
