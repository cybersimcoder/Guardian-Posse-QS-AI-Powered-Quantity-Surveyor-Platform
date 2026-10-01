#!/usr/bin/env node
/**
 * SpiderClaw Key Provisioning
 * Generates a P-256 ECDSA signing key pair and writes a SCGN genesis bundle.
 *
 * Usage:
 *   node provision-keys.mjs [--keys-dir /etc/spiderclaw/keys]
 *
 * Outputs (in KEYS_DIR):
 *   spiderclaw.key.pem   — PKCS8 private key (chmod 600, root only)
 *   spiderclaw.pub.pem   — SPKI public key   (chmod 644)
 *   genesis.json         — SCGN-CR genesis bundle (human-readable)
 *   .env.keys            — env vars to append to the service .env
 */
import { webcrypto } from "node:crypto";
import fs   from "node:fs";
import path from "node:path";
import os   from "node:os";

const { subtle } = webcrypto;

const args = process.argv.slice(2);
const keysDir = args[args.indexOf("--keys-dir") + 1] ?? "/etc/spiderclaw/keys";

// An interrupted install or a rerun must never replace one half of a node
// identity (or the governance key). Recovery requires an operator review.
const outputNames = [
  "spiderclaw.key.pem", "spiderclaw.pub.pem", "genesis.json",
  "governance.key.hex", ".env.keys",
];
function pathIsOccupied(candidate) {
  try {
    fs.lstatSync(candidate);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}
if (pathIsOccupied(keysDir) && fs.lstatSync(keysDir).isSymbolicLink()) {
  throw new Error("Refusing a symlinked SpiderClaw key directory");
}
if (outputNames.some((name) => pathIsOccupied(path.join(keysDir, name)))) {
  throw new Error("SpiderClaw identity material already exists; refusing automatic key rotation");
}
fs.mkdirSync(keysDir, { recursive: true });
fs.chmodSync(keysDir, 0o700);

console.log(`[provision-keys] generating P-256 ECDSA key pair in ${keysDir} …`);

const keyPair = await subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"]
);

function toPem(label, ab) {
  const b64 = Buffer.from(ab).toString("base64");
  const lines = b64.match(/.{1,64}/g).join("\n");
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----\n`;
}

const privAb  = await subtle.exportKey("pkcs8",  keyPair.privateKey);
const pubAb   = await subtle.exportKey("spki",   keyPair.publicKey);
const privPem = toPem("PRIVATE KEY", privAb);
const pubPem  = toPem("PUBLIC KEY",  pubAb);

const privPath = path.join(keysDir, "spiderclaw.key.pem");
const pubPath  = path.join(keysDir, "spiderclaw.pub.pem");

fs.writeFileSync(privPath, privPem, { mode: 0o600 });
fs.writeFileSync(pubPath,  pubPem,  { mode: 0o644 });
console.log(`[provision-keys] private key → ${privPath} (600)`);
console.log(`[provision-keys] public key  → ${pubPath}  (644)`);

// Compute a SHA-256 fingerprint of the public key for the genesis bundle
const pubHash = Buffer.from(
  await subtle.digest("SHA-256", pubAb)
).toString("hex");

const genesis = {
  schemaVersion:  "SCGN-1.0",
  invention:      "GP-#563 / PCM-CCCCL",
  node:           os.hostname(),
  arch:           process.arch,
  platform:       process.platform,
  totalMemMb:     Math.round(os.totalmem() / 1024 / 1024),
  provisionedAt:  new Date().toISOString(),
  keyAlgorithm:   "ECDSA-P256",
  pubkeyFingerprint: pubHash,
  keysDir,
};

const genesisPath = path.join(keysDir, "genesis.json");
fs.writeFileSync(genesisPath, JSON.stringify(genesis, null, 2), { mode: 0o644 });
console.log(`[provision-keys] genesis bundle → ${genesisPath}`);

// ── Governance HMAC key (32 random bytes) ──────────────────────────────────
// Used by:
//   • nucleusLz77.ts / nucleusC2Session.ts  (TypeScript governance receipts)
//   • native/gp-rtos-harness/src/gp_crta.c (C governance receipts on device)
//   • audit-integrity.ts                   (HMAC audit chain)
//
// Written to .env.keys as GP_CRTA_HMAC_KEY_HEX (64 hex chars = 32 bytes).
// Also written as governance.key.hex for the C harness to read via env.
// NEVER logged to stdout — treat as a secret.

const govKeyBytes = webcrypto.getRandomValues(new Uint8Array(32));
const govKeyHex   = Buffer.from(govKeyBytes).toString("hex");

const govKeyPath  = path.join(keysDir, "governance.key.hex");
fs.writeFileSync(govKeyPath, govKeyHex + "\n", { mode: 0o600 });
console.log(`[provision-keys] governance key → ${govKeyPath} (600, 32 bytes)`);

const envKeys = [
  `SPIDERCLAW_KEYS_DIR=${keysDir}`,
  `SPIDERCLAW_SIGNING_KEY_PATH=${privPath}`,
  `SPIDERCLAW_PUBLIC_KEY_PATH=${pubPath}`,
  `SPIDERCLAW_GENESIS_PATH=${genesisPath}`,
  `GP_CRTA_HMAC_KEY_HEX=${govKeyHex}`,
  `AUDIT_HMAC_KEY=${govKeyHex}`,
].join("\n");

const envPath = path.join(keysDir, ".env.keys");
fs.writeFileSync(envPath, envKeys + "\n", { mode: 0o600 });
console.log(`[provision-keys] env fragment  → ${envPath}`);
console.log("[provision-keys] ✓ SCGN genesis + governance key provisioned — SpiderClaw is anchored.");
