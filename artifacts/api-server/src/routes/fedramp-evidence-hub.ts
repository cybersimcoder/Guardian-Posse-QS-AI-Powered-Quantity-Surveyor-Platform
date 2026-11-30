/**
 * FedRAMP Moderate Evidence Hub
 *
 * GET  /api/fedramp-hub/status          — scorecard by control family
 * GET  /api/fedramp-hub/controls        — full control list with remarks
 * GET  /api/fedramp-hub/poam            — open POA&M items as JSON
 * POST /api/fedramp-hub/poam/:id/note   — add note to a POA&M item
 * GET  /api/fedramp-hub/export/poam.xlsx
 * GET  /api/fedramp-hub/export/evidence.xlsx
 */

import { Router } from "express";
import { requireAuth } from "../middleware/security.js";
import { buildPoamWorkbook, buildEvidenceWorkbook, derivePoamItems, buildPoamSchedule, type HubControl } from "../services/evidenceHubEngine.js";
import { writePostureSnapshot } from "./evidence-hub-trend.js";
import { markFedrampReferenceWorkbook } from "../services/fedrampReferenceWorkbook.js";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";

const router = Router();

const HUB_DIR     = path.join(os.homedir(), ".local", "state", "fedramp-hub");
const NOTES_PATH    = path.join(HUB_DIR, "poam-notes.json");
const SCHEDULE_PATH = path.join(HUB_DIR, "poam-schedule.json");
const REMARKS_PATH = path.join(HUB_DIR, "remarks.json");
fs.mkdirSync(HUB_DIR, { recursive: true });

function readJson<T>(p: string, def: T): T {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return def; }
}
function writeJson(p: string, v: unknown): void { fs.writeFileSync(p, JSON.stringify(v, null, 2)); }

// ── FedRAMP Moderate control catalogue (NIST SP 800-53 Rev 5 baseline) ────────

