import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { validateProfile } from "./fresh-cloud-preflight.mjs";

export const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
export const inside = (root, file) => {
  const relative = path.relative(root, file);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

export async function fileDigest(file) {
  const hash = crypto.createHash("sha256");
  for await (const bytes of fs.createReadStream(file)) hash.update(bytes);
  return hash.digest("hex");
}

// Inspect links without following them recursively (pnpm includes self-links).
// Tar must preserve these relative links rather than dereference the workspace.
export function inspectPayload(root) {
  root = fs.realpathSync(root);
  let regularFiles = 0;
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        const target = fs.realpathSync(file);
        if (path.isAbsolute(fs.readlinkSync(file)) || (target !== root && !inside(root, target))) {
          throw new Error("Payload contains a nonportable or escaping symlink.");
        }
      } else if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) regularFiles++;
      else throw new Error("Payload contains a special filesystem entry.");
    }
  }
  walk(root);
  if (!regularFiles) throw new Error("Empty payload.");
  return regularFiles;
}

export function frontendSourceBase(toml) {
  const paths = [...toml.matchAll(/^previewPath\s*=\s*"([^"\r\n]+)"\s*$/gm)];
  if (paths.length !== 1 || !/^\/(?:[a-z0-9-]+\/)*$/.test(paths[0][1])) {
    throw new Error("A single safe artifact previewPath is required for cloud routing.");
  }
  return paths[0][1];
}

export function frontendBase(html) {
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(m => m[1]);
  const bases = new Set(scripts.filter(src => /^\/(?:[a-z0-9-]+\/)*assets\/[A-Za-z0-9_.-]+\.js$/.test(src))
    .map(src => src.slice(0, src.lastIndexOf("/assets/") + 1)));
  if (bases.size !== 1) {
    throw new Error("Cannot establish the existing frontend asset base; explicit routing review is required.");
  }
  return [...bases][0];
}

