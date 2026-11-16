#!/usr/bin/env node
// A new candidate only. Never edits a prior release, signs or activates a VM.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const workspace = process.cwd();
const root = path.resolve(workspace, process.argv[2] || "generated-artifacts/workspace-governance-pr");
const output = path.resolve(root, "generated-artifacts/gp-cloud-cloudshell-transport-candidate");
const previous = path.resolve(root, "generated-artifacts/gp-cloud-local-password-ready-20261116");
const expected = "a9a8f784c155802ba96cf687f01f808d3dbf8efe793b6b24b858304dce94d4e4";
const digest = raw => createHash("sha256").update(raw).digest("hex");
const previousRaw = fs.readFileSync(path.join(previous, "release-manifest.json"));
if (digest(previousRaw) !== expected) throw new Error("Prior admitted release differs.");
if (fs.existsSync(output)) throw new Error("Never overwrite an earlier candidate.");
const { assembleCandidate, frontendSourceBase, verifyCandidateFiles } =
  await import(pathToFileURL(path.join(root, "scripts/cloud/cloud-release.mjs")));
const { cloudBrowserBuildEnvironment, writeCloudBrowserPolicy } =
  await import(pathToFileURL(path.join(root, "scripts/cloud/cloud-browser-auth.mjs")));
verifyCandidateFiles(previous);
const profile = JSON.parse(fs.readFileSync(path.join(root, "deploy/google-cloud/fresh-cloud-profile.json"), "utf8"));
const gate = path.join(root, "lib/api-client-react/src/cloud-local-account-gate.ts");
execFileSync("node", [path.join(workspace, "scripts/cloud/qualify-cloudshell-account-transport.mjs"), gate],
  { cwd: workspace, stdio: "inherit" });
const web = profile.components.filter(component => component.kind === "web");
for (const component of web) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, component.directory, "package.json"), "utf8"));
  const base = frontendSourceBase(fs.readFileSync(
    path.join(root, component.directory, ".replit-artifact/artifact.toml"), "utf8"));
  console.log("REBUILD_BROWSER=" + component.directory);
  execFileSync("pnpm", ["--filter", pkg.name, "run", "build"], {
    cwd: root, stdio: "inherit",
    env: cloudBrowserBuildEnvironment(process.env, { NODE_ENV: "production", PORT: "5173", BASE_PATH: base }),
  });
  writeCloudBrowserPolicy(path.join(root, component.directory, "dist/public"));
}
const gateway = fs.readFileSync(path.join(workspace, "scripts/cloud/cloudshell-gateway-template.py"));
const result = await assembleCandidate({
  root, output, profile, frozenApi: { release: previous, manifestSha256: expected },
  provenance: {
    commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
    dirtyWorktree: Boolean(execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim()),
    browserIdentityMode: "local-password",
    browserTransportCredentials: "same-origin",
    sourceGateSha256: digest(fs.readFileSync(gate)),
    gatewayTemplateSha256: digest(gateway),
    frozenApiManifestSha256: expected,
    targetQualificationVerified: false,
    installedReleaseChanged: false,
  },
});
// The gateway template is independently covered by the publisher manifest.
// Its manifest placeholder is substituted only by a later verified controller.
fs.mkdirSync(path.join(output, "controls"));
fs.writeFileSync(path.join(output, "controls/cloudshell-gateway-template.py"), gateway, { flag: "wx" });
const manifest = JSON.parse(fs.readFileSync(path.join(output, "release-manifest.json"), "utf8"));
manifest.files.push({
  path: "controls/cloudshell-gateway-template.py", size: gateway.length, sha256: digest(gateway),
});
manifest.files.sort((a, b) => a.path.localeCompare(b.path));
fs.writeFileSync(path.join(output, "release-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
const oldManifest = JSON.parse(previousRaw);
const api = manifest.components.find(component => component.kind === "api");
const oldApi = oldManifest.files.find(file => file.path === api.payload);
const newApi = manifest.files.find(file => file.path === api.payload);
if (JSON.stringify(oldApi) !== JSON.stringify(newApi)) throw new Error("Frozen API changed.");
// This is intentionally unsigned. The installed release verifier requires a
// detached publisher signature and must not be weakened for candidate checks.
for (const file of manifest.files) {
  const raw = fs.readFileSync(path.join(output, file.path));
  if (raw.length !== file.size || digest(raw) !== file.sha256) {
    throw new Error("Unsigned candidate inventory mismatch.");
  }
}
console.log(JSON.stringify({ ...result,
  manifestSha256: digest(fs.readFileSync(path.join(output, "release-manifest.json"))),
  frozenApiPreserved: true, gatewayIncludedInPublisherManifest: true,
  signed: false, vmActivated: false,
}, null, 2));
