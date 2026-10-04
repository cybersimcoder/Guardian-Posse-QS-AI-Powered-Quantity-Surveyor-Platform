"use strict";
// Source staging only. No network, package installation, SQL, Keychain or services.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const PIN = "6c595022fa0875974e757991d1794e63bccf64c5";
const TREE = "610a40c1d50c8e7a031e551fc53d4c9c01961fc5";
const MANIFEST_SHA256 = "944930d9c9741af6387ccaa7f8dd4f268e96c94463e5064f7665a1bc96dfdc4c";
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const blob = bytes => crypto.createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
function safePath(relative) {
  if (typeof relative !== "string" || path.isAbsolute(relative) ||
      /[\x00-\x1f\x7f\\]/.test(relative) ||
      relative.split("/").some(part => !part || part === "." || part === ".."))
    throw Error("STOP: unsafe relative source path");
  return relative;
}
function directory(value) {
  const stat = fs.lstatSync(value);
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      (process.getuid && stat.uid !== process.getuid()))
    throw Error("STOP: expected a same-user, non-symlink directory");
  return fs.realpathSync(value);
}
function read(root, relative) {
  safePath(relative);
  const file = path.join(root, relative), stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() ||
      !fs.realpathSync(file).startsWith(root + path.sep))
    throw Error("STOP: unsafe source file: " + relative);
  return fs.readFileSync(file);
}
function exists(file) {
  try { fs.lstatSync(file); return true; }
  catch (error) { if (error.code === "ENOENT") return false; throw error; }
}
function git(root, args) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith("GIT_")) delete env[key];
  Object.assign(env, { GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1",
    GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" });
  return execFileSync("git", ["--no-pager", "--no-optional-locks", "--no-replace-objects",
    "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-C", root, ...args],
  { env, timeout: 180000, maxBuffer: 16 * 1024 * 1024 });
}
function treeEntries(source, pin) {
  const raw = git(source, ["ls-tree", "-r", "-l", "-z", "--full-tree", pin]);
  const names = new Map(), rows = [];
  let total = 0;
  for (const record of raw.toString("utf8").split("\0").filter(Boolean)) {
    const match = /^(\d+) (\w+) ([a-f0-9]{40}) +(\d+|-)\t(.+)$/.exec(record);
    if (!match || match[2] !== "blob" || !["100644", "100755"].includes(match[1]))
      throw Error("STOP: unsupported Git entry (symlink or submodule)");
    const relative = safePath(match[5]), parts = relative.split("/");
    const name = parts.at(-1);
    if (parts.some(p => [".git", ".local", "node_modules", ".guardianposse", ".gp-nucleus"].includes(p)) ||
        ((name === ".env" || name.startsWith(".env.")) && !/\.(example|sample|template)$/.test(name)) ||
        /\.(keychain|p12|pfx|key)$/.test(name) || /(^|[-_])private[-_]key/i.test(name))
      throw Error("STOP: tracked credential/runtime path is not eligible: " + relative);
    for (let n = 1; n <= parts.length; n++) {
      const prefix = parts.slice(0, n).join("/");
      const normalized = prefix.normalize("NFC").toLowerCase();
      if (names.has(normalized) && names.get(normalized) !== prefix)
        throw Error("STOP: case/Unicode-ambiguous source paths");
      names.set(normalized, prefix);
    }
    const size = Number(match[4]);
    if (!Number.isSafeInteger(size) || size < 0 || size > 256 * 1024 * 1024)
      throw Error("STOP: oversized source blob");
    total += size;
    rows.push({ path: relative, mode: match[1], blob: match[3], bytes: size });
  }
  if (!rows.length || rows.length > 50000 || total > 2 * 1024 * 1024 * 1024)
    throw Error("STOP: source inventory outside staging limits");
  return { rows, total };
}
function inventory(root) {
  const files = [];
  function walk(relative) {
    for (const name of fs.readdirSync(path.join(root, relative))) {
      const p = relative ? relative + "/" + name : name, stat = fs.lstatSync(path.join(root, p));
      safePath(p);
      if (stat.isDirectory() && !stat.isSymbolicLink()) walk(p);
      else if (stat.isFile() && !stat.isSymbolicLink()) files.push(p);
      else throw Error("STOP: staging contains a link or special file");
    }
  }
  walk("");
  return files.sort();
}
function stageSource({ review, source, destination,
  expectedPin = PIN, expectedTree = TREE, expectedManifestHash = MANIFEST_SHA256 }) {
  review = directory(review);
  source = directory(source);
  destination = path.resolve(destination);
  const parent = directory(path.dirname(destination));
  if (path.dirname(destination) !== parent || exists(destination) ||
      [review, source].some(root => destination === root || destination.startsWith(root + path.sep)))
    throw Error("STOP: a new separate destination under a non-symlink parent is required");
  if (fs.statSync(parent).mode & 0o022)
    throw Error("STOP: destination parent is writable by another user/group");
  const manifestBytes = read(review, "manifest.json");
  if (sha(manifestBytes) !== expectedManifestHash)
    throw Error("STOP: review manifest differs from the approved candidate");
  const manifest = JSON.parse(manifestBytes);
  if (manifest.baseline !== expectedPin || manifest.files.length !== 73 ||
      manifest.baselineDependencies.length !== 15 || manifest.payload.length !== 37 ||
      manifest.patches.length !== 4) throw Error("STOP: unexpected review scope");
  const verifier = manifest.files.find(row => row.path === "verify-sources.cjs");
  if (!verifier || sha(read(review, verifier.path)) !== verifier.sha256)
    throw Error("STOP: review checker checksum mismatch");
  const { verify } = require(path.join(review, verifier.path));
  verify(review, source);
  function checkIdentity() {
    if (directory(git(source, ["rev-parse", "--show-toplevel"]).toString().trim()) !== source ||
        git(source, ["rev-parse", "HEAD"]).toString().trim() !== expectedPin ||
        git(source, ["rev-parse", expectedPin + "^{tree}"]).toString().trim() !== expectedTree)
      throw Error("STOP: checkout commit/tree identity changed");
  }
  try {
    const partial = git(source, ["config", "--get-regexp",
      "^(extensions\\.partialclone|remote\\..*\\.promisor)$"]);
    if (partial.length) throw Error("STOP: partial/promisor repositories require separate source preparation");
  } catch (error) {
    if (error.status !== 1) throw error;
  }
  checkIdentity();
  const { rows, total } = treeEntries(source, expectedPin);
  const known = new Map(rows.map(row => [row.path, row]));
  for (const row of manifest.baselineDependencies)
    if (known.get(row.path)?.blob !== row.blob)
      throw Error("STOP: source tree dependency mismatch");
  for (const row of manifest.payload)
    if (known.has(row.path)) throw Error("STOP: payload path exists in pinned tree");
  const disk = fs.statfsSync(parent);
  if (Number(disk.bavail) * Number(disk.bsize) < total * 2 + rows.length * 2048 + 16 * 1024 * 1024)
    throw Error("STOP: insufficient space for isolated source and retained archive");
  fs.mkdirSync(destination, { mode: 0o700 });
  const staged = path.join(destination, "source");
  fs.mkdirSync(staged, { mode: 0o700 });
  try {
    const archive = path.join(destination, "pinned-source.tar");
    git(source, ["archive", "--format=tar", "--output=" + archive, expectedPin]);
    fs.chmodSync(archive, 0o600);
    execFileSync("tar", ["-xf", archive, "-C", staged],
      { timeout: 180000, maxBuffer: 1024 * 1024 });
    const originalNames = rows.map(row => row.path).sort();
    if (JSON.stringify(inventory(staged)) !== JSON.stringify(originalNames))
      throw Error("STOP: Git archive omitted or added files; no candidate accepted");
    const originals = new Map();
    for (const row of rows) {
      const bytes = read(staged, row.path);
      if (bytes.length !== row.bytes || blob(bytes) !== row.blob)
        throw Error("STOP: exported source bytes differ: " + row.path);
      fs.chmodSync(path.join(staged, row.path), row.mode === "100755" ? 0o700 : 0o600);
      originals.set(row.path, sha(bytes));
    }
    verify(review, staged);
    const patchPaths = manifest.patches.map(row => path.join(review, safePath(row.patchPath)));
    git(staged, ["apply", "--no-index", "--check", ...patchPaths]);
    git(staged, ["apply", "--no-index", ...patchPaths]);
    for (const row of manifest.payload) {
      const relative = safePath(row.path), target = path.join(staged, relative);
      const bytes = read(review, "payload/" + relative);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      fs.writeFileSync(target, bytes, { flag: "wx", mode: 0o600 });
    }
    const expected = new Map(originals);
    for (const row of manifest.patches) expected.set(row.target, row.candidateSha256);
    for (const row of manifest.payload)
      expected.set(row.path, manifest.files.find(file => file.path === "payload/" + row.path).sha256);
    if (JSON.stringify(inventory(staged)) !== JSON.stringify([...expected.keys()].sort()))
      throw Error("STOP: unexpected final source inventory");
    for (const [relative, digest] of expected)
      if (sha(read(staged, relative)) !== digest) throw Error("STOP: final source mismatch: " + relative);
    checkIdentity();
    verify(review, source);
    const inventoryBytes = Buffer.from(JSON.stringify([...expected].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) + "\n");
    fs.writeFileSync(path.join(destination, "source-inventory.json"),
      inventoryBytes, { flag: "wx", mode: 0o600 });
    const receipt = { schema: "gp.mac-hub.source-staging.v1", status: "SOURCE_STAGED_NOT_BUILT",
      baseline: expectedPin, tree: expectedTree, reviewManifestSha256: expectedManifestHash,
      originalTrackedFiles: rows.length, newPayloadFiles: 37, patchedFiles: 4,
      finalSourceInventorySha256: sha(inventoryBytes), inventoryFile: "source-inventory.json",
      exportedTrackedBytes: total, sourceDirectory: staged, sourceChecks: "PASSED",
      signature: "NOT_PROVIDED", nativeBuild: "NOT_RUN", nativeAcceptance: "NOT_VERIFIED",
      dependenciesInstalled: false, schemaExecution: "NOT_RUN", stateMigration: "NOT_RUN",
      installation: "NOT_RUN", restart: "NOT_RUN", productionReady: false };
    fs.writeFileSync(path.join(destination, "staging-receipt.json"),
      JSON.stringify(receipt, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    return receipt;
  } catch (error) {
    fs.writeFileSync(path.join(destination, "staging-failed.json"),
      JSON.stringify({ status: "STAGING_FAILED", productionReady: false,
        installation: "NOT_RUN", retainedForReview: true }) + "\n", { flag: "wx", mode: 0o600 });
    throw error;
  }
}
module.exports = { stageSource, PIN, TREE, MANIFEST_SHA256 };
if (require.main === module) {
  try {
    if (process.platform !== "darwin" || process.getuid?.() === 0 ||
        Number(process.versions.node.split(".")[0]) < 22)
      throw Error("STOP: run as the Mac operator with Node 22 or later, without sudo");
    const args = process.argv.slice(2);
    if (args.length !== 6 || args[0] !== "--review" || args[2] !== "--source" ||
        args[4] !== "--destination")
      throw Error("Usage: node stage-mac-hub-governance-source.cjs --review <review> --source <fresh-checkout> --destination <new-directory>");
    console.log(JSON.stringify(stageSource({ review: args[1], source: args[3], destination: args[5] }), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}