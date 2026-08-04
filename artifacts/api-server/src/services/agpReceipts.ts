/**
 * FAM-AGP — Air-Gapped Pen Testing Family (GP-#1817–#1826)
 * ──────────────────────────────────────────────────────────
 * 10 HMAC receipt chains for fully disconnected (air-gapped) pen testing
 * using SpiderClaw. Every receipt in this family seals evidence that was
 * generated with ZERO network path to the internet.
 *
 *  AGVR-CR  (GP-#1817) Air-Gap Verification Receipt    — proves isolation
 *  SCAG-CR  (GP-#1818) SpiderClaw Air-Gap Scan         — offline scan session
 *  OLCV-CR  (GP-#1819) Offline CVE Cache               — local bundle version hash
 *  PXAR-CR  (GP-#1820) Physical Access Attestation     — physical proximity proof
 *  OQER-CR  (GP-#1821) Offline Evidence Queue          — queued pre-exfiltration
 *  RMED-CR  (GP-#1822) Removable Media Evidence Dump   — USB/SD exfiltration path
 *  AGCA-CR  (GP-#1823) Air-Gapped CRTA Anchor          — relay-independent anchor
 *  SCDC-CR  (GP-#1824) SpiderClaw Discovery Chain      — host/port/service chain
 *  IZNS-CR  (GP-#1825) Isolation Zone Network Sentinel — continuous egress monitor
 *  AGRE-CR  (GP-#1826) Air-Gapped Report Export        — offline-signed report hash
 *
 * All chains are in-memory (volatile). Key = COMPLIANCE_RECEIPT_KEY env var.
 * HONESTY: these services seal caller-asserted fields into tamper-evident
 * chains. They do not independently probe networks or verify physical access.
 */

import { createHmac, createHash } from "node:crypto";

// ── Shared utilities ──────────────────────────────────────────────────────────

const GENESIS = "0".repeat(64);

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function hmac(key: Buffer, fields: string[]): string {
  return createHmac("sha256", key).update(fields.join("\x00")).digest("hex");
}

function sha256(...parts: string[]): string {
  return createHash("sha256").update(parts.join("\x00")).digest("hex");
}

function now(): string { return new Date().toISOString(); }

// ── AGVR-CR: Air-Gap Verification Receipt ────────────────────────────────────
// Seals the result of probing all network interfaces; proves no routable
// internet path was found. Any interface with egress capability changes the tag.
// AGVR-n = HMAC(K, nodeId ∥ interfaceInventoryHash ∥ egressPathCount
//               ∥ isolationVerdict ∥ probeMethodHash ∥ issuedAt ∥ prevAgvrTag)

export interface AgvrReceipt {
  agvrSerial: number; nodeId: string; interfaces: string[];
  interfaceInventoryHash: string; egressPathCount: number;
  isolationVerdict: "ISOLATED" | "BREACH_DETECTED";
  probeMethod: string; probeMethodHash: string;
  agvrTag: string | null; prevAgvrTag: string; keyed: boolean; issuedAt: string;
}

const AGVR_CHAIN: AgvrReceipt[] = [];

export function recordAgvrReceipt(input: {
  nodeId: string; interfaces: string[];
  egressPathCount: number; probeMethod: string;
}): AgvrReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevAgvrTag = AGVR_CHAIN.at(-1)?.agvrTag ?? GENESIS;
  const agvrSerial = AGVR_CHAIN.length + 1;
  const interfaceInventoryHash = sha256(input.interfaces.sort().join("\x00"));
  const probeMethodHash = sha256(input.probeMethod);
  const isolationVerdict: "ISOLATED" | "BREACH_DETECTED" =
    input.egressPathCount === 0 ? "ISOLATED" : "BREACH_DETECTED";
  const agvrTag = key
    ? hmac(key, [input.nodeId, interfaceInventoryHash, String(input.egressPathCount),
                 isolationVerdict, probeMethodHash, issuedAt, prevAgvrTag])
    : null;
  const r: AgvrReceipt = {
    agvrSerial, ...input, interfaceInventoryHash, isolationVerdict,
    probeMethodHash, agvrTag, prevAgvrTag, keyed: !!key, issuedAt,
  };
  AGVR_CHAIN.push(r);
  return r;
}
export function getAgvrChain(limit = 50) { return AGVR_CHAIN.slice(-limit); }

