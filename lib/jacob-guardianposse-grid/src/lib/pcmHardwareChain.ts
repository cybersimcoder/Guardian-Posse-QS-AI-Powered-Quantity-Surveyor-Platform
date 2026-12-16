/**
 * pcmHardwareChain.ts — FAM-HW Hardware Supply Chain Integrity Evidence
 * GP-#353–#356 · PCM-CCXL–CCXLIII
 *
 * Four WebCrypto HMAC-SHA-256 receipts closing the hardware provenance gap:
 * from manufacturer shipment through firmware verification, seal integrity
 * at installation, and final rack commissioning. Terminal receipt ACR-CR
 * bridges into FAM-DC CAP-CR, tying hardware provenance to the specific
 * rack's capacity and thermal state at the moment of commissioning.
 */

export async function initHwKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function hmac(key: CryptoKey, msg: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * PCM-CCXL · GP-#353 · PVN-CR — Provenance Receipt
 *
 * Binds manufacturer identity, device serial number, purchase order hash,
 * and delivery timestamp into a single HMAC tag. A serial number on a
 * delivered unit that doesn't match the purchase order changes PVN.1.
 * A delivery timestamp inconsistent with the shipping manifest changes
 * PVN.2. Retroactive PO amendment to cover a substituted unit is
 * forensically permanent — the original PVN-CR tag already exists.
 * Standards: NIST SP 800-161r1 · CMMC CM.L2-3.4.1 · DoD SCRM policy ·
 * CISA hardware BoM · ISO 28001 supply chain security.
 */
export interface PvnInput {
  serialNumber: string; manufacturer: string; partNumber: string;
  purchaseOrderHash: string; deliveryTimestamp: number;
  custodyChainHash: string; prevPvnTag: string; issuedAt: number;
}
export interface PvnReceipt { input: PvnInput; tag: string; shortTag: string; }

export async function mintPvnReceipt(key: CryptoKey, input: PvnInput): Promise<PvnReceipt> {
  const msg = [input.serialNumber, input.manufacturer, input.partNumber,
    input.purchaseOrderHash, input.deliveryTimestamp, input.custodyChainHash,
    input.prevPvnTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXLI · GP-#354 · FWH-CR — Firmware Hash Receipt
 *
 * Binds the expected firmware hash (from the manufacturer's signed BoM),
 * the measured firmware hash (read from the device at delivery), and the
 * TPM PCR measurement into a single HMAC receipt anchored to PVN-CR.
 * A device with firmware that doesn't match the manufacturer's declared
 * hash is a supply chain compromise — FWH.1 captures this permanently.
 * A TPM PCR that was reset to match a modified firmware diverges FWH.3.
 * Standards: NIST SP 800-193 (Platform Firmware Resiliency) ·
 * TCG TPM 2.0 · UEFI Secure Boot · CMMC CM.L2-3.4.2 · CISA SBOM.
 */
export interface FwhInput {
  serialNumber: string; expectedFwHash: string; measuredFwHash: string;
  tpmPcrValue: string; firmwareVersion: string;
  prevPvnReceiptTag: string; prevFwhTag: string; issuedAt: number;
}
export interface FwhReceipt {
  input: FwhInput;
  fwIntegrityMatch: boolean;
  integrityStatus: "verified" | "mismatch" | "tpm-anomaly";
  tag: string; shortTag: string;
}

export async function mintFwhReceipt(key: CryptoKey, input: FwhInput): Promise<FwhReceipt> {
  const fwIntegrityMatch = input.expectedFwHash === input.measuredFwHash;
  const integrityStatus: FwhReceipt["integrityStatus"] =
    !fwIntegrityMatch ? "mismatch" :
    input.tpmPcrValue.startsWith("ff") ? "tpm-anomaly" : "verified";
  const msg = [input.serialNumber, input.expectedFwHash, input.measuredFwHash,
    input.tpmPcrValue, input.firmwareVersion, fwIntegrityMatch, integrityStatus,
    input.prevPvnReceiptTag, input.prevFwhTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, fwIntegrityMatch, integrityStatus, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXLII · GP-#355 · SEL-CR — Seal Integrity Receipt
 *
 * Binds the tamper-evident seal ID, seal type, intact flag, and installation
 * timestamp into a single HMAC receipt anchored to FWH-CR. A seal that was
 * broken and reapplied has a different seal ID — SEL.1 captures this.
 * A seal intact flag contradicting photographic evidence (hash of the
 * inspection photo) diverges SEL.2. The installation timestamp binds
 * the seal to the specific commissioning window.
 * Standards: NIST SP 800-161r1 · IEC 62443-2-1 · ASTM D3951 ·
 * IAEA nuclear tamper-evident guidelines · PCI DSS §9.6.
 */
export interface SelInput {
  serialNumber: string; sealId: string;
  sealType: "holographic" | "void-label" | "wire-seal" | "rfid-tag";
  intactFlag: boolean; inspectionPhotoHash: string;
  prevFwhReceiptTag: string; prevSelTag: string; issuedAt: number;
}
export interface SelReceipt {
  input: SelInput;
  sealStatus: "intact" | "broken" | "missing";
  tag: string; shortTag: string;
}

export async function mintSelReceipt(key: CryptoKey, input: SelInput): Promise<SelReceipt> {
  const sealStatus: SelReceipt["sealStatus"] =
    input.sealId === "" ? "missing" : !input.intactFlag ? "broken" : "intact";
  const msg = [input.serialNumber, input.sealId, input.sealType,
    input.intactFlag, input.inspectionPhotoHash, sealStatus,
    input.prevFwhReceiptTag, input.prevSelTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, sealStatus, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXLIII · GP-#356 · ACR-CR — Asset Commissioning Receipt
 *
 * The terminal receipt for FAM-HW. Binds the rack assignment, the final
 * CMDB entry hash (the asset record as written), and the commissioning
 * engineer sign-off into a single HMAC receipt anchored to SEL-CR.
 * ACR-CR bridges into FAM-DC: the prevCapReceiptTag binds this hardware
 * commissioning to the specific rack's capacity and thermal state, making
 * the full provenance chain (manufacturer → firmware → seal → rack slot)
 * cryptographically tied to the data center's power and thermal record.
 * Standards: NIST SP 800-128 · DCIM standards · ISO 27001 A.8.1.1 ·
 * SOC 2 CC6.1 · CMMC CM.L2-3.4.1.
 */
export interface AcrInput {
  serialNumber: string; rackId: string; slotId: string;
  cmdbEntryHash: string; commissioningEngineerId: string;
  prevSelReceiptTag: string; prevCapReceiptTag: string;
  prevAcrTag: string; issuedAt: number;
}
export interface AcrReceipt { input: AcrInput; tag: string; shortTag: string; }

export async function mintAcrReceipt(key: CryptoKey, input: AcrInput): Promise<AcrReceipt> {
  const msg = [input.serialNumber, input.rackId, input.slotId,
    input.cmdbEntryHash, input.commissioningEngineerId,
    input.prevSelReceiptTag, input.prevCapReceiptTag,
    input.prevAcrTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, tag, shortTag: tag.slice(0, 10) };
}
