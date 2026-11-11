import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync, symlinkSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { loadPiTrust, piSigningPayload, piReceiptHash, sha256, verifyPiBatch } from "./pi-verifier.mjs";

const now = Date.parse("2026-10-18T18:00:00.000Z");
const iso = delta => new Date(now + delta * 1000).toISOString();
const owner = "clerk:observer_qualification";
const clone = value => structuredClone(value);
function fixture() {
  const pairs = [generateKeyPairSync("ed25519"), generateKeyPairSync("ed25519")];
  const trust = {
    schema: "gp-observer-pi-trust-v1", ownerId: owner, sourceNodeId: "qualification-pi-1",
    policyVersion: "qualification-only", approvedAt: iso(-3600), expiresAt: iso(3600),
    maxAgeSeconds: 300, maxFutureSkewSeconds: 30,
    checkpoint: { epochSequence: null, receiptHash: "GENESIS" },
    keys: pairs.map((pair, index) => ({
      keyId: `qualification-key-${index}`, publicKeyPem: pair.publicKey.export({ type: "spki", format: "pem" }),
      spkiSha256: sha256(pair.publicKey.export({ type: "spki", format: "der" })),
      validFrom: iso(-86400), validUntil: iso(86400), revokedAt: null,
    })),
  };
  function proof(sequence = 7, previous = "GENESIS", index = 0, issuedAt = iso(-5), payload = {
    PRIVATE_PAYLOAD_MUST_NOT_APPEAR: "private-vector", nested: { z: [1.25, null, true], a: "Ω😀" },
  }) {
    const receipt = {
      formatVersion: 1, nodeId: trust.sourceNodeId, keyId: trust.keys[index].keyId,
      algorithm: "Ed25519", epochSeq: sequence, issuedAt, payload, prevReceiptHash: previous,
    };
    const canonicalPayload = piSigningPayload(receipt);
    return {
      receipt: { ...receipt, signature: sign(null, Buffer.from(canonicalPayload), pairs[index].privateKey).toString("base64") },
      canonicalPayload, receiptHash: piReceiptHash(canonicalPayload),
      // Deliberately bogus API-returned key and status. Neither may grant trust.
      publicKeyPem: "DO_NOT_TRUST_RETURNED_KEY", verification: { status: "verified" },
    };
  }
  const batch = receipts => ({
    schema: "gp-observer-pi-verification-batch-v1", ownerId: owner,
    sourceNodeId: trust.sourceNodeId, receipts,
  });
  const load = (value = trust, time = now) => {
    const bytes = Buffer.from(JSON.stringify(value));
    return loadPiTrust(bytes, sha256(bytes), owner, time);
  };
  return { trust, pairs, proof, batch, load, run: receipts => verifyPiBatch(batch(receipts), load(), now) };
}
function rejection(report, reason) {
  assert.equal(report.verdict, "REJECTED");
  assert.equal(report.nextCheckpoint, null);
  assert.ok(report.results.some(result => result.reason === reason), JSON.stringify(report.results));
}

test("accepts the actual v1 format with non-1 genesis and contiguous successors", () => {
  const f = fixture(), first = f.proof(), second = f.proof(8, first.receiptHash);
  const report = f.run([first, second]);
  assert.equal(report.verdict, "CRYPTO_AND_CHAIN_VERIFIED");
  assert.equal(report.freshness, "FRESH");
  assert.equal(report.nextCheckpoint.epochSequence, 8);
  assert.equal(report.operationalStatus, "NOT_QUALIFIED");
  assert.equal(report.ownerBinding, "OPERATOR_PINNED_NOT_SIGNED_BY_RECEIPT_V1");
  const output = JSON.stringify(report);
  for (const secret of ["private-vector", "PRIVATE_PAYLOAD_MUST_NOT_APPEAR", first.canonicalPayload,
    first.receipt.signature, f.trust.keys[0].publicKeyPem, "DO_NOT_TRUST_RETURNED_KEY"]) assert.ok(!output.includes(secret));
});

