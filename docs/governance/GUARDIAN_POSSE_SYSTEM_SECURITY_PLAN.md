# Guardian Posse — System Security Plan (SSP)

**Document ID:** GP-SSP-001 · **Revision:** 1.0 (Draft) · **Issued:** 2026-12-18  
**Owner:** Guardian Posse, LLC (System Owner / System Administrator)  
**Baseline:** NIST SP 800-171 Rev. 2 (110 requirements; CMMC Level 2 per 32 CFR Part 170, § 170.14)  
**Status:** Draft controlled baseline SSP — **site-specific boundary completion, physical target acceptance, and human authorization sign-off pending**

> **Strict-Honesty Notice:** This System Security Plan documents the Guardian Posse platform architecture, operational controls, and supporting procedures as currently built and maintained. It does **not** self-certify CMMC Level 2 compliance, represent a C3PAO assessment result, or establish physical target acceptance. Every customer or site deployment must complete its own site card (`GP-OPS-001 § QS-01`), verify applicable contract clauses, close open holds, and obtain human System Owner and Security Officer approval before relying on this SSP for assessment.

---

## 1. System Identification, Purpose & Governing Authority

| Field | Value |
| --- | --- |
| **System Name** | Guardian Posse Sovereign Platform (Jacob / Jill / GP Unified Workspace, Local Hub & Edge Fleet) |
| **Organization** | Guardian Posse, LLC (U.S.-based SDVOSB) |
| **Primary Mission** | Engineering calculators, compliance evidence organization, Nucleus NC2 lossless compression, VeriGate CRTA cryptographic receipt chains, and human-reviewed operational governance |
| **Governing Regulatory Basis** | 32 CFR Part 170 (CMMC Program), 32 CFR Part 2002 (Federal CUI Program), NIST SP 800-171 Rev. 2 (110 requirements), FAR 52.204-21, DFARS 252.204-7012 / -7019 / -7020 / -7021 (verify exact clauses per contract) |
| **Primary Operations Appendix** | **GP-OPS-001** — *Guardian Posse — Installation, Operations & Work Instructions* (`docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md`) |
| **Machine-Readable SSP Export** | NIST OSCAL 1.1.2 SSP JSON & Component Definition via `/ai-governance-evidence/oscal-ssp` (`/api/evidence-hub/oscal/ssp/CMMC`, `/api/evidence-hub/oscal/component-definition`) |

---

## 2. System Boundary, Architecture & Data Flows

### 2.1 In-Scope Components (Configurable per Site Card)

1. **Unified Workspace Frontend (`artifacts/guardian-qs`):** Single React + Vite web application serving Jacob, Jill, and GP agent workspaces and hosted engineering/compliance modules.
2. **Core API & Governance Server (`artifacts/api-server`):** Express API handling authentication (local platform accounts for offline Hubs; Clerk for hosted cloud workspaces), PostgreSQL persistence, SHA-256 hash-chained audit logs, VeriGate CRTA receipts, and OSCAL SSP export.
3. **Local Sovereign Hub (Apple Silicon Mac Hub primary design; Linux supported; Windows prebuilt frontend candidate):** Self-hosted PostgreSQL database, local model runtime (Ollama / MLX where configured), Nucleus NC2 compression runtime, and supervised SpiderClaw observer.
   - *Current Hold:* Windows managed execution is **BLOCKED** pending Windows-native lifecycle and shutdown qualification (`GP-OPS-001 QuickStart`, `scripts/offline/SHARED-SHUTDOWN-QUALIFICATION.md`).
4. **Enrolled Edge Nodes (Optional, Independent Identity):**
   - **Sovereign Pi 1:** Independently enrolled ARM64 node using Ed25519 keys and byte-verified extracted role bundle.
   - **Pentesting Pi 2:** Independently enrolled ARM64 node; active commands require explicit scoped, timed, technique-specific human authorization.
5. **Cloud Overwatch Workspace (Non-CUI unless separately authorized in a CUI enclave):** Hosted cloud preview and non-CUI collaboration workspace.

