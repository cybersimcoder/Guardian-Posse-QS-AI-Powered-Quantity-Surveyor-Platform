import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const SNAPSHOT_FILES = Object.freeze([
  "artifacts/api-server/src/app.ts",
  "artifacts/api-server/src/lib/offlineReadinessProbe.ts",
  "pnpm-lock.yaml",
  "scripts/offline/start.sh",
]);
const MAX_BYTES = 16 * 1024 * 1024;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const uid = () => process.getuid();
const sameStat = (a, b) => ["dev", "ino", "size", "mtimeMs", "ctimeMs", "mode", "uid", "nlink"]
  .every(key => a[key] === b[key]);

function directoryChain(directory, privateLeaf = false) {
  if (!path.isAbsolute(directory) || path.resolve(directory) !== directory) throw Error("unsafe-directory");
  let current = path.parse(directory).root;
  for (const part of directory.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current);
    if (!stat.isDirectory() || stat.isSymbolicLink() || ![0, uid()].includes(stat.uid)) throw Error("unsafe-directory");
    if (privateLeaf && (stat.mode & 0o022) && !(stat.mode & 0o1000)) throw Error("unsafe-directory");
  }
  const leaf = fs.lstatSync(directory);
  if (leaf.uid !== uid() || (privateLeaf && (leaf.mode & 0o777) !== 0o700)) throw Error("unsafe-directory");
}

function readSource(root, file) {
  const location = path.join(root, file);
  directoryChain(path.dirname(location));
  const before = fs.lstatSync(location);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 ||
      before.uid !== uid() || before.size > MAX_BYTES) throw Error("unsafe-source-file");
  const fd = fs.openSync(location, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    if (!sameStat(before, fs.fstatSync(fd))) throw Error("source-changed");
    const buffer = Buffer.alloc(before.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const count = fs.readSync(fd, buffer, length, buffer.length - length, null);
      if (!count) break;
      length += count;
    }
    if (length !== before.size || !sameStat(before, fs.fstatSync(fd)) ||
        !sameStat(before, fs.lstatSync(location))) throw Error("source-changed");
    return { bytes: buffer.subarray(0, length), stat: before };
  } finally { fs.closeSync(fd); }
}

function privateWrite(file, bytes) {
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
}

