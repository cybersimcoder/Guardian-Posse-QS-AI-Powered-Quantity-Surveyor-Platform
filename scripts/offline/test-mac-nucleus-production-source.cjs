"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "../.."), read = p => fs.readFileSync(path.join(root, p), "utf8");
test("Mac installer refuses incompatible toolchains without global provisioning", () => {
  const s = read("scripts/offline/install-mac-hub.sh");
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
  assert.ok(dependencyBlock.includes("pnpm run build:mac-hub-source"));
  assert.ok(dependencyBlock.indexOf("pnpm run build:mac-hub-source") < dependencyBlock.indexOf('step "6b. Applying database schema"'));
  const probe = dependencyBlock.indexOf("pnpm --filter @workspace/api-server exec esbuild --version");
  assert.ok(probe >= 0 && probe < dependencyBlock.indexOf("provision-nucleus-credentials.mjs"));
  assert.ok(dependencyBlock.indexOf("pnpm run build:mac-hub-source") < dependencyBlock.indexOf("configure-local-hub-auth.cjs"));
  assert.ok(s.includes('set_env_var "NPM_CONFIG_IGNORE_PNPMFILE" "true"'));
});
test("Hub source installation verifies shared bytes without weakening release-media validation", () => {
  const pkg = JSON.parse(read("package.json"));
  const source = pkg.scripts["build:mac-hub-source"];
  assert.match(source, /^pnpm run build:sovereign-source && /);
  assert.ok(source.includes("pnpm run sovereign:integrity:shared && pnpm run sovereign:integrity:shared:check"));
  assert.ok(pkg.scripts["build:sovereign-source"].includes("pnpm run test:mac-nucleus-build"));
  for (const scope of ["sovereign:integrity:shared", "sovereign:integrity:shared:check"])
    assert.ok(pkg.scripts[scope].includes("--shared-runtime-only"));
  assert.ok(!pkg.scripts["sovereign:integrity"].includes("--shared-runtime-only"));
  assert.ok(!pkg.scripts["build:sovereign-release"].includes("integrity:shared"));
});
test("Sovereign release includes the customer legal frontend before inventory generation", () => {
  const pkg = JSON.parse(read("package.json")), script = pkg.scripts["build:sovereign-release"];
  const frontend = "pnpm --filter @workspace/guardian-qs run build";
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
