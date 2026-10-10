/**
 * Native Hub bridge wire contract. Keys come from independently approved
 * authority/enrollment records; a publisher key is NOT an execution authority.
 * No keys are generated here. Signatures cover sorted-key canonical JSON.
 */
import { createHash, createPublicKey, sign, verify } from "node:crypto";

export const GENESIS = "0".repeat(64);
export const ACTION = "nc2.roundtrip";
export const HASH = /^[a-f0-9]{64}$/;
export const ID = /^[A-Za-z0-9_-]{1,80}$/;
export function canonical(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
}
export function sha256(data) { return createHash("sha256").update(data).digest("hex"); }
export function keyId(key) {
  const pub = key?.type === "public" ? key : createPublicKey(key);
  if (pub.asymmetricKeyType !== "ed25519") throw new Error("ed25519_key_required");
  return sha256(pub.export({ type: "spki", format: "der" }));
}
export function signedEnvelope(body, privateKey) {
  const preimage = canonical(body);
  return { body, hash: sha256(preimage), signature: sign(null, Buffer.from(preimage), privateKey).toString("base64") };
}
export function verifyEnvelope(envelope, publicKey) {
  if (!envelope || Object.keys(envelope).sort().join(",") !== "body,hash,signature" ||
      !HASH.test(envelope.hash) || typeof envelope.signature !== "string" ||
      !/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature)) throw new Error("invalid_envelope");
  const preimage = canonical(envelope.body);
  if (sha256(preimage) !== envelope.hash ||
      !verify(null, Buffer.from(preimage), publicKey, Buffer.from(envelope.signature, "base64")))
    throw new Error("signature_or_hash_invalid");
  return envelope.body;
}
const TICKET_FIELDS = [
  "schema", "jobId", "ownerId", "workspaceId", "projectId", "nodeId", "action",
  "policyDigest", "binarySha256", "inputSha256", "inputBytes", "issuedAt", "expiresAt",
];
export function validateTicket(envelope, config, publicKey, input, now = Date.now()) {
  const t = verifyEnvelope(envelope, publicKey);
  if (!t || Object.keys(t).sort().join(",") !== [...TICKET_FIELDS].sort().join(",") ||
      t.schema !== "gp.rtos.hub.approval.v1" || !ID.test(t.jobId) || t.action !== ACTION)
    throw new Error("ticket_contract_invalid");
  for (const name of ["ownerId", "workspaceId", "projectId", "nodeId", "policyDigest", "binarySha256"])
    if (t[name] !== config[name]) throw new Error("ticket_scope_mismatch");
  const issued = Date.parse(t.issuedAt), expires = Date.parse(t.expiresAt);
  if (!Number.isFinite(issued) || !Number.isFinite(expires) ||
      issued > now || expires <= now || expires <= issued || expires - issued > 30000)
    throw new Error("ticket_expired_or_invalid");
  if (!Buffer.isBuffer(input) || input.length < 1 || input.length > config.maxInputBytes ||
      t.inputBytes !== input.length || t.inputSha256 !== sha256(input))
    throw new Error("payload_binding_mismatch");
  return t;
}
export function validateWorkerResult(result, ticket) {
  const fields = ["schema", "inputSha256", "encodedSha256", "decodedSha256",
    "inputBytes", "encodedBytes", "roundtripValid", "readiness", "targetRtosReady"];
  if (!result || Object.keys(result).sort().join(",") !== fields.sort().join(",") ||
      result.schema !== "gp.rtos.nc2.result.v1" ||
      result.inputSha256 !== ticket.inputSha256 || result.decodedSha256 !== ticket.inputSha256 ||
      result.inputBytes !== ticket.inputBytes || !HASH.test(result.encodedSha256) ||
      !Number.isInteger(result.encodedBytes) || result.encodedBytes < 8 ||
      result.encodedBytes > 8 + ticket.inputBytes + Math.floor(ticket.inputBytes / 8) + 2 ||
      result.roundtripValid !== true || result.readiness !== "NOT_READY" ||
      result.targetRtosReady !== false) throw new Error("worker_result_invalid");
  return result;
}
/** Hub-side consumer: untrusted files are accepted only with pinned node trust. */
export function verifyReceiptPair(accepted, terminal, config, publicKey) {
  if (keyId(publicKey) !== config.nodeKeyId) throw new Error("node_key_pin_mismatch");
  const a = verifyEnvelope(accepted, publicKey), t = verifyEnvelope(terminal, publicKey);
  const baseFields = ["schema", "ownerId", "workspaceId", "projectId", "nodeId",
    "policyDigest", "binarySha256", "configHash", "jobId", "action", "ticketHash",
    "inputSha256", "inputBytes", "productionReady", "targetRtosReady", "certification",
    "evidenceScope", "phase", "sequence", "previousHash", "timestamp"];
  if (Object.keys(a).sort().join(",") !== [...baseFields].sort().join(",") ||
      Object.keys(t).sort().join(",") !== [...baseFields, "reason", "result",
        "processTerminationVerified"].sort().join(","))
    throw new Error("receipt_fields_invalid");
  for (const r of [a, t]) {
    if (r.schema !== "gp.rtos.hub.receipt.v1" || r.action !== ACTION ||
        r.productionReady !== false || r.targetRtosReady !== false ||
        r.certification !== false) throw new Error("receipt_contract_invalid");
    for (const k of ["ownerId", "workspaceId", "projectId", "nodeId", "policyDigest", "binarySha256"])
      if (r[k] !== config[k]) throw new Error("receipt_scope_mismatch");
    if (!HASH.test(r.configHash) || !HASH.test(r.ticketHash) || !HASH.test(r.inputSha256) ||
        !ID.test(r.jobId) || !Number.isInteger(r.inputBytes) || r.inputBytes < 1 ||
        r.inputBytes > config.maxInputBytes || !Number.isFinite(Date.parse(r.timestamp)) ||
        (config.configHash && r.configHash !== config.configHash))
      throw new Error("receipt_binding_invalid");
  }
  if (a.phase !== "accepted" || a.sequence !== 0 || a.previousHash !== GENESIS ||
      !["completed", "failed", "interrupted"].includes(t.phase) ||
      t.sequence !== 1 || t.previousHash !== accepted.hash ||
      t.jobId !== a.jobId || t.ticketHash !== a.ticketHash ||
      t.inputSha256 !== a.inputSha256 || t.inputBytes !== a.inputBytes)
    throw new Error("receipt_chain_invalid");
  if (t.configHash !== a.configHash || typeof t.processTerminationVerified !== "boolean")
    throw new Error("receipt_config_mismatch");
  if (t.phase === "completed") {
    if (t.reason !== null || t.processTerminationVerified !== true) throw new Error("receipt_outcome_invalid");
    validateWorkerResult(t.result, a);
  } else if (t.result !== null || typeof t.reason !== "string" ||
      !/^[a-z_]{1,80}$/.test(t.reason) ||
      (t.phase === "interrupted" && t.processTerminationVerified !== false))
    throw new Error("receipt_outcome_invalid");
  return { accepted: a, terminal: t };
}
