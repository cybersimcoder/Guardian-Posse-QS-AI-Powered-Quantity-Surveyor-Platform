# Sovereign Pi 1 — ownership and enrollment review

## Scope and decision status

**Reviewed 2026-10-19. Read-only review; no migration or activation performed.**

A subsequent [synthetic-only binding prototype](governance-observer-binding-prototype.md)
exercises selected prospective requirements. It is separate from real enrollment
and does not satisfy this review's production authority or physical-host gates.

The selected topology is Sovereign Pi 1 as the source, the operator's MacBook Pro
as the local verifier, and a metadata-only cloud observer. The physical hosts
were not accessed. This document does not authorize enrollment, key rotation,
installation, receipt acquisition, capture enablement or a native service change.

**Recommendation:** preserve the existing device identity and legacy history.
Before admitting this source to continuous owner-scoped cloud observation, design
and approve a separate, prospective ownership-binding protocol. Do not use an
administrative row update or a new key to conceal the missing ownership evidence.

## Observed metadata, not a live-device qualification

The operator supplied this public fingerprint:

```text
b9f0006ec754aa03cc0f0b60540506649a2cd9da1ea0f73b6bb686334cd0090b
```

Read-only production metadata lookup matched SHA-256 of the public key's DER
SubjectPublicKeyInfo bytes, not merely its PEM text or a device label:

| Field | Observed value |
| --- | --- |
| Legacy node identifier | `pi1-sovereign` |
| Legacy key identifier | `pi1-sovereign-ed25519` |
| Stored key status | `active` |
| Owner binding | Absent |
| Separately stored public node/key aliases | Absent |

These are point-in-time database facts, not a signed inspection receipt or proof
that the Pi is currently online. The fingerprint identifies the matching key
record; its local provenance and current private-key possession were not witnessed.
The legacy node identifier is not promoted into a verified owner-bound alias.

The selected account was found with a verified email in the **development**
identity service. Its production subject and authority over this legacy key were
not established. Do not transfer a development identity into production or infer
ownership from an email, hostname, role label or global administrator visibility.
No account identifiers, email addresses or host access details are included here.

## Existing path: what it does and does not establish

The relevant reviewed implementation is
`artifacts/api-server/src/routes/pi-telemetry.ts`:

1. `/telemetry/pi2/bootstrap-tokens` requires Pi operator-admin authority and a
   stable owner identity. Its short-lived, one-time ticket binds a node ID and
   owner, with an optional deployment identifier.
2. `/telemetry/pi2/enroll` accepts that bearer ticket and a public-key
   registration. Its exact-key retry handling does not authorize replacement.
3. The enrollment guard compares public-key DER SPKI fingerprints across scopes.
   An ownerless legacy key is a different scope from the proposed owner.
   Reusing this existing key is therefore rejected by
   `pi2_signing_key_already_bound_to_another_scope`.
4. This reviewed ticket does **not** pin the supplied fingerprint or require a
   signed possession challenge at registration. Ticket redemption is not proof
   that the redeeming operator controls the particular legacy device key.
5. Subsequent valid telemetry can prove use of an enrolled signing key; it does
   not retroactively establish ownership of older records.

The `pi2` route name is not permission to use the pentesting Pi installer for
Sovereign Pi 1. These findings concern this telemetry path, not every enrollment
protocol in the repository. Do not substitute another protocol solely because it
also uses the words “ticket,” “enrolled,” or “signed.”

The current native source, `scripts/pi-telemetry/pi-fleet-agent.mjs`, distinguishes
read-only `identity-status` from mutating `prepare-identity` and `enroll`.
`prepare-identity` can generate a missing key; enrollment can update configuration.
None was executed. The source checkout does not establish which version is
installed on Pi 1, so this review supplies no native execution/install command.

## Options and consequences

