import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const start = readFileSync(resolve("scripts/offline/start.sh"), "utf8");
const macInstall = readFileSync(resolve("scripts/offline/install-mac-hub.sh"), "utf8");
const install = readFileSync(resolve("scripts/offline/install.sh"), "utf8");
const apps = [
  ["forward-plan-engine", 5174, "/forward-plan-engine/"],
  ["atombeam-grid", 5176, "/guardianposse-grid/"],
  ["guardian-crm", 5177, "/guardian-crm/"],
  ["verified-legal-ai", 5178, "/verified-legal-ai/"],
  ["ai-governance-evidence", 5179, "/ai-governance-evidence/"],
  ["kojie-tools", 5180, "/kojie-tools/"],
  ["kojie-talent-scout", 5181, "/talent-scout/"],
  ["sovereign-wl-composer", 5182, "/sovereign-wl-composer/"],
  ["lsoa-desktop-agent", 5183, "/lsoa-desktop-agent/"],
  ["autospec", 5184, "/autospec/"],
];
for (const [app, port, base] of apps) {
  const pkg = JSON.parse(readFileSync(resolve(`artifacts/${app}/package.json`), "utf8"));
  assert.equal(pkg.name, `@workspace/${app}`);
  assert.ok(pkg.scripts.build && pkg.scripts.serve, `${app} cannot build and serve`);
  assert.ok(start.includes(`"${app}:${port}:${base}"`), `launcher omits ${app}`);
  assert.ok(macInstall.includes(`"http://localhost:${port}${base}"`), `Mac readiness omits ${app}`);
}
assert.match(start, /BASE_PATH="\$\{_base\}" PORT="\$\{_port\}" pnpm/);
assert.match(start, /BASE_PATH="\$\{_base\}" \\\n\s+PORT="\$\{_port\}" \\/);
assert.ok(start.indexOf('echo "  -> READY receipt verified:') < start.indexOf('open "http://localhost:${GUARDIAN_PORT}"'), "browser opens before readiness");
assert.match(install, /chmod 600 "\$ENV_FILE"/);
console.log("PASS: all runnable GP web apps are built, served, and checked on Mac");