/**
 * SOC 2 Evidence Hub (AICPA Trust Service Criteria 2017)
 *
 * GET  /api/soc2-hub/status
 * GET  /api/soc2-hub/controls
 * GET  /api/soc2-hub/poam
 * POST /api/soc2-hub/poam/:id/note
 * GET  /api/soc2-hub/export/poam.xlsx
 * GET  /api/soc2-hub/export/evidence.xlsx
 */

import { Router } from "express";
import { requireAuth } from "../middleware/security.js";
import { buildPoamWorkbook, buildEvidenceWorkbook, derivePoamItems, buildPoamSchedule, type HubControl } from "../services/evidenceHubEngine.js";
import { writePostureSnapshot } from "./evidence-hub-trend.js";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";

const router = Router();

const HUB_DIR     = path.join(os.homedir(), ".local", "state", "soc2-hub");
const NOTES_PATH    = path.join(HUB_DIR, "poam-notes.json");
const SCHEDULE_PATH = path.join(HUB_DIR, "poam-schedule.json");
const REMARKS_PATH = path.join(HUB_DIR, "remarks.json");
fs.mkdirSync(HUB_DIR, { recursive: true });

function readJson<T>(p: string, def: T): T {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return def; }
}
function writeJson(p: string, v: unknown): void { fs.writeFileSync(p, JSON.stringify(v, null, 2)); }

// ── SOC 2 Trust Service Criteria catalogue ────────────────────────────────────

