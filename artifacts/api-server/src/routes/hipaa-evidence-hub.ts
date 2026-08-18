/**
 * HIPAA Evidence Hub
 *
 * GET  /api/hipaa-hub/status
 * GET  /api/hipaa-hub/controls
 * GET  /api/hipaa-hub/poam
 * POST /api/hipaa-hub/poam/:id/note
 * GET  /api/hipaa-hub/export/poam.xlsx
 * GET  /api/hipaa-hub/export/evidence.xlsx
 */

import { Router } from "express";
import { requireAuth } from "../middleware/security.js";
import { buildPoamWorkbook, buildEvidenceWorkbook, derivePoamItems, buildPoamSchedule, type HubControl } from "../services/evidenceHubEngine.js";
import { writePostureSnapshot } from "./evidence-hub-trend.js";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";

const router = Router();

const HUB_DIR     = path.join(os.homedir(), ".local", "state", "hipaa-hub");
const NOTES_PATH    = path.join(HUB_DIR, "poam-notes.json");
const SCHEDULE_PATH = path.join(HUB_DIR, "poam-schedule.json");
const REMARKS_PATH = path.join(HUB_DIR, "remarks.json");
fs.mkdirSync(HUB_DIR, { recursive: true });

function readJson<T>(p: string, def: T): T {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return def; }
}
function writeJson(p: string, v: unknown): void { fs.writeFileSync(p, JSON.stringify(v, null, 2)); }

// ── HIPAA Security Rule control catalogue ─────────────────────────────────────
// 45 CFR Part 164 Subpart C — Administrative, Physical, Technical Safeguards

