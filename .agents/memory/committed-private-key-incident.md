---
name: Committed private-key custody (verifier signing key)
description: Why the verifier ed25519 private key must not be a Replit dev env var OR a global secret, and the guard that enforces it.
---

# Verifier signing key — custody traps on Replit

The offline-verifier hash list carries a detached ed25519 signature; the PUBLIC
half is committed (`legalVerifyVerifierSignature.generated.ts` +
`artifacts/verified-legal-ai/public/verifier-signing-key.pub.pem`) and is the
version-controlled anchor auditors trust. The PRIVATE half (`VERIFIER_HASHES_SIGNING_KEY`,
PKCS8 PEM) is needed ONLY at codegen/build time to re-sign; the deployed runtime
never needs it.

## The trap (both built-in options are wrong)
On Replit neither managed env mechanism satisfies "dev/build-only AND not in VC":
- A **development env var** is stored in the **git-tracked `.replit`**
  (`[userenv.development]`) → that IS version control. This is exactly how a
  private key once got committed.
- A **global secret** is exposed in **production runtime** too → breaks the
  "private key never in production" honesty boundary.

**Why:** signing is a build-time operation that produces committed artifacts;
verification only needs the public half. So the key must not persist in any
deployed config at all.

## How to apply
- Supply the key transiently at gen time from a gitignored, non-deployed file:
  `VERIFIER_HASHES_SIGNING_KEY="$(cat .local/verifier-signing-key.pem)" pnpm --filter @workspace/api-server run gen:verifier-signature`.
  `.local/` is gitignored and not part of the deployed build, satisfying both
  constraints.
- Rotating = mint a new ed25519 keypair, re-run `gen:verifier-signature` (rewrites
  both committed public copies + new `keyId`), commit those. The drift test
  verifies sig against the PUBLIC key, so it passes WITHOUT the private key present.
- Guard: `artifacts/api-server/src/security/noCommittedPrivateKeys.test.ts` (runs
  under `test:ci`) scans every git-tracked text file for a PRIVATE KEY PEM header
  and fails loudly — the regression backstop. Give the full-tree scan a generous
  `it(..., 60000)` timeout; under the 7-workspace box it takes ~2-9s and busts the
  5s default.
- Full runbook: `artifacts/api-server/docs/verifier-key-rotation.md`.
