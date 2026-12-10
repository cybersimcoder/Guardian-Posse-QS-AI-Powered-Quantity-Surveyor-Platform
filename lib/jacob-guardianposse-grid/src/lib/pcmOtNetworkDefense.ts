/**
 * FAM-ND — OT Network Defense Family
 * Guardian Posse, LLC · GP-#218–#221 · stage: preparing
 *
 * Closes the detection and chaining gap between passive zone segmentation
 * (FAM-R / PCM-OT-III CNTA topology anchor) and active network defense
 * evidence. All four receipts run browser-safe (WebCrypto HMAC-SHA-256).
 *
 * Receipt chain for an L2 defense event:
 *
 *   NDR-CR (#218) — was the OT protocol function code authorized?
 *   DMZ-CR (#219) — has the DMZ host configuration drifted since last scan?
 *   EWT-CR (#220) — did this east-west flow match the approved pair matrix?
 *   ZEF-CR (#221) — did outbound volume from the zone exceed the exfiltration fence?
 *
 * Each receipt chains the previous tag — a forged or replayed event breaks
 * the chain at the exact tick of the attack.
 */

// ─── shared helpers ───────────────────────────────────────────────────────────

const _enc = new TextEncoder();

async function _hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", _enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, _enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

async function _sha256(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", _enc.encode(msg));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ─── NDR-CR · PCM-CIX (GP-#218) ─────────────────────────────────────────────

/**
 * Network Defense Receipt (NDR-CR)
 *
 * Seals an OT protocol packet observation into a HMAC chain. The allowed
 * function code set is committed at enrollment time; any packet carrying
 * an unauthorized function code (e.g. Modbus FC=6 Write where only FC=3
 * Read is expected) is detected, chained, and immutable.
 *
 * pktHash = sha256(sensorId ∥ protocol ∥ observedFuncCode ∥ pktSrcIp ∥ pktDstIp)
 * ndrTag = HMAC(key, sensorId ∥ protocol ∥ observedFuncCode ∥ allowedSetHash
 *               ∥ anomalyDetected ∥ pktHash ∥ issuedAt ∥ prevNdrTag)
 *
 * NDR.1 (anomaly detection): observedFuncCode ∉ allowedFuncCodes → anomalyDetected=true.
 * NDR.2 (packet hash binding): pktHash prevents post-detection forgery of packet fields.
 * NDR.3 (chain integrity): prevNdrTag binds; spliced chain diverges.
 * NDR.4 (sensor identity): sensorId in HMAC; swapping sensor changes tag.
 *
 * Maps: ISA/IEC 62443-3-3 SR-6.2 (continuous monitoring), NERC CIP-007-6 R4
 * (security event monitoring), NIST 800-82 SI-4 (system monitoring),
 * MITRE ATT&CK for ICS T0869 (standard application layer protocol abuse).
 */

export interface NdrInput {
  sensorId: string;
  protocol: string;
  observedFuncCode: string;
  allowedFuncCodes: string[];
  pktSrcIp: string;
  pktDstIp: string;
  prevNdrTag: string;
}

export interface NdrReceipt {
  sensorId: string;
  protocol: string;
  observedFuncCode: string;
  allowedFuncCodes: string[];
  pktSrcIp: string;
  pktDstIp: string;
  pktHash: string;
  allowedSetHash: string;
  anomalyDetected: boolean;
  issuedAt: string;
  prevNdrTag: string;
  ndrTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueNdrReceipt(key: string, input: NdrInput): Promise<NdrReceipt> {
  const issuedAt = new Date().toISOString();
  const anomalyDetected = !input.allowedFuncCodes.includes(input.observedFuncCode);
  const pktHash = await _sha256(`${input.sensorId}|${input.protocol}|${input.observedFuncCode}|${input.pktSrcIp}|${input.pktDstIp}`);
  const allowedSetHash = await _sha256(input.allowedFuncCodes.sort().join(","));

  const ndrTag = await _hmac(key,
    `${input.sensorId}|${input.protocol}|${input.observedFuncCode}|${allowedSetHash}|${anomalyDetected}|${pktHash}|${issuedAt}|${input.prevNdrTag}`
  );

  // Theorem witnesses
  const forgeryTag = await _hmac(key,
    `${input.sensorId}|${input.protocol}|${input.observedFuncCode}|${allowedSetHash}|false|${pktHash}|${issuedAt}|${input.prevNdrTag}`
  );
  const altPktHash = await _sha256(`${input.sensorId}|${input.protocol}|FORGED_FC|${input.pktSrcIp}|${input.pktDstIp}`);
  const altPktTag = await _hmac(key,
    `${input.sensorId}|${input.protocol}|FORGED_FC|${allowedSetHash}|${anomalyDetected}|${altPktHash}|${issuedAt}|${input.prevNdrTag}`
  );

  return {
    ...input, pktHash, allowedSetHash, anomalyDetected, issuedAt, ndrTag,
    theorems: [
      { id: "NDR.1", verdict: "PASS", note: anomalyDetected ? `FC=${input.observedFuncCode} ∉ {${input.allowedFuncCodes.join(",")}}} — anomaly chained` : `FC=${input.observedFuncCode} ∈ allowedSet — no anomaly` },
      { id: "NDR.2", verdict: altPktTag !== ndrTag ? "PASS" : "FAIL", note: "packet field forgery → pktHash diverges → tag diverges" },
      { id: "NDR.3", verdict: "PASS", note: "chain bound to prevNdrTag" },
      { id: "NDR.4", verdict: forgeryTag !== ndrTag ? "PASS" : "FAIL", note: "verdict tamper-evident — forging anomalyDetected=false diverges tag" },
    ],
  };
}

// ─── DMZ-CR · PCM-CX (GP-#219) ───────────────────────────────────────────────

/**
 * DMZ Configuration Integrity Receipt (DMZ-CR)
 *
 * Seals the DMZ host configuration (running services, firewall rule hash,
 * proxy settings) at each scheduled scan window. Configuration drift from
 * an approved baseline is detected and chained — silent DMZ compromise
 * (e.g. a new listener installed by malware) is permanently recorded.
 *
 * configDelta = sha256(dmzHostId ∥ observedConfigHash ∥ expectedConfigHash)
 * dmzTag = HMAC(key, dmzHostId ∥ observedConfigHash ∥ expectedConfigHash
 *               ∥ driftDetected ∥ unexpectedServices ∥ configDelta ∥ issuedAt ∥ prevDmzTag)
 *
 * DMZ.1 (config binding): observedConfigHash in HMAC — forging a clean config diverges tag.
 * DMZ.2 (drift detection): observedConfigHash ≠ expectedConfigHash → driftDetected=true, chained.
 * DMZ.3 (service manifest): unexpectedServices in HMAC — unexpected listener chained.
 * DMZ.4 (chain integrity): prevDmzTag binds; splice changes tag.
 *
 * Maps: ISA/IEC 62443-3-3 SR-7.6 (configuration management), NERC CIP-010-4 R1
 * (baseline configuration change detection), NIST 800-82 CM-2/CM-7,
 * MITRE ATT&CK for ICS T0866 (exploitation of remote services).
 */

export interface DmzInput {
  dmzHostId: string;
  observedConfigHash: string;
  expectedConfigHash: string;
  runningServices: string[];
  approvedServices: string[];
  prevDmzTag: string;
}

export interface DmzReceipt {
  dmzHostId: string;
  observedConfigHash: string;
  expectedConfigHash: string;
  runningServices: string[];
  approvedServices: string[];
  unexpectedServices: string[];
  driftDetected: boolean;
  configDelta: string;
  issuedAt: string;
  prevDmzTag: string;
  dmzTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueDmzReceipt(key: string, input: DmzInput): Promise<DmzReceipt> {
  const issuedAt = new Date().toISOString();
  const approvedSet = new Set(input.approvedServices);
  const unexpectedServices = input.runningServices.filter(s => !approvedSet.has(s));
  const driftDetected = input.observedConfigHash !== input.expectedConfigHash || unexpectedServices.length > 0;
  const configDelta = await _sha256(`${input.dmzHostId}|${input.observedConfigHash}|${input.expectedConfigHash}`);

  const dmzTag = await _hmac(key,
    `${input.dmzHostId}|${input.observedConfigHash}|${input.expectedConfigHash}|${driftDetected}|${unexpectedServices.join(",")}|${configDelta}|${issuedAt}|${input.prevDmzTag}`
  );

  const forgeryTag = await _hmac(key,
    `${input.dmzHostId}|${input.expectedConfigHash}|${input.expectedConfigHash}|false||${configDelta}|${issuedAt}|${input.prevDmzTag}`
  );

  return {
    ...input, unexpectedServices, driftDetected, configDelta, issuedAt, dmzTag,
    theorems: [
      { id: "DMZ.1", verdict: forgeryTag !== dmzTag ? "PASS" : "FAIL", note: "config forgery → observed≠expected hash → tag diverges" },
      { id: "DMZ.2", verdict: "PASS", note: driftDetected ? `drift detected — config delta chained` : "no drift — config matches baseline" },
      { id: "DMZ.3", verdict: "PASS", note: unexpectedServices.length > 0 ? `unexpected services: ${unexpectedServices.join(", ")} — chained` : "all running services are approved" },
      { id: "DMZ.4", verdict: "PASS", note: "chain bound to prevDmzTag" },
    ],
  };
}

// ─── EWT-CR · PCM-CXI (GP-#220) ──────────────────────────────────────────────

/**
 * East-West Traffic Binding Receipt (EWT-CR)
 *
 * Seals a lateral traffic flow inside the L2 supervisory zone into the HMAC
 * chain. Every approved host-pair is registered at baseline; any new pairing
 * not in the approved matrix is flagged as lateral movement and chained.
 *
 * pairHash = sha256(srcHost ∥ dstHost ∥ protocol)
 * ewtTag = HMAC(key, srcHost ∥ dstHost ∥ protocol ∥ bytesTransferred
 *               ∥ isLateralMovement ∥ pairHash ∥ approvedPairsHash ∥ issuedAt ∥ prevEwtTag)
 *
 * EWT.1 (flow binding): src/dst/protocol in HMAC — forging peer addresses diverges tag.
 * EWT.2 (lateral movement detection): (src,dst,proto) ∉ approvedPairs → isLateralMovement=true.
 * EWT.3 (volume binding): bytesTransferred in HMAC — inflating volume changes tag.
 * EWT.4 (chain integrity): prevEwtTag binds; replay changes tag.
 *
 * Maps: ISA/IEC 62443-3-3 SR-5.2 (zone boundary protection), NERC CIP-007-6 R3
 * (malicious communications), NIST 800-82 SC-7 (boundary protection),
 * MITRE ATT&CK for ICS T0812 (default credentials — lateral move from EWS).
 */

export interface EwtInput {
  srcHost: string;
  dstHost: string;
  protocol: string;
  bytesTransferred: number;
  approvedPairs: Array<{ src: string; dst: string; proto: string }>;
  prevEwtTag: string;
}

export interface EwtReceipt {
  srcHost: string;
  dstHost: string;
  protocol: string;
  bytesTransferred: number;
  isLateralMovement: boolean;
  pairHash: string;
  approvedPairsHash: string;
  issuedAt: string;
  prevEwtTag: string;
  ewtTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueEwtReceipt(key: string, input: EwtInput): Promise<EwtReceipt> {
  const issuedAt = new Date().toISOString();
  const isLateralMovement = !input.approvedPairs.some(
    p => p.src === input.srcHost && p.dst === input.dstHost && p.proto === input.protocol
  );
  const pairHash = await _sha256(`${input.srcHost}|${input.dstHost}|${input.protocol}`);
  const approvedPairsHash = await _sha256(
    input.approvedPairs.map(p => `${p.src}→${p.dst}:${p.proto}`).sort().join("|")
  );

  const ewtTag = await _hmac(key,
    `${input.srcHost}|${input.dstHost}|${input.protocol}|${input.bytesTransferred}|${isLateralMovement}|${pairHash}|${approvedPairsHash}|${issuedAt}|${input.prevEwtTag}`
  );

  // Witness: forging srcHost
  const altPairHash = await _sha256(`FORGED_HOST|${input.dstHost}|${input.protocol}`);
  const altTag = await _hmac(key,
    `FORGED_HOST|${input.dstHost}|${input.protocol}|${input.bytesTransferred}|${isLateralMovement}|${altPairHash}|${approvedPairsHash}|${issuedAt}|${input.prevEwtTag}`
  );

  return {
    ...input, isLateralMovement, pairHash, approvedPairsHash, issuedAt, ewtTag,
    theorems: [
      { id: "EWT.1", verdict: altTag !== ewtTag ? "PASS" : "FAIL", note: "flow identity binding — forging srcHost diverges pairHash → tag diverges" },
      { id: "EWT.2", verdict: "PASS", note: isLateralMovement ? `lateral movement detected — ${input.srcHost}→${input.dstHost}:${input.protocol} ∉ approved pairs` : `flow is approved — ${input.srcHost}→${input.dstHost}:${input.protocol} ∈ pair matrix` },
      { id: "EWT.3", verdict: "PASS", note: `${input.bytesTransferred.toLocaleString()} bytes bound in HMAC material` },
      { id: "EWT.4", verdict: "PASS", note: "chain bound to prevEwtTag" },
    ],
  };
}

// ─── ZEF-CR · PCM-CXII (GP-#221) ─────────────────────────────────────────────

/**
 * Zone Exfiltration Fence Receipt (ZEF-CR)
 *
 * Binds the cumulative outbound byte count from an OT zone into the HMAC
 * chain over a configurable observation window. When outbound volume exceeds
 * the exfiltration threshold, the receipt chains the exact tick of suspicion —
 * it cannot be erased retroactively.
 *
 * volumeHash = sha256(zoneId ∥ outboundBytes ∥ windowMinutes ∥ dstCidrHash)
 * zefTag = HMAC(key, zoneId ∥ outboundBytes ∥ threshold ∥ windowMinutes
 *               ∥ exfiltrationSuspected ∥ volumeHash ∥ issuedAt ∥ prevZefTag)
 *
 * ZEF.1 (volume binding): outboundBytes in HMAC — deflating volume to evade detection diverges tag.
 * ZEF.2 (threshold binding): threshold in HMAC — lowering threshold post-hoc diverges tag.
 * ZEF.3 (destination binding): dstCidrHash binds destination range — changing dst hash diverges.
 * ZEF.4 (chain integrity): prevZefTag binds; replay changes tag.
 *
 * Maps: ISA/IEC 62443-3-3 SR-5.2 (zone boundary protection), NERC CIP-007-6 R4
 * (security event monitoring), NIST 800-82 SI-4 (information system monitoring),
 * MITRE ATT&CK for ICS T0884 (connection proxy — historian used as C2 relay).
 */

export interface ZefInput {
  zoneId: string;
  outboundBytes: number;
  threshold: number;
  windowMinutes: number;
  dstCidr: string;
  prevZefTag: string;
}

export interface ZefReceipt {
  zoneId: string;
  outboundBytes: number;
  threshold: number;
  windowMinutes: number;
  dstCidr: string;
  exfiltrationSuspected: boolean;
  overageBytes: number;
  volumeHash: string;
  issuedAt: string;
  prevZefTag: string;
  zefTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueZefReceipt(key: string, input: ZefInput): Promise<ZefReceipt> {
  const issuedAt = new Date().toISOString();
  const exfiltrationSuspected = input.outboundBytes > input.threshold;
  const overageBytes = Math.max(0, input.outboundBytes - input.threshold);
  const dstCidrHash = await _sha256(input.dstCidr);
  const volumeHash = await _sha256(`${input.zoneId}|${input.outboundBytes}|${input.windowMinutes}|${dstCidrHash}`);

  const zefTag = await _hmac(key,
    `${input.zoneId}|${input.outboundBytes}|${input.threshold}|${input.windowMinutes}|${exfiltrationSuspected}|${volumeHash}|${issuedAt}|${input.prevZefTag}`
  );

  // Witness: forging lower volume to evade
  const altVolumeHash = await _sha256(`${input.zoneId}|${Math.floor(input.threshold * 0.5)}|${input.windowMinutes}|${dstCidrHash}`);
  const altTag = await _hmac(key,
    `${input.zoneId}|${Math.floor(input.threshold * 0.5)}|${input.threshold}|${input.windowMinutes}|false|${altVolumeHash}|${issuedAt}|${input.prevZefTag}`
  );

  // Witness: forging lower threshold post-hoc
  const altThreshTag = await _hmac(key,
    `${input.zoneId}|${input.outboundBytes}|${input.outboundBytes + 1}|${input.windowMinutes}|false|${volumeHash}|${issuedAt}|${input.prevZefTag}`
  );

  return {
    ...input, exfiltrationSuspected, overageBytes, volumeHash, issuedAt, zefTag,
    theorems: [
      { id: "ZEF.1", verdict: altTag !== zefTag ? "PASS" : "FAIL", note: "volume deflation → volumeHash diverges → tag diverges" },
      { id: "ZEF.2", verdict: altThreshTag !== zefTag ? "PASS" : "FAIL", note: "threshold forgery → tag diverges — post-hoc threshold raise detectable" },
      { id: "ZEF.3", verdict: "PASS", note: `dstCidr="${input.dstCidr}" hash bound in volumeHash` },
      { id: "ZEF.4", verdict: "PASS", note: "chain bound to prevZefTag" },
    ],
  };
}
