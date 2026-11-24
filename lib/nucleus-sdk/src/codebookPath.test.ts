import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { generateKeyPairSync, sign } from "node:crypto";
import { spawnSync } from "node:child_process";
import express from "express";
import { buildGcqCodebook, CODEBOOK_ALGORITHM } from "./codebookBuilder.js";
import { CODEBOOK_ID } from "./codec.js";
import { digest, bytesDigest, seal, type Signed } from "./pathCProtocol.js";
import { type PathCConfig } from "./pathCRuntime.js";
import { mountCodebookPath } from "./codebookPathRuntime.js";
import { createFieldServer } from "./server.js";
import { authorizeCodebook, codebookRuntimeDigest, verifyCodebookEvidence, CODEBOOK_PATH_PROFILE,
  type CodebookAdmission, type CodebookBundle, type CodebookSource } from "./codebookPathProtocol.js";

const pair = () => {
  const k = generateKeyPairSync("ed25519");
  return { private: k.privateKey, public: k.publicKey.export({ type: "spki", format: "pem" }).toString() };
};
const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const data = Buffer.from("synthetic waste-package measurement fixture; not site evidence\n".repeat(60));
const built = buildGcqCodebook(data, { mode: "synthetic-baseline", sourceManifestDigest: null, sourceFileCount: 0, approvalId: null });
function fixture() {
  const operator = pair(), source = pair(), receiver = pair(), authority = pair();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-codebook-"));
  const artifactPath = path.join(dir, "artifact.json"), signaturePath = path.join(dir, "artifact.sig");
  const artifact = { version: "2", codebookId: CODEBOOK_ID, algorithm: CODEBOOK_ALGORITHM,
    artifactDigest: built.artifactDigest, training: built.provenance, entries: built.entries };
  fs.writeFileSync(artifactPath, JSON.stringify(artifact), { mode: 0o600 });
  fs.writeFileSync(signaturePath, sign(null, Buffer.from(`nucleus-codebook-v2:${built.artifactDigest}`), authority.private).toString("base64"), { mode: 0o600 });
  const now = Date.now(), runtime = codebookRuntimeDigest();
  const admission = seal<CodebookAdmission>({
    schema: "gp.path-c.codebook.admission.v2", id: "codebook_transfer_001",
    owner: "fixture-owner", workspace: "fixture-workspace", sourceNode: "source", receiverNode: "receiver",
    profile: CODEBOOK_PATH_PROFILE, codebookArtifactDigest: built.artifactDigest, workloadId: "synthetic-workload",
    inputHash: bytesDigest(data), inputBytes: data.length, maxEncodedBytes: 2 * 1024 * 1024,
    sourceRuntime: runtime, receiverRuntime: runtime, notBefore: now - 100, expiresAt: now + 120000, use: "evaluation-only",
  }, operator.private);
  const config: PathCConfig = {
    operatorPublicKey: operator.public, sourcePublicKey: source.public, receiverPublicKey: receiver.public,
    sourceNode: "source", receiverNode: "receiver", owner: "fixture-owner", workspace: "fixture-workspace",
    activeAdmissionHashes: [digest(admission)], codebookPublicKey: authority.public,
    codebooks: [{ artifactPath, signaturePath, artifactDigest: built.artifactDigest, workloadId: "synthetic-workload", enabled: true }],
    stateDirectory: path.join(dir, "source"), codebookReceiverUrl: "https://receiver.invalid/path-c/codebook/receive",
  };
  return { dir, operator, source, receiver, authority, config, artifact, admission,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
async function listen(app: express.Application) {
  const server = app.listen(0, "127.0.0.1");
  if (!server.listening) await new Promise<void>(r => server.once("listening", r));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
    close: () => new Promise<void>(r => { server.close(() => r()); server.closeAllConnections(); }) };
}
async function harness(f: ReturnType<typeof fixture>, alter?: (body: any) => void) {
  const rApp = express(); rApp.use(express.json({ limit: "4mb" }));
  mountCodebookPath(rApp, { mode: "decoder", nodeId: "receiver", privateKey: f.receiver.private, apiToken: "fixture-only",
    config: () => ({ ...f.config, stateDirectory: path.join(f.dir, "receiver") }) });
  const r = await listen(rApp);
  let sent: any, sends = 0;
  const context = { mode: "encoder" as const, nodeId: "source", privateKey: f.source.private, apiToken: "fixture-only",
    config: () => f.config, send: async (_url: unknown, init?: RequestInit) => {
      sends++; sent = JSON.parse(String(init?.body)); alter?.(sent);
      return fetch(`${r.url}/path-c/codebook/receive`, { ...init, body: JSON.stringify(sent) });
    } };
  const sApp = express(); sApp.use(express.json({ limit: "4mb" })); mountCodebookPath(sApp, context);
  const s = await listen(sApp);
  return { r, s, context, sent: () => sent, sends: () => sends,
    transfer: () => fetch(`${s.url}/path-c/codebook/transfer`, json({ admission: f.admission, input: data.toString("base64") })),
    close: async () => { await s.close(); await r.close(); } };
}

test("real codebook encode and independent receiver decode yield a VeriGate-verifiable receipt after restart", async () => {
  const f = fixture(), h = await harness(f);
  let restart: Awaited<ReturnType<typeof listen>> | undefined;
  try {
    const response = await h.transfer();
    assert.equal(response.status, 200);
    const result = await response.json() as { bundle: CodebookBundle; verification: any };
    assert.equal(result.verification.verified, true);
    assert.equal(result.verification.nativeHardwareQualified, false);
    assert.equal(result.verification.use, "evaluation-only");
    assert.equal(result.bundle.acknowledgement.body.restoredHash, bytesDigest(data));
    assert.equal(result.bundle.acknowledgement.body.codebookArtifactDigest, built.artifactDigest);
    const folder = path.join(f.config.stateDirectory, "codebook-source-codebook_transfer_001");
    const saved = fs.readFileSync(path.join(folder, "evidence.json"), "utf8");
    assert.ok(!saved.includes(data.toString())); assert.ok(!saved.includes('"compressed"'));
    const app = express(); app.use(express.json()); mountCodebookPath(app, h.context); restart = await listen(app);
    const restored = await (await fetch(`${restart.url}/path-c/codebook/evidence/codebook_transfer_001`)).json() as any;
    assert.equal(restored.verification.receiverReceiptVerified, true);
    assert.equal((await h.transfer()).status, 409); assert.equal(h.sends(), 1);
    assert.equal((await fetch(`${h.r.url}/path-c/codebook/receive`, json(h.sent()))).status, 409);
    const independent = path.join(f.dir, "trust.json");
    fs.writeFileSync(independent, JSON.stringify(f.config), { mode: 0o600 });
    const run = () => spawnSync(process.execPath, ["--import", "tsx", "src/cli.ts", "codebook-path", path.join(folder, "evidence.json"), independent],
      { cwd: path.resolve(import.meta.dirname, "../../verigate-edge"), encoding: "utf8", timeout: 20000 });
    const verified = run();
    assert.equal(verified.status, 0, verified.stderr);
    const checked = JSON.parse(verified.stdout);
    assert.equal(checked.verifier, "VeriGate-Codebook-Path-v2");
    assert.ok(checked.checks.every((entry: { passed: boolean }) => entry.passed));
    const bad = JSON.parse(saved); bad.acknowledgement.body.restoredHash = "0".repeat(64);
    fs.writeFileSync(path.join(folder, "evidence.json"), JSON.stringify(bad));
    assert.equal(run().status, 2);
    assert.equal(verifyCodebookEvidence(result.bundle, { ...f.config, activeAdmissionHashes: [] }).verified, false);
    assert.equal(verifyCodebookEvidence(result.bundle, f.config, f.admission.body.expiresAt).verified, false);
    f.config.codebooks![0].enabled = false;
    assert.equal(verifyCodebookEvidence(result.bundle, f.config).verified, false);
  } finally { await restart?.close(); await h.close(); f.cleanup(); }
});

test("codebook authority fails closed for missing, substituted, revoked, wrong-workload and wrong-signer artifacts", () => {
  for (const scenario of ["missing", "entries", "signature", "revoked", "workload", "pin", "scope", "expiry", "runtime-shape"]) {
    const f = fixture();
    try {
      if (scenario === "missing") fs.unlinkSync(f.config.codebooks![0].artifactPath);
      if (scenario === "entries") { f.artifact.entries = structuredClone(f.artifact.entries); f.artifact.entries[0].centroid[0] ^= 1; fs.writeFileSync(f.config.codebooks![0].artifactPath, JSON.stringify(f.artifact)); }
      if (scenario === "signature") fs.writeFileSync(f.config.codebooks![0].signaturePath, Buffer.alloc(64).toString("base64"));
      if (scenario === "revoked") f.config.codebooks![0].enabled = false;
      if (scenario === "workload") f.config.codebooks![0].workloadId = "another-workload";
      if (scenario === "pin") f.config.codebookPublicKey = f.source.public;
      if (scenario === "scope") f.config.workspace = "other";
      if (scenario === "runtime-shape") f.admission.body.receiverRuntime = "wrong";
      assert.throws(() => authorizeCodebook(f.admission, f.config, scenario === "expiry" ? f.admission.body.expiresAt : Date.now()), scenario);
    } finally { f.cleanup(); }
  }
});

test("tampered transport, wrong codebook or restored bytes cannot produce accepted evidence", async () => {
  for (const scenario of ["encoded", "wrong-codebook", "wrong-restoration", "revoked-in-flight", "signature"]) {
    const f = fixture();
    const h = await harness(f, body => {
      if (scenario === "encoded") { const b = Buffer.from(body.compressed, "base64"); b[b.length - 2] ^= 1; body.compressed = b.toString("base64"); }
      if (scenario === "wrong-codebook") body.source = seal<CodebookSource>({ ...body.source.body, codebookArtifactDigest: "0".repeat(64) }, f.source.private);
      if (scenario === "signature") body.source.signature = Buffer.alloc(64).toString("base64");
      if (scenario === "revoked-in-flight") f.config.activeAdmissionHashes = [];
      if (scenario === "wrong-restoration") {
        const b = Buffer.from(body.compressed, "base64"); b[8] ^= 1;
        body.compressed = b.toString("base64");
        body.source = seal({ ...body.source.body, encodedHash: bytesDigest(b) }, f.source.private);
      }
    });
    try {
      assert.equal((await h.transfer()).status, 409, scenario);
      assert.equal(fs.existsSync(path.join(f.config.stateDirectory, "codebook-source-codebook_transfer_001", "evidence.json")), false);
      assert.equal(fs.existsSync(path.join(f.dir, "receiver", "codebook-receiver-codebook_transfer_001", "acknowledgement.json")), false);
    } finally { await h.close(); f.cleanup(); }
  }
});

test("operator input hash, current runtime and persisted crash lock gate effects before transport", async () => {
  for (const scenario of ["input", "runtime", "lock"]) {
    const f = fixture();
    if (scenario === "runtime") { f.admission = seal({ ...f.admission.body, sourceRuntime: "0".repeat(64) }, f.operator.private); f.config.activeAdmissionHashes = [digest(f.admission)]; }
    const h = await harness(f);
    try {
      if (scenario === "lock") fs.mkdirSync(path.join(f.config.stateDirectory, ".codebook-transfer-lock"), { mode: 0o700 });
      const response = scenario === "input"
        ? await fetch(`${h.s.url}/path-c/codebook/transfer`, json({ admission: f.admission, input: Buffer.from("unapproved").toString("base64") }))
        : await h.transfer();
      assert.equal(response.status, 409);
      assert.equal(h.sends(), 0);
    } finally { await h.close(); f.cleanup(); }
  }
});

test("revocation at the post-decode boundary prevents the receiver from signing a receipt", async () => {
  const f = fixture();
  let calls = 0;
  const app = express(); app.use(express.json({ limit: "4mb" }));
  mountCodebookPath(app, { mode: "decoder", nodeId: "receiver", privateKey: f.receiver.private, apiToken: "fixture-only",
    config: () => {
      if (++calls === 3) f.config.codebooks![0].enabled = false;
      return { ...f.config, stateDirectory: path.join(f.dir, "boundary-receiver") };
    } });
  const receiver = await listen(app);
  const h = await harness(f);
  try {
    // Obtain a genuinely encoded packet from a successful source/receiver exchange.
    assert.equal((await h.transfer()).status, 200);
    assert.equal((await fetch(`${receiver.url}/path-c/codebook/receive`, json(h.sent()))).status, 409);
    assert.equal(calls, 3);
    assert.equal(fs.existsSync(path.join(f.dir, "boundary-receiver", "codebook-receiver-codebook_transfer_001", "acknowledgement.json")), false);
  } finally { await h.close(); await receiver.close(); f.cleanup(); }
});

test("a forged acknowledgement or revocation after receiver reply never produces a source terminal", async () => {
  for (const mode of ["forged", "revoked"]) {
    const f = fixture(), valid = await harness(f);
    try {
      assert.equal((await valid.transfer()).status, 200);
      const previous = JSON.parse(fs.readFileSync(path.join(f.config.stateDirectory, "codebook-source-codebook_transfer_001", "evidence.json"), "utf8")) as CodebookBundle;
      // Separate process custody, same exact signed admission, to test acceptance of a reply.
      f.config.stateDirectory = path.join(f.dir, "another-source");
      const app = express(); app.use(express.json());
      mountCodebookPath(app, { ...valid.context, send: async () => {
        if (mode === "revoked") f.config.activeAdmissionHashes = [];
        return Response.json(mode === "forged"
          ? seal(previous.acknowledgement.body, f.source.private)
          : previous.acknowledgement);
      } });
      const fresh = await listen(app);
      try {
        const response = await fetch(`${fresh.url}/path-c/codebook/transfer`, json({ admission: f.admission, input: data.toString("base64") }));
        assert.equal(response.status, 409);
        assert.equal(fs.existsSync(path.join(f.config.stateDirectory, "codebook-source-codebook_transfer_001", "evidence.json")), false);
      } finally { await fresh.close(); }
    } finally { await valid.close(); f.cleanup(); }
  }
});

test("field-server authentication protects v2 routes and no path is exposed without opt-in", async () => {
  const f = fixture();
  const base = { mode: "encoder" as const, port: 0, nodeId: "source", nodeLabel: "fixture",
    nucleus: { nucleusApiUrl: "", nodeId: "source", nodeLabel: "fixture", mode: "encoder" as const,
      privateKey: f.source.private, credentialId: "fixture", heartbeatIntervalMs: 30000 } };
  const off = await listen(createFieldServer(base).app);
  const on = await listen(createFieldServer({ ...base, apiToken: "fixture-only", pathC: () => f.config }).app);
  try {
    assert.equal((await fetch(`${off.url}/path-c/codebook/transfer`, json({}))).status, 404);
    assert.equal((await fetch(`${on.url}/path-c/codebook/transfer`, json({}))).status, 401);
    assert.equal((await fetch(`${on.url}/path-c/codebook/evidence/codebook_transfer_001`)).status, 401);
  } finally { await off.close(); await on.close(); f.cleanup(); }
});
