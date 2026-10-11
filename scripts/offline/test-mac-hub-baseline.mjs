import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { collectBaseline } from "./verify-mac-hub-baseline.mjs";

const repo = path.resolve(import.meta.dirname, "../..");
const verifier = path.join(repo, "scripts/offline/verify-mac-hub-source-pin.sh");
const pin = "a".repeat(40);
const runOk = () => ({ status: 0, stdout: `SOURCE_PIN_VERIFIED ${pin}\n` });
test("cloud never qualifies as native Mac hardware and performs no target checks", () => {
  const calls = [];
  const r = collectBaseline({ root: repo, expectedCommit: pin, receipt: "missing",
    platform: "linux", arch: "x64", run: (...args) => { calls.push(args); return runOk(); } });
  assert.equal(calls.length, 1);
  assert.equal(r.gates[1].status, "UNVERIFIED");
  assert.equal(r.missionStartReady, false);
  assert.equal(r.productionReady, false);
});
test("failed source gate prevents execution of any target scripts", () => {
  let calls = 0;
  const r = collectBaseline({ root: repo, expectedCommit: pin, receipt: "missing",
    platform: "darwin", arch: "arm64", run: () => { calls++; return { status: 1 }; } });
  assert.equal(calls, 1);
  assert.equal(r.gates[2].status, "NOT_RUN");
});
test("a successful child without the exact source marker is not verified", () => {
  const r = collectBaseline({ root: repo, expectedCommit: pin, receipt: "missing",
    platform: "darwin", arch: "arm64", run: () => ({ status: 0, stdout: "ready" }) });
  assert.equal(r.gates[0].status, "UNVERIFIED");
  assert.equal(r.gates[2].status, "NOT_RUN");
});
test("fresh matching observation remains unsigned and never authorizes a mission", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mac-baseline-test-"));
  try {
    const receipt = path.join(tmp, "receipt.json");
    const now = Date.now();
    fs.writeFileSync(receipt, JSON.stringify({ componentVersions: { sourceCommit: pin },
      timestamps: { issuedAt: new Date(now).toISOString() } }));
    fs.utimesSync(receipt, new Date(now), new Date(now));
    const r = collectBaseline({ root: repo, expectedCommit: pin, receipt, platform: "darwin", arch: "arm64", now,
      run: (_command, args) => ({ status: 0, stdout: args[0].includes("source-pin")
        ? `SOURCE_PIN_VERIFIED ${pin}` : args[0].includes("identities") ? "encoder: MATCH\ndecoder: MATCH\n" : "" }) });
    assert.equal(r.sourceChecksPassed, true); // Synthetic command adapter, not target acceptance.
    assert.equal(r.status, "NOT_READY");
    assert.equal(r.authority, "OBSERVATION_ONLY");
    assert.equal(r.productionReady, false);
    assert.ok(r.requiredAcceptance.length >= 6);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test("old or different-source receipts cannot qualify", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mac-baseline-old-"));
  try {
    const receipt = path.join(tmp, "receipt.json");
    fs.writeFileSync(receipt, JSON.stringify({ componentVersions: { sourceCommit: "b".repeat(40) },
      timestamps: { issuedAt: "2020-01-01T00:00:00Z" } }));
    const r = collectBaseline({ root: repo, expectedCommit: pin, receipt, platform: "darwin", arch: "arm64",
      run: (_c, a) => ({ status: 0, stdout: a[0].includes("source-pin") ? `SOURCE_PIN_VERIFIED ${pin}` :
        a[0].includes("identities") ? "encoder: MATCH\ndecoder: MATCH\n" : "" }) });
    assert.equal(r.gates.at(-1).status, "UNVERIFIED");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test("exact Git pin accepts clean checkout, rejects wrong HEAD, tracked edits and untracked files", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mac-source-test-"));
  const git = (...args) => {
    const r = spawnSync("git", ["-C", tmp, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0); return r.stdout.trim();
  };
  const check = (sha) => spawnSync("bash", [verifier, tmp, sha], { encoding: "utf8" }).status;
  try {
    git("init", "-q"); git("config", "user.email", "fixture@example.invalid");
    git("config", "user.name", "Source test fixture");
    fs.writeFileSync(path.join(tmp, "source"), "original"); git("add", "source"); git("commit", "-qm", "fixture");
    const sha = git("rev-parse", "HEAD");
    assert.equal(check(sha), 0); assert.equal(check(pin), 1); assert.equal(check(sha.slice(0, 12)), 1);
    fs.writeFileSync(path.join(tmp, "extra"), "untracked"); assert.equal(check(sha), 1);
    fs.unlinkSync(path.join(tmp, "extra"));
    fs.writeFileSync(path.join(tmp, "source"), "changed"); assert.equal(check(sha), 1);
    git("checkout", "--", "source");
    git("update-index", "--assume-unchanged", "source");
    fs.writeFileSync(path.join(tmp, "source"), "hidden edit"); assert.equal(check(sha), 1);
    git("update-index", "--no-assume-unchanged", "source"); git("checkout", "--", "source");
    git("update-index", "--skip-worktree", "source");
    fs.writeFileSync(path.join(tmp, "source"), "sparse hidden edit"); assert.equal(check(sha), 1);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test("source visibility remains exact with legacy Bash ranges in a collating locale", (t) => {
  const locales = spawnSync("locale", ["-a"], { encoding: "utf8" });
  const locale = locales.stdout?.split("\n").find(x => /^en_US\.(utf8|UTF-8)$/i.test(x));
  if (!locale) return t.skip("An English UTF-8 collating locale is unavailable");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mac-source-locale-"));
  const git = (...args) => {
    const r = spawnSync("git", ["-C", tmp, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const check = (sha) => spawnSync("bash", ["-c",
    'shopt -u globasciiranges 2>/dev/null || :; source "$1" "$2" "$3"',
    "locale-verifier", verifier, tmp, sha],
    { encoding: "utf8", env: { ...process.env, LC_ALL: locale } });
  try {
    git("init", "-q");
    git("config", "user.email", "fixture@example.invalid");
    git("config", "user.name", "Locale fixture");
    fs.writeFileSync(path.join(tmp, "source"), "original");
    git("add", "source"); git("commit", "-qm", "fixture");
    const sha = git("rev-parse", "HEAD");
    assert.equal(git("ls-files", "-v"), "H source");
    assert.equal(check(sha).status, 0);
    for (const flag of ["assume-unchanged", "skip-worktree"]) {
      git("update-index", `--${flag}`, "source");
      const denied = check(sha);
      assert.equal(denied.status, 1);
      assert.match(denied.stderr, /Index flags can hide source changes/);
      git("update-index", `--no-${flag}`, "source");
    }
    fs.writeFileSync(path.join(tmp, "source"), "changed");
    assert.equal(check(sha).status, 1);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test("production profile is pinned before migration or any host setup, and collects its baseline", () => {
  const s = fs.readFileSync(path.join(repo, "scripts/offline/install-mac-hub.sh"), "utf8");
  assert.ok(s.indexOf('verify-mac-hub-source-pin.sh') < s.indexOf('perl "$REPO_ROOT/scripts/offline/migrate-mac-hub-state.pl"'));
  assert.match(s, /--production-baseline\) PRODUCTION_BASELINE=1/);
  assert.match(s, /sourceCommit: env.EXPECTED_SOURCE_COMMIT/);
  assert.match(s, /verify-mac-hub-baseline\.mjs/);
  const bad = spawnSync("bash", [path.join(repo, "scripts/offline/install-mac-hub.sh"), "--production-baseline"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /requires --expected-source-commit/);
});