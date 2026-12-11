import { createHash, createPrivateKey, createPublicKey, sign, verify, type KeyObject } from "node:crypto";
import { NC2_PROFILE } from "./nc2Binary.js";

export const MAX_CAPTURE_BYTES = 8388608;
export const canonical = (v: unknown): string => {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical((v as Record<string,unknown>)[k])}`).join(",")}}`;
};
export const digest = (v: unknown) => createHash("sha256").update(canonical(v)).digest("hex");
export const bytesDigest = (v: Buffer) => createHash("sha256").update(v).digest("hex");
export interface Signed<T> { body: T; signature: string }
export function seal<T>(body: T, key: string | KeyObject): Signed<T> {
  const privateKey = typeof key === "string" ? createPrivateKey(key) : key;
  if (privateKey.asymmetricKeyType !== "ed25519") throw Error("ED25519_REQUIRED");
  return {body, signature:sign(null, Buffer.from(canonical(body)), privateKey).toString("base64")};
}
export function open<T>(record: Signed<T>, pin: string): T {
  const key = createPublicKey(pin);
  if (key.asymmetricKeyType !== "ed25519" || !record?.body ||
    !verify(null, Buffer.from(canonical(record.body)), key, Buffer.from(record.signature, "base64"))) throw Error("SIGNATURE");
  return record.body;
}
export interface Admission {
  schema: "gp.path-c.admission.v1";
  id: string; owner: string; workspace: string; sourceNode: string; receiverNode: string;
  sourceInterface: string; mirrorScope: string; notBefore: number; expiresAt: number;
  maxSeconds: number; maxBytes: number; profile: typeof NC2_PROFILE;
  sourceRuntime: string; receiverRuntime: string;
}
export interface Trust {
  operatorPublicKey: string; sourcePublicKey: string; receiverPublicKey: string;
  sourceNode: string; receiverNode: string; owner: string; workspace: string;
  activeAdmissionHashes: string[];
}
export function authorize(signed: Signed<Admission>, trust: Trust, now: number): Admission {
  const a = open(signed, trust.operatorPublicKey);
  const pins=[trust.operatorPublicKey,trust.sourcePublicKey,trust.receiverPublicKey].map(pin=>{
    const key=createPublicKey(pin);
    if(key.asymmetricKeyType !== "ed25519")throw Error("ED25519_REQUIRED");
    return key.export({type:"spki",format:"der"}).toString("hex");
  });
  if (new Set(pins).size !== 3) throw Error("INDEPENDENT_AUTHORITIES_REQUIRED");
  if (a.schema !== "gp.path-c.admission.v1" || !/^[a-zA-Z0-9_-]{8,80}$/.test(a.id) ||
      !/^[a-zA-Z0-9_.:-]{1,64}$/.test(a.sourceInterface) ||
      ["any","lo"].includes(a.sourceInterface) || typeof a.mirrorScope !== "string" ||
      a.mirrorScope.trim().length < 3 || a.mirrorScope.length > 512 ||
      a.owner !== trust.owner || a.workspace !== trust.workspace || a.sourceNode !== trust.sourceNode ||
      a.receiverNode !== trust.receiverNode || a.sourceNode === a.receiverNode ||
      !trust.activeAdmissionHashes.includes(digest(signed)) ||
      !Number.isFinite(a.notBefore) || !Number.isFinite(a.expiresAt) ||
      now < a.notBefore || now >= a.expiresAt || a.expiresAt-a.notBefore > 300000 ||
      !Number.isInteger(a.maxSeconds) || a.maxSeconds < 1 || a.maxSeconds > 60 ||
      !Number.isInteger(a.maxBytes) || a.maxBytes < 1 || a.maxBytes > MAX_CAPTURE_BYTES ||
      a.profile !== NC2_PROFILE || !/^[a-f0-9]{64}$/.test(a.sourceRuntime) ||
      !/^[a-f0-9]{64}$/.test(a.receiverRuntime)) throw Error("ADMISSION_DENIED");
  return a;
}
export interface SourceEvidence {
  schema: "gp.path-c.source.v1"; admissionHash: string; id: string;
  node: string; runtime: string; profile: string; strategy: string;
  codebookArtifactDigest: null;
  inputHash: string; inputBytes: number; encodedHash: string; encodedBytes: number;
  startedAt: number; capturedAt: number;
  capture: { sourceInterface: string; stop: string; fidelity: "UNQUALIFIED"; };
}
export interface Acknowledgement {
  schema: "gp.path-c.ack.v1"; sourceHash: string; admissionHash: string; id: string;
  node: string; runtime: string; restoredHash: string; restoredBytes: number;
  verifiedAt: number; method: "sha256-and-length"; disposition: "COMPLETED";
}
export interface Terminal {
  schema: "gp.path-c.terminal.v1"; sourceHash: string; acknowledgementHash: string;
  admissionHash: string; id: string; disposition: "COMPLETED"; completedAt: number;
  transport: { requestJsonBytes: number; acknowledgementJsonBytes: number; wireBytes: null; };
}
export interface EvidenceBundle {
  admission: Signed<Admission>; source: Signed<SourceEvidence>;
  acknowledgement: Signed<Acknowledgement>; terminal: Signed<Terminal>;
}
export type PathCFailureReason =
  | "ADMISSION_OR_SIGNATURE" | "BINDING" | "EXACT_BYTE_MISMATCH" | "TIMESTAMP_ORDER" | "FRESHNESS";
