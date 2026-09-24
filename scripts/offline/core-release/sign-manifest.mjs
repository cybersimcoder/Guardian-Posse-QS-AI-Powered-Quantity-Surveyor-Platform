#!/usr/bin/env node
import path from "node:path";
import { signRelease } from "./core-release.mjs";

function usage() {
  console.error(
    "Usage: sign-manifest.mjs --release-dir DIR --mac-hub FILE --pi-kit FILE --private-key EXTERNAL_ED25519_PRIVATE_KEY",
  );
  process.exit(2);
}

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const flag = process.argv[i];
  if (!["--release-dir", "--mac-hub", "--pi-kit", "--private-key"].includes(flag) ||
      !process.argv[i + 1] || process.argv[i + 1].startsWith("--")) usage();
  args[flag] = process.argv[++i];
}
if (Object.keys(args).length !== 4) usage();
try {
  const dir = path.resolve(args["--release-dir"]);
  const manifest = signRelease(
    dir,
    path.resolve(args["--mac-hub"]),
    path.resolve(args["--pi-kit"]),
    path.resolve(args["--private-key"]),
  );
  console.log(`Signed manifest for ${manifest.payloads.length} fixed-role payloads in ${dir}`);
  console.log("Keep the Ed25519 public key and its SHA-256 fingerprint in the independent trust registry.");
} catch (error) {
  console.error(`ERROR: ${error.message}`);
  process.exit(1);
}