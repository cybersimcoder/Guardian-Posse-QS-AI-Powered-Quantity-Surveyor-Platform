import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const root = fileURLToPath(new URL("../../",import.meta.url));
const require = createRequire(new URL("../../artifacts/api-server/package.json",import.meta.url));
let esbuild;
try { esbuild = require("esbuild"); }
catch {
  const viteRequire = createRequire(new URL("../../artifacts/guardianposse-grid/package.json",import.meta.url));
  esbuild = createRequire(viteRequire.resolve("vite"))("esbuild");
}
const target = new URL("../../artifacts/guardianposse-grid/public/field-toolkit/",import.meta.url);
fs.mkdirSync(target,{recursive:true});
// Generate from controlled sources on every guidance export; never publish a
// separately edited manual or run any of the commands it contains.
execFileSync("python3", [fileURLToPath(new URL("./build-operator-manual.py", import.meta.url))], { cwd: root, stdio: "pipe" });
fs.copyFileSync(new URL("../../generated-artifacts/guardian-posse-operator-manual/Guardian-Posse-Operator-Manual.html", import.meta.url),
  new URL("Guardian-Posse-Operator-Manual.html", target));
await esbuild.build({entryPoints:[new URL("./hub-workflow.mjs",import.meta.url).pathname],
  outfile:fileURLToPath(new URL("hub-workflow.mjs",target)),bundle:true,platform:"node",format:"esm",target:"node20",
  define:{HUB_INSTALLATION_CONTRACT:fs.readFileSync(new URL("../../config/hub-installation-contract.json",import.meta.url),"utf8")},
  absWorkingDir:root,legalComments:"none",banner:{js:"// Guardian Posse consolidated workflow. Inspectable source; not a release signature."}});
await esbuild.build({entryPoints:[new URL("./hub-lifecycle.mjs",import.meta.url).pathname],
  outfile:fileURLToPath(new URL("hub-lifecycle.mjs",target)),bundle:true,platform:"node",format:"esm",target:"node20",
  absWorkingDir:root,legalComments:"none",banner:{js:"// Hub lifecycle. Preview first; complete installed root required. Checksums are not release signatures."}});
for (const [source,name] of [
  [new URL("../../config/hub-installation-contract.json",import.meta.url),"hub-installation-contract.json"],
  [new URL("./HUB-INSTALLATION-RUNBOOK.md",import.meta.url),"HUB-INSTALLATION-RUNBOOK.md"],
  [new URL("./DATA-CENTER-PCM-PATHS.md",import.meta.url),"DATA-CENTER-PCM-PATHS.md"],
  [new URL("../../docs/offline-edition/DAILY_OPERATOR_SOP.md",import.meta.url),"DAILY-OPERATOR-SOP.md"],
  [new URL("./stop.sh",import.meta.url),"stop.sh"],
  [new URL("./uninstall.sh",import.meta.url),"uninstall.sh"],
  [new URL("./HUB-STOP-UNINSTALL.md",import.meta.url),"HUB-STOP-UNINSTALL.md"],
]) fs.copyFileSync(source,new URL(name,target));
const hashes = {};
for (const name of ["Guardian-Posse-Operator-Manual.html","hub-workflow.mjs","hub-lifecycle.mjs","hub-installation-contract.json","HUB-INSTALLATION-RUNBOOK.md","DATA-CENTER-PCM-PATHS.md","DAILY-OPERATOR-SOP.md","stop.sh","uninstall.sh","HUB-STOP-UNINSTALL.md"]) {
  hashes[name] = createHash("sha256").update(fs.readFileSync(new URL(name,target))).digest("hex");
}
fs.writeFileSync(new URL("hub-workflow-checksums.json",target),JSON.stringify({kind:"checksums-not-signatures",files:hashes},null,2)+"\n");
console.log("Published self-contained Hub workflow, shared contract and runbook (checksums, not release signatures).");
