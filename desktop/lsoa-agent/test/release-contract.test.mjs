import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(here, "..");
const packageJson = JSON.parse(
  fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"),
);
const builder = fs.readFileSync(path.join(packageRoot, "electron-builder.yml"), "utf8");
const workflow = fs.readFileSync(
  path.resolve(packageRoot, "../../.github/workflows/release-lsoa-agent.yml"),
  "utf8",
);
const smoke = fs.readFileSync(
  path.join(packageRoot, "scripts", "smoke-macos-release.sh"),
  "utf8",
);

test("macOS release is Apple Silicon-only and has a clean-Mac smoke command", () => {
  assert.match(packageJson.scripts["dist:mac"], /--arm64/);
  assert.match(packageJson.scripts["smoke:macos"], /smoke-macos-release\.sh/);
  assert.match(builder, /arch: \[arm64\]/);
  assert.match(smoke, /codesign --verify --deep --strict/);
  assert.match(smoke, /spctl --assess --type execute/);
  assert.match(smoke, /xcrun stapler validate/);
});

test("tagged releases refuse the unsigned fallback", () => {
  assert.match(workflow, /APPLE_CERTIFICATE_BASE64/);
  assert.match(workflow, /APPLE_APP_SPECIFIC_PASSWORD/);
  assert.match(workflow, /GITHUB_REF.*refs\/tags/);
  assert.match(workflow, /Refusing tagged publication without complete Apple signing/);
  assert.match(workflow, /smoke-macos-release\.sh/);
});

test("native release surface does not reference admin credentials", () => {
  for (const source of [packageJson, builder, workflow, smoke]) {
    assert.doesNotMatch(JSON.stringify(source), /ADMIN_KEY|SESSION_SECRET|RELAY_OPERATOR_KEY/);
  }
  assert.doesNotMatch(smoke, /process\.env|ADMIN_KEY|SESSION_SECRET|RELAY_OPERATOR_KEY/);
});