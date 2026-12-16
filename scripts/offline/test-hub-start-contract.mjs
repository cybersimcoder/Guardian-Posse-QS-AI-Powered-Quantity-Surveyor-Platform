import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fieldStatusMatches } from "./check-spiderclaw-field-status.mjs";

const start = readFileSync(resolve("scripts/offline/start.sh"), "utf8");
const macInstall = readFileSync(resolve("scripts/offline/install-mac-hub.sh"), "utf8");
const install = readFileSync(resolve("scripts/offline/install.sh"), "utf8");
const sovereignInstall = readFileSync(resolve("scripts/offline/install-sovereign-package.sh"), "utf8");
const macBuild = readFileSync(resolve("scripts/offline/build-macos-app.sh"), "utf8");
const macPackage = readFileSync(resolve("scripts/offline/macos-app/electron-builder.json"), "utf8");
// Source wiring only: this does not attest a shipped archive or native runtime.
assert.equal(start.split('export GQS_PORT="$GUARDIAN_PORT"').length - 1, 1,
  "shared startup must bind the API probe to the UI port exactly once");
assert.ok(start.indexOf('export GQS_PORT="$GUARDIAN_PORT"') > start.indexOf('GUARDIAN_PORT="${GUARDIAN_PORT:-5173}"'),
  "probe binding must occur after the selected UI port resolves");
assert.ok(macInstall.includes('START_SH="$REPO_ROOT/scripts/offline/start.sh"'),
  "native Mac installer must reference the shared startup");
assert.ok(install.includes('exec bash "${REPO_ROOT}/scripts/offline/start.sh"'),
  "core Hub installer must reference the shared startup");
assert.ok(sovereignInstall.includes('GP_STRICT_OFFLINE=1 bash "$SCRIPT_DIR/install.sh"'),
  "sovereign full-Hub installation must use the shared core installer");
