// Source-only candidate engine. Trusted callers supply scope; this is not host authorization.
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { hash, insist, relative, within, directory, read, json, copyRows, LIMIT } from "./production-dependency-inputs.mjs";

export const APPROVAL = "OPERATOR_APPROVED_EXACT_DEPENDENCY_CONTENT_COPY_POLICY";
export const CONSENT = "EXPLICIT_SINGLE_FRESH_DEPENDENCY_COPY";
export const canonical = value => JSON.stringify(sortKeys(value));
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.keys(value).sort().map(k => [k, sortKeys(value[k])]));
  return value;
}
const digest = value => hash(Buffer.from(canonical(value)));
const markerCount = bytes => {
  let count = 0;
  for (const _ of bytes.toString("latin1").matchAll(/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/g)) {
    insist(++count <= 1024, "PRIVATE_MARKER_COUNT_LIMIT");
  }
  return count;
};
const metadata = new Set([".modules.yaml", ".pnpm/lock.yaml"]);

export function copyPolicy(scope) {
  return {
    schema: "gp.reviewed-dependency-content-copy-policy.v1",
    approval: "NOT_GRANTED", executionAuthorized: false,
    sourceCommit: scope.sourceCommit, buildReceiptSha256: scope.buildReceiptSha256,
    provenanceEvidenceSha256: scope.evidenceSha256,
    scopeSha256: digest(scope.rules),
    retainedDelimiterFiles: scope.rules.filter(r => r.disposition === "RETAIN_EXACT_DELIMITER_FILE").length,
    omittedFixtureFiles: scope.rules.filter(r => r.disposition === "OMIT_EXACT_PUBLIC_FIXTURE").length,
    fixtureOmissionBasis: "PUBLIC_EXPORT_AND_LITERAL_REFERENCE_REVIEW_NOT_RUNTIME_CLOSURE",
    preparationBlocker: scope.preparationBlocker ?? null,
    dependencyClosure: "NOT_QUALIFIED", nativeCompatibility: "NOT_QUALIFIED", releaseReady: false,
  };
}

function checkedScope(scope) {
  insist(scope && Array.isArray(scope.rules) && scope.rules.length > 0 &&
    scope.rules.length <= 1000, "EXACT_CONTENT_SCOPE_REQUIRED");
  const seen = new Set();
  for (const r of scope.rules) {
    relative(r.path); relative(r.manifestPath);
    const folded = r.path.normalize("NFC").toLowerCase();
    insist(!seen.has(folded) && /^[a-f0-9]{64}$/.test(r.sha256) &&
      /^[a-f0-9]{64}$/.test(r.manifestSha256) && Number.isSafeInteger(r.size) &&
      r.size > 0 && r.size <= LIMIT.file && Number.isSafeInteger(r.markerCount) &&
      r.markerCount > 0 && typeof r.packageName === "string" && typeof r.packageVersion === "string" &&
      r.path.startsWith(r.packageName + "/") && r.manifestPath === r.packageName + "/package.json" &&
      ["RETAIN_EXACT_DELIMITER_FILE", "OMIT_EXACT_PUBLIC_FIXTURE"].includes(r.disposition),
    "INVALID_CONTENT_SCOPE");
    seen.add(folded);
  }
}

function checkedPolicy(scope, file, pin, active) {
  checkedScope(scope);
  let value;
  try { value = json(file, pin, 1024 * 1024).value; }
  catch (error) {
    throw Error(/^[A-Z0-9_]+$/.test(error.message) ? error.message : "CONTENT_POLICY_INVALID");
  }
  const expected = copyPolicy(scope);
  insist(isDeepStrictEqual(value, expected) ||
    isDeepStrictEqual(value, { ...expected, approval: APPROVAL }), "CONTENT_POLICY_SCOPE_MISMATCH");
  insist(!active || value.approval === APPROVAL, "CONTENT_POLICY_NOT_APPROVED");
  return value;
}

