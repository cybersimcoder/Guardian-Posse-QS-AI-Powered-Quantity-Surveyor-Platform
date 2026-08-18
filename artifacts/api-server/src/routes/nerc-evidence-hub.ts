/**
 * NERC CIP Evidence Hub
 *
 * GET  /api/nerc-hub/status
 * GET  /api/nerc-hub/controls
 * GET  /api/nerc-hub/poam
 * POST /api/nerc-hub/poam/:id/note
 * GET  /api/nerc-hub/export/poam.xlsx
 * GET  /api/nerc-hub/export/evidence.xlsx
 */

import { Router } from "express";
import { requireAuth } from "../middleware/security.js";
import { buildPoamWorkbook, buildEvidenceWorkbook, derivePoamItems, buildPoamSchedule, type HubControl } from "../services/evidenceHubEngine.js";
import { writePostureSnapshot } from "./evidence-hub-trend.js";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";

const router = Router();

const HUB_DIR     = path.join(os.homedir(), ".local", "state", "nerc-hub");
const NOTES_PATH    = path.join(HUB_DIR, "poam-notes.json");
const SCHEDULE_PATH = path.join(HUB_DIR, "poam-schedule.json");
const REMARKS_PATH = path.join(HUB_DIR, "remarks.json");
fs.mkdirSync(HUB_DIR, { recursive: true });

function readJson<T>(p: string, def: T): T {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return def; }
}
function writeJson(p: string, v: unknown): void { fs.writeFileSync(p, JSON.stringify(v, null, 2)); }

// ── NERC CIP control catalogue (CIP-002 through CIP-013 + CIP-014) ───────────

