import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const native = path.join(root, "desktop/lsoa-agent");
const out = path.resolve(process.argv[2] ?? path.join(native, "release/governance-review"));
const entries = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error("Review packages do not include symbolic links.");
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && !entry.name.endsWith(".map")) entries.push(path.relative(root, full).split(path.sep).join("/"));
  }
}
for (const file of ["dist/main.js", "dist/preload.js", "dist/nucleus-ingress.js",
  "dist/renderer/index.html", "dist/governance/inside-outside-contract.json"]) {
  if (!fs.existsSync(path.join(native, file))) throw new Error(`Build native LSOA before packaging; missing ${file}`);
}
walk(path.join(native, "dist"));
entries.push("artifacts/api-server/src/routes/lsoa.ts", "artifacts/api-server/src/lib/lsoaNativeIngress.ts",
  "docs/offline-edition/LSOA_INSIDE_OUTSIDE_GOVERNANCE_HANDOFF.md",
  "docs/offline-edition/LSOA_SPREADSHEET_MAC_RELEASE.md",
  ".github/workflows/release-lsoa-agent.yml");
entries.sort();
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const manifest = { schema: "guardian-posse.lsoa-governance-review-package.v1",
  deliveryKind: "compiled-native-and-matching-hub-source-review-only",
  installableNativeRelease: false, electronRuntimeIncluded: false, modelIncluded: false,
  signatures: "not supplied", receiverAccepted: false, productionReady: false,
  files: entries.map(file => ({ path: file, sha256: hash(fs.readFileSync(path.join(root, file))) })) };
fs.mkdirSync(out, { recursive: true });
const manifestFile = path.join(out, "review-manifest.json");
fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
const zip = path.join(out, "GuardianPosse-LSOA-inside-outside-review.zip");
const result = spawnSync("python3", ["-c", `
import json, pathlib, sys, zipfile
root, manifest_file, output = map(pathlib.Path, sys.argv[1:])
manifest = json.loads(manifest_file.read_text())
with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for name, content in [(item["path"], (root / item["path"]).read_bytes()) for item in manifest["files"]] + [("review-manifest.json", manifest_file.read_bytes())]:
        info = zipfile.ZipInfo(name, date_time=(1980,1,1,0,0,0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        archive.writestr(info, content)
`, root, manifestFile, zip], { stdio: "inherit" });
if (result.error) throw result.error;
if (result.status !== 0) throw new Error("Review ZIP creation failed.");
const contentCheck = spawnSync("python3", [path.join(root, "scripts/release-content-gate.py"), zip], { stdio: "inherit" });
if (contentCheck.status !== 0) throw new Error("Review ZIP content check failed.");
fs.writeFileSync(zip + ".sha256", hash(fs.readFileSync(zip)) + "\n");
console.log(JSON.stringify({ archive: path.relative(root, zip), manifest: path.relative(root, manifestFile),
  sha256: hash(fs.readFileSync(zip)), productionReady: false, installableNativeRelease: false }, null, 2));
