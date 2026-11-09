"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const { initialize, SDK_FILES } = require("./initialize-mac-telemetry-journals.cjs");
const { collect: inspectSettings } = require("./mac-nucleus-settings-readonly.cjs");
const { prepare } = require("./prepare-mac-telemetry.cjs");
async function fixture(run) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-journal-init-"));
  const root = path.join(home, "runtime"), pins = {}, keys = {}, sdkHashes = {};
  const host = { platform: "darwin", arch: "arm64", uid: process.getuid(), node: 22 };
  for (const name of ["Library", "Library/LaunchAgents", "Library/Application Support", "runtime",
    "runtime/.nucleus", "runtime/.nucleus/credentials", "runtime/.nucleus/credentials/encoder",
    "runtime/.nucleus/credentials/decoder", "runtime/lib", "runtime/lib/nucleus-sdk", "runtime/lib/nucleus-sdk/dist"])
    fs.mkdirSync(path.join(home, name), { mode: 0o700 });
  fs.writeFileSync(path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist"), "fixture", { mode: 0o600 });
  fs.writeFileSync(path.join(root, ".env.offline"), "PORT=18080\nDATABASE_URL='PRIVATE_SENTINEL'\n", { mode: 0o600 });
  for (const role of ["encoder", "decoder"]) {
    const pair = crypto.generateKeyPairSync("ed25519"), dir = path.join(root, ".nucleus/credentials", role);
    const publicKeyPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    keys[role] = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    pins[role] = crypto.createHash("sha256").update(pair.publicKey.export({ type: "spki", format: "der" })).digest("hex");
    const binding = { version: 1, nodeId: `hub-${role}`, credentialId: role };
    for (const [name, text] of Object.entries({
      "public-key.pem": publicKeyPem,
      "enrollment-request.json": JSON.stringify({ ...binding, nodeLabel: role, mode: role,
        publicKeyPem, fingerprint: pins[role] }),
      "credential-state.json": JSON.stringify({ ...binding, heartbeatSequence: 18, receiptSequence: 7 }),
      "offline-queue.key": "PRIMARY_PRIVATE_QUEUE_KEY",
      "offline-queue.enc": "PRIMARY_PRIVATE_QUEUE",
    })) fs.writeFileSync(path.join(dir, name), text, { mode: 0o600 });
  }
  for (const name of SDK_FILES) {
    const bytes = fs.readFileSync(path.resolve(__dirname, "../../lib/nucleus-sdk", name));
    fs.writeFileSync(path.join(root, "lib/nucleus-sdk", name), bytes, { mode: 0o600 });
    sdkHashes[name] = crypto.createHash("sha256").update(bytes).digest("hex");
  }
  const destination = "https://receiver.invalid";
  prepare({ home, runtimeRoot: root, fingerprints: pins, host, destination });
  const base = path.join(home, "Library/Application Support/GuardianPosse/Telemetry");
  const options = { home, runtimeRoot: root, host, pins, destination, sdkHashes,
    lookup: id => keys[id], settingsInspector: opts => inspectSettings({ ...opts, discover: () => "{}" }) };
  try { await run({ home, root, pins, keys, sdkHashes, host, base, options }); }
  finally { fs.rmSync(home, { recursive: true, force: true }); }
}
test("real SDK initializes and decrypts separate empty journals without touching primary data", () => fixture(async f => {
  const snapshots = {};
  for (const role of ["encoder", "decoder"])
    for (const name of ["credential-state.json", "offline-queue.key", "offline-queue.enc"]) {
      const file = path.join(f.root, ".nucleus/credentials", role, name);
      snapshots[file] = fs.readFileSync(file);
    }
  const result = await initialize(f.options);
  assert.equal(result.status, "JOURNALS_INITIALIZED_NOT_ACTIVE", JSON.stringify(result));
  assert.deepEqual(result.completedRoles, ["encoder", "decoder"]);
  assert.equal(result.encryptedEmptyJournalsReopened, true);
  for (const [file, bytes] of Object.entries(snapshots)) assert.ok(fs.readFileSync(file).equals(bytes));
  const queueKeys = [];
  for (const role of ["encoder", "decoder"]) {
    const journal = path.join(f.base, "mirrors", role, "journal");
    assert.equal(fs.statSync(journal).mode & 0o777, 0o700);
    for (const name of ["queue.key", "events.enc"]) assert.equal(fs.statSync(path.join(journal, name)).mode & 0o777, 0o600);
    assert.ok(!fs.existsSync(path.join(journal, "writer.lock")));
    queueKeys.push(fs.readFileSync(path.join(journal, "queue.key"), "utf8"));
  }
  assert.notEqual(queueKeys[0], queueKeys[1]);
  for (const privateValue of [f.home, f.keys.encoder, f.keys.decoder, ...queueKeys, "PRIVATE_SENTINEL"])
    assert.ok(!JSON.stringify(result).includes(privateValue));
  assert.equal(result.primaryQueueContentsRead, false); assert.equal(result.servicesChanged, false);
}));
test("either occupied journal refuses both roles before any Keychain access", () => fixture(async f => {
  const journal = path.join(f.base, "mirrors/decoder/journal");
  fs.mkdirSync(journal, { mode: 0o700 }); fs.writeFileSync(path.join(journal, "preserve"), "UNCHANGED");
  f.options.lookup = () => assert.fail("Keychain access before occupied-path refusal");
  const result = await initialize(f.options);
  assert.equal(result.status, "STOPPED_BEFORE_INITIALIZATION");
  assert.equal(result.reason, "JOURNAL_ALREADY_OCCUPIED");
  assert.ok(!fs.existsSync(path.join(f.base, "mirrors/encoder/journal")));
  assert.equal(fs.readFileSync(path.join(journal, "preserve"), "utf8"), "UNCHANGED");
}));
test("installed source drift and unsafe metadata refuse before writes", () => fixture(async f => {
  const file = path.join(f.root, "lib/nucleus-sdk/dist/fieldEventWire.js");
  fs.appendFileSync(file, "\n// changed");
  f.options.lookup = () => assert.fail("Keychain access after source mismatch");
  const result = await initialize(f.options);
  assert.equal(result.reason, "INSTALLED_SDK_BYTES_DIFFER");
  assert.ok(!fs.existsSync(path.join(f.base, "mirrors/encoder/journal")));
}));
test("settings drift, binding changes and denied Keychain reads do not initialize", () => fixture(async f => {
  const env = path.join(f.root, ".env.offline");
  fs.writeFileSync(env, "PORT=8080\n");
  assert.equal((await initialize(f.options)).reason, "OBSERVED_SETTINGS_CHANGED_OR_UNRESOLVED");
  fs.writeFileSync(env, "PORT=18080\n");
  f.options.lookup = () => { throw Error("PRIVATE_KEYCHAIN_ERROR"); };
  const result = await initialize(f.options);
  assert.equal(result.reason, "KEYCHAIN_OR_STATE_BINDING_UNVERIFIED");
  assert.ok(!JSON.stringify(result).includes("PRIVATE_KEYCHAIN_ERROR"));
  assert.ok(!fs.existsSync(path.join(f.base, "mirrors/encoder/journal")));
}));
test("config change after encoder initialization preserves its journal and stops before decoder", () => fixture(async f => {
  const open = fs.openSync, read = fs.readFileSync, names = new Map();
  let decoderReads = 0;
  fs.openSync = function(file, ...args) {
    const fd = open.call(this, file, ...args); names.set(fd, String(file)); return fd;
  };
  fs.readFileSync = function(file, ...args) {
    const name = typeof file === "number" ? names.get(file) : String(file);
    const bytes = read.call(this, file, ...args);
    if (name === path.join(f.base, "mirrors/decoder/mirror-config.json") && ++decoderReads === 2)
      return Buffer.from("CHANGED_CONFIG");
    return bytes;
  };
  let result;
  try { result = await initialize(f.options); }
  finally { fs.openSync = open; fs.readFileSync = read; }
  assert.equal(result.status, "STOPPED_PARTIAL_INITIALIZATION_POSSIBLE", JSON.stringify(result));
  assert.equal(result.reason, "MIRROR_CONFIG_CHANGED");
  assert.deepEqual(result.completedRoles, ["encoder"]);
  assert.ok(fs.existsSync(path.join(f.base, "mirrors/encoder/journal/events.enc")));
  assert.ok(!fs.existsSync(path.join(f.base, "mirrors/decoder/journal")));
  assert.equal((await initialize(f.options)).reason, "JOURNAL_ALREADY_OCCUPIED");
}));
test("primary queue contents are never opened and native keys are never written", () => fixture(async f => {
  const open = fs.openSync;
  fs.openSync = function(file, ...args) {
    if (/offline-queue|private-key/.test(String(file))) assert.fail("primary private file opened");
    return open.call(this, file, ...args);
  };
  try { assert.equal((await initialize(f.options)).status, "JOURNALS_INITIALIZED_NOT_ACTIVE"); }
  finally { fs.openSync = open; }
}));
test("real delivered command refuses a non-Mac host and stays import-pure", () => {
  if (process.platform === "darwin" && process.arch === "arm64" && process.getuid() > 0) return;
  const cp = require("node:child_process"), { build, instructions, render } = require("./render-mac-telemetry-journal-init.cjs");
  const command = build().command;
  const result = cp.spawnSync("/bin/bash", ["-c", command], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
  assert.ok(instructions().includes(command));
  assert.ok(render().includes("Copy journal initialization command"));
});
test("delivered stdin loader initializes both roles with simulated native lookups and the real SDK", () => fixture(async f => {
  const cp = require("node:child_process"), { build } = require("./render-mac-telemetry-journal-init.cjs");
  for (const role of ["encoder", "decoder"]) {
    const file = path.join(f.base, "mirrors", role, "mirror-config.json");
    const config = JSON.parse(fs.readFileSync(file)); config.destination = "https://kojieai.com";
    fs.writeFileSync(file, JSON.stringify(config), { mode: 0o600 });
  }
  const command = build().command;
  let body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  body = body.replaceAll("1f9afcf59ab89f9c8c88e07f69a0d497035a5fa98a1b84e893825ff5482be1e1", f.pins.encoder)
    .replaceAll("a748a2f809066089b259a42a8777dce2eeb51987ab72beedb4049bf291ca2cfe", f.pins.decoder);
  const prelude = `
Object.defineProperty(process,"platform",{value:"darwin"});
Object.defineProperty(process,"arch",{value:"arm64"});
Object.defineProperty(process.versions,"node",{value:"22.0.0"});
require("node:os").homedir=()=>${JSON.stringify(f.home)};
const testKeys=${JSON.stringify(f.keys)};
require("node:child_process").execFileSync=(file,args)=>{
  if(file==="/usr/bin/plutil"){
    if(args[1]==="WorkingDirectory")return ${JSON.stringify(f.root)};
    if(args[1]==="EnvironmentVariables")return "{}";
  }
  if(file==="/usr/bin/security"&&args[0]==="find-generic-password"&&args[2]==="com.guardian-posse.nucleus-sdk")
    return testKeys[args[4]];
  throw Error("Unexpected native command");
};
global.fetch=()=>{throw Error("Network access forbidden");};
`;
  const run = cp.spawnSync(process.execPath, ["--input-type=commonjs"], {
    input: prelude + body, encoding: "utf8", timeout: 15000,
    env: { HOME: f.home, PATH: "/usr/bin:/bin" },
  });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(run.stderr, "");
  const lines = run.stdout.trim().split("\n"); assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).status, "JOURNALS_INITIALIZED_NOT_ACTIVE");
  for (const secret of [f.home, f.keys.encoder, f.keys.decoder]) assert.ok(!run.stdout.includes(secret));
  for (const role of ["encoder", "decoder"])
    assert.ok(fs.existsSync(path.join(f.base, "mirrors", role, "journal/events.enc")));
}));
