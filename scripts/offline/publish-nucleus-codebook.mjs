#!/usr/bin/env node
// Publishes a signed evaluation artifact to an immutable local distribution directory.
// No private key handling, lifecycle mutation, web deployment or production promotion.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { verifyCodebookArtifactV2 } from "../../lib/nucleus-sdk/dist/codebookBuilder.js";

const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const json = value => `${JSON.stringify(value, null, 2)}\n`;
function boundedFile(file, maxBytes) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) throw Error("Invalid or oversized publication input");
    const bytes = fs.readFileSync(fd);
    if (bytes.length > maxBytes) throw Error("Publication input exceeded limit");
    return bytes;
  } finally { fs.closeSync(fd); }
}

export function publishCodebook({ artifactFile, signatureFile, publicKeyFile, expectedSignerFingerprint, publicationRoot }) {
  if (!/^[a-f0-9]{64}$/.test(expectedSignerFingerprint ?? "")) throw Error("Independently pinned signer SHA-256 fingerprint required");
  const artifact = verifyCodebookArtifactV2(JSON.parse(boundedFile(artifactFile, 262144)));
  if (artifact.provenance.mode !== "approved-local-corpus") throw Error("Synthetic baseline cannot be published as the Hub operational codebook");
  const publicKeyBytes = boundedFile(publicKeyFile, 8192);
  if (!/^-----BEGIN PUBLIC KEY-----\r?\n/.test(publicKeyBytes.toString("utf8")) ||
      publicKeyBytes.toString("utf8").includes("PRIVATE KEY")) throw Error("Public-only SPKI PEM required; private keys are not publication inputs");
  const key = crypto.createPublicKey(publicKeyBytes);
  if (key.asymmetricKeyType !== "ed25519") throw Error("Ed25519 public key required");
  const fingerprint = hash(key.export({ type: "spki", format: "der" }));
  if (fingerprint !== expectedSignerFingerprint) throw Error("Signer does not match the independently pinned fingerprint");
  const signatureText = boundedFile(signatureFile, 1024).toString("utf8").trim();
  const signature = Buffer.from(signatureText, "base64");
  if (signature.length !== 64 || signature.toString("base64") !== signatureText ||
      !crypto.verify(null, Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`), key, signature)) {
    throw Error("Invalid detached codebook signature");
  }
  // Normalize from the strict verifier; never publish arbitrary input fields/raw corpus.
  const payload = json({
    version: artifact.version, codebookId: artifact.codebookId, algorithm: artifact.algorithm,
    artifactDigest: artifact.artifactDigest, training: artifact.provenance, entries: artifact.entries,
  });
  const publicPem = key.export({ type: "spki", format: "pem" });
  const files = {
    "codebook-v2.json": payload,
    "codebook-v2.signature.b64": `${signatureText}\n`,
    "codebook-authority.public.pem": publicPem,
  };
  const manifest = {
    schema: "gp.nucleus-codebook-publication.v1", artifactDigest: artifact.artifactDigest,
    status: "SIGNED_DISTRIBUTION_ONLY_NOT_ACTIVATED",
    signerFingerprint: fingerprint,
    signatureContract: `nucleus-codebook-v2:${artifact.artifactDigest}`,
    publicKeyTrust: "PIN_INDEPENDENTLY_DO_NOT_TRUST_BUNDLED_KEY_ALONE",
    files: Object.entries(files).map(([name, bytes]) => ({ name, bytes: Buffer.byteLength(bytes), sha256: hash(bytes) })),
    releaseManifestSignature: "NOT_PROVIDED_NOT_A_SIGNED_SOFTWARE_RELEASE",
    independentAcceptance: "NOT_ESTABLISHED", productionReady: false,
  };
  const root = fs.realpathSync(publicationRoot);
  if (!fs.statSync(root).isDirectory()) throw Error("Publication root must be an existing directory");
  const destination = path.join(root, artifact.artifactDigest);
  const lock = path.join(root, `.${artifact.artifactDigest}.publication.lock`);
  const fd = fs.openSync(lock, "wx", 0o600);
  let stage;
  try {
    if (fs.existsSync(destination)) throw Error("Immutable publication already exists; no overwrite allowed");
    stage = fs.mkdtempSync(path.join(root, ".codebook-stage-"));
    for (const [name, bytes] of Object.entries(files)) {
      fs.writeFileSync(path.join(stage, name), bytes, { flag: "wx", mode: 0o444 });
    }
    fs.writeFileSync(path.join(stage, "publication-manifest.json"), json(manifest), { flag: "wx", mode: 0o444 });
    fs.chmodSync(stage, 0o755);
    fs.renameSync(stage, destination);
    stage = undefined;
    return manifest;
  } finally {
    if (stage) fs.rmSync(stage, { recursive: true, force: true });
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
}

export function main(argv) {
  if (argv.length === 1 && argv[0] === "--help") {
    console.log("Usage: node scripts/offline/publish-nucleus-codebook.mjs --artifact FILE --signature BASE64_FILE --public-key PEM_FILE --expected-signer-fingerprint SHA256 --publication-root EXISTING_DIRECTORY");
    console.log("Verifies and publishes immutable signed evaluation bytes locally; does not deploy or activate.");
    return;
  }
  const values = {};
  const names = ["--artifact", "--signature", "--public-key", "--expected-signer-fingerprint", "--publication-root"];
  for (let i = 0; i < argv.length; i += 2) {
    if (!names.includes(argv[i]) || argv[i + 1] === undefined || values[argv[i]] !== undefined) throw Error("Invalid or duplicate option");
    values[argv[i]] = argv[i + 1];
  }
  if (names.some(name => !values[name])) throw Error("All five publication options are required");
  console.log(json(publishCodebook({
    artifactFile: values["--artifact"], signatureFile: values["--signature"], publicKeyFile: values["--public-key"],
    expectedSignerFingerprint: values["--expected-signer-fingerprint"], publicationRoot: values["--publication-root"],
  })));
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
