import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyPairSync, sign, verify } from "node:crypto";
import { spawnSync } from "node:child_process";
import { canonical, keyId, sha256, signedEnvelope, verifyReceiptPair, validateWorkerResult } from "./gp-rtos-bridge-contract.mjs";
import { loadBridge, executeTicket, collectHubReceipts, reconcileInterrupted,
  submitHubJob, launchdProposal, serveInbox } from "./gp-rtos-mac-hub-bridge.mjs";
import { runNativeWorker } from "./gp-rtos-bridge-process.mjs";
import { readBridgeProjection, readOwnedNativeResults } from "./gp-rtos-bridge-projection.mjs";
import { executeTimedTicket, MEASURED_BOUNDARY } from "./gp-rtos-mac-timing-producer.mjs";
import { timingPreimage, validatePublication, approvalDigest } from "./gp-rtos-timing-contract.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const buildRoot = fs.mkdtempSync(path.join(os.tmpdir(), "gp-rtos-worker-build-"));
after(() => fs.rmSync(buildRoot, { recursive: true, force: true }));
const bin = path.join(buildRoot, "gp_rtos_service");
const built = spawnSync("make", ["-C", path.join(repo, "native/gp-rtos-harness"), `BUILD=${buildRoot}`, "service"],
  { encoding: "utf8", timeout: 60000 });
assert.equal(built.status, 0, "Linux worker logic must build; this is not Mac acceptance");

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-rtos-bridge-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  // The checkout may be owned by a different build user. Exercise the real
  // ownership guard against an owned private fixture copy, never relax it.
  const fixtureBin = path.join(root, "gp_rtos_service");
  fs.copyFileSync(bin, fixtureBin);
  fs.chmodSync(fixtureBin, 0o700);
  const authority = generateKeyPairSync("ed25519"), node = generateKeyPairSync("ed25519");
  const write = (name, data) => {
    const p = path.join(root, name); fs.writeFileSync(p, data, { mode: 0o600 }); return p;
  };
  const pub = pair => pair.publicKey.export({ type: "spki", format: "pem" });
  const priv = pair => pair.privateKey.export({ type: "pkcs8", format: "pem" });
  const config = {
    schema: "gp.rtos.mac.bridge-config.v1", ownerId: "owner-a", workspaceId: "workspace-a",
    projectId: "1", nodeId: "node-a", policyDigest: sha256("test-only-policy"),
    binaryPath: fixtureBin, binarySha256: sha256(fs.readFileSync(fixtureBin)), appleTeamId: "TESTTEAM00",
    authorityPublicKeyFile: write("authority-public.pem", pub(authority)),
    authorityKeyId: keyId(authority.publicKey),
    releasePublisherKeyId: sha256("test-only-distinct-release-publisher"),
    nodePublicKeyFile: write("node-public.pem", pub(node)),
    nodePrivateKeyFile: write("node-private.pem", priv(node)), nodeKeyId: keyId(node.publicKey),
    stateRoot: path.join(root, "Library/Application Support/GuardianPosse/GP_RTOS/bridge/node-a"),
    maxInputBytes: 65536, timeoutMs: 1500,
  };
  fs.mkdirSync(config.stateRoot, { recursive: true, mode: 0o700 });
  const configFile = write("config.json", canonical(config));
  const pin = sha256(fs.readFileSync(configFile));
  // Explicit Linux test seam. Production CLI has no platform/signature bypass.
  const checks = { platform: "darwin", arch: "arm64", home: root, verifyBinary() {} };
  const bridge = loadBridge(configFile, pin, checks);
  const input = Buffer.from("Private test input; NC2 repeated repeated repeated ".repeat(80));
  const ticket = (changes = {}) => signedEnvelope({
    schema: "gp.rtos.hub.approval.v1", jobId: "job-a", ownerId: config.ownerId,
    workspaceId: config.workspaceId, projectId: config.projectId, nodeId: config.nodeId,
    action: "nc2.roundtrip", policyDigest: config.policyDigest,
    binarySha256: config.binarySha256, inputSha256: sha256(input), inputBytes: input.length,
    issuedAt: new Date(Date.now() - 100).toISOString(),
    expiresAt: new Date(Date.now() + 20000).toISOString(), ...changes,
  }, authority.privateKey);
  return { root, config, configFile, pin, checks, bridge, input, ticket, node, authority };
}

