"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto"), vm = require("node:vm");
const { collect, diagnoseProcessMetadata } = require("./mac-runtime-preflight-readonly.cjs");
const { build, render, renderProcessDiagnostic, renderMetadataRecheck } = require("./render-mac-runtime-preflight-readonly.cjs");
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
test("process-only diagnostic classifies strict-parser refusals without disclosing rows", t => {
  const f = fixture(t); let calls = 0;
  const uid = f.options.host.uid;
  const stdout = [`1 0 1 ${uid} /PRIVATE/ok`, `2 1 0 ${uid} /PRIVATE/zero`,
    `3 1 -1 ${uid} /PRIVATE/negative`, "4 1 4 0 /PRIVATE/uid", `5 1 5 ${uid}`,
    "PRIVATE malformed row"].join("\n");
  const r = diagnoseProcessMetadata({ host: f.options.host, execute(file, args, options) {
    calls++; assert.equal(file, "/bin/ps"); assert.equal(options.timeout, 5000);
    assert.equal(options.shell, false); assert.ok(args.includes("pid=,ppid=,pgid=,uid=,comm="));
    return { status: 0, signal: null, stdout, stderr: "" };
  } });
  assert.equal(calls, 1); assert.equal(r.status, "PS_PARSER_REJECTION_CLASSIFIED");
  assert.equal(r.counts.nonblankRows, 6); assert.equal(r.counts.originalParserAcceptedRows, 1);
  assert.equal(r.counts.zeroProcessGroup, 1); assert.equal(r.counts.negativeProcessGroup, 1);
  assert.equal(r.counts.differentReportedUid, 1); assert.equal(r.counts.missingExecutableText, 1);
  assert.equal(r.counts.numericPrefixUnrecognized, 1);
  assert.ok(!JSON.stringify(r).includes("PRIVATE")); assert.equal(r.candidateFilesRead, false);
});
test("process-only diagnostic distinguishes tool failures from parse failures and suppresses errors", t => {
  const f = fixture(t);
  const cases = [
    [{ status: 1, stdout: "", stderr: "ps: pgid: keyword not found PRIVATE" }, "UNSUPPORTED_FIELD_OR_OPTION"],
    [{ status: null, stdout: "", stderr: "", signal: "SIGTERM" }, "SIGNALLED_OR_TIMEOUT"],
    [{ status: null, stdout: "", stderr: "", error: Error("PRIVATE") }, "SPAWN_ERROR_OR_LIMIT"],
    [{ status: 0, stdout: "", stderr: "PRIVATE warning" }, "NONZERO_WARNING_OR_INVALID_OUTPUT"],
    [null, "INVALID_TOOL_RESPONSE"],
  ];
  for (const [response, failureClass] of cases) {
    const r = diagnoseProcessMetadata({ host: f.options.host, execute: () => response });
    assert.equal(r.status, "PS_COMMAND_FAILED"); assert.equal(r.failureClass, failureClass);
    assert.equal(r.counts.nonblankRows, 0); assert.ok(!JSON.stringify(r).includes("PRIVATE"));
  }
  const thrown = diagnoseProcessMetadata({ host: f.options.host, execute() { throw Error("PRIVATE"); } });
  assert.equal(thrown.failureClass, "EXECUTION_THROWN"); assert.ok(!JSON.stringify(thrown).includes("PRIVATE"));
});
test("matching or empty fresh process samples do not claim to explain the earlier failure", t => {
  const f = fixture(t);
  for (const [stdout, status] of [[f.output.ps, "PS_SAMPLE_MATCHES_ORIGINAL_PARSER"], ["", "PS_SAMPLE_EMPTY"]]) {
    const r = diagnoseProcessMetadata({ host: f.options.host,
      execute: () => ({ status: 0, stdout, stderr: "" }) });
    assert.equal(r.status, status); assert.equal(r.productionReady, false);
    assert.equal(r.candidateAuditRepeated, false);
  }
});
test("standalone process-only command never accesses candidate files or invokes lsof", () => {
  const r = build(null, { processOnly: true }), marker = "GP_MAC_RUNTIME_PREFLIGHT";
  const body = r.command.slice(r.command.indexOf("\n") + 1, r.command.lastIndexOf(marker));
  const lines = []; let calls = 0;
  vm.runInNewContext(body, { Buffer, Date, process: { platform: "darwin", arch: "arm64",
    versions: { node: "26.10.0" }, getuid: () => 501 }, console: { log: s => lines.push(JSON.parse(s)) },
    require(name) {
      assert.equal(name, "node:child_process");
      return { spawnSync(file) { calls++; assert.equal(file, "/bin/ps");
        return { status: 0, stdout: "1 0 1 501 /PRIVATE/path\n", stderr: "" }; } };
    } });
  assert.equal(calls, 1); assert.equal(lines[0].status, "PS_SAMPLE_MATCHES_ORIGINAL_PARSER");
  assert.equal(lines[0].candidateFilesRead, false); assert.ok(!JSON.stringify(lines).includes("PRIVATE"));
  const html = renderProcessDiagnostic();
  for (const text of ["exactly once", "Does not run lsof again", "without sudo", "does not relax it"])
    assert.ok(html.includes(text));
});
test("mixed reported UIDs exclude only out-of-scope rows and retain operator correlation", t => {
  const f = fixture(t);
  f.output.ps += "300 1 300 0 /PRIVATE/other-uid\n301 1 301 0 /PRIVATE/other-uid\n";
  const r = collect(f.options);
  assert.equal(r.status, "METADATA_OBSERVED_RUNTIME_LAUNCH_BLOCKED");
  assert.equal(r.processObservation.matchedProcessRows, 2);
  assert.equal(r.processObservation.excludedReportedUidRows, 2);
  assert.equal(r.processObservation.associations[0].executableClass, "node");
  assert.equal(r.listenerObservation.listeners[0].executableClass, "node");
  assert.ok(!JSON.stringify(r).includes("PRIVATE"));
});
test("invalid numeric or malformed rows remain failures even when outside requested UID", t => {
  for (const line of ["300 1 0 0 /PRIVATE/invalid-group\n", "malformed PRIVATE row\n",
    "99999999999999999999999 1 300 0 /PRIVATE/overflow\n"]) {
    const f = fixture(t); f.output.ps += line;
    const r = collect(f.options);
    assert.equal(r.processObservation.status, "UNKNOWN");
    assert.equal(r.listenerObservation.listeners[0].executableClass, "NOT_CORRELATED");
    assert.equal(r.status, "PARTIAL_METADATA_RUNTIME_LAUNCH_BLOCKED");
    assert.ok(!JSON.stringify(r).includes("PRIVATE"));
  }
});
test("all rows excluded cannot produce successful operator process observation", t => {
  const f = fixture(t); f.output.ps = "300 1 300 0 /PRIVATE/other\n";
  const r = collect(f.options);
  assert.equal(r.processObservation.status, "UNKNOWN"); assert.equal(r.processObservation.matchedProcessRows, 0);
  assert.equal(r.processObservation.excludedReportedUidRows, 1);
});
test("listener executable correlation additionally requires matching listener owner UID", t => {
  const f = fixture(t);
  f.output.listeners = "p100\nu0\nf21\nn*:28080\n";
  const r = collect(f.options);
  assert.equal(r.listenerObservation.listeners[0].owner, "OTHER_USER");
  assert.equal(r.listenerObservation.listeners[0].executableClass, "NOT_CORRELATED");
});
test("metadata-only recheck never opens candidate files or claims fresh source verification", t => {
  const f = fixture(t);
  f.write(path.join(f.stage, "build-receipt.json"), "intentionally invalid fixture: must not read");
  const io = new Proxy(fs, { get(target, name) {
    if (["openSync", "readSync", "readFileSync"].includes(name)) return () => { throw Error("UNEXPECTED_FILE_OPEN"); };
    return Reflect.get(target, name);
  } });
  const r = collect({ ...f.options, metadataOnly: true, fs: io });
  assert.equal(r.schema, "gp.mac.runtime-metadata-recheck.v1");
  assert.equal(r.status, "METADATA_OBSERVED_RUNTIME_LAUNCH_BLOCKED");
  assert.equal(r.sourceFilesRehashed, 0); assert.equal(r.candidateFileBodiesRead, false);
  assert.equal(r.bytesRead, 0); assert.equal(r.boundMetadata, "PREVIOUS_OPERATOR_REPORT_NOT_RECHECKED");
  assert.equal(r.sourceObservations.meaning, "PREVIOUS_OPERATOR_REPORT_NOT_RECHECKED");
  assert.equal(r.runtimeRequirements.meaning, "PREVIOUS_OPERATOR_REPORT_NOT_RECHECKED");
  assert.equal(f.calls.length, 3); assert.equal(r.productionReady, false);
  const output = build(f.binding, { metadataOnly: true }), marker = "GP_MAC_RUNTIME_PREFLIGHT";
  const body = output.command.slice(output.command.indexOf("\n") + 1, output.command.lastIndexOf(marker));
  new vm.Script(body); assert.ok(body.includes("metadataOnly:true"));
  const html = renderMetadataRecheck(f.binding);
  for (const text of ["reads no candidate file bodies", "counted and excluded", "NOT_RECHECKED", "without sudo"])
    assert.ok(html.includes(text));
});
