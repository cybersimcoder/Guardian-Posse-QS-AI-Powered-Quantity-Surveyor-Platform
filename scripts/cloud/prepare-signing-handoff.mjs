#!/usr/bin/env node
// Prepare public signing inputs only. Never reads credentials or contacts KMS.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { fileDigest, inside, sha256 } from "./cloud-release.mjs";

const KEY_ID = "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1";
const HELPERS = ["scripts/cloud/kms-sign-manifest.mjs", "scripts/cloud/cloud-release.mjs",
  "scripts/cloud/fresh-cloud-preflight.mjs"];

export async function prepareSigningHandoff({ root, release, registry, output }) {
  root = fs.realpathSync(root);
  release = fs.realpathSync(release);
  registry = fs.realpathSync(registry);
  output = path.resolve(output);
  if (inside(release, registry)) throw new Error("Trust registry must be external to the candidate.");
  const generated = path.join(root, "generated-artifacts");
  if (path.dirname(output) !== generated || fs.realpathSync(generated) !== generated ||
      fs.existsSync(output)) throw new Error("Choose a new direct child of generated-artifacts.");
  const manifestFile = path.join(release, "release-manifest.json");
  if (!fs.lstatSync(manifestFile).isFile() || fs.statSync(manifestFile).size > 2 * 1024 * 1024)
    throw new Error("Unsafe manifest.");
  const bytes = fs.readFileSync(manifestFile);
  const manifest = JSON.parse(bytes);
  if (manifest.schema !== "gp.cloud-release-manifest.v1" ||
      manifest.product !== "guardian-posse-cloud-platform" ||
      manifest.status !== "SIGNING_CANDIDATE_NOT_PRODUCTION_QUALIFIED" ||
      manifest.components?.length !== 11 || !manifest.files?.length)
    throw new Error("Expected the complete eleven-component cloud candidate.");
  const seen = new Set();
  for (const entry of manifest.files) {
    if (!/^[a-zA-Z0-9/_.,-]+$/.test(entry.path) ||
        entry.path.split("/").some(p => !p || p === "." || p === "..") ||
        seen.has(entry.path) || !Number.isSafeInteger(entry.size) || entry.size < 0 ||
        !/^[a-f0-9]{64}$/.test(entry.sha256)) throw new Error("Invalid manifest entry.");
    seen.add(entry.path);
    const full = path.join(release, entry.path);
    if (!inside(release, fs.realpathSync(full)) || !fs.lstatSync(full).isFile() ||
        fs.statSync(full).size !== entry.size || await fileDigest(full) !== entry.sha256)
      throw new Error("Candidate file mismatch.");
  }
  const keys = JSON.parse(fs.readFileSync(registry, "utf8")).keys;
  const matches = keys?.filter(key => key.keyId === KEY_ID);
  if (matches?.length !== 1 || matches[0].status !== "active" ||
      matches[0].revoked || matches[0].revokedAt || matches[0].algorithm !== "ECDSA_P256_SHA256")
    throw new Error("Approved signing key must be pinned once and active.");
  const key = matches[0], publicKey = crypto.createPublicKey(key.publicKeyPem);
  if (publicKey.asymmetricKeyType !== "ec" ||
      publicKey.asymmetricKeyDetails?.namedCurve !== "prime256v1" ||
      sha256(publicKey.export({ type: "spki", format: "der" })) !== key.spkiSha256)
    throw new Error("Approved public key fingerprint mismatch.");
  const manifestSha256 = sha256(bytes);
  const stage = fs.mkdtempSync(path.join(generated, ".signing-handoff-"));
  try {
    fs.writeFileSync(path.join(stage, "release-manifest.json"), bytes, { flag: "wx" });
    const checksums = [`${manifestSha256}  release-manifest.json`];
    for (const helper of HELPERS) {
      const file = path.join(root, helper);
      if (!fs.lstatSync(file).isFile()) throw new Error("Signing helper must be a regular file.");
      const target = path.join(stage, helper);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(file, target);
      checksums.push(`${await fileDigest(target)}  ${helper}`);
    }
    fs.writeFileSync(path.join(stage, "SHA256SUMS"), checksums.join("\n") + "\n");
    fs.writeFileSync(path.join(stage, "sign-candidate.sh"), `#!/usr/bin/env bash
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"
sha256sum --check SHA256SUMS
node scripts/cloud/kms-sign-manifest.mjs \\
  "$ROOT/release-manifest.json" \\
  "${KEY_ID}" \\
  "${manifestSha256}" \\
  "${key.spkiSha256}" \\
  "$ROOT/release-signature.json"
printf '%s\\n' 'Signature verified. Return release-signature.json only; do not send credentials.'
`, { mode: 0o700 });
    fs.writeFileSync(path.join(stage, "README.md"), `# Cloud release signing handoff

This kit contains public signing inputs and reviewed helper sources, not
application payloads, credentials, private keys or a pre-existing signature.
The candidate covers the API and ten web apps. The manifest SHA-256 is:

\`${manifestSha256}\`

Use the operator's existing authenticated Google Cloud Shell for
\`creatorvault-467515\`. No Cloud Identity account or new organization is
required merely to use already-authorized KMS access.

1. Verify the complete ZIP checksum against the separately delivered checksum
   before extracting or running anything. SHA256SUMS alone is not publisher
   authentication.
2. Upload this small ZIP through Cloud Shell Editor → Explorer → Upload Files.
   Check the actual uploaded filename; a browser may append a suffix.
3. Extract into a fresh directory. Run \`bash sign-candidate.sh\` there.
4. The helper rechecks the pinned enabled HSM key version and public fingerprint,
   signs the exact manifest and verifies the returned signature. It does not
   create keys, change IAM, activate the API or export private keys.
5. Download and return only \`release-signature.json\`. Do not send credentials,
   tokens, environment files, passwords or private keys.

If a signature file already exists, the signer refuses to overwrite it. Do not
delete a retained signature to force a retry; preserve it for verification.
If authorization fails, stop and report the error without changing IAM.

A genuine signature establishes publisher authenticity, not complete API
startup, browser login, database readiness or Google Cloud target acceptance.
The existing pilot activation barrier remains unchanged.
`);
    fs.renameSync(stage, output);
    return { status: "CLOUD_SIGNING_HANDOFF_PREPARED", output, manifestSha256,
      components: 11, signed: false, applicationStarted: false, credentialsRead: false };
  } catch (error) {
    fs.rmSync(stage, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 4) throw new Error("Usage: prepare-signing-handoff.mjs CANDIDATE NEW_OUTPUT_DIRECTORY");
    const root = path.resolve(import.meta.dirname, "../..");
    console.log(JSON.stringify(await prepareSigningHandoff({ root, release: path.resolve(process.argv[2]),
      registry: path.join(root, "deploy/google-cloud/publisher-trust.json"),
      output: path.resolve(process.argv[3]) }), null, 2));
  } catch (error) {
    console.error(`SIGNING_HANDOFF_REJECTED: ${error.message}`);
    process.exitCode = 1;
  }
}
