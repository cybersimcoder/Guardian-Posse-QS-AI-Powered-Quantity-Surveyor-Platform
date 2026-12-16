"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawn, spawnSync } = require("node:child_process");
const { MARKER, EFFECTS, digest, validateContract, buildEnvironment, assertEnvironment,
  verifyDatabaseObservation, evaluateReadiness } = require("./acceptance/contract.cjs");
const { renderProfileIntent, nativeAdmissionStatus, refuseNativeExecution } = require("./acceptance/profile.cjs");
const { claimAttempt, classifyCompletion } = require("./acceptance/attempt.cjs");
const { SOURCE_COMMIT, INPUTS, GUARD, prepareSourceOverlay } = require("./acceptance/source-overlay.cjs");
const { main } = require("./acceptance/cli.cjs");
const NOW = Date.parse("2026-11-05T23:00:00.000Z");
function fixture(t) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "acceptance-fixture.")));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const runRoot = path.join(home, "GuardianPosseHub-acceptance.abc123"), state = path.join(runRoot, "state");
  fs.mkdirSync(state, { recursive: true, mode: 0o700 });
  const uid = process.getuid() || 1000;
  if (process.getuid() === 0) for (const p of [home, runRoot, state]) fs.chownSync(p, uid, process.getgid());
  const manifest = { schema: "gp.mac.acceptance-contract.v1", runId: "fixture-test-run",
    sourceCommit: "a".repeat(40), sourceInventorySha256: "b".repeat(64), artifactInventorySha256: "c".repeat(64),
    issuedAt: new Date(NOW - 1000).toISOString(), expiresAt: new Date(NOW + 60000).toISOString(), attemptLimit: 1,
    runRoot, ports: { api: 28080, ui: 25173, database: 25432 },
    database: { host: "127.0.0.1", port: 25432, name: "gp_acceptance_fixture_test_run", role: "gp_acceptance_fixture_test_run" },
    effects: Object.fromEntries(EFFECTS.map(name => [name, false])) };
  const options = { home, now: NOW, listeners: { status: "OBSERVED", observedAt: NOW, ports: [8080, 5432] } };
  function validate(m = manifest, overrides = {}) {
    const bytes = Buffer.from(JSON.stringify(m) + "\n");
    return validateContract(bytes, { ...options, approvedDigest: digest(bytes), ...overrides });
  }
  return { home, runRoot, state, uid, manifest, options, validate };
}
test("exact contract is frozen and endpoint selection is not port reservation or native authority", t => {
  const f = fixture(t), policy = f.validate();
  assert.equal(policy.endpoints.api, "http://127.0.0.1:28080");
  assert.equal(policy.portReservation, "NOT_PERFORMED");
  assert.equal(policy.approvalMeaning, "HASH_CORRESPONDENCE_NOT_SIGNATURE");
  assert.throws(() => { policy.manifest.ports.api = 8080; }, TypeError);
  assert.throws(() => { policy.manifest.effects.relay = true; }, TypeError);
});
test("external approval mismatch, noncanonical and duplicate-key contracts refuse", t => {
  const f = fixture(t), bytes = Buffer.from(JSON.stringify(f.manifest) + "\n");
  assert.throws(() => validateContract(bytes, { ...f.options, approvedDigest: "0".repeat(64) }), /HASH_MISMATCH/);
  for (const text of [JSON.stringify(f.manifest, null, 2) + "\n",
    bytes.toString().replace('"attemptLimit":1', '"attemptLimit":2,"attemptLimit":1')]) {
    const data = Buffer.from(text);
    assert.throws(() => validateContract(data, { ...f.options, approvedDigest: digest(data) }), /NONCANONICAL/);
  }
});
test("unknown fields and self-declared qualification cannot authorize a contract", t => {
  const f = fixture(t);
  for (const field of ["nativeQualified", "force", "signed", "operatorIsAdmin"])
    assert.throws(() => f.validate({ ...f.manifest, [field]: true }), /INVALID_ACCEPTANCE_CONTRACT/);
  assert.throws(() => f.validate({ ...f.manifest, attemptLimit: 2 }), /INVALID_ACCEPTANCE_SCOPE/);
});
test("expired, future, overly long and invalid calendar scopes refuse", t => {
  const f = fixture(t);
  for (const values of [{ expiresAt: new Date(NOW).toISOString() },
    { issuedAt: new Date(NOW + 1).toISOString() }, { expiresAt: new Date(NOW + 3600000).toISOString() },
    { expiresAt: "2026-02-30T00:00:00.000Z" }])
    assert.throws(() => f.validate({ ...f.manifest, ...values }), /ACCEPTANCE_(TIME|EXPIRED)/);
});
test("working roots, traversal, operational ports, duplicate endpoints and occupied ports refuse", t => {
  const f = fixture(t);
  for (const runRoot of [f.home, path.join(f.home, "GuardianPosseHub"),
    path.join(f.home, "GuardianPosseHub-build-aaaaaaaaaaaa"), f.runRoot + "/../escape"])
    assert.throws(() => f.validate({ ...f.manifest, runRoot }), /ACCEPTANCE_(PATH|ROOT)/);
  for (const api of [8080, 5432, 11434, 5173, 18080])
    assert.throws(() => f.validate({ ...f.manifest, ports: { ...f.manifest.ports, api } }), /OPERATIONAL_PORT/);
  assert.throws(() => f.validate({ ...f.manifest, ports: { ...f.manifest.ports, ui: 28080 } }), /ENDPOINT_COLLISION/);
  assert.throws(() => f.validate(f.manifest, { listeners: { status: "OBSERVED", observedAt: NOW, ports: [28080] } }), /PORT_OCCUPIED/);
});
test("unknown, malformed and stale listener observations refuse admission prerequisites", t => {
  const f = fixture(t);
  for (const listeners of [undefined, { status: "UNKNOWN", observedAt: NOW, ports: [] },
    { status: "OBSERVED", observedAt: NOW - 30001, ports: [] },
    { status: "OBSERVED", observedAt: NOW + 1, ports: [] },
    { status: "OBSERVED", observedAt: NOW, ports: [NaN] }])
    assert.throws(() => f.validate(f.manifest, { listeners }), /LISTENERS_UNKNOWN/);
});
test("database fallback hosts, sockets, roles and names cannot enter the contract", t => {
  const f = fixture(t);
  for (const change of [{ host: "localhost" }, { host: "/tmp" }, { host: "192.168.1.1" },
    { name: "guardianposse" }, { role: "postgres" }, { port: 5432 }, { password: "PRIVATE" }])
    assert.throws(() => f.validate({ ...f.manifest, database: { ...f.manifest.database, ...change } }), /ACCEPTANCE_DATABASE/);
});
test("every external/startup effect is disabled, including schema initialization", t => {
  const f = fixture(t);
  for (const name of EFFECTS) {
    assert.throws(() => f.validate({ ...f.manifest, effects: { ...f.manifest.effects, [name]: true } }), /UNAPPROVED/);
  }
});
test("environment is newly constructed and ambient configuration or PG fallback is rejected", t => {
  const f = fixture(t), p = f.validate(), env = buildEnvironment(p);
  assert.equal(env.HUB_API_PORT, "28080"); assert.equal(env[MARKER], "1");
  assert.equal(env.HOME, path.join(f.runRoot, "state"));
  assertEnvironment(p, env);
  for (const name of ["DATABASE_URL", "PGSERVICE", "PGSERVICEFILE", "PGPASSFILE", "PGPASSWORD",
    "NODE_OPTIONS", "CLERK_SECRET_KEY", "SESSION_SECRET"])
    assert.throws(() => assertEnvironment(p, { ...env, [name]: "PRIVATE" }), /ENVIRONMENT_NOT_EXACT/);
  assert.throws(() => assertEnvironment(p, { ...env, HUB_API_PORT: "8080" }), /ENVIRONMENT_NOT_EXACT/);
});
test("JSON lookalike policies cannot call state-writing or profile/environment primitives", t => {
  const f = fixture(t), fake = JSON.parse(JSON.stringify(f.validate()));
  for (const operation of [() => buildEnvironment(fake), () => renderProfileIntent(fake, "api"),
    () => claimAttempt(fake, { uid: f.uid, now: NOW })])
    assert.throws(operation, /POLICY_NOT_VALIDATED/);
  assert.ok(!fs.existsSync(path.join(f.state, "attempt-claimed.json")));
});
test("test database observations need exact destination and cluster ownership but never grant authority", t => {
  const f = fixture(t), p = f.validate();
  const observation = { ...p.manifest.database, clusterId: "123456789012345", expectedClusterId: "123456789012345",
    ownedInstanceVerified: true };
  const r = verifyDatabaseObservation(p, observation);
  assert.equal(r.matchesExpectedTestDestination, true); assert.equal(r.nativeAuthority, false);
  for (const change of [{ host: "localhost" }, { port: 5432 }, { role: "postgres" },
    { clusterId: "999999999999999" }, { ownedInstanceVerified: false }, { ownedInstanceVerified: "yes" }])
    assert.throws(() => verifyDatabaseObservation(p, { ...observation, ...change }), /DATABASE_UNVERIFIED/);
});
test("profile intent denies by default, isolates role writes and contains only exact loopback endpoints", t => {
  const f = fixture(t), p = f.validate(), api = renderProfileIntent(p, "api"), db = renderProfileIntent(p, "database");
  assert.ok(api.profile.includes("(deny default)"));
  assert.ok(api.profile.includes('(remote tcp "127.0.0.1:25432")'));
  assert.ok(api.profile.includes('(local tcp "127.0.0.1:28080")'));
  assert.ok(!api.profile.includes('127.0.0.1:8080'));
  assert.ok(!api.profile.includes("(allow network*)"));
  assert.ok(!api.profile.includes(`(subpath "${f.home}")`));
  assert.ok(api.profile.includes(`${f.state}/api`)); assert.ok(!api.profile.includes(`${f.state}/database`));
  assert.ok(!db.profile.includes("network-outbound"));
  assert.equal(api.nativeSyntaxChecked, false); assert.equal(api.nativeEnforcementVerified, false);
  assert.equal(api.launchAuthorized, false);
  assert.throws(() => renderProfileIntent(p, "browser"), /BROWSER_SANDBOX_ADAPTER_NOT_QUALIFIED/);
});
test("atomic claims are one-use and do not start anything or delete retained evidence", t => {
  const f = fixture(t), p = f.validate(), r = claimAttempt(p, { uid: f.uid, now: NOW });
  assert.equal(r.status, "CLAIMED_NOT_EXECUTED"); assert.equal(r.nativeLaunchAuthorized, false);
  const file = path.join(f.state, "attempt-claimed.json"), before = fs.readFileSync(file);
  assert.throws(() => claimAttempt(p, { uid: f.uid, now: NOW }), /ALREADY_CLAIMED/);
  assert.ok(fs.readFileSync(file).equals(before)); assert.equal(fs.statSync(file).mode & 0o777, 0o600);
});
test("expired claims, symlinked state and existing claim symlinks refuse", t => {
  let f = fixture(t), p = f.validate();
  for (const now of [NaN, NOW - 2000, NOW + 60000])
    assert.throws(() => claimAttempt(p, { uid: f.uid, now }), /CLAIM_REFUSED/);
  fs.rmdirSync(f.state); fs.symlinkSync(f.home, f.state);
  assert.throws(() => claimAttempt(p, { uid: f.uid, now: NOW }), /UNSAFE_ACCEPTANCE_STATE/);
  f = fixture(t); p = f.validate();
  const target = path.join(f.home, "preserve"); fs.writeFileSync(target, "unchanged");
  fs.symlinkSync(target, path.join(f.state, "attempt-claimed.json"));
  assert.throws(() => claimAttempt(p, { uid: f.uid, now: NOW }), /ALREADY_CLAIMED/);
  assert.equal(fs.readFileSync(target, "utf8"), "unchanged");
});
test("competing fixture processes cannot both consume the same attempt", async t => {
  const f = fixture(t), bytes = Buffer.from(JSON.stringify(f.manifest) + "\n");
  const code = `
const {validateContract}=require(${JSON.stringify(path.join(__dirname, "acceptance/contract.cjs"))});
const {claimAttempt}=require(${JSON.stringify(path.join(__dirname, "acceptance/attempt.cjs"))});
const policy=validateContract(Buffer.from(${JSON.stringify(bytes.toString())}),${JSON.stringify({
    ...f.options, approvedDigest: digest(bytes),
  })});
try { process.stdout.write(claimAttempt(policy,${JSON.stringify({ uid: f.uid, now: NOW })}).status); }
catch(e) { process.stdout.write(e.code); }
`;
  const run = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["-e", code], {
      env: { PATH: "/usr/bin:/bin", HOME: f.home }, stdio: ["ignore", "pipe", "pipe"], timeout: 5000,
    });
    let output = ""; child.stdout.on("data", b => { output += b.toString(); });
    child.on("error", reject); child.on("close", status => {
      if (status !== 0) reject(Error("FIXTURE_CHILD_FAILED")); else resolve(output);
    });
  });
  assert.deepEqual((await Promise.all([run(), run()])).sort(),
    ["ACCEPTANCE_ATTEMPT_ALREADY_CLAIMED", "CLAIMED_NOT_EXECUTED"].sort());
});
test("an uncertain claim persistence failure never recycles the attempt", t => {
  const f = fixture(t), p = f.validate(), original = fs.fsyncSync;
  fs.fsyncSync = () => { throw Error("FIXTURE_FSYNC_FAILURE"); };
  try { assert.throws(() => claimAttempt(p, { uid: f.uid, now: NOW }), /FIXTURE_FSYNC_FAILURE/); }
  finally { fs.fsyncSync = original; }
  assert.ok(fs.existsSync(path.join(f.state, "attempt-claimed.json")));
  assert.throws(() => claimAttempt(p, { uid: f.uid, now: NOW }), /ALREADY_CLAIMED/);
});
test("IPC loss and timeout never imply group exit or retry authority", () => {
  const base = { childExited: true, outputDrained: true, groupExitVerified: false, timedOut: false, ipcLost: false };
  assert.equal(classifyCompletion(base).status, "CLEANUP_UNKNOWN");
  assert.equal(classifyCompletion({ ...base, timedOut: true }).status, "CLEANUP_UNKNOWN");
  assert.equal(classifyCompletion({ ...base, ipcLost: true }).status, "CLEANUP_UNKNOWN");
  assert.equal(classifyCompletion({ ...base, ipcLost: true, groupExitVerified: true }).status, "INTERRUPTED_GROUP_EXIT_VERIFIED");
  assert.equal(classifyCompletion({ ...base, groupExitVerified: true }).retryAuthorized, false);
});
test("bootstrap success is not readiness, and even all model booleans cannot authorize native launch", () => {
  const checks = Object.fromEntries(["graphReady", "databaseVerified", "effectsDisabled", "nativeContainment",
    "browserContainment", "dependenciesVerified", "routingVerified", "cleanupKnown"].map(k => [k, true]));
  assert.equal(evaluateReadiness({ ...checks, databaseVerified: false }).status, "NOT_READY");
  const r = evaluateReadiness(checks);
  assert.equal(r.status, "MODEL_PREREQUISITES_MATCHED_NOT_NATIVE_AUTHORITY");
  assert.equal(r.nativeLaunchAuthorized, false); assert.equal(r.productionReady, false);
  assert.throws(() => evaluateReadiness({ bootstrapHealth: true }), /INVALID_ACCEPTANCE_READINESS/);
});
test("native entry has no launch override, run fallback or JSON qualification bypass", () => {
  assert.equal(nativeAdmissionStatus().launchAuthorized, false);
  assert.throws(() => refuseNativeExecution({ nativeQualified: true }), /NOT_QUALIFIED/);
  assert.throws(() => main(["--run", "--force", "--qualified"]), /NOT_QUALIFIED/);
  const lines = []; assert.equal(main(["--status"], s => lines.push(JSON.parse(s))), 0);
  assert.equal(lines[0].applicationImported, false); assert.equal(lines[0].status, "BLOCKED");
  assert.throws(() => main([]), /STATUS_ONLY/);
});
test("candidate source overlay binds exact preimages without changing the original files", () => {
  const root = path.resolve(__dirname, "../..");
  const inputs = Object.fromEntries(Object.keys(INPUTS).map(p => [p, fs.readFileSync(path.join(root, p))]));
  const overlay = prepareSourceOverlay(inputs);
  assert.equal(Object.keys(INPUTS).length, 13);
  assert.equal(overlay.fileInventory.length, 26);
  assert.equal(Object.keys(INPUTS).filter(name => name.endsWith("vite.config.ts")).length, 11);
  assert.equal(overlay.parentSourceCommit, SOURCE_COMMIT);
  assert.match(SOURCE_COMMIT, /^[a-f0-9]{40}$/);
  assert.equal(overlay.status, "PREPARED_NOT_APPLIED_OR_QUALIFIED");
  assert.equal(overlay.runtimeIntegration, "REFUSAL_ONLY_NATIVE_ADAPTER_UNAVAILABLE");
  assert.equal(overlay.nativeLaunchAuthorized, false);
  assert.equal(overlay.productionReady, false);
  assert.equal(overlay.newSourceCommit, null);
  const expectedOutputs = Object.keys(INPUTS).flatMap(name =>
    [name, name.replace(/[^/]+$/, "acceptance-startup-refusal.ts")]).sort();
  assert.deepEqual(Object.keys(overlay.files).sort(), expectedOutputs);
  for (const [name, original] of Object.entries(inputs)) {
    const output = overlay.files[name].toString();
    assert.ok(output.startsWith(name.endsWith("vite.config.ts")
      ? 'import "./acceptance-startup-refusal";\n'
      : 'import "./acceptance-startup-refusal.js";\n'));
    assert.equal(output.slice(output.indexOf("\n") + 1), original.toString());
    assert.ok(fs.readFileSync(path.join(root, name)).equals(original));
    const guardPath = name.replace(/[^/]+$/, "acceptance-startup-refusal.ts");
    assert.equal(overlay.files[guardPath].toString(), GUARD);
  }
});
test("source overlay still rejects changed bytes or a non-buffer for every pinned input", () => {
  const root = path.resolve(__dirname, "../..");
  const inputs = Object.fromEntries(Object.keys(INPUTS).map(p => [p, fs.readFileSync(path.join(root, p))]));
  for (const [name, original] of Object.entries(inputs)) {
    assert.throws(() => prepareSourceOverlay({
      ...inputs, [name]: Buffer.concat([original, Buffer.from("\n")]),
    }), /SOURCE_HASH_MISMATCH/, name);
    assert.throws(() => prepareSourceOverlay({
      ...inputs, [name]: original.toString(),
    }), /SOURCE_HASH_MISMATCH/, name);
  }
});
test("source overlay rejects missing inputs and extra retired or unknown entries", () => {
  const root = path.resolve(__dirname, "../..");
  const inputs = Object.fromEntries(Object.keys(INPUTS).map(p => [p, fs.readFileSync(path.join(root, p))]));
  for (const name of Object.keys(INPUTS)) {
    const missing = { ...inputs };
    delete missing[name];
    assert.throws(() => prepareSourceOverlay(missing), /INPUT_SET_MISMATCH/, name);
  }
  for (const name of ["artifacts/bfs-recruiter-guide-reference/vite.config.ts", "unknown.ts"])
    assert.throws(() => prepareSourceOverlay({
      ...inputs, [name]: Buffer.from("unapproved"),
    }), /INPUT_SET_MISMATCH/, name);
});
test("real ESM fixture refuses before an imported effect for every present acceptance marker", t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "acceptance-esm-fixture.")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const sentinel = path.join(dir, "effect-observed");
  fs.writeFileSync(path.join(dir, "guard.mjs"), GUARD);
  fs.writeFileSync(path.join(dir, "effect.mjs"),
    `import fs from "node:fs";fs.writeFileSync(${JSON.stringify(sentinel)},"fixture only");\n`);
  fs.writeFileSync(path.join(dir, "entry.mjs"), 'import "./guard.mjs";import "./effect.mjs";\n');
  const base = { PATH: "/usr/bin:/bin", HOME: dir };
  for (const marker of ["", "0", "1", "qualified", '{"nativeQualified":true}']) {
    const r = spawnSync(process.execPath, [path.join(dir, "entry.mjs")],
      { env: { ...base, [MARKER]: marker }, encoding: "utf8", timeout: 5000 });
    assert.equal(r.status, 1); assert.ok(r.stderr.includes("NATIVE_ACCEPTANCE_EXECUTION_NOT_QUALIFIED"));
    assert.ok(!fs.existsSync(sentinel));
  }
  const normal = spawnSync(process.execPath, [path.join(dir, "entry.mjs")],
    { env: base, encoding: "utf8", timeout: 5000 });
  assert.equal(normal.status, 0); assert.equal(fs.readFileSync(sentinel, "utf8"), "fixture only");
});
