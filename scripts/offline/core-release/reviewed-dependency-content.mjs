// Fixed production review scope. No CLI, registry fetch, manager invocation or Mac launcher.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { json, insist } from "./production-dependency-inputs.mjs";
import { copyPolicy, reviewContentCopy, prepareContentCopy } from "./dependency-content-copy.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_SHA256 = "193b3f25045ba80911171b0f9fe467c79b5500b7b95a5e7a9945827aaca0c962";
export function reviewedScope() {
  const data = json(path.join(HERE, "evidence/public-dependency-marker-provenance.json"), EVIDENCE_SHA256).value;
  const rules = data.files.map(file => {
    const pkg = data.packages.find(p => file.relativePath.startsWith(p.name + "/"));
    insist(pkg, "PUBLIC_PACKAGE_SCOPE_MISSING");
    return { path: file.relativePath, size: file.bytes, sha256: file.sha256,
      markerCount: file.markerCount, packageName: pkg.name, packageVersion: pkg.version,
      manifestPath: pkg.name + "/package.json", manifestSha256: pkg.manifestSha256,
      disposition: file.reviewCategory === "PUBLIC_FIXTURE_DECODED_PRIVATE_PEM_SHAPED_STRING" ?
        "OMIT_EXACT_PUBLIC_FIXTURE" : "RETAIN_EXACT_DELIMITER_FILE" };
  });
  insist(rules.length === 15 && rules.filter(r => r.disposition === "OMIT_EXACT_PUBLIC_FIXTURE").length === 2,
    "EXACT_FIFTEEN_FILE_SCOPE_REQUIRED");
  return { evidenceSha256: EVIDENCE_SHA256,
    preparationBlocker: "DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED",
    sourceCommit: "ccbab141b6e1101fefea2924ebe296e42d53d053",
    buildReceiptSha256: "a58a7ae59100f8903fd6ca1247e044149bd5a66f636b93acfd234701fed35075",
    rules };
}
export const proposedContentPolicy = () => copyPolicy(reviewedScope());
export const reviewReviewedDependencies = options => reviewContentCopy(options, reviewedScope());
export const prepareReviewedDependencies = options => prepareContentCopy(options, reviewedScope());

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.error("SOURCE_ONLY_REPAIR_NO_CLI_OR_NATIVE_EXECUTION");
  process.exitCode = 1;
}
