# Verifier signing-key rotation runbook

The offline-verifier hash list is covered by a detached **ed25519** signature.
This raises the bar on a doctored verifier: forging the published hash list also
requires the private signing key. The **public** half is committed to version
control (and served at a fixed URL); the **private** half lives only in the
development/build environment — never in production runtime — so a compromised
production server cannot re-sign.

Rotate the key when it is suspected leaked, or on a deliberate rotation schedule.
This runbook keeps a rotation from silently breaking offline verification.

## Where the key lives and where the public half is published

- **Private key** — env var `VERIFIER_HASHES_SIGNING_KEY` (a PKCS8 PEM), supplied
  to the signing script at **codegen/build time ONLY**. It must never be in
  version control and never be present in production runtime. On Replit, mind
  both traps:
  - Do **NOT** store it as a Replit *development env var* — those live in the
    git-tracked `.replit` (`[userenv.development]`), i.e. version control.
  - Do **NOT** store it as a Replit *global secret* — global secrets are exposed
    in production runtime too, breaking the "never in production" boundary.
  - Instead supply it transiently when you run the signing script, e.g. from a
    gitignored dev-only file: `VERIFIER_HASHES_SIGNING_KEY="$(cat
    .local/verifier-signing-key.pem)" pnpm --filter @workspace/api-server run
    gen:verifier-signature`. `.local/` is gitignored and not part of the deployed
    build, so it satisfies both constraints. The deployed runtime never needs the
    key — signing happens before/at build, and the committed public half is what
    auditors verify against.

  > Incident note: this key was once committed in `.replit` under
  > `[userenv.development]`. It has since been rotated (old `keyId` revoked) and a
  > `test:ci` guard (`src/security/noCommittedPrivateKeys.test.ts`) now fails if
  > any PRIVATE KEY PEM block reappears in a tracked file.
- **Public key, two committed copies (kept in lockstep by the signing script):**
  1. The generated TS constant `VERIFIER_HASHES_PUBLIC_KEY_PEM` in
     `src/services/legalVerifyVerifierSignature.generated.ts` (also holds
     `VERIFIER_HASHES_KEY_ID` and `VERIFIER_HASHES_SIGNATURE_B64`).
  2. The static `.pem` at
     `artifacts/verified-legal-ai/public/verifier-signing-key.pub.pem`, served at
     `/verified-legal-ai/verifier-signing-key.pub.pem`.
- **Live surface** — the verifier-hashes endpoint
  (`/api/legal-verify/verifier-hashes`) returns the current `keyId`, signature,
  signed message, and public key. The Verify page renders the `keyId` so auditors
  can pin it.

## Rotation steps

1. **Mint a new keypair.** From `artifacts/api-server`:

   ```
   tsx ./scripts/gen-verifier-signature.ts --genkey
   ```

   This prints a fresh PKCS8 private key and its `keyId` (sha256 of the SPKI
   DER). It stores nothing — copy the private key out of the output yourself.

2. **Set the new private key in the DEVELOPMENT environment only.** Update the
   secret `VERIFIER_HASHES_SIGNING_KEY` to the new PKCS8 PEM. Do not add it to
   production. (Manage this through the platform's secrets tooling — never paste a
   private key into a committed file.)

3. **Re-sign and republish the public half.** From `artifacts/api-server`:

   ```
   pnpm --filter @workspace/api-server run gen:verifier-signature
   ```

   This rewrites `legalVerifyVerifierSignature.generated.ts` (new public key,
   `keyId`, and signature) AND overwrites
   `artifacts/verified-legal-ai/public/verifier-signing-key.pub.pem` from the
   same key — so the two published copies cannot drift.

4. **Commit BOTH regenerated files together:**
   - `artifacts/api-server/src/services/legalVerifyVerifierSignature.generated.ts`
   - `artifacts/verified-legal-ai/public/verifier-signing-key.pub.pem`

   Committing only one breaks the cross-check. The drift test
   (`legalVerifyVerifierAssets.drift.test.ts`) fails loudly if the committed
   signature no longer verifies the current verifier hashes, which is the backstop
   if a step is skipped.

5. **Communicate the new `keyId`.** Notify any auditor who pinned the old
   `keyId` that it has changed and why. The new value is the `keyId` printed in
   step 1 and is also returned live by the verifier-hashes endpoint after deploy.

## Honesty boundary

A rotated key only matters if auditors **re-fetch the version-controlled public
key** (the committed `.pem` / TS constant) and verify against it. The whole
guarantee rests on trusting that version-controlled public half rather than the
copy returned by the live response. An auditor who keeps trusting an old pinned
`keyId`, or who verifies only against whatever the live server hands back, gains
nothing from the rotation. Rotation revokes trust in the old key only for those
who re-pin the new published public key.
