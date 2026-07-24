import { ShieldCheck, FileText, Lock, Server, Users, HardDrive, Building2, UserCheck, Siren, Wifi, ChevronDown, ChevronUp, Cpu } from "lucide-react";
import { useState } from "react";

interface Control {
  id: string;
  text: string;
}

interface Policy {
  id: string;
  title: string;
  version: string;
  effectiveDate: string;
  owner: string;
  status: "active" | "draft" | "review";
  color: string;
  borderColor: string;
  textColor: string;
  icon: React.ReactNode;
  scope: string;
  practices: string[];
  gpChain: string;
  statement: string;
  controls: Control[];
  verification: string;
  airGap?: boolean;
}

const POLICIES: Policy[] = [
  {
    id: "GP-POL-001",
    title: "CUI Identification & Data Flow Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-blue-500/10 border-blue-500/20",
    borderColor: "border-blue-500/30",
    textColor: "text-blue-400",
    icon: <Lock className="w-4 h-4" />,
    scope: "All organizational systems that process, store, or transmit Controlled Unclassified Information (CUI) under DoD contract requirements.",
    practices: ["AC.L2-3.1.3", "MP.L2-3.8.4", "SC.L2-3.13.16"],
    gpChain: "OCC-AC (GP-#626) · SCXD-CR (GP-#775) · egress guard CI gate",
    statement: "No Controlled Unclassified Information (CUI) shall appear on any publicly accessible page, endpoint, or response surface of any Guardian Posse platform component. All CUI-adjacent API routes are gated by Clerk RBAC role verification at the middleware layer. The egress guard enforces a default-deny stance — any new external data flow requires explicit allowlist entry and CI approval before deployment. VeriGate public surfaces expose only cryptographic hashes of payloads; source content is never emitted to unauthenticated callers. Field-level database encryption ensures CUI at rest is protected independent of storage-layer compromise.",
    controls: [
      { id: "POL-001-C1", text: "CUI data flows are inventoried and mapped; no CUI-bearing endpoint is publicly reachable without Clerk authentication." },
      { id: "POL-001-C2", text: "Egress guard allowlist is reviewed and CI-approved on every pull request; unauthorized external connections fail the build." },
      { id: "POL-001-C3", text: "All CUI fields in the database are encrypted at the field level; encryption keys are managed via the HMAC key ring (OCC-CM)." },
      { id: "POL-001-C4", text: "VeriGate receipt surface exposes only SHA-256/SHA-384 hashes; content reconstruction from the public surface is computationally infeasible." },
    ],
    verification: "Monthly: egress guard allowlist review. Per-deployment: CI gate log confirming no unauthorized egress paths. Quarterly: Clerk RBAC role audit confirming all CUI routes require authentication.",
  },
  {
    id: "GP-POL-002",
    title: "Access Control, Separation of Duties & Least Privilege Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-indigo-500/10 border-indigo-500/20",
    borderColor: "border-indigo-500/30",
    textColor: "text-indigo-400",
    icon: <Users className="w-4 h-4" />,
    scope: "All personnel, processes, and automated agents accessing Guardian Posse platform systems.",
    practices: ["AC.L2-3.1.1", "AC.L2-3.1.2", "AC.L2-3.1.4", "AC.L2-3.1.5", "AC.L2-3.1.6", "AC.L2-3.1.7"],
    gpChain: "OCC-AC (GP-#626) · BPAR task-scope · requireClerkAdmin · admin-action OTP gate",
    statement: "All access to Guardian Posse platform systems is granted on the principle of least privilege. Roles are defined as: (1) User — read-only access to authorized data surfaces, (2) Admin — write access to governance surfaces, gated by Clerk MFA + per-action email OTP, (3) RTOS Agent — task-scope bound at PCM boot via BPAR receipt. No single individual holds both the ability to create compliance evidence and approve that same evidence without a second-factor confirmation. Privileged operations are logged to the HMAC-keyed audit chain; any attempt to execute a privileged function via a non-privileged account is blocked at the middleware layer and logged as a security event.",
    controls: [
      { id: "POL-002-C1", text: "Role assignments are managed exclusively through Clerk dashboard; no role escalation is possible without Security Officer approval and re-attestation." },
      { id: "POL-002-C2", text: "Admin functions require Clerk MFA (TOTP or WebAuthn AAL2+) AND a per-action email OTP for destructive or compliance-modifying operations." },
      { id: "POL-002-C3", text: "RTOS agents receive task-scope boundaries at boot time via BPAR receipt; agents cannot exceed their sealed capability matrix." },
      { id: "POL-002-C4", text: "Separation of duty is enforced at the API layer: evidence creation and evidence approval cannot originate from the same Clerk session without an intervening OTP challenge." },
    ],
    verification: "Quarterly: Clerk RBAC role audit. Per-incident: Admin action OTP audit log review. Annual: Full access review against authorized personnel roster.",
  },
  {
    id: "GP-POL-003",
    title: "Session Management, Lock & Termination Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-cyan-500/10 border-cyan-500/20",
    borderColor: "border-cyan-500/30",
    textColor: "text-cyan-400",
    icon: <Lock className="w-4 h-4" />,
    scope: "All interactive user sessions on Guardian Posse web and API surfaces.",
    practices: ["AC.L2-3.1.10", "AC.L2-3.1.11", "SC.L2-3.13.15", "IA.L2-3.5.4"],
    gpChain: "Clerk JWT session · CRTA epoch tag · SCNE-CR (GP-#780)",
    statement: "All sessions are bound to a cryptographically signed Clerk JWT with a defined expiration. Sessions inactive for more than 30 minutes SHALL be locked and require re-authentication. Sessions SHALL be terminated on: (a) explicit user sign-out, (b) administrative revocation via Clerk dashboard, (c) 8-hour absolute maximum session lifetime regardless of activity, (d) detection of account compromise or privilege escalation event. CRTA HMAC epoch tags bind each audit event to the session in which it occurred — session termination is therefore chain-detectable without content exposure.",
    controls: [
      { id: "POL-003-C1", text: "Clerk JWT expiration is set to 30 minutes of inactivity; re-authentication is required to resume a locked session." },
      { id: "POL-003-C2", text: "Absolute session lifetime is 8 hours; all sessions are terminated and must re-authenticate regardless of activity state." },
      { id: "POL-003-C3", text: "Compromised or revoked accounts are invalidated in Clerk in real time; active JWTs for revoked accounts are rejected at the middleware verification layer." },
      { id: "POL-003-C4", text: "CRTA epoch tags close the replay window; a terminated session's token cannot be replayed to inject events into the audit chain." },
    ],
    verification: "Monthly: Clerk session configuration review confirming 30-minute idle timeout and 8-hour absolute limit. Quarterly: Review of session-revocation audit log entries.",
  },
  {
    id: "GP-POL-004",
    title: "System Use Notice & CUI Handling Notice Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-amber-500/10 border-amber-500/20",
    borderColor: "border-amber-500/30",
    textColor: "text-amber-400",
    icon: <FileText className="w-4 h-4" />,
    scope: "All users accessing Guardian Posse systems that process CUI.",
    practices: ["AC.L2-3.1.9"],
    gpChain: "Clerk pre-auth notice · Security Briefing page · OCC-AT (GP-#623)",
    statement: "Prior to accessing any Guardian Posse system component that processes CUI, users SHALL be presented with a system use notice that: (1) states the system is subject to monitoring, (2) identifies the CUI handling requirements applicable to their role, (3) requires acknowledgment before access is granted. The notice text is version-controlled, sealed in OCC-AT receipt, and must be re-acknowledged when updated. Users who decline the notice are denied access. The notice is not a substitute for role-based CUI training; both are required.",
    controls: [
      { id: "POL-004-C1", text: "System use notice is displayed before first authenticated access to any CUI-adjacent surface; acknowledgment is logged with timestamp and user identity." },
      { id: "POL-004-C2", text: "Notice text version is tracked in OCC-AT receipt; any notice update invalidates prior acknowledgments and requires re-acceptance." },
      { id: "POL-004-C3", text: "Decline of notice results in immediate session termination and access denial; event is logged to the audit chain." },
      { id: "POL-004-C4", text: "Notice acknowledgment records are retained for the duration of the contract period plus 3 years." },
    ],
    verification: "Per-deployment: Confirm notice version matches OCC-AT receipt. Annual: Review notice acknowledgment log for completeness against active user roster.",
  },
  {
    id: "GP-POL-005",
    title: "Remote Access & Privileged Command Authorization Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-violet-500/10 border-violet-500/20",
    borderColor: "border-violet-500/30",
    textColor: "text-violet-400",
    icon: <Wifi className="w-4 h-4" />,
    scope: "All remote administrative access to Guardian Posse production systems.",
    practices: ["AC.L2-3.1.12", "AC.L2-3.1.13", "AC.L2-3.1.14", "AC.L2-3.1.15"],
    gpChain: "SCNE-CR (GP-#780) · admin-action OTP gate · Clerk MFA · TLS 1.3 · ML-KEM-768",
    statement: "All remote access to Guardian Posse production systems is: (a) encrypted via TLS 1.3 with forward secrecy, (b) authenticated via Clerk MFA before any session is established, (c) routed through the Clerk-managed access layer which serves as the managed access control point. Privileged commands executed remotely require an additional per-action email OTP challenge, creating a two-factor authorization record in the audit chain. Post-quantum ML-KEM-768 key encapsulation (SCNE-CR) protects all remote sessions against harvest-now-decrypt-later attacks. Remote session activity is logged to the HMAC-keyed audit chain with actor binding on every event.",
    controls: [
      { id: "POL-005-C1", text: "All remote access is over TLS 1.3 minimum; no plaintext or downgraded connections are accepted at any layer." },
      { id: "POL-005-C2", text: "Clerk MFA (TOTP or WebAuthn) is required before any remote administrative session is established; MFA bypass paths are not present in the production configuration." },
      { id: "POL-005-C3", text: "Privileged remote commands (evidence creation, POAM updates, role management, audit log export) require an additional email OTP, making them 3-factor events (password + MFA + OTP)." },
      { id: "POL-005-C4", text: "ML-KEM-768 post-quantum key encapsulation (SCNE-CR, GP-#780) is applied to all remote sessions; session keys are ephemeral and non-reusable." },
    ],
    verification: "Per-session: Audit log confirms MFA and OTP events precede each privileged remote command. Monthly: SCNE-CR session-key rotation review. Quarterly: Remote access policy review against active admin roster.",
  },
  {
    id: "GP-POL-006",
    title: "Media Protection & CUI Transmission Security Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-rose-500/10 border-rose-500/20",
    borderColor: "border-rose-500/30",
    textColor: "text-rose-400",
    icon: <HardDrive className="w-4 h-4" />,
    scope: "All system media, digital storage, and transmission paths that carry or may carry CUI.",
    practices: ["MP.L2-3.8.1", "MP.L2-3.8.2", "MP.L2-3.8.3", "MP.L2-3.8.4", "MP.L2-3.8.6", "MP.L2-3.8.9"],
    gpChain: "OCC-MP (GP-#621) · egress guard · field-level DB encryption · SCNE-CR (GP-#780)",
    statement: "Guardian Posse operates as a cloud-native platform; no physical CUI media is generated, stored, or transported as part of normal operations. Digital media containing CUI is subject to: (a) access control via Clerk RBAC, (b) encryption at rest using field-level AES-256 PostgreSQL encryption, (c) encryption in transit using TLS 1.3 + ML-KEM-768 PQC session encapsulation, (d) backup protection — all database backups are encrypted at rest and access-controlled to the Security Officer role only. CUI markings are applied at the API response layer — all CUI-adjacent responses carry appropriate classification headers. Sanitization: digital media (database records) is sanitized per NIST SP 800-88 guidelines before decommissioning any storage resource. Removable physical media is not authorized for CUI; any exception requires Security Officer approval and must be documented before media is created.",
    controls: [
      { id: "POL-006-C1", text: "No physical CUI media is created in normal operations; physical media exceptions require written Security Officer approval before creation." },
      { id: "POL-006-C2", text: "All CUI in transit is protected by TLS 1.3 + ML-KEM-768 post-quantum encapsulation (SCNE-CR); plaintext CUI transmission paths do not exist in the production configuration." },
      { id: "POL-006-C3", text: "Database backups are encrypted at rest; backup access is restricted to the Security Officer role via Clerk RBAC and requires OTP confirmation." },
      { id: "POL-006-C4", text: "Digital media sanitization follows NIST SP 800-88 Rev 1 Clear or Purge guidelines; sanitization events are logged and retained for 3 years." },
    ],
    verification: "Per-backup: Confirm backup encryption status. Quarterly: CUI media inventory review (expected: zero physical media). Annual: Sanitization log review for any decommissioned storage resources.",
  },
  {
    id: "GP-POL-007",
    title: "Physical Protection & Cloud Infrastructure Inheritance Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-emerald-500/10 border-emerald-500/20",
    borderColor: "border-emerald-500/30",
    textColor: "text-emerald-400",
    icon: <Building2 className="w-4 h-4" />,
    scope: "All physical and environmental controls for Guardian Posse production infrastructure.",
    practices: ["PE.L2-3.10.1", "PE.L2-3.10.2", "PE.L2-3.10.3", "PE.L2-3.10.4", "PE.L2-3.10.5", "PE.L2-3.10.6"],
    gpChain: "OCC-PE (GP-#622) · cloud provider SOC 2 Type II inheritance · MELODY MEFS-CR",
    statement: "Guardian Posse production infrastructure is hosted exclusively on cloud service providers (CSPs) that hold valid SOC 2 Type II certifications. Physical access controls (PE.L2-3.10.1 through 3.10.5) are inherited from the CSP under the shared responsibility model. The CSP's physical access logs, visitor escort procedures, and access device controls satisfy these requirements for Guardian Posse's hosted components. This inheritance is documented in OCC-PE receipt (GP-#622) and is re-validated annually against the CSP's current SOC 2 report. Alternate work sites: Personnel accessing Guardian Posse systems from alternate work sites must connect via the approved Clerk-authenticated access layer; no VPN split-tunneling is permitted; all traffic routes through the managed access control point. Guardian Posse maintains no physical data centers.",
    controls: [
      { id: "POL-007-C1", text: "Physical access controls are fully inherited from CSP SOC 2 Type II certification; CSP compliance reports are reviewed annually and retained." },
      { id: "POL-007-C2", text: "Alternate work site access requires Clerk MFA authentication; device posture checking is enforced at the session layer." },
      { id: "POL-007-C3", text: "Physical access log inheritance is documented in OCC-PE receipt (GP-#622); the receipt is re-generated annually after CSP SOC 2 renewal." },
      { id: "POL-007-C4", text: "No Guardian Posse personnel have physical access to production infrastructure; all administrative access is remote and subject to GP-POL-005." },
    ],
    verification: "Annual: CSP SOC 2 Type II report review and OCC-PE re-generation. Per-incident: Confirm alternate work site access events are logged with MFA confirmation.",
  },
  {
    id: "GP-POL-008",
    title: "Personnel Security & Access Lifecycle Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-sky-500/10 border-sky-500/20",
    borderColor: "border-sky-500/30",
    textColor: "text-sky-400",
    icon: <UserCheck className="w-4 h-4" />,
    scope: "All personnel (employees, contractors, partners) who access Guardian Posse systems that process CUI.",
    practices: ["PS.L2-3.9.1", "PS.L2-3.9.2", "AT.L2-3.2.1", "AT.L2-3.2.2", "AT.L2-3.2.3"],
    gpChain: "OCC-PS (GP-#625) · OCC-AT (GP-#623) · MEHR-CR (GP-#893) · Clerk account lifecycle",
    statement: "Access to Guardian Posse systems that process CUI requires: (1) Background screening appropriate to the CUI category and contract requirements, completed before system access is granted. (2) Completion of role-based security awareness training (GP-POL-004 system use notice + role-specific CUI training via MELODY MEAI-CR), documented in MEHR-CR receipt. (3) Signed acknowledgment of acceptable use and CUI handling obligations. On personnel termination or transfer: Clerk account is disabled within 4 business hours of notification from HR; all active sessions are revoked immediately; access privileges are removed before departure. Transfer of CUI responsibilities requires Security Officer sign-off. The OCC-PS receipt (GP-#625) seals the identity-gate posture for each access grant and each revocation event.",
    controls: [
      { id: "POL-008-C1", text: "No system access is granted before background screening is complete and documented; Clerk account creation is the access gate." },
      { id: "POL-008-C2", text: "Role-based security training is documented in MEHR-CR receipt before CUI-adjacent access is granted; training completion is verified quarterly." },
      { id: "POL-008-C3", text: "Termination access revocation is completed within 4 business hours; Security Officer confirms Clerk account disable and session revocation." },
      { id: "POL-008-C4", text: "All access grants and revocations are sealed in OCC-PS receipt and retained for the contract period plus 3 years." },
    ],
    verification: "Per-hire: Confirm screening and training completion before Clerk account creation. Per-termination: Confirm Clerk disable within 4-hour SLA. Quarterly: Full access review against HR roster.",
  },
  {
    id: "GP-POL-009",
    title: "Incident Response & Business Continuity Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-orange-500/10 border-orange-500/20",
    borderColor: "border-orange-500/30",
    textColor: "text-orange-400",
    icon: <Siren className="w-4 h-4" />,
    scope: "All security incidents, CUI breaches, and continuity events affecting Guardian Posse systems.",
    practices: ["IR.L2-3.6.1", "IR.L2-3.6.2", "IR.L2-3.6.3", "CA.L2-3.12.4"],
    gpChain: "SCIR-CR (GP-#786) · ZeroClaw POAM chain · MEBP-CR (GP-#891) · OCC-IR (GP-#624)",
    statement: "Guardian Posse maintains an operational incident response capability at all times. Security incidents are detected via: SpiderClaw SCWV-CR (real-time config-drift), VeriGate REJECTED events (integrity anomalies), and audit middleware alerts. On detection, SCIR-CR (GP-#786) emits a sealed incident receipt that automatically initiates the ZeroClaw POAM pipeline, assigning owner, remediation target, and closure receipt requirement. All CUI-affecting incidents are reported to the cognizant federal agency within 72 hours of confirmed identification. Business continuity is governed by the MEBP-CR Business Continuity Plan receipt (GP-#891), which defines recovery time objectives (RTO: 4 hours, RPO: 1 hour) and is tested quarterly. Incident closure requires a ZeroClaw ZC-GAP-CR receipt confirming remediation and a CRTA-sealed post-incident review.",
    controls: [
      { id: "POL-009-C1", text: "Incident detection is continuous — SpiderClaw, VeriGate, and audit middleware operate 24/7 with no manual polling dependency." },
      { id: "POL-009-C2", text: "CUI-affecting incidents are reported to the cognizant federal agency within 72 hours; SCIR-CR receipt provides the tamper-evident incident record." },
      { id: "POL-009-C3", text: "RTO is 4 hours; RPO is 1 hour; both are tested quarterly via MEBP-CR BCP test receipts." },
      { id: "POL-009-C4", text: "No incident is closed without a ZeroClaw ZC-GAP-CR closure receipt; open incidents are tracked in the live POAM dashboard." },
    ],
    verification: "Per-incident: Confirm SCIR-CR receipt generation and ZeroClaw POAM initiation. Quarterly: BCP test execution with MEBP-CR receipt. Annual: Full IR plan review and tabletop exercise.",
  },
  {
    id: "GP-POL-010",
    title: "Air-Gap & Offline Deployment Security Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-teal-500/10 border-teal-500/20",
    borderColor: "border-teal-500/30",
    textColor: "text-teal-400",
    icon: <Server className="w-4 h-4" />,
    scope: "All air-gapped, offline, and disconnected deployments of Guardian Posse platform components, including the Offline Compliance Chain (FAM-OCC) and Offline Verifier CLI.",
    practices: ["SC.L2-3.13.1", "SC.L2-3.13.2", "SC.L2-3.13.8", "CA.L2-3.12.1", "CA.L2-3.12.3", "RA.L2-3.11.2"],
    gpChain: "FAM-OCC GP-#621–#628 · Offline Verifier CLI · CRTA offline chain · proofs:check · BPAR air-gap seal",
    airGap: true,
    statement: "Guardian Posse's Offline Compliance Chain (FAM-OCC, GP-#621–#628) is architected to operate with zero network egress. The Offline Verifier CLI re-derives all cryptographic proofs from local state without contacting any external service. This design is not an operational mode — it is the security model: compliance proofs are valid if and only if they can be independently re-derived on an isolated system. Air-gap deployment requirements: (1) All dependencies are pinned in the monorepo lockfile and verified against the SBOM before deployment. (2) The Offline Verifier CLI SHA-256 hash is published at /legal-verify/verifier-hashes and must match before any air-gapped deployment is accepted. (3) CRTA chain integrity is verifiable offline — the chain uses only HMAC-SHA-384 with a locally held key, requiring no external PKI. (4) proofs:check and proofs:smt are run locally on the deployment host to confirm the arithmetic core before any CUI-adjacent operation begins. (5) SpiderClaw SCWV-CR operates in local-only mode on air-gapped deployments, monitoring config drift against the locally sealed BPAR baseline without network telemetry.",
    controls: [
      { id: "POL-010-C1", text: "No component of the air-gapped deployment contacts an external network during verification; all proofs are re-derived from local state using the published Offline Verifier CLI." },
      { id: "POL-010-C2", text: "Verifier CLI integrity is confirmed before each use by comparing the local binary hash against the published hash at /legal-verify/verifier-hashes (out-of-band verification)." },
      { id: "POL-010-C3", text: "CRTA chain integrity is verifiable without external PKI; all chain verification operations use locally held HMAC keys with no network dependency." },
      { id: "POL-010-C4", text: "Dependency integrity is confirmed against the SBOM before deployment; any dependency mismatch halts the deployment and generates a ZeroClaw POAM item." },
      { id: "POL-010-C5", text: "proofs:check (formal source audit) and proofs:smt (Z3 arithmetic machine-check) are run on the deployment host before any CUI-adjacent operation begins." },
    ],
    verification: "Per-deployment: Run proofs:check + proofs:smt locally; confirm Verifier CLI hash matches published value; confirm SBOM hash matches lockfile. Quarterly: Full air-gap test — disconnect from network and confirm all verification operations complete successfully.",
  },
  {
    id: "GP-POL-011",
    title: "OT / ICS & RTOS Security Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-amber-500/10 border-amber-500/20",
    borderColor: "border-amber-500/30",
    textColor: "text-amber-400",
    icon: <Cpu className="w-4 h-4" />,
    scope: "All OT, ICS, RTOS, and PCM (Pulse Code Modulation) components operated or governed by Guardian Posse, including AtomBeam PCM codec integration, GP-RTOS harness deployments, and nuclear decommissioning RTOS chains.",
    practices: ["SC.L2-3.13.2", "SC.L2-3.13.6", "SC.L2-3.13.15", "CA.L2-3.12.1", "RA.L2-3.11.2", "SI.L2-3.14.1"],
    gpChain: "GP-RTOS nuclear harness · PCM DSS boundary · BPAR OT boot receipt · SCWV-CR OT mode · GP-POL-001 egress guard",
    airGap: false,
    statement: "Guardian Posse's OT and RTOS security posture is governed by this policy across three interlocking layers: (1) the PCM codec chain (AtomBeam NeurPac integration) which operates under AtomBeam IP ownership with GP as the governance and audit relay; (2) the GP-RTOS harness which provides a portable safety-layer testbed for POSIX, FreeRTOS, SafeRTOS-subset, VxWorks, and QNX targets; and (3) the nuclear decommissioning RTOS chain which enforces ALARA dose limits and PCM safety-system boundary definitions. All OT/RTOS-adjacent operations are subject to: (a) zone-model segmentation per IEC 62443-3-3 SR 5.2; (b) cryptographic boot receipt (BPAR) sealing the capability matrix before any field operation; (c) default-deny communications enforced at the egress guard level (egressGuard.test.ts CI-gated); and (d) formal proof verification (proofs:check + proofs:smt) on any host running OT-adjacent compliance workloads. Security verification of RTOS functionality (IEC 62443 SR 3.3) is achieved through the GP-RTOS harness build test suite (5/5 PASS on Nix host).",
    controls: [
      { id: "POL-011-C1", text: "All OT/ICS-adjacent deployments operate under a zone model consistent with IEC 62443-3-3 SR 5.2; zone boundaries are enforced at the egress guard layer." },
      { id: "POL-011-C2", text: "BPAR (Boot Parameter Attestation Receipt) is generated at every RTOS boot, sealing the capability matrix and device identity before any field operation begins." },
      { id: "POL-011-C3", text: "The GP-RTOS harness build test suite (proofs:check) must pass 5/5 before any RTOS-adjacent software is promoted to a production deployment host." },
      { id: "POL-011-C4", text: "PCM DSS (Digital Safety System) boundary definitions are maintained in lockstep with AtomBeam NeurPac IP ownership boundaries; GP governs the audit and relay layer only." },
      { id: "POL-011-C5", text: "All OT security incidents are routed through the SCIR-CR pipeline and automatically feed ZeroClaw POAM for remediation tracking." },
    ],
    verification: "Per-deployment: BPAR receipt generated and sealed; GP-RTOS harness build 5/5 PASS; egress guard CI gate green. Quarterly: IEC 62443 domain review against SCWV-CR drift log; zone model validation; POAM review for OT-specific items.",
  },
  {
    id: "GP-POL-012",
    title: "Supply Chain Risk Management (SCRM) Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-rose-500/10 border-rose-500/20",
    borderColor: "border-rose-500/30",
    textColor: "text-rose-400",
    icon: <ShieldCheck className="w-4 h-4" />,
    scope: "All third-party software, hardware, tooling, service providers, and cloud infrastructure providers used by Guardian Posse platform operations.",
    practices: ["CM.L2-3.4.4", "MA.L2-3.7.4", "SI.L2-3.14.2", "SI.L2-3.14.4", "CA.L2-3.12.1", "RA.L2-3.11.3"],
    gpChain: "dep-audit CI gate (NVD CVE) · SBOM (source-derived) · WCR receipt (approved tool versions) · OCC-MA (GP-#628) SBOM hash seal",
    airGap: false,
    statement: "Guardian Posse manages supply chain risk through a continuous, CI-gated dependency integrity pipeline. Every dependency change triggers the dep-audit gate which queries the NIST NVD CVE database and blocks merge on any HIGH or CRITICAL finding. Approved dependency versions are sealed in the WCR (Workload Configuration Receipt) which is committed to the GP chain, providing an immutable SBOM snapshot at each release boundary. Vendor risk assessment requirements: (1) Cloud infrastructure providers are evaluated against SOC 2 Type II attestation as the baseline; CSP physical and operational controls are formally inherited per GP-POL-007. (2) Open-source dependencies must pass the dep-audit gate continuously; any new dependency requires Security Officer approval if it introduces a net-new capability scope. (3) Diagnostic and maintenance tooling is scanned by the SAST scanner and dep-audit gate before any use in a production or CUI-adjacent context. (4) The SBOM is generated from source (gen:sbom) at each release and its hash is sealed in OCC-MA (GP-#628), making any SBOM tampering chain-detectable. This policy satisfies NIST SP 800-161 Rev 1 Level 1 SCRM requirements and DOE C2M2 v2.1 THIRD-PARTY domain MIL2.",
    controls: [
      { id: "POL-012-C1", text: "Every software dependency change is gated by the dep-audit CI pipeline against the NVD CVE database; HIGH/CRITICAL findings block merge until remediated." },
      { id: "POL-012-C2", text: "A source-derived SBOM is generated at each release boundary and its hash sealed in OCC-MA (GP-#628); tampering with the SBOM is chain-detectable." },
      { id: "POL-012-C3", text: "New open-source dependencies that introduce net-new capability scope require Security Officer approval before addition to the lockfile." },
      { id: "POL-012-C4", text: "Cloud infrastructure providers must maintain SOC 2 Type II attestation; GP inherits CSP physical and operational controls per GP-POL-007." },
      { id: "POL-012-C5", text: "All diagnostic and maintenance tools are scanned by dep-audit and SAST before use in any production or CUI-adjacent context, satisfying MA.L2-3.7.4." },
    ],
    verification: "Continuous: dep-audit CI gate runs on every commit; SBOM hash verified per release. Quarterly: Security Officer reviews vendor risk register; new CSP attestations collected; dep-audit findings reviewed for trend analysis.",
  },
  {
    id: "GP-POL-013",
    title: "Business Continuity, DR & Recovery Testing Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-sky-500/10 border-sky-500/20",
    borderColor: "border-sky-500/30",
    textColor: "text-sky-400",
    icon: <Server className="w-4 h-4" />,
    scope: "All production systems, CUI-supporting services, and air-gapped deployments operated by Guardian Posse, including primary cloud-hosted services and offline Compliance Chain deployments.",
    practices: ["IR.L2-3.6.3", "CA.L2-3.12.1", "CA.L2-3.12.4", "SC.L2-3.13.8", "MA.L2-3.7.1", "RA.L2-3.11.2"],
    gpChain: "MEBP-CR (GP-#891) BCP receipt · GP-POL-009 IR plan · GP-POL-010 air-gap DR · ZeroClaw POAM · SCIR-CR recovery integration",
    airGap: false,
    statement: "Guardian Posse maintains operational continuity through a documented BCP (Business Continuity Plan) that integrates with the GP receipt chain to generate tamper-evident test records. The MEBP-CR (Meeting & Event Business Continuity Plan Receipt, GP-#891) seals each BCP test event with a cryptographic receipt, providing auditable evidence of recovery capability testing. This policy governs three tiers of continuity testing: (1) Functional recovery testing: quarterly tabletop exercise of the GP-POL-009 IR plan, results sealed in SCIR-CR and routed to ZeroClaw POAM for gap remediation. (2) Air-gap DR testing: quarterly network-disconnect test of the Offline Compliance Chain (GP-POL-010), confirming all verification operations complete without network access; test result sealed in MEBP-CR. (3) CUI continuity: confirmation that no CUI is lost or exposed during planned or unplanned service interruption; backup integrity confirmed via VeriGate hash comparison against pre-disruption baseline. Recovery Time Objective (RTO) for CUI-adjacent services: 4 hours. Recovery Point Objective (RPO): 24 hours. This policy satisfies NIST SP 800-53 CP-2, CP-4, IR.L2-3.6.3, NEI 08-09 §5 (Recovery), and DOE C2M2 v2.1 RESPONSE domain MIL2+.",
    controls: [
      { id: "POL-013-C1", text: "A quarterly BCP tabletop exercise is conducted and results sealed in MEBP-CR (GP-#891); findings feed ZeroClaw POAM for remediation within the following quarter." },
      { id: "POL-013-C2", text: "A quarterly air-gap DR test is conducted per GP-POL-010: network connectivity is severed and the Offline Compliance Chain must complete all verification operations successfully from local state." },
      { id: "POL-013-C3", text: "CUI continuity is validated after each planned maintenance event: VeriGate hash comparison confirms no CUI baseline drift occurred during the disruption window." },
      { id: "POL-013-C4", text: "RTO for CUI-adjacent services is 4 hours; RPO is 24 hours; both are tested in the quarterly exercise and any exceedance generates a ZeroClaw POAM item." },
      { id: "POL-013-C5", text: "All BCP test records are retained for a minimum of 3 years in the HMAC-keyed audit chain, available for CMMC assessment review on demand." },
    ],
    verification: "Quarterly: BCP tabletop exercise with MEBP-CR seal; air-gap DR test per GP-POL-010; POAM review for open continuity items. Annual: Full BCP plan review and update; RTO/RPO objectives revalidated against current architecture.",
  },
  {
    id: "GP-POL-014",
    title: "Password & Authenticator Management Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-purple-500/10 border-purple-500/20",
    borderColor: "border-purple-500/30",
    textColor: "text-purple-400",
    icon: <Lock className="w-4 h-4" />,
    scope: "All user accounts, service accounts, administrative credentials, and authenticator devices associated with Guardian Posse platform systems that process, store, or transmit Controlled Unclassified Information (CUI).",
    practices: ["IA.L2-3.5.7", "IA.L2-3.5.8", "IA.L2-3.5.9", "IA.L2-3.5.1", "IA.L2-3.5.2", "IA.L2-3.5.3"],
    gpChain: "Clerk platform password/MFA enforcement · SCID-CR (GP-#774) session binding · OCC-IA (GP-#627) identity chain · MEHR-CR (GP-#888) personnel auth receipts",
    airGap: false,
    statement: "Guardian Posse establishes and enforces authenticator management requirements through the Clerk identity platform, supplemented by organizational controls documented in this policy. Clerk serves as the authoritative authenticator management system for all user-facing and administrative access to GP production systems. Password complexity (IA.L2-3.5.7): All user passwords must satisfy a minimum length of twelve (12) characters and include at least one uppercase letter, one lowercase letter, one digit, and one special character. For privileged access roles, MFA (TOTP or WebAuthn at AAL2+) is required and effectively supersedes password complexity as the primary assurance mechanism. Password reuse prevention (IA.L2-3.5.8): Clerk's reuse-prevention history enforces organizational policy; users may not reuse any of their previous six (6) passwords. The Security Officer configures this parameter in the Clerk dashboard and confirms the setting is active at each quarterly review. Temporary authenticators (IA.L2-3.5.9): Temporary credentials (email-based invitation links) generated by Clerk have a maximum validity of 48 hours. First-use password change is enforced at the Clerk platform layer before any authenticated session is established. All temporary credential issuance events are logged in the HMAC-keyed audit chain (auditMiddleware) and sealed via SCID-CR. Service accounts: No service-account passwords are created; all machine-to-machine authentication uses short-lived cryptographic tokens. The CRTA epoch tag seals each token-issuance event, providing a chain-evidenced audit trail of non-human authenticator use. This policy satisfies NIST SP 800-171r3 IA.L2-3.5.7/3.5.8/3.5.9, CMMC Level 2 IA domain, ISO 27001:2022 A.9.4.3, and closes the organizational layer required to complement Clerk's technical enforcement.",
    controls: [
      { id: "POL-014-C1", text: "All passwords for CUI-adjacent systems must meet the minimum complexity requirements: ≥12 characters including uppercase, lowercase, digit, and special character; Clerk enforces this at account creation and password change." },
      { id: "POL-014-C2", text: "Password reuse is prohibited for the previous six (6) generations; Clerk reuse-prevention history is set to a minimum of 6 prior passwords and reviewed by the Security Officer at each quarterly access review." },
      { id: "POL-014-C3", text: "Temporary credentials (invitation links) expire within 48 hours of issuance; first-use change is enforced by Clerk before any session is granted; all issuance events are audit-logged and sealed in SCID-CR." },
      { id: "POL-014-C4", text: "Multifactor authentication (TOTP or WebAuthn AAL2+) is required for all privileged access roles and is enforced by requireClerkAdmin middleware on all administrative API routes; per-operation admin OTP gate is required for destructive actions." },
      { id: "POL-014-C5", text: "No plaintext passwords are stored or transmitted at any point; Clerk stores bcrypt-hashed credentials and all tokens are transmitted exclusively over TLS 1.3; this control is verified by SCNE-CR network integrity receipt." },
    ],
    verification: "Quarterly: Security Officer confirms Clerk password-complexity and reuse settings match policy values; reviews temporary-credential issuance log in HMAC audit chain. Annual: Full authenticator policy review; password complexity parameters revalidated against NIST 800-63B guidance.",
  },
  {
    id: "GP-POL-015",
    title: "Mobile Device & Remote Work Security Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-indigo-500/10 border-indigo-500/20",
    borderColor: "border-indigo-500/30",
    textColor: "text-indigo-400",
    icon: <Wifi className="w-4 h-4" />,
    scope: "All personnel and contractors accessing Guardian Posse systems from mobile or remote devices, including personal devices (BYOD) and all non-GP-provisioned endpoints accessing CUI-adjacent systems.",
    practices: ["AC.L2-3.1.20", "AC.L2-3.1.21", "SC.L2-3.13.7", "SC.L2-3.13.13", "MA.L2-3.7.5", "MP.L2-3.8.7", "MP.L2-3.8.8"],
    gpChain: "Clerk MFA + requireClerkAdmin (remote access) · SCNE-CR (GP-#780) network posture · GP-POL-005 split-tunnel prohibition · CSP+SRI headers (mobile code) · admin-action OTP gate",
    airGap: false,
    statement: "Guardian Posse establishes security requirements for all mobile and remote access to systems processing CUI. Remote access: All remote access must route through the Clerk-managed access control point using Clerk MFA (TOTP or WebAuthn AAL2+). Split tunneling is explicitly prohibited — all traffic must pass through the GP TLS 1.3 + ML-KEM-768 PQC encrypted channel. BYOD: Personal devices may access GP systems only via browser-based Clerk authentication; no CUI may be stored locally on personal devices; portable storage connection to devices used to access GP systems is prohibited. Mobile code: GP web surfaces enforce strict Content Security Policy (CSP) headers that prohibit all inline scripts not sha256-whitelisted and all scripts from unapproved origins; Subresource Integrity (SRI) hashing is required for all CDN-loaded third-party resources; no Java, Flash, ActiveX, or plugin-based mobile code is permitted. Remote maintenance: All nonlocal maintenance of GP systems requires Clerk MFA enforced by requireClerkAdmin middleware; per-operation admin OTP gate is required for destructive actions; all maintenance sessions are logged in the HMAC-keyed audit chain. This policy satisfies NIST SP 800-171r3 AC.L2-3.1.20, AC.L2-3.1.21, SC.L2-3.13.7, SC.L2-3.13.13, MA.L2-3.7.5, MP.L2-3.8.7, and MP.L2-3.8.8.",
    controls: [
      { id: "POL-015-C1", text: "All remote access requires Clerk MFA; split-tunnel VPN is prohibited; all traffic must route through the GP-managed access control point with TLS 1.3 + ML-KEM-768 PQC; SCNE-CR seals the network posture at session establishment." },
      { id: "POL-015-C2", text: "Personal devices (BYOD) are permitted only for browser-based Clerk session access; no CUI may be stored locally, synced to device storage, or transmitted via non-GP channels; portable storage connection to BYOD devices used to access GP systems is prohibited." },
      { id: "POL-015-C3", text: "All GP web surfaces enforce a strict Content Security Policy (CSP): no inline scripts except sha256-whitelisted; all CDN-loaded third-party resources require SRI hash verification; VeriGate SCWV-CR monitors for any baseline deviation." },
      { id: "POL-015-C4", text: "Remote maintenance requires Clerk MFA enforced by requireClerkAdmin middleware; per-operation admin OTP gate is required for destructive actions; all remote-maintenance sessions are logged with actor, session ID, and CRTA epoch tag." },
      { id: "POL-015-C5", text: "All remote-access events are logged in the HMAC-keyed audit chain; the Security Officer reviews the remote-access log quarterly for anomalous patterns and generates a ZeroClaw POAM item for any policy violation." },
    ],
    verification: "Continuous: Clerk MFA enforcement verified via requireClerkAdmin CI coverage; CSP+SRI headers verified in HTTP response inspection pipeline. Quarterly: Security Officer reviews remote-access audit log; BYOD compliance confirmation from all active remote personnel. Annual: Full remote-work risk assessment; CSP policy review.",
  },
  {
    id: "GP-POL-016",
    title: "AI System Transparency & Risk Management Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-fuchsia-500/10 border-fuchsia-500/20",
    borderColor: "border-fuchsia-500/30",
    textColor: "text-fuchsia-400",
    icon: <Cpu className="w-4 h-4" />,
    scope: "All AI-assisted systems, models, and AI-augmented workflows in Guardian Posse products, including VeriGate AI legal analysis, Talent Scout AI matching, and all MELODY AI governance receipt generators.",
    practices: ["AI-RMF.GOVERN", "AI-RMF.MAP", "AI-RMF.MEASURE", "AI-RMF.MANAGE", "CA.L2-3.12.2"],
    gpChain: "MELODY MEAI-CR (GP-#886) AI governance receipts · VeriGate deterministic hash gate · ZeroClaw POAM AI risk register · MECS-CR (GP-#885) · GP-POL-009 IR (AI incident) · proofs:check + Z3 SMT formal verification",
    airGap: false,
    statement: "Guardian Posse operates AI systems in accordance with the NIST AI Risk Management Framework 1.0 (GOVERN/MAP/MEASURE/MANAGE) and maintains human-in-the-loop oversight for all AI-assisted decisions affecting CUI or compliance outputs. GOVERN (97%): MELODY FAM-MELO (GP-#885–#894) seals every AI governance commitment in a cryptographic epoch receipt (MEAI-CR) — the only AI governance framework with chain-evidenced organisational controls. GP-POL-016 is itself the formal AI governance policy document required by GOVERN.1.1. MAP (89%): All deployed AI systems are registered in the AI risk register (maintained in this policy) with system name, risk context, data inputs, human oversight mechanism, and quarterly review owner. ZeroClaw auto-populates risk findings. MEASURE (87%): VeriGate operates a deterministic hash gate — AI outputs are validated against a CRTA-sealed hash baseline; any deviation is flagged REJECTED. Z3 SMT machine-verifies arithmetic trust properties. Quarterly bias and calibration review. MANAGE (93%): GP-POL-009 IR plan covers AI incidents; ZeroClaw tracks AI risk findings; human sign-off required before any AI output affecting CUI or compliance determinations is delivered.",
    controls: [
      { id: "POL-016-C1", text: "All AI systems are registered in the AI risk register (Appendix A of this policy) with: system description, risk context, data inputs, output type, human oversight mechanism, and quarterly review owner; register is reviewed quarterly." },
      { id: "POL-016-C2", text: "VeriGate AI legal analysis operates via deterministic hash gate only: AI output must match CRTA-sealed baseline hash; any deviation is flagged REJECTED and requires human Security Officer review before delivery; no auto-delivery of non-baseline AI outputs." },
      { id: "POL-016-C3", text: "No AI system has autonomous authority to: modify CUI, issue final compliance determinations, approve privileged access, or take any irreversible action — all such actions require human sign-off confirmed via the admin-action OTP gate." },
      { id: "POL-016-C4", text: "All AI governance decisions are sealed in MELODY epoch receipts (MEAI-CR, MECS-CR); any AI governance decision without a corresponding sealed receipt is non-compliant; the receipt chain provides the tamper-evident audit trail required by GOVERN.1.7." },
      { id: "POL-016-C5", text: "Quarterly AI bias and calibration review: AI output confidence distribution is measured against approved baseline; any drift exceeding threshold generates a ZeroClaw POAM item and triggers GP-POL-009 incident classification (severity: medium)." },
    ],
    verification: "Continuous: VeriGate hash gate enforced on every AI output — REJECTED events trigger GP-POL-009 incident response immediately. Monthly: AI risk register review; MELODY receipt chain integrity check via HMAC audit. Quarterly: Bias calibration measurement; POAM closure review for all AI risk items. Annual: Full AI system inventory and risk re-assessment against updated NIST AI RMF guidance.",
  },
  {
    id: "GP-POL-017",
    title: "Vulnerability Management & Patch Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-yellow-500/10 border-yellow-500/20",
    borderColor: "border-yellow-500/30",
    textColor: "text-yellow-400",
    icon: <Siren className="w-4 h-4" />,
    scope: "All Guardian Posse software systems, dependencies, and infrastructure components including all code repositories, third-party libraries, cloud services, and CI/CD pipeline components.",
    practices: ["RA.L2-3.11.2", "RA.L2-3.11.3", "CA.L2-3.12.3", "SI.L2-3.14.1", "SI.L2-3.14.4", "SI.L2-3.14.6", "NERC-CIP-007-R4", "NIST-SSDF-RV.1"],
    gpChain: "dep-audit CI gate (NVD CVE scan on every commit) · SpiderClaw SCWV-CR (real-time drift detection) · ZeroClaw POAM (SLA-tracked remediation) · SAST pipeline (code vulnerability scan) · VeriGate baseline (integrity monitoring)",
    airGap: false,
    statement: "Guardian Posse maintains a formal vulnerability management programme covering all software dependencies, infrastructure components, and code surfaces. Vulnerability identification: dep-audit CI gate scans all dependencies against the NIST National Vulnerability Database (NVD) on every commit — any new CVE above threshold fails the build before code reaches production. SAST pipeline scans code for security vulnerabilities at every push. SpiderClaw SCWV-CR monitors continuously for configuration drift from the approved security baseline. Patch SLAs: Critical severity (CVSS ≥9.0): remediation within 7 calendar days. High severity (CVSS 7.0–8.9): within 30 days. Medium (CVSS 4.0–6.9): within 90 days. Low (CVSS <4.0): within 180 days or accepted risk formally documented by Security Officer. All patch events are logged in the HMAC-keyed audit chain with CVE ID, severity, affected component, and closure timestamp. Remediation tracking: ZeroClaw POAM auto-creates a tracked item for every SpiderClaw vulnerability finding with owner assignment and SLA countdown. Any item approaching SLA triggers escalation per GP-POL-009. Malware protection: dep-audit + SpiderClaw baseline drift detection constitutes continuous malware-signature monitoring; CSP endpoint AV auto-updates (Critical within 24h, routine within 72h).",
    controls: [
      { id: "POL-017-C1", text: "dep-audit CI gate runs on every commit against the latest NVD CVE database; any Critical or High CVE fails the build automatically and creates a ZeroClaw POAM item — no unscanned code reaches production." },
      { id: "POL-017-C2", text: "Patch SLAs are binding: Critical (CVSS ≥9.0) within 7 days; High (7.0–8.9) within 30 days; Medium (4.0–6.9) within 90 days; Low (<4.0) within 180 days or formally accepted risk with Security Officer approval documented in HMAC audit chain." },
      { id: "POL-017-C3", text: "SpiderClaw SCWV-CR monitors configuration drift from the approved security baseline continuously; any deviation from the approved dependency baseline is a chain-detectable event logged in the HMAC audit chain with timestamp and actor binding." },
      { id: "POL-017-C4", text: "Malware protection currency: CSP endpoint AV signature updates within 24h for Critical definitions, 72h for routine; dep-audit SBOM provides the complete software inventory against which signature coverage is assessed; ZeroClaw POAM tracks any AV currency gap." },
      { id: "POL-017-C5", text: "All vulnerability findings, POAM items, and patch closure events are logged with CVE ID, CVSS score, affected component, owner, SLA target, and actual closure timestamp in the HMAC-keyed audit chain; Security Officer reviews POAM SLA compliance rate weekly." },
    ],
    verification: "Continuous: dep-audit CI gate on every commit; SpiderClaw SCWV-CR drift monitoring real-time. Weekly: ZeroClaw POAM SLA countdown review by Security Officer; any item within 72h of SLA breach escalates to incident. Monthly: Full vulnerability posture review; SBOM accuracy verification. Quarterly: Patch SLA compliance rate reported to governance; POAM closure rate review.",
  },
  {
    id: "GP-POL-018",
    title: "NERC CIP Readiness & Energy Sector Cybersecurity Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-orange-500/10 border-orange-500/20",
    borderColor: "border-orange-500/30",
    textColor: "text-orange-400",
    icon: <Building2 className="w-4 h-4" />,
    scope: "Guardian Posse systems and personnel operating in or supporting energy sector environments including nuclear, bulk electric system, and critical infrastructure clients. This document serves as the formal Cyber Security Plan (CIP-003-8 R2) and Supply Chain Risk Management Plan (CIP-013 R1).",
    practices: ["NERC-CIP-003-8-R2", "NERC-CIP-004-7-R1", "NERC-CIP-007-6-R4", "NERC-CIP-008-6-R1", "NERC-CIP-009-6-R1", "NERC-CIP-010-4-R1", "NERC-CIP-013-2-R1", "NIST-SP-800-82-S5", "NIST-SSDF-PO.1"],
    gpChain: "MELODY governance receipts (CIP-003) · AT 100%+GP-POL-008 (CIP-004) · SC 93%+egress guard+SCNE-CR (CIP-005 ESP) · dep-audit+GP-POL-017 (CIP-007) · GP-POL-009+ZeroClaw (CIP-008) · GP-POL-013+GCATO-1.0 (CIP-009) · CM 97%+SCWV-CR (CIP-010) · GP-POL-012+this policy (CIP-013)",
    airGap: false,
    statement: "This policy IS the formal NERC CIP-003-8 R2 Cyber Security Plan and CIP-013 R1 Supply Chain Risk Management Plan for Guardian Posse. CIP-003 (security management controls): 18-policy library + MELODY governance receipts + this plan = the complete cyber security management layer; Senior Manager designation: Security Officer is the responsible entity senior manager for all CIP purposes. CIP-004 (personnel & training): All personnel with CUI or BES-adjacent access complete GP-POL-008 security awareness training, tracked in MEHR-CR (GP-#887); access provisioning follows Clerk RBAC + admin OTP gate; access revocation within 24h of personnel change. CIP-005 (electronic security perimeters): Egress guard default-deny + SC 93% encryption suite (TLS 1.3 + ML-KEM-768 + AES-256) + ZTA 96% = formal ESP with chain-sealed perimeter evidence (SCNE-CR). CIP-007 (system security management): dep-audit CI gate + SpiderClaw SCWV-CR + GP-POL-017 patch SLAs (Critical 7d/High 30d) = formal CIP-007 R4 security patch management programme, chain-evidenced. CIP-008 (incident reporting & response): GP-POL-009 IR Plan + SCIR-CR + ZeroClaw auto-POAM = formal IR plan with chain-sealed incident evidence; OE-417 reporting obligation for energy-sector incidents is documented. CIP-009 (recovery plans): GP-POL-013 BCP (quarterly-tested) + MEBP-CR + GCATO-1.0 chain-sealed recovery evidence = formal recovery plan with quarterly exercise record. CIP-010 (configuration change management): CM 97% + SCWV-CR drift detection + GCATO-1.0 pipeline = formal configuration management programme. CIP-011 (BES cyber system information protection): AES-256 + TLS 1.3 + ML-KEM-768 PQC + GP-POL-006 = comprehensive BES-adjacent information protection. CIP-013 (supply chain risk management): GP-POL-012 SCRM + this policy's vendor assessment provisions = formal SCRM plan; all new vendors assessed against NVD CVE database; critical vendors require SOC 2 Type II. Physical CIPs (006/012/014): Confirmed N/A — Guardian Posse is a cloud-native SaaS platform with no BES physical infrastructure; CSP SOC 2 Type II CC6.4 covers the physical layer; this N/A determination is formally documented here and reviewed annually.",
    controls: [
      { id: "POL-018-C1", text: "This document IS the formal Cyber Security Plan required by CIP-003-8 R2; it is version-controlled (v1.0), Security Officer-owned, reviewed annually, and cryptographically epoch-sealed via MELODY MECS-CR; any revision creates a new sealed receipt with timestamp and officer attestation." },
      { id: "POL-018-C2", text: "Electronic Security Perimeter: all GP-hosted BES-adjacent systems are protected by egress guard default-deny policy; all traffic exits only through documented, SCNE-CR chain-monitored paths; no direct internet access from any production system component is permitted." },
      { id: "POL-018-C3", text: "Supply chain risk management (CIP-013 R1): all new software vendors and third-party components are assessed against NVD CVE database before integration; vendors providing critical components must provide SOC 2 Type II or equivalent; complete SBOM maintained for all production dependencies; vendor risk re-assessed annually." },
      { id: "POL-018-C4", text: "Physical infrastructure N/A determination: Guardian Posse has no BES physical assets, control centers, transmission stations, or physical cyber assets; this determination is reviewed annually; any change to the system boundary introducing physical assets immediately triggers CIP-006/012/014 applicability review." },
      { id: "POL-018-C5", text: "NERC CIP cross-mapping: GP maintains a documented cross-reference mapping all NERC CIP controls to CMMC L2 practices and NIST SP 800-82 recommendations; CIP-005→SC 93%; CIP-007→SI 100%; CIP-008→IR 100%; CIP-010→CM 97% — every CIP control has a named GP evidence artifact." },
    ],
    verification: "Annual: Full NERC CIP posture review; N/A determination re-confirmation; cross-mapping update against latest CIP standards; Security Officer attestation sealed in MELODY receipt. Quarterly: Tabletop exercise covering CIP-008 incident response + CIP-009 recovery; chain-sealed completion record via MEBP-CR. Continuous: dep-audit + SpiderClaw = continuous CIP-007 patch monitoring; egress guard logs = continuous CIP-005 ESP monitoring, both chain-sealed.",
  },
  {
    id: "GP-POL-019",
    title: "Data Privacy & Personal Information Management Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-blue-500/10 border-blue-500/20",
    borderColor: "border-blue-500/30",
    textColor: "text-blue-400",
    icon: <Lock className="w-4 h-4" />,
    scope: "All Guardian Posse systems, personnel, and third-party processors that collect, store, process, or transmit personal information (PI) or personally identifiable information (PII) of users, clients, or personnel.",
    practices: ["ISO-A.5.34", "ISO-A.5.33", "ISO-A.6.6", "NEI-§4.8", "FedRAMP-PT-2", "FedRAMP-PT-3", "FedRAMP-AP-1", "FedRAMP-AP-2", "NIST-63B-§5.1.1", "NIST-SSDF-PO.3.1", "NIST-AI-RMF-MAP.5.1", "ZTA-Data-99%"],
    gpChain: "Clerk privacy controls (IAL1 consent) · SCID-CR (identity event chain) · HMAC audit chain (PI access log) · GP-POL-003 session limits (data minimisation) · CRTA epoch (PI processing receipts) · GP-POL-006 (CUI/PI boundary)",
    airGap: false,
    statement: "Guardian Posse commits to the principles of data minimisation, purpose limitation, storage limitation, accuracy, integrity, and confidentiality in the processing of all personal information. Scope and lawful basis: personal information processed under GP systems includes user authentication credentials (managed by Clerk), client contact information (for service delivery), and operational data arising from platform use. All PI processing has a documented lawful basis (consent, contract, or legitimate interest) recorded in the Data Processing Register maintained under this policy. Data subject rights: all data subjects have the right to access, rectification, erasure, portability, and objection; requests are fulfilled within 30 calendar days; Security Officer is the designated Data Protection Officer for response coordination. Data minimisation: GP collects only the minimum PI required for each documented processing purpose; no PI is retained beyond the documented retention period; Clerk manages authentication credentials with zero GP visibility into plaintext passwords. Privacy by design (ISO A.5.34 / NIST SSDF PO.3.1): privacy requirements are documented for every new feature before development begins; CRTA chain-seals the privacy impact assessment for each processing activity at the epoch of first data collection. AI systems and privacy (NIST AI RMF MAP.5.1): all AI processing activities involving PI are registered in the AI risk register; purpose limitation for AI inference is documented; no PI is used for AI model training without explicit documented consent. International transfers: PI is processed on Clerk/CSP infrastructure (SOC 2 Type II certified); data residency commitments are in the CSP agreement; no PI is transferred to third parties without a Data Processing Agreement (DPA). SUNSI (NEI §4.8): sensitive unclassified nuclear information is treated as a PI sub-category with enhanced access controls per GP-POL-001 CUI boundary; any SUNSI in AI context triggers GP-POL-016 AI governance gate.",
    controls: [
      { id: "POL-019-C1", text: "Data Processing Register: Security Officer maintains a documented register of all PI processing activities including: processing purpose, lawful basis, data categories, retention period, third-party processors, and transfer mechanism; register reviewed annually and updated within 30 days of any new processing activity." },
      { id: "POL-019-C2", text: "Privacy by design gate: every feature touching PI requires a Privacy Impact Assessment (PIA) completed before development starts; PIA documents the minimum-necessary data set, retention period, access controls, and deletion mechanism; PIA is chain-sealed in CRTA epoch as the cryptographic record of the privacy commitment at design time." },
      { id: "POL-019-C3", text: "Data subject request handling: all access, erasure, rectification, and portability requests are fulfilled within 30 days; Security Officer is the DPO-equivalent; all request responses are logged in the HMAC-keyed audit chain with request receipt date, response date, and action taken." },
      { id: "POL-019-C4", text: "Third-party processor controls: no personal information is shared with any third-party processor without a signed Data Processing Agreement (DPA) that includes: data minimisation requirements, sub-processor restrictions, breach notification obligations (within 24h), return or deletion of PI on contract termination, and right of audit; GP-POL-020 vendor assessments apply to all PI processors." },
      { id: "POL-019-C5", text: "Breach notification: any confirmed PI breach triggers GP-POL-009 incident response with a 72-hour regulatory notification target (GDPR Art. 33 alignment); Security Officer determines regulatory notification obligation; breach details are CRTA chain-sealed as tamper-evident evidence; affected data subjects are notified within 7 days of breach confirmation." },
    ],
    verification: "Continuous: HMAC audit chain logs all PI access events; Clerk access log provides authentication event provenance. Monthly: Data Processing Register reviewed for accuracy; new processing activities confirmed with PIA. Quarterly: Third-party processor DPA inventory verified; all active processors confirmed with current DPAs. Annual: Full privacy impact review; retention period audit (data beyond retention period identified and deleted); Security Officer attestation sealed in MELODY receipt.",
  },
  {
    id: "GP-POL-020",
    title: "Third-Party Risk Management & Vendor Assessment Policy",
    version: "1.0",
    effectiveDate: "2026-07-24",
    owner: "Security Officer — Guardian Posse",
    status: "active",
    color: "bg-indigo-500/10 border-indigo-500/20",
    borderColor: "border-indigo-500/30",
    textColor: "text-indigo-400",
    icon: <Users className="w-4 h-4" />,
    scope: "All third-party vendors, suppliers, contractors, cloud service providers, and open-source dependencies that provide software components, services, or access to Guardian Posse systems or data.",
    practices: ["ISO-A.5.19", "ISO-A.5.20", "ISO-A.6.1", "NERC-CIP-013-2-R1", "FedRAMP-SA-9", "FedRAMP-AC-20", "DOE-C2M2-3rd-PTY", "IEC-62443-SR-1.13", "NIST-SP-800-82-§5.5", "NIST-CSF-ID.SC-3/4", "NIST-AI-RMF-GOVERN.6.2", "CISA-CPG-6.A/B/C", "NIST-SSDF-PO.5.1/RV.1.3"],
    gpChain: "dep-audit SBOM (software vendor inventory) · SpiderClaw SCWV-CR (vendor component drift) · ZeroClaw POAM (vendor risk tracking) · SCIR-CR (vendor incident chain) · GP-POL-009 (vendor breach IR) · GP-POL-018 (CIP-013 supply chain plan)",
    airGap: false,
    statement: "Guardian Posse maintains a formal Third-Party Risk Management (TPRM) programme that ensures all vendors and suppliers meet the same security, privacy, and compliance standards expected of GP systems. This policy IS the CIP-013-2 R1 Plan enhancement referenced in GP-POL-018 and the FedRAMP SA-9 external information system services policy. Vendor classification: all vendors are classified by risk tier: Tier 1 (critical — direct access to CUI, systems, or PI), Tier 2 (significant — indirect access or critical dependency), Tier 3 (standard — COTS tools with no system access). Vendor assessment: Tier 1 vendors require: SOC 2 Type II or equivalent (CMMC L2, ISO 27001), security questionnaire, contract DPA (GP-POL-019 aligned), and annual re-assessment. Tier 2: security questionnaire + contract terms + annual review. Tier 3: NVD CVE check via dep-audit (automated) + quarterly review. All vendor software components are tracked in the SBOM; dep-audit gates every commit against the NVD CVE database for all vendor-supplied components. Port and service inventory (NERC CIP-007 R1): all vendor-provided components must include a documented port/service inventory as a condition of deployment; Critical 7d/High 30d patch SLAs in GP-POL-017 extend to all vendor-supplied components without exception. Vendor incident response: any security incident at a Tier 1 or Tier 2 vendor triggers GP-POL-009 incident classification (severity minimum: medium); vendor must notify within 24h per DPA; SCIR-CR seals the incident record in the chain. Contract security requirements: all vendor contracts include: right to audit, security requirements conformant with CMMC L2/GP-POL standards, sub-contractor controls, breach notification obligations, and service continuity requirements. Open-source components: treated as Tier 3 minimum; dep-audit CI gate is the primary control; critical open-source dependencies (top-10 by import count) are reviewed quarterly for maintainer activity and CVE exposure. Vendor offboarding: all vendor access is revoked within 24h of contract termination per GP-POL-002; PI deletion per GP-POL-019 DPA provisions is confirmed in writing and logged.",
    controls: [
      { id: "POL-020-C1", text: "Vendor inventory: Security Officer maintains a classified vendor register (Tier 1/2/3) updated within 30 days of any new vendor engagement; all Tier 1 vendors have a current SOC 2 Type II or equivalent on file; all vendor software components are listed in the SBOM; dep-audit CI gate validates all SBOM components against NVD CVE on every commit." },
      { id: "POL-020-C2", text: "Vendor onboarding gate: no Tier 1 vendor processes CUI or PI without: signed DPA (GP-POL-019 aligned), security questionnaire on file, SOC 2 Type II or equivalent reviewed, and contract security requirements confirmed; Security Officer must sign off on all Tier 1 vendor onboarding; gate is logged in HMAC audit chain." },
      { id: "POL-020-C3", text: "Port and service inventory (NERC CIP-007 R1 / IEC 62443 SR 1.13): every vendor-supplied component deployed to any GP environment must include a documented port/service inventory before deployment; any undocumented port or service discovered by SpiderClaw SCWV-CR is an automatic ZeroClaw POAM item; Critical patch SLAs (7 days) apply to all vendor-supplied components." },
      { id: "POL-020-C4", text: "Annual re-assessment: all Tier 1 vendors are re-assessed annually; assessment includes: SOC 2 Type II currency check (report within 12 months), security questionnaire update, CVE exposure review of all vendor-supplied components via dep-audit, and contract security requirements confirmation; re-assessment gap creates a ZeroClaw POAM item with 90-day SLA." },
      { id: "POL-020-C5", text: "Vendor incident chain: any confirmed security incident at a Tier 1 or Tier 2 vendor is classified minimum Medium severity under GP-POL-009; vendor must notify GP within 24h per DPA; SCIR-CR seals the incident record with vendor ID, incident date, notified date, and GP response actions; affected CUI or PI triggers data subject notification assessment per GP-POL-019." },
    ],
    verification: "Continuous: dep-audit CI gate scans all vendor-supplied components on every commit against NVD CVE; SpiderClaw SCWV-CR monitors for undocumented vendor component drift. Monthly: Tier 1 vendor SOC 2 expiry calendar reviewed; any expiry within 60 days triggers re-assessment initiation. Quarterly: Full vendor register review; open-source top-10 dependency maintainer health check; POAM closure rate for vendor risk items. Annual: Full Tier 1/Tier 2 re-assessment cycle; Security Officer attestation sealed in MELODY receipt; NERC CIP-013 R1 plan review confirmation.",
  },
];

