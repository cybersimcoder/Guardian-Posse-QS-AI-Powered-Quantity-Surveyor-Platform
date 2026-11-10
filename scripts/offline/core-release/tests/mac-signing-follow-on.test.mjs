import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, appendFileSync, rmSync, readdirSync, readFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { runSigningFollowOn } from "../mac-signing-follow-on.mjs";

const identity = "b".repeat(40), team = "FIXTURE123";
const timestamp = { mode: "timestamp", identity, team, approve: true };
const history = { mode: "notarization-access", profile: "SYNTHETIC_PROFILE", approve: true };
function fixture(request, alteration = {}) {
  const calls = [], directories = [];
  const run = (file, args) => {
    calls.push([file, args]);
    if (alteration.fail === file || args.includes(alteration.fail))
      return { ok: false, stdout: "", stderr: "SYNTHETIC PRIVATE DIAGNOSTIC" };
    if (file.endsWith("xcode-select")) return { ok: true, stdout: "/SYNTHETIC/Xcode" };
    if (file.endsWith("security")) return { ok: true,
      stdout: `1) ${alteration.identity || identity} "Developer ID Application: SYNTHETIC (${team})"` };
    if (args.includes("clang")) {
      writeFileSync(args.at(-1), "SYNTHETIC_UNSIGNED_PROBE");
      return { ok: true, stdout: "" };
    }
    if (file.endsWith("lipo")) return { ok: true, stdout: alteration.arch || "arm64" };
    if (args.includes("--sign")) {
      appendFileSync(args.at(-1), "_SYNTHETIC_SIGNED");
      return { ok: true, stdout: "" };
    }
    if (args[0] === "--verify") return { ok: true, stdout: "" };
    if (args[0] === "--display") return { ok: true, stdout: "", stderr: alteration.display ??
      `TeamIdentifier=${team}\nTimestamp=Nov 9, 2026\nAuthority=Developer ID Application: SYNTHETIC\nCodeDirectory flags=0x10000(runtime)` };
    if (args.includes("history")) return { ok: true, stdout: alteration.history ?? '{"history":[]}' };
    throw Error("Unexpected fixture command");
  };
  try {
    const report = runSigningFollowOn(request, {
      platform: "darwin", architecture: "arm64", nodeMajor: 20,
      run, ...alteration.dependencies,
      createStage: () => {
        const dir = mkdtempSync(join(tmpdir(), "gp-follow-on-fixture-"));
        directories.push(dir);
        if (alteration.unsafeDirectory) chmodSync(dir, 0o755);
        return dir;
      },
    });
    const retained = directories.length && readdirSync(directories[0]).includes("probe-report.json")
      ? JSON.parse(readFileSync(join(directories[0], "probe-report.json"), "utf8")) : null;
    return { report, calls, retained };
  } finally { for (const dir of directories) rmSync(dir, { recursive: true, force: true }); }
}
test("both probes refuse without separate consent before commands or staging", () => {
  for (const request of [timestamp, history]) {
    const { report, calls } = fixture({ ...request, approve: false });
    assert.equal(report.status, "REFUSED"); assert.equal(calls.length, 0);
  }
});
test("wrong host, architecture and Node refuse without operations", () => {
  for (const dependencies of [{ platform: "linux" }, { architecture: "x64" }, { nodeMajor: 18 }]) {
    const { report, calls } = fixture(timestamp, { dependencies });
    assert.equal(report.status, "REFUSED"); assert.equal(calls.length, 0);
  }
});
test("timestamp probe signs only its new fixture, pins team, verifies timestamp and retains report", () => {
  const { report, calls, retained } = fixture(timestamp);
  assert.equal(report.status, "DISPOSABLE_TIMESTAMPED_SIGNATURE_OBSERVED");
  assert.equal(report.releaseReady, false);
  assert.equal(report.operations.probeExecution, "NOT_PERFORMED");
  assert.equal(report.operations.notarizationSubmission, "NOT_PERFORMED");
  assert.notEqual(report.bindings.unsignedBinarySha256, report.bindings.signedBinarySha256);
  assert.match(report.bindings.probeModuleSourceSha256, /^[a-f0-9]{64}$/);
  assert.match(report.bindings.probeCliSourceSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(retained, report);
  assert.ok(calls.find(([, args]) => args.includes("--timestamp")));
  assert.ok(calls.find(([, args]) => args.includes("--sign") && args.includes("--force")));
  const text = JSON.stringify(report);
  for (const privateText of ["SYNTHETIC", identity, team]) assert.ok(!text.includes(privateText));
});
test("wrong identity and unsafe directory stop before signing", () => {
  for (const alteration of [{ identity: "a".repeat(40) }, { unsafeDirectory: true }]) {
    const { report, calls } = fixture(timestamp, alteration);
    assert.equal(report.status, "FAILED");
    assert.ok(!calls.some(([, args]) => args.includes("--sign")));
  }
});
test("wrong compiled architecture stops before signing", () => {
  const { report, calls } = fixture(timestamp, { arch: "x86_64" });
  assert.equal(report.failureStage, "probe_architecture");
  assert.ok(!calls.some(([, args]) => args.includes("--sign")));
});
test("compilation, signing and verification failures are explicit and redacted", () => {
  for (const fail of ["/usr/bin/xcrun", "--sign", "--verify", "--display"]) {
    const { report } = fixture(timestamp, { fail });
    assert.equal(report.status, "FAILED");
    assert.ok(!JSON.stringify(report).includes("PRIVATE DIAGNOSTIC"));
    assert.equal(report.releaseReady, false);
  }
});
test("missing timestamp, wrong team, missing authority or missing runtime cannot pass", () => {
  const valid = `TeamIdentifier=${team}\nTimestamp=Nov 9\nAuthority=Developer ID Application: SYNTHETIC\nflags=0x10000(runtime)`;
  for (const display of [
    valid.replace("Timestamp=Nov 9", "Signed Time=Nov 9"),
    valid.replace("Timestamp=Nov 9", "Timestamp=none"),
    valid.replace(team, "OTHER12345"),
    valid.replace("Authority=Developer ID Application:", "Authority=Untrusted:"),
    valid.replace("runtime", "adhoc"),
  ]) assert.equal(fixture(timestamp, { display }).report.status, "FAILED");
});
test("history uses only the existing Keychain profile and never submits or discloses history", () => {
  const { report, calls } = fixture(history, { history: '{"history":[{"name":"PRIVATE TITLE","id":"PRIVATE ID"}]}' });
  assert.equal(report.status, "READ_ONLY_HISTORY_ACCESS_OBSERVED");
  assert.equal(report.releaseReady, false);
  assert.deepEqual(calls.at(-1), ["/usr/bin/xcrun", [
    "--no-cache", "notarytool", "history", "--keychain-profile", "SYNTHETIC_PROFILE", "--output-format", "json",
  ]]);
  assert.ok(!JSON.stringify(report).includes("PRIVATE"));
  assert.ok(!JSON.stringify(report).includes("SYNTHETIC_PROFILE"));
  assert.ok(!calls.some(([, args]) => args.includes("submit") || args.includes("store-credentials")));
});
test("failed or malformed history never masquerades as successful account access", () => {
  for (const alteration of [{ fail: "/usr/bin/xcrun" }, { history: "{}" }, { history: "invalid" }]) {
    const { report } = fixture(history, alteration);
    assert.equal(report.status, "FAILED"); assert.equal(report.releaseReady, false);
  }
});
test("invalid pins or profile controls refuse without native calls", () => {
  for (const request of [
    { ...timestamp, identity: "not a fingerprint" },
    { ...timestamp, team: "bad" }, { ...history, profile: "--password" },
    { ...history, profile: "bad\nprofile" },
  ]) assert.equal(fixture(request).calls.length, 0);
});
test("CLI rejects missing approval, unknown or duplicate arguments and credential parameters", () => {
  const script = fileURLToPath(new URL("../mac-signing-follow-on-cli.mjs", import.meta.url));
  for (const args of [
    [], ["notarization-access", "--profile", "example"],
    ["notarization-access", "--password", "must-not-echo"],
    ["notarization-access", "--profile", "one", "--profile", "two", "--approve-read-only-apple-history"],
    ["notarization-access", "--profile", "one", "toString", "ignored", "--approve-read-only-apple-history"],
  ]) {
    const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", timeout: 5000 });
    assert.equal(result.status, 2); assert.equal(result.stdout, "");
    assert.ok(!result.stderr.includes("must-not-echo"));
  }
});
