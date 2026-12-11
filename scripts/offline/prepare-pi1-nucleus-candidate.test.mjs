import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { reserveOutput, regular, prepare, noticeFiles } from "./prepare-pi1-nucleus-candidate.mjs";
import { verify } from "./verify-pi1-nucleus-candidate.mjs";

const hash = b => crypto.createHash("sha256").update(b).digest("hex");
function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pi1-candidate-test-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const candidate = path.join(base, "candidate");
  fs.mkdirSync(path.join(candidate, "runtime/bin"), { recursive: true });
  fs.writeFileSync(path.join(candidate, "runtime/bin/nucleus-field.js"), "throw Error('MUST_NOT_EXECUTE');\n");
  fs.writeFileSync(path.join(candidate, "runtime/nc2Binary.js"), "throw Error('MUST_NOT_IMPORT');\n");
  const files = ["runtime/bin/nucleus-field.js", "runtime/nc2Binary.js"].map(name => {
    const b = fs.readFileSync(path.join(candidate, name));
    return { path: name, bytes: b.length, sha256: hash(b) };
  });
  const manifest = {
    schema: "gp.pi1-nucleus.repair-candidate.v1", status: "UNSIGNED_NOT_APPROVED_FOR_INSTALLATION",
    target: { role: "existing-pi1-encoder", platform: "linux", arch: "arm64" },
    boundaries: { signatureVerified: false, physicalAcceptance: false, installationAuthorized: false },
    runtimeEntry: files[0].path, nc2Runtime: { path: files[1].path, sha256: files[1].sha256 }, files,
  };
  const save = () => {
    const b = Buffer.from(JSON.stringify(manifest));
    fs.writeFileSync(path.join(candidate, "candidate.json"), b);
    return hash(b);
  };
  return { base, candidate, manifest, save, pin: save() };
}

test("verifier compares exact bytes without importing the field process or codec", t => {
  const f = fixture(t);
  assert.deepEqual(verify(f.candidate, f.pin), {
    status: "CANDIDATE_BYTES_MATCH_NOT_RELEASE_ACCEPTANCE", files: 3,
    nc2RuntimeSha256: f.manifest.nc2Runtime.sha256,
    signatureVerified: false, installationAuthorized: false, physicalAcceptance: false,
  });
});

test("requires an externally supplied exact manifest digest", t => {
  const f = fixture(t);
  assert.throws(() => verify(f.candidate), /EXTERNAL_MANIFEST_PIN_REQUIRED/);
  assert.throws(() => verify(f.candidate, "0".repeat(64)), /MANIFEST_HASH_MISMATCH/);
});

test("rejects altered payload bytes", t => {
  const f = fixture(t);
  fs.appendFileSync(path.join(f.candidate, f.manifest.runtimeEntry), "changed");
  assert.throws(() => verify(f.candidate, f.pin), /CANDIDATE_BYTES_MISMATCH/);
});

test("rejects missing payload files", t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.candidate, f.manifest.runtimeEntry));
  assert.throws(() => verify(f.candidate, f.pin), /ENOENT/);
});

test("rejects extra content, including hidden configuration", t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.candidate, ".env"), "NOT_A_REAL_SECRET=fixture");
  assert.throws(() => verify(f.candidate, f.pin), /UNLISTED_CANDIDATE_CONTENT/);
});

test("rejects symlinked payloads even when the destination bytes match", t => {
  const f = fixture(t), file = path.join(f.candidate, f.manifest.runtimeEntry);
  const other = path.join(f.base, "other.js");
  fs.renameSync(file, other);
  fs.symlinkSync(other, file);
  assert.throws(() => verify(f.candidate, f.pin), /SYMLINK_REFUSED/);
});

test("rejects symlinked candidate roots and nested directories", t => {
  const f = fixture(t), alias = path.join(f.base, "alias");
  fs.symlinkSync(f.candidate, alias);
  assert.throws(() => verify(alias, f.pin), /UNSAFE_CANDIDATE_ROOT/);
  const runtime = path.join(f.candidate, "runtime"), other = path.join(f.base, "runtime");
  fs.renameSync(runtime, other);
  fs.symlinkSync(other, runtime);
  assert.throws(() => verify(f.candidate, f.pin), /SYMLINK_REFUSED/);
});

test("rejects traversal, absolute paths and duplicate inventory rows", t => {
  const f = fixture(t);
  for (const name of ["../outside.js", "/tmp/outside.js", "runtime\\outside.js"]) {
    f.manifest.files[0].path = name;
    assert.throws(() => verify(f.candidate, f.save()), /UNSAFE_CANDIDATE_PATH/);
  }
  f.manifest.files[0] = { ...f.manifest.files[1] };
  assert.throws(() => verify(f.candidate, f.save()), /INVALID_FILE_INVENTORY/);
});

