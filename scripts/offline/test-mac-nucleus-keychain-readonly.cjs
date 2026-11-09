"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { collect } = require("./mac-nucleus-keychain-readonly.cjs");
function fixture(run) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-keycheck-"));
  const root = path.join(home, "runtime"), pins = {}, keys = {};
  for (const name of ["Library", "Library/LaunchAgents", "runtime", "runtime/.nucleus",
    "runtime/.nucleus/credentials", "runtime/.nucleus/credentials/encoder", "runtime/.nucleus/credentials/decoder"])
    fs.mkdirSync(path.join(home, name), { mode: 0o700 });
  fs.writeFileSync(path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist"), "fixture", { mode: 0o600 });
  for (const role of ["encoder", "decoder"]) {
    const pair = crypto.generateKeyPairSync("ed25519");
    const publicKeyPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    keys[role] = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    pins[role] = crypto.createHash("sha256").update(pair.publicKey.export({ type: "spki", format: "der" })).digest("hex");
    const dir = path.join(root, ".nucleus/credentials", role);
    for (const [name, text] of Object.entries({
      "public-key.pem": publicKeyPem,
      "enrollment-request.json": JSON.stringify({ version: 1, nodeId: `hub-${role}`, credentialId: role,
        nodeLabel: role, mode: role, publicKeyPem, fingerprint: pins[role] }),
      "credential-state.json": JSON.stringify({ version: 1, nodeId: `hub-${role}`, credentialId: role,
        heartbeatSequence: 18, receiptSequence: 7 }),
    })) fs.writeFileSync(path.join(dir, name), text, { mode: 0o600 });
  }
  const options = { home, runtimeRoot: root, pins, lookup: id => keys[id],
    host: { platform: "darwin", arch: "arm64", uid: process.getuid() } };
  try { run({ home, root, pins, keys, options }); } finally { fs.rmSync(home, { recursive: true, force: true }); }
}
test("PEM and strict hex PEM match without private output or queue access", () => fixture(f => {
  f.options.lookup = id => id === "decoder" ? Buffer.from(f.keys[id]).toString("hex") : f.keys[id];
  const before = fs.readFileSync(path.join(f.root, ".nucleus/credentials/encoder/credential-state.json"), "utf8");
  const result = collect(f.options);
  assert.equal(result.status, "PUBLIC_CORRESPONDENCE_MATCHED");
  assert.ok(result.roles.every(r => r.result === "MATCH"));
  assert.equal(result.queuesAccessed, false);
  for (const secret of [f.keys.encoder, f.keys.decoder, f.home]) assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal(fs.readFileSync(path.join(f.root, ".nucleus/credentials/encoder/credential-state.json"), "utf8"), before);
}));
test("wrong pin refuses before any Keychain read", () => fixture(f => {
  f.options.pins = { ...f.pins, encoder: "0".repeat(64) };
  f.options.lookup = () => assert.fail("Keychain must not be accessed");
  const result = collect(f.options);
  assert.equal(result.status, "STOPPED"); assert.equal(result.stage, "PUBLIC_RECORD_PREFLIGHT");
}));
test("mismatched or symlinked state refuses before Keychain", () => fixture(f => {
  const file = path.join(f.root, ".nucleus/credentials/decoder/credential-state.json");
  fs.writeFileSync(file, "{}");
  f.options.lookup = () => assert.fail("Keychain must not be accessed");
  assert.equal(collect(f.options).stage, "STATE_BINDING_PREFLIGHT");
  fs.unlinkSync(file); fs.symlinkSync(path.join(f.root, ".nucleus/credentials/encoder/credential-state.json"), file);
  assert.equal(collect(f.options).keychainReadAttempted, false);
}));
test("Keychain errors, malformed values and wrong keys remain unverified and sanitized", () => fixture(f => {
  for (const lookup of [() => { throw Error("PRIVATE_SENTINEL"); }, () => "PRIVATE_SENTINEL", () => f.keys.decoder]) {
    const result = collect({ ...f.options, lookup });
    assert.equal(result.status, "KEYCHAIN_CORRESPONDENCE_UNVERIFIED");
    assert.ok(!JSON.stringify(result).includes("PRIVATE_SENTINEL"));
  }
}));
test("collector does not open queues or mutate any files", () => fixture(f => {
  const open = fs.openSync, write = fs.writeFileSync;
  fs.openSync = function(file, ...args) {
    if (/queue|private-key/.test(String(file))) assert.fail("forbidden private file access");
    return open.call(this, file, ...args);
  };
  fs.writeFileSync = () => assert.fail("unexpected write");
  try { assert.equal(collect(f.options).status, "PUBLIC_CORRESPONDENCE_MATCHED"); }
  finally { fs.openSync = open; fs.writeFileSync = write; }
}));
test("unsupported host stops before filesystem or Keychain lookups", () => {
  assert.throws(() => collect({ host: { platform: "linux", arch: "arm64", uid: 1000 } }),
    { code: "NATIVE_MAC_NONROOT_REQUIRED" });
});
test("exact rendered command performs bounded lookups only and emits one sanitized result", () => fixture(f => {
  const vm = require("node:vm");
  const { keychainBuild, instructions, renderKeychain } = require("./render-mac-telemetry-setup.cjs");
  const command = keychainBuild().command;
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  // Supply fixture public pins to the bundled collector, not to any native lookup.
  const injectedBody = body.replace("helper.exports.collect()", `helper.exports.collect({pins:${JSON.stringify(f.pins)}})`);
  const output = [], calls = [];
  const safeFs = new Proxy(fs, { get(target, key) {
    if (/^(?:write|append|unlink|mkdir|rmdir|rm|rename|chmod|chown|truncate|copy|symlink|link)/.test(String(key)))
      return () => assert.fail("mutation attempted");
    if (key === "openSync") return (file, flags, ...rest) => {
      assert.ok(!/queue|private-key/.test(String(file)));
      return fs.openSync(file, flags, ...rest);
    };
    return target[key];
  } });
  vm.runInNewContext(injectedBody, {
    require(name) {
      if (name === "node:fs") return safeFs;
      if (name === "node:path") return path;
      if (name === "node:os") return { homedir: () => f.home };
      if (name === "node:crypto") return crypto;
      if (name === "node:child_process") return { execFileSync(file, args, options) {
        assert.ok(options.timeout > 0 && options.maxBuffer <= 16384);
        assert.equal(options.stdio[1], "pipe"); assert.equal(options.stdio[2], "pipe");
        calls.push(file);
        if (file === "/usr/bin/plutil") { assert.equal(args[1], "WorkingDirectory"); return f.root; }
        assert.equal(file, "/usr/bin/security");
        assert.equal(args[0], "find-generic-password"); assert.equal(args[2], "com.guardian-posse.nucleus-sdk");
        assert.equal(args[5], "-w");
        return f.keys[args[4]];
      } };
      assert.fail("unexpected import");
    },
    process: { platform: "darwin", arch: "arm64", getuid: () => process.getuid() },
    Buffer, console: { log: text => output.push(text) },
    fetch: () => assert.fail("network request attempted"),
  });
  assert.equal(output.length, 1);
  assert.equal(JSON.parse(output[0]).status, "PUBLIC_CORRESPONDENCE_MATCHED");
  assert.deepEqual(calls, ["/usr/bin/plutil", "/usr/bin/security", "/usr/bin/security"]);
  assert.ok(!output[0].includes(f.keys.encoder)); assert.ok(!output[0].includes(f.home));
  assert.ok(instructions().includes(command));
  assert.ok(renderKeychain().includes("Copy identity check"));
}));
test("unmodified delivered command refuses a non-Mac host before private reads", () => {
  if (process.platform === "darwin" && process.arch === "arm64" && process.getuid() > 0) return;
  const cp = require("node:child_process"), { keychainBuild } = require("./render-mac-telemetry-setup.cjs");
  const result = cp.spawnSync("/bin/bash", ["-c", keychainBuild().command], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NONROOT_REQUIRED");
});
