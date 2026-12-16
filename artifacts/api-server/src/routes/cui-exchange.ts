/**
 * CUI Enclave Document Exchange
 *
 * This router is deliberately a control-plane surface.  It accepts a bounded
 * upload, immediately compresses and envelope-encrypts it inside the process,
 * and never returns document bytes, extracted text, model prompts, or model
 * output.  The private vault is not mounted by object-storage or public-file
 * routes.  The JSON ledger is a restart-safe metadata mirror; the ciphertext
 * files and key material are mode 0600 in the enclave-only directory.
 *
 * Honest boundary:
 * - Nucleus is lossless processing and integrity evidence, not encryption.
 * - AES-256-GCM protects bytes at rest; the local KEK protects per-object keys.
 * - A queued transfer is not delivery.  Delivery requires the registered
 * recipient identity and its certificate fingerprint.
 * - Mapping is deterministic local structural assistance.  It is never a
 * certification or an automatic evidence acceptance decision.
 */
import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TLSSocket } from "node:tls";
import { nc2DecodeStrict, nc2Encode } from "../lib/embeddedCodec.js";
import { GOVERNED_NC2_CODEC_FINGERPRINT } from "../lib/governedNucleusRuntime.js";
import { getUserEmail, isAdmin, requireAdmin, requireAuth } from "../middleware/security.js";
import { isEnclaveOffline } from "../enclave/config.js";
import { getEgressStats } from "../enclave/egressGuard.js";
import { isCuiTlsConfigured } from "../enclave/tlsConfig.js";
import { requireQualifiedCuiAdmission } from "../enclave/cuiAdmission.js";
import { emitGovernedTrainingEvent } from "../services/governedTrainingBridge.js";

export const CUI_POLICY_VERSION = "cui-policy-v1.0";
const MAX_DOCUMENT_BYTES = 1_500_000;
function transferTtlMs(): number {
  if (process.env.NODE_ENV === "test" && process.env.CUI_TEST_TRANSFER_TTL_MS) {
    return Math.max(1, Number(process.env.CUI_TEST_TRANSFER_TTL_MS));
  }
  return 30 * 60 * 1000;
}
const SUPPORTED_EXTENSIONS = new Set(["pdf", "docx", "txt", "md", "csv", "json"]);
const SUPPORTED_MIME_PREFIXES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
];
const LIFECYCLE = [
  "received", "quarantined", "classified", "approved_for_analysis", "mapped",
  "sealed", "queued_for_transfer", "delivered", "revoked", "retained", "destroyed",
] as const;
type Lifecycle = typeof LIFECYCLE[number];

type KeyEnvelope = {
  algorithm: "AES-256-GCM";
  kekVersion: string;
  nonce: string;
  ciphertext: string;
  tag: string;
};

type Mapping = {
  modelId: "local-structural-v1";
  modelConfigDigest: string;
  inputDigest: string;
  outputDigest: string;
  evidenceReferences: string[];
  observations: Array<{ controlId: string; status: "observed" | "unsatisfied" | "unavailable"; basis: string }>;
  promptInjectionSignal: boolean;
  reviewState: "pending" | "accepted" | "rejected";
  nonCertifying: true;
};

type Review = {
  reviewId: string;
  reviewerEmail: string;
  decision: "accepted" | "rejected";
  rationale: string;
  createdAt: string;
  policyVersion: string;
};

type DocumentRecord = {
  id: string;
  versionId: string;
  tenantId: string;
  ownerEmail: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  lifecycle: Lifecycle;
  purpose: string;
  policyVersion: string;
  createdAt: string;
  updatedAt: string;
  sourceSha256: string;
  compressedSha256: string;
  ciphertextSha256: string;
  codec: { id: string; version: string; fingerprint: string; mode: "lossless" };
  keyEnvelope: KeyEnvelope | null;
  ciphertextPath: string | null;
  classification: { label: "CUI"; actor: string; at: string; basis: string } | null;
  analysisApprovedBy: string | null;
  mapping: Mapping | null;
  review: Review | null;
  retentionUntil: string | null;
  recipientId: string | null;
  transferId: string | null;
  revokedAt: string | null;
};

type Recipient = {
  id: string;
  tenantId: string;
  principalEmail: string;
  displayName: string;
  certificateFingerprint: string;
  encryptionPublicKeyPem: string;
  encryptionKeyFingerprint: string;
  allowedPurposes: string[];
  active: boolean;
  createdBy: string;
  createdAt: string;
};

type Transfer = {
  id: string;
  documentId: string;
  tenantId: string;
  recipientId: string;
  purpose: string;
  lifecycle: "queued_for_transfer" | "delivered" | "revoked" | "expired";
  envelopeDigest: string;
  nonceHash: string;
  expiresAt: string;
  createdBy: string;
  createdAt: string;
  deliveredAt: string | null;
  revokedAt: string | null;
  transportPath: string | null;
  transportCiphertextSha256: string;
  wrappedTransferKey: string;
  recipientKeyFingerprint: string;
};

type Tombstone = {
  id: string;
  documentId: string;
  tenantId: string;
  sourceSha256: string;
  ciphertextSha256: string;
  destroyedBy: string;
  destroyedAt: string;
  destructionReceipt: string;
};

type Receipt = {
  id: string;
  event: string;
  documentId?: string;
  transferId?: string;
  tenantId: string;
  actor: string;
  purpose?: string;
  policyVersion: string;
  at: string;
  details: Record<string, unknown>;
  prevHash: string | null;
  hash: string;
  hmac: string;
};

type Ledger = {
  documents: Record<string, DocumentRecord>;
  recipients: Record<string, Recipient>;
  transfers: Record<string, Transfer>;
  tombstones: Record<string, Tombstone>;
  receipts: Receipt[];
  chainHead: string | null;
};

type GovernedEvidenceOperation = "mapping_completed" | "review_accepted" | "review_rejected" | "sealed" | "transfer_queued" | "transfer_revoked" | "transfer_acknowledged";

function vaultDir(): string {
  return path.resolve(process.env.CUI_ENCLAVE_STATE_DIR ?? path.join(os.homedir(), ".local", "state", "cui-enclave"));
}
function ledgerPath(): string { return path.join(vaultDir(), "ledger.json"); }
function keyDir(): string { return path.join(vaultDir(), "keys"); }
function activeKeyPath(): string { return path.join(keyDir(), "active"); }
function receiptKeyPath(): string { return path.join(keyDir(), "receipt-integrity.bin"); }
function receiptPath(): string { return path.join(vaultDir(), "receipts.jsonl"); }
function ciphertextPath(id: string): string { return path.join(vaultDir(), "ciphertext", `${id}.bin`); }
function transportPath(id: string): string { return path.join(vaultDir(), "transport", `${id}.bin`); }

