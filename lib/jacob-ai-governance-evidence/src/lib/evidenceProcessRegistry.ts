/**
 * Evidence Process Registry — "Say / Do" Map
 *
 * Every compliance process has two sides:
 *   SAY  — what we wrote down (policy, procedure, SSP section)
 *   DO   — what the code/automation actually does (endpoint, script, system)
 *
 * The evidence artifact is the PROOF that what we wrote matches what we do.
 * This is the foundation of any credible compliance program and the most
 * common audit failure: organizations say one thing and do another, or do
 * something they never wrote down.
 *
 * Guardian Posse closes this gap with cryptographic receipts — every "do"
 * produces a signed artifact that an auditor can independently verify.
 */

export type ProcessStatus = "Active" | "Needs-Review" | "Gap" | "Partial";
export type ProcessFrequency =
  | "Continuous"
  | "Per-Event"
  | "Daily"
  | "Weekly"
  | "Monthly"
  | "Quarterly"
  | "Annually"
  | "On-Change";

export interface ProcessRecord {
  id:         string;        // PRC-001, PRC-002, …
  domain:     string;        // CMMC domain code (AC, AU, CM, …)
  name:        string;
  controls:   string[];      // Control IDs this process satisfies
  /** What we documented (policy / procedure / SSP reference) */
  says:       string;
  /** What the code / automation actually does */
  does:       string;
  /** Artifact that proves says === does */
  evidence:   string;
  frequency:  ProcessFrequency;
  owner:      string;        // Role responsible
  automated:  boolean;       // Is the "do" automated?
  status:     ProcessStatus;
  gap?:       string;        // If status !== Active, what's missing?
}

