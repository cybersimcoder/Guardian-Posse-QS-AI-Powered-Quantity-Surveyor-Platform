/**
 * SYNTHETIC orchestration fixture, not LSOA, SpiderClaw, PCM or an RTOS adapter.
 * The maintained canonical-signature implementation and real Nucleus codec are
 * separate components. No grant from this fixture is valid for a native worker.
 */
import { randomUUID } from "node:crypto";
import { canonical, sha256, signedEnvelope, verifyEnvelope } from "./transfer-vendor/bridge-contract.mjs";

export const POLICY = Object.freeze({
  version: "synthetic-transfer-policy-v1", actor: "fixture-lsoa",
  target: "fixture-host-worker", operation: "nucleus.nc2.host-component",
  limits: Object.freeze({ inputBytes: 512, queueEntries: 1, deliveryBytes: 16384 }),
  correctiveChangesAllowed: false, humanApprovalManufactured: false,
});
export const policyDigest = sha256(canonical(POLICY));
export function requestFor(input, artifactDigest) {
  return {
    actor: POLICY.actor, target: POLICY.target, operation: POLICY.operation,
    inputDigest: sha256(input), inputBytes: input.length, artifactDigest,
    policyDigest, parameters: { profile: "nc2-lz77-v2-binary" }, limits: POLICY.limits,
  };
}
export function standingFixtureGrant(request, privateKey, now = Date.now()) {
  return signedEnvelope({
    schema: "gp.synthetic.transfer-grant.v1", request,
    executionId: randomUUID(), issuedAt: now, expiresAt: now + 30000,
    authorityKind: "SYNTHETIC_SCOPED_STANDING_AUTHORIZATION",
  }, privateKey);
}
export function fixtureDispatcher(publicKey, artifactDigest) {
  const spent = new Set(), revoked = new Set(), livePermits = new WeakSet();
  let effects = 0;
  function check(grant, request, input, now) {
    const body = verifyEnvelope(grant, publicKey);
    if (Object.keys(body).sort().join(",") !==
        "authorityKind,executionId,expiresAt,issuedAt,request,schema" ||
        body.schema !== "gp.synthetic.transfer-grant.v1" ||
        body.authorityKind !== "SYNTHETIC_SCOPED_STANDING_AUTHORIZATION" ||
        typeof body.executionId !== "string" ||
        !Number.isSafeInteger(body.issuedAt) || !Number.isSafeInteger(body.expiresAt) ||
        body.issuedAt > now || body.expiresAt <= now || body.expiresAt - body.issuedAt !== 30000 ||
        !Buffer.isBuffer(input) || input.length < 1 || input.length > POLICY.limits.inputBytes ||
        canonical(request) !== canonical(requestFor(input, artifactDigest)) ||
        canonical(body.request) !== canonical(request) ||
        revoked.has(body.executionId) || spent.has(body.executionId)) throw Error("authority_denied");
    return body;
  }
  function admit(grant, request, input, now = Date.now()) {
    const body = check(grant, request, input, now);
    spent.add(body.executionId); // Fixture-only process-local state, NOT durable RTOS admission.
    const permit = Object.freeze({ executionId: body.executionId });
    livePermits.add(permit);
    return permit;
  }
  function enter(permit) {
    if (!permit || !livePermits.has(permit)) throw Error("direct_entry_denied");
    livePermits.delete(permit); effects += 1;
    return permit.executionId;
  }
  return {
    admit, enter,
    revoke: id => { revoked.add(id); },
    effects: () => effects,
  };
}

export function resultRecord({ request, executionId, authorizationHash, previousHash, input, encoded, decoded, encodeMs, decodeMs }) {
  if (!input.equals(decoded)) throw Error("roundtrip_mismatch");
  return {
    schema: "gp.synthetic.transfer-result.v1", classification: "HOST_SIMULATION",
    executionId, authorizationHash, previousHash, requestDigest: sha256(canonical(request)),
    recordedAt: Date.now(),
    request, inputDigest: sha256(input), restoredDigest: sha256(decoded),
    encodedDigest: sha256(encoded.bytes), inputBytes: input.length,
    encodedBytes: encoded.bytes.length, strategy: encoded.strategy,
    encodeMs, decodeMs, workerExitStatus: null,
    workerExitStatusReason: "IN_PROCESS_COMPONENT_NO_WORKER_PROCESS",
    kernelChecked: false, nativeRtosDispatch: false, productionReady: false,
  };
}
