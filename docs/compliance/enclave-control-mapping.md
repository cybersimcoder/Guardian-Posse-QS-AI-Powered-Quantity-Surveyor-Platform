# Verification Enclave — 800-171r2 / CMMC L2 Control Mapping

> Companion to `rmf-process.md`. Maps the **technical** controls the Verification
> Enclave implements to NIST SP 800-171r2 practices (the 110 behind CMMC L2).
>
> **Status legend** — deliberately honest:
> - **Implemented (software):** the control is realized in code/config in this repo.
> - **Partial / shared:** the software does part; the operator must complete it.
> - **Inherited (operator/org):** out of scope for software; the host org provides it.
>
> Nothing here asserts certification. A C3PAO assesses the *organization*; this
> table documents what the software contributes as evidence.

## Implemented in software (this repo)

| Practice | Title | How the enclave implements it |
| --- | --- | --- |
| **SC.L2-3.13.1** | Monitor/control comms at boundaries | Egress guard denies + records all outbound to non-allowlisted hosts (`egressGuard.ts`); compose `internal: true` removes the network gateway. |
| **SC.L2-3.13.6** | Deny network traffic by default | Default-deny allowlist (loopback + local DB only). Proven by `egressGuard.test.ts`. |
| **SC.L2-3.13.2** | Architectural boundary separation | Minimal route surface (`enclave/routes.ts`) excludes all external-dependent services from the boundary. |
| **AU.L2-3.3.1** | Create + retain audit logs | `auditMiddleware` records every enclave request to the durable ledger. |
| **AU.L2-3.3.8** | Protect audit info from tampering | Records carry HMAC-SHA256 keyed integrity (`lib/audit-integrity.ts`); content verifiable via `routes/audit.ts`. **Sequence integrity** (replay/reorder/deletion) via hash-chained streams (`lib/audit-chain.ts`, `verifyAuditChain`, `/admin/audit/chain/:stream/verify`). *(non-FIPS — see residual risk)* |
| **CM.L2-3.4.1** | Baseline config / inventory | SBOM (`build-airgap.sh`) + a single, reproducible build recipe establish a known, inventoried build. *(Base-image digest pinning is documented as a recommended hardening step, not yet applied — see residual risks.)* |
| **CM.L2-3.4.6** | Least functionality | Non-root container; only the verification routers are mounted; no LLM/lookup/Stripe/Gmail surfaces present. |
| **CA.L2-3.12.1/.3** | Assess controls + monitor | Repeatable `enclave` egress proof + `typecheck` validation checks; runtime attestation at `/api/enclave/status`. |
| **RA.L2-3.11.2** | Scan for vulnerabilities | Dependency audit / SCA (`security_scan` skill; record in `2026-06-04-security-scan.md`). |
| **SI.L2-3.14.1** | Identify + correct flaws | SCA findings + typecheck gate; SBOM enables targeted patching. |

## Partial / shared (software + operator)

| Practice | Title | Software does | Operator must |
| --- | --- | --- | --- |
| **AC.L2-3.1.1/.2** | Limit access to authorized users | ADMIN_KEY gate on admin/audit routes; non-root runtime | Provision/rotate keys; integrate enclave behind your IdP/network ACLs |
| **IA.L2-3.5.x** | Identify + authenticate | API-key/admin-key checks on guarded routes | Enforce org authenticator strength, MFA at the boundary |
| **SC.L2-3.13.11** | Use FIPS-validated crypto (when required) | HMAC-SHA256 + **runtime FIPS attestation & fail-closed gate** (`lib/cryptoAttest.ts`, `ENCLAVE_REQUIRE_FIPS`) reports `getFips()` state honestly | **If a FIPS requirement applies, deploy a FIPS 140-validated module** — current build is non-FIPS; set `ENCLAVE_REQUIRE_FIPS=1` once validated |
| **AU.L2-3.3.4/.5** | Alert on audit failure / review logs | Ledger + verification endpoints + **continuous monitor** (`enclave:monitor`) exits non-zero on failure | Schedule the monitor; wire its exit/JSON into alerting + scheduled review |
| **SC.L2-3.13.16** | Protect CUI at rest | DB column crypto helpers (`lib/dbCrypto.ts`) where used | Full-disk/volume encryption + key management on the host |

## Inherited (operator / organization — NOT software)

These families cannot be satisfied by code and are the host organization's
responsibility: **PE** (physical protection), **MA** (maintenance), **MP**
(media protection), **PS** (personnel security), **AT** (awareness/training),
and the policy/SSP/POA&M layer of every family. The physical **air gap itself**
is inherited — the software only makes the enclave *capable* of zero-egress
operation and proves it at runtime.

## Residual risks (carry into the POA&M)

1. **Non-FIPS crypto.** HMAC-SHA256 is algorithmically sound but not a FIPS
   140-validated module. Do not claim FIPS. Mitigation: swap in a validated
   module if/when a FIPS requirement is levied.
2. **Defense-in-depth ≠ air gap.** The egress guard + internal network make
   egress fail loudly; they do not replace a physically isolated network.
3. **Key custody.** ADMIN_KEY / AUDIT_SIGNING_KEY are operator-provisioned. Weak
   custody undermines AU/AC regardless of the implementation.
