import fs from "node:fs";
import { createPublicKey, verify } from "node:crypto";
import { digest, bytesDigest, open, type Signed, type Trust } from "./pathCProtocol.js";
import { verifyCodebookArtifactV2 } from "./codebookBuilder.js";

export const CODEBOOK_PATH_PROFILE = "nucleus-full-lossless-v2";
export const CODEBOOK_PATH_LIMIT = 1024 * 1024;
const hash = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
export const validTransferId = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9_-]{8,80}$/.test(v);

export interface CodebookPolicy {
  /** Operator-controlled local files; never supplied by the transfer request. */
  artifactPath: string;
  signaturePath: string;
  artifactDigest: string;
  workloadId: string;
  enabled: boolean;
}
export interface CodebookTrust extends Trust {
  codebookPublicKey?: string;
  codebooks?: CodebookPolicy[];
}
export interface CodebookAdmission {
  schema: "gp.path-c.codebook.admission.v2";
  id: string; owner: string; workspace: string; sourceNode: string; receiverNode: string;
  workloadId: string; codebookArtifactDigest: string;
  inputHash: string; inputBytes: number; maxEncodedBytes: number;
  profile: typeof CODEBOOK_PATH_PROFILE;
  sourceRuntime: string; receiverRuntime: string;
  notBefore: number; expiresAt: number;
  use: "evaluation-only";
}
export interface CodebookSource {
  schema: "gp.path-c.codebook.source.v2"; id: string; admissionHash: string;
  node: string; runtime: string; profile: typeof CODEBOOK_PATH_PROFILE;
  codebookArtifactDigest: string; workloadId: string;
  inputHash: string; inputBytes: number; encodedHash: string; encodedBytes: number; encodedAt: number;
}
export interface CodebookAck {
  schema: "gp.path-c.codebook.ack.v2"; id: string; admissionHash: string; sourceHash: string;
  node: string; runtime: string; codebookArtifactDigest: string;
  restoredHash: string; restoredBytes: number; verifiedAt: number;
  method: "full-v2-decode-sha256-and-length"; disposition: "COMPLETED";
}
export interface CodebookTerminal {
  schema: "gp.path-c.codebook.terminal.v2"; id: string; admissionHash: string; sourceHash: string;
  acknowledgementHash: string; completedAt: number; disposition: "COMPLETED";
}
export interface CodebookBundle {
  admission: Signed<CodebookAdmission>; source: Signed<CodebookSource>;
  acknowledgement: Signed<CodebookAck>; terminal: Signed<CodebookTerminal>;
}

/** Pin the executable codec and bridge, not a caller's version label. */
export function codebookRuntimeDigest(): string {
  return digest(["fastCodec", "codec", "codebookBuilder", "pathCProtocol", "pathCRuntime",
    "codebookPathProtocol", "codebookPathRuntime"].map(name => {
    const ext = import.meta.url.endsWith(".ts") ? "ts" : "js";
    return { name, sha256: bytesDigest(fs.readFileSync(new URL(`./${name}.${ext}`, import.meta.url))) };
  }));
}

export function readCodebookFile(file: string, maxBytes = 65536): Buffer {
  if (!file.startsWith("/")) throw Error("ABSOLUTE_CODEBOOK_PATH_REQUIRED");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.uid !== process.getuid?.() || (st.mode & 0o022) || st.size > maxBytes) throw Error("CODEBOOK_FILE_BOUNDARY");
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}