const CONTROLS: HubControl[] = [
  // ── CC1 — Control Environment ────────────────────────────────────────────────
  { id:"CC1.1", family:"CC1", familyFull:"Control Environment", title:"COSO Principle 1 — Integrity & Ethics",      description:"The entity demonstrates a commitment to integrity and ethical values.",                                                        status:"MET",     mechanism:"Code of conduct + acceptable use policy documented and signed by all workforce. GGAV-CR seals annual attestation.",    gpReceipt:"GGAV-CR", artifact:"Code of conduct + AUP + workforce acknowledgement log + GGAV-CR" },
  { id:"CC1.2", family:"CC1", familyFull:"Control Environment", title:"COSO Principle 2 — Board Oversight",         description:"The board of directors demonstrates independence and exercises oversight.",                                                   status:"MET",     mechanism:"Governance board oversight documented. CRTA-CR seals each board resolution related to security governance.",         gpReceipt:"CRTA-CR", artifact:"Board governance charter + board resolution CRTA-CR" },
  { id:"CC1.3", family:"CC1", familyFull:"Control Environment", title:"COSO Principle 3 — Organizational Structure", description:"Management establishes structures, reporting lines, and authorities.",                                                      status:"MET",     mechanism:"Organizational chart + role/responsibility matrix documented. CRTA-CR seals each structural document version.",        gpReceipt:"CRTA-CR", artifact:"Org chart + R&R matrix + CRTA-CR structure receipt" },
  { id:"CC1.4", family:"CC1", familyFull:"Control Environment", title:"COSO Principle 4 — Competence Commitment",   description:"The entity demonstrates commitment to attract, develop, and retain competent individuals.",                                   status:"MET",     mechanism:"Role-based training program + competency assessments. IAR-CR seals completion of each required training.",           gpReceipt:"IAR-CR",  artifact:"Training program + competency assessment records + IAR-CR" },
  { id:"CC1.5", family:"CC1", familyFull:"Control Environment", title:"COSO Principle 5 — Accountability",          description:"The entity holds individuals accountable for control responsibilities.",                                                     status:"MET",     mechanism:"Performance reviews include security accountability metrics. Sanction policy enforced. CRTA-CR on each review.",      gpReceipt:"CRTA-CR", artifact:"Performance review records + sanction policy + CRTA-CR" },
  // ── CC2 — Communication and Information ──────────────────────────────────────
  { id:"CC2.1", family:"CC2", familyFull:"Communication and Information", title:"COSO Principle 13 — Relevant Information", description:"The entity obtains or generates relevant quality information to support internal control.",                           status:"MET",     mechanism:"Structured audit log generates quality security information. EVCC-CR binds each information object to a receipt.",     gpReceipt:"EVCC-CR", artifact:"Audit log schema + EVCC-CR event receipt" },
  { id:"CC2.2", family:"CC2", familyFull:"Communication and Information", title:"COSO Principle 14 — Internal Communication", description:"The entity internally communicates information necessary to support internal control.",                            status:"MET",     mechanism:"Security policies and procedures communicated via documented channels. MIA-CR seals internal comms content.",         gpReceipt:"MIA-CR",  artifact:"Internal communication log + policy distribution records + MIA-CR" },
  { id:"CC2.3", family:"CC2", familyFull:"Communication and Information", title:"COSO Principle 15 — External Communication", description:"The entity communicates with external parties regarding matters affecting the functioning of internal control.", status:"MET",     mechanism:"Customer-facing security commitments published (trust.tsx). Incident communication procedure documented.",            gpReceipt:"CRTA-CR", artifact:"Trust page content + incident communication procedure + CRTA-CR" },
  // ── CC3 — Risk Assessment ─────────────────────────────────────────────────────
  { id:"CC3.1", family:"CC3", familyFull:"Risk Assessment", title:"COSO Principle 6 — Objectives Specification", description:"The entity specifies objectives with sufficient clarity to enable identification and assessment of risks.",                   status:"MET",     mechanism:"Security objectives documented in security policy. SOC 2 scope defined. CRTA-CR seals scope documentation.",          gpReceipt:"CRTA-CR", artifact:"Security objectives document + SOC 2 scope definition + CRTA-CR" },
  { id:"CC3.2", family:"CC3", familyFull:"Risk Assessment", title:"COSO Principle 7 — Risk Identification",      description:"The entity identifies risks to the achievement of its objectives across the entity.",                                         status:"MET",     mechanism:"Annual risk assessment conducted. Risk register maintained with OTComply. OICDB-CR seals each risk identification.",   gpReceipt:"OICDB-CR", artifact:"Risk register + annual risk assessment + OICDB-CR" },
  { id:"CC3.3", family:"CC3", familyFull:"Risk Assessment", title:"COSO Principle 8 — Fraud Risk Assessment",   description:"The entity considers the potential for fraud in assessing risks to the achievement of objectives.",                              status:"MET",     mechanism:"Fraud risk assessment included in annual risk review. CRTA-CR seals fraud risk documentation.",                       gpReceipt:"CRTA-CR", artifact:"Fraud risk assessment section + annual risk review + CRTA-CR" },
  { id:"CC3.4", family:"CC3", familyFull:"Risk Assessment", title:"COSO Principle 9 — Change Identification",   description:"The entity identifies and assesses changes that could significantly impact the system of internal control.",                   status:"MET",     mechanism:"ECO change order gate triggers risk re-assessment on significant changes. CRTA-CR seals change-impact decisions.",    gpReceipt:"CRTA-CR", artifact:"ECO gate change-impact log + CRTA-CR change receipt" },
  // ── CC4 — Monitoring Activities ───────────────────────────────────────────────
  { id:"CC4.1", family:"CC4", familyFull:"Monitoring Activities", title:"COSO Principle 16 — Ongoing Evaluations", description:"The entity selects, develops, and performs ongoing and separate evaluations to ascertain controls are present and functioning.", status:"MET",  mechanism:"OTComply continuous monitoring runs posture evaluations on every cycle. OICDB-CR receipts each evaluation.", gpReceipt:"OICDB-CR", artifact:"OTComply posture cycle report + OICDB-CR evaluation receipt" },
  { id:"CC4.2", family:"CC4", familyFull:"Monitoring Activities", title:"COSO Principle 17 — Deficiency Communication", description:"The entity evaluates and communicates control deficiencies timely to parties responsible for corrective action.", status:"MET", mechanism:"OTComply findings automatically create POAM items. Deficiency emails sent to ISSO via notification pipeline.", gpReceipt:"OICDB-CR", artifact:"Deficiency notification log + POAM creation record + OICDB-CR" },
  // ── CC5 — Control Activities ──────────────────────────────────────────────────
  { id:"CC5.1", family:"CC5", familyFull:"Control Activities", title:"COSO Principle 10 — Control Selection", description:"The entity selects and develops control activities that contribute to the mitigation of risks.",               status:"MET",     mechanism:"Control selection documented in security plan. Risk-to-control mapping maintained. CRTA-CR seals the mapping.", gpReceipt:"CRTA-CR", artifact:"Security plan + risk-to-control mapping + CRTA-CR" },
  { id:"CC5.2", family:"CC5", familyFull:"Control Activities", title:"COSO Principle 11 — Technology Controls", description:"The entity selects and develops general controls over technology.",                                         status:"MET",     mechanism:"Technology controls: RBAC, encryption, audit log, patch management, MFA. All implemented and CRTA-CR sealed.",   gpReceipt:"CRTA-CR", artifact:"Technology control inventory + CRTA-CR technology-control receipt" },
  { id:"CC5.3", family:"CC5", familyFull:"Control Activities", title:"COSO Principle 12 — Policies and Procedures", description:"The entity deploys control activities through policies and procedures.",                                 status:"MET",     mechanism:"Security policies CM-Vault managed. Procedures documented and linked to controls. CRTA-CR seals each policy.", gpReceipt:"CRTA-CR", artifact:"Security policy set + procedure links + CRTA-CR policy seal" },
  // ── CC6 — Logical and Physical Access Controls ────────────────────────────────
  { id:"CC6.1", family:"CC6", familyFull:"Logical & Physical Access", title:"Logical Access Controls",      description:"The entity implements logical access security software, infrastructure, and architectures over protected information assets.", status:"MET",  mechanism:"Clerk RBAC + requireAuth + requireAdmin enforce multi-tier access control. ACL-CR on every access decision.", gpReceipt:"ACL-CR",  artifact:"Clerk RBAC config + middleware enforcement log + ACL-CR" },
  { id:"CC6.2", family:"CC6", familyFull:"Logical & Physical Access", title:"Authentication",               description:"Before allowing new internal and external users access to the system, the entity registers and authorizes them.", status:"MET",  mechanism:"Clerk OTP + MFA registration required before any access. User provisioning audit trail. CRTA-CR on registration.", gpReceipt:"CRTA-CR", artifact:"Clerk user registration log + MFA enrollment record + CRTA-CR" },
  { id:"CC6.3", family:"CC6", familyFull:"Logical & Physical Access", title:"Access Registration & Deregistration", description:"The entity authorizes, modifies, or removes access to meet changing needs.", status:"MET",  mechanism:"Access lifecycle managed via Clerk + role assignment workflow. ACL-CR on each modification. Quarterly access review.", gpReceipt:"ACL-CR",  artifact:"Access modification log + quarterly review report + ACL-CR" },
  { id:"CC6.4", family:"CC6", familyFull:"Logical & Physical Access", title:"Access Removal on Termination", description:"The entity removes access to protected information assets when appropriate.", status:"MET",  mechanism:"Automated Clerk deactivation on termination. Access removed within 24h. ACL-CR seals termination event.", gpReceipt:"ACL-CR",  artifact:"Termination workflow automation + ACL-CR access revocation receipt" },
  { id:"CC6.5", family:"CC6", familyFull:"Logical & Physical Access", title:"Physical Access Controls",     description:"The entity restricts physical access to meet the criteria.", status:"N/A",  mechanism:"Cloud-hosted; physical access controls inherited from Replit/cloud datacenter operator.", gpReceipt:"CRTA-CR", artifact:"Cloud operator physical access documentation (inherited)" },
  { id:"CC6.6", family:"CC6", familyFull:"Logical & Physical Access", title:"Access Restrictions from Untrusted Networks", description:"Logical access security measures to protect against threats from sources outside its system boundaries.", status:"MET", mechanism:"CORS allowlist + SSRF guard + CORS headers enforce external boundary. VGA-CR on every external request.", gpReceipt:"VGA-CR",  artifact:"CORS config + SSRF guard + VGA-CR external boundary receipt" },
  { id:"CC6.7", family:"CC6", familyFull:"Logical & Physical Access", title:"Data Transmission Protections", description:"The entity restricts transmission and movement of protected information.", status:"MET", mechanism:"TLS 1.3 enforced on all API endpoints. No CUI transmitted in plaintext. CRTA-CR on cross-boundary transmissions.", gpReceipt:"CRTA-CR", artifact:"TLS enforcement config + CRTA-CR transmission protection receipt" },
  { id:"CC6.8", family:"CC6", familyFull:"Logical & Physical Access", title:"Malware Prevention",            description:"The entity implements controls to prevent or detect and act upon introduction of unauthorized or malicious software.", status:"MET", mechanism:"SAST + dependency audit on every CI build. Input sanitisation middleware. CRTA-CR on each scan cycle.", gpReceipt:"CRTA-CR", artifact:"SAST report + dependency audit + CRTA-CR malware-prevention receipt" },
  // ── CC7 — System Operations ───────────────────────────────────────────────────
  { id:"CC7.1", family:"CC7", familyFull:"System Operations", title:"Vulnerability Management",     description:"The entity uses detection and monitoring procedures to identify changes to configurations that introduce new vulnerabilities.", status:"MET", mechanism:"pnpm audit + SAST on every CI. OTComply continuous vulnerability scanning. OICDB-CR on each cycle.", gpReceipt:"OICDB-CR", artifact:"pnpm audit log + OTComply scan report + OICDB-CR" },
  { id:"CC7.2", family:"CC7", familyFull:"System Operations", title:"Security Incident Detection",  description:"The entity monitors system components and the operation of controls to detect anomalies.", status:"MET", mechanism:"Structured audit log anomaly detection via OTComply. OICDB-CR on each detection cycle. Alert routing configured.", gpReceipt:"OICDB-CR", artifact:"OTComply anomaly detection report + OICDB-CR + alert routing config" },
  { id:"CC7.3", family:"CC7", familyFull:"System Operations", title:"Security Incident Response",   description:"The entity evaluates security events to determine whether they are security incidents.", status:"MET", mechanism:"IR runbook covers triage and incident determination procedures. CRTA-CR seals each incident record.", gpReceipt:"CRTA-CR", artifact:"IR runbook + incident triage log + CRTA-CR incident seal" },
  { id:"CC7.4", family:"CC7", familyFull:"System Operations", title:"Incident Recovery",            description:"The entity responds to identified security incidents by executing defined incident response procedures.", status:"MET", mechanism:"Recovery runbook covers containment/eradication/recovery steps. Lessons-learned process documents post-incident review.", gpReceipt:"CRTA-CR", artifact:"Recovery runbook + post-incident review log + CRTA-CR" },
  { id:"CC7.5", family:"CC7", familyFull:"System Operations", title:"Identified Security Deficiencies", description:"The entity identifies, develops, and implements remediation activities to address noted deficiencies in meeting the criteria.", status:"MET", mechanism:"POA&M process tracks deficiency remediation. CRTA-CR closes each remediated POAM item.", gpReceipt:"CRTA-CR", artifact:"POA&M register + remediation closure log + CRTA-CR" },
  // ── CC8 — Change Management ────────────────────────────────────────────────────
  { id:"CC8.1", family:"CC8", familyFull:"Change Management", title:"Change Management Process", description:"The entity authorizes, designs, develops or acquires, configures, documents, tests, approves, and implements changes.", status:"MET", mechanism:"ECO change order gate covers the full change lifecycle. CRTA-CR on each approved change.", gpReceipt:"CRTA-CR", artifact:"ECO change order log + approval record + test evidence + CRTA-CR" },
  // ── CC9 — Risk Mitigation ──────────────────────────────────────────────────────
  { id:"CC9.1", family:"CC9", familyFull:"Risk Mitigation", title:"Vendor Risk Management",      description:"The entity identifies, selects, and develops risk mitigation activities for risks arising from potential business disruptions.", status:"MET",     mechanism:"Vendor risk assessment process documented. SBOM + vendor evaluation gate. CRTA-CR seals each assessment.", gpReceipt:"CRTA-CR", artifact:"Vendor risk assessment records + SBOM + CRTA-CR" },
  { id:"CC9.2", family:"CC9", familyFull:"Risk Mitigation", title:"Business Disruption Mitigation", description:"The entity assesses and manages risks associated with vendors and business partners.", status:"PARTIAL", mechanism:"BAA/contract review process in place for major vendors. Formal third-party risk program not yet fully documented.", gpReceipt:"CRTA-CR", artifact:"Vendor contract review log — formal TPRM program POAM open" },
  // ── A1 — Availability ─────────────────────────────────────────────────────────
  { id:"A1.1",  family:"A1",  familyFull:"Availability", title:"Capacity Planning",      description:"The entity maintains, monitors, and evaluates current processing capacity and use of system components.", status:"MET",     mechanism:"Infrastructure capacity monitored via Replit managed infrastructure. Capacity alerts configured. OICDB-CR on each review.", gpReceipt:"OICDB-CR", artifact:"Capacity monitoring config + OICDB-CR capacity review receipt" },
  { id:"A1.2",  family:"A1",  familyFull:"Availability", title:"Performance Monitoring", description:"The entity authorizes, designs, develops, implements, operates, approves, maintains, and monitors environmental protections.", status:"MET",     mechanism:"API health endpoints + uptime monitoring. CRTA-CR on each health check pass. Downtime tracking automated.", gpReceipt:"CRTA-CR", artifact:"Health endpoint config + uptime monitor log + CRTA-CR" },
  { id:"A1.3",  family:"A1",  familyFull:"Availability", title:"Recovery Planning",      description:"The entity tests recovery plan procedures to support system availability.", status:"PARTIAL", mechanism:"Recovery runbook documented with RTO 4h / RPO 1h. Recovery plan test not yet conducted.", gpReceipt:"CRTA-CR", artifact:"Recovery runbook + RTO/RPO targets — plan test POAM open" },
  // ── C1 — Confidentiality ──────────────────────────────────────────────────────
  { id:"C1.1",  family:"C1",  familyFull:"Confidentiality", title:"Confidential Information Classification", description:"The entity identifies and maintains confidential information to meet the entity's objectives related to confidentiality.", status:"MET", mechanism:"Data classification policy (public/internal/confidential/CUI) documented. CRTA-CR seals each classification decision.", gpReceipt:"CRTA-CR", artifact:"Data classification policy + classification decision log + CRTA-CR" },
  { id:"C1.2",  family:"C1",  familyFull:"Confidentiality", title:"Confidential Information Disposal",       description:"The entity disposes of confidential information to meet the entity's objectives.", status:"MET", mechanism:"Data disposal procedure covers digital shredding + object storage deletion. CRTA-CR seals each disposal event.", gpReceipt:"CRTA-CR", artifact:"Disposal procedure + disposal event log + CRTA-CR" },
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
  void writePostureSnapshot({ hubId: "soc2-hub", score, met, partial, notMet, na, totalControls: CONTROLS.length, overdueCount });
  res.json({ ok: true, framework: "SOC 2 Type II", frameworkId: "SOC2", version: "AICPA TSC 2017",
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
  const wb = buildPoamWorkbook({ frameworkName: "SOC 2 Type II", frameworkId: "SOC2", controls: CONTROLS, notes, schedule });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-soc2-poam-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

router.get("/export/evidence.xlsx", requireAuth, async (req, res) => {
  const wb = buildEvidenceWorkbook({ frameworkName: "SOC 2 Type II", controls: CONTROLS });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-soc2-evidence-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

export default router;
