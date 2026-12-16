#!/usr/bin/env node
// Replace browser archives only. The previously admitted API is copied, never rebuilt.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { assembleCandidate, fileDigest, frontendBase, frontendSourceBase, verifyCandidateFiles } from "./cloud-release.mjs";
import { cloudBrowserBuildEnvironment, writeCloudBrowserPolicy } from "./cloud-browser-auth.mjs";
import { validateProfile } from "./fresh-cloud-preflight.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const [baseArgument, baseDigest, outputArgument] = process.argv.slice(2);
if (process.argv.length !== 5 || !baseArgument || !outputArgument || !/^[a-f0-9]{64}$/.test(baseDigest || "")) {
  throw new Error("Usage: node scripts/cloud/rebuild-cloud-web.mjs SIGNED_BASE_RELEASE ADMITTED_MANIFEST_SHA256 generated-artifacts/NEW_NAME");
}
const base = fs.realpathSync(path.resolve(root, baseArgument));
if (await fileDigest(path.join(base, "release-manifest.json")) !== baseDigest) throw new Error("Admitted base manifest differs.");
const { manifest: previous, expected } = verifyCandidateFiles(base);
for (const [name, entry] of expected) {
  const file = path.join(base, name);
  if (fs.statSync(file).size !== entry.size || await fileDigest(file) !== entry.sha256) throw new Error("Admitted base file differs: " + name);
}
const profile = JSON.parse(fs.readFileSync(path.join(root, "deploy/google-cloud/fresh-cloud-profile.json"), "utf8"));
const errors = validateProfile(profile);
if (errors.length) throw new Error(errors.join("\n"));
const output = path.resolve(root, outputArgument);
if (path.dirname(output) !== path.join(root, "generated-artifacts") || fs.existsSync(output)) throw new Error("Choose a new generated candidate directory.");
const oldApi = previous.components.filter(c => c.kind === "api");
if (oldApi.length !== 1) throw new Error("Expected exactly one admitted API archive.");
const oldObservation = JSON.parse(fs.readFileSync(path.join(base, "build-provenance.json"), "utf8"));
const observation = {
  commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
  dirtyWorktree: Boolean(execFileSync("git", ["--no-optional-locks", "status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim()),
  startedAt: new Date().toISOString(),
  browserIdentityMode: "local-password",
  frozenApi: { baseManifestSha256: baseDigest, archiveSha256: expected.get(oldApi[0].payload).sha256,
    sourceCommit: oldObservation.commit, byteForBytePreserved: true },
  baseTrust: "operator-admitted-previously-publisher-verified-manifest-digest",
};
const web = profile.components.filter(c => c.kind === "web");
web.sort((a, b) => Number(b.directory.endsWith("/ai-governance-evidence")) - Number(a.directory.endsWith("/ai-governance-evidence")));
for (const component of web) {
  const directory = path.join(root, component.directory);
  const basePath = frontendSourceBase(fs.readFileSync(path.join(directory, ".replit-artifact/artifact.toml"), "utf8"));
  const pkg = JSON.parse(fs.readFileSync(path.join(directory, "package.json"), "utf8"));
  execFileSync("pnpm", ["--fail-if-no-match", "--filter", pkg.name, "run", "build"], {
    cwd: root, stdio: "inherit",
    env: cloudBrowserBuildEnvironment(process.env, { NODE_ENV: "production", PORT: "5173", BASE_PATH: basePath || "/" }),
  });
  const publicDirectory = path.join(directory, "dist/public");
  if (frontendBase(fs.readFileSync(path.join(publicDirectory, "index.html"), "utf8")) !== basePath) throw new Error("Built browser routing differs: " + component.directory);
  writeCloudBrowserPolicy(publicDirectory);
}
const result = await assembleCandidate({
  root, output, profile, provenance: observation, frozenApi: { release: base, manifestSha256: baseDigest },
});
const next = JSON.parse(fs.readFileSync(path.join(output, "release-manifest.json"), "utf8"));
const nextApi = next.files.find(f => f.path === oldApi[0].payload);
if (nextApi.sha256 !== observation.frozenApi.archiveSha256) throw new Error("API archive was not preserved.");
console.log(JSON.stringify({ ...result, apiByteForBytePreserved: true, signed: false, targetChanged: false, productionQualified: false }, null, 2));
