# Guardian Posse Google Cloud and signed software release

## Status and authority

Planning draft, prepared 2026-11-14. No cloud resources, billing, IAM, keys,
databases, deployments, or existing installation state have been changed.
No new signed release has been produced.

The user now explicitly selected the existing **Guardian Posse Platform**
project, immutable ID **`creatorvault-467515`**, after reporting that billing
was added and many permissions configured. This supersedes the earlier
separate-organization/new-project direction.

Preserve the existing organization, billing linkage, permissions, resources and
data. The separate GP receiver project `cpwe-ai-pcaas` remains excluded.
The read-only console review confirmed the project identity and that Resource
Manager currently lists it under **No organization**, with no folder.
A paid billing account and an Owner (Legacy) role were visible; project billing
linkage and effective permissions remain unverified. The browser connection
closed before the final billing check. Do not reset or broaden permissions,
assume the project is empty, or infer deployment readiness. Assess the existing
organization and any necessary project move against the chosen service boundary
before proposing changes; do not assume every Moderate implementation requires
the same organization or Assured Workloads setup as High.

Two tracks proceed together: review and extend the approved cloud foundation and prepare an
independently verifiable software release. They join at a synthetic-data pilot.
The Alderwake fiction's historical reference convention does not apply to this
real deployment.

## Confirmed scope and remaining decisions

The user confirmed the **cloud-hosted GP platform**, **synthetic data first**,
and now **reuse of the existing Guardian Posse project and configured account**.
Native installer binaries and live/CUI data are excluded from the first pilot.
Earlier DFARS/FedRAMP and retention requirements still need a separately approved
real-data boundary before any future CUI admission.

**Intended end state:** a fully operational platform using live, authorized
data on applicable FedRAMP Moderate-or-higher authorized Google Cloud services.
Synthetic-only is a temporary acceptance stage, not the product's permanent
operating scope. The user identified an RTOS governance-receipt error as a
possible original motivation; the exact failure has not yet been identified.
Cloud relocation alone must not be represented as a receipt repair.

1. Verify the selected project's identity, billing link, effective permissions
   and existing resources read-only. A new organization/domain is not required.
2. Approve a monthly operating-cost ceiling, service/support costs, recovery
   objectives, administrator identities, and the controlled source repository.

Until the remaining approvals are resolved: synthetic data only; no billable provisioning or real-data
transfer. A new account is not evidence of compliance or operational readiness.

## Track A — establish the cloud foundation

### A1. Approve the account and security boundary

- Inventory the selected organization, billing arrangement, administrators,
  effective roles, MFA, recovery access and separation of security administration.
  Preserve the user's existing configuration; propose only necessary additions.
- Select approved regions and supported services from actual contract and data
  requirements. Do not assume a U.S. region constrains every service or data path.
- If defense CUI remains in scope, evaluate the appropriate Assured Workloads
  package and exact in-scope services with Google's responsibility matrices.
  The previous FedRAMP High boundary recommendation remains a candidate, not
  an adopted design or permission to transfer CUI.
- Resolve any DoD impact-level, export-control, support-personnel, and provider
  contractual conditions before choosing the final package.
- Produce the boundary diagram, responsibility allocation, service allowlist,
  cost estimate, and acceptance criteria.

**Gate:** verified Guardian Posse destination, reviewed existing state, and a
costed incremental architecture that leaves the receiver untouched.

### A2. Prepare reviewed incremental infrastructure

- Prepare reviewed infrastructure-as-code with pinned dependencies and protected
  state, showing exactly what a later apply would add or change. Do not
  automatically adopt, overwrite, import, move or destroy existing resources.
- Separate production, nonproduction, and security/log custody. Isolate release
  and key administration according to the approved threat model.
  Creating additional projects or moving existing resources requires approval.
- Configure least-privilege human and workload identities, MFA, audit coverage,
  workload authentication without downloaded long-lived service-account keys,
  and budget/quota monitoring.
- Use private application and database paths, controlled ingress, no public SSH,
  restricted egress, explicit DNS/TLS ownership, and protected secrets.
- Establish approved log retention, alerts, incident preservation, and backups.
  Do not apply irreversible retention locks without separate informed approval.