function publication(f, changes = {}) {
  const body = {
    schema: "gp.rtos.timing.approval.v1", environment: "sandbox",
    sourceId: f.config.nodeId, ownerId: f.config.ownerId, workspaceId: f.config.workspaceId,
    projectId: f.config.projectId,
    nodePublicKey: f.node.publicKey.export({ type: "spki", format: "pem" }),
    binarySha256: f.config.binarySha256, policySha256: f.config.policyDigest,
    scope: "hosted_posix", deadlineMs: 1000,
    issuedAt: new Date(Date.now() - 1000).toISOString(),
    expiresAt: new Date(Date.now() + 60000).toISOString(),
    sequence: 1, enabled: true, publicTimingApproved: true, ...changes,
  };
  return {
    approval: { body, signature: sign(null, timingPreimage("approval", body),
      f.authority.privateKey).toString("base64") },
    authorityPem: f.authority.publicKey.export({ type: "spki", format: "pem" }),
    authorityKeyId: keyId(f.authority.publicKey),
  };
}

test("timing producer measures a real governed worker and retains a verifiable API-ready report", async t => {
  const f = fixture(t), p = publication(f), ticket = f.ticket();
  const output = await executeTimedTicket(f.bridge, ticket, f.input, p);
  const submission = JSON.parse(fs.readFileSync(output.submissionFile));
  const evidence = JSON.parse(fs.readFileSync(output.evidenceFile));
  assert.equal(output.outcome, "completed");
  assert.ok(output.durationMs > 0 && output.durationMs < 300000);
  assert.equal(submission.measurement.durationMs, output.durationMs);
  assert.equal(submission.measurement.approvalSha256, approvalDigest(p.approval));
  assert.equal(submission.measurement.clock, "monotonic_process_elapsed");
  assert.equal(submission.measurement.scope, "hosted_posix");
  assert.ok(verify(null, timingPreimage("measurement", submission.measurement),
    f.node.publicKey, Buffer.from(submission.signature, "base64")));
  assert.equal(evidence.measuredBoundary, MEASURED_BOUNDARY);
  const pair = collectHubReceipts(f.bridge).receipts[0];
  assert.equal(evidence.terminalHash, pair.terminal.hash);
  assert.equal(evidence.acceptedHash, pair.accepted.hash);
  assert.equal(fs.statSync(output.submissionFile).mode & 0o777, 0o600);
  assert.equal(output.receiverAdmission, "not_attempted");
  assert.equal(output.productionReady, false);
  assert.ok(!fs.readFileSync(output.evidenceFile, "utf8").includes(f.input.toString()));
  await assert.rejects(executeTimedTicket(f.bridge, ticket, f.input, p), /EEXIST/);
  assert.equal(collectHubReceipts(f.bridge).receipts.length, 1);
});

