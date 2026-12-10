# Guardian Posse Platform — regional deployment review

**Status: PREPARED FOR REVIEW; NOT APPROVED OR DEPLOYABLE.**

Target: **Guardian Posse Platform**, project ID **`creatorvault-467515`**.
Proposed regional resources: **`us-central1`**. The project itself is global.
This is a review package, not an execution runbook or data-transfer approval.
The accompanying `guardian-platform-regional.plan.json` is a non-executable
design contract, not Terraform, Cloud Build configuration, or a Cloud Run service.

## 1. First gate: review the reused project

**STOP before selecting resource names, enabling APIs, linking billing, creating
resources, granting IAM, uploading images/secrets, or starting any workload.**
The project previously served BartrBarn. Its renamed display name establishes
neither vacancy nor permission to replace its resources.

The reused-project inventory is being handled separately in task **2048**.
This package does not substitute a repository inspection for that inventory.
The local `gcloud projects describe creatorvault-467515` attempt failed because
there was no active authenticated account. No live inventory was obtained.
All existing resource counts, IAM, billing, data locations and dependencies
therefore remain **UNKNOWN**, not zero.

Use [the inventory review worksheet](guardian-platform-inventory-review.md).
Require a dated inventory with collection identity/permissions, collection
failures, coverage across **all regions and global resources**, an owner-approved
retain/isolate disposition, and a review acknowledgement. A denied or unavailable
API must be marked unknown; absence from one listing is not proof of absence.
No new API enabling is authorized just to complete an inventory.
This design can be reviewed now but **cannot pass the implementation gate**
until that owner review exists. Resolve conflicts by revising the design, not
renaming/deleting/adopting old resources automatically.

### Authority boundaries

| Activity | Current authority |
|---|---|
| Local source inspection, documentation and offline contract tests | Allowed |
| Inventory collection and owner review | Separate prerequisite; not completed here |
| Billing link/change or enabling billable services | Not authorized |
| IAM/API/network/bucket/secret/build-trigger creation or changes | Not authorized |
| Cloud build, image push, provisioning, candidate launch, deployment, DNS cutover | Not authorized |
| Database/object migration, live source access from GCP, regulated-data transfer | Not authorized |
| Receiver changes in `cpwe-ai-pcaas` | Explicitly excluded |

No live resources were changed. No secrets were read or copied. No GitHub
branches were pushed or merged. Review acceptance of this document alone must
not be interpreted as any of the above execution approvals.

## 2. Observed platform scope

Repository artifact definitions, not the historical six-SPA Dockerfile, define
the current scope. All ten web artifacts are Vite static output at
`artifacts/<directory>/dist/public`; each needs its own base path and deep-link
fallback. The shared API is the eleventh artifact.

| Directory | Browser prefix | Deployment role |
|---|---|---|
| `guardian-qs` | `/` | Main QS/Hub web application |
| `guardianposse-grid` | `/guardianposse-grid/` | Grid web application |
| `guardian-crm` | `/guardian-crm/` | CRM web application |
| `verified-legal-ai` | `/verified-legal-ai/` | Legal web application |
| `kojie-talent-scout` | `/talent-scout/` | Recruiting web application |
| `kojie-tools` | `/kojie-tools/` | Nuclear tools web application |
| `forward-plan-engine` | `/forward-plan-engine/` | Project controls web application |
| `ai-governance-evidence` | `/ai-governance-evidence/` | Evidence web application |
| `lsoa-desktop-agent` | `/lsoa-desktop-agent/` | Public product page, **not** the native agent |
| `sovereign-wl-composer` | `/sovereign-wl-composer/` | White-label control plane |
| `api-server` | `/api` and `/api/*` | Shared Node/Express API, WebSockets and workers |

Preserve the Grid's immutable registry ID `artifacts/atombeam-grid`; use
`guardianposse-grid` for its directory and public route. No `/autospec/` artifact
exists in this registry. Do not build arbitrary workspace folders as cloud apps.
Native Mac/Pi installations, offline enclaves, desktop executables and local
model runtimes are not relocated by hosting their web pages.

### Source admission and release