### 2.2 Out-of-Scope & Separate-Custody Boundaries

- Unenrolled customer workstations, personal devices, and general corporate networks outside the site-defined boundary.
- Closed third-party AI vendor internals (observed only via controlled or reported events; never inferred).
- External federal submission portals (SPRS, PIEE, eMASS) — treated as external workflow destinations; no automatic federal submission occurs.
- Public or non-CUI cloud previews are **not** authorized for CUI admission without a separately qualified CUI enclave and zero-egress/mTLS verification.

### 2.3 Shared Responsibility Summary (Guardian Posse vs. Customer)

| Responsibility Area | Guardian Posse Platform & Procedures (`GP-OPS-001`) | Customer / Site Owner |
| --- | --- | --- |
| Software baseline, installers, checksums, and audit-chain integrity | Provided via controlled source, `GP-OPS-001`, and SHA-256 provenance | Verifies release bytes/signatures and approves exact revision (`GP-OPS-001 § I-02`) |
| Local authentication, RBAC, and fail-closed admin gates | Built-in local admin bootstrap (`/local-account`), OTP/role guards | Provisions authorized users, enforces MFA/password policy, revokes departed users |
| Physical security, media protection, and personnel screening | Documented hold points and backup/deactivation SOPs | Controls facility access, locked hardware, personnel screening, and media disposal |
| Network segmentation, firewalling, and CUI boundary enforcement | Documents required LAN/mTLS/egress topology | Configures, verifies, and maintains physical/logical network boundaries |
| CMMC assessment, SPRS scoring, and affirming-official submission | Organizes evidence, receipts, and draft OSCAL SSP | Engages C3PAO, conducts formal review, and signs/submits official attestations |

---

## 3. Roles, Responsibilities & Separation of Authority

Per `docs/governance/us-cmmc-data-governance-plan.md`, authority is strictly separated:

- **System Owner:** Approves the system boundary, site card, release promotions, and this SSP.
- **System Security Officer (SSO):** Oversees control implementation, POA&M tracking, incident response, and periodic SSP reviews.
- **System Administrator:** Executes installation, backup, recovery, and maintenance procedures strictly in accordance with `GP-OPS-001`.
- **Independent Reviewer:** Reviews evidence, governance receipts, and configuration changes independently of the operator who performed them.
- **C3PAO / CCA / CCP:** External assessment organization and credentialed human assessors.
- **Software Agents (Jacob, Jill, GP, SpiderClaw):** Advisory and evidence-collection software only. Agents **never** hold assessment authority, certification authority, C3PAO/CCA/CCP credentials, or unilateral execution authority.

---

## 4. Supporting Controlled Procedures & Appendices

This SSP formally incorporates the following controlled operational documents as supporting appendices:

| Appendix | Document ID / Path | Role in SSP |
| --- | --- | --- |
| **Appendix A** | **GP-OPS-001** — `docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md` (assembled HTML: `/guardianposse-grid/field-toolkit/Guardian-Posse-Operator-Manual.html`) | **Primary Installation, Daily Operations SOPs & Tool Work Instructions** |
| **Appendix B** | `docs/offline-edition/FULL_HUB_INSTALL.md` | Detailed Hub installation engineering reference |
| **Appendix C** | `docs/offline-edition/DAILY_OPERATOR_SOP.md` | Daily operational procedures (Part II of `GP-OPS-001`) |
| **Appendix D** | `docs/governance/us-cmmc-data-governance-plan.md` | U.S. CMMC data classification, custody, and authority plan |
| **Appendix E** | `docs/offline-edition/AUDIT_SIGNING_QUALIFICATION.md` | Targeted CMMC audit-signing qualification work instruction |
| **Appendix F** | `/ai-governance-evidence/oscal-ssp` (`/api/evidence-hub/oscal/ssp/CMMC`) | Machine-readable NIST OSCAL 1.1.2 SSP JSON & Component Definition |

---

