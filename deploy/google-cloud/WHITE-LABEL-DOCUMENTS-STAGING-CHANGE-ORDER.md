# Private White Label documents — proposed staging change order

**Status (2026-11-25): planning only; NOT approved for execution. Non-CUI
synthetic data only. No target changes have been made by this work.** This
document is a decision aid, not a shell runbook or a signed release.

## Evidence register and target binding

| Item | Basis | Finding / required confirmation |
| --- | --- | --- |
| Project | Operator-supplied Cloud Shell output | `white-label-platform-515500`, project number `696794685590`; not a direct agent provider observation. Project lifecycle, billing and effective permissions were not supplied. `creatorvault-467515` is excluded. |
| VM | Operator-supplied Cloud Shell and VM metadata checks | `gp-wl-staging-vm`, instance ID `7284363432981161994`, `us-central1-a`, running `e2-standard-2`/`x86_64`. Recheck ID at execution; do not rely on a name alone. |
| Running pilot | Operator-supplied VM inspection | `gp-wl-staging-closed.service`, `gp-wl-staging-nginx.service` and `gp-wl-staging-postgres.service` running; pilot listener `127.0.0.1:18444`, nginx listener `0.0.0.0:443`. This is not a TLS or authentication test. Nginx was a **transient** systemd unit; reboot persistence and gateway ownership remain unknown. |
| Native runtime | Operator-supplied path/version checks | Existing pilot's `/opt/gp-wl-staging/pilot/bin/node` is v22.23.5; `psql` is 15.20. No global Node installation is needed for that pilot. The document service template currently names `/usr/bin/node`, which was not observed: resolve an approved executable path before installation, without overwriting pilot files. The dedicated database service is running, but its contents, capacity, backups, sockets and privileges were not examined. Default `postgresql.service` is inactive; leave it that way. |
| Malware scanning | Operator-supplied checks | No ClamAV packages were reported, `/usr/bin/clamscan` was not accessible, and definition directory was absent or inaccessible. Scanner and update service are **not qualified**. The candidate requires `/usr/bin/clamscan` and fresh `daily.cvd` or `daily.cld` within 48 hours. Do not relax the scanner gate. |
| Storage | Operator-supplied Cloud Shell output | `gcloud storage buckets list` in the intended project returned no rows. This does **not** prove bucket absence elsewhere, absence of bucket-list permission, or permission to create a bucket. No document bucket or storage identity was selected. |
| Candidate | Local workspace observation | `generated-artifacts/white-label-documents/document-product-d168c2e73951f6b6.tar.gz`, SHA-256 `e952c8055081c9540bd634a1dcf980987b09f747310ec5243da1e95ad0a91ed8`. Locally reproducible and inventory-checked per [acceptance record](WHITE-LABEL-DOCUMENTS-ACCEPTANCE.md), but **unsigned and not transferred**. Digest is identification, not provenance or authorization. |
| Target access | Current agent workspace | No active Google CLI identity; Cloud Shell and VM findings were supplied by the operator. Do not claim that the agent inspected private settings, release directories, database or IAM. Prefer authorized automation over repeatedly requesting routine read-only commands from the operator. |

## Proposed isolated layout — not a provisioning instruction