// Broad marker refusal remains the default. Only complete, exact scoped files differ.
function scan(root, scope, stage, output = false) {
  directory(root); directory(stage);
  const rules = new Map(scope.rules.map(r => [r.path, r]));
  const seen = new Set(), names = new Set(), files = [], excluded = [], matches = [];
  let entries = 0, bytes = 0;
  function walk(parent, prefix = "") {
    for (const name of fs.readdirSync(parent).sort()) {
      const rel = relative(prefix + name), file = path.join(root, rel);
      insist(++entries <= LIMIT.entries, "TREE_ENTRY_LIMIT");
      const folded = rel.normalize("NFC").toLowerCase();
      insist(!names.has(folded), "TREE_NAME_COLLISION"); names.add(folded);
      insist(!rel.split("/").some(p => /^(?:\.git|\.ssh|\.aws|\.gnupg|\.env(?:\..*)?)$/i.test(p)) &&
        !/\.(?:p12|pfx|keychain(?:-db)?)$/i.test(rel), "PRIVATE_TREE_INPUT_REFUSED");
      const st = fs.lstatSync(file);
      insist(!st.isSymbolicLink(), "TREE_LINK_REFUSED");
      if (st.isDirectory()) { directory(file); walk(file, rel + "/"); continue; }
      const item = read(file);
      bytes += item.bytes.length; insist(bytes <= LIMIT.total, "TREE_BYTE_LIMIT");
      const count = markerCount(item.bytes), rule = rules.get(rel);
      if (rule) {
        insist(!(output && rule.disposition === "OMIT_EXACT_PUBLIC_FIXTURE"), "OMITTED_FIXTURE_REAPPEARED");
        insist(item.sha256 === rule.sha256 && item.bytes.length === rule.size &&
          count === rule.markerCount, "SCOPED_CONTENT_FILE_DRIFT");
        const manifest = read(path.join(root, rule.manifestPath), 2 * 1024 ** 2);
        insist(manifest.sha256 === rule.manifestSha256, "SCOPED_PACKAGE_MANIFEST_DRIFT");
        let pkg;
        try { pkg = JSON.parse(manifest.bytes); }
        catch { throw Error("SCOPED_PACKAGE_MANIFEST_INVALID"); }
        insist(pkg.name === rule.packageName && pkg.version === rule.packageVersion,
          "SCOPED_PACKAGE_IDENTITY_MISMATCH");
        seen.add(rel);
        matches.push({ path: rel, sha256: item.sha256, size: item.bytes.length,
          markerCount: count, disposition: rule.disposition });
      } else insist(count === 0, "UNREVIEWED_PRIVATE_KEY_MARKER_REFUSED");
      insist(!rel.startsWith(".pnpm/") || metadata.has(rel), "UNEXPECTED_VIRTUAL_STORE_LAYOUT");
      if (rel.startsWith(".bin/")) insist(!item.bytes.includes(Buffer.from(stage)),
        "NON_RELOCATABLE_EXECUTABLE_SHIM");
      const row = { path: rel, size: item.bytes.length, sha256: item.sha256, mode: item.mode };
      if (metadata.has(rel) || rule?.disposition === "OMIT_EXACT_PUBLIC_FIXTURE") excluded.push(row);
      else files.push(row);
    }
  }
  walk(root);
  insist(scope.rules.filter(r => !output || r.disposition === "RETAIN_EXACT_DELIMITER_FILE")
    .every(r => seen.has(r.path)), "SCOPED_CONTENT_FILE_MISSING");
  return { files, excluded, matches, bytes, entries };
}

function inputs(options, scope, active) {
  const allowed = ["inputRoot", "preparationRoot", "policyFile", "policySha256",
    ...(active ? ["output", "executionConsent"] : [])];
  insist(options && Object.keys(options).every(key => allowed.includes(key)),
    "UNSUPPORTED_CONTENT_COPY_OPTION");
  const policy = checkedPolicy(scope, options.policyFile, options.policySha256, active);
  insist(!active || !scope.preparationBlocker, scope.preparationBlocker);
  const stage = directory(options.preparationRoot), input = directory(options.inputRoot);
  insist(input === path.join(stage, "deployment/node_modules"), "EXACT_DEPLOYMENT_LAYOUT_REQUIRED");
  insist(!within(input, path.resolve(options.policyFile)), "POLICY_OUTSIDE_DEPLOYMENT_REQUIRED");
  return { policy, stage, input, scan: scan(input, scope, stage) };
}

export function reviewContentCopy(options, scope) {
  const before = inputs(options, scope, false);
  return { schema: "gp.dependency-content-copy-review.v1",
    status: "SOURCE_REPAIR_REVIEW_ONLY_NOT_EXECUTED",
    preparationBlocker: scope.preparationBlocker ?? null,
    policyApproved: before.policy.approval === APPROVAL,
    inputInventorySha256: digest({ files: before.scan.files, excluded: before.scan.excluded }),
    fileCount: before.scan.files.length, byteCount: before.scan.bytes,
    scopedDispositions: before.scan.matches, excludedInstallerMetadata:
      before.scan.excluded.filter(r => metadata.has(r.path)),
    sourceModified: false, outputWritten: false, applicationExecuted: false,
    sourceBuildBindingVerified: false,
    dependencyClosure: "NOT_QUALIFIED", nativeCompatibility: "NOT_QUALIFIED", releaseReady: false };
}

