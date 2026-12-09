import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { inspectIsolatedWorkspace } from "./frozen-workspace-assembly.mjs";
import { isolatedContentScope, isolatedContentPolicy } from "./isolated-content-policy.mjs";
import { hash, insist, directory, read, json, within, relative, copyRows } from "./production-dependency-inputs.mjs";

export const PROTOTYPE_CONSENT = "EXPLICIT_SINGLE_SOURCE_ONLY_ISOLATED_NATIVE_PROTOTYPE";
const digest = value => hash(Buffer.from(JSON.stringify(value)));

// A separate schema and destination keep this experiment outside native admission.
export function reviewIsolatedNativePrototype(options, scope = isolatedContentScope()) {
  insist(options && Object.keys(options).every(k =>
    ["inputRoot", "policyFile", "policySha256"].includes(k)), "UNSUPPORTED_PROTOTYPE_REVIEW_OPTION");
  const input = directory(options.inputRoot);
  insist(path.isAbsolute(options.policyFile ?? "") && !within(input, options.policyFile),
    "EXTERNAL_PROTOTYPE_POLICY_REQUIRED");
  const policy = json(options.policyFile, options.policySha256).value;
  insist(isDeepStrictEqual(policy, isolatedContentPolicy(scope)), "EXACT_PROTOTYPE_POLICY_REQUIRED");
  const review = inspectIsolatedWorkspace({ inputRoot: input, expectedRootLockSha256: scope.rootLockSha256 });
  insist(Array.isArray(scope.rules) && scope.rules.length > 0 && scope.rules.length <= 1000,
    "BOUNDED_CONTENT_RULES_REQUIRED");
  const seen = new Set(), files = new Map(review.files.map(row => [row.path, row]));
  const dispositions = scope.rules.map(rule => {
    relative(rule.path); relative(rule.manifestPath);
    insist(!seen.has(rule.path) && ["OMIT_EXACT_FIXTURE", "RETAIN_EXACT_DELIMITER"].includes(rule.disposition),
      "INVALID_EXACT_CONTENT_RULE");
    seen.add(rule.path);
    const row = files.get(rule.path), manifest = files.get(rule.manifestPath);
    insist(row && row.sha256 === rule.sha256 && row.size === rule.size &&
      manifest?.sha256 === rule.manifestSha256, "EXACT_CONTENT_OR_MANIFEST_DRIFT");
    const pkg = JSON.parse(read(path.join(input, rule.manifestPath)).bytes);
    const prefix = path.posix.dirname(rule.manifestPath) + "/";
    insist(rule.path.startsWith(prefix) && pkg.name === rule.packageName &&
      pkg.version === rule.packageVersion, "EXACT_CONTENT_PACKAGE_IDENTITY_REQUIRED");
    const bytes = read(path.join(input, rule.path)).bytes;
    const marker = new RegExp(["-----BEGIN ", "(?:[A-Z0-9]+ )*", "PRIVATE KEY-----"].join(""), "g");
    insist([...bytes.toString("latin1").matchAll(marker)].length === rule.markerCount &&
      rule.markerCount > 0, "EXACT_CONTENT_MARKER_COUNT_DRIFT");
    if (rule.disposition === "OMIT_EXACT_FIXTURE") {
      const needle = path.posix.basename(path.posix.dirname(rule.path)) === "fixtures" ?
        "fixtures" : path.posix.basename(rule.path);
      for (const sibling of review.files.filter(row => row.path !== rule.path &&
        row.path.startsWith(prefix) && /\.(?:[cm]?js|[cm]?ts|json)$/.test(row.path))) {
        insist(!read(path.join(input, sibling.path)).bytes.includes(Buffer.from(needle)),
          "FIXTURE_LITERAL_REFERENCE_REVIEW_REQUIRED");
      }
    }
    return { ...row, disposition: rule.disposition };
  });
  insist(review.policyFindings.length === dispositions.length && review.policyFindings.every(finding =>
    finding.reason === "PRIVATE_KEY_MARKER_REVIEW_REQUIRED" && seen.has(finding.path)),
  "UNREVIEWED_CONTENT_OR_BUILD_TOOL");
  const omitted = new Set(dispositions.filter(r => r.disposition === "OMIT_EXACT_FIXTURE").map(r => r.path));
  const payload = review.files.filter(row => !omitted.has(row.path));
  const nativeFiles = payload.map(row => ({ ...row, path: "hub/" + row.path }));
  const nativeLinks = review.links.map(row => ({ ...row, path: "hub/" + row.path }));
  const nativePaths = new Map(nativeFiles.map(row => [row.path, row.sha256]));
  for (const link of nativeLinks) {
    const manifest = path.posix.normalize(path.posix.join(path.posix.dirname(link.path), link.target, "package.json"));
    insist(manifest.startsWith("hub/") && nativePaths.get(manifest) === link.targetManifestSha256,
      "PROTOTYPE_LINK_TARGET_NOT_IN_PAYLOAD");
  }
  return { schema: "gp.source-only.isolated-native-prototype-review.v1",
    inputInventorySha256: digest(review), policySha256: options.policySha256,
    scopeSha256: policy.scopeSha256, rootLockSha256: scope.rootLockSha256,
    files: nativeFiles, links: nativeLinks, directories: review.directories.map(p => "hub/" + p),
    omittedFixtures: dispositions.filter(r => omitted.has(r.path)),
    retainedDelimiterFiles: dispositions.filter(r => !omitted.has(r.path)),
    excludedInstallerMetadata: review.excludedInstallerMetadata,
    contentPolicyAppliedForPrototypeOnly: true, inputModified: false, payloadExecuted: false,
    sourceBuildBindingVerified: false, dependencyClosureVerified: false,
    nativeConsumerCompatible: false, productionAuthorized: false, releaseReady: false };
}