const CONTROLS: HubControl[] = [
  // ── Administrative Safeguards §164.308 ──────────────────────────────────────
  { id:"§164.308(a)(1)(i)",   family:"ADM", familyFull:"Administrative Safeguards", title:"Security Management Process — Risk Analysis",          description:"Conduct an accurate and thorough assessment of the potential risks and vulnerabilities to the confidentiality, integrity, and availability of ePHI.",                   status:"MET",     mechanism:"Annual risk assessment via FAM-ATO framework. CRTA-CR seals each risk assessment package.", gpReceipt:"CRTA-CR", artifact:"Risk assessment report + CRTA-CR risk assessment seal" },
  { id:"§164.308(a)(1)(ii)",  family:"ADM", familyFull:"Administrative Safeguards", title:"Security Management Process — Risk Management",         description:"Implement security measures sufficient to reduce risks and vulnerabilities to a reasonable and appropriate level.",                                                   status:"MET",     mechanism:"Risk register with tracked mitigations. OTComply continuous monitoring. OICDB-CR receipts each mitigation cycle.", gpReceipt:"OICDB-CR", artifact:"Risk register + mitigation log + OICDB-CR receipt" },
  { id:"§164.308(a)(1)(iii)", family:"ADM", familyFull:"Administrative Safeguards", title:"Security Management Process — Sanction Policy",         description:"Apply appropriate sanctions against workforce members who fail to comply with the security policies.",                                                                  status:"MET",     mechanism:"Acceptable Use Policy includes sanction provisions. HR procedure documented. CRTA-CR seals policy version.", gpReceipt:"CRTA-CR", artifact:"Sanction policy document + CRTA-CR policy seal" },
  { id:"§164.308(a)(1)(iv)",  family:"ADM", familyFull:"Administrative Safeguards", title:"Security Management Process — Information System Activity Review", description:"Implement procedures to regularly review records of information system activity.",                                                                              status:"MET",     mechanism:"Structured audit log reviewed via OTComply weekly. OICDB-CR documents each review cycle.", gpReceipt:"OICDB-CR", artifact:"OTComply audit review report + OICDB-CR review receipt" },
  { id:"§164.308(a)(2)",      family:"ADM", familyFull:"Administrative Safeguards", title:"Assigned Security Responsibility",                       description:"Identify the security official who is responsible for the development and implementation of the policies and procedures.",                                           status:"MET",     mechanism:"HIPAA Security Officer designated. Documented in organizational policy. CRTA-CR seals the designation record.", gpReceipt:"CRTA-CR", artifact:"Security Officer designation document + CRTA-CR" },
  { id:"§164.308(a)(3)(i)",   family:"ADM", familyFull:"Administrative Safeguards", title:"Workforce Security — Authorization and Supervision",     description:"Implement procedures for the authorization and supervision of workforce members who work with ePHI.",                                                                status:"MET",     mechanism:"Clerk RBAC controls ePHI access. Role assignments require manager approval. ACL-CR on each authorization event.", gpReceipt:"ACL-CR",  artifact:"Clerk role assignment log + manager approval record + ACL-CR" },
  { id:"§164.308(a)(3)(ii)",  family:"ADM", familyFull:"Administrative Safeguards", title:"Workforce Security — Clearance Procedure",               description:"Implement procedures to determine that workforce member access to ePHI is appropriate.",                                                                          status:"MET",     mechanism:"Background check and role-appropriateness review prior to access grant. ACL-CR binds access to approval record.", gpReceipt:"ACL-CR",  artifact:"Access clearance procedure + background check log + ACL-CR" },
  { id:"§164.308(a)(3)(iii)", family:"ADM", familyFull:"Administrative Safeguards", title:"Workforce Security — Termination Procedures",            description:"Implement procedures for terminating access to ePHI when employment ends.",                                                                                        status:"MET",     mechanism:"Automated Clerk account deactivation on HR termination signal. Access removed within 24h. ACL-CR seals termination event.", gpReceipt:"ACL-CR",  artifact:"Termination workflow automation + ACL-CR access revocation receipt" },
  { id:"§164.308(a)(4)(i)",   family:"ADM", familyFull:"Administrative Safeguards", title:"Information Access Management — Isolating Healthcare Clearinghouse", description:"Create policies to protect ePHI from broader clearinghouse functions.",                                                                              status:"N/A",     mechanism:"Platform is not a healthcare clearinghouse. Control inherited/not applicable.",            gpReceipt:"CRTA-CR", artifact:"N/A — clearinghouse control not applicable to platform" },
  { id:"§164.308(a)(4)(ii)",  family:"ADM", familyFull:"Administrative Safeguards", title:"Information Access Management — Access Authorization",   description:"Implement policies for granting access to ePHI.",                                                                                                                  status:"MET",     mechanism:"Clerk RBAC with role-based ePHI access policies. Access granted on least-privilege basis. ACL-CR on each grant.", gpReceipt:"ACL-CR",  artifact:"ePHI access policy + Clerk role config + ACL-CR access receipt" },
  { id:"§164.308(a)(5)(i)",   family:"ADM", familyFull:"Administrative Safeguards", title:"Security Awareness and Training — Awareness Program",    description:"Implement a security awareness and training program for all workforce members.",                                                                                  status:"MET",     mechanism:"Annual HIPAA security training via SpiderClaw training module. MIA-CR seals training content accuracy.", gpReceipt:"MIA-CR",  artifact:"Annual training completion records + MIA-CR training content receipt" },
  { id:"§164.308(a)(5)(ii)",  family:"ADM", familyFull:"Administrative Safeguards", title:"Security Awareness and Training — Malicious Software",   description:"Implement protection from, and training in, detecting malicious software.",                                                                                        status:"MET",     mechanism:"SAST + dependency audit on every CI build. Security awareness training includes phishing/malware section. OICDB-CR.", gpReceipt:"OICDB-CR", artifact:"SAST scan log + security training record + OICDB-CR" },
  { id:"§164.308(a)(5)(iii)", family:"ADM", familyFull:"Administrative Safeguards", title:"Security Awareness and Training — Log-in Monitoring",    description:"Implement training in detecting and reporting unauthorized access.",                                                                                            status:"MET",     mechanism:"Workforce trained to report suspicious logins. Audit log monitoring procedure documented.", gpReceipt:"CRTA-CR", artifact:"Login monitoring training record + suspicious login report procedure" },
  { id:"§164.308(a)(6)(i)",   family:"ADM", familyFull:"Administrative Safeguards", title:"Security Incident Procedures — Response and Reporting",  description:"Implement policies and procedures to address security incidents.",                                                                                              status:"MET",     mechanism:"IR runbook covers ePHI breach scenarios. Breach notification procedures follow HIPAA 45 CFR §164.400. CRTA-CR seals each incident.", gpReceipt:"CRTA-CR", artifact:"IR runbook + breach notification procedure + CRTA-CR incident seal" },
  { id:"§164.308(a)(7)(i)",   family:"ADM", familyFull:"Administrative Safeguards", title:"Contingency Plan — Data Backup Plan",                    description:"Establish and implement procedures to create and maintain retrievable exact copies of ePHI.",                                                                   status:"MET",     mechanism:"PostgreSQL automated daily backups. Object storage versioning. CRTA-CR seals each backup completion event.", gpReceipt:"CRTA-CR", artifact:"Backup schedule config + backup completion CRTA-CR receipt" },
  { id:"§164.308(a)(7)(ii)",  family:"ADM", familyFull:"Administrative Safeguards", title:"Contingency Plan — Disaster Recovery Plan",              description:"Establish and implement procedures to restore loss of data.",                                                                                                    status:"PARTIAL", mechanism:"Recovery runbook documented with RTO 4h / RPO 1h. DR failover test not yet conducted.", gpReceipt:"CRTA-CR", artifact:"DR runbook + RTO/RPO targets — DR test POAM open" },
  { id:"§164.308(a)(7)(iii)", family:"ADM", familyFull:"Administrative Safeguards", title:"Contingency Plan — Emergency Mode Operation",             description:"Establish procedures to enable operation in emergency mode.",                                                                                                  status:"PARTIAL", mechanism:"Emergency mode procedures included in runbook. Multi-region deployment not yet implemented.", gpReceipt:"CRTA-CR", artifact:"Emergency mode procedure + runbook — multi-region POAM open" },
  { id:"§164.308(a)(8)",      family:"ADM", familyFull:"Administrative Safeguards", title:"Evaluation",                                              description:"Perform a periodic technical and nontechnical evaluation of the security plan.",                                                                                 status:"PARTIAL", mechanism:"Initial evaluation complete. Annual re-evaluation cadence not yet formalized.", gpReceipt:"CRTA-CR", artifact:"Initial evaluation report + CRTA-CR — annual cadence POAM open" },
  { id:"§164.308(b)",         family:"ADM", familyFull:"Administrative Safeguards", title:"Business Associate Contracts",                            description:"Obtain satisfactory assurances from business associates that ePHI will be appropriately safeguarded.",                                                            status:"MET",     mechanism:"BAA templates in Legal repository. CRTA-CR seals each executed BAA. BAA compliance tracked in vendor registry.", gpReceipt:"CRTA-CR", artifact:"Executed BAA document + BAA registry + CRTA-CR BAA seal" },
  // ── Physical Safeguards §164.310 ────────────────────────────────────────────
  { id:"§164.310(a)(1)",      family:"PHY", familyFull:"Physical Safeguards", title:"Facility Access Controls — Contingency Operations",    description:"Establish and implement procedures to allow facility access in support of restoration activities.",                                                                  status:"N/A",     mechanism:"Cloud-hosted; facility access controls inherited from Replit/cloud datacenter operator.",  gpReceipt:"CRTA-CR", artifact:"Cloud operator facility access documentation (inherited)" },
  { id:"§164.310(a)(2)",      family:"PHY", familyFull:"Physical Safeguards", title:"Facility Access Controls — Facility Security Plan",   description:"Implement policies and procedures to safeguard the facility and equipment therein from unauthorized physical access, tampering, and theft.",                           status:"N/A",     mechanism:"Cloud-hosted; facility security plan inherited from cloud operator.",                     gpReceipt:"CRTA-CR", artifact:"Cloud operator facility security plan (inherited)" },
  { id:"§164.310(a)(3)",      family:"PHY", familyFull:"Physical Safeguards", title:"Facility Access Controls — Access Control & Validation", description:"Implement procedures to control and validate a person's access to facilities based on their role.",                                                                status:"N/A",     mechanism:"Cloud-hosted; visitor control inherited from cloud datacenter operator.",                 gpReceipt:"CRTA-CR", artifact:"Cloud operator access validation documentation (inherited)" },
  { id:"§164.310(b)",         family:"PHY", familyFull:"Physical Safeguards", title:"Workstation Use",                                      description:"Implement policies specifying proper functions, manner of use, and physical attributes of workstations accessing ePHI.",                                               status:"MET",     mechanism:"Workstation policy documented. Endpoint DLP configured. Remote wipe capability via MDM. CRTA-CR seals policy.", gpReceipt:"CRTA-CR", artifact:"Workstation use policy + MDM config + CRTA-CR policy seal" },
  { id:"§164.310(c)",         family:"PHY", familyFull:"Physical Safeguards", title:"Workstation Security",                                 description:"Implement physical safeguards for workstations that access ePHI.",                                                                                                    status:"MET",     mechanism:"Clear desk policy enforced. Screen lock on 5-min idle. Policy documented and acknowledged by all workforce.", gpReceipt:"CRTA-CR", artifact:"Clear desk policy + screen lock config + workforce acknowledgement log" },
  { id:"§164.310(d)(1)",      family:"PHY", familyFull:"Physical Safeguards", title:"Device and Media Controls — Disposal",                 description:"Implement policies for the final disposal of ePHI, and the hardware or electronic media on which it is stored.",                                                       status:"MET",     mechanism:"Digital shredding procedure for decommissioned storage. Certificate of destruction required. CRTA-CR seals disposal event.", gpReceipt:"CRTA-CR", artifact:"Disposal procedure + certificate of destruction log + CRTA-CR" },
  { id:"§164.310(d)(2)",      family:"PHY", familyFull:"Physical Safeguards", title:"Device and Media Controls — Media Reuse",              description:"Implement procedures for removal of ePHI from electronic media before they are reused.",                                                                               status:"N/A",     mechanism:"Cloud-hosted SaaS; physical media reuse is the cloud operator's responsibility.",         gpReceipt:"CRTA-CR", artifact:"Cloud operator media reuse policy (inherited)" },
  // ── Technical Safeguards §164.312 ───────────────────────────────────────────
  { id:"§164.312(a)(1)",      family:"TECH", familyFull:"Technical Safeguards", title:"Access Control — Unique User Identification",         description:"Assign a unique name and/or number for identifying and tracking user identity.",                                                                                       status:"MET",     mechanism:"Clerk UUID-based user IDs are globally unique and non-reusable. Never reassigned on account deletion.", gpReceipt:"CRTA-CR", artifact:"Clerk UUID policy + identifier audit log + CRTA-CR" },
  { id:"§164.312(a)(2)",      family:"TECH", familyFull:"Technical Safeguards", title:"Access Control — Emergency Access Procedure",         description:"Establish and implement procedures for obtaining necessary ePHI during an emergency.",                                                                                 status:"MET",     mechanism:"Emergency access procedure documented; break-glass admin account with audit trail. CRTA-CR on each emergency access event.", gpReceipt:"CRTA-CR", artifact:"Emergency access procedure + break-glass audit log + CRTA-CR" },
  { id:"§164.312(a)(3)",      family:"TECH", familyFull:"Technical Safeguards", title:"Access Control — Automatic Logoff",                   description:"Implement electronic procedures that terminate a session after a predetermined time of inactivity.",                                                                  status:"MET",     mechanism:"Clerk JWT expiry enforces 30-min idle session termination. Client-side idle detection triggers logout.", gpReceipt:"CRTA-CR", artifact:"Clerk session config + idle-timeout policy document" },
  { id:"§164.312(a)(4)",      family:"TECH", familyFull:"Technical Safeguards", title:"Access Control — Encryption and Decryption",          description:"Implement a mechanism to encrypt and decrypt ePHI.",                                                                                                                status:"MET",     mechanism:"AES-256-GCM at rest (Replit object storage), TLS 1.3 in transit. ML-KEM-768 PQC key encapsulation.", gpReceipt:"CRTA-CR", artifact:"Encryption config + TLS enforcement + ML-KEM-768 receipt" },
  { id:"§164.312(b)",         family:"TECH", familyFull:"Technical Safeguards", title:"Audit Controls",                                      description:"Implement hardware, software, and/or procedural mechanisms that record and examine activity in information systems that contain or use ePHI.",                      status:"MET",     mechanism:"HMAC-keyed structured audit log on all ePHI-adjacent endpoints. EVCC-CR per event. Append-only table.", gpReceipt:"EVCC-CR", artifact:"HMAC audit log schema + EVCC-CR event receipt + append-only policy" },
  { id:"§164.312(c)(1)",      family:"TECH", familyFull:"Technical Safeguards", title:"Integrity — Authentication Mechanism",                description:"Implement electronic mechanisms to corroborate that ePHI has not been altered or destroyed in an unauthorized manner.",                                                    status:"MET",     mechanism:"CRTA Merkle chain seals ePHI records. SHA-256 hash bound to each record. HMAC protects audit log integrity.", gpReceipt:"CRTA-CR", artifact:"CRTA Merkle chain receipt + SHA-256 record hash + HMAC audit integrity" },
  { id:"§164.312(d)",         family:"TECH", familyFull:"Technical Safeguards", title:"Person or Entity Authentication",                     description:"Implement procedures to verify that a person or entity seeking access to ePHI is the one claimed.",                                                                  status:"MET",     mechanism:"Clerk multi-factor authentication (TOTP). JWT bearer token + session validation. CRTA-CR on each auth event.", gpReceipt:"CRTA-CR", artifact:"Clerk MFA config + JWT validation config + CRTA-CR auth receipt" },
  { id:"§164.312(e)(1)",      family:"TECH", familyFull:"Technical Safeguards", title:"Transmission Security — Integrity Controls",          description:"Implement security measures to ensure that electronically transmitted ePHI is not improperly modified without detection.",                                              status:"MET",     mechanism:"TLS 1.3 message integrity + HMAC on API payloads. CRTA chain anchors transmission integrity.", gpReceipt:"CRTA-CR", artifact:"TLS integrity config + HMAC payload audit + CRTA-CR transmission receipt" },
  { id:"§164.312(e)(2)",      family:"TECH", familyFull:"Technical Safeguards", title:"Transmission Security — Encryption",                  description:"Implement a mechanism to encrypt ePHI in transit.",                                                                                                                status:"MET",     mechanism:"TLS 1.3 enforced on all API endpoints via Replit proxy. No plaintext ePHI transmission permitted.", gpReceipt:"CRTA-CR", artifact:"TLS enforcement config + Replit proxy TLS documentation" },
  // ── Organizational Requirements §164.314 ─────────────────────────────────────
  { id:"§164.314(a)",         family:"ORG",  familyFull:"Organizational Requirements", title:"Business Associate Contracts — Compliance",     description:"A covered entity must obtain satisfactory assurances from its business associate that it will appropriately safeguard ePHI.",                                        status:"MET",     mechanism:"BAA execution required before any ePHI sharing. BAA compliance tracker maintained. CRTA-CR on each BAA.", gpReceipt:"CRTA-CR", artifact:"BAA tracker + executed BAA documents + CRTA-CR BAA seals" },
  // ── Policies and Procedures §164.316 ─────────────────────────────────────────
  { id:"§164.316(a)",         family:"POL",  familyFull:"Policies and Procedures", title:"Policies and Procedures",                          description:"Implement reasonable and appropriate policies and procedures to comply with the standards, implementation specifications, or other requirements of the Security Rule.",   status:"MET",     mechanism:"HIPAA Security policies documented and CM-Vault managed. CRTA-CR seals each policy version. Annual review cycle.", gpReceipt:"CRTA-CR", artifact:"HIPAA Security policy set + CM-Vault version history + CRTA-CR" },
  { id:"§164.316(b)",         family:"POL",  familyFull:"Policies and Procedures", title:"Documentation — Retention",                        description:"Retain required documentation for 6 years from date of creation or last effective date.",                                                                           status:"MET",     mechanism:"Document retention policy enforced: 6-year minimum for all HIPAA security documentation. CRTA-CR seals retention schedule.", gpReceipt:"CRTA-CR", artifact:"Document retention policy + retention schedule + CRTA-CR" },
];

