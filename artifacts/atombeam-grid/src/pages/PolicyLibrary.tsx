import { ShieldCheck, FileText, Lock, Server, Users, HardDrive, Building2, UserCheck, Siren, Wifi, ChevronDown, ChevronUp } from "lucide-react";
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
          {["GP-POL-001–010", "FAM-OCC · GP-#621–#628", "MELODY · GP-#885–#894", "CMMC L2 · SP 800-171r3", "10 Active Policies"].map(t => (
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
          Policy Registry — GP-POL-001 through GP-POL-010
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
