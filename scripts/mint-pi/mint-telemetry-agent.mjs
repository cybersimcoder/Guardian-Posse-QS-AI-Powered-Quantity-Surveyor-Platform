#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const stateDir = process.env.MINT_TELEMETRY_STATE_DIR || "/var/lib/gp-mint-telemetry";
const intervalInput = process.env.MINT_TELEMETRY_INTERVAL_MS || "30000";
if (!/^[0-9]+$/.test(intervalInput)) {
  throw new Error("MINT_TELEMETRY_INTERVAL_MS must be an integer number of milliseconds.");
}
const intervalMs = Number(intervalInput);
if (!Number.isSafeInteger(intervalMs) || intervalMs < 5_000 || intervalMs > 86_400_000) {
  throw new Error("MINT_TELEMETRY_INTERVAL_MS must be between 5000 and 86400000.");
}
const statusPath = path.join(stateDir, "status.json");
const chainPath = path.join(stateDir, "receipts.ndjson");

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function previousHash() {
  if (!fs.existsSync(chainPath)) return "GENESIS";
  const lines = fs.readFileSync(chainPath, "utf8").trim().split("\n").filter(Boolean);
  if (!lines.length) return "GENESIS";
  let last;
  try {
    last = JSON.parse(lines.at(-1));
  } catch {
    throw new Error("Receipt chain is malformed; refusing to reset its hash chain.");
  }
  if (!/^[a-f0-9]{64}$/.test(last.receiptHash || "")) {
    throw new Error("Receipt chain has an invalid receiptHash; refusing to continue.");
  }
  return last.receiptHash;
}

function collectInterfaces() {
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, records]) => {
      const usable = (records || []).filter(record => !record.internal);
      if (!usable.length) return [];
      return [{
        name,
        families: [...new Set(usable.map(record => record.family))].sort(),
        macHashes: [...new Set(usable
          .map(record => record.mac)
          .filter(mac => mac && mac !== "00:00:00:00:00:00")
          .map(mac => sha256(mac.toLowerCase())))].sort(),
      }];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function sample() {
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const observedAt = new Date().toISOString();
  const interfaces = collectInterfaces();
  const preimage = {
    schema: "gp.mint-pi.local-interface-telemetry.v1",
    observedAt,
    hostnameHash: sha256(os.hostname()),
    previousReceiptHash: previousHash(),
    interfaces,
    limitations: [
      "Local interface inventory only.",
      "No packet capture, address collection, network discovery, device configuration, or outbound transmission.",
      "A local hash chain is integrity evidence, not a signature, enrollment proof, or compliance certification.",
    ],
  };
  const receipt = { ...preimage, receiptHash: sha256(JSON.stringify(preimage)) };
  fs.appendFileSync(chainPath, `${JSON.stringify(receipt)}\n`, { mode: 0o600 });
  const temp = `${statusPath}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify({
    schema: "gp.mint-pi.local-interface-telemetry-status.v1",
    ready: true,
    observedAt,
    interfaceCount: interfaces.length,
    receiptHash: receipt.receiptHash,
    outboundEnabled: false,
    networkDeviceChanges: false,
  }, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temp, statusPath);
}

sample();
setInterval(sample, intervalMs).unref();
process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));
setInterval(() => {}, 2 ** 30);