| Component | Proposed boundary / review decision |
| --- | --- |
| Application | Keep closed pilot on `127.0.0.1:18444` and current gateway mapping. Stage the independently signed document archive under a **new versioned path**, with its own non-login Unix service account and loopback-only listener; `18449` is a build-template value, **not** a verified free/approved port. Do not expose the candidate on the existing public 443 route until separate private-ingress review. Fix the template's `/usr/bin/node` assumption using a reviewed executable with independent lifecycle; do not point at a mutable pilot tree merely because its Node binary exists. |
| Authority and identity | New, suspended document authority bound to exact host, deployment, workspace and a separately approved **production Clerk verified owner subject/email**. Determine production Clerk tenant, session/MFA and recovery policy, TLS host and approved origin before writing any configuration. No adoption of pilot/local accounts by matching email, no secret values in a change order, and no unsuspension merely because a service starts. |
| Database | Proposed separate `wl_documents` database and separate schema-owner and runtime roles on the reviewed dedicated PostgreSQL instance, **subject to confirming instance capacity, auth/socket, backup, encryption and port ownership**. Name is provisional until collision and operator review. `prepare.mjs` executes only with suspended authority and schema-owner privileges on an empty document database. Runtime gets CONNECT, schema USAGE and SELECT/UPDATE on the document workspace row/table, not DDL, CREATE, INSERT, DELETE, superuser or pilot privileges. Never run preparation against the pilot database. |
| Object storage | Proposed new, uniquely named **regional Standard** bucket in `us-central1` and intended project number `696794685590`, with uniform bucket-level access, public-access prevention **enforced**, private access and a reviewed soft-delete/versioning/retention policy. Name is unresolved until inventory and global uniqueness check. Set dedicated exact-origin HTTPS CORS for PUT and required headers only; no wildcard origin or public-read grants. Confirm cloud resource labels and billing ownership. A restore requires a **different empty private bucket and database**; no restore over live data. |
| Storage authority | Review a dedicated VM workload/service account with bucket-scoped metadata, create, get, list and delete permissions actually needed by the code; no broad project editor or pilot credential reuse. Signing V4 URLs using Google-managed credentials can separately require `iam.serviceAccounts.signBlob` on the signer service account (possibly self-impersonation), plus matching Compute Engine OAuth access scopes. Such IAM is **proposed, not granted**; verify effective permissions and security review before choosing exact custom roles. No downloadable service-account keys. |
| Malware | Propose Debian-compatible ClamAV engine and freshclam installation/update schedule on the existing VM only after confirming OS package sources, resource headroom and network egress. Scanner definitions must be readable by the isolated service and freshly updated; `/usr/bin/clamscan` is the candidate's fixed path. Preserve existing daemon state unless an approved design explicitly uses it. Test clean/known EICAR/outage and record false-positive response; a test fixture is not scanner acceptance. |
| Backups and deletion | Define an encrypted, access-scoped and retention-approved private backup location for **both** metadata and bytes, owner/operator recovery access, recovery objectives and real restore drill. Document GCS soft-delete/versioning and backup retention before deletion claims. Revoked requests fail immediately; in-flight/previously received bytes and retained copies cannot be recalled. Pending cleanup may need manual retry after the six-minute signed-PUT window. |
| Gateway and monitoring | Review current transient nginx gateway ownership, TLS chain, host preservation and routes **without replacing** the working pilot or modifying 443 by default. Stage new health/error observation and bounded request/body limits on an isolated path. A systemd `active` state or loopback response is not browser/MFA/GCS/SpiderClaw readiness; define separate checks and rollback. |

### Browser upload gate before selecting IAM or opening traffic

The source signs `content-length` and a create-only
`x-goog-if-generation-match: 0` header on a five-minute GCS V4 PUT. Browser
JavaScript **cannot set `Content-Length` manually**; the user agent may
generate it, but equality of the actual signed request and CORS behavior
must be demonstrated with a real browser and real GCS before claiming a
size-bound upload. A local storage adapter does not exercise this contract.
If this fails, stop and design a separately reviewed upload path that
preserves a server-enforced size bound, create-only semantics and private
custody; do not remove the signed length check just to pass a demo.

## Incremental cost worksheet, not an approved bill

