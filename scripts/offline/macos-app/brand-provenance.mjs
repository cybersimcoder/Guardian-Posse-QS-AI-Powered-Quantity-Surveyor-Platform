/**
 * Brand file provenance: does brands/<id>.json match a recorded Governance
 * WhiteLabel export?
 *
 * When a workspace superuser exports an App Store brand file, the WhiteLabel
 * console writes an `app_store_brand_exported` audit entry holding the SHA-256
 * of the exact file bytes, and offers an export record (a copy of that entry)
 * to download next to the brand file. This module compares the brand file on
 * disk against that record (or against a SHA-256 the owner copied from the
 * console) so a hand-edited file is caught before packaging.
 *
 * This is a build tool only; it is never packaged into the app. A match is an
 * administrative Guardian Posse check. It is not Apple TestFlight or App Review
 * acceptance, and this tool cannot read the audit log itself, so the record's
 * audit entry should still be confirmed in the workspace's governance log.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const RECORD_KIND = "guardian-posse.app-store-brand-export-record";
export const RECORD_DIR = "brand-exports";

export const PROVENANCE = Object.freeze({
  MATCHED: "MATCHED",               // file bytes match the supplied export record / hash
  UNMATCHED: "UNMATCHED",           // nothing to compare against; NOT confirmed as an approved export
  EDITED: "EDITED",                 // a record/hash was supplied and the file differs from it
  INVALID_RECORD: "INVALID_RECORD", // the supplied record is unreadable or does not describe this brand
});

const SHA256 = /^[0-9a-f]{64}$/;

export const sha256Hex = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Read `--name <value>` from argv; undefined when absent. Throws when the value is missing. */
function option(argv, name) {
  const index = argv.indexOf(name);
  if (index < 0) return undefined;
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`Pass a value after ${name}.`);
  return value;
}

/** Parse the optional provenance arguments shared by mas-build.mjs and release-flow.mjs. */
export function provenanceArgs(argv) {
  const recordPath = option(argv, "--export-record");
  const expectedSha256 = option(argv, "--export-sha256");
  if (expectedSha256 !== undefined && !SHA256.test(expectedSha256.toLowerCase())) {
    throw new Error("--export-sha256 must be the 64-character SHA-256 shown in the WhiteLabel console.");
  }
  return { recordPath, expectedSha256: expectedSha256?.toLowerCase() };
}

/** Validate an export record object against the brand id. Returns a list of plain-English problems. */
export function recordProblems(record, id) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return ["The export record must be a JSON object."];
  const problems = [];
  if (record.kind !== RECORD_KIND) problems.push(`The export record's kind must be "${RECORD_KIND}".`);
  if (typeof record.brandSha256 !== "string" || !SHA256.test(record.brandSha256)) problems.push("The export record has no valid brandSha256.");
  if (record.workspace !== id) problems.push(`The export record is for workspace "${record.workspace}", not brand "${id}".`);
  if (record.fileName !== `${id}.json`) problems.push(`The export record is for file "${record.fileName}", not ${id}.json.`);
  if (record.appleAcceptance !== false) problems.push("The export record must state appleAcceptance: false.");
  return problems;
}

/**
 * Pure comparison so every branch can be tested.
 * @param {object} input
 * @param {string} input.id                brand id
 * @param {Buffer|string} input.brandBytes exact bytes of brands/<id>.json
 * @param {object|null} [input.record]     parsed export record, if supplied
 * @param {string|null} [input.recordError] why a supplied record could not be read
 * @param {string|null} [input.recordSource] where the record came from (for messages)
 * @param {string|null} [input.expectedSha256] SHA-256 copied from the console, if supplied
 */
export function checkBrandProvenance({ id, brandBytes, record = null, recordError = null, recordSource = null, expectedSha256 = null }) {
  const sha256 = sha256Hex(brandBytes);
  const base = { sha256, auditEntryId: null, workspace: null };
  if (recordError) {
    return { ...base, state: PROVENANCE.INVALID_RECORD, detail: `The export record${recordSource ? ` ${recordSource}` : ""} could not be read: ${recordError}` };
  }
  if (record) {
    const problems = recordProblems(record, id);
    if (problems.length) return { ...base, state: PROVENANCE.INVALID_RECORD, detail: problems.join(" ") };
  }
  if (!record && !expectedSha256) {
    return { ...base, state: PROVENANCE.UNMATCHED,
      detail: `No WhiteLabel export record was supplied, so brands/${id}.json is NOT confirmed as an export from an approved workspace (file SHA-256 ${sha256}).` };
  }
  const mismatches = [];
  if (record && record.brandSha256 !== sha256) mismatches.push(`export record SHA-256 ${record.brandSha256}`);
  if (expectedSha256 && expectedSha256 !== sha256) mismatches.push(`supplied SHA-256 ${expectedSha256}`);
  if (mismatches.length) {
    return { ...base, state: PROVENANCE.EDITED,
      detail: `brands/${id}.json has SHA-256 ${sha256}, which does not match the ${mismatches.join(" or the ")}. The file was edited after export or is not the exported file.` };
  }
  if (record) {
    const entry = record.auditEntryId ?? "(unknown)";
    return { ...base, state: PROVENANCE.MATCHED, auditEntryId: record.auditEntryId ?? null, workspace: record.workspace,
      detail: `brands/${id}.json is byte-identical to WhiteLabel export audit entry ${entry} for workspace "${record.workspace}"${record.exportedAt ? ` (exported ${record.exportedAt})` : ""}. This tool cannot read the audit log; confirm entry ${entry} in the workspace's governance log. Administrative check only, not Apple acceptance.` };
  }
  return { ...base, state: PROVENANCE.MATCHED,
    detail: `brands/${id}.json matches the SHA-256 you supplied. Confirm that hash against the app_store_brand_exported entry in the workspace's governance log. Administrative check only, not Apple acceptance.` };
}

/**
 * Read the brand file and its export record from disk, then compare.
 * The record comes from --export-record <path>, otherwise brand-exports/<id>.json when present.
 */
export function brandProvenance(id, { recordPath, expectedSha256 } = {}, { dir = here } = {}) {
  const brandFile = path.join(dir, "brands", `${id}.json`);
  if (!fs.existsSync(brandFile)) throw new Error(`No brand file at brands/${id}.json.`);
  const brandBytes = fs.readFileSync(brandFile);
  const defaultRecord = path.join(dir, RECORD_DIR, `${id}.json`);
  const source = recordPath ? path.resolve(recordPath) : fs.existsSync(defaultRecord) ? defaultRecord : null;
  let record = null;
  let recordError = null;
  if (source) {
    try { record = JSON.parse(fs.readFileSync(source, "utf8")); } catch (error) { recordError = error.message; }
  }
  const recordSource = source ? path.relative(dir, source) || source : null;
  return { ...checkBrandProvenance({ id, brandBytes, record, recordError, recordSource, expectedSha256 }), recordSource };
}
