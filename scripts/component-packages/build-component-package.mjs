#!/usr/bin/env node
/* Deterministic source-payload component package builder. It never invents or signs binaries. */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const id = process.argv[2];
const contractsPath = process.env.GP_COMPONENT_CONTRACT_PATH || path.join(here, "component-package-contracts.json");
if (process.env.GP_COMPONENT_CONTRACT_PATH && (process.env.NODE_ENV !== "test" || !path.isAbsolute(contractsPath))) {
  throw new Error("GP_COMPONENT_CONTRACT_PATH is restricted to NODE_ENV=test and must be absolute");
}
const contracts = JSON.parse(fs.readFileSync(contractsPath, "utf8"));
const component = contracts.packages.find((item) => item.id === id);
if (!component) throw new Error("usage: build-component-package.mjs nucleus-sdk|platform-hub|gpos-stack");
if (!/^\d+$/.test(process.env.SOURCE_DATE_EPOCH || "")) throw new Error("SOURCE_DATE_EPOCH is required for reproducible releases");
const epoch = Number(process.env.SOURCE_DATE_EPOCH);
const version = process.env.GP_COMPONENT_VERSION || component.version;
if (!/^[0-9]+[0-9A-Za-z.+-]*$/.test(version)) throw new Error("GP_COMPONENT_VERSION is invalid");
const sourceRoot = process.env.GP_COMPONENT_FIXTURE_SOURCE || repo;
if (process.env.GP_COMPONENT_FIXTURE_SOURCE && (process.env.NODE_ENV !== "test" || !path.isAbsolute(sourceRoot))) {
  throw new Error("GP_COMPONENT_FIXTURE_SOURCE is restricted to NODE_ENV=test and must be absolute");
}
function safeRelative(value) {
  return typeof value === "string" && value.length > 0 && !path.posix.isAbsolute(value)
    && !value.split("/").includes("..") && !value.includes("\\");
}
function contained(root, relative) {
  if (!safeRelative(relative)) throw new Error(`unsafe contract path: ${relative}`);
  const result = path.resolve(root, relative);
  if (result !== root && !result.startsWith(`${root}${path.sep}`)) throw new Error(`path escapes source root: ${relative}`);
  return result;
}
const uniqueSources = [...new Set(component.sources)];
if (uniqueSources.length !== component.sources.length) throw new Error(`duplicate contract source for ${id}`);
for (const relative of uniqueSources) {
  const source = contained(sourceRoot, relative);
  const stat = fs.lstatSync(source, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.isSymbolicLink()) throw new Error(`contract source must be a regular file: ${relative}`);
}
const stage = fs.mkdtempSync(path.join(os.tmpdir(), `${id}-component-`));
const releaseName = `${id}-${version}`;
const release = path.join(stage, releaseName);
const payload = path.join(release, "payload");
fs.mkdirSync(payload, { recursive: true });
try {
  for (const relative of uniqueSources) {
    const destination = contained(payload, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(contained(sourceRoot, relative), destination);
  }
  const readiness = {
    schema: "gp.component-package-readiness.v1",
    label: component.readiness,
    customerReady: false,
    payloadStatus: "unsigned-source-payload-archive",
    macos: "NOT_CUSTOMER_READY: Developer ID signing, notarization, and stapling are required.",
    windows: "NOT_CUSTOMER_READY: a timestamped Authenticode signature on the Windows bootstrap is required.",
    boundary: component.boundary,
  };
  const metadata = {
    schema: "gp.component-package.v1", id, label: component.label, version,
    targets: [
      { platform: "windows", architecture: "x86_64", format: "zip", readinessLabel: readiness.windows },
      { platform: "macos", architecture: "aarch64", format: "tar.gz", readinessLabel: readiness.macos },
    ],
    sourceFiles: uniqueSources, readiness,
    builtAt: new Date(epoch * 1000).toISOString(),
  };
  fs.writeFileSync(path.join(release, "component-metadata.json"), `${JSON.stringify(metadata, null, 2)}\n`);
  fs.writeFileSync(path.join(release, "readiness-contract.json"), `${JSON.stringify(readiness, null, 2)}\n`);
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const bytes = fs.readFileSync(full);
        files.push({ path: path.relative(release, full).split(path.sep).join("/"), size: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex") });
      } else throw new Error(`non-regular staged entry rejected: ${full}`);
    }
  }
  walk(release);
  const expectedPayload = uniqueSources.map((item) => `payload/${item}`).sort();
  const actualPayload = files.filter((item) => item.path.startsWith("payload/")).map((item) => item.path).sort();
  if (JSON.stringify(actualPayload) !== JSON.stringify(expectedPayload)) throw new Error("manifest coverage does not exactly match the component contract");
  fs.writeFileSync(path.join(release, "release-manifest.json"), `${JSON.stringify({ schema: "gp.component-release-manifest.v1", component: id, version, sourceDateEpoch: epoch, files }, null, 2)}\n`);
  function normalize(dir) {
    fs.chmodSync(dir, 0o755);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) normalize(full);
      else { fs.chmodSync(full, 0o644); fs.utimesSync(full, epoch, epoch); }
    }
    fs.utimesSync(dir, epoch, epoch);
  }
  normalize(release);
  const outDir = path.join(repo, "releases", "component-packages");
  fs.mkdirSync(outDir, { recursive: true });
  const outputs = [
    { suffix: "macos-aarch64.tar.gz", command: "tar", args: ["--sort=name", `--mtime=@${epoch}`, "--owner=0", "--group=0", "--numeric-owner", "--format=posix", "--pax-option=delete=atime,delete=ctime", "-I", "gzip -n", "-cf"] },
    { suffix: "windows-x86_64.zip", command: "zip", args: ["-X", "-q"] },
  ];
  for (const output of outputs) {
    const archive = path.join(outDir, `${id}-${version}-${output.suffix}`);
    fs.rmSync(archive, { force: true }); fs.rmSync(`${archive}.sha256`, { force: true });
    let result;
    if (output.command === "tar") result = spawnSync("tar", [...output.args, archive, "-C", stage, releaseName], { encoding: "utf8" });
    else {
      const paths = files.map((file) => `${releaseName}/${file.path}`).concat(`${releaseName}/release-manifest.json`).sort();
      result = spawnSync("zip", [...output.args, archive, "-@"], { cwd: stage, input: `${paths.join("\n")}\n`, encoding: "utf8", env: { ...process.env, TZ: "UTC" } });
    }
    if (result.status !== 0) throw new Error(`${output.command} failed: ${result.stderr}`);
    fs.writeFileSync(`${archive}.sha256`, `${crypto.createHash("sha256").update(fs.readFileSync(archive)).digest("hex")}  ${path.basename(archive)}\n`);
  }
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}