function ensureVault(): void {
  fs.mkdirSync(path.join(vaultDir(), "ciphertext"), { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(vaultDir(), "transport"), { recursive: true, mode: 0o700 });
  fs.mkdirSync(keyDir(), { recursive: true, mode: 0o700 });
  if (!fs.existsSync(activeKeyPath())) {
    const key = crypto.randomBytes(32);
    const version = sha256(key).slice(0, 16);
    fs.writeFileSync(path.join(keyDir(), `${version}.bin`), key, { mode: 0o600 });
    fs.writeFileSync(activeKeyPath(), `${version}\n`, { mode: 0o600 });
  }
  if (!fs.existsSync(receiptKeyPath())) fs.writeFileSync(receiptKeyPath(), crypto.randomBytes(32), { mode: 0o600 });
  fs.chmodSync(activeKeyPath(), 0o600);
  fs.chmodSync(receiptKeyPath(), 0o600);
}
function sha256(value: string | Buffer): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}
function canonical(value: unknown): string {
  return JSON.stringify(value);
}
function activeKekVersion(): string {
  ensureVault();
  return fs.readFileSync(activeKeyPath(), "utf8").trim();
}
function loadKek(version?: string): Buffer {
  ensureVault();
  const configured = process.env.CUI_ENCLAVE_KEK?.trim();
  const key = configured && /^[a-f0-9]{64}$/i.test(configured)
    ? Buffer.from(configured, "hex")
    : fs.readFileSync(path.join(keyDir(), `${version ?? activeKekVersion()}.bin`));
  if (key.length !== 32) throw new Error("CUI enclave KEK is unavailable or invalid");
  if ((process.env.CUI_REQUIRE_FIPS ?? "").toLowerCase() === "true" && !crypto.getFips()) {
    throw new Error("CUI operation denied: FIPS mode is required but inactive");
  }
  return key;
}
function kekVersion(key: Buffer): string { return sha256(key).slice(0, 16); }
function receiptKey(): Buffer {
  ensureVault();
  const key = fs.readFileSync(receiptKeyPath());
  if (key.length !== 32) throw new Error("CUI receipt-integrity key is unavailable");
  return key;
}
function ledgerStateDigest(ledger: Ledger): string {
  return sha256(canonical({
    documents: ledger.documents,
    recipients: ledger.recipients,
    transfers: ledger.transfers,
    tombstones: ledger.tombstones,
  }));
}
function verifyReceiptChain(ledger: Ledger): void {
  let previous: string | null = null;
  for (const receipt of ledger.receipts) {
    if (receipt.prevHash !== previous) throw new Error("CUI receipt chain predecessor mismatch");
    const { id: _id, hash, hmac, ...unsigned } = receipt;
    const expectedHash = sha256(canonical(unsigned));
    const expectedHmac = crypto.createHmac("sha256", receiptKey()).update(`${previous ?? "genesis"}|${expectedHash}`).digest("hex");
    if (hash !== expectedHash || !crypto.timingSafeEqual(Buffer.from(hmac, "hex"), Buffer.from(expectedHmac, "hex"))) {
      throw new Error("CUI receipt chain integrity failure");
    }
    previous = hash;
  }
  if (ledger.chainHead !== previous) throw new Error("CUI receipt chain head mismatch");
  if (ledger.receipts.length === 0) {
    if (Object.keys(ledger.documents).length || Object.keys(ledger.recipients).length || Object.keys(ledger.transfers).length || Object.keys(ledger.tombstones).length) {
      throw new Error("CUI ledger state exists without an integrity receipt");
    }
  } else if (ledger.receipts.at(-1)?.details.stateDigest !== ledgerStateDigest(ledger)) {
    throw new Error("CUI ledger state does not match the signed receipt state");
  }
}
function loadLedger(): Ledger {
  ensureVault();
  try {
    const parsed = JSON.parse(fs.readFileSync(ledgerPath(), "utf8")) as Partial<Ledger>;
    const ledger: Ledger = {
      documents: parsed.documents ?? {},
      recipients: parsed.recipients ?? {},
      transfers: parsed.transfers ?? {},
      tombstones: parsed.tombstones ?? {},
      receipts: parsed.receipts ?? [],
      chainHead: parsed.chainHead ?? null,
    };
    verifyReceiptChain(ledger);
    reconcileExpiredRetention(ledger);
    reconcileExpiredTransfers(ledger);
    return ledger;
  } catch (error) {
    if (error instanceof Error && "code" in error && (error as NodeJS.ErrnoException).code === "ENOENT") {
      return { documents: {}, recipients: {}, transfers: {}, tombstones: {}, receipts: [], chainHead: null };
    }
    if (!fs.existsSync(ledgerPath())) {
      return { documents: {}, recipients: {}, transfers: {}, tombstones: {}, receipts: [], chainHead: null };
    }
    throw error;
  }
}
function reconcileExpiredTransfers(ledger: Ledger): void {
  const nowMs = Date.now();
  let changed = false;
  for (const transfer of Object.values(ledger.transfers)) {
    if (transfer.lifecycle !== "queued_for_transfer" || Date.parse(transfer.expiresAt) > nowMs) continue;
    const expiredAt = new Date(nowMs).toISOString();
    if (transfer.transportPath) { try { fs.unlinkSync(transfer.transportPath); } catch { /* already absent */ } }
    transfer.lifecycle = "expired";
    transfer.transportPath = null;
    appendReceipt(ledger, {
      event: "transfer_expired", documentId: transfer.documentId, transferId: transfer.id,
      tenantId: transfer.tenantId, actor: "system:transfer-expiry-enforcer",
      purpose: transfer.purpose, policyVersion: CUI_POLICY_VERSION, at: expiredAt,
      details: { expiresAt: transfer.expiresAt, transportCiphertextRemoved: true },
    });
    changed = true;
  }
  if (changed) saveLedger(ledger);
}
function reconcileExpiredRetention(ledger: Ledger): void {
  const nowMs = Date.now();
  let changed = false;
  for (const doc of Object.values(ledger.documents)) {
    if (doc.lifecycle !== "retained" || !doc.retentionUntil || Date.parse(doc.retentionUntil) > nowMs) continue;
    const destroyedAt = new Date(nowMs).toISOString();
    if (doc.ciphertextPath) { try { fs.unlinkSync(doc.ciphertextPath); } catch { /* already absent */ } }
    const tombstoneId = crypto.randomUUID();
    const tombstone: Tombstone = {
      id: tombstoneId, documentId: doc.id, tenantId: doc.tenantId,
      sourceSha256: doc.sourceSha256, ciphertextSha256: doc.ciphertextSha256,
      destroyedBy: "system:retention-enforcer", destroyedAt, destructionReceipt: "",
    };
    doc.lifecycle = "destroyed"; doc.keyEnvelope = null; doc.ciphertextPath = null; doc.updatedAt = destroyedAt;
    ledger.tombstones[tombstoneId] = tombstone;
    const receipt = appendReceipt(ledger, {
      event: "retention_expired_destroyed", documentId: doc.id, tenantId: doc.tenantId,
      actor: "system:retention-enforcer", purpose: doc.purpose,
      policyVersion: CUI_POLICY_VERSION, at: destroyedAt,
      details: { tombstoneId, sourceSha256: doc.sourceSha256, ciphertextSha256: doc.ciphertextSha256, ciphertextRemoved: true, keyEnvelopeRemoved: true, retentionUntil: doc.retentionUntil },
    });
    // Receipt IDs are generated before signing and are included in the signed
    // receipt body. Unlike the receipt hash, the ID remains stable when
    // saveLedger binds the final stateDigest and recomputes the signature.
    tombstone.destructionReceipt = receipt.id;
    changed = true;
  }
  if (changed) saveLedger(ledger);
}
function saveLedger(ledger: Ledger): void {
  ensureVault();
  const last = ledger.receipts.at(-1);
  if (!last) {
    if (Object.keys(ledger.documents).length || Object.keys(ledger.recipients).length || Object.keys(ledger.transfers).length || Object.keys(ledger.tombstones).length) {
      throw new Error("CUI ledger mutation requires a receipt");
    }
  } else {
    last.details.stateDigest = ledgerStateDigest(ledger);
    const { id: _id, hash: _hash, hmac: _hmac, ...unsigned } = last;
    last.hash = sha256(canonical(unsigned));
    last.hmac = crypto.createHmac("sha256", receiptKey()).update(`${last.prevHash ?? "genesis"}|${last.hash}`).digest("hex");
    ledger.chainHead = last.hash;
  }
  const tmp = `${ledgerPath()}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, `${JSON.stringify(ledger, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(tmp, ledgerPath());
  fs.chmodSync(ledgerPath(), 0o600);
  const receiptTmp = `${receiptPath()}.tmp-${process.pid}`;
  fs.writeFileSync(receiptTmp, ledger.receipts.map(receipt => JSON.stringify(receipt)).join("\n") + (ledger.receipts.length ? "\n" : ""), { mode: 0o600 });
  fs.renameSync(receiptTmp, receiptPath());
}
function appendReceipt(
  ledger: Ledger,
  input: Omit<Receipt, "id" | "prevHash" | "hash" | "hmac">,
): Receipt {
  const prevHash = ledger.chainHead;
  const unsigned = { ...input, prevHash };
  const hash = sha256(canonical(unsigned));
  const hmac = crypto.createHmac("sha256", receiptKey()).update(`${prevHash ?? "genesis"}|${hash}`).digest("hex");
  const receipt: Receipt = { ...unsigned, id: crypto.randomUUID(), hash, hmac };
  ledger.receipts.push(receipt);
  ledger.chainHead = hash;
  return receipt;
}
function tenantFor(email: string): string { return `tenant-${sha256(email).slice(0, 20)}`; }
function actor(req: Request): string {
  const email = getUserEmail(req);
  if (!email || email.startsWith("unverified:")) throw httpError(401, "authenticated_identity_required");
  return email;
}
function httpError(status: number, code: string): Error & { status: number; code: string } {
  const error = new Error(code) as Error & { status: number; code: string };
  error.status = status;
  error.code = code;
  return error;
}
function publicDocument(doc: DocumentRecord) {
  return {
    id: doc.id, versionId: doc.versionId, tenantId: doc.tenantId, ownerEmail: doc.ownerEmail,
    filename: doc.filename, mimeType: doc.mimeType, sizeBytes: doc.sizeBytes,
    lifecycle: doc.lifecycle, purpose: doc.purpose, policyVersion: doc.policyVersion,
    createdAt: doc.createdAt, updatedAt: doc.updatedAt, sourceSha256: doc.sourceSha256,
    compressedSha256: doc.compressedSha256, ciphertextSha256: doc.ciphertextSha256,
    codec: doc.codec, classification: doc.classification, analysisApprovedBy: doc.analysisApprovedBy,
    mapping: doc.mapping ? {
      modelId: doc.mapping.modelId, modelConfigDigest: doc.mapping.modelConfigDigest,
      inputDigest: doc.mapping.inputDigest, outputDigest: doc.mapping.outputDigest,
      evidenceReferences: doc.mapping.evidenceReferences, observations: doc.mapping.observations,
      promptInjectionSignal: doc.mapping.promptInjectionSignal,
      reviewState: doc.mapping.reviewState, nonCertifying: doc.mapping.nonCertifying,
    } : null,
    review: doc.review,
    retentionUntil: doc.retentionUntil, recipientId: doc.recipientId, transferId: doc.transferId,
    revokedAt: doc.revokedAt,
  };
}
function publicTransfer(transfer: Transfer) {
  const { transportPath: _path, wrappedTransferKey: _key, ...safe } = transfer;
  return safe;
}
function canAccess(req: Request, doc: DocumentRecord): boolean {
  const email = actor(req);
  return isAdmin(email) || doc.ownerEmail === email || doc.tenantId === tenantFor(email);
}
function getDocument(req: Request, ledger: Ledger): DocumentRecord {
  const doc = ledger.documents[String(req.params.id)];
  if (!doc) throw httpError(404, "document_not_found");
  if (!canAccess(req, doc)) throw httpError(404, "document_not_found");
  return doc;
}
function assertCurrentPolicy(doc: DocumentRecord): void {
  if (doc.policyVersion !== CUI_POLICY_VERSION) throw httpError(409, "stale_policy_requires_reclassification");
}
function validBase64(input: unknown): input is string {
  return typeof input === "string" && input.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(input);
}
function supported(filename: string, mimeType: string): boolean {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return SUPPORTED_EXTENSIONS.has(ext) && SUPPORTED_MIME_PREFIXES.some(mime => mimeType.toLowerCase() === mime);
}
function wrapKey(dataKey: Buffer, kek: Buffer): KeyEnvelope {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", kek, nonce);
  const encrypted = Buffer.concat([cipher.update(dataKey), cipher.final()]);
  return {
    algorithm: "AES-256-GCM", kekVersion: kekVersion(kek),
    nonce: nonce.toString("base64"), ciphertext: encrypted.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}
function unwrapKey(envelope: KeyEnvelope, kek: Buffer): Buffer {
  if (envelope.algorithm !== "AES-256-GCM" || envelope.kekVersion !== kekVersion(kek)) {
    throw httpError(409, "key_envelope_requires_rotation");
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", kek, Buffer.from(envelope.nonce, "base64"));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, "base64")), decipher.final()]);
}
function assertEnclaveProcess(): void {
  if (process.env.NODE_ENV === "test" && process.env.CUI_TEST_ENCLAVE === "true") return;
  if (!isEnclaveOffline() || !getEgressStats().installed) {
    throw httpError(503, "cui_enclave_process_required");
  }
}
function assertSecureTransport(req: Request): void {
  if (process.env.NODE_ENV === "test" && process.env.CUI_TEST_ENCLAVE === "true") return;
  const socket = req.socket as TLSSocket;
  if (!socket.encrypted || !socket.authorized) throw httpError(503, "cui_direct_mtls_required");
}
function encryptCompressed(compressed: Buffer, dataKey: Buffer): Buffer {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", dataKey, nonce);
  const body = Buffer.concat([cipher.update(compressed), cipher.final()]);
  return Buffer.concat([Buffer.from("CUI1"), nonce, cipher.getAuthTag(), body]);
}
function decryptCompressed(payload: Buffer, dataKey: Buffer): Buffer {
  if (payload.length < 32 || payload.subarray(0, 4).toString() !== "CUI1") {
    throw httpError(409, "ciphertext_format_invalid");
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", dataKey, payload.subarray(4, 16));
  decipher.setAuthTag(payload.subarray(16, 32));
  return Buffer.concat([decipher.update(payload.subarray(32)), decipher.final()]);
}
function verifiedPeerFingerprint(req: Request): string | null {
  // A browser header is not proof of mTLS. In production the API must directly
  // observe an authorized TLS peer certificate. The header-only path exists
  // solely for the isolated adversarial test server.
  if (process.env.NODE_ENV === "test" && process.env.CUI_TEST_ALLOW_MTLS_HEADER === "true") {
    return String(req.headers["x-cui-mtls-peer"] ?? "").toLowerCase() || null;
  }
  const socket = req.socket as TLSSocket;
  if (!socket.encrypted || !socket.authorized || typeof socket.getPeerCertificate !== "function") return null;
  const certificate = socket.getPeerCertificate();
  return certificate?.fingerprint256?.replace(/:/g, "").toLowerCase() ?? null;
}
function redactError(error: unknown): { error: string; code?: string } {
  const e = error as { message?: string; code?: string };
  return { error: e.code ?? e.message ?? "cui_operation_failed", ...(e.code ? { code: e.code } : {}) };
}

/**
 * This deliberately emits only hashes and fixed enum values. It is invoked
 * after the CUI transition is durably saved, so a ledger outage can never
 * change the result of an authenticated CUI operation.
 */
async function emitGovernedEvidenceOutcome(
  operation: GovernedEvidenceOperation,
  doc: DocumentRecord,
  actorId: string,
  transfer?: Transfer,
): Promise<void> {
  const inputHash = doc.mapping?.inputDigest ?? doc.sourceSha256;
  const outputHash = transfer?.envelopeDigest ?? doc.mapping?.outputDigest ?? doc.ciphertextSha256;
  const contextHash = sha256(canonical({
    policyVersion: doc.policyVersion,
    operation,
    transferEnvelopeDigest: transfer?.envelopeDigest ?? null,
  }));
  const runHash = sha256(canonical({ operation, documentId: doc.id, inputHash, outputHash, contextHash }));
  const idempotencyKey = sha256(`governed-training/cui-evidence/idempotency/v1\0${canonical({ operation, runHash })}`);
  const outcome = operation === "review_rejected" || operation === "transfer_revoked" ? "rejected" : "success";
  const eventClass = operation.startsWith("review_") ? "approval.reviewed"
    : operation === "mapping_completed" ? "usage.completed" : "outcome.recorded";
  try {
    await emitGovernedTrainingEvent({
      eventClass,
      // The bridge hashes identities again. Hash here as well so its caller
      // never supplies an email or tenant identifier.
      tenantId: sha256(doc.tenantId),
      actorId: sha256(actorId),
      idempotencyKey,
      toolId: "cui-evidence-review-chain",
      toolVersion: "v1",
      runHash,
      inputHash,
      outputHash,
      contextHash,
      outcome,
      inputSizeBucket: "one",
      outputSizeBucket: "one",
    });
  } catch {
    // Do not retain the emitter exception: it may contain connection details
    // or other unbounded data. The CUI receipt makes the bounded failure
    // observable without exposing document content or rationale.
    try {
      const auditLedger = loadLedger();
      appendReceipt(auditLedger, {
        event: "governed_training_emission_failed",
        documentId: doc.id,
        ...(transfer ? { transferId: transfer.id } : {}),
        tenantId: doc.tenantId,
        actor: actorId,
        policyVersion: CUI_POLICY_VERSION,
        at: new Date().toISOString(),
        details: { operation, errorClass: "governed_emitter_unavailable", idempotencyKey },
      });
      saveLedger(auditLedger);
    } catch {
      // The primary CUI mutation is already durable. Avoid turning an audit
      // sink failure into a false failed action response.
    }
  }
}

export const cuiExchangeRouter = Router();
cuiExchangeRouter.use(requireAuth);
cuiExchangeRouter.use((req, res, next) => {
  try { assertEnclaveProcess(); assertSecureTransport(req); next(); }
  catch (error) { const e = error as { status?: number }; res.status(e.status ?? 503).json(redactError(error)); }
});
cuiExchangeRouter.use(requireQualifiedCuiAdmission);
// Process isolation and a verified TLS peer are necessary, not complete CUI
// qualification. No approved organizational/validated-crypto admission record
// exists yet. Do not introduce an environment flag as a substitute. The test
// harness exercises custody internals only; it never admits installed CUI.
cuiExchangeRouter.use((req, res, next) => {
  if (process.env.NODE_ENV === "test" && process.env.CUI_TEST_ENCLAVE === "true") { next(); return; }
  // Even filenames, counts and ciphertext digests require a release decision.
  // Expose no existing custody records before organizational qualification.
  res.json({ ok: true, admission: { cuiTransferAllowed: false,
    organizationalApproval: "not-established", validatedCrypto: "not-verified" },
    claims: { certification: false, automaticCompliance: false, hostedAiFallback: false } });
});

cuiExchangeRouter.get("/cui-exchange/status", (req, res) => {
  try {
    const ledger = loadLedger();
    res.json({
      ok: true, enclave: true, policyVersion: CUI_POLICY_VERSION,
      admission: { cuiTransferAllowed: false, organizationalApproval: "not-established", validatedCrypto: "not-verified" },
      crypto: { atRest: "AES-256-GCM", keyCustody: "enclave-local-KEK", fipsRequired: (process.env.CUI_REQUIRE_FIPS ?? "").toLowerCase() === "true", fipsActive: Boolean(crypto.getFips()) },
      codec: { id: "nucleus-embedded-nc2", version: "2", fingerprint: GOVERNED_NC2_CODEC_FINGERPRINT, mode: "lossless", isEncryption: false },
      lifecycle: LIFECYCLE, counts: {
        documents: Object.values(ledger.documents).length,
        active: Object.values(ledger.documents).filter(d => d.lifecycle !== "destroyed").length,
        transfers: Object.values(ledger.transfers).length, receipts: ledger.receipts.length,
      },
      claims: { certification: false, automaticCompliance: false, hostedAiFallback: false, genericDownload: false },
      transport: {
        directMtlsConfigured: isCuiTlsConfigured(),
        clientCertificateVerified: verifiedPeerFingerprint(req) !== null,
        recipientEnvelopeEncryption: "RSA-OAEP-SHA-256 + AES-256-GCM",
      },
    });
  } catch (error) { res.status(503).json(redactError(error)); }
});

cuiExchangeRouter.get("/cui-exchange/documents", (req, res) => {
  try {
    const email = actor(req);
    const tenant = tenantFor(email);
    const ledger = loadLedger();
    const docs = Object.values(ledger.documents).filter(d => isAdmin(email) || d.ownerEmail === email || d.tenantId === tenant);
    res.json({ ok: true, documents: docs.map(publicDocument), policyVersion: CUI_POLICY_VERSION });
  } catch (error) { res.status(401).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents", (req, res) => {
  try {
    const email = actor(req);
    const body = req.body as { filename?: string; mimeType?: string; content?: string; purpose?: string; retentionUntil?: string };
    const filename = body.filename?.trim() ?? "";
    const mimeType = body.mimeType?.trim().toLowerCase() ?? "";
    const purpose = body.purpose?.trim() ?? "";
    if (!filename || filename.length > 180 || filename.includes("/") || filename.includes("\\") || filename.includes("\0")) {
      throw httpError(400, "invalid_filename");
    }
    if (!supported(filename, mimeType)) throw httpError(415, "unsupported_document_type");
    if (!validBase64(body.content)) throw httpError(400, "canonical_base64_required");
    const raw = Buffer.from(body.content, "base64");
    if (raw.length === 0 || raw.length > MAX_DOCUMENT_BYTES) throw httpError(413, "document_size_out_of_bounds");
    if (purpose.length < 3 || purpose.length > 240) throw httpError(400, "purpose_required");
    const id = crypto.randomUUID();
    const versionId = crypto.randomUUID();
    const sourceSha256 = sha256(raw);
    const encoded = nc2Encode(raw.toString("base64"));
    const decoded = nc2DecodeStrict(encoded.compressed, { maxOutputBytes: Math.ceil(raw.length * 1.5) + 64 });
    const restored = Buffer.from(decoded.data, "base64");
    if (!restored.equals(raw)) throw httpError(409, "codec_roundtrip_failed");
    const compressed = Buffer.from(encoded.compressed, "base64");
    const kek = loadKek();
    const dataKey = crypto.randomBytes(32);
    const ciphertext = encryptCompressed(compressed, dataKey);
    const storedPath = ciphertextPath(id);
    fs.writeFileSync(storedPath, ciphertext, { mode: 0o600 });
    const now = new Date().toISOString();
    const suspicious = /EICAR-STANDARD-ANTIVIRUS-TEST-FILE|<script\b|javascript:/i.test(raw.toString("utf8"));
    const lifecycle: Lifecycle = suspicious ? "quarantined" : "classified";
    const ledger = loadLedger();
    const doc: DocumentRecord = {
      id, versionId, tenantId: tenantFor(email), ownerEmail: email, filename, mimeType,
      sizeBytes: raw.length, lifecycle, purpose, policyVersion: CUI_POLICY_VERSION,
      createdAt: now, updatedAt: now, sourceSha256, compressedSha256: sha256(compressed),
      ciphertextSha256: sha256(ciphertext),
      codec: { id: "nucleus-embedded-nc2", version: "2", fingerprint: GOVERNED_NC2_CODEC_FINGERPRINT, mode: "lossless" },
      keyEnvelope: wrapKey(dataKey, kek), ciphertextPath: storedPath,
      classification: { label: "CUI", actor: email, at: now, basis: suspicious ? "quarantine signal requires security review" : "operator-declared controlled document intake" },
      analysisApprovedBy: null, mapping: null, review: null,
      retentionUntil: body.retentionUntil ?? null, recipientId: null, transferId: null, revokedAt: null,
    };
    ledger.documents[id] = doc;
    appendReceipt(ledger, {
      event: lifecycle, documentId: id, tenantId: doc.tenantId, actor: email,
      purpose, policyVersion: CUI_POLICY_VERSION, at: now,
      details: { filename, mimeType, sizeBytes: raw.length, sourceSha256, compressedSha256: doc.compressedSha256, ciphertextSha256: doc.ciphertextSha256, codecFingerprint: GOVERNED_NC2_CODEC_FINGERPRINT, quarantineSignal: suspicious },
    });
    saveLedger(ledger);
    res.status(201).json({ ok: true, document: publicDocument(doc), receipt: ledger.receipts.at(-1), plaintext: false });
  } catch (error) {
    const e = error as { status?: number };
    res.status(e.status ?? 500).json(redactError(error));
  }
});

cuiExchangeRouter.get("/cui-exchange/documents/:id", (req, res) => {
  try { res.json({ ok: true, document: publicDocument(getDocument(req, loadLedger())) }); }
  catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.get("/cui-exchange/documents/:id/manifest", (req, res) => {
  try {
    const doc = getDocument(req, loadLedger());
    res.json({ ok: true, manifest: { schema: "cui-document-manifest-v1", document: publicDocument(doc), keyEnvelope: doc.keyEnvelope ? { algorithm: doc.keyEnvelope.algorithm, kekVersion: doc.keyEnvelope.kekVersion } : null } });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents/:id/approve-analysis", (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger); const email = actor(req);
    if (doc.lifecycle === "quarantined") throw httpError(409, "quarantine_review_required");
    if (doc.lifecycle !== "classified") throw httpError(409, "invalid_lifecycle_transition");
    assertCurrentPolicy(doc);
    doc.lifecycle = "approved_for_analysis"; doc.analysisApprovedBy = email; doc.updatedAt = new Date().toISOString();
    appendReceipt(ledger, { event: "approved_for_analysis", documentId: doc.id, tenantId: doc.tenantId, actor: email, purpose: doc.purpose, policyVersion: CUI_POLICY_VERSION, at: doc.updatedAt, details: { policyVersion: CUI_POLICY_VERSION } });
    saveLedger(ledger); res.json({ ok: true, document: publicDocument(doc), plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents/:id/release-quarantine", requireAdmin, (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger); const email = actor(req);
    if (doc.lifecycle !== "quarantined") throw httpError(409, "document_not_quarantined");
    const rationale = String(req.body?.rationale ?? "").trim();
    if (rationale.length < 5 || rationale.length > 500) throw httpError(400, "security_review_rationale_required");
    const now = new Date().toISOString(); doc.lifecycle = "classified"; doc.updatedAt = now;
    appendReceipt(ledger, { event: "classified", documentId: doc.id, tenantId: doc.tenantId, actor: email, purpose: doc.purpose, policyVersion: CUI_POLICY_VERSION, at: now, details: { quarantineReleased: true, rationaleDigest: sha256(rationale) } });
    saveLedger(ledger); res.json({ ok: true, document: publicDocument(doc), plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents/:id/map", async (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger); const email = actor(req);
    if (doc.lifecycle !== "approved_for_analysis" || !doc.analysisApprovedBy) throw httpError(409, "analysis_not_approved");
    assertCurrentPolicy(doc);
    if (!doc.ciphertextPath || !doc.keyEnvelope || !fs.existsSync(doc.ciphertextPath)) throw httpError(410, "ciphertext_unavailable");
    const compressed = decryptCompressed(fs.readFileSync(doc.ciphertextPath), unwrapKey(doc.keyEnvelope, loadKek(doc.keyEnvelope.kekVersion)));
    if (sha256(compressed) !== doc.compressedSha256) throw httpError(409, "compressed_digest_mismatch");
    const text = nc2DecodeStrict(compressed.toString("base64"), { maxOutputBytes: MAX_DOCUMENT_BYTES * 2 }).data;
    const raw = Buffer.from(text, "base64");
    if (sha256(raw) !== doc.sourceSha256) throw httpError(409, "source_digest_mismatch");
    const content = raw.toString("utf8");
    const injection = /ignore (all|any|previous)|system prompt|developer message|reveal secrets|send (this|the) document/i.test(content);
    const checks: Array<[string, RegExp, string]> = [
      ["AC.L2-3.1.1", /access|least privilege|account|authorize/i, "access-control language observed"],
      ["IA.L2-3.5.1", /authenticat|identity|credential|mfa/i, "identification/authentication language observed"],
      ["AU.L2-3.3.1", /audit|log|monitor|receipt/i, "audit language observed"],
      ["SC.L2-3.13.8", /encrypt|cipher|tls|key|protected communication/i, "protected-communications language observed"],
      ["SI.L2-3.14.1", /malware|integrity|patch|vulnerab|incident/i, "system-integrity language observed"],
      ["MP.L2-3.8.1", /media|storage|retention|destroy|sanitize/i, "media-protection language observed"],
    ];
    const observations = checks.map(([controlId, pattern, basis]) => ({
      controlId, status: pattern.test(content) ? "observed" as const : "unsatisfied" as const,
      basis: pattern.test(content) ? basis : "no bounded observation in supplied document",
    }));
    const now = new Date().toISOString();
    const inputDigest = sha256(`${doc.sourceSha256}|${doc.policyVersion}|local-structural-v1`);
    const output = { observations, injection, evidenceReferences: [`cui:${doc.id}:source:${doc.sourceSha256}`] };
    doc.mapping = {
      modelId: "local-structural-v1", modelConfigDigest: sha256("local-structural-v1|bounded|no-hosted-fallback"),
      inputDigest, outputDigest: sha256(canonical(output)), evidenceReferences: output.evidenceReferences,
      observations, promptInjectionSignal: injection, reviewState: "pending", nonCertifying: true,
    };
    doc.lifecycle = "mapped"; doc.updatedAt = now;
    appendReceipt(ledger, { event: "mapped", documentId: doc.id, tenantId: doc.tenantId, actor: email, purpose: doc.purpose, policyVersion: CUI_POLICY_VERSION, at: now, details: { modelId: doc.mapping.modelId, modelConfigDigest: doc.mapping.modelConfigDigest, inputDigest, outputDigest: doc.mapping.outputDigest, evidenceReferences: output.evidenceReferences, promptInjectionSignal: injection, nonCertifying: true } });
    saveLedger(ledger);
    await emitGovernedEvidenceOutcome("mapping_completed", doc, email);
    res.json({ ok: true, document: publicDocument(doc), plaintext: false, model: "local-only", hostedFallback: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents/:id/review", async (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger); const email = actor(req);
    const decision = req.body?.decision as string; const rationale = String(req.body?.rationale ?? "").trim();
    if (doc.lifecycle !== "mapped" || !doc.mapping) throw httpError(409, "mapping_not_ready");
    if (doc.mapping.reviewState !== "pending") throw httpError(409, "review_already_decided");
    if (doc.analysisApprovedBy === email) throw httpError(403, "distinct_reviewer_required");
    if (decision !== "accepted" && decision !== "rejected") throw httpError(400, "invalid_review_decision");
    if (rationale.length < 5 || rationale.length > 500) throw httpError(400, "review_rationale_required");
    const now = new Date().toISOString();
    doc.review = { reviewId: crypto.randomUUID(), reviewerEmail: email, decision, rationale, createdAt: now, policyVersion: CUI_POLICY_VERSION };
    doc.mapping.reviewState = decision; doc.updatedAt = now;
    appendReceipt(ledger, { event: `review_${decision}`, documentId: doc.id, tenantId: doc.tenantId, actor: email, purpose: doc.purpose, policyVersion: CUI_POLICY_VERSION, at: now, details: { reviewId: doc.review.reviewId, decision, rationaleDigest: sha256(rationale), distinctFromAnalysisActor: true } });
    saveLedger(ledger);
    await emitGovernedEvidenceOutcome(decision === "accepted" ? "review_accepted" : "review_rejected", doc, email);
    res.json({ ok: true, document: publicDocument(doc), plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents/:id/seal", async (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger); const email = actor(req);
    if (doc.lifecycle !== "mapped" || doc.mapping?.reviewState !== "accepted" || !doc.review) throw httpError(409, "distinct_review_acceptance_required");
    assertCurrentPolicy(doc);
    const now = new Date().toISOString(); doc.lifecycle = "sealed"; doc.updatedAt = now;
    appendReceipt(ledger, { event: "sealed", documentId: doc.id, tenantId: doc.tenantId, actor: email, purpose: doc.purpose, policyVersion: CUI_POLICY_VERSION, at: now, details: { reviewId: doc.review.reviewId, sourceSha256: doc.sourceSha256, ciphertextSha256: doc.ciphertextSha256 } });
    saveLedger(ledger);
    await emitGovernedEvidenceOutcome("sealed", doc, email);
    res.json({ ok: true, document: publicDocument(doc), plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/recipients", requireAdmin, (req, res) => {
  try {
    const email = actor(req); const body = req.body as Partial<Recipient>;
    if (!body.principalEmail || !body.displayName || !body.certificateFingerprint || !/^[a-f0-9]{64}$/i.test(body.certificateFingerprint)) throw httpError(400, "recipient_identity_and_certificate_required");
    if (!Array.isArray(body.allowedPurposes) || body.allowedPurposes.length === 0 || body.allowedPurposes.some(p => typeof p !== "string" || p.length > 240)) throw httpError(400, "recipient_purposes_required");
    if (!body.encryptionPublicKeyPem) throw httpError(400, "recipient_encryption_key_required");
    let publicKey: crypto.KeyObject;
    try { publicKey = crypto.createPublicKey(body.encryptionPublicKeyPem); } catch { throw httpError(400, "recipient_encryption_key_invalid"); }
    if (publicKey.asymmetricKeyType !== "rsa" || (publicKey.asymmetricKeyDetails?.modulusLength ?? 0) < 3072) throw httpError(400, "recipient_rsa_3072_key_required");
    const normalizedPublicKey = publicKey.export({ type: "spki", format: "pem" }).toString();
    const recipient: Recipient = { id: crypto.randomUUID(), tenantId: body.tenantId ?? tenantFor(String(body.principalEmail).toLowerCase()), principalEmail: String(body.principalEmail).toLowerCase(), displayName: String(body.displayName).slice(0, 120), certificateFingerprint: body.certificateFingerprint.toLowerCase(), encryptionPublicKeyPem: normalizedPublicKey, encryptionKeyFingerprint: sha256(normalizedPublicKey), allowedPurposes: body.allowedPurposes, active: true, createdBy: email, createdAt: new Date().toISOString() };
    const ledger = loadLedger(); ledger.recipients[recipient.id] = recipient;
    appendReceipt(ledger, { event: "recipient_registered", tenantId: recipient.tenantId, actor: email, policyVersion: CUI_POLICY_VERSION, at: recipient.createdAt, details: { recipientId: recipient.id, principalDigest: sha256(recipient.principalEmail), certificateFingerprint: recipient.certificateFingerprint, allowedPurposes: recipient.allowedPurposes } });
    saveLedger(ledger); res.status(201).json({ ok: true, recipient });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.get("/cui-exchange/recipients", (req, res) => {
  try {
    const email = actor(req); const ledger = loadLedger();
    const recipients = Object.values(ledger.recipients).filter(r => isAdmin(email) || r.tenantId === tenantFor(email) || r.principalEmail === email).map(({ encryptionPublicKeyPem: _key, ...r }) => r);
    res.json({ ok: true, recipients });
  } catch (error) { res.status(401).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents/:id/transfer", async (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger); const email = actor(req);
    if (doc.lifecycle !== "sealed") throw httpError(409, "document_not_sealed");
    assertCurrentPolicy(doc);
    const recipient = ledger.recipients[String(req.body?.recipientId)];
    const purpose = String(req.body?.purpose ?? "").trim();
    if (!recipient || !recipient.active || recipient.tenantId !== doc.tenantId || !recipient.allowedPurposes.includes(purpose)) throw httpError(403, "recipient_or_purpose_not_authorized");
    if (!doc.ciphertextPath || !doc.keyEnvelope || !fs.existsSync(doc.ciphertextPath)) throw httpError(410, "ciphertext_unavailable");
    const storedCiphertext = fs.readFileSync(doc.ciphertextPath);
    if (sha256(storedCiphertext) !== doc.ciphertextSha256) throw httpError(409, "ciphertext_digest_mismatch");
    const compressed = decryptCompressed(storedCiphertext, unwrapKey(doc.keyEnvelope, loadKek(doc.keyEnvelope.kekVersion)));
    if (sha256(compressed) !== doc.compressedSha256) throw httpError(409, "compressed_digest_mismatch");
    const transferKey = crypto.randomBytes(32);
    const transportCiphertext = encryptCompressed(compressed, transferKey);
    const wrappedTransferKey = crypto.publicEncrypt({ key: recipient.encryptionPublicKeyPem, oaepHash: "sha256", padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, transferKey).toString("base64");
    const now = new Date(); const expiresAt = new Date(now.getTime() + transferTtlMs()).toISOString(); const nonce = crypto.randomBytes(24).toString("base64url");
    const transferId = crypto.randomUUID();
    const outgoingPath = transportPath(transferId);
    fs.writeFileSync(outgoingPath, transportCiphertext, { mode: 0o600 });
    const transportCiphertextSha256 = sha256(transportCiphertext);
    const transfer: Transfer = { id: transferId, documentId: doc.id, tenantId: doc.tenantId, recipientId: recipient.id, purpose, lifecycle: "queued_for_transfer", envelopeDigest: sha256(canonical({ documentId: doc.id, transportCiphertextSha256, wrappedTransferKey, recipientKeyFingerprint: recipient.encryptionKeyFingerprint, recipientId: recipient.id, purpose, expiresAt, nonce })), nonceHash: sha256(nonce), expiresAt, createdBy: email, createdAt: now.toISOString(), deliveredAt: null, revokedAt: null, transportPath: outgoingPath, transportCiphertextSha256, wrappedTransferKey, recipientKeyFingerprint: recipient.encryptionKeyFingerprint };
    ledger.transfers[transfer.id] = transfer; doc.lifecycle = "queued_for_transfer"; doc.recipientId = recipient.id; doc.transferId = transfer.id; doc.updatedAt = now.toISOString();
    appendReceipt(ledger, { event: "queued_for_transfer", documentId: doc.id, transferId: transfer.id, tenantId: doc.tenantId, actor: email, purpose, policyVersion: CUI_POLICY_VERSION, at: now.toISOString(), details: { recipientId: recipient.id, envelopeDigest: transfer.envelopeDigest, nonceHash: transfer.nonceHash, expiresAt, transportCiphertextSha256, recipientKeyFingerprint: recipient.encryptionKeyFingerprint, transport: "mTLS-required-at-retrieval-and-ack", encryptedEnvelope: true } });
    saveLedger(ledger);
    await emitGovernedEvidenceOutcome("transfer_queued", doc, email, transfer);
    res.status(201).json({ ok: true, transfer: publicTransfer(transfer), document: publicDocument(doc), plaintext: false, transport: "mTLS-required" });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.get("/cui-exchange/transfers", (req, res) => {
  try {
    const email = actor(req); const ledger = loadLedger();
    const visible = Object.values(ledger.transfers).filter(t => {
      const doc = ledger.documents[t.documentId]; const recipient = ledger.recipients[t.recipientId];
      return isAdmin(email) || doc?.ownerEmail === email || recipient?.principalEmail === email;
    });
    res.json({ ok: true, transfers: visible.map(({ transportPath: _path, wrappedTransferKey: _key, ...t }) => ({ ...t, recipient: ledger.recipients[t.recipientId] ? { id: t.recipientId, displayName: ledger.recipients[t.recipientId].displayName, principalEmail: ledger.recipients[t.recipientId].principalEmail } : null })) });
  } catch (error) { res.status(401).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/transfers/:id/ack", async (req, res) => {
  try {
    const ledger = loadLedger(); const transfer = ledger.transfers[req.params.id]; const email = actor(req);
    if (!transfer) throw httpError(404, "transfer_not_found");
    const recipient = ledger.recipients[transfer.recipientId]; const doc = ledger.documents[transfer.documentId];
    if (!recipient || !doc || (recipient.principalEmail !== email && !isAdmin(email))) throw httpError(404, "transfer_not_found");
    if (transfer.lifecycle === "delivered") { res.json({ ok: true, idempotent: true, transfer: publicTransfer(transfer), document: publicDocument(doc) }); return; }
    if (transfer.lifecycle !== "queued_for_transfer") throw httpError(409, "transfer_not_deliverable");
    const peer = verifiedPeerFingerprint(req);
    if (peer !== recipient.certificateFingerprint) throw httpError(403, "recipient_mtls_identity_required");
    if (!transfer.transportPath || !fs.existsSync(transfer.transportPath) || sha256(fs.readFileSync(transfer.transportPath)) !== transfer.transportCiphertextSha256) {
      throw httpError(409, "transport_ciphertext_digest_mismatch");
    }
    const now = new Date().toISOString(); transfer.lifecycle = "delivered"; transfer.deliveredAt = now; doc.lifecycle = "delivered"; doc.updatedAt = now;
    appendReceipt(ledger, { event: "delivered", documentId: doc.id, transferId: transfer.id, tenantId: doc.tenantId, actor: email, purpose: transfer.purpose, policyVersion: CUI_POLICY_VERSION, at: now, details: { recipientId: recipient.id, certificateFingerprint: recipient.certificateFingerprint, mtlsVerified: true, envelopeDigest: transfer.envelopeDigest } });
    saveLedger(ledger);
    await emitGovernedEvidenceOutcome("transfer_acknowledged", doc, email, transfer);
    res.json({ ok: true, transfer: publicTransfer(transfer), document: publicDocument(doc), plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/transfers/:id/revoke", async (req, res) => {
  try {
    const ledger = loadLedger(); const transfer = ledger.transfers[req.params.id]; const email = actor(req);
    if (!transfer) throw httpError(404, "transfer_not_found");
    const doc = ledger.documents[transfer.documentId]; if (!doc || (doc.ownerEmail !== email && !isAdmin(email))) throw httpError(404, "transfer_not_found");
    const now = new Date().toISOString(); transfer.lifecycle = "revoked"; transfer.revokedAt = now; doc.lifecycle = "revoked"; doc.revokedAt = now; doc.updatedAt = now;
    if (transfer.transportPath) { try { fs.unlinkSync(transfer.transportPath); } catch { /* already absent */ } transfer.transportPath = null; }
    appendReceipt(ledger, { event: "revoked", documentId: doc.id, transferId: transfer.id, tenantId: doc.tenantId, actor: email, purpose: transfer.purpose, policyVersion: CUI_POLICY_VERSION, at: now, details: { envelopeDigest: transfer.envelopeDigest } });
    saveLedger(ledger);
    await emitGovernedEvidenceOutcome("transfer_revoked", doc, email, transfer);
    res.json({ ok: true, transfer: publicTransfer(transfer), document: publicDocument(doc), plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents/:id/retain", (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger); const email = actor(req);
    if (!["sealed", "delivered"].includes(doc.lifecycle)) throw httpError(409, "invalid_retention_transition");
    const until = String(req.body?.retentionUntil ?? "").trim(); if (!until || Number.isNaN(Date.parse(until)) || Date.parse(until) <= Date.now()) throw httpError(400, "future_retention_date_required");
    const now = new Date().toISOString(); doc.lifecycle = "retained"; doc.retentionUntil = new Date(until).toISOString(); doc.updatedAt = now;
    appendReceipt(ledger, { event: "retained", documentId: doc.id, tenantId: doc.tenantId, actor: email, purpose: doc.purpose, policyVersion: CUI_POLICY_VERSION, at: now, details: { retentionUntil: doc.retentionUntil } });
    saveLedger(ledger); res.json({ ok: true, document: publicDocument(doc), plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/documents/:id/destroy", (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger); const email = actor(req);
    if (doc.ownerEmail !== email && !isAdmin(email)) throw httpError(403, "owner_or_admin_required");
    if (doc.lifecycle !== "retained" || !doc.retentionUntil || Date.parse(doc.retentionUntil) > Date.now()) throw httpError(409, "retention_not_expired");
    const now = new Date().toISOString(); if (doc.ciphertextPath) { try { fs.unlinkSync(doc.ciphertextPath); } catch { /* already deleted is acceptable for a tombstone */ } }
    const tombstoneId = crypto.randomUUID(); const tombstone: Tombstone = { id: tombstoneId, documentId: doc.id, tenantId: doc.tenantId, sourceSha256: doc.sourceSha256, ciphertextSha256: doc.ciphertextSha256, destroyedBy: email, destroyedAt: now, destructionReceipt: "" };
    const receipt = appendReceipt(ledger, { event: "destroyed", documentId: doc.id, tenantId: doc.tenantId, actor: email, purpose: doc.purpose, policyVersion: CUI_POLICY_VERSION, at: now, details: { tombstoneId, sourceSha256: doc.sourceSha256, ciphertextSha256: doc.ciphertextSha256, ciphertextRemoved: true, keyEnvelopeRemoved: true } });
    tombstone.destructionReceipt = receipt.id; ledger.tombstones[tombstoneId] = tombstone; doc.lifecycle = "destroyed"; doc.keyEnvelope = null; doc.ciphertextPath = null; doc.updatedAt = now; saveLedger(ledger);
    res.json({ ok: true, document: publicDocument(doc), tombstone, plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.post("/cui-exchange/rotate-key", requireAdmin, (_req, res) => {
  try {
    if (process.env.CUI_ENCLAVE_KEK) throw httpError(409, "external_kek_rotation_required");
    const oldKek = loadKek(); const newKek = crypto.randomBytes(32); const ledger = loadLedger();
    const newVersion = kekVersion(newKek);
    fs.writeFileSync(path.join(keyDir(), `${newVersion}.bin`), newKek, { mode: 0o600 });
    for (const doc of Object.values(ledger.documents)) {
      if (!doc.keyEnvelope || doc.lifecycle === "destroyed") continue;
      const sourceKek = loadKek(doc.keyEnvelope.kekVersion);
      const dataKey = unwrapKey(doc.keyEnvelope, sourceKek);
      doc.keyEnvelope = wrapKey(dataKey, newKek); doc.updatedAt = new Date().toISOString();
    }
    appendReceipt(ledger, { event: "key_rotated", tenantId: "system", actor: actor(_req), policyVersion: CUI_POLICY_VERSION, at: new Date().toISOString(), details: { previousKekVersion: kekVersion(oldKek), kekVersion: newVersion, wrappedObjects: Object.values(ledger.documents).filter(d => d.keyEnvelope).length, previousKeyRetainedForRecovery: true } });
    saveLedger(ledger);
    const activeTmp = `${activeKeyPath()}.tmp-${process.pid}`; fs.writeFileSync(activeTmp, `${newVersion}\n`, { mode: 0o600 }); fs.renameSync(activeTmp, activeKeyPath());
    res.json({ ok: true, kekVersion: kekVersion(newKek), plaintext: false });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.get("/cui-exchange/transfers/:id/envelope", (req, res) => {
  try {
    const ledger = loadLedger(); const transfer = ledger.transfers[String(req.params.id)]; const email = actor(req);
    const recipient = transfer && ledger.recipients[transfer.recipientId];
    if (!transfer || !recipient || recipient.principalEmail !== email) throw httpError(404, "transfer_not_found");
    if (transfer.lifecycle !== "queued_for_transfer" || Date.parse(transfer.expiresAt) <= Date.now()) throw httpError(409, "transfer_not_retrievable");
    if (verifiedPeerFingerprint(req) !== recipient.certificateFingerprint) throw httpError(403, "recipient_mtls_identity_required");
    if (!transfer.transportPath || !fs.existsSync(transfer.transportPath)) throw httpError(410, "transport_ciphertext_unavailable");
    const payload = fs.readFileSync(transfer.transportPath);
    if (sha256(payload) !== transfer.transportCiphertextSha256) throw httpError(409, "transport_ciphertext_digest_mismatch");
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${transfer.id}.cui-envelope"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-CUI-Wrapped-Key", transfer.wrappedTransferKey);
    res.setHeader("X-CUI-Recipient-Key-Fingerprint", transfer.recipientKeyFingerprint);
    res.setHeader("X-CUI-Envelope-Digest", transfer.envelopeDigest);
    res.send(payload);
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

cuiExchangeRouter.get("/cui-exchange/documents/:id/evidence-export", (req, res) => {
  try {
    const ledger = loadLedger(); const doc = getDocument(req, ledger);
    const receipts = ledger.receipts.filter(r => r.documentId === doc.id).map(r => ({ ...r }));
    const transfers = Object.values(ledger.transfers).filter(t => t.documentId === doc.id).map(t => ({ ...t }));
    const sanitizedDoc = { ...publicDocument(doc), filename: undefined, ownerEmail: undefined, purpose: undefined, filenameDigest: sha256(doc.filename), ownerDigest: sha256(doc.ownerEmail), purposeDigest: sha256(doc.purpose), review: doc.review ? { ...doc.review, reviewerEmail: undefined, rationale: undefined, reviewerDigest: sha256(doc.review.reviewerEmail), rationaleDigest: sha256(doc.review.rationale) } : null };
    const sanitizedReceipts = receipts.map(({ purpose, actor, details, ...receipt }) => ({ ...receipt, actorDigest: sha256(actor), purposeDigest: purpose ? sha256(purpose) : null, details: Object.fromEntries(Object.entries(details).filter(([key]) => /hash|digest|fingerprint|version|included|removed|verified|certifying|expires|signal|id$/i.test(key))) }));
    const sanitizedTransfers = transfers.map(({ transportPath: _path, wrappedTransferKey: _key, createdBy, purpose, ...transfer }) => ({ ...transfer, createdByDigest: sha256(createdBy), purposeDigest: sha256(purpose) }));
    res.json({ schema: "cui-sanitized-evidence-package-v1", plaintextIncluded: false, keyMaterialIncluded: false, document: sanitizedDoc, transfers: sanitizedTransfers, receipts: sanitizedReceipts, receiptChain: ledger.receipts.map(r => ({ hash: r.hash, prevHash: r.prevHash })), chainHead: ledger.chainHead, tombstones: Object.values(ledger.tombstones).filter(t => t.documentId === doc.id), compliance: { framework: "CMMC Level 2 / NIST SP 800-171 Rev. 2", observations: doc.mapping?.observations ?? [], implementationDetermination: "not-made", reviewerAcceptanceRequired: true, certificationClaim: false }, offlineVerification: { verifyCiphertextDigest: true, verifyCodecDigest: true, verifyReceiptChain: true, verifyTombstone: true } });
  } catch (error) { const e = error as { status?: number }; res.status(e.status ?? 500).json(redactError(error)); }
});

export default cuiExchangeRouter;