## 5. NIST SP 800-171 Rev. 2 Control Family Implementation & Traceability Matrix

All 14 NIST SP 800-171 Rev. 2 families (110 total requirements) are mapped below to actual built platform controls, `GP-OPS-001` operational procedures, and honest remaining gaps. **Mapping a procedure is not evidence of requirement satisfaction or certification.**

| Family | Req. Range | Count | Current Posture | Supporting `GP-OPS-001` & Platform Controls | Open Gaps / Site-Specific Requirements |
| --- | --- | --- | --- | --- | --- |
| **AC — Access Control** | 3.1.1 – 3.1.22 | 22 | Partially Implemented (Site-Dependent) | First-boot zero-default-user `/local-account` bootstrap, role-gated `/admin` routes, workspace/tenant isolation, `GP-OPS-001 § I-08` (identity & application state), `§ I-11` (independent Pi identities) | Site-specific account provisioning policy, remote access/VPN/CUI flow enforcement, session lock on customer OS |
| **AT — Awareness & Training** | 3.2.1 – 3.2.3 | 3 | Customer / Organizational | Operator handover & role boundaries (`GP-OPS-001 § I-13`, `us-cmmc-data-governance-plan.md § 3`) | Formal organizational security awareness, insider-threat, and role-based training records |
| **AU — Audit & Accountability** | 3.3.1 – 3.3.9 | 9 | Built (Core) / Site-Dependent (SIEM) | SHA-256 hash-chained audit trails with PostgreSQL advisory-lock serialization, keyed HMAC envelopes, VeriGate CRTA receipts, `GP-OPS-001 § WI-HUB-04` (root audit & time reference), `Audit signing qualification` (`Appendix E`) | Site-wide NTP/time synchronization verification, off-host WORM retention, and organizational audit-review cadence |
| **CM — Configuration Management** | 3.4.1 – 3.4.9 | 9 | Built (Procedures & Hashes) | `GP-OPS-001 § QS-01` (site card), `§ I-01`–`§ I-07` (change authority, exact revision approval, staging without activation, controlled install), `§ WI-SIGN-01`–`WI-SIGN-28` (signing/build provenance), CMII vault, SHA-256 assembly provenance | Site-maintained hardware/software baseline inventory, formal CCB approval records, host-level software allowlisting |
| **IA — Identification & Authentication** | 3.5.1 – 3.5.11 | 11 | Partially Implemented | Clerk MFA (hosted), local platform password hashing & per-action admin OTP gates, Ed25519 node enrollment keys for Pi 1 / Pi 2 (`GP-OPS-001 § I-08`, `§ I-11`) | Local-Hub MFA enforcement where required for CUI, organizational password/credential lifecycle policy |
| **IR — Incident Response** | 3.6.1 – 3.6.3 | 3 | Partially Implemented (Procedures) | Hub stop & data-preserving deactivation (`GP-OPS-001 Part III`), recovery preparation (`§ I-04`), bounded fail-closed isolation | Formal organizational IR plan, DFARS 252.204-7012 72-hour cyber incident reporting workflow, periodic tabletop testing |
| **MA — Maintenance** | 3.7.1 – 3.7.6 | 6 | Partially Implemented | Controlled migration, backup/recovery, and maintenance SOPs (`GP-OPS-001 § I-04`, `§ I-06`, `Part II Daily SOPs`, `WI-HUB-02`) | Site maintenance logs, escorted/supervised maintenance controls, and media sanitization prior to off-site repair |
| **MP — Media Protection** | 3.8.1 – 3.8.9 | 9 | Customer / Site-Dependent | Byte-verified offline release media preparation (`GP-OPS-001 § I-02`, `§ I-05`), private data/backup locations (`§ QS-01`) | Physical media marking, encrypted removable-media policy, and NIST SP 800-88 sanitization/disposal logs |
| **PS — Personnel Security** | 3.9.1 – 3.9.2 | 2 | Customer / Organizational | Admin account revocation & offboarding controls | Background screening records and formal personnel termination/transfer checklists |
| **PE — Physical Protection** | 3.10.1 – 3.10.6 | 6 | Customer / Site-Dependent | Hardware topology guidance (Mac Hub / Pi 1 / Pi 2) | Facility access controls, visitor logs, locked enclosures, and alternate work-site safeguards |
| **RA — Risk Assessment** | 3.11.1 – 3.11.3 | 3 | Partially Implemented | Threat modeling, bounded vulnerability/dependency scanning (`security:audit`), Pi 2 governed pentest workflow (requires explicit scoped authorization) | Periodic formal organizational risk assessment and scheduled authenticated vulnerability scanning across all in-scope hosts |
| **CA — Security Assessment** | 3.12.1 – 3.12.4 | 4 | Built (Draft SSP + OSCAL) | **This SSP (`GP-SSP-001`)**, `GP-OPS-001` acceptance gates (`§ I-12`), AI Governance Evidence Hub, OSCAL 1.1.2 SSP export (`Appendix F`) | Periodic control assessments, formal POA&M tracking & closure, human System Owner approval of this SSP |
| **SC — System & Communications Protection** | 3.13.1 – 3.13.16 | 16 | Partially Implemented | TLS/mTLS guidance, AES-256-GCM credential encryption, `GP-OPS-001 § WI-HUB-01` (application transport), Nucleus NC2 compression & VeriGate CRTA | Verified FIPS 140-2/140-3 validated cryptographic module configuration on target hosts, customer boundary firewall/VLAN enforcement |
| **SI — System & Information Integrity** | 3.14.1 – 3.14.7 | 7 | Partially Implemented | SpiderClaw supervised local observation (`GP-OPS-001 § I-09`), prompt-injection sanitization, dependency & build freshness checks (`§ WI-HUB-02`, `§ WI-SIGN-19`) | Host-level endpoint protection/EDR, formal flaw-remediation SLA tracking, and continuous security-alert monitoring |

