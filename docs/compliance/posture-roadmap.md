# Verification Enclave — Posture-Enhancement Roadmap (FIPS / HITRUST / RMF ATO)

> Companion to `rmf-process.md` and `enclave-control-mapping.md`. This is a
> **prioritized, honest roadmap** for raising the enclave's assurance posture. It
> states what the software already provides, what an operator/organization must
> still do, and — deliberately — what is **out of scope** and why.
>
> Nothing here is a certification or an authorization. Software contributes
> technical controls and evidence; **assessment and authorization belong to your
> assessor (C3PAO) and Authorizing Official.**

## Scope decision: FedRAMP is OUT (read first)

The enclave is deployed **on-premises / air-gapped** under the customer's own
authorization boundary. FedRAMP authorizes **cloud service offerings (CSOs)**
consumed by federal agencies; it presupposes a multi-tenant or agency-consumed
cloud service and a CSP→agency shared-responsibility model.

An on-prem, single-tenant, zero-egress appliance is not a cloud service
offering, so **FedRAMP is not the applicable authorization path** and is scoped
out. Pursuing it would be dishonest framing of what this deployment is.

The correct path for a government customer running this on their own
infrastructure is an **agency RMF Authorization to Operate (ATO)** under NIST SP
800-37r2 against an 800-53 baseline (see `rmf-process.md`). For a defense
contractor handling CUI, the relevant bar is **CMMC L2 / NIST SP 800-171r2**
(see `enclave-control-mapping.md`). FIPS 140 and HITRUST CSF are *cross-cutting*
requirements that may be levied on top of either path — addressed below.

| Path | Applies when | Status here |
| --- | --- | --- |
| **Agency RMF ATO (800-53)** | Government customer hosts the appliance | Supported — crosswalk in `control-crosswalk-800-53-hitrust.md` |
| **CMMC L2 (800-171r2)** | Defense contractor handling CUI | Supported — `enclave-control-mapping.md` |
| **FIPS 140-3 crypto** | Cryptographic-module requirement levied | Roadmap below (currently non-validated) |
| **HITRUST CSF** | Healthcare / PHI handling | Roadmap below (crosswalk provided) |
| **FedRAMP** | Multi-tenant **cloud** service for agencies | **OUT OF SCOPE** — not a cloud offering |

## Priority 1 — FIPS 140 cryptographic posture

**Where we are (honest):** crypto runs through `node:crypto` (OpenSSL). The
runtime now reports its FIPS state truthfully via `crypto.getFips()` at
`/api/enclave/status` (`enclaveInfo().crypto`) and in the boot banner. The keyed
algorithm is **HMAC-SHA256 — algorithmically sound but NOT a CMVP-validated
module.** `cmvpValidated` is hard-coded `false`; software cannot self-assert
validation.

**Controls already shipped:**
- Runtime FIPS attestation (`lib/cryptoAttest.ts`) — `fipsModeRequested`,
  `fipsModeActive`, `opensslVersion`, explicit "active ≠ CMVP-validated" note.
- Fail-closed gate: `ENCLAVE_REQUIRE_FIPS=1` refuses boot unless
  `crypto.getFips() === 1` (`assertCryptoPolicy`), so a FIPS claim can never run
  over non-FIPS crypto.
- Continuous evidence: the monitor's `crypto-posture` check fails if FIPS is
  required but inactive.

**To reach a genuine FIPS posture (operator + engineering):**
1. Deploy on a **FIPS 140-3 validated** crypto provider — a Node/OpenSSL build
   linked against a validated FIPS module (with its CMVP certificate number), or
   the host OS in FIPS mode.
2. Set `ENCLAVE_REQUIRE_FIPS=1` so the enclave fails closed if the module is not
   actually in FIPS mode.
3. Record the CMVP certificate in the SSP. Only then may documentation state a
   FIPS-validated posture — and only for the validated module, not the app.

**Do NOT** label the product "FIPS" until step 1 is in place and verified.

## Priority 2 — Post-quantum audit evidence

**Where we are (honest):** ML-KEM-768 and ML-DSA-65 are implemented using the
NIST-standardized algorithms, but the software module is not FIPS 140-3
validated. Audit records can carry an additive ML-DSA-65 signature over the
same canonical payload as their classical HMAC. This is load-bearing evidence
only when a matching operator-provisioned key pair is configured.

**Controls already shipped:**
- `AUDIT_REQUIRE_PQC=1` makes audit signing fail closed if a matching
  ML-DSA-65 key pair cannot sign and verify the record payload.
- The status surface checks key sizes and proves the configured public/private
  pair matches without exposing key material.
- PQCB verification binds the signature to both the recorded public-key
  fingerprint and the receipt fields presented to an auditor. It separately
  reports cryptographic validity and authoritative signer trust. Authoritative
  status requires the fingerprint to match `PQCB_PUBLIC_KEY` or a key in the
  verification-only `PQCB_TRUSTED_PUBLIC_KEYS` JSON array.
