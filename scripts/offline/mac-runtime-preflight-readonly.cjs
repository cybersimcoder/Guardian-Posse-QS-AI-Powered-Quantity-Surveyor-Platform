"use strict";
// Metadata observation only: never import candidate modules or load operational configuration.
function collect({ binding, home = process.env.HOME, host = {
  platform: process.platform, arch: process.arch, node: Number(process.versions.node.split(".")[0]),
  uid: process.getuid?.(),
}, metadataOnly = false, fs: io = require("node:fs"), execute = require("node:child_process").spawnSync } = {}) {
  const path = require("node:path"), crypto = require("node:crypto");
  const fail = code => { throw Object.assign(Error(code), { code }); };
  const sha = b => crypto.createHash("sha256").update(b).digest("hex");
  const hex = s => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
  if (typeof metadataOnly !== "boolean") fail("INVALID_METADATA_ONLY_OPTION");
  if (!binding || !/^[a-f0-9]{40}$/.test(binding.sourceCommit || "") ||
      !/^GuardianPosseHub-build-[a-f0-9]{12}$/.test(binding.buildParentFolder || "") ||
      !/^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(binding.stageFolder || "") ||
      !/^gp-tmp\.[A-Za-z0-9]{6}$/.test(binding.temporaryFolder || "") ||
      !["receiptSha256", "artifactInventorySha256", "postbuildSourceInventorySha256"].every(k => hex(binding[k])) ||
      !["artifactCount", "stepCount", "targetCount"].every(k => Number.isSafeInteger(binding[k]) && binding[k] > 0))
    fail("INVALID_RUNTIME_PREFLIGHT_BINDING");
  if (host.platform !== "darwin" || host.arch !== "arm64" || host.node < 22 ||
      !Number.isInteger(host.uid) || host.uid <= 0) fail("NATIVE_MAC_NODE22_USER_REQUIRED");
  if (typeof home !== "string" || !path.isAbsolute(home) || /[\x00-\x1f\x7f]/.test(home))
    fail("INVALID_OPERATOR_HOME");
  const started = Date.now(); let bytesRead = 0, commandsAttempted = 0;
  function budget(n = 0) {
    bytesRead += n;
    if (bytesRead > 32 * 1024 * 1024 || Date.now() - started > 30000) fail("RUNTIME_PREFLIGHT_BUDGET_REACHED");
  }
  function directory(p, privateOnly = false) {
    const s = io.lstatSync(p);
    if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid ||
        (s.mode & (privateOnly ? 0o077 : 0o022))) fail("UNSAFE_PREFLIGHT_DIRECTORY");
  }
  directory(home); home = io.realpathSync(home);
  const parent = path.join(home, binding.buildParentFolder), stage = path.join(parent, binding.stageFolder);
  const source = path.join(stage, "source"), temporary = path.join(parent, binding.temporaryFolder);
  directory(parent); directory(stage, true); directory(source, true); directory(temporary, true);
  const filesObserved = new Map();
  const same = (a, b) => b.isFile() && a.dev === b.dev && a.ino === b.ino &&
    a.uid === b.uid && a.size === b.size && a.mode === b.mode &&
    a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
  function read(root, relative, max, expected) {
    budget();
    if (path.isAbsolute(relative) || relative.split("/").some(p => !p || p === "." || p === "..") ||
        /[\\\x00-\x1f\x7f]/.test(relative)) fail("UNSAFE_PREFLIGHT_PATH");
    const parts = relative.split("/");
    for (let i = 0; i < parts.length; i++) directory(path.join(root, ...parts.slice(0, i)));
    const file = path.join(root, relative), before = io.lstatSync(file);
    if (!before.isFile() || before.isSymbolicLink() || before.uid !== host.uid || before.size > max)
      fail("UNSAFE_PREFLIGHT_FILE");
    budget(before.size);
    const fd = io.openSync(file, io.constants.O_RDONLY | io.constants.O_NOFOLLOW);
    let bytes;
    try {
      if (!same(before, io.fstatSync(fd))) fail("PREFLIGHT_FILE_CHANGED");
      bytes = Buffer.alloc(before.size); let offset = 0;
      while (offset < bytes.length) {
        budget(); const n = io.readSync(fd, bytes, offset, bytes.length - offset, offset);
        if (!n) fail("PREFLIGHT_FILE_CHANGED"); offset += n;
      }
      if (!same(before, io.fstatSync(fd)) || !same(before, io.lstatSync(file))) fail("PREFLIGHT_FILE_CHANGED");
    } finally { io.closeSync(fd); }
    if (sha(bytes) !== expected) fail("PREFLIGHT_BOUND_HASH_MISMATCH");
    filesObserved.set(file, before); return bytes;
  }
  let receipt, index, database, startup, dependencyNames;
  if (!metadataOnly) {
  receipt = JSON.parse(read(stage, "build-receipt.json", 1024 * 1024, binding.receiptSha256));
  if (receipt.schema !== "gp.mac-hub.isolated-build.v1" || receipt.stage !== stage ||
      receipt.sourceCommit !== binding.sourceCommit || receipt.status !== "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" ||
      receipt.productionReady !== false || receipt.artifactCount !== binding.artifactCount ||
      receipt.artifactInventorySha256 !== binding.artifactInventorySha256 ||
      receipt.postbuildSourceInventorySha256 !== binding.postbuildSourceInventorySha256 ||
      receipt.buildTemporaryDirectory !== temporary || receipt.temporaryDirectoryPolicy !== "PRIVATE_SHORT_SIBLING_RETAINED" ||
      !Array.isArray(receipt.steps) || receipt.steps.length !== binding.stepCount || receipt.steps.some(s => s.status !== "PASS") ||
      !Array.isArray(receipt.targets) || receipt.targets.length !== binding.targetCount ||
      receipt.targets.some(t => t.status !== "COMPILED_NOT_ACCEPTED" || !/^[a-z0-9-]{1,64}$/.test(t.id || "")))
    fail("PREFLIGHT_BUILD_BINDING_MISMATCH");
  const artifacts = JSON.parse(read(stage, "build-artifact-inventory.json", 8 * 1024 * 1024, binding.artifactInventorySha256));
  const rows = JSON.parse(read(stage, "postbuild-source-inventory.json", 16 * 1024 * 1024, binding.postbuildSourceInventorySha256));
  if (!Array.isArray(artifacts) || artifacts.length !== binding.artifactCount ||
      !Array.isArray(rows) || !rows.length || rows.length > 100000) fail("INVALID_PREFLIGHT_INVENTORY");
  const byPath = new Map();
  for (const r of rows) {
    if (!r || typeof r.path !== "string" || byPath.has(r.path) || !hex(r.sha256) ||
        !Number.isSafeInteger(r.bytes) || r.bytes < 0 || !["100644", "100755", "120000"].includes(r.mode))
      fail("INVALID_PREFLIGHT_SOURCE_ROW");
    byPath.set(r.path, r);
  }
  function sourceText(relative) {
    const row = byPath.get(relative);
    if (!row || !["100644", "100755"].includes(row.mode)) fail("PREFLIGHT_SOURCE_NOT_BOUND");
    const bytes = read(source, relative, 1024 * 1024, row.sha256);
    if (bytes.length !== row.bytes) fail("PREFLIGHT_SOURCE_SIZE_CHANGED");
    return bytes.toString("utf8");
  }
  index = sourceText("artifacts/api-server/src/index.ts");
  database = sourceText("lib/db/src/index.ts");
  startup = sourceText("scripts/offline/start.sh");
  const pkg = JSON.parse(sourceText("artifacts/api-server/package.json"));
  if (!pkg.dependencies || typeof pkg.dependencies !== "object" || Array.isArray(pkg.dependencies))
    fail("INVALID_API_DEPENDENCY_DECLARATIONS");
  dependencyNames = Object.keys(pkg.dependencies);
  if (dependencyNames.length > 256 || dependencyNames.some(n => !/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/.test(n)))
    fail("INVALID_API_DEPENDENCY_DECLARATIONS");
  }
  function command(file, args, allowNoRecords = false) {
    budget(); commandsAttempted++;
    try {
      const r = execute(file, args, { cwd: "/", encoding: "utf8", timeout: 5000, maxBuffer: 1024 * 1024,
        env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C", HOME: "/var/empty" },
        stdio: ["ignore", "pipe", "pipe"], shell: false });
      if (r.error || r.signal || typeof r.stdout !== "string" || typeof r.stderr !== "string" ||
          r.stderr.trim() || ![0, ...(allowNoRecords ? [1] : [])].includes(r.status) ||
          Buffer.byteLength(r.stdout) > 1024 * 1024 || (r.status === 1 && r.stdout.trim())) return null;
      budget(); return r.stdout;
    } catch (e) { if (e.code === "RUNTIME_PREFLIGHT_BUDGET_REACHED") throw e; return null; }
  }
  const ps = command("/bin/ps", ["-U", String(host.uid), "-o", "pid=,ppid=,pgid=,uid=,comm="]);
  const processes = new Map(); let psValid = ps !== null && Boolean(ps.trim());
  let processRows = 0, excludedReportedUidRows = 0;
  if (ps !== null) for (const line of ps.split("\n").filter(s => s.trim())) {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/);
    if (!m || ++processRows > 8192) { psValid = false; break; }
    const numeric = m.slice(1, 5).map(Number);
    if (numeric.some(n => !Number.isSafeInteger(n)) || numeric[0] < 1 || numeric[2] < 1) { psValid = false; break; }
    // The selector may return rows whose reported UID differs. They supply no
    // operator process metadata, but do not invalidate other well-formed rows.
    if (numeric[3] !== host.uid) { excludedReportedUidRows++; continue; }
    const name = path.basename(m[5].trim());
    processes.set(numeric[0], { pid: numeric[0], parentPid: numeric[1], processGroup: numeric[2],
      executableClass: ["node", "pnpm", "nginx", "postgres", "ollama", "bash", "zsh", "sh", "launchd", "esbuild"]
        .includes(name) ? name : "OTHER" });
  }
  if (!processes.size) psValid = false;
  function records(text, cwdOnly) {
    if (text === null) return null;
    const result = []; let pid, uid, fd;
    for (const line of text.split("\n").filter(Boolean)) {
      if (/^p[1-9]\d*$/.test(line)) {
        pid = Number(line.slice(1)); if (!Number.isSafeInteger(pid)) return null;
        uid = undefined; fd = undefined;
      }
      else if (/^u\d+$/.test(line)) uid = Number(line.slice(1));
      else if (/^f[a-zA-Z0-9]+$/.test(line)) fd = line.slice(1);
      else if (line.startsWith("n") && pid && Number.isSafeInteger(uid)) {
        if (result.length >= 8192 || (cwdOnly && fd !== "cwd")) return null;
        result.push({ pid, uid, name: line.slice(1) });
      } else return null;
    }
    return result;
  }
  // Use the stock Darwin lsof metadata interface, not Linux-only/cache-control flags.
  // Tool warnings or failures produce UNKNOWN; never retry with broader privileges.
  const cwdRecords = records(command("/usr/sbin/lsof",
    ["-nP", "-a", "-u", String(host.uid), "-d", "cwd", "-F", "pufn"], true), true);
  const listenerRecords = records(command("/usr/sbin/lsof",
    ["-nP", "-iTCP", "-sTCP:LISTEN", "-F", "pufn"], true), false);
  const scopes = [["RETAINED_BUILD", stage], ["RETAINED_TEMPORARY", temporary],
    ["CONVENTIONAL_WORKING_HUB_PATH", path.join(home, "GuardianPosseHub")]];
  const associated = []; let cwdValid = cwdRecords !== null;
  for (const r of cwdRecords || []) {
    if (r.uid !== host.uid || !path.isAbsolute(r.name)) { cwdValid = false; break; }
    const match = scopes.find(([, p]) => r.name === p || r.name.startsWith(p + "/"));
    if (match) associated.push({ pid: r.pid, scope: match[0],
      ...(psValid && processes.has(r.pid) ? processes.get(r.pid) : { processMetadata: "NOT_CORRELATED" }) });
  }
  let listenersValid = listenerRecords !== null; const listeners = [];
  for (const r of listenerRecords || []) {
    const m = r.name.match(/^(\*|[0-9.]+|\[[0-9a-fA-F:%a-zA-Z_.-]+\]):(\d+)$/);
    const port = m ? Number(m[2]) : 0;
    if (!m || port < 1 || port > 65535 || listeners.length >= 512) { listenersValid = false; break; }
    listeners.push({ pid: r.pid, port, owner: r.uid === host.uid ? "OPERATOR" : "OTHER_USER",
      binding: ["127.0.0.1", "[::1]"].includes(m[1]) ? "LOOPBACK" :
        ["*", "0.0.0.0", "[::]"].includes(m[1]) ? "WILDCARD" : "NON_LOOPBACK",
      executableClass: psValid && r.uid === host.uid && processes.has(r.pid)
        ? processes.get(r.pid).executableClass : "NOT_CORRELATED" });
  }
  for (const [file, stat] of filesObserved) {
    budget(); if (!same(stat, io.lstatSync(file))) fail("PREFLIGHT_FILE_CHANGED");
  }
  const complete = psValid && cwdValid && listenersValid;
  return { schema: metadataOnly ? "gp.mac.runtime-metadata-recheck.v1" : "gp.mac.runtime-preflight-readonly.v1",
    status: complete ? "METADATA_OBSERVED_RUNTIME_LAUNCH_BLOCKED" : "PARTIAL_METADATA_RUNTIME_LAUNCH_BLOCKED",
    sourceCommit: binding.sourceCommit, stageFolder: binding.stageFolder,
    boundMetadata: metadataOnly ? "PREVIOUS_OPERATOR_REPORT_NOT_RECHECKED" : "EXTERNAL_HASHES_VERIFIED",
    sourceFilesRehashed: metadataOnly ? 0 : 4, candidateFileBodiesRead: !metadataOnly, bytesRead,
    sourceObservations: metadataOnly ? { meaning: "PREVIOUS_OPERATOR_REPORT_NOT_RECHECKED" } : {
      wildcardBindLiteralPresent: /server\.listen\(port,\s*"0\.0\.0\.0"/.test(index),
      startupTasksInvocationPresent: /void runStartupTasks\(\)/.test(index),
      startupSchemaInitializerPresent: /ensurePiTelemetrySchema/.test(index),
      postgresEnvironmentFallbackMentionPresent: /PGHOST/.test(database),
      normalStartupLoadsOfflineEnvironment: /ENV_FILE=.*\.env\.offline/.test(startup),
      meaning: "PINNED_SOURCE_TEXT_OBSERVATIONS_NOT_ENFORCEMENT_OR_EXECUTION_PROOF",
    },
    runtimeRequirements: metadataOnly ? { meaning: "PREVIOUS_OPERATOR_REPORT_NOT_RECHECKED" } : { declaredApiDependencies: dependencyNames.length,
      declaredCompiledTargetIds: receipt.targets.map(t => t.id),
      selectedNativeCapableDependencies: ["sharp", "canvas", "better-sqlite3", "@napi-rs/canvas", "onnxruntime-node"]
        .filter(n => dependencyNames.includes(n)),
      dependencyResolution: "NOT_ATTEMPTED", dependencyPayloadIntegrity: "NOT_VERIFIED",
      frontendAndApiRouting: "NOT_RUNTIME_VERIFIED", nativeCodecAndRtos: "NOT_BUILT_OR_ACCEPTED" },
    processObservation: { status: psValid && cwdValid ? "OBSERVED" : "UNKNOWN",
      matchedProcessRows: processes.size, excludedReportedUidRows,
      associations: cwdValid ? associated : [], scope: "CURRENT_USER_CWD_ASSOCIATIONS_ONLY",
      historicalBuildTermination: "NOT_PROVEN", processArgumentsAndEnvironmentCollected: false },
    listenerObservation: { status: listenersValid ? "OBSERVED" : "UNKNOWN",
      listeners: listenersValid ? listeners : [], scope: "CURRENT_USER_VISIBLE_TCP_LISTENERS_ONLY",
      portAvailability: "NOT_PROVEN_OR_RESERVED", serviceIdentity: "NOT_VERIFIED" },
    launchBlockers: ["LOOPBACK_AND_OUTBOUND_ISOLATION_NOT_QUALIFIED",
      "BACKGROUND_EFFECT_SUPPRESSION_NOT_QUALIFIED", "DISPOSABLE_DATABASE_AND_TEST_IDENTITY_NOT_APPROVED",
      "RUNTIME_DEPENDENCIES_AND_BROWSER_ROUTING_NOT_QUALIFIED",
      ...(!complete ? ["OS_METADATA_OBSERVATION_INCOMPLETE"] : [])],
    osMetadataCommandsAttempted: commandsAttempted, applicationProcessesStarted: false,
    operationalConfigurationBodiesRead: false, databaseContacted: false, networkRequests: false,
    servicesChanged: false, writesRequested: false, candidateCodeExecuted: false,
    buildAndPayloadAuditRepeated: false, runtimeAcceptance: "NOT_PERFORMED", productionReady: false };
}
// Diagnose the original strict parser, without widening its acceptance policy.
// Only aggregate counts are returned; no process IDs, paths or executable text.
function diagnoseProcessMetadata({ host = { platform: process.platform, arch: process.arch,
  node: Number(process.versions.node.split(".")[0]), uid: process.getuid?.() },
execute = require("node:child_process").spawnSync } = {}) {
  if (host.platform !== "darwin" || host.arch !== "arm64" || host.node < 22 ||
      !Number.isInteger(host.uid) || host.uid <= 0)
    throw Object.assign(Error("NATIVE_MAC_NODE22_USER_REQUIRED"), { code: "NATIVE_MAC_NODE22_USER_REQUIRED" });
  const result = { schema: "gp.mac.process-metadata-diagnostic.v1", status: "PS_COMMAND_FAILED",
    commandAttempts: 1, exitCode: null, signal: null, failureClass: null, stderrPresent: false,
    counts: { nonblankRows: 0, originalParserAcceptedRows: 0, originalFormatMismatch: 0,
      numericPrefixUnrecognized: 0, differentReportedUid: 0, zeroProcessGroup: 0,
      negativeProcessGroup: 0, unsafeOrInvalidNumericFields: 0, missingExecutableText: 0 },
    applicationProcessesStarted: false, candidateFilesRead: false, candidateAuditRepeated: false,
    processArgumentsAndEnvironmentCollected: false, rawProcessMetadataEmitted: false,
    databaseContacted: false, networkRequests: false, servicesChanged: false,
    writesRequested: false, productionReady: false };
  let response;
  try {
    response = execute("/bin/ps", ["-U", String(host.uid), "-o", "pid=,ppid=,pgid=,uid=,comm="],
      { cwd: "/", encoding: "utf8", timeout: 5000, maxBuffer: 1024 * 1024,
        env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C", HOME: "/var/empty" },
        stdio: ["ignore", "pipe", "pipe"], shell: false });
  } catch { result.failureClass = "EXECUTION_THROWN"; return result; }
  if (!response || typeof response !== "object") { result.failureClass = "INVALID_TOOL_RESPONSE"; return result; }
  result.exitCode = Number.isInteger(response.status) && response.status >= 0 && response.status <= 255 ? response.status : null;
  result.signal = ["SIGTERM", "SIGKILL", "SIGABRT", "SIGSEGV", "SIGINT"].includes(response.signal) ? response.signal : null;
  result.stderrPresent = typeof response.stderr === "string" && Boolean(response.stderr.trim());
  if (response.error || response.signal || response.status !== 0 || result.stderrPresent ||
      typeof response.stdout !== "string" || typeof response.stderr !== "string" ||
      Buffer.byteLength(response.stdout) > 1024 * 1024) {
    result.failureClass = response.error ? "SPAWN_ERROR_OR_LIMIT" : response.signal ? "SIGNALLED_OR_TIMEOUT" :
      /keyword not found|illegal keyword|unknown keyword|invalid keyword|illegal option|unknown option|illegal argument/i
        .test(typeof response.stderr === "string" ? response.stderr : "") ? "UNSUPPORTED_FIELD_OR_OPTION" :
        "NONZERO_WARNING_OR_INVALID_OUTPUT";
    return result;
  }
  const counts = result.counts, lines = response.stdout.split("\n").filter(line => line.trim());
  if (lines.length > 8192) { result.failureClass = "ROW_LIMIT"; return result; }
  for (const line of lines) {
    counts.nonblankRows++;
    const original = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/);
    const prefix = line.match(/^\s*(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)(?:\s+(.*))?\s*$/);
    if (!original) counts.originalFormatMismatch++;
    if (!prefix) { counts.numericPrefixUnrecognized++; continue; }
    const n = prefix.slice(1, 5).map(Number);
    if (n.some(v => !Number.isSafeInteger(v)) || n[0] < 1 || n[1] < 0 || n[3] < 0)
      counts.unsafeOrInvalidNumericFields++;
    if (n[2] === 0) counts.zeroProcessGroup++;
    if (n[2] < 0) counts.negativeProcessGroup++;
    if (n[3] !== host.uid) counts.differentReportedUid++;
    if (!prefix[5]?.trim()) counts.missingExecutableText++;
    if (original && n.every(v => Number.isSafeInteger(v)) && n[0] >= 1 && n[2] >= 1 && n[3] === host.uid)
      counts.originalParserAcceptedRows++;
  }
  result.status = !lines.length ? "PS_SAMPLE_EMPTY" :
    counts.originalParserAcceptedRows === counts.nonblankRows ? "PS_SAMPLE_MATCHES_ORIGINAL_PARSER" :
    "PS_PARSER_REJECTION_CLASSIFIED";
  return result;
}
module.exports = { collect, diagnoseProcessMetadata };
