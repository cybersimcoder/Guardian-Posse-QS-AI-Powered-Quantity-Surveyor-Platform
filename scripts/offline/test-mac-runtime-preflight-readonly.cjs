"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto"), vm = require("node:vm");
const { collect } = require("./mac-runtime-preflight-readonly.cjs");
const { build, render } = require("./render-mac-runtime-preflight-readonly.cjs");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
function fixture(t) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "runtime-preflight.")));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const uid = process.getuid() || 1000;
  function own(p) { if (process.getuid() === 0) fs.chownSync(p, uid, process.getgid()); }
  own(home);
  function write(relative, bytes) {
    const file = path.join(home, relative); fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    for (let p = path.dirname(file); p.startsWith(home) && p !== home; p = path.dirname(p)) own(p);
    fs.writeFileSync(file, bytes); own(file); return file;
  }
  const binding = { sourceCommit: "a".repeat(40), buildParentFolder: "GuardianPosseHub-build-aaaaaaaaaaaa",
    stageFolder: "GuardianPosseHub-isolated-build.fixture", temporaryFolder: "gp-tmp.abcdef",
    artifactCount: 1, stepCount: 1, targetCount: 1 };
  const stage = path.join(binding.buildParentFolder, binding.stageFolder), source = path.join(stage, "source");
  const text = {
    "artifacts/api-server/src/index.ts": 'server.listen(port, "0.0.0.0"); void runStartupTasks(); ensurePiTelemetrySchema',
    "lib/db/src/index.ts": "PGHOST",
    "scripts/offline/start.sh": 'ENV_FILE="$REPO_ROOT/.env.offline"',
    "artifacts/api-server/package.json": JSON.stringify({ dependencies: { sharp: "^1", pg: "^8" } }),
  };
  const rows = Object.entries(text).map(([name, bytes]) => {
    write(path.join(source, name), bytes);
    return { path: name, mode: "100644", bytes: Buffer.byteLength(bytes), sha256: sha(bytes) };
  });
  const inventory = JSON.stringify(rows), artifacts = JSON.stringify([{ path: "unused", sha256: "b".repeat(64) }]);
  binding.postbuildSourceInventorySha256 = sha(inventory); binding.artifactInventorySha256 = sha(artifacts);
  const temporary = path.join(home, binding.buildParentFolder, binding.temporaryFolder);
  fs.mkdirSync(temporary, { mode: 0o700 }); own(temporary);
  const receipt = { schema: "gp.mac-hub.isolated-build.v1", stage: path.join(home, stage),
    sourceCommit: binding.sourceCommit, status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED", productionReady: false,
    artifactCount: 1, artifactInventorySha256: binding.artifactInventorySha256,
    postbuildSourceInventorySha256: binding.postbuildSourceInventorySha256,
    buildTemporaryDirectory: temporary, temporaryDirectoryPolicy: "PRIVATE_SHORT_SIBLING_RETAINED",
    steps: [{ status: "PASS" }], targets: [{ id: "api-server", status: "COMPILED_NOT_ACCEPTED" }] };
  const receiptBytes = JSON.stringify(receipt); binding.receiptSha256 = sha(receiptBytes);
  write(path.join(stage, "build-receipt.json"), receiptBytes);
  write(path.join(stage, "postbuild-source-inventory.json"), inventory);
  write(path.join(stage, "build-artifact-inventory.json"), artifacts);
  const calls = [];
  const output = {
    ps: `100 1 100 ${uid} /opt/tool/bin/node\n200 1 200 ${uid} /secret/private app\n`,
    cwd: `p100\nu${uid}\nfcwd\nn${path.join(home, source)}\n`,
    listeners: `p100\nu${uid}\nf21\nn127.0.0.1:28080\np200\nu${uid}\nf22\nn*:5173\n`,
  };
  function execute(file, args, options) {
    calls.push({ file, args, options });
    return { status: 0, stdout: file === "/bin/ps" ? output.ps : args.includes("cwd") ? output.cwd : output.listeners,
      stderr: "" };
  }
  return { home, stage, source, binding, write, calls, output,
    options: { binding, home, host: { platform: "darwin", arch: "arm64", node: 26, uid }, execute } };
}
test("observes metadata without executing candidate code or exposing paths and arguments", t => {
  const f = fixture(t), r = collect(f.options), json = JSON.stringify(r);
  assert.equal(r.status, "METADATA_OBSERVED_RUNTIME_LAUNCH_BLOCKED");
  assert.equal(r.sourceFilesRehashed, 4); assert.equal(r.osMetadataCommandsAttempted, 3);
  assert.equal(r.processObservation.associations[0].scope, "RETAINED_BUILD");
  assert.equal(r.processObservation.historicalBuildTermination, "NOT_PROVEN");
  assert.equal(r.listenerObservation.listeners[0].binding, "LOOPBACK");
  assert.equal(r.listenerObservation.listeners[1].binding, "WILDCARD");
  assert.equal(r.listenerObservation.listeners[1].executableClass, "OTHER");
  assert.equal(r.productionReady, false); assert.equal(r.applicationProcessesStarted, false);
  assert.equal(r.databaseContacted, false); assert.equal(r.operationalConfigurationBodiesRead, false);
  assert.equal(r.sourceObservations.wildcardBindLiteralPresent, true);
  assert.equal(r.runtimeRequirements.dependencyResolution, "NOT_ATTEMPTED");
  for (const secret of [f.home, "127.0.0.1", "/secret/private app", "/opt/tool"]) assert.ok(!json.includes(secret));
  for (const c of f.calls) {
    assert.equal(c.options.shell, false); assert.equal(c.options.cwd, "/");
    assert.equal(c.options.timeout, 5000); assert.equal(c.options.maxBuffer, 1024 * 1024);
    assert.deepEqual(Object.keys(c.options.env).sort(), ["HOME", "LANG", "LC_ALL", "PATH"]);
    assert.ok(!c.args.includes("args=")); assert.ok(!c.args.includes("-Di"));
  }
});
test("wrong host, unsafe bindings and changed receipt stop before OS commands", t => {
  const f = fixture(t);
  assert.throws(() => collect({ ...f.options, host: { ...f.options.host, platform: "linux" } }), /NATIVE_MAC/);
  assert.equal(f.calls.length, 0);
  assert.throws(() => collect({ ...f.options, binding: { ...f.binding, stageFolder: "../escape" } }), /INVALID_RUNTIME/);
  f.write(path.join(f.stage, "build-receipt.json"), "{}");
  assert.throws(() => collect(f.options), /PREFLIGHT_BOUND_HASH_MISMATCH/); assert.equal(f.calls.length, 0);
});
test("changed or symlinked source refuses without executing or following it", t => {
  let f = fixture(t); f.write(path.join(f.source, "lib/db/src/index.ts"), "changed");
  assert.throws(() => collect(f.options), /PREFLIGHT_BOUND_HASH_MISMATCH/); assert.equal(f.calls.length, 0);
  f = fixture(t); const file = path.join(f.home, f.source, "lib/db/src/index.ts");
  fs.unlinkSync(file); fs.symlinkSync("/etc/passwd", file);
  assert.throws(() => collect(f.options), /UNSAFE_PREFLIGHT_FILE/); assert.equal(f.calls.length, 0);
});
test("warnings, timeouts, malformed output and unsupported flags never imply available ports", t => {
  for (const mode of ["warning", "timeout", "malformed", "unsupported"]) {
    const f = fixture(t), execute = f.options.execute;
    const r = collect({ ...f.options, execute(file, args, options) {
      if (!file.includes("lsof")) return execute(file, args, options);
      return mode === "warning" ? { status: 0, stdout: "", stderr: "PRIVATE warning" } :
        mode === "timeout" ? { status: null, signal: "SIGTERM", stdout: "", stderr: "" } :
        mode === "unsupported" ? { status: 1, stdout: "", stderr: "unsupported -D" } :
        { status: 0, stdout: "unparseable PRIVATE record\n", stderr: "" };
    } });
    assert.equal(r.status, "PARTIAL_METADATA_RUNTIME_LAUNCH_BLOCKED");
    assert.equal(r.listenerObservation.status, "UNKNOWN");
    assert.equal(r.listenerObservation.portAvailability, "NOT_PROVEN_OR_RESERVED");
    assert.ok(!JSON.stringify(r).includes("PRIVATE"));
  }
});
test("no visible records is not a port reservation or termination proof", t => {
  const f = fixture(t); f.output.cwd = ""; f.output.listeners = "";
  const r = collect(f.options);
  assert.equal(r.listenerObservation.status, "OBSERVED"); assert.deepEqual(r.listenerObservation.listeners, []);
  assert.equal(r.processObservation.historicalBuildTermination, "NOT_PROVEN");
  assert.equal(r.listenerObservation.portAvailability, "NOT_PROVEN_OR_RESERVED");
});
test("empty process samples and oversized listener PIDs remain unknown", t => {
  const f = fixture(t); f.output.ps = "";
  f.output.listeners = `p99999999999999999999\nu${f.options.host.uid}\nf21\nn*:28080\n`;
  const r = collect(f.options);
  assert.equal(r.status, "PARTIAL_METADATA_RUNTIME_LAUNCH_BLOCKED");
  assert.equal(r.processObservation.status, "UNKNOWN");
  assert.equal(r.listenerObservation.status, "UNKNOWN");
});
test("mutation during metadata commands is refused at final consistency check", t => {
  const f = fixture(t), execute = f.options.execute;
  assert.throws(() => collect({ ...f.options, execute(...args) {
    f.write(path.join(f.source, "lib/db/src/index.ts"), "mutation after hash");
    return execute(...args);
  } }), /PREFLIGHT_FILE_CHANGED/);
});
test("standalone command embeds maintained collector and wrong host performs no IO or subprocesses", t => {
  const f = fixture(t), result = build(f.binding), marker = "GP_MAC_RUNTIME_PREFLIGHT";
  const body = result.command.slice(result.command.indexOf("\n") + 1, result.command.lastIndexOf(marker));
  const lines = []; let effects = 0;
  vm.runInNewContext(body, { Buffer, Date, process: { platform: "linux", arch: "x64", versions: { node: "26.10.0" },
    getuid: () => 1000, env: { HOME: "/unused" } }, console: { log: s => lines.push(JSON.parse(s)) },
    require(name) {
      if (["node:path", "node:crypto"].includes(name)) return require(name);
      return new Proxy({}, { get() { return () => { effects++; throw Error("unexpected effect"); }; } });
    } });
  assert.equal(lines[0].reason, "NATIVE_MAC_NODE22_USER_REQUIRED"); assert.equal(effects, 0);
  assert.ok(body.includes(fs.readFileSync(path.join(__dirname, "mac-runtime-preflight-readonly.cjs"), "utf8")));
  const html = render(f.binding);
  for (const text of ["exactly three", "without sudo", "UNKNOWN", "process arguments", "not a release signature"])
    assert.ok(html.includes(text));
});
