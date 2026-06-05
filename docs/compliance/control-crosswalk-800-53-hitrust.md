# Verification Enclave — 800-53 + HITRUST CSF Crosswalk

> Layers a **NIST SP 800-53r5** (the RMF-ATO baseline) and **HITRUST CSF**
> crosswalk on top of the existing 800-171r2 map in `enclave-control-mapping.md`.
> Use it when the authorization path is an **agency RMF ATO** (800-53) or when
> **HITRUST** is levied for PHI.
>
> **Status legend (same honesty discipline as the 800-171 map):**
> - **Implemented (software):** realized in code/config in this repo.
> - **Partial / shared:** software does part; operator completes it.
> - **Inherited (operator/org):** out of scope for software.
>
> This crosswalk documents what the software contributes as **evidence**. It does
> not assert an ATO or HITRUST certification — those are determined by your
> Authorizing Official and an authorized HITRUST assessor, respectively. 800-53
> ↔ 800-171 mappings follow NIST SP 800-171r2 Appendix D/E; HITRUST mappings are
> indicative (the CSF harmonizes NIST/ISO/HIPAA) and must be confirmed against
> your CSF version and scoping.

## Crosswalk table

| Enclave control (this repo) | 800-171r2 | 800-53r5 | HITRUST CSF (domain) | Status |
| --- | --- | --- | --- | --- |
| Egress default-deny + record (`egressGuard.ts`, compose `internal:true`) | 3.13.1 / 3.13.6 | SC-7, SC-7(5) Boundary Protection / deny-by-default | 09 Communications & Network Protection | Implemented (software) |
| Architectural boundary separation (`enclave/routes.ts` minimal surface) | 3.13.2 | SC-7(21), SA-8 | 09 Communications & Network Protection | Implemented (software) |
| Audit record creation for every request (`auditMiddleware`) | 3.3.1 | AU-2, AU-3, AU-12 | 06 Configuration Mgmt / 11 Access Control (audit) | Implemented (software) |
| Audit content tamper-evidence — keyed HMAC origin (`audit-integrity.ts`) | 3.3.8 | AU-9, AU-10 (non-repudiation, partial) | 06 / 11 (audit protection) | Implemented (software) *(non-FIPS)* |
| Audit **sequence** integrity — hash chain (`audit-chain.ts`, `verifyAuditChain`) | 3.3.8 (extends) | AU-9, AU-10, SI-7 | 11 (audit integrity) | Implemented (software) *(full-stream verified; partial reads forced not-valid; tail truncation needs an external anchor)* |
| Audit verification endpoints (`/admin/audit/:id/verify`, `/chain/:stream/verify`) | 3.3.8 | AU-9(3), AU-6 (support) | 11 | Implemented (software) |
| Continuous monitoring entrypoint (`enclave/monitor.ts`) | 3.12.3 / 3.11.2 | CA-7, RA-5, SI-4 (host-level) | 03 Risk Mgmt / 10 Vulnerability Mgmt | Implemented (software) *(log-based; alerting = operator)* |
| Runtime FIPS attestation + fail-closed (`cryptoAttest.ts`) | 3.13.11 | SC-13, IA-7 | 09 / 04 Encryption | Partial / shared *(needs validated module)* |
| Least functionality / non-root (`Dockerfile`, route surface) | 3.4.6 | CM-7, CM-7(1) | 06 Configuration Mgmt | Implemented (software) |
| Baseline config + SBOM (`build-airgap.sh`) | 3.4.1 | CM-2, CM-8, SR-3/SR-4 (supply chain) | 06 / 14 Third-Party Assurance | Implemented (software) *(digest pinning recommended)* |
| Vulnerability scanning / SCA (`security_scan`) | 3.11.2 | RA-5 | 10 Vulnerability Mgmt | Implemented (software) |
| Flaw identification + correction (SCA + typecheck gate) | 3.14.1 | SI-2, SI-3 | 10 | Implemented (software) |
| Admin/API key gating (`ADMIN_KEY`, route guards) | 3.1.1 / 3.1.2 | AC-3, AC-6 | 01 Information Protection / 11 Access Control | Partial / shared |
| Authenticator strength / MFA at boundary | 3.5.x | IA-2, IA-2(1), IA-5 | 11 Access Control | Partial / shared *(operator IdP/MFA)* |
| CUI/PHI at rest — column crypto helpers (`dbCrypto.ts`) | 3.13.16 | SC-28, SC-28(1) | 04 Encryption / 19 Data Protection & Privacy | Partial / shared *(full-disk + KMS = operator)* |
| Key custody / rotation (`AUDIT_SIGNING_KEY`, `ADMIN_KEY`) | 3.13.10 | SC-12, SC-17 | 04 Encryption | Inherited (operator) |

## Families software cannot satisfy (inherited)

These 800-53 families — and their HITRUST equivalents — are the host
organization's and cannot be met by code:

| 800-53 family | HITRUST CSF domain | Why inherited |
| --- | --- | --- |
| PE (Physical & Environmental) | 08 Physical & Environmental Security | The physical air gap, facility access, environment |
| PS (Personnel Security) | 02 Endpoint / 07 Vulnerability (personnel) | Vetting, onboarding/offboarding |
| AT (Awareness & Training) | 13 Education, Training & Awareness | Workforce training programs |
| MA / MP (Maintenance / Media) | 08 / 19 | Maintenance procedures, media sanitization |
| CP (Contingency Planning) | 12 Business Continuity & DR | Backup, BC/DR, restore testing |
| PL / PM (Planning / Program Mgmt) | 00 Information Security Mgmt Program | SSP, POA&M, policy, governance |

## How to use this in an assessment

1. **RMF ATO (800-53):** start from `rmf-process.md` (the 7 steps), select your
   baseline (e.g. Moderate), and use the 800-53 column above to point assessors at
   the implementing code/evidence. Carry the residual risks from
   `enclave-control-mapping.md` and `posture-roadmap.md` into the POA&M.
2. **HITRUST (PHI only):** confirm the CSF version and scoping factors with your
   assessor, then use the HITRUST column as a starting index of the software
   contribution. The certification itself is organizational.
3. **Do not over-claim:** every "Partial / shared" or "Inherited" row has work the
   software does **not** do. The honest boundary is the point — assessors trust the
   evidence because the gaps are stated, not hidden.
