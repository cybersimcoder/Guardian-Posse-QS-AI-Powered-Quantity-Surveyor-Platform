"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
test("automated production builds retain the Mac/Nucleus regression gate", () => {
  const root = path.resolve(__dirname, "../.."), pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  for (const name of ["build", "build:sovereign-release"])
    assert.ok(pkg.scripts[name].startsWith("pnpm run test:mac-nucleus-build && "), name);
  for (const name of ["test-build-isolated-mac-hub.cjs", "test-isolated-builder-pnpm-options.cjs",
    "test-resume-isolated-mac-hub.cjs", "test-ensure-staged-nucleus-launcher.cjs",
    "test-mac-installation-preflight-readonly.cjs",
    "test-repair-retained-nucleus-launcher.cjs",
    "test-mac-generated-timestamp-guard.cjs", "test-mac-nucleus-source-stage.cjs",
    "test-mac-nucleus-native-build.cjs", "test-verify-cached-pnpm.cjs", "test-mac-nucleus-release-gate.cjs"])
    assert.ok(pkg.scripts["test:mac-nucleus-build"].includes("scripts/offline/" + name), name);
  assert.ok(pkg.scripts["test:mac-nucleus-build"].includes("vitest run src/components/NucleusCodecPanel.test.tsx"));
  const ref = path.join(root, ".agents/skills/sovereign-installation/references/native-build-regression-propagation.md");
  assert.ok(fs.existsSync(ref)); assert.ok(fs.readFileSync(ref, "utf8").includes("pnpm run test:mac-nucleus-build"));
});
