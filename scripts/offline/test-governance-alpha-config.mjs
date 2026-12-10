import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { checkGovernanceAlphaConfiguration } from "./check-governance-alpha-config.mjs";
const good = () => ({
  GP_AUTH_MODE: "local", AUDIT_SIGNING_KEY: "a".repeat(64), AUDIT_SIGNING_KEY_ID: "event-alpha",
  COMPLIANCE_RECEIPT_KEY: "b".repeat(64), COMPLIANCE_RECEIPT_KEY_ID: "aur-alpha",
  NUCLEUS_FIELD_CHAIN_KEY: "c".repeat(64), SESSION_SECRET: "s".repeat(64),
});
test("complete configuration never establishes customer alpha acceptance", () => {
  const env = good(), before = JSON.stringify(env);
  const result = checkGovernanceAlphaConfiguration(env);
  assert.equal(result.status, "CONFIGURATION_PRESENT_NOT_ALPHA_ACCEPTANCE");
  assert.equal(result.alphaReady, false);
  assert.equal(JSON.stringify(env), before);
  assert.ok(!JSON.stringify(result).includes(env.AUDIT_SIGNING_KEY));
});
test("missing configuration is a blocker, not an automatically generated signer", () => {
  const env = {};
  assert.equal(checkGovernanceAlphaConfiguration(env).status, "ALPHA_CONFIGURATION_BLOCKED");
  assert.deepEqual(env, {});
});
for (const field of ["AUDIT_SIGNING_KEY", "COMPLIANCE_RECEIPT_KEY", "NUCLEUS_FIELD_CHAIN_KEY"]) {
  test(`missing ${field} cannot pass the alpha configuration check`, () => {
    const env = good(); delete env[field];
    assert.equal(checkGovernanceAlphaConfiguration(env).status, "ALPHA_CONFIGURATION_BLOCKED");
  });
}
test("unknown or network signing authorities do not silently select local signing", () => {
  for (const authority of ["typo", "aws-kms", "azure-government-hsm"]) {
    assert.equal(checkGovernanceAlphaConfiguration({ ...good(), AUDIT_KEY_AUTHORITY: authority }).status, "ALPHA_CONFIGURATION_BLOCKED");
  }
});
test("shared session or signing keys do not pass distinct-family qualification", () => {
  const env = good(); env.COMPLIANCE_RECEIPT_KEY = env.AUDIT_SIGNING_KEY;
  assert.equal(checkGovernanceAlphaConfiguration(env).status, "ALPHA_CONFIGURATION_BLOCKED");
  env.COMPLIANCE_RECEIPT_KEY = "b".repeat(64); env.SESSION_SECRET = env.AUDIT_SIGNING_KEY;
  assert.equal(checkGovernanceAlphaConfiguration(env).status, "ALPHA_CONFIGURATION_BLOCKED");
});
test("invalid private key-ring input never appears in the report", () => {
  const privateInput = "PRIVATE-SYNTHETIC-MARKER-not-json";
  const result = checkGovernanceAlphaConfiguration({ ...good(), AUDIT_SIGNING_KEY_RING: privateInput,
    COMPLIANCE_RECEIPT_KEY_RING: privateInput });
  assert.equal(result.status, "ALPHA_CONFIGURATION_BLOCKED");
  assert.ok(!JSON.stringify(result).includes(privateInput));
});
test("historical verify-only keys and the existing Nucleus fallback are retained", () => {
  const env = good();
  env.AUDIT_SIGNING_KEY_RING = JSON.stringify([{ keyId: "old-event", key: "d".repeat(64) }]);
  env.COMPLIANCE_RECEIPT_KEY_RING = JSON.stringify([{ keyId: "old-aur", key: "e".repeat(64) }]);
  env.PLATFORM_ENCRYPTION_KEY = env.NUCLEUS_FIELD_CHAIN_KEY; delete env.NUCLEUS_FIELD_CHAIN_KEY;
  assert.equal(checkGovernanceAlphaConfiguration(env).status, "CONFIGURATION_PRESENT_NOT_ALPHA_ACCEPTANCE");
});
test("retired keys cannot reuse another signing family or session authority", () => {
  for (const ring of ["AUDIT_SIGNING_KEY_RING", "COMPLIANCE_RECEIPT_KEY_RING"]) {
    const targets = ring === "AUDIT_SIGNING_KEY_RING"
      ? ["COMPLIANCE_RECEIPT_KEY", "NUCLEUS_FIELD_CHAIN_KEY", "SESSION_SECRET"]
      : ["AUDIT_SIGNING_KEY", "NUCLEUS_FIELD_CHAIN_KEY", "SESSION_SECRET"];
    for (const target of targets) {
      const env = good();
      env[ring] = JSON.stringify([{ keyId: "retired", key: env[target] }]);
      const before = JSON.stringify(env);
      const result = checkGovernanceAlphaConfiguration(env);
      assert.equal(result.status, "ALPHA_CONFIGURATION_BLOCKED");
      assert.equal(result.checks.find(check => check.name === "independent_signing_families").status, "BLOCKED");
      assert.equal(result.alphaReady, false);
      assert.equal(JSON.stringify(env), before);
      for (const key of [env.AUDIT_SIGNING_KEY, env.COMPLIANCE_RECEIPT_KEY, env.NUCLEUS_FIELD_CHAIN_KEY, env.SESSION_SECRET]) {
        assert.ok(!JSON.stringify(result).includes(key));
      }
    }
  }
});
test("different historical key IDs cannot conceal shared material between families", () => {
  const env = good();
  const historical = "historical-private-synthetic-marker".repeat(2);
  env.AUDIT_SIGNING_KEY_RING = JSON.stringify([{ keyId: "old-event", key: historical }]);
  env.COMPLIANCE_RECEIPT_KEY_RING = JSON.stringify([{ keyId: "old-aur", key: historical }]);
  const result = checkGovernanceAlphaConfiguration(env);
  assert.equal(result.status, "ALPHA_CONFIGURATION_BLOCKED");
  assert.ok(!JSON.stringify(result).includes(historical));
});
test("same-family historical aliases remain verifiable configuration, not cross-family reuse", () => {
  const env = good();
  env.AUDIT_SIGNING_KEY_RING = JSON.stringify([{ keyId: "old-event", key: env.AUDIT_SIGNING_KEY }]);
  env.COMPLIANCE_RECEIPT_KEY_RING = JSON.stringify([{ keyId: "old-aur", key: env.COMPLIANCE_RECEIPT_KEY }]);
  assert.equal(checkGovernanceAlphaConfiguration(env).status, "CONFIGURATION_PRESENT_NOT_ALPHA_ACCEPTANCE");
});
test("oversized or malformed event history cannot pass family separation", () => {
  for (const ring of [" ".repeat(131073), "{}", "[null]", '[{"keyId":"old","key":"short"}]']) {
    const result = checkGovernanceAlphaConfiguration({ ...good(), AUDIT_SIGNING_KEY_RING: ring });
    assert.equal(result.status, "ALPHA_CONFIGURATION_BLOCKED");
    assert.equal(result.checks.find(check => check.name === "independent_signing_families").status, "BLOCKED");
  }
});
test("a symlinked checker still runs and reports missing configuration", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-alpha-cli-link-"));
  try {
    const link = path.join(root, "alpha-check.mjs");
    fs.symlinkSync(new URL("./check-governance-alpha-config.mjs", import.meta.url), link);
    const result = spawnSync(process.execPath, [link], { env: {}, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout).status, "ALPHA_CONFIGURATION_BLOCKED");
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
