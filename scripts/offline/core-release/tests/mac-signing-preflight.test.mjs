import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { collectSigningPreflight } from "../mac-signing-preflight.mjs";

const fakeIdentity = role => `  1) ${"a".repeat(40)} "Developer ID ${role}: SYNTHETIC ORGANIZATION (FIXTURE)"\n  1 valid identities found\n`;
function fixture(overrides = {}) {
  const calls = [];
  const run = (file, args) => {
    calls.push([file, args]);
    if (file === "/usr/bin/xcode-select") return { ok: true, stdout: "/SYNTHETIC/Xcode\n" };
    if (file === "/usr/bin/xcrun") return { ok: true, stdout: `/SYNTHETIC/${args[2]}\n` };
    if (file === "/usr/bin/security") return {
      ok: true, stdout: fakeIdentity(args[3] === "basic" ? "Installer" : "Application"),
    };
    throw Error("Fixture rejects an unexpected operation");
  };
  return {
    calls,
    report: collectSigningPreflight({
      platform: "darwin", architecture: "arm64", nodeMajor: 20,
      run, canExecute: () => true, ...overrides,
    }),
  };
}
test("all local prerequisites still do not establish a signed or accepted release", () => {
  const { report } = fixture();
  assert.equal(report.status, "LOCAL_PREREQUISITES_OBSERVED_NOT_RELEASE_READY");
  assert.equal(report.releaseReady, false);
  assert.equal(report.signingCapability, "NOT_TESTED");
  assert.equal(report.notarizationAuthorization, "NOT_TESTED");
  assert.ok(Object.values(report.operations).every(value => value === "NOT_PERFORMED"));
});
test("the complete command allowlist is discovery only and xcrun caching is disabled", () => {
  const { calls } = fixture();
  assert.deepEqual(calls, [
    ["/usr/bin/xcode-select", ["-p"]],
    ["/usr/bin/xcrun", ["--no-cache", "--find", "notarytool"]],
    ["/usr/bin/xcrun", ["--no-cache", "--find", "stapler"]],
    ["/usr/bin/security", ["find-identity", "-v", "-p", "codesigning"]],
    ["/usr/bin/security", ["find-identity", "-v", "-p", "basic"]],
  ]);
});
test("the report omits identity names, fingerprints and local paths", () => {
  const text = JSON.stringify(fixture().report);
  assert.ok(!text.includes("SYNTHETIC"));
  assert.ok(!text.includes("a".repeat(40)));
  assert.ok(!text.includes("/usr/"));
});
test("a wrong host or unsupported Node never executes a native probe", () => {
  for (const overrides of [{ platform: "linux" }, { nodeMajor: 18 }]) {
    const { report, calls } = fixture(overrides);
    assert.equal(report.status, "UNSUPPORTED_HOST_OR_NODE");
    assert.equal(calls.length, 0);
  }
});
test("an x64 Node process does not claim ARM64 preparation", () => {
  const { report } = fixture({ architecture: "x64" });
  assert.equal(report.status, "PREFLIGHT_INCOMPLETE");
  assert.equal(report.checks.arm64NodeProcess, false);
});
test("a failed probe is unknown, not proof that a certificate is absent", () => {
  const { report } = fixture({ run: () => ({ ok: false, stdout: "private diagnostic" }) });
  assert.equal(report.status, "PREFLIGHT_INCOMPLETE");
  assert.equal(report.checks.applicationIdentity.state, "UNKNOWN");
  assert.equal(report.checks.applicationIdentity.count, null);
  assert.ok(!JSON.stringify(report).includes("private diagnostic"));
});
test("zero enumerated identities leaves an explicit hold without replacing keys", () => {
  const { report } = fixture({ run: () => ({ ok: true, stdout: "0 valid identities found" }) });
  assert.equal(report.checks.applicationIdentity.state, "NO_MATCHING_VALID_IDENTITY");
  assert.equal(report.checks.applicationIdentity.count, 0);
  assert.equal(report.releaseReady, false);
});
test("a missing developer directory skips xcrun rather than provisioning Xcode", () => {
  const calls = [];
  const { report } = fixture({ run: (file, args) => {
    calls.push([file, args]);
    return { ok: false, stdout: "" };
  } });
  assert.equal(report.checks.notarytool, false);
  assert.equal(report.checks.stapler, false);
  assert.ok(!calls.some(([file]) => file === "/usr/bin/xcrun"));
});
test("missing tools and access errors remain incomplete", () => {
  for (const canExecute of [() => false, () => { throw Error("private location"); }]) {
    const { report } = fixture({ canExecute });
    assert.equal(report.status, "PREFLIGHT_INCOMPLETE");
    assert.equal(report.checks.productsign, false);
    assert.ok(!JSON.stringify(report).includes("private location"));
  }
});
test("unexpected runner errors are redacted and fail closed", () => {
  const { report } = fixture({ run: () => { throw Error("confidential diagnostic"); } });
  assert.equal(report.status, "PREFLIGHT_INCOMPLETE");
  assert.ok(!JSON.stringify(report).includes("confidential"));
});
test("CLI cannot accept an override host, key file or credential argument", () => {
  const file = fileURLToPath(new URL("../mac-signing-preflight.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [file, "--platform", "darwin"], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /no arguments or credentials/);
});
test("actual non-Mac CLI refuses native qualification", { skip: process.platform === "darwin" }, () => {
  const file = fileURLToPath(new URL("../mac-signing-preflight.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [file], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 2);
  assert.equal(JSON.parse(result.stdout).status, "UNSUPPORTED_HOST_OR_NODE");
});
