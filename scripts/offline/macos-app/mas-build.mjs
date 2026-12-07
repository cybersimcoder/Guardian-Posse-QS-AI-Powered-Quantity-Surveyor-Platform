#!/usr/bin/env node
/**
 * Build the Mac App Store client for one white-label brand.
 *
 *   node mas-build.mjs --brand guardian-posse          stage brand, run full gate, build (owner's Mac)
 *   node mas-build.mjs --brand guardian-posse --stage-only   only copy the brand into mas-client/brand.json
 *   node mas-build.mjs --brand acme --export-record ~/Downloads/acme.export-record.json
 *   node mas-build.mjs --brand acme --export-sha256 <64 hex characters from the WhiteLabel console>
 *
 * Provenance (optional): before staging, the brand file's SHA-256 is compared
 * with a Governance WhiteLabel export record (--export-record, or
 * brand-exports/<id>.json when present) or a hash copied from the console
 * (--export-sha256). A file that differs is blocked as edited; with nothing to
 * compare against it is labelled NOT MATCHED, never approved. This check is
 * administrative and never marks an Apple step done.
 *
 * The client code is shared by every brand. Only brands/<id>.json differs:
 * product name, company, assistant name, bundle ID, hosted address, accent color.
 * This script is a build tool; it is never packaged into the app.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { masSourceFailures, masSigningFailures } from "./mas-gate.mjs";
import { brandProvenance, provenanceArgs, PROVENANCE } from "./brand-provenance.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { readBrandFile } = createRequire(import.meta.url)("./mas-client/brand.cjs");
export const DEFAULT_BRAND = "guardian-posse";

export function brandArg(argv) {
  const index = argv.indexOf("--brand");
  const value = index >= 0 ? argv[index + 1] : DEFAULT_BRAND;
  if (!value || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(value)) throw new Error("Pass --brand <id>, where brands/<id>.json exists.");
  return value;
}

/** Validate brands/<id>.json and copy it, byte for byte, to mas-client/brand.json (copy: false only validates). */
export function stageBrand(id, { dir = here, copy = true } = {}) {
  const source = path.join(dir, "brands", `${id}.json`);
  if (!fs.existsSync(source)) throw new Error(`No brand file at brands/${id}.json.`);
  const brand = readBrandFile(source);
  if (brand.id !== id) throw new Error(`brands/${id}.json has id "${brand.id}"; the file name and id must match.`);
  if (copy) fs.copyFileSync(source, path.join(dir, "mas-client", "brand.json"));
  return brand;
}

/** One line describing the brand file's WhiteLabel export provenance. */
export function provenanceLine(provenance) {
  const label = provenance.state === PROVENANCE.MATCHED ? "MATCHES WHITELABEL EXPORT"
    : provenance.state === PROVENANCE.UNMATCHED ? "NOT MATCHED TO A WHITELABEL EXPORT"
    : provenance.state === PROVENANCE.EDITED ? "EDITED SINCE EXPORT" : "EXPORT RECORD INVALID";
  return `Brand provenance: ${label} — ${provenance.detail}`;
}

/** electron-builder overrides that apply the brand's bundle ID and name. */
export function builderArgs(brand) {
  return [
    "--mac", "mas", "--arm64",
    "--config", "electron-builder.mas.json",
    `-c.appId=${brand.appId}`,
    `-c.productName=${brand.productName}`,
    "--publish", "never",
  ];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const id = brandArg(process.argv);
    const provenance = brandProvenance(id, provenanceArgs(process.argv));
    if (provenance.state === PROVENANCE.EDITED || provenance.state === PROVENANCE.INVALID_RECORD) {
      throw new Error(`${provenanceLine(provenance)}\nThe brand was not staged. Export the brand file again from the WhiteLabel console, or correct the record.`);
    }
    console.log(provenanceLine(provenance));
    const brand = stageBrand(id);
    console.log(`Brand staged: ${brand.productName} (${brand.appId}) → ${brand.hostedUrl}`);
    if (process.argv.includes("--stage-only")) process.exit(0);
    const failures = [...masSourceFailures(), ...masSigningFailures()];
    if (failures.length) {
      console.error("BLOCKED — Mac App Store client build is not allowed:");
      for (const failure of failures) console.error(` - ${failure}`);
      process.exit(1);
    }
    const result = spawnSync("npx", ["electron-builder", ...builderArgs(brand)], { cwd: here, stdio: "inherit" });
    process.exit(result.status ?? 1);
  } catch (error) {
    console.error(`BLOCKED — ${error.message}`);
    process.exit(1);
  }
}