// ── SCAG-CR: SpiderClaw Air-Gap Scan Receipt ──────────────────────────────────
// SpiderClaw scan session executed in fully disconnected mode. Scan session ID,
// target scope hash, finding count, and completion status sealed offline.
// SCAG-n = HMAC(K, sessionId ∥ targetScopeHash ∥ scanPhase ∥ findingCount
//               ∥ toolVersionHash ∥ agvrTag ∥ issuedAt ∥ prevScagTag)

export interface ScagReceipt {
  scagSerial: number; sessionId: string; targetScope: string[];
  targetScopeHash: string; scanPhase: string; findingCount: number;
  toolVersionHash: string; linkedAgvrTag: string;
  scagTag: string | null; prevScagTag: string; keyed: boolean; issuedAt: string;
}

const SCAG_CHAIN: ScagReceipt[] = [];

export function recordScagReceipt(input: {
  sessionId: string; targetScope: string[];
  scanPhase: string; findingCount: number;
  toolVersionHash: string; linkedAgvrTag: string;
}): ScagReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevScagTag = SCAG_CHAIN.at(-1)?.scagTag ?? GENESIS;
  const scagSerial = SCAG_CHAIN.length + 1;
  const targetScopeHash = sha256(input.targetScope.sort().join("\x00"));
  const scagTag = key
    ? hmac(key, [input.sessionId, targetScopeHash, input.scanPhase,
                 String(input.findingCount), input.toolVersionHash,
                 input.linkedAgvrTag, issuedAt, prevScagTag])
    : null;
  const r: ScagReceipt = {
    scagSerial, ...input, targetScopeHash, scagTag, prevScagTag, keyed: !!key, issuedAt,
  };
  SCAG_CHAIN.push(r);
  return r;
}
export function getScagChain(limit = 50) { return SCAG_CHAIN.slice(-limit); }

// ── OLCV-CR: Offline CVE Cache Receipt ────────────────────────────────────────
// CVE bundle version hash sealed at scan start. No NVD API call is made. A
// stale CVE bundle (older than the policy ceiling) changes the compliance verdict.
// OLCV-n = HMAC(K, cveBundleId ∥ cveBundleVersionHash ∥ bundleAgeHours
//               ∥ policyMaxAgeHours ∥ ageCompliance ∥ issuedAt ∥ prevOlcvTag)

export interface OlcvReceipt {
  olcvSerial: number; cveBundleId: string; cveBundleVersionHash: string;
  bundleAgeHours: number; policyMaxAgeHours: number;
  ageCompliance: "COMPLIANT" | "STALE";
  olcvTag: string | null; prevOlcvTag: string; keyed: boolean; issuedAt: string;
}

const OLCV_CHAIN: OlcvReceipt[] = [];

export function recordOlcvReceipt(input: {
  cveBundleId: string; cveBundleVersionHash: string;
  bundleAgeHours: number; policyMaxAgeHours: number;
}): OlcvReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevOlcvTag = OLCV_CHAIN.at(-1)?.olcvTag ?? GENESIS;
  const olcvSerial = OLCV_CHAIN.length + 1;
  const ageCompliance: "COMPLIANT" | "STALE" =
    input.bundleAgeHours <= input.policyMaxAgeHours ? "COMPLIANT" : "STALE";
  const olcvTag = key
    ? hmac(key, [input.cveBundleId, input.cveBundleVersionHash,
                 String(input.bundleAgeHours), String(input.policyMaxAgeHours),
                 ageCompliance, issuedAt, prevOlcvTag])
    : null;
  const r: OlcvReceipt = { olcvSerial, ...input, ageCompliance, olcvTag, prevOlcvTag, keyed: !!key, issuedAt };
  OLCV_CHAIN.push(r);
  return r;
}
export function getOlcvChain(limit = 50) { return OLCV_CHAIN.slice(-limit); }

