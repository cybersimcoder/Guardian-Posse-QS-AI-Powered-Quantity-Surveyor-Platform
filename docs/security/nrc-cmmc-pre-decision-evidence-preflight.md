# NRC and CMMC pre-decision evidence prerequisites

## Scope of this increment

The existing AI Governance Evidence nuclear-pilot status API and pilot detail
view now offer a selected-framework evidence preflight. Operators can select
NRC and CMMC framework versions together; the preflight evaluates all requirements
in those catalogs, including requirements without applicability records.

This is a prerequisite report, **not an action-admission enforcement gate**.
It does not change Governor approvals or execute a model, release a nuclear
decision, certify compliance, or authorize Zo/SpiderClaw operations.

## Deterministic process

The existing project-access guard runs before pilot evidence is loaded.
Accepted broker sources are reverified through the existing bounded refresh
path before the report is derived. The report then uses canonical server records:

- Active project/pilot and explicitly selected framework version IDs.
- Catalog authority records, source hashes, availability and retirement state.
- The complete selected requirement catalog, not just mapped controls.
- Explicit scoped applicability, rationale and deciding actor.
- PASS verification bound to the same applicability and evidence reference.
- A finite, unexpired verification window.
- Non-revoked source evidence with a valid SHA-256 and VERIFIED state.
- Source reverification no older than five minutes and not future-dated.
- Independent ACCEPTED review bound to that exact verification. The reviewer
  cannot be its verifier or any current implementer.
- No unresolved OPEN/IN_PROGRESS POA&M. An earlier unresolved issue takes
  precedence over a newer closed issue.

The CMMC Level 2 catalog must match the existing complete canonical identifier
set, not merely contain 110 arbitrary rows. No Rev. 3 replacement or control
remapping is introduced. The preflight does not independently update or assert
the current legal baseline; it evaluates the existing controlled catalog.

N/A requires an explicit scoped rationale and does not count as accepted
evidence. An all-N/A scope is never promoted to evidence-ready decision review.
Missing selections, empty/unknown catalogs, partial depth, pending applicability,
stale evidence, non-independent review and truncated catalogs remain blocked.

At the same evaluation time, the same records produce identical counts and
snapshot hashes. The denominator and counts are integers, not a compliance score.
The checksum is SHA-256 over sorted-key canonical JSON of the report, excluding
`snapshotSha256`; array order is retained. The UI downloads that unsigned JSON.
No evidence bytes or raw AI output are added to the report.

## Claims and availability boundaries

Even when evidence prerequisites are ready, the result is only
`READY_FOR_INDEPENDENT_DECISION_REVIEW`. Every result explicitly retains:

- `mathematicalQualification: NOT_EVALUATED`
- `decisionAdmission: NOT_AUTHORIZED`
- `offlineQualification: NOT_TESTED`
- `sourceAuthorityScope: STORED_CUSTODY_RECORDS_NOT_BYTE_VERIFICATION`
- `certification: false`

Catalog authority metadata is not fresh verification of publisher bytes. The
report checksum is not a signature or source authentication. This snapshot is
not an execution lease, a production promotion or a reusable action permit.

Selecting catalogs does not approve applicability or persist a new policy.
The query cache distinguishes exact selections. A stale response for another
selection is not shown as current; read failures are explicit. Existing evidence,
history, native installations, source keys and production policy are unchanged.

Zo Computer working with SpiderClaw to contribute evidence is the operator's
intended workflow, not a source admitted by this increment. Preserve the existing
Zo-initiates-approved-metadata boundary. No reverse Zo credential, live host
authority, new direct-source label or self-review permission is introduced.
Real engineering mathematics, authenticated collection admission, byte-level
source qualification and Governor enforcement remain separate required work.
