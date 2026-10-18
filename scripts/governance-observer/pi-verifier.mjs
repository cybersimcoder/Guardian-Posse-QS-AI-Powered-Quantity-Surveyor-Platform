// Offline production-format verifier. No network, enrollment, or state writes.
import { createHash, createPublicKey, verify } from "node:crypto";

const HEX = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9._:-]{1,136}$/;
const OWNER = /^clerk:[A-Za-z0-9_-]{1,128}$/;
const fields = ["algorithm", "epochSeq", "formatVersion", "issuedAt", "keyId",
  "nodeId", "payload", "prevReceiptHash", "signature"];
export const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
function requireValue(condition, code) { if (!condition) throw new Error(code); }
function object(value) { return value !== null && typeof value === "object" && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype; }
function exact(value, names, code) {
  requireValue(object(value) && Object.keys(value).sort().join("|") === [...names].sort().join("|"), code);
}
function timestamp(value) {
  requireValue(typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value)), "INVALID_TIME");
  return Date.parse(value);
}
function policyTime(value) {
  const time = timestamp(value);
  requireValue(new Date(time).toISOString() === value, "INVALID_POLICY_TIME");
  return time;
}
function boundedJson(value) {
  const stack = [[value, 0]];
  let count = 0;
  while (stack.length) {
    const [item, depth] = stack.pop();
    requireValue(++count <= 100_000 && depth <= 32, "JSON_COMPLEXITY_LIMIT");
    if (item === null || typeof item === "boolean" || typeof item === "string") continue;
    if (typeof item === "number") { requireValue(Number.isFinite(item), "NON_FINITE_NUMBER"); continue; }
    requireValue(Array.isArray(item) || object(item), "INVALID_JSON_VALUE");
    for (const child of Object.values(item)) stack.push([child, depth + 1]);
  }
}
export function piCanonical(value) {
  if (Array.isArray(value)) return `[${value.map(piCanonical).join(",")}]`;
  if (object(value)) return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${piCanonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
export function piSigningPayload(receipt) {
  return piCanonical(Object.fromEntries(fields.filter(k => k !== "signature").map(k => [k, receipt[k]])));
}
export const piReceiptHash = preimage => sha256(Buffer.concat([
  Buffer.from("GP-PI-RECEIPT-v1\0", "utf8"), Buffer.from(preimage, "utf8"),
]));

export function loadPiTrust(bytes, expectedDigest, expectedOwner, now) {
  requireValue(Buffer.isBuffer(bytes) && bytes.length <= 65_536 && HEX.test(expectedDigest), "INVALID_TRUST_INPUT");
  requireValue(sha256(bytes) === expectedDigest, "TRUST_DIGEST_MISMATCH");
  const trust = JSON.parse(bytes.toString("utf8"));
  boundedJson(trust);
  exact(trust, ["schema", "ownerId", "sourceNodeId", "policyVersion", "approvedAt",
    "expiresAt", "maxAgeSeconds", "maxFutureSkewSeconds", "checkpoint", "keys"], "INVALID_TRUST");
  requireValue(trust.schema === "gp-observer-pi-trust-v1" && OWNER.test(expectedOwner) &&
    trust.ownerId === expectedOwner && typeof trust.sourceNodeId === "string" && ID.test(trust.sourceNodeId) &&
    typeof trust.policyVersion === "string" && ID.test(trust.policyVersion), "TRUST_BINDING_MISMATCH");
  const approved = policyTime(trust.approvedAt), expires = policyTime(trust.expiresAt);
  requireValue(Number.isFinite(now) && approved <= now && expires > now &&
    expires > approved && expires - approved <= 30 * 86400_000, "TRUST_OUT_OF_DATE");
  requireValue(Number.isInteger(trust.maxAgeSeconds) && trust.maxAgeSeconds >= 1 && trust.maxAgeSeconds <= 86400 &&
    Number.isInteger(trust.maxFutureSkewSeconds) && trust.maxFutureSkewSeconds >= 0 && trust.maxFutureSkewSeconds <= 300,
  "INVALID_FRESHNESS_POLICY");
  exact(trust.checkpoint, ["epochSequence", "receiptHash"], "INVALID_CHECKPOINT");
  const head = trust.checkpoint;
  requireValue((head.epochSequence === null && head.receiptHash === "GENESIS") ||
    (Number.isSafeInteger(head.epochSequence) && head.epochSequence > 0 &&
      typeof head.receiptHash === "string" && HEX.test(head.receiptHash)), "INVALID_CHECKPOINT");
  requireValue(Array.isArray(trust.keys) && trust.keys.length >= 1 && trust.keys.length <= 32, "INVALID_KEYS");
  const keys = new Map(), fingerprints = new Set();
  for (const key of trust.keys) {
    exact(key, ["keyId", "publicKeyPem", "spkiSha256", "validFrom", "validUntil", "revokedAt"], "INVALID_KEY");
    requireValue(typeof key.keyId === "string" && /^[A-Za-z0-9._:-]{4,136}$/.test(key.keyId) &&
      !keys.has(key.keyId) && typeof key.publicKeyPem === "string" && key.publicKeyPem.length < 4096 &&
      /^-----BEGIN PUBLIC KEY-----\r?\n/.test(key.publicKeyPem) &&
      typeof key.spkiSha256 === "string" && HEX.test(key.spkiSha256) && !fingerprints.has(key.spkiSha256), "INVALID_KEY");
    const publicKey = createPublicKey(key.publicKeyPem);
    requireValue(publicKey.asymmetricKeyType === "ed25519" &&
      sha256(publicKey.export({ type: "spki", format: "der" })) === key.spkiSha256, "KEY_PIN_MISMATCH");
    const from = policyTime(key.validFrom), until = policyTime(key.validUntil);
    requireValue(from < until && (key.revokedAt === null || policyTime(key.revokedAt) <= now), "INVALID_KEY_WINDOW");
    keys.set(key.keyId, { publicKey, from, until, revoked: key.revokedAt !== null });
    fingerprints.add(key.spkiSha256);
  }
  return { trust, keys, digest: expectedDigest };
}

function verifyProof(proof, context, now) {
  requireValue(object(proof) && object(proof.receipt), "INVALID_PROOF");
  const r = proof.receipt;
  exact(r, fields, "INVALID_RECEIPT_FIELDS");
  requireValue(r.formatVersion === 1 && r.algorithm === "Ed25519", "UNSUPPORTED_RECEIPT");
  requireValue(r.nodeId === context.trust.sourceNodeId && typeof r.keyId === "string" &&
    context.keys.has(r.keyId), "RECEIPT_BINDING_MISMATCH");
  requireValue(Number.isSafeInteger(r.epochSeq) && r.epochSeq > 0 && object(r.payload) &&
    typeof r.prevReceiptHash === "string" &&
    (r.prevReceiptHash === "GENESIS" || /^[a-f0-9]{64}$/i.test(r.prevReceiptHash)), "INVALID_RECEIPT");
  const issued = timestamp(r.issuedAt), key = context.keys.get(r.keyId);
  requireValue(!key.revoked, "KEY_REVOKED");
  requireValue(issued >= key.from && issued < key.until, "KEY_OUTSIDE_ISSUANCE_WINDOW");
  requireValue(issued <= now + context.trust.maxFutureSkewSeconds * 1000, "FUTURE_RECEIPT");
  requireValue(typeof r.signature === "string" && /^[A-Za-z0-9+/]{86}==$/.test(r.signature), "INVALID_SIGNATURE_ENCODING");
  const signature = Buffer.from(r.signature, "base64");
  requireValue(signature.length === 64 && signature.toString("base64") === r.signature, "INVALID_SIGNATURE_ENCODING");
  const canonical = piSigningPayload(r);
  requireValue(typeof proof.canonicalPayload === "string" && proof.canonicalPayload === canonical, "PREIMAGE_MISMATCH");
  const hash = piReceiptHash(canonical);
  requireValue(proof.receiptHash === hash, "RECEIPT_HASH_MISMATCH");
  requireValue(verify(null, Buffer.from(canonical, "utf8"), key.publicKey, signature), "INVALID_SIGNATURE");
  return { sequence: r.epochSeq, hash, issued };
}

export function verifyPiBatch(batch, context, now) {
  boundedJson(batch);
  exact(batch, ["schema", "ownerId", "sourceNodeId", "receipts"], "INVALID_BATCH");
  requireValue(batch.schema === "gp-observer-pi-verification-batch-v1" &&
    batch.ownerId === context.trust.ownerId && batch.sourceNodeId === context.trust.sourceNodeId, "BATCH_BINDING_MISMATCH");
  requireValue(Array.isArray(batch.receipts) && batch.receipts.length <= 100, "BATCH_LIMIT");
  // A context cannot be held open indefinitely after a once-successful trust load.
  requireValue(Number.isFinite(now) && now >= policyTime(context.trust.approvedAt) &&
    now < policyTime(context.trust.expiresAt), "TRUST_OUT_OF_DATE");
  let head = { ...context.trust.checkpoint }, latestIssued = null, failed = false;
  const results = batch.receipts.map((proof, index) => {
    try {
      const v = verifyProof(proof, context, now);
      const replay = v.sequence === head.epochSequence && v.hash === head.receiptHash;
      requireValue(replay || (proof.receipt.prevReceiptHash === head.receiptHash &&
        (head.epochSequence === null || v.sequence === head.epochSequence + 1)), "CHAIN_CONFLICT");
      head = { epochSequence: v.sequence, receiptHash: v.hash };
      latestIssued = v.issued;
      return { index, status: replay ? "VERIFIED_HEAD_REPLAY" : "VERIFIED", receiptHash: v.hash, epochSequence: v.sequence };
    } catch (error) {
      failed = true;
      // Only fixed internal reason codes; never echo input or crypto exception text.
      const allowed = /^(INVALID_PROOF|INVALID_RECEIPT_FIELDS|UNSUPPORTED_RECEIPT|RECEIPT_BINDING_MISMATCH|INVALID_RECEIPT|INVALID_TIME|KEY_REVOKED|KEY_OUTSIDE_ISSUANCE_WINDOW|FUTURE_RECEIPT|INVALID_SIGNATURE_ENCODING|PREIMAGE_MISMATCH|RECEIPT_HASH_MISMATCH|INVALID_SIGNATURE|CHAIN_CONFLICT)$/;
      return { index, status: "REJECTED", reason: allowed.test(error.message) ? error.message : "VERIFICATION_ERROR" };
    }
  });
  const verdict = failed ? "REJECTED" : results.length ? "CRYPTO_AND_CHAIN_VERIFIED" : "NO_EVIDENCE";
  const freshness = failed || latestIssued === null ? "UNKNOWN" :
    now - latestIssued > context.trust.maxAgeSeconds * 1000 ? "STALE" : "FRESH";
  return {
    schema: "gp-observer-pi-verification-report-v1", verdict, freshness,
    operationalStatus: "NOT_QUALIFIED", evaluatedAt: new Date(now).toISOString(),
    trustDigest: context.digest, policyVersion: context.trust.policyVersion,
    ownerBinding: "OPERATOR_PINNED_NOT_SIGNED_BY_RECEIPT_V1",
    nextCheckpoint: !failed && results.length ? head : null, results,
    limitations: [
      "Local production-format cryptographic checks only; no live collection or effects.",
      "Receipt v1 does not sign owner identity; ownership depends on independently approved trust.",
      "Returned proof keys and source verification labels are not trusted.",
      "No receiver acceptance, live key-state, complete-history, hardware or compliance proof.",
      "The unsigned report proposes a checkpoint; it is not authenticated persisted state.",
      "Payloads, signing preimages, PEMs and signature bytes are excluded from this report.",
    ],
  };
}