export function authorizeCodebook(signed: Signed<CodebookAdmission>, trust: CodebookTrust, now: number) {
  const a = open(signed, trust.operatorPublicKey);
  const pins = [trust.operatorPublicKey, trust.sourcePublicKey, trust.receiverPublicKey, trust.codebookPublicKey].map(pin => {
    if (!pin) throw Error("CODEBOOK_TRUST_MISSING");
    const key = createPublicKey(pin);
    if (key.asymmetricKeyType !== "ed25519") throw Error("ED25519_REQUIRED");
    return key.export({ type: "spki", format: "der" }).toString("hex");
  });
  if (new Set(pins).size !== 4) throw Error("INDEPENDENT_AUTHORITIES_REQUIRED");
  if (a.schema !== "gp.path-c.codebook.admission.v2" || !validTransferId(a.id) ||
    a.owner !== trust.owner || a.workspace !== trust.workspace ||
    a.sourceNode !== trust.sourceNode || a.receiverNode !== trust.receiverNode || a.sourceNode === a.receiverNode ||
    !trust.activeAdmissionHashes.includes(digest(signed)) ||
    a.use !== "evaluation-only" || a.profile !== CODEBOOK_PATH_PROFILE ||
    !hash(a.inputHash) || !hash(a.codebookArtifactDigest) || !hash(a.sourceRuntime) || !hash(a.receiverRuntime) ||
    !/^[a-zA-Z0-9_.:-]{3,120}$/.test(a.workloadId) ||
    !Number.isSafeInteger(a.inputBytes) || a.inputBytes < 1 || a.inputBytes > CODEBOOK_PATH_LIMIT ||
    !Number.isSafeInteger(a.maxEncodedBytes) || a.maxEncodedBytes < 1 || a.maxEncodedBytes > 2 * CODEBOOK_PATH_LIMIT ||
    !Number.isSafeInteger(a.notBefore) || !Number.isSafeInteger(a.expiresAt) ||
    !Number.isFinite(now) || now < a.notBefore || now >= a.expiresAt || a.expiresAt - a.notBefore > 300000) throw Error("CODEBOOK_ADMISSION_DENIED");
  const records = trust.codebooks?.filter(p => p.enabled === true &&
    p.artifactDigest === a.codebookArtifactDigest && p.workloadId === a.workloadId);
  if (records?.length !== 1) throw Error("CODEBOOK_NOT_APPROVED");
  const policy = records[0];
  const artifact = verifyCodebookArtifactV2(JSON.parse(readCodebookFile(policy.artifactPath).toString("utf8")), a.codebookArtifactDigest);
  const signature = readCodebookFile(policy.signaturePath, 1024).toString("utf8").trim();
  const bytes = /^[a-f0-9]{128}$/i.test(signature) ? Buffer.from(signature, "hex") : Buffer.from(signature, "base64");
  if (bytes.length !== 64 || !verify(null, Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`),
    createPublicKey(trust.codebookPublicKey!), bytes)) throw Error("CODEBOOK_SIGNATURE");
  return { admission: a, entries: artifact.entries };
}

export function checkCodebookSource(a: CodebookAdmission, admissionHash: string, s: CodebookSource, now: number) {
  if (s.schema !== "gp.path-c.codebook.source.v2" || s.id !== a.id || s.admissionHash !== admissionHash ||
    s.node !== a.sourceNode || s.runtime !== a.sourceRuntime || s.profile !== a.profile ||
    s.codebookArtifactDigest !== a.codebookArtifactDigest || s.workloadId !== a.workloadId ||
    s.inputHash !== a.inputHash || s.inputBytes !== a.inputBytes || !hash(s.encodedHash) ||
    !Number.isSafeInteger(s.encodedBytes) || s.encodedBytes < 1 || s.encodedBytes > a.maxEncodedBytes ||
    !Number.isSafeInteger(s.encodedAt) || s.encodedAt < a.notBefore || s.encodedAt >= a.expiresAt || s.encodedAt > now) throw Error("CODEBOOK_SOURCE_BINDING");
}

/** Re-verifies signed receiver testimony, not an offline re-decode of retained raw data. */
export function verifyCodebookEvidence(bundle: CodebookBundle, trust: CodebookTrust, now = Date.now()) {
  const checks = { codebookVerified: false, dataRestoredExactly: false, receiverReceiptVerified: false };
  try {
    const { admission: a } = authorizeCodebook(bundle.admission, trust, now);
    checks.codebookVerified = true;
    const s = open(bundle.source, trust.sourcePublicKey);
    checkCodebookSource(a, digest(bundle.admission), s, now);
    const r = open(bundle.acknowledgement, trust.receiverPublicKey);
    const t = open(bundle.terminal, trust.sourcePublicKey);
    if (r.schema !== "gp.path-c.codebook.ack.v2" || t.schema !== "gp.path-c.codebook.terminal.v2" ||
      r.id !== a.id || t.id !== a.id || r.admissionHash !== digest(bundle.admission) || t.admissionHash !== digest(bundle.admission) ||
      r.sourceHash !== digest(bundle.source) || t.sourceHash !== digest(bundle.source) ||
      t.acknowledgementHash !== digest(bundle.acknowledgement) || r.node !== a.receiverNode ||
      r.runtime !== a.receiverRuntime || r.codebookArtifactDigest !== a.codebookArtifactDigest ||
      r.restoredHash !== a.inputHash || r.restoredBytes !== a.inputBytes ||
      r.method !== "full-v2-decode-sha256-and-length" || r.disposition !== "COMPLETED" || t.disposition !== "COMPLETED" ||
      !Number.isSafeInteger(r.verifiedAt) || !Number.isSafeInteger(t.completedAt) ||
      r.verifiedAt < s.encodedAt || t.completedAt < r.verifiedAt || t.completedAt >= a.expiresAt ||
      t.completedAt > now) throw Error("CODEBOOK_RECEIPT_BINDING");
    checks.dataRestoredExactly = true;
    checks.receiverReceiptVerified = true;
    return { verified: true, verdict: "PASS" as const, ...checks, evidenceClass: "signed-receiver-codebook-evidence",
      use: "evaluation-only", nativeHardwareQualified: false, rawDataReverifiedHere: false };
  } catch {
    return { verified: false, verdict: "HARD_FAIL" as const, ...checks, evidenceClass: "unverified-codebook-evidence",
      use: "evaluation-only", nativeHardwareQualified: false, rawDataReverifiedHere: false };
  }
}
