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
