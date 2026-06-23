// ─── Drift guard: the EMBEDDED offline verifiers match their source of truth ──
//
// The audit-pack download (legalVerifyBundle.buildAuditPackArchive) ships copies
// of verify-bundle.html and verify-bundle.mjs INSIDE the .zip so an auditor can
// verify with zero repo access. To survive esbuild bundling and any deployment
// file layout, those copies are EMBEDDED as string constants
// (legalVerifyVerifierAssets.generated.ts), generated from the verified-legal-ai
// source files by `pnpm --filter @workspace/api-server run gen:verifier-assets`.
//
// If someone edits either verifier without re-running the generator, the shipped
// archive would carry a STALE verifier — the exact silent-drift failure this
// suite exists to prevent. It fails loudly with a re-generate instruction.

import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  VERIFY_BUNDLE_HTML,
  VERIFY_BUNDLE_MJS,
  VERIFY_BUNDLE_HTML_SHA256,
  VERIFY_BUNDLE_MJS_SHA256,
} from "./legalVerifyVerifierAssets.generated.js";

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACT = resolve(here, "../../../verified-legal-ai");
const HTML_SRC = resolve(ARTIFACT, "public/verify-bundle.html");
const MJS_SRC = resolve(ARTIFACT, "scripts/verify-bundle.mjs");
const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

const REGEN = "Run `pnpm --filter @workspace/api-server run gen:verifier-assets` to refresh the embedded copies.";

describe("embedded offline-verifier assets stay byte-identical to their source", () => {
  it("VERIFY_BUNDLE_HTML matches public/verify-bundle.html", () => {
    const src = readFileSync(HTML_SRC, "utf8");
    expect(VERIFY_BUNDLE_HTML, REGEN).toBe(src);
  });

  it("VERIFY_BUNDLE_MJS matches scripts/verify-bundle.mjs", () => {
    const src = readFileSync(MJS_SRC, "utf8");
    expect(VERIFY_BUNDLE_MJS, REGEN).toBe(src);
  });

  it("published sha256 sidecars match the embedded contents", () => {
    expect(VERIFY_BUNDLE_HTML_SHA256).toBe(sha256(VERIFY_BUNDLE_HTML));
    expect(VERIFY_BUNDLE_MJS_SHA256).toBe(sha256(VERIFY_BUNDLE_MJS));
  });
});
