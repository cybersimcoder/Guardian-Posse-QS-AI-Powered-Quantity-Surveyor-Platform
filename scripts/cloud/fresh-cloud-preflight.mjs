#!/usr/bin/env node
/**
 * Read-only SOURCE PREPARATION audit. Not a signature verifier or admission service.
 * It cannot authorize cloud deployment or establish target acceptance.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "../..");
export const APPROVED_PROJECT_ID = "creatorvault-467515";
export const EXCLUDED_PROJECTS = ["cpwe-ai-pcaas"];
const PROFILE_PATH = "deploy/google-cloud/fresh-cloud-profile.json";

export function validateProfile(profile) {
  const errors = [];
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    return ["Profile must be an object."];
  }
  const expected = {
    schema: "gp.fresh-cloud.preparation.v1",
    scope: "cloud-hosted-gp-platform",
    dataPolicy: "synthetic-only",
    organization: "existing-preserve",
    billing: "existing-link-preserve",
    reuseExistingProjects: true,
    includeNativeInstallers: false,
    allowLiveData: false,
    allowProductionPromotion: false,
    runtimeCandidate: "private-compute-engine",
  };
  for (const [key, value] of Object.entries(expected)) {
    if (profile[key] !== value) errors.push(`Required boundary: ${key} must be ${JSON.stringify(value)}.`);
  }
  if (!Array.isArray(profile.excludedProjectIds) ||
      EXCLUDED_PROJECTS.some(id => !profile.excludedProjectIds.includes(id))) {
    errors.push("The separate GP receiver project must remain excluded.");
  }
  if (Array.isArray(profile.excludedProjectIds) && profile.excludedProjectIds.includes(APPROVED_PROJECT_ID)) {
    errors.push("The approved Guardian Posse project cannot also be excluded.");
  }
  const destination = profile.destination;
  if (!destination || !Array.isArray(destination.projectIds)) {
    errors.push("Destination must declare an explicit projectIds array.");
  } else {
    if (destination.projectIds.some(id => typeof id !== "string" ||
        !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(id) || EXCLUDED_PROJECTS.includes(id))) {
      errors.push("Destination contains an invalid or previously used project ID.");
    }
    if (new Set(destination.projectIds).size !== destination.projectIds.length) {
      errors.push("Destination project IDs must be distinct.");
    }
    if (destination.projectIds.length !== 1 || destination.projectIds[0] !== APPROVED_PROJECT_ID) {
      errors.push("The destination must be exactly the user-approved Guardian Posse project.");
    }
  }
  const components = profile.components;
  if (!Array.isArray(components) || !components.length) {
    errors.push("At least one explicitly selected cloud component is required.");
  } else {
    const seen = new Set();
    for (const c of components) {
      if (!c || typeof c.directory !== "string" ||
          !/^artifacts\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.directory) ||
          !["api", "web"].includes(c.kind)) {
        errors.push("Invalid component directory or kind.");
        continue;
      }
      if (seen.has(c.directory)) errors.push(`Duplicate component: ${c.directory}.`);
      seen.add(c.directory);
    }
    if (components.filter(c => c?.kind === "api").length !== 1) {
      errors.push("Exactly one API component must be selected.");
    }
  }
  return errors;
}

export function inspectLegacyPackaging(webDockerfile, apiDockerfile, cloudBuild, components) {
  const gaps = [];
  const copiedWeb = new Set(
    [...webDockerfile.matchAll(/COPY\s+--from=builder\s+\/app\/(artifacts\/[a-z0-9-]+)\/dist\/public/g)]
      .map(match => match[1])
  );
  const requiredWeb = components.filter(c => c.kind === "web").map(c => c.directory);
  const missingWeb = requiredWeb.filter(directory => !copiedWeb.has(directory));
  if (missingWeb.length) {
    gaps.push({
      code: "legacy-web-coverage-gap",
      message: "The legacy web image does not copy every selected cloud frontend.",
      components: missingWeb,
    });
  }
  const unselectedWeb = [...copiedWeb].filter(directory => !requiredWeb.includes(directory));
  if (unselectedWeb.length) {
    gaps.push({
      code: "legacy-extra-web-components",
      message: "The legacy image also includes frontends outside the selected candidate.",
      components: unselectedWeb,
    });
  }
  if (/pnpm@latest/.test(webDockerfile + apiDockerfile)) {
    gaps.push({code: "legacy-mutable-toolchain", message: "Legacy images select pnpm@latest instead of an approved pinned package-manager version."});
  }
  const bases = [...`${webDockerfile}\n${apiDockerfile}`.matchAll(/^FROM\s+(\S+)/gm)].map(m => m[1]);
  if (bases.some(base => !base.includes("@sha256:"))) {
    gaps.push({code: "legacy-unpinned-base-images", message: "Legacy container base references are not pinned to image digests."});
  }
  if (/--min-instances=0|gcloud run deploy|-\s+run\s*\n\s*-\s+deploy/.test(cloudBuild)) {
    gaps.push({code: "legacy-serverless-pipeline", message: "The existing automatic Cloud Run deployment is not the selected private always-on VM pilot and must not be reused unchanged."});
  }
  if (!/pdftotext/.test(apiDockerfile) || !/tesseract/.test(apiDockerfile)) {
    gaps.push({code: "legacy-pdf-runtime-unqualified", message: "The legacy API Dockerfile does not declare the PDF/OCR tooling required by the existing production-staging checks. A cold runtime test remains required."});
  }
  return gaps;
}

function localFile(root, relative) {
  const base = fs.realpathSync(root);
  const full = path.resolve(base, relative);
  if (!full.startsWith(base + path.sep)) throw new Error("Unsafe source path.");
  const resolved = fs.realpathSync(full);
  if (!resolved.startsWith(base + path.sep)) throw new Error("Source symlink escapes the workspace.");
  if (!fs.statSync(resolved).isFile()) throw new Error("Source is not a regular file.");
  return resolved;
}

function readSource(root, relative) {
  const file = localFile(root, relative);
  if (fs.statSync(file).size > 2 * 1024 * 1024) throw new Error("Unexpectedly large source metadata file.");
  return fs.readFileSync(file, "utf8");
}

export function auditPreparation(root, profile) {
  const errors = validateProfile(profile);
  if (errors.length) {
    return {
      schema: "gp.fresh-cloud.preparation-report.v1",
      status: "NOT_READY", scope: "source-preparation-only",
      profileValid: false, errors,
      deploymentAuthorized: false, signatureVerified: false,
    };
  }
  const gaps = [];
  const inventory = profile.components.map(component => {
    const result = {...component, packagePresent: false, builtEntrypointPresent: false};
    try {
      const pkg = JSON.parse(readSource(root, `${component.directory}/package.json`));
      result.packageName = pkg.name;
      result.packagePresent = typeof pkg.name === "string" && typeof pkg.scripts?.build === "string";
      if (!result.packagePresent) throw new Error("Missing package name or build script.");
      const entry = component.kind === "api" ? "dist/index.mjs" : "dist/public/index.html";
      localFile(root, `${component.directory}/${entry}`);
      result.builtEntrypointPresent = true;
    } catch {
      gaps.push({code: "component-source-or-build-missing", component: component.directory,
        message: "A selected package/build script or safe built entrypoint is missing."});
    }
    return result;
  });
  try {
    gaps.push(...inspectLegacyPackaging(
      readSource(root, "Dockerfile.web"),
      readSource(root, "Dockerfile.api"),
      readSource(root, "cloudbuild.yaml"),
      profile.components,
    ));
  } catch {
    gaps.push({code: "legacy-packaging-unavailable", message: "Legacy packaging could not be safely inspected."});
  }
  gaps.push(
    {code: "cloud-destination-not-verified", message: "The approved Guardian Posse project's billing link, effective permissions, resource inventory and enforced boundaries require independent verification; user reports and identifiers alone are not acceptance."},
    {code: "signed-cloud-candidate-not-qualified", message: "An independently trusted, source-pinned, signed cloud release, SBOM and provenance have not been qualified by this audit."},
    {code: "cold-install-and-recovery-not-witnessed", message: "Fresh database installation, selected routes, startup, restart, restore and synthetic workflow acceptance on the new target remain unverified."},
  );
  return {
    schema: "gp.fresh-cloud.preparation-report.v1",
    status: "NOT_READY", scope: "source-preparation-only",
    profileValid: true,
    profileSha256: crypto.createHash("sha256").update(JSON.stringify(profile)).digest("hex"),
    selection: {scope: profile.scope, dataPolicy: profile.dataPolicy,
      organization: profile.organization, billing: profile.billing,
      projectIds: [...profile.destination.projectIds]},
    inventory, gaps,
    deploymentAuthorized: false, signatureVerified: false,
    limitation: "Entrypoint presence is not source freshness, runtime qualification or a signature. This audit never grants deployment admission and does not replace the existing delivered-file integrity pipeline.",
  };
}

function main(args) {
  if (args.some(arg => arg !== "--report") || args.length > 1) {
    console.error("Usage: node scripts/cloud/fresh-cloud-preflight.mjs [--report]");
    return 64;
  }
  try {
    const profile = JSON.parse(readSource(ROOT, PROFILE_PATH));
    const report = auditPreparation(ROOT, profile);
    console.log(JSON.stringify(report, null, 2));
    return args.includes("--report") ? 0 : 2;
  } catch {
    console.error("Fresh-cloud preparation audit failed; no deployment is authorized.");
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