test("publication, identity and execution gates reject before a timing run", async t => {
  const f = fixture(t);
  for (const change of [
    { enabled: false }, { publicTimingApproved: false }, { scope: "target_native" },
    { ownerId: "another" }, { sourceId: "another" }, { deadlineMs: 0 },
    { binarySha256: "0".repeat(64) }, { policySha256: "0".repeat(64) },
    { workspaceId: "another" }, { projectId: "another" },
    { expiresAt: new Date(Date.now() - 1).toISOString() }, { extra: true },
    { issuedAt: "2026-02-30T00:00:00Z" },
  ]) {
    await assert.rejects(executeTimedTicket(f.bridge, f.ticket(), f.input, publication(f, change)));
  }
  const p = publication(f);
  assert.throws(() => validatePublication(p.approval, p.authorityPem, "0".repeat(64), f.bridge));
  assert.throws(() => validatePublication(p.approval,
    f.authority.privateKey.export({ type: "pkcs8", format: "pem" }), p.authorityKeyId, f.bridge));
  const self = publication(f, { nodePublicKey: p.authorityPem });
  assert.throws(() => validatePublication(self.approval, self.authorityPem, self.authorityKeyId, f.bridge));
  await assert.rejects(executeTimedTicket(f.bridge, f.ticket({ ownerId: "another" }), f.input, p));
  const c = new AbortController(); c.abort();
  await assert.rejects(executeTimedTicket(f.bridge, f.ticket(), f.input, p, c.signal), /cancelled/);
  assert.equal(fs.existsSync(path.join(f.config.stateRoot, "timing")), false);
  assert.equal(fs.existsSync(path.join(f.config.stateRoot, "jobs")), false);
});

function replaceWorker(f, script, timeoutMs = 200) {
  const binary = path.join(f.root, "timing-worker");
  fs.writeFileSync(binary, `#!/bin/sh\n/bin/cat >/dev/null\n${script}\n`, { mode: 0o700 });
  f.config.binaryPath = binary;
  f.config.binarySha256 = sha256(fs.readFileSync(binary));
  f.config.timeoutMs = timeoutMs;
  fs.writeFileSync(f.configFile, canonical(f.config));
  f.pin = sha256(fs.readFileSync(f.configFile));
  f.bridge = loadBridge(f.configFile, f.pin, f.checks);
}

test("real deadline expiry is signed as timeout only after group cleanup", async t => {
  const f = fixture(t); replaceWorker(f, "exec /bin/sleep 15");
  const result = await executeTimedTicket(f.bridge, f.ticket(), f.input, publication(f));
  assert.equal(result.outcome, "timeout");
  assert.equal(result.withinDeclaredBudget, false);
  assert.ok(result.durationMs >= 200 && result.durationMs < 4000);
  const terminal = collectHubReceipts(f.bridge).receipts[0].terminal.body;
  assert.equal(terminal.processTerminationVerified, true);
  assert.equal(terminal.reason, "worker_deadline");
});

test("real nonzero exit is signed as failed, never a budget pass", async t => {
  const f = fixture(t); replaceWorker(f, "exit 7");
  const result = await executeTimedTicket(f.bridge, f.ticket(), f.input, publication(f));
  assert.equal(result.outcome, "failed");
  assert.equal(result.withinDeclaredBudget, false);
});

test("tiny predeclared budget is preserved as a measured miss", async t => {
  const f = fixture(t);
  const result = await executeTimedTicket(f.bridge, f.ticket(), f.input,
    publication(f, { deadlineMs: 0.000001 }));
  assert.equal(result.outcome, "completed");
  assert.equal(result.deadlineMs, 0.000001);
  assert.equal(result.withinDeclaredBudget, false);
});

test("approval expiring during execution withholds publication, preserves terminal and never retries", async t => {
  const f = fixture(t); replaceWorker(f, "/bin/sleep 1\nexit 7", 1500);
  const p = publication(f, { expiresAt: new Date(Date.now() + 500).toISOString() });
  await assert.rejects(executeTimedTicket(f.bridge, f.ticket(), f.input, p), /publication_approval/);
  const pair = collectHubReceipts(f.bridge).receipts[0];
  assert.equal(pair.terminal.body.phase, "failed");
  const [dir] = fs.readdirSync(path.join(f.config.stateRoot, "timing"));
  const folder = path.join(f.config.stateRoot, "timing", dir);
  assert.equal(fs.existsSync(path.join(folder, "submission.json")), false);
  assert.equal(JSON.parse(fs.readFileSync(path.join(folder, "unpublished.json"))).automaticRetry, false);
});