test("production implementation independently signs and hashes Unicode, decimals and sorted-key vectors", () => {
  const source = `
    import { generateKeyPairSync, sign } from "node:crypto";
    import { receiptSigningPayload, receiptHash, verifySignedTelemetryReceipt } from "./src/services/pi-telemetry-evidence.ts";
    const {privateKey,publicKey}=generateKeyPairSync("ed25519");
    const payloads=[{z:2,a:1},{unicode:"Ω😀",null:null,boolean:true},{array:[{b:1,a:2},-0,1.25,1e21,1e-7]},{empty:{},list:[]}];
    let previous="GENESIS";
    const proofs=payloads.map((payload,index)=>{
      const body={formatVersion:1,nodeId:"qualification-pi-1",keyId:"qualification-key-0",algorithm:"Ed25519",
        epochSeq:index+7,issuedAt:"2026-10-18T17:59:55.000Z",payload,prevReceiptHash:previous};
      const canonicalPayload=receiptSigningPayload(body);
      const receipt={...body,signature:sign(null,Buffer.from(canonicalPayload),privateKey).toString("base64")};
      previous=receiptHash(canonicalPayload);
      if(!verifySignedTelemetryReceipt(receipt,publicKey.export({type:"spki",format:"pem"})).ok) throw Error("producer");
      return {receipt,canonicalPayload,receiptHash:previous};
    });
    process.stdout.write(JSON.stringify({proofs,pem:publicKey.export({type:"spki",format:"pem"}),
      der:publicKey.export({type:"spki",format:"der"}).toString("base64")}));
  `;
  const child = spawnSync("pnpm", ["--filter", "@workspace/api-server", "exec", "tsx", "--eval", source],
    { encoding: "utf8", timeout: 30_000, maxBuffer: 256 * 1024 });
  assert.equal(child.status, 0, child.stderr);
  const v = JSON.parse(child.stdout), f = fixture();
  f.trust.keys = [{
    ...f.trust.keys[0], publicKeyPem: v.pem, spkiSha256: sha256(Buffer.from(v.der, "base64")),
  }];
  for (const proof of v.proofs) {
    assert.equal(piSigningPayload(proof.receipt), proof.canonicalPayload);
    assert.equal(piReceiptHash(proof.canonicalPayload), proof.receiptHash);
  }
  assert.equal(f.run(v.proofs).verdict, "CRYPTO_AND_CHAIN_VERIFIED");
});

test("a wrong externally supplied trust digest or expected owner never loads", () => {
  const f = fixture(), bytes = Buffer.from(JSON.stringify(f.trust));
  assert.throws(() => loadPiTrust(bytes, "0".repeat(64), owner, now), /TRUST_DIGEST_MISMATCH/);
  assert.throws(() => loadPiTrust(bytes, sha256(bytes), "clerk:other", now), /TRUST_BINDING_MISMATCH/);
});

