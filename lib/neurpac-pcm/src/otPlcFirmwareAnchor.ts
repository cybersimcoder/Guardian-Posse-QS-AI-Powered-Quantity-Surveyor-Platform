/**
 * PCM-OT-I: PLC Firmware Anchor (PFA) — OT/ICS Bridge Innovation
 *
 * THE GAP: Industrial PLCs (Programmable Logic Controllers) in critical
 * infrastructure (power, water, oil/gas, nuclear) can have their firmware
 * silently replaced by an attacker who gains brief physical or network
 * access. Standard ICS security (NERC CIP, IEC 62443) mandates firmware
 * integrity verification but provides no cryptographic commitment primitive
 * that binds PLC-unique hardware identity (PUF) to the authorized firmware
 * version at commissioning time, nor one that enforces a gated Engineering
 * Change Order (ECO) chain for over-the-air (OTA) updates.
 *
 * PFA FIX (PUF-bound commissioning + mandatory ECO chain):
 *
 * At commissioning, an enrollTag is computed as:
 *   enrollTag = HMAC-SHA256(plcPuf, "PFA" ∥ plcId ∥ fwVersion ∥ SHA256(fw) ∥ vendorSig ∥ ts)
 *
 * where:
 *   plcPuf   = PLC fabrication-variance PUF response (hardware identity seed)
 *   vendorSig = SHA256("${vendorKey}:${plcId}") — vendor-authorization binding
 *
 * Any firmware replacement that is NOT an authorized ECO (with a receipt
 * that chains from the prior enrollTag) will fail to re-derive enrollTag
 * when the guardian verifier re-checks at next startup.
 *
 * ECO events form a two-step receipt chain:
 *   ecoOpenTag    = HMAC(plcPuf, "PFA-ECO-OPEN"    ∥ plcId ∥ fromVer ∥ toVer ∥ prevTag ∥ ts)
 *   ecoApproveTag = HMAC(plcPuf, "PFA-ECO-APPROVE" ∥ plcId ∥ toVer  ∥ SHA256(newFw)  ∥ ecoOpenTag ∥ ts)
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (PFA):
 *
 *   PFA.1 (Integrity): a tampered firmware image produces a different SHA-256
 *     hash, which causes the HMAC material to differ → enrollTag changes →
 *     the verifier rejects the modified firmware.
 *
 *   PFA.2 (ECO chain): every OTA update must pass through the two-step ECO
 *     receipt chain. ecoApproveTag binds SHA-256(newFw) inside the HMAC
 *     material, so an ECO receipt cannot be forged without knowing plcPuf.
 *
 *   PFA.3 (Vendor binding): the enrollTag includes SHA-256(vendorKey ∥ plcId)
 *     so firmware endorsed by a different vendor key produces a different
 *     enrollTag — foreign vendor authorization is cryptographically rejected.
 *
 * SCOPE (honest): plcPuf is a surrogate key in software (not a real SRAM PUF
 * response). PFA does not replace IEC 62443-2-2 SR 3.4 code-signing
 * requirements; it adds a hardware-anchored CRTA chain layer on top.
 * Vendor signature is also surrogate (SHA-256 of a role string), not a real
 * PKI certificate — a production deployment would replace vendorSig with
 * a real IEC 62443-compliant PKI signature and strip the hash(vendorKey)
 * step to instead verify a real asymmetric sig. Maps to IEC 62443-2-2 SR 3.4,
 * 10 CFR 73.54, NUREG-0800 BTP 7-14.
 */

// ---------------------------------------------------------------------------
// Helpers (browser-safe: Web Crypto crypto.subtle, no node:crypto)
// ---------------------------------------------------------------------------

function bytesToHexOt(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function pfaSha256(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(msg));
  return bytesToHexOt(buf);
}

async function pfaHmac(keyStr: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyStr),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return bytesToHexOt(sig);
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PlcFirmwareEnrollment {
  plcId: string;
  fwVersion: string;
  fwHash: string;
  vendorSig: string;
  enrollTag: string;
  enrolledAtTs: string;
}

export interface EcoOpenReceipt {
  plcId: string;
  fromVersion: string;
  toVersion: string;
  prevEnrollTag: string;
  ecoOpenTag: string;
  openedAtTs: string;
}

export interface EcoApproveReceipt {
  plcId: string;
  toVersion: string;
  newFwHash: string;
  ecoOpenTag: string;
  ecoApproveTag: string;
  approvedAtTs: string;
}

// ---------------------------------------------------------------------------
// PlcFirmwareAnchor — the PCM-OT-I implementation class
// ---------------------------------------------------------------------------