const CONTROLS: HubControl[] = [
  // ── CIP-002 BES Cyber System Categorization ──────────────────────────────────
  { id:"CIP-002-5.1a R1", family:"CIP-002", familyFull:"BES Cyber System Categorization", title:"BES Cyber System Identification",           description:"Each Responsible Entity shall implement a process that considers each of the systems and facilities for impact categorization.",                         status:"MET",     mechanism:"ACL-CR binds every BES Cyber System to its categorization decision. Reviewed annually and signed via GGAV-CR.", gpReceipt:"ACL-CR",  artifact:"BES Cyber System inventory + ACL-CR categorization receipt + GGAV-CR senior-manager sign-off" },
  { id:"CIP-002-5.1a R2", family:"CIP-002", familyFull:"BES Cyber System Categorization", title:"BES Cyber Asset Review",                    description:"Annual review of identified BES Cyber Systems and associated BES Cyber Assets.",                                                                         status:"MET",     mechanism:"CRTA-CR closes the annual review. Every change triggers a new CRTA-CR sealing the updated inventory.",       gpReceipt:"CRTA-CR", artifact:"Annual BES Cyber Asset review record + CRTA-CR inventory seal" },
  // ── CIP-003 Security Management Controls ─────────────────────────────────────
  { id:"CIP-003-8 R1",    family:"CIP-003", familyFull:"Security Management Controls",    title:"Senior Manager Approval",                   description:"Senior Manager or delegate approval for cybersecurity policies.",                                                                                      status:"MET",     mechanism:"GGAV-CR (AI Governer attestation) documents senior manager approval. Gov^rnd co-signature cryptographically bound.", gpReceipt:"GGAV-CR", artifact:"Gov^rnd senior manager approval chain + GGAV-CR attestation receipt" },
  { id:"CIP-003-8 R2",    family:"CIP-003", familyFull:"Security Management Controls",    title:"Delegations Documentation",                 description:"Document delegations of authority for cybersecurity roles.",                                                                                            status:"MET",     mechanism:"CRTA-CR seals all delegation-of-authority documents. CM-Vault managed, 15-month review cycle.",               gpReceipt:"CRTA-CR", artifact:"Delegation-of-authority documents + CRTA-CR version-controlled seal" },
  { id:"CIP-003-8 R4",    family:"CIP-003", familyFull:"Security Management Controls",    title:"Physical I/O Port Control",                 description:"Physical port security controls on BES Cyber Systems.",                                                                                                status:"MET",     mechanism:"VGB-CR (VeriGate Gate B) validates physical port configurations match policy on every Pi node heartbeat.",     gpReceipt:"VGB-CR",  artifact:"Pi node port configuration audit + VGB-CR heartbeat receipt" },
  { id:"CIP-003-8 R6",    family:"CIP-003", familyFull:"Security Management Controls",    title:"Policy Review",                             description:"Review and approval of all NERC CIP policies every 15 months.",                                                                                         status:"MET",     mechanism:"All NERC CIP policies CM-Vault managed. Annual review produces new CRTA-CR sealing the reviewed policy version.", gpReceipt:"CRTA-CR", artifact:"CIP policy review record + CRTA-CR policy seal" },
  // ── CIP-004 Personnel & Training ─────────────────────────────────────────────
  { id:"CIP-004-6 R1",    family:"CIP-004", familyFull:"Personnel & Training",            title:"Security Awareness Program",                description:"Annual security awareness program for all personnel with BES Cyber System access.",                                                                        status:"MET",     mechanism:"MIA-CR monitors AI-assisted training content accuracy. Annual awareness program CRTA-CR sealed.",             gpReceipt:"MIA-CR",  artifact:"Annual security awareness program record + MIA-CR content receipt" },
  { id:"CIP-004-6 R2",    family:"CIP-004", familyFull:"Personnel & Training",            title:"Personnel Training",                        description:"Cybersecurity training before granting access to BES Cyber Systems.",                                                                                     status:"MET",     mechanism:"IAR-CR documents training completion. Training records CM-Vault archived with individual completion receipts.", gpReceipt:"IAR-CR",  artifact:"Individual training completion records + IAR-CR attestation receipt" },
  { id:"CIP-004-6 R3",    family:"CIP-004", familyFull:"Personnel & Training",            title:"Personnel Risk Assessment",                 description:"Personnel risk assessment (background check) before unescorted physical or logical access.",                                                               status:"MET",     mechanism:"ACL-CR binds background check outcomes to access decisions. Records CRTA-CR sealed per CIP-004.", gpReceipt:"ACL-CR",  artifact:"Personnel risk assessment record + ACL-CR access-decision binding" },
  { id:"CIP-004-6 R4",    family:"CIP-004", familyFull:"Personnel & Training",            title:"Access Management",                         description:"Maintain list of personnel with authorized electronic access to BES Cyber Systems.",                                                                        status:"MET",     mechanism:"ACL-CR documents all access grants and revocations. Quarterly access reviews automated by OTComply.", gpReceipt:"ACL-CR",  artifact:"Access grant/revocation log + OICDB-CR quarterly review receipt" },
  { id:"CIP-004-6 R5",    family:"CIP-004", familyFull:"Personnel & Training",            title:"Termination Actions",                        description:"Revoke access within 24 hours of termination.",                                                                                                          status:"MET",     mechanism:"Automated Clerk account deactivation on HR signal. Access removed within 24h. ACL-CR seals termination event.", gpReceipt:"ACL-CR",  artifact:"Termination automation log + ACL-CR access revocation receipt" },
  // ── CIP-005 Electronic Security Perimeter ────────────────────────────────────
  { id:"CIP-005-7 R1",    family:"CIP-005", familyFull:"Electronic Security Perimeter",   title:"Electronic Security Perimeter",             description:"Document all applicable BES Cyber System Electronic Security Perimeters.",                                                                                  status:"MET",     mechanism:"ESP documented in network diagram. VGA-CR validates all ingress/egress at the perimeter on each posture cycle.", gpReceipt:"VGA-CR",  artifact:"Network diagram + ESP documentation + VGA-CR perimeter receipt" },
  { id:"CIP-005-7 R2",    family:"CIP-005", familyFull:"Electronic Security Perimeter",   title:"Interactive Remote Access Management",      description:"Implement and document controls for all Interactive Remote Access into the ESP.",                                                                          status:"MET",     mechanism:"SpiderClaw mTLS relay is sole remote access path into ESP. SC2VG-CR receipt binds every remote session.", gpReceipt:"SC2VG-CR", artifact:"SpiderClaw V2 relay session log + mTLS cert audit + SC2VG-CR" },
  // ── CIP-006 Physical Security ─────────────────────────────────────────────────
  { id:"CIP-006-6 R1",    family:"CIP-006", familyFull:"Physical Security",               title:"Physical Security Plan",                    description:"Document a Physical Security Plan for BES Cyber Systems located within the ESP.",                                                                          status:"PARTIAL", mechanism:"Physical security plan documented for co-located infrastructure. Cloud-hosted components inherit datacenter physical controls. Gap: field Pi nodes on-site physical security plan in progress.", gpReceipt:"CRTA-CR", artifact:"Physical security plan (cloud) + field Pi physical security plan POAM open" },
  { id:"CIP-006-6 R2",    family:"CIP-006", familyFull:"Physical Security",               title:"Visitor Control",                           description:"Implement and maintain visitor controls.",                                                                                                                status:"PARTIAL", mechanism:"Cloud datacenter visitor control inherited. Field site visitor log procedure documented but not yet standardised across all sites.", gpReceipt:"CRTA-CR", artifact:"Cloud operator visitor control docs + field visitor log — standardisation POAM open" },
  // ── CIP-007 Systems Security Management ──────────────────────────────────────
  { id:"CIP-007-6 R1",    family:"CIP-007", familyFull:"Systems Security Management",     title:"Ports and Services",                        description:"Enable only required ports and services on BES Cyber Systems.",                                                                                           status:"MET",     mechanism:"Least-functionality enforced: API on 8080 only. Unnecessary services disabled. VGB-CR validates port posture on each heartbeat.", gpReceipt:"VGB-CR",  artifact:"Port inventory + VGB-CR port-posture validation receipt" },
  { id:"CIP-007-6 R2",    family:"CIP-007", familyFull:"Systems Security Management",     title:"Security Patch Management",                 description:"Manage security patches for applicable BES Cyber Systems.",                                                                                                status:"MET",     mechanism:"pnpm audit + Dependabot-equivalent on every CI build. Patch SLA: critical 24h, high 7d. CRTA-CR on each patch cycle.", gpReceipt:"CRTA-CR", artifact:"pnpm audit log + patch cycle CRTA-CR receipt" },
  { id:"CIP-007-6 R3",    family:"CIP-007", familyFull:"Systems Security Management",     title:"Malicious Code Prevention",                 description:"Implement and maintain malicious code prevention tools on BES Cyber Systems.",                                                                              status:"MET",     mechanism:"SAST (Hound Dog + custom) on every commit. Dependency audit on every build. Input sanitisation on all API routes.", gpReceipt:"CRTA-CR", artifact:"SAST report + dependency audit + CRTA-CR malware-prevention receipt" },
  { id:"CIP-007-6 R4",    family:"CIP-007", familyFull:"Systems Security Management",     title:"Security Event Monitoring",                 description:"Implement a security event monitoring process for BES Cyber Systems.",                                                                                      status:"MET",     mechanism:"Structured audit log + OTComply continuous monitoring. OICDB-CR receipts every monitoring cycle.", gpReceipt:"OICDB-CR", artifact:"OTComply monitoring report + OICDB-CR security event receipt" },
  { id:"CIP-007-6 R5",    family:"CIP-007", familyFull:"Systems Security Management",     title:"System Access Control",                     description:"Implement and maintain authentication for all applicable BES Cyber Systems.",                                                                               status:"MET",     mechanism:"Clerk MFA + requireAuth middleware on all BES-adjacent routes. Password complexity enforced. ACL-CR on each access.", gpReceipt:"ACL-CR",  artifact:"Clerk auth config + MFA enforcement + ACL-CR access receipt" },
  // ── CIP-008 Incident Reporting & Response Planning ────────────────────────────
  { id:"CIP-008-6 R1",    family:"CIP-008", familyFull:"Incident Reporting & Response",   title:"Incident Response Plan",                    description:"Document one or more Incident Response Plans for Cyber Security Incidents.",                                                                              status:"MET",     mechanism:"IR plan documented in ARCHITECTURE.md. CRTA-CR seals each plan version. Annual review cycle.", gpReceipt:"CRTA-CR", artifact:"IR plan document + annual review CRTA-CR" },
  { id:"CIP-008-6 R2",    family:"CIP-008", familyFull:"Incident Reporting & Response",   title:"Incident Reporting",                        description:"Report Cyber Security Incidents to E-ISAC and NERC within required timeframes.",                                                                          status:"PARTIAL", mechanism:"Internal IR reporting process defined. E-ISAC/NERC reporting procedure documented but notification automation not yet implemented.", gpReceipt:"CRTA-CR", artifact:"E-ISAC reporting procedure — notification automation POAM open" },
  { id:"CIP-008-6 R3",    family:"CIP-008", familyFull:"Incident Reporting & Response",   title:"Incident Response Testing",                 description:"Exercise and test the Incident Response Plan at least once per calendar year.",                                                                            status:"PARTIAL", mechanism:"IR plan documented. Annual tabletop exercise scheduled but not yet conducted.", gpReceipt:"CRTA-CR", artifact:"IR exercise schedule + IR plan — tabletop exercise POAM open" },
  // ── CIP-009 Recovery Plans ────────────────────────────────────────────────────
  { id:"CIP-009-6 R1",    family:"CIP-009", familyFull:"Recovery Plans",                  title:"Recovery Plan Conditions",                  description:"Document Recovery Plan(s) for BES Cyber Systems.",                                                                                                      status:"MET",     mechanism:"Recovery runbook documented. RTO 4h / RPO 1h targets. CRTA-CR seals each plan version.", gpReceipt:"CRTA-CR", artifact:"Recovery runbook + RTO/RPO targets + CRTA-CR plan seal" },
  { id:"CIP-009-6 R2",    family:"CIP-009", familyFull:"Recovery Plans",                  title:"Recovery Plan Verification",                description:"At least annually, review each Recovery Plan.",                                                                                                          status:"PARTIAL", mechanism:"Recovery plan documented and CRTA-CR sealed. Annual exercise test not yet conducted.", gpReceipt:"CRTA-CR", artifact:"Recovery plan review record — exercise test POAM open" },
  { id:"CIP-009-6 R3",    family:"CIP-009", familyFull:"Recovery Plans",                  title:"Recovery Preservation Backup",              description:"Implement backup and storage processes to preserve data needed for BES Cyber System recovery.",                                                           status:"MET",     mechanism:"PostgreSQL daily automated backup. Object storage versioning. CRTA-CR seals each backup completion.", gpReceipt:"CRTA-CR", artifact:"Backup schedule + backup completion CRTA-CR receipt" },
  // ── CIP-010 Configuration Management & Vulnerability Management ───────────────
  { id:"CIP-010-4 R1",    family:"CIP-010", familyFull:"Config & Vulnerability Mgmt",     title:"Configuration Change Management",           description:"Manage changes to BES Cyber Systems to detect unauthorized changes.",                                                                                    status:"MET",     mechanism:"ECO change order gate enforces change control. CRTA-CR on each approved change. Baseline deviation detected via CM-Vault.", gpReceipt:"CRTA-CR", artifact:"ECO change order log + baseline deviation report + CRTA-CR" },
  { id:"CIP-010-4 R2",    family:"CIP-010", familyFull:"Config & Vulnerability Mgmt",     title:"Configuration Monitoring",                  description:"Monitor for unauthorized changes to the baseline configuration.",                                                                                         status:"MET",     mechanism:"OTComply runs continuous configuration monitoring. OICDB-CR flags any drift from approved baseline.", gpReceipt:"OICDB-CR", artifact:"OTComply config drift report + OICDB-CR monitoring receipt" },
  { id:"CIP-010-4 R3",    family:"CIP-010", familyFull:"Config & Vulnerability Mgmt",     title:"Vulnerability Management",                  description:"At least once every 15 calendar months, document and assess vulnerabilities.",                                                                           status:"MET",     mechanism:"pnpm audit + SAST on every CI. Quarterly formal vulnerability assessment. OICDB-CR seals each assessment.", gpReceipt:"OICDB-CR", artifact:"Vulnerability assessment report + OICDB-CR assessment receipt" },
  // ── CIP-011 Information Protection ───────────────────────────────────────────
  { id:"CIP-011-3 R1",    family:"CIP-011", familyFull:"Information Protection",           title:"Information Protection Program",            description:"Develop and implement an Information Protection Program.",                                                                                                 status:"MET",     mechanism:"Information classification policy documented. BES Cyber System Information (BCSI) handling procedures defined. CRTA-CR seals program.", gpReceipt:"CRTA-CR", artifact:"Information Protection Program + BCSI handling procedure + CRTA-CR" },
  { id:"CIP-011-3 R2",    family:"CIP-011", familyFull:"Information Protection",           title:"BES Cyber System Information Handling",     description:"Control access to and handling of BES Cyber System Information.",                                                                                        status:"MET",     mechanism:"BCSI stored in encrypted object storage with ACL-CR controlling access. TLS 1.3 in transit. AES-256-GCM at rest.", gpReceipt:"ACL-CR",  artifact:"BCSI access control log + encryption config + ACL-CR" },
  // ── CIP-012 Communications Between Control Centers ────────────────────────────
  { id:"CIP-012-1 R1",    family:"CIP-012", familyFull:"Control Center Communications",   title:"Protect Real-Time Assessment Data",         description:"Implement one or more documented and technically enforceable controls to protect real-time assessment and monitoring data.",                            status:"MET",     mechanism:"SpiderClaw SXC (Sovereign Exchange Channel) provides Merkle-chained CRTA-sealed comms between control nodes. ML-KEM-768.", gpReceipt:"CRTA-CR", artifact:"SpiderClaw SXC relay chain + CRTA-CR comms seal + ML-KEM-768 receipt" },
  // ── CIP-013 Supply Chain Risk Management ──────────────────────────────────────
  { id:"CIP-013-2 R1",    family:"CIP-013", familyFull:"Supply Chain Risk Management",    title:"Supply Chain Cybersecurity Risk Management Plan", description:"Develop one or more documented supply chain cybersecurity risk management plan(s).",                                                              status:"MET",     mechanism:"Vendor risk assessment process documented. CRTA-CR seals each vendor evaluation. SBOM published per build.", gpReceipt:"CRTA-CR", artifact:"Supply chain risk management plan + vendor evaluation log + CRTA-CR" },
  { id:"CIP-013-2 R2",    family:"CIP-013", familyFull:"Supply Chain Risk Management",    title:"Implementation of Supply Chain Plan",       description:"Implement the supply chain cybersecurity risk management plan(s).",                                                                                        status:"MET",     mechanism:"Vendor onboarding gate includes CIP-013 control verification. Published SBOM tracked against vendor declarations.", gpReceipt:"CRTA-CR", artifact:"Vendor onboarding checklist + SBOM + CRTA-CR implementation receipt" },
  // ── CIP-014 Physical Security ─────────────────────────────────────────────────
  { id:"CIP-014-3 R1",    family:"CIP-014", familyFull:"Physical Security (Transmission)", title:"Transmission Station Risk Assessment",      description:"Conduct a risk assessment to identify transmission stations and substations subject to physical attack.",                                                status:"PARTIAL", mechanism:"Risk assessment initiated for applicable transmission infrastructure. Field Pi nodes assessed. Cloud component assessed as N/A. Formal third-party review in progress.", gpReceipt:"CRTA-CR", artifact:"Transmission risk assessment (partial) — third-party review POAM open" },
];

