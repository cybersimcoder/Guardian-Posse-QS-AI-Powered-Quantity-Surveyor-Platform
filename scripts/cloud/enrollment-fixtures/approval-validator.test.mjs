import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { BINDINGS, DOMAIN, PURPOSES, canonical, preimage, validateFixtureApproval } from "./approval-validator.mjs";

// Only ephemeral test keys; no real owner/publisher authority is read or generated.
function fixture(purpose = PURPOSES[0]) {
  const pair = generateKeyPairSync("ed25519");
  const payload = {
    version: 1, purpose, syntheticOnly: true, keyId: "fixture-owner",
    projectId: "fixture-project", projectNumber: "000000", zone: "fixture-zone",
    instanceId: "fixture-instance", installationId: "fixture-installation",
    manifestSha256: "1".repeat(64), helperSha256: "2".repeat(64),
    bindingReceiptSha256: "3".repeat(64), schemaSha256: "4".repeat(64),
    challengeSha256: "5".repeat(64), databaseClusterId: "fixture-cluster",
    databaseName: "fixture_enrollment", databaseOid: 18000, generation: 0,
    mode: "local", subject: "owner@example.test", role: "superAdmin",
    challengeId: "fixture-challenge", approvalId: "fixture-approval", checkpoint: "fixture-cp-0",
    preparationReceiptSha256: purpose === PURPOSES[1] ? "6".repeat(64) : null,
    preparationApprovalId: purpose === PURPOSES[1] ? "fixture-original-approval" : null,
    issuedAt: 1800000000, notBefore: 1800000000, expiresAt: 1800000600,
  };
  const context = { now: 1800000001, clockTrusted: true, purpose,
    expected: Object.fromEntries(BINDINGS.map(key => [key, payload[key]])) };
  const registry = new Map([[payload.keyId, { fixtureOnly: true, status: "active",
    projectId: payload.projectId, purposes: PURPOSES, publicKey: pair.publicKey }]]);
  const encode = (value = payload, signature = sign(null, preimage(value), pair.privateKey)) =>
    Buffer.from(canonical({ algorithm: "Ed25519", payload: value, signature: signature.toString("base64url") }));
  return { pair, payload, context, registry, encode,
    validate: (wire = encode()) => validateFixtureApproval(wire, context, registry) };
}

test("canonical bytes have a fixed independent test vector and no production authority", () => {
  assert.equal(canonical({ z: "é\n", a: { b: true, a: 2 }, n: null }),
    '{"a":{"a":2,"b":true},"n":null,"z":"é\\n"}');
  assert.equal(DOMAIN, "GP_ENROLLMENT_FIXTURE_V1\n");
  const f = fixture();
  const result = f.validate();
  assert.equal(result.status, "FIXTURE_SIGNATURE_AND_SCOPE_MATCH");
  assert.equal(result.productionAuthority, false);
  assert.equal(result.accountCreated, false);
});

for (const key of BINDINGS) {
  test(`signature with changed ${key} cannot change expected installation authority`, () => {
    const f = fixture();
    f.context.expected[key] = typeof f.context.expected[key] === "number" ? 999999 : "different";
    assert.throws(() => f.validate(), /TARGET_BINDING_MISMATCH/);
  });
}

test("unknown issuer, self-carried keys, revoked/wrong-scope keys and forged signatures fail", () => {
  const f = fixture();
  assert.throws(() => validateFixtureApproval(f.encode(), f.context, new Map()), /ISSUER/);
  for (const change of [{ status: "revoked" }, { fixtureOnly: false }, { projectId: "other" }, { purposes: [] }]) {
    const key = f.registry.get("fixture-owner");
    const registry = new Map([["fixture-owner", { ...key, ...change }]]);
    assert.throws(() => validateFixtureApproval(f.encode(), f.context, registry), /ISSUER/);
  }
  assert.throws(() => f.validate(f.encode({ ...f.payload, publicKey: "self-carried" })), /FIELD/);
  const stranger = generateKeyPairSync("ed25519");
  assert.throws(() => f.validate(f.encode(f.payload, sign(null, preimage(f.payload), stranger.privateKey))), /SIGNATURE/);
});

test("duplicate/unknown fields, noncanonical numeric spellings, floats, invalid UTF-8 and oversized input fail", () => {
  const f = fixture();
  const wire = f.encode().toString();
  for (const bad of [
    wire.replace('"version":1', '"version":1,"version":1'),
    wire.replace('"version":1', '"version":1.0'),
    " " + wire,
    wire.replace('"version":1', '"version":1.5'),
    canonical({ ...JSON.parse(wire), extra: true }),
  ]) assert.throws(() => f.validate(Buffer.from(bad)));
  assert.throws(() => f.validate(Buffer.from([0xff])));
  assert.throws(() => f.validate(Buffer.alloc(16385)));
});

test("expiry, future time, untrusted clock and validity extension fail", () => {
  for (const now of [1799999999, 1800000600, 1800000700]) {
    const f = fixture(); f.context.now = now;
    assert.throws(() => f.validate(), /TIME/);
  }
  const f = fixture();
  f.context.clockTrusted = false;
  assert.throws(() => f.validate(), /TIME/);
  f.context.clockTrusted = true;
  assert.throws(() => f.validate(f.encode({ ...f.payload, expiresAt: 1800000601 })), /TIME/);
});

test("finalization is separately signed and binds the exact preparation receipt", () => {
  const prepare = fixture();
  prepare.context.purpose = PURPOSES[1];
  assert.throws(() => prepare.validate(), /PURPOSE/);
  const final = fixture(PURPOSES[1]);
  assert.equal(final.validate().productionAuthority, false);
  final.context.expected.preparationReceiptSha256 = "7".repeat(64);
  assert.throws(() => final.validate(), /BINDING/);
});
