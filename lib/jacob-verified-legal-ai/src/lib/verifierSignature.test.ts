// ─── Drift guard: the browser signature mirror tracks the server signer ───────
//
// The /verify page verifies the published ed25519 signature in-browser by
// rebuilding the canonical signed message in `verifierSignature.ts`. That builder
// is a HAND-COPIED mirror of the server's `buildVerifierHashesSigningMessage`
// (artifacts/api-server/src/services/legalVerifyVerifierSigning.ts). If either
// side changes the message construction (a domain tag, the sort, the lowercasing,
// a trailing newline), the browser "Verify signature now" button would silently
// start returning FAIL/unsupported on a perfectly valid signature — with nothing
// to flag the regression.
//
// This suite imports BOTH builders and asserts they produce byte-identical
// output for representative inputs (including unsorted entries and mixed-case
// hex), then proves the end-to-end Web Crypto check passes for a valid signature
// and fails for a tampered hash list against the COMMITTED public key. So a drift
// on either side goes red here instead of quietly degrading the auditor's button.

import { describe, it, expect } from "vitest";

import {
  buildVerifierHashesSigningMessage as buildBrowserMessage,
  verifySignatureWithCommittedKey,
  servedKeyMatchesCommitted,
  COMMITTED_VERIFIER_PUBLIC_KEY_PEM,
} from "@/lib/verifierSignature";
import type { VerifierHash, VerifierHashesSignature } from "@/lib/api";

// The server's canonical message builder — the single source of truth the
// browser mirror must match byte-for-byte.
import { buildVerifierHashesSigningMessage as buildServerMessage } from "../../../../artifacts/api-server/src/services/legalVerifyVerifierSigning";

// The committed signature + public key + the real verifier sha256s the signature
// actually covers. These are the version-controlled anchor the browser trusts.
import {
  VERIFIER_HASHES_PUBLIC_KEY_PEM,
  VERIFIER_HASHES_KEY_ID,
  VERIFIER_HASHES_SIGNATURE_B64,
  VERIFIER_SIGNATURE_ALGORITHM,
} from "../../../../artifacts/api-server/src/services/legalVerifyVerifierSignature.generated";
import {
  VERIFY_BUNDLE_HTML_SHA256,
  VERIFY_BUNDLE_MJS_SHA256,
} from "../../../../artifacts/api-server/src/services/legalVerifyVerifierAssets.generated";

const DRIFT =
  "Browser signing-message mirror (verifierSignature.ts) has drifted from the " +
  "server builder (legalVerifyVerifierSigning.ts). Re-sync the two functions.";

describe("browser signing-message mirror is byte-identical to the server builder", () => {
  // Representative entry lists: empty, single, already-sorted, and the
  // adversarial cases the canonicalization exists to fix — reverse order and
  // mixed-case hex — so a mirror that forgets to sort or lowercase goes red.
  const cases: { name: string; entries: { file: string; sha256: string }[] }[] = [
    { name: "empty list", entries: [] },
    { name: "single entry", entries: [{ file: "verify-bundle.html", sha256: "a".repeat(64) }] },
    {
      name: "already sorted",
      entries: [
        { file: "verify-bundle.html", sha256: "a".repeat(64) },
        { file: "verify-bundle.mjs", sha256: "b".repeat(64) },
      ],
    },
    {
      name: "reverse order (must be sorted by file name)",
      entries: [
        { file: "verify-bundle.mjs", sha256: "b".repeat(64) },
        { file: "verify-bundle.html", sha256: "a".repeat(64) },
      ],
    },
    {
      name: "mixed-case hex (must be lowercased)",
      entries: [
        { file: "verify-bundle.html", sha256: "AbCdEf" + "0".repeat(58) },
        { file: "verify-bundle.mjs", sha256: "FF" + "A".repeat(62) },
      ],
    },
    {
      name: "unsorted + mixed-case together",
      entries: [
        { file: "z-extra.txt", sha256: "0123456789ABCDEF".repeat(4) },
        { file: "verify-bundle.mjs", sha256: "DEADBEEF".repeat(8) },
        { file: "verify-bundle.html", sha256: "Cafe".repeat(16) },
      ],
    },
  ];

  for (const { name, entries } of cases) {
    it(`matches the server output: ${name}`, () => {
      expect(buildBrowserMessage(entries), DRIFT).toBe(buildServerMessage(entries));
    });
  }

  it("produces the documented canonical shape (header lines + sorted, lowercased rows)", () => {
    const msg = buildBrowserMessage([
      { file: "verify-bundle.mjs", sha256: "B".repeat(64) },
      { file: "verify-bundle.html", sha256: "A".repeat(64) },
    ]);
    expect(msg).toBe(
      "verified-legal-ai/offline-verifier-hashes\n" +
        "formatVersion=1\n" +
        "algorithm=sha256\n" +
        `verify-bundle.html=${"a".repeat(64)}\n` +
        `verify-bundle.mjs=${"b".repeat(64)}\n`,
    );
  });
});

