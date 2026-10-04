"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), { spawnSync } = require("node:child_process");
const { buildCandidate, childEnvironment, PIN, TREE, REVIEW_HASH } = require("./build-staged-mac-hub-governance.cjs");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
function fixture() {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "gp-native-build-test-"));
  fs.chmodSync(stage, 0o700);
  const source = path.join(stage, "source"); fs.mkdirSync(source);
  fs.writeFileSync(path.join(source, "package.json"), "{}\n");
  fs.writeFileSync(path.join(source, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  const entries = ["package.json", "pnpm-lock.yaml"].map(p => [p, sha(fs.readFileSync(path.join(source, p)))]);
  const inventory = Buffer.from(JSON.stringify(entries) + "\n"), digest = sha(inventory);
  fs.writeFileSync(path.join(stage, "source-inventory.json"), inventory);
  fs.writeFileSync(path.join(stage, "staging-receipt.json"), JSON.stringify({
    status: "SOURCE_STAGED_NOT_BUILT", baseline: PIN, tree: TREE, reviewManifestSha256: REVIEW_HASH,
    finalSourceInventorySha256: digest, sourceDirectory: source, productionReady: false, dependenciesInstalled: false }));
  const calls = [];
  const put = (p, content) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content); };
  function run(command, args, options) {
    calls.push({ command, args, ...options });
    if (options.step === "existing-pnpm-version") return "10.26.1\n";
    if (options.step === "api-server-build") {
      put(path.join(source, "artifacts/api-server/dist/index.mjs"), "// fixture bundle\n");
      put(path.join(source, "artifacts/api-server/dist/build-inputs.sha256"), "a".repeat(64) + "\n");
    }
    if (options.step === "guardian-qs-build")
      put(path.join(source, "artifacts/guardian-qs/dist/public/index.html"), "<!doctype html>\n");
    if (options.step === "nucleus-sdk-build") put(path.join(source, "lib/nucleus-sdk/dist/index.js"), "// fixture SDK\n");
    if (options.step === "monitor-build")
      put(path.join(stage, "governance-monitor-build/hub-governance-monitor.mjs"), "// fixture monitor\n");
    return "";
  }
  return { stage, source, calls, run, options: { stage, expectedInventoryHash: digest, run },
    cleanup: () => fs.rmSync(stage, { recursive: true, force: true }) };
}
test("build orchestration is scoped, hook-free, credential-free and retains honest unsigned output", () => {
  const f = fixture();
  try {
    const report = buildCandidate(f.options);
    assert.equal(report.status, "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED");
    assert.equal(report.productionReady, false);
    assert.equal(report.installation, "NOT_RUN");
    assert.equal(report.signing, "NOT_PERFORMED_OR_VERIFIED");
    assert.ok(report.entrypointHashes.every(x => /^[a-f0-9]{64}$/.test(x.sha256)));
    assert.equal(report.artifactCount, 5);
    assert.equal(sha(fs.readFileSync(path.join(f.stage, report.artifactInventoryFile))), report.artifactInventorySha256);
    const install = f.calls.find(x => x.step === "frozen-dependency-install");
    for (const flag of ["--frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile"]) assert.ok(install.args.includes(flag));
    assert.ok(install.args.includes(path.join(f.stage, "pnpm-store")));
    assert.ok(f.calls.every(x => !x.args.includes("run") && !x.args.includes("start") && !x.args.includes("push")));
    assert.ok(f.calls.every(x => x.cwd === f.source));
    assert.ok(!("VERIFIER_HASHES_SIGNING_KEY" in install.env));
    assert.ok(!("DATABASE_URL" in install.env));
    assert.ok(!("NODE_OPTIONS" in install.env));
    assert.equal(install.env.COREPACK_ENABLE_NETWORK, "0");
    assert.equal(install.env.NPM_CONFIG_USERCONFIG, path.join(f.stage, "build-config/empty-user.npmrc"));
    assert.notEqual(install.env.NPM_CONFIG_USERCONFIG, install.env.NPM_CONFIG_GLOBALCONFIG);
    assert.equal(JSON.parse(fs.readFileSync(path.join(f.stage, "build-receipt.json"))).lockfile, "UNCHANGED");
    assert.throws(() => buildCandidate(f.options));
  } finally { f.cleanup(); }
});
test("changed, extra and linked source and forged receipt stop before commands", () => {
  for (const kind of ["changed", "extra", "link", "receipt"]) {
    const f = fixture();
    try {
      if (kind === "changed") fs.appendFileSync(path.join(f.source, "package.json"), " ");
      if (kind === "extra") fs.writeFileSync(path.join(f.source, ".env"), "fixture-only\n");
      if (kind === "link") { fs.unlinkSync(path.join(f.source, "package.json")); fs.symlinkSync("/missing", path.join(f.source, "package.json")); }
      if (kind === "receipt") {
        const p = path.join(f.stage, "staging-receipt.json"), r = JSON.parse(fs.readFileSync(p));
        r.productionReady = true; fs.writeFileSync(p, JSON.stringify(r));
      }
      assert.throws(() => buildCandidate(f.options));
      assert.equal(f.calls.length, 0);
      assert.ok(!fs.existsSync(path.join(f.stage, "build-attempt.json")));
    } finally { f.cleanup(); }
  }
});
test("a failing command and a changed lockfile never produce a success receipt", () => {
  for (const kind of ["command", "lockfile"]) {
    const f = fixture();
    try {
      const original = f.run;
      f.options.run = (command, args, opts) => {
        if (kind === "command" && opts.step === "api-server-typecheck") throw Error("fixture compile failure");
        const result = original(command, args, opts);
        if (kind === "lockfile" && opts.step === "monitor-build") fs.appendFileSync(path.join(f.source, "pnpm-lock.yaml"), "# changed\n");
        return result;
      };
      assert.throws(() => buildCandidate(f.options));
      assert.ok(!fs.existsSync(path.join(f.stage, "build-receipt.json")));
      assert.equal(JSON.parse(fs.readFileSync(path.join(f.stage, "build-failed.json"))).status, "NATIVE_BUILD_FAILED");
    } finally { f.cleanup(); }
  }
});
test("child environment has no inherited application or signing keys", () => {
  const env = childEnvironment("/fixture-stage");
  assert.deepEqual(Object.keys(env).filter(k => /TOKEN|SECRET|PASSWORD|DATABASE|SIGNING|CLERK|ADMIN|NODE_OPTIONS/.test(k)), []);
});
test("unreviewed pnpm versions are rejected before dependency installation and recorded", () => {
  for (const version of ["9.15.0", "10.32.1", "11.0.0", "12.0.0"]) {
    const f = fixture();
    try {
      f.options.run = (command, args, options) => {
        f.calls.push({ command, args, ...options });
        if (options.step !== "existing-pnpm-version") throw Error("unexpected install/compiler invocation");
        return version + "\n";
      };
      assert.throws(() => buildCandidate(f.options), /requires pnpm 10\.26\.1/);
      assert.equal(f.calls.length, 1);
      const failure = JSON.parse(fs.readFileSync(path.join(f.stage, "build-failed.json")));
      assert.equal(failure.failedStep, "pnpm-compatibility-check");
      assert.equal(failure.pnpm, version);
      assert.equal(failure.requiredPnpm, "10.26.1");
      assert.equal(failure.productionReady, false);
      assert.ok(!fs.existsSync(path.join(f.stage, "build-receipt.json")));
    } finally { f.cleanup(); }
  }
});
test("private manager selection uses the existing Node and private PATH for every pnpm call", () => {
  const f = fixture();
  try {
    const toolsBin = path.join(f.stage, "private-tools/bin"), pnpmEntry = path.join(f.stage, "private-tools/pnpm.cjs");
    fs.mkdirSync(toolsBin, { recursive: true, mode: 0o700 });
    fs.writeFileSync(pnpmEntry, "// synthetic private entrypoint\n");
    const report = buildCandidate({ ...f.options, toolsBin, pnpmEntry });
    assert.equal(report.toolchainSelection, "PRIVATE_STAGE_COPY");
    const calls = f.calls.filter(x => x.args[0] === pnpmEntry);
    assert.equal(calls.length, 8);
    assert.ok(calls.every(x => x.command === process.execPath && x.env.PATH.split(path.delimiter)[0] === toolsBin));
    assert.ok(f.calls.every(x => x.command !== "pnpm"));
  } finally { f.cleanup(); }
});
test("missing outputs and malformed API fingerprints never produce build acceptance", () => {
  for (const kind of ["missing", "fingerprint"]) {
    const f = fixture();
    try {
      const original = f.run;
      f.options.run = (command, args, opts) => {
        const value = original(command, args, opts);
        if (opts.step === "monitor-build") {
          if (kind === "missing") fs.unlinkSync(path.join(f.source, "artifacts/api-server/dist/index.mjs"));
          else fs.writeFileSync(path.join(f.source, "artifacts/api-server/dist/build-inputs.sha256"), "invalid\n");
        }
        return value;
      };
      assert.throws(() => buildCandidate(f.options));
      assert.ok(!fs.existsSync(path.join(f.stage, "build-receipt.json")));
      assert.equal(JSON.parse(fs.readFileSync(path.join(f.stage, "build-failed.json"))).failedStep, "final-artifact-checks");
    } finally { f.cleanup(); }
  }
});
test("native CLI refuses cloud execution", { skip: process.platform === "darwin" }, () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, "build-staged-mac-hub-governance.cjs")], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.match(result.stderr, /run on the Mac/);
});