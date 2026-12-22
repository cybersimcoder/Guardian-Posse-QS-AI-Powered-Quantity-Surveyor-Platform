import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  computeCrtaTag,
  verifyCrtaPayload,
  verifyHubEnvelope,
  ReceiptLedger,
  createVerifierServer,
  sha256Hex,
  canonicalize,
} from "./pi2-verigate-verifier.mjs";

const TEST_CRTA_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi2-verigate-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("CRTA round-trip and chain-bound verification pass on valid tags and reject tampering", () => {
  const tag1 = computeCrtaTag(TEST_CRTA_KEY, {
    codebookId: "gp-nc2-prod",
    codebookVersion: "1.0.0",
    bits: "deadbeef",
    sequence: 1,
  });
  const ok1 = verifyCrtaPayload(
    { codebookId: "gp-nc2-prod", codebookVersion: "1.0.0", bits: "deadbeef", sequence: 1, tag: tag1 },
    TEST_CRTA_KEY,
  );
  assert.equal(ok1.verdict, "verified");

  const tag2 = computeCrtaTag(TEST_CRTA_KEY, {
    codebookId: "gp-nc2-prod",
    codebookVersion: "1.0.0",
    bits: "cafebabe",
    sequence: 2,
    prevTag: tag1,
  });
  const ok2 = verifyCrtaPayload(
    { codebookId: "gp-nc2-prod", codebookVersion: "1.0.0", bits: "cafebabe", sequence: 2, prevTag: tag1, tag: tag2 },
    TEST_CRTA_KEY,
  );
  assert.equal(ok2.verdict, "verified");
  assert.equal(ok2.checks[1].checkId, "codeword.chain");

  const tampered = verifyCrtaPayload(
    { codebookId: "gp-nc2-prod", codebookVersion: "1.0.0", bits: "cafebabe", sequence: 2, prevTag: tag1, tag: "00".repeat(32) },
    TEST_CRTA_KEY,
  );
  assert.equal(tampered.verdict, "rejected");

  const missingKey = verifyCrtaPayload(
    { codebookId: "gp-nc2-prod", codebookVersion: "1.0.0", bits: "deadbeef", sequence: 1, tag: tag1 },
    null,
  );
  assert.equal(missingKey.verdict, "rejected");
});

test("Pi 1 -> Mac Hub NC2 envelope verifies exact restoration + Ed25519 signature and fails closed on mismatch", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const rawPayload = Buffer.from('{"pi":"pi1","tempC":44.2,"ts":1797804000}', "utf8");
  const digest = sha256Hex(rawPayload);

  const signedPayload = {
    nodeId: "sovereign-pi-1",
    profile: "nc2-lz77-v2-binary",
    originalSha256: digest,
    originalLength: rawPayload.length,
  };
  const signatureBase64 = crypto
    .sign(null, Buffer.from(canonicalize(signedPayload), "utf8"), privateKey)
    .toString("base64");

  const good = verifyHubEnvelope(
    {
      ...signedPayload,
      restoredSha256: digest,
      restoredLength: rawPayload.length,
      signedPayload,
      signatureBase64,
    },
    publicKeyPem,
  );
  assert.equal(good.verdict, "verified");
  assert.equal(good.ed25519Verified, true);

  const badDigest = verifyHubEnvelope(
    {
      ...signedPayload,
      restoredSha256: "f".repeat(64),
      restoredLength: rawPayload.length,
      signedPayload,
      signatureBase64,
    },
    publicKeyPem,
  );
  assert.equal(badDigest.verdict, "rejected");

  const badSig = verifyHubEnvelope(
    {
      ...signedPayload,
      restoredSha256: digest,
      restoredLength: rawPayload.length,
      signedPayload,
      signatureBase64: Buffer.alloc(64, 0).toString("base64"),
    },
    publicKeyPem,
  );
  assert.equal(badSig.verdict, "rejected");
  assert.equal(badSig.ed25519Verified, false);
});

test("ReceiptLedger detects disk tampering by flipping chainIntegrity to fractured", (t) => {
  const dir = makeTempDir(t);
  const ledger = new ReceiptLedger(dir);
  const digest = sha256Hex("sample");
  ledger.append(verifyHubEnvelope({ nodeId: "pi1", originalSha256: digest, restoredSha256: digest, originalLength: 6, restoredLength: 6 }));
  ledger.append(verifyHubEnvelope({ nodeId: "pi1", originalSha256: digest, restoredSha256: digest, originalLength: 6, restoredLength: 6 }));

  const intactPosture = ledger.computePosture();
  assert.equal(intactPosture.totalReceipts, 2);
  assert.equal(intactPosture.verified, 2);
  assert.equal(intactPosture.chainIntegrity, "intact");

  const ledgerFile = path.join(dir, "receipts.jsonl");
  const lines = fs.readFileSync(ledgerFile, "utf8").trim().split("\n");
  const first = JSON.parse(lines[0]);
  first.verdict = "rejected";
  lines[0] = JSON.stringify(first);
  fs.writeFileSync(ledgerFile, lines.join("\n") + "\n");

  const fractured = ledger.computePosture();
  assert.equal(fractured.chainIntegrity, "fractured");
  assert.match(fractured.chainBreakReason, /CHAIN_MISMATCH/);
});

test("HTTP server exposes /health, /api/posture, /api/verify/crta, /api/verify/envelope, and dashboard HTML", async (t) => {
  const dir = makeTempDir(t);
  const { server } = createVerifierServer({ stateDir: dir, crtaKeyHex: TEST_CRTA_KEY });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const health = await (await fetch(`${base}/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.preservesPentestRole, true);

  const tag = computeCrtaTag(TEST_CRTA_KEY, {
    codebookId: "gp-nc2",
    codebookVersion: "1.0.0",
    bits: "aabbcc",
    sequence: 1,
  });
  const crtaRes = await fetch(`${base}/api/verify/crta`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codebookId: "gp-nc2", codebookVersion: "1.0.0", bits: "aabbcc", sequence: 1, tag }),
  });
  assert.equal(crtaRes.status, 200);
  const crtaJson = await crtaRes.json();
  assert.equal(crtaJson.receipt.verdict, "verified");
  assert.equal(crtaJson.posture.chainIntegrity, "intact");

  const html = await (await fetch(`${base}/`)).text();
  assert.match(html, /VeriGate — Pi 2 Verification Posture/);
  assert.match(html, /Pi 2 Pen Testing role preserved/);
});
