# Sovereign Hub evidence workflow

These source changes repair the Event Ledger, Candidate Evidence Review and
Staged Posture Packs on `/sovereign-hub`. Source checks do not install them on
the physical Mac, refresh prebuilt installers or establish hardware acceptance.

## Local and hosted custody

The page shares one session transport across its sections. Local requests use
`/api/platform/hub-governor/learning`, omit browser cookies and require an
independently verified platform bearer. The server owns the identity and
permissions. Local evidence is scoped to `platform:<verified subject>`, never
joined to hosted data by the local account email.

The original hosted namespace remains `/api/governed-learning`. Cookie-only
hosted sessions remain supported; cache identity also changes when the verified
hosted subject changes. Failed requests do not display as successful empty
lists or reuse previously visible records.

## Ledger

The summary selects up to 100 owner-scoped receipt-linked records directly,
instead of searching the latest general API traffic for a surviving receipt.
The ledger has explicit refresh, text filtering and exact reference/detail
inspection. Local diagnostics, checksum-bound workflow records and legacy
reference-only records retain different kinds.

Review, new staging and successful metadata compression trials append their
workflow record in the same transaction as the corresponding saved state.
A failed ledger write rolls back the action. These SHA-256 checksums are not
signatures, CRTA chain attestations, remote delivery acknowledgements or
certification. Existing records are not retrospectively upgraded.

## Candidate review

Optional evidence sources report availability independently. Missing legal,
feedback, governance, package or preparation tables cannot hide available
reference candidates. The local diagnostic adapter accepts only current,
key-verified successful checks, retaining their limited diagnostic scope.
Stored candidate IDs/digests remain stable across reads.

Only an evidence administrator may review. The UI requires explicit decision
confirmation, permits a bounded optional reason, and shows references, hashes
and the saved review record. The decision is preparation consideration only.
The current displayed disposition is checked under a row lock; a changed
disposition fails instead of silently replacing that decision. Revisions with
the same disposition are serialized and retained in the workflow history.

## Staged packs

The operator explicitly selects an active same-owner enrolled target. There is
no automatic first-target choice or enrollment by network/Hub presence. Missing
targets remain an enrollment prerequisite, not a synthetic successful stage.

Staging checks approval and target ownership/state under transactional locks.
Repeated staging returns the actual retained snapshot and does not append a
duplicate stage event. Inspect the manifest to see its target fingerprint,
candidate digest, regulation mappings and staged-byte checksum.

Staging never activates codebooks, trains models, modifies the target or claims
compliance. Native preparation imports are not enabled by this update.

Metadata compression trials recheck current candidate approval and the staged
checksum. Revoked approval or changed bytes block the trial. A completed trial
is lossless only for its exact staged metadata input. It is `NOT_DELIVERED`;
it does not qualify an approved corpus, native codebook receiver or physical
Nucleus installation. Expansion is displayed as larger, not as positive savings.

## Physical installation boundary

The operator supplied on-disk baseline hashes for the working Mac. Those hashes
alone do not prove the executing process or approve replacement. Preserve the
existing installation, accounts, keys, journals, database and nginx gateway.
Do not broad-pull, overwrite or restart it based on these source tests. A
baseline-matched recoverable transfer and authenticated equipment validation
remain necessary before claiming this workflow is operating on that Mac.
