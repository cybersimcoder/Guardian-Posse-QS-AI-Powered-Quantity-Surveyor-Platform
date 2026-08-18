/**
 * PCI DSS 4.0 Evidence Hub
 *
 * GET  /api/pci-hub/status
 * GET  /api/pci-hub/controls
 * GET  /api/pci-hub/poam
 * POST /api/pci-hub/poam/:id/note
 * GET  /api/pci-hub/export/poam.xlsx
 * GET  /api/pci-hub/export/evidence.xlsx
 */

import { Router } from "express";
import { requireAuth } from "../middleware/security.js";
import { buildPoamWorkbook, buildEvidenceWorkbook, derivePoamItems, buildPoamSchedule, type HubControl } from "../services/evidenceHubEngine.js";
import { writePostureSnapshot } from "./evidence-hub-trend.js";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";

const router = Router();

const HUB_DIR      = path.join(os.homedir(), ".local", "state", "pci-hub");
const NOTES_PATH    = path.join(HUB_DIR, "poam-notes.json");
const SCHEDULE_PATH = path.join(HUB_DIR, "poam-schedule.json");
const REMARKS_PATH = path.join(HUB_DIR, "remarks.json");
fs.mkdirSync(HUB_DIR, { recursive: true });

function readJson<T>(p: string, def: T): T {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return def; }
}
function writeJson(p: string, v: unknown): void { fs.writeFileSync(p, JSON.stringify(v, null, 2)); }

// ── PCI DSS 4.0 Control Catalogue ────────────────────────────────────────────
// PCI Security Standards Council — Payment Card Industry Data Security Standard v4.0
// Requirements 1–12 with key sub-requirements

