"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const vm = require("node:vm"), { spawnSync } = require("node:child_process");
const { collect, parseListeners, fileMetadata } = require("./mac-listener-identity-readonly.cjs");
const { build, render } = require("./render-mac-listener-identity-readonly.cjs");
function fixture(options = {}) {
  const calls = [], host = { platform: "darwin", arch: "arm64", uid: 501, node: 26 };
  let scans = 0, now = 0;
  const execute = (file, args, opts) => {
    calls.push({ file, args, opts });
    assert.equal(opts.shell, false);
    assert.equal(opts.cwd, "/"); assert.ok(opts.timeout > 0 && opts.timeout <= 5000);
    assert.equal(opts.maxBuffer, 65536);
    assert.deepEqual(Object.keys(opts.env).sort(), ["HOME", "LANG", "LC_ALL", "PATH"]);
    if (options.budget) now += 31000;
    if (options.throw) throw Error("PRIVATE_ERROR");
    if (options.warning) return { status: 0, stdout: "PRIVATE_OUTPUT", stderr: "PRIVATE_WARNING" };
    if (file === "/bin/ps") {
      assert.deepEqual(Array.from(args), ["-p", "123", "-o", "pid=,ppid=,uid=,comm="]);
      return { status: 0, stderr: "", stdout: options.ps || "123 1 501 /opt/homebrew/bin/nginx\n" };
    }
    assert.equal(file, "/usr/sbin/lsof");
    if (args.includes("-iTCP:8080")) {
      scans++;
      return { status: options.absent ? 1 : 0, stderr: "", stdout: options.absent ? "" :
        options.foreign ? "p123\nu0\nf4\n" :
        options.changed && scans === 2 ? "p456\nu501\nf5\n" :
        options.initial || "p123\nu501\nf4\nf5\n" };
    }
    assert.deepEqual(Array.from(args), ["-nP", "-a", "-p", "123", "-u", "501", "-d", "cwd,txt", "-F", "pufn"]);
    return { status: 0, stderr: "", stdout: options.cwd || "p123\nu501\nfcwd\nn/native/home/GuardianPosseHub/artifacts/api-server\nftxt\nn/opt/homebrew/bin/nginx\nftxt\nn/private/PRIVATE_LIBRARY.dylib\n" };
  };
  return { calls, host, deps: { execute, home: "/native/home", host, now: () => now } };
}
test("scoped metadata identifies an executable class without returning private identifiers or claiming runtime source", () => {
  const f = fixture(), r = collect(f.deps);
  assert.equal(r.observation, "READ_ONLY_OS_METADATA_COLLECTION_COMPLETED");
  assert.equal(r.listeners[0].executableClass, "nginx");
  assert.equal(r.listeners[0].workingDirectoryAssociation, "CONVENTIONAL_HUB_SUBDIRECTORY");
  assert.equal(r.listeners[0].parentIsLaunchd, true);
  assert.equal(r.listenerSetRecheck, "UNCHANGED_OBSERVED");
  assert.equal(r.status, "NOT_READY"); assert.equal(r.runtimeSourceIdentity, "NOT_VERIFIED");
  assert.equal(r.supervisorIdentity, "NOT_VERIFIED"); assert.equal(r.upstreamIdentity, "NOT_VERIFIED");
  assert.equal(r.processArgumentsAndEnvironmentCollected, false);
  assert.equal(f.calls.length, 4);
  for (const secret of ["123", "501", "/native", "/opt", "PRIVATE"]) assert.equal(JSON.stringify(r).includes(secret), false);
});
test("Darwin descriptor fields accepted but malformed, incomplete, duplicate or over-budget records refuse", () => {
  assert.deepEqual(parseListeners("p123\nu501\nf4\nf5\n"), [{ pid: 123, uid: 501 }]);
  for (const text of ["p123\n", "u501\n", "p123\nu501\nnSECRET\n", "p1\nu501\np1\nu501\n",
    Array.from({ length: 9 }, (_, i) => `p${i + 1}\nu501\n`).join("")]) assert.equal(parseListeners(text), null);
  const f = fixture({ initial: "p123\nu501\nnSECRET\n" }), r = collect(f.deps);
  assert.equal(r.reason, "LISTENER_RECORDS_INVALID"); assert.equal(f.calls.length, 1);
});
test("other owner, no listener, changed listener, warnings, thrown errors and budgets remain explicit", () => {
  const foreign = fixture({ foreign: true }), r = collect(foreign.deps);
  assert.equal(r.listeners[0].reason, "OTHER_OWNER_NOT_INSPECTED");
  assert.equal(foreign.calls.length, 2);
  assert.equal(collect(fixture({ absent: true }).deps).listenerObservation, "NONE_OBSERVED");
  assert.equal(collect(fixture({ changed: true }).deps).listenerSetRecheck, "CHANGED_PRESERVE");
  for (const [options, reason] of [[{ warning: true }, "STDERR_OR_UNAVAILABLE"],
    [{ throw: true }, "PROBE_UNAVAILABLE"], [{ budget: true }, "OBSERVATION_BUDGET_REACHED"]]) {
    const f = fixture(options), report = collect(f.deps);
    assert.equal(report.reason, reason); assert.equal(f.calls.length, 1);
    assert.equal(JSON.stringify(report).includes("PRIVATE"), false);
  }
});
test("process and cwd correlation failures are not identity evidence; unknown executable names stay private", () => {
  assert.equal(collect(fixture({ ps: "999 1 501 nginx" }).deps).listeners[0].executableClass, "NOT_OBSERVED");
  assert.equal(collect(fixture({ ps: "123 1 0 nginx" }).deps).listeners[0].executableClass, "NOT_OBSERVED");
  const r = collect(fixture({ ps: "123 1 501 /private/SECRET_TOOL", cwd: "p123\nu501\nfcwd\nn/private/location" }).deps);
  assert.equal(r.listeners[0].executableClass, "OTHER");
  assert.equal(r.listeners[0].workingDirectoryAssociation, "OTHER_LOCATION");
  assert.equal(JSON.stringify(r).includes("SECRET"), false);
  for (const cwd of ["p999\nu501\nfcwd\nn/", "p123\nu0\nfcwd\nn/", "p123\nu501\nf4\nn/"]) {
    assert.equal(collect(fixture({ cwd }).deps).listeners[0].cwdReason, "FILE_METADATA_NOT_CORRELATED");
  }
});
test("title-like comm values are classified through mapped-file names without returning the title or paths", () => {
  const f = fixture({ ps: "123 1 501 nginx: master process PRIVATE_TITLE" }), r = collect(f.deps);
  assert.equal(r.listeners[0].executableClass, "nginx");
  assert.equal(r.listeners[0].executableClassBasis, "SINGLE_ALLOWLISTED_TEXT_MAPPING_FILENAME_NOT_ATTESTATION");
  assert.deepEqual(r.listeners[0].textMappingNameClasses, ["nginx"]);
  assert.equal(f.calls.length, 4); // Combined cwd/text selection adds no subprocesses.
  for (const privateText of ["PRIVATE", "/opt", "/private", "master process"])
    assert.equal(JSON.stringify(r).includes(privateText), false);
});
test("text mapping parser rejects mixed identities, malformed, oversized and duplicate cwd metadata", () => {
  const prefix = "p123\nu501\n";
  for (const text of [prefix + "ftxt\n", prefix + "f4\nn/private/nginx\n",
    prefix + "ftxt\nn/private/nginx\np999\nu501\n",
    prefix + "fcwd\nn/\nfcwd\nn/\n",
    prefix + Array(257).fill("ftxt\nn/private/nginx\n").join(""),
    prefix + "ftxt\nn/private/\u0000SECRET\n"]) assert.equal(fileMetadata(text, 123, 501, "/native/home"), null);
  assert.equal(fileMetadata("p123\nu0\nftxt\nn/nginx", 123, 501, "/native/home"), null);
});
test("ambiguous mapping classes and contradictory comm stay ambiguous; unrelated library names never imply identity", () => {
  const prefix = "p123\nu501\nfcwd\nn/\n";
  for (const options of [
    { ps: "123 1 501 PRIVATE_TITLE", cwd: prefix + "ftxt\nn/bin/node\nftxt\nn/bin/nginx\n" },
    { ps: "123 1 501 /bin/nginx", cwd: prefix + "ftxt\nn/bin/node\n" },
  ]) {
    const r = collect(fixture(options).deps);
    assert.equal(r.listeners[0].executableClass, "AMBIGUOUS");
    assert.equal(r.listeners[0].classificationConflict, true);
  }
  const r = collect(fixture({ ps: "123 1 501 PRIVATE_TITLE",
    cwd: prefix + "ftxt\nn/private/libnginx.dylib\nftxt\nn/private/node.dylib\n" }).deps);
  assert.equal(r.listeners[0].executableClass, "OTHER");
  assert.deepEqual(r.listeners[0].textMappingNameClasses, []);
  assert.equal(r.runtimeSourceIdentity, "NOT_VERIFIED");
});
test("unsupported hosts and invalid home stop before subprocesses", () => {
  for (const patch of [{ platform: "linux" }, { arch: "x64" }, { uid: 0 }, { node: 20 }]) {
    const f = fixture(), r = collect({ ...f.deps, host: { ...f.host, ...patch } });
    assert.equal(r.reason, "NATIVE_MAC_NODE22_USER_REQUIRED"); assert.equal(f.calls.length, 0);
  }
  const f = fixture(); assert.equal(collect({ ...f.deps, home: "../private" }).reason, "INVALID_HOME");
  assert.equal(f.calls.length, 0);
});
test("self-contained delivery uses only OS metadata modules and refuses checksum corruption before probes", () => {
  const f = fixture({ ps: "123 1 501 nginx: master process PRIVATE_TITLE" }), b = build(), messages = [];
  const process = { platform: "darwin", arch: "arm64", getuid: () => 501,
    versions: { node: "26.10.0" }, env: { HOME: "/native/home" } };
  const context = { Buffer, process, console: { log: s => messages.push(s) }, require: name => {
    if (name === "node:child_process") return { spawnSync: f.deps.execute };
    assert.ok(["node:path", "node:crypto"].includes(name)); return require(name);
  } };
  vm.runInNewContext(b.script, context);
  assert.equal(messages.length, 1); assert.equal(process.exitCode, 20);
  assert.equal(JSON.parse(messages[0]).listeners[0].executableClass, "nginx");
  assert.equal(JSON.parse(messages[0]).listeners[0].executableClassBasis,
    "SINGLE_ALLOWLISTED_TEXT_MAPPING_FILENAME_NOT_ATTESTATION");
  assert.equal(messages[0].includes("PRIVATE"), false);
  assert.throws(() => vm.runInNewContext(b.script.replace(b.digest, "0".repeat(64)), { ...context }),
    /checksum mismatch/);
  assert.equal(f.calls.length, 4);
  assert.match(b.command, /-u NODE_OPTIONS -u NODE_PATH/);
  const embedded = render().match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1]
    .replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
  assert.equal(embedded, b.command);
});
test("copy and fallback deliver the complete command", async () => {
  for (const works of [true, false]) {
    let click, copied, selected = false;
    const status = {}, area = { value: build().command, focus() {}, select() { selected = true; } };
    vm.runInNewContext(render().match(/<script>([\s\S]*?)<\/script>/)[1], {
      navigator: { clipboard: { async writeText(text) { if (!works) throw Error("denied"); copied = text; } } },
      document: { getElementById: id => id === "copy" ? { addEventListener: (_, fn) => { click = fn; } }
        : id === "command" ? area : status },
    });
    await click();
    if (works) assert.equal(copied, area.value); else assert.equal(selected, true);
  }
});
test("real shell delivery refuses unsupported host without native observations", { skip: process.platform === "darwin" }, () => {
  const r = spawnSync("/bin/bash", ["-c", build().command], { encoding: "utf8", timeout: 10000 });
  assert.equal(r.status, 20, r.stderr);
  assert.equal(JSON.parse(r.stdout).reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
});
