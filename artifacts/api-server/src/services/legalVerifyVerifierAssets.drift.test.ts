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
import {
  VERIFIER_HASHES_PUBLIC_KEY_PEM,
  VERIFIER_HASHES_KEY_ID,
  VERIFIER_HASHES_SIGNATURE_B64,
} from "./legalVerifyVerifierSignature.generated.js";
import { verifyVerifierHashesSignature } from "./legalVerifyVerifierSigning.js";
import { createPublicKey } from "node:crypto";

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

const RESIGN =
  "Run `pnpm --filter @workspace/api-server run gen:verifier-signature` to re-sign " +
  "the verifier hashes (needs VERIFIER_HASHES_SIGNING_KEY in the dev environment).";

describe("the committed detached signature still covers the current verifier hashes", () => {
  const entries = [
    { file: "verify-bundle.html", sha256: VERIFY_BUNDLE_HTML_SHA256 },
    { file: "verify-bundle.mjs", sha256: VERIFY_BUNDLE_MJS_SHA256 },
  ];

  it("the ed25519 signature verifies against the published public key", () => {
    expect(
      verifyVerifierHashesSignature(entries, VERIFIER_HASHES_SIGNATURE_B64, VERIFIER_HASHES_PUBLIC_KEY_PEM),
      RESIGN,
    ).toBe(true);
  });

  it("the published key id is the sha256 of the public key's SPKI DER", () => {
    const der = createPublicKey(VERIFIER_HASHES_PUBLIC_KEY_PEM).export({ type: "spki", format: "der" });
    expect(VERIFIER_HASHES_KEY_ID).toBe(createHash("sha256").update(der).digest("hex"));
  });

  it("the committed static public key .pem matches the embedded constant", () => {
    const PUB_PEM = resolve(ARTIFACT, "public/verifier-signing-key.pub.pem");
    expect(readFileSync(PUB_PEM, "utf8")).toBe(VERIFIER_HASHES_PUBLIC_KEY_PEM);
  });

  it("a tampered hash list does NOT verify under the same signature", () => {
    const tampered = [
      { file: "verify-bundle.html", sha256: "0".repeat(64) },
      { file: "verify-bundle.mjs", sha256: VERIFY_BUNDLE_MJS_SHA256 },
    ];
    expect(
      verifyVerifierHashesSignature(tampered, VERIFIER_HASHES_SIGNATURE_B64, VERIFIER_HASHES_PUBLIC_KEY_PEM),
    ).toBe(false);
  });
});
