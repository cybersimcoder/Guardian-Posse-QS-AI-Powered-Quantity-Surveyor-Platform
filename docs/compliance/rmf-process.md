# Verification Enclave — RMF Process (NIST SP 800-37r2)

> Scope: the **Verification Enclave** — VeriGate edge+core, the keyed-integrity
> audit ledger, and the local Postgres ledger/corpus — deployed as the air-gap
> bundle in `deploy/airgap/`. LLM grounding and external lookups are **outside**
> this boundary by design and are not assessed here.
>
> **This document is process guidance and evidence mapping, not an authorization.**
> An Authorization to Operate (ATO) is granted by *your* Authorizing Official.
> CMMC L2 certification is determined by a C3PAO. This repository provides
> technical controls, automations, and evidence that *support* those activities.

## Responsibility split (read first)

| Layer | Who | Examples |
| --- | --- | --- |
| **Software-provided** (this repo) | Engineering | egress guard + proof test, keyed audit ledger, SBOM/SCA automations, control-implementation docs |
| **Deployment-provided** (operator) | Your IT/secops | physical air gap, host hardening, key provisioning/rotation, backup, media protection, personnel/physical controls |
| **Organizational** | Your org + C3PAO | policies, SSP/POA&M ownership, assessment, ATO, continuous monitoring program |

No software artifact can satisfy AT (awareness/training), PE (physical),
MA/MP (maintenance/media), or PS (personnel) families on its own. Those are
inherited from the host organization.

## The seven RMF steps, mapped

### 1. Prepare
- **Boundary defined:** Verification Enclave only (see `deploy/airgap/README.md`).
- **Architecture:** `artifacts/api-server/src/enclave/*` (config, egress guard,
  bootstrap, routes, server).
- *Operator action:* identify the Authorizing Official, common control provider,
  and risk tolerance for the hosting cluster.

### 2. Categorize
- The enclave processes verification receipts + audit records. Categorize the
  information system per FIPS 199 / the data owner's CUI determination.
- *Operator action:* record the impact level (e.g. CUI → Moderate) in the SSP.
  The software does not assert a categorization.

### 3. Select
- Baseline: NIST SP 800-171r2 (the 110 practices behind CMMC L2). The
  practice-by-practice selection + status is tracked in
  `enclave-control-mapping.md` and surfaced in the AtomBeam CMMC Readiness Map.
- Tailoring: external-dependent surfaces are removed from the boundary, not
  inherited — they simply are not deployed in the enclave.

### 4. Implement
- **Boundary protection (SC):** zero-egress guard enforced at the application
  layer + `internal: true` Docker network at the network layer.
- **Audit (AU):** every enclave request captured by `auditMiddleware`; records
  carry HMAC-SHA256 keyed integrity (non-FIPS).
- **Least privilege / config (AC/CM):** non-root container, SBOM, minimal route
  surface (base-image digest pinning recommended — see Authorize residual risks).
- Evidence: code under `src/enclave/`, `deploy/airgap/`, and the automations below.

### 5. Assess
- **Repeatable checks (this repo):**
  - `enclave-egress` — proves the guard denies external connections.
  - `typecheck` — type safety of the enclave surface.
  - `security_scan` / dependency audit — known-CVE posture (see
    `2026-06-04-security-scan.md`).
  - SBOM generation in `deploy/airgap/build-airgap.sh`.
- *Operator/C3PAO action:* an independent assessor evaluates the implemented
  controls against the SSP. The automations are inputs to that assessment, not a
  substitute for it.

### 6. Authorize
- The Authorizing Official reviews the SSP, assessment results, and POA&M, then
  issues (or denies) an ATO. **Software cannot self-authorize.**
- Known residual risks to carry into the POA&M:
  - HMAC-SHA256 is **not** FIPS 140-validated (swap in a validated module if a
    FIPS requirement applies — see `enclave-control-mapping.md`, SC.L2-3.13.11).
  - The egress guard is defense-in-depth, **not** a replacement for a physical
    air gap.

### 7. Monitor
- Runtime attestation: `GET /api/enclave/status` returns the live egress posture,
  any blocked-attempt counters, and the **crypto/FIPS state** (`enclave.crypto` —
  `fipsModeActive`, never a CMVP claim).
- Audit ledger: queryable, HMAC-verifiable record of enclave activity, plus
  **hash-chained sequence integrity** for opt-in streams
  (`GET /admin/audit/chain/:stream/verify`) that detects replay/reorder/deletion.
- **Continuous monitoring program:** `pnpm --filter @workspace/api-server run
  enclave:monitor` (validation step `enclave-monitor`) re-checks egress
  default-deny, crypto/FIPS posture, SBOM freshness, and audit-chain integrity;
  exits non-zero on failure; reports unavailable checks as `skip`, never a silent
  pass. Log-based — wiring its exit/JSON into alerting is the operator's step.
- *Operator action:* schedule the monitor (cron/systemd), wire alerting
  (AU-3.3.4), refresh the SBOM on dependency change, and review blocked-egress
  attempts. See `posture-roadmap.md` for the full FIPS/HITRUST/RMF roadmap and
  `control-crosswalk-800-53-hitrust.md` for the 800-53 + HITRUST crosswalk.

## Evidence index

| Control area | Evidence artifact |
| --- | --- |
| SC (boundary) | `src/enclave/egressGuard.ts`, `egressGuard.test.ts`, compose `internal: true`, `/api/enclave/status` |
| AU (audit) | `src/middleware/security.ts` (auditMiddleware), `routes/audit.ts`, `lib/audit-integrity.ts` |
| CM (config/supply chain) | `deploy/airgap/Dockerfile` (non-root; digest pinning recommended), `build-airgap.sh` (SBOM) |
| RA/CA (assessment) | `docs/compliance/2026-06-04-security-scan.md`, `enclave` + `typecheck` validation runs |
| SI (integrity) | keyed audit records, dependency audit |