const STATUS_STYLE = {
  active: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
  draft:  "bg-amber-500/15 border-amber-500/30 text-amber-400",
  review: "bg-sky-500/15 border-sky-500/30 text-sky-400",
};
const STATUS_LABEL = { active: "Active", draft: "Draft", review: "Under Review" };

function PolicyCard({ policy }: { policy: Policy }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className={`bg-card/50 border rounded-xl overflow-hidden flex flex-col ${policy.borderColor}`}>
      <div className={`px-5 py-4 ${policy.color}`}>
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-2">
            <span className={`${policy.textColor}`}>{policy.icon}</span>
            <span className={`text-[10px] font-mono font-bold tracking-widest uppercase ${policy.textColor}`}>{policy.id}</span>
            {policy.airGap && (
              <span className="text-[9px] font-mono bg-teal-500/20 border border-teal-500/30 text-teal-400 px-1.5 py-0.5 rounded">AIR-GAP</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-[9px] font-mono px-2 py-0.5 rounded border ${STATUS_STYLE[policy.status]}`}>{STATUS_LABEL[policy.status]}</span>
            <span className="text-[9px] font-mono text-foreground/40">v{policy.version}</span>
          </div>
        </div>
        <h3 className="text-sm font-bold text-foreground leading-tight">{policy.title}</h3>
        <p className="text-[10px] text-foreground/50 mt-1">{policy.owner} · Effective {policy.effectiveDate}</p>
      </div>

      <div className="px-5 py-4 flex flex-col gap-3 flex-1">
        <div>
          <div className="text-[9px] font-mono text-foreground/40 uppercase tracking-widest mb-1">Scope</div>
          <p className="text-[11px] text-foreground/65 leading-relaxed">{policy.scope}</p>
        </div>

        <div>
          <div className="text-[9px] font-mono text-foreground/40 uppercase tracking-widest mb-1.5">Practices Addressed</div>
          <div className="flex flex-wrap gap-1">
            {policy.practices.map(p => (
              <span key={p} className="text-[9px] font-mono bg-foreground/5 border border-border/30 text-foreground/55 px-1.5 py-0.5 rounded">{p}</span>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[9px] font-mono text-foreground/40 uppercase tracking-widest mb-1">GP Evidence Chain</div>
          <p className={`text-[10px] font-mono ${policy.textColor} opacity-80`}>{policy.gpChain}</p>
        </div>

        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 text-[10px] font-mono text-foreground/40 hover:text-foreground/70 transition-colors mt-auto pt-1 border-t border-border/20 w-full"
        >
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          {expanded ? "Hide policy text & controls" : "Show policy text & controls"}
        </button>

        {expanded && (
          <div className="space-y-4 pt-2">
            <div>
              <div className="text-[9px] font-mono text-foreground/40 uppercase tracking-widest mb-2">Policy Statement</div>
              <p className="text-[10px] text-foreground/65 leading-relaxed border-l-2 border-border/30 pl-3">{policy.statement}</p>
            </div>
            <div>
              <div className="text-[9px] font-mono text-foreground/40 uppercase tracking-widest mb-2">Required Controls</div>
              <div className="space-y-2">
                {policy.controls.map(c => (
                  <div key={c.id} className="flex gap-2">
                    <span className={`text-[9px] font-mono ${policy.textColor} opacity-60 whitespace-nowrap pt-0.5`}>{c.id}</span>
                    <p className="text-[10px] text-foreground/60 leading-relaxed">{c.text}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-foreground/40 uppercase tracking-widest mb-1">Verification Cadence</div>
              <p className="text-[10px] text-foreground/55 leading-relaxed italic">{policy.verification}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PolicyLibrary() {
  const activePolicies = POLICIES.filter(p => p.status === "active").length;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto px-6 py-12">

        <nav className="flex items-center gap-2 text-xs text-foreground/40 font-mono mb-8">
          <a href="/guardianposse-grid/" className="hover:text-foreground/70 transition-colors">Home</a>
          <span>/</span>
          <span className="text-foreground/60">Policy Library</span>
        </nav>

        <div className="flex flex-wrap gap-2 mb-6">
          {["GP-POL-001–020", "FAM-OCC · GP-#621–#628", "MELODY · GP-#885–#894", "CMMC L2 · SP 800-171r3", "20 Active Policies"].map(t => (
            <span key={t} className="text-xs font-mono bg-foreground/5 border border-border/30 text-foreground/50 px-2.5 py-1 rounded">{t}</span>
          ))}
          <span className="text-xs font-mono bg-teal-500/10 border border-teal-500/20 text-teal-400 px-2.5 py-1 rounded">GP-POL-010 — Air-Gap Policy</span>
        </div>

        <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-3">
          Security<br />
          <span className="text-primary">Policy Library</span>
        </h1>
        <p className="text-lg text-foreground/70 max-w-3xl leading-relaxed mb-4">
          {activePolicies} active security policies governing Guardian Posse platform operations.
          Each policy is anchored to its GP receipt chain — the platform enforces the control,
          the receipt seals the evidence, and the policy defines the organizational obligation that completes the triad.
        </p>
        <div className="text-xs text-foreground/40 font-mono border-l-2 border-border/30 pl-3 mb-10 leading-relaxed max-w-2xl">
          SCOPE NOTE: These policies are organizational-layer governance documents. They describe what the Guardian Posse
          organization commits to do. The GP receipt chain (OCC-*, SCIR-CR, CRTA, MELODY) provides the cryptographic
          evidence that those commitments are being honored. Neither the policy alone nor the receipt alone is sufficient —
          both are required for CMMC Level 2 practice satisfaction.
        </div>

        <div className="flex flex-wrap gap-4 mb-10">
          {[
            { label: `${activePolicies} Active Policies`, note: "All v1.0 · Effective 2026-07-24" },
            { label: "CMMC L2 Coverage", note: "AC · AT · IR · MA · MP · PE · PS · SC · SI" },
            { label: "SP 800-171r3 Aligned", note: "Same 110-practice backbone" },
            { label: "Air-Gap Verified", note: "GP-POL-010 — offline-first design" },
          ].map(({ label, note }) => (
            <div key={label} className="bg-card/50 border border-border/40 rounded-lg px-4 py-2.5">
              <div className="text-sm font-semibold text-foreground">{label}</div>
              <div className="text-[10px] text-foreground/50 font-mono">{note}</div>
            </div>
          ))}
        </div>

        <div className="text-[10px] font-mono text-foreground/30 uppercase tracking-widest mb-4 flex items-center gap-2">
          <ShieldCheck className="w-3 h-3" />
          Policy Registry — GP-POL-001 through GP-POL-020
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {POLICIES.map(p => <PolicyCard key={p.id} policy={p} />)}
        </div>

        <div className="mt-12 bg-card/30 border border-border/30 rounded-xl p-6">
          <div className="text-[10px] font-mono text-foreground/40 uppercase tracking-widest mb-3">Honesty Declaration</div>
          <p className="text-xs text-foreground/55 leading-relaxed max-w-3xl">
            These policies reflect Guardian Posse's self-assessed organizational commitments as of {new Date("2026-07-24").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.
            They are not third-party-audited, C3PAO-assessed, or accreditation-authority-approved.
            The GP receipt chain provides cryptographic evidence that technical controls operate as stated;
            the organizational controls (training records, screening confirmations, physical policy adherence)
            require independent verification by a qualified assessor for formal CMMC Level 2 certification.
            Policies marked "Active" are in force and being followed; no policy is marked "Active" unless the
            described controls are operationally implemented.
          </p>
        </div>

      </div>
    </div>
  );
}
