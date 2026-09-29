import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const start = readFileSync(resolve("scripts/offline/start.sh"), "utf8");
const macInstall = readFileSync(resolve("scripts/offline/install-mac-hub.sh"), "utf8");
const install = readFileSync(resolve("scripts/offline/install.sh"), "utf8");
const macBuild = readFileSync(resolve("scripts/offline/build-macos-app.sh"), "utf8");
const macPackage = readFileSync(resolve("scripts/offline/macos-app/electron-builder.json"), "utf8");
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
for (const role of ["encoder", "decoder"]) {
  assert.ok(start.includes(`_nucleus_role_env ${role}`), `Mac launcher omits ${role} credential isolation`);
  assert.ok(start.includes(`"$REPO_ROOT/.nucleus/credentials/$1"`), "Mac launcher must use per-role state directories");
}
assert.ok(start.includes('provision-nucleus-credentials.mjs'), "Mac startup omits native credential check");
assert.ok(macInstall.includes('provision-nucleus-credentials.mjs'), "Mac installer omits native credential check");
assert.ok(install.includes('provision-nucleus-credentials.mjs'), "offline installer omits native credential check");
assert.ok(start.includes('NUCLEUS_ALLOW_FILE_KEY_FALLBACK=false'), "Mac launcher must forbid file-key fallback");
assert.ok(macInstall.indexOf('\n    enroll_hub_fleet_secret\n') > macInstall.indexOf('_poll_url "$API_HEALTH" 45'), "Mac fleet enrollment must wait for API startup");
assert.ok(macBuild.includes('cmp -s "$REPO_ROOT/$source" "$PACKAGED_ROOT/$source"'), "Mac package must reject stale Hub source");
assert.ok(macPackage.includes('!**/.nucleus/**'), "Mac package must exclude local Nucleus credentials");
for (const [name, source] of [["Mac installer", macInstall], ["Hub launcher", start]]) {
  assert.ok(source.includes('typeof r.phase==="number"&&typeof r.ok==="boolean"'), `${name} must validate SpiderClaw field-status response shape`);
  assert.ok(source.includes("does not prove Pi installation, standalone SpiderClaw activation, or defense-case enforcement"), `${name} must distinguish the route probe from SpiderClaw activation`);
}
console.log("PASS: all runnable GP web apps are built, served, and checked on Mac");