// ── PXAR-CR: Physical Access Attestation Receipt ──────────────────────────────
// Physical access event sealed before scan starts. Proves tester was physically
// present on-site. Required for unescorted air-gapped facility pen testing.
// PXAR-n = HMAC(K, testerId ∥ facilityId ∥ accessCredentialHash ∥ accessTimestamp
//               ∥ escortStatus ∥ issuedAt ∥ prevPxarTag)

export interface PxarReceipt {
  pxarSerial: number; testerId: string; facilityId: string;
  accessCredentialHash: string; accessTimestamp: string;
  escortStatus: "UNESCORTED" | "ESCORTED";
  pxarTag: string | null; prevPxarTag: string; keyed: boolean; issuedAt: string;
}

const PXAR_CHAIN: PxarReceipt[] = [];

export function recordPxarReceipt(input: {
  testerId: string; facilityId: string; accessCredential: string;
  accessTimestamp: string; escortStatus: "UNESCORTED" | "ESCORTED";
}): PxarReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevPxarTag = PXAR_CHAIN.at(-1)?.pxarTag ?? GENESIS;
  const pxarSerial = PXAR_CHAIN.length + 1;
  const accessCredentialHash = sha256(input.accessCredential);
  const pxarTag = key
    ? hmac(key, [input.testerId, input.facilityId, accessCredentialHash,
                 input.accessTimestamp, input.escortStatus, issuedAt, prevPxarTag])
    : null;
  const { accessCredential: _, ...rest } = input;
  const r: PxarReceipt = { pxarSerial, ...rest, accessCredentialHash, pxarTag, prevPxarTag, keyed: !!key, issuedAt };
  PXAR_CHAIN.push(r);
  return r;
}
export function getPxarChain(limit = 50) { return PXAR_CHAIN.slice(-limit); }

// ── OQER-CR: Offline Evidence Queue Receipt ───────────────────────────────────
// Evidence accumulated in air-gap pending authorized exfiltration. Queue head
// sealed; tampering with queued evidence changes the queue hash.
// OQER-n = HMAC(K, queueId ∥ queueHead ∥ itemCount ∥ queueSizeBytes
//               ∥ oldestItemTimestamp ∥ issuedAt ∥ prevOqerTag)

export interface OqerReceipt {
  oqerSerial: number; queueId: string; queueHead: string;
  itemCount: number; queueSizeBytes: number; oldestItemTimestamp: string;
  oqerTag: string | null; prevOqerTag: string; keyed: boolean; issuedAt: string;
}

const OQER_CHAIN: OqerReceipt[] = [];

export function recordOqerReceipt(input: {
  queueId: string; queueHead: string; itemCount: number;
  queueSizeBytes: number; oldestItemTimestamp: string;
}): OqerReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevOqerTag = OQER_CHAIN.at(-1)?.oqerTag ?? GENESIS;
  const oqerSerial = OQER_CHAIN.length + 1;
  const oqerTag = key
    ? hmac(key, [input.queueId, input.queueHead, String(input.itemCount),
                 String(input.queueSizeBytes), input.oldestItemTimestamp, issuedAt, prevOqerTag])
    : null;
  const r: OqerReceipt = { oqerSerial, ...input, oqerTag, prevOqerTag, keyed: !!key, issuedAt };
  OQER_CHAIN.push(r);
  return r;
}
export function getOqerChain(limit = 50) { return OQER_CHAIN.slice(-limit); }

// ── RMED-CR: Removable Media Evidence Dump Receipt ────────────────────────────
// Evidence written to removable media (USB/SD). Media serial hash + dump hash
// sealed. Exfiltration event timestamped. Tampering with the dump changes the hash.
// RMED-n = HMAC(K, mediaSerialHash ∥ dumpHash ∥ dumpSizeBytes ∥ mediaType
//               ∥ authorizedBy ∥ issuedAt ∥ prevRmedTag)

export interface RmedReceipt {
  rmedSerial: number; mediaSerialHash: string; dumpHash: string;
  dumpSizeBytes: number; mediaType: string; authorizedBy: string;
  rmedTag: string | null; prevRmedTag: string; keyed: boolean; issuedAt: string;
}

const RMED_CHAIN: RmedReceipt[] = [];

