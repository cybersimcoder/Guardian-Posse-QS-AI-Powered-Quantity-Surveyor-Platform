---
name: Governance observer custody boundary
description: Ownership, privacy and committed-export ordering limits for continuous governance observation.
---

Read delegation never establishes ownership of previously unowned evidence.
Keep the initial cloud observer capability limited to an already verified owner
and source; do not derive legacy VeriGate ownership from source names, device
labels, email addresses or global administrator visibility.

**Why:** The original VeriGate ledger lacks authoritative tenant provenance.
Using its public-facing registration metadata to assign receipt ownership would
create a cross-tenant disclosure path. The first admissible source is therefore
the owner-bound Pi evidence path, despite VeriGate being the ultimate core goal.

**How to apply:** Preserve existing global admin history separately. Admit
future VeriGate sources only through an explicit authoritative ownership path.
Beginning live integration is not authorization to promote the fixture binding
model or grant production admission. Owner-scoped registry matches remain metadata
only; do not reveal legacy/foreign source existence through owner-only preflight.

**Why:** A supplied public fingerprint and authenticated cloud account do not
prove source custody, independent approval or authority over NULL-owner history.
The fixture model's approvals, simulated clock and mutable state cannot fill
those gaps merely by being connected to an API.

**How to apply:** Keep initial live adapters read-only and admission blocked.
Any production ceremony, local acquisition, host adapter or capture needs its own
reviewed evidence and scope. Metadata lookup must not create those effects.

Do not manufacture a tenant migration or join native platform accounts to cloud
subjects.

The same custody rule applies to ownerless legacy Pi keys and receipts. Matching
an operator-supplied public-key fingerprint identifies a key record; it does
not supply the missing cloud-owner authority.

**Why:** A legacy key can be valid cryptographically without an authoritative
tenant binding. Reassigning it would also change the interpretation of retained
history, while replacing the working device key would alter native state.

**How to apply:** Preserve legacy records and hardware identity. Review any
owner-binding migration or separate enrollment explicitly; do not bypass scope
guards or automatically rotate a key to unblock observer qualification.

Prospective-binding prototypes must distinguish evidence signed after admission
from evidence pre-staged while approval was pending. Timestamps and later arrival
alone do not establish that distinction.

**Why:** A device can know the challenge and proposed epoch before owner/reviewer
approval. A future-dated signature can therefore predate actual admission.
Likewise, a newly signed hash observation does not date or establish ownership of
the underlying historical receipt.

**How to apply:** Require post-consumption context in the new signed observation
contract, keep legacy receipt formats separate, and explicitly retain absent
underlying-receipt verification. Fixture approval keys remain simulated authority,
never a substitute for real cloud authentication or an accepted production design.

The first delegated feed is metadata-only. Its unsigned export checksums and
source-recorded status are not independent receipt verification.

**Why:** Permission to inspect receipt metadata does not approve disclosure of
payloads or signing preimages to an external cloud worker. Independent trust and
approved evidence custody must precede real-format verification.

**How to apply:** Keep absent verification material visible and do not promote
the fixture verifier into a production verifier by accepting a different label.
Approve the required data and independently pinned source trust separately.

Export custody order is distinct from source receipt sequence and source database
serial IDs.

**Why:** PostgreSQL can allocate a lower serial ID in a transaction that commits
after a higher ID. A maximum-ID watermark would silently lose that later commit.
Casting a numeric sequence to text can also change SQL ordering through alias
resolution, putting sequence 10 before sequence 2.

**How to apply:** Serialize capture per owner/source, deduplicate retained source
bindings, and assign export sequence numbers within that committed capture.
Order by the qualified numeric column before string serialization. Never call
export ordering proof of producer chain continuity or uninstrumented activity.

Offline format-verifier qualification is not approval to broaden cloud payload
disclosure or activate a collector. A separately reviewed local trust manifest
may pin owner/node/key associations, but it is not a signed owner enrollment.

**Why:** The existing Pi signature needs the complete original payload and does
not bind the cloud owner or receiver acceptance. Replacing that payload with a
hash/redaction breaks the original signature contract; relying on a key returned
with the proof would make attacker-controlled evidence self-authenticating.

**How to apply:** Keep the metadata capability unchanged. Acquire real preimages
only after an explicit custody decision and pin trust independently of the proof.
Report local cryptographic success separately from operational qualification.