// ── Endpoints ──────────────────────────────────────────────────────────────────

router.get("/status", requireAuth, (req, res) => {
  const families = [...new Set(CONTROLS.map(c => c.family))];
  const familyStats = families.map(f => {
    const fc = CONTROLS.filter(c => c.family === f);
    const na  = fc.filter(c => c.status === "N/A").length;
    return {
      family: f, familyFull: fc[0].familyFull, total: fc.length,
      met: fc.filter(c => c.status === "MET").length,
      partial: fc.filter(c => c.status === "PARTIAL").length,
      notMet: fc.filter(c => c.status === "NOT_MET").length, na,
      score: fc.length - na > 0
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
  void writePostureSnapshot({ hubId: "nerc-hub", score, met, partial, notMet, na, totalControls: CONTROLS.length, overdueCount });
  res.json({ ok: true, framework: "NERC CIP", frameworkId: "NERCCIP", version: "CIP-002 through CIP-014 · FERC Order 887",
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
  const wb = buildPoamWorkbook({ frameworkName: "NERC CIP", frameworkId: "NERCCIP", controls: CONTROLS, notes, schedule });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-nerc-cip-poam-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

router.get("/export/evidence.xlsx", requireAuth, async (req, res) => {
  const wb = buildEvidenceWorkbook({ frameworkName: "NERC CIP", controls: CONTROLS });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-nerc-cip-evidence-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

export default router;
