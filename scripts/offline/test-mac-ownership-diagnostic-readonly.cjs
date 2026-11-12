"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");
const diagnostic = require("./mac-relay-path-diagnostic-readonly.cjs");
const { build, render } = require("./render-mac-ownership-diagnostic-readonly.cjs");
function fixture(overrides = {}, listener = { status: 1, stdout: "", stderr: "" }) {
  const inspected = [], calls = [], home = "/native/home";
  const io = new Proxy({
    lstatSync(p) {
      inspected.push(p);
      const m = overrides[p] || {};
      if (m.error) throw Object.assign(Error("PRIVATE ERROR"), { code: m.error });
      return { uid: m.uid ?? 501, mode: m.mode ?? 0o755,
        isSymbolicLink: () => !!m.link, isDirectory: () => !m.link && !m.file };
    },
    realpathSync: p => p,
  }, { get(target, key) {
    if (key in target) return target[key];
    throw Error("UNAUTHORIZED_FS_OPERATION:" + String(key));
  } });
  const execute = (file, args, opts) => {
    calls.push({ file, args, opts });
    assert.equal(file, "/usr/sbin/lsof");
    assert.deepEqual(args.slice(0, 1), ["-nP"]);
    assert.equal(opts.timeout, 10000); assert.equal(opts.maxBuffer, 65536);
    assert.deepEqual(Object.keys(opts.env).sort(), ["LANG", "LC_ALL", "PATH"]);
    if (listener === "throw") throw Error("PRIVATE CHILD ERROR");
    return listener;
  };
  return { inspected, calls, deps: { fs: io, execute, home,
    host: { platform: "darwin", arch: "arm64", uid: 501 } } };
}
test("individual refusal causes are sanitized and product children/targets are never traversed", () => {
  const root = "/native/home/GuardianPosseHub/artifacts/";
  const f = fixture({
    [root + "guardian-qs"]: { mode: 0o777 },
    [root + "api-server"]: { uid: 0 },
    [root + "guardianposse-grid"]: { error: "ENOENT" },
    [root + "ai-governance-evidence"]: { link: true },
    [root + "guardian-crm"]: { file: true },
    [root + "kojie-tools"]: { error: "EACCES" },
  });
  const r = diagnostic.collect(f.deps), p = r.productDirectories;
  assert.deepEqual(p["guardian-qs"].refusalReasons, ["GROUP_WRITABLE", "OTHER_WRITABLE"]);
  assert.deepEqual(p["api-server"].refusalReasons, ["OWNER_MISMATCH"]);
  assert.equal(p["guardianposse-grid"].status, "MISSING");
  assert.deepEqual(p["ai-governance-evidence"].refusalReasons, ["SYMLINK", "NOT_DIRECTORY"]);
  assert.deepEqual(p["guardian-crm"].refusalReasons, ["NOT_DIRECTORY"]);
  assert.equal(p["kojie-tools"].reason, "EACCES");
  assert.deepEqual(f.inspected, [
    "/native/home", "/native/home/GuardianPosseHub", root.slice(0, -1),
    ...diagnostic.PRODUCTS.map(name => root + name),
  ]);
  assert.ok(!f.inspected.some(p => p.includes("bfs-recruiter-guide-reference")));
  assert.equal(f.calls.length, 2);
  assert.equal(r.status, "NOT_READY"); assert.equal(r.writesPerformed, false);
  for (const text of ["/native/home", "PRIVATE"]) assert.equal(JSON.stringify(r).includes(text), false);
});
test("unsafe home or ancestors prevent child inspections", () => {
  for (const parent of ["/native/home", "/native/home/GuardianPosseHub",
    "/native/home/GuardianPosseHub/artifacts"]) {
    const f = fixture({ [parent]: { link: true } });
    diagnostic.collect(f.deps);
    assert.equal(f.inspected.some(p => p.startsWith(parent + "/")), false);
    if (parent === "/native/home") assert.equal(f.calls.length, 0);
  }
});
test("listener reasons explain prior UNKNOWN without disclosing fields or stderr bodies", () => {
  const cases = [
    [{ status: 0, stdout: "p123\nu501\nf4\n", stderr: "PRIVATE WARNING" },
      ["STDERR_PRESENT", "UNEXPECTED_OR_MALFORMED_FIELD"]],
    [{ status: 0, stdout: "p123\nu0\n", stderr: "" }, ["OTHER_OWNER_OBSERVED"]],
    [{ status: 0, stdout: "p123\n", stderr: "" }, ["PROCESS_OWNER_COUNT_MISMATCH"]],
    [{ status: 0, stdout: "", stderr: "" }, ["EMPTY_OUTPUT_ON_SUCCESS_EXIT"]],
    [{ status: 1, stdout: "p123\nu501\n", stderr: "" }, ["NONEMPTY_OUTPUT_ON_ABSENCE_EXIT"]],
    [{ status: null, error: Error("PRIVATE"), stdout: "", stderr: "" },
      ["PROBE_ERROR_OR_SIGNAL", "UNEXPECTED_EXIT_STATUS"]],
  ];
  for (const [input, expected] of cases) {
    const r = diagnostic.collect(fixture({}, input).deps);
    assert.equal(r.listeners[8080].preflightStatus, "UNKNOWN");
    assert.deepEqual(r.listeners[8080].unknownReasons, expected);
    for (const text of ["PRIVATE", "p123", "u501", "u0", "f4"])
      assert.equal(JSON.stringify(r).includes(text), false);
  }
  for (const [input, expected] of [
    [{ status: 1, stdout: "", stderr: "" }, "NONE_OBSERVED"],
    [{ status: 0, stdout: "p123\nu501\n", stderr: "" }, "OPERATOR_LISTENER_OBSERVED"],
  ]) assert.equal(diagnostic.collect(fixture({}, input).deps).listeners[8080].preflightStatus, expected);
  assert.equal(diagnostic.collect(fixture({}, "throw").deps).listeners[8080].reason, "PROBE_UNAVAILABLE");
});
test("unsupported hosts refuse before observations", () => {
  for (const patch of [{ platform: "linux" }, { arch: "x64" }, { uid: 0 }]) {
    const f = fixture();
    const r = diagnostic.collect({ ...f.deps, host: { ...f.deps.host, ...patch } });
    assert.equal(r.observation, "NOT_COMPLETED");
    assert.equal(f.calls.length, 0); assert.equal(f.inspected.length, 0);
  }
});
test("self-contained delivery runs only maintained observer; corruption refuses before observations", () => {
  const f = fixture(), messages = [], delivered = build();
  const process = { env: { HOME: f.deps.home }, platform: "darwin", arch: "arm64", getuid: () => 501 };
  const context = { Buffer, process, console: { log: s => messages.push(s) },
    require: name => name === "node:fs" ? f.deps.fs : name === "node:child_process"
      ? { spawnSync: f.deps.execute } : require(name) };
  vm.runInNewContext(delivered.script, context);
  assert.equal(messages.length, 1); assert.equal(process.exitCode, 20);
  assert.equal(JSON.parse(messages[0]).observation, "READ_ONLY_METADATA_COLLECTION_COMPLETED");
  assert.equal(f.calls.length, 2);
  assert.throws(() => vm.runInNewContext(delivered.script.replace(delivered.digest, "0".repeat(64)), { ...context }),
    /checksum mismatch/);
  assert.equal(f.calls.length, 2);
  const html = render();
  const embedded = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1]
    .replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
  assert.equal(embedded, delivered.command);
  assert.match(delivered.command, /-u NODE_OPTIONS -u NODE_PATH/);
});
test("copy action and fallback both preserve complete command", async () => {
  const command = build().command, script = render().match(/<script>([\s\S]*?)<\/script>/)[1];
  for (const clipboardWorks of [true, false]) {
    let click, copied, selected = false;
    const status = {}, textarea = { value: command, focus() {}, select() { selected = true; } };
    vm.runInNewContext(script, { navigator: { clipboard: { async writeText(s) {
      if (!clipboardWorks) throw Error("denied"); copied = s;
    } } }, document: { getElementById: id => id === "copy" ? { addEventListener: (_, fn) => { click = fn; } }
      : id === "command" ? textarea : status } });
    await click();
    if (clipboardWorks) { assert.equal(copied, command); assert.equal(status.textContent, "Copied"); }
    else { assert.equal(selected, true); assert.match(status.textContent, /Selected/); }
  }
});
test("real pasted shell command refuses Linux without a helper installed", { skip: process.platform === "darwin" }, () => {
  const r = spawnSync("/bin/bash", ["-c", build().command], { encoding: "utf8", timeout: 10000 });
  assert.equal(r.status, 20, r.stderr);
  assert.equal(JSON.parse(r.stdout).reason, "NATIVE_APPLE_SILICON_NORMAL_USER_REQUIRED");
});