- Reuse only explicitly reviewed existing identities and permissions. Do not
  borrow unrelated credentials or carry unreviewed integration access forward.

**Gate:** reviewed infrastructure plan, then explicitly approved provisioning;
evidence that the resulting controls operate, not merely configuration labels.

### A3. Deploy the synthetic-data pilot

- Use an isolated synthetic workload and database in the approved project.
  Never empty or migrate an existing database merely to obtain a clean pilot.

- Start with a private, always-on Compute Engine pilot as a candidate. The
  earlier runtime review identified background schedulers, filesystem use, and
  subprocesses; revalidate these before selecting serverless instead.
- Keep database, document storage, workload identity, logs, and signing services
  inside the approved service boundary. Cloud SQL and Cloud Storage remain
  candidates pending the final supported-service review.
- Preserve artifact routes, authentication boundaries, and shared-API isolation.
- Enable only required products, workers, scheduled jobs, and external
  integrations. No implicit external AI, email, voice, recruiting, or relay
  access.
- Install only the release digest admitted by Track B's verifier.

**Gate:** healthy pilot using synthetic data, verified startup, bounded failures,
access enforcement, monitored operation, and demonstrated recovery.

## Track B — prepare the signed software

### B1. Freeze a bounded release definition

- Select applications, API routes, workers, SDKs, installers, and architectures.
- Pin the approved repository, immutable source commit, lockfile, toolchain,
  build configuration, and required runtime data.
- Inventory cloud dependencies and identify Replit-specific storage, identity,
  AI endpoints, filesystem assumptions, and credentials that need explicit
  portable configuration. Do not substitute services silently.
- Classify each component as built, measured, proposed, or unavailable.

**Gate:** a release bill of materials and explicit exclusions, not “the whole
platform” inferred from a catalogue.

### B2. Build and qualify the release

- Build once in an isolated, controlled builder using locked dependencies and
  explicitly approved build hooks. Test package selectors for no-match failures.
- Follow the existing ordered build/inventory pipeline; regenerate the delivered
  inventory after final builds, not concurrently with changing outputs.
- Run focused regressions, type checks, production startup, and cold-install
  checks against a pristine PostgreSQL database.
- Verify schema ordering, triggers and history tables, seed behavior, controlled
  administrator bootstrap, missing-configuration failures, and restart recovery.
- Test optional-integration outages without breaking unrelated services.
- Create an SBOM, build provenance, file inventory, runtime configuration
  contract, installation procedure, upgrade path, and recovery procedure.

**Gate:** exact release bytes pass qualification. Source tests and an existing
database are not proof of a clean cloud installation.

### B3. Sign and verify independently

- Separate software-release signatures, native OS signing/notarization, and
  operational/governance evidence signatures. Do not borrow keys across roles.
- Keep production private signing keys outside this workspace and outside the
  package. Select approved non-exportable KMS/HSM or equivalent custody.
- Bind signatures to immutable artifact digests, source pin, build provenance,
  and release metadata. Resolve trust through an independently approved key or
  trust registry, never a key trusted only because the package contains it.
- Maintain key rotation, revocation, audit, emergency recovery, and separation of
  signing permission from production promotion.
- Preserve existing independent-review promotion requirements where that
  workflow is selected; do not collapse distinct reviewers into one identity.
- Test rejection of tampered files/manifests, substituted keys, unsigned or
  unapproved artifacts, revoked trust, and unauthorized version rollback.
- For GKE or Cloud Run, evaluate Binary Authorization admission. Do not claim
  it automatically enforces a Compute Engine VM or archive deployment: that
  path needs its own enforced pre-start verifier and reviewed promotion control.
- If native products are included, retain platform signing, notarization where
  applicable, architecture qualification, and physical-target acceptance.

**Gate:** independent verification succeeds for the intended bytes and fails
for negative cases. A checksum is not a publisher signature.

### B4. Publish an immutable release candidate

- Use the approved registry/storage service and promote the same digest without
  rebuilding it separately for production.
- Ship the manifest, signatures, SBOM, provenance, installer/runbook, verified
  health checks, operating limits, and recovery instructions together.
- Keep secrets and customer data out of the release.
- Complete independent review and bind approval to the exact candidate.

