#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  buildGcqCodebook,
  verifyCodebookArtifactV2,
} from "./sdk/codebookBuilder.js";

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function args() {
  const [command, ...rest] = process.argv.slice(2);
  const values = {};
  for (let i = 0; i < rest.length; i += 2) {
    const key = rest[i];
    if (!key?.startsWith("--") || rest[i + 1] === undefined) fail("Arguments must use --name value");
    values[key.slice(2)] = rest[i + 1];
  }
  return { command, values };
}

function required(values, name) {
  const value = values[name]?.trim();
  if (!value) fail(`--${name} is required`);
  return value;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));
}

function writeOwnerOnly(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, bytes, { mode: 0o600 });
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function publicFingerprint(publicKeyFile) {
  const key = crypto.createPublicKey(fs.readFileSync(publicKeyFile));
  if (key.asymmetricKeyType !== "ed25519") fail("Authority public key must be Ed25519");
  return sha256(key.export({ type: "spki", format: "der" }));
}

function runOpenSsl(arguments_, options = {}) {
  const result = spawnSync("openssl", arguments_, { stdio: "inherit", ...options });
  if (result.error) fail(`OpenSSL failed to start: ${result.error.message}`);
  if (result.status !== 0) fail(`OpenSSL exited with status ${result.status}`);
}

function filesBelow(directory) {
  const root = path.resolve(directory);
  if (!fs.statSync(root).isDirectory()) fail("Corpus path must be a directory");
  const found = [];
  const visit = current => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile()) found.push(full);
      else fail(`Corpus contains a non-regular file: ${full}`);
    }
  };
  visit(root);
  return { root, files: found };
}

function acceptancePreimage(record) {
  if (
    record?.schema !== "pcm4-codebook-acceptance-v1"
    || !/^[a-f0-9]{64}$/i.test(record.artifactDigest ?? "")
    || !/^[a-f0-9]{64}$/i.test(record.workloadManifestDigest ?? "")
    || record.codecContract !== "nucleus-full-lossless-v2"
    || !Array.isArray(record.cases)
    || record.cases.length < 1
    || record.passed !== true
    || !record.cases.every(entry =>
      typeof entry.caseId === "string"
      && /^[a-f0-9]{64}$/i.test(entry.inputDigest ?? "")
      && /^[a-f0-9]{64}$/i.test(entry.decodedDigest ?? "")
      && entry.inputDigest.toLowerCase() === entry.decodedDigest.toLowerCase()
      && entry.exact === true
      && Number.isInteger(entry.inputBytes)
      && Number.isInteger(entry.packedBytes)
    )
  ) fail("Acceptance record is incomplete, failed, or not byte-exact");
  return JSON.stringify({
    schema: record.schema,
    artifactDigest: record.artifactDigest.toLowerCase(),
    workloadId: record.workloadId,
    workloadManifestDigest: record.workloadManifestDigest.toLowerCase(),
    codecContract: record.codecContract,
    cases: record.cases,
    passed: record.passed,
    runAt: record.runAt,
    runBy: record.runBy,
  });
}

function signMessage(privateKey, message, output) {
  const temporary = path.resolve(`${output}.message.tmp`);
  const binarySignature = path.resolve(`${output}.binary.tmp`);
  writeOwnerOnly(temporary, message);
  try {
    runOpenSsl(["pkeyutl", "-sign", "-rawin", "-inkey", path.resolve(privateKey), "-in", temporary, "-out", binarySignature]);
    const signature = fs.readFileSync(binarySignature);
    if (signature.byteLength !== 64) fail("Ed25519 detached signature was not 64 bytes");
    writeOwnerOnly(path.resolve(output), `${signature.toString("base64")}\n`);
  } finally {
    fs.rmSync(temporary, { force: true });
    fs.rmSync(binarySignature, { force: true });
  }
}

function verifyMessage(publicKey, message, signatureFile) {
  const key = crypto.createPublicKey(fs.readFileSync(publicKey));
  const signature = Buffer.from(fs.readFileSync(signatureFile, "utf8").trim(), "base64");
  if (key.asymmetricKeyType !== "ed25519" || signature.byteLength !== 64) fail("Invalid Ed25519 verification material");
  if (!crypto.verify(null, Buffer.from(message), key, signature)) fail("Detached signature verification failed");
}

const { command, values } = args();

