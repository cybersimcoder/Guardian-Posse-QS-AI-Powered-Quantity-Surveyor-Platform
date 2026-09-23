#!/usr/bin/env node
/*
 * Build reproducible PCM4 ceremony media. Production signing is a separate
 * offline ceremony; this builder never reads a private key.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "scripts", "pcm4-ceremony-kit");
const release = path.join(root, "release");
const stage = path.join(release, "pcm4-codebook-ceremony-kit");
const archive = path.join(release, "pcm4-codebook-ceremony-kit.tar.gz");
const args = process.argv.slice(2);
const option = name => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args[i + 1]; };
if (option("release-signing-key") || process.env.PCM4_RELEASE_SIGNING_KEY_PATH) {
  throw new Error("production release keys are offline-only; use sign-release.mjs on the offline authority machine");
}

const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
  .flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
const json = value => `${JSON.stringify(value, null, 2)}\n`;

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(release, { recursive: true });
fs.cpSync(source, stage, { recursive: true });
// Ship the verifier with the media so an auditor does not need this repository.
fs.copyFileSync(path.join(source, "verify-release.mjs"), path.join(stage, "verify-release.mjs"));
const sdk = path.join(root, "lib", "nucleus-sdk", "dist");
if (!fs.existsSync(sdk)) throw new Error(`SDK dist is missing: ${sdk}; build the SDK before creating release media`);
fs.cpSync(sdk, path.join(stage, "sdk"), { recursive: true });
fs.writeFileSync(path.join(stage, "sdk", "package.json"), '{"type":"module"}\n');
fs.chmodSync(path.join(stage, "ceremony.mjs"), 0o755);

const payload = walk(stage).map(file => ({
  path: path.relative(stage, file).split(path.sep).join("/"),
  sha256: hash(fs.readFileSync(file)),
  bytes: fs.statSync(file).size,
  mode: (fs.statSync(file).mode & 0o777).toString(8),
}));
const manifest = {
  schema: "pcm4-ceremony-kit-release-manifest-v1",
  name: "pcm4-codebook-ceremony-kit",
  version: "1",
  createdBy: "scripts/build-pcm4-ceremony-kit.mjs",
  files: payload,
};
fs.writeFileSync(path.join(release, "release-manifest.json"), json(manifest));
fs.writeFileSync(path.join(release, "SHA256SUMS"), payload.map(row => `${row.sha256}  ${row.path}`).join("\n") + "\n");
const sbom = {
  spdxVersion: "SPDX-2.3", SPDXID: "SPDXRef-DOCUMENT", name: manifest.name,
  dataLicense: "CC0-1.0", documentNamespace: "https://guardianposse.com/spdx/pcm4-ceremony-kit-1",
  creationInfo: { created: "2026-01-01T00:00:00Z", creators: ["Tool: build-pcm4-ceremony-kit.mjs"] },
  packages: [{ SPDXID: "SPDXRef-Package", name: manifest.name, versionInfo: "1", downloadLocation: "NOASSERTION", filesAnalyzed: true, licenseConcluded: "NOASSERTION", licenseDeclared: "NOASSERTION", copyrightText: "NOASSERTION" }],
  files: payload.map((row, i) => ({ SPDXID: `SPDXRef-File-${i}`, fileName: row.path, checksums: [{ algorithm: "SHA256", checksumValue: row.sha256 }], licenseConcluded: "NOASSERTION", copyrightText: "NOASSERTION" })),
};
fs.writeFileSync(path.join(release, "sbom.spdx.json"), json(sbom));
const provenance = {
  schema: "pcm4-ceremony-kit-provenance-v1", subject: manifest.name,
  source: "scripts/pcm4-ceremony-kit plus lib/nucleus-sdk/dist",
  reproducibleArchive: true, supportedPlatforms: ["Linux/macOS/Windows with Node.js 20+; OpenSSL 3 required for key operations"],
};
fs.writeFileSync(path.join(release, "provenance.json"), json(provenance));
const companionHashes = {};
for (const companion of ["SHA256SUMS", "sbom.spdx.json", "provenance.json"]) {
  companionHashes[companion] = hash(fs.readFileSync(path.join(release, companion)));
}
manifest.companionSha256 = companionHashes;
fs.writeFileSync(path.join(release, "release-manifest.json"), json(manifest));

const signature = { schema: "pcm4-release-signature-envelope-v1", signatureType: "RELEASE_MANIFEST_SIGNATURE", status: "BLOCKED_UNSIGNED", reason: "Production signing is an offline ceremony; import a detached envelope created by sign-release.mjs." };
fs.writeFileSync(path.join(release, "release-signature.json"), json(signature));

const tar = spawnSync("tar", ["-czf", archive, "--owner=0", "--group=0", "--sort=name", "--mtime=UTC 2026-01-01", "-C", release, path.basename(stage)], { stdio: "inherit" });
if (tar.status !== 0) process.exit(tar.status ?? 1);
const archiveSha256 = hash(fs.readFileSync(archive));
const manifestPath = path.join(release, "release-manifest.json");
const manifestWithArchive = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
manifestWithArchive.archiveSha256 = archiveSha256;
fs.writeFileSync(manifestPath, json(manifestWithArchive));
console.log(JSON.stringify({ archive, manifest: path.join(release, "release-manifest.json"), releaseSignature: signature.status ?? "SIGNED" }, null, 2));
if (signature.status === "BLOCKED_UNSIGNED") {
  console.error("BLOCKED: release media is unsigned. Have an offline release authority sign release-manifest.json; do not create or embed a private key.");
  process.exitCode = 2;
}