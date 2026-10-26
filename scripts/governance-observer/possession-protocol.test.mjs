import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  assertLocalPossessionContext, possessionPreimage, possessionChallengeHash,
  validatePossessionChallenge, validatePossessionProof, verifyPossessionProof,
} from "./possession-protocol.mjs";
import { signLocalPossession } from "./possession-local.mjs";

const pair = generateKeyPairSync("ed25519");
const der = pair.publicKey.export({ type: "spki", format: "der" });
const pin = createHash("sha256").update(der).digest("hex");
const scopeDigest = "a".repeat(64);
function challenge() {
  const now = Date.now();
  return { schema: "gp-observer-possession-challenge-v1", purpose: "local-key-possession-only",
    id: randomUUID(), bindingRequestId: randomUUID(), bindingScopeDigest: scopeDigest,
    sourceNodeId: "fixture-pi1", expectedSpkiSha256: pin, localHostRef: "fixture-mac",
    custodyPolicySha256: "b".repeat(64), nonce: randomBytes(32).toString("base64url"),
    issuedAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 899_000).toISOString() };
}
function proof(c, key = pair.privateKey) {
  return { challengeId: c.id, expectedChallengeSha256: possessionChallengeHash(c),
    publicKeySpkiDerBase64: der.toString("base64"),
    signatureBase64url: sign(null, possessionPreimage(c), key).toString("base64url") };
}
test("SYNTHETIC Ed25519 proof binds sorted exact challenge with distinct signing domain", () => {
  const c = challenge(), p = proof(c);
  assert.equal(verifyPossessionProof(c, p), true);
  const reordered = Object.fromEntries(Object.entries(c).reverse());
  assert.equal(possessionChallengeHash(c), possessionChallengeHash(reordered));
  assert.ok(possessionPreimage(c).toString().startsWith("GP-OBSERVER-KEY-POSSESSION-V1\n{"));
  const unsigned = Buffer.from(JSON.stringify(c));
  assert.equal(verifyPossessionProof(c, { ...p, signatureBase64url: sign(null, unsigned, pair.privateKey).toString("base64url") }), false);
});
for (const [field, value] of Object.entries({
  id: randomUUID(), bindingRequestId: randomUUID(), bindingScopeDigest: "c".repeat(64),
  sourceNodeId: "other-pi", expectedSpkiSha256: "d".repeat(64), localHostRef: "other-mac",
  custodyPolicySha256: "e".repeat(64), nonce: randomBytes(32).toString("base64url"),
})) test(`SYNTHETIC substitution of ${field} invalidates a real signature`, () => {
  const c = challenge();
  assert.equal(verifyPossessionProof({ ...c, [field]: value }, proof(c)), false);
});
for (const patch of [
  { schema: "telemetry" }, { purpose: "activate" }, { rawReceipt: "forbidden" },
  { nonce: "x" }, { id: "../bad" }, { expectedSpkiSha256: pin.toUpperCase() },
  { localHostRef: "/private/receipts" }, { expiresAt: "nonsense" },
  { issuedAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-01-01T00:15:00.001Z" },
]) test(`rejects invalid challenge ${Object.keys(patch).join(",")}`, () => {
  assert.throws(() => validatePossessionChallenge({ ...challenge(), ...patch }));
});
test("rejects noncanonical public proof encodings and any extra/private fields", () => {
  const c = challenge(), p = proof(c);
  assert.throws(() => validatePossessionProof({ ...p, privateKey: "forbidden" }));
  assert.throws(() => validatePossessionProof({ ...p, signatureBase64url: p.signatureBase64url + "=" }));
  assert.throws(() => validatePossessionProof({ ...p, publicKeySpkiDerBase64: "A".repeat(60) }));
  assert.equal(verifyPossessionProof(c, { ...p, publicKeySpkiDerBase64: Buffer.alloc(44).toString("base64") }), false);
  assert.equal(verifyPossessionProof(c, proof(c, generateKeyPairSync("ed25519").privateKey)), false);
});
test("local checks require independent pin/digest and reject expired/future contexts", () => {
  const c = challenge();
  assert.equal(assertLocalPossessionContext(c, pin, scopeDigest).id, c.id);
  assert.throws(() => assertLocalPossessionContext(c, "f".repeat(64), scopeDigest));
  assert.throws(() => assertLocalPossessionContext(c, pin, "f".repeat(64)));
  assert.throws(() => assertLocalPossessionContext(c, pin, scopeDigest, Date.parse(c.expiresAt)));
  assert.throws(() => assertLocalPossessionContext(c, pin, scopeDigest, Date.parse(c.issuedAt) - 1));
});
test("SYNTHETIC signer never rotates keys; wrong target, consent, algorithm and pin fail", () => {
  const c = challenge(), pem = pair.privateKey.export({ type: "pkcs8", format: "pem" });
  const args = { challenge: c, privateKeyPem: pem, expectedPin: pin, approvedScopeDigest: scopeDigest,
    approveLocalKeyUse: true, platform: "linux", arch: "arm64" };
  assert.equal(verifyPossessionProof(c, signLocalPossession(args)), true);
  for (const patch of [{ platform: "darwin" }, { arch: "x64" }, { approveLocalKeyUse: false },
    { expectedPin: "c".repeat(64) }, { approvedScopeDigest: "d".repeat(64) },
    { privateKeyPem: generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ type: "pkcs8", format: "pem" }) },
  ]) assert.throws(() => signLocalPossession({ ...args, ...patch }));
});
test("real CLI on this non-target runner refuses before opening nonexistent private input", () => {
  if (process.platform === "linux" && process.arch === "arm64") return;
  const r = spawnSync(process.execPath, [
    new URL("./possession-local.mjs", import.meta.url).pathname, "sign-pi1",
    "--challenge", "/fixture-no-such-challenge", "--key", "/fixture-private-key-must-not-be-opened",
    "--expected-spki-sha256", pin, "--approved-scope-sha256", scopeDigest, "--approve-local-key-use",
  ], { encoding: "utf8" });
  assert.equal(r.status, 1); assert.equal(r.stdout, "");
  assert.match(r.stderr, /refused or failed/);
  assert.doesNotMatch(r.stderr, /ENOENT|fixture-private|fixture-no-such|BEGIN|stack/);
});