const apps = [
  ["forward-plan-engine", 5174, "/forward-plan-engine/"],
  ["guardianposse-grid", 5176, "/guardianposse-grid/"],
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
assert.match(start, /start_logged "\$\{_app\}" env BASE_PATH="\$\{_base\}" PORT="\$\{_port\}"/);
assert.ok(start.indexOf('echo "  -> READY receipt verified:') < start.indexOf('open "http://localhost:${GUARDIAN_PORT}"'), "browser opens before readiness");
assert.match(install, /chmod 600 "\$ENV_FILE"/);
for (const role of ["encoder", "decoder"]) {
  assert.ok(start.includes(`_nucleus_role_env ${role}`), `Mac launcher omits ${role} credential isolation`);
  assert.ok(start.includes('${NUCLEUS_CREDENTIALS_DIR:-$REPO_ROOT/.nucleus/credentials}/$1'), "Mac launcher must preserve configured custody and isolate per-role state directories");
}
assert.ok(start.includes('provision-nucleus-credentials.mjs'), "Mac startup omits native credential check");
assert.ok(macInstall.includes('provision-nucleus-credentials.mjs'), "Mac installer omits native credential check");
assert.ok(install.includes('provision-nucleus-credentials.mjs'), "offline installer omits native credential check");
assert.ok(start.includes('NUCLEUS_ALLOW_FILE_KEY_FALLBACK=false'), "Mac launcher must forbid file-key fallback");
const roleFunction = start.match(/^_nucleus_role_env\(\) \{[\s\S]*?^\}/m)?.[0];
const mirrorFunction = start.match(/^_nucleus_mirror_env\(\) \{[\s\S]*?^\}/m)?.[0];
assert.ok(roleFunction, "role configuration function must be available for isolated execution");
assert.ok(mirrorFunction, "mirror configuration function must be available for isolated execution");
for (const role of ["encoder", "decoder"]) {
  assert.ok(start.includes(`_nucleus_role_env ${role}\n  _nucleus_mirror_env ${role}`),
    `${role} must bind its mirror after its credentials in the role subprocess`);
}
for (const platform of ["Darwin", "Linux"]) {
  for (const mirrorRoot of [undefined, "", "/Users/example/Library/Application Support/GuardianPosse/Telemetry/mirrors",
    "/approved mirror root/", "/approved 'quoted' $literal; root"]) {
    const result = spawnSync("/bin/bash", ["-c", `set -euo pipefail
node() { printf '%s' fixture-credential-id; }
${roleFunction}
${mirrorFunction}
for role in encoder decoder; do
  (
    _nucleus_role_env "$role"
    _nucleus_mirror_env "$role"
    printf '%s\\n' "\${NUCLEUS_TELEMETRY_MIRROR_CONFIG-unset}"
    printf '%s\\n' "\${NUCLEUS_ED25519_PRIVATE_KEY_FILE-unset}"
    printf '%s\\n' "\${NUCLEUS_CREDENTIAL_BACKEND-unset}"
  )
done
printf '%s\\n' "\${NUCLEUS_TELEMETRY_MIRROR_CONFIG-unset}"
`], {
      encoding: "utf8", timeout: 3000,
      env: {
        OS: platform, REPO_ROOT: "/fixture/source", HOME: "/fixture/home",
        NUCLEUS_CREDENTIALS_DIR: "/retained custody",
        ...(mirrorRoot === undefined ? {} : { NUCLEUS_TELEMETRY_MIRROR_ROOT: mirrorRoot }),
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    const expected = ["encoder", "decoder"].flatMap(role => platform === "Darwin" ? [
      mirrorRoot ? `${mirrorRoot.replace(/\/$/, "")}/${role}/mirror-config.json` : "unset",
      `/retained custody/${role}/private-key.blob`, "keychain",
    ] : ["unset", "unset", "unset"]);
    assert.deepEqual(result.stdout.trimEnd().split("\n"), [...expected, "unset"],
      `${platform}: role-specific mirroring must be explicit, literal and subprocess-local`);
  }
}
const override = spawnSync("/bin/bash", ["-c", `set -euo pipefail
node() { printf '%s' fixture-credential-id; }
${roleFunction}
${mirrorFunction}
_nucleus_role_env encoder
_nucleus_mirror_env encoder
printf '%s\\n' "$NUCLEUS_TELEMETRY_MIRROR_CONFIG"
`], {
  encoding: "utf8", timeout: 3000,
  env: { OS: "Darwin", REPO_ROOT: "/fixture/source",
    NUCLEUS_TELEMETRY_MIRROR_ROOT: "/approved/mirrors",
    NUCLEUS_TELEMETRY_MIRROR_CONFIG: "/inherited/shared-config.json" },
});
assert.equal(override.status, 0, override.stderr);
assert.equal(override.stdout, "/approved/mirrors/encoder/mirror-config.json\n",
  "explicit role root must override an inherited shared mirror configuration");
const inherited = spawnSync("/bin/bash", ["-c", `${mirrorFunction}
_nucleus_mirror_env encoder
printf '%s\\n' "$NUCLEUS_TELEMETRY_MIRROR_CONFIG"
`], {
  encoding: "utf8", timeout: 3000,
  env: { OS: "Darwin", NUCLEUS_TELEMETRY_MIRROR_CONFIG: "/existing/config.json" },
});
assert.equal(inherited.status, 0, inherited.stderr);
assert.equal(inherited.stdout, "/existing/config.json\n",
  "without explicit root opt-in the existing SDK configuration must remain unchanged");
assert.ok(macInstall.indexOf('\n    enroll_hub_fleet_secret\n') > macInstall.indexOf('_poll_url "$API_HEALTH" 45'), "Mac fleet enrollment must wait for API startup");
assert.ok(macBuild.includes('cmp -s "$REPO_ROOT/$source" "$PACKAGED_ROOT/$source"'), "Mac package must reject stale Hub source");
assert.ok(macPackage.includes('!**/.nucleus/**'), "Mac package must exclude local Nucleus credentials");
for (const [name, source] of [["Mac installer", macInstall], ["Hub launcher", start]]) {
  assert.ok(source.includes('check-spiderclaw-field-status.mjs" --ready'), `${name} must require provisioned phase-4 SpiderClaw availability`);
  assert.ok(source.includes("does not prove Pi installation, standalone SpiderClaw activation, or defense-case enforcement"), `${name} must distinguish the route probe from SpiderClaw activation`);
}
assert.ok(start.includes('check-spiderclaw-field-status.mjs" --shape'), "web proxy must verify status shape without inferring activation");
const readyStatus = { phase: 4, ok: true, keys: { provisioned: true } };
for (const invalid of [null, {}, { ...readyStatus, phase: "4" },
  { ...readyStatus, phase: 4.5 }, { ...readyStatus, phase: 5 },
  { ...readyStatus, ok: "true" }, { ...readyStatus, keys: {} }]) {
  assert.equal(fieldStatusMatches(invalid), false);
}
for (const unavailable of [{ ...readyStatus, phase: 3 }, { ...readyStatus, ok: false },
  { ...readyStatus, keys: { provisioned: false } }]) {
  assert.equal(fieldStatusMatches(unavailable), true);
  assert.equal(fieldStatusMatches(unavailable, true), false);
}
assert.equal(fieldStatusMatches(readyStatus, true), true);
for (const [body, flag, code] of [
  [JSON.stringify(readyStatus), "--ready", 0],
  [JSON.stringify({ ...readyStatus, ok: false }), "--ready", 1],
  [JSON.stringify({ ...readyStatus, ok: false }), "--shape", 0],
  ["not-json", "--ready", 1], ["x".repeat(65537), "--ready", 1],
  [JSON.stringify(readyStatus), "--unknown", 2],
]) {
  const result = spawnSync(process.execPath,
    ["scripts/offline/check-spiderclaw-field-status.mjs", flag],
    { input: body, encoding: "utf8", timeout: 3000 });
  assert.equal(result.status, code);
  assert.equal(result.stdout, "", "status verifier must not expose a raw response");
}
console.log("PASS: Hub startup source contracts and installer wiring (not native Mac execution)");