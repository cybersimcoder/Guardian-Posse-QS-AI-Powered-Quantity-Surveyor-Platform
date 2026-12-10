"use strict";
// Disposable synthetic bytes only. Never a native build or application launch.
const fs = require("node:fs"), path = require("node:path");
const packaging = require("../../../../jacob/packaging-inputs.cjs");
const contract = require("../../../../../lib/verigate-contract/src/jacob-release.json");
function fixture(root, { nativeAgent = true } = {}) {
  function put(p, data) {
    const target = path.join(root, p); fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, typeof data === "string" ? data : JSON.stringify(data));
  }
  put("package.json", {});
  put("pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
  put("lib/verigate-contract/src/jacob-release.json", contract);
  put("scripts/jacob/module-ids.json", contract.frontendDelivery.moduleIds);
  put("lib/brand-tokens/assets/jacob/manifest.json", {});
  put("artifacts/guardian-qs/package.json", {name:"@workspace/guardian-qs",scripts:{build:"fixture"}});
  put("artifacts/api-server/package.json", {dependencies:{express:"fixture"}});
  put("lib/nucleus-sdk/package.json", {name:"@guardian-posse/nucleus-sdk",bin:{"nucleus-field":"dist/bin/nucleus-field.js"}});
  put("artifacts/guardian-qs/index.html", "<!doctype html>");
  for (const p of ["brown-federal-demo/index.html", "brown-federal-workspace/index.html"])
    put(`artifacts/guardian-qs/${p}`, "<!doctype html>");
  const out = contract.frontendDelivery.output;
  for (const id of contract.frontendDelivery.moduleIds) {
    put(`lib/jacob-${id}/package.json`, {});
    put(`lib/jacob-${id}/src/App.tsx`, "// synthetic module");
    put(`artifacts/${id}/package.json`, {});
    put(`artifacts/${id}/public/example.txt`, `synthetic ${id}`);
    put(`${out}/${id}/example.txt`, `synthetic ${id}`);
  }
  fs.mkdirSync(path.join(root,"artifacts/guardian-qs/public"),{recursive:true});
  for (const [p, target] of packaging.aliases(root)) fs.symlinkSync(target, path.join(root,p));
  for (const p of ["index.html","brown-federal-demo/index.html","brown-federal-workspace/index.html",
    "jacob-icons/jacob-32.png","jacob-icons/jacob-180.png","assets/main.js"])
    put(`${out}/${p}`, `synthetic ${p}`);
  const flags = {authMode:"local",localOperatorAccess:"loopback"};
  put(`${out}/owner-access-build.json`, {flags,profile:"native-loopback"});
  for (const p of ["scripts/offline/install-spiderclaw.sh","scripts/offline/check-spiderclaw-field-status.mjs",
    "isolated-governance-monitor/hub-governance-monitor.mjs","lib/nucleus-sdk/dist/bin/nucleus-field.js"])
    put(p, "synthetic prerequisite");
  // Inventory-only fixture: NEVER a native app, signature or execution result.
  if (nativeAgent) {
  const native = "desktop/jacob-native-agent";
  const file = "Guardian Posse LSOA.app/Contents/Resources/app.asar";
  const bytes = "SYNTHETIC_NOT_AN_EXECUTABLE";
  put(`${native}/app/${file}`, bytes);
  put(`${native}/payload.json`, {schema:"gp.jacob.native-agent.v1",platform:"darwin",
    architecture:"arm64",entry:"Guardian Posse LSOA.app",version:"0.1.0",bundleId:"com.guardianposse.lsoa",
    files:[{path:file,type:"file",size:Buffer.byteLength(bytes),
      sha256:require("node:crypto").createHash("sha256").update(bytes).digest("hex")}]});
  }
  put("artifacts/api-server/node_modules/express/package.json",{dependencies:{cookie:"fixture"}});
  put("artifacts/api-server/node_modules/express/node_modules/cookie/package.json",{});
  put("artifacts/guardian-qs/node_modules/vite/package.json",{});
  packaging.writeBuildRecord(root, {inputSha256:"a".repeat(64)}, flags);
  return {root, out:path.join(root,out), put};
}
module.exports = {fixture};
if (require.main === module) fixture(process.argv[2]);
