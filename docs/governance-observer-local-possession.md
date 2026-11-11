# Local Pi1 key-possession step

## Status and limits

**Built:** authenticated, two-person, explicitly consented challenge issuance;
bounded public Ed25519 proof submission; retained history; offline local tools.
**Not performed here:** either person's real approval, source transfer, a run on
the actual Sovereign Pi 1 or Apple Silicon MacBook Pro, an independent physical
device witness, or installed-runtime qualification.

A valid signature establishes possession of the expected private key for this
specific challenge. It does **not** establish which physical machine signed,
legal ownership, an owner assignment for historical records, verified receipt
contents, retention enforcement, trusted time, or activation. Exportable software
keys and runtime labels are not hardware attestation.

Admission remains **BLOCKED**. This step neither issues a read delegation nor
enrolls a source, rotates a key, starts capture, runs a remote command or connects
Zo. Existing Mac/Pi services, legacy NULL-owner keys and receipts are unchanged.

## 1. Prepare actual local evidence

Before requesting a possession-consented scope:

- Establish the actual source's independently trusted **DER SPKI SHA-256** pin,
  public node ID and operator Mac's public reference. Do not guess or copy a pin
  from an unrelated owner/global registry search.
- Have the actual approved custody-policy bytes locally, with their exact
  SHA-256. Confirm who controls the local evidence, access and retention. A
  checksum typed into GP is not verification of those bytes or their enforcement.
- Confirm who is operating Pi 1 and who is independently witnessing on the
  MacBook. Pi 2 is a different role. Two accounts alone do not prove two humans.
- Review the two maintained source files before use:
  `scripts/governance-observer/possession-local.mjs` and
  `scripts/governance-observer/possession-protocol.mjs`.
  They need Node's standard library only, in the same directory.

These are source-candidate tools, not an independently signed native release.
Obtain the reviewed exact bytes through the approved source-transfer process,
verify them independently on both targets and preserve their hashes with the
local witness record. Do not pipe a cloud response into a shell or run unreviewed
code against the native private key. No target transfer or release-signature
qualification is implied by this document.

## 2. Request fresh explicit consent in GP

In **Pi Fleet → Observer binding human review**, create a **new** request and
select **Local key possession consent**. The canonical scope contains the full
key-use terms:

- Existing Pi1 Ed25519 key only; no generation or rotation.
- At most three manually requested challenges during the approved scope.
- Each challenge lasts at most 15 minutes and never outlives that scope.
- Only domain-separated possession metadata may be signed.
- Only public key/signature metadata returns to this GP review.
- No historical ownership, production observation authority, capture, remote
  execution or Zo access is granted.

The owner inspects and explicitly approves the exact server-created digest.
Then the designated reviewer independently examines and approves the same digest.
An older `gp-observer-human-review-v1` approval has **no** local key-use consent.
It is never upgraded, edited or treated as authorization to sign.

The new policy is `gp-observer-local-possession-v1`. Approval remains
`APPROVED_PENDING_QUALIFICATION`; no qualification gate is silently cleared.

## 3. Issue and inspect a challenge

Open **Possession proof** on that request. The owner explicitly authorizes this
local key-use step and issues a challenge. Only then is a fresh 256-bit nonce
generated. The reviewer may read the history but cannot issue or submit proofs.

Inspect the full challenge JSON in the authenticated GP view. Check its parent
request, exact scope digest, source, independently trusted pin, local host,
custody-policy hash and expiry. Save **only that displayed challenge object** as
a new local `challenge.json` using the approved local handoff.

The challenge is **unsigned server metadata**, not a server-signed activation
credential. Confirm the exact approved scope digest through the authenticated GP
view and the public-key pin independently; do not trust both merely because
they were pasted into an unsigned challenge file.

No underlying receipt, receipt preimage, trust bundle or private key is uploaded.
This protocol's generated public challenge metadata is not a receipt export.

## 4. Run once locally on the actual Sovereign Pi 1

Use the reviewed source checkout on the actual **Linux ARM64 Pi 1**. The CLI
refuses other native targets. That check is a safety guard, not proof of physical
identity.

Set these shell variables locally to the actual protected challenge path,
existing key path, independently confirmed public pin and exact approved scope
digest. The variables are paths/public metadata, never PEM contents or credentials:

```sh
node scripts/governance-observer/possession-local.mjs sign-pi1 \
  --challenge "$CHALLENGE_JSON" \
  --key "$EXISTING_PI1_KEY_PEM" \
  --expected-spki-sha256 "$INDEPENDENT_SPKI_SHA256" \
  --approved-scope-sha256 "$APPROVED_SCOPE_SHA256" \
  --approve-local-key-use
```

