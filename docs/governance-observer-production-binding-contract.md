# Prospective owner binding: implementation contract for review

The [local key-possession step](governance-observer-local-possession.md) now
implements a separately consented, manual, domain-separated challenge path.
It proves only the expected software key signed that challenge. It does not
complete this production contract or provide physical-device attestation,
trusted activation/revocation authority, capture consent or receiver admission.

**Date:** 2026-10-19  
**Status:** DRAFT / NOT APPROVED / NOT IMPLEMENTED. This document is not an
enrollment credential, ownership finding, approved production protocol or
permission to process real receipts.

Implementation note: a separately versioned, durable authenticated **human-review
request phase** is now implemented. It includes explicit owner approval of the
server-created scope digest, designated reviewer approval/rejection, expiry and
withdrawal. That phase does not implement or approve this production activation
contract. See [the current workflow and limits](governance-observer-live-integration.md).

## Completed prerequisites versus unfinished work

The fixture model, focused threat review and live authenticated metadata
preflight are implemented. The preflight never grants admission.

Real owner/reviewer authentication for a binding ceremony, an independently
verified source witness, production signing authority and source-specific
custody/retention are not established. No production binding may be inferred
from the completed preflight, this draft or a general request to integrate Zo.

## Required authorities and records

1. **Owner:** an immutable, server-verified cloud subject. Email, local platform
   identity, public node label and global admin visibility cannot substitute.
   An explicit human attestation must identify the authority being asserted;
   authentication alone does not establish legal title.
2. **Independent reviewer:** a different authenticated human subject with
   explicitly assigned review authority. Neither an AI persona nor a second
   signature controlled by the owner is independent approval.
3. **Device:** the exact independently pinned Ed25519 DER SPKI fingerprint,
   source identity and witnessed installed runtime. A possession signature alone
   cannot establish owner authority or physical-host provenance.
4. **Server authority:** independently verifiable activation and revocation
   records, trusted time and defined key custody, recovery and rotation. A hash
   checksum or unsigned JSON response is not that authority.
5. **Custody approval:** the actual local verification host, permitted source,
   exact acquisition scope, retention/deletion policy and authorized operators.
   Real payloads, preimages and full trust files remain off this cloud workspace.
6. **Policy:** an approved versioned contract covering all of the above, bounded
   validity, dispute/compromise handling and independent evidence retention.

The intended initial source is Sovereign Pi1 and the local verifier is the
operator's MacBook Pro. Intended equipment is not qualified source identity.

## State machine and transaction boundary

Proposed states are `DRAFT`, `PENDING_APPROVALS`, `PENDING_DEVICE_PROOF`,
`ELIGIBLE_FOR_CONSUMPTION`, `CONSUMED`, `EXPIRED` and `REVOKED`. These are proposed
ceremony states, not existing API statuses. Capture/collector activation is a
separate authorization after binding and must not be a side effect of any state.

- Challenges must bind the exact owner/reviewer/source, key fingerprint,
  deployment, approved policy, custody record digest, nonce, epoch and bounded
  expiry. Changing any binding invalidates the approvals.
- All approval/possession evidence must be tied to the exact stored challenge.
  Pending or expired approvals cannot authorize device effects or observations.
- Consumption must serialize competing source claims and atomically retain the
  one-use claim, activation record, binding epoch and initial observation context.
  Death before commit must leave no half-binding; lost responses must be
  recoverable without issuing a second grant.
- Observations must sign unpredictable post-consumption context and exact
  owner/source/epoch/policy bindings. A future timestamp is not proof that a
  signature was made after admission.
- Expiry, revocation and compromise policy must fail closed at admission.
  Historical reports must distinguish past facts from current authority.
- External evidence publication/retry and transaction recovery need a specified
  reconciliation protocol. An unsigned outbox row is not receiver acceptance.

The SQLite fixture's clock, approval keys and mutable reports are not the
production implementation of these requirements.

## Legacy preservation and unresolved key-use decision

Existing NULL-owner keys and receipts remain unchanged and segregated.
The current enrollment fingerprint scope guard must remain unchanged.

An approved future protocol must explicitly resolve whether it can reference an
existing legacy device key for **new-format prospective observations**, or needs
a separately authorized new source key. Neither path is selected here:

- Referencing a historical key cannot assign its old receipts to a new owner.
- A separate binding table cannot become an undisclosed bypass of the current
  cross-scope fingerprint guard.
- New-key provisioning/rotation requires explicit target approval, continuity,
  recovery and evidence; it is not an automatic fix for an ownership failure.

Until that decision and its authority are reviewed, no real binding challenge
or enrollment exception should be issued.

## Evidence and data contract

The future format must be distinct from the fixture schema and legacy receipt
format. It must bind exact source identity and observation context, preserve
canonical signed bytes and reject ambiguous number encodings and unknown fields.
Re-serializing or redacting a legacy payload does not preserve its signature.

Signed observations containing receipt hashes do not, by themselves, prove
underlying receipt validity, underlying action time, historical ownership,
receiver acceptance or a complete action chain. Local receipt verification
must remain separately reported with independently pinned trust.

Cloud exports, including any Zo view, remain owner/source-scoped metadata only
unless a separate custody change is explicitly approved. Missing terminal
events, stale evidence and unsupported adapters remain gaps, not success.

## Acceptance required before live admission

- Anonymous, platform/email-only, delegated-reader and wrong-owner attempts fail.
- Owner and reviewer cannot substitute for each other or approve altered scopes.
- Device substitution, wrong pin, stale policy and unapproved custody fail.
- Concurrent claims and exact/altered replays cannot create duplicate authority.
- Commit interruption, response loss, expiry, revocation and clock recovery
  preserve exact prior facts and deny unauthorized new observations.
- Canonical format rejection and local receipt verification retain their
  distinct guarantees; legacy history is byte/owner-preserved.
- Production authority, local installed version and physical-host acceptance
  are witnessed. Synthetic tests and metadata matches are insufficient.
- Capture remains separately off/not-requested until explicitly approved.

## Remaining operator decisions

Establish the actual owner and independent reviewer through authenticated
interfaces, approve the source/key-use path and local custody record, and approve
the production authority/retention design. Do not supply credentials, private
keys, raw receipts or full trust manifests in chat.

Related: [threat review](../threat_model.md),
[current preflight](governance-observer-live-integration.md),
[Zo integration sequence](zo-spiderclaw-nucleus-verigate-integration.md).
