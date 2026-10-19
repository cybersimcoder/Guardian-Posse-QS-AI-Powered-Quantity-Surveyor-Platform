# Governance observer: first live integration increment

## What is implemented

The Pi Fleet dashboard (`/pi-fleet` in Guardian Posse PCM RTOS) has a manual
**Observer binding preflight** panel backed by:

`POST /api/governance-observer/binding-preflight`

This is an actual authenticated database adapter, not a fixture response.
It is **metadata preflight only**, not a completed live observer or binding
ceremony. It is available in the development app after restart; publication and
inspection of the production database are separate operations not performed here.

The panel accepts only:

- The source's public node ID.
- The independently obtained expected SHA-256 of its DER SPKI public key,
  represented as 64 lowercase hexadecimal characters.

Do not enter a private key, full trust manifest, raw receipt, receipt payload,
native-host URL, credential or preimage. There is no upload or export facility.
The panel refuses local Hub mode rather than using a native/local account as a
cloud owner. A cloud owner signs in through the existing authenticated app.

## Authority and confidentiality

The server derives the caller's immutable cloud subject from existing verified
authentication. It accepts neither an owner body field nor a platform/legacy
session or metadata-read delegation in place of that cloud subject.

A parameterized, read-only PostgreSQL transaction looks up at most two active
keys under **that owner and public node ID**. It does not search other owners or
ownerless legacy rows. No ownership is inferred from matching labels, emails,
global history visibility or a supplied fingerprint. A fingerprint matches only
the key bytes already stored under that cloud subject; this is not independent
proof of device possession or legal authority.

The result is unsigned, point-in-time metadata. It uses private/no-store response
headers and contains no stored PEM, credentials, signatures, receipt content,
other owner identity or raw error. Browser results are not persisted and are
cleared/cancelled on account change, sign-out, edited inputs and unmount.

## Outcomes

| Source state | Meaning |
| --- | --- |
| `OWNER_SCOPED_METADATA_MATCH` | Exactly one active owner-scoped Ed25519 registry key matches the supplied DER SPKI pin |
| `NOT_OWNED_OR_UNAVAILABLE` | No eligible row under this owner; ownerless, foreign, missing and revoked sources are deliberately indistinguishable |
| `AMBIGUOUS_ACTIVE_KEYS` | Multiple active keys exist under the owner/source; no match is admitted |
| `PIN_MISMATCH` | The owner's sole eligible key differs from the supplied pin |
| `INVALID_KEY_METADATA` | Key metadata cannot be accepted as bounded Ed25519 public SPKI |

Database errors, missing schema and timeouts return **503**, never a successful
absence assessment. Invalid/extra inputs return **400**; unavailable authentication
or an unsupported owner identity returns **401/403**.

**Every successful metadata response remains:**

```text
stage: LIVE_METADATA_PREFLIGHT
admission: BLOCKED
operationalStatus: NOT_QUALIFIED
mutationsPerformed: false
underlyingReceiptVerification: NOT_PERFORMED
```

`checkedAt` is the API's lookup time, not an action timestamp, source heartbeat,
trusted binding time or proof of fresh Pi activity.

For the previously reviewed legacy Pi1 key, an owner-only lookup must not adopt
or disclose its NULL-owner row. An unavailable result cannot determine whether
the supplied source exists globally. That gap requires a separate authoritative
prospective-binding design, not a bypass of the existing key-reuse guard.

The endpoint neither starts nor stops existing capture, and does not inspect
its state. `mutationsPerformed: false` describes this request, not a global claim
that all collectors are inactive.

## Review and next gates

The focused STRIDE review is appended to [the root threat model](../threat_model.md).
It blocks promotion of the fixture model unchanged: real owner/reviewer
authentication, trusted clock/recovery, server activation/revocation authority,
independent retention, hardened custody, compromise handling and quotas remain
unresolved.

Ordered next increments:

1. Review/approve the [draft production prospective-binding contract](governance-observer-production-binding-contract.md) and
   independent human authority/retention evidence. Keep legacy rows immutable.
2. Implement and adversarially test the real owner/reviewer/device ceremony and
   signed activation/revocation records. Keep admission disabled until accepted.
3. Separately authorize local-only Pi1/MacBook acquisition and adapter installation;
   keep real preimages/trust files off this cloud workspace.
4. Separately approve bounded capture, then qualify actual installed versions,
   local signature verification, receipt continuity and recovery on equipment.

General permission to begin integration is not evidence that these gates passed.
No host effects, binding grant, key rotation or enrollment is included here.

The [combined SpiderClaw, Nucleus, VeriGate and Zo setup sequence](zo-spiderclaw-nucleus-verigate-integration.md)
keeps these prerequisites first and distinguishes draft Zo preparation from an
actual external connection or authorization to execute operations.

## Verification

```sh
pnpm --filter @workspace/api-spec run codegen
pnpm run typecheck:libs
pnpm --filter @workspace/api-server exec tsc -p tsconfig.json --noEmit
pnpm --filter @workspace/atombeam-grid exec tsc -p tsconfig.json --noEmit

bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/routes/governance-observer.preflight.integration.test.ts \
  src/routes/governance-observer.integration.test.ts \
  src/routes/pi-telemetry.legacy-key-guard.integration.test.ts

pnpm --filter @workspace/atombeam-grid exec vitest run \
  src/pages/ObserverBindingPreflightPanel.test.tsx
```

The database tests require an isolation-checked disposable PostgreSQL instance.
They do not run mutations against development or production operator records.
The unauthenticated app screenshot cannot verify the signed-in preflight panel;
the panel is verified through its focused rendering/interaction tests instead.
