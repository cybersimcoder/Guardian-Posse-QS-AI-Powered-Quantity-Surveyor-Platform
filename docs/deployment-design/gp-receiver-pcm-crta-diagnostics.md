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

## Follow-up live checks and deployment access — 2026-11-14 UTC

The existing pinned read client returned fresh authenticated HTTP 200 responses
for the manifest, PCM telemetry and governance at approximately
`2026-11-14T01:43:08Z`. PCM remained at 0 registered, 0 loaded, 0 failed and
boot incomplete, without registration-scope provenance. Governance still
reported `NO_RECEIPTS`.

The explicit read-only v2 security-capabilities probe returned HTTP 404.
Consequently, a current, authenticated v2 receiver descriptor and its exact
owner/project/relay evidence grant have not been qualified. No evidence delivery,
readback mutation, identity replacement or protocol migration was attempted.

The public `/readyz` returned HTTP 200 with `ready: true`,
`initialization_complete: true` and `evidence_check: passed`.
The reviewed `startup_evidence_gate.py` checks initialization and critical-route
regulatory citation coverage. That predicate does not test PCM registration,
Governor action enforcement, receipt signatures or retained receiver custody.
A green readiness result therefore does not resolve the PCM discrepancy.

This workspace's deployment metadata identifies the QS/Hub domains, not the GP
receiver. Its deployment logs cannot establish the GP serving revision. The
receiver GitHub repository has no deployment records establishing that revision.
Its reviewed read-only Cloud Run inspector could not retrieve metadata here:
the installed Google Cloud CLI reported unavailable authentication. This is an
access blocker, not evidence of a missing Cloud Run service.

A separate read-only Cloud Console lookup initially stopped at Google sign-in.
After the user completed the secure browser handoff, console metadata inspection
became available. CLI authentication remained separate; no credentials were
exported or transferred from the browser.

### Candidate deployment observed after browser sign-in

The console inspection observed the following in project `cpwe-ai-pcaas`,
region `us-central1`, service `guardian-posse`:

| Metadata | Observed value |
| --- | --- |
| Traffic-serving revision | `guardian-posse-00064-bmn`, 100% |
| Image digest | `sha256:6684b1c8fad6b2cc6423517243eb03a838b6849065122f13e1bcecec0e1ed0e5` |
| Matching Artifact Registry tag | `e7e3244959cea8ac7860f275a0889be0540c423c` |
| Command override | None; container entrypoint |
| Linked build/source information | Not available in the inspected revision view |

Artifact Registry confirmed that this commit-named tag resolves to the same
digest as the candidate revision. This establishes a tag/digest association,
not the actual worker's imported source bytes or independently attested build
provenance.

The public domain's backend remains unverified:

- Public DNS resolved `gpcybersecurity.com` to `34.111.179.208`.
- The inspected project's Cloud Run Domain Mappings list was empty. This does
  not rule out an external load balancer or another routing layer.
- The project's Load Balancing view failed to load. Its Cloud DNS view reported
  that the API was unused or disabled. Neither failure establishes absent routing.
  No APIs were enabled or resources changed.
- A uniquely marked, read-only public `/readyz` request returned HTTP 200 at
  `2026-11-14T02:01:14.902Z`. A bounded candidate-service request-log query did
  not witness that marker. Logging delay, unavailable data or an unmatched query
  remain possible; the routing result is UNKNOWN, not proven absent.
- A new authenticated public PCM read generated at
  `2026-11-14T02:01:22.102935+00:00` still reported 0 registered, 0 loaded,
  0 failed, boot incomplete and Governor enabled.

Identify the actual public domain/load-balancer backend before changing a
candidate deployment. Do not blindly reapply the already-merged PCM repair,
redeploy an unbound service, or treat the tag match as proof of imported code.
No deployment, module activation, receipt submission or certificate issuance
was performed during this inspection.

### Operator-confirmed project and startup-error lead

The user confirmed that the current Cloud Run project, `cpwe-ai-pcaas`, routes
`gpcybersecurity.com`. This establishes operator-supplied investigation scope;
it does not replace the outstanding independent routing or worker-import proof.

A read-only console inspection of revision `guardian-posse-00064-bmn` found
historical Cloud SQL instance-lookup errors and initialization traces through
`initialize_heavy_services` and `_init_database_and_models`.
The reviewed receiver source runs database/model initialization before bulk
blueprint registration and `_platform_pcm.boot(app)`. Database initialization
failure is therefore a concrete startup lead, not a proven explanation of the
current public PCM response. The inspected exception handler already marks
initialization failed and `APP_READY` false; do not invent a patch claiming that
it unconditionally marks a failed initialization ready.

The browser connection closed before the PCM-completion and build-provenance
checks completed. One bounded fresh-session recovery reached Google sign-in;
prior authentication was not restored or transferred. Further inspection
requires secure user sign-in, not changes to database credentials, IAM,
initialization order or readiness gates.

The recovered-session sign-in handoff timed out. Console inspection was paused;
no further authenticated observations were made after recovery. The Cloud SQL
startup-error lead remains historical and unproven as the current PCM cause.

### Receiver-owner handoff

Use the receiver's existing authorized Google Cloud environment and checkout.
Confirm the target project, region, service and domain mapping with the receiver
owner; the inspector's defaults are not independently verified deployment
identity. From that checkout, run:

```sh
python3 scripts/inspect_cloud_relay_readiness.py
```

That existing script only reads service/revision/domain metadata and allowlists
its output. It reports secret-reference presence without retrieving secret
values. Share its redacted JSON report, not credentials, raw environment values
or raw service descriptions. A `not_tested` result is not a successful check.

Then, in the receiver environment:

1. Resolve the domain's actual traffic-serving revision(s), image/build provenance
   and WSGI command. A latest-ready revision with no traffic is not sufficient.
2. Inspect revision-scoped startup logs and actual worker import provenance for
   `app`, `nucleus`, `platform_control_module` and `pcm_bootstrap`. Compare with the
   reviewed receiver `main`; retain the distinction between checkout files and
   code loaded by serving workers.
3. Diagnose before changing deployment settings. Preserve data, signing material,
   relay identity, legacy reads and independent native-device restrictions.
4. Use the receiver's reviewed release process for an approved fix, then witness
   its real registration inventory. Do not populate counters or cache roots to
   manufacture readiness.
5. Keep receipt-custody qualification blocked until the actual capabilities and
   exact approved owner/project/relay-bound receipt contract exist. Check its
   acknowledgement, retained readback and exact retry separately; do not create a
   test certificate or submit an arbitrary production receipt.
