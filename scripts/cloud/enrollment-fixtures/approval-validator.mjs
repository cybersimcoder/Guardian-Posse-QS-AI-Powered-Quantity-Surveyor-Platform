// Fixture protocol only: not imported by the API or a privileged installer.
import { verify, createHash } from "node:crypto";

export const DOMAIN = "GP_ENROLLMENT_FIXTURE_V1\n";
export const PURPOSES = ["fixture-first-admin-enrollment", "fixture-first-admin-finalization"];
export const BINDINGS = [
  "projectId", "projectNumber", "zone", "instanceId", "installationId",
  "manifestSha256", "helperSha256", "bindingReceiptSha256", "databaseClusterId",
  "databaseName", "databaseOid", "schemaSha256", "generation", "mode", "subject",
  "role", "challengeSha256", "challengeId", "approvalId", "checkpoint",
  "preparationReceiptSha256", "preparationApprovalId",
];
const FIELDS = [...BINDINGS, "version", "purpose", "syntheticOnly", "keyId",
  "issuedAt", "notBefore", "expiresAt"].sort();

function require(condition, code) {
  if (!condition) throw new Error(code);
}

export function canonical(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    require(Number.isSafeInteger(value) && !Object.is(value, -0), "NON_CANONICAL_NUMBER");
    return String(value);
  }
  require(value && typeof value === "object" && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype, "NON_CANONICAL_OBJECT");
  return "{" + Object.keys(value).sort().map(key =>
    JSON.stringify(key) + ":" + canonical(value[key])).join(",") + "}";
}

export const hash = text => createHash("sha256").update(text).digest("hex");
export const preimage = payload => Buffer.from(DOMAIN + canonical(payload), "utf8");

export function validateFixtureApproval(wire, context, registry) {
  require(Buffer.isBuffer(wire) && wire.length > 0 && wire.length <= 16384, "INVALID_WIRE_SIZE");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(wire);
  const envelope = JSON.parse(text);
  // Requiring the wire itself to be canonical rejects duplicate keys, alternate
  // numeric spellings, escaped aliases and ignored whitespace before signature use.
  require(canonical(envelope) === text, "NON_CANONICAL_WIRE");
  require(Object.keys(envelope).sort().join() === "algorithm,payload,signature", "UNKNOWN_ENVELOPE_FIELD");
  require(envelope.algorithm === "Ed25519", "WRONG_ALGORITHM");
  const payload = envelope.payload;
  require(payload && Object.keys(payload).sort().join() === FIELDS.join(), "UNKNOWN_OR_MISSING_PAYLOAD_FIELD");
  require(payload.version === 1 && payload.syntheticOnly === true &&
    payload.projectId === "fixture-project" && payload.databaseName === "fixture_enrollment" &&
    payload.mode === "local" && payload.role === "superAdmin", "NOT_FIXTURE_SCOPE");
  require(PURPOSES.includes(payload.purpose) && payload.purpose === context.purpose, "WRONG_PURPOSE");
  require(typeof payload.subject === "string" &&
    /^[a-z0-9._+-]+@[a-z0-9.-]+\.test$/.test(payload.subject), "NOT_SYNTHETIC_SUBJECT");
  for (const key of ["databaseOid", "generation", "issuedAt", "notBefore", "expiresAt"]) {
    require(Number.isSafeInteger(payload[key]) && payload[key] >= 0, "INVALID_INTEGER");
  }
  for (const key of BINDINGS.filter(key => !["databaseOid", "generation",
    "preparationReceiptSha256", "preparationApprovalId"].includes(key))) {
    require(typeof payload[key] === "string" && payload[key].length > 0 &&
      payload[key].length <= 256, "INVALID_BINDING");
  }
  for (const key of ["manifestSha256", "helperSha256", "bindingReceiptSha256", "schemaSha256", "challengeSha256"]) {
    require(/^[a-f0-9]{64}$/.test(payload[key]), "INVALID_DIGEST");
  }
  if (payload.purpose === PURPOSES[0]) {
    require(payload.preparationReceiptSha256 === null && payload.preparationApprovalId === null,
      "UNEXPECTED_FINALIZATION_BINDING");
  } else {
    require(typeof payload.preparationApprovalId === "string" && payload.preparationApprovalId.length > 0 &&
      /^[a-f0-9]{64}$/.test(payload.preparationReceiptSha256), "MISSING_PREPARATION_BINDING");
  }
  require(context.clockTrusted === true && Number.isSafeInteger(context.now), "UNTRUSTED_TIME");
  require(payload.issuedAt <= payload.notBefore && payload.notBefore <= context.now &&
    payload.issuedAt <= context.now && context.now < payload.expiresAt &&
    payload.expiresAt - payload.issuedAt <= 600, "EXPIRED_OR_INVALID_TIME");
  for (const key of BINDINGS) {
    require(Object.hasOwn(context.expected, key) && context.expected[key] === payload[key], "TARGET_BINDING_MISMATCH");
  }
  const key = registry.get(payload.keyId);
  require(key?.fixtureOnly === true && key.status === "active" &&
    key.projectId === payload.projectId && key.purposes.includes(payload.purpose), "UNTRUSTED_OR_REVOKED_ISSUER");
  require(typeof envelope.signature === "string" && /^[A-Za-z0-9_-]{86}$/.test(envelope.signature),
    "INVALID_SIGNATURE_ENCODING");
  const signature = Buffer.from(envelope.signature, "base64url");
  require(signature.length === 64 && signature.toString("base64url") === envelope.signature &&
    verify(null, preimage(payload), key.publicKey, signature), "INVALID_SIGNATURE");
  return Object.freeze({
    status: "FIXTURE_SIGNATURE_AND_SCOPE_MATCH",
    wireSha256: hash(wire), payloadSha256: hash(preimage(payload)),
    productionAuthority: false, accountCreated: false, applicationStarted: false,
  });
}