// The committed signature covers exactly these two verifier files, in their
// real (lowercase) sha256 form. This is the same (entries, signature) pair the
// live /verify page feeds the in-browser check.
const SIGNED_ENTRIES: VerifierHash[] = [
  { file: "verify-bundle.html", sha256: VERIFY_BUNDLE_HTML_SHA256, bytes: 0 },
  { file: "verify-bundle.mjs", sha256: VERIFY_BUNDLE_MJS_SHA256, bytes: 0 },
];

function committedSignature(): VerifierHashesSignature {
  return {
    algorithm: VERIFIER_SIGNATURE_ALGORITHM,
    keyId: VERIFIER_HASHES_KEY_ID,
    publicKeyPem: VERIFIER_HASHES_PUBLIC_KEY_PEM,
    publicKeyUrl: "https://example.invalid/verifier-signing-key.pub.pem",
    signature: VERIFIER_HASHES_SIGNATURE_B64,
    signedMessage: "",
    signedMessageSpec: "",
  };
}

describe("end-to-end Web Crypto check against the committed key", () => {
  it("the committed public key bundled into the page matches the server's", () => {
    // If these ever diverge, the in-browser PASS below would be verifying a
    // signature against the wrong anchor — so pin them together.
    expect(COMMITTED_VERIFIER_PUBLIC_KEY_PEM.replace(/\r/g, "").trim()).toBe(
      VERIFIER_HASHES_PUBLIC_KEY_PEM.replace(/\r/g, "").trim(),
    );
    expect(servedKeyMatchesCommitted(VERIFIER_HASHES_PUBLIC_KEY_PEM)).toBe(true);
  });

  it("a valid signature over the real hash list returns PASS", async () => {
    const result = await verifySignatureWithCommittedKey(SIGNED_ENTRIES, committedSignature());
    // "unsupported" would mean this runtime lacks Web Crypto Ed25519 — vitest on
    // Node 20+ has it, so treat anything but pass as a hard failure.
    expect(result.status).toBe("pass");
    expect(result.servedKeyMatches).toBe(true);
  });

  it("still PASSes when entries arrive unsorted / mixed-case (canonicalization works end-to-end)", async () => {
    const scrambled: VerifierHash[] = [
      { file: "verify-bundle.mjs", sha256: VERIFY_BUNDLE_MJS_SHA256.toUpperCase(), bytes: 0 },
      { file: "verify-bundle.html", sha256: VERIFY_BUNDLE_HTML_SHA256.toUpperCase(), bytes: 0 },
    ];
    const result = await verifySignatureWithCommittedKey(scrambled, committedSignature());
    expect(result.status).toBe("pass");
  });

  it("a tampered hash list returns FAIL under the same signature", async () => {
    const tampered: VerifierHash[] = [
      { file: "verify-bundle.html", sha256: "0".repeat(64), bytes: 0 },
      { file: "verify-bundle.mjs", sha256: VERIFY_BUNDLE_MJS_SHA256, bytes: 0 },
    ];
    const result = await verifySignatureWithCommittedKey(tampered, committedSignature());
    expect(result.status).toBe("fail");
  });

  it("flags a served key that does NOT match the committed key", async () => {
    const wrongKey: VerifierHashesSignature = {
      ...committedSignature(),
      publicKeyPem: "-----BEGIN PUBLIC KEY-----\nnot-the-committed-key\n-----END PUBLIC KEY-----\n",
    };
    // Verification still uses the COMMITTED key (so it PASSes), but the mismatch
    // against the served key is surfaced for the page to warn about.
    const result = await verifySignatureWithCommittedKey(SIGNED_ENTRIES, wrongKey);
    expect(result.status).toBe("pass");
    expect(result.servedKeyMatches).toBe(false);
  });
});
