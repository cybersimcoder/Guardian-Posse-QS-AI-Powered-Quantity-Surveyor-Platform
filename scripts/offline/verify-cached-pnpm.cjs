"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const REFERENCE = Object.freeze({
  archiveSha256: "e8e6e499128f6804f5c92223cd1f2e3f62557102c0c6e254cc99bb2aa229bbf9",
  inventorySha256: "966e615846ed5209ef790e348fa404aacbba220cff53b64738dcf768acc55a4e",
  files: 1068,
});
// Reference override is a trusted test dependency, never taken from a manifest.
function verifyCachedPnpm({ home, uid, inventoryGzipBase64 }, reference = REFERENCE) {
  const stop = code => { throw Object.assign(Error(code), { code }); };
  const hash = b => crypto.createHash("sha256").update(b).digest("hex");
  if (typeof inventoryGzipBase64 !== "string" || inventoryGzipBase64.length > 200000 ||
      !/^[A-Za-z0-9+/=\s]+$/.test(inventoryGzipBase64)) stop("INVALID_CACHED_PNPM_REFERENCE");
  let bytes, rows;
  try {
    bytes = require("node:zlib").gunzipSync(Buffer.from(inventoryGzipBase64, "base64"),
      { maxOutputLength: 512 * 1024 });
    rows = JSON.parse(bytes);
  } catch { stop("INVALID_CACHED_PNPM_REFERENCE"); }
  if (hash(bytes) !== reference.inventorySha256 || !Array.isArray(rows) ||
      rows.length !== reference.files) stop("CACHED_PNPM_REFERENCE_MISMATCH");
  const names = new Map(), dirs = new Set([""]), safe = p => typeof p === "string" &&
    !path.isAbsolute(p) && !/[\x00-\x1f\x7f\\]/.test(p) &&
    p.split("/").every(s => s && s !== "." && s !== "..");
  let total = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 3 || !safe(row[0]) || names.has(row[0]) ||
        !Number.isSafeInteger(row[1]) || row[1] < 0 || row[1] > 24 * 1024 ** 2 ||
        !/^[a-f0-9]{64}$/.test(row[2])) stop("INVALID_CACHED_PNPM_REFERENCE");
    total += row[1]; names.set(row[0], row);
    const parts = row[0].split("/");
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
  }
  if (total > 24 * 1024 ** 2 || !names.has("package.json") || !names.has("bin/pnpm.cjs"))
    stop("INVALID_CACHED_PNPM_REFERENCE");
  if (!path.isAbsolute(home || "")) stop("UNSAFE_CACHED_PNPM_HOME");
  function owned(p, directory) {
    const s = fs.lstatSync(p);
    if (s.isSymbolicLink() || s.uid !== uid || (s.mode & 0o022) ||
        (directory ? !s.isDirectory() : !s.isFile())) stop("UNSAFE_CACHED_PNPM_INPUT");
    return s;
  }
  owned(home, true);
  if (fs.realpathSync(home) !== home) stop("UNSAFE_CACHED_PNPM_HOME");
  const components = [".cache", "node", "corepack", "v1", "pnpm", "10.26.1"];
  let root = home;
  try { for (const component of components) { root = path.join(root, component); owned(root, true); } }
  catch (e) { if (e.code === "ENOENT") stop("OBSERVED_CACHED_PNPM_MISSING"); throw e; }
  const seen = new Set(); let marker = false;
  function walk(relative) {
    const p = path.join(root, relative), s = fs.lstatSync(p);
    if (s.isSymbolicLink() || s.uid !== uid || (s.mode & 0o022)) stop("UNSAFE_CACHED_PNPM_INPUT");
    if (s.isDirectory()) {
      if (!dirs.has(relative)) stop("UNEXPECTED_CACHED_PNPM_INPUT");
      for (const child of fs.readdirSync(p)) walk(relative ? relative + "/" + child : child);
    } else if (s.isFile() && relative === ".corepack") {
      if (s.size > 65536) stop("UNEXPECTED_CACHED_PNPM_INPUT");
      marker = true; // Non-executed Corepack metadata; never read or trusted.
    } else {
      const row = names.get(relative);
      if (!s.isFile() || !row) stop("UNEXPECTED_CACHED_PNPM_INPUT");
      if (s.size !== row[1] || hash(fs.readFileSync(p)) !== row[2]) {
        const error = Object.assign(Error("CACHED_PNPM_FILE_MISMATCH"),
          { code: "CACHED_PNPM_FILE_MISMATCH", toolInput: relative });
        throw error;
      }
      seen.add(relative);
    }
  }
  walk("");
  if (seen.size !== names.size) stop("CACHED_PNPM_FILE_MISSING");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  if (pkg.name !== "pnpm" || pkg.version !== "10.26.1") stop("CACHED_PNPM_VERSION_MISMATCH");
  return { entry: path.join(root, "bin/pnpm.cjs"), filesVerified: seen.size,
    inventorySha256: reference.inventorySha256, corepackMetadataExcluded: marker,
    basis: "PINNED_ARCHIVE_FILE_HASHES_NOT_SIGNATURE", writes: false, toolExecuted: false };
}
module.exports = { verifyCachedPnpm, REFERENCE };
