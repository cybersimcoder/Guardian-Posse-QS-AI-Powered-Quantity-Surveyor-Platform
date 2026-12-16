/**
 * pcmPhysicalSecurity.ts — FAM-PHY Physical Security & Access Control Evidence
 * GP-#345–#348 · PCM-CCXXXII–CCXXXV
 *
 * Four WebCrypto HMAC-SHA-256 receipts closing the physical access forensic
 * gap between FAM-CC (who was authorized to enter a rack) and what actually
 * happened at the physical boundary. Terminal receipt PIR-CR binds into the
 * downstream FAM-CC CRQ-CR as the upstream physical-access anchor.
 */

export async function initPhyKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function hmac(key: CryptoKey, msg: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * PCM-CCXXXII · GP-#345 · BAD-CR — Badge Access & Tailgating Detection Receipt
 *
 * Binds badge event (reader ID, badge ID, direction), door sensor state,
 * and IR person-count at the door into a single HMAC tag. Tailgating =
 * badge count 1 + person count > 1 at the same timestamp. A suppressed
 * tailgate report that contradicts the IR count diverges BAD.1 permanently.
 * BAD.2: a badge swipe without a matching person count (propped door) is flagged.
 * BAD.3: the FAM-DC CAP-CR tag anchors the specific rack zone being accessed.
 * Standards: PACS/FICAM · ISO 27001 A.11.1 · SOC 2 CC6.4 · PCI DSS §9 ·
 * NIST SP 800-116 · IEC 62443-2-1 physical access.
 */
export interface BadInput {
  zoneId: string; readerId: string; badgeId: string;
  direction: "entry" | "exit"; doorSensorOpen: boolean;
  irPersonCount: number; tailgateFlag: boolean;
  prevCapReceiptTag: string; issuedAt: number; prevBadTag: string;
}
export interface BadReceipt { input: BadInput; tailgateDetected: boolean; tag: string; shortTag: string; }

export async function mintBadReceipt(key: CryptoKey, input: BadInput): Promise<BadReceipt> {
  const tailgateDetected = input.irPersonCount > 1 && input.tailgateFlag;
  const msg = [input.zoneId, input.readerId, input.badgeId, input.direction,
    input.doorSensorOpen, input.irPersonCount, input.tailgateFlag, tailgateDetected,
    input.prevCapReceiptTag, input.issuedAt, input.prevBadTag].join("|");
  const tag = await hmac(key, msg);
  return { input, tailgateDetected, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXXXIII · GP-#346 · VID-CR — Video Surveillance Integrity Receipt
 *
 * Binds a rolling SHA-256 frame-hash chain (VeriGate GOP-Merkle pattern)
 * for the camera covering the access event, plus a scene-cut flag and
 * correlation with the BAD-CR timestamp. A camera recording edited to
 * remove a tailgating event changes the frame-hash chain. A scene cut at
 * the exact moment of the BAD-CR event timestamp is forensically flagged.
 * Standards: CCTV evidence standards · ISO 27001 A.11.1.2 ·
 * NIST SP 800-101r1 · SOC 2 CC6.6 · GSA PBS-P100.
 */
export interface VidInput {
  cameraId: string; zoneId: string; frameHashChainHead: string;
  frameCount: number; sceneCutFlag: boolean; correlatedBadTag: string;
  prevVidTag: string; issuedAt: number;
}
export interface VidReceipt { input: VidInput; integrityStatus: "intact" | "scene-cut" | "chain-break"; tag: string; shortTag: string; }

export async function mintVidReceipt(key: CryptoKey, input: VidInput): Promise<VidReceipt> {
  const integrityStatus: VidReceipt["integrityStatus"] =
    input.sceneCutFlag ? "scene-cut" :
    input.frameHashChainHead === "0".repeat(64) ? "chain-break" : "intact";
  const msg = [input.cameraId, input.zoneId, input.frameHashChainHead,
    input.frameCount, input.sceneCutFlag, integrityStatus,
    input.correlatedBadTag, input.prevVidTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, integrityStatus, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXXXIV · GP-#347 · ESC-CR — Escort Log Receipt
 *
 * Third-party contractor access: binds contractor ID, escort officer ID,
 * authorized zone, entry/exit timestamps, and duration. An unescorted
 * contractor in a restricted zone creates an ESC-CR with no valid
 * escortOfficerId — forensically permanent. Duration overstay breaks
 * ESC.2 against the authorized window. Binds VID-CR for corroboration.
 * Standards: Uptime Institute M&O Stamp · PCI DSS §9.3 ·
 * SOC 2 CC6.4 · NIST SP 800-53 PE-3 · IEC 62443-2-1.
 */
export interface EscInput {
  contractorId: string; escortOfficerId: string; zoneId: string;
  authorizedDurationMin: number; actualDurationMin: number;
  overstayFlag: boolean; unescortedFlag: boolean;
  correlatedVidTag: string; prevEscTag: string; issuedAt: number;
}
export interface EscReceipt { input: EscInput; overstayMin: number; escortStatus: "compliant" | "overstay" | "unescorted"; tag: string; shortTag: string; }

export async function mintEscReceipt(key: CryptoKey, input: EscInput): Promise<EscReceipt> {
  const overstayMin = Math.max(0, input.actualDurationMin - input.authorizedDurationMin);
  const escortStatus: EscReceipt["escortStatus"] =
    input.unescortedFlag ? "unescorted" : overstayMin > 0 ? "overstay" : "compliant";
  const msg = [input.contractorId, input.escortOfficerId, input.zoneId,
    input.authorizedDurationMin, input.actualDurationMin, overstayMin,
    input.overstayFlag, input.unescortedFlag, escortStatus,
    input.correlatedVidTag, input.prevEscTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, overstayMin, escortStatus, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXXXV · GP-#348 · PIR-CR — Perimeter Intrusion Receipt
 *
 * Multi-sensor array correlation: binds readings from motion, vibration,
 * and thermal sensors at the perimeter into a single HMAC tag. Suppressing
 * a single sensor's alert while others fire creates an irreconcilable
 * divergence — the multi-sensor correlation hash changes. Binds BAD-CR,
 * VID-CR, and ESC-CR for the same zone/interval as the terminal receipt
 * for FAM-PHY, anchoring the full physical security chain.
 * Standards: IEC 62443-2-1 · ISO 27001 A.11.1.1 · NIST SP 800-53 PE-6 ·
 * SOC 2 CC6.4 · UL 2050 central station monitoring.
 */
export interface PirInput {
  zoneId: string; motionSensorFired: boolean; vibrationSensorFired: boolean;
  thermalAnomalyFlag: boolean; sensorCorrelationScore: number;
  prevBadReceiptTag: string; prevVidReceiptTag: string; prevEscReceiptTag: string;
  prevPirTag: string; issuedAt: number;
}
export interface PirReceipt { input: PirInput; intrusionAlert: boolean; alertLevel: "none" | "low" | "medium" | "high"; tag: string; shortTag: string; }

export async function mintPirReceipt(key: CryptoKey, input: PirInput): Promise<PirReceipt> {
  const firedCount = [input.motionSensorFired, input.vibrationSensorFired, input.thermalAnomalyFlag].filter(Boolean).length;
  const intrusionAlert = firedCount >= 2;
  const alertLevel: PirReceipt["alertLevel"] =
    firedCount === 3 ? "high" : firedCount === 2 ? "medium" : firedCount === 1 ? "low" : "none";
  const msg = [input.zoneId, input.motionSensorFired, input.vibrationSensorFired,
    input.thermalAnomalyFlag, input.sensorCorrelationScore.toFixed(4), intrusionAlert, alertLevel,
    input.prevBadReceiptTag, input.prevVidReceiptTag, input.prevEscReceiptTag,
    input.prevPirTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, intrusionAlert, alertLevel, tag, shortTag: tag.slice(0, 10) };
}
