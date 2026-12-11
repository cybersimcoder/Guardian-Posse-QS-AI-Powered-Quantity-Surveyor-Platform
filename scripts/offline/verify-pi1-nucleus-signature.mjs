#!/usr/bin/env node
// Read-only detached Ed25519 signature and exact-byte verifier for a Pi 1 Nucleus candidate.
// Requires an independently pinned public key and expected key ID. Never authorizes installation.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { verify } from "./verify-pi1-nucleus-candidate.mjs";

const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const check = (ok, reason) => { if (!ok) throw Error(reason); };

function readRegular(filePath, maxBytes, reason) {
  check(typeof filePath === "string" && filePath.length > 0, reason);
  const resolved = path.resolve(filePath);
  check(!fs.lstatSync(resolved).isSymbolicLink(), "SYMLINK_REFUSED");
  const fd = fs.openSync(resolved, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const st = fs.fstatSync(fd);
    check(st.isFile() && st.size > 0 && st.size <= maxBytes, reason);
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

export function verifySignedCandidate({
  candidateDir,
  expectedManifestSha256,
  signatureFile,
  publicKeyFile,
  expectedKeyId,
}) {
  check(/^[a-f0-9]{64}$/.test(expectedKeyId ?? ""), "EXPECTED_KEY_ID_REQUIRED");
  const verified = verify(candidateDir, expectedManifestSha256);

  const pubText = readRegular(publicKeyFile, 16384, "UNSAFE_PUBLIC_KEY_FILE").toString("utf8");
  check(!pubText.includes("PRIVATE KEY"), "PRIVATE_KEY_REFUSED_AS_PUBLIC_PIN");
  const publicKey = crypto.createPublicKey(pubText);
  check(publicKey.asymmetricKeyType === "ed25519", "ED25519_REQUIRED");

  const actualKeyId = sha256(publicKey.export({ type: "spki", format: "der" }));
  check(actualKeyId === expectedKeyId, "PUBLISHER_KEY_ID_MISMATCH");

  const signature = readRegular(signatureFile, 128, "UNSAFE_SIGNATURE_FILE");
  check(signature.length === 64, "INVALID_SIGNATURE_LENGTH");

  const manifestBytes = readRegular(path.join(path.resolve(candidateDir), "candidate.json"), 4 * 1024 * 1024, "UNSAFE_MANIFEST");
  check(sha256(manifestBytes) === expectedManifestSha256, "MANIFEST_HASH_MISMATCH");
  check(crypto.verify(null, manifestBytes, publicKey, signature), "INVALID_PUBLISHER_SIGNATURE");

  return {
    status: "PUBLISHER_SIGNATURE_AND_BYTES_VERIFIED_NOT_PHYSICAL_ACCEPTANCE",
    files: verified.files,
    manifestSha256: expectedManifestSha256,
    nc2RuntimeSha256: verified.nc2RuntimeSha256,
    publisherKeyId: actualKeyId,
    signatureVerified: true,
    installationAuthorized: false,
    physicalAcceptance: false,
  };
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    check(i + 1 < argv.length && argv[i].startsWith("--"), "INVALID_ARGUMENTS");
    args[argv[i].slice(2)] = argv[i + 1];
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    check(args.candidate && args["manifest-sha256"] && args.signature && args["public-key"] && args["expected-key-id"],
      "Usage: verify-pi1-nucleus-signature.mjs --candidate DIR --manifest-sha256 SHA256 --signature FILE --public-key PEM --expected-key-id SHA256");
    const result = verifySignedCandidate({
      candidateDir: args.candidate,
      expectedManifestSha256: args["manifest-sha256"],
      signatureFile: args.signature,
      publicKeyFile: args["public-key"],
      expectedKeyId: args["expected-key-id"],
    });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(`SIGNATURE_VERIFICATION_FAILED: ${error.message}`);
    process.exitCode = 1;
  }
}