Prices below are from Google's public [Cloud Storage pricing](https://cloud.google.com/storage/pricing),
[Cloud KMS pricing](https://cloud.google.com/kms/pricing), and
[soft-delete documentation](https://cloud.google.com/storage/docs/soft-delete),
reviewed 2026-11-25.
Provider prices, account credits, taxes, contract discounts and usage can
change. The approved earlier **$100/month synthetic pilot operating target**
concerned a different, existing scoped pilot, not an automatic budget or hard
cap for this new document service. Do not infer available headroom.

| Incremental line | Planning calculation / unknown |
| --- | --- |
| VM compute and disk | **$0 additional VM charge only if** this service fits the existing VM/disk without resizing or extra persistent disk; resource headroom, disk capacity and current bill have not been independently verified. Scanner memory/CPU and backup footprint may require changes; estimate those from a fresh inventory and provider calculator **before** approval. No additional VM is proposed. |
| Standard regional document object storage | Google's Iowa/us-central1 regional Standard list rate is `$0.000027397/GiB-hour`, approximately **$0.02/GiB per 730-hour month**. For illustration, 1 GiB live bytes ≈$0.02/month and 10 GiB ≈$0.20/month **before** noncurrent versions, soft-deleted copies, metadata, backups and other charges. The application has a 10 GiB active-reservation ceiling, not a provider bill cap. |
| Object operations | Regional flat-namespace Standard list rates: **$0.005/1,000 Class A** and **$0.0004/1,000 Class B** operations. Illustrative 1,000 billable Class A plus 10,000 Class B ≈**$0.009/month**; API call mix, LIST pagination, retries, signed uploads and restores must be measured. |
| Transfers | Ingress to Cloud Storage may have no transfer charge, but egress to browsers and cross-region/service paths can incur charges. **No monthly total is supportable** until origin, destinations, downloads and network topology are known; meter with the current pricing calculator and separate GCS, VM and gateway traffic assumptions. |
| Soft deletion, versions and backups | New buckets normally have a default **7-day soft-delete** policy. Retained copies continue storage billing and complicate deletion semantics. Decide actual duration/versioning and backup location/volume before estimate; do not disable retention for cost without a separate data-protection decision. |
| Signing | The candidate needs independently governed **release signing**; current signer/location and price are unverified. If a *separately approved* Cloud KMS SOFTWARE asymmetric key is suitable, the public list rate is about **$0.06/month per active version** plus **$0.03/10,000 crypto operations**. This is an optional comparator, not a selected signer or proof of external governance. URL signing may separately invoke IAM Credentials APIs/quotas. |
| Scanner, operator and one-time setup | ClamAV package licensing may be zero but VM CPU/RAM/disk, definition downloads, NAT/egress, operations, encrypted backups, signer setup, testing and recovery labor are **unquantified**. No one-time charge or zero-cost claim can be approved from package availability. |

**Illustrative subtotal only:** 10 GiB of live Standard bytes + 1,000
Class A and 10,000 Class B operations ≈ **$0.209/month**, excluding
versions/soft delete, backup, network, VM changes, signing, scanner resources,
taxes and labor. It is **not** a complete estimate, quote or spending
authorization. Before any change, check actual billing identity/inventory and
create a provider-calculator scenario for measured expected storage, requests,
downloads, backup/retention, network and signer choices; obtain approval
against that **all-in incremental monthly and one-time estimate**.

## Ordered gates and rollback

1. **Read-only, authorized review:** confirm exact instance ID, project/billing,
   existing resource inventory, service accounts, installed pilot release and
   backups, available port, nginx ownership, Postgres capacity and actual
   permissions. Current Cloud Shell empty listing alone is insufficient.
2. **Decision checkpoint:** name the bucket, runtime/schema roles, backup
   retention, scanner/update path, Clerk production owner/MFA, signing
   authority and proposed ingress; produce a resource-by-resource cost
   estimate and obtain explicit operator authorization for each target change.
   **Stop** if access, spend, ownership or recovery authority is missing.
3. **Only after separate authorization:** stage verified **signed** candidate
   bytes and independently verify signer/provenance; prepare empty isolated
   resources under suspended authority. Check runtime's own privileges,
   restart recovery and exact target configuration before any private traffic.
   Never use the unsigned workspace tarball as a production release.
4. **Private non-CUI acceptance:** exercise actual production Clerk owner/MFA
   and invited second member; GCS V4 browser PUT/CORS/create-only/size bounds,
   byte/generation readback, scanner EICAR/outage and recovery, revocation,
   pending deletion and retention, service restart, encrypted backup and
   restore to a *new* database/bucket. Confirm gateway TLS/Host and monitoring.
   Log actual success/failure evidence; unresolved SpiderClaw/governance is a
   mandatory release-readiness gap. A passing test does not admit CUI.
5. **Rollback (separate approved execution):** stop only the new candidate
   listener, revert only its separately reviewed ingress route, keep the
   established closed pilot and account/database untouched, preserve isolated
   document state for recovery under approved retention and report any failed
   restoration. Never overwrite the pilot's installed tree, schema, service
   identity, 18444 listener or current nginx configuration to make the
   candidate appear ready. Public promotion requires another decision.

## Exact approval needed after this planning task

The operator's selection to **prepare this plan** authorizes no installation.
Request a separate decision on (a) the provider-calculated incremental
one-time and monthly amounts, (b) a named existing target administrator and
reviewed production Clerk owner, (c) the exact resource/IAM/CORS/host package
changes, (d) signer custody and mandatory SpiderClaw/governance acceptance,
and (e) private staging/rollback window. Do not solicit credentials in chat;
use approved identity and secret channels. If any gate is denied or unknown,
report a blocked change order rather than weakening the boundary.
