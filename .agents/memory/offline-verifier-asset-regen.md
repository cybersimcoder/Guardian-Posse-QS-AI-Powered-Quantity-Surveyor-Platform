---
name: Offline verifier asset regeneration
description: Editing verify-bundle.html/.mjs requires regenerating BOTH embedded assets AND the detached signature.
---

After editing `artifacts/verified-legal-ai/public/verify-bundle.html` or
`artifacts/verified-legal-ai/scripts/verify-bundle.mjs`, you MUST run both, in order:

1. `pnpm --filter @workspace/api-server run gen:verifier-assets`
2. `pnpm --filter @workspace/api-server run gen:verifier-signature`

**Why:** The api-server embeds byte-identical copies of those two files as string
constants plus their published sha256 (`legalVerifyVerifierAssets.generated.ts`).
The detached ed25519 signature (`legalVerifyVerifierSignature.generated.ts`)
covers that hash list. Editing the source changes the sha256, so the signature
must be re-signed to keep covering it. The asset drift test
(`legalVerifyVerifierAssets.drift.test.ts`) only tells you to run
`gen:verifier-assets` — it does NOT remind you about the signature, so it's easy
to leave the signature stale and silently break the offline-signature check.

**How to apply:** Any change to the offline verifier source files → run both gen
steps and commit the regenerated `*.generated.ts`. The verified-legal-ai side
reads the signature live from the api endpoint and only bundles the committed
public key (`public/verifier-signing-key.pub.pem`, unchanged), so no extra
regen there. gen:verifier-signature needs the private key (env, present in dev).

**File-intake detectors are now single-canonical, not hand-copied.** The four
intake functions (isAuditPack / isBareBundle / singleEnvelopeContractError /
packEnvelopeContractError) live ONCE in
`artifacts/verified-legal-ai/src/lib/bundleIntake.shared.js` (between
`// ── BEGIN/END CANONICAL FILE-INTAKE DETECTOR ──`, plain JS, `export {...}`
after END; types in the sibling `.d.ts`). `bundleVerify.ts` imports + re-exports
them. The two zero-dependency offline files can't import at runtime, so
`gen-verifier-intake.ts` (`inlineIntakeDetector`, also called first inside
`generateVerifierAssets`) INLINES the canonical block into the
`// ── BEGIN/END GENERATED FILE-INTAKE DETECTOR — canonical: … ──` region of
verify-bundle.html (6-space indent) and verify-bundle.mjs (col 0). So: edit the
intake logic ONLY in the canonical `.js`, then run gen:verifier-assets (auto
re-inlines + embeds) + gen:verifier-signature. The drift test
`legalVerifyOfflineVerifier.drift.test.ts` re-runs the render transform and
asserts both inlined regions are byte-identical to the canonical — hand-editing
either offline copy now fails loudly. Canonical packEnvelopeContractError keeps
the per-run-object check the CLI smoke test requires.
