/**
 * Portable, fail-closed Isabelle evaluation runner. No production authority.
 * Node 20+; no npm install, Java installer, archive extraction or native service.
 * Downloaded scripts embed this module verbatim (no runtime module download).
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { Readable, Transform } from "node:stream";

const VERSION = "Isabelle2024";
const SESSIONS = [
  "LegalVerify_Compliance", "VeriGate_Trust",
  "GPRTOS_Properties", "PCM_Compositions",
];
const digest = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const fileHash = (file) => digest(fs.readFileSync(file));
const env = {
  ...process.env,
  COREPACK_ENABLE_NETWORK: "0",
  COREPACK_ENABLE_DOWNLOAD_PROMPT: "0",
  npm_config_offline: "true",
};
let runDir;
let report;

function fail(message) { throw new Error(message); }
function parseArgs() {
  const options = {
    sourceRoot: process.env.GP_SOURCE_ROOT || process.cwd(),
    offline: process.env.GP_STRICT_OFFLINE === "1",
    auditOnly: false, dryRun: false, toolchainOnly: false, fetch: false,
  };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--source-root":
        if (!args[i + 1] || args[i + 1].startsWith("--")) fail("--source-root requires a directory");
        options.sourceRoot = args[++i]; break;
      case "--offline": options.offline = true; break;
      case "--skip-proofs": options.auditOnly = true; break;
      case "--dry-run": options.dryRun = true; break;
      case "--isabelle-only": options.toolchainOnly = true; break;
      case "--fetch-toolchain": options.fetch = true; break;
      case "--no-jdk": break; // Compatibility: this runner NEVER installs Java.
      case "--help":
        console.log(`Usage: bash install-isabelle-harness.sh [--source-root DIR]
  --skip-proofs      Source audit + cached SMT only; never acquire Isabelle.
  --offline          No network provisioning; use complete pre-staged dependencies.
  --dry-run          Read-only preflight; no downloads, proof runs or receipts.
  --isabelle-only    Check the configured toolchain; do not claim proof success.
  --fetch-toolchain  Explicit online acquisition only; requires ISABELLE_URL,
                    ISABELLE_SHA256 and a NEW ISABELLE_TARBALL destination.
  --no-jdk          Legacy no-op; no package managers are ever invoked.
Full evaluation needs ISABELLE_HOME (or ISABELLE_BIN), cached tsx/z3 dependencies,
and the repository's formal/ sources. Receipts are unsigned evaluation records.`);
        process.exit(0);
      default: fail(`Unknown option: ${args[i]}`);
    }
  }
  if (options.fetch && (options.offline || options.auditOnly || options.toolchainOnly)) {
    fail("--fetch-toolchain cannot be combined with offline, audit-only or toolchain-only mode");
  }
  if (options.auditOnly && options.toolchainOnly) fail("Conflicting evaluation modes");
  options.sourceRoot = fs.realpathSync(options.sourceRoot);
  return options;
}

async function hashArchive(file) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

async function verifyArchive(file, expected) {
  if (!/^[a-f0-9]{64}$/.test(expected || "")) {
    fail("An independently trusted ISABELLE_SHA256 is required; no built-in placeholder hashes");
  }
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) fail("Toolchain archive must be a regular file");
  if (await hashArchive(file) !== expected) fail("Toolchain archive SHA-256 mismatch");
}

async function acquire(options) {
  const destination = process.env.ISABELLE_TARBALL;
  const expected = process.env.ISABELLE_SHA256;
  if (options.fetch) {
    if (!destination || !path.isAbsolute(destination)) fail("Use a new absolute ISABELLE_TARBALL destination");
    if (fs.existsSync(destination)) fail("Refusing to overwrite an existing archive");
    if (!/^[a-f0-9]{64}$/.test(expected || "")) fail("Independently trusted ISABELLE_SHA256 required before download");
    const url = new URL(process.env.ISABELLE_URL || "");
    if (url.protocol !== "https:" || url.hostname !== "isabelle.in.tum.de" ||
        url.username || url.password || url.port || url.search || url.hash ||
        !url.pathname.split("/").at(-1)?.startsWith(`${VERSION}_`)) {
      fail("Use an official HTTPS Isabelle2024 distribution URL without credentials or query parameters");
    }
    const space = fs.statfsSync(path.dirname(destination), { bigint: true });
    if (space.bavail * space.bsize < 8n * 1024n ** 3n) {
      fail("Toolchain acquisition requires at least 8 GiB free; no space-guard override");
    }
    if (options.dryRun) {
      console.log("Preflight: explicit verified download requested; no network action performed");
      return;
    }
    const temporary = `${destination}.partial-${crypto.randomUUID()}`;
    try {
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(1800000) });
      if (!response.ok || !response.body) fail("Official toolchain download failed");
      let bytes = 0;
      const bounded = new Transform({
        transform(chunk, _encoding, callback) {
          bytes += chunk.length;
          if (bytes > 4 * 1024 ** 3) callback(new Error("Distribution exceeds the 4 GiB acquisition limit"));
          else callback(null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(response.body), bounded,
        fs.createWriteStream(temporary, { flags: "wx", mode: 0o600 }));
      await verifyArchive(temporary, expected);
      // Atomic, no-clobber publication; never extract or execute downloaded bytes.
      fs.linkSync(temporary, destination);
      console.log("Verified toolchain archive acquired. Stage the official distribution outside the Hub before evaluation.");
    } finally {
      fs.rmSync(temporary, { force: true });
    }
    return;
  }
  if (destination) await verifyArchive(destination, expected);
  // Never fall back to a download when a supplied offline asset is missing.
}

function configuredIsabelle() {
  if (process.platform === "darwin" && process.arch !== "arm64") {
    fail("Mac evaluation requires native ARM64 Node and toolchain, not Rosetta");
  }
  const home = process.env.ISABELLE_HOME;
  const candidates = process.env.ISABELLE_BIN ? [process.env.ISABELLE_BIN] : [
    ...(home ? [path.join(home, "bin/isabelle"), path.join(home, "Isabelle/bin/isabelle")] : []),
    path.join(os.homedir(), VERSION, "bin/isabelle"),
    path.join(os.homedir(), `${VERSION}.app/Isabelle/bin/isabelle`),
    `/Applications/${VERSION}.app/Isabelle/bin/isabelle`,
  ];
  const binary = candidates.find((candidate) => {
    try { fs.accessSync(candidate, fs.constants.X_OK); return fs.statSync(candidate).isFile(); }
    catch { return false; }
  });
  if (!binary || !path.isAbsolute(binary)) {
    fail("Complete cached Isabelle2024 distribution missing. Set absolute ISABELLE_HOME or ISABELLE_BIN; no automatic JDK or component installation");
  }
  const check = spawnSync(binary, ["version"], { env, encoding: "utf8", timeout: 30000, maxBuffer: 65536 });
  if (check.error || check.signal || check.status !== 0 ||
      !/^Isabelle2024(?:\s|$)/m.test(check.stdout || "")) {
    fail("Configured Isabelle2024 toolchain/runtime preflight failed");
  }
  return { binary, version: VERSION, launcherSha256: fileHash(binary) };
}

function cachedDependencies(root) {
  const require = createRequire(path.join(root, "scripts/package.json"));
  try {
    const tsx = require.resolve("tsx/cli");
    require.resolve("z3-solver");
    return tsx;
  } catch {
    fail("Cached tsx/z3-solver dependencies missing. Stage frozen-lockfile dependencies before going offline; this harness never installs packages");
  }
}

function inputs(root) {
  const files = ["formal/ROOT", "scripts/src/check-formal-proofs.ts",
    "scripts/src/isabelle-process.ts", "scripts/src/isabelle-source-staging.ts",
    "scripts/src/check-smt-proofs.ts", "scripts/src/check-smt-bundle.ts"];
  function walk(relative) {
    for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
      const child = `${relative}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile() && entry.name.endsWith(".thy")) files.push(child);
      else if (entry.isSymbolicLink()) fail("Formal input symlinks are not accepted");
    }
  }
  walk("formal");
  return files.sort().map((file) => ({ path: file, sha256: fileHash(path.join(root, file)) }));
}

function gate(id, command, args, cwd, overrides = {}) {
  const logPath = path.join(runDir, `${id}.log`);
  const fd = fs.openSync(logPath, "wx", 0o600);
  let result;
  try {
    result = spawnSync(command, args, {
      cwd, env: { ...env, ...overrides }, stdio: ["ignore", fd, fd], timeout: 1800000,
    });
  } finally { fs.closeSync(fd); }
  const passed = !result.error && !result.signal && result.status === 0;
  report.gates.push({
    id, status: passed ? "PASS" : "FAIL", exitCode: result.status,
    signal: result.signal || null, log: path.basename(logPath), sha256: fileHash(logPath),
  });
  console.log(`${id}: ${passed ? "PASS" : "FAIL"}`);
  if (!passed) fail(`${id} failed; no fully verified result will be issued`);
}

function saveReport() {
  if (!report || !runDir) return;
  fs.writeFileSync(path.join(runDir, "receipt.json"), JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  console.log(`Unsigned evaluation record: ${path.join(runDir, "receipt.json")}`);
}

async function main() {
  if (Number(process.versions.node.split(".")[0]) < 20) fail("Node.js 20+ is required");
  const options = parseArgs();
  if (options.fetch) { await acquire(options); return; }
  const root = options.sourceRoot;
  const sourceInputs = inputs(root);
  const tsx = cachedDependencies(root);
  let toolchain = null;
  if (!options.auditOnly) {
    await acquire(options);
    toolchain = configuredIsabelle();
  }
  if (options.dryRun || options.toolchainOnly) {
    console.log(`Preflight complete (${options.auditOnly ? "audit-only" : VERSION}); no proof result, installation or activation`);
    return;
  }
  runDir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-isabelle-"));
  fs.chmodSync(runDir, 0o700);
  const revision = spawnSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" });
  const dirty = spawnSync("git", ["-C", root, "status", "--porcelain"], { encoding: "utf8" });
  report = {
    schema: "gp.isabelle.evaluation.v1", timestamp: new Date().toISOString(),
    platform: process.platform, architecture: process.arch,
    sourceCommit: revision.status === 0 ? revision.stdout.trim() : null,
    sourceDirty: dirty.status === 0 ? !!dirty.stdout.trim() : null,
    mode: options.auditOnly ? "source-audit+smt" : "isabelle+smt",
    sessions: SESSIONS, toolchain, inputs: sourceInputs, gates: [],
    kernelChecked: false, signed: false, productionReady: false,
    installation: "not_performed", activation: "not_performed", result: "FAIL",
  };
  gate("source-audit", process.execPath, [
    tsx, path.join(root, "scripts/src/check-formal-proofs.ts"),
    "--include-rtos-pcm", "--source-audit-only",
  ], root);
  if (toolchain) {
    // Use the same strict, staged build as the installed entrypoint. Building
    // canonical ROOT directly would collide on shared composition directories.
    gate("isabelle-kernel", process.execPath, [
      tsx, path.join(root, "scripts/src/check-formal-proofs.ts"), "--include-rtos-pcm",
    ], root, {
      ISABELLE_BIN: toolchain.binary, GP_PROOFS_PCM_RTOS: "1",
      PROOFS_ALLOW_MISSING_ISABELLE: "0",
    });
    report.kernelChecked = true;
  } else {
    report.gates.push({ id: "isabelle-kernel", status: "SKIPPED", reason: "explicit source-audit mode" });
  }
  gate("smt-arithmetic", process.execPath, [tsx, path.join(root, "scripts/src/check-smt-proofs.ts")], root);
  gate("smt-bundle", process.execPath, [tsx, path.join(root, "scripts/src/check-smt-bundle.ts")], root);
  if (JSON.stringify(inputs(root)) !== JSON.stringify(sourceInputs)) fail("Proof inputs changed during evaluation");
  report.result = options.auditOnly ? "PARTIAL" : "PASS";
  saveReport();
  console.log(options.auditOnly
    ? "PARTIAL: source audit and SMT passed; Isabelle kernel SKIPPED"
    : "PASS: all required evaluation gates passed; unsigned, NOT production-ready");
}

main().catch((error) => {
  if (report) report.result = "FAIL";
  saveReport();
  // Do not echo child output, URLs, environment values or exception stacks.
  console.error(`Harness failed: ${error.code ? `dependency/file error (${error.code})` : error.message}`);
  process.exitCode = 1;
});
