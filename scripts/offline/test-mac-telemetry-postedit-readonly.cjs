"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { collect } = require("./mac-telemetry-postedit-readonly.cjs");
const { collect: inspectSettings } = require("./mac-nucleus-settings-readonly.cjs");
const { candidate, LIFECYCLE_FILES } = require("./mac-telemetry-activation-preflight.cjs");
const { backup } = require("./mac-telemetry-recovery-backup.cjs");
const renderer = require("./render-mac-telemetry-postedit-readonly.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const preview = { status: "PREVIEW", eligible: true, ownedSupervisorCount: 1, ownedProcessCount: 65,
  unownedConfiguredListenerCount: 0, startupServices: [{ label: "com.guardianposse.hub", loaded: true }] };
const response = (role, extra = {}, status = 200) => new Response(JSON.stringify({
  ok: true, mode: role, nodeId: `hub-${role}`, telemetryMirror: null, ...extra,
}), { status, headers: { "content-type": "application/json" } });
async function fixture(run) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-postedit-readonly-"));
  const root = path.join(home, "runtime"), lifecycleHashes = {}, pins = {};
  const create = file => fs.mkdirSync(file, { recursive: true, mode: 0o700 });
  create(path.join(home, "Library/LaunchAgents")); create(path.join(root, "scripts/offline"));
  const telemetry = path.join(home, "Library/Application Support/GuardianPosse/Telemetry"), mirrorRoot = path.join(telemetry, "mirrors");
  create(telemetry);
  const launcherFile = path.join(root, "scripts/offline/start.sh");
  const original = fs.readFileSync(path.join(__dirname, "start.sh"), "utf8");
  fs.writeFileSync(launcherFile, original, { mode: 0o755 });
  for (const file of LIFECYCLE_FILES) {
    const target = path.join(root, file); create(path.dirname(target));
    const bytes = fs.readFileSync(path.resolve(__dirname, "../..", file));
    fs.writeFileSync(target, bytes, { mode: 0o600 }); lifecycleHashes[file] = hash(bytes);
  }
  const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
  fs.writeFileSync(plist, "PRIVATE_PLIST", { mode: 0o644 });
  fs.writeFileSync(path.join(root, ".env.offline"), "PORT=18080\nDATABASE_URL=PRIVATE_SETTINGS\n", { mode: 0o600 });
  for (const role of ["encoder", "decoder"]) {
    const credentials = path.join(root, ".nucleus/credentials", role), roleRoot = path.join(mirrorRoot, role);
    const journal = path.join(roleRoot, "journal"); create(credentials); create(journal);
    const { publicKey } = crypto.generateKeyPairSync("ed25519");
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    pins[role] = hash(publicKey.export({ type: "spki", format: "der" }));
    for (const [name, bytes] of Object.entries({
      "public-key.pem": pem,
      "enrollment-request.json": JSON.stringify({ mode: role, nodeId: `hub-${role}`,
        credentialId: "PRIVATE_CREDENTIAL_" + role, publicKeyPem: pem, fingerprint: pins[role] }),
      "credential-state.json": "PRIVATE_STATE", "offline-queue.key": "PRIVATE_KEY", "offline-queue.enc": "PRIVATE_QUEUE",
    })) fs.writeFileSync(path.join(credentials, name), bytes, { mode: 0o600 });
    fs.writeFileSync(path.join(roleRoot, "mirror-config.json"), JSON.stringify({ version: 1, destination: "https://kojieai.com",
      nodeId: `hub-${role}`, credentialId: "PRIVATE_CREDENTIAL_" + role, journalDirectory: journal, maxEvents: 1000 }), { mode: 0o600 });
    for (const name of ["queue.key", "events.enc"]) fs.writeFileSync(path.join(journal, name), "PRIVATE_JOURNAL", { mode: 0o600 });
  }
  const loadLifecycle = async () => ({
    execute: async opts => { assert.deepEqual(opts, { action: "status", root }); return preview; },
    inspectAgents: () => {
      const st = fs.statSync(plist);
      return [{ label: "com.guardianposse.hub", file: plist, digest: hash("PRIVATE_PLIST"), dev: st.dev, ino: st.ino, loaded: true }];
    },
  });
  const calls = [], options = { home, runtimeRoot: root, lifecycleHashes, pins, expectedStartHash: hash(original),
    expectedPlistHash: hash("PRIVATE_PLIST"), expectedEditedHash: hash(candidate(original, mirrorRoot, hash(original))),
    host: { platform: "darwin", arch: "arm64", uid: process.getuid(), node: 22 },
    settingsInspector: opts => inspectSettings({ ...opts, discover: () => "{}" }), loadLifecycle,
    fetchImpl: async (url, opts) => {
      calls.push(url); assert.equal(opts.method, "GET"); assert.equal(opts.credentials, "omit");
      assert.equal(opts.redirect, "error"); assert.equal(opts.headers.Accept, "application/json");
      assert.deepEqual(Object.keys(opts.headers), ["Accept"]);
      return response(url.includes(":7340") ? "encoder" : "decoder");
    } };
  try {
    const baseline = await backup({ ...options, rehearsal: async () => ({ status: "READ_ONLY_ACTIVATION_PREFLIGHT", blockers: [] }) });
    assert.equal(baseline.backupVerified, true, JSON.stringify(baseline));
    fs.writeFileSync(launcherFile, candidate(original, mirrorRoot, hash(original)));
    await run({ home, root, telemetry, mirrorRoot, launcherFile, plist, options, calls,
      recovery: path.join(telemetry, "activation", baseline.recoveryId) });
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
}
test("post-edit observation verifies recovery and source while distinguishing not-configured reports from activation", () => fixture(async f => {
  const result = await collect(f.options);
  assert.equal(result.status, "READ_ONLY_POST_EDIT_OBSERVATION", JSON.stringify(result));
  assert.deepEqual(result.blockers, []); assert.equal(result.launcher.sha256, f.options.expectedEditedHash);
  assert.equal(result.publishers.length, 2);
  assert.ok(result.publishers.every(row => row.runtimeMirrorObservation === "REPORTED_NOT_CONFIGURED"));
  assert.equal(f.calls.length, 4);
  assert.equal(result.restartHistory, "NOT_DETERMINABLE_WITHOUT_RETAINED_PROCESS_BASELINE");
  for (const flag of ["filesWritten", "servicesChanged", "launcherChanged", "keychainAccessed", "privateCredentialContentsRead",
    "journalContentsRead", "hostedRequestsMade", "telemetrySent", "activationAuthorized", "productionReady"]) assert.equal(result[flag], false);
  for (const secret of [f.home, "PRIVATE_SETTINGS", "PRIVATE_PLIST", "PRIVATE_CREDENTIAL", "PRIVATE_JOURNAL", "PRIVATE_STATE"])
    assert.ok(!JSON.stringify(result).includes(secret));
}));
test("configured self-reports and present writer locks stay observations, not signer, lock-owner or hosted proof", () => fixture(async f => {
  fs.mkdirSync(path.join(f.mirrorRoot, "encoder/journal/writer.lock"), { mode: 0o700 });
  f.options.fetchImpl = async url => response(url.includes(":7340") ? "encoder" : "decoder", { telemetryMirror: {
    destination: "https://kojieai.com", state: "accepted", acceptance: "receiver-acknowledgement-only", queuedEvents: 0,
    accepted: { heartbeat: 3, receipt: 1 }, issued: { heartbeat: 3, receipt: 1 }, lastAcknowledgedAt: new Date().toISOString(), errorCode: null,
  } });
  const result = await collect(f.options);
  assert.deepEqual(result.blockers, []);
  assert.ok(result.publishers.every(row => row.runtimeMirrorObservation === "REPORTED_CONFIGURED_NOT_DELIVERY_PROOF"));
  assert.equal(result.journals[0].lock, "WRITER_LOCK_PRESENT_NOT_OWNERSHIP_OR_LIVENESS_PROOF");
  assert.equal(result.hostedDeliveryVerification, "NOT_PERFORMED");
}));
test("bad host refuses before any filesystem access", async () => {
  const lstat = fs.lstatSync; fs.lstatSync = () => assert.fail("filesystem accessed");
  try { assert.equal((await collect({ host: { platform: "linux" } })).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED"); }
  finally { fs.lstatSync = lstat; }
});
test("drift, unsafe metadata and lifecycle ownership failures prevent HTTP requests", async () => {
  for (const change of [
    f => fs.appendFileSync(f.launcherFile, "CHANGED"),
    f => fs.appendFileSync(f.plist, "CHANGED"),
    f => fs.writeFileSync(path.join(f.recovery, "start.original.sh"), "CHANGED"),
    f => fs.writeFileSync(path.join(f.recovery, "recovery.json"), "{}"),
    f => fs.chmodSync(f.launcherFile, 0o700),
    f => fs.chmodSync(f.recovery, 0o755),
    f => fs.chmodSync(path.join(f.mirrorRoot, "encoder/mirror-config.json"), 0o644),
    f => fs.appendFileSync(path.join(f.root, LIFECYCLE_FILES[2]), "CHANGED"),
    f => { delete f.options.lifecycleHashes[LIFECYCLE_FILES[0]]; },
    f => fs.mkdirSync(path.join(f.root, ".nucleus/hub-control/operation.lock"), { recursive: true, mode: 0o700 }),
    f => { f.options.loadLifecycle = async () => ({ execute: async () => ({ ...preview, unownedConfiguredListenerCount: 1 }) }); },
    f => { f.options.pins.encoder = "0".repeat(64); },
    f => fs.linkSync(path.join(f.mirrorRoot, "encoder/journal/queue.key"), path.join(f.root, "extra")),
  ]) await fixture(async f => {
    change(f); const result = await collect(f.options);
    assert.equal(result.status, "STOPPED_READ_ONLY_POST_EDIT", JSON.stringify(result)); assert.equal(f.calls.length, 0);
  });
});
test("source graph mismatch prevents import of an unverified installed controller", () => fixture(async f => {
  fs.appendFileSync(path.join(f.root, LIFECYCLE_FILES[4]), "CHANGED");
  f.options.loadLifecycle = async () => assert.fail("unverified import");
  assert.equal((await collect(f.options)).reason, "INSTALLED_LIFECYCLE_REQUIRES_REVIEW");
}));
test("source mode changing during local status reads prevents a clean result", () => fixture(async f => {
  const fetch = f.options.fetchImpl; let count = 0;
  f.options.fetchImpl = async (...args) => {
    if (++count === 2) fs.chmodSync(f.plist, 0o600);
    return fetch(...args);
  };
  assert.equal((await collect(f.options)).reason, "SOURCE_CHANGED_DURING_OBSERVATION");
}));
test("authorization, wrong nodes, malformed mirror and unknown endpoints remain explicit gaps", async () => {
  for (const reply of [
    role => response(role, {}, 401),
    role => response(role, { nodeId: "ANOTHER_NODE" }),
    role => response(role, { telemetryMirror: { destination: "https://private.invalid" } }),
  ]) await fixture(async f => {
    f.options.fetchImpl = async url => reply(url.includes(":7340") ? "encoder" : "decoder");
    const result = await collect(f.options);
    assert.equal(result.status, "READ_ONLY_POST_EDIT_OBSERVATION"); assert.ok(result.blockers.length > 0);
    assert.equal(result.productionReady, false); assert.ok(!JSON.stringify(result).includes("private.invalid"));
  });
});
test("valid mirror status pointing to a different destination is not accepted as the reviewed hosted mirror", () => fixture(async f => {
  f.options.fetchImpl = async url => response(url.includes(":7340") ? "encoder" : "decoder", { telemetryMirror: {
    destination: "https://different.invalid", state: "idle", acceptance: "receiver-acknowledgement-only", queuedEvents: 0,
    accepted: { heartbeat: 0, receipt: 0 }, issued: { heartbeat: 0, receipt: 0 }, lastAcknowledgedAt: null, errorCode: null,
  } });
  const result = await collect(f.options);
  assert.deepEqual(result.blockers, ["ENCODER_MIRROR_DESTINATION_MISMATCH", "DECODER_MIRROR_DESTINATION_MISMATCH"]);
}));
test("observation forbids every filesystem mutation and private runtime-content open", () => fixture(async f => {
  const saved = {};
  for (const name of ["writeFileSync", "appendFileSync", "mkdirSync", "renameSync", "unlinkSync", "rmSync",
    "chmodSync", "chownSync", "fchmodSync", "fchownSync", "copyFileSync", "truncateSync"]) {
    saved[name] = fs[name]; fs[name] = () => assert.fail("mutation: " + name);
  }
  const open = fs.openSync;
  fs.openSync = (file, flags, ...args) => {
    assert.equal(flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT), 0);
    assert.ok(!/credential-state|offline-queue|queue\.key|events\.enc/.test(String(file)));
    return open(file, flags, ...args);
  };
  let result;
  try { result = await collect(f.options); } finally { Object.assign(fs, saved); fs.openSync = open; }
  assert.equal(result.status, "READ_ONLY_POST_EDIT_OBSERVATION", JSON.stringify(result));
}));
test("one-phase handoff has exact copied bytes and no edit/backup/repair commands", () => {
  const html = renderer.render(), command = renderer.build().command;
  assert.equal((html.match(/<button /g) || []).length, 1);
  const encoded = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];
  const decoded = encoded.replace(/&(amp|lt|gt|quot|#39);/g, (_, key) =>
    ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[key]);
  assert.equal(decoded, command);
  assert.ok(command.split("\n")[0].includes("GP_MAC_POST_EDIT_READ_ONLY"));
  assert.ok(!html.includes("GP_MAC_LAUNCHER_EDIT_ONLY")); assert.ok(!html.includes("GP_MAC_RECOVERY_BACKUP_ONLY"));
  assert.equal(cp.spawnSync("/bin/bash", ["-n"], { input: decoded }).status, 0);
  assert.ok(renderer.instructions().includes(command));
});
test("actual non-Mac command refuses without stderr or mutation", () => {
  if (process.platform === "darwin" && process.arch === "arm64") return;
  const result = cp.spawnSync("/bin/bash", ["-c", renderer.build().command], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
});
test("exact stdin loader runs native fixture with real settings/parser and four mocked local reads", () => fixture(async f => {
  const vm = require("node:vm"), command = renderer.build().command;
  let body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  body = body.replace("postedit.exports.collect({lifecycleHashes:",
    `postedit.exports.collect({expectedStartHash:${JSON.stringify(f.options.expectedStartHash)},` +
    `expectedEditedHash:${JSON.stringify(f.options.expectedEditedHash)},expectedPlistHash:${JSON.stringify(f.options.expectedPlistHash)},` +
    `pins:${JSON.stringify(f.options.pins)},settingsInspector:opts=>settings.exports.collect({...opts,discover:()=>"{}"}),` +
    `loadLifecycle:async()=>({execute:async opts=>{if(opts.action!=="status"||opts.apply)throw Error("APPLY_REFUSED");return ${JSON.stringify(preview)};}}),lifecycleHashes:`);
  const output = [];
  await vm.runInNewContext(body, {
    require(name) {
      if (name === "node:os") return { homedir: () => f.home };
      if (name === "node:child_process") return { execFileSync(file, args) {
        assert.equal(file, "/usr/bin/plutil"); assert.equal(args[1], "WorkingDirectory"); return f.root;
      } };
      assert.ok(["node:fs", "node:path", "node:crypto", "node:url", "node:http", "node:https"].includes(name), name);
      return require(name);
    },
    fetch: f.options.fetchImpl, Buffer, URL, AbortSignal,
    process: { platform: "darwin", arch: "arm64", getuid: () => process.getuid(), versions: { node: "22.0.0" } },
    console: { log: text => output.push(text) },
  });
  assert.equal(output.length, 1);
  const result = JSON.parse(output[0]);
  assert.equal(result.status, "READ_ONLY_POST_EDIT_OBSERVATION", output[0]); assert.deepEqual(result.blockers, []);
  assert.equal(f.calls.length, 4); assert.ok(!output[0].includes(f.home));
}));

function baselineOptions(f, mutate = () => {}) {
  const supervisor = { pid: 10001, ppid: 1, uid: process.getuid(), birth: "Mon Nov 9 12:00:00 2026",
    state: "S", executable: f.root + "/PRIVATE_COMMAND" };
  const job = { ...supervisor, pid: 10002 };
  let inventories = 0;
  const snapshot = () => {
    const rows = Array.from({ length: 65 }, (_, i) => ({ ...supervisor, pid: 10001 + i }));
    rows[1] = { ...job };
    const state = { supervisors: [rows[0]], agents: [{ label: "com.guardianposse.hub", loaded: true, identity: rows[1] }],
      members: new Map(rows.map(row => [row.pid, row])), unknownListeners: [] };
    mutate(state, ++inventories); return state;
  };
  const commands = [];
  return { commands, options: {
    home: f.home, lifecycleHashes: f.options.lifecycleHashes, host: f.options.host, posteditOptions: f.options,
    clock: () => 1794247200000,
    run: (file, args) => {
      commands.push([file, args]); assert.equal(file, "/usr/sbin/sysctl"); assert.equal(args[0], "-n");
      assert.ok(["kern.bootsessionuuid", "kern.boottime"].includes(args[1]));
      return args[1] === "kern.bootsessionuuid" ? "12345678-abcd-1234-abcd-123456789abc" :
        "{ sec = 1794240000, usec = 0 } Mon Nov 9 2026";
    },
    loadLifecycle: async file => ({ inventory: snapshot, execute: (await f.options.loadLifecycle(file)).execute }),
  } };
}
test("reboot baseline uses the real post-edit gate and static graph, retains only hashed process/boot bindings and writes nothing", () => fixture(async f => {
  const recorder = require("./mac-telemetry-reboot-baseline.cjs"), input = baselineOptions(f);
  const saved = {};
  for (const name of ["writeFileSync", "appendFileSync", "mkdirSync", "renameSync", "unlinkSync", "rmSync",
    "chmodSync", "chownSync", "fchmodSync", "fchownSync", "copyFileSync", "truncateSync"]) {
    saved[name] = fs[name]; fs[name] = () => assert.fail("mutation: " + name);
  }
  const open = fs.openSync;
  fs.openSync = (file, flags, ...args) => {
    assert.equal(flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT), 0);
    assert.ok(!/credential-state|offline-queue|queue\.key|events\.enc/.test(String(file)));
    return open(file, flags, ...args);
  };
  let result;
  try { result = await recorder.collect(input.options); }
  finally { Object.assign(fs, saved); fs.openSync = open; }
  assert.equal(result.status, "READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE", JSON.stringify(result));
  assert.equal(result.processes.ownedProcessCount, 65);
  assert.equal(result.memberSetChangedDuringObservation, false);
  assert.equal(result.boot.uptimeSeconds, 7200);
  assert.deepEqual(result.publicFingerprints, f.options.pins);
  assert.equal(input.commands.length, 4); assert.equal(f.calls.length, 4);
  for (const field of ["filesWritten", "servicesChanged", "keychainAccessed", "privateCredentialContentsRead", "journalContentsRead",
    "hostedRequestsMade", "telemetrySent", "restartAuthorized", "rebootAuthorized", "outageAuthorized", "productionReady"])
    assert.equal(result[field], false, field);
  for (const secret of [f.home, "PRIVATE_SETTINGS", "PRIVATE_CREDENTIAL", "PRIVATE_COMMAND", "PRIVATE_JOURNAL", "PRIVATE_STATE",
    "12345678-abcd-1234-abcd-123456789abc", "Mon Nov 9 12:00:00 2026"])
    assert.ok(!JSON.stringify(result).includes(secret), secret);
}));
test("baseline refuses supervisor replacement but reports normal child-process churn without inventing reboot history", async () => {
  for (const critical of [true, false]) await fixture(async f => {
    const input = baselineOptions(f, (state, count) => {
      if (count === 2) state.members.get(critical ? 10001 : 10065).birth = "Mon Nov 9 12:01:00 2026";
    });
    const result = await require("./mac-telemetry-reboot-baseline.cjs").collect(input.options);
    if (critical) {
      assert.equal(result.status, "BASELINE_NOT_CAPTURED");
      assert.equal(result.reason, "SUPERVISION_CHANGED_DURING_OBSERVATION");
      assert.equal(result.processes, undefined);
    } else {
      assert.equal(result.status, "READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE");
      assert.equal(result.memberSetChangedDuringObservation, true);
    }
  });
});
test("baseline source/config drift, boot changes, clock gaps and local status blockers remain refusals", async () => {
  for (const kind of ["source", "plist", "boot", "time", "status", "missing-inventory", "throw"]) await fixture(async f => {
    const input = baselineOptions(f, (_state, count) => {
      if (count === 2 && kind === "source") fs.appendFileSync(path.join(f.root, LIFECYCLE_FILES[1]), "CHANGED");
      if (count === 2 && kind === "plist") fs.chmodSync(f.plist, 0o600);
    });
    const run = input.options.run; let reads = 0;
    if (kind === "boot") input.options.run = (file, args) =>
      ++reads === 3 ? "22345678-abcd-1234-abcd-123456789abc" : run(file, args);
    if (kind === "time") { let ticks = 0; input.options.clock = () => 1794247200000 + ticks++ * 180000; }
    if (kind === "status") f.options.fetchImpl = async () => new Response("", { status: 401 });
    if (kind === "missing-inventory") input.options.loadLifecycle = async () => ({ execute: async () => preview });
    if (kind === "throw") input.options.run = () => { throw Error("PRIVATE_COMMAND_OUTPUT"); };
    const result = await require("./mac-telemetry-reboot-baseline.cjs").collect(input.options);
    assert.equal(result.status, "BASELINE_NOT_CAPTURED", kind);
    assert.equal(result.processes, undefined); assert.equal(result.rebootAuthorized, false);
    assert.ok(!JSON.stringify(result).includes("PRIVATE_COMMAND_OUTPUT"));
  });
});
test("delivered baseline stdin loader completes against native fixtures using only sysctl reads, status inventory and four local GETs", () => fixture(async f => {
  const vm = require("node:vm"), renderer = require("./render-mac-telemetry-reboot-baseline.cjs");
  const command = renderer.build().command, input = baselineOptions(f);
  const lifecycle = await input.options.loadLifecycle(path.join(f.root, LIFECYCLE_FILES[0]));
  const execute = lifecycle.execute;
  lifecycle.execute = options => {
    assert.equal(Object.keys(options).sort().join(","), "action,root");
    return execute({ action: options.action, root: options.root });
  };
  let body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  body = body.replace("baseline.exports.collect({lifecycleHashes:",
    `baseline.exports.collect({clock:()=>1794247200000,loadLifecycle:async()=>fixtureLifecycle,posteditOptions:{` +
    `expectedStartHash:${JSON.stringify(f.options.expectedStartHash)},expectedEditedHash:${JSON.stringify(f.options.expectedEditedHash)},` +
    `expectedPlistHash:${JSON.stringify(f.options.expectedPlistHash)},pins:${JSON.stringify(f.options.pins)},` +
    `settingsInspector:opts=>settings.exports.collect({...opts,discover:()=>"{}"})},lifecycleHashes:`);
  const output = [];
  await vm.runInNewContext(body, {
    require(name) {
      if (name === "node:os") return { homedir: () => f.home };
      if (name === "node:child_process") return { execFileSync(file, args) {
        if (file === "/usr/sbin/sysctl") return input.options.run(file, args);
        assert.equal(file, "/usr/bin/plutil"); assert.equal(args[1], "WorkingDirectory"); return f.root;
      } };
      assert.ok(["node:fs", "node:path", "node:crypto", "node:url", "node:http", "node:https"].includes(name), name);
      return require(name);
    },
    fetch: f.options.fetchImpl, Buffer, URL, AbortSignal, fixtureLifecycle: lifecycle,
    process: { platform: "darwin", arch: "arm64", getuid: () => process.getuid(), versions: { node: "22.0.0" } },
    console: { log: text => output.push(text) },
  });
  assert.equal(output.length, 1);
  const result = JSON.parse(output[0]);
  assert.equal(result.status, "READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE", output[0]);
  assert.equal(result.processes.ownedProcessCount, 65);
  assert.equal(input.commands.length, 4); assert.equal(f.calls.length, 4);
  assert.ok(!output[0].includes(f.home)); assert.equal(result.rebootAuthorized, false);
}));