test("identity uncertainty suppresses timing even when the governed job records failure", async t => {
  const f = fixture(t);
  let calls = 0;
  f.bridge.assertFresh = () => {
    if (++calls >= 3) throw new Error("configuration_or_binary_changed");
  };
  await assert.rejects(executeTimedTicket(f.bridge, f.ticket(), f.input, publication(f)), /unverified/);
  const [dir] = fs.readdirSync(path.join(f.config.stateRoot, "timing"));
  assert.equal(fs.existsSync(path.join(f.config.stateRoot, "timing", dir, "submission.json")), false);
  const terminal = JSON.parse(fs.readFileSync(path.join(f.config.stateRoot, "jobs/job-a/terminal.json")));
  assert.equal(terminal.body.reason, "configuration_or_binary_changed");
});

test("revocation and occupied timing state never bypass execution or state custody", async t => {
  const f = fixture(t);
  fs.symlinkSync(f.root, path.join(f.config.stateRoot, "timing"));
  await assert.rejects(executeTimedTicket(f.bridge, f.ticket(), f.input, publication(f)), /symlink/);
  assert.equal(fs.existsSync(path.join(f.config.stateRoot, "jobs")), false);
  fs.unlinkSync(path.join(f.config.stateRoot, "timing"));
  fs.mkdirSync(path.join(f.config.stateRoot, "revoked"), { mode: 0o700 });
  fs.writeFileSync(path.join(f.config.stateRoot, "revoked/job-a"), "");
  await assert.rejects(executeTimedTicket(f.bridge, f.ticket(), f.input, publication(f)), /revoked/);
  assert.equal(collectHubReceipts(f.bridge).receipts.length, 0);
  const dirs = fs.readdirSync(path.join(f.config.stateRoot, "timing"));
  assert.equal(dirs.length, 1);
  assert.equal(fs.existsSync(path.join(f.config.stateRoot, "timing", dirs[0], "submission.json")), false);
});

test("production timing CLI refuses this Linux host without touching configuration", t => {
  if (process.platform === "darwin") return;
  const cli = path.join(repo, "scripts/offline/gp-rtos-mac-timing-producer.mjs");
  const result = spawnSync(process.execPath, [cli, "inspect",
    "--config", "/does-not-exist", "--config-sha256", "0".repeat(64),
    "--publication-approval", "/does-not-exist",
    "--publication-authority-key", "/does-not-exist",
    "--publication-authority-sha256", "0".repeat(64)], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /blocked or failed/);
  assert.equal(result.stdout, "");
});

test("real worker, durable signed acceptance/result and verified Hub feed", async t => {
  const f = fixture(t), envelope = f.ticket();
  const pair = await executeTicket(f.bridge, envelope, f.input);
  const result = verifyReceiptPair(pair.accepted, pair.terminal,
    { ...f.config, configHash: f.pin }, f.node.publicKey);
  assert.equal(result.terminal.phase, "completed");
  assert.equal(result.terminal.result.inputSha256, sha256(f.input));
  assert.equal(result.terminal.result.roundtripValid, true);
  assert.ok(result.terminal.result.encodedBytes < f.input.length);
  const processRecord = JSON.parse(fs.readFileSync(path.join(f.config.stateRoot, "jobs/job-a/process.json")));
  assert.ok(processRecord.pid > 0);
  assert.equal(collectHubReceipts(f.bridge).receipts.length, 1);
  const retained = fs.readFileSync(path.join(f.config.stateRoot, "jobs/job-a/terminal.json"), "utf8");
  assert.ok(!retained.includes(f.input.toString()));
  assert.equal(pair.terminal.body.productionReady, false);
});

test("ticket replay is blocked after restart and cannot extend authority", async t => {
  const f = fixture(t), ticket = f.ticket();
  await executeTicket(f.bridge, ticket, f.input);
  const restarted = loadBridge(f.configFile, f.pin, f.checks);
  await assert.rejects(executeTicket(restarted, ticket, f.input), /EEXIST/);
  assert.equal(collectHubReceipts(restarted).receipts.length, 1);
});

