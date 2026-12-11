#!/usr/bin/env node
// Detached Ed25519 signer for an already-verified Pi 1 Nucleus repair candidate.
// Requires an externally held Ed25519 private key via PI1_NUCLEUS_SIGNING_PRIVATE_KEY_FILE.
// Never generates keys, never modifies the candidate directory, and never authorizes installation.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { verify } from "./verify-pi1-nucleus-candidate.mjs";

const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const check = (ok, reason) => { if (!ok) throw Error(reason); };

function readPrivateKey(keyPath) {
  check(typeof keyPath === "string" && keyPath.length > 0, "SIGNING_KEY_ENV_REQUIRED");
  const resolved = path.resolve(keyPath);
  check(!fs.lstatSync(resolved).isSymbolicLink(), "SYMLINK_REFUSED");
  const fd = fs.openSync(resolved, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const st = fs.fstatSync(fd);
    check(st.isFile() && st.size > 0 && st.size <= 16384, "UNSAFE_PRIVATE_KEY_FILE");
    check((st.mode & 0o077) === 0, "INSECURE_PRIVATE_KEY_PERMISSIONS");
    const pem = fs.readFileSync(fd, "utf8");
    const key = crypto.createPrivateKey(pem);
    check(key.asymmetricKeyType === "ed25519", "ED25519_REQUIRED");
    return key;
  } finally {
    fs.closeSync(fd);
  }
}

function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function signCandidate({ candidateDir, expectedManifestSha256, signatureOutDir, privateKeyFile }) {
  const verified = verify(candidateDir, expectedManifestSha256);
  const candidateRoot = fs.realpathSync(path.resolve(candidateDir));
  const outRoot = path.resolve(signatureOutDir);
  check(!inside(candidateRoot, outRoot), "SIGNATURE_OUTPUT_MUST_BE_OUTSIDE_CANDIDATE");
  check(!fs.existsSync(outRoot), "SIGNATURE_OUTPUT_EXISTS");

  const privateKey = readPrivateKey(privateKeyFile);
  const publicKey = crypto.createPublicKey(privateKey);
  const publicDer = publicKey.export({ type: "spki", format: "der" });
  const publisherKeyId = sha256(publicDer);

  const manifestBytes = fs.readFileSync(path.join(candidateRoot, "candidate.json"));
  check(sha256(manifestBytes) === expectedManifestSha256, "MANIFEST_HASH_MISMATCH");

  const signature = crypto.sign(null, manifestBytes, privateKey);
  check(signature.length === 64, "INVALID_SIGNATURE_LENGTH");
  check(crypto.verify(null, manifestBytes, publicKey, signature), "SELF_VERIFY_FAILED");

  const record = {
    schema: "gp.pi1-nucleus.detached-signature.v1",
    algorithm: "Ed25519",
    signatureFormat: "raw-64-byte-ed25519",
    manifestSha256: expectedManifestSha256,
    nc2RuntimeSha256: verified.nc2RuntimeSha256,
    publisherKeyId,
    signatureSha256: sha256(signature),
    files: verified.files,
    installationAuthorized: false,
    physicalAcceptance: false,
  };

  fs.mkdirSync(outRoot, { recursive: false, mode: 0o700 });
  fs.writeFileSync(path.join(outRoot, "candidate.json.sig"), signature, { flag: "wx", mode: 0o644 });
  fs.writeFileSync(path.join(outRoot, "candidate.json.key-id"), publisherKeyId + "\n", { flag: "wx", mode: 0o644 });
  fs.writeFileSync(path.join(outRoot, "signature-record.json"), JSON.stringify(record, null, 2) + "\n", { flag: "wx", mode: 0o644 });

  return {
    status: "SIGNED_CANDIDATE_NOT_INSTALLATION_OR_PHYSICAL_ACCEPTANCE",
    signatureOutDir: outRoot,
    manifestSha256: expectedManifestSha256,
    nc2RuntimeSha256: verified.nc2RuntimeSha256,
    publisherKeyId,
    signatureSha256: record.signatureSha256,
    files: verified.files,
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
    check(args.candidate && args["manifest-sha256"] && args["signature-out"],
      "Usage: PI1_NUCLEUS_SIGNING_PRIVATE_KEY_FILE=/path/to/key.pem sign-pi1-nucleus-candidate.mjs --candidate DIR --manifest-sha256 SHA256 --signature-out NEW_DIR");
    const result = signCandidate({
      candidateDir: args.candidate,
      expectedManifestSha256: args["manifest-sha256"],
      signatureOutDir: args["signature-out"],
      privateKeyFile: process.env.PI1_NUCLEUS_SIGNING_PRIVATE_KEY_FILE,
    });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(`CANDIDATE_SIGNING_FAILED: ${error.message}`);
    process.exitCode = 1;
  }
}
