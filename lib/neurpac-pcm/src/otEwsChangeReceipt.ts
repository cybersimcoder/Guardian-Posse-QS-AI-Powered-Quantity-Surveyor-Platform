/**
 * PCM-OT-II: Engineering Workstation Change Receipt (EWCR) — OT/ICS Bridge
 *
 * THE GAP: Engineering Workstations (EWSs) in ICS environments are the
 * primary attack surface for PLC logic modification. IEC 62443-2-1 §4.3.4
 * and NERC CIP-010 R1 require change management for industrial devices, but
 * there is no cryptographic receipt primitive that:
 *   (a) commits the before-state configuration hash at change-open time, and
 *   (b) binds the after-state configuration hash at change-approve time,
 * while anchoring BOTH to the EWS hardware identity (PUF) so that only the
 * authorised workstation can have issued the receipt.
 *
 * EWCR FIX (two-step config-change receipt with EWS PUF binding):
 *
 * openTag    = HMAC(ewsPuf, "EWCR_OPEN"    ∥ prevTag ∥ changeId ∥ SHA256(before) ∥ analystId ∥ ts)
 * approveTag = HMAC(ewsPuf, "EWCR_APPROVE" ∥ openTag ∥ changeId ∥ SHA256(after)  ∥ approverId ∥ ts)
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (EWCR):
 *
 *   EWCR.1 (Config change detectable): SHA-256(beforeConfig) ≠ SHA-256(afterConfig)
 *     whenever the configuration changes — any edit is reflected in the hash
 *     and therefore in approveTag.
 *
 *   EWCR.2 (EWS PUF binding): a receipt produced by a different EWS (foreign
 *     ewsPuf) yields a different openTag over identical inputs — the EWS that
 *     issued the receipt is cryptographically identified.
 *
 *   EWCR.3 (Chain continuity): approveTag binds openTag in its HMAC material,
 *     forming a tamper-evident link between the open and approve steps — an
 *     approveTag cannot be reattached to a different openTag.
 *
 * SCOPE (honest): ewsPuf and analystId are surrogate strings in software.
 * In production, ewsPuf would come from the EWS SRAM PUF; analystId from a
 * hardware token or smart-card challenge-response. Maps to IEC 62443-2-1
 * §4.3.4, NERC CIP-010 R1, IEC 62443-3-3 SR 7.8.
 */

// ---------------------------------------------------------------------------
// Helpers (browser-safe: Web Crypto crypto.subtle)
// ---------------------------------------------------------------------------

function bytesToHexEw(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function ewSha256(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(msg));
  return bytesToHexEw(buf);
}

async function ewHmac(keyStr: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyStr),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return bytesToHexEw(sig);
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface EwsOpenReceipt {
  changeId: string;
  prevTag: string;
  beforeHash: string;
  analystId: string;
  openTag: string;
  openedAtTs: string;
}

export interface EwsApproveReceipt {
  changeId: string;
  afterHash: string;
  approverId: string;
  openTag: string;
  approveTag: string;
  approvedAtTs: string;
}

// ---------------------------------------------------------------------------
// EwsChangeReceiptChain — the PCM-OT-II implementation class
// ---------------------------------------------------------------------------

/**
 * EwsChangeReceiptChain issues and verifies two-step config-change receipts.
 *
 * Typical call sequence:
 *   const chain = new EwsChangeReceiptChain();
 *   const beforeHash = await chain.hashConfig(beforeConfig);
 *   const open = await chain.openChange({ changeId, prevTag, beforeConfig, analystId, ewsPuf, ts });
 *   const approve = await chain.approveChange({ openReceipt: open, afterConfig, approverId, ewsPuf, ts });
 *   const ok = await chain.verifyApproval(open, approve, afterConfig);
 */
export class EwsChangeReceiptChain {
  /** Compute SHA-256 of a serialised config blob (EWCR.1 primitive). */
  async hashConfig(config: string): Promise<string> {
    return ewSha256(config);
  }

  /**
   * Open a change: commit the before-state hash, EWS PUF, and analyst identity.
   *
   * EWCR.2: ewsPuf is bound into openTag's HMAC key — any other EWS produces
   * a different tag over identical inputs.
   */
  async openChange(params: {
    changeId: string;
    prevTag: string;
    beforeConfig: string;
    analystId: string;
    ewsPuf: string;
    ts: string;
  }): Promise<EwsOpenReceipt> {
    const { changeId, prevTag, beforeConfig, analystId, ewsPuf, ts } = params;
    const beforeHash = await ewSha256(beforeConfig);
    const openTag = await ewHmac(
      ewsPuf,
      `EWCR_OPEN:${prevTag}:${changeId}:${beforeHash}:${analystId}:${ts}`,
    );
    return { changeId, prevTag, beforeHash, analystId, openTag, openedAtTs: ts };
  }

  /**
   * Approve a change: commit the after-state hash, binding openTag.
   *
   * EWCR.3: approveTag includes openTag in its HMAC material → tamper-evident
   * linkage between open and approve steps.
   */
  async approveChange(params: {
    openReceipt: EwsOpenReceipt;
    afterConfig: string;
    approverId: string;
    ewsPuf: string;
    ts: string;
  }): Promise<EwsApproveReceipt> {
    const { openReceipt, afterConfig, approverId, ewsPuf, ts } = params;
    const afterHash = await ewSha256(afterConfig);
    const approveTag = await ewHmac(
      ewsPuf,
      `EWCR_APPROVE:${openReceipt.openTag}:${openReceipt.changeId}:${afterHash}:${approverId}:${ts}`,
    );
    return {
      changeId: openReceipt.changeId,
      afterHash,
      approverId,
      openTag: openReceipt.openTag,
      approveTag,
      approvedAtTs: ts,
    };
  }

  /**
   * Verify that an approveReceipt correctly chains from openReceipt
   * using the same ewsPuf.
   *
   * EWCR.3: re-derives approveTag and compares timing-safely.
   */
  async verifyApproval(
    openReceipt: EwsOpenReceipt,
    approveReceipt: EwsApproveReceipt,
    afterConfig: string,
    ewsPuf: string,
  ): Promise<boolean> {
    const afterHash = await ewSha256(afterConfig);
    const expected = await ewHmac(
      ewsPuf,
      `EWCR_APPROVE:${openReceipt.openTag}:${openReceipt.changeId}:${afterHash}:${approveReceipt.approverId}:${approveReceipt.approvedAtTs}`,
    );
    return timingSafeEqualEw(expected, approveReceipt.approveTag);
  }
}

function timingSafeEqualEw(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
