import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { hubApps } from "./check-full-hub-links.mjs";

const repo = path.resolve(import.meta.dirname, "../..");
const helper = path.join(repo, "scripts/offline/lib/hub-platform-sources.sh");
function check(root) {
  return spawnSync("bash", ["-c",
    'source "$1"; if gp_hub_require_platform_sources "$2"; then exit 0; else exit 20; fi',
    "_", helper, root], { encoding: "utf8" });
}
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hub-platforms-"));
  for (const [id] of hubApps) {
    const dir = path.join(root, "artifacts", id);
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    for (const file of ["package.json", "index.html", "vite.config.ts"])
      fs.writeFileSync(path.join(dir, file), "synthetic source fixture");
  }
  return root;
}
test("current full-platform checkout has all required source without installing or starting it", () => {
  const result = check(repo);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(`FULL_PLATFORM_SOURCE_PRESENT ${hubApps.length}`));
  assert.match(result.stdout, /not build or native acceptance/);
});
test("every missing application fails, even when the caller uses a conditional", () => {
  for (const [id] of hubApps) {
    const root = fixture();
    try {
      fs.rmSync(path.join(root, "artifacts", id), { recursive: true });
      const result = check(root);
      assert.equal(result.status, 20, id);
      assert.ok(result.stderr.includes(id));
      assert.ok(!result.stdout.includes("SOURCE_PRESENT"));
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  }
});
test("linked source and missing build entrypoints cannot count as complete delivery", () => {
  for (const entry of ["src", "package.json", "index.html", "vite.config.ts"]) {
    const root = fixture();
    try {
      const target = path.join(root, "artifacts/guardian-crm", entry);
      fs.rmSync(target, { recursive: true });
      fs.symlinkSync(path.join(root, "artifacts/guardian-qs", entry), target);
      const result = check(root);
      assert.equal(result.status, 20);
      assert.match(result.stderr, /guardian-crm/);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  }
});
test("production baseline enforces full platforms before migration and listener preflight", () => {
  const source = fs.readFileSync(path.join(repo, "scripts/offline/install-mac-hub.sh"), "utf8");
  const policy = source.slice(source.indexOf('if [ "$PRODUCTION_BASELINE" = 1 ]; then'),
    source.indexOf('if [ "$STRICT_OFFLINE" = 1 ]; then'));
  assert.match(policy, /FULL_PLATFORMS=1/);
  assert.ok(source.indexOf('gp_hub_require_platform_sources "$REPO_ROOT"') <
    source.indexOf('MIGRATION_APPLIED=1\n'));
  assert.match(source, /if \[ "\$FULL_PLATFORMS" = 1 \]; then _PORT_GUARD_ARGS\+=\(--full-platforms\)/);
  assert.match(source, /if \[ "\$FULL_PLATFORMS" = 1 \]; then\s+set_env_var "CORE_ONLY" "0"/);
  const startup = fs.readFileSync(path.join(repo, "scripts/offline/start.sh"), "utf8");
  assert.ok(startup.indexOf('gp_hub_require_platform_sources "$REPO_ROOT"') <
    startup.indexOf("start_logged ollama-offline"));
});
test("native media carries the source preflight required by its installer", () => {
  const contracts = JSON.parse(fs.readFileSync(path.join(repo,
    "scripts/component-packages/component-package-contracts.json"), "utf8"));
  assert.ok(contracts.packages.find(p => p.id === "platform-hub").sources
    .includes("scripts/offline/lib/hub-platform-sources.sh"));
  assert.ok(fs.readFileSync(path.join(repo, "scripts/offline/build-macos-app.sh"), "utf8")
    .includes("scripts/offline/lib/hub-platform-sources.sh"));
});
