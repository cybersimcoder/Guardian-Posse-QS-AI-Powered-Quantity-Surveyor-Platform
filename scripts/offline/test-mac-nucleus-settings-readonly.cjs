"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { collect, parseSettings } = require("./mac-nucleus-settings-readonly.cjs");
function fixture(run) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-settings-"));
  const root = path.join(home, "runtime");
  for (const dir of ["Library", "Library/LaunchAgents", "runtime",
    "runtime/.nucleus", "runtime/.nucleus/credentials", "runtime/.nucleus/credentials/encoder",
    "runtime/.nucleus/credentials/decoder"]) fs.mkdirSync(path.join(home, dir), { mode: 0o700 });
  const secret = "PRIVATE_SENTINEL_DO_NOT_RETURN";
  fs.writeFileSync(path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist"), "fixture", { mode: 0o600 });
  fs.writeFileSync(path.join(root, ".env.offline"), `DATABASE_URL='${secret}'\nPORT=8080\n`, { mode: 0o600 });
  for (const role of ["encoder", "decoder"])
    for (const name of ["credential-state.json", "private-key.blob", "offline-queue.enc", "offline-queue.key"])
      fs.writeFileSync(path.join(root, ".nucleus/credentials", role, name), secret, { mode: 0o600 });
  const options = { home, runtimeRoot: root, host: { platform: "darwin", arch: "arm64", uid: process.getuid() },
    discover: () => JSON.stringify({ SECRET: secret }) };
  try { run({ home, root, secret, options }); } finally { fs.rmSync(home, { recursive: true, force: true }); }
}
test("parses only allowlisted literal settings; never evaluates shell syntax", () => {
  const p = parseSettings("PORT=8080\nNUCLEUS_CREDENTIALS_DIR=$(touch /tmp/never)\nexport NUCLEUS_ENCODER_PORT='7340'\nSECRET=anything\n");
  assert.equal(p.values.PORT, "8080"); assert.equal(p.values.NUCLEUS_ENCODER_PORT, "7340");
  assert.deepEqual(p.unresolved, ["NUCLEUS_CREDENTIALS_DIR"]); assert.equal(p.values.SECRET, undefined);
});
test("duplicate and unsupported relevant settings remain unresolved", () => {
  assert.deepEqual(parseSettings("PORT=1\nPORT=2\nPORT=3").unresolved, ["PORT"]);
  for (const value of ['"${HOME}/keys"', "'one' 'two'", "8080 # comment", "8080; touch /tmp/no"])
    assert.deepEqual(parseSettings(`PORT=${value}`).unresolved, ["PORT"]);
});
test("static inspection returns no secret values and never opens credential contents", () => fixture(f => {
  const open = fs.openSync;
  fs.openSync = function(p, ...args) {
    if (/credential-state|private-key|offline-queue/.test(String(p))) assert.fail("credential contents opened");
    return open.call(this, p, ...args);
  };
  try {
    const result = collect(f.options);
    assert.equal(result.ports.api.port, 8080); assert.equal(result.credentialRoot, "DEFAULT_LOCATION");
    assert.equal(result.roles[0].files["private-key.blob"].state, "REGULAR_OWNED_FILE");
    assert.ok(!JSON.stringify(result).includes(f.secret)); assert.ok(!JSON.stringify(result).includes(f.home));
    assert.equal(result.runtimeEnvironmentVerified, false);
  } finally { fs.openSync = open; }
}));
test("caller port overrides sourced port but invalid literals are not silently replaced", () => fixture(f => {
  f.options.discover = () => JSON.stringify({ PORT: "8090" });
  assert.equal(collect(f.options).ports.api.port, 8090);
  fs.writeFileSync(path.join(f.root, ".env.offline"), "PORT=bad\n");
  f.options.discover = () => "{}";
  assert.equal(collect(f.options).ports.api.state, "INVALID_LITERAL");
  fs.writeFileSync(path.join(f.root, ".env.offline"), "PORT=${UNKNOWN}\n");
  assert.equal(collect(f.options).ports.api.state, "UNRESOLVED");
}));
test("unsafe queue metadata is reported without opening it", () => fixture(f => {
  const file = path.join(f.root, ".nucleus/credentials/encoder/offline-queue.key");
  fs.unlinkSync(file); fs.symlinkSync(path.join(f.root, ".env.offline"), file);
  assert.equal(collect(f.options).roles[0].files["offline-queue.key"].state, "UNSAFE_METADATA");
}));
test("missing settings, redirected settings and unavailable launch environment stop", () => fixture(f => {
  f.options.discover = () => { throw Error("private diagnostic"); };
  assert.throws(() => collect(f.options), { code: "LAUNCH_ENVIRONMENT_UNAVAILABLE" });
  f.options.discover = () => "{}";
  const env = path.join(f.root, ".env.offline");
  fs.unlinkSync(env); assert.throws(() => collect(f.options), { code: "ENOENT" });
  fs.symlinkSync("/etc/passwd", env); assert.throws(() => collect(f.options));
}));
test("module import does not start collection or emit output", () => {
  const cp = require("node:child_process");
  const result = cp.spawnSync(process.execPath, ["-e", "require('./scripts/offline/mac-nucleus-settings-readonly.cjs')"],
    { encoding: "utf8" });
  assert.equal(result.status, 0); assert.equal(result.stdout, ""); assert.equal(result.stderr, "");
});
test("the exact delivered stdin command succeeds with native lookups mocked and emits sanitized JSON only", () => fixture(f => {
  const vm = require("node:vm");
  const { settingsBuild, renderSettings, instructions } = require("./render-mac-telemetry-setup.cjs");
  const command = settingsBuild().command;
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  const output = [];
  const deniedFs = new Proxy(fs, { get(target, key) {
    if (/^(?:write|append|unlink|mkdir|rmdir|rm|rename|chmod|chown|truncate|copy|symlink|link)/.test(String(key)))
      return () => assert.fail("read-only command attempted mutation");
    if (key === "openSync") return (p, ...args) => {
      assert.ok(!/credential-state|private-key|offline-queue/.test(String(p)));
      return fs.openSync(p, ...args);
    };
    return target[key];
  } });
  vm.runInNewContext(body, {
    require(name) {
      if (name === "node:fs") return deniedFs;
      if (name === "node:path") return path;
      if (name === "node:os") return { homedir: () => f.home };
      if (name === "node:child_process") return { execFileSync(file, args) {
        assert.equal(file, "/usr/bin/plutil");
        assert.deepEqual(Array.from(args).slice(0, 1), ["-extract"]);
        if (args[1] === "WorkingDirectory") return f.root;
        if (args[1] === "EnvironmentVariables") return JSON.stringify({ SECRET: f.secret });
        assert.fail("unexpected native query");
      } };
      assert.fail("unexpected dependency");
    },
    process: { platform: "darwin", arch: "arm64", getuid: () => process.getuid() },
    console: { log: text => output.push(text) },
  });
  assert.equal(output.length, 1);
  const result = JSON.parse(output[0]);
  assert.equal(result.status, "STATIC_SETTINGS_OBSERVATION");
  assert.equal(result.settingsExecuted, false);
  assert.ok(!output[0].includes(f.secret)); assert.ok(!output[0].includes(f.home));
  assert.ok(instructions().includes(command));
  const escaped = command.replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]);
  assert.ok(renderSettings().includes(escaped));
}));
test("delivered stdin command refuses the real non-Mac host before any native query", () => {
  if (process.platform === "darwin" && process.arch === "arm64" && process.getuid() > 0) return;
  const cp = require("node:child_process"), { settingsBuild } = require("./render-mac-telemetry-setup.cjs");
  const result = cp.spawnSync("/bin/bash", ["-c", settingsBuild().command], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NONROOT_REQUIRED");
  assert.equal(result.stderr, "");
});