test("cross-owner, project, workspace, node, policy and binary jobs never execute", async t => {
  const f = fixture(t);
  for (const key of ["ownerId", "workspaceId", "projectId", "nodeId", "policyDigest", "binarySha256"]) {
    await assert.rejects(executeTicket(f.bridge, f.ticket({ [key]: "wrong" }), f.input),
      /ticket_scope_mismatch/);
  }
  assert.deepEqual(fs.readdirSync(path.join(f.config.stateRoot, "jobs")), []);
  assert.equal(fs.readdirSync(path.join(f.config.stateRoot, "denials")).length, 6);
});

test("unknown action, expired/future/oversized lease and altered input are denied", async t => {
  const f = fixture(t);
  await assert.rejects(executeTicket(f.bridge, f.ticket({ action: "shell" }), f.input), /ticket_contract/);
  for (const changes of [
    { expiresAt: new Date(Date.now() - 1).toISOString() },
    { issuedAt: new Date(Date.now() + 5000).toISOString() },
    { expiresAt: new Date(Date.now() + 60000).toISOString() },
  ]) await assert.rejects(executeTicket(f.bridge, f.ticket(changes), f.input), /ticket_expired/);
  await assert.rejects(executeTicket(f.bridge, f.ticket(), Buffer.from("changed")), /payload_binding/);
  const revoked = f.ticket();
  fs.writeFileSync(path.join(f.config.stateRoot, "revoked/job-a"), "", { mode: 0o600 });
  await assert.rejects(executeTicket(f.bridge, revoked, f.input), /approval_revoked/);
});

test("untrusted signer and metadata tampering cannot authorize a job", async t => {
  const f = fixture(t), ticket = f.ticket();
  ticket.body.projectId = "project-b";
  await assert.rejects(executeTicket(f.bridge, ticket, f.input), /signature_or_hash/);
  const wrong = signedEnvelope(f.ticket().body, f.node.privateKey);
  await assert.rejects(executeTicket(f.bridge, wrong, f.input), /signature_or_hash/);
});

test("config pin, private permissions, native platform and public-key pins fail closed", t => {
  const f = fixture(t);
  assert.throws(() => loadBridge(f.configFile, "0".repeat(64), f.checks), /config_pin/);
  assert.throws(() => loadBridge(f.configFile, f.pin, { ...f.checks, platform: "linux" }), /native_arm64/);
  fs.chmodSync(f.configFile, 0o644);
  assert.throws(() => loadBridge(f.configFile, f.pin, f.checks), /file_permissions/);
  fs.chmodSync(f.configFile, 0o600);
  const changed = { ...f.config, authorityKeyId: f.config.nodeKeyId };
  fs.writeFileSync(f.configFile, canonical(changed));
  assert.throws(() => loadBridge(f.configFile, sha256(fs.readFileSync(f.configFile)), f.checks),
    /distinct_pinned/);
});

test("config changes after acceptance give a signed failure, not a successful effect", async t => {
  const f = fixture(t);
  let checks = 0;
  f.bridge.assertFresh = () => { if (++checks > 1) throw new Error("configuration_or_binary_changed"); };
  const pair = await executeTicket(f.bridge, f.ticket(), f.input);
  assert.equal(pair.terminal.body.phase, "failed");
  assert.equal(pair.terminal.body.reason, "configuration_or_binary_changed");
  assert.ok(fs.existsSync(path.join(f.config.stateRoot, "quarantine.json")));
  assert.ok(!fs.existsSync(path.join(f.config.stateRoot, "jobs/job-a/process.json")));
});