**Total Requirements Mapped:** 110 / 110 (NIST SP 800-171 Rev. 2).

---

## 6. Plan of Action & Milestones (POA&M) & Open Holds

The following items remain open and must be resolved or tracked in a formal site POA&M prior to any CMMC Level 2 assessment:

1. **Site-Specific Boundary & Network Diagram:** Populate exact hostnames, IP subnets, VLANs, firewall rules, and physical locations in the site card (`GP-OPS-001 § QS-01`) and attach the network boundary diagram.
2. **Physical Hardware Acceptance:** Complete and record on-device acceptance receipts for the target Mac Hub, Sovereign Pi 1, and Pentesting Pi 2 (`GP-OPS-001 § I-12`). Source tests and checksums do not satisfy physical acceptance.
3. **Windows Managed Execution Hold:** Windows managed `start` and `apply` remain **BLOCKED** pending Windows-native shutdown and lifecycle qualification (`scripts/offline/SHARED-SHUTDOWN-QUALIFICATION.md`).
4. **FIPS 140-2 / 140-3 Cryptographic Verification:** Confirm FIPS-validated cryptographic modules on all CUI-handling hosts and transport links (`SC 3.13.11`).
5. **Organizational Policies & Records:** Complete site-specific AT, PS, PE, MP, and IR organizational records and schedule annual SSP review.

---

## 7. Document Control, Review Cadence & Authorization Sign-Off

- **Review Cadence:** Reviewed at least annually and upon any major architectural, boundary, or regulatory change.
- **Change Control:** Revisions to `GP-SSP-001` or its supporting appendix `GP-OPS-001` follow configuration-management review and retain SHA-256 provenance.

| Role | Printed Name | Signature / Attestation Ref | Date |
| --- | --- | --- | --- |
| **System Owner** | *(Pending)* | *(Pending)* | *(Pending)* |
| **System Security Officer (SSO)** | *(Pending)* | *(Pending)* | *(Pending)* |
| **Independent Reviewer** | *(Pending)* | *(Pending)* | *(Pending)* |
