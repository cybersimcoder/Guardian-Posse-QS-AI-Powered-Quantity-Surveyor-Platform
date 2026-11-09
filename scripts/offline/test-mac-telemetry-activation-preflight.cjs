"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { collect, candidate, LIFECYCLE_FILES } = require("./mac-telemetry-activation-preflight.cjs");
const { collect: inspectSettings } = require("./mac-nucleus-settings-readonly.cjs");
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
test("exact approved edit loader revalidates real preflight and existing backup on a simulated native host", () => fixture(async f => {
  const vm = require("node:vm"), cp = require("node:child_process");
  const renderer = require("./render-mac-telemetry-launcher-edit.cjs");
  const { backup } = require("./mac-telemetry-recovery-backup.cjs");
  fs.chmodSync(path.join(f.root, "scripts/offline/start.sh"), 0o755);
  const inspectAgents = () => {
    const file = path.join(f.home, "Library/LaunchAgents/com.guardianposse.hub.plist"), st = fs.statSync(file);
    return [{ label: "com.guardianposse.hub", file, loaded: true, digest: hash(fs.readFileSync(file)), dev: st.dev, ino: st.ino }];
  };
  const lifecycle = { execute: async () => preview, inspectAgents };
  const loadLifecycle = async () => lifecycle;
  const result = await backup({ ...f.options, loadLifecycle, rehearsal: opts => collect({ ...f.options, ...opts }) });
  assert.equal(result.backupVerified, true, JSON.stringify(result));
  const candidateHash = hash(candidate(f.original, f.mirrorRoot, f.options.expectedStartHash));
  const plistHash = hash("fixture");
  const command = renderer.build({ approved: true }).command;
  let body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  const moduleSource = `({execute:async()=>(${JSON.stringify(preview)}),inspectAgents:()=>{` +
    `const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");` +
    `const file=path.join(${JSON.stringify(f.home)},"Library/LaunchAgents/com.guardianposse.hub.plist");` +
    `const st=fs.statSync(file);return [{label:"com.guardianposse.hub",file,loaded:true,dev:st.dev,ino:st.ino,` +
    `digest:crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex")}];}})`;
  body = body.replace("launcherEdit.exports.edit({approval:",
    `launcherEdit.exports.edit({expectedStartHash:${JSON.stringify(f.options.expectedStartHash)},` +
    `expectedCandidateHash:${JSON.stringify(candidateHash)},expectedPlistHash:${JSON.stringify(plistHash)},` +
    `loadLifecycle:async()=>${moduleSource},rehearsal:opts=>preflight.exports.collect({...opts,` +
    `pins:${JSON.stringify(f.pins)},settingsInspector:args=>settings.exports.collect({...args,discover:()=>"{}"})}),approval:`);
  const output = [];
  await vm.runInNewContext(body, {
    require(name) {
      if (name === "node:os") return { homedir: () => f.home };
      if (name === "node:child_process") return { spawnSync: cp.spawnSync, execFileSync(file, args) {
        assert.equal(file, "/usr/bin/plutil"); assert.equal(args[1], "WorkingDirectory"); return f.root;
      } };
      assert.ok(["node:fs", "node:path", "node:crypto", "node:url", "node:http", "node:https"].includes(name), name);
      return require(name);
    },
    Buffer, URL, process: { platform: "darwin", arch: "arm64", getuid: () => process.getuid(), versions: { node: "22.0.0" } },
    console: { log: text => output.push(text) },
  });
  assert.equal(output.length, 1);
  const edited = JSON.parse(output[0]);
  assert.equal(edited.status, "LAUNCHER_EDIT_VERIFIED_NO_RESTART", output[0]);
  assert.equal(edited.installedChecksumVerified, true); assert.equal(edited.servicesChanged, false);
  assert.equal(hash(fs.readFileSync(path.join(f.root, "scripts/offline/start.sh"))), candidateHash);
  for (const secret of [f.home, "PRIVATE_STATUS", "PRIVATE_SETTINGS"]) assert.ok(!output[0].includes(secret));
}));
test("exact backup stdin loader runs real preflight on native fixture and writes only private baseline", () => fixture(async f => {
  const vm = require("node:vm");
  const renderer = require("./render-mac-telemetry-recovery-backup.cjs");
  const command = renderer.build().command;
  let body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  const moduleSource = `({execute:async()=>(${JSON.stringify(preview)}),inspectAgents:(root)=>{` +
    `const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");` +
    `const file=path.join(${JSON.stringify(f.home)},"Library/LaunchAgents/com.guardianposse.hub.plist");` +
    `const st=fs.statSync(file);return [{label:"com.guardianposse.hub",file,loaded:true,dev:st.dev,ino:st.ino,` +
    `digest:crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex")}];}})`;
  body = body.replace("recovery.exports.backup({lifecycleHashes:",
    `recovery.exports.backup({expectedStartHash:${JSON.stringify(f.options.expectedStartHash)},` +
    `loadLifecycle:async()=>${moduleSource},rehearsal:opts=>preflight.exports.collect({...opts,` +
    `pins:${JSON.stringify(f.pins)},settingsInspector:args=>settings.exports.collect({...args,discover:()=>"{}"})}),lifecycleHashes:`);
  const output = [], base = path.join(f.home, "Library/Application Support/GuardianPosse/Telemetry/activation");
  const guardedFs = new Proxy(fs, { get(target, key) {
    if (["renameSync", "unlinkSync", "rmSync", "chmodSync", "chownSync", "copyFileSync"].includes(key))
      return () => assert.fail("unexpected mutation: " + key);
    if (key === "openSync") return (file, flags, ...args) => {
      assert.ok(!/credential-state|offline-queue|queue\.key|events\.enc/.test(String(file)));
      if (flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR)) assert.ok(file.startsWith(base + path.sep));
      return fs.openSync(file, flags, ...args);
    };
    if (key === "mkdirSync") return (file, ...args) => {
      assert.ok(file === base || file.startsWith(base + path.sep)); return fs.mkdirSync(file, ...args);
    };
    return target[key];
  } });
  await vm.runInNewContext(body, {
    require(name) {
      if (name === "node:fs") return guardedFs;
      if (name === "node:os") return { homedir: () => f.home };
      if (name === "node:child_process") return { execFileSync(file, args) {
        assert.equal(file, "/usr/bin/plutil"); assert.equal(args[1], "WorkingDirectory"); return f.root;
      } };
      assert.ok(["node:path", "node:crypto", "node:url", "node:http", "node:https"].includes(name), name);
      return require(name);
    },
    Buffer, URL, process: { platform: "darwin", arch: "arm64", getuid: () => process.getuid(), versions: { node: "22.0.0" } },
    console: { log: text => output.push(text) },
  });
  assert.equal(output.length, 1);
  const result = JSON.parse(output[0]);
  assert.equal(result.status, "RECOVERY_BACKUP_VERIFIED_NOT_ACTIVATED", output[0]);
  assert.equal(result.backupVerified, true); assert.equal(result.launcherChanged, false);
  assert.equal(fs.readFileSync(path.join(f.root, "scripts/offline/start.sh"), "utf8"), f.original);
  for (const secret of [f.home, "PRIVATE_STATUS", "PRIVATE_SETTINGS"]) assert.ok(!output[0].includes(secret));
}));
const preview = { status: "PREVIEW", eligible: true, ownedSupervisorCount: 1,
  ownedProcessCount: 20, unownedConfiguredListenerCount: 0,
  startupServices: [{ label: "com.guardianposse.hub", loaded: true }] };