test("incomplete acceptance reconciles without changing preimage, killing PID or retrying", async t => {
  const f = fixture(t);
  const pair = await executeTicket(f.bridge, f.ticket(), f.input);
  const dir = path.join(f.config.stateRoot, "jobs/job-a");
  const before = fs.readFileSync(path.join(dir, "accepted.json"));
  fs.unlinkSync(path.join(dir, "terminal.json"));
  fs.mkdirSync(path.join(f.config.stateRoot, "run.lock"), { mode: 0o700 });
  const exitedWorker = JSON.parse(fs.readFileSync(path.join(dir, "process.json"))).pid;
  fs.writeFileSync(path.join(f.config.stateRoot, "run.lock/owner.json"),
    canonical({ pid: exitedWorker }), { mode: 0o600 });
  const result = reconcileInterrupted(f.bridge);
  assert.equal(result.interrupted, 1);
  assert.equal(result.lockReleased, false);
  assert.equal(result.processTerminationVerified, false);
  assert.deepEqual(fs.readFileSync(path.join(dir, "accepted.json")), before);
  assert.ok(fs.existsSync(path.join(f.config.stateRoot, "run.lock")));
  const terminal = JSON.parse(fs.readFileSync(path.join(dir, "terminal.json")));
  assert.equal(terminal.body.phase, "interrupted");
  assert.notEqual(terminal.hash, pair.terminal.hash);
  await assert.rejects(executeTicket(f.bridge, f.ticket({ jobId: "job-b" }), f.input), /quarantined/);
});

test("Hub feed rejects a modified signed result and a forged local terminal marker", async t => {
  const f = fixture(t);
  await executeTicket(f.bridge, f.ticket(), f.input);
  const p = path.join(f.config.stateRoot, "jobs/job-a/terminal.json");
  const receipt = JSON.parse(fs.readFileSync(p));
  receipt.body.productionReady = true;
  fs.writeFileSync(p, canonical(receipt));
  assert.throws(() => collectHubReceipts(f.bridge), /signature_or_hash/);
  await assert.rejects(executeTicket(f.bridge, f.ticket({ jobId: "job-b" }), f.input), /signature_or_hash/);
});

test("signed submission is durable, immutable, hash-bound and not an execution receipt", t => {
  const f = fixture(t), ticket = f.ticket();
  const queued = submitHubJob(f.bridge, ticket, f.input);
  assert.equal(queued.state, "queued_not_executed");
  assert.equal(queued.ticketHash, ticket.hash);
  assert.deepEqual(fs.readFileSync(path.join(f.config.stateRoot, "inputs/job-a.bin")), f.input);
  assert.deepEqual(fs.readdirSync(path.join(f.config.stateRoot, "jobs")), []);
  assert.throws(() => submitHubJob(f.bridge, ticket, f.input), /EEXIST/);
});

