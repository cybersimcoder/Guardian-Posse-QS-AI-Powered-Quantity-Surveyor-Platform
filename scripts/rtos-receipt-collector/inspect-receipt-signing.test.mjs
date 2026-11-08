import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, createHmac } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { inspectReceiptSigning } from "./inspect-receipt-signing.mjs";
const exec = promisify(execFile);
const sha = b => createHash("sha256").update(b).digest("hex");
const hostBlob = Buffer.from("synthetic-public-host").toString("base64");
function receipt() {
  const tag = direction => {
    const r = { id: "fixture", algo: "NC2-LZ77", direction, inputHash: "a".repeat(64),
      outputHash: "b".repeat(64), inputSize: 100, outputSize: 50, prevTag: "genesis", tsMs: 123456 };
    r.tag = createHmac("sha256", Buffer.alloc(32)).update(
      `${r.algo}|${r.direction}|${r.inputHash}|${r.outputHash}|100|50|genesis|123456`).digest("hex");
    return r;
  };
  return { harness: "gp-rtos-native", version: "1.0", scheduler: "FreeRTOS-11.1.0-GCC-POSIX",
    codec: "NC2-LZ77", gpIp: "synthetic fixture only",
    honesty: "POSIX simulator port on build host (pthreads). NOT on-target, NOT WCET, NOT cert.",
    receipts: [{ payloadIndex: 0, originalBytes: 100, compressedBytes: 50, savePct: 50,
      roundtripValid: true, encodeReceipt: tag("ENCODE"), decodeReceipt: tag("DECODE") }],
    epochSeal: tag("EPOCH"), sovereigntyDeclaration: tag("SOVEREIGNTY"),
    summary: { payloads: 1, pass: 1, fail: 0, result: "PASS" } };
}
async function fixture(fn, document = receipt()) {
  const root = await fs.mkdtemp(`${os.tmpdir()}/gp-signing-inspect-`);
  try {
    const file = `${root}/receipt.json`, host = `${root}/host.pub`;
    const bytes = Buffer.from(JSON.stringify(document));
    await fs.writeFile(file, bytes, { mode: 0o600 });
    await fs.writeFile(host, `ssh-ed25519 ${hostBlob} fixture`);
    const s = await fs.stat(file, { bigint: true });
    const c = { account: os.userInfo().username, home: root, receiptPath: file,
      expectedBytes: bytes.length, expectedSha256: sha(bytes),
      expectedStamp: [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].map(String).join(":"),
      hostFingerprint: "SHA256:" + createHash("sha256").update(Buffer.from(hostBlob, "base64"))
        .digest("base64").replace(/=+$/, "") };
    const source = inspectReceiptSigning.toString().replace('process.platform !== "darwin"', "false")
      .replace("/etc/ssh/ssh_host_ed25519_key.pub", host);
    const run = (scope = c, prelude = "") => exec(process.execPath, ["--input-type=commonjs", "-e",
      `${prelude}(${source})(${JSON.stringify(scope)});`], { env: { ...process.env, HOME: root } })
      .then(r => ({ code: 0, ...r }), e => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
    await fn({ root, file, bytes, c, run });
  } finally { await fs.rm(root, { recursive: true, force: true }); }
}
test("public demo HMAC matches are never promoted to signer, document or hardware verification", () => fixture(async ({ run, file, bytes }) => {
  const r = await run();
  assert.equal(r.code, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.publicDemoKeyMatchingTags, 4);
  assert.equal(out.allTagsMatchPublicDemoKey, true);
  assert.equal(out.trustedSignerEstablished, false);
  assert.equal(out.signatureVerification, "NOT_PERFORMED");
  assert.equal(out.wholeDocumentAuthentication, "NOT_ESTABLISHED");
  assert.equal(out.hardwareTimingQualification, "NOT_ESTABLISHED");
  assert.equal(out.detachedSignaturesInspected, false);
  assert.equal(out.filesWritten, false);
  assert.equal(out.secretOrSigningKeyRead, false);
  assert.deepEqual(await fs.readFile(file), bytes);
  assert.doesNotMatch(r.stdout + r.stderr, /synthetic fixture|aaaaaaaaaaaaaaaa|fixture/);
}));
test("a nonmatching tag remains unverified, without searching for a secret", () => {
  const d = receipt(); d.epochSeal.tag = "0".repeat(64);
  return fixture(async ({ run }) => {
    const r = await run(); assert.equal(r.code, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.publicDemoKeyMatchingTags, 3);
    assert.equal(out.allTagsMatchPublicDemoKey, false);
    assert.equal(out.hmacSecretKeyVerification, "NOT_PERFORMED");
    assert.equal(out.trustedSignerEstablished, false);
  }, d);
});
test("wrong historical checksum and changed identity stop without disclosure", () => fixture(async ({ run, c }) => {
  for (const override of [{ expectedSha256: "0".repeat(64) }, { expectedStamp: "0:0:0:0:0" },
    { hostFingerprint: "SHA256:wrong" }]) {
    const r = await run({ ...c, ...override });
    assert.notEqual(r.code, 0); assert.equal(r.stdout, "");
    assert.equal(JSON.parse(r.stderr).stopped, true);
    assert.doesNotMatch(r.stderr, /synthetic fixture|aaaaaaaa/);
  }
}));
test("additional signature-looking fields stop rather than guessing a signing contract", () => {
  const d = receipt(); d.signature = "untrusted-format";
  return fixture(async ({ run }) => {
    const r = await run(); assert.notEqual(r.code, 0);
    assert.equal(JSON.parse(r.stderr).error, "unrecognized_receipt_schema");
  }, d);
});
test("malformed HMAC fields are refused", () => {
  const d = receipt(); d.receipts[0].encodeReceipt.inputHash = "bad";
  return fixture(async ({ run }) => {
    const r = await run(); assert.notEqual(r.code, 0);
    assert.equal(JSON.parse(r.stderr).error, "unrecognized_hmac_tag");
  }, d);
});
test("symlinked and group-writable receipts are refused", () => fixture(async ({ file, root, run }) => {
  await fs.rename(file, `${root}/original`);
  await fs.symlink(`${root}/original`, file);
  assert.notEqual((await run()).code, 0);
  await fs.unlink(file); await fs.rename(`${root}/original`, file); await fs.chmod(file, 0o660);
  assert.notEqual((await run()).code, 0);
}));
test("concurrent changes after reading stop without a successful report", () => fixture(async ({ run, file }) => {
  const prelude = `const f=require("node:fs"),read=f.readSync;f.readSync=function(...a){const n=read.apply(this,a);f.appendFileSync(${JSON.stringify(file)}," ");return n};`;
  const r = await run(undefined, prelude);
  assert.notEqual(r.code, 0); assert.equal(r.stdout, "");
  assert.equal(JSON.parse(r.stderr).error, "receipt_changed_during_read");
}));
test("demo-tag material agrees with the real C producer and bundled HMAC implementation", () => fixture(async ({ root, run }) => {
  const r = receipt().receipts[0].encodeReceipt;
  const source = `#include ${JSON.stringify(path.resolve("native/gp-rtos-harness/src/gp_crta.c"))}
int main(void) {
  unsigned char key[32] = {0}; char material[512], tag[65];
  build_tag_material(material, sizeof(material), "NC2-LZ77", "ENCODE",
    "${r.inputHash}", "${r.outputHash}", 100, 50, "genesis", 123456);
  hmac_sha256_hex(key, sizeof(key), material, tag);
  puts(tag); return 0;
}`;
  const cFile = `${root}/vector.c`, binary = `${root}/vector`;
  await fs.writeFile(cFile, source);
  await exec("cc", ["-std=c99", "-D_POSIX_C_SOURCE=200809L",
    "-I", path.resolve("native/gp-rtos-harness/include"), cFile,
    path.resolve("native/gp-rtos-harness/src/gp_sha256.c"), "-o", binary]);
  const result = await exec(binary, []);
  assert.equal(result.stdout.trim(), r.tag);
  assert.equal(JSON.parse((await run()).stdout).allTagsMatchPublicDemoKey, true);
}));