- PQCB chain verification checks serial continuity, genesis/previous-tag
  linkage, every keyed HMAC, every embedded ML-DSA signature/key binding, and
  refuses a valid verdict for partial reads. Existing v1 history becomes
  transition snapshot only after the first v2 receipt signs its exact digest.
  The response reports where v2 assurance begins and explicitly marks legacy
  PQC signatures as unverified; no retrospective PQC assurance is claimed.
- `PQCB_ANCHOR_DIR` places append-only PQCB head checkpoints outside the
  database. Production must point it at operator-controlled WORM/off-box
  storage; the repository-local default is development evidence only.

**To complete (operator + engineering):**
1. Provision PQC signing keys through an operator-owned HSM/KMS or offline
   custody process; do not place private key material in evidence artifacts.
2. Set `AUDIT_REQUIRE_PQC=1` in production after custody and recovery are tested.
3. Maintain a historical public-key verification ring with rotation,
   revocation, expiry, and signed key manifests. `PQCB_TRUSTED_PUBLIC_KEYS`
   supports verification-only historical keys but does not itself supply
   revocation governance or a signed manifest.
4. Anchor the latest PQCB head outside the primary database so removal of the
   newest rows is detectable.

## Priority 3 — Audit sequence integrity (replay/reorder)

**Where we are:** keyed origin integrity (content alteration) shipped earlier;
**hash-chained sequence integrity** is now available for an opt-in stream
(`lib/audit-chain.ts` → `appendChainedAudit`, verified by `verifyAuditChain` and
`GET /admin/audit/chain/:stream/verify`). Detects deletion, reorder, splice, and
replay within the chained stream.

**Honest scope of the chain verifier:**
- It verifies the **whole stream** (paginated to exhaustion). If a safety cap is
  hit it reports `truncated: true` and the verdict is forced **not-valid** — a
  partial window is never reported as "intact end to end".
- It detects in-stream deletion/reorder/splice/replay. It **cannot** detect
  removal of the most recent records (**tail truncation**) on its own — that
  needs an external head anchor/checkpoint (a documented limitation, surfaced in
  the endpoint's `scope` field, not hidden).

**To complete (operator + engineering):**
1. Route security-significant events through `appendChainedAudit` with a single
   stream name; run that stream **single-writer** (the enclave does).
2. Set `ENCLAVE_AUDIT_CHAIN_STREAM` so the monitor verifies the chain each cycle.
3. For multi-writer deployments, add a DB advisory lock around the appender (a
   documented constraint, not yet implemented — air-gap runs single-writer).
4. For tail-truncation detection, periodically anchor the latest head MAC outside
   the DB (e.g. WORM store / operator log).

## Priority 4 — Continuous monitoring program

**Where we are:** `src/enclave/monitor.ts` (npm `enclave:monitor`, validation
step `enclave-monitor`) re-checks egress default-deny, crypto/FIPS posture, SBOM
freshness, and audit-chain integrity; exits non-zero on failure; reports
unavailable checks as **skip** in development, never a silent pass. In
production (`NODE_ENV=production` or `ENCLAVE_POSTURE_MODE=production`), every
skip is converted to **fail**. Production also requires a verified PQC audit
signing key pair.

**To complete (operator):**
1. Schedule it (cron / systemd timer) inside the enclave.
2. Wire its exit code / JSON into your SOC or alerting (AU.L2-3.3.4) — the tool
   is log-based; it does not page anyone on its own.
3. Regenerate the SBOM on every dependency change (`build-airgap.sh`).

## Priority 5 — HITRUST CSF (only if PHI is in scope)

HITRUST CSF is a control framework that harmonizes HIPAA, ISO 27001, and NIST.
It applies **only if the deployment handles PHI**. The technical controls the
enclave provides map cleanly onto CSF domains (see
`control-crosswalk-800-53-hitrust.md`), but HITRUST certification is an
**organizational** assessment by an authorized HITRUST assessor — not something
software can confer.

**Software contributes:** boundary protection, audit creation + tamper-evidence,
encryption helpers, least-functionality, vulnerability scanning.
**Organization owns:** risk management, policy, workforce, physical, BC/DR, and
the assessment itself.

## What software can NEVER provide (inherited)

Physical (PE), personnel (PS), maintenance/media (MA/MP), awareness/training
(AT), and the policy/SSP/POA&M layer of every family are the host
organization's. The **physical air gap itself** is inherited — the software only
makes zero-egress operation *possible* and proves it at runtime.

## Responsibility split (summary)

| Layer | Owner | This roadmap's items |
| --- | --- | --- |
| Software-provided | Engineering | FIPS attestation + fail-closed, PQC receipt binding, hash-chained audit, monitor, crosswalks |
| Deployment-provided | Operator IT/secops | FIPS-validated module, PQC key custody/rotation, scheduler+alerting, SBOM refresh, external anchors, air gap |
| Organizational | Org + assessor (C3PAO / HITRUST / AO) | SSP/POA&M, policy, assessment, ATO/certification |