/** Four allowlisted files only. Parent must already be private and outside source. */
export function captureFourFileSnapshot({ root, parent, sourceHead, checkIdentity }) {
  if (!/^[a-f0-9]{40}$/.test(sourceHead) || typeof checkIdentity !== "function") throw Error("identity-required");
  directoryChain(root);
  directoryChain(parent, true);
  if (parent === root || parent.startsWith(root + path.sep)) throw Error("destination-inside-source");
  checkIdentity();
  const inputs = SNAPSHOT_FILES.map(file => ({ file, ...readSource(root, file) }));
  const destination = fs.mkdtempSync(path.join(parent, "four-source-files-"));
  directoryChain(destination, true);
  // An interrupted/failed capture remains private and visibly unsealed; never remove it automatically.
  privateWrite(path.join(destination, "INCOMPLETE"), "Partial source capture; not a recovery backup.\n");
  const files = [];
  for (const input of inputs) {
    const output = path.join(destination, input.file);
    const relativeParent = path.relative(destination, path.dirname(output));
    let current = destination;
    for (const part of relativeParent.split(path.sep).filter(Boolean)) {
      current = path.join(current, part);
      if (!fs.existsSync(current)) fs.mkdirSync(current, { mode: 0o700 });
      directoryChain(current, true);
    }
    privateWrite(output, input.bytes);
    const copied = readSource(destination, input.file);
    if (hash(copied.bytes) !== hash(input.bytes) || (copied.stat.mode & 0o777) !== 0o600)
      throw Error("copy-verification-failed");
    files.push({ file: input.file, bytes: input.bytes.length, sha256: hash(input.bytes),
      originalMode: (input.stat.mode & 0o7777).toString(8), snapshotMode: "600" });
  }
  for (const input of inputs) {
    const after = readSource(root, input.file);
    if (!sameStat(input.stat, after.stat) || hash(input.bytes) !== hash(after.bytes)) throw Error("source-changed");
  }
  checkIdentity();
  const manifest = {
    schema: "gp.mac-hub.four-source-file-snapshot.v1",
    status: "PARTIAL_SOURCE_SNAPSHOT_VERIFIED", capturedAt: new Date().toISOString(),
    sourceHead, files, scope: "four-explicitly-approved-source-files-only",
    excluded: ["withheld-paths", "untracked-entries", "ignored-state", "database", "Keychain", "queues"],
    signature: "NOT_PROVIDED", recoveryAcceptance: "NOT_VERIFIED", readiness: "NOT_READY",
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  privateWrite(path.join(destination, "manifest.json"), manifestBytes);
  if (!fs.readFileSync(path.join(destination, "manifest.json")).equals(manifestBytes))
    throw Error("manifest-verification-failed");
  // Remove only our new marker, never any pre-existing source or state.
  fs.unlinkSync(path.join(destination, "INCOMPLETE"));
  return { status: manifest.status, snapshotName: path.basename(destination), filesCopied: files.length,
    copiedBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    contentsPosted: false, signing: "NOT_PROVIDED", recoveryAcceptance: "NOT_VERIFIED", readiness: "NOT_READY" };
}

export function captureOnMac(args) {
  if (process.platform !== "darwin" || process.arch !== "arm64") throw Error("Mac-only");
  if (args.length !== 3 || !/^[1-9][0-9]{0,9}$/.test(args[0]) ||
      !/^[0-9]{1,5}$/.test(args[1]) || Number(args[1]) < 1 || Number(args[1]) > 65535 ||
      !/^[a-f0-9]{40}$/.test(args[2])) throw Error("invalid-arguments");
  const [pid, port, expectedHead] = args;
  const env = { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", HOME: os.homedir(), LANG: "C",
    GIT_OPTIONAL_LOCKS: "0", GIT_NO_REPLACE_OBJECTS: "1", GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null", GIT_TERMINAL_PROMPT: "0" };
  const run = (command, argv) => {
    const result = spawnSync(command, argv, { env, encoding: "utf8", timeout: 5000,
      maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"] });
    if (result.error || result.status !== 0 || result.signal) throw Error("metadata-unavailable");
    return result.stdout;
  };
  const observeCwd = () => {
    const listener = run("/usr/sbin/lsof", ["-a", "-p", pid, "-nP",
      `-iTCP:${port}`, "-sTCP:LISTEN", "-Fpc"]);
    if (!new RegExp(`^p${pid}$`, "m").test(listener) || !/^c(node|nodejs)$/im.test(listener))
      throw Error("listener-changed");
    const locations = run("/usr/sbin/lsof", ["-a", "-p", pid, "-d", "cwd", "-Fn"])
      .split("\n").filter(line => line.startsWith("n/")).map(line => line.slice(1));
    if (locations.length !== 1) throw Error("cwd-unavailable");
    directoryChain(locations[0]);
    return locations[0];
  };
  const cwd = observeCwd();
  // Refuse Apple's Git-wrapper install prompt, even on an otherwise valid target.
  run("/usr/bin/xcode-select", ["-p"]);
  const git = argv => run("/usr/bin/git", ["--no-optional-locks", "-c", "core.fsmonitor=false",
    "-c", "core.hooksPath=/dev/null", "-C", cwd, ...argv]).trim();
  const root = git(["rev-parse", "--show-toplevel"]);
  directoryChain(root);
  const checkIdentity = () => {
    if (observeCwd() !== cwd || git(["rev-parse", "--show-toplevel"]) !== root ||
        git(["rev-parse", "--verify", "HEAD"]) !== expectedHead) throw Error("identity-changed");
  };
  checkIdentity();
  // Prevalidate all four sources before creating even snapshot infrastructure.
  for (const file of SNAPSHOT_FILES) readSource(root, file);
  const support = path.join(os.homedir(), "Library", "Application Support");
  directoryChain(support);
  let parent = support;
  for (const part of ["GuardianPosse", "SourceBaselines"]) {
    parent = path.join(parent, part);
    if (parent === root || parent.startsWith(root + path.sep)) throw Error("destination-inside-source");
    if (!fs.existsSync(parent)) fs.mkdirSync(parent, { mode: 0o700 });
    if (part === "SourceBaselines") directoryChain(parent, true);
    else {
      directoryChain(parent);
      if (fs.lstatSync(parent).mode & 0o022) throw Error("unsafe-parent");
    }
  }
  return captureFourFileSnapshot({ root, parent, sourceHead: expectedHead, checkIdentity });
}

if (process.argv[1] === "-" || (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))) {
  try { console.log(JSON.stringify(captureOnMac(process.argv.slice(2)), null, 2)); }
  catch (error) {
    const safeReasons = new Set(["Mac-only", "invalid-arguments", "metadata-unavailable",
      "listener-changed", "cwd-unavailable", "identity-changed", "unsafe-directory",
      "unsafe-source-file", "source-changed", "identity-required", "destination-inside-source",
      "unsafe-parent", "copy-verification-failed", "manifest-verification-failed"]);
    console.log(JSON.stringify({ status: "BLOCKED_OR_INCOMPLETE", readiness: "NOT_READY",
      reason: safeReasons.has(error.message) ? error.message : "filesystem-or-io-failure",
      instruction: "Do not retry, delete a partial snapshot, alter permissions or change services. Return this status for review.",
      contentsPosted: false }));
    process.exitCode = 2;
  }
}
