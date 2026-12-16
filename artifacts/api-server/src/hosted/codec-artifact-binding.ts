import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import type { NucleusProbeProfile } from "../lib/nucleus-probe-core.js";

declare const __GP_CODEC_SOURCE_SHA256__: string;
declare const __GP_CODEC_BUILD_SETTINGS_DIGEST__: string;
const known = new WeakSet<object>();
const sha = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
export const CODEC_BINDING_SCHEMA = "gp.hosted-codec-artifact-binding.v2";
export interface VerifiedCodecBinding {
  readonly schema: typeof CODEC_BINDING_SCHEMA;
  readonly manifestDigest: string;
  readonly bundleSha256: string;
  readonly codecSourceSha256: string;
  readonly fingerprint: string;
}
export function canonicalBinding(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalBinding).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(key =>
    `${JSON.stringify(key)}:${canonicalBinding((value as any)[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
export function assertVerifiedCodecBinding(value: unknown): asserts value is VerifiedCodecBinding {
  if (!value || typeof value !== "object" || !known.has(value)) throw Error("HOSTED_CODEC_BINDING_UNVERIFIED");
}
function readConfined(directory: string, name: string, maximum: number): Buffer {
  const parent = path.dirname(path.join(directory, name));
  let ancestor = path.parse(directory).root;
  for (const segment of parent.slice(ancestor.length).split(path.sep).filter(Boolean)) {
    ancestor = path.join(ancestor, segment);
    const stat = fs.lstatSync(ancestor);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error("HOSTED_CODEC_PATH_UNSAFE");
  }
  const file = path.join(directory, name), before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.size > maximum || before.size === 0)
    throw Error("HOSTED_CODEC_FILE_UNSAFE");
  const handle = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const opened = fs.fstatSync(handle);
    if (opened.dev !== before.dev || opened.ino !== before.ino) throw Error("HOSTED_CODEC_FILE_CHANGED");
    const bytes = fs.readFileSync(handle), after = fs.fstatSync(handle);
    if (after.size !== before.size || after.mtimeMs !== before.mtimeMs ||
        bytes.length !== before.size) throw Error("HOSTED_CODEC_FILE_CHANGED");
    return bytes;
  } finally { fs.closeSync(handle); }
}
const runtimePath = (name: unknown): name is string => typeof name === "string" &&
  (name === "governor.mjs" || /^chunks\/[A-Za-z0-9_-]+\.mjs$/.test(name));
function runtimeInventory(directory: string): string[] {
  const files: string[] = [];
  for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
    if (item.name === "codec-binding.json" || item.name === "build-meta.json") continue;
    if (item.name === "chunks" && item.isDirectory()) {
      for (const child of fs.readdirSync(path.join(directory, "chunks"), { withFileTypes: true })) {
        const name = `chunks/${child.name}`;
        if (!child.isFile() || !runtimePath(name)) throw Error("HOSTED_CODEC_FILE_UNSAFE");
        files.push(name);
      }
    } else {
      if (!item.isFile() || item.name !== "governor.mjs") throw Error("HOSTED_CODEC_FILE_UNSAFE");
      files.push(item.name);
    }
  }
  return files.sort();
}

/** Fixed entry/manifest and a bounded, complete sibling-chunk inventory.
 * Expected build identities are compiler-injected constants.
 * The explicit expected argument is an INTERNAL synthetic-artifact test seam,
 * not a selectable request/configuration field of the hosted entrypoint. */
export function loadCodecArtifactBinding(
  bundleUrl: string | URL, approvedManifestDigest: string,
  expected = {
    source: typeof __GP_CODEC_SOURCE_SHA256__ === "string" ? __GP_CODEC_SOURCE_SHA256__ : "",
    settings: typeof __GP_CODEC_BUILD_SETTINGS_DIGEST__ === "string" ? __GP_CODEC_BUILD_SETTINGS_DIGEST__ : "",
  },
): VerifiedCodecBinding {
  if (!/^[a-f0-9]{64}$/.test(approvedManifestDigest) ||
      !/^[a-f0-9]{64}$/.test(expected.source) || !/^[a-f0-9]{64}$/.test(expected.settings))
    throw Error("HOSTED_CODEC_BUILD_IDENTITY_MISSING");
  const file = fileURLToPath(bundleUrl);
  if (path.basename(file) !== "governor.mjs") throw Error("HOSTED_CODEC_LAYOUT_INVALID");
  const directory = path.dirname(file);
  const bytes = readConfined(directory, "codec-binding.json", 16_384);
  if (sha(bytes) !== approvedManifestDigest) throw Error("HOSTED_CODEC_PIN_MISMATCH");
  let manifest: any;
  try { manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw Error("HOSTED_CODEC_MANIFEST_INVALID"); }
  const fields = ["schema", "generator", "nodeMajor", "codecSourceSha256", "bundleSha256", "buildSettingsDigest", "files"];
  if (!manifest || Array.isArray(manifest) || typeof manifest !== "object" ||
      Object.keys(manifest).sort().join() !== fields.sort().join() ||
      !bytes.equals(Buffer.from(canonicalBinding(manifest) + "\n")) ||
      manifest.schema !== CODEC_BINDING_SCHEMA || manifest.generator !== "gp-governor-build-v2" ||
      manifest.nodeMajor !== 22 || manifest.codecSourceSha256 !== expected.source ||
      manifest.buildSettingsDigest !== expected.settings ||
      !/^[a-f0-9]{64}$/.test(manifest.bundleSha256) ||
      !Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > 32)
    throw Error("HOSTED_CODEC_MANIFEST_INVALID");
  let previous = "", total = 0;
  for (const record of manifest.files) {
    if (!record || typeof record !== "object" || Array.isArray(record) ||
        Object.keys(record).sort().join() !== "path,sha256" ||
        !runtimePath(record.path) || record.path <= previous ||
        typeof record.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(record.sha256))
      throw Error("HOSTED_CODEC_MANIFEST_INVALID");
    previous = record.path;
  }
  const entry = manifest.files.find((record: any) => record.path === "governor.mjs");
  if (!entry || entry.sha256 !== manifest.bundleSha256)
    throw Error("HOSTED_CODEC_MANIFEST_INVALID");
  if (JSON.stringify(runtimeInventory(directory)) !==
      JSON.stringify(manifest.files.map((record: any) => record.path)))
    throw Error("HOSTED_CODEC_INVENTORY_MISMATCH");
  for (const record of manifest.files) {
    const bytes = readConfined(directory, record.path, 16 * 1024 * 1024);
    total += bytes.length;
    if (total > 16 * 1024 * 1024) throw Error("HOSTED_CODEC_FILE_UNSAFE");
    if (sha(bytes) !== record.sha256) throw Error("HOSTED_CODEC_BUNDLE_MISMATCH");
  }
  const identity = Object.freeze({
    schema: CODEC_BINDING_SCHEMA, manifestDigest: approvedManifestDigest,
    bundleSha256: manifest.bundleSha256, codecSourceSha256: manifest.codecSourceSha256,
  });
  const binding = Object.freeze({ ...identity, fingerprint: sha(canonicalBinding(identity)) });
  known.add(binding);
  return binding;
}
export function hostedCodecProfile(binding: VerifiedCodecBinding): NucleusProbeProfile {
  assertVerifiedCodecBinding(binding);
  return Object.freeze({
    codec: "nucleus-embedded-nc2", version: "2", fingerprint: binding.fingerprint,
    externalFullModeCodebook: false,
    artifactBinding: Object.freeze({
      schema: binding.schema, manifestDigest: binding.manifestDigest,
      bundleSha256: binding.bundleSha256, codecSourceSha256: binding.codecSourceSha256,
    }),
  });
}
