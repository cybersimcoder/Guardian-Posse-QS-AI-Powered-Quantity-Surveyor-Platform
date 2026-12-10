"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "../.."), read = p => fs.readFileSync(path.join(root, p), "utf8");
test("Mac installer provisions a scoped qualified pair without replacing global tools", () => {
  const s = read("scripts/offline/install-mac-hub.sh");
  assert.ok(s.includes('gp_mac_bootstrap_toolchain "$STRICT_OFFLINE" "$UPDATE_URL_ONLY"'));
  assert.match(s, /\[ "\$NODE_MAJOR" -ge 22 \]/); assert.match(s, /\[ "\$PNPM_VERSION" = "10\.26\.1" \]/);
  assert.ok(!s.includes("corepack prepare pnpm@latest")); assert.ok(!s.includes("npm install -g pnpm"));
  assert.ok(s.indexOf("export NPM_CONFIG_IGNORE_PNPMFILE=true") < s.indexOf('PNPM_VERSION="$(pnpm --version)"'));
  assert.ok(s.indexOf("export COREPACK_ENABLE_NETWORK=0") < s.indexOf('PNPM_VERSION="$(pnpm --version)"'));
});
test("installer keeps dependency hooks off and gates credential/schema activation", () => {
  const s = read("scripts/offline/install-mac-hub.sh"), dependencyBlock = s.slice(s.indexOf('step "6. Installing workspace dependencies"'));
  assert.ok(dependencyBlock.includes("pnpm install --offline --frozen-lockfile --ignore-scripts"));
  assert.ok(dependencyBlock.includes("pnpm install --frozen-lockfile --ignore-scripts"));
  assert.ok(!dependencyBlock.includes("pnpm approve-builds"));
  assert.ok(dependencyBlock.includes("pnpm run build:sovereign-release"));
  assert.ok(dependencyBlock.indexOf("pnpm run build:sovereign-release") < dependencyBlock.indexOf('step "6b. Applying database schema"'));
  const probe = "pnpm --config.ignore-pnpmfile=true --filter @workspace/api-server exec esbuild --version";
  assert.ok(dependencyBlock.includes(probe));
  assert.ok(!dependencyBlock.includes("\npnpm exec esbuild --version"));
  assert.ok(dependencyBlock.indexOf(probe) < dependencyBlock.indexOf("provision-nucleus-credentials.mjs"));
  assert.ok(dependencyBlock.indexOf("pnpm run build:sovereign-release") < dependencyBlock.indexOf("configure-local-hub-auth.cjs"));
  assert.ok(s.includes('set_env_var "NPM_CONFIG_IGNORE_PNPMFILE" "true"'));
});
test("real pnpm resolves an API-only compiler CLI without a root binary or enabled hooks", t => {
  const os = require("node:os"), { spawnSync } = require("node:child_process");
  // Actions installs pnpm inside node_modules/.bin. Resolve that host tool
  // before removing package binary directories from the fixture's PATH.
  const lookup = spawnSync("/bin/sh", ["-c", "command -v pnpm"], {
    env: { PATH: process.env.PATH }, encoding: "utf8", timeout: 30000,
  });
  assert.equal(lookup.status, 0, lookup.error?.code || lookup.stderr);
  const pnpm = lookup.stdout.trim();
  assert.ok(path.isAbsolute(pnpm), "pnpm must resolve to an absolute host tool");
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "gp-api-compiler-scope-"));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const api = path.join(temporary, "artifacts/api-server");
  fs.mkdirSync(path.join(api, "node_modules/.bin"), { recursive: true });
  fs.writeFileSync(path.join(temporary, "package.json"),
    JSON.stringify({ private: true, packageManager: "pnpm@10.26.1" }));
  fs.writeFileSync(path.join(temporary, "pnpm-workspace.yaml"), "packages:\n  - artifacts/*\n");
  fs.writeFileSync(path.join(api, "package.json"), JSON.stringify({ name: "@workspace/api-server" }));
  fs.writeFileSync(path.join(temporary, ".pnpmfile.cjs"), "throw Error('HOOK_MUST_STAY_DISABLED');\n");
  fs.writeFileSync(path.join(api, "node_modules/.bin/esbuild"),
    "#!/bin/sh\nprintf 'API_SCOPED_ESBUILD_FIXTURE\\n'\n", { mode: 0o700 });
  const env = {
    PATH: process.env.PATH.split(path.delimiter).filter(p => !p.includes("node_modules")).join(path.delimiter),
    HOME: temporary, COREPACK_ENABLE_NETWORK: "0", CI: "true",
    NPM_CONFIG_IGNORE_PNPMFILE: "true", npm_config_ignore_pnpmfile: "true",
    NPM_CONFIG_IGNORE_SCRIPTS: "true",
  };
  const run = args => spawnSync(pnpm, ["--config.ignore-pnpmfile=true", ...args],
    { cwd: temporary, env, encoding: "utf8", timeout: 30000 });
  const unscoped = run(["exec", "esbuild", "--version"]);
  assert.notEqual(unscoped.status, 0, "The fixture must not have a root or global esbuild");
  const scoped = run(["--filter", "@workspace/api-server", "exec", "esbuild", "--version"]);
  assert.equal(scoped.status, 0, scoped.error?.code || scoped.stdout + scoped.stderr);
  assert.equal(scoped.stdout.trim(), "API_SCOPED_ESBUILD_FIXTURE");
});
test("Sovereign release includes the customer legal frontend before inventory generation", () => {
  const pkg = JSON.parse(read("package.json")), script = pkg.scripts["build:sovereign-release"];
  const frontend = "BASE_PATH=/ pnpm --fail-if-no-match --filter @workspace/guardian-qs run build";
  assert.ok(script.includes(frontend)); assert.ok(script.indexOf(frontend) < script.indexOf("pnpm run sovereign:integrity"));
  assert.ok(pkg.scripts["test:mac-nucleus-build"].includes("test-mac-nucleus-production-source.cjs"));
  assert.ok(pkg.scripts["test:mac-nucleus-build"].includes("test-mac-nucleus-postbuild-readonly.cjs"));
});
test("privacy and terms share a versioned, scoped notice with explicit evidence limits", () => {
  const legal = read("artifacts/guardian-qs/src/pages/legal.tsx");
  const notice = JSON.parse(read("artifacts/guardian-qs/src/lib/nucleus-pcm-installation-notice.json"));
  assert.ok(legal.includes('nucleus-pcm-installation-notice.json'));
  assert.ok(legal.includes('<NucleusPcmNotice kind="privacy" />')); assert.ok(legal.includes('<NucleusPcmNotice kind="terms" />'));
  assert.equal(notice.version, "nucleus-pcm-installation-2026-10-06");
  assert.equal(notice.privacy.length, 4); assert.equal(notice.terms.length, 4);
  assert.ok(notice.privacy.join(" ").includes("not encryption or redaction"));
  assert.ok(notice.privacy.join(" ").includes("optional receipt mirroring"));
  assert.ok(notice.terms.join(" ").includes("not PCM approval"));
  assert.ok(notice.terms.join(" ").includes("model training"));
});
