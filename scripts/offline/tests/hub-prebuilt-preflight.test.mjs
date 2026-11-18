import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { HUB_WEB_APPS, inspectPrebuiltRuntime } from "../hub-prebuilt-preflight.mjs";
import { workspacePolicy } from "../core-release/retained-build-compatibility.mjs";
const repo = fileURLToPath(new URL("../../../", import.meta.url));
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-prebuilt-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (name, value) => {
    const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value);
  };
  for (const file of ["artifacts/api-server/dist/index.mjs", "artifacts/api-server/dist/aiEscapeSimulationWorker.mjs",
    "lib/nucleus-sdk/dist/index.js", "lib/nucleus-sdk/dist/bin/nucleus-field.js", "scripts/offline/hub-built-web.mjs",
    ...HUB_WEB_APPS.map(app => `artifacts/${app}/dist/public/index.html`)])
    put(file, "throw Error('PAYLOAD_MUST_NOT_EXECUTE');");
  put("node_modules/ordinary/package.json", '{"name":"ordinary","version":"1.0.0"}');
  return { root, put };
}
test("prebuilt entry presence is explicitly not runtime closure or release approval", t => {
  const f = fixture(t), result = inspectPrebuiltRuntime(f.root);
  assert.equal(result.frontendCount, 11); assert.equal(result.packageManifests, 1);
  for (const field of ["runtimeClosureVerified", "buildBindingVerified", "nativeQualified", "releaseReady"])
    assert.equal(result[field], false);
});
test("all frontend, worker and SDK CLI entries are required", t => {
  for (const file of ["artifacts/api-server/dist/aiEscapeSimulationWorker.mjs", "lib/nucleus-sdk/dist/bin/nucleus-field.js",
    ...HUB_WEB_APPS.map(app => `artifacts/${app}/dist/public/index.html`)]) {
    const f = fixture(t); fs.unlinkSync(path.join(f.root, file)); assert.throws(() => inspectPrebuiltRuntime(f.root));
  }
});
test("rejects named tooling even when nested, not declared or not runtime reachable", t => {
  for (const name of ["picomatch", "vite", "vitest", "eslint", "@workspace/eslint-config", "@typescript-eslint/parser"]) {
    const f = fixture(t);
    f.put("lib/nucleus-sdk/node_modules/vendor/node_modules/tool/package.json", JSON.stringify({ name, version: "1.0.0" }));
    assert.throws(() => inspectPrebuiltRuntime(f.root), /BUILD_TOOL_IN_CUSTOMER_RUNTIME/);
  }
});
test("only internal links are admitted; exclusions do not inspect retained private state", t => {
  const f = fixture(t);
  f.put("lib/runtime/package.json", '{"name":"@fixture/runtime"}');
  fs.mkdirSync(path.join(f.root, "node_modules/@fixture"));
  fs.symlinkSync("../../lib/runtime", path.join(f.root, "node_modules/@fixture/runtime"));
  f.put(".nucleus/retained/package.json", "SYNTHETIC_PRIVATE_INVALID_JSON");
  assert.equal(inspectPrebuiltRuntime(f.root).packageManifests, 2);
  fs.symlinkSync(os.tmpdir(), path.join(f.root, "node_modules/outside"));
  assert.throws(() => inspectPrebuiltRuntime(f.root), /RUNTIME_LINK_ESCAPES_ROOT/);
});
test("internal package links cannot conceal tooling in otherwise unscanned directories", t => {
  const f = fixture(t);
  f.put("lib/hidden/package.json", '{"name":"picomatch","version":"4.0.5"}');
  fs.symlinkSync("../lib/hidden", path.join(f.root, "node_modules/alias"));
  assert.throws(() => inspectPrebuiltRuntime(f.root), /BUILD_TOOL_IN_CUSTOMER_RUNTIME/);
  fs.unlinkSync(path.join(f.root, "node_modules/alias"));
  f.put(".cache/hidden/package.json", '{"name":"picomatch","version":"4.0.5"}');
  fs.symlinkSync("../.cache/hidden", path.join(f.root, "node_modules/alias"));
  assert.throws(() => inspectPrebuiltRuntime(f.root), /RUNTIME_LINK_TO_STATE_REFUSED/);
});
test("native packaging accepts only the reviewed tightened toolchain policy", () => {
  const root = { packageManager: "pnpm@10.26.1", engines: { node: ">=22.23.4 <23" } };
  assert.equal(workspacePolicy({ options: {}, root }).approvalRequired, false);
  for (const node of ["22.x", ">=20", ">=22.23.4", ">=22.23.4 <24", ">=22.0.0 <23"])
    assert.throws(() => workspacePolicy({ options: {}, root: { ...root, engines: { node } } }), /PINNED_WORKSPACE_POLICY/);
  assert.throws(() => workspacePolicy({ options: {}, root: { ...root, packageManager: "pnpm@11.0.0" } }));
});
test("source profile is opt-in, keeps marker gates, chooses compiled executables and does not drop audit checks", () => {
  const source = fs.readFileSync(path.join(repo, "scripts/offline/start.sh"), "utf8");
  assert.match(source, /PREBUILT_ONLY=0/); assert.match(source, /--prebuilt-only\) PREBUILT_ONLY=1/);
  assert.match(source, /readonly PREBUILT_ONLY/);
  assert.match(source, /if \[ "\$PREBUILT_ONLY" = 1 \]; then\n  export NODE_ENV=production/);
  assert.ok(source.indexOf("hub-prebuilt-preflight.mjs") < source.indexOf('source "$ENV_FILE"'));
  assert.match(source, /SOVEREIGN_RUNTIME_ENTRYPOINT="\$REPO_ROOT\/artifacts\/api-server\/dist\/index.mjs"/);
  assert.match(source, /_nucleus_command=\(node "\$REPO_ROOT\/lib\/nucleus-sdk\/dist\/bin\/nucleus-field.js"\)/);
  assert.match(source, /prebuilt.*marker is missing or stale/);
  assert.match(source, /verify-installation-receipt.mjs/);
  const pkg = JSON.parse(fs.readFileSync(path.join(repo, "artifacts/guardian-qs/package.json")));
  assert.equal(pkg.dependencies["@workspace/eslint-config"], undefined);
  assert.equal(pkg.devDependencies["@workspace/eslint-config"], "workspace:*");
  const siblings = [...source.match(/SIBLING_CONFIG=\(([\s\S]*?)\n\s*\)/)[1].matchAll(/"([^:"]+):/g)].map(m => m[1]);
  assert.deepEqual(["guardian-qs", ...siblings].sort(), [...HUB_WEB_APPS].sort());
});
test("real shell rejects an incomplete candidate before loading local configuration or starting services", t => {
  const f = fixture(t);
  const script = path.join(f.root, "scripts/offline/start.sh");
  fs.copyFileSync(path.join(repo, "scripts/offline/start.sh"), script);
  fs.copyFileSync(path.join(repo, "scripts/offline/hub-prebuilt-preflight.mjs"),
    path.join(f.root, "scripts/offline/hub-prebuilt-preflight.mjs"));
  f.put(".env.offline", `touch '${path.join(f.root, "CONFIG_WAS_SOURCED")}'\n`);
  fs.unlinkSync(path.join(f.root, "artifacts/api-server/dist/index.mjs"));
  const run = spawnSync("/bin/bash", [script, "--no-open", "--prebuilt-only"], {
    env: { PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`, HOME: f.root }, encoding: "utf8", timeout: 10000,
  });
  assert.equal(run.status, 20); assert.match(run.stderr, /PREBUILT_RUNTIME_REFUSED/);
  assert.equal(fs.existsSync(path.join(f.root, "CONFIG_WAS_SOURCED")), false);
});
test("prebuilt receipt observes optional pnpm presence without executing it", () => {
  const source = fs.readFileSync(path.join(repo, "scripts/offline/start.sh"), "utf8");
  const block = source.match(/_pnpm_required=true[\s\S]*?\nfi\n/)[0];
  for (const available of [false, true]) {
    const probe = `${available ? "pnpm() { echo TOOL_MUST_NOT_EXECUTE; }\n" : ""}PREBUILT_ONLY=1\n${block}\nprintf '%s:%s:%s' \"$_pnpm_required\" \"$_pnpm_present\" \"$_pnpm_version\"`;
    const run = spawnSync("/bin/bash", ["-c", probe], { env: { PATH: "/no-tools" }, encoding: "utf8", timeout: 5000 });
    assert.equal(run.status, 0);
    assert.equal(run.stdout, `false:${available}:not-used-prebuilt-profile`);
  }
});
test("CLI refuses a contaminated tree without executing any fixture application", t => {
  const f = fixture(t); f.put("node_modules/picomatch/package.json", '{"name":"picomatch","version":"4.0.5"}');
  const run = spawnSync(process.execPath, [path.join(repo, "scripts/offline/hub-prebuilt-preflight.mjs"), "--root", f.root],
    { env: {}, encoding: "utf8", timeout: 10000 });
  assert.equal(run.status, 1); assert.match(run.stderr, /PREBUILT_RUNTIME_REFUSED/);
  assert.doesNotMatch(run.stdout + run.stderr, /PAYLOAD_MUST_NOT_EXECUTE/);
});
