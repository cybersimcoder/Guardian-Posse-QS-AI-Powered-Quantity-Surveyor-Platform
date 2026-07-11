/**
 * PCM-OT-IV: Safety Instrumented System Receipt (SISR) — OT/ICS Bridge
 *
 * THE GAP: Safety Instrumented Systems (SIS) in process safety environments
 * (chemical, nuclear, oil/gas) perform automatic process shutdowns (trips)
 * and resets according to Safety Instrumented Functions (SIFs). IEC 61511
 * §11.8 and IEC 61508 §7.4 require audit trails of SIF activations, but
 * no existing standard mandates a cryptographic CRTA chain that:
 *   (a) hardware-binds each event to the SIS PUF (proving it was issued
 *       by the authorised SIS, not a spoofed EWS or SCADA historian), and
 *   (b) chains each event to the previous tag, so the temporal ordering of
 *       trip → reset → proof-test can be proved without relying on the
 *       integrity of a central historian's clock or database.
 *
 * SISR FIX (SIS PUF-bound CRTA chain for SIF lifecycle events):
 *
 * Each SIS event is reduced to an event hash:
 *   evHash = SHA-256(sifId ∥ ":" ∥ eventType ∥ ":" ∥ values ∥ ":" ∥ ts)
 *
 * A CRTA receipt tag is issued as:
 *   tag = HMAC(sisPuf, "SISR" ∥ prevTag ∥ evHash ∥ analystId ∥ ts)
 *
 * where prevTag is "genesis" for the first event in a session, or the tag
 * of the immediately preceding SIS event. The chain binds each event to
 * all prior events via the HMAC chain.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (SISR):
 *
 *   SISR.1 (Non-repudiation): each SIS event produces a distinct tag because
 *     evHash differs per event content — no two distinct events can produce
 *     the same SISR receipt (collision resistance of SHA-256 + HMAC).
 *
 *   SISR.2 (Chain ordering): tag[n] re-derives deterministically from tag[n-1]
 *     — a verifier can replay the chain from genesis and confirm the temporal
 *     ordering of all SIS events cryptographically.
 *
 *   SISR.3 (SIS PUF binding): a receipt issued by a different SIS (foreign
 *     sisPuf) produces a different tag for identical event content — the SIS
 *     hardware identity is bound into every receipt.
 *
 * SCOPE (honest): sisPuf is a surrogate key in software. In production it
 * would come from the SIS processor's SRAM PUF or embedded HSM. analystId
 * is also a surrogate (e.g. smart-card token ID in a real deployment).
 * SISR does not replace SIL validation or on-demand proof testing; it adds
 * an auditable CRTA chain on top of existing SIS event logs. Maps to
 * IEC 61511 §11.8, IEC 61508 §7.4, 10 CFR 50 App B Criterion XVII.
 */

// ---------------------------------------------------------------------------
// Helpers (browser-safe: Web Crypto crypto.subtle)
// ---------------------------------------------------------------------------

function bytesToHexSis(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sisSha256(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(msg));
  return bytesToHexSis(buf);
}

async function sisHmac(keyStr: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyStr),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return bytesToHexSis(sig);
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SisEventType = "TRIP" | "RESET" | "PROOF-TEST" | "BYPASS" | "DEMAND";

export interface SisEvent {
  sifId: string;
  type: SisEventType | string;
  values: string;
  ts: string;
}

export interface SisReceipt {
  sifId: string;
  eventType: string;
  evHash: string;
  prevTag: string;
  tag: string;
  analystId: string;
  ts: string;
}

// ---------------------------------------------------------------------------
// SisReceiptChain — the PCM-OT-IV implementation class
// ---------------------------------------------------------------------------

/**
 * SisReceiptChain issues and verifies CRTA chain receipts for SIS events.
 *
 * Typical call sequence:
 *   const chain = new SisReceiptChain();
 *   const receipts = await chain.buildChain(events, sisPuf, analystId);
 *   const ok = await chain.verifyChain(receipts, sisPuf, analystId);
 */
export class SisReceiptChain {
  /**
   * Record a single SIS event as a CRTA chain receipt.
   *
   * SISR.3: sisPuf is the HMAC key — a different SIS hardware identity
   * produces a different tag over identical event content.
   *
   * SISR.2: prevTag chains this receipt to the prior event.
   */
  async recordEvent(
    prevTag: string,
    event: SisEvent,
    sisPuf: string,
    analystId: string,
  ): Promise<SisReceipt> {
    const evHash = await sisSha256(`${event.sifId}:${event.type}:${event.values}:${event.ts}`);
    const tag = await sisHmac(sisPuf, `SISR:${prevTag}:${evHash}:${analystId}:${event.ts}`);
    return {
      sifId: event.sifId,
      eventType: event.type,
      evHash,
      prevTag,
      tag,
      analystId,
      ts: event.ts,
    };
  }

  /**
   * Build a full CRTA chain from a sequence of SIS events.
   *
   * The chain starts from "genesis" and each receipt's tag becomes the
   * prevTag for the next event.
   *
   * SISR.1: all events produce distinct tags (unique event content → unique evHash).
   * SISR.2: each tag is bound to the prior tag via HMAC material.
   */
  async buildChain(
    events: SisEvent[],
    sisPuf: string,
    analystId: string,
  ): Promise<SisReceipt[]> {
    const receipts: SisReceipt[] = [];
    let prev = "genesis";
    for (const event of events) {
      const receipt = await this.recordEvent(prev, event, sisPuf, analystId);
      receipts.push(receipt);
      prev = receipt.tag;
    }
    return receipts;
  }

  /**
   * Verify a full CRTA chain — re-derives every tag from genesis and
   * checks that the committed chain matches.
   *
   * SISR.2: confirms temporal ordering is cryptographically proved.
   * SISR.3: any receipt from a foreign SIS will fail re-derivation.
   *
   * Returns true only if every receipt in the chain verifies correctly.
   */
  async verifyChain(
    receipts: SisReceipt[],
    sisPuf: string,
    analystId: string,
  ): Promise<boolean> {
    let prev = "genesis";
    for (const receipt of receipts) {
      // Use the committed evHash stored in the receipt — the chain verification
      // check is: does HMAC(sisPuf, SISR ∥ prevTag ∥ evHash ∥ analystId ∥ ts) equal tag?
      // This proves the receipt was issued by the correct SIS (sisPuf binding) and
      // chains correctly from the prior event (prevTag binding).
      const recomputed = await sisHmac(
        sisPuf,
        `SISR:${prev}:${receipt.evHash}:${analystId}:${receipt.ts}`,
      );
      if (!timingSafeEqualSis(recomputed, receipt.tag)) return false;
      prev = receipt.tag;
    }
    return true;
  }
}

function timingSafeEqualSis(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