export function recordRmedReceipt(input: {
  mediaSerial: string; dumpHash: string; dumpSizeBytes: number;
  mediaType: string; authorizedBy: string;
}): RmedReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevRmedTag = RMED_CHAIN.at(-1)?.rmedTag ?? GENESIS;
  const rmedSerial = RMED_CHAIN.length + 1;
  const mediaSerialHash = sha256(input.mediaSerial);
  const rmedTag = key
    ? hmac(key, [mediaSerialHash, input.dumpHash, String(input.dumpSizeBytes),
                 input.mediaType, input.authorizedBy, issuedAt, prevRmedTag])
    : null;
  const { mediaSerial: _, ...rest } = input;
  const r: RmedReceipt = { rmedSerial, ...rest, mediaSerialHash, rmedTag, prevRmedTag, keyed: !!key, issuedAt };
  RMED_CHAIN.push(r);
  return r;
}
export function getRmedChain(limit = 50) { return RMED_CHAIN.slice(-limit); }

// ── AGCA-CR: Air-Gapped CRTA Anchor Receipt ───────────────────────────────────
// Local-only CRTA anchor — no relay, no internet. Anchor = HMAC of chain head +
// local monotonic counter. Relay-independence provable; later re-sync possible.
// AGCA-n = HMAC(K, chainId ∥ chainHead ∥ localCounter ∥ nodeClockHash
//               ∥ relayUsed=false ∥ issuedAt ∥ prevAgcaTag)

export interface AgcaReceipt {
  agcaSerial: number; chainId: string; chainHead: string;
  localCounter: number; nodeClockHash: string; relayUsed: false;
  agcaTag: string | null; prevAgcaTag: string; keyed: boolean; issuedAt: string;
}

const AGCA_CHAIN: AgcaReceipt[] = [];
let AGCA_LOCAL_COUNTER = 0;

export function recordAgcaReceipt(input: {
  chainId: string; chainHead: string; nodeClockISO: string;
}): AgcaReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevAgcaTag = AGCA_CHAIN.at(-1)?.agcaTag ?? GENESIS;
  const agcaSerial = AGCA_CHAIN.length + 1;
  const localCounter = ++AGCA_LOCAL_COUNTER;
  const nodeClockHash = sha256(input.nodeClockISO, String(localCounter));
  const relayUsed = false as const;
  const agcaTag = key
    ? hmac(key, [input.chainId, input.chainHead, String(localCounter),
                 nodeClockHash, "false", issuedAt, prevAgcaTag])
    : null;
  const r: AgcaReceipt = {
    agcaSerial, chainId: input.chainId, chainHead: input.chainHead,
    localCounter, nodeClockHash, relayUsed, agcaTag, prevAgcaTag, keyed: !!key, issuedAt,
  };
  AGCA_CHAIN.push(r);
  return r;
}
export function getAgcaChain(limit = 50) { return AGCA_CHAIN.slice(-limit); }

// ── SCDC-CR: SpiderClaw Discovery Chain Receipt ───────────────────────────────
// Each discovered host/port/service/banner sealed into individual chain receipts.
// Discovery completeness gap (expected scope vs. discovered scope) detectable.
// SCDC-n = HMAC(K, sessionId ∥ discoveredHost ∥ portList ∥ serviceHash
//               ∥ bannerHash ∥ issuedAt ∥ prevScdcTag)

export interface ScdcReceipt {
  scdcSerial: number; sessionId: string; discoveredHost: string;
  ports: number[]; portList: string; serviceHash: string; bannerHash: string;
  scdcTag: string | null; prevScdcTag: string; keyed: boolean; issuedAt: string;
}

const SCDC_CHAIN: ScdcReceipt[] = [];

export function recordScdcReceipt(input: {
  sessionId: string; discoveredHost: string; ports: number[];
  serviceBanner: string;
}): ScdcReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevScdcTag = SCDC_CHAIN.at(-1)?.scdcTag ?? GENESIS;
  const scdcSerial = SCDC_CHAIN.length + 1;
  const portList = input.ports.sort((a, b) => a - b).join(",");
  const serviceHash = sha256(portList, input.discoveredHost);
  const bannerHash = sha256(input.serviceBanner);
  const scdcTag = key
    ? hmac(key, [input.sessionId, input.discoveredHost, portList,
                 serviceHash, bannerHash, issuedAt, prevScdcTag])
    : null;
  const r: ScdcReceipt = {
    scdcSerial, sessionId: input.sessionId, discoveredHost: input.discoveredHost,
    ports: input.ports, portList, serviceHash, bannerHash,
    scdcTag, prevScdcTag, keyed: !!key, issuedAt,
  };
  SCDC_CHAIN.push(r);
  return r;
}
export function getScdcChain(limit = 50) { return SCDC_CHAIN.slice(-limit); }