test("worker size bounds and false readiness / hash-only result schema enforced", t => {
  const f = fixture(t);
  for (const input of [Buffer.alloc(0), Buffer.alloc(65537)]) {
    const result = spawnSync(bin, ["--roundtrip"], { input, encoding: "utf8", timeout: 5000 });
    assert.notEqual(result.status, 0);
  }
  const result = spawnSync(bin, ["--roundtrip"], { input: Buffer.alloc(65536, 65), encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 0);
  const r = JSON.parse(result.stdout);
  assert.equal(r.inputBytes, 65536);
  assert.equal(r.decodedSha256, sha256(Buffer.alloc(65536, 65)));
  assert.throws(() => validateWorkerResult({ ...r, readiness: "READY" },
    { inputBytes: 65536, inputSha256: r.inputSha256 }), /worker_result/);
  assert.throws(() => validateWorkerResult({ ...r, rawPayload: "secret" },
    { inputBytes: 65536, inputSha256: r.inputSha256 }), /worker_result/);
});

test("bounded lifecycle handles cancellation and output floods with real process groups", async t => {
  const f = fixture(t);
  const script = path.join(f.root, "bounded-worker");
  fs.writeFileSync(script, "#!/bin/sh\nsleep 10\n", { mode: 0o700 });
  const start = Date.now();
  await assert.rejects(runNativeWorker(script, f.input, {
    deadline: Date.now() + 200, cancelled: () => false, onSpawn() {},
  }), /worker_deadline|worker_descendants|process_termination_unknown/);
  assert.ok(Date.now() - start < 2500);
  fs.writeFileSync(script, "#!/bin/sh\nwhile :; do printf 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'; done\n");
  await assert.rejects(runNativeWorker(script, f.input, {
    deadline: Date.now() + 1000, cancelled: () => false, onSpawn() {},
  }), /worker_output_limit|worker_stdin_failed/);
});

test("release signing authority cannot be reused as runtime approval or node identity", t => {
  const f = fixture(t);
  for (const pin of [f.config.authorityKeyId, f.config.nodeKeyId]) {
    fs.writeFileSync(f.configFile, canonical({ ...f.config, releasePublisherKeyId: pin }));
    assert.throws(() => loadBridge(f.configFile, sha256(fs.readFileSync(f.configFile)), f.checks),
      /distinct_pinned/);
  }
});

test("review proposal preserves candidate label, literal args, no crash auto-retry", t => {
  const f = fixture(t);
  const script = path.join(os.homedir(), "Library/Application Support/GuardianPosse/GP_RTOS/candidates",
    "review", "gp-rtos-mac-hub-bridge.mjs");
  const plist = launchdProposal(f.bridge, {
    nodePath: "/approved/runtime/node", bridgePath: script, configPath: "/approved/config&review.json",
  });
  assert.ok(plist.includes("com.guardianposse.gp-rtos-host-candidate"));
  assert.ok(plist.includes("<string>serve</string>"));
  assert.ok(plist.includes("config&amp;review.json"));
  assert.ok(plist.includes("<key>KeepAlive</key><false/>"));
  assert.ok(!plist.includes("sudo"));
  assert.throws(() => launchdProposal(f.bridge, {
    nodePath: "/approved/runtime/node", bridgePath: "/tmp/unreviewed.mjs", configPath: f.configFile,
  }), /approved_candidate/);
});

test("prepared service consumes a real signed inbox job and stops without replay", async t => {
  const f = fixture(t);
  submitHubJob(f.bridge, f.ticket(), f.input);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1000);
  try { await serveInbox(f.bridge, controller.signal); } finally { clearTimeout(timer); }
  assert.equal(collectHubReceipts(f.bridge).receipts[0].terminal.body.phase, "completed");
  assert.deepEqual(fs.readdirSync(path.join(f.config.stateRoot, "jobs")), ["job-a"]);
});

test("reconciliation refuses a live or reused supervisor PID without changing outcomes", async t => {
  const f = fixture(t);
  await executeTicket(f.bridge, f.ticket(), f.input);
  fs.mkdirSync(path.join(f.config.stateRoot, "run.lock"), { mode: 0o700 });
  fs.writeFileSync(path.join(f.config.stateRoot, "run.lock/owner.json"),
    canonical({ pid: process.pid }), { mode: 0o600 });
  assert.throws(() => reconcileInterrupted(f.bridge), /active_or_reused_pid_requires_review/);
  assert.equal(collectHubReceipts(f.bridge).receipts[0].terminal.body.phase, "completed");
});

