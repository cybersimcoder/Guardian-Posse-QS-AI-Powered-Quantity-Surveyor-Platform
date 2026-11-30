"use strict";
// Read-only source inspection and private staging. Never fetches or modifies Git.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const jacob = require("../jacob/packaging-inputs.cjs");
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const blobId = bytes => crypto.createHash("sha1")
  .update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes])).digest("hex");
const BASES = {
  "guardian-qs": "/", "guardianposse-grid": "/guardianposse-grid/",
  "kojie-talent-scout": "/talent-scout/",
};
function directory(p) {
  const s = fs.lstatSync(p);
  if (!s.isDirectory() || s.isSymbolicLink() ||
      (process.getuid && s.uid !== process.getuid())) throw Error("STOP: invalid operator directory");
  return fs.realpathSync(p);
}
function safePath(p) {
  if (path.isAbsolute(p) || /[\x00-\x1f\x7f\\]/.test(p) ||
      p.split("/").some(x => !x || x === "." || x === "..")) throw Error("STOP: unsafe source path");
  return p;
}
function git(source, args) {
  return execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false",
    "-C", source, ...args], {
    env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
      GIT_NO_REPLACE_OBJECTS: "1", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
    maxBuffer: 16 * 1024 * 1024, timeout: 120000, stdio: ["ignore", "pipe", "pipe"],
  });
}
function readInput(source, row) {
  const parts = row.path.split("/");
  for (let i = 1; i < parts.length; i++)
    if (!fs.lstatSync(path.join(source, ...parts.slice(0, i))).isDirectory() ||
        fs.lstatSync(path.join(source, ...parts.slice(0, i))).isSymbolicLink())
      throw Error("STOP: linked source parent");
  const p = path.join(source, row.path), s = fs.lstatSync(p);
  let bytes;
  if (row.mode === "120000") {
    try { jacob.verifyAlias(source, row.path); }
    catch { throw Error("STOP: unapproved source link"); }
    const target = fs.realpathSync(p);
    if (!target.startsWith(source + path.sep)) throw Error("STOP: source link escaped checkout");
    bytes = Buffer.from(fs.readlinkSync(p));
  } else {
    if (!s.isFile() || s.isSymbolicLink()) throw Error("STOP: non-regular source input");
    if (Boolean(s.mode & 0o111) !== (row.mode === "100755"))
      throw Error("STOP: source executable mode differs from Git");
    bytes = fs.readFileSync(p);
  }
  if (blobId(bytes) !== row.blob) throw Error("STOP: source bytes differ from pinned Git");
  return bytes;
}
function inspectSource(source, pin, home) {
  if (!/^[a-f0-9]{40}$/.test(pin || "")) throw Error("STOP: a full independently supplied commit is required");
  source = directory(source);
  const working = path.join(directory(home), "GuardianPosseHub");
  if (source === working || source.startsWith(working + path.sep))
    throw Error("STOP: never build from the working Hub");
  if (git(source, ["rev-parse", "--show-toplevel"]).toString().trim() !== source ||
      git(source, ["rev-parse", "HEAD"]).toString().trim() !== pin)
    throw Error("STOP: checkout root or source pin differs");
  if (git(source, ["ls-files", "-v"]).toString().split("\n").some(x => /^[a-zS] /.test(x)))
    throw Error("STOP: hidden index flags");
  // Do not use `git status`: refreshing the index or clean filters can have effects.
  // Read the index as data, hash tracked bytes below, and list visible untracked paths.
  if (git(source, ["ls-files", "--others", "--exclude-standard", "-z"]).length)
    throw Error("STOP: source checkout is not clean");
  const indexRows = new Map();
  for (const record of git(source, ["ls-files", "--stage", "-z"]).toString().split("\0").filter(Boolean)) {
    const match = /^(\d+) ([a-f0-9]{40}) 0\t(.+)$/.exec(record);
    if (!match || indexRows.has(match[3])) throw Error("STOP: source checkout is not clean");
    indexRows.set(match[3], { mode: match[1], blob: match[2] });
  }
  const rows = [], names = new Map();
  for (const record of git(source, ["ls-tree", "-rlz", "--full-tree", pin]).toString().split("\0").filter(Boolean)) {
    const m = /^(\d+) (\w+) ([a-f0-9]{40}) +(\d+|-)\t(.+)$/.exec(record);
    if (!m || m[2] !== "blob" || !["100644", "100755", "120000"].includes(m[1]))
      throw Error("STOP: unsupported Git object");
    const p = safePath(m[5]), parts = p.split("/"), name = parts.at(-1);
    if (parts.some(x => [".git", ".local", "node_modules", ".guardianposse", ".gp-nucleus",
        ".ssh", ".aws", ".gnupg"].includes(x)) ||
        ((name === ".env" || name.startsWith(".env.")) && !/\.(example|sample|template)$/.test(name)) ||
        /\.(keychain|p12|pfx|key|tsbuildinfo)$/i.test(name) ||
        (/\.pem$/i.test(name) && !/(\.pub\.pem$|public)/i.test(name)))
      throw Error("STOP: tracked credential, runtime or stale compiler-cache input");
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join("/"), key = prefix.normalize("NFC").toLowerCase();
      if (names.has(key) && names.get(key) !== prefix) throw Error("STOP: Mac case/Unicode collision");
      names.set(key, prefix);
    }
    const row = { path: p, mode: m[1], blob: m[3], bytes: Number(m[4]) };
    const indexed = indexRows.get(p);
    if (!indexed || indexed.mode !== row.mode || indexed.blob !== row.blob)
      throw Error("STOP: source checkout is not clean");
    if (!Number.isSafeInteger(row.bytes) || row.bytes > 256 * 1024 * 1024)
      throw Error("STOP: oversized source input");
    const bytes = readInput(source, row);
    if (name === ".npmrc" && /(_auth(?:token)?|password|username)\s*=/i.test(bytes.toString()))
      throw Error("STOP: credential-bearing npm configuration");
    row.sha256 = digest(bytes); rows.push(row);
  }
  if (!rows.length || rows.reduce((n, x) => n + x.bytes, 0) > 2 * 1024 ** 3)
    throw Error("STOP: invalid or oversized source inventory");
  if (indexRows.size !== rows.length) throw Error("STOP: source checkout is not clean");
  return { source, pin, rows };
}
function deliveryRows(snapshot) {
  return snapshot.rows.filter(row =>
    // Canonical application source is not historical research material.
    (row.path.startsWith("lib/jacob-") && row.path.includes("/src/")) ||
    (
    !/(?:^|\/)(?:patent-filing|retained|source-copies|out|releases|release|research)(?:\/|$)|darpa|neurpac|VeriGate-Bridge-Integration-Whitepaper|VG-HOW-001-VeriGate-Howto|valuation-2026/i.test(row.path) &&
    !row.path.startsWith(".agents/memory/") && !row.path.startsWith(".agents/outputs/") &&
    !["source-manifest.json", "gpcybersecurity-relay-implementation-plan.md",
      "docs/offline-edition/macbook-review-source-inventory.json"].includes(row.path)));
}
function stageSource(snapshot, home) {
  const stage = fs.mkdtempSync(path.join(directory(home), "GuardianPosseHub-isolated-build."));
  fs.chmodSync(stage, 0o700);
  try {
  const source = path.join(stage, "source"); fs.mkdirSync(source, { mode: 0o700 });
  const delivered = deliveryRows(snapshot);
  for (const row of delivered) {
    const bytes = readInput(snapshot.source, row), target = path.join(source, row.path);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    if (row.mode === "120000") continue; // Only create the verified internal alias after regular files.
    fs.writeFileSync(target, bytes, { flag: "wx", mode: row.mode === "100755" ? 0o700 : 0o600 });
  }
  for (const row of delivered.filter(x => x.mode === "120000"))
    fs.symlinkSync(readInput(snapshot.source, row).toString(), path.join(source, row.path));
  execFileSync("python3", [path.resolve(__dirname, "../release-content-gate.py"), source],
    { stdio: ["ignore", "pipe", "pipe"] });
  const inventory = Buffer.from(JSON.stringify(delivered) + "\n");
  fs.writeFileSync(path.join(stage, "source-inventory.json"), inventory, { flag: "wx", mode: 0o600 });
  return { stage, source, deliveredRows: delivered, inventorySha256: digest(inventory) };
  } catch (e) {
    fs.writeFileSync(path.join(stage, "staging-failed.json"), JSON.stringify({
      status: "SOURCE_STAGING_FAILED", sourceCommit: snapshot.pin, productionReady: false,
      installation: "NOT_RUN", applicationStart: "NOT_RUN" }) + "\n", { flag: "wx", mode: 0o600 });
    e.stage = stage; throw e;
  }
}
function products(source) {
  if (jacob.delivery(source)) {
    jacob.checkSource(source);
    const p = JSON.parse(jacob.regular(source, "artifacts/guardian-qs/package.json"));
    if (p.name !== "@workspace/guardian-qs" || !p.scripts?.build)
      throw Error("STOP: unified Jacob frontend build missing");
    return [{ dir: "guardian-qs", name: p.name, basePath: "/", output: "artifacts/guardian-qs/dist/public" }];
  }
  const result = [], seen = new Set();
  for (const dir of fs.readdirSync(path.join(source, "artifacts")).sort()) {
    const root = path.join(source, "artifacts", dir), pkg = path.join(root, "package.json");
    if (!fs.existsSync(pkg)) continue;
    const p = JSON.parse(fs.readFileSync(pkg));
    if (!p.name || seen.has(p.name)) throw Error("STOP: invalid/duplicate artifact package");
    seen.add(p.name);
    if (dir === "api-server") continue;
    if (!fs.existsSync(path.join(root, "vite.config.ts")) || !p.scripts?.build)
      throw Error("STOP: unsupported product build must not be silently skipped");
    result.push({ dir, name: p.name, basePath: BASES[dir] || `/${dir}/`,
      output: `artifacts/${dir}/dist/public` });
  }
  if (!result.length) throw Error("STOP: no product frontends");
  return result;
}
module.exports = { digest, directory, readInput, inspectSource, deliveryRows, stageSource, products };
