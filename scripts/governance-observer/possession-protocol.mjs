import { createHash, createPublicKey, verify } from "node:crypto";

export const POSSESSION_DOMAIN = "GP-OBSERVER-KEY-POSSESSION-V1\n";
const HEX = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const NODE = /^[A-Za-z0-9._:-]{2,128}$/;
const HOST = /^[A-Za-z0-9._:-]{2,80}$/;
const FIELDS = [
  "schema", "purpose", "id", "bindingRequestId", "bindingScopeDigest",
  "sourceNodeId", "expectedSpkiSha256", "localHostRef", "custodyPolicySha256",
  "nonce", "issuedAt", "expiresAt",
];
const PROOF_FIELDS = ["challengeId", "expectedChallengeSha256", "publicKeySpkiDerBase64", "signatureBase64url"];
function exact(value, fields) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
    Object.keys(value).length !== fields.length ||
    fields.some(k => typeof value[k] !== "string") ||
    Object.keys(value).some(k => !fields.includes(k))) throw Error("invalid_possession_metadata");
}
function time(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) throw Error("invalid_possession_time");
  const t = new Date(value);
  if (!Number.isFinite(t.getTime()) || t.toISOString() !== value) throw Error("invalid_possession_time");
  return t.getTime();
}
export function validatePossessionChallenge(value) {
  exact(value, FIELDS);
  if (value.schema !== "gp-observer-possession-challenge-v1" ||
    value.purpose !== "local-key-possession-only" ||
    !UUID.test(value.id) || !UUID.test(value.bindingRequestId) ||
    !HEX.test(value.bindingScopeDigest) || !HEX.test(value.expectedSpkiSha256) ||
    !HEX.test(value.custodyPolicySha256) || !NODE.test(value.sourceNodeId) ||
    !HOST.test(value.localHostRef) || !/^[A-Za-z0-9_-]{43}$/.test(value.nonce) ||
    Buffer.from(value.nonce, "base64url").toString("base64url") !== value.nonce) {
    throw Error("invalid_possession_challenge");
  }
  const duration = time(value.expiresAt) - time(value.issuedAt);
  if (duration <= 0 || duration > 900_000) throw Error("invalid_possession_window");
  return Object.freeze(Object.fromEntries(FIELDS.map(k => [k, value[k]])));
}
export function possessionPreimage(value) {
  const c = validatePossessionChallenge(value);
  const canonical = `{${Object.keys(c).sort().map(k => `${JSON.stringify(k)}:${JSON.stringify(c[k])}`).join(",")}}`;
  return Buffer.from(POSSESSION_DOMAIN + canonical, "utf8");
}
export function possessionChallengeHash(value) {
  return createHash("sha256").update(possessionPreimage(value)).digest("hex");
}
export function validatePossessionProof(value) {
  exact(value, PROOF_FIELDS);
  if (!UUID.test(value.challengeId) || !HEX.test(value.expectedChallengeSha256) ||
    !/^[A-Za-z0-9+/]{59}=$/.test(value.publicKeySpkiDerBase64) ||
    !/^[A-Za-z0-9_-]{86}$/.test(value.signatureBase64url)) throw Error("invalid_possession_proof");
  const der = Buffer.from(value.publicKeySpkiDerBase64, "base64");
  const sig = Buffer.from(value.signatureBase64url, "base64url");
  if (der.length !== 44 || der.toString("base64") !== value.publicKeySpkiDerBase64 ||
    sig.length !== 64 || sig.toString("base64url") !== value.signatureBase64url) throw Error("invalid_possession_proof");
  return value;
}
/** Cryptographic key possession only. No clock, host, authority or receipt verdict. */
export function verifyPossessionProof(challenge, value) {
  const c = validatePossessionChallenge(challenge);
  const proof = validatePossessionProof(value);
  if (proof.challengeId !== c.id || proof.expectedChallengeSha256 !== possessionChallengeHash(c)) return false;
  try {
    const der = Buffer.from(proof.publicKeySpkiDerBase64, "base64");
    const key = createPublicKey({ key: der, type: "spki", format: "der" });
    if (key.asymmetricKeyType !== "ed25519" ||
      !key.export({ type: "spki", format: "der" }).equals(der) ||
      createHash("sha256").update(der).digest("hex") !== c.expectedSpkiSha256) return false;
    return verify(null, possessionPreimage(c), key, Buffer.from(proof.signatureBase64url, "base64url"));
  } catch { return false; }
}
export function assertLocalPossessionContext(challenge, pin, scopeDigest, now = Date.now()) {
  const c = validatePossessionChallenge(challenge);
  if (!HEX.test(pin) || !HEX.test(scopeDigest) ||
    c.expectedSpkiSha256 !== pin || c.bindingScopeDigest !== scopeDigest) throw Error("local_possession_context_mismatch");
  if (!Number.isSafeInteger(now) || now < time(c.issuedAt) || now >= time(c.expiresAt)) {
    throw Error("possession_challenge_not_current");
  }
  return c;
}
