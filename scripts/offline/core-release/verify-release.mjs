#!/usr/bin/env node
import path from "node:path";
import { publicKeyFingerprint, verifyRelease } from "./core-release.mjs";

function usage() {
  console.error("Usage: verify-release.mjs --release-dir DIR --public-key EXTERNAL_ED25519_PUBLIC_KEY --fingerprint SHA256:<hex> [--apple-policy EXTERNAL_JSON --expected-apple-policy SHA256_HEX] (Apple policy required on macOS)");
  process.exit(2);
}

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const flag = process.argv[i];
  if (!["--release-dir", "--public-key", "--fingerprint", "--apple-policy", "--expected-apple-policy"].includes(flag) ||
      Object.hasOwn(args, flag) ||
      !process.argv[i + 1] || process.argv[i + 1].startsWith("--")) usage();
  args[flag] = process.argv[++i];
}
if (!["--release-dir", "--public-key", "--fingerprint"].every(key => args[key]) ||
    Boolean(args["--apple-policy"]) !== Boolean(args["--expected-apple-policy"])) usage();
try {
  const result = verifyRelease(
    path.resolve(args["--release-dir"]),
    path.resolve(args["--public-key"]),
    args["--fingerprint"],
    { applePolicy: args["--apple-policy"] ? {
      path: args["--apple-policy"], sha256: args["--expected-apple-policy"],
    } : undefined },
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