// No CLI or native handoff is provided. Tests use disposable synthetic scopes only.
export function prepareContentCopy(options, scope, { beforeReverify = () => {} } = {}) {
  insist(options?.executionConsent === CONSENT, "SEPARATE_FRESH_COPY_EXECUTION_CONSENT_REQUIRED");
  const before = inputs(options, scope, true);
  insist(typeof options.output === "string" && path.isAbsolute(options.output), "NEW_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  directory(path.dirname(output));
  insist(fs.statSync(path.dirname(output)).uid === process.getuid(), "OWNED_OUTPUT_PARENT_REQUIRED");
  insist(!within(before.stage, output) && !within(output, before.stage) &&
    !within(output, path.resolve(options.policyFile)), "SEPARATE_OUTPUT_REQUIRED");
  fs.mkdirSync(output, { mode: 0o700 }); // Exclusive: never resume, replace or delete.
  const receipt = path.join(output, "content-copy-receipt.json");
  const report = { schema: "gp.dependency-content-copy.v1",
    status: "CONTENT_COPY_STARTED_PRESERVE_OUTPUT", policySha256: options.policySha256,
    scopeSha256: digest(scope.rules), provenanceEvidenceSha256: scope.evidenceSha256,
    inputInventorySha256: digest({ files: before.scan.files, excluded: before.scan.excluded }),
    scopeSourceCommit: scope.sourceCommit, scopeBuildReceiptSha256: scope.buildReceiptSha256,
    sourceBuildBindingVerified: false, originalInputReverification: "NOT_YET_VERIFIED",
    fixtureOmissionBasis: before.policy.fixtureOmissionBasis,
    sourceModified: false, packageManagerExecuted: false, applicationExecuted: false,
    servicesChanged: false, installed: false, signingPerformed: false, published: false,
    dependencyClosure: "NOT_QUALIFIED", nativeCompatibility: "NOT_QUALIFIED", releaseReady: false };
  const record = () => {
    const fd = fs.openSync(receipt, fs.constants.O_WRONLY | fs.constants.O_CREAT |
      fs.constants.O_TRUNC | fs.constants.O_NOFOLLOW, 0o600);
    try { fs.writeFileSync(fd, canonical(report) + "\n"); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
  };
  try {
    record();
    const target = path.join(output, "node_modules");
    fs.mkdirSync(target, { mode: 0o700 });
    copyRows(before.input, target, before.scan.files);
    beforeReverify();
    const after = inputs(options, scope, true), delivered = scan(target, scope, before.stage, true);
    insist(isDeepStrictEqual(after.scan, before.scan), "CONTENT_COPY_SOURCE_DRIFT");
    insist(isDeepStrictEqual(after.policy, before.policy), "CONTENT_COPY_POLICY_DRIFT");
    insist(digest(scope.rules) === report.scopeSha256, "CONTENT_COPY_SCOPE_DRIFT");
    insist(isDeepStrictEqual(delivered.files, before.scan.files) &&
      delivered.excluded.length === 0, "CONTENT_COPY_OUTPUT_DRIFT");
    const transformation = {
      schema: "gp.exact-public-fixture-copy-omission.v1",
      policySha256: options.policySha256, scopeSha256: report.scopeSha256,
      inputInventorySha256: report.inputInventorySha256,
      outputInventorySha256: digest(delivered.files),
      omittedFixtureFiles: before.scan.excluded.filter(r => !metadata.has(r.path)),
      excludedInstallerMetadata: before.scan.excluded.filter(r => metadata.has(r.path)),
      retainedScopedFiles: before.scan.matches.filter(r => r.disposition === "RETAIN_EXACT_DELIMITER_FILE"),
      originalInputReverification: "PASS", inputModified: false,
      basis: "EXACT_BYTES_AND_REVIEWED_POLICY_NOT_RUNTIME_COMPATIBILITY_OR_SIGNATURE",
    };
    const data = Buffer.from(canonical(transformation) + "\n");
    fs.writeFileSync(path.join(output, "fixture-copy-transformation.json"), data, { flag: "wx", mode: 0o600 });
    report.transformationSha256 = hash(data);
    report.outputInventorySha256 = transformation.outputInventorySha256;
    report.omittedFixtureFileCount = transformation.omittedFixtureFiles.length;
    report.originalInputReverification = "PASS";
    report.status = "CONTENT_COPY_CANDIDATE_CREATED_NOT_QUALIFIED";
    record();
    return report;
  } catch (error) {
    report.status = "CONTENT_COPY_STOPPED_PRESERVE_OUTPUT";
    report.reason = /^[A-Z0-9_]+$/.test(error.message) ? error.message : "CONTENT_COPY_FAILED";
    try { record(); } catch { throw Error("CONTENT_COPY_RECEIPT_WRITE_FAILED_PRESERVE_OUTPUT"); }
    throw error;
  }
}