There are deliberately no fabricated file values in that command. The fleet
agent's default key location is `/var/lib/pi-fleet/identity-ed25519.pem`, but a
custom installation may use a different `PI_FLEET_ROOT`. Confirm the actual
existing path; **do not initialize the agent or create/replace a key** to satisfy
this test. Run under the key's existing authorized owner. The tool refuses
symlinked, hard-linked, nonregular, oversized, group/world-accessible or
differently owned private-key input.

Before opening the key, the CLI checks native target, explicit consent, strict
challenge fields, independent pin, approved scope and its local wall-clock
window. It then checks the actual key is Ed25519 and derives the matching public
DER pin before signing. It has no network or service-control code and prints
only the four-field public proof on success. Errors omit input, paths and crypto
details. It does not claim secure-memory guarantees.

The signing input is exactly UTF-8
`GP-OBSERVER-KEY-POSSESSION-V1\n` followed by sorted-key canonical challenge JSON.
It is not a telemetry/receipt signing request.

Save the printed public JSON as a new private local `proof.json`. Do not redirect
over existing files or state. If using a shell capture, first enable noclobber
(`set -C`) and restrictive creation permissions (`umask 077`), and choose a new
output filename. Keep the challenge and proof pair together locally.

## 5. Independently check on the actual MacBook Pro

Hand off only the public challenge/proof pair through the approved local channel.
On the **Apple Silicon macOS MacBook Pro**, using independently reviewed tool
bytes and the separately confirmed pin/digest:

```sh
node scripts/governance-observer/possession-local.mjs verify-mac \
  --challenge "$CHALLENGE_JSON" \
  --proof "$PUBLIC_PROOF_JSON" \
  --expected-spki-sha256 "$INDEPENDENT_SPKI_SHA256" \
  --approved-scope-sha256 "$APPROVED_SCOPE_SHA256"
```

It refuses a non-macOS/non-ARM64 native target. Its success report says the key
signature is `VALID`, source identity is `NOT_INDEPENDENTLY_VERIFIED`, activation
authority is `NOT_VERIFIED`, receipt verification is `NOT_PERFORMED`, and admission
is `BLOCKED`. Local wall-clock checks are not qualified trusted time. A real
witness must separately retain what they actually observed, exact tool hashes,
target identity and custody; do not relabel this CLI report as that witness.

## 6. Submit only public proof metadata

The owner pastes the four-field `proof.json` into the request's possession panel:
`challengeId`, `expectedChallengeSha256`, `publicKeySpkiDerBase64`,
`signatureBase64url`. **Never paste the PEM, raw receipt or full trust manifest.**

The API reconstructs its own retained exact challenge, checks the public DER
encoding and pin, verifies Ed25519 over the exact domain-separated bytes, and
atomically retains public proof plus verification time. It does not trust a
client-supplied receipt, timestamp, host claim or activation verdict.

The record becomes `KEY_POSSESSION_VERIFIED` while current, with admission still
blocked. The full request, nonce, custody hash, source, pin and scope are bound.
Exact retries are harmless and do not refresh time; altered replay, expired
unconsumed challenges and cross-request substitution are refused. A newly issued
nonce cannot be precomputed before both approvals.

Requests and proof operations share the parent row lock. Withdrawal wins future
eligibility without erasing any earlier proof. Reads distinguish retained
`keyPossessionVerifiedAt` from current expiry/review state. At most three attempts
are retained; current unconsumed issuance is idempotent, and no more are issued
after successful proof. An expired attempt can be replaced only within the
original review window and attempt limit. An aborted browser write may already
have committed: refresh the authorized state, never assume it was rolled back.

Database attestations and challenge hashes are not independently anchored.
Retained public signatures are reverified on read, but a malicious administrator
can still rewrite unsigned review context or database time. An independently
pinned activation/revocation authority, qualified time, independent retention,
production key-use protocol and receiver admission are still separate gates.

## Verification (synthetic/disposable only)

```sh
node --test scripts/governance-observer/possession-protocol.test.mjs
EPHEMERAL_PG_PORT=55463 bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/routes/governance-observer.possession.integration.test.ts \
  src/routes/governance-observer.binding-requests.integration.test.ts \
  src/routes/governance-observer.preflight.integration.test.ts \
  src/routes/governance-observer.integration.test.ts \
  src/routes/pi-telemetry.legacy-key-guard.integration.test.ts
pnpm --filter @workspace/guardianposse-grid exec vitest run \
  src/pages/ObserverPossessionPanel.test.tsx \
  src/pages/ObserverBindingRequestsPanel.test.tsx
```

These tests generate disposable keys and fixture subjects. They do not witness
the physical Pi/Mac, create real human approvals or qualify an installation.

The new challenge table is defined in the shared Drizzle schema. Apply the
additive development schema before using the feature; managed production gets
that schema through Publish, not a deploy hook or an automatic runtime migration.
Missing witness schema returns 503. Offline packaging must include the table in
its separately reviewed schema delivery; this cloud review is not a Hub installer.