test("rejects invented readiness and changed target roles", t => {
  const f = fixture(t);
  f.manifest.status = "READY";
  assert.throws(() => verify(f.candidate, f.save()), /INVALID_CANDIDATE/);
  f.manifest.status = "UNSIGNED_NOT_APPROVED_FOR_INSTALLATION";
  f.manifest.boundaries.installationAuthorized = true;
  assert.throws(() => verify(f.candidate, f.save()), /INVALID_CANDIDATE/);
  f.manifest.boundaries.installationAuthorized = false;
  f.manifest.target.role = "pi2";
  assert.throws(() => verify(f.candidate, f.save()), /INVALID_CANDIDATE/);
});

test("requires the exact nc2Binary.js binding, not another listed hash", t => {
  const f = fixture(t);
  f.manifest.nc2Runtime.sha256 = f.manifest.files[0].sha256;
  assert.throws(() => verify(f.candidate, f.save()), /RUNTIME_BINDING_MISSING/);
});

test("reserves only fresh build-output paths and never overwrites a stage", t => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.base, "generated-artifacts"));
  const out = reserveOutput(f.base, "generated-artifacts/pi1-nucleus-encoder-test");
  assert.equal(fs.statSync(out).mode & 0o777, 0o700);
  assert.throws(() => reserveOutput(f.base, out), /EEXIST/);
  assert.throws(() => reserveOutput(f.base, "/opt/guardian-posse"), /NEW_GENERATED_STAGE_REQUIRED/);
  assert.throws(() => reserveOutput(f.base, "generated-artifacts/wrong-name"), /NEW_GENERATED_STAGE_REQUIRED/);
  const link = path.join(f.base, "generated-artifacts/pi1-nucleus-encoder-alias");
  fs.symlinkSync(f.candidate, link);
  assert.throws(() => reserveOutput(f.base, link), /EEXIST/);
});

test("source-pin mismatch stops before reserving or compiling a candidate", async t => {
  const f = fixture(t), out = path.join(f.base, "never-created");
  await assert.rejects(prepare({ expectedSource: "0".repeat(40), output: out }), /SOURCE_PIN_MISMATCH/);
  assert.equal(fs.existsSync(out), false);
});

test("input reader rejects symlinks and oversized files", t => {
  const f = fixture(t), file = path.join(f.candidate, "candidate.json"), link = path.join(f.base, "link");
  fs.symlinkSync(file, link);
  assert.throws(() => regular(link), /UNSAFE_INPUT_FILE/);
  assert.throws(() => regular(file, 1), /UNSAFE_INPUT_FILE/);
});

test("preserves complete dependency notices from a README, but never invents them", t => {
  const f = fixture(t), pkg = path.join(f.base, "dependency");
  fs.mkdirSync(pkg);
  fs.writeFileSync(path.join(pkg, "Readme.md"), "License: MIT");
  assert.throws(() => noticeFiles(pkg, { license: "MIT" }), /DEPENDENCY_LICENSE_REQUIRED/);
  fs.writeFileSync(path.join(pkg, "Readme.md"), [
    "Permission is hereby granted, free of charge",
    "copyright notice and this permission notice",
    'THE SOFTWARE IS PROVIDED "AS IS"',
  ].join("\n"));
  assert.deepEqual(noticeFiles(pkg, { license: "MIT" }), ["Readme.md"]);
  assert.throws(() => noticeFiles(pkg, { license: "UNKNOWN" }), /DEPENDENCY_LICENSE_REQUIRED/);
  fs.writeFileSync(path.join(pkg, "LICENSE"), "Retain original notice.");
  assert.deepEqual(noticeFiles(pkg, {}), ["LICENSE"]);
});

test("CLI strips inherited environment before reaching preparation checks", () => {
  const result = spawnSync(process.execPath, ["scripts/offline/prepare-pi1-nucleus-candidate.mjs",
    "--expected-source", "0".repeat(40), "--output", "generated-artifacts/pi1-nucleus-encoder-never-created"], {
    encoding: "utf8", env: { ...process.env, PRIVATE_TEST_SENTINEL: "DISPOSABLE_TEST_VALUE" },
    timeout: 10000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /SOURCE_PIN_MISMATCH/);
  assert.doesNotMatch(result.stdout + result.stderr, /DISPOSABLE_TEST_VALUE/);
});
