#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { assembleCandidate, frontendBase, frontendSourceBase } from "./cloud-release.mjs";
import { validateProfile } from "./fresh-cloud-preflight.mjs";
import { cloudBrowserBuildEnvironment, writeCloudBrowserPolicy } from "./cloud-browser-auth.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const output = process.argv[2];
if (!output || process.argv.length !== 3) throw new Error("Usage: node scripts/cloud/build-cloud-release.mjs generated-artifacts/NEW_CANDIDATE_NAME");
const profile = JSON.parse(fs.readFileSync(path.join(root, "deploy/google-cloud/fresh-cloud-profile.json"), "utf8"));
const errors = validateProfile(profile);
if (errors.length) throw new Error(errors.join("\n"));
const destination = path.resolve(root, output);
if (path.dirname(destination) !== path.join(root, "generated-artifacts") || fs.existsSync(destination)) throw new Error("Choose a new direct child of generated-artifacts.");
const run = (command, args, env = {}, completeEnvironment = false) => execFileSync(command, args, {
  cwd: root, stdio: "inherit", env: completeEnvironment ? env : { ...process.env, ...env },
});
const observation = {
  commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
  dirtyWorktree: Boolean(execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim()),
  startedAt: new Date().toISOString(),
};
// Read routing from the reviewed source, never a previous checkout's build.
const web = profile.components.filter(c => c.kind === "web").map(c => ({
  ...c, base: frontendSourceBase(fs.readFileSync(path.join(root, c.directory, ".replit-artifact/artifact.toml"), "utf8")),
}));
const build = component => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, component.directory, "package.json"), "utf8"));
  run("pnpm", ["--fail-if-no-match", "--filter", pkg.name, "run", "build"],
    cloudBrowserBuildEnvironment(process.env, { NODE_ENV: "production", PORT: "5173", BASE_PATH: component.base || "/" }), true);
  writeCloudBrowserPolicy(path.join(root, component.directory, "dist/public"));
};
// Canonical dependency staging deliberately tests OCR without the Nix PATH.
// Prepare its maintained portable build-host tools rather than bypassing that
// test. Target PDF/OCR prerequisites still require independent acceptance.
run("node", ["scripts/prepare-deploy-pdf-tools.mjs"]);
run("pnpm", ["--fail-if-no-match", "--filter", "@guardian-posse/nucleus-sdk", "run", "build"]);
web.sort((a, b) => Number(b.directory.endsWith("/ai-governance-evidence")) - Number(a.directory.endsWith("/ai-governance-evidence")));
for (const component of web) build(component);
for (const component of web) {
  if (frontendBase(fs.readFileSync(path.join(root, component.directory, "dist/public/index.html"), "utf8")) !== component.base)
    throw new Error(`Built routing differs from reviewed artifact metadata: ${component.directory}`);
}
const api = profile.components.find(c => c.kind === "api");
const apiPackage = JSON.parse(fs.readFileSync(path.join(root, api.directory, "package.json"), "utf8"));
run("pnpm", ["--fail-if-no-match", "--filter", apiPackage.name, "run", "build", "--cloud-pilot"],
  { NODE_ENV: "production", PORT: "5173", BASE_PATH: "/" });
const firstAdminPolicy = JSON.parse(fs.readFileSync(
  path.join(root, api.directory, "dist/cloud-first-admin-policy.json"), "utf8"));
if (firstAdminPolicy.schema !== "gp.cloud-first-admin-policy.v1" ||
    firstAdminPolicy.publicSetupDenied !== true || firstAdminPolicy.runtimeOverride !== false ||
    firstAdminPolicy.enrollmentImplemented !== false) {
  throw new Error("Cloud candidate build must close public first-admin enrollment.");
}
const bootPolicy = JSON.parse(fs.readFileSync(
  path.join(root, api.directory, "dist/cloud-boot-policy.json"), "utf8"));
if (bootPolicy.schema !== "gp.cloud-boot-policy.v1" || bootPolicy.cloudPilotBuild !== true ||
    bootPolicy.automaticStartupTasksAllowed !== false ||
    bootPolicy.governedTrainingWorkerAllowed !== false || bootPolicy.mutableRuntimeRelayAllowed !== false ||
    bootPolicy.runtimeOverride !== false || bootPolicy.allImportEffectsQualified !== false) {
  throw new Error("Cloud candidate must suppress automatic migration/seed, worker and relay startup.");
}
// Only regenerate the authoritative delivered inventory after all selected builds.
run("node", ["scripts/generate-sovereign-package-integrity.mjs", "--cloud-only"]);
run("node", ["scripts/generate-sovereign-package-integrity.mjs", "--cloud-only", "--check"]);
// These snapshots must follow the final delivered-file regeneration, not the
// earlier API compilation. They describe delivery, not canonical source custody.
for (const name of ["sovereign-package-manifest.json", "sovereign-package-shared-runtime-integrity.json"]) {
  fs.mkdirSync(path.join(root, api.directory, "dist/data"), { recursive: true });
  fs.copyFileSync(path.join(root, api.directory, "src/data", name),
    path.join(root, api.directory, "dist/data", name));
}
const generated = path.join(root, "generated-artifacts");
fs.mkdirSync(generated, { recursive: true });
const runtime = fs.mkdtempSync(path.join(generated, ".cloud-api-runtime-"));
try {
  run("sh", ["scripts/stage-api-production-runtime.sh"], { API_RUNTIME_PACKAGE_DIR: runtime });
  fs.cpSync(path.join(root, "artifacts/api-server/dist"), path.join(runtime, "dist"), { recursive: true });
  fs.copyFileSync(path.join(root, "artifacts/api-server/package.json"), path.join(runtime, "package.json"));
  const result = await assembleCandidate({ root, runtime, output: destination, profile, provenance: observation });
  console.log(JSON.stringify({ ...result, signed: false, productionQualified: false }, null, 2));
} finally {
  fs.rmSync(runtime, { recursive: true, force: true });
}
