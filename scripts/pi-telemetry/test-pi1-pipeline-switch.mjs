import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const agentPath = path.resolve("scripts/pi-telemetry/pi-fleet-agent.mjs");

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function signingPayload(r) {
  return canonicalJson({
    formatVersion: r.formatVersion,
    nodeId: r.nodeId,
    keyId: r.keyId,
    algorithm: r.algorithm,
    epochSeq: r.epochSeq,
    issuedAt: r.issuedAt,
    payload: r.payload,
    prevReceiptHash: r.prevReceiptHash,
  });
}

function receiptHash(text) {
  return crypto.createHash("sha256").update("GP-PI-RECEIPT-v1\0").update(text).digest("hex");
}

async function runAgentSendOnce(stateDir) {
  process.env.NODE_ENV = "test";
  process.env.PI_FLEET_ROOT = stateDir;
  process.env.PI_FLEET_CONFIG = path.join(stateDir, "agent.json");
  const mod = await import(`${pathToFileURL(agentPath).href}?t=${Date.now()}-${Math.random()}`);
  mod.enableTestOwnerOverride();
  return mod.sendOnce();
}

test("Pi 1 honors Hub desiredPipelineMode transitions (on -> passthrough -> off -> on) and rejects malformed modes fail-closed", async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi1-switch-test-"));
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const nodeId = "sovereign-pi-1-test";
  const keyId = "key-pi1-test";

  let nextDesiredMode = {
    mode: "passthrough",
    source: "fleet_master",
    receiptHash: "a".repeat(64),
    updatedAt: "2026-12-16T20:00:00.000Z",
  };
  const receivedReceipts = [];

  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      const receipt = JSON.parse(raw);
      const validSig = crypto.verify(
        null,
        Buffer.from(signingPayload(receipt)),
        publicKey,
        Buffer.from(receipt.signature, "base64"),
      );
      assert.equal(validSig, true, "Pi 1 Ed25519 signature must verify");
      receivedReceipts.push(receipt);

      const wire = receipt.payload.nucleusTelemetry;
      const response = {
        ok: true,
        receipt: {
          accepted: true,
          nodeId: receipt.nodeId,
          epochSeq: receipt.epochSeq,
          ...(wire
            ? {
                nucleusCompression: {
                  status: "verified-lossless",
                  profile: wire.profile,
                  encoderNodeId: receipt.nodeId,
                  originalSha256: wire.originalSha256,
                  restoredSha256: wire.originalSha256,
                  decoderPlatform: "darwin",
                  decoderArch: "arm64",
                },
              }
            : {}),
          verification: {
            status: "verified",
            method: "Ed25519",
            keyId: receipt.keyId,
            receiptHash: receiptHash(signingPayload(receipt)),
            verifiedAt: new Date().toISOString(),
          },
        },
        ...(nextDesiredMode !== undefined ? { desiredPipelineMode: nextDesiredMode } : {}),
      };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(response));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    fs.writeFileSync(
      path.join(stateDir, "identity-ed25519.pem"),
      privateKey.export({ type: "pkcs8", format: "pem" }),
      { mode: 0o600 },
    );
    fs.writeFileSync(
      path.join(stateDir, "agent.json"),
      JSON.stringify({
        enrolled: true,
        nodeId,
        keyId,
        role: "sovereign",
        label: "Sovereign Pi 1",
        apiBaseUrl: `http://127.0.0.1:${port}`,
      }),
      { mode: 0o600 },
    );

    // 1. Default mode ("on"): sends NC2 compressed nucleusTelemetry; Hub replies with "passthrough"
    await runAgentSendOnce(stateDir);
    assert.equal(receivedReceipts.length, 1);
    assert.equal(receivedReceipts[0].payload.nucleusTelemetry?.profile, "nc2-lz77-v2-binary");
    let persisted = JSON.parse(fs.readFileSync(path.join(stateDir, "chain.json"), "utf8"));
    assert.equal(persisted.pipelineControl?.mode, "passthrough");

    // 2. Now in "passthrough": sends raw uncompressed observation + signed pipelineModeAck; Hub replies with "off"
    nextDesiredMode = {
      mode: "off",
      source: "node_override",
      receiptHash: "b".repeat(64),
      updatedAt: "2026-12-16T20:01:00.000Z",
    };
    await runAgentSendOnce(stateDir);
    assert.equal(receivedReceipts.length, 2);
    assert.equal(receivedReceipts[1].payload.nucleusTelemetry, undefined);
    assert.equal(receivedReceipts[1].payload.health, "ok");
    assert.equal(receivedReceipts[1].payload.pipelineModeAck?.mode, "passthrough");
    assert.equal(receivedReceipts[1].payload.pipelineModeAck?.policyReceiptHash, "a".repeat(64));

    // 3. Now in "off": suspends telemetry & compression, emits minimal signed suspended heartbeat; Hub replies with malformed mode
    nextDesiredMode = { mode: "malicious_mode", source: "fleet_master", receiptHash: "bad" };
    await runAgentSendOnce(stateDir);
    assert.equal(receivedReceipts.length, 3);
    assert.equal(receivedReceipts[2].payload.health, "suspended");
    assert.equal(receivedReceipts[2].payload.nucleusTelemetry, undefined);
    assert.equal(receivedReceipts[2].payload.sourceNodeObservation, undefined);
    assert.equal(receivedReceipts[2].payload.pipelineModeAck?.mode, "off");

    // Malformed mode must be ignored fail-closed: persisted mode stays "off"
    persisted = JSON.parse(fs.readFileSync(path.join(stateDir, "chain.json"), "utf8"));
    assert.equal(persisted.pipelineControl?.mode, "off");

    // 4. Hub turns Master Switch back "on": Pi 1 accepts and resumes NC2 compression on next cycle
    nextDesiredMode = {
      mode: "on",
      source: "fleet_master",
      receiptHash: "c".repeat(64),
      updatedAt: "2026-12-16T20:02:00.000Z",
    };
    await runAgentSendOnce(stateDir);
    assert.equal(receivedReceipts.length, 4);
    assert.equal(receivedReceipts[3].payload.health, "suspended"); // still off during this tick

    await runAgentSendOnce(stateDir);
    assert.equal(receivedReceipts.length, 5);
    assert.equal(receivedReceipts[4].payload.nucleusTelemetry?.profile, "nc2-lz77-v2-binary");
    assert.equal(receivedReceipts[4].payload.pipelineModeAck?.mode, "on");
    assert.equal(receivedReceipts[4].payload.pipelineModeAck?.policyReceiptHash, "c".repeat(64));
  } finally {
    await new Promise((resolve) => server.close(() => resolve()));
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

test("Pi 1 verifies pinned Hub Ed25519 acknowledgements fail-closed and emits real sensor pulses for the oscilloscope", async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi1-hub-ack-test-"));
  const sensorFile = path.join(stateDir, "sensor-latest.json");
  fs.writeFileSync(sensorFile, JSON.stringify({ cpm: 48.5, voltage_v: 5.08, dose_rate_mr_hr: 0.014 }));

  const piKeys = crypto.generateKeyPairSync("ed25519");
  const hubKeys = crypto.generateKeyPairSync("ed25519");
  const hubPublicPem = hubKeys.publicKey.export({ type: "spki", format: "pem" }).toString().trim();
  const hubFp = crypto.createHash("sha256").update(hubPublicPem).digest("hex");

  let tamperHubSig = false;
  const receivedReceipts = [];

  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      const receipt = JSON.parse(raw);
      receivedReceipts.push(receipt);
      const rHash = receiptHash(signingPayload(receipt));
      const wire = receipt.payload.nucleusTelemetry;
      const verifiedAt = new Date().toISOString();
      const ackPayload = {
        nodeId: receipt.nodeId,
        epochSeq: receipt.epochSeq,
        receiptHash: rHash,
        accepted: true,
        verifiedAt,
        desiredPipelineMode: {
          mode: "passthrough",
          source: "fleet_master",
          receiptHash: "d".repeat(64),
          updatedAt: verifiedAt,
        },
        nucleusRestoredSha256: wire?.originalSha256 ?? null,
      };
      const sigBytes = Buffer.from(`GP-HUB-ACK-v1\0${canonicalJson(ackPayload)}`, "utf8");
      const signature = tamperHubSig
        ? Buffer.from("forged-signature").toString("base64")
        : crypto.sign(null, sigBytes, hubKeys.privateKey).toString("base64");

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        ok: true,
        receipt: {
          accepted: true,
          nodeId: receipt.nodeId,
          epochSeq: receipt.epochSeq,
          ...(wire
            ? {
                nucleusCompression: {
                  status: "verified-lossless",
                  profile: wire.profile,
                  encoderNodeId: receipt.nodeId,
                  originalSha256: wire.originalSha256,
                  restoredSha256: wire.originalSha256,
                  decoderPlatform: "darwin",
                  decoderArch: "arm64",
                },
              }
            : {}),
          verification: {
            status: "verified",
            method: "Ed25519",
            keyId: receipt.keyId,
            receiptHash: rHash,
            verifiedAt,
          },
        },
        hubAck: {
          schema: "gp.hub.ack.v1",
          algorithm: "Ed25519",
          hubKeyFingerprint: hubFp,
          persistentKey: true,
          payload: ackPayload,
          signature,
        },
      }));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const prevSensorEnv = process.env.PI_FLEET_SENSOR_FILE;
  process.env.PI_FLEET_SENSOR_FILE = sensorFile;

  try {
    fs.writeFileSync(
      path.join(stateDir, "identity-ed25519.pem"),
      piKeys.privateKey.export({ type: "pkcs8", format: "pem" }),
      { mode: 0o600 },
    );
    fs.writeFileSync(
      path.join(stateDir, "agent.json"),
      JSON.stringify({
        enrolled: true,
        nodeId: "pi1-sovereign-ack",
        keyId: "pi1-key-ack",
        role: "sovereign",
        label: "Sovereign Pi 1",
        apiBaseUrl: `http://127.0.0.1:${port}`,
        hubAckPublicKeyPem: hubPublicPem,
      }),
      { mode: 0o600 },
    );

    // 1. Valid Hub-signed Ed25519 ack passes, sets hubAckVerified: true, and emits real sensor pulses + compression_pct
    await runAgentSendOnce(stateDir);
    assert.equal(receivedReceipts.length, 1);
    assert.equal(receivedReceipts[0].payload.cpm, 48.5);
    assert.equal(receivedReceipts[0].payload.voltage_v, 5.08);
    assert.equal(receivedReceipts[0].payload.dose_rate_mr_hr, 0.014);
    assert.equal(typeof receivedReceipts[0].payload.mem_percent, "number");
    assert.equal(typeof receivedReceipts[0].payload.compression_pct, "number");

    const state = JSON.parse(fs.readFileSync(path.join(stateDir, "chain.json"), "utf8"));
    assert.equal(state.hubAckVerified, true);
    assert.equal(state.pipelineControl?.mode, "passthrough");

    // 2. Tampered/forged Hub ack must be rejected fail-closed (epochSeq stays at 1)
    tamperHubSig = true;
    await assert.rejects(() => runAgentSendOnce(stateDir), /Hub Ed25519 acknowledgement signature verification failed/);
    const afterTamper = JSON.parse(fs.readFileSync(path.join(stateDir, "chain.json"), "utf8"));
    assert.equal(afterTamper.epochSeq, 1);
  } finally {
    if (prevSensorEnv === undefined) delete process.env.PI_FLEET_SENSOR_FILE;
    else process.env.PI_FLEET_SENSOR_FILE = prevSensorEnv;
    await new Promise((resolve) => server.close(() => resolve()));
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

test("Pi 1 syncs signed PCM4 Codebook Full v2, rejects tampered signatures fail-closed, and purges immediately on revocation", async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi1-codebook-sync-test-"));
  const piKeys = crypto.generateKeyPairSync("ed25519");
  const signerKeys = crypto.generateKeyPairSync("ed25519");
  const rogueKeys = crypto.generateKeyPairSync("ed25519");

  const signerPubPem = signerKeys.publicKey.export({ type: "spki", format: "pem" }).toString().trim();
  const signerDer = signerKeys.publicKey.export({ type: "spki", format: "der" });
  const signerFp = crypto.createHash("sha256").update(signerDer).digest("hex");

  const artifactDigest = "e".repeat(64);
  const validSig = crypto.sign(
    null,
    Buffer.from(`nucleus-codebook-v2:${artifactDigest}`, "utf8"),
    signerKeys.privateKey,
  ).toString("base64");
  const rogueSig = crypto.sign(
    null,
    Buffer.from(`nucleus-codebook-v2:${artifactDigest}`, "utf8"),
    rogueKeys.privateKey,
  ).toString("base64");

  let phase = "valid"; // "valid" -> "revoked" -> "tampered"
  const receivedReceipts = [];

  const server = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/api/telemetry/codebook-sync") {
      const bundle = {
        schema: "gp.pcm4.codebook-sync.v1",
        evaluatedAt: new Date().toISOString(),
        active: phase === "revoked" ? null : {
          artifactDigest,
          codebookId: "cb-nuclear-v2",
          algorithm: "nucleus-full-v2",
          state: "active_evaluation",
          signerFingerprint: signerFp,
          signature: phase === "tampered" ? rogueSig : validSig,
          artifact: {
            version: "2",
            codebookId: "cb-nuclear-v2",
            algorithm: "nucleus-full-v2",
            artifactDigest,
            entries: [
              { id: 1, token: "dose_rate_mr_hr" },
              { id: 2, token: "sovereign-pi-1" },
            ],
          },
        },
        revokedDigests: phase === "revoked" ? [artifactDigest] : [],
      };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(bundle));
      return;
    }

    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      const receipt = JSON.parse(raw);
      receivedReceipts.push(receipt);
      const rHash = receiptHash(signingPayload(receipt));
      const wire = receipt.payload.nucleusTelemetry;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        ok: true,
        receipt: {
          accepted: true,
          nodeId: receipt.nodeId,
          epochSeq: receipt.epochSeq,
          ...(wire
            ? {
                nucleusCompression: {
                  status: "verified-lossless",
                  profile: wire.profile,
                  encoderNodeId: receipt.nodeId,
                  originalSha256: wire.originalSha256,
                  restoredSha256: wire.originalSha256,
                  decoderPlatform: "darwin",
                  decoderArch: "arm64",
                },
              }
            : {}),
          verification: {
            status: "verified",
            method: "Ed25519",
            keyId: receipt.keyId,
            receiptHash: rHash,
            verifiedAt: new Date().toISOString(),
          },
        },
        activeCodebookHint: phase === "revoked"
          ? { activeDigest: null, codebookId: null, state: null, revokedDigests: [artifactDigest] }
          : { activeDigest: artifactDigest, codebookId: "cb-nuclear-v2", state: "active_evaluation", revokedDigests: [] },
      }));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    fs.writeFileSync(
      path.join(stateDir, "identity-ed25519.pem"),
      piKeys.privateKey.export({ type: "pkcs8", format: "pem" }),
      { mode: 0o600 },
    );
    fs.writeFileSync(
      path.join(stateDir, "agent.json"),
      JSON.stringify({
        enrolled: true,
        nodeId: "pi1-sovereign-cb",
        keyId: "pi1-key-cb",
        role: "sovereign",
        label: "Sovereign Pi 1",
        apiBaseUrl: `http://127.0.0.1:${port}`,
        codebookSignerPublicKeyPem: signerPubPem,
      }),
      { mode: 0o600 },
    );

    const cachePath = path.join(stateDir, "codebooks", "active-codebook-v2.json");

    // 1. Valid signed Codebook Full v2 syncs and caches on Pi 1
    await runAgentSendOnce(stateDir);
    assert.equal(fs.existsSync(cachePath), true, "Verified codebook must be cached on Pi 1");
    let state = JSON.parse(fs.readFileSync(path.join(stateDir, "chain.json"), "utf8"));
    assert.equal(state.codebookSync?.status, "synced");
    assert.equal(state.codebookSync?.verifiedLocally, true);
    assert.equal(state.codebookSync?.entryCount, 2);

    // 2. Next receipt signs activeCodebookSync inside its Ed25519 payload
    await runAgentSendOnce(stateDir);
    assert.equal(receivedReceipts[1].payload.activeCodebookSync?.artifactDigest, artifactDigest);
    assert.equal(receivedReceipts[1].payload.activeCodebookSync?.verifiedLocally, true);

    // 3. Hub revokes codebook -> Pi 1 immediately deletes cached file and falls back to NC2
    phase = "revoked";
    await runAgentSendOnce(stateDir);
    assert.equal(fs.existsSync(cachePath), false, "Revoked codebook must be purged immediately");
    state = JSON.parse(fs.readFileSync(path.join(stateDir, "chain.json"), "utf8"));
    assert.equal(state.codebookSync?.status, "revoked_fallback_nc2");

    // 4. Next receipt has no activeCodebookSync (clean NC2 fallback) & rogue signature is rejected fail-closed
    phase = "tampered";
    await runAgentSendOnce(stateDir);
    assert.equal(receivedReceipts[3].payload.activeCodebookSync, undefined);
    assert.equal(fs.existsSync(cachePath), false, "Tampered codebook must NEVER be cached");
    state = JSON.parse(fs.readFileSync(path.join(stateDir, "chain.json"), "utf8"));
    assert.equal(state.codebookSync?.status, "rejected_untrusted");
  } finally {
    await new Promise((resolve) => server.close(() => resolve()));
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});