// ── Endpoints (identical pattern to FedRAMP hub) ──────────────────────────────

router.get("/status", requireAuth, (req, res) => {
  const families = [...new Set(CONTROLS.map(c => c.family))];
  const familyStats = families.map(f => {
    const fc = CONTROLS.filter(c => c.family === f);
    const na  = fc.filter(c => c.status === "N/A").length;
    return {
      family: f, familyFull: fc[0].familyFull,
      total: fc.length,
      met:     fc.filter(c => c.status === "MET").length,
      partial: fc.filter(c => c.status === "PARTIAL").length,
      notMet:  fc.filter(c => c.status === "NOT_MET").length, na,
      score:   fc.length - na > 0
        ? Math.round((fc.filter(c => c.status === "MET").length / (fc.length - na)) * 100)
        : 100,
    };
  });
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
  void writePostureSnapshot({ hubId: "hipaa-hub", score, met, partial, notMet, na, totalControls: CONTROLS.length, overdueCount });
  res.json({ ok: true, framework: "HIPAA Security Rule", frameworkId: "HIPAA", version: "45 CFR Part 164 Subpart C",
    totalControls: CONTROLS.length, met, partial, notMet, na, score, overdueCount, families: familyStats });
});

router.get("/controls", requireAuth, (req, res) => {
  const remarks = readJson<Record<string,string>>(REMARKS_PATH, {});
  res.json({ ok: true, controls: CONTROLS.map(c => ({ ...c, remarks: remarks[c.id] ?? "" })) });
});

