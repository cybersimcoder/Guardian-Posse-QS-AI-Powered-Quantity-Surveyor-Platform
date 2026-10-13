# Mac mini source-integrity correction: staging and continuation

## Bound source change

This candidate is based on the reviewed portability source
`97241a7b5169b540fc94047196e90f85db272248`.
It separates the Mac Hub source-build inventory from complete release-media
verification. It does not remove native LSOA or other products from the catalogue.
Separate native media, signatures and activation remain explicitly unverified.
Default complete-release checks still reject missing or changed archives.

The source-build profile inventories API runtime files, the Nucleus SDK, AI
Governance Evidence and the Guardian QS/customer legal frontend. Later full-Hub
application startup/build coverage and fresh execution/readback require their
own target observations; this initial profile is not all-product acceptance.

## Preserve the failed setup

The earlier installer created `guardian_posse_mini_hub` and the review
checkout's private `.env.offline`, then refused the absent native LSOA archive.
It did not reach its credential/schema/activation phase. Preserve:

- The original and occupied review checkouts.
- The new database and configuration, without exporting their contents.
- Existing Edge startup, nginx, Pi1 enrollment and device keys.
- The independently completed isolated build and historical receipts.

Do not rerun a fresh-install command, patch tracked files in the occupied
checkout, reset/clean that checkout, fabricate archives, copy MacBook identity,
or claim that preserving state proves its custody.

## Source-only staging

Use the exact new commit and tree provided in the authenticated handoff.
Fetch that immutable commit through the existing approved GitHub connection.
Create a new detached worktree at
`$HOME/GuardianPosse-Mini-Hub-Source-Integrity-Review` only if that destination
is absent, including dangling links. Verify the source pin there using the
maintained verifier. This is source staging only: no dependency install,
database access, model change, key generation, build or service activation.

## Before continuation

Obtain native read-only observations confirming:

1. The failed review and the newly staged candidate are the expected sources.
   Generated files in the failed review must be preserved, not silently reverted.
2. The private configuration exists, is operator-owned and non-linked; compare
   bytes/fingerprints locally without printing values or uploading the file.
3. The selected database is the intended local store; count relevant schema/
   account metadata without reading records. An expected empty database is not
   proof of accepted recovery, and unexpected state is not permission to erase it.
4. Whether real Hub/codec/SpiderClaw credentials or startup services already
   exist. Absence of default paths is not global key absence.
5. Ports and firewall policy remain unchanged and no previous installer/build
   process is still running.

Then issue a separately bounded continuation command appropriate to the actual
state. Reuse existing configuration/store only through reviewed custody and
backup/migration paths. Never assert `--backup-restore-confirmed` without the
operator's actual applicable recovery acceptance, or rewrite linked historical
receipts for the new source. No automatic cutover is authorized by source staging.

## Remaining acceptance

The candidate still needs native compilation/inventory verification, genuine
credential custody/enrollment, configured local authentication, actual Nucleus
roundtrip and integrated SpiderClaw/PCM/terminal VeriGate receipts, trusted Hub
binding, signed fresh Pi1 continuity, and restart/reboot acceptance. Native
security controls, signed release delivery, and receiver acknowledgement stay
separate gates. Neither source tests nor successful HTTP probes establish
production readiness or certification.
