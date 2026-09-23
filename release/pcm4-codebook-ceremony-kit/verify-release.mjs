#!/usr/bin/env node
/* Offline verifier for PCM4 release media. This verifies the RELEASE signature,
 * not codebook or acceptance artifact signatures. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const [releaseArg, registryArg, expectedKeyId, archiveArg] = process.argv.slice(2);
if (!releaseArg || !registryArg || !expectedKeyId) throw new Error("usage: verify-release.mjs RELEASE-DIRECTORY TRUST-REGISTRY EXPECTED-KEY-ID [ARCHIVE]");
const release = path.resolve(releaseArg);
const registryPath = path.resolve(registryArg);
const manifestBytes = fs.readFileSync(path.join(release, "release-manifest.json"));
const manifest = JSON.parse(manifestBytes);
if (manifest.schema !== "pcm4-ceremony-kit-release-manifest-v1" || !Array.isArray(manifest.files) || manifest.files.length === 0) throw new Error("invalid PCM4 release manifest");
if (!manifest.companionSha256 || typeof manifest.companionSha256 !== "object") throw new Error("manifest has no signed companion metadata hashes");
for (const companion of ["SHA256SUMS", "sbom.spdx.json", "provenance.json"]) {
  if (!/^[a-f0-9]{64}$/.test(manifest.companionSha256[companion])) throw new Error(`invalid signed hash for ${companion}`);
  const bytes = fs.readFileSync(path.join(release, companion));
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== manifest.companionSha256[companion]) throw new Error(`companion checksum mismatch: ${companion}`);
}
const paths = new Set();
for (const entry of manifest.files) {
  if (typeof entry.path !== "string" || !/^[a-zA-Z0-9._/-]+$/.test(entry.path) || entry.path.startsWith("/") || entry.path.split("/").some(part => !part || part === "." || part === "..") || paths.has(entry.path) || !/^[a-f0-9]{64}$/.test(entry.sha256) || !Number.isInteger(entry.bytes) || entry.bytes < 0) throw new Error("invalid, traversing, or duplicate manifest entry");
  paths.add(entry.path);
  const file = path.join(release, "pcm4-codebook-ceremony-kit", ...entry.path.split("/"));
  if (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink()) throw new Error(`payload is not a regular file: ${entry.path}`);
  const actual = fs.readFileSync(file);
  if (actual.length !== entry.bytes || crypto.createHash("sha256").update(actual).digest("hex") !== entry.sha256) throw new Error(`payload checksum mismatch: ${entry.path}`);
}
const payloadRoot = path.join(release, "pcm4-codebook-ceremony-kit");
let cursor = release;
for (const segment of ["pcm4-codebook-ceremony-kit"]) {
  cursor = path.join(cursor, segment);
  const stat = fs.lstatSync(cursor);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("payload has a symlinked ancestor");
}
const actualPaths = new Set();
const walk = (dir, prefix = "") => {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) walk(path.join(dir, item.name), rel);
    else {
      if (!item.isFile() || item.isSymbolicLink()) throw new Error(`payload contains non-regular file: ${rel}`);
      actualPaths.add(rel);
    }
  }
};
walk(payloadRoot);
for (const extra of actualPaths) if (!paths.has(extra)) throw new Error(`extra payload file not listed in manifest: ${extra}`);
if (actualPaths.size !== paths.size) throw new Error("manifest payload set does not match extracted payload");
const envelope = JSON.parse(fs.readFileSync(path.join(release, "release-signature.json"), "utf8"));
if (envelope.schema !== "pcm4-release-signature-envelope-v1" || envelope.signatureType !== "RELEASE_MANIFEST_SIGNATURE") throw new Error("signature is not a release-manifest signature");
if (envelope.status === "BLOCKED_UNSIGNED") throw new Error("BLOCKED_UNSIGNED: release has no production release signature");
if (envelope.algorithm !== "Ed25519" || envelope.keyId !== expectedKeyId || typeof envelope.signature !== "string") throw new Error("invalid release signature envelope");
const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
const registryKeys = Array.isArray(registry) ? registry : registry.keys;
const entry = (registryKeys ?? []).find(item => item.keyId === expectedKeyId);
if (!entry) throw new Error("expected release trust key is not pinned");
const publicPem = entry.publicKeyPem ?? (entry.publicKeyPath && path.isAbsolute(entry.publicKeyPath) ? fs.readFileSync(entry.publicKeyPath, "utf8") : undefined);
if (!publicPem) throw new Error("trust entry requires PEM or absolute publicKeyPath");
const key = crypto.createPublicKey(publicPem);
if (key.asymmetricKeyType !== "ed25519") throw new Error("release trust key must be Ed25519");
if (entry.spkiSha256 && crypto.createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex") !== entry.spkiSha256) throw new Error("pinned SPKI fingerprint mismatch");
if (!/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.signature) || Buffer.from(envelope.signature, "base64").toString("base64") !== envelope.signature) throw new Error("invalid base64 release signature");
const signature = Buffer.from(envelope.signature, "base64");
if (signature.length !== 64 || !crypto.verify(null, manifestBytes, key, signature)) throw new Error("release manifest signature verification failed");
if (archiveArg) {
  const archive = path.resolve(archiveArg);
  const provenance = JSON.parse(fs.readFileSync(path.join(release, "provenance.json"), "utf8"));
  if (!/^[a-f0-9]{64}$/.test(manifest.archiveSha256)) throw new Error("manifest has no signed archive hash");
  const archiveBytes = fs.readFileSync(archive);
  if (crypto.createHash("sha256").update(archiveBytes).digest("hex") !== manifest.archiveSha256) throw new Error("archive checksum mismatch");
  const listed = spawnSync("tar", ["-tzf", archive], { encoding: "utf8" });
  if (listed.status !== 0) throw new Error("archive cannot be listed");
  const members = listed.stdout.trim().split("\n").filter(Boolean);
  const verbose = spawnSync("tar", ["-tvzf", archive], { encoding: "utf8" });
  if (verbose.status !== 0 || verbose.stdout.split("\n").filter(Boolean).some(line => !["d", "-"].includes(line[0]))) throw new Error("archive contains an unexpected entry type");
  const rootName = path.basename(payloadRoot);
  const expected = new Set([`${rootName}/`]);
  for (const item of paths) {
    const parts = item.split("/");
    for (let i = 1; i < parts.length; i++) expected.add(`${rootName}/${parts.slice(0, i).join("/")}/`);
    expected.add(`${rootName}/${item}`);
  }
  if (members.length !== expected.size || members.some(item => !expected.has(item))) throw new Error("archive member set does not match manifest");
  console.log("PCM4 release signature, exact payload manifest, and bounded archive hash/member set verified");
} else {
  console.log("PCM4 release signature and exact extracted payload manifest verified (archive NOT verified)");
}