export async function assembleCandidate({ root, runtime, output, profile, provenance, frozenApi }) {
  const errors = validateProfile(profile);
  if (errors.length) throw new Error(errors.join("\n"));
  const generated = path.resolve(root, "generated-artifacts");
  output = path.resolve(output);
  fs.mkdirSync(generated, { recursive: true });
  // Do not write through an existing symlink or replace an earlier candidate.
  if (path.dirname(output) !== generated || fs.realpathSync(generated) !== generated || fs.existsSync(output)) {
    throw new Error("Output must be a new direct child of generated-artifacts.");
  }
  const stage = fs.mkdtempSync(path.join(generated, ".cloud-candidate-"));
  try {
    const payloadDir = path.join(stage, "payloads");
    fs.mkdirSync(payloadDir);
    const components = [];
    for (const component of profile.components) {
      const slug = path.basename(component.directory);
      if (component.kind === "api" && frozenApi) {
        if (!/^[a-f0-9]{64}$/.test(frozenApi.manifestSha256) ||
            await fileDigest(path.join(frozenApi.release, "release-manifest.json")) !== frozenApi.manifestSha256) {
          throw new Error("Previously admitted API release manifest differs.");
        }
        const { manifest, expected } = verifyCandidateFiles(frozenApi.release);
        const matches = manifest.components.filter(c => c.kind === "api");
        if (matches.length !== 1 || matches[0].directory !== component.directory) throw new Error("Frozen API identity differs.");
        const previous = matches[0], entry = expected.get(previous.payload);
        const archive = path.join(frozenApi.release, previous.payload);
        if (!entry || fs.statSync(archive).size !== entry.size || await fileDigest(archive) !== entry.sha256) {
          throw new Error("Previously admitted API archive differs.");
        }
        fs.copyFileSync(archive, path.join(stage, previous.payload), fs.constants.COPYFILE_EXCL);
        components.push(previous);
        continue;
      }
      const source = component.kind === "api" ? runtime : path.join(root, component.directory, "dist/public");
      if (component.kind === "api" && (!fs.existsSync(path.join(source, "dist/index.mjs")) ||
          !fs.existsSync(path.join(source, "node_modules")))) throw new Error("Isolated production API runtime is missing.");
      if (component.kind === "api") {
        const policyPath = path.join(source, "dist/cloud-first-admin-policy.json");
        if (!fs.existsSync(policyPath) || !fs.lstatSync(policyPath).isFile() ||
            fs.lstatSync(policyPath).size > 2048) {
          throw new Error("Cloud API first-admin deny build policy is missing or unsafe.");
        }
        const policy = JSON.parse(fs.readFileSync(policyPath, "utf8"));
        if (policy.schema !== "gp.cloud-first-admin-policy.v1" ||
            policy.publicSetupDenied !== true || policy.runtimeOverride !== false ||
            policy.enrollmentImplemented !== false) {
          throw new Error("Cloud API must use the closed first-admin build.");
        }
        const bootPath = path.join(source, "dist/cloud-boot-policy.json");
        if (!fs.existsSync(bootPath) || !fs.lstatSync(bootPath).isFile() || fs.statSync(bootPath).size > 2048) {
          throw new Error("Cloud boot policy is missing or unsafe.");
        }
        const boot = JSON.parse(fs.readFileSync(bootPath, "utf8"));
        if (boot.schema !== "gp.cloud-boot-policy.v1" || boot.cloudPilotBuild !== true ||
            boot.automaticStartupTasksAllowed !== false || boot.governedTrainingWorkerAllowed !== false ||
            boot.mutableRuntimeRelayAllowed !== false || boot.runtimeOverride !== false ||
            boot.allImportEffectsQualified !== false) {
          throw new Error("Cloud boot policy must suppress automatic migration/seed, workers and mutable relay.");
        }
      }
      const regularFiles = inspectPayload(source);
      const basePath = component.kind === "web" ? frontendBase(fs.readFileSync(path.join(source, "index.html"), "utf8")) : "/api";
      const payload = `payloads/${slug}.tar.gz`;
      execFileSync("tar", ["--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner",
        "--format=posix", "--pax-option=delete=atime,delete=ctime", "-I", "gzip -n",
        "-cf", path.join(stage, payload), "-C", source, "."], { stdio: "pipe" });
      components.push({ ...component, basePath, payload, regularFiles });
    }
    // This is a package/file inventory, not a dependency-complete SBOM or SLSA attestation.
    const inventory = { schema: "gp.cloud-payload-inventory.v1", components };
    fs.writeFileSync(path.join(stage, "payload-inventory.json"), JSON.stringify(inventory, null, 2) + "\n");
    fs.writeFileSync(path.join(stage, "build-provenance.json"), JSON.stringify({
      schema: "gp.cloud-build-observation.v1", ...provenance,
      builderNode: process.version, builderPlatform: process.platform, builderArchitecture: process.arch,
      sourceApprovalVerified: false, targetQualificationVerified: false,
    }, null, 2) + "\n");
    const contract = {
      schema: "gp.cloud-runtime-contract.v1", dataPolicy: profile.dataPolicy,
      projectIds: profile.destination.projectIds,
      osPrerequisites: ["compatible Linux/glibc and Node runtime", "PostgreSQL", "pdftotext", "pdfinfo", "pdftoppm", "tesseract with eng language data"],
      exclusions: ["native Hub/Pi installations", "credentials", "customer databases", "production signing keys"],
      outstanding: ["independently approved source pin and publisher trust", "complete dependency SBOM and build attestation",
        "target runtime assets and routing qualification", "fresh database, authentication, restart and restore acceptance",
        "FedRAMP service boundary and approved live-data cutover"],
    };
    fs.writeFileSync(path.join(stage, "runtime-contract.json"), JSON.stringify(contract, null, 2) + "\n");
    const filenames = [...components.map(c => c.payload), "payload-inventory.json", "build-provenance.json", "runtime-contract.json"].sort();
    const files = [];
    for (const name of filenames) {
      const full = path.join(stage, name);
      files.push({ path: name, size: fs.statSync(full).size, sha256: await fileDigest(full) });
    }
    const manifest = {
      schema: "gp.cloud-release-manifest.v1", product: "guardian-posse-cloud-platform",
      status: "SIGNING_CANDIDATE_NOT_PRODUCTION_QUALIFIED",
      profileSha256: sha256(JSON.stringify(profile)), components, files,
    };
    fs.writeFileSync(path.join(stage, "release-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    fs.renameSync(stage, output);
    return { output, manifestSha256: await fileDigest(path.join(output, "release-manifest.json")), components: components.length };
  } catch (error) {
    fs.rmSync(stage, { recursive: true, force: true });
    throw error;
  }
}

export function verifyCandidateFiles(release) {
  const manifest = JSON.parse(fs.readFileSync(path.join(release, "release-manifest.json"), "utf8"));
  if (manifest.schema !== "gp.cloud-release-manifest.v1" || manifest.product !== "guardian-posse-cloud-platform" ||
      !Array.isArray(manifest.files) || !manifest.files.length) throw new Error("Invalid cloud release manifest.");
  const expected = new Map();
  for (const entry of manifest.files) {
    if (!entry || typeof entry.path !== "string" || !/^[a-zA-Z0-9/_.,-]+$/.test(entry.path) ||
        entry.path.split("/").some(p => !p || p === "." || p === "..") || path.isAbsolute(entry.path) ||
        ["release-manifest.json", "release-signature.json"].includes(entry.path) ||
        !Number.isSafeInteger(entry.size) || entry.size < 0 || !/^[a-f0-9]{64}$/.test(entry.sha256) || expected.has(entry.path)) {
      throw new Error("Invalid or duplicate manifest file.");
    }
    expected.set(entry.path, entry);
  }
  const allowed = new Set([...expected.keys(), "release-manifest.json", "release-signature.json"]);
  const seen = new Set();
  function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name), relative = path.relative(release, full).split(path.sep).join("/");
      if (e.isDirectory()) {
        if (![...expected.keys()].some(name => name.startsWith(`${relative}/`))) throw new Error("Unexpected release directory.");
        walk(full);
      } else if (e.isFile() && allowed.has(relative)) seen.add(relative);
      else throw new Error("Unexpected or non-regular release entry.");
    }
  }
  walk(release);
  if (seen.size !== allowed.size) throw new Error("Release file missing, including required detached signature.");
  return { manifest, expected };
}

