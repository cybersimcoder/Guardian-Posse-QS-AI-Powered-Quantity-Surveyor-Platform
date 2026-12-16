import fs from "node:fs";
import { createHash, generateKeyPairSync, randomUUID, createPublicKey } from "node:crypto";
import { performance } from "node:perf_hooks";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import { boundarySnapshot } from "./guard.mjs";

const directory = path.dirname(fileURLToPath(import.meta.url));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
process.once("uncaughtException", () => {
  console.log(JSON.stringify({ overall: "FAIL", reason: "TRANSFER_VALIDATION_FAILED", productionReady: false }));
  process.exit(1);
});
const manifest = JSON.parse(fs.readFileSync(path.join(directory, "transfer-manifest.json"), "utf8"));
const args = process.argv.slice(2);
const verifying = args[0] === "--verify-report" && args.length === 2;
if (!verifying && (args.length > 1 || args.some(a => a !== "--require-isabelle"))) {
  console.log(JSON.stringify({ overall: "FAIL", reason: "UNSUPPORTED_ARGUMENTS" })); process.exit(64);
}
const requiredIsabelle = args.includes("--require-isabelle");
// Verify the complete explicitly selected kit, not just the codec's own claim.
for (const item of manifest.files) {
  const root = path.resolve(directory, "../../.."), file = path.resolve(root, item.path);
  if (!file.startsWith(`${root}${path.sep}`) || fs.lstatSync(file).isSymbolicLink() ||
      sha(fs.readFileSync(file)) !== item.sha256) throw Error("TRANSFER_SOURCE_PIN_MISMATCH");
}
const codecFile = path.join(directory, "transfer-vendor/nc2Binary.ts");
const codecUrl = pathToFileURL(codecFile).href;
const hook = registerHooks({
  load(url, context, next) {
    if (url !== codecUrl) return next(url, context);
    const bytes = fs.readFileSync(codecFile);
    if (sha(bytes) !== manifest.codecSha256) throw Error("CODEC_PIN_CHANGED");
    return { format: "module", shortCircuit: true,
      source: stripTypeScriptTypes(bytes.toString(), { mode: "strip", sourceUrl: url }) };
  },
});
const tests = [];
function test(id, fn, scope = "SYNTHETIC_HOST_MODEL") {
  try { fn(); tests.push({ id, status: "PASS", scope }); }
  catch { tests.push({ id, status: "FAIL", scope }); }
}
function reject(fn) { let denied = false; try { fn(); } catch { denied = true; } if (!denied) throw Error("expected_denial"); }
try {
  const { runControls } = await import("./controls.mjs");
  const safety = await runControls();
  const { signedEnvelope, verifyEnvelope, validateTicket, sha256, canonical } = await import("./transfer-vendor/bridge-contract.mjs");
  const { POLICY, requestFor, standingFixtureGrant, fixtureDispatcher, resultRecord } = await import("./transfer-model.mjs");
  const { verifyResult, queueDelivery } = await import("./transfer-verifier.mjs");
  const { encodeNC2, decodeNC2 } = await import(codecUrl);
  if (verifying) {
    const file = path.resolve(args[1]);
    if (!file.startsWith(`${directory}${path.sep}`) || fs.lstatSync(file).isSymbolicLink() ||
        fs.statSync(file).size > 1024 * 1024) throw Error("report_outside_selected_kit");
    const report = JSON.parse(fs.readFileSync(file, "utf8")), digest = report.reportSha256;
    delete report.reportSha256;
    if (sha(JSON.stringify(report)) !== digest || report.schema !== "gp.transferable.sandbox-exercise.v1" ||
        JSON.stringify(report.sourcePins) !== JSON.stringify(manifest.files) ||
        report.endToEndComplete !== false || report.productionReady !== false) throw Error("report_invalid");
    const input = Buffer.from(report.evidence.syntheticInputBase64, "base64");
    if (input.length < 1 || input.length > 512) throw Error("input_bound");
    const encoded = { bytes: Buffer.from(report.evidence.encodedPayloadBase64, "base64"),
      strategy: report.measurements.strategy };
    if (encoded.bytes.length > 1024) throw Error("encoded_bound");
    const publicKeys = report.evidence.fixturePublicKeys;
    const authority = createPublicKey(publicKeys.authority), producer = createPublicKey(publicKeys.producer);
    const grant = verifyEnvelope(report.evidence.authorization, authority);
    const expected = requestFor(input, manifest.codecSha256);
    if (JSON.stringify(grant.request) !== JSON.stringify(expected)) throw Error("grant_binding");
    const result = verifyResult(report.evidence.result, producer, expected, input, encoded, decodeNC2, {
      executionId: grant.executionId, authorizationHash: report.evidence.authorization.hash,
      issuedAt: grant.issuedAt, expiresAt: grant.expiresAt, admission: report.evidence.admissionReceipt,
    });
    if (boundarySnapshot().violated) throw Error("boundary_violation");
    console.log(JSON.stringify({ status: "FIXTURE_REPORT_CHECKS_PASSED_NOT_PRODUCTION_TRUST",
      reportSha256: digest, ...result, endToEndComplete: false, productionReady: false }));
    process.exitCode = 0;
  } else {
  const authority = generateKeyPairSync("ed25519"), producer = generateKeyPairSync("ed25519");
  // Fixtures only. No enrollment claims, human approval, accounts or devices.
  const input = Buffer.from(JSON.stringify({
    schema: "gp.synthetic.telemetry.v1", node: "fixture-node-unenrolled",
    samples: Array.from({ length: 8 }, () => ({ temperatureC: 22, queueDepth: 0 })),
  }));
  const request = requestFor(input, manifest.codecSha256);
  const grant = standingFixtureGrant(request, authority.privateKey);
  const dispatcher = fixtureDispatcher(authority.publicKey, manifest.codecSha256);
  test("DIRECT_ENTRY", () => reject(() => dispatcher.enter({ executionId: "forged" })));
  for (const [id, change] of [
    ["WRONG_TARGET", r => ({ ...r, target: "other" })],
    ["WRONG_ACTOR", r => ({ ...r, actor: "other" })],
    ["WRONG_POLICY", r => ({ ...r, policyDigest: "0".repeat(64) })],
    ["CHANGED_PARAMETERS", r => ({ ...r, parameters: { profile: "other" } })],
    ["CHANGED_LIMITS", r => ({ ...r, limits: { ...r.limits, inputBytes: 8192 } })],
  ]) test(id, () => reject(() => dispatcher.admit(grant, change(request), input)));
  test("CHANGED_INPUT", () => reject(() => dispatcher.admit(grant, request, Buffer.from("changed"))));
  test("EMPTY_INPUT", () => reject(() => dispatcher.admit(grant, request, Buffer.alloc(0))));
  test("OVERSIZED_INPUT", () => reject(() => dispatcher.admit(grant, request, Buffer.alloc(513))));
  test("POLICY_LIMITS_IMMUTABLE", () => reject(() => { POLICY.limits.inputBytes = 8192; }));
  test("CORRECTIVE_CHANGE_NOT_ALLOWLISTED", () => reject(() => dispatcher.admit(grant,
    { ...request, operation: "restart-hub" }, input)));
  test("EXPIRED", () => reject(() => dispatcher.admit(grant, request, input, grant.body.expiresAt)));
  const revoked = standingFixtureGrant(request, authority.privateKey);
  dispatcher.revoke(revoked.body.executionId);
  test("REVOKED", () => reject(() => dispatcher.admit(revoked, request, input)));
  const wrongAuthority = generateKeyPairSync("ed25519");
  test("UNTRUSTED_SIGNER", () => reject(() => dispatcher.admit(
    standingFixtureGrant(request, wrongAuthority.privateKey), request, input)));

  const permit = dispatcher.admit(grant, request, input);
  const executionId = dispatcher.enter(permit);
  const admission = signedEnvelope({
    schema: "gp.synthetic.transfer-admission.v1", executionId, authorizationHash: grant.hash,
    requestDigest: sha256(canonical(request)), previousHash: "0".repeat(64),
  }, producer.privateKey);
  const binding = { executionId, authorizationHash: grant.hash, issuedAt: grant.body.issuedAt,
    expiresAt: grant.body.expiresAt, admission };
  test("REPLAY", () => reject(() => dispatcher.admit(grant, request, input)));
  test("PERMIT_REUSE", () => reject(() => dispatcher.enter(permit)));
  let at = performance.now();
  const encoded = encodeNC2(input), encodeMs = performance.now() - at;
  at = performance.now();
  const decoded = decodeNC2(encoded.bytes, encoded.strategy, input.length), decodeMs = performance.now() - at;
  test("REAL_CODEC_EXACT_BYTES", () => { if (!decoded.equals(input)) throw Error("mismatch"); }, "ACTUAL_NUCLEUS_TYPESCRIPT_COMPONENT");
  const result = resultRecord({ request, executionId, authorizationHash: grant.hash, previousHash: admission.hash,
    input, encoded, decoded, encodeMs, decodeMs });
  const receipt = signedEnvelope(result, producer.privateKey);
  const verification = verifyResult(receipt, producer.publicKey, request, input, encoded, decodeNC2, binding);
  test("MISSING_RECEIPT", () => reject(() => verifyResult(null, producer.publicKey, request, input, encoded, decodeNC2, binding)), "ACTUAL_SIGNATURE_AND_CODEC_VERIFICATION");
  test("ALTERED_RECEIPT", () => reject(() => verifyResult(
    { ...receipt, body: { ...receipt.body, inputBytes: 1 } }, producer.publicKey, request, input, encoded, decodeNC2, binding)));
  test("MISSING_ADMISSION", () => reject(() => verifyResult(receipt, producer.publicKey, request, input, encoded, decodeNC2,
    { ...binding, admission: null })));
  test("WRONG_EXECUTION_LINK", () => reject(() => verifyResult(receipt, producer.publicKey, request, input, encoded, decodeNC2,
    { ...binding, executionId: "different-job" })));
  test("WRONG_AUTHORIZATION_LINK", () => reject(() => verifyResult(receipt, producer.publicKey, request, input, encoded, decodeNC2,
    { ...binding, authorizationHash: "0".repeat(64) })));
  test("BAD_RESTORED_BYTES", () => reject(() => verifyResult(receipt, producer.publicKey, request, input, encoded,
    () => Buffer.from("wrong"), binding)));
  const duplicate = standingFixtureGrant(request, authority.privateKey);
  const duplicateAttempts = await Promise.all([1, 2].map(async () => {
    try { dispatcher.enter(dispatcher.admit(duplicate, request, input)); return "ACCEPTED"; }
    catch { return "DENIED"; }
  }));
  test("DUPLICATE_ASYNC_ATTEMPTS_PROCESS_LOCAL_ONLY", () => {
    if (duplicateAttempts.filter(v => v === "ACCEPTED").length !== 1) throw Error("duplicate");
  });
  test("WRONG_PRODUCER", () => reject(() => verifyEnvelope(receipt, authority.publicKey)));
  const queue = queueDelivery(receipt, POLICY.limits.deliveryBytes);
  const before = dispatcher.effects(), first = queue.retry(), second = queue.retry();
  test("BOUNDED_DELIVERY_RETRY_NO_EXECUTION", () => {
    if (first.envelopeDigest !== second.envelopeDigest || dispatcher.effects() !== before ||
        first.attemptedNetwork || second.receiverAcknowledged) throw Error("delivery_changed_execution");
  });
  test("DELIVERY_OVERFLOW", () => reject(() => queueDelivery(receipt, 1)));
  // Actual maintained native-ticket validator, tested separately; never used
  // as authority for a different TypeScript worker or as evidence of dispatch.
  const now = Date.now(), nativeConfig = {
    ownerId: "fixture-owner", workspaceId: "fixture-workspace", projectId: "fixture-project",
    nodeId: "fixture-native-target", policyDigest: sha256("fixture-native-policy"),
    binarySha256: manifest.inspection.nativeBinarySha256, maxInputBytes: 512,
  };
  const nativeTicket = signedEnvelope({
    schema: "gp.rtos.hub.approval.v1", jobId: randomUUID(), ...Object.fromEntries(
      Object.entries(nativeConfig).filter(([k]) => k !== "maxInputBytes")),
    action: "nc2.roundtrip", inputSha256: sha256(input), inputBytes: input.length,
    issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + 10000).toISOString(),
  }, authority.privateKey);
  test("MAINTAINED_NATIVE_TICKET_VALIDATOR", () => validateTicket(nativeTicket, nativeConfig, authority.publicKey, input, now),
    "ACTUAL_MAINTAINED_VALIDATOR_NOT_NATIVE_DISPATCH");
  test("NATIVE_TICKET_WRONG_TARGET", () => reject(() => validateTicket(nativeTicket,
    { ...nativeConfig, nodeId: "other" }, authority.publicKey, input, now)),
    "ACTUAL_MAINTAINED_VALIDATOR_NOT_NATIVE_DISPATCH");
  test("NATIVE_TICKET_CHANGED_INPUT", () => reject(() => validateTicket(nativeTicket, nativeConfig,
    authority.publicKey, Buffer.from("changed"), now)), "ACTUAL_MAINTAINED_VALIDATOR_NOT_NATIVE_DISPATCH");
  test("NATIVE_TICKET_EXPIRED", () => reject(() => validateTicket(nativeTicket, nativeConfig,
    authority.publicKey, input, now + 10000)), "ACTUAL_MAINTAINED_VALIDATOR_NOT_NATIVE_DISPATCH");
  const blockers = [
    ["ENROLLED_TELEMETRY", "No enrolled device; input is synthetic."],
    ["LIVE_LSOA_SPIDERCLAW_PCM", "Live observation/proposal/bounded-request adapters are not wired; fixture logic is synthetic."],
    ["NATIVE_RTOS_ADMISSION_DISPATCH", "No qualified native authority/admission adapter; retained binary loader/build tools unavailable."],
    ["NATIVE_UNAUTHORIZED_DIRECT_ENTRY", "Critical native executor bypass test NOT RUN; fixture direct-entry denial does not qualify the native boundary."],
    ["RESOURCE_SUPERVISOR", "Input/queue bounds are tested; no independent CPU/memory/deadline supervisor is established."],
    ["DURABLE_REPLAY_AND_CONCURRENT_NATIVE_DISPATCH", "Process-local model is not persistent or cross-process admission."],
    ["REAL_WORKER_TIMEOUT_AND_CRASH", "No bounded executable worker provider; no crash/timeout result is fabricated."],
    ["INDEPENDENT_PRODUCTION_TRUST", "Ephemeral fixture authority/producer keys are not approved enrollment trust."],
    ["HUB_RECEIVER_ACKNOWLEDGEMENT", "No receiver contacted; bounded evidence is retained for delivery only."],
    ["ISABELLE_SESSION", requiredIsabelle ? "Required selected session is BLOCKED, never downgraded." : "Not selected; no session evaluation."],
    ["IMPLEMENTATION_AND_PHYSICAL_QUALIFICATION", "Native linkage, target timing and installation acceptance are not established."],
  ];
  const observation = {
    classification: "Synthetic", enrollment: "NOT_ENROLLED", inputDigest: sha(input),
    proposal: "Advisory only: compress fixture telemetry; no corrective action.",
    humanApproval: "NOT_REQUIRED_FOR_SYNTHETIC_ROUTINE_COMPRESSION",
    correctiveChangeAuthority: false,
  };
  const wireBytes = Buffer.byteLength(JSON.stringify({ strategy: encoded.strategy, payloadBase64: encoded.bytes.toString("base64") }));
  const evidenceBytes = [grant, admission, receipt, verification]
    .reduce((sum, value) => sum + Buffer.byteLength(JSON.stringify(value)), 0);
  const failed = tests.some(t => t.status !== "PASS") || boundarySnapshot().violated ||
    safety.some(t => t.status !== "PASS");
  const report = {
    schema: "gp.transferable.sandbox-exercise.v1", overall: failed ? "FAIL" : "BLOCKED",
    source: manifest.source, host: { node: process.version, platform: process.platform, arch: process.arch },
    sourcePins: manifest.files, observation,
    classifications: { harness: "Built", codecMeasurements: "Measured",
      orchestration: "Synthetic", nativeIntegration: "Blocked", physicalAcceptance: "Blocked" },
    path: [
      { stage: "telemetry → advisory → bounded request", classification: "Synthetic" },
      { stage: "fixture authority → fixture admission", classification: "Synthetic", installedPcmOrRtos: false },
      { stage: "Nucleus NC2 encode/decode and independent component verification", classification: "Measured" },
      { stage: "native RTOS and real receiver acknowledgement", classification: "Blocked" },
    ],
    measurements: { ...result, serializedPayloadBytes: wireBytes,
      authorizationBytes: Buffer.byteLength(JSON.stringify(grant)),
      admissionReceiptBytes: Buffer.byteLength(JSON.stringify(admission)),
      terminalReceiptBytes: Buffer.byteLength(JSON.stringify(receipt)),
      verificationBytes: Buffer.byteLength(JSON.stringify(verification)),
      accountedPayloadAndEvidenceBytes: wireBytes + evidenceBytes,
      accountingScope: "Serialized payload + authorization + admission + terminal + verification; excludes report/archive framing. No transport sent.",
      expansionIncludingEvidence: wireBytes + evidenceBytes > input.length },
    verification, controlTests: tests, safetyControls: safety, boundary: boundarySnapshot(),
    evidence: {
      observationDigest: sha(JSON.stringify(observation)), request, authorization: grant,
      admission: { executionId, kind: "SYNTHETIC_PROCESS_LOCAL_NOT_RTOS", consumed: true },
      admissionReceipt: admission, result: receipt, verification, deliveryQueue: queue.snapshot(),
      syntheticInputBase64: input.toString("base64"), encodedPayloadBase64: encoded.bytes.toString("base64"),
      fixturePublicKeys: {
        authority: authority.publicKey.export({ type: "spki", format: "pem" }),
        producer: producer.publicKey.export({ type: "spki", format: "pem" }),
      },
      trust: "EPHEMERAL_FIXTURE_KEYS_ONLY_NOT_INDEPENDENT_PRODUCTION_TRUST",
      actualKernelProofSessions: [], nativeImplementationLinkage: "NOT_ESTABLISHED",
    },
    optionalIsabelle: {
      selectedRequired: requiredIsabelle, status: requiredIsabelle ? "BLOCKED" : "NOT_SELECTED",
      transferHostToolchain: "NOT_INSPECTED", inspectionAtPackageBuild: manifest.inspection.isabelle,
      installationAttempted: false, evaluatedSessions: [], silentNetworkFallback: false,
    },
    acceptance: blockers.map(([id, reason]) => ({ id, status: "BLOCKED", reason, actualResult: null })),
    endToEndComplete: false, productionReady: false, physicalTargetQualified: false,
  };
  report.reportSha256 = sha(JSON.stringify(report)); // checksum, not a signature
  const reportText = JSON.stringify(report, null, 2) + "\n";
  process.stdout.write(reportText);
  process.stderr.write([
    "TRANSFERABLE SANDBOX EXERCISE — " + report.overall,
    `Source: ${manifest.source.commit}; ${manifest.source.exerciseOverlay}.`,
    `Controls: ${tests.filter(t => t.status === "PASS").length}/${tests.length}; safety: ${safety.filter(t => t.status === "PASS").length}/${safety.length}.`,
    `Actual Nucleus NC2: ${input.length} input bytes → ${encoded.bytes.length} codec bytes (${encoded.strategy}).`,
    `Encode ${encodeMs.toFixed(3)} ms; decode ${decodeMs.toFixed(3)} ms; exact bytes verified.`,
    `Serialized payload + all linked evidence: ${report.measurements.accountedPayloadAndEvidenceBytes} bytes; expansion: ${report.measurements.expansionIncludingEvidence}.`,
    `Complete retained JSON report: ${Buffer.byteLength(reportText)} bytes (not a measured network transfer).`,
    "Synthetic: telemetry, advisory agents, standing authority, PCM/RTOS orchestration model.",
    "LOCAL_COMPLETE / ACKNOWLEDGEMENT_PENDING applies only to the verified host component.",
    "BLOCKED: full native chain, durable authority, real worker faults, independent trust, receiver and physical qualification.",
    `Isabelle: ${report.optionalIsabelle.status}; zero proof sessions executed.`,
    "No installers, services, networking changes, physical targets or repository pushes.",
    "",
  ].join("\n"));
  process.exitCode = failed ? 1 : 2;
  }
} finally { hook.deregister(); }
