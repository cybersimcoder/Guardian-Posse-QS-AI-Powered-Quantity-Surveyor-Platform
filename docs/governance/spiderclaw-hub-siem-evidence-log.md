# L3-04 offline evidence log

Use this pilot to gather a reviewable record without copying route exports
or SIEM logs. The evidence owner first authorizes the use of the input
metadata and verifies the workspace, routing scope, source and dates.
Keep the originals in their existing approved custody.

## Record and verify

From the reviewed project checkout, with Node.js and a separately controlled
local directory (`chmod 700` on macOS/Linux; private user ACL on Windows):

```sh
node scripts/training/spiderclaw-siem-evidence-log.cjs record review-log pilot-office boundary-review approved-metadata.json
node scripts/training/spiderclaw-siem-evidence-log.cjs verify review-log pilot-office boundary-review
```

The command arguments identify the workspace and scope the operator intends
to review. They are not authenticated workspace credentials. Use opaque
identifiers only and do not put site names, customer names, IP addresses,
secrets, or personal data into the identifiers or filenames. Only the custodian
should have write access, including to parent directories. Do not use a shared
drive or run the pilot with elevated privileges.

Use the following **synthetic** JSON shape. Adjust UTC timestamps to the
approved review window for the exercise. The repeated-letter hashes in this
example are synthetic placeholders, **not** digests for actual source files.
For operator-supplied metadata, provide the independently verified digests
of the approved inputs and never supply the originals to this script.

```json
{
  "evidenceClass": "SYNTHETIC",
  "windowStart": "2026-11-20T15:00:00.000Z",
  "windowEnd": "2026-11-20T15:30:00.000Z",
  "routing": {
    "workspace": "pilot-office",
    "scope": "boundary-review",
    "ref": "ev-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "sourceSha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "observedAt": "2026-11-20T15:10:00.000Z",
    "kind": "ROUTING_EVIDENCE"
  },
  "siem": {
    "workspace": "pilot-office",
    "scope": "boundary-review",
    "ref": "ev-cccccccccccccccccccccccccccccccc",
    "sourceSha256": "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    "observedAt": "2026-11-20T15:11:00.000Z",
    "kind": "SYNTHETIC_HUB_OBSERVATION"
  },
  "handoff": "QUEUED_REPORTED"
}
```

`siem: null` records the observation gap without pretending there were no
events. A within-window pair in a recent review is only a possible association.
Stale or partial material does not produce a current correlation. A reported
queue is not acceptance. Wrong-scope records, unexpected fields, future timestamps
and attempts to promote synthetic SIEM evidence to operator-supplied evidence
are rejected without adding their payloads to the log.

Each entry links to the previous entry by SHA-256 over sorted-key JSON. The
record result displays a checksum. Retain the latest checksum independently
against the review record and pass it as the optional final argument to
`verify` to catch an unexpectedly shortened or replaced log. This is a
local consistency check, not a signature, trusted timestamp, source verification,
or protection against an administrator replacing files. The CLI never signs,
exports, opens the global feed, marks a control MET, or identifies a threat.
If a lock remains after interruption, stop and ask the custodian to confirm
no writer is running before addressing it; do not delete the log.