test("substituting a proof-returned key cannot admit a forged receipt", () => {
  const f = fixture(), attacker = fixture(), proof = attacker.proof();
  proof.publicKeyPem = attacker.trust.keys[0].publicKeyPem;
  rejection(f.run([proof]), "INVALID_SIGNATURE");
});
test("a manifest public-key substitution fails its independently pinned SPKI fingerprint", () => {
  const f = fixture();
  f.trust.keys[0].publicKeyPem = fixture().trust.keys[0].publicKeyPem;
  assert.throws(() => f.load(), /KEY_PIN_MISMATCH/);
});
test("non-Ed25519 keys and duplicate key IDs or fingerprints are refused", () => {
  const f = fixture(), duplicateId = clone(f.trust), duplicateKey = clone(f.trust);
  duplicateId.keys[1].keyId = duplicateId.keys[0].keyId;
  duplicateKey.keys[1] = { ...duplicateKey.keys[0], keyId: duplicateKey.keys[1].keyId };
  assert.throws(() => f.load(duplicateId), /INVALID_KEY/);
  assert.throws(() => f.load(duplicateKey), /INVALID_KEY/);
  const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey;
  f.trust.keys[0].publicKeyPem = rsa.export({ type: "spki", format: "pem" });
  f.trust.keys[0].spkiSha256 = sha256(rsa.export({ type: "spki", format: "der" }));
  assert.throws(() => f.load(), /KEY_PIN_MISMATCH/);
});
test("expired, not-yet-approved, overlong and held-open trust contexts fail closed", () => {
  const f = fixture(), expired = clone(f.trust), future = clone(f.trust), long = clone(f.trust);
  expired.expiresAt = iso(0);
  future.approvedAt = iso(1);
  long.expiresAt = iso(31 * 86400);
  for (const manifest of [expired, future, long]) assert.throws(() => f.load(manifest), /TRUST_OUT_OF_DATE/);
  assert.throws(() => verifyPiBatch(f.batch([f.proof()]), f.load(), now + 3600_000), /TRUST_OUT_OF_DATE/);
});
test("wrong batch owner, node, fixture and metadata protocols cannot be admitted", () => {
  const f = fixture(), b = f.batch([f.proof()]);
  for (const patch of [{ ownerId: "clerk:other" }, { sourceNodeId: "other-node" },
    { schema: "gp-observer-fixture-batch-v1" }, { schema: "gp-observer-pi-metadata-feed-v1" }]) {
    assert.throws(() => verifyPiBatch({ ...b, ...patch }, f.load(), now), /BATCH_BINDING_MISMATCH/);
  }
});
test("wrong signed node and unknown signed key IDs are denied", () => {
  const f = fixture(), wrongNode = f.proof(), wrongKey = f.proof();
  wrongNode.receipt.nodeId = "other-node";
  wrongKey.receipt.keyId = "unknown-key";
  for (const proof of [wrongNode, wrongKey]) rejection(f.run([proof]), "RECEIPT_BINDING_MISMATCH");
});
test("signature, payload, supplied preimage and claimed hash tampering are distinct failures", () => {
  const f = fixture();
  let proof = f.proof();
  proof.receipt.signature = Buffer.alloc(64, 17).toString("base64");
  rejection(f.run([proof]), "INVALID_SIGNATURE");
  proof = f.proof(); proof.receipt.payload.extra = "tamper";
  rejection(f.run([proof]), "PREIMAGE_MISMATCH");
  proof = f.proof(); proof.canonicalPayload += " ";
  rejection(f.run([proof]), "PREIMAGE_MISMATCH");
  proof = f.proof(); proof.receiptHash = "f".repeat(64);
  rejection(f.run([proof]), "RECEIPT_HASH_MISMATCH");
});
test("redacting the payload and recomputing metadata checksums cannot preserve the source signature", () => {
  const f = fixture(), proof = f.proof();
  proof.receipt.payload = { redacted: true };
  proof.canonicalPayload = piSigningPayload(proof.receipt);
  proof.receiptHash = piReceiptHash(proof.canonicalPayload);
  rejection(f.run([proof]), "INVALID_SIGNATURE");
});
test("a source rejection label does not override cryptography or become receiver acceptance", () => {
  const f = fixture(), proof = f.proof();
  proof.verification = { status: "invalid", accepted: false };
  const report = f.run([proof]);
  assert.equal(report.verdict, "CRYPTO_AND_CHAIN_VERIFIED");
  assert.equal(report.operationalStatus, "NOT_QUALIFIED");
  assert.ok(report.limitations.some(value => value.includes("No receiver acceptance")));
});
test("signature encoding is canonical, bounded and exactly 64 bytes", () => {
  const f = fixture();
  for (const signature of ["", "AA==", "x".repeat(10000), Buffer.alloc(64).toString("base64") + "\n"]) {
    const proof = f.proof(); proof.receipt.signature = signature;
    rejection(f.run([proof]), "INVALID_SIGNATURE_ENCODING");
  }
});
test("format/algorithm, unknown fields, unsafe sequences and malformed dates are denied", () => {
  const f = fixture();
  for (const patch of [{ formatVersion: 2 }, { algorithm: "RSA" }]) {
    const proof = f.proof(); Object.assign(proof.receipt, patch);
    rejection(f.run([proof]), "UNSUPPORTED_RECEIPT");
  }
  const extra = f.proof(); extra.receipt.unsignedOwner = owner;
  rejection(f.run([extra]), "INVALID_RECEIPT_FIELDS");
  for (const epochSeq of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    const proof = f.proof(); proof.receipt.epochSeq = epochSeq;
    rejection(f.run([proof]), "INVALID_RECEIPT");
  }
  const bad = f.proof(); bad.receipt.issuedAt = "not-a-date";
  rejection(f.run([bad]), "INVALID_TIME");
});
test("rotation accepts preserved issuance windows, including historically expired keys", () => {
  const f = fixture();
  f.trust.keys[0].validUntil = iso(-10);
  f.trust.keys[1].validFrom = iso(-10);
  const first = f.proof(7, "GENESIS", 0, iso(-20));
  const second = f.proof(8, first.receiptHash, 1, iso(-5));
  assert.equal(f.run([first, second]).verdict, "CRYPTO_AND_CHAIN_VERIFIED");
});
test("revocation rejects historical signatures; issuance windows are half-open", () => {
  const f = fixture();
  f.trust.keys[0].revokedAt = iso(-1);
  rejection(f.run([f.proof()]), "KEY_REVOKED");
  f.trust.keys[0].revokedAt = null;
  f.trust.keys[0].validFrom = iso(-10);
  f.trust.keys[0].validUntil = iso(-5);
  assert.equal(f.run([f.proof(7, "GENESIS", 0, iso(-10))]).verdict, "CRYPTO_AND_CHAIN_VERIFIED");
  for (const time of [-11, -5]) rejection(f.run([f.proof(7, "GENESIS", 0, iso(time))]), "KEY_OUTSIDE_ISSUANCE_WINDOW");
});
test("freshness and future skew boundaries are explicit; old chains do not imply live operation", () => {
  const f = fixture();
  assert.equal(f.run([f.proof(7, "GENESIS", 0, iso(-300))]).freshness, "FRESH");
  const stale = f.run([f.proof(7, "GENESIS", 0, iso(-301))]);
  assert.equal(stale.verdict, "CRYPTO_AND_CHAIN_VERIFIED");
  assert.equal(stale.freshness, "STALE");
  assert.ok(stale.nextCheckpoint);
  assert.equal(f.run([f.proof(7, "GENESIS", 0, iso(30))]).freshness, "FRESH");
  rejection(f.run([f.proof(7, "GENESIS", 0, iso(31))]), "FUTURE_RECEIPT");
});
test("draining an old backlog uses the final chain head's signed freshness", () => {
  const f = fixture(), old = f.proof(7, "GENESIS", 0, iso(-600));
  const recent = f.proof(8, old.receiptHash, 0, iso(-5));
  assert.equal(f.run([old, recent]).freshness, "FRESH");
});
test("gaps, forks, older replay and out-of-order receipts do not produce a checkpoint", () => {
  const f = fixture(), first = f.proof(), second = f.proof(8, first.receiptHash), skipped = f.proof(9, first.receiptHash);
  for (const receipts of [[first, skipped], [second, first], [first, second, first],
    [first, f.proof(8, "f".repeat(64))]]) rejection(f.run(receipts), "CHAIN_CONFLICT");
});
test("exact current-head replay is idempotent and pinned checkpoints continue the chain", () => {
  const f = fixture(), first = f.proof(), second = f.proof(8, first.receiptHash);
  const report = f.run([first, first, second]);
  assert.equal(report.results[1].status, "VERIFIED_HEAD_REPLAY");
  f.trust.checkpoint = { epochSequence: 7, receiptHash: first.receiptHash };
  assert.equal(f.run([second]).nextCheckpoint.epochSequence, 8);
  assert.equal(f.run([first]).results[0].status, "VERIFIED_HEAD_REPLAY");
});
test("a rejected receipt cannot commit a partially verified prefix", () => {
  const f = fixture(), first = f.proof(), second = f.proof(8, first.receiptHash);
  second.receipt.signature = Buffer.alloc(64).toString("base64");
  const report = f.run([first, second]);
  assert.equal(report.results[0].status, "VERIFIED");
  rejection(report, "INVALID_SIGNATURE");
  assert.equal(f.trust.checkpoint.receiptHash, "GENESIS");
});
test("empty batches never imply health; count, nesting and nonfinite values are bounded", () => {
  const f = fixture(), none = f.run([]);
  assert.equal(none.verdict, "NO_EVIDENCE");
  assert.equal(none.freshness, "UNKNOWN");
  assert.equal(none.nextCheckpoint, null);
  assert.throws(() => f.run(Array(101).fill(f.proof())), /BATCH_LIMIT/);
  const proof = f.proof(); proof.receipt.payload.invalid = Infinity;
  assert.throws(() => f.run([proof]), /NON_FINITE_NUMBER/);
  let deep = {};
  for (let i = 0; i < 40; i++) deep = { deeper: deep };
  assert.throws(() => f.run([f.proof(7, "GENESIS", 0, iso(-5), deep)]), /JSON_COMPLEXITY_LIMIT/);
});

