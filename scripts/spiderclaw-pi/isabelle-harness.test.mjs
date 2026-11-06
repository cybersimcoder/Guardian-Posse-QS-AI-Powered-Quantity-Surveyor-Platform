// These are synthetic process-contract tests, NOT Isabelle proof evidence.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(new URL("./isabelle-harness.mjs", import.meta.url));
const directories = [];
// Synthetic acquisition contracts must not depend on the runner's real free
// space. Keep the production 8 GiB gate and test its rejection boundary below.
const sufficientSpaceFixture = 'import fs from "node:fs"; fs.statfsSync=()=>({bavail:8n*1024n**3n,bsize:1n});';
afterEach(() => { for (const dir of directories.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "isabelle-contract-test-"));
  directories.push(root);
  for (const dir of ["formal", "scripts/src", "scripts/node_modules/tsx", "scripts/node_modules/z3-solver", "home", "temp"]) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
  }
  fs.writeFileSync(path.join(root, "formal/ROOT"), "session Fixture = HOL +\n");
  fs.writeFileSync(path.join(root, "formal/Fixture.thy"), "theory Fixture imports Main begin end");
  fs.writeFileSync(path.join(root, "scripts/package.json"), '{"type":"module"}');
  fs.writeFileSync(path.join(root, "scripts/node_modules/tsx/package.json"),
    '{"name":"tsx","exports":{"./cli":"./cli.cjs"}}');
  fs.writeFileSync(path.join(root, "scripts/node_modules/tsx/cli.cjs"), `
const fs=require("fs"),path=require("path");
const name=path.basename(process.argv[2]);
fs.appendFileSync(process.env.CALL_LOG,name+" "+process.argv.slice(3).join(" ")+"\\n");
console.log("PASS Finished hmac non-vacuity source-audit");
if(process.env.FAIL_SCRIPT===name) process.exit(7);
if(process.env.CHANGE_INPUT===name) fs.appendFileSync("formal/Fixture.thy"," changed");
if(name==="check-formal-proofs.ts" && process.env.GP_PROOFS_PCM_RTOS==="1") {
  const r=require("child_process").spawnSync(process.env.ISABELLE_BIN,
    ["build","-j","1","-o","quick_and_dirty=false","-o","threads=1",
      "LegalVerify_Compliance","VeriGate_Trust","GPRTOS_Properties","PCM_Compositions"],
    {stdio:"inherit",env:process.env});
  if(r.signal) process.kill(process.pid,r.signal);
  process.exit(r.status??1);
}
`);
  fs.writeFileSync(path.join(root, "scripts/node_modules/z3-solver/package.json"),
    '{"name":"z3-solver","main":"index.js"}');
  fs.writeFileSync(path.join(root, "scripts/node_modules/z3-solver/index.js"), "");
  for (const file of ["check-formal-proofs.ts", "isabelle-process.ts",
    "isabelle-source-staging.ts", "check-smt-proofs.ts", "check-smt-bundle.ts"]) {
    fs.writeFileSync(path.join(root, "scripts/src", file), "// fixture");
  }
  const binary = path.join(root, "isabelle");
  fs.writeFileSync(binary, `#!/usr/bin/env node
const fs=require("fs");
fs.appendFileSync(process.env.CALL_LOG,process.argv.slice(2).join(" ")+"\\n");
if(process.argv[2]==="version") { console.log(process.env.BAD_VERSION?"Isabelle2025":"Isabelle2024"); process.exit(0); }
console.log("Finished PASS"); // Must not override a failing exit code.
if(process.env.FAIL_BUILD) process.exit(9);
if(process.env.KILL_BUILD) process.kill(process.pid,"SIGTERM");
`, { mode: 0o700 });
  const env = {
    ...process.env, HOME: path.join(root, "home"), TMPDIR: path.join(root, "temp"),
    CALL_LOG: path.join(root, "calls.log"), ISABELLE_BIN: binary,
  };
  for (const key of ["GP_STRICT_OFFLINE", "ISABELLE_HOME", "ISABELLE_URL", "ISABELLE_TARBALL", "ISABELLE_SHA256"]) delete env[key];
  return { root, env };
}
function run(f, args = [], environment = {}) {
  return spawnSync(process.execPath, [runner, "--source-root", f.root, ...args], {
    env: { ...f.env, ...environment }, encoding: "utf8", timeout: 20000,
  });
}
function receipt(f) {
  const runs = fs.readdirSync(path.join(f.root, "temp"));
  assert.equal(runs.length, 1);
  const directory = path.join(f.root, "temp", runs[0]);
  return { directory, data: JSON.parse(fs.readFileSync(path.join(directory, "receipt.json"))) };
}
test("audit-only uses cached checks, does not touch toolchain/archive, and records PARTIAL", () => {
  const f = fixture();
  const result = run(f, ["--skip-proofs", "--offline"], { ISABELLE_TARBALL: "/absent/archive" });
  assert.equal(result.status, 0, result.stderr);
  const { data } = receipt(f);
  assert.equal(data.result, "PARTIAL"); assert.equal(data.kernelChecked, false);
  assert.equal(data.signed, false); assert.equal(data.productionReady, false);
  const calls = fs.readFileSync(f.env.CALL_LOG, "utf8");
  assert(!calls.includes("version")); assert(!calls.includes("build "));
  assert(calls.includes("--include-rtos-pcm --source-audit-only"));
});
test("full evaluation requires all four exact sessions and independent gate exits", () => {
  const f = fixture(); const result = run(f, ["--offline"]);
  assert.equal(result.status, 0, result.stderr);
  const { directory, data } = receipt(f);
  assert.equal(data.result, "PASS"); assert.equal(data.kernelChecked, true);
  assert.equal(data.gates.length, 4);
  assert.equal(data.activation, "not_performed"); assert.equal(data.productionReady, false);
  const calls = fs.readFileSync(f.env.CALL_LOG, "utf8");
  assert(calls.includes("quick_and_dirty=false"));
  assert(calls.includes("LegalVerify_Compliance VeriGate_Trust GPRTOS_Properties PCM_Compositions"));
  for (const gate of data.gates) {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(directory, gate.log))).digest("hex");
    assert.equal(hash, gate.sha256);
  }
  assert.equal(fs.statSync(directory).mode & 0o777, 0o700);
});
test("a nonzero build cannot pass by printing Finished or PASS", () => {
  const f = fixture(); const result = run(f, [], { FAIL_BUILD: "1" });
  assert.equal(result.status, 1); const { data } = receipt(f);
  assert.equal(data.result, "FAIL"); assert.equal(data.kernelChecked, false);
  assert.equal(data.gates.at(-1).exitCode, 9);
});
test("a signalled build fails closed", () => {
  const f = fixture(); assert.equal(run(f, [], { KILL_BUILD: "1" }).status, 1);
  assert.equal(receipt(f).data.gates.at(-1).signal, "SIGTERM");
});
for (const file of ["check-formal-proofs.ts", "check-smt-proofs.ts", "check-smt-bundle.ts"]) {
  test(`failure of ${file} fails despite PASS text`, () => {
    const f = fixture(); assert.equal(run(f, [], { FAIL_SCRIPT: file }).status, 1);
    assert.equal(receipt(f).data.result, "FAIL");
  });
}
test("changed formal inputs invalidate an otherwise successful run", () => {
  const f = fixture(); assert.equal(run(f, [], { CHANGE_INPUT: "check-smt-bundle.ts" }).status, 1);
  assert.equal(receipt(f).data.result, "FAIL");
});
test("cached dependency failure does not invoke the toolchain", () => {
  const f = fixture(); fs.rmSync(path.join(f.root, "scripts/node_modules/tsx"), { recursive: true });
  assert.equal(run(f, ["--offline"]).status, 1);
  assert(!fs.existsSync(f.env.CALL_LOG));
});
test("missing archive does not fall back to the network", () => {
  const f = fixture();
  assert.equal(run(f, ["--offline"], { ISABELLE_TARBALL: "/absent/archive" }).status, 1);
  assert(!fs.existsSync(f.env.CALL_LOG));
});
test("missing toolchain and wrong version fail instead of downgrading", () => {
  const f = fixture();
  assert.equal(run(f, [], { ISABELLE_BIN: "/absent/isabelle" }).status, 1);
  assert.equal(run(f, [], { BAD_VERSION: "1" }).status, 1);
  assert.equal(fs.readdirSync(path.join(f.root, "temp")).length, 0);
});
test("dry-run creates no logs, receipt, download or installation", () => {
  const f = fixture(); assert.equal(run(f, ["--offline", "--dry-run"]).status, 0);
  assert.deepEqual(fs.readdirSync(path.join(f.root, "temp")), []);
  assert.equal(fs.readFileSync(f.env.CALL_LOG, "utf8"), "version\n");
});
test("offline and audit modes reject explicit acquisition before any network action", () => {
  for (const flag of ["--offline", "--skip-proofs", "--isabelle-only"]) {
    const f = fixture(); assert.equal(run(f, [flag, "--fetch-toolchain"]).status, 1);
    assert(!fs.existsSync(f.env.CALL_LOG));
  }
});
test("acquisition requires an independently trusted checksum and does not overwrite files", () => {
  const f = fixture();
  assert.equal(run(f, ["--fetch-toolchain"], { ISABELLE_TARBALL: path.join(f.root, "new.tar.gz") }).status, 1);
  const archive = path.join(f.root, "existing.tar.gz"); fs.writeFileSync(archive, "unchanged");
  assert.equal(run(f, ["--fetch-toolchain"], { ISABELLE_TARBALL: archive }).status, 1);
  assert.equal(fs.readFileSync(archive, "utf8"), "unchanged");
});
test("archive integrity is checked even when the toolchain already exists", () => {
  const f = fixture(); const archive = path.join(f.root, "archive"); fs.writeFileSync(archive, "fixture");
  assert.equal(run(f, [], { ISABELLE_TARBALL: archive, ISABELLE_SHA256: "0".repeat(64) }).status, 1);
  assert(!fs.existsSync(f.env.CALL_LOG));
});
test("download dry-run validates official URL without touching the destination", () => {
  const f = fixture(); const destination = path.join(f.root, "asset.tar.gz");
  const stub = path.join(f.root, "space-stub.mjs");
  fs.writeFileSync(stub, sufficientSpaceFixture +
    '\nglobalThis.fetch=()=>{fs.writeFileSync(process.env.CALL_LOG,"unexpected network");throw Error("unexpected fetch");};');
  const vars = { NODE_OPTIONS: `--import=${stub}`,
    ISABELLE_TARBALL: destination, ISABELLE_SHA256: "a".repeat(64),
    ISABELLE_URL: "https://isabelle.in.tum.de/website-Isabelle2024/dist/Isabelle2024_macos.tar.gz" };
  const valid = run(f, ["--fetch-toolchain", "--dry-run"], vars);
  assert.equal(valid.status, 0, valid.stderr || String(valid.error || valid.signal || ""));
  assert(!fs.existsSync(destination));
  const invalid = run(f, ["--fetch-toolchain", "--dry-run"], { ...vars, ISABELLE_URL: "https://example.org/Isabelle2024_macos.tar.gz" });
  assert.equal(invalid.status, 1, invalid.stderr || String(invalid.error || invalid.signal || ""));
  assert.match(invalid.stderr, /official HTTPS Isabelle2024 distribution URL/);
  assert(!fs.existsSync(destination));
  assert(!fs.existsSync(f.env.CALL_LOG));
});
test("unknown and contradictory options fail", () => {
  const f = fixture();
  for (const args of [["--force-space"], ["--activate"], ["--skip-proofs", "--isabelle-only"], ["--source-root"]]) {
    assert.equal(run(f, args).status, 1);
  }
});
test("fresh runs never reuse prior run logs", () => {
  const f = fixture();
  assert.equal(run(f, ["--skip-proofs"]).status, 0);
  assert.equal(run(f, [], { FAIL_BUILD: "1" }).status, 1);
  const dirs = fs.readdirSync(path.join(f.root, "temp"));
  assert.equal(dirs.length, 2);
  const results = dirs.map((dir) => JSON.parse(fs.readFileSync(path.join(f.root, "temp", dir, "receipt.json"))).result).sort();
  assert.deepEqual(results, ["FAIL", "PARTIAL"]);
});
test("verified acquisition publishes only matching bytes and removes failed partials", () => {
  const f = fixture();
  const stub = path.join(f.root, "fetch-stub.mjs");
  fs.writeFileSync(stub, sufficientSpaceFixture + '\nglobalThis.fetch=async()=>new Response("synthetic distribution bytes");');
  const destination = path.join(f.root, "download.tar.gz");
  const vars = {
    NODE_OPTIONS: `--import=${stub}`,
    ISABELLE_URL: "https://isabelle.in.tum.de/dist/Isabelle2024_macos.tar.gz",
    ISABELLE_TARBALL: destination,
    ISABELLE_SHA256: crypto.createHash("sha256").update("synthetic distribution bytes").digest("hex"),
  };
  const valid = run(f, ["--fetch-toolchain"], vars);
  assert.equal(valid.status, 0, valid.stderr || String(valid.error || valid.signal || ""));
  assert.equal(fs.readFileSync(destination, "utf8"), "synthetic distribution bytes");
  fs.unlinkSync(destination);
  const invalid = run(f, ["--fetch-toolchain"], { ...vars, ISABELLE_SHA256: "0".repeat(64) });
  assert.equal(invalid.status, 1, invalid.stderr || String(invalid.error || invalid.signal || ""));
  assert.match(invalid.stderr, /Toolchain archive SHA-256 mismatch/);
  assert(!fs.existsSync(destination));
  assert(!fs.readdirSync(f.root).some((name) => name.includes(".partial-")));
  assert(!fs.existsSync(f.env.CALL_LOG));
});
test("strict offline environment rejects acquisition even without the CLI flag", () => {
  const f = fixture();
  assert.equal(run(f, ["--fetch-toolchain"], { GP_STRICT_OFFLINE: "1" }).status, 1);
  assert(!fs.existsSync(f.env.CALL_LOG));
});
test("insufficient destination space fails before a fetch is attempted", () => {
  const f = fixture();
  const stub = path.join(f.root, "space-stub.mjs");
  fs.writeFileSync(stub, `import fs from "node:fs";
fs.statfsSync=()=>({bavail:1n,bsize:1n});
globalThis.fetch=()=>{fs.writeFileSync(process.env.CALL_LOG,"unexpected network");throw Error("unexpected fetch");};`);
  assert.equal(run(f, ["--fetch-toolchain"], {
    NODE_OPTIONS: `--import=${stub}`, ISABELLE_TARBALL: path.join(f.root, "new.tar.gz"),
    ISABELLE_URL: "https://isabelle.in.tum.de/dist/Isabelle2024_macos.tar.gz",
    ISABELLE_SHA256: "a".repeat(64),
  }).status, 1);
  assert(!fs.existsSync(f.env.CALL_LOG));
});
test("one byte below the 8 GiB boundary still rejects acquisition before fetch", () => {
  const f = fixture();
  const stub = path.join(f.root, "space-boundary-stub.mjs");
  fs.writeFileSync(stub, `import fs from "node:fs";
fs.statfsSync=()=>({bavail:8n*1024n**3n-1n,bsize:1n});
globalThis.fetch=()=>{fs.writeFileSync(process.env.CALL_LOG,"unexpected network");throw Error("unexpected fetch");};`);
  const result = run(f, ["--fetch-toolchain"], {
    NODE_OPTIONS: `--import=${stub}`, ISABELLE_TARBALL: path.join(f.root, "new.tar.gz"),
    ISABELLE_URL: "https://isabelle.in.tum.de/dist/Isabelle2024_macos.tar.gz",
    ISABELLE_SHA256: "a".repeat(64),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /at least 8 GiB free/);
  assert(!fs.existsSync(f.env.CALL_LOG));
  assert(!fs.existsSync(path.join(f.root, "new.tar.gz")));
});
for (const installer of ["install.sh", "install-mac-hub.sh"]) {
  test(`${installer}: strict offline honors explicitly requested verification and propagates failure`, () => {
    const f = fixture();
    const repository = path.resolve(path.dirname(runner), "../..");
    const source = fs.readFileSync(path.join(repository, "scripts/offline", installer), "utf8");
    const start = installer === "install.sh"
      ? source.indexOf("# 7. Isabelle formal verification")
      : source.indexOf('HARNESS="$REPO_ROOT/scripts/spiderclaw-pi/install-isabelle-harness.sh"');
    const end = installer === "install.sh" ? source.indexOf("\necho\n", start) : source.indexOf("\n# ── 8b.", start);
    assert(start > 0 && end > start);
    const section = source.slice(start, end);
    fs.mkdirSync(path.join(f.root, "scripts/spiderclaw-pi"), { recursive: true });
    fs.writeFileSync(path.join(f.root, "scripts/spiderclaw-pi/install-isabelle-harness.sh"),
      '#!/bin/bash\nprintf "%s" "$GP_STRICT_OFFLINE" > "$CALL_LOG"\nexit "${FIXTURE_EXIT:-0}"\n');
    const bin = path.join(f.root, "bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "pnpm"),
      '#!/bin/bash\nprintf "%s\\n" "$*" >> "$CALL_LOG"\nexit "${FIXTURE_EXIT:-0}"\n', { mode: 0o700 });
    const program = `set -euo pipefail
info(){ :; }; warn(){ :; }; step(){ :; }; bold(){ :; }; die(){ exit 1; }
REPO_ROOT="$FIXTURE_ROOT"; STRICT_OFFLINE=1; WITH_ISABELLE="$REQUESTED"
${section}`;
    const execute = (requested, exit) => spawnSync("bash", ["-c", program], {
      encoding: "utf8",
      env: { ...f.env, PATH: `${bin}:${f.env.PATH}`, FIXTURE_ROOT: f.root,
        REQUESTED: requested, FIXTURE_EXIT: exit },
    });
    assert.equal(execute("1", "0").status, 0);
    const requiredLog = fs.readFileSync(f.env.CALL_LOG, "utf8");
    if (installer === "install.sh") {
      assert.match(requiredLog, /proofs:kernel/);
      assert.match(requiredLog, /proofs:smt/);
    } else assert.equal(requiredLog, "1");
    fs.unlinkSync(f.env.CALL_LOG);
    assert.equal(execute("0", "0").status, 0);
    const optionalLog = fs.readFileSync(f.env.CALL_LOG, "utf8");
    if (installer === "install.sh") {
      assert.match(optionalLog, /proofs:check/);
      assert.doesNotMatch(optionalLog, /proofs:kernel/);
    } else assert.equal(optionalLog, "1");
    assert.equal(execute("1", "8").status, 1);
  });
}