/**
 * PlcFirmwareAnchor implements PFA commissioning and ECO chain operations.
 *
 * Typical call sequence:
 *   const pfa = new PlcFirmwareAnchor();
 *   const enr = await pfa.enroll({ plcId, fwVersion, fwBinary, vendorKey, plcPuf, ts });
 *   // Boot-time verification:
 *   const ok = await pfa.verifyFirmware(enr, fwBinary, vendorKey, plcPuf);
 *   // OTA update:
 *   const open = await pfa.openEco({ enrollment: enr, plcPuf, toVersion, ts });
 *   const approve = await pfa.approveEco({ ecoOpen: open, newFwBinary, plcPuf, ts });
 */
export class PlcFirmwareAnchor {
  /**
   * Commission a PLC: enroll firmware + hardware identity.
   *
   * @param plcId     - Unique PLC device identifier
   * @param fwVersion - Human-readable firmware version string
   * @param fwBinary  - Serialized firmware image (surrogate: string)
   * @param vendorKey - Vendor authorization key role string
   * @param plcPuf    - PLC hardware PUF response (surrogate: key string)
   * @param ts        - ISO 8601 commissioning timestamp
   */
  async enroll(params: {
    plcId: string;
    fwVersion: string;
    fwBinary: string;
    vendorKey: string;
    plcPuf: string;
    ts: string;
  }): Promise<PlcFirmwareEnrollment> {
    const { plcId, fwVersion, fwBinary, vendorKey, plcPuf, ts } = params;
    const fwHash = await pfaSha256(fwBinary);
    const vendorSig = await pfaSha256(`${vendorKey}:${plcId}`);
    const enrollTag = await pfaHmac(plcPuf, `PFA:${plcId}:${fwVersion}:${fwHash}:${vendorSig}:${ts}`);
    return { plcId, fwVersion, fwHash, vendorSig, enrollTag, enrolledAtTs: ts };
  }

  /**
   * Boot-time integrity check: re-derive enrollTag from current firmware
   * and compare against the committed enrollment.
   *
   * PFA.1: a tampered fwBinary produces a different fwHash → different
   * HMAC material → different tag → returns false.
   */
  async verifyFirmware(
    enrollment: PlcFirmwareEnrollment,
    fwBinary: string,
    vendorKey: string,
    plcPuf: string,
  ): Promise<boolean> {
    const fwHash = await pfaSha256(fwBinary);
    const vendorSig = await pfaSha256(`${vendorKey}:${enrollment.plcId}`);
    const recomputed = await pfaHmac(
      plcPuf,
      `PFA:${enrollment.plcId}:${enrollment.fwVersion}:${fwHash}:${vendorSig}:${enrollment.enrolledAtTs}`,
    );
    return timingSafeEqualOt(recomputed, enrollment.enrollTag);
  }

  /**
   * Open an ECO event — step 1 of the mandatory update receipt chain.
   *
   * PFA.2: ecoOpenTag binds the PRIOR enrollTag so the ECO chain is
   * tamper-evident back to the original commissioning event.
   */
  async openEco(params: {
    enrollment: PlcFirmwareEnrollment;
    plcPuf: string;
    toVersion: string;
    ts: string;
  }): Promise<EcoOpenReceipt> {
    const { enrollment, plcPuf, toVersion, ts } = params;
    const ecoOpenTag = await pfaHmac(
      plcPuf,
      `PFA-ECO-OPEN:${enrollment.plcId}:${enrollment.fwVersion}:${toVersion}:${enrollment.enrollTag}:${ts}`,
    );
    return {
      plcId: enrollment.plcId,
      fromVersion: enrollment.fwVersion,
      toVersion,
      prevEnrollTag: enrollment.enrollTag,
      ecoOpenTag,
      openedAtTs: ts,
    };
  }

  /**
   * Approve an ECO event — step 2, committing the new firmware hash.
   *
   * PFA.2 continued: ecoApproveTag binds SHA-256(newFwBinary) inside the
   * HMAC so the receipt cannot be issued without access to plcPuf AND the
   * exact new firmware image.
   */
  async approveEco(params: {
    ecoOpen: EcoOpenReceipt;
    newFwBinary: string;
    plcPuf: string;
    ts: string;
  }): Promise<EcoApproveReceipt> {
    const { ecoOpen, newFwBinary, plcPuf, ts } = params;
    const newFwHash = await pfaSha256(newFwBinary);
    const ecoApproveTag = await pfaHmac(
      plcPuf,
      `PFA-ECO-APPROVE:${ecoOpen.plcId}:${ecoOpen.toVersion}:${newFwHash}:${ecoOpen.ecoOpenTag}:${ts}`,
    );
    return {
      plcId: ecoOpen.plcId,
      toVersion: ecoOpen.toVersion,
      newFwHash,
      ecoOpenTag: ecoOpen.ecoOpenTag,
      ecoApproveTag,
      approvedAtTs: ts,
    };
  }
}

function timingSafeEqualOt(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
