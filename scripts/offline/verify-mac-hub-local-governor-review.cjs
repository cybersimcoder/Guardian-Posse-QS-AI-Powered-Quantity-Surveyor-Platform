"use strict";
// Read-only checks. No SQL, patch application, Git, service control or network.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
function read(root, relative) {
  if (typeof relative !== "string" || path.isAbsolute(relative) ||
      relative.split("/").some(p => !p || p === "." || p === "..")) throw Error("Unsafe path");
  const file = path.join(root, relative), stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || !fs.realpathSync(file).startsWith(fs.realpathSync(root) + path.sep))
    throw Error("Unsafe file: " + relative);
  return fs.readFileSync(file);
}
function verify(root = __dirname, targetSource) {
  const manifest = JSON.parse(read(root, "manifest.json"));
  if (manifest.schema !== "gp.mac-hub.local-governor-source-review.v1" ||
      manifest.productionReady !== false || manifest.signature !== "NOT_PROVIDED" ||
      !manifest.files?.length || !manifest.payload?.length || manifest.patches?.length !== 4)
    throw Error("Unexpected review manifest");
  const seen = new Set();
  for (const file of manifest.files) {
    if (seen.has(file.path) || !/^[a-f0-9]{64}$/.test(file.sha256)) throw Error("Invalid inventory");
    seen.add(file.path);
    const bytes = read(root, file.path);
    if (hash(bytes) !== file.sha256 || bytes.length !== file.bytes) throw Error("Source checksum mismatch: " + file.path);
  }
  const actual = [];
  const walk = relative => {
    for (const name of fs.readdirSync(path.join(root, relative))) {
      const p = relative ? relative + "/" + name : name, stat = fs.lstatSync(path.join(root, p));
      if (stat.isSymbolicLink()) throw Error("Review contains a symlink");
      if (stat.isDirectory()) walk(p);
      else actual.push(p);
    }
  };
  walk("");
  if (actual.some(p => p !== "manifest.json" && !seen.has(p))) throw Error("Uninventoried review file");
  if (targetSource) {
    for (const file of manifest.baselineDependencies)
      if (hash(read(targetSource, file.path)) !== file.sha256) throw Error("STOP: target preimage differs: " + file.path);
    for (const file of manifest.payload) {
      const target = path.join(targetSource, file.path);
      try { fs.lstatSync(target); throw Error("STOP: new-file path already exists: " + file.path); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
    }
  }
  return { status: "REVIEW_SOURCE_BYTES_VERIFIED", files: seen.size,
    targetPreimages: targetSource ? "CHECKED_SOURCE_ONLY" : "NOT_CHECKED",
    signature: "NOT_PROVIDED", nativeBuild: "NOT_RUN", nativeAcceptance: "NOT_VERIFIED",
    installation: "NOT_RUN", productionReady: false };
}
module.exports = { verify };
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 2 || args[0] !== "--target-source"))
      throw Error("Optional read-only check: --target-source <exact-checkout-directory>");
    console.log(JSON.stringify(verify(__dirname, args[1]), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}