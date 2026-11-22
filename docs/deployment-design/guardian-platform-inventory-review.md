# Reused-project inventory — required review worksheet

**Project: `creatorvault-467515` (Guardian Posse Platform; previously BartrBarn).**
**Status: NOT COLLECTED HERE / NOT REVIEWED.**
Use the separate reused-project inventory work (task 2048). Do not provision,
enable APIs, link billing or copy data to complete this worksheet.
Do not inspect `cpwe-ai-pcaas`; that receiver is excluded.

## Evidence requirements

Store raw inventories in an approved private location, not a public page or
source repository. This worksheet contains metadata and review references only:
no credentials, connection strings, private row/object contents, principal
personal information or secret versions' payloads. Use dated collection
receipts, scopes and coverage, not a screenshot of the renamed project.

For each row replace UNKNOWN with a factual result or a specific access gap.
Do not treat a disabled API, permission denial or unlisted region as EMPTY.

| Inventory area | Evidence / coverage required | Current result / disposition |
|---|---|---|
| Project identity and ancestry | ID, display name, lifecycle, organization/folder policies | UNKNOWN |
| Billing and existing costs | linked status, spend/commitments, budget owner; no changes | UNKNOWN |
| IAM and service identities | inherited/project/resource roles, public grants, keys, WIF, old principals | UNKNOWN |
| Enabled APIs and quotas | read-only current status; no enablement | UNKNOWN |
| Workloads, all regions | Run services/revisions/jobs, Functions, VMs, GKE, App Engine and dependencies | UNKNOWN |
| Builds and repositories | triggers, schedules, Artifact Registry, build identities, deployment source | UNKNOWN |
| Databases | SQL, Firestore, other stores; location, owners, backups/PITR, retention | UNKNOWN |
| Object storage | buckets/location/replication, IAM/ACL, retention/holds, lifecycle, dependencies | UNKNOWN |
| Secrets and keys | resource names/replication/IAM/KMS metadata only; never payload access | UNKNOWN |
| Network and routing | VPC, subnets, firewall, NAT, IPs, LB/NEG/certificates, DNS/domain dependencies | UNKNOWN |
| Schedulers, queues and events | Cloud Scheduler, Tasks, Pub/Sub, Eventarc and outbound effects | UNKNOWN |
| Logging and monitoring | sinks, buckets/regions, audit policy, alerts and external exports | UNKNOWN |
| Other assets | project-wide asset inventory; owner notes on services omitted above | UNKNOWN |
| BartrBarn custody | active owners/consumers, retention duties, shared resources and collision map | UNKNOWN |

For **every existing resource/dependency** record: evidence reference, region,
owner alias, active consumers, sensitivity classification, proposed disposition
(**retain untouched / isolate / unresolved**), proposed platform collision and
resolution. No delete/replace/adopt disposition is authorized by this task.

## Separate source-platform custody review

The GCP inventory does not inventory the current Replit platform:

| Source | Required owner-confirmed metadata | Status |
|---|---|---|
| Development and production databases separately | custodian, provider, region, encryption, backups, RPO/RTO, authorized access | UNKNOWN |
| Current object stores and local retained files | custodian, location, tenant references, holds, deletion/retention obligations | UNKNOWN |
| Identity and connected providers | Clerk environment/ownership, callback constraints, external-use permissions | Managed Clerk observed; portability NOT QUALIFIED |
| Release source and runtime closure | admitted canonical commit, checks, build assets and signature evidence | No candidate admitted |
| Receiver | preservation boundary only; no inspection/change authorized | Excluded: `cpwe-ai-pcaas` |

## Required review acknowledgement

- Inventory evidence reference and digest: **PENDING**
- Collection date / authorized collector alias / granted read scopes: **PENDING**
- All-region/global coverage and denied/unavailable areas: **PENDING**
- Resource-by-resource retain/isolate decision references: **PENDING**
- Unresolved conflicts or isolation limitations: **PENDING**
- Owner reviewer alias / review date / acknowledgement reference: **PENDING**
- Design digest / reviewer / acceptance or requested revisions: **PENDING**
- Separate spend/provisioning approval: **NOT GRANTED**
- Separate data-transfer approval: **NOT GRANTED**
- Separate publish/deploy/DNS approval: **NOT GRANTED**

**Review statement to accept only after checking actual evidence:**
“I reviewed the existing resources and dependencies in `creatorvault-467515`,
including unknowns and BartrBarn retention obligations. The recorded isolation
and retain-untouched dispositions are acceptable for further design work. This
does not authorize billing, provisioning, migration, deployment or receiver
changes.”