const CONTROLS: HubControl[] = [
  // AC — Access Control
  { id:"AC-2",  family:"AC", familyFull:"Access Control", title:"Account Management",              description:"Manage system accounts, including establishing, activating, modifying, reviewing, disabling, and removing accounts.",                     status:"MET",     mechanism:"Clerk RBAC provisions accounts; lifecycle hooks emit CRTA-CR on create/modify/disable.", gpReceipt:"CRTA-CR", artifact:"Clerk user record + CRTA-CR provisioning receipt" },
  { id:"AC-3",  family:"AC", familyFull:"Access Control", title:"Access Enforcement",              description:"Enforce approved authorizations for logical access to information and system resources.",                                                   status:"MET",     mechanism:"requireAuth + requireAdmin middleware enforces ACL at every API boundary; ACL-CR receipt on every access decision.", gpReceipt:"ACL-CR",  artifact:"Middleware enforcement log + ACL-CR access receipt" },
  { id:"AC-4",  family:"AC", familyFull:"Access Control", title:"Information Flow Enforcement",    description:"Enforce approved authorizations for controlling information flows within the system.",                                                        status:"MET",     mechanism:"SpiderClaw relay enforces information flow policy; VGA-CR validates direction and classification on every packet transit.", gpReceipt:"VGA-CR",  artifact:"SpiderClaw relay log + VGA-CR transit receipt" },
  { id:"AC-6",  family:"AC", familyFull:"Access Control", title:"Least Privilege",                 description:"Employ the principle of least privilege, allowing only authorized accesses for users which are necessary to accomplish assigned tasks.",     status:"MET",     mechanism:"superAdmin/admin/user tiers; per-action OTP gate (requireActionToken) for destructive ops. ACL-CR on every privilege exercise.", gpReceipt:"ACL-CR",  artifact:"Admin OTP gate audit log + ACL-CR privilege receipt" },
  { id:"AC-7",  family:"AC", familyFull:"Access Control", title:"Unsuccessful Logon Attempts",     description:"Enforce a limit of consecutive invalid logon attempts by a user during a specified time period.",                                            status:"MET",     mechanism:"Clerk manages lockout policy; configurable via Clerk dashboard. Lockout events emitted to audit log.", gpReceipt:"CRTA-CR", artifact:"Clerk lockout event + audit log entry" },
  { id:"AC-8",  family:"AC", familyFull:"Access Control", title:"System Use Notification",         description:"Display system use notifications to users before granting access.",                                                                           status:"MET",     mechanism:"Session-start consent notice rendered on every auth flow. MIA-CR documents notice content.", gpReceipt:"MIA-CR",  artifact:"Session consent notice + MIA-CR content receipt" },
  { id:"AC-11", family:"AC", familyFull:"Access Control", title:"Device Lock",                     description:"Prevent further access after a period of inactivity.",                                                                                       status:"MET",     mechanism:"Clerk JWT expiry enforces 30-min idle timeout. Client-side session termination on idle.", gpReceipt:"CRTA-CR", artifact:"Clerk session config + idle-timeout audit log" },
  { id:"AC-14", family:"AC", familyFull:"Access Control", title:"Permitted Actions Without Identification", description:"Identify and document user actions that can be performed without identification or authentication.",                                status:"MET",     mechanism:"Public routes explicitly documented; no CUI accessible without auth. Permitted public routes: health, legal, marketing pages.", gpReceipt:"ACL-CR",  artifact:"Public route inventory + ACL-CR documentation receipt" },
  { id:"AC-17", family:"AC", familyFull:"Access Control", title:"Remote Access",                   description:"Establish usage restrictions and implementation guidance for remote access.",                                                                  status:"MET",     mechanism:"SpiderClaw V2 mTLS relay is sole remote access path. SC2VG-CR receipt binds relay session, user identity, and connection metadata.", gpReceipt:"SC2VG-CR", artifact:"SpiderClaw V2 relay chain + mTLS session log" },
  { id:"AC-18", family:"AC", familyFull:"Access Control", title:"Wireless Access",                 description:"Establish wireless access usage restrictions; authenticate and encrypt wireless access.",                                                      status:"N/A",     mechanism:"Cloud-hosted; physical wireless controls inherited from Replit/cloud operator IaaS.",  gpReceipt:"ACL-CR",  artifact:"Cloud operator inherited control documentation" },
  { id:"AC-20", family:"AC", familyFull:"Access Control", title:"Use of External Information Systems", description:"Establish terms and conditions for authorized individuals to use external systems.",                                                     status:"MET",     mechanism:"CORS allowlist + SSRF guard block unauthorized external system access. VGA-CR validates all external call targets.", gpReceipt:"VGA-CR",  artifact:"SSRF guard allowlist + VGA-CR transit receipt" },
  { id:"AC-22", family:"AC", familyFull:"Access Control", title:"Publicly Accessible Content",     description:"Designate individuals authorized to post information on publicly accessible systems.",                                                         status:"PARTIAL", mechanism:"MIA-CR monitors AI-generated content before publication. Manual review procedure documented but not yet fully formalized.", gpReceipt:"MIA-CR",  artifact:"MIA-CR content monitor receipt — procedure SOP POAM open" },
  // AU — Audit and Accountability
  { id:"AU-2",  family:"AU", familyFull:"Audit and Accountability", title:"Event Logging",          description:"Identify the types of events that the system is capable of logging.",                                                                        status:"MET",     mechanism:"Structured JSON audit log on all API endpoints. HMAC-SHA256 keyed (AUDIT_HMAC_ALG). EVCC-CR issues per-event.", gpReceipt:"EVCC-CR", artifact:"api-server audit log config + EVCC-CR event receipt" },
  { id:"AU-3",  family:"AU", familyFull:"Audit and Accountability", title:"Content of Audit Records", description:"Ensure audit records contain sufficient information to establish what occurred.",                                                          status:"MET",     mechanism:"Each EVCC-CR record includes: who, what, when, where, outcome, request-ID — all AU-3 fields present.", gpReceipt:"EVCC-CR", artifact:"EVCC-CR record schema — all AU-3 fields bound" },
  { id:"AU-4",  family:"AU", familyFull:"Audit and Accountability", title:"Audit Log Storage Capacity", description:"Allocate audit log storage capacity in accordance with requirements.",                                                                  status:"MET",     mechanism:"PostgreSQL persistent audit log with retention policy. Alert triggered at 80% table size.", gpReceipt:"EVCC-CR", artifact:"PostgreSQL audit_logs table + storage alert config" },
  { id:"AU-5",  family:"AU", familyFull:"Audit and Accountability", title:"Response to Audit Logging Process Failures", description:"Alert and take action in event of audit logging process failure.",                                                       status:"PARTIAL", mechanism:"HMAC verification on read detects chain breaks; automated alert on failure. Alert routing to on-call not yet formalized.", gpReceipt:"EVCC-CR", artifact:"HMAC chain verification + alert config — on-call routing POAM open" },
  { id:"AU-6",  family:"AU", familyFull:"Audit and Accountability", title:"Audit Record Review",    description:"Review and analyze audit records at a defined frequency for indications of inappropriate activity.",                                         status:"MET",     mechanism:"OTComply Intelligence Hub runs automated audit review every posture cycle. OICDB-CR receipts findings.", gpReceipt:"OICDB-CR", artifact:"OTComply posture cycle report + OICDB-CR receipt" },
  { id:"AU-9",  family:"AU", familyFull:"Audit and Accountability", title:"Protection of Audit Information", description:"Protect audit information and tools from unauthorized access, modification, and deletion.",                                         status:"MET",     mechanism:"Audit log table is append-only (INSERT only policy). HMAC-keyed integrity. EVCC-CR chain head publicly anchored.", gpReceipt:"EVCC-CR", artifact:"Append-only audit log policy + EVCC-CR chain anchor" },
  { id:"AU-11", family:"AU", familyFull:"Audit and Accountability", title:"Audit Record Retention", description:"Retain audit records for a defined period to provide support for after-the-fact investigations.",                                            status:"MET",     mechanism:"Audit records retained 3 years in PostgreSQL. Annual export to object storage for long-term retention.", gpReceipt:"EVCC-CR", artifact:"Retention policy config + object-storage export job receipt" },
  { id:"AU-12", family:"AU", familyFull:"Audit and Accountability", title:"Audit Record Generation", description:"Provide audit record generation capability at defined locations.",                                                                          status:"MET",     mechanism:"All API endpoints emit structured audit records. EVCC-CR binds each batch to the chain.", gpReceipt:"EVCC-CR", artifact:"api-server structured audit emission + EVCC-CR batch receipt" },
  // CA — Assessment, Authorization, and Monitoring
  { id:"CA-2",  family:"CA", familyFull:"Assessment, Authorization & Monitoring", title:"Control Assessments", description:"Assess controls in the system at defined frequencies.", status:"MET", mechanism:"Continuous ATO (FAM-ATO) implements CA-2. ATOA-CR is the full security assessment package receipt.", gpReceipt:"ATOA-CR", artifact:"FAM-ATO assessment package + ATOA-CR receipt" },
  { id:"CA-3",  family:"CA", familyFull:"Assessment, Authorization & Monitoring", title:"Information Exchange", description:"Approve and manage the exchange of information between the system and other systems.", status:"MET", mechanism:"VGA-CR validates all inter-system information exchange. API contracts documented in ARCHITECTURE.md.", gpReceipt:"VGA-CR", artifact:"API contract document + VGA-CR exchange receipt" },
  { id:"CA-5",  family:"CA", familyFull:"Assessment, Authorization & Monitoring", title:"Plan of Action and Milestones", description:"Develop and maintain a POA&M for the system.", status:"MET", mechanism:"This hub generates machine-readable POA&M from live control status. CRTA-CR seals each export.", gpReceipt:"CRTA-CR", artifact:"This POA&M export + CRTA-CR seal receipt" },
  { id:"CA-6",  family:"CA", familyFull:"Assessment, Authorization & Monitoring", title:"Authorization", description:"Assign a senior official as the authorizing official.", status:"PARTIAL", mechanism:"Authorizing official identified; formal ATO letter not yet issued. cATO path in progress via FAM-ATO chain.", gpReceipt:"ATOA-CR", artifact:"ATO designation record + ATOA-CR receipt — formal letter POAM open" },
  { id:"CA-7",  family:"CA", familyFull:"Assessment, Authorization & Monitoring", title:"Continuous Monitoring", description:"Develop and implement a system-level continuous monitoring strategy.", status:"MET", mechanism:"OTComply runs continuous monitoring. Posture cycle generates OICDB-CR receipts. CMRP chain tracks ConMon artifacts.", gpReceipt:"OICDB-CR", artifact:"OTComply ConMon cycle report + OICDB-CR + CMRP chain" },
  { id:"CA-9",  family:"CA", familyFull:"Assessment, Authorization & Monitoring", title:"Internal System Connections", description:"Authorize connections from the system to other systems.", status:"MET", mechanism:"All internal service connections documented. CORS allowlist enforces boundary. VGA-CR on every cross-service call.", gpReceipt:"VGA-CR", artifact:"Service connection inventory + VGA-CR boundary receipt" },
  // CM — Configuration Management
  { id:"CM-2",  family:"CM", familyFull:"Configuration Management", title:"Baseline Configuration",        description:"Develop and maintain baseline configurations for the system.", status:"MET", mechanism:"CM-Vault (FAM-CM) maintains baseline. CRTA-CR seals every approved baseline snapshot.", gpReceipt:"CRTA-CR", artifact:"CM-Vault baseline snapshot + CRTA-CR seal" },
  { id:"CM-3",  family:"CM", familyFull:"Configuration Management", title:"Configuration Change Control",   description:"Establish and document configuration change-control processes.", status:"MET", mechanism:"ECO change order gate enforces change control. CRTA-CR issued on each approved change.", gpReceipt:"CRTA-CR", artifact:"ECO change order log + CRTA-CR change receipt" },
  { id:"CM-4",  family:"CM", familyFull:"Configuration Management", title:"Impact Analysis",                description:"Analyze changes for potential security impact prior to implementation.", status:"MET", mechanism:"ECO gate includes security impact field; changes blocked until ISSO review documented.", gpReceipt:"CRTA-CR", artifact:"ECO security impact review record + CRTA-CR" },
  { id:"CM-6",  family:"CM", familyFull:"Configuration Management", title:"Configuration Settings",         description:"Establish and document configuration settings that reflect the most restrictive mode consistent with operational requirements.", status:"MET", mechanism:"Secure configuration settings documented and enforced via IaC. VGB-CR validates settings on each deployment.", gpReceipt:"VGB-CR", artifact:"Configuration settings document + VGB-CR validation receipt" },
  { id:"CM-7",  family:"CM", familyFull:"Configuration Management", title:"Least Functionality",            description:"Configure the system to provide only essential capabilities.", status:"MET", mechanism:"Unnecessary services disabled. Port exposure minimized to 8080 (API) and 80 (proxy). Audit of open ports in SBOM.", gpReceipt:"CRTA-CR", artifact:"Service inventory + port audit + CRTA-CR least-function receipt" },
  { id:"CM-8",  family:"CM", familyFull:"Configuration Management", title:"System Component Inventory",     description:"Develop and document an inventory of system components.", status:"MET", mechanism:"SBOM generated on each build (pnpm audit + lockfile). CRTA-CR seals each published SBOM.", gpReceipt:"CRTA-CR", artifact:"Published SBOM + CRTA-CR SBOM seal receipt" },
  // CP — Contingency Planning
  { id:"CP-2",  family:"CP", familyFull:"Contingency Planning", title:"Contingency Plan",           description:"Develop and maintain a contingency plan for the system.", status:"PARTIAL", mechanism:"Contingency plan drafted; BCP/DR procedures documented. Annual exercise not yet conducted.", gpReceipt:"CRTA-CR", artifact:"Contingency plan document + CRTA-CR — annual exercise POAM open" },
  { id:"CP-4",  family:"CP", familyFull:"Contingency Planning", title:"Contingency Plan Testing",   description:"Test the contingency plan at defined frequencies.", status:"NOT_MET",  mechanism:"Contingency plan testing not yet scheduled. Automated failover tests planned for next quarter.", gpReceipt:"CRTA-CR", artifact:"Testing schedule — contingency test POAM open" },
  { id:"CP-9",  family:"CP", familyFull:"Contingency Planning", title:"System Backup",              description:"Conduct backups of system-level information at defined frequencies.", status:"MET",     mechanism:"PostgreSQL automated daily backups via Replit managed database. Object storage versioning enabled. CRTA-CR seals each backup completion.", gpReceipt:"CRTA-CR", artifact:"Replit DB backup schedule + backup completion CRTA-CR" },
  { id:"CP-10", family:"CP", familyFull:"Contingency Planning", title:"System Recovery and Reconstitution", description:"Provide for the recovery and reconstitution of the system to a known state after disruption.", status:"PARTIAL", mechanism:"Recovery runbook documented. RTO 4h / RPO 1h targets. Full reconstitution test not yet conducted.", gpReceipt:"CRTA-CR", artifact:"Recovery runbook + RTO/RPO targets — reconstitution test POAM open" },
  // IA — Identification and Authentication
  { id:"IA-2",  family:"IA", familyFull:"Identification and Authentication", title:"Identification and Authentication (Organizational Users)", description:"Uniquely identify and authenticate organizational users.", status:"MET", mechanism:"Clerk manages all organizational user identity. JWT-based session tokens. MFA available and enforced for admin roles.", gpReceipt:"CRTA-CR", artifact:"Clerk user provisioning record + MFA enforcement config" },
  { id:"IA-3",  family:"IA", familyFull:"Identification and Authentication", title:"Device Identification and Authentication", description:"Uniquely identify and authenticate devices before establishing connections.", status:"PARTIAL", mechanism:"Pi nodes identified by GP Relay ID; mTLS cert in progress. Full device cert-based auth not yet universal.", gpReceipt:"CRTA-CR", artifact:"Pi Relay ID registry + mTLS cert plan — universal device auth POAM open" },
  { id:"IA-4",  family:"IA", familyFull:"Identification and Authentication", title:"Identifier Management",   description:"Manage system identifiers by defining unique, non-reusable identifiers.", status:"MET", mechanism:"Clerk UUID-based user IDs are non-reusable. Identifiers never reassigned on account deletion.", gpReceipt:"CRTA-CR", artifact:"Clerk UUID policy documentation + identifier audit log" },
  { id:"IA-5",  family:"IA", familyFull:"Identification and Authentication", title:"Authenticator Management", description:"Manage system authenticators including establishing initial content, defining requirements, and managing distribution.", status:"MET", mechanism:"Clerk manages all authenticators (passwords, TOTP MFA). Password complexity enforced. Credential rotation policy documented.", gpReceipt:"CRTA-CR", artifact:"Clerk authenticator policy + credential rotation log" },
  { id:"IA-6",  family:"IA", familyFull:"Identification and Authentication", title:"Authentication Feedback",  description:"Obscure feedback of authentication information during the authentication process.", status:"MET", mechanism:"Clerk OTP flows never expose credential values. All auth feedback is generic ('invalid credentials').", gpReceipt:"CRTA-CR", artifact:"Clerk auth feedback configuration + UX review record" },
  { id:"IA-7",  family:"IA", familyFull:"Identification and Authentication", title:"Cryptographic Module Authentication", description:"Implement mechanisms for authentication to a cryptographic module that meets applicable federal requirements.", status:"MET", mechanism:"FIPS-aligned TLS 1.3 + CNSA 2.0 PQC cryptography. Audit-keyed HMAC-SHA256 (AU-3.3). ML-KEM-768 for key encapsulation.", gpReceipt:"CRTA-CR", artifact:"TLS config audit + CNSA 2.0 crypto inventory + ML-KEM-768 receipt" },
  { id:"IA-8",  family:"IA", familyFull:"Identification and Authentication", title:"Identification and Authentication (Non-Organizational Users)", description:"Uniquely identify and authenticate non-organizational users.", status:"MET", mechanism:"Clerk handles B2B/B2C external user auth. OTP email codes for platform account auth. Both flows issue CRTA-CR.", gpReceipt:"CRTA-CR", artifact:"Clerk external user provisioning + platform OTP auth log" },
  // IR — Incident Response
  { id:"IR-2",  family:"IR", familyFull:"Incident Response", title:"Incident Response Training",  description:"Provide incident response training to system users.", status:"PARTIAL", mechanism:"IR procedures documented in runbook. Annual tabletop exercise not yet scheduled.", gpReceipt:"CRTA-CR", artifact:"IR runbook + training plan — tabletop exercise POAM open" },
  { id:"IR-4",  family:"IR", familyFull:"Incident Response", title:"Incident Handling",           description:"Implement an incident handling capability for security incidents.", status:"MET", mechanism:"IR runbook defines detection/triage/containment/eradication/recovery steps. CRTA-CR seals each incident record.", gpReceipt:"CRTA-CR", artifact:"IR runbook + incident record + CRTA-CR incident seal" },
  { id:"IR-5",  family:"IR", familyFull:"Incident Response", title:"Incident Monitoring",         description:"Track and document system security incidents.", status:"MET", mechanism:"Audit log captures all security events. OTComply flags anomalies. OICDB-CR documents each monitoring cycle.", gpReceipt:"OICDB-CR", artifact:"OTComply anomaly report + OICDB-CR monitoring receipt" },
  { id:"IR-6",  family:"IR", familyFull:"Incident Response", title:"Incident Reporting",          description:"Report security incidents to appropriate authorities.", status:"PARTIAL", mechanism:"Internal incident reporting process defined. Formal US-CERT/CISA reporting procedure not yet documented.", gpReceipt:"CRTA-CR", artifact:"Internal IR report template — CISA reporting procedure POAM open" },
  { id:"IR-8",  family:"IR", familyFull:"Incident Response", title:"Incident Response Plan",      description:"Develop and implement an incident response plan.", status:"MET", mechanism:"IR plan documented in ARCHITECTURE.md appendix. CRTA-CR seals the plan on each annual review.", gpReceipt:"CRTA-CR", artifact:"IR plan document + annual review CRTA-CR" },
  // MA — Maintenance
  { id:"MA-2",  family:"MA", familyFull:"Maintenance", title:"Controlled Maintenance",  description:"Perform maintenance on the system; control maintenance activities.", status:"MET", mechanism:"Maintenance performed via CI/CD pipeline with change-order gating. CRTA-CR seals maintenance events.", gpReceipt:"CRTA-CR", artifact:"CI/CD maintenance log + CRTA-CR maintenance receipt" },
  { id:"MA-4",  family:"MA", familyFull:"Maintenance", title:"Nonlocal Maintenance",    description:"Approve and monitor nonlocal maintenance activities.", status:"MET", mechanism:"All nonlocal maintenance via authenticated admin sessions. Audit log records all admin activity with IP and session ID.", gpReceipt:"ACL-CR",  artifact:"Admin session audit log + ACL-CR nonlocal maintenance receipt" },
  { id:"MA-5",  family:"MA", familyFull:"Maintenance", title:"Maintenance Personnel",   description:"Establish procedures for authorizing maintenance personnel.", status:"MET", mechanism:"Maintenance access restricted to authorized engineers via Clerk admin role + per-action OTP gate.", gpReceipt:"ACL-CR",  artifact:"Admin role policy + OTP gate audit log + ACL-CR" },
  // PE — Physical and Environmental Protection
  { id:"PE-2",  family:"PE", familyFull:"Physical & Environmental Protection", title:"Physical Access Authorizations", description:"Develop and maintain lists of individuals with authorized access to the facility.", status:"N/A", mechanism:"Cloud-hosted; physical access control inherited from Replit/cloud datacenter operator.", gpReceipt:"CRTA-CR", artifact:"Cloud operator facility access control documentation (inherited)" },
  { id:"PE-3",  family:"PE", familyFull:"Physical & Environmental Protection", title:"Physical Access Control",       description:"Enforce physical access authorizations at defined entry points.", status:"N/A", mechanism:"Cloud-hosted; physical access control inherited from cloud datacenter operator.",     gpReceipt:"CRTA-CR", artifact:"Cloud operator physical access control documentation (inherited)" },
  { id:"PE-12", family:"PE", familyFull:"Physical & Environmental Protection", title:"Emergency Lighting",            description:"Employ and maintain automatic emergency lighting.", status:"N/A", mechanism:"Cloud-hosted; emergency lighting inherited from cloud datacenter operator.",            gpReceipt:"CRTA-CR", artifact:"Cloud operator emergency systems documentation (inherited)" },
  { id:"PE-13", family:"PE", familyFull:"Physical & Environmental Protection", title:"Fire Protection",               description:"Employ and maintain fire detection and suppression capabilities.", status:"N/A", mechanism:"Cloud-hosted; fire protection inherited from cloud datacenter operator.",             gpReceipt:"CRTA-CR", artifact:"Cloud operator fire protection documentation (inherited)" },
  // RA — Risk Assessment
  { id:"RA-2",  family:"RA", familyFull:"Risk Assessment", title:"Security Categorization",  description:"Categorize the system and information in accordance with applicable federal laws.", status:"MET", mechanism:"System categorized as Moderate impact (C/I/A). Categorization documented and approved. CRTA-CR seals the decision.", gpReceipt:"CRTA-CR", artifact:"Security categorization document + CRTA-CR approval receipt" },
  { id:"RA-3",  family:"RA", familyFull:"Risk Assessment", title:"Risk Assessment",           description:"Conduct risk assessments at defined frequencies.", status:"PARTIAL", mechanism:"Risk assessment conducted at authorization. Annual re-assessment cadence not yet formalized.", gpReceipt:"CRTA-CR", artifact:"Initial risk assessment + CRTA-CR — annual cadence POAM open" },
  { id:"RA-5",  family:"RA", familyFull:"Risk Assessment", title:"Vulnerability Monitoring and Scanning", description:"Monitor and scan for vulnerabilities at defined frequencies.", status:"MET", mechanism:"pnpm audit runs on every CI build. SAST scan via security workflow. OICDB-CR receipts each scan cycle.", gpReceipt:"OICDB-CR", artifact:"pnpm audit log + SAST report + OICDB-CR scan receipt" },
  // SC — System and Communications Protection
  { id:"SC-5",  family:"SC", familyFull:"System & Comms Protection", title:"Denial of Service Protection",     description:"Protect against or limit the effects of denial-of-service attacks.", status:"MET", mechanism:"Rate limiting (aiLimiter) on all AI routes. Express rate limiter on public endpoints. Replit infrastructure provides DDoS mitigation.", gpReceipt:"CRTA-CR", artifact:"Rate limiter config + Replit DDoS mitigation documentation" },
  { id:"SC-7",  family:"SC", familyFull:"System & Comms Protection", title:"Boundary Protection",              description:"Monitor and control communications at external boundaries and key internal boundaries.", status:"MET", mechanism:"CORS allowlist enforces external boundary. SSRF guard blocks unauthorized outbound. VGA-CR on every boundary crossing.", gpReceipt:"VGA-CR", artifact:"CORS config + SSRF guard + VGA-CR boundary receipt" },
  { id:"SC-8",  family:"SC", familyFull:"System & Comms Protection", title:"Transmission Confidentiality and Integrity", description:"Implement cryptographic mechanisms to protect the confidentiality and integrity of transmitted information.", status:"MET", mechanism:"TLS 1.3 enforced on all endpoints. HMAC-SHA256 on all audit records. ML-KEM-768 PQC key encapsulation.", gpReceipt:"CRTA-CR", artifact:"TLS enforcement config + HMAC audit + ML-KEM-768 receipt" },
  { id:"SC-12", family:"SC", familyFull:"System & Comms Protection", title:"Cryptographic Key Establishment and Management", description:"Establish and manage cryptographic keys.", status:"MET", mechanism:"AUDIT_HMAC_ALG key-ring rotation supported. ML-KEM-768 key generation documented. SESSION_SECRET via Replit secrets.", gpReceipt:"CRTA-CR", artifact:"Key management policy + rotation log + ML-KEM-768 keygen receipt" },
  { id:"SC-13", family:"SC", familyFull:"System & Comms Protection", title:"Cryptographic Protection",          description:"Implement cryptographic uses and types for required cryptographic protection.", status:"MET", mechanism:"CNSA 2.0 suite: AES-256-GCM, SHA-384/512, ML-KEM-768, ML-DSA-65. Documented in ARCHITECTURE.md.", gpReceipt:"CRTA-CR", artifact:"CNSA 2.0 crypto inventory + ARCHITECTURE.md cryptography section" },
  { id:"SC-28", family:"SC", familyFull:"System & Comms Protection", title:"Protection of Information at Rest",  description:"Implement cryptographic mechanisms to protect the information at rest.", status:"MET", mechanism:"Object storage encrypted at rest via Replit App Storage. PostgreSQL encrypted-at-rest on managed infrastructure.", gpReceipt:"CRTA-CR", artifact:"Replit encryption-at-rest documentation + storage config" },
  // SI — System and Information Integrity
  { id:"SI-2",  family:"SI", familyFull:"System & Information Integrity", title:"Flaw Remediation",             description:"Identify and report system flaws; test and install updates.", status:"MET", mechanism:"Dependabot-equivalent via pnpm audit on CI. Security advisories triaged weekly. Patch SLA: critical 24h, high 7d.", gpReceipt:"CRTA-CR", artifact:"pnpm audit log + patch SLA policy + CRTA-CR flaw remediation receipt" },
  { id:"SI-3",  family:"SI", familyFull:"System & Information Integrity", title:"Malicious Code Protection",    description:"Implement malicious code protection at entry and exit points.", status:"MET", mechanism:"SAST scan (Hound Dog + custom) on every commit. Dependency audit on every build. Input sanitisation on all API routes.", gpReceipt:"CRTA-CR", artifact:"SAST report + dependency audit + CRTA-CR malware-protection receipt" },
  { id:"SI-4",  family:"SI", familyFull:"System & Information Integrity", title:"System Monitoring",            description:"Monitor the system to detect attacks and indicators of potential attacks.", status:"MET", mechanism:"Structured audit log + OTComply continuous monitoring. Anomaly scoring on every posture cycle. OICDB-CR receipts.", gpReceipt:"OICDB-CR", artifact:"OTComply monitoring report + anomaly log + OICDB-CR" },
  { id:"SI-5",  family:"SI", familyFull:"System & Information Integrity", title:"Security Alerts, Advisories, and Directives", description:"Receive and act on security alerts and advisories.", status:"MET", mechanism:"CISA KEV catalog ingested daily. Security advisories tracked in audit log. KEV-CR receipt on each ingest cycle.", gpReceipt:"CRTA-CR", artifact:"CISA KEV ingest log + KEV-CR receipt" },
  { id:"SI-7",  family:"SI", familyFull:"System & Information Integrity", title:"Software, Firmware, and Information Integrity", description:"Employ integrity-checking mechanisms to detect unauthorized changes.", status:"MET", mechanism:"Merkle + CRTA source IP seal on every build. Verifier hashes published at /legal-verify/verifier-hashes.", gpReceipt:"CRTA-CR", artifact:"Source seal receipt + verifier hash publication + CRTA-CR" },
  { id:"SI-10", family:"SI", familyFull:"System & Information Integrity", title:"Information Input Validation",  description:"Check the validity of information inputs.", status:"MET", mechanism:"Zod schema validation on all API request bodies. Input sanitisation middleware. VGB-CR semantic check on structured inputs.", gpReceipt:"VGB-CR", artifact:"Zod schema definitions + input validation middleware + VGB-CR" },
  { id:"SI-12", family:"SI", familyFull:"System & Information Integrity", title:"Information Management and Retention", description:"Manage and retain information within the system.", status:"MET", mechanism:"Audit records retained 3 years. Retention policy documented. Annual export to object storage. CRTA-CR seals each export.", gpReceipt:"CRTA-CR", artifact:"Retention policy document + object storage export + CRTA-CR" },
];

