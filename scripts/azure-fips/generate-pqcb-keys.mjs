#!/usr/bin/env node
/**
 * Guardian Posse — Persistent ML-DSA-65 (FIPS 204) PQCB Keypair Generator
 *
 * Generates a matched ML-DSA-65 signing keypair for production PQCB v2 receipts,
 * self-verifies a probe signature before writing, and writes a chmod 0600 env
 * snippet (or prints public-key metadata only — never prints the secret key to
 * stdout unless --print-env is explicitly passed).
 *
 * Usage:
 *   node scripts/azure-fips/generate-pqcb-keys.mjs --out /etc/guardian-posse/pqcb-keys.env
 *   node scripts/azure-fips/generate-pqcb-keys.mjs --check-only
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);

export function loadMlDsa65() {
  // Resolve @noble/post-quantum from workspace api-server or root node_modules
  const candidates = [
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../artifacts/api-server/node_modules/@noble/post-quantum/ml-dsa.js"),
    "@noble/post-quantum/ml-dsa.js",
  ];
  for (const id of candidates) {
    try {
      const mod = require(id);
      if (mod?.ml_dsa65) return mod.ml_dsa65;
    } catch { /* try next */ }
  }
  throw new Error("Could not resolve @noble/post-quantum/ml-dsa.js. Run from the repository root after pnpm install.");
}

export function generateVerifiedPqcbKeyPair() {
  const ml_dsa65 = loadMlDsa65();
  const { publicKey, secretKey } = ml_dsa65.keygen();
  if (publicKey.length !== 1952 || secretKey.length !== 4032) {
    throw new Error(`Unexpected ML-DSA-65 key lengths: pub=${publicKey.length}, sec=${secretKey.length}`);
  }
  const probe = Buffer.from("guardian-posse-pqcb-key-pair-check", "utf8");
  const sig = ml_dsa65.sign(probe, secretKey);
  if (!ml_dsa65.verify(sig, probe, publicKey)) {
    throw new Error("Generated ML-DSA-65 keypair failed self-verification.");
  }
  const publicKeyHex = Buffer.from(publicKey).toString("hex");
  const secretKeyHex = Buffer.from(secretKey).toString("hex");
  const publicKeySha256 = crypto.createHash("sha256").update(publicKeyHex).digest("hex");
  return { publicKeyHex, secretKeyHex, publicKeySha256 };
}

function main() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out");
  const outPath = outIdx >= 0 ? args[outIdx + 1] : null;
  const checkOnly = args.includes("--check-only");

  const kp = generateVerifiedPqcbKeyPair();
  if (checkOnly) {
    console.log(JSON.stringify({
      ok: true,
      algorithm: "ML-DSA-65",
      publicKeyBytes: kp.publicKeyHex.length / 2,
      secretKeyBytes: kp.secretKeyHex.length / 2,
      publicKeySha256: kp.publicKeySha256,
    }, null, 2));
    return;
  }

  if (!outPath) {
    console.error("Refusing to print secret key to stdout. Pass --out <path> (chmod 0600) or --check-only.");
    process.exit(2);
  }

  const content = [
    "# Guardian Posse persistent ML-DSA-65 (FIPS 204) PQCB signing keypair",
    `# Public key SHA-256 fingerprint: ${kp.publicKeySha256}`,
    "PQCB_REQUIRE_PERSISTENT_KEY=1",
    `PQCB_PUBLIC_KEY=${kp.publicKeyHex}`,
    `PQCB_SECRET_KEY=${kp.secretKeyHex}`,
    "",
  ].join("\n");

  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, content, { mode: 0o600, flag: "wx" });
  console.log(JSON.stringify({
    ok: true,
    writtenTo: path.resolve(outPath),
    mode: "0600",
    algorithm: "ML-DSA-65",
    publicKeySha256: kp.publicKeySha256,
  }, null, 2));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main();
}