Canonical repository:
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`, branch
**`master`**, not the separate production repository's `main`.
Read-only observation during preparation: workspace HEAD
`0d975a58c35fe0dc7c75b14ac3dfa1c5bb1d181f`; canonical master API returned
`20f99a3dfeb87fce87162bcd7bfb627dfdebb9fc`. These are **different snapshots**;
neither is selected or qualified as a release by this document.

Before a later authorized build, review histories in both directions in an
isolated checkout; retain canonical-only safety controls and the full transitive
dependency closure. Do not overlay the workspace or resurrect deleted private
uploads. Record the exact retrievable admitted commit, canonical required checks
and combined statuses on that head. Do not treat earlier-head CI as qualification.
Refresh dependent defense bindings before the full source manifest, then check
both on the exact publishing checkout. Preserve detached verifier signatures
and pinned public keys; runtime must never receive release-signing private keys.
No native installation acceptance follows from hosted-source CI.

## 3. Proposed regional topology — conditional, not provisioned

```text
Approved new candidate hostname (TBD; no DNS changes now)
  -> regional external HTTPS Application Load Balancer, us-central1
     -> /api and /api/*: regional serverless NEG -> gp-platform-api (Cloud Run)
     -> /*:             regional serverless NEG -> gp-platform-web (Cloud Run)
                            -> ten static SPA builds, no API credentials

gp-platform-api -> separate synthetic-only PostgreSQL (proposed Cloud SQL)
                -> separate private regional object bucket
                -> explicitly approved identity/provider endpoints only
```

All `gp-platform-*` names are proposals subject to collision/ownership review.
Prefer direct load-balancer path routing rather than a plain nginx proxy into
an IAM-private API: that proxy would need a separately qualified identity-token
implementation. Preserve the **full** `/api` prefix without stripping/doubling.
Cloud Run ingress should be `internal-and-cloud-load-balancing`; block direct
internet `run.app` bypass. An external browser-facing backend requires an
explicitly reviewed invocation policy allowing requests through the load
balancer while retaining application authentication. Ingress is **not** user
authorization. No public IAM binding is approved here.

For a private candidate, approve a coherent tester access mechanism (for example
a separately reviewed IAP design) and its compatibility with API clients before
creation. Do not assume all browser APIs, signed webhooks, WebSockets and Pi
clients can use a browser-only gate. Do not weaken current route authentication
to make a candidate reachable.

Proposed initial API: 1 vCPU / 1 GiB, concurrency 10, maximum 1 instance, minimum
1 only if always-on workers are retained, instance-based CPU billing. Proposed
web: 1 vCPU / 512 MiB, minimum 0, maximum 2, request-based billing.
These are sizing hypotheses, not performance or availability qualifications.
The API pool currently allows 10 DB connections per process; reserve explicit
admin/migration headroom and size a new DB against all API/worker instances and
overlapping revisions, not only one steady-state replica.

**Single instance is not a scheduler lock.** Startup in `src/index.ts` executes
schema/seeding and recruiting, relay, mail, legal-verification, regulation and
incident jobs. A new revision can overlap the previous one; inactive traffic
does not mean inactive workers. Before any candidate starts, add and test an
explicit cloud-candidate mode that denies automatic schema/seeds, scheduling,
outbound relay, mail, billing and native effects. That mode does **not yet exist
as a qualified deployment control**. Later production should separate reviewed
one-shot migrations and durable singleton/lease workers from request handling,
or qualify an always-on worker model with fenced ownership. Cloud Run request
CPU/scale-to-zero alone cannot reliably run the existing timers.

Choose regional SQL, Storage, Artifact Registry and build execution/log buckets
only after approval. Private DB access needs a reviewed VPC/subnet and Cloud Run
egress design; candidate storage needs workload ADC rather than downloaded key
files. Regional endpoints do not automatically regionalize IAM, DNS, identity,
support, logs, provider processing or every control-plane operation. This is
**not** a residency, CMMC, FedRAMP, DoD CUI or sovereign-enclave attestation.

## 4. Current custody: no implicit migration

### Database

`lib/db/src/index.ts` uses `pg`/Drizzle and `DATABASE_URL` or PG variables. The
repository cannot establish the current production database's owner, provider,
region, backup guarantees or contents. Dev and published environments must be
inventoried separately with their owners; do not query rows to produce this
design. Record database/schema metadata, retention, encryption, RPO/RTO and
restore authority in the worksheet without connection strings.

**Default: existing databases stay where they are, with existing access and
custody.** A GCP candidate must not receive the current `DATABASE_URL`, even
read-only: app startup can write schema/seeds, and ongoing reads are themselves
data transfer. Only a newly approved synthetic DB may be used for qualification.
Cloud SQL PostgreSQL version/tier/HA/storage/backup retention remain TBD after
compatibility tests; the old `db-f1-micro` example is not a production sizing
decision.

A later migration needs separate written approval naming tenant/data classes,
source and destination, legal/data-residency authorization, encryption/KMS,
retention/deletion rules, attachment references, ordered schema/trigger migration,
verified backup/restore, hash-chain and evidence continuity, reconciliation
counts/hashes, write freeze, cutover, RPO/RTO and tested recovery. No dual writers
or blind `drizzle-kit push` against a live DB. Never copy authentication IDs
across providers by matching email.

### Objects, local files and evidence

`src/lib/objectStorage.ts` uses `@google-cloud/storage` with a **Replit credential
sidecar at `127.0.0.1:1106`**, plus `PRIVATE_OBJECT_DIR` and
`PUBLIC_OBJECT_SEARCH_PATHS`. Copying those settings into Cloud Run will not make
storage portable. Implement a separately reviewed ADC-backed adapter and test
owner/tenant ACLs, path normalization, signed URL expiry, public/private separation,
deletion tombstones and immutable evidence hashes before qualification.

No existing bucket is adopted, made public, copied or deleted. A synthetic
candidate gets a separate `us-central1` bucket (name TBD), uniform bucket-level
access, public-access prevention, narrow service-account grants and reviewed
retention/versioning. Application authorization remains mandatory even with
bucket IAM. Signed URL generation needs a reviewed signer/permission design;
ADC alone does not prove the current signed-upload flow works.

Inventory runtime filesystem writes and evidence/download generators as well.
Cloud Run writable disk is ephemeral; `/tmp` is scratch only, not durable custody.
Do not put uploaded resumes, legal documents, CUI, customer exports or native
bundle history in container layers, build contexts, Git, or public static roots.

## 5. Identity, secret references and external dependencies

Clerk management check returned **managed** during preparation. Hosted Clerk
and local platform sessions coexist; preserve separate issuers, verified roles,
workspace ownership, server-verified admin admission, OTP gates and public
signed-device/webhook exceptions. An offline Hub's local operator access is
**not** a public cloud login bypass.

A later review must establish whether the current Replit-managed production
Clerk tenant/proxy supports the approved external hostname and credential usage.
Do not export credentials, delete a managed tenant, merge user stores, replace
identity providers or assume email equality grants ownership. Qualify sign-in,
sign-out, issuer/audience, cookies, CSRF/CORS, callback/allowed origins, MFA,
tenant isolation, platform setup exposure and denial paths on that exact host.
Browser `VITE_CLERK_PUBLISHABLE_KEY` is public build configuration; a secret key
must never enter the frontend bundle. `VITE_CLERK_PROXY_URL`/`CLERK_PROXY_URL`
and frontend `BASE_PATH` need approved values, not copied preview defaults.

### Reference-only secret matrix

| Source variable names (names only) | Proposed treatment |
|---|---|
| `DATABASE_URL` | **Do not copy**; later bind synthetic candidate DB credentials |
| `SESSION_SECRET`, `API_KEY_ENCRYPTION_KEY`, `PLATFORM_ENCRYPTION_KEY` | Preserve existing source custody; candidate-specific keys. Any live key transfer/rotation needs encrypted-data compatibility and session-impact review |
| `CLERK_SECRET_KEY` | No export now; identity-owner approval required |
| `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY` | Approved public identity configuration, not secret payloads |
| `ADMIN_KEY`, `KOJIE_API_KEY`, `GUARDIAN_POSSE_API_KEY`, `OTCOMPLY_API_KEY`, `MARKETING_API_KEY` | No blanket copy; map exact caller, scope and tenant; disabled until approved |
| `GP_RELAY_*`, `RELAY_OPERATOR_KEY` | Excluded from candidate; receiver integration unchanged |
| `AI_INTEGRATIONS_*`, `REPLIT_CONNECTORS_HOSTNAME`, `CONNECTORS_HOSTNAME` | Replit-bound services; no portability assumption. Choose approved external adapter or explicitly disable feature with visible failure |
| `STRIPE_*`, `GMAIL_*`, `RESEND_API_KEY`, `TWILIO_AUTH_TOKEN`, other provider keys | No transfer; prohibit outbound side effects. Later approve provider, callback, test account, egress/data scope and cost separately |
| `PRIVATE_OBJECT_DIR`, `PUBLIC_OBJECT_SEARCH_PATHS`, `DEFAULT_OBJECT_STORAGE_BUCKET_ID` | Existing object references remain unchanged; candidate-only paths after adapter approval |
| Release/verifier/node signing private keys | **Never cloud runtime secrets**; signing custody stays separate |

This is not an exhaustive credential export list. Generate a names-only
dependency/feature map from the admitted source for later execution approval.
Never inspect values to complete this design.

After separate approval, use named Secret Manager resources with user-managed
`us-central1` replication and **pinned numeric versions**, e.g. logical reference
`projects/creatorvault-467515/secrets/<approved-name>/versions/<number>`.
No payloads, versions or resources are created by this package.
Runtime API account: accessor only on individually approved secrets and
candidate buckets/DB resources. Web account: no API secrets/DB grants.
Build account: repository write only as needed; no runtime secret access.
Deployer account: constrained service deployment and `actAs` on exact runtime
accounts, not project owner/editor. Prefer approved workload-identity federation
over service-account key files. Review inherited IAM and prevent BartrBarn
principals/workloads from accessing platform secrets. IAM within a reused project
is not a hard isolation boundary from project administrators; if that boundary
is required, stop and request a different approved project.

## 6. Routing and release qualification

Build every listed web package explicitly with its registry `BASE_PATH`; package
defaults must not silently compile all apps for `/`. Serve static assets from
their own artifact root; deep links return that artifact's index, never QS's.
Unknown API routes must remain API errors, not HTML fallback. Test missing assets
as 404, API JSON content types, cache policy (hashed assets immutable; HTML no
long stale cache), trailing-slash redirects, white-label auth/failure branding,
public verifier hashes and signed webhook raw-byte preservation.

WebSocket paths include voice media streams and meeting signaling; test upgrade,
reconnect, timeout, session affinity/state and auth on their **actual registered
paths**, not only the historical `/api/voice/` example. Test streaming/SSE,
upload/download limits and proxy timeouts. Forwarded host/proto trust must be
bounded; prevent forged external origins and unsafe redirect URLs.

Health: `src/index.ts` binds first and may answer HTTP 200 while loading; app
health can succeed despite DB/startup-task failures. Do not admit traffic merely
because `/api/healthz` returns 200. Require fully loaded app, exact build
identity, synthetic DB read/write, private object authorization and required
feature checks with separate degraded-feature reporting. Add a qualified
dependency-aware readiness signal/probe; the existing Docker `HEALTHCHECK`
does not establish Cloud Run readiness.

### Historical files are not a deployment candidate

Do not execute root `cloudbuild.yaml`, `Dockerfile.api`, `Dockerfile.web`,
`nginx.conf.template`, or the historical setup instructions for this target.
Observed problems include six-SPA inventory and removed `autospec` COPY,
wrong project/branch defaults, API deploy missing explicit target-project flag,
automatic unauthenticated deployment, `latest` secret/image references,
unqualified runtime-file/native-tool closure, `pnpm@latest`, and broad build
contexts. `.dockerignore` excludes `scripts/offline` even though the current API
build has governance-asset source dependencies there. Review source exclusions
and the complete build-input/runtime-asset graph rather than widening COPY to
all private files. No existing pipeline or trigger was modified here.

Before execution approval, produce new reviewed build/provisioning definitions
in an isolated candidate checkout: pinned Node/pnpm/base-image digests, frozen
lockfile, native module architecture tests, all runtime assets, SBOM/scanning,
exact source+image digest manifest, no deploy-on-push trigger. Build artifacts
and logs need approved storage/region/retention. API migrations run once under
separate approval, never implicitly on request startup.

## 7. Costs and limits — estimate before authorizing spend

No billing account was inspected, linked or changed. No credits/free tier are
assumed. The old **$10–$20/month** estimate is not applicable.

Illustrative planning reserves, USD/month, **not provider quotes**:

| Component / assumption | Reserve range |
|---|---:|
| API, 1 always-on vCPU / 1 GiB, ~730 hours | $50–$120 |
| Static web Cloud Run, light traffic, max 2 | $0–$30 |
| Regional HTTPS load balancer, IP, processing | $20–$60 |
| Separate SQL, small non-HA synthetic DB + storage/backups | $40–$150 |
| Regional buckets, registry, builds, logs, secrets | $10–$60 |
| **Illustrative synthetic candidate subtotal** | **$120–$420** |

Production SQL HA, minimum worker replicas, extra backups, VPC/NAT/network
egress, large images/documents, traffic, monitoring and identity/provider/API
charges can exceed this range. No production budget is approved. Before any
paid action, attach a dated Google Cloud Pricing Calculator estimate with
service SKUs, region, traffic/storage/build assumptions, tax/discount treatment,
existing-project spend and an owner-approved monthly ceiling.
Propose budget alerts at 50/80/100%, labeled resources and daily initial cost
review. **Budget alerts and max instances are not hard spending caps.** Define
an operator-owned suspension plan with known availability consequences.

## 8. Staged approvals, acceptance and rollback

1. **Inventory review:** owner accepts the reused project's complete inventory,
   unknowns, inherited IAM and retain/isolate dispositions. No mutation.
2. **Design review:** approve revised topology, isolation limits, data classes,
   identity approach, candidate host and costs. Still no execution permission.
3. **Separate provisioning approval:** name exact resources, APIs, IAM changes,
   billing authority and spend ceiling; approve synthetic-only build/candidate
   launch separately. No current DB/objects/provider credentials.
4. **Portability and synthetic qualification:** build admitted source, implement
   candidate safety controls, perform route/auth/object/DB/readiness/worker
   tests, negative isolation and rollback tests. Do not call it production ready
   based on document tests.
5. **Separate data authorization:** if desired, approve and rehearse the
   explicitly bounded custody transfer; otherwise keep all source data untouched.
6. **Separate launch approval:** only after acceptance, explicitly authorize
   domain/DNS/traffic changes, provider callbacks and operational ownership.

### Acceptance evidence required before launch

- Inventory acknowledgement and resource collision resolution; no receiver IAM,
  DNS, routes or workloads modified.
- Canonical exact-head admission, reproducible build/runtime closure, signed
  release evidence, secret/version references, reviewed infrastructure diff.
- Synthetic save/reload for every relevant app, unauthenticated/other-tenant
  denials, admin/OTP checks, upload/download/ACL and chain verification.
- Worker fencing across overlapping revisions; no scheduler/relay/mail/payment
  side effects during disabled candidate runs.
- Measured cold start, readiness/dependency failure, load/pool limits,
  WebSocket/stream tests, restart durability, redacted regional logging/alerts.
- Proven restore on synthetic data and timed traffic rollback; agreed production
  RPO/RTO/SLO and ownership remain unset until evidence exists.

### Rollback design

**Now:** no cloud change exists to undo. Replit and existing data/identity remain
authoritative. Do not “clean up” old BartrBarn resources as rollback.

**Candidate:** keep separately labeled candidate resources isolated. Failure
must stop its workers/outbound effects as well as traffic; zero traffic alone
does not stop background work. Retain redacted failure evidence; pause candidate
access rather than delete shared resources. Removal of paid resources, evidence,
buckets or backups requires explicit scoped approval.

**Later cutover:** retain prior admitted images/config/secret versions, source
deployment and backups for an approved window. Lower DNS TTL only with approval;
test reversal of LB/DNS/provider callbacks and cookie/origin changes. Halt new
writes/jobs, fence the new writer, reconcile post-cutover writes, then restore
traffic to the known-good compatible service. Never point old code at an
incompatible schema. Prefer expand/contract migrations; DB restore is a separate
data-loss decision, not automatic image rollback. Do not overwrite source DB
from an older backup or silently discard new evidence.

### Separate receiver preservation

`gpcybersecurity.com` in **`cpwe-ai-pcaas`** remains a different receiver/project.
No domain reuse, DNS change, IAM grant, credential copy, resource adoption,
database access or receiver deployment is part of this design. Future approved
relay integration must retain the existing signed protocol, source admission,
tenant scopes, replay protection and receiver-bound acknowledgement. Project
renaming does not authorize data transfer or new receiver behavior.

## 9. Review record and local validation

Prepared from local repository inspection and read-only source/management
metadata. **Owner inventory review, security/design acceptance and spend
approval are pending.** This is not an independently approved deployment.
Record reviewers, date, immutable evidence references, open issues and exact
design digest in the worksheet; never substitute an agent's completion for
human execution authorization.

Offline check (no network, credentials, builds or deployment):

```sh
python3 scripts/check-regional-deployment-plan.py
python3 -m unittest discover -s scripts/tests -p 'test_regional_deployment_plan.py'
```

These check scope and safety-contract consistency only. No application UI or
Google Cloud runtime was modified or verified by this task.

### References

- [Cloud Run ingress](https://docs.cloud.google.com/run/docs/securing/ingress)
- [Regional external HTTPS LB with serverless backends](https://docs.cloud.google.com/load-balancing/docs/https/setting-up-reg-ext-https-serverless)
- [Cloud Run billing](https://cloud.google.com/run/pricing)
- [Load balancer pricing](https://cloud.google.com/load-balancing/pricing)
- [Cloud SQL pricing](https://cloud.google.com/sql/pricing)
- [Google Cloud Pricing Calculator](https://cloud.google.com/products/calculator)
- Replit documentation lookup and managed-Clerk metadata were consulted for
  external-hosting dependency review; they do not establish portability.