// ── Status endpoint ────────────────────────────────────────────────────────────

router.get("/status", requireAuth, (req, res) => {
  const families = [...new Set(CONTROLS.map(c => c.family))];
  const familyStats = families.map(f => {
    const fc = CONTROLS.filter(c => c.family === f);
    const na  = fc.filter(c => c.status === "N/A").length;
    return {
      family:     f,
      familyFull: fc[0].familyFull,
      total:      fc.length,
      met:        fc.filter(c => c.status === "MET").length,
      partial:    fc.filter(c => c.status === "PARTIAL").length,
      notMet:     fc.filter(c => c.status === "NOT_MET").length,
      na,
      score:      fc.length - na > 0
        ? Math.round((fc.filter(c => c.status === "MET").length / (fc.length - na)) * 100)
        : 100,
    };
  });
  const na      = CONTROLS.filter(c => c.status === "N/A").length;
  const met     = CONTROLS.filter(c => c.status === "MET").length;
  const partial = CONTROLS.filter(c => c.status === "PARTIAL").length;
  const notMet  = CONTROLS.filter(c => c.status === "NOT_MET").length;
  const total   = CONTROLS.length - na;
  const score   = total > 0 ? Math.round((met / total) * 100) : 100;
  const notes    = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const schedule = buildPoamSchedule(CONTROLS, readJson<Record<string, string>>(SCHEDULE_PATH, {}));
  writeJson(SCHEDULE_PATH, schedule);
  const overdueCount = derivePoamItems(CONTROLS, notes, schedule).filter(i => i.overdue).length;
  void writePostureSnapshot({ hubId: "fedramp-hub", score, met, partial, notMet, na, totalControls: CONTROLS.length, overdueCount });
  res.json({
    ok: true,
    framework: "FedRAMP Moderate",
    frameworkId: "FEDRAMP",
    version: "NIST SP 800-53 Rev 5",
    totalControls: CONTROLS.length,
    met, partial, notMet, na, score, overdueCount,
    families: familyStats,
  });
});