The user selected **local verifier; cloud metadata only** on 2026-10-18.
Local verification means a separately approved operator-controlled host, not the
cloud-hosted workspace terminal. This direction is not source-specific
acquisition, host modification, capture enablement or trust approval.

**Why:** Running a CLI in this workspace would still disclose its real input to
cloud infrastructure, contrary to the selected local-only custody direction.

**How to apply:** Use synthetic vectors here. Do not request uploads of real
payloads/preimages or full trust files, or store them in the repository, chat,
logs or ignored outputs. Select the actual owner, signed node ID, local host,
independent trust and retention before any real qualification.

The initial observer pilot topology selected by the user is Sovereign Pi 1 as
the source and a MacBook Pro as the local verification host. Keep Pi 2 separate.

**Why:** The user explicitly selected the existing defensive Pi and MacBook,
not the assessment Pi or a Mac mini. This choice identifies intended equipment,
not an authenticated cloud subject, signed node identity or installation approval.

**How to apply:** Resolve the existing public node identity and independent key
fingerprint before proposing owner-bound admission. Never reassign legacy
ownerless keys or receipts based on an account email, hostname or device label.

In the initial offline trust policy, revoked keys reject even historical
receipts; expired but non-revoked keys may verify issuance within their preserved
validity window.

**Why:** A revocation timestamp alone does not establish when compromise began.
Automatically accepting pre-revocation evidence would make an unapproved
historical-compromise assumption. Ordinary expiry is a different condition.

**How to apply:** Preserve rotation history. Any policy that admits evidence
under revoked keys requires a separately approved historical trust model.

Transactional revision capture is a separate, explicit owner subscription,
not an automatic effect of metadata-read delegation. Its failure may abort the
subscribed source write; expiry/capacity closure ends coverage without deleting
prior evidence.

**Why:** Polling cannot recover A-to-B-to-A changes between observations.
Recording the transition in the source transaction prevents silent gaps, but
adds a write-availability dependency that must never be enabled implicitly.

**How to apply:** Keep capture inactive until an owner deliberately enables a
bounded epoch. Preserve old epochs on re-enable. Treat capture status as
authorization/coverage state, not device health or operational qualification.

Revision checksums retain the database's exact serialized preimages rather than
reconstructing them through the snapshot feed's sorted-key serializer.

**Why:** Source-transaction capture must produce bytes before commit, and
PostgreSQL JSONB text and JavaScript canonical JSON are different contracts.
Reserialization changes the hashed bytes even when the parsed content is equal.

**How to apply:** Keep serialization authorities explicit per protocol. Hash
retained preimages verbatim; never normalize historical evidence to make two
protocols appear identical.

Treat initial request submission as intent, not final approval of the server's
eventual exact scope. Require owner inspection and explicit digest attestation
after server finalization, before the separate reviewer's decision.

**Why:** A form cannot approve nonce, expiry and other server-finalized bytes
that the owner has not yet seen. Collapsing creation and approval silently
broadens what the authenticated owner attested.

**How to apply:** Preserve this distinction when extending the real binding
ceremony. Human-review records remain unsigned attestations, not activation
authority or objectively proven human independence.

Never expand a human-review-only scope into permission to use a source's private
key. Local possession testing needs a new explicitly purpose-limited scope,
with both humans approving its exact terms before challenge issuance.

**Why:** Consent to review proposed ownership is not consent to perform signing
operations with a working native key. A valid possession signature also does
not establish physical-device identity or legal authority over legacy evidence.

**How to apply:** Preserve old scopes verbatim. Keep manual possession testing,
future production observation key use, physical witness, activation/revocation
authority and capture as distinct approvals/evidence. Never upgrade a successful
key-signature verdict into automatic source admission.

Preserve the native key's existing owner and restrictive permissions during a
manual possession ceremony. Never make a root-owned key user-readable for CLI
convenience, and never elevate a signer directly from user-writable Downloads.

**Why:** Consent to one purpose-limited signature does not authorize moving or
weakening key custody. Previously checked user-writable tool files can change
before elevated execution.

**How to apply:** When root is the existing key owner, use narrowly scoped local
privilege with a protected system runtime and freshly staged, root-owned copies
of the independently reviewed, exact-hash tool bytes. Staging must not open the
key or alter installed services. This preparation is not signed-release,
physical-device or production-activation qualification.
