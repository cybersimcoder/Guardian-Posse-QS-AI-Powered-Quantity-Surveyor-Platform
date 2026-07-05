// ─── Drift guard: the /legal-verify/verifier-hashes surface matches disk ──────
//
// The /legal-verify/verifier-hashes endpoint publishes canonical sha256 hashes
// and byte lengths for the two offline verifiers so auditors can confirm the
// files they downloaded were not doctored. Those published values are derived
// from embedded string constants in legalVerifyVerifierAssets.generated.ts,
// which are themselves generated from the source files on disk.
//
// This suite re-derives sha256 + byte length directly from the SOURCE FILES on
// disk and asserts they equal what the endpoint would serve. It fails loudly if
// either verifier file is edited without regenerating the published hashes.
//
// If this test fails, run:
//   pnpm --filter @workspace/api-server run gen:verifier-assets
// (then re-sign if needed: pnpm --filter @workspace/api-server run gen:verifier-signature)

import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  VERIFY_BUNDLE_HTML,
  VERIFY_BUNDLE_HTML_SHA256,
  VERIFY_BUNDLE_MJS,
  VERIFY_BUNDLE_MJS_SHA256,
} from "./legalVerifyVerifierAssets.generated.js";

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACT = resolve(here, "../../../verified-legal-ai");

const HTML_DISK = resolve(ARTIFACT, "public/verify-bundle.html");
const MJS_DISK = resolve(ARTIFACT, "scripts/verify-bundle.mjs");

const REGEN =
  "Run `pnpm --filter @workspace/api-server run gen:verifier-assets` " +
  "(and then gen:verifier-signature) to refresh the published hashes.";

const sha256hex = (s: string) =>
  createHash("sha256").update(s, "utf8").digest("hex");

describe("/legal-verify/verifier-hashes endpoint values match real disk files", () => {
  it("published sha256 for verify-bundle.html matches the file on disk", () => {
    const disk = readFileSync(HTML_DISK, "utf8");
    expect(sha256hex(disk), REGEN).toBe(VERIFY_BUNDLE_HTML_SHA256);
  });

  it("published byte length for verify-bundle.html matches the file on disk", () => {
    const disk = readFileSync(HTML_DISK, "utf8");
    expect(Buffer.byteLength(disk, "utf8"), REGEN).toBe(
      Buffer.byteLength(VERIFY_BUNDLE_HTML, "utf8"),
    );
  });

  it("published sha256 for verify-bundle.mjs matches the file on disk", () => {
    const disk = readFileSync(MJS_DISK, "utf8");
    expect(sha256hex(disk), REGEN).toBe(VERIFY_BUNDLE_MJS_SHA256);
  });

  it("published byte length for verify-bundle.mjs matches the file on disk", () => {
    const disk = readFileSync(MJS_DISK, "utf8");
    expect(Buffer.byteLength(disk, "utf8"), REGEN).toBe(
      Buffer.byteLength(VERIFY_BUNDLE_MJS, "utf8"),
    );
  });
});
