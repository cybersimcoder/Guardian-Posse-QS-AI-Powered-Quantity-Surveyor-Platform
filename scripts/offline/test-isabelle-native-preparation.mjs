import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { stageArchive, verifyPinnedFile, CATALOG, INDEX_URL } from "./prepare-isabelle-toolchain.mjs";

const sourceRoot = fileURLToPath(new URL("../../", import.meta.url));
const cli = path.join(sourceRoot, "scripts/offline/prepare-isabelle-toolchain.mjs");
const wrapper = path.join(sourceRoot, "scripts/spiderclaw-pi/install-isabelle-harness.sh");
const bytes = Buffer.from("TEST ONLY archive fixture");
const entry = { name: "fixture.tar.gz", bytes: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
const temporary = () => fs.mkdtempSync(path.join(os.tmpdir(), "gp-isabelle-native-"));

test("publisher catalog pins both native delivery archives independently", () => {
  assert.equal(CATALOG["darwin-arm64"].bytes, 991041463);
  assert.equal(CATALOG["linux-arm64"].bytes, 650791843);
  assert.notEqual(CATALOG["darwin-arm64"].sha256, CATALOG["linux-arm64"].sha256);
  assert.match(INDEX_URL, /^https:\/\/isabelle\.in\.tum\.de\/website-Isabelle2024\/dist\/$/);
});
test("default plan is read-only and never claims installation acceptance", () => {
  const root = temporary();
  try {
    const output = path.join(root, "absent");
    const result = spawnSync(process.execPath, [cli, "--target", "darwin-arm64", "--directory", output], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.archiveIntegrity, "NOT_CHECKED");
    assert.equal(report.installationAcceptance, "NOT_READY");
    assert.equal(report.publisherSignature, "NOT_VERIFIED");
    assert.equal(fs.existsSync(output), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("explicit preparation validates digest, publishes atomically, and reuses a valid cache", async () => {
  const root = temporary();
  try {
    let calls = 0;
    const fetcher = async (url, options) => {
      calls++;
      assert.equal(url.origin, "https://isabelle.in.tum.de");
      assert.equal(options.redirect, "error");
      return new Response(bytes);
    };
    const file = await stageArchive(entry, root, { download: true, fetcher });
    await verifyPinnedFile(file, entry);
    await stageArchive(entry, root, { download: true, fetcher });
    assert.equal(calls, 1);
    assert.deepEqual(fs.readdirSync(root), [entry.name]);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("corrupt, truncated and oversized downloads leave no published or partial archive", async () => {
  for (const bad of [Buffer.alloc(bytes.length), bytes.subarray(0, 4), Buffer.alloc(bytes.length + 1)]) {
    const root = temporary();
    try {
      await assert.rejects(stageArchive(entry, root, { download: true, fetcher: async () => new Response(bad) }));
      assert.deepEqual(fs.readdirSync(root), []);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  }
});
test("offline cache miss never invokes the network", async () => {
  const root = temporary();
  try {
    await assert.rejects(stageArchive(entry, root, { fetcher: async () => { throw new Error("NETWORK CALLED"); } }), /no network fallback/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("range preparation retries an interrupted chunk without duplicating bytes", async () => {
  const root = temporary();
  try {
    let interrupted = false;
    const fetcher = async (_url, options) => {
      const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(options.headers.Range);
      const a = Number(start), b = Number(end);
      const payload = a === 4 && !interrupted ? (interrupted = true, bytes.subarray(a, a + 1)) : bytes.subarray(a, b + 1);
      return new Response(payload, { status: 206, headers: { "Content-Range": `bytes ${a}-${b}/${bytes.length}` } });
    };
    const file = await stageArchive(entry, root, { download: true, fetcher, chunkBytes: 4 });
    assert.equal(interrupted, true);
    assert.deepEqual(fs.readFileSync(file), bytes);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("occupied corrupt archive and symlink are rejected without replacement", async () => {
  const root = temporary();
  try {
    const file = path.join(root, entry.name);
    fs.writeFileSync(file, "operator data");
    await assert.rejects(stageArchive(entry, root, { download: true }));
    assert.equal(fs.readFileSync(file, "utf8"), "operator data");
    fs.unlinkSync(file);
    fs.writeFileSync(path.join(root, "outside"), bytes);
    fs.symlinkSync(path.join(root, "outside"), file);
    await assert.rejects(stageArchive(entry, root, { download: true }), /type/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("portable wrapper preserves failing kernel/SMT status and never downloads tools", () => {
  const root = temporary();
  try {
    fs.mkdirSync(path.join(root, "scripts"));
    fs.mkdirSync(path.join(root, "formal"));
    fs.writeFileSync(path.join(root, "scripts/package.json"), "{}");
    fs.writeFileSync(path.join(root, "formal/ROOT"), "");
    const binary = path.join(root, "isabelle");
    fs.writeFileSync(binary, "#!/bin/sh\necho Isabelle2024\n", { mode: 0o755 });
    const pnpm = path.join(root, "pnpm");
    fs.writeFileSync(pnpm, '#!/bin/sh\ncase "$*" in *proofs:kernel*) exit "${MOCK_KERNEL:-0}";; *proofs:smt*) exit "${MOCK_SMT:-0}";; esac\n', { mode: 0o755 });
    for (const statuses of [{ MOCK_KERNEL: "9", MOCK_SMT: "0" }, { MOCK_KERNEL: "0", MOCK_SMT: "7" }]) {
      const result = spawnSync("bash", [wrapper, "--source-root", root, "--offline"], {
        encoding: "utf8", env: { ...process.env, ...statuses, ISABELLE_BIN: binary, PATH: `${root}:${process.env.PATH}` },
      });
      assert.notEqual(result.status, 0);
      assert.doesNotMatch(result.stdout, /evaluation passed/);
    }
    const rejected = spawnSync("bash", [wrapper, "--fetch-toolchain"], { encoding: "utf8" });
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /explicit archive preparation/);
    const conflict = spawnSync("bash", [wrapper, "--skip-proofs", "--isabelle-only"], { encoding: "utf8" });
    assert.notEqual(conflict.status, 0);
    assert.match(conflict.stderr, /Conflicting/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("source-only wrapper explicitly audits all four sessions without selecting the kernel", () => {
  const root = temporary();
  try {
    fs.mkdirSync(path.join(root, "scripts"));
    fs.mkdirSync(path.join(root, "formal"));
    fs.writeFileSync(path.join(root, "scripts/package.json"), "{}");
    fs.writeFileSync(path.join(root, "formal/ROOT"), "");
    const calls = path.join(root, "calls");
    fs.writeFileSync(path.join(root, "pnpm"),
      '#!/bin/sh\nprintf "%s\\n" "$*" >> "$CALL_LOG"\n', { mode: 0o755 });
    const result = spawnSync("bash", [wrapper, "--source-root", root, "--skip-proofs", "--offline"], {
      encoding: "utf8", env: { ...process.env, CALL_LOG: calls,
        GP_PROOFS_PCM_RTOS: "0", ISABELLE_BIN: "/nonexistent/must-not-invoke",
        PATH: `${root}:${process.env.PATH}` },
    });
    assert.equal(result.status, 0, result.stderr);
    const log = fs.readFileSync(calls, "utf8");
    assert.match(log, /proofs:check --include-rtos-pcm --source-audit-only/);
    assert.match(log, /proofs:smt/);
    assert.doesNotMatch(log, /proofs:kernel/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

for (const [file, start, end, pi] of [
  ["scripts/offline/install-mac-hub.sh", 'HARNESS="$REPO_ROOT/scripts/spiderclaw-pi/install-isabelle-harness.sh"', "# ── 8b.", false],
  ["scripts/spiderclaw-pi/install.sh", "phase8_isabelle() {", "# ── Main", true],
]) {
  test(`${pi ? "Pi" : "Mac"} installer refuses missing or failing required evaluation, including offline`, () => {
    const text = fs.readFileSync(path.join(sourceRoot, file), "utf8");
    const begin = text.indexOf(start), finish = text.indexOf(end, begin);
    assert.ok(begin >= 0 && finish > begin);
    const gate = text.slice(begin, finish);
    const root = temporary();
    try {
      for (const harnessStatus of [undefined, 13, 0]) {
        const helpers = path.join(root, "scripts/spiderclaw-pi");
        fs.mkdirSync(helpers, { recursive: true });
        const harness = path.join(helpers, "install-isabelle-harness.sh");
        if (harnessStatus !== undefined) fs.writeFileSync(harness, `exit ${harnessStatus}\n`);
        const result = spawnSync("bash", ["-c", `
          set -e
          REPO_ROOT="$1"
          WITH_ISABELLE=${pi ? "true" : "1"}
          STRICT_OFFLINE=1
          warn() { echo "$*" >&2; }
          info() { :; }
          step() { :; }
          helper_path() { echo "$REPO_ROOT/scripts/spiderclaw-pi/$1"; }
          ${gate}
          ${pi ? "phase8_isabelle" : ""}
          echo INSTALLATION_CONTINUED
        `, "test", root], { encoding: "utf8" });
        assert.equal(result.status === 0, harnessStatus === 0, result.stderr);
        assert.equal(result.stdout.includes("INSTALLATION_CONTINUED"), harnessStatus === 0);
      }
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });
}
test("Pi smoke check cannot hide a nonzero evaluation exit behind earlier PASSED output", () => {
  const text = fs.readFileSync(path.join(sourceRoot, "scripts/spiderclaw-pi/smoke-test.sh"), "utf8");
  const begin = text.indexOf('HARNESS=$(find /opt/spiderclaw');
  const end = text.indexOf("\n# ─", begin);
  assert.ok(begin > 0 && end > begin);
  const root = temporary();
  try {
    const harness = path.join(root, "harness.sh");
    fs.writeFileSync(harness, "echo PASSED\nexit 5\n");
    const result = spawnSync("bash", ["-c", `
      find() { echo "$1"; }
      export MOCK_HARNESS="$1"
      find() { echo "$MOCK_HARNESS"; }
      check_pass() { echo INCORRECT_PASS; }
      check_fail() { echo EXPECTED_FAIL; }
      check_skip() { echo UNEXPECTED_SKIP; }
      ${text.slice(begin, end)}
    `, "test", harness], { encoding: "utf8" });
    assert.match(result.stdout, /EXPECTED_FAIL/);
    assert.doesNotMatch(result.stdout, /INCORRECT_PASS/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