**Gate:** a release candidate exists and is verifiable; it is still not an
accepted production installation.

## Join gate — staging acceptance before real workloads

Demonstrate on the isolated pilot in the approved project:

1. Correct signer and artifact digest, with tamper rejection.
2. Fresh installation and schema initialization from an empty state.
3. Authentication, roles, tenant/owner boundaries, and administrative controls.
4. Governed execution, retained evidence, and bounded failure behavior for the
   selected workflows.
5. Private database/storage paths and actually enforced network restrictions.
6. Restart, monitoring, alert delivery, backup restoration, and an approved
   rollback including database compatibility.
7. Exact service/contract responsibility acceptance before any CUI transfer.

Keep the release **NOT_READY** for production while any mandatory gate is open.
No active security testing, hardware changes, destructive migrations, publishing,
or irreversible policy changes are authorized by this planning document.

## Defined live-data cutover

The current preparation checker is not the production-mode switch: it
deliberately rejects live-data or production-promotion flags and never grants
admission. Implement and test the actual controlled promotion/cutover path after
the selected release is qualified; do not merely bypass that checker.

1. Identify and reproduce the exact RTOS governance-receipt failure. Determine
   whether the failure concerns production, authentication, signing, verification,
   persistence, receiver acknowledgement or UI readback before changing it.
2. Prove the repaired workflow on the intended target: an authorized event
   produces the expected receipt, it verifies and persists, and the intended
   receiver and UI read it back. Native Hub/device evidence remains separately
   scoped; moving the cloud does not prove hardware timing or local receipt
   custody.
3. Verify the actual Google service boundary and required configuration for
   FedRAMP Moderate or above, plus applicable customer and contract obligations.
   A billed project, region name or signed GP binary is not itself a FedRAMP
   authorization.
4. Approve the real data sources, identities, retention and migration scope.
   Recheck backup/restore and rollback against the actual candidate and schema.
5. Promote the verified immutable release, enable approved live data sources
   through the reviewed production configuration, and run controlled real-data
   acceptance. Preserve customer data and the ability to stop or roll back safely.

Completion means the selected production workflows operate end to end; it does
not mean every catalogued integration or native device is automatically accepted.

## Current read-only software check

`node scripts/generate-sovereign-package-integrity.mjs --check` passed:
**237 delivered files and the manifest trust root verified**.

This checks consistency with the present delivered-file inventory. The generator
also contains explicitly unsigned component descriptors. The passing check does
not establish an externally trusted publisher signature, new cloud portability,
independent release approval, or target acceptance. Separate existing signing
paths must be assessed against the selected release rather than assumed complete.

## Software preparation advanced after scope confirmation

The selected API and ten cloud frontends now have an explicit preparation
profile at `deploy/google-cloud/fresh-cloud-profile.json`.
`scripts/cloud/fresh-cloud-preflight.mjs` provides a read-only source-preparation
audit, with focused tests covering boundary changes, exact approved-project selection,
component paths, legacy packaging coverage and false caller-supplied approval.

The initial run found five selected frontends absent from the legacy web image,
mutable build tools/base images, an unqualified PDF/OCR runtime, and a legacy
Cloud Run deployment that must not be reused unchanged for the private VM pilot.
No live deployment configuration was modified. This audit does not verify
signatures, enforce a live cloud boundary, or grant deployment admission.

## Next implementation work

1. Produce the release-specific dependency and portability gap register.
2. Prepare the landing-zone infrastructure plan and cost estimate.
3. Add or extend the existing build/sign/verify qualification path without
   creating a competing release authority.
4. Prepare the synthetic-data cold-install and recovery acceptance run.

## Official references reviewed

- [Google Cloud CMMC guidance](https://cloud.google.com/security/compliance/cmmc)
- [Google Cloud DFARS commitments](https://cloud.google.com/security/compliance/dfars)
- [Cloud Build provenance](https://docs.cloud.google.com/build/docs/securing-builds/generate-validate-build-provenance)
- [Binary Authorization overview](https://docs.cloud.google.com/binary-authorization/docs/overview)

These describe provider capabilities and responsibilities, not certification or
authorization of this application or the proposed customer environment.
