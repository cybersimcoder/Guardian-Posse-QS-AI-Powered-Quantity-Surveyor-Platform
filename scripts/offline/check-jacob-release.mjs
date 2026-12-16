#!/usr/bin/env node
/** Read-only source inventory check; does not sign, launch, install or publish. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { validateJacobRelease, jacobCompatibility } from "../../lib/verigate-contract/src/jacob-release.mjs";
import packaging from "../jacob/packaging-inputs.cjs";

export function checkJacobSource(root = fileURLToPath(new URL("../../", import.meta.url))) {
  const contract = validateJacobRelease(JSON.parse(fs.readFileSync(path.join(root,
    "lib/verigate-contract/src/jacob-release.json"), "utf8")));
  const delivered = packaging.checkSource(root);
  const builder = JSON.parse(fs.readFileSync(path.join(root, "scripts/offline/macos-app/electron-builder.json"), "utf8"));
  const shell = JSON.parse(fs.readFileSync(path.join(root, "scripts/offline/macos-app/package.json"), "utf8"));
  const agent = JSON.parse(fs.readFileSync(path.join(root, "desktop/lsoa-agent/package.json"), "utf8"));
  if (contract.desktopDelivery && (contract.desktopRelease !== `hub-shell-${shell.version}` ||
      contract.desktopDelivery.nativeAgent.version !== agent.version))
    throw Error("Desktop or native-agent component version drift");
  if (builder.appId !== contract.bundleId) throw Error("Jacob release must preserve the established bundle ID");
  const inventory = contract.components.filter(row => row.kind === "web-assets").map(row => row.id).sort();
  const pkgSource = fs.readFileSync(path.join(root, "scripts/offline/core-release/build_mac_hub_pkg.py"), "utf8");
  const platforms = /PLATFORMS = \(([\s\S]*?)\)/.exec(pkgSource)?.[1].match(/"([^"]+)"/g)?.map(s => JSON.parse(s)).sort();
  if (JSON.stringify(platforms) !== JSON.stringify(inventory)) throw Error("Jacob web inventory differs from the full-Hub package floor");
  for (const id of inventory) {
    if (!fs.existsSync(path.join(root, "artifacts", id, "package.json"))) throw Error(`Missing web component: ${id}`);
  }
  return { schema: contract.schema, releaseId: contract.releaseId, status: "SOURCE_CONTRACT_VALID_NOT_RELEASE_ACCEPTED",
    customerFacingHubApps: 1, deliveredFrontends: 1, moduleCapabilities: delivered.moduleIds.length,
    webModules: inventory.length, nativeSigning: "NOT_PERFORMED",
    compatibility: jacobCompatibility(contract, contract.desktopRelease, contract.releaseId), releaseReady: false };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(checkJacobSource(), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