/** Operator-diagnosable timestamp-order detail. Source times come from the Pi clock; verifiedAt from the receiver clock. */
export interface PathCTimestampOrderFailure {
  earlier: "source.capturedAt" | "acknowledgement.verifiedAt";
  later: "acknowledgement.verifiedAt" | "terminal.completedAt";
  /** How far the later-in-protocol timestamp precedes the earlier one, in milliseconds (always > 0). */
  inversionMs: number;
  hint: string;
}
export interface PathCVerificationDiagnostic {
  reason: PathCFailureReason | null; exactByteMatch: boolean | null;
  timestampOrder: PathCTimestampOrderFailure | null;
}
const CLOCK_HINT = "Signed timestamps are out of protocol order across the source and receiver clocks. "+
  "Check NTP synchronisation and the Mac-to-Pi clock offset (for example `chronyc tracking` on the Pi and "+
  "`sntp` on the Mac), resynchronise, then run a new approved admission. Do not edit or backdate retained evidence.";
export function verifyPathCEvidence(bundle: EvidenceBundle, trust: Trust, now = Date.now()) {
  const base = { nativeHardwareQualified:false, captureFidelity:"UNQUALIFIED", wireSavingsVerified:false } as const;
  let exactByteMatch: boolean | null = null;
  let timestampOrder: PathCTimestampOrderFailure | null = null;
  const fail = (reason: PathCFailureReason) => ({ verified:false, verdict:"HARD_FAIL" as const,
    evidenceClass:"unverified-path-c", reason, exactByteMatch, timestampOrder, ...base });
  let a: Admission, s: SourceEvidence, r: Acknowledgement, t: Terminal;
  try {
    a = authorize(bundle.admission, trust, now);
    s = open(bundle.source, trust.sourcePublicKey);
    r = open(bundle.acknowledgement, trust.receiverPublicKey);
    t = open(bundle.terminal, trust.sourcePublicKey);
  } catch { return fail("ADMISSION_OR_SIGNATURE"); }
  try {
    const ah = digest(bundle.admission), sh = digest(bundle.source), rh = digest(bundle.acknowledgement);
    const bound = s.schema === "gp.path-c.source.v1" && r.schema === "gp.path-c.ack.v1" &&
      t.schema === "gp.path-c.terminal.v1" && s.admissionHash === ah && r.admissionHash === ah &&
      t.admissionHash === ah && s.id === a.id && r.id === a.id && t.id === a.id &&
      s.node === a.sourceNode && r.node === a.receiverNode && s.runtime === a.sourceRuntime &&
      r.runtime === a.receiverRuntime && s.profile === a.profile && s.codebookArtifactDigest === null && r.sourceHash === sh &&
      t.sourceHash === sh && t.acknowledgementHash === rh && r.disposition === "COMPLETED" &&
      t.disposition === "COMPLETED" && r.method === "sha256-and-length" &&
      /^[a-f0-9]{64}$/.test(s.inputHash) && /^[a-f0-9]{64}$/.test(s.encodedHash) &&
      Number.isSafeInteger(s.inputBytes) && s.inputBytes > 0 && s.inputBytes <= a.maxBytes &&
      Number.isSafeInteger(s.encodedBytes) && s.encodedBytes > 0 && s.encodedBytes <= a.maxBytes &&
      ["packed","raw-passthrough"].includes(s.strategy) && s.capture.sourceInterface === a.sourceInterface &&
      Number.isFinite(s.startedAt) && Number.isFinite(s.capturedAt) &&
      Number.isFinite(r.verifiedAt) && Number.isFinite(t.completedAt) &&
      Number.isSafeInteger(t.transport.requestJsonBytes) && t.transport.requestJsonBytes > s.encodedBytes &&
      Number.isSafeInteger(t.transport.acknowledgementJsonBytes) && t.transport.acknowledgementJsonBytes > 0 &&
      t.transport.wireBytes === null;
    // Exact-byte status is reported whenever the signed records open, independent of later timing failures.
    exactByteMatch = r.restoredHash === s.inputHash && r.restoredBytes === s.inputBytes;
    if (!bound) return fail("BINDING");
    if (!exactByteMatch) return fail("EXACT_BYTE_MISMATCH");
    if (r.verifiedAt < s.capturedAt) {
      timestampOrder = { earlier:"source.capturedAt", later:"acknowledgement.verifiedAt",
        inversionMs:s.capturedAt-r.verifiedAt, hint:CLOCK_HINT };
      return fail("TIMESTAMP_ORDER");
    }
    if (t.completedAt < r.verifiedAt) {
      timestampOrder = { earlier:"acknowledgement.verifiedAt", later:"terminal.completedAt",
        inversionMs:r.verifiedAt-t.completedAt, hint:CLOCK_HINT };
      return fail("TIMESTAMP_ORDER");
    }
    const fresh = s.startedAt >= a.notBefore && s.capturedAt >= s.startedAt &&
      s.capturedAt-s.startedAt <= a.maxSeconds*1000+1000 &&
      t.completedAt <= now && t.completedAt < a.expiresAt && now-t.completedAt <= 120000;
    if (!fresh) return fail("FRESHNESS");
    return { verified:true, verdict:"PASS" as const, evidenceClass:"signed-path-c-metadata",
      reason:null, exactByteMatch, timestampOrder, ...base };
  } catch { return fail("BINDING"); }
}