if (command === "generate-authority") {
  const role = required(values, "role");
  if (!["codebook", "acceptance"].includes(role)) fail("--role must be codebook or acceptance");
  const out = path.resolve(required(values, "out"));
  fs.mkdirSync(out, { recursive: true, mode: 0o700 });
  const privateKey = path.join(out, `${role}-authority.private.pem`);
  const publicKey = path.join(out, `${role}-authority.public.pem`);
  if (fs.existsSync(privateKey) || fs.existsSync(publicKey)) fail("Authority files already exist");
  console.log("OpenSSL will request a strong passphrase. Keep it offline and do not place it in application secrets.");
  runOpenSsl(["genpkey", "-algorithm", "ED25519", "-aes-256-cbc", "-out", privateKey]);
  fs.chmodSync(privateKey, 0o600);
  runOpenSsl(["pkey", "-in", privateKey, "-pubout", "-out", publicKey]);
  fs.chmodSync(publicKey, 0o644);
  console.log(JSON.stringify({ role, publicKey, fingerprint: publicFingerprint(publicKey) }, null, 2));
} else if (command === "build-codebook") {
  const corpus = filesBelow(required(values, "corpus"));
  const approvalId = required(values, "approval-id");
  if (!/^[A-Za-z0-9._:-]{3,120}$/.test(approvalId)) fail("Approval ID has an invalid format");
  const manifest = corpus.files.map(file => {
    const bytes = fs.readFileSync(file);
    return {
      path: path.relative(corpus.root, file).split(path.sep).join("/"),
      bytes: bytes.byteLength,
      sha256: sha256(bytes),
    };
  });
  if (!manifest.length) fail("Approved corpus is empty");
  const source = Buffer.concat(corpus.files.map(file => fs.readFileSync(file)));
  const sourceManifestDigest = sha256(JSON.stringify(manifest));
  const built = buildGcqCodebook(source, {
    mode: "approved-local-corpus",
    sourceManifestDigest,
    sourceFileCount: manifest.length,
    approvalId,
  });
  const artifact = {
    version: "2",
    codebookId: "nucleus-gcq-field-v2",
    algorithm: "LBG-GCQ-bitwise-majority-deterministic-v2",
    artifactDigest: built.artifactDigest,
    training: built.provenance,
    entries: built.entries,
  };
  verifyCodebookArtifactV2(artifact);
  writeOwnerOnly(path.resolve(required(values, "out")), `${JSON.stringify(artifact, null, 2)}\n`);
  console.log(JSON.stringify({ artifactDigest: artifact.artifactDigest, sourceManifestDigest, files: manifest.length, bytes: source.length }, null, 2));
} else if (command === "sign-codebook") {
  const artifact = verifyCodebookArtifactV2(readJson(required(values, "artifact")));
  const message = `nucleus-codebook-v2:${artifact.artifactDigest}`;
  signMessage(required(values, "private-key"), message, required(values, "out"));
  console.log(JSON.stringify({ artifactDigest: artifact.artifactDigest, signedContract: message }, null, 2));
} else if (command === "verify-codebook-signature") {
  const artifact = verifyCodebookArtifactV2(readJson(required(values, "artifact")));
  verifyMessage(required(values, "public-key"), `nucleus-codebook-v2:${artifact.artifactDigest}`, required(values, "signature"));
  console.log(JSON.stringify({ valid: true, artifactDigest: artifact.artifactDigest, fingerprint: publicFingerprint(required(values, "public-key")) }, null, 2));
} else if (command === "sign-acceptance") {
  const record = readJson(required(values, "record"));
  const preimage = acceptancePreimage(record);
  if (sha256(preimage) !== record.acceptanceDigest?.toLowerCase()) fail("Acceptance digest does not match the canonical record");
  const message = `pcm4-codebook-acceptance-v1:${record.acceptanceDigest.toLowerCase()}`;
  signMessage(required(values, "private-key"), message, required(values, "out"));
  console.log(JSON.stringify({ acceptanceDigest: record.acceptanceDigest, signedContract: message }, null, 2));
} else if (command === "verify-acceptance-signature") {
  const record = readJson(required(values, "record"));
  const preimage = acceptancePreimage(record);
  if (sha256(preimage) !== record.acceptanceDigest?.toLowerCase()) fail("Acceptance digest does not match the canonical record");
  verifyMessage(required(values, "public-key"), `pcm4-codebook-acceptance-v1:${record.acceptanceDigest.toLowerCase()}`, required(values, "signature"));
  console.log(JSON.stringify({ valid: true, acceptanceDigest: record.acceptanceDigest, fingerprint: publicFingerprint(required(values, "public-key")) }, null, 2));
} else {
  fail("Command must be generate-authority, build-codebook, sign-codebook, verify-codebook-signature, sign-acceptance, or verify-acceptance-signature");
}