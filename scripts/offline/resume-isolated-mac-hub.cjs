"use strict";
// Resume only an interrupted frozen install. No installation or runtime start.
const fs = require("node:fs"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const core = require("./mac-isolated-build-source.cjs");
const builder = require("./build-isolated-mac-hub.cjs");
const quote = s => "'" + s.replace(/'/g, "'\\''") + "'";
function ownedDirectory(p, privateOnly = false) {
  const s = fs.lstatSync(p);
  if (!s.isDirectory() || s.isSymbolicLink() || fs.realpathSync(p) !== p ||
      (s.mode & (privateOnly ? 0o077 : 0o022)) ||
      (process.getuid && s.uid !== process.getuid()))
    throw Error("STOP: unsafe retained directory");
  return p;
}
function read(stage, relative) {
  const parts = relative.split("/");
  for (let i = 1; i < parts.length; i++) ownedDirectory(path.join(stage, ...parts.slice(0, i)));
  const file = path.join(stage, relative), s = fs.lstatSync(file);
  if (!s.isFile() || s.isSymbolicLink() || (s.mode & 0o022) || s.size > 16 * 1024 * 1024 ||
      (process.getuid && s.uid !== process.getuid()))
    throw Error("STOP: unsafe retained file");
  return fs.readFileSync(file);
}
function absent(p) {
  try { fs.lstatSync(p); return false; }
  catch (e) { if (e.code === "ENOENT") return true; throw e; }
}
function validate({ stage, source, pin, home, pnpm, historicalHash }) {
  if (!/^[a-f0-9]{64}$/.test(historicalHash || "") || !path.isAbsolute(stage || "") ||
      /[\x00-\x1f\x7f]/.test(stage))
    throw Error("STOP: supply an absolute stage and independently retained receipt hash");
  home = core.directory(home);
  if (path.dirname(stage) !== home || !/^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(path.basename(stage)))
    throw Error("STOP: stage must be a direct isolated-build child of operator HOME");
  ownedDirectory(stage, true);
  const bytes = read(stage, "build-receipt.json"), old = JSON.parse(bytes);
  if (core.digest(bytes) !== historicalHash || old.schema !== "gp.mac-hub.isolated-build.v1" ||
      old.status !== "NATIVE_BUILD_FAILED" || old.stage !== stage || old.sourceCommit !== pin ||
      old.node !== process.versions.node || old.platform !== "darwin" || old.architecture !== "arm64" ||
      old.requiredPnpm !== builder.REQUIRED_PNPM || old.pnpm !== builder.REQUIRED_PNPM ||
      old.productionReady !== false || old.installation !== "NOT_RUN" ||
      old.applicationStart !== "NOT_RUN" || old.deviceActions !== "NOT_RUN" ||
      old.dependenciesInstalled || old.processGroupTermination === "UNKNOWN" || old.stageQuarantine ||
      !Array.isArray(old.steps) || old.steps.length !== 2 ||
      old.steps[0].id !== "pnpm-version" || old.steps[0].status !== "PASS" ||
      old.steps[1].id !== "frozen-dependency-install" || old.steps[1].status !== "FAILED")
    throw Error("STOP: only the exact failed frozen-install receipt may resume");
  const snapshot = core.inspectSource(source, pin, home);
  const deliveredRows = core.deliveryRows(snapshot);
  const inventory = read(stage, "source-inventory.json");
  if (core.digest(inventory) !== old.sourceInventorySha256 ||
      !inventory.equals(Buffer.from(JSON.stringify(deliveredRows) + "\n")))
    throw Error("STOP: original and retained source inventories differ");
  const stagedSource = path.join(stage, "source");
  ownedDirectory(stagedSource, true);
  for (const row of deliveredRows) {
    const bytes = core.readInput(stagedSource, row);
    if (core.digest(bytes) !== row.sha256) throw Error("STOP: staged source differs");
  }
  for (const name of ["build-home", "build-tools", "build-config", "build-cache", "build-tmp"])
    ownedDirectory(path.join(stage, name), true);
  ownedDirectory(path.join(stage, "pnpm-store"));
  for (const name of ["empty-user.npmrc", "empty-global.npmrc"])
    if (read(stage, "build-config/" + name).length) throw Error("STOP: retained package configuration differs");
  const selected = builder.tool(pnpm);
  const manager = selected.prefix[0] || selected.command;
  if (core.digest(fs.readFileSync(manager)) !== old.pnpmEntrySha256 ||
      read(stage, "build-tools/pnpm").toString() !==
        "#!/bin/sh\nexec " + [selected.command, ...selected.prefix].map(quote).join(" ") + ' "$@"\n' ||
      (fs.statSync(path.join(stage, "build-tools/pnpm")).mode & 0o777) !== 0o700)
    throw Error("STOP: selected Node or pnpm differs from the historical build");
  const forbidden = ["lib/nucleus-sdk/dist", "isolated-governance-monitor",
    "remaining-compilation", "build-artifact-inventory.json", "postbuild-source-inventory.json",
    ...core.products(stagedSource).map(p => p.output), "artifacts/api-server/dist"];
  for (const p of forbidden)
    if (!absent(path.join(stage, p.startsWith("remaining-") || !p.includes("/") &&
        p.endsWith(".json") ? p : "source/" + p))) throw Error("STOP: occupied compiled/completion output");
  for (const name of fs.readdirSync(stage).filter(n => n.startsWith("resume-attempt."))) {
    ownedDirectory(path.join(stage, name), true);
    const receipt = JSON.parse(read(stage, name + "/build-receipt.json"));
    if (receipt.schema !== old.schema || receipt.stage !== stage || receipt.sourceCommit !== pin ||
        receipt.sourceInventorySha256 !== old.sourceInventorySha256 ||
        receipt.node !== process.versions.node || receipt.requiredPnpm !== builder.REQUIRED_PNPM ||
        receipt.historicalReceiptSha256 !== historicalHash || receipt.status !== "NATIVE_BUILD_FAILED" ||
        receipt.processGroupTermination === "UNKNOWN" || receipt.stageQuarantine ||
        receipt.dependenciesInstalled || receipt.steps?.at(-1)?.id !== "frozen-dependency-install" ||
        receipt.steps.at(-1).status !== "FAILED")
      throw Error("STOP: earlier resume is incomplete or passed dependency installation");
  }
  return { stage, source: stagedSource, snapshot, deliveredRows, inventorySha256: old.sourceInventorySha256 };
}
function observeStopped(stage) {
  // Bounded native cwd observation, not a system-wide absence or security claim.
  const source = path.join(stage, "source");
  const dirs = [source, path.join(source, "lib/nucleus-sdk"),
    ...fs.readdirSync(path.join(source, "artifacts")).map(n => path.join(source, "artifacts", n))
      .filter(p => fs.lstatSync(p).isDirectory())];
  const r = spawnSync("/usr/sbin/lsof", ["-nP", "-t", "-a", "-u", String(process.getuid()),
    "-d", "cwd", ...dirs], { encoding: "utf8", timeout: 30000, maxBuffer: 65536,
    env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LC_ALL: "C" } });
  if (r.error || r.signal || ![0, 1].includes(r.status) || r.stderr?.trim())
    throw Error("STOP: native retained-stage process observation is unknown");
  const pids = r.stdout.trim().split(/\s+/).filter(Boolean);
  if (pids.some(p => !/^\d+$/.test(p) || Number(p) !== process.pid))
    throw Error("STOP: retained-stage working directories are in use");
  return { status: "NO_OTHER_CWD_USERS_OBSERVED", scope: "operator-owned source and package roots",
    systemWideAbsence: "NOT_PROVEN" };
}
function resumeBuild(options) {
  if (typeof options.stage === "string" && path.isAbsolute(options.stage) &&
      !absent(path.join(options.stage, ".resume-lock")))
    throw Error("STOP: resume lock occupied; never auto-break it");
  const initial = validate(options), lock = path.join(initial.stage, ".resume-lock");
  try { fs.mkdirSync(lock, { mode: 0o700 }); }
  catch (e) { if (e.code === "EEXIST") throw Error("STOP: resume lock occupied; never auto-break it"); throw e; }
  const lockStat = fs.lstatSync(lock);
  let retainLock = false;
  try {
    const stopped = (options.verifyStopped || observeStopped)(initial.stage);
    if (!stopped || !["NO_OTHER_CWD_USERS_OBSERVED", "SYNTHETIC"].includes(stopped.status))
      throw Error("STOP: stopped-process observation is unverified");
    const staged = validate(options); // Rebind all inputs after exclusive admission.
    const records = fs.mkdtempSync(path.join(staged.stage, "resume-attempt."));
    fs.chmodSync(records, 0o700); fs.mkdirSync(path.join(records, "logs"), { mode: 0o700 });
    const procedureSha256 = {};
    for (const name of ["resume-isolated-mac-hub.cjs", "build-isolated-mac-hub.cjs",
      "mac-isolated-build-source.cjs", "mac-generated-timestamp-guard.cjs",
      "ensure-staged-nucleus-launcher.cjs", "write-launcher-exclusively.cjs"])
      procedureSha256[name] = core.digest(fs.readFileSync(path.join(__dirname, name)));
    try {
      return builder.build({ snapshot: staged.snapshot, home: options.home, pnpm: options.pnpm,
        run: options.run || builder.runner, retained: { ...staged, records,
          historicalReceiptSha256: options.historicalHash, procedureSha256,
          stageProcessObservation: stopped } });
    } finally {
      if (core.digest(read(staged.stage, "build-receipt.json")) !== options.historicalHash) {
        retainLock = true;
        throw Error("STOP: historical receipt changed during resume; quarantine stage");
      }
    }
  } catch (e) {
    if (e.retainResumeLock || e.quarantineStage) retainLock = true;
    throw e;
  } finally {
    if (!retainLock) {
      const current = fs.lstatSync(lock);
      if (current.dev !== lockStat.dev || current.ino !== lockStat.ino || !current.isDirectory())
        throw Error("STOP: resume lock identity changed; retain for review");
      fs.rmdirSync(lock); // Remove only our own empty lock, never contents or outputs.
    }
  }
}
function main(argv) {
  if (process.platform !== "darwin" || process.arch !== "arm64" || process.getuid?.() === 0 ||
      Number(process.versions.node.split(".")[0]) < 22)
    throw Error("STOP: resume only on the Apple Silicon Mac with the original Node, without sudo");
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === "--confirm-stopped") { if (args[key]) throw Error("STOP: duplicate confirmation"); args[key] = true; continue; }
    if (!["--stage", "--source", "--expected-commit", "--historical-receipt-sha256", "--pnpm"].includes(key) ||
        args[key] || !argv[i + 1] || argv[i + 1].startsWith("--")) throw Error("STOP: invalid resume argument");
    args[key] = argv[++i];
  }
  if (!args["--confirm-stopped"]) throw Error("STOP: operator must confirm the failed build has stopped");
  const space = fs.statfsSync(process.env.HOME);
  if (Number(space.bavail) * Number(space.bsize) < 10 * 1024 ** 3) throw Error("STOP: at least 10 GiB free required");
  return resumeBuild({ stage: args["--stage"], source: args["--source"], pin: args["--expected-commit"],
    home: process.env.HOME, pnpm: args["--pnpm"], historicalHash: args["--historical-receipt-sha256"] });
}
module.exports = { validate, resumeBuild, observeStopped, main };
if (require.main === module) {
  try { const r = main(process.argv.slice(2)); console.log(JSON.stringify(r, null, 2));
    if (r.status === "NATIVE_BUILD_FAILED") process.exitCode = 1;
  } catch (e) { console.error(e.message); if (e.stage) console.error("Retained stage: " + e.stage); process.exitCode = 1; }
}
