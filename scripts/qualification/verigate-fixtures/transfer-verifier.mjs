// Independent component verifier: does not import signing or fixture admission.
import { sha256, verifyEnvelope, canonical } from "./transfer-vendor/bridge-contract.mjs";

export function verifyResult(envelope, keyFromFixtureBootstrap, expectedRequest, input, encoded, decode, binding) {
  const result = verifyEnvelope(envelope, keyFromFixtureBootstrap);
  const admission = verifyEnvelope(binding.admission, keyFromFixtureBootstrap);
  if (admission.schema !== "gp.synthetic.transfer-admission.v1" ||
      admission.executionId !== binding.executionId ||
      admission.authorizationHash !== binding.authorizationHash ||
      admission.requestDigest !== sha256(canonical(expectedRequest)) ||
      admission.previousHash !== "0".repeat(64)) throw Error("invalid_admission_evidence");
  if (!result || result.schema !== "gp.synthetic.transfer-result.v1" ||
      result.executionId !== binding.executionId ||
      result.authorizationHash !== binding.authorizationHash ||
      result.previousHash !== binding.admission.hash ||
      result.requestDigest !== sha256(canonical(expectedRequest)) ||
      !Number.isSafeInteger(result.recordedAt) || result.recordedAt < binding.issuedAt ||
      result.recordedAt >= binding.expiresAt ||
      canonical(result.request) !== canonical(expectedRequest) ||
      result.inputDigest !== sha256(input) || result.inputBytes !== input.length ||
      result.encodedDigest !== sha256(encoded.bytes) || result.encodedBytes !== encoded.bytes.length ||
      result.strategy !== encoded.strategy || result.productionReady !== false ||
      result.nativeRtosDispatch !== false || result.kernelChecked !== false ||
      !Number.isFinite(result.encodeMs) || result.encodeMs < 0 ||
      !Number.isFinite(result.decodeMs) || result.decodeMs < 0) throw Error("invalid_result_evidence");
  const restored = decode(encoded.bytes, encoded.strategy, input.length);
  if (!restored.equals(input) || result.restoredDigest !== sha256(restored)) throw Error("invalid_roundtrip_evidence");
  return {
    classification: "Measured", exactBytes: true, fixtureSignatureValid: true,
    independentProductionTrust: false, actualKernelProof: false,
    implementationLinkage: "PINNED_TYPESCRIPT_COMPONENT_ONLY",
    localStatus: "LOCAL_COMPLETE / ACKNOWLEDGEMENT_PENDING",
  };
}

export function queueDelivery(envelope, maximumBytes) {
  const bytes = Buffer.byteLength(JSON.stringify(envelope));
  if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1 || bytes > maximumBytes) throw Error("delivery_bound");
  const originalDigest = sha256(JSON.stringify(envelope));
  let attempts = 0;
  return {
    retry: () => ({ attemptedNetwork: false, attempts: ++attempts, envelopeDigest: originalDigest,
      receiverAcknowledged: false, status: "ACKNOWLEDGEMENT_PENDING" }),
    snapshot: () => ({ capacity: 1, entries: 1, bytes, maximumBytes, originalDigest,
      evidence: envelope, status: "ACKNOWLEDGEMENT_PENDING", executionRetryAllowed: false }),
  };
}
