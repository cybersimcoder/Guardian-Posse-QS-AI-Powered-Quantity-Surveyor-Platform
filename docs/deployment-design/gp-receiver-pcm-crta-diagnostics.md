# GP receiver PCM and CRTA telemetry investigation

## Observations — 2026-11-14 UTC

Read-only requests through the existing pinned GP read client returned HTTP 200
from the production receiver. The PCM snapshot generated at
`2026-11-14T01:25:26.800407+00:00` reported:

| Observation | Receiver value |
| --- | --- |
| Overall boot complete | true |
| PCM boot complete | false |
| PCM registered / loaded / failed | 0 / 0 / 0 |
| Governor enabled | true |
| Governance chain marker | NO_RECEIPTS |

This confirms current receiver-reported gaps, not a stale browser rendering.
Legacy request HMAC and HTTPS do not independently verify a CRTA receipt or
the response's cryptographic provenance.

## Receiver source and serving-runtime gap

The receiver repository is `cybersimcoder/guardian-posse-cybersecurity`, branch
`main`, separate from the QS/Hub repository and its `master` branch.

The PCM observer/bootstrap repair was merged through receiver PR 18 on
2026-10-15. Current receiver source still installs the observer before blueprint
registration and calls PCM boot after the legacy registration sequence.
Its PCM status includes registration-scope and coverage-provenance fields.

The authenticated live PCM snapshot lacks those provenance fields and still
reports an empty registry while serving registered relay routes. The inspected
receiver endpoint passes PCM status through rather than projecting those fields
away. This is inconsistent with the inspected repaired implementation.

Do not infer a particular serving commit from that discrepancy alone. Verify the
actual deployed revision, application root, entry point and worker imports before
claiming the repair is running. A merged PR is not deployment evidence.

## What NO_RECEIPTS actually means here

The inspected legacy governance endpoint reads a process-host JSON chain-state
cache. A missing, unreadable or invalid cache becomes an empty object; the endpoint
then reports `NO_RECEIPTS` whenever that object lacks a chain root. Conversely,
the presence of a root produces `INTACT` without a full cryptographic chain check.

Neither label is an exhaustive query of the VeriGate or issued-certificate
ledger. An enabled Governor, a populated chain-root cache, a transport check-in
or an old sender-side `relayed` marker cannot establish receiver acceptance.

## Required receiver-side closure

1. Identify and retain the serving build revision and startup configuration.
   Use the receiver's own reviewed release process; preserve its data, approved
   relay identity, secrets and signing configuration. Publishing QS does not
   publish this receiver.
2. Confirm actual witnessed registration: a positive observed inventory,
   matching loaded/registered counts, zero failures and completed PCM boot.
   Compare it with an independently approved expected inventory; reconciled
   counts alone do not prove action coverage.
3. Qualify real enforcement separately from the Governor's enabled flag.
4. For one explicitly approved, owner/project/relay-bound CRTA receipt, verify
   the exact ID and digest, receiver acknowledgement, retained receiver readback
   and idempotent retry. Do not manufacture a receipt or backfill old acceptance.
5. Keep missing receiver evidence, cached status, certificate issuance and
   compliance determinations separate.

## Separate screenshot findings

- Hosted sessions cannot read native Mac bridge or admission-candidate files.
  Those views must be checked in the installed Hub's local operator context;
  cloud telemetry does not supply native execution evidence.
- An unconfigured Codebook Full evaluation and blocked promotion must remain
  blocked until the signed artifact, pinned signer trust, named authority and
  independent workload acceptance exist. This does not establish that the
  separate NC2 lossless codec is unavailable.

The QS telemetry display now labels a fresh empty/incomplete inventory BLOCKED,
keeps stale evidence UNKNOWN, and never promotes consistent counters or Governor
enablement into verified coverage or CRTA acceptance.