test("CLI emits only minimized reports, enforces digest/owner, and leaves inputs byte-stable", () => {
  const f = fixture(), dir = mkdtempSync(join(tmpdir(), "gp-pi-verify-"));
  try {
    // Use the actual CLI clock; these are still synthetic, ephemeral vectors.
    const current = Date.now();
    f.trust.approvedAt = new Date(current - 60_000).toISOString();
    f.trust.expiresAt = new Date(current + 3600_000).toISOString();
    f.trust.keys.forEach(k => { k.validFrom = new Date(current - 86400_000).toISOString(); k.validUntil = new Date(current + 86400_000).toISOString(); });
    const bytes = Buffer.from(JSON.stringify(f.trust)), path = join(dir, "trust.json");
    writeFileSync(path, bytes, { mode: 0o600 });
    const command = resolve("scripts/governance-observer/pi-verify.mjs");
    const args = [command, "--trust", path, "--trust-sha256", sha256(bytes), "--owner", owner];
    const run = (input, overrides = args) => spawnSync(process.execPath, overrides,
      { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8", timeout: 15_000, maxBuffer: 256 * 1024 });
    const proof = f.proof(7, "GENESIS", 0, new Date(current - 5000).toISOString());
    const good = run(f.batch([proof]));
    assert.equal(good.status, 0, good.stderr);
    assert.equal(JSON.parse(good.stdout).operationalStatus, "NOT_QUALIFIED");
    assert.ok(!good.stdout.includes("PRIVATE_PAYLOAD_MUST_NOT_APPEAR"));
    assert.equal(run(f.batch([])).status, 2);
    const staleProof = f.proof(7, "GENESIS", 0, new Date(current - 600_000).toISOString());
    assert.equal(run(f.batch([staleProof])).status, 2);
    proof.receipt.signature = Buffer.alloc(64).toString("base64");
    assert.equal(run(f.batch([proof])).status, 2);
    const wrongDigest = [...args]; wrongDigest[4] = "0".repeat(64);
    const bad = run(f.batch([proof]), wrongDigest);
    assert.equal(bad.status, 1);
    assert.equal(bad.stdout, "");
    assert.ok(!bad.stderr.includes("PRIVATE_PAYLOAD_MUST_NOT_APPEAR"));
    assert.equal(run("{malformed PRIVATE_PAYLOAD_MUST_NOT_APPEAR").status, 1);
    assert.equal(run(" ".repeat(2 * 1024 * 1024 + 1)).status, 1);
    symlinkSync(path, join(dir, "alias.json"));
    const alias = [...args]; alias[2] = join(dir, "alias.json");
    assert.equal(run(f.batch([]), alias).status, 1);
    assert.deepEqual(readFileSync(path), bytes);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