export function assembleIsolatedNativePrototype(options, scope = isolatedContentScope(),
  { beforeReverify = () => {} } = {}) {
  insist(options && Object.keys(options).every(k => ["inputRoot", "policyFile", "policySha256",
    "reviewFile", "reviewSha256", "output", "executionConsent"].includes(k)), "UNSUPPORTED_PROTOTYPE_OPTION");
  insist(options.executionConsent === PROTOTYPE_CONSENT, "SEPARATE_PROTOTYPE_CONSENT_REQUIRED");
  const input = directory(options.inputRoot);
  const reviewOptions = { inputRoot: input, policyFile: options.policyFile, policySha256: options.policySha256 };
  insist(path.isAbsolute(options.reviewFile ?? "") && !within(input, options.reviewFile),
    "EXTERNAL_PROTOTYPE_REVIEW_REQUIRED");
  const reviewed = json(options.reviewFile, options.reviewSha256).value;
  insist(isDeepStrictEqual(reviewIsolatedNativePrototype(reviewOptions, scope), reviewed),
    "EXACT_PROTOTYPE_REVIEW_REQUIRED");
  insist(typeof options.output === "string" && path.isAbsolute(options.output), "FRESH_PROTOTYPE_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  insist(!within(input, output) && !within(output, input) &&
    !within(output, options.policyFile) && !within(output, options.reviewFile), "SEPARATE_PROTOTYPE_OUTPUT_REQUIRED");
  directory(path.dirname(output));
  insist(fs.statSync(path.dirname(output)).uid === process.getuid(), "OWNED_PROTOTYPE_PARENT_REQUIRED");
  fs.mkdirSync(output, { mode: 0o700 });
  const receipt = path.join(output, "prototype-receipt.json");
  const fd = fs.openSync(receipt, fs.constants.O_CREAT | fs.constants.O_EXCL |
    fs.constants.O_WRONLY | fs.constants.O_NOFOLLOW, 0o600);
  const report = { schema: "gp.source-only.isolated-native-prototype.v1",
    status: "STARTED_PRESERVE_OUTPUT", reviewSha256: options.reviewSha256,
    inputModified: false, payloadExecuted: false, nativeConsumerCompatible: false,
    productionAuthorized: false, releaseReady: false };
  const record = () => {
    const opened = fs.fstatSync(fd), current = fs.lstatSync(receipt);
    insist(current.isFile() && opened.ino === current.ino && opened.dev === current.dev &&
      opened.nlink === 1 && current.uid === process.getuid(), "PROTOTYPE_RECEIPT_REPLACED");
    const bytes = Buffer.from(JSON.stringify(report, null, 2) + "\n");
    fs.writeSync(fd, bytes, 0, bytes.length, 0); fs.ftruncateSync(fd, bytes.length); fs.fsyncSync(fd);
  };
  try {
    record();
    fs.mkdirSync(path.join(output, "hub"), { mode: 0o700 });
    for (const dir of reviewed.directories) fs.mkdirSync(path.join(output, dir), { recursive: true, mode: 0o700 });
    copyRows(input, path.join(output, "hub"), reviewed.files.map(row => ({ ...row, path: row.path.slice(4) })));
    for (const link of reviewed.links) fs.symlinkSync(link.target, path.join(output, link.path));
    beforeReverify();
    insist(isDeepStrictEqual(json(options.reviewFile, options.reviewSha256).value, reviewed) &&
      isDeepStrictEqual(reviewIsolatedNativePrototype(reviewOptions, scope), reviewed), "PROTOTYPE_INPUT_DRIFT");
    const foundFiles = [], foundLinks = [], foundDirs = [];
    function walk(rel) {
      for (const name of fs.readdirSync(path.join(output, rel)).sort()) {
        const next = rel + "/" + name, file = path.join(output, next), st = fs.lstatSync(file);
        if (st.isSymbolicLink()) foundLinks.push({ path: next, target: fs.readlinkSync(file) });
        else if (st.isDirectory()) { directory(file); foundDirs.push(next); walk(next); }
        else {
          insist(st.nlink === 1, "PROTOTYPE_OUTPUT_HARDLINK");
          const item = read(file);
          foundFiles.push({ path: next, size: item.bytes.length, sha256: item.sha256, mode: item.mode });
        }
      }
    }
    walk("hub");
    insist(isDeepStrictEqual(foundFiles, reviewed.files) &&
      isDeepStrictEqual(foundDirs, reviewed.directories) &&
      isDeepStrictEqual(foundLinks, reviewed.links.map(({ path, target }) => ({ path, target }))) &&
      isDeepStrictEqual(fs.readdirSync(output).sort(), ["hub", "prototype-receipt.json"]),
    "PROTOTYPE_OUTPUT_DRIFT");
    report.status = "EXACT_SOURCE_PROTOTYPE_CREATED_NOT_NATIVE_ADMITTED";
    report.outputInventorySha256 = digest({ files: reviewed.files, links: reviewed.links });
    record();
    return report;
  } catch (error) {
    report.status = "STOPPED_PRESERVE_OUTPUT";
    report.reason = /^[A-Z0-9_]+$/.test(error.message) ? error.message : "PROTOTYPE_FAILED";
    try { record(); } catch { throw Error("PROTOTYPE_RECEIPT_FAILED_PRESERVE_OUTPUT"); }
    throw Error(report.reason);
  } finally { fs.closeSync(fd); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.error("SOURCE_ONLY_PROTOTYPE_NO_NATIVE_CLI");
  process.exitCode = 1;
}