function binding(f) {
  return { ownerId: f.config.ownerId, projectId: 1, workspaceId: f.config.workspaceId,
    nodeId: f.config.nodeId, configFile: f.configFile, configHash: f.pin };
}
test("live projection reads genuine signed results without accessing a private key", async t => {
  const f = fixture(t);
  await executeTicket(f.bridge, f.ticket(), f.input);
  fs.unlinkSync(f.config.nodePrivateKeyFile);
  const result = readBridgeProjection(binding(f), Date.now(), f.root);
  assert.equal(result.state, "available");
  assert.equal(result.jobs[0].phase, "completed");
  assert.equal(result.jobs[0].signatureVerified, true);
  assert.equal(result.jobs[0].encodedBytes, collectHubReceipts(f.bridge).receipts[0].terminal.body.result.encodedBytes);
  const serialized = JSON.stringify(result);
  assert.ok(!serialized.includes(f.configFile));
  assert.ok(!serialized.includes("PRIVATE KEY"));
  assert.ok(!serialized.includes(f.input.toString()));
});
test("queued, expired and revoked approvals remain distinct from execution", t => {
  const f = fixture(t), ticket = f.ticket();
  submitHubJob(f.bridge, ticket, f.input);
  let result = readBridgeProjection(binding(f), Date.now(), f.root);
  assert.equal(result.jobs[0].phase, "queued");
  assert.equal(result.jobs[0].receiptHash, null);
  result = readBridgeProjection(binding(f), Date.parse(ticket.body.expiresAt) + 1, f.root);
  assert.equal(result.jobs[0].phase, "expired");
  fs.writeFileSync(path.join(f.config.stateRoot, "revoked/job-a"), "", { mode: 0o600 });
  assert.equal(readBridgeProjection(binding(f), Date.now(), f.root).jobs[0].phase, "denied");
});
test("operator registry requires both current owner and project; one bad bridge does not hide others", async t => {
  const f = fixture(t);
  await executeTicket(f.bridge, f.ticket(), f.input);
  const record = { schema: "gp.rtos.hub.bindings.v1", bindings: [binding(f)] };
  const registry = path.join(f.root, "bindings.json");
  fs.writeFileSync(registry, canonical(record), { mode: 0o600 });
  const options = { registry, home: f.root };
  assert.equal(readOwnedNativeResults("other-owner", [1], options).status, "unconfigured");
  assert.equal(readOwnedNativeResults(f.config.ownerId, [2], options).status, "unconfigured");
  assert.equal(readOwnedNativeResults(f.config.ownerId, [1], options).bridges[0].jobs[0].phase, "completed");
  fs.writeFileSync(registry, canonical({ schema: record.schema, bindings: [
    { ...binding(f), nodeId: "broken-node", configHash: "0".repeat(64) }, binding(f),
  ] }));
  const independent = readOwnedNativeResults(f.config.ownerId, [1], options);
  assert.equal(independent.bridges[0].state, "integrity_error");
  assert.equal(independent.bridges[1].jobs[0].phase, "completed");
  const p = path.join(f.config.stateRoot, "jobs/job-a/terminal.json");
  const forged = JSON.parse(fs.readFileSync(p)); forged.body.phase = "completed";
  forged.body.result.inputSha256 = "0".repeat(64);
  fs.writeFileSync(p, canonical(forged));
  const bad = readOwnedNativeResults(f.config.ownerId, [1], options);
  assert.equal(bad.bridges[0].state, "integrity_error");
  assert.deepEqual(bad.bridges[0].jobs, []);
});
test("accepted without terminal and signed interruption never appear completed", async t => {
  const f = fixture(t);
  await executeTicket(f.bridge, f.ticket(), f.input);
  fs.unlinkSync(path.join(f.config.stateRoot, "jobs/job-a/terminal.json"));
  assert.equal(readBridgeProjection(binding(f), Date.now(), f.root).jobs[0].phase, "accepted");
  reconcileInterrupted(f.bridge);
  const projection = readBridgeProjection(binding(f), Date.now(), f.root);
  assert.equal(projection.state, "quarantined");
  assert.equal(projection.jobs[0].phase, "interrupted");
  assert.equal(projection.jobs[0].processTerminationVerified, false);
});
test("signed denials have no invented payload or completion data", async t => {
  const f = fixture(t);
  await assert.rejects(executeTicket(f.bridge, f.ticket({ projectId: "wrong" }), f.input));
  const job = readBridgeProjection(binding(f), Date.now(), f.root).jobs[0];
  assert.equal(job.phase, "denied");
  assert.equal(job.inputSha256, null);
  assert.equal(job.encodedBytes, null);
});