// ── Controls endpoint ──────────────────────────────────────────────────────────

router.get("/controls", requireAuth, (req, res) => {
  const remarks = readJson<Record<string,string>>(REMARKS_PATH, {});
  res.json({ ok: true, controls: CONTROLS.map(c => ({ ...c, remarks: remarks[c.id] ?? "" })) });
});

// ── POAM endpoint ──────────────────────────────────────────────────────────────

router.get("/poam", requireAuth, (req, res) => {
  const notes    = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const schedule = readJson<Record<string, string>>(SCHEDULE_PATH, {});
  res.json({ ok: true, items: derivePoamItems(CONTROLS, notes, schedule) });
});

// ── Add POAM note ──────────────────────────────────────────────────────────────

router.post("/poam/:id/note", requireAuth, (req, res) => {
  const { text } = req.body as { text?: string };
  if (!text) return void res.status(400).json({ error: "text required" });
  const id    = req.params["id"] as string;
  const notes = readJson<Record<string, string[]>>(NOTES_PATH, {});
  notes[id]   = [...(notes[id] ?? []), `${new Date().toISOString()} — ${text}`];
  writeJson(NOTES_PATH, notes);
  res.json({ ok: true });
});

// ── POAM Excel export ─────────────────────────────────────────────────────────

router.get("/export/poam.xlsx", requireAuth, async (req, res) => {
  const notes    = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const schedule = readJson<Record<string, string>>(SCHEDULE_PATH, {});
  const wb = buildPoamWorkbook({ frameworkName: "FedRAMP Moderate", frameworkId: "FEDRAMP", controls: CONTROLS, notes, schedule });
  markFedrampReferenceWorkbook(wb);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-fedramp-poam-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// ── Evidence collection Excel export ─────────────────────────────────────────

router.get("/export/evidence.xlsx", requireAuth, async (req, res) => {
  const wb = buildEvidenceWorkbook({ frameworkName: "FedRAMP Moderate", controls: CONTROLS });
  markFedrampReferenceWorkbook(wb);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-fedramp-evidence-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

export default router;
