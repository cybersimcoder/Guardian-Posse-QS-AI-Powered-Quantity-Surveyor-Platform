"use strict";
// Compilation only. No application, installer, database, supervisor or device execution.
const fs = require("node:fs"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const { digest, directory, readInput, inspectSource, deliveryRows, stageSource, products } =
  require("./mac-isolated-build-source.cjs");
const { isGeneratedTimestampPath, isTimestampOnlyGeneratedChange } = require("./mac-generated-timestamp-guard.cjs");
const { ensureStagedNucleusLauncher } = require("./ensure-staged-nucleus-launcher.cjs");
const jacob = require("../jacob/packaging-inputs.cjs");
const REQUIRED_PNPM = "10.26.1";
// Darwin sockaddr_un.sun_path has 104 bytes, including its terminating NUL.
// tsx adds a UID directory and PID socket name to TMPDIR.
const TSX_SOCKET_SUFFIX = "tsx-4294967295/2147483647.pipe";
function createBuildTemporaryDirectory(home) {
  home = directory(home);
  if (fs.statSync(home).mode & 0o022) throw Error("STOP: writable build temporary parent");
  const prefix = path.join(home, "gp-tmp.");
  const fits = root => Buffer.byteLength(path.join(root, TSX_SOCKET_SUFFIX), "utf8") < 104;
  if (!fits(prefix + "XXXXXX"))
    throw Error("STOP: approved build parent is too long for private macOS compiler sockets");
  const root = fs.mkdtempSync(prefix);
  const stat = fs.lstatSync(root);
  if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o077) ||
      fs.realpathSync(root) !== root || (process.getuid && stat.uid !== process.getuid()) || !fits(root))
    throw Error("STOP: unsafe private compiler temporary directory; retained for review");
  return root;
}
function childEnvironment(stage, parent = process.env) {
  const config = path.join(stage, "build-config");
  const env = {
    PATH: path.join(stage, "build-tools") + path.delimiter + path.dirname(process.execPath) +
      path.delimiter + (parent.PATH || "") + path.delimiter + "/usr/bin:/bin:/usr/sbin:/sbin",
    HOME: path.join(stage, "build-home"), TMPDIR: path.join(stage, "build-tmp"),
    XDG_CONFIG_HOME: config, XDG_CACHE_HOME: path.join(stage, "build-cache"),
    NPM_CONFIG_USERCONFIG: path.join(config, "empty-user.npmrc"),
    NPM_CONFIG_GLOBALCONFIG: path.join(config, "empty-global.npmrc"),
    NPM_CONFIG_CACHE: path.join(stage, "build-cache"), NPM_CONFIG_IGNORE_SCRIPTS: "true",
    NPM_CONFIG_IGNORE_PNPMFILE: "true",
    COREPACK_ENABLE_NETWORK: "0", COREPACK_ENABLE_DOWNLOAD_PROMPT: "0",
    COREPACK_ENABLE_PROJECT_SPEC: "0", CI: "true", NODE_ENV: "production",
    TZ: "UTC", LC_ALL: "C", LANG: "C", PORT: "5173", BASE_PATH: "/",
    VITE_GP_AUTH_MODE: "local", VITE_GP_LOCAL_OPERATOR_ACCESS: "loopback",
    VITE_CLERK_PUBLISHABLE_KEY: "",
  };
  // An explicitly selected existing cache may locate pnpm; it grants no application secrets.
  if (parent.COREPACK_HOME) env.COREPACK_HOME = parent.COREPACK_HOME;
  return env;
}
function tool(p) {
  if (!path.isAbsolute(p || "")) throw Error("STOP: supply the existing absolute pnpm executable");
  p = fs.realpathSync(p);
  if (!fs.statSync(p).isFile()) throw Error("STOP: pnpm entry is not a file");
  return /\.[cm]?js$/.test(p) ? { command: process.execPath, prefix: [p] } : { command: p, prefix: [] };
}
function terminateFailedGroup(pid, kill = process.kill.bind(process), pause =
    () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return;
  try {
    try { kill(-pid, "SIGKILL"); } catch (e) { if (e.code === "ESRCH") return; throw e; }
    for (let i = 0; i < 20; i++) {
      try { kill(-pid, 0); } catch (e) { if (e.code === "ESRCH") return; throw e; }
      pause();
    }
  } catch (cause) {
    const error = Error("STOP: failed build process-group termination is unconfirmed");
    error.retainResumeLock = true; error.cause = cause; throw error;
  }
  const error = Error("STOP: failed build process group still present; quarantine stage");
  error.retainResumeLock = true; throw error;
}
function runner(command, args, options) {
  const fd = fs.openSync(options.log, "wx", 0o600);
  try {
    const r = spawnSync(command, args, { cwd: options.cwd, env: options.env, detached: true,
      timeout: 20 * 60 * 1000, killSignal: "SIGKILL",
      stdio: options.capture ? ["ignore", "pipe", fd] : ["ignore", fd, fd],
      maxBuffer: 1024 * 1024 });
    if (r.error || r.signal || r.status !== 0) {
      terminateFailedGroup(r.pid);
      throw Error("STOP: compiler/package-manager step failed; inspect its private log");
    }
    return r.stdout?.toString() || "";
  } finally { fs.closeSync(fd); }
}
function outputInventory(source, root, out = []) {
  const stat = fs.lstatSync(root);
  if (stat.isSymbolicLink()) throw Error("STOP: linked build output");
  if (stat.isDirectory()) for (const p of fs.readdirSync(root).sort()) outputInventory(source, path.join(root, p), out);
  else if (stat.isFile()) {
    const b = fs.readFileSync(root);
    out.push({ path: path.relative(source, root).split(path.sep).join("/"), bytes: b.length, sha256: digest(b) });
  } else throw Error("STOP: special build output");
  return out;
}
function build({ snapshot, home, pnpm, run = runner, retained }) {
  const selected = tool(pnpm), staged = retained || stageSource(snapshot, home);
  const { stage, source } = staged;
  const deliveredRows = staged.deliveredRows || deliveryRows(snapshot);
  const records = retained?.records || stage;
  if (!retained) {
    for (const name of ["build-home", "build-tools", "build-config", "build-cache", "build-tmp", "logs"])
      fs.mkdirSync(path.join(stage, name), { mode: 0o700 });
  // Nested product scripts must use the same selected manager, not a different global shim.
  const quote = s => "'" + s.replace(/'/g, "'\\''") + "'";
  fs.writeFileSync(path.join(stage, "build-tools", "pnpm"),
    "#!/bin/sh\nexec " + [selected.command, ...selected.prefix].map(quote).join(" ") + ' "$@"\n',
    { flag: "wx", mode: 0o700 });
  for (const name of ["empty-user.npmrc", "empty-global.npmrc"])
    fs.writeFileSync(path.join(stage, "build-config", name), "", { flag: "wx", mode: 0o600 });
  }
  const env = childEnvironment(stage), steps = [], targets = [], artifacts = [];
  let frontends;
  const report = { schema: "gp.mac-hub.isolated-build.v1", status: "BUILD_STARTED",
    stage, sourceCommit: snapshot.pin, sourceInventorySha256: staged.inventorySha256,
    node: process.versions.node, platform: process.platform, architecture: process.arch,
    pnpmEntrySha256: digest(fs.readFileSync(selected.prefix[0] || selected.command)),
    requiredPnpm: REQUIRED_PNPM, sourceCheckoutWrites: "NOT_PERFORMED",
    originalSourceReverification: "NOT_COMPLETED", runtimeConfiguration: "NOT_PROVISIONED",
    installHooks: "DISABLED", signing: "NOT_PERFORMED_OR_VERIFIED", nativeBinaries: "NOT_BUILT",
    nativeAcceptance: "NOT_VERIFIED", installation: "NOT_RUN", schemaExecution: "NOT_RUN",
    stateMigration: "NOT_RUN", applicationStart: "NOT_RUN", deviceActions: "NOT_RUN",
    networkSandbox: "NOT_PROVIDED", productionReady: false, steps, targets };
  if (retained) Object.assign(report, {
    historicalReceiptSha256: retained.historicalReceiptSha256,
    historicalReceipt: "UNCHANGED", retainedDownloadStore: "REUSED",
    resumeRecords: path.relative(stage, records), procedureSha256: retained.procedureSha256,
    stageProcessObservation: retained.stageProcessObservation,
  });
  let firstWrite = true;
  const write = () => {
    fs.writeFileSync(path.join(records, "build-receipt.json"), JSON.stringify(report, null, 2) + "\n",
      { mode: 0o600, flag: firstWrite ? "wx" : "w" });
    firstWrite = false;
  };
  function execute(id, args, extra = {}, command = selected.command, prefix = selected.prefix) {
    const step = { id, status: "RUNNING", log: `logs/${steps.length}-${id}.log` };
    steps.push(step); write();
    try {
      const result = run(command, [...prefix, ...args], { cwd: source, env: { ...env, ...extra },
        log: path.join(records, step.log), capture: id === "pnpm-version", step: id });
      step.status = "PASS"; write(); return result;
    } catch (e) { step.status = "FAILED"; write(); throw e; }
  }
  // pnpm 10 accepts --ignore-pnpmfile for install, but rejects it for exec.
  // The config form is parser-compatible. The early child-environment setting
  // above supplies hook suppression before command-specific options are loaded.
  const common = ["--config.ignore-pnpmfile=true"];
  function packageTarget(id, pkg, out, entry, extra = {}) {
    const target = { id, package: pkg, output: out, status: "NOT_RUN" }; targets.push(target); write();
    try {
      if (fs.existsSync(path.join(source, out))) throw Error("STOP: pre-existing active build output");
      execute(`${id}-typecheck`, [...common, "--filter", pkg, "exec", "tsc", "-p", "tsconfig.json", "--noEmit"], extra);
      execute(`${id}-build`, [...common, "--filter", pkg, "run", "build"], extra);
      const p = path.join(source, out, entry);
      if (!fs.lstatSync(p).isFile() || !fs.statSync(p).size) throw Error("STOP: required compiled entry is missing");
      artifacts.push(...outputInventory(source, path.join(source, out)));
      target.status = "COMPILED_NOT_ACCEPTED";
    } catch (e) {
      target.status = "FAILED"; target.failure = e.message;
      if (e.retainResumeLock || e.quarantineStage) throw e;
    }
    write();
  }
  try {
    const expectedInventory = Buffer.from(JSON.stringify(deliveryRows(snapshot)) + "\n");
    const recordedInventory = fs.readFileSync(path.join(stage, "source-inventory.json"));
    if (!recordedInventory.equals(expectedInventory) ||
        digest(recordedInventory) !== staged.inventorySha256 ||
        !Buffer.from(JSON.stringify(deliveredRows) + "\n").equals(expectedInventory))
      throw Error("STOP: staged source inventory differs from the approved delivery scope");
    // Keep the long source/output stage unchanged. Allocate a short, private
    // sibling inside the approved parent, never a shared /tmp or inherited TMPDIR.
    write();
    env.TMPDIR = createBuildTemporaryDirectory(home);
    report.buildTemporaryDirectory = env.TMPDIR;
    report.temporaryDirectoryPolicy = "PRIVATE_SHORT_SIBLING_RETAINED";
    frontends = products(source);
    write();
    const version = execute("pnpm-version", [...common, "--version"]).trim(); report.pnpm = version;
    if (version !== REQUIRED_PNPM) throw Error("STOP: required pnpm 10.26.1; no automatic upgrade or fallback");
    const lockBefore = digest(fs.readFileSync(path.join(source, "pnpm-lock.yaml")));
    execute("frozen-dependency-install", [...common, "install", "--frozen-lockfile", "--ignore-scripts",
      "--prod=false", "--store-dir", path.join(stage, "pnpm-store"),
      "--network-concurrency=4", "--fetch-retries=3", "--fetch-timeout=180000"]);
    report.dependenciesInstalled = true;
    if (digest(fs.readFileSync(path.join(source, "pnpm-lock.yaml"))) !== lockBefore)
      throw Error("STOP: frozen lockfile changed");
    execute("esbuild-toolcheck", [...common, "--filter", "@workspace/api-server", "exec", "esbuild", "--version"]);
    execute("shared-library-types", [...common, "exec", "tsc", "--build"]);
    // SDK's tsc build creates declarations required by the API bundle.
    execute("nucleus-sdk-build", [...common, "--filter", "@guardian-posse/nucleus-sdk", "run", "build"]);
    if (!fs.statSync(path.join(source, "lib/nucleus-sdk/dist/index.js")).size)
      throw Error("STOP: Nucleus SDK output missing");
    artifacts.push(...outputInventory(source, path.join(source, "lib/nucleus-sdk/dist")));
    const cli = artifacts.find(a => a.path === "lib/nucleus-sdk/dist/bin/nucleus-field.js");
    if (!cli) throw Error("STOP: Nucleus SDK CLI output missing");
    report.nucleusCliLauncher = ensureStagedNucleusLauncher(source, cli.sha256);
    artifacts.push(...outputInventory(source, path.join(source, report.nucleusCliLauncher.path)));
    write();
    targets.push({ id: "nucleus-sdk", status: "COMPILED_NOT_ACCEPTED" });
    packageTarget("api-server", "@workspace/api-server", "artifacts/api-server/dist", "index.mjs");
    for (const f of frontends)
      packageTarget(f.dir, f.name, f.output, "index.html", { BASE_PATH: f.basePath });
    try {
      const monitor = path.join(source, "isolated-governance-monitor");
      execute("governance-monitor-build", ["scripts/offline/build-hub-governance-monitor.mjs", monitor], {},
        process.execPath, []);
      if (!fs.statSync(path.join(monitor, "hub-governance-monitor.mjs")).size) throw Error("STOP: monitor output missing");
      artifacts.push(...outputInventory(source, monitor));
      targets.push({ id: "governance-monitor", status: "COMPILED_NOT_ACCEPTED" });
    } catch (e) {
      targets.push({ id: "governance-monitor", status: "FAILED", failure: e.message });
      if (e.retainResumeLock || e.quarantineStage) throw e;
    }
    // Reverify complete original identity after compilation, not just before copying.
    inspectSource(snapshot.source, snapshot.pin, home);
    report.originalSourceReverification = "PASS";
    if (digest(fs.readFileSync(path.join(source, "pnpm-lock.yaml"))) !== lockBefore)
      throw Error("STOP: lockfile changed during compilation");
    const generatedChanges = [], finalSource = [];
    for (const row of deliveredRows) {
      const p = path.join(source, row.path), st = fs.lstatSync(p);
      if (row.mode === "120000") {
        readInput(source, row);
        finalSource.push({ path: row.path, mode: row.mode, bytes: row.bytes, sha256: row.sha256 }); continue;
      }
      if (!st.isFile() || st.isSymbolicLink()) throw Error("STOP: build altered a source file type");
      const bytes = fs.readFileSync(p), hash = digest(bytes);
      if (hash !== row.sha256) {
        const timestampOnly = isGeneratedTimestampPath(row.path) &&
          isTimestampOnlyGeneratedChange(row.path, readInput(snapshot.source, row), bytes);
        const allowed = row.path === "artifacts/api-server/src/services/legalVerifyVerifierAssets.generated.ts" ||
          row.path === "artifacts/guardian-qs/public/product-catalog.json" ||
          row.path.startsWith("artifacts/guardianposse-grid/public/");
        if (!allowed && !timestampOnly) throw Error("STOP: unexpected staged source mutation");
        generatedChanges.push({ path: row.path, beforeSha256: row.sha256, afterSha256: hash,
          ...(timestampOnly ? { validation: "TIMESTAMP_ONLY_EXACT_PINNED_PREIMAGE" } : {}) });
      }
      finalSource.push({ path: row.path, mode: row.mode, bytes: bytes.length, sha256: hash });
    }
    const finalBytes = Buffer.from(JSON.stringify(finalSource) + "\n");
    fs.writeFileSync(path.join(records, "postbuild-source-inventory.json"), finalBytes, { flag: "wx", mode: 0o600 });
    report.postbuildSourceInventorySha256 = digest(finalBytes);
    report.generatedSourceChanges = generatedChanges;
    const inventory = Buffer.from(JSON.stringify(artifacts.sort((a, b) =>
      a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) + "\n");
    fs.writeFileSync(path.join(records, "build-artifact-inventory.json"), inventory, { flag: "wx", mode: 0o600 });
    report.artifactInventorySha256 = digest(inventory); report.artifactCount = artifacts.length;
    report.frontendCount = frontends.length;
    if (jacob.delivery(source) && !targets.some(x => x.status === "FAILED")) {
      const d = jacob.delivery(source), record = JSON.parse(jacob.regular(source, `${d.output}/jacob-desktop-build.json`));
      report.jacobDelivery = { frontendCount: 1, moduleCount: d.moduleIds.length,
        releaseId: d.releaseId, desktopRelease: d.desktopRelease,
        frontendInputSha256: record.inputSha256, runtimeDependencyClosure: "NOT_VERIFIED",
        nativeAcceptance: "NOT_VERIFIED" };
    }
    report.status = targets.some(x => x.status === "FAILED") ? "NATIVE_BUILD_FAILED" : "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED";
    write(); return report;
  } catch (e) {
    if (e.retainResumeLock) report.processGroupTermination = "UNKNOWN";
    if (e.quarantineStage) report.stageQuarantine = "REQUIRED";
    report.status = "NATIVE_BUILD_FAILED"; report.failure = e.message; write();
    e.stage = stage; throw e;
  }
}
function main(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === "--plan" || key === "--build") {
      if (args.mode) throw Error("STOP: select plan OR build");
      args.mode = key; continue;
    }
    if (!["--source", "--expected-commit", "--pnpm"].includes(key) || !argv[i + 1] || args[key])
      throw Error("STOP: invalid or duplicate argument");
    args[key] = argv[++i];
  }
  if (!args.mode) throw Error("STOP: select --plan or explicitly --build");
  const home = directory(process.env.HOME), snapshot = inspectSource(args["--source"], args["--expected-commit"], home);
  if (args.mode === "--plan") return { status: "PLAN_ONLY", sourceCommit: snapshot.pin,
    products: products(snapshot.source), requiredNode: "22+", requiredPnpm: REQUIRED_PNPM,
    writes: false, packageManagerInvoked: false, productionReady: false };
  if (process.platform !== "darwin" || process.getuid?.() === 0 || Number(process.versions.node.split(".")[0]) < 22)
    throw Error("STOP: build on the Mac with existing Node 22+, without sudo");
  const space = fs.statfsSync(home);
  if (Number(space.bavail) * Number(space.bsize) < 10 * 1024 ** 3)
    throw Error("STOP: at least 10 GiB free is required before staging");
  return build({ snapshot, home, pnpm: args["--pnpm"] });
}
module.exports = { childEnvironment, createBuildTemporaryDirectory, tool, outputInventory, build, main, runner, terminateFailedGroup, REQUIRED_PNPM };
if (require.main === module) {
  try { const r = main(process.argv.slice(2)); console.log(JSON.stringify(r, null, 2));
    if (r.status === "NATIVE_BUILD_FAILED") process.exitCode = 1;
  } catch (e) { console.error(e.message); if (e.stage) console.error("Retained build stage: " + e.stage); process.exitCode = 1; }
}
