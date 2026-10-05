"use strict";
// Source integrity only. No installation, service control or native acceptance.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
function verify(root = path.resolve(__dirname, "../..")) {
  const manifestPath = path.join(root, "scripts/offline/mac-hub-review-source.manifest.json");
  if (!fs.existsSync(manifestPath))
    throw new Error("Historical review manifest is not included in this checkout. For current source, use scripts/offline/verify-mac-hub-source-pin.sh CHECKOUT VERIFIED_COMMIT. Do not generate a replacement attestation or treat source verification as native acceptance.");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.schema !== "gp.mac-hub.review-source.v1" || !Array.isArray(manifest.files) || !manifest.files.length)
    throw new Error("Invalid source manifest");
  const seen = new Set();
  for (const entry of manifest.files) {
    if (typeof entry.path !== "string" || path.isAbsolute(entry.path) ||
        entry.path.split("/").some(p => !p || p === "." || p === "..") ||
        seen.has(entry.path) || !/^[a-f0-9]{64}$/.test(entry.sha256))
      throw new Error("Unsafe source manifest entry");
    seen.add(entry.path);
    const file = path.join(root, entry.path);
    const stat = fs.lstatSync(file);
    let bytes;
    if (entry.mode === "120000") {
      if (!stat.isSymbolicLink()) throw new Error("Expected source symlink: " + entry.path);
      const target = fs.readlinkSync(file);
      if (path.isAbsolute(target) || !path.resolve(path.dirname(file), target).startsWith(root + path.sep))
        throw new Error("Source symlink escapes checkout");
      bytes = Buffer.from(target);
    } else {
      if (!["100644", "100755"].includes(entry.mode) || !stat.isFile() || stat.isSymbolicLink())
        throw new Error("Unexpected source file type");
      if (((stat.mode & 0o111) !== 0) !== (entry.mode === "100755"))
        throw new Error("Source executable mode changed: " + entry.path);
      const resolved = fs.realpathSync(file);
      if (!resolved.startsWith(root + path.sep)) throw new Error("Source file escapes checkout");
      bytes = fs.readFileSync(file);
    }
    if (crypto.createHash("sha256").update(bytes).digest("hex") !== entry.sha256)
      throw new Error("Source checksum mismatch: " + entry.path);
  }
  return {
    mode: "REVIEW_SOURCE_INTEGRITY_VERIFIED", files: manifest.files.length,
    signature: "NOT_PROVIDED", installation: "NOT_RUN", hardwareAcceptance: "NOT_VERIFIED",
    apiTypecheck: manifest.validation.apiTypecheck,
    productionReady: false
  };
}
module.exports = { verify };
if (require.main === module) {
  try { console.log(JSON.stringify(verify(), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}