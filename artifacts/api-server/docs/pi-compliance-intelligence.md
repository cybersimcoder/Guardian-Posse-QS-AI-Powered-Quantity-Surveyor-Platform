# Owner-bound Pi lifecycle compliance-intelligence API

## Endpoint

`GET /api/compliance-intelligence/pi-lifecycle/mine`

Requires the existing Pi owner session middleware. The response is private and
`no-store`; it is always scoped to the authenticated `clerk:<userId>` or
`platform:<userId>` subject. Deployment-wide and email-only aggregate identities
are rejected. Pi1 records additionally require a verified primary email because
the existing project relationship is `qs_projects.owner_email`. Caller-supplied
owner, project, workspace, or node identity filters are not accepted.

Optional query parameter: `limit` (integer 1–100, default 100), applied to the
Pi1 command and Pi2 signed-evidence adapters. Pi2 campaign authorizations are
limited to 20, and each campaign lifecycle view uses the existing maximum
100-event global-ledger verification window. Each bound is disclosed in
`limits`; truncation and incomplete ledger windows produce explicit `gaps`.

## Response shape

```json
{
  "contract": "gp.compliance-intelligence.pi-lifecycle.v1",
  "ok": true,
  "capturedAt": "ISO-8601",
  "scope": {
    "type": "signed_in_owner",
    "reference": "owner:<opaque hash>",
    "aggregate": false
  },
  "freshnessPolicy": {
    "maxAgeSeconds": 86400,
    "basedOn": "latest persisted source record timestamp; not a device heartbeat or inferred execution time"
  },
  "catalogBinding": {
    "framework": "CMMC-L2 / NIST-800-171",
    "version": "NIST-SP-800-171-REV2-CMMC-L2",
    "controlCount": 110,
    "sourceUris": [
      "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf",
      "https://csrc.nist.gov/files/pubs/sp/800/171/r2/upd1/final/docs/sp800-171r2-security-reqs.csv"
    ],
    "localRegistry": "CMMC_L2_REV2_CANONICAL_IDENTIFIERS",
    "upstreamFreshness": "not_reverified_by_this_projection",
    "lastReverifiedAt": null
  },
  "sources": [],
  "coverage": {},
  "campaigns": [],
  "events": [],
  "controlMappings": [{
    "mappingId": "pi1-remote-command-authorization-v1",
    "version": "1.0.0",
    "sourceClass": "pi1_governed_command",
    "status": "provisional_not_approved",
    "coverageStatus": "observed_candidate_records",
    "observedRecords": 1,
    "basis": "Human-readable draft rationale",
    "controls": [{
      "framework": "CMMC-L2",
      "controlId": "AC.L2-3.1.15",
      "nistControlId": "3.1.15",
      "registryVersion": "NIST-SP-800-171-REV2-CMMC-L2",
      "registryBinding": "CMMC_L2_REV2_CANONICAL_IDENTIFIERS"
    }],
    "humanReview": {
      "required": true,
      "status": "not_reviewed",
      "reviewerId": null,
      "reviewedAt": null,
      "decision": null
    },
    "satisfactionStatus": "not_assessed",
    "certificationStatus": "not_claimed"
  }],
  "mappingStatus": {
    "status": "provisional_not_approved",
    "mappingSetVersion": "gp.pi-lifecycle-draft-mappings.v1",
    "humanReviewRequired": true,
    "approvedMappingCount": 0,
    "satisfactionStatus": "not_assessed",
    "certificationStatus": "not_claimed"
  },
  "gaps": [],
  "integrityBoundary": {},
  "limits": {}
}
```

### Supported source classes

- `pi1_governed_command`: Pi1 commands joined through a project owned by the
  verified primary email, with non-null project-scoping metadata. Includes
  persisted approval reference and command/result hash fields. Their SHA-256
  shape is checked, but content hashes are not recomputed by this projection.
  `accepted` is
  nonterminal. Terminal acknowledgements are identified only when a recognized
  terminal status and `acknowledged_at` both exist; Pi1 acknowledgements are
  credential-authenticated, not node-signed.
- `pi2_campaign_authorization`: the exact persisted campaign policy fields from
  campaigns joined to `pi2_campaign_owner_bindings` for the authenticated
  owner. This shows policy/approval metadata, not an execution result.
- `pi2_command_lifecycle`: only events for those owner-bound campaigns. Each
  carries its persisted event hashes and a ledger verification scope. The
  event hash chain is verified at read time over the bounded global tail, then
  filtered to owner-bound campaign events. A terminal result is labeled as
  historically signature-verified only when it is a valid result/failure
  event with status `done` or `error` and reason
  `enrolled_device_signature_verified`. That reason records the ingress-time
  Ed25519 verification result; the node signature is not reverified here
  because the signature/key material is not retained by the lifecycle row.
  Bearer-reported results and other terminal/failure events remain separately
  identified.
- `pi2_signed_passive_evidence`: persisted receipt metadata joined back to the
  same owner’s campaign binding. This is passive evidence and is explicitly
  not execution proof. The receipt was signature-verified at ingestion but is
  not reverified by this projection; capture origin and analysis are not
  independently verified.
- `spiderclaw_governed_actions`: currently `unsupported_owner_binding`. Intake
  receipts have source IDs rather than owner IDs, and SpiderClaw scheduled jobs
  lack persisted owner/approval bindings in this adapter. No global records are
  queried to fill this gap.

Every source reports `status`, observed/total counts when available, and
`freshness` (`fresh`, `stale`, or `unknown`) based on the persisted record
timestamp. `gaps` distinguish unavailable adapters, stale/unknown freshness,
truncation, missing acknowledgements, and ledger limitations. A source failure
does not remove results from another source.

## Control mappings and interpretation

`controlMappings` contains a bounded, versioned DRAFT association for each
supported source class and a draft gap reference for unsupported SpiderClaw.
These are candidate references, not an approved or verified crosswalk.
References are restricted to the canonical NIST Rev. 2 110-identifier set,
bound to `CMMC_L2_REV2_CANONICAL_IDENTIFIERS`, with paired CMMC L2 and NIST
identifiers where a reference is available. Draft rules are limited to:

- Pi1 governed commands and Pi2 campaign authorization → 3.1.15 (AC.L2,
  authorization of remote privileged execution).
- Pi2 lifecycle records → 3.3.1 and 3.3.2 (AU.L2 audit records and traceability).
- Pi2 signed passive receipts → 3.3.1 as a candidate for human review only;
  passive receipts are not execution evidence.
- SpiderClaw → 3.1.15 and 3.3.1 as expected evidence references only.
  Observed coverage remains zero because no owner-bound receipt is supported.

Every draft mapping includes its own `observedRecords` and
`coverageStatus` (`observed_candidate_records` or
`source_gap_no_observed_records`), separate from the mapping approval status.
Each candidate is `provisional_not_approved`, has `humanReview.required=true`
and `humanReview.status=not_reviewed`, and explicitly reports satisfaction as
`not_assessed` and certification as `not_claimed`. The projected catalog
identifier set is the canonical local 110-ID registry; this endpoint does not
re-fetch publisher material, so `catalogBinding.upstreamFreshness` is
`not_reverified_by_this_projection` and a corresponding gap is returned.
The mapping rationale is review guidance, not an assurance claim.

The endpoint returns source records, not an inferred terminal graph. It does
not conclude that an event absent from the returned window never occurred,
infer action success from telemetry/heartbeat, infer a command result from
campaign status, or infer control satisfaction from an approval or hash.