export const PROCESS_REGISTRY: ProcessRecord[] = [

  // ── AC — Access Control ──────────────────────────────────────────────────
  {
    id: "PRC-001", domain: "AC", name: "User Account Lifecycle Management",
    controls: ["AC.L1-3.1.1", "AC.L1-3.1.2", "AC.L2-3.1.5"],
    says: "Access Control Policy §3.1 — accounts created, modified, and terminated per a defined lifecycle. Admin role list maintained by CISO.",
    does: "Clerk tenant manages user identities; ADMIN_EMAILS list in environment controls admin elevation; requireAuth middleware enforces on every protected route.",
    evidence: "GET /api/enclave/posture → auth_controls section; Clerk user list export; audit log showing actor on every request; ACL-CR (Access Control Layer receipt) attests that the access control ruleset was applied correctly for each protected operation.",
    frequency: "Continuous", owner: "CISO", automated: true, status: "Partial",
    gap: "Account termination checklist procedure not yet finalized as a written document. Clerk offboarding must be formally linked to the HR process.",
  },
  {
    id: "PRC-002", domain: "AC", name: "Privileged Account Control & Action OTP",
    controls: ["AC.L2-3.1.5", "AC.L2-3.1.6", "IA.L2-3.5.3"],
    says: "Privileged Access Policy §3 — admin actions require second-factor OTP in addition to authenticated session. Destructive operations require per-action authorization token.",
    does: "requireActionToken(action) middleware issues a time-limited, scope-bound action JWT; OTP sent via email to admin; constant-time comparison on all admin key comparisons.",
    evidence: "POST /api/admin/action-token — issues scoped OTP; audit log entry for every admin action with the action-token ID; IAR-CR (Inference Authorization Receipt) documents every AI decision: who authorized it, under what scope, and at what time — extends the same per-action authorization model to AI inference events.",
    frequency: "Per-Event", owner: "CISO", automated: true, status: "Active",
  },
  {
    id: "PRC-003", domain: "AC", name: "Remote Access via Authenticated Session",
    controls: ["AC.L2-3.1.12", "AC.L2-3.1.14", "IA.L2-3.5.1"],
    says: "Remote Access Policy — all remote access uses Clerk-authenticated sessions over TLS. No direct database or shell access exposed to the internet.",
    does: "All API routes behind requireAuth; Clerk JWT verified on every request; database is not exposed externally; relay channel is mTLS.",
    evidence: "TLS certificate chain; requireAuth middleware source; Replit firewall logs showing no direct DB port exposure.",
    frequency: "Continuous", owner: "CISO", automated: true, status: "Active",
  },

  // ── AT — Awareness & Training ────────────────────────────────────────────
  {
    id: "PRC-004", domain: "AT", name: "Security Awareness Training Completion",
    controls: ["AT.L2-3.2.1", "AT.L2-3.2.2"],
    says: "Security Awareness Training Plan — all personnel complete annual training on phishing, social engineering, and CUI handling before system access is granted.",
    does: "Training completion tracked in internal records; SpiderClaw CMMC Coach module provides on-demand refresher content.",
    evidence: "Training completion log (manual); GET /api/spiderclaw/cmmc-coach/topics — verifies training content is current.",
    frequency: "Annually", owner: "CISO", automated: false, status: "Partial",
    gap: "Training completion not yet logged in a machine-readable format. Manual roster needs to be digitized and linked to account provisioning.",
  },

  // ── AU — Audit & Accountability ──────────────────────────────────────────
  {
    id: "PRC-005", domain: "AU", name: "Event Logging on All Protected Operations",
    controls: ["AU.L2-3.3.1", "AU.L2-3.3.2"],
    says: "Audit Policy §4 — all create, read, update, and delete operations on CUI, all authentication events, and all admin actions are logged with actor identity, timestamp, and affected resource.",
    does: "Every protected route writes to the audit log via auditLogsTable insert. CRTA HMAC seals each entry. Log rotation governed by auditKeyAuthority.ts.",
    evidence: "GET /api/admin/audit — returns paginated log with HMAC tag; GET /api/admin/audit/:id/verify — re-derives tag to prove no tampering.",
    frequency: "Continuous", owner: "Platform (automated)", automated: true, status: "Active",
  },
  {
    id: "PRC-006", domain: "AU", name: "Audit Log Review",
    controls: ["AU.L2-3.3.5", "AU.L2-3.3.6"],
    says: "Audit Review Procedure — audit logs reviewed weekly for anomalies; any suspicious pattern triggers an incident report within 24 hours.",
    does: "Admin dashboard surfaces audit log; OTComply posture drift check flags anomalies; KEV ingest creates auto-tickets for CVEs with matching log events.",
    evidence: "Weekly review checklist (manual + timestamped); OTComply drift receipt (OTDD-CR); incident log for any flagged events.",
    frequency: "Weekly", owner: "CISO", automated: false, status: "Partial",
    gap: "Automated anomaly-detection rule set not yet defined. Current review is manual. Automated SIEM-style alerting is on the roadmap (FAM-KEV scorecard).",
  },
  {
    id: "PRC-007", domain: "AU", name: "Audit Log Integrity Protection",
    controls: ["AU.L2-3.3.8", "AU.L2-3.3.9"],
    says: "Audit Integrity Policy — audit records are protected from unauthorized modification by cryptographic binding; the key used to sign records is rotated quarterly and never held by the audit-log read path.",
    does: "HMAC-SHA256 on every log entry via audit-integrity.ts; key ring held server-side only; verify endpoint re-derives tag on demand; tail truncation protected by external anchor.",
    evidence: "GET /api/admin/audit/:id/verify — proves tamper-evident seal; GET /api/enclave/posture → audit-chain section; CRTA-CR receipt seals every AI inference with model ID, inputs hash, and authorization chain — auditor-verifiable without re-running the model.",
    frequency: "Continuous", owner: "Platform (automated)", automated: true, status: "Active",
  },

  // ── CM — Configuration Management ────────────────────────────────────────
  {
    id: "PRC-008", domain: "CM", name: "Configuration Baseline Establishment",
    controls: ["CM.L2-3.4.1", "CM.L2-3.4.2"],
    says: "Configuration Management Plan §5 — all system components have a recorded baseline (software version, configuration hash) established at initial deployment and updated on any approved change.",
    does: "CM Vault (CMII-aligned) tracks configuration items with revision history and baseline snapshots; SBOM generated from pnpm lockfile; Enclave posture monitor checks SBOM age ≤30d.",
    evidence: "GET /api/projects/:id/cm-baselines — returns baseline snapshot; GET /api/enclave/posture → sbom-freshness check.",
    frequency: "On-Change", owner: "Engineering Lead", automated: true, status: "Active",
  },
  {
    id: "PRC-009", domain: "CM", name: "Configuration Change Control",
    controls: ["CM.L2-3.4.3", "CM.L2-3.4.4"],
    says: "Change Control Procedure — all changes to system components require a Change Request (CR) with security impact analysis before implementation; changes are approved by the CISO.",
    does: "CM Vault change-request workflow: CR draft → security impact field → CISO approval → revision commit with signed-off-by; VeriGate gate applied to all AI-generated change proposals.",
    evidence: "GET /api/projects/:id/cm-change-requests — shows CR with approval chain; VeriGate receipt on AI-assisted change proposals.",
    frequency: "Per-Event", owner: "CISO + Engineering Lead", automated: true, status: "Active",
  },
  {
    id: "PRC-010", domain: "CM", name: "Security Impact Analysis Before Change",
    controls: ["CM.L2-3.4.3"],
    says: "Security Impact Analysis Procedure — every CR includes a mandatory security impact field; changes that expand attack surface require VeriGate gate and CISO sign-off.",
    does: "CM Vault CR form includes security-impact text field; requireActionToken on CR approval route; VeriGate verification on AI-generated security analysis.",
    evidence: "CR record with security-impact field populated; requireActionToken log for CISO approval; VeriGate receipt on AI-assisted analysis.",
    frequency: "Per-Event", owner: "CISO", automated: false, status: "Partial",
    gap: "Security impact analysis procedure document not yet formalized as a standalone policy. Currently embedded in CM Plan. Should be extracted as SIA-001.",
  },
  {
    id: "PRC-011", domain: "CM", name: "Configuration Management Link — guardian-qs ↔ gpcybersecurity.com",
    controls: ["CM.L2-3.4.1", "CM.L2-3.4.2", "CM.L2-3.4.9"],
    says: "CM Integration Policy — gpcybersecurity.com maintains the threat intelligence baseline; guardian-qs tracks the compliance evidence for the same components. Changes to the threat baseline trigger CM events in guardian-qs via the GP relay.",
    does: "GP Relay (relay.ts) connects the two systems; KEV ingest pulls threat intel from gpcybersecurity.com threat feeds daily; OTComply posture data flows FROM gpcybersecurity.com threat assessment INTO guardian-qs compliance dashboard; CRTA receipts are cross-platform verifiable.",
    evidence: "GET /api/relay/status — shows relay connectivity and relay_id; GET /api/kev/catalog — shows KEV data sourced from CISA (curated by gpcybersecurity.com team); GET /api/otcomply/posture — shows OT posture fed by threat intel; PCTHB-CR (Pi³ Telemetry Heartbeat receipt) seals each field-device heartbeat from Pi mesh nodes — timestamped hardware-attested evidence that field assets remain in the expected configuration.",
    frequency: "Daily", owner: "CISO (both platforms)", automated: true, status: "Active",
  },

  // ── IA — Identification & Authentication ──────────────────────────────────
  {
    id: "PRC-012", domain: "IA", name: "Multi-Factor Authentication for Privileged Access",
    controls: ["IA.L2-3.5.3"],
    says: "Authentication Policy §6 — privileged (admin) access requires multi-factor authentication. Admin actions require both a valid session AND a time-limited per-action OTP.",
    does: "Clerk MFA enforced for admin users (user.twoFactorEnabled check in requireClerkAdmin); per-action OTP adds a second authentication factor via email.",
    evidence: "requireClerkAdmin middleware source; POST /api/admin/action-token OTP flow; audit log showing MFA-verified actions.",
    frequency: "Per-Event", owner: "CISO", automated: true, status: "Active",
  },
  {
    id: "PRC-013", domain: "IA", name: "Authenticator Management & Password Policy",
    controls: ["IA.L2-3.5.7", "IA.L2-3.5.8", "IA.L2-3.5.9", "IA.L2-3.5.10"],
    says: "Password Policy — managed by Clerk tenant; minimum complexity enforced by Clerk; sessions expire after inactivity; compromised passwords checked via Clerk HaveIBeenPwned integration.",
    does: "Clerk tenant configuration enforces complexity, session timeout, and HIBP check. Guardian Posse has no internal password storage — all auth delegated to Clerk.",
    evidence: "Clerk tenant settings screenshot (documented in SSP §3.5); no password fields in guardian-qs codebase (grep confirms no local password storage).",
    frequency: "Continuous", owner: "Clerk (inherited)", automated: true, status: "Active",
  },

  // ── IR — Incident Response ────────────────────────────────────────────────
  {
    id: "PRC-014", domain: "IR", name: "Incident Identification and Reporting",
    controls: ["IR.L2-3.6.1", "IR.L2-3.6.2"],
    says: "Incident Response Plan §7 — security incidents identified via monitoring alerts, user reports, or automated anomaly detection; reported to CISO within 1 hour of identification; external reporting (US-CERT) within 72 hours for CUI breaches.",
    does: "KEV scorecard alerts surface potential exploits; OTComply drift receipt flags posture anomalies; enclave posture monitor flags egress violations; all anomalies visible in command log.",
    evidence: "GET /api/command-log — shows security events; GET /api/enclave/posture → egress-guard events; OTComply drift receipt (OTDD-CR).",
    frequency: "Per-Event", owner: "CISO", automated: false, status: "Partial",
    gap: "Formal incident response plan document (IRP) not finalized. Automated alerting to CISO on anomaly detection not yet implemented (email/SMS integration pending).",
  },

  // ── MA — Maintenance ──────────────────────────────────────────────────────
  {
    id: "PRC-015", domain: "MA", name: "Controlled Maintenance & Remote Session Governance",
    controls: ["MA.L2-3.7.1", "MA.L2-3.7.2", "MA.L2-3.7.5"],
    says: "Maintenance Policy — all remote maintenance sessions authenticated and logged; no maintenance accounts created for external vendors without CISO approval; maintenance activities logged in the audit chain.",
    does: "All maintenance access via authenticated Replit workspace or SSH keys; no vendor backdoor accounts; every Replit action visible in platform audit trail; DCSA agent monitors for unauthorized maintenance tools.",
    evidence: "Audit log showing maintenance actor; no vendor accounts in Clerk user list; DCSA configuration snapshot (DCSAI-CR).",
    frequency: "Per-Event", owner: "Engineering Lead", automated: false, status: "Partial",
    gap: "Formal maintenance log (separate from audit log) not yet implemented. Maintenance activity should be tagged distinctly from normal operational actions.",
  },

  // ── MP — Media Protection ─────────────────────────────────────────────────
  {
    id: "PRC-016", domain: "MP", name: "Media Sanitization Before Disposal",
    controls: ["MP.L2-3.8.3", "MP.L2-3.8.4"],
    says: "Media Sanitization Procedure — all storage media containing CUI is sanitized (DoD 5220.22-M standard) before disposal; sanitization is logged with media serial number and date.",
    does: "Replit-hosted platform: no physical media to sanitize. For Pi nodes and Mac hub: procedure documented for SD card disposal; ARCS node decommission receipt includes media-wipe attestation.",
    evidence: "ARCS decommission receipt (ARCS-CR-decommission); for physical Pi nodes: manual sanitization log linked to node serial number.",
    frequency: "Per-Event", owner: "Operations", automated: false, status: "Partial",
    gap: "Physical media sanitization procedure documented but not yet linked to the CM vault as a formal CI disposition record.",
  },

  // ── RA — Risk Assessment ──────────────────────────────────────────────────
  {
    id: "PRC-017", domain: "RA", name: "Vulnerability Scanning & Remediation",
    controls: ["RA.L2-3.11.2", "RA.L2-3.11.3"],
    says: "Vulnerability Management Procedure — vulnerability scans run at minimum monthly; high/critical CVEs from CISA KEV remediated within 15 days; all others within 90 days; remediation tracked in POA&M.",
    does: "KEV ingest runs daily and creates POA&M drafts for in-scope CVEs; pnpm audit runs in CI with a waived-baseline gate (0 new unwaived advisories); SAST scan runs on commit.",
    evidence: "GET /api/kev/catalog — shows in-scope CVEs; pnpm audit gate output (security workflow); POA&M entries auto-generated from KEV + SAST findings.",
    frequency: "Daily", owner: "Engineering Lead", automated: true, status: "Active",
  },
  {
    id: "PRC-018", domain: "RA", name: "Risk Assessment & AI Risk Register",
    controls: ["RA.L2-3.11.1"],
    says: "Risk Assessment Procedure — annual organization-wide risk assessment; AI-specific risk register maintained continuously; risks rated by likelihood × impact; mitigations tracked.",
    does: "AI Risk Register (/ai-risk-register) maintains live risk inventory; NIST AI RMF score tracked; VeriGate pen test contributes risk evidence quarterly.",
    evidence: "GET /api/ai-risk-register — risk items with ratings; pen test scorecard (PTSC-CR); NIST AI RMF score export; MIA-CR (Model Identity Attestation) certifies the exact model used — checkpoint hash, version lineage, quantization state, deployment provenance — satisfying CM-8 inventory evidence; VGB-CR (VeriGate Gate B semantic validation receipt) proves every AI decision passed semantic validation at inference time.",
    frequency: "Annually", owner: "CISO", automated: false, status: "Active",
  },

  // ── CA — Security Assessment ──────────────────────────────────────────────
  {
    id: "PRC-019", domain: "CA", name: "Continuous Security Assessment (cATO)",
    controls: ["CA.L2-3.12.1", "CA.L2-3.12.2", "CA.L2-3.12.3", "CA.L2-3.12.4"],
    says: "cATO Plan — aligned to DoD cATO Memo 2022 and NIST SP 800-137; continuous assessment replaces point-in-time assessment; authorization package refreshed on each cycle; controls monitored automatically.",
    does: "FAM-ATO 9-receipt chain (ATOA/ATOM/ATOR/ATOF/ATOP/ATOS/ATOV/ATOC/ATOI); SpiderClaw continuous monitor feeds ATOM-CR; POA&M auto-generated from ATOR-CR.",
    evidence: "GET /api/evidence-packages/ato-continuous — full cATO package with all 9 receipts; ATOM-CR (cATO Monitoring receipt) is the continuous monitoring evidence node in the chain — SpiderClaw monitor feeds it on every assessment cycle.",
    frequency: "Monthly", owner: "CISO", automated: true, status: "Active",
  },
  {
    id: "PRC-020", domain: "CA", name: "Plan of Action & Milestones (POA&M) Management",
    controls: ["CA.L2-3.12.2"],
    says: "POA&M Procedure — all control gaps tracked in POA&M with milestone dates, owners, and remediation status; reviewed monthly; milestones met or re-dated with documented justification.",
    does: "OTComply POAM notes (otcomplyPoamNotes.ts) persist POA&M entries with timestamped progress notes; ATOR-CR auto-feeds gap findings; KEV creates auto-tickets for CVE-linked gaps.",
    evidence: "GET /api/otcomply/poam-notes — POA&M entries with timestamps; ATOR-CR receipt from cATO chain; OICDB-CR (OTComply Intelligence Dashboard receipt) attests the live control posture snapshot that feeds POA&M gap detection — each receipt is timestamped and Merkle-anchored.",
    frequency: "Monthly", owner: "CISO", automated: true, status: "Active",
  },
  {
    id: "PRC-021", domain: "CA", name: "Penetration Testing",
    controls: ["CA.L2-3.12.1"],
    says: "Penetration Test Procedure — pen test conducted at minimum annually and after significant system changes; AI-specific escape simulation runs monthly; results documented and fed to POA&M.",
    does: "GPCybersecurity pen test bridge (FAM-PT) runs 8-gate AI escape simulation; PTSC-CR / PTFN-CR / PTRM-CR receipts generated; scores reported to NIST AI RMF dashboard.",
    evidence: "POST /api/ai-escape-pentest/run — 10-gate scorecard; PTSC-CR chain receipts; NIST AI RMF score delta; VGA-CR (VeriGate Gate A structural validation receipt) proves every AI decision passed 7-layer structural validation before the pen test scope was evaluated.",
    frequency: "Monthly", owner: "GPCybersecurity (external)", automated: true, status: "Active",
  },

  // ── SC — System & Communications Protection ────────────────────────────────
  {
    id: "PRC-022", domain: "SC", name: "Network Boundary Protection (Egress Guard)",
    controls: ["SC.L2-3.13.1", "SC.L2-3.13.5", "SC.L2-3.13.6", "SC.L2-3.13.7"],
    says: "Network Security Policy §8 — all outbound connections default-deny; only allowlisted hosts permitted; all egress attempts logged; no split-tunneling.",
    does: "egressGuard.ts: default-deny wrapper on fetch() and net.createConnection(); allowlist checked at runtime; every blocked attempt logged to enclave audit stream.",
    evidence: "GET /api/enclave/posture → egress-posture (pass/fail); 9/9 egress guard tests in CI (enclave-egress workflow).",
    frequency: "Continuous", owner: "Platform (automated)", automated: true, status: "Active",
  },
  {
    id: "PRC-023", domain: "SC", name: "Encryption in Transit (TLS)",
    controls: ["SC.L2-3.13.8"],
    says: "Encryption Policy §9 — all data in transit encrypted using TLS 1.2+. No unencrypted HTTP endpoints in production. Internal relay uses mTLS.",
    does: "Replit platform enforces TLS; relay channel is mTLS; no HTTP listener in production; POST /api/pqc/encrypt provides post-quantum encryption for sensitive payloads.",
    evidence: "TLS certificate inspection; no HTTP endpoints in API server (set secure: true headers); mTLS relay configuration.",
    frequency: "Continuous", owner: "Platform (inherited + Replit)", automated: true, status: "Active",
  },
  {
    id: "PRC-024", domain: "SC", name: "Post-Quantum Cryptography for Sensitive Channels",
    controls: ["SC.L2-3.13.8", "SC.L2-3.13.10"],
    says: "Cryptographic Agility Policy — PQ Messenger uses CRYSTALS-Kyber 1024 for key encapsulation; platform cryptographic primitives are hash-agile (CNSA 2.0); HMAC algorithm per-record auto-detected.",
    does: "pqcCrypto.ts implements Kyber-1024 KEM; HACR receipt uses SHA-384/512; per-record algorithm field in audit chain; PQC suite recommender guides customers.",
    evidence: "8/8 pqcCrypto tests (CI); HACR receipt tag in audit log; GET /api/pqc/capabilities — shows active algorithm suite.",
    frequency: "Continuous", owner: "Platform (automated)", automated: true, status: "Active",
  },

  // ── SI — System & Information Integrity ───────────────────────────────────
  {
    id: "PRC-025", domain: "SI", name: "Malware Protection & Anti-Malware Monitoring",
    controls: ["SI.L2-3.14.2"],
    says: "Malware Protection Policy — endpoint anti-malware deployed on all company devices; DCSA agent monitors for unauthorized processes; SBOM checked against known-bad signatures.",
    does: "DCSA agent collects installed-software inventory; SBOM freshness check in enclave posture; SAST scan on commit (pnpm run security:audit); dep-audit gate waives only triaged advisories.",
    evidence: "pnpm audit gate output; enclave posture SBOM freshness check; DCSAI-CR inventory snapshot.",
    frequency: "Continuous", owner: "DCSA + CI pipeline", automated: true, status: "Partial",
    gap: "Endpoint anti-malware tool not yet formally designated. DCSA agent covers config monitoring; a separate AV tool is needed to satisfy SI.L2-3.14.2 fully.",
  },
  {
    id: "PRC-026", domain: "SI", name: "Security Alert Monitoring & Response",
    controls: ["SI.L2-3.14.6", "SI.L2-3.14.7"],
    says: "Security Monitoring Procedure — system alerts reviewed within 24 hours; unauthorized software or configuration changes escalated to CISO immediately; OTComply drift alerts treated as incidents.",
    does: "OTComply drift receipt (OTDD-CR) fires on configuration drift; KEV scorecard alerts surface exploitable CVEs; enclave posture flags egress violations; command log surfaces all events.",
    evidence: "GET /api/otcomply/drift-history — drift events; GET /api/command-log — alert log; GET /api/kev/catalog — KEV score cards.",
    frequency: "Daily", owner: "CISO", automated: true, status: "Partial",
    gap: "Automated notification (email/SMS to CISO) not yet wired to the drift/alert events. Currently requires manual log review.",
  },

  // ── Cross-Framework: cATO + Certification ────────────────────────────────
  {
    id: "PRC-027", domain: "CA", name: "Evidence Package Generation & Submission",
    controls: ["CA.L2-3.12.1", "CA.L2-3.12.2"],
    says: "Evidence Package Procedure — evidence packages generated monthly; each package includes framework-specific controls, receipt hashes, and a Merkle root; packages submitted to the appropriate AO (Authorizing Official) or C3PAO.",
    does: "GET /api/evidence-packages/:domain — generates a signed evidence package JSON with Merkle root over all control receipts; 7 domains (CMMC L1/L2, FedRAMP, NERC CIP, NRC, cATO, Full Platform).",
    evidence: "GET /api/evidence-packages — lists available packages with SHA-256 hashes; download produces signed JSON artifact; EVCC-CR (Evidence Collection Control receipt) confirms all control evidence was collected and bound into the package; EPKG-CR (Evidence Package receipt) is the sealed, Merkle-rooted artifact submitted to C3PAOs and 3PAOs.",
    frequency: "Monthly", owner: "CISO", automated: true, status: "Active",
  },
  {
    id: "PRC-028", domain: "CM", name: "System Component Inventory (CM-8 / CM.L2-3.4.1)",
    controls: ["CM.L2-3.4.1", "CM.L2-3.4.2"],
    says: "Component Inventory Policy — all hardware, software, and firmware components documented in the CM vault with version, owner, and security classification; inventory updated within 48 hours of any change.",
    does: "CM Vault configuration-item registry; SBOM auto-generated from pnpm lockfile; Pi node inventory via ARCS self-certification; DCSA agent reports installed-software inventory per endpoint.",
    evidence: "GET /api/projects/:id/cm-config-items — CI registry; GET /api/enclave/posture → sbom; ARCS node inventory; DCSAI-CR snapshot.",
    frequency: "On-Change", owner: "Engineering Lead", automated: true, status: "Active",
  },
  {
    id: "PRC-029", domain: "RA", name: "Supply Chain Risk Management",
    controls: ["RA.L2-3.11.1", "CM.L2-3.4.9"],
    says: "Supply Chain Risk Management Procedure — third-party components assessed before adoption; dependencies audited continuously; critical supplier changes reviewed by CISO; VeriGate Trade chain governs procurement attestations.",
    does: "pnpm audit on every commit (CI gate); VeriGate Trade governance chain (FAM-VTG) provides supply-chain receipt; SBOM includes all third-party dependencies with known-vulnerability cross-reference.",
    evidence: "pnpm audit gate (security workflow); GET /api/evidence-packages/platform-full — includes SBOM; VTG receipt chain; VTGSC-CR (VeriGate Trade Supply Chain receipt) provides cryptographic vendor compliance provenance — every AI vendor addition to the supply chain produces a signed receipt.",
    frequency: "Continuous", owner: "Engineering Lead + CISO", automated: true, status: "Active",
  },
  {
    id: "PRC-030", domain: "CA", name: "Authorization Package Maintenance (ATO/cATO)",
    controls: ["CA.L2-3.12.1", "CA.L2-3.12.4"],
    says: "Authorization Package Policy — SSP, SRTM, POA&M, and ConMon plan maintained and updated on each significant system change; cATO package refreshed monthly; formal ATO pending BFS engagement.",
    does: "FAM-ATO 9-receipt chain produces cATO package; SpiderClaw continuous monitor feeds ConMon evidence; OTComply POAM notes feed POA&M; SSP sections mapped to each practice in cmmcL2Practices.ts.",
    evidence: "GET /api/evidence-packages/ato-continuous — cATO package; GET /api/otcomply/poam-notes — POA&M; cmmcL2Practices.ts — SSP evidence mapping per practice; GGAV-CR (Gov^rnd Agent Verification receipt) is the board-level authorization artifact that closes the authorization package — attests agent governance program is in place and effective.",
    frequency: "Monthly", owner: "CISO", automated: true, status: "Active",
  },

  // ── SC — MINT Networking Solution ─────────────────────────────────────────
  {
    id: "PRC-031", domain: "SC", name: "MINT Networking — L3 Switch & VLAN Governance",
    controls: [
      "SC.L2-3.13.1",  // Boundary protection
      "SC.L2-3.13.5",  // Network segmentation
      "SC.L2-3.13.6",  // Network communication by exception
      "SC.L2-3.13.7",  // Split tunneling prohibition
    ],
    says: "MINT Networking Policy (FAM-MNT) — all network infrastructure is governed through the MINT Networking Suite; L3 switch configurations are cryptographically attested on every change; VLAN routing decisions produce a MNTVR-CR receipt; firewall rule changes produce a MNTFW-CR receipt; no network boundary is modified without a signed governance receipt. Policy applies to all Guardian Posse-managed network infrastructure including Pi mesh nodes and hub connections.",
    does: "FAM-MNT 8-receipt chain (MNTLS/MNTVR/MNTOB/MNSC/MNTRL/MNTAR/MNTFW/MNTSD-CR) governs all network operations: MNTLS-CR seals L3 switch configuration at each state change; MNTVR-CR attests VLAN routing table integrity; MNTFW-CR seals firewall rule sets with diff-hash; MNTRL-CR governs relay channel establishment between nodes; MNTOB-CR documents out-of-band management sessions; MNTAR-CR records access rights for network management plane; MNTSD-CR is the sovereignty deployment receipt that closes the chain. All receipts feed the OTComply posture stream as SC-family evidence.",
    evidence: "GET /mint-networking — live MINT networking governance dashboard with all 8 receipt statuses; MNTLS-CR chain receipt export; MNTFW-CR firewall rule diff log; GET /api/otcomply/intelligence/posture → SC family score (incorporates MINT receipts); egressGuard 9/9 CI tests confirm boundary enforcement remains intact after any MINT configuration change.",
    frequency: "On-Change", owner: "Network Engineer / CISO", automated: true, status: "Active",
  },

  // ── Cross-Framework: Buying Trigger Process Documentation ────────────────
  {
    id: "PRC-032", domain: "CA", name: "Buying Trigger Monitoring — Regulatory Deadline Tracking",
    controls: ["CA.L2-3.12.3", "RA.L2-3.11.1"],
    says: "Regulatory Monitoring Procedure — the organization actively tracks regulatory deadlines, inspection schedules, and OIG reporting cycles for all in-scope frameworks (CMMC, 10 CFR 73.54, FISMA, NIST AI RMF, NERC CIP); triggers are reviewed monthly by the CISO; new triggers are entered into the buying-trigger map within 5 business days of becoming known.",
    does: "Buying Triggers page (/buying-triggers) in AI Governance Evidence hub documents all active regulatory triggers with urgency, deadline, requirement, and the specific GP capability that closes the gap; triggers are updated as regulatory calendar changes; each trigger maps to a GP receipt that serves as evidence of capability.",
    evidence: "GET /buying-triggers — live trigger map with all 22+ scenarios across 6 frameworks; each trigger links to the corresponding process record (PRC-001–031); OTComply posture drift alerts feed new triggers as they emerge from inspection findings.",
    frequency: "Monthly", owner: "CISO", automated: false, status: "Active",
  },
];