| Option | Consequence | Review outcome |
| --- | --- | --- |
| Limited offline verification of existing receipts | May check approved local batches against independently pinned trust. Receipt v1 does not sign the owner. Cloud admission and operational qualification remain unsatisfied. | Possible only after source-specific input, trust, host and retention approval. No inputs acquired here. |
| Prospective ownership binding using the existing device identity | Can preserve the device key and legacy records, but requires a new reviewed authority protocol and explicit format/adapter support. | Recommended design direction for the continuous-observer goal; not implemented or authorized to execute. |
| Separate owner-bound identity/channel | Starts a separate evidence history and requires explicit approval for new key material, native configuration, endpoint routing, continuity and rollback. | Not a transparent migration or an automatic workaround. |
| Update legacy owners, weaken scope guards, or relabel old receipts | Would manufacture authority or change the interpretation of retained evidence. | Not acceptable. |

## Ordered gates for a prospective design

The following are **requirements for review**, not capabilities already built:

1. **Establish the production authority.** Resolve the selected production
   subject through server-verified authentication. Require explicit, scoped
   approval by an accountable authorized owner and any independent reviewer
   required by policy. Key possession alone is not legal ownership.
2. **Confirm the physical source without mutation.** On the approved equipment,
   independently establish the installed agent version, exact node/key IDs,
   endpoint and public fingerprint. Preserve the existing key, spool, sequence,
   state and services. A hostname or LAN address is not identity.
3. **Approve a bounded binding ceremony.** Define a server-issued challenge
   bound to the authenticated owner, exact node/key fingerprint, deployment,
   policy, proposed binding epoch, expiration and one-time nonce. Sign it on
   the Pi with the existing key; keep the private key on the Pi. Atomically
   verify and consume the challenge, with revocation and concurrency controls.
   Neither a pasted fingerprint nor a generic bearer ticket substitutes for this.
4. **Separate prospective authority from old evidence.** Retain an append-only
   binding record and explicit effective boundary. Preserve the original
   ownerless keys and receipts without rewriting their owner fields or hashes.
   Review deletion, dispute, revocation, rollback and independently retained
   approval evidence before adopting a storage design.
5. **Bind future evidence unambiguously.** Define a separately versioned signed
   event or envelope that binds the owner/binding epoch and exact receipt bytes
   or hash under a reviewed domain-separated contract. A receipt arriving after
   enrollment is not necessarily generated after enrollment. Delayed legacy
   traffic and old signatures must not become newly owner-authorized evidence.
   Preserve the existing v1 signature and sequence contract unchanged.
6. **Qualify explicit adapters before admission.** Update the applicable producer,
   admission and local verification contracts together, behind a separate gate.
   The current metadata API and offline v1 verifier do not acquire these
   semantics automatically. Retain distinct producer, binding and export
   sequences; do not bypass the existing key-reuse guard through a fallback.
7. **Perform approved local cryptographic qualification.** Keep raw receipt
   payloads, preimages and full trust inputs off the cloud workspace and external
   observer. Use independently approved trust and bounded local input. Treat
   owner assertions, device signatures and receiver acceptance separately.
8. **Review cloud observation independently.** Only after authoritative enrollment
   and custody gates pass, approve a metadata-read grant and, separately, bounded
   revision capture with its source-write availability tradeoff. No enablement
   follows automatically from this review or a successful local signature check.
9. **Qualify operations.** Exercise replay, expiry, revocation, interrupted
   ceremonies, competing owners, late pre-binding receipts and failure recovery
   using synthetic evidence before any approved target run. Then qualify live
   freshness, alert delivery and the seven-day observation window separately.

## Current stop point

This review resolves the legacy identifier lookup and documents the admission
gap. Production owner authority, physical-host evidence, approved binding design,
source-specific custody and live qualification remain open.

No SQL writes, tokens, new enrollment, native key/configuration changes, payload
downloads or capture activation are part of this review. A future implementation
must not describe the source as owner-admitted or operationally qualified until
the corresponding evidence actually exists.

Related contracts:

- [Local verification and pilot preflight](governance-observer-pi-verification.md)
- [Metadata-read delegation](governance-observer-read-delegation.md)
- [Explicit revision capture](governance-observer-revisions.md)