// ── IZNS-CR: Isolation Zone Network Sentinel Receipt ─────────────────────────
// Continuous network isolation monitoring during session. Any inadvertent egress
// packet sealed as a sentinel event; accidental connectivity is detectable.
// IZNS-n = HMAC(K, sessionId ∥ checkpointIndex ∥ egressEventCount
//               ∥ isolationStatus ∥ monitoringInterfaceHash ∥ issuedAt ∥ prevIznsTag)

export interface IznsReceipt {
  iznsSerial: number; sessionId: string; checkpointIndex: number;
  egressEventCount: number; isolationStatus: "INTACT" | "COMPROMISED";
  monitoringInterfaces: string[]; monitoringInterfaceHash: string;
  iznsTag: string | null; prevIznsTag: string; keyed: boolean; issuedAt: string;
}

const IZNS_CHAIN: IznsReceipt[] = [];

export function recordIznsReceipt(input: {
  sessionId: string; checkpointIndex: number; egressEventCount: number;
  monitoringInterfaces: string[];
}): IznsReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevIznsTag = IZNS_CHAIN.at(-1)?.iznsTag ?? GENESIS;
  const iznsSerial = IZNS_CHAIN.length + 1;
  const monitoringInterfaceHash = sha256(input.monitoringInterfaces.sort().join("\x00"));
  const isolationStatus: "INTACT" | "COMPROMISED" =
    input.egressEventCount === 0 ? "INTACT" : "COMPROMISED";
  const iznsTag = key
    ? hmac(key, [input.sessionId, String(input.checkpointIndex),
                 String(input.egressEventCount), isolationStatus,
                 monitoringInterfaceHash, issuedAt, prevIznsTag])
    : null;
  const r: IznsReceipt = {
    iznsSerial, ...input, monitoringInterfaceHash, isolationStatus,
    iznsTag, prevIznsTag, keyed: !!key, issuedAt,
  };
  IZNS_CHAIN.push(r);
  return r;
}
export function getIznsChain(limit = 50) { return IZNS_CHAIN.slice(-limit); }

// ── AGRE-CR: Air-Gapped Report Export Receipt ────────────────────────────────
// Pen test report hash sealed at generation. No cloud upload. Report is
// offline-signed; signature verifiable without internet connection.
// AGRE-n = HMAC(K, sessionId ∥ reportHash ∥ reportSizeBytes ∥ exportFormat
//               ∥ signingKeyFingerprint ∥ issuedAt ∥ prevAgreTag)

export interface AgreReceipt {
  agreSerial: number; sessionId: string; reportHash: string;
  reportSizeBytes: number; exportFormat: string; signingKeyFingerprint: string;
  agreTag: string | null; prevAgreTag: string; keyed: boolean; issuedAt: string;
}

const AGRE_CHAIN: AgreReceipt[] = [];

export function recordAgreReceipt(input: {
  sessionId: string; reportHash: string; reportSizeBytes: number;
  exportFormat: string; signingKeyFingerprint: string;
}): AgreReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevAgreTag = AGRE_CHAIN.at(-1)?.agreTag ?? GENESIS;
  const agreSerial = AGRE_CHAIN.length + 1;
  const agreTag = key
    ? hmac(key, [input.sessionId, input.reportHash, String(input.reportSizeBytes),
                 input.exportFormat, input.signingKeyFingerprint, issuedAt, prevAgreTag])
    : null;
  const r: AgreReceipt = { agreSerial, ...input, agreTag, prevAgreTag, keyed: !!key, issuedAt };
  AGRE_CHAIN.push(r);
  return r;
}
export function getAgreChain(limit = 50) { return AGRE_CHAIN.slice(-limit); }
