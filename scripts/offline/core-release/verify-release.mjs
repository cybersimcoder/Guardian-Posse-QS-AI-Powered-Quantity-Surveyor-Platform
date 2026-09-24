#!/usr/bin/env node
import path from "node:path";
import { publicKeyFingerprint, verifyRelease } from "./core-release.mjs";

function usage() {
  console.error("Usage: verify-release.mjs --release-dir DIR --public-key EXTERNAL_ED25519_PUBLIC_KEY --fingerprint SHA256:<hex>");
  process.exit(2);
}

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const flag = process.argv[i];
  if (!["--release-dir", "--public-key", "--fingerprint"].includes(flag) ||
      !process.argv[i + 1] || process.argv[i + 1].startsWith("--")) usage();
  args[flag] = process.argv[++i];
}
if (Object.keys(args).length !== 3) usage();
try {
  const result = verifyRelease(
    path.resolve(args["--release-dir"]),
    path.resolve(args["--public-key"]),
    args["--fingerprint"],
  );
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.status !== "RELEASE_READY") {
    console.error(`RELEASE BLOCKED: ${result.reason}`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`VERIFICATION_FAILED: ${error.message}`);
  process.exit(1);
}