const CONTROLS: HubControl[] = [

  // ── Requirement 1: Install and Maintain Network Security Controls ──────────
  { id:"1.1", family:"R1", familyFull:"Network Security Controls", title:"Network Security Control Processes",              description:"Processes and mechanisms for installing and maintaining network security controls are defined and understood.",                     status:"MET",     mechanism:"Network security policies documented. NSC inventory maintained. CRTA-CR seals policy version.",                                                                             gpReceipt:"CRTA-CR",  artifact:"NSC policy document + network architecture diagram + CRTA-CR policy seal" },
  { id:"1.2", family:"R1", familyFull:"Network Security Controls", title:"Network Security Controls Configuration",         description:"Network security controls are configured and maintained.",                                                                        status:"MET",     mechanism:"Firewall rules reviewed quarterly. Deny-all default with explicit allow list. CRTA-CR on each rule-set change.",                                                            gpReceipt:"CRTA-CR",  artifact:"Firewall ruleset config + quarterly review log + CRTA-CR" },
  { id:"1.3", family:"R1", familyFull:"Network Security Controls", title:"Network Access to/from Cardholder Data Environment", description:"Network access to and from the cardholder data environment is restricted.",                                                    status:"MET",     mechanism:"CDE network segmented. CORS allowlist + SSRF guard enforce perimeter. VGA-CR on each external-boundary event.",                                                             gpReceipt:"VGA-CR",   artifact:"CDE segmentation diagram + CORS config + SSRF guard + VGA-CR" },
  { id:"1.4", family:"R1", familyFull:"Network Security Controls", title:"Network Connections Between Trusted/Untrusted Networks", description:"Network connections between trusted and untrusted networks are controlled.",                                                status:"MET",     mechanism:"DMZ architecture enforced. Bi-directional traffic inspection. CRTA-CR seals each topology change.",                                                                         gpReceipt:"CRTA-CR",  artifact:"Network topology diagram + DMZ config + CRTA-CR topology seal" },
  { id:"1.5", family:"R1", familyFull:"Network Security Controls", title:"Risks from Computing Devices that Connect to Both Untrusted Networks and CDE", description:"Risks to the CDE from computing devices able to connect to both untrusted networks and the CDE are mitigated.", status:"MET", mechanism:"Endpoint DLP + MDM enforced on all devices accessing CDE. Split-tunnel VPN prohibited. CRTA-CR on device posture checks.", gpReceipt:"CRTA-CR", artifact:"MDM config + split-tunnel prohibition policy + endpoint posture log + CRTA-CR" },

  // ── Requirement 2: Apply Secure Configurations ────────────────────────────
  { id:"2.1", family:"R2", familyFull:"Secure Configurations", title:"Secure Configuration Processes",                      description:"Processes and mechanisms for applying secure configurations to all system components are defined and understood.",                  status:"MET",     mechanism:"Hardening standards documented per CIS benchmarks. Configuration baseline enforced via IaC. CRTA-CR seals each baseline.",                                                  gpReceipt:"CRTA-CR",  artifact:"Hardening standard document + IaC config baseline + CRTA-CR" },
  { id:"2.2", family:"R2", familyFull:"Secure Configurations", title:"System Components Configured and Managed Securely",   description:"System components are configured and managed securely.",                                                                           status:"MET",     mechanism:"Default vendor credentials removed. Unnecessary services disabled. SAST scan verifies no hardcoded secrets. CRTA-CR.",                                                      gpReceipt:"CRTA-CR",  artifact:"Default-credential audit log + service inventory + SAST report + CRTA-CR" },
  { id:"2.3", family:"R2", familyFull:"Secure Configurations", title:"Wireless Environments Configured Securely",           description:"Wireless environments are configured and managed securely.",                                                                       status:"N/A",     mechanism:"No wireless access to CDE. Wireless prohibition policy documented. Out of scope for cloud-hosted SaaS.",                                                                     gpReceipt:"CRTA-CR",  artifact:"Wireless prohibition policy + scope limitation statement" },

  // ── Requirement 3: Protect Stored Account Data ────────────────────────────
  { id:"3.1", family:"R3", familyFull:"Account Data Storage Protection", title:"Account Data Storage Limited",              description:"Processes and mechanisms for protecting stored account data are defined and understood.",                                            status:"MET",     mechanism:"Data retention policy: no SAD stored post-authorization. Tokenization via Stripe. CRTA-CR seals data-flow diagram.",                                                         gpReceipt:"CRTA-CR",  artifact:"Data retention policy + tokenization config + data-flow diagram + CRTA-CR" },
  { id:"3.2", family:"R3", familyFull:"Account Data Storage Protection", title:"SAD Not Retained After Authorization",      description:"Sensitive Authentication Data (SAD) is not stored after authorization.",                                                           status:"MET",     mechanism:"No SAD ever written to logs or database. Stripe handles raw card data; GP never touches PAN/CVV. CRTA-CR on data boundary.",                                               gpReceipt:"CRTA-CR",  artifact:"Code audit confirming no SAD storage + Stripe tokenization receipt + CRTA-CR" },
  { id:"3.3", family:"R3", familyFull:"Account Data Storage Protection", title:"SAD Not Retained by Specific Electronic Commerce Systems", description:"SAD is not retained by e-commerce and MOTO systems after authorization.", status:"MET", mechanism:"MOTO/e-commerce flows use Stripe Checkout — GP never receives raw card data.", gpReceipt:"CRTA-CR", artifact:"Stripe Checkout integration config + data-flow audit + CRTA-CR" },
  { id:"3.4", family:"R3", familyFull:"Account Data Storage Protection", title:"PAN Protected Wherever Stored",             description:"PAN is secured wherever stored.",                                                                                                  status:"MET",     mechanism:"No PAN stored in GP systems. Stripe tokenization used exclusively. Storage audit confirms zero PAN in DB.",                                                                  gpReceipt:"CRTA-CR",  artifact:"Database column audit (zero PAN) + Stripe token audit + CRTA-CR" },
  { id:"3.5", family:"R3", familyFull:"Account Data Storage Protection", title:"PAN Secured with Cryptography",             description:"The PAN is secured with strong cryptography wherever it is stored.",                                                                status:"N/A",     mechanism:"PAN never stored. Stripe tokenization means PAN never reaches GP infrastructure.",                                                                                          gpReceipt:"CRTA-CR",  artifact:"Scope reduction statement — Stripe tokenization eliminates PAN storage requirement" },

  // ── Requirement 4: Protect Cardholder Data with Cryptography in Transit ───
  { id:"4.1", family:"R4", familyFull:"Cardholder Data Transmission Security", title:"Processes for Protecting Transmission of Cardholder Data", description:"Processes and mechanisms for protecting cardholder data during transmission over open public networks are defined.", status:"MET", mechanism:"Transmission security policy documented. TLS 1.3 enforced. CRTA-CR seals policy.", gpReceipt:"CRTA-CR", artifact:"Transmission security policy + TLS enforcement config + CRTA-CR" },
  { id:"4.2", family:"R4", familyFull:"Cardholder Data Transmission Security", title:"PAN Protected During Transmission",   description:"PAN is protected with strong cryptography during transmission over open public networks.",                                             status:"MET",     mechanism:"TLS 1.3 enforced on all API endpoints via Replit proxy. HSTS headers set. ML-KEM-768 PQC key encapsulation for future-proofing.", gpReceipt:"CRTA-CR", artifact:"TLS enforcement config + HSTS header config + ML-KEM-768 receipt" },

  // ── Requirement 5: Protect Against Malicious Software ────────────────────
  { id:"5.1", family:"R5", familyFull:"Malware Protection", title:"Malware Protection Processes",                           description:"Processes and mechanisms for protecting all systems against malware are defined and understood.",                                      status:"MET",     mechanism:"Anti-malware policy documented. CI/CD SAST + dependency audit on every build. OICDB-CR on each scan.",                                                                      gpReceipt:"OICDB-CR", artifact:"Anti-malware policy + SAST scan log + dependency audit + OICDB-CR" },
  { id:"5.2", family:"R5", familyFull:"Malware Protection", title:"Malware Attacks Prevented/Detected",                    description:"Malware attacks are prevented, or their impact is detected and addressed.",                                                          status:"MET",     mechanism:"SAST + pnpm audit on every CI build. Input sanitization middleware. CRTA-CR on scan cycle.",                                                                               gpReceipt:"CRTA-CR",  artifact:"SAST report + pnpm audit log + input sanitization middleware config + CRTA-CR" },
  { id:"5.3", family:"R5", familyFull:"Malware Protection", title:"Anti-Malware Mechanisms Actively Running",              description:"Anti-malware mechanisms and processes are active, maintained, and monitored.",                                                        status:"MET",     mechanism:"Automated SAST runs on every pull request and merge. Alerts configured for failed scans. OICDB-CR.",                                                                        gpReceipt:"OICDB-CR", artifact:"CI/CD pipeline config showing automated SAST + alert routing + OICDB-CR" },
  { id:"5.4", family:"R5", familyFull:"Malware Protection", title:"Phishing and Social Engineering Addressed",             description:"Phishing and related attacks are addressed.",                                                                                       status:"MET",     mechanism:"Security awareness training includes phishing simulation section. Simulated phishing campaigns documented. IAR-CR.",                                                         gpReceipt:"IAR-CR",   artifact:"Security awareness training record + phishing simulation log + IAR-CR" },

  // ── Requirement 6: Develop and Maintain Secure Systems ───────────────────
  { id:"6.1", family:"R6", familyFull:"Secure System Development", title:"Security Vulnerability Management Processes",     description:"Processes and mechanisms for protecting all system components from known vulnerabilities are defined and understood.",                  status:"MET",     mechanism:"Vulnerability management policy documented. pnpm audit + SAST on every build. OICDB-CR on each scan cycle.",                                                                 gpReceipt:"OICDB-CR", artifact:"Vulnerability management policy + pnpm audit log + OICDB-CR" },
  { id:"6.2", family:"R6", familyFull:"Secure System Development", title:"Bespoke Software Protected from Attack",          description:"Bespoke and custom software are protected from attacks.",                                                                           status:"MET",     mechanism:"OWASP Top 10 mitigations: input validation, output encoding, parameterised queries, CSRF, XSS CSP headers. CRTA-CR.",                                                        gpReceipt:"CRTA-CR",  artifact:"OWASP control implementation evidence + CSP header config + CRTA-CR" },
  { id:"6.3", family:"R6", familyFull:"Secure System Development", title:"Security Vulnerabilities Identified and Addressed", description:"Security vulnerabilities are identified and protected against.",                                                                status:"MET",     mechanism:"Critical CVEs patched within 30 days per SLA. SAST + dependency audit on every CI build. OICDB-CR on each patch cycle.",                                                    gpReceipt:"OICDB-CR", artifact:"CVE patch log + dependency audit + patching SLA document + OICDB-CR" },
  { id:"6.4", family:"R6", familyFull:"Secure System Development", title:"Public-Facing Web Applications Protected",        description:"Public-facing web applications are protected against attacks.",                                                                     status:"MET",     mechanism:"CORS allowlist + SSRF guard + rate limiting + input validation. Pen test conducted annually. VGA-CR on each boundary event.",                                               gpReceipt:"VGA-CR",   artifact:"Web application security config + pen test report + VGA-CR" },
  { id:"6.5", family:"R6", familyFull:"Secure System Development", title:"Changes to All System Components Managed Securely", description:"All security vulnerabilities are managed as follows.",                                                                          status:"MET",     mechanism:"ECO change order gate: dev → staging → production pipeline with security review at each gate. CRTA-CR on each approved change.",                                            gpReceipt:"CRTA-CR",  artifact:"ECO change order log + staging validation records + CRTA-CR" },

  // ── Requirement 7: Restrict Access to System Components ──────────────────
  { id:"7.1", family:"R7", familyFull:"Access Control", title:"Access Control Processes",                                  description:"Processes and mechanisms for restricting access to system components and cardholder data by business need to know are defined.",       status:"MET",     mechanism:"Access control policy documented. Role-based access tied to business function. Annual access review. CRTA-CR on policy.",                                                    gpReceipt:"CRTA-CR",  artifact:"Access control policy + role definition matrix + annual review log + CRTA-CR" },
  { id:"7.2", family:"R7", familyFull:"Access Control", title:"Access to System Components and Data is Appropriately Defined and Assigned", description:"Access to system components and data resources is appropriately defined and assigned.", status:"MET", mechanism:"Clerk RBAC enforces least-privilege. Role definitions documented. ACL-CR on every access assignment.", gpReceipt:"ACL-CR", artifact:"Clerk RBAC role config + role definition document + ACL-CR" },
  { id:"7.3", family:"R7", familyFull:"Access Control", title:"Access Control Systems are in Place",                       description:"Access to system components and data resources is managed via an access control system.",                                               status:"MET",     mechanism:"Clerk centralized IAM enforces all access decisions. requireAuth and requireAdmin middleware on every protected route. ACL-CR.",                                             gpReceipt:"ACL-CR",   artifact:"Clerk IAM config + middleware enforcement log + ACL-CR" },

  // ── Requirement 8: Identify Users and Authenticate Access ─────────────────
  { id:"8.1", family:"R8", familyFull:"User Identification & Authentication", title:"User Identification and Authentication Processes", description:"Processes and mechanisms for identifying and authenticating access to system components are defined and understood.", status:"MET", mechanism:"Identification and authentication policy documented. Clerk UUID-based unique user IDs. MFA enforced. CRTA-CR.", gpReceipt:"CRTA-CR", artifact:"Authentication policy + Clerk UUID policy + MFA enrollment log + CRTA-CR" },
  { id:"8.2", family:"R8", familyFull:"User Identification & Authentication", title:"Unique User IDs and Authentication Factors", description:"All users are assigned a unique ID before allowing them to access system components or cardholder data.", status:"MET", mechanism:"Clerk UUID-based user IDs are globally unique, non-reusable, non-shared. CRTA-CR on each provisioning event.", gpReceipt:"CRTA-CR", artifact:"Clerk user provisioning log + UUID uniqueness audit + CRTA-CR" },
  { id:"8.3", family:"R8", familyFull:"User Identification & Authentication", title:"Strong Authentication for Users and Administrators", description:"Strong authentication for users and administrators is established and managed.", status:"MET", mechanism:"Clerk MFA (TOTP) required for all admin accounts. Minimum 8-char passwords enforced by Clerk policy. CRTA-CR on each auth event.", gpReceipt:"CRTA-CR", artifact:"Clerk MFA config + password policy config + auth event log + CRTA-CR" },
  { id:"8.4", family:"R8", familyFull:"User Identification & Authentication", title:"MFA Implemented for CDE Access",       description:"Multi-factor authentication is implemented to secure access into the CDE.",                                                           status:"MET",     mechanism:"Clerk MFA enforced on all CDE-adjacent routes. Admin console MFA required. CRTA-CR on each MFA challenge.",                                                                 gpReceipt:"CRTA-CR",  artifact:"Clerk MFA enforcement config + admin access log + CRTA-CR" },
  { id:"8.5", family:"R8", familyFull:"User Identification & Authentication", title:"MFA Systems Not Susceptible to Replay", description:"Multi-factor authentication systems are not susceptible to replay attacks.", status:"MET", mechanism:"Clerk TOTP uses time-based one-time passwords with 30-second window. JWT tokens non-replayable (short TTL + revocation). CRTA-CR.", gpReceipt:"CRTA-CR", artifact:"Clerk TOTP config + JWT TTL config + token revocation log + CRTA-CR" },
  { id:"8.6", family:"R8", familyFull:"User Identification & Authentication", title:"Application and System Accounts Managed", description:"Use of application and system accounts and associated authentication factors is strictly managed.", status:"MET", mechanism:"Service accounts use rotating API keys. No shared credentials. Service account inventory maintained. ACL-CR on each key rotation.", gpReceipt:"ACL-CR", artifact:"Service account inventory + key rotation log + ACL-CR" },

  // ── Requirement 9: Restrict Physical Access ───────────────────────────────
  { id:"9.1", family:"R9", familyFull:"Physical Access Restrictions", title:"Physical Security Controls",                   description:"Processes and mechanisms for restricting physical access to cardholder data are defined and understood.",                            status:"N/A",     mechanism:"Cloud-hosted SaaS. Physical access controls inherited from Replit/cloud datacenter operator. Scope limitation documented.",                                                    gpReceipt:"CRTA-CR",  artifact:"Cloud operator physical security documentation + scope limitation statement" },
  { id:"9.2", family:"R9", familyFull:"Physical Access Restrictions", title:"Physical Access Controls for CDE",             description:"Physical access controls manage entry into facilities and systems containing cardholder data.",                                        status:"N/A",     mechanism:"Cloud-hosted; physical facility access is cloud operator responsibility. Out of scope for SaaS deployment.",                                                                  gpReceipt:"CRTA-CR",  artifact:"Cloud operator facility access documentation (inherited)" },
  { id:"9.4", family:"R9", familyFull:"Physical Access Restrictions", title:"POI Devices Protected from Tampering",         description:"Point of interaction (POI) devices are protected from tampering and substitution.",                                                    status:"N/A",     mechanism:"No physical POI devices used. Payment processed via Stripe online. No card-present transactions.",                                                                           gpReceipt:"CRTA-CR",  artifact:"Scope limitation statement — no physical POI devices" },
  { id:"9.5", family:"R9", familyFull:"Physical Access Restrictions", title:"Point-of-Sale Devices Managed",                description:"All point-of-sale devices are listed, accounted for, and protected from tampering.",                                                  status:"N/A",     mechanism:"No POS devices used. All transactions via Stripe online. CDE is entirely cloud-hosted.",                                                                                   gpReceipt:"CRTA-CR",  artifact:"Scope limitation statement — no POS devices" },

  // ── Requirement 10: Log and Monitor All Access ────────────────────────────
  { id:"10.1", family:"R10", familyFull:"Logging and Monitoring", title:"Audit Logging Processes",                          description:"Processes and mechanisms for logging and monitoring all access to system components and cardholder data are defined.",                 status:"MET",     mechanism:"Audit logging policy documented. Structured JSON audit log on all API routes. EVCC-CR on each log entry.",                                                                   gpReceipt:"EVCC-CR",  artifact:"Audit logging policy + structured log schema + EVCC-CR" },
  { id:"10.2", family:"R10", familyFull:"Logging and Monitoring", title:"Audit Logs Capture Required Data",                 description:"Audit logs capture all individual user access to cardholder data.",                                                                    status:"MET",     mechanism:"Every API request logged: timestamp, user ID, action, source IP, result code. HMAC-keyed log integrity. EVCC-CR per entry.",                                                gpReceipt:"EVCC-CR",  artifact:"Audit log schema documentation + EVCC-CR log receipt" },
  { id:"10.3", family:"R10", familyFull:"Logging and Monitoring", title:"Audit Logs Protected",                             description:"Audit logs are protected to prevent modifications.",                                                                                  status:"MET",     mechanism:"Append-only audit log table. HMAC keyed integrity (AU-3.3 pattern). EVCC-CR seals each write. Log tampering detection via chain break.",                                   gpReceipt:"EVCC-CR",  artifact:"Append-only table config + HMAC integrity implementation + EVCC-CR" },
  { id:"10.4", family:"R10", familyFull:"Logging and Monitoring", title:"User Activity Reviewed",                           description:"Audit logs are reviewed to identify anomalies or suspicious activity.",                                                               status:"MET",     mechanism:"OTComply continuous monitoring reviews audit logs for anomalies. Alert routing configured. OICDB-CR on each review cycle.",                                                   gpReceipt:"OICDB-CR", artifact:"OTComply anomaly detection report + alert routing config + OICDB-CR" },
  { id:"10.5", family:"R10", familyFull:"Logging and Monitoring", title:"Audit Logs Retained",                              description:"Retain audit log history for at least 12 months.",                                                                                   status:"MET",     mechanism:"Audit records retained 3 years in PostgreSQL. Annual export to object storage. Retention policy enforced. EVCC-CR.",                                                        gpReceipt:"EVCC-CR",  artifact:"Retention policy document + DB retention config + object storage export + EVCC-CR" },
  { id:"10.6", family:"R10", familyFull:"Logging and Monitoring", title:"Time Synchronization Mechanisms",                  description:"Time-synchronization technology supports consistent time settings across all systems.",                                                 status:"MET",     mechanism:"NTP synchronization via cloud provider infrastructure. All audit timestamps in UTC ISO-8601. CRTA-CR seals time sync config.",                                              gpReceipt:"CRTA-CR",  artifact:"NTP config + UTC timestamp policy + CRTA-CR" },
  { id:"10.7", family:"R10", familyFull:"Logging and Monitoring", title:"Failures of Critical Controls Detected",           description:"Failures of critical security controls are detected, reported, and responded to promptly.",                                            status:"MET",     mechanism:"Alerting configured for authentication failures, log gaps, and NSC rule changes. Incident response runbook covers control failure. CRTA-CR.", gpReceipt:"CRTA-CR", artifact:"Alert configuration + IR runbook section on control failure + CRTA-CR" },

  // ── Requirement 11: Test Security Regularly ───────────────────────────────
  { id:"11.1", family:"R11", familyFull:"Security Testing", title:"Security Testing Processes",                             description:"Processes and mechanisms for testing security of systems and networks are defined and understood.",                                    status:"MET",     mechanism:"Security testing policy documented. Annual penetration test + continuous SAST. CRTA-CR seals policy.",                                                                       gpReceipt:"CRTA-CR",  artifact:"Security testing policy + annual pen test schedule + CRTA-CR" },
  { id:"11.2", family:"R11", familyFull:"Security Testing", title:"Wireless Access Points Managed",                         description:"Wireless access points are identified and monitored.",                                                                              status:"N/A",     mechanism:"No wireless access to CDE. Cloud-hosted SaaS deployment. Wireless out of scope.",                                                                                          gpReceipt:"CRTA-CR",  artifact:"Wireless out-of-scope documentation" },
  { id:"11.3", family:"R11", familyFull:"Security Testing", title:"External and Internal Vulnerabilities Managed",          description:"External and internal vulnerabilities are regularly identified, prioritized, and addressed.",                                          status:"MET",     mechanism:"Quarterly vulnerability scans via OTComply + pnpm audit. Critical findings remediated within 30 days. OICDB-CR on each scan.",                                             gpReceipt:"OICDB-CR", artifact:"Vulnerability scan reports + remediation log + 30-day SLA evidence + OICDB-CR" },
  { id:"11.4", family:"R11", familyFull:"Security Testing", title:"Penetration Testing Performed",                          description:"External and internal penetration testing is regularly performed.",                                                                   status:"PARTIAL", mechanism:"Annual pen test policy established. Most recent pen test scheduled. Findings tracked in POA&M.",                                                                          gpReceipt:"CRTA-CR",  artifact:"Pen test policy + most recent pen test report — open items in POA&M" },
  { id:"11.5", family:"R11", familyFull:"Security Testing", title:"Network Intrusion Detected and Responded To",            description:"Network intrusions and unexpected file changes are detected and responded to.",                                                        status:"MET",     mechanism:"Structured audit log anomaly detection. Alert routing for unexpected access patterns. IR runbook covers intrusion scenarios. OICDB-CR.",                                    gpReceipt:"OICDB-CR", artifact:"Intrusion detection config + anomaly alert log + IR runbook + OICDB-CR" },
  { id:"11.6", family:"R11", familyFull:"Security Testing", title:"Unauthorized Changes on Payment Pages Detected",         description:"Unauthorized changes on payment pages are detected.",                                                                               status:"MET",     mechanism:"Payment page served via Stripe-hosted checkout — no GP-managed payment page. Stripe handles PCI-compliant payment page security.",                                          gpReceipt:"CRTA-CR",  artifact:"Stripe-hosted checkout config + scope limitation for payment page security" },

  // ── Requirement 12: Support Information Security with Organizational Policies
  { id:"12.1", family:"R12", familyFull:"Information Security Program", title:"Information Security Policy Maintained",     description:"A comprehensive information security policy that governs and provides direction for protection of the entity's information assets is known and current.", status:"MET", mechanism:"Information security policy documented, reviewed annually, approved by management. CRTA-CR seals each policy version.", gpReceipt:"CRTA-CR", artifact:"Information security policy document + annual review record + management approval + CRTA-CR" },
  { id:"12.2", family:"R12", familyFull:"Information Security Program", title:"Acceptable Use Policies Implemented",        description:"Acceptable use policies for end-user technologies are implemented.",                                                                  status:"MET",     mechanism:"Acceptable use policy documented and signed by all workforce. Annual re-acknowledgement required. GGAV-CR.",                                                                 gpReceipt:"GGAV-CR",  artifact:"Acceptable use policy + workforce acknowledgement log + GGAV-CR" },
  { id:"12.3", family:"R12", familyFull:"Information Security Program", title:"Cryptographic Key Management Policies",      description:"Cryptographic keys used to protect stored account data are secured.",                                                                 status:"MET",     mechanism:"Cryptographic key management policy documented. Keys stored in environment secrets manager. Rotation schedule enforced. CRTA-CR.",                                           gpReceipt:"CRTA-CR",  artifact:"Key management policy + secrets manager config + rotation log + CRTA-CR" },
  { id:"12.4", family:"R12", familyFull:"Information Security Program", title:"PCI DSS Compliance Managed",                 description:"PCI DSS compliance is managed.",                                                                                                    status:"MET",     mechanism:"Quarterly compliance reviews conducted by ISSO. This evidence hub provides live control status. CRTA-CR on each review.",                                                    gpReceipt:"CRTA-CR",  artifact:"Quarterly compliance review log + this evidence workbook + CRTA-CR" },
  { id:"12.5", family:"R12", familyFull:"Information Security Program", title:"PCI DSS Scope Documented and Validated",     description:"The entity's PCI DSS scope is documented and validated.",                                                                           status:"MET",     mechanism:"CDE scope document defines in-scope components. Scope validated at least annually and after significant changes. CRTA-CR.",                                                  gpReceipt:"CRTA-CR",  artifact:"CDE scope document + annual scope validation record + CRTA-CR" },
  { id:"12.6", family:"R12", familyFull:"Information Security Program", title:"Security Awareness Education Implemented",   description:"A formal security awareness program is implemented to make all personnel aware of the entity's information security policy and procedures.", status:"MET", mechanism:"Annual security awareness training program. PCI DSS-specific module included. Completion tracked. IAR-CR.", gpReceipt:"IAR-CR", artifact:"Security awareness training program + PCI DSS module + completion records + IAR-CR" },
  { id:"12.7", family:"R12", familyFull:"Information Security Program", title:"Personnel are Screened to Reduce Risks",     description:"Personnel with access to cardholder data are screened to minimize risks from insider threats.",                                          status:"MET",     mechanism:"Background checks conducted prior to access grant to CDE. Background check procedure documented. CRTA-CR.",                                                                  gpReceipt:"CRTA-CR",  artifact:"Background check procedure + background check records + CRTA-CR" },
  { id:"12.8", family:"R12", familyFull:"Information Security Program", title:"Risks from Third-Party Service Providers Managed", description:"Risks from third-party service providers with access to cardholder data or the CDE are managed.", status:"MET", mechanism:"Third-party risk assessment process. TPSP inventory maintained. PCI compliance attestation required from each TPSP. CRTA-CR.", gpReceipt:"CRTA-CR", artifact:"TPSP inventory + compliance attestation records + CRTA-CR" },
  { id:"12.9", family:"R12", familyFull:"Information Security Program", title:"Third-Party Service Providers Support Their Customers' PCI Compliance", description:"Third-party service providers support their customers' PCI DSS compliance.", status:"MET", mechanism:"Stripe (primary PSP) provides its own PCI DSS AoC. Replit infrastructure AoC obtained. AOC copies maintained on file.", gpReceipt:"CRTA-CR", artifact:"Stripe AoC document + Replit infrastructure AoC + CRTA-CR" },
  { id:"12.10", family:"R12", familyFull:"Information Security Program", title:"Suspected and Confirmed Incidents Responded to Immediately", description:"Suspected and confirmed security incidents that could impact the CDE are responded to immediately.", status:"MET", mechanism:"Incident response plan covers suspected and confirmed breaches of CDE. 24h containment target. Breach notification procedure. CRTA-CR.", gpReceipt:"CRTA-CR", artifact:"Incident response plan + breach notification procedure + CRTA-CR incident seal" },
];

// ── Hub endpoint helpers ───────────────────────────────────────────────────────

function buildFamilyStats() {
  const families = [...new Set(CONTROLS.map(c => c.family))];
  return families.map(f => {
    const fc = CONTROLS.filter(c => c.family === f);
    const na = fc.filter(c => c.status === "N/A").length;
    return {
      family: f, familyFull: fc[0]?.familyFull ?? f,
      total: fc.length,
      met:     fc.filter(c => c.status === "MET").length,
      partial: fc.filter(c => c.status === "PARTIAL").length,
      notMet:  fc.filter(c => c.status === "NOT_MET").length, na,
      score:   fc.length - na > 0
        ? Math.round((fc.filter(c => c.status === "MET").length / (fc.length - na)) * 100)
        : 100,
    };
  });
}

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/status", requireAuth, (_req, res) => {
  const na      = CONTROLS.filter(c => c.status === "N/A").length;
  const met     = CONTROLS.filter(c => c.status === "MET").length;
  const partial = CONTROLS.filter(c => c.status === "PARTIAL").length;
  const notMet  = CONTROLS.filter(c => c.status === "NOT_MET").length;
  const tot     = CONTROLS.length - na;
  const score   = tot > 0 ? Math.round((met / tot) * 100) : 100;
  const notes    = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const schedule = buildPoamSchedule(CONTROLS, readJson<Record<string, string>>(SCHEDULE_PATH, {}));
  writeJson(SCHEDULE_PATH, schedule);
  const overdueCount = derivePoamItems(CONTROLS, notes, schedule).filter(i => i.overdue).length;
  void writePostureSnapshot({ hubId: "pci-hub", score, met, partial, notMet, na, totalControls: CONTROLS.length, overdueCount });
  res.json({
    ok: true, framework: "PCI DSS 4.0", frameworkId: "PCI-DSS-4.0",
    version: "PCI SSC DSS v4.0 (March 2022)",
    totalControls: CONTROLS.length, met, partial, notMet, na, score, overdueCount,
    families: buildFamilyStats(),
  });
});

router.get("/controls", requireAuth, (_req, res) => {
  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  res.json({ ok: true, controls: CONTROLS.map(c => ({ ...c, remarks: remarks[c.id] ?? "" })) });
});

router.get("/poam", requireAuth, (_req, res) => {
  const notes    = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const schedule = readJson<Record<string, string>>(SCHEDULE_PATH, {});
  res.json({ ok: true, items: derivePoamItems(CONTROLS, notes, schedule) });
});

router.post("/poam/:id/note", requireAuth, (req, res) => {
  const { text } = req.body as { text?: string };
  if (!text) return void res.status(400).json({ error: "text required" });
  const notes = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const noteId = req.params["id"] as string;
  notes[noteId] = [...(notes[noteId] ?? []), `${new Date().toISOString()} — ${text}`];
  writeJson(NOTES_PATH, notes);
  res.json({ ok: true });
});

router.get("/export/poam.xlsx", requireAuth, async (_req, res) => {
  const notes    = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const schedule = readJson<Record<string, string>>(SCHEDULE_PATH, {});
  const wb = buildPoamWorkbook({ frameworkName: "PCI DSS 4.0", frameworkId: "PCI-DSS-4.0", controls: CONTROLS, notes, schedule });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-pci-dss-poam-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

router.get("/export/evidence.xlsx", requireAuth, async (_req, res) => {
  const wb = buildEvidenceWorkbook({ frameworkName: "PCI DSS 4.0", frameworkId: "PCI-DSS-4.0", controls: CONTROLS });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-pci-dss-evidence-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

export default router;
