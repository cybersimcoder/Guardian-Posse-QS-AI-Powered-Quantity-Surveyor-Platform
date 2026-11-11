#!/usr/bin/env node
/**
 * Operator-run, offline challenge signing / signature verification.
 * No enrollment, new key generation, key changes, network, service control or receipts.
 */
import fs from "node:fs";
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { pathToFileURL } from "node:url";
import {
  assertLocalPossessionContext, possessionPreimage, possessionChallengeHash,
  validatePossessionProof, verifyPossessionProof,
} from "./possession-protocol.mjs";

function readBounded(file, limit, protectedKey = false) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.nlink !== 1 || st.size < 1 || st.size > limit) throw Error("unsafe_local_input");
    if (protectedKey && ((st.mode & 0o077) !== 0 ||
      (process.getuid && st.uid !== process.getuid()))) throw Error("private_key_permissions_refused");
    const data = Buffer.alloc(limit + 1);
    let n = 0, got;
    while ((got = fs.readSync(fd, data, n, limit + 1 - n, null)) > 0) {
      n += got;
      if (n > limit) throw Error("local_input_too_large");
    }
    return data.subarray(0, n);
  } finally { fs.closeSync(fd); }
}
export function signLocalPossession({ challenge, privateKeyPem, expectedPin, approvedScopeDigest, approveLocalKeyUse, platform = process.platform, arch = process.arch }) {
  // The callable crypto core supports injected runtime labels for SYNTHETIC tests;
  // the CLI never accepts runtime overrides. These labels do not attest hardware.
  if (platform !== "linux" || arch !== "arm64" || approveLocalKeyUse !== true) throw Error("pi1_local_key_use_not_approved");
  const c = assertLocalPossessionContext(challenge, expectedPin, approvedScopeDigest);
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== "ed25519") throw Error("ed25519_key_required");
  const der = createPublicKey(key).export({ type: "spki", format: "der" });
  if (createHash("sha256").update(der).digest("hex") !== expectedPin) throw Error("local_key_pin_mismatch");
  const proof = {
    challengeId: c.id, expectedChallengeSha256: possessionChallengeHash(c),
    publicKeySpkiDerBase64: der.toString("base64"),
    signatureBase64url: sign(null, possessionPreimage(c), key).toString("base64url"),
  };
  validatePossessionProof(proof);
  return proof;
}
export function main(args) {
  const [mode, ...rest] = args;
  const allowed = new Set(["--challenge", "--key", "--proof", "--expected-spki-sha256", "--approved-scope-sha256", "--approve-local-key-use"]);
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (!allowed.has(flag) || flag in opts) throw Error("invalid_local_arguments");
    if (flag === "--approve-local-key-use") opts[flag] = true;
    else {
      if (!rest[i + 1] || rest[i + 1].startsWith("--")) throw Error("invalid_local_arguments");
      opts[flag] = rest[++i];
    }
  }
  if (!["sign-pi1", "verify-mac"].includes(mode) || !opts["--challenge"] ||
    !opts["--expected-spki-sha256"] || !opts["--approved-scope-sha256"]) throw Error("invalid_local_arguments");
  if (mode === "sign-pi1" && (process.platform !== "linux" || process.arch !== "arm64" ||
    opts["--approve-local-key-use"] !== true || !opts["--key"] || opts["--proof"])) throw Error("pi1_local_key_use_not_approved");
  if (mode === "verify-mac" && (process.platform !== "darwin" || process.arch !== "arm64" ||
    !opts["--proof"] || opts["--key"] || opts["--approve-local-key-use"])) throw Error("mac_local_verifier_required");
  const challenge = JSON.parse(readBounded(opts["--challenge"], 4096).toString("utf8"));
  // Validate independently supplied public pin, exact approved scope and window
  // BEFORE opening any private key. The challenge itself is unsigned metadata.
  assertLocalPossessionContext(challenge, opts["--expected-spki-sha256"], opts["--approved-scope-sha256"]);
  if (mode === "sign-pi1") {
    const pem = readBounded(opts["--key"], 4096, true);
    try {
      const proof = signLocalPossession({
        challenge, privateKeyPem: pem, expectedPin: opts["--expected-spki-sha256"],
        approvedScopeDigest: opts["--approved-scope-sha256"], approveLocalKeyUse: true,
      });
      process.stdout.write(JSON.stringify(proof) + "\n");
    } finally { pem.fill(0); }
  } else {
    const proof = JSON.parse(readBounded(opts["--proof"], 4096).toString("utf8"));
    if (!verifyPossessionProof(challenge, proof)) throw Error("possession_signature_invalid");
    process.stdout.write(JSON.stringify({
      keySignature: "VALID", sourceIdentity: "NOT_INDEPENDENTLY_VERIFIED",
      serverActivationAuthority: "NOT_VERIFIED", underlyingReceiptVerification: "NOT_PERFORMED", admission: "BLOCKED",
    }) + "\n");
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); }
  catch {
    // Never include raw input, filesystem paths, key bytes or crypto errors.
    process.stderr.write("Local possession step refused or failed. Check target, approval, pin, scope, window and protected input files. No activation was performed.\n");
    process.exitCode = 1;
  }
}
