#!/usr/bin/env node
/**
 * Standalone, zero-dependency Pi1 Cloud Nucleus Telemetry Relay.
 *
 * Runs alongside Pi1's existing Mac Hub pi-fleet-agent without modifying
 * /etc/pi-fleet-agent, its Mac Hub destination, or its local signing keys.
 *
 * Usage:
 *   node pi1-cloud-nucleus-relay.mjs init [--node pi1-cloud-nucleus]
 *   node pi1-cloud-nucleus-relay.mjs send --hub https://gpjacob.com [--loop 30]
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const STATE_DIR = process.env.GP_PI1_CLOUD_STATE_DIR || path.join(os.homedir(), ".gp-pi1-cloud-nucleus");
const KEY_PATH = path.join(STATE_DIR, "ed25519-private.pem");
const PUB_PATH = path.join(STATE_DIR, "ed25519-public.pem");
const META_PATH = path.join(STATE_DIR, "identity.json");
const STATE_PATH = path.join(STATE_DIR, "state.json");

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function canonicalFieldEvent(eventType, body) {
  const base = {
    eventType,
    nodeId: String(body.nodeId || ""),
    credentialId: String(body.credentialId || ""),
    sequence: body.sequence,
    ts: String(body.ts || ""),
  };
  if (eventType === "heartbeat") {
    return JSON.stringify({
      ...base,
      nodeLabel: String(body.nodeLabel || ""),
      mode: String(body.mode || ""),
      uptimeMs: body.uptimeMs,
      sessionsTotal: body.sessionsTotal,
      blocksTotal: body.blocksTotal,
      lastChainHead: body.lastChainHead ?? null,
    });
  }
  return JSON.stringify({
    ...base,
    type: String(body.type || ""),
    sourceReceiptId: String(body.sourceReceiptId || ""),
    sessionId: String(body.sessionId || ""),
    chainHead: String(body.chainHead || ""),
    blockCount: body.blockCount,
    originalBytes: body.originalBytes,
    compressionRatio: body.compressionRatio ?? null,
    chainValid: body.chainValid ?? null,
    failedBlocks: body.failedBlocks ?? null,
    codebookArtifactDigest: body.codebookArtifactDigest ?? null,
    ...(body.runtimeVersion == null ? {} : { runtimeVersion: String(body.runtimeVersion) }),
  });
}

function signEvent(privateKeyPem, eventType, body) {
  const canonical = canonicalFieldEvent(eventType, body);
  return crypto.sign(null, Buffer.from(canonical, "utf8"), privateKeyPem).toString("base64");
}

function initIdentity(args) {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  const nodeId = String(args.node || "pi1-cloud-nucleus");
  const nodeLabel = String(args.label || "Sovereign Pi 1 Cloud Relay");
  const credentialId = String(args.cred || `${nodeId}-ed25519-v1`);

  if (!fs.existsSync(KEY_PATH) || !fs.existsSync(PUB_PATH)) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
    fs.writeFileSync(KEY_PATH, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
    fs.writeFileSync(PUB_PATH, publicKey.export({ type: "spki", format: "pem" }), { mode: 0o644 });
  }
  const publicKeyPem = fs.readFileSync(PUB_PATH, "utf8").trim();
  const identity = {
    nodeId,
    nodeLabel,
    credentialId,
    mode: "encoder",
    platform: `${os.platform()}-${os.arch()}`,
  };
  fs.writeFileSync(META_PATH, JSON.stringify(identity, null, 2));
  if (!fs.existsSync(STATE_PATH)) {
    fs.writeFileSync(STATE_PATH, JSON.stringify({ heartbeatSeq: 0, receiptSeq: 0, blocksTotal: 0, lastChainHead: null }, null, 2));
  }

  console.log("=== Pi1 Cloud Nucleus Telemetry Identity Ready ===");
  console.log("State directory:", STATE_DIR);
  console.log("Node ID:        ", identity.nodeId);
  console.log("Node Label:     ", identity.nodeLabel);
  console.log("Credential ID:  ", identity.credentialId);
  console.log("Platform:       ", identity.platform);
  console.log("\nPaste this Public Key into GP -> Compression Telemetry -> Connect Pi1:\n");
  console.log(publicKeyPem);
}

async function readLocalPi1Status() {
  try {
    const res = await fetch("http://127.0.0.1:8765/api/status", { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      macHubNodeId: data.nodeId ?? null,
      reportedAcceptanceFresh: Boolean(data.reportedAcceptanceFresh),
      queuedReceipts: data.spool?.receipts ?? null,
    };
  } catch {
    return null;
  }
}

async function collectAndCompress(identity, state) {
  const macHubLocal = await readLocalPi1Status();
  const frame = {
    schema: "gp.pi1.cloud-nucleus.v1",
    ts: new Date().toISOString(),
    nodeId: identity.nodeId,
    host: os.hostname(),
    platform: `${os.platform()}-${os.arch()}`,
    uptimeSec: Math.round(os.uptime()),
    loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
    memTotalBytes: os.totalmem(),
    memFreeBytes: os.freemem(),
    cpus: os.cpus().length,
    macHubRelay: macHubLocal,
    samples: Array.from({ length: 16 }, (_, i) => ({
      tick: i,
      bus: "PCM-PI1",
      load1m: Number(os.loadavg()[0].toFixed(2)),
      freePct: Number(((os.freemem() / Math.max(1, os.totalmem())) * 100).toFixed(1)),
      status: "NOMINAL",
    })),
  };

  const rawBuf = Buffer.from(JSON.stringify(frame), "utf8");
  const compressed = zlib.deflateRawSync(rawBuf, { level: 6 });
  const restored = zlib.inflateRawSync(compressed);
  const originalHash = sha256Hex(rawBuf);
  const restoredHash = sha256Hex(restored);
  const chainValid = restored.equals(rawBuf) && originalHash === restoredHash;
  const prev = state.lastChainHead || "0".repeat(64);
  const chainHead = sha256Hex(Buffer.from(`${prev}:${originalHash}:${compressed.length}`, "utf8"));
  const compressionRatio = compressed.length > 0 ? Number((rawBuf.length / compressed.length).toFixed(2)) : 1;

  return {
    originalBytes: rawBuf.length,
    compressedBytes: compressed.length,
    compressionRatio,
    chainValid,
    chainHead,
  };
}

async function sendOnce(hubBase) {
  if (!fs.existsSync(KEY_PATH) || !fs.existsSync(META_PATH)) {
    throw new Error("Identity not initialized. Run: node pi1-cloud-nucleus-relay.mjs init");
  }
  const privateKeyPem = fs.readFileSync(KEY_PATH, "utf8");
  const identity = JSON.parse(fs.readFileSync(META_PATH, "utf8"));
  const state = fs.existsSync(STATE_PATH)
    ? JSON.parse(fs.readFileSync(STATE_PATH, "utf8"))
    : { heartbeatSeq: 0, receiptSeq: 0, blocksTotal: 0, lastChainHead: null };

  const sample = await collectAndCompress(identity, state);
  const ts = new Date().toISOString();
  const nextReceiptSeq = Number(state.receiptSeq || 0) + 1;
  const nextHeartbeatSeq = Number(state.heartbeatSeq || 0) + 1;
  const nextBlocks = Number(state.blocksTotal || 0) + 1;

  const receiptBody = {
    nodeId: identity.nodeId,
    credentialId: identity.credentialId,
    sequence: nextReceiptSeq,
    ts,
    type: "encode",
    sourceReceiptId: `pi1-${Date.now()}-${nextReceiptSeq}`,
    sessionId: `pi1-cloud-${new Date().toISOString().slice(0, 10)}`,
    chainHead: sample.chainHead,
    blockCount: 1,
    originalBytes: sample.originalBytes,
    compressionRatio: sample.compressionRatio,
    chainValid: sample.chainValid,
    failedBlocks: [],
    codebookArtifactDigest: null,
    runtimeVersion: "pi1-cloud-relay-1.0",
  };
  receiptBody.signature = signEvent(privateKeyPem, "receipt", receiptBody);

  const heartbeatBody = {
    nodeId: identity.nodeId,
    credentialId: identity.credentialId,
    sequence: nextHeartbeatSeq,
    ts,
    nodeLabel: identity.nodeLabel,
    mode: identity.mode,
    uptimeMs: Math.round(os.uptime() * 1000),
    sessionsTotal: 1,
    blocksTotal: nextBlocks,
    lastChainHead: sample.chainHead,
  };
  heartbeatBody.signature = signEvent(privateKeyPem, "heartbeat", heartbeatBody);

  const base = hubBase.replace(/\/+$/, "");
  const hbRes = await fetch(`${base}/api/nucleus/field/heartbeat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(heartbeatBody),
  });
  const hbJson = await hbRes.json().catch(() => ({}));
  if (!hbRes.ok) {
    throw new Error(`Heartbeat failed (HTTP ${hbRes.status}): ${hbJson.error || "unknown error"}`);
  }

  const rcRes = await fetch(`${base}/api/nucleus/field/receipt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(receiptBody),
  });
  const rcJson = await rcRes.json().catch(() => ({}));
  if (!rcRes.ok) {
    throw new Error(`Receipt failed (HTTP ${rcRes.status}): ${rcJson.error || "unknown error"}`);
  }

  const nextState = {
    heartbeatSeq: nextHeartbeatSeq,
    receiptSeq: nextReceiptSeq,
    blocksTotal: nextBlocks,
    lastChainHead: sample.chainHead,
  };
  fs.writeFileSync(STATE_PATH, JSON.stringify(nextState, null, 2));

  console.log(
    `[${ts}] Sent Pi1 cloud receipt #${nextReceiptSeq} -> ${base} | ${sample.originalBytes}B -> ${sample.compressedBytes}B (${sample.compressionRatio}x) | chainValid=${sample.chainValid}`,
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || "help";

  if (cmd === "init") {
    initIdentity(args);
    return;
  }
  if (cmd === "send") {
    const hub = String(args.hub || "https://gpjacob.com");
    const loopSec = args.loop ? Number(args.loop) : 0;
    await sendOnce(hub);
    if (loopSec > 0 && Number.isFinite(loopSec)) {
      console.log(`Looping every ${loopSec}s (Ctrl+C to stop)...`);
      setInterval(() => {
        sendOnce(hub).catch((err) => console.error("[pi1-cloud-relay]", err.message));
      }, Math.max(5, loopSec) * 1000);
    }
    return;
  }

  console.log("Usage:");
  console.log("  node pi1-cloud-nucleus-relay.mjs init [--node pi1-cloud-nucleus]");
  console.log("  node pi1-cloud-nucleus-relay.mjs send --hub https://gpjacob.com [--loop 30]");
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