router.get("/poam", requireAuth, (req, res) => {
  const notes    = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const schedule = readJson<Record<string, string>>(SCHEDULE_PATH, {});
  res.json({ ok: true, items: derivePoamItems(CONTROLS, notes, schedule) });
});

router.post("/poam/:id/note", requireAuth, (req, res) => {
  const { text } = req.body as { text?: string };
  if (!text) return void res.status(400).json({ error: "text required" });
  const noteId = req.params["id"] as string;
  const notes  = readJson<Record<string, string[]>>(NOTES_PATH, {});
  notes[noteId] = [...(notes[noteId] ?? []), `${new Date().toISOString()} — ${text}`];
  writeJson(NOTES_PATH, notes);
  res.json({ ok: true });
});

router.get("/export/poam.xlsx", requireAuth, async (req, res) => {
  const notes    = readJson<Record<string, string[]>>(NOTES_PATH, {});
  const schedule = readJson<Record<string, string>>(SCHEDULE_PATH, {});
  const wb = buildPoamWorkbook({ frameworkName: "HIPAA Security Rule", frameworkId: "HIPAA", controls: CONTROLS, notes, schedule });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-hipaa-poam-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

router.get("/export/evidence.xlsx", requireAuth, async (req, res) => {
  const wb = buildEvidenceWorkbook({ frameworkName: "HIPAA Security Rule", controls: CONTROLS });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-hipaa-evidence-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

export default router;