async function fixture(run) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-activation-plan-"));
  const root = path.join(home, "runtime"), pins = {}, lifecycleHashes = {};
  const create = dir => fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  create(path.join(home, "Library/LaunchAgents")); create(root);
  fs.writeFileSync(path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist"), "fixture", { mode: 0o600 });
  for (const file of ["scripts/offline/start.sh", ...LIFECYCLE_FILES]) {
    const target = path.join(root, file); create(path.dirname(target));
    const bytes = fs.readFileSync(path.resolve(__dirname, "../..", file));
    fs.writeFileSync(target, bytes, { mode: 0o600 });
    if (LIFECYCLE_FILES.includes(file)) lifecycleHashes[file] = hash(bytes);
  }
  const original = fs.readFileSync(path.join(root, "scripts/offline/start.sh"), "utf8");
  const mirrorRoot = path.join(home, "Library/Application Support/GuardianPosse/Telemetry/mirrors");
  for (const role of ["encoder", "decoder"]) {
    const credentials = path.join(root, ".nucleus/credentials", role);
    const roleRoot = path.join(mirrorRoot, role), journal = path.join(roleRoot, "journal");
    create(credentials); create(journal);
    const pair = crypto.generateKeyPairSync("ed25519");
    const publicKeyPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    pins[role] = hash(pair.publicKey.export({ type: "spki", format: "der" }));
    for (const [name, value] of Object.entries({
      "public-key.pem": publicKeyPem,
      "enrollment-request.json": JSON.stringify({ version: 1, nodeId: `hub-${role}`, credentialId: role,
        mode: role, publicKeyPem, fingerprint: pins[role] }),
      "credential-state.json": "PRIVATE_STATE_DO_NOT_READ",
      "offline-queue.key": "PRIMARY_QUEUE_KEY_DO_NOT_READ",
      "offline-queue.enc": "PRIMARY_QUEUE_DO_NOT_READ",
    })) fs.writeFileSync(path.join(credentials, name), value, { mode: 0o600 });
    fs.writeFileSync(path.join(roleRoot, "mirror-config.json"), JSON.stringify({
      version: 1, destination: "https://kojieai.com", nodeId: `hub-${role}`, credentialId: role,
      journalDirectory: journal, maxEvents: 1000,
    }), { mode: 0o600 });
    for (const name of ["queue.key", "events.enc"])
      fs.writeFileSync(path.join(journal, name), "PRIVATE_MIRROR_DO_NOT_READ", { mode: 0o600 });
  }
  fs.writeFileSync(path.join(root, ".env.offline"), "PORT=18080\nDATABASE_URL='PRIVATE_SETTINGS'\n", { mode: 0o600 });
  const options = { home, runtimeRoot: root, lifecycleHashes, pins, expectedStartHash: hash(original),
    host: { platform: "darwin", arch: "arm64", uid: process.getuid(), node: 22 },
    settingsInspector: opts => inspectSettings({ ...opts, discover: () => "{}" }),
    loadLifecycle: async file => ({ execute: async args => {
      assert.equal(file, path.join(root, LIFECYCLE_FILES[0]));
      assert.equal(args.action, "status"); assert.equal(args.apply, undefined); assert.equal(args.root, root);
      return { ...preview, root, privateField: "PRIVATE_STATUS" };
    } }),
  };
  try { await run({ home, root, mirrorRoot, original, options, pins, lifecycleHashes }); }
  finally { fs.rmSync(home, { recursive: true, force: true }); }
}
test("candidate preserves all original bytes except one role-local export and remains valid Bash", () => fixture(async f => {
  const changed = candidate(f.original, f.mirrorRoot, f.options.expectedStartHash);
  const extra = changed.split("\n").filter(line => !f.original.split("\n").includes(line));
  assert.equal(extra.length, 1); assert.ok(extra[0].includes('NUCLEUS_TELEMETRY_MIRROR_CONFIG='));
  assert.equal(changed.replace(extra[0] + "\n", ""), f.original);
  const cp = require("node:child_process");
  const quoted = candidate(f.original, "/Users/operator/O'Brien/mirrors", f.options.expectedStartHash);
  assert.equal(cp.spawnSync("/bin/bash", ["-n"], { input: quoted }).status, 0);
}));
test("clean status preview remains unauthorized and returns no private values or paths", () => fixture(async f => {
  const result = await collect(f.options);
  assert.equal(result.status, "READ_ONLY_ACTIVATION_PREFLIGHT", JSON.stringify(result));
  assert.deepEqual(result.blockers, []);
  assert.equal(result.activationAuthorized, false); assert.equal(result.backupCreated, false);
  assert.equal(result.sourceFiles.length, 5); assert.equal(result.supervision.eligibleStopPreview, true);
  for (const secret of [f.home, "PRIVATE_STATE", "PRIVATE_MIRROR", "PRIVATE_SETTINGS", "PRIVATE_STATUS"])
    assert.ok(!JSON.stringify(result).includes(secret));
}));
test("source drift enumerates the graph but never imports an unverified lifecycle controller", () => fixture(async f => {
  fs.appendFileSync(path.join(f.root, LIFECYCLE_FILES[4]), "\n// changed");
  f.options.loadLifecycle = async () => assert.fail("unverified import");
  const result = await collect(f.options);
  assert.equal(result.sourceFiles.length, 5);
  assert.equal(result.sourceFiles[4].state, "DIFFERENT_BYTES");
  assert.ok(result.blockers.includes("INSTALLED_LIFECYCLE_REQUIRES_REVIEW"));
}));
test("writer lock, changed configuration and unknown listeners block activation without repairs", () => fixture(async f => {
  const lock = path.join(f.mirrorRoot, "encoder/journal/writer.lock");
  fs.writeFileSync(lock, "PRESERVE", { mode: 0o600 });
  assert.ok((await collect(f.options)).blockers.includes("JOURNAL_WRITER_LOCK_PRESENT"));
  assert.equal(fs.readFileSync(lock, "utf8"), "PRESERVE");
  fs.unlinkSync(lock);
  f.options.loadLifecycle = async () => ({ execute: async () => ({
    ...preview, eligible: false, unownedConfiguredListenerCount: 1,
  }) });
  assert.ok((await collect(f.options)).blockers.includes("OWNED_SUPERVISION_OR_LISTENER_BINDING_UNVERIFIED"));
  const config = path.join(f.mirrorRoot, "decoder/mirror-config.json");
  const data = JSON.parse(fs.readFileSync(config)); data.destination = "https://other.invalid";
  fs.writeFileSync(config, JSON.stringify(data));
  assert.ok((await collect(f.options)).blockers.includes("MIRROR_CONFIGURATION_CHANGED"));
}));
test("private state, queue and journal contents are not opened and no file is written", () => fixture(async f => {
  const open = fs.openSync, write = fs.writeFileSync;
  fs.openSync = function(file, ...args) {
    assert.ok(!/credential-state|offline-queue|queue\.key|events\.enc/.test(String(file)));
    return open.call(this, file, ...args);
  };
  fs.writeFileSync = () => assert.fail("read-only rehearsal attempted write");
  try { assert.deepEqual((await collect(f.options)).blockers, []); }
  finally { fs.openSync = open; fs.writeFileSync = write; }
}));
test("changed launcher and unrecognized native controller report sanitized blockers", () => fixture(async f => {
  f.options.loadLifecycle = async () => ({ execute: async () => { throw Error("LIVE_SERVICE_RUNTIME_BINDING_UNVERIFIED"); } });
  const result = await collect(f.options);
  assert.equal(result.reason, "LIVE_SERVICE_RUNTIME_BINDING_UNVERIFIED");
  fs.appendFileSync(path.join(f.root, "scripts/offline/start.sh"), "\n# changed");
  assert.equal((await collect(f.options)).reason, "INSTALLED_LAUNCHER_CHANGED");
}));
test("packaged command refuses a non-Mac host without side effects", () => {
  if (process.platform === "darwin" && process.arch === "arm64" && process.getuid() > 0) return;
  const cp = require("node:child_process"), renderer = require("./render-mac-telemetry-activation.cjs");
  const command = renderer.build().command;
  const result = cp.spawnSync("/bin/bash", ["-c", command], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
  assert.ok(renderer.instructions().includes(command));
  assert.ok(renderer.render().includes("Copy read-only activation preflight"));
});
test("after-repair one-step handoff contains the exact read-only command and no repair command", () => {
  const renderer = require("./render-mac-telemetry-activation.cjs");
  const html = renderer.renderReadOnly(), command = renderer.build().command;
  assert.equal((html.match(/<button\b/g) || []).length, 1);
  assert.equal((html.match(/<textarea\b/g) || []).length, 1);
  assert.ok(html.includes("Copy READ-ONLY preflight"));
  assert.ok(html.includes("gp.mac.telemetry.activation-preflight.v1"));
  assert.ok(!html.includes("GP_MAC_LISTENER_PARSER_REPAIR"));
  assert.ok(!html.includes("repair.exports.repair"));
  const encoded = command.replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  assert.equal(html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1], encoded);
});
test("delivered stdin loader succeeds with simulated native reads and status without writes or private output", () => fixture(async f => {
  const vm = require("node:vm"), renderer = require("./render-mac-telemetry-activation.cjs");
  const command = renderer.build().command;
  let body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  body = body.replace("preflight.exports.collect({lifecycleHashes:",
    `preflight.exports.collect({expectedStartHash:${JSON.stringify(f.options.expectedStartHash)},` +
    `pins:${JSON.stringify(f.pins)},loadLifecycle:async()=>({execute:async(args)=>{` +
    `if(args.action!=="status"||args.apply)throw Error("MUTATION_NOT_ALLOWED");` +
    `return ${JSON.stringify({ ...preview, privateField: "PRIVATE_STATUS" })};}}),lifecycleHashes:`);
  const output = [];
  const readOnlyFs = new Proxy(fs, { get(target, key) {
    if (/^(?:write|append|unlink|mkdir|rmdir|rm|rename|chmod|chown|truncate|copy|symlink|link)/.test(String(key)))
      return () => assert.fail("rehearsal attempted mutation");
    if (key === "openSync") return (file, ...args) => {
      assert.ok(!/credential-state|offline-queue|queue\.key|events\.enc/.test(String(file)));
      return fs.openSync(file, ...args);
    };
    return target[key];
  } });
  await vm.runInNewContext(body, {
    require(name) {
      if (name === "node:fs") return readOnlyFs;
      if (name === "node:path") return path;
      if (name === "node:crypto") return crypto;
      if (name === "node:url") return require("node:url");
      if (name === "node:os") return { homedir: () => f.home };
      if (name === "node:child_process") return { execFileSync(file, args) {
        assert.equal(file, "/usr/bin/plutil");
        if (args[1] === "WorkingDirectory") return f.root;
        if (args[1] === "EnvironmentVariables") return "{}";
        assert.fail("unexpected native query");
      } };
      assert.fail("unexpected dependency");
    },
    process: { platform: "darwin", arch: "arm64", getuid: () => process.getuid(), versions: { node: "22.0.0" } },
    Buffer,
    console: { log: text => output.push(text) },
  });
  assert.equal(output.length, 1);
  assert.deepEqual(JSON.parse(output[0]).blockers, []);
  assert.equal(JSON.parse(output[0]).activationAuthorized, false);
  for (const secret of [f.home, "PRIVATE_STATUS", "PRIVATE_SETTINGS"]) assert.ok(!output[0].includes(secret));
}));