export async function verifyCloudRelease(release, registryPath, expectedId) {
  release = fs.realpathSync(release);
  registryPath = fs.realpathSync(registryPath);
  if (registryPath === release || inside(release, registryPath)) throw new Error("Trust registry must be outside the release.");
  const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
  const keys = Array.isArray(registry) ? registry : registry.keys;
  const matches = keys?.filter(k => k.keyId === expectedId);
  if (!matches || matches.length !== 1) throw new Error("Expected signing authority must be pinned exactly once.");
  const key = matches[0];
  if (key.revoked === true || key.revokedAt || (key.status && key.status !== "active")) throw new Error("Signing authority is not active.");
  if (key.publicKeyPath) {
    const publicPath = fs.realpathSync(key.publicKeyPath);
    if (inside(release, publicPath)) throw new Error("Public trust key cannot come from the candidate.");
  }
  // Run the existing product-release signature verifier, not a new crypto authority.
  execFileSync(process.execPath, [new URL("../product-packages/verify-release-signature.mjs", import.meta.url).pathname,
    release, registryPath, expectedId], { stdio: "pipe" });
  const { manifest, expected } = verifyCandidateFiles(release);
  for (const [name, entry] of expected) {
    const file = path.join(release, name);
    if (fs.statSync(file).size !== entry.size || await fileDigest(file) !== entry.sha256) throw new Error(`Release file mismatch: ${name}`);
  }
  return { status: "PUBLISHER_SIGNATURE_AND_FILES_VERIFIED", components: manifest.components?.length,
    productionQualified: false, deploymentAuthorized: false };
}
