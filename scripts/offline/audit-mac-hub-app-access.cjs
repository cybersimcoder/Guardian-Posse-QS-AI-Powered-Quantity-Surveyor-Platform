"use strict";
// Source-only inventory. Does not inspect .env files, accounts, DBs or running Macs.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
function audit(root = path.resolve(__dirname, "../..")) {
  const launchFile = "scripts/offline/start.sh";
  const launch = fs.readFileSync(path.join(root, launchFile), "utf8");
  const block = launch.match(/SIBLING_CONFIG=\(([\s\S]*?)\n  \)/);
  if (!block) throw Error("Native application inventory is not recognized.");
  const names = ["guardian-qs", ...Array.from(block[1].matchAll(/"([^":]+):\d+:[^"]+"/g), m => m[1])];
  const scopes = {
    "guardian-qs": "Local account setup, current platform identity and scoped local operations; hosted projects remain separate.",
    "guardianposse-grid": "Native launcher builds without Clerk; local account and fleet paths exist. Individual backend permission gates still apply.",
    "sovereign-wl-composer": "Customer platform identity is independent; cloud superuser identity remains Clerk-verified.",
    "verified-legal-ai": "Protected legal evidence requires Clerk. Missing configuration now shows a diagnostic, not an import crash.",
    "kojie-talent-scout": "Protected recruiting requires Clerk. Missing configuration now shows a diagnostic, not an import crash.",
    "guardian-crm": "Clerk/legacy GP session paths; no general local-platform account adapter is claimed.",
    "ai-governance-evidence": "Clerk/GP evidence identity; no local account ownership migration is provided.",
    "kojie-tools": "Public calculations are separate from subscription/identity-gated reports and private operations.",
    "forward-plan-engine": "UI availability is not proof of permission to use its protected backend operations.",
    "lsoa-desktop-agent": "Public product page; native agent enrollment is a separate authority.",
    "autospec": "Launcher entry must be checked against delivered source; no local identity qualification is inferred.",
  };
  const apps = names.map(name => {
    const file = `artifacts/${name}/src/App.tsx`;
    const exists = fs.existsSync(path.join(root, file));
    const bytes = exists ? fs.readFileSync(path.join(root, file)) : null;
    return { name, source: file, sourcePresent: exists,
      sha256: bytes ? crypto.createHash("sha256").update(bytes).digest("hex") : null,
      scope: scopes[name] ?? "UNKNOWN: requires independent authorization review",
      nativeLoginAcceptance: "NOT_VERIFIED", allOperationsOfflineQualified: false };
  });
  return { schema: "gp.mac-hub.app-access-source-audit.v1", status: "SOURCE_AUDIT_ONLY",
    productionReady: false, nativeAcceptance: "NOT_VERIFIED", accountsInspected: false,
    applications: apps };
}
module.exports = { audit };
if (require.main === module) console.log(JSON.stringify(audit(), null, 2));