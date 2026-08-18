/**
 * CMMC Evidence Hub — unified API
 *
 * GET  /api/cmmc-hub/status          — domain scorecard + SPRS summary
 * GET  /api/cmmc-hub/evidence        — 110 practices with OT Comply links + remarks
 * PATCH /api/cmmc-hub/evidence/:id/remarks — update remarks for a practice
 * GET  /api/cmmc-hub/poam            — open PoAM items
 * POST /api/cmmc-hub/poam/:id/note   — add note to PoAM item
 * GET  /api/cmmc-hub/export/compliance.xlsx
 * GET  /api/cmmc-hub/export/poam.xlsx
 * GET  /api/cmmc-hub/export/status-report.xlsx
 * GET  /api/cmmc-hub/export/status-report.pdf
 * POST /api/cmmc-hub/export/email    — email report via Gmail
 * POST /api/cmmc-hub/evidence/upload — upload evidence artifact (multer)
 */

import { Router, type Request, type Response } from "express";
import { requireAuth } from "../middleware/security.js";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";
import * as crypto from "node:crypto";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import nodemailer from "nodemailer";
import multer from "multer";

const router = Router();

// ── State files ───────────────────────────────────────────────────────────────

const HUB_DIR        = path.join(os.homedir(), ".local", "state", "cmmc-evidence-hub");
const REMARKS_PATH   = path.join(HUB_DIR, "remarks.json");
const POAM_NOTES_PATH = path.join(HUB_DIR, "poam-notes.json");
const UPLOADS_DIR    = path.join(HUB_DIR, "uploads");

fs.mkdirSync(HUB_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function readJson<T>(p: string, def: T): T {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return def; }
}
function writeJson(p: string, v: unknown): void {
  fs.writeFileSync(p, JSON.stringify(v, null, 2));
}

// ── Multer upload ─────────────────────────────────────────────────────────────

const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
  fileFilter: (_req, file, cb) => {
    const allowed = ["application/pdf","text/plain","application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                     "application/msword","image/png","image/jpeg","image/jpg","application/zip"];
    cb(null, allowed.includes(file.mimetype));
  },
});

// ── Control catalogue (110 CMMC L2 practices) ────────────────────────────────

interface Practice {
  id: string;
  domain: string;
  domainFull: string;
  level: "L1" | "L2";
  title: string;
  description: string;
  status: "MET" | "PARTIAL" | "NOT_MET" | "N/A";
  mechanism: string;
  gpReceipt: string;
  otComplyFilter: string; // query param for OTComply
}

const PRACTICES: Practice[] = [
  // AC
  { id:"AC.L1-3.1.1",  domain:"AC", domainFull:"Access Control",          level:"L1", title:"Authorized Access",            description:"Limit system access to authorized users, processes, and devices.", status:"MET",     mechanism:"Clerk JWT gate + requireAuth middleware on all routes",              gpReceipt:"L1AC-CR", otComplyFilter:"AC.L1-3.1.1" },
  { id:"AC.L1-3.1.2",  domain:"AC", domainFull:"Access Control",          level:"L1", title:"Authorized Transactions",      description:"Limit access to permitted transaction types and functions.",        status:"MET",     mechanism:"Role-based access: user / admin / superAdmin tiers",                 gpReceipt:"L1AC-CR", otComplyFilter:"AC.L1-3.1.2" },
  { id:"AC.L2-3.1.3",  domain:"AC", domainFull:"Access Control",          level:"L2", title:"Control CUI Flow",             description:"Control the flow of CUI in accordance with approved authorizations.", status:"MET", mechanism:"Enclave FIPS boundary; CUI routes behind admin gate",                gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.3" },
  { id:"AC.L2-3.1.4",  domain:"AC", domainFull:"Access Control",          level:"L2", title:"Separation of Duties",         description:"Separate duties of individuals to reduce risk of malevolent activity.", status:"PARTIAL", mechanism:"Roles defined; formal separation policy in progress",           gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.4" },
  { id:"AC.L2-3.1.5",  domain:"AC", domainFull:"Access Control",          level:"L2", title:"Least Privilege",              description:"Employ the principle of least privilege.",                          status:"MET",     mechanism:"superAdmin restricted; admin scoped to specific routes",             gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.5" },
  { id:"AC.L2-3.1.6",  domain:"AC", domainFull:"Access Control",          level:"L2", title:"Non-Privileged Account Use",   description:"Use non-privileged accounts for non-security functions.",           status:"MET",     mechanism:"Regular users authenticated with user-level Clerk claims",          gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.6" },
  { id:"AC.L2-3.1.7",  domain:"AC", domainFull:"Access Control",          level:"L2", title:"Prevent Non-Privileged Use",   description:"Prevent non-privileged users from executing privileged functions.", status:"MET",     mechanism:"requireAdmin middleware blocks elevation",                           gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.7" },
  { id:"AC.L2-3.1.8",  domain:"AC", domainFull:"Access Control",          level:"L2", title:"Unsuccessful Logons",          description:"Limit unsuccessful logon attempts.",                                status:"MET",     mechanism:"Clerk manages lockout policy",                                       gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.8" },
  { id:"AC.L2-3.1.9",  domain:"AC", domainFull:"Access Control",          level:"L2", title:"Privacy & Security Notices",   description:"Provide privacy and security notices consistent with CUI rules.",   status:"MET",     mechanism:"Security briefing page + session-start consent notice",              gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.9" },
  { id:"AC.L2-3.1.10", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Session Lock",                 description:"Use session lock with pattern-hiding displays after inactivity.",  status:"MET",     mechanism:"Clerk session expiry configured; 30-min idle timeout",              gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.10" },
  { id:"AC.L2-3.1.11", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Session Termination",          description:"Terminate sessions after defined conditions.",                      status:"MET",     mechanism:"Clerk JWT expiry + explicit sign-out on inactivity",                gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.11" },
  { id:"AC.L2-3.1.12", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Control Remote Access",        description:"Monitor and control remote access sessions.",                       status:"MET",     mechanism:"Audit log records all authenticated sessions",                       gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.12" },
  { id:"AC.L2-3.1.13", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Remote Access Confidentiality",description:"Employ cryptographic mechanisms to protect remote access.",         status:"MET",     mechanism:"TLS 1.3 enforced on all endpoints",                                 gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.13" },
  { id:"AC.L2-3.1.14", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Remote Access Routing",        description:"Route remote access via managed access control points.",             status:"MET",     mechanism:"All traffic via Replit proxy with mTLS",                            gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.14" },
  { id:"AC.L2-3.1.15", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Privileged Remote Access",     description:"Authorize remote execution of privileged commands for documented needs.", status:"MET", mechanism:"Admin routes document justification; require MFA",              gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.15" },
  { id:"AC.L2-3.1.16", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Wireless Access Authorization",description:"Authorize wireless access prior to allowing connections.",          status:"N/A",     mechanism:"Cloud-hosted; physical wireless N/A inherited from IaaS",           gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.16" },
  { id:"AC.L2-3.1.17", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Wireless Access Protection",   description:"Protect wireless access using authentication and encryption.",       status:"N/A",     mechanism:"Cloud-hosted; wireless controls inherited from datacenter operator", gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.17" },
  { id:"AC.L2-3.1.18", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Mobile Device Connection",     description:"Control connection of mobile devices.",                             status:"PARTIAL", mechanism:"MDM policy documented; enforcement in progress",                    gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.18" },
  { id:"AC.L2-3.1.19", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Encrypt CUI on Mobile",        description:"Encrypt CUI on mobile devices and mobile computing platforms.",     status:"MET",     mechanism:"TLS + encrypted object storage; no CUI at rest on mobile",         gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.19" },
  { id:"AC.L1-3.1.20", domain:"AC", domainFull:"Access Control",          level:"L1", title:"External System Connections",  description:"Verify and control connections to external systems.",               status:"MET",     mechanism:"CORS allowlist + SSRF guard",                                       gpReceipt:"L1AC-CR", otComplyFilter:"AC.L1-3.1.20" },
  { id:"AC.L2-3.1.21", domain:"AC", domainFull:"Access Control",          level:"L2", title:"Portable Storage Use",         description:"Limit use of portable storage devices on external systems.",        status:"N/A",     mechanism:"Cloud-hosted; portable storage N/A",                                gpReceipt:"L1AC-CR", otComplyFilter:"AC.L2-3.1.21" },
  { id:"AC.L1-3.1.22", domain:"AC", domainFull:"Access Control",          level:"L1", title:"Public Content Control",       description:"Control CUI posted or processed on publicly accessible systems.",   status:"MET",     mechanism:"Public routes expose no CUI; all CUI behind auth",                 gpReceipt:"L1AC-CR", otComplyFilter:"AC.L1-3.1.22" },
  // AT
  { id:"AT.L2-3.2.1", domain:"AT", domainFull:"Awareness & Training", level:"L2", title:"Literacy Training",      description:"Ensure personnel aware of security risks.", status:"MET",     mechanism:"Security briefing page + policy acknowledgement flow", gpReceipt:"L1SI-CR", otComplyFilter:"AT.L2-3.2.1" },
  { id:"AT.L2-3.2.2", domain:"AT", domainFull:"Awareness & Training", level:"L2", title:"Role-Based Training",    description:"Ensure personnel trained to carry out security responsibilities.", status:"MET", mechanism:"Admin role training + CMMC Coach guided walkthroughs", gpReceipt:"L1SI-CR", otComplyFilter:"AT.L2-3.2.2" },
  { id:"AT.L2-3.2.3", domain:"AT", domainFull:"Awareness & Training", level:"L2", title:"Insider Threat Awareness",description:"Provide security awareness training on insider threats.", status:"MET",    mechanism:"Insider threat module in security briefing",           gpReceipt:"L1SI-CR", otComplyFilter:"AT.L2-3.2.3" },
  // AU
  { id:"AU.L2-3.3.1", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Create Audit Logs",      description:"Create and retain system audit logs.",           status:"MET",    mechanism:"auditLogsTable with HMAC-keyed integrity; retained 90+ days", gpReceipt:"EVEP-CR", otComplyFilter:"AU.L2-3.3.1" },
  { id:"AU.L2-3.3.2", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"User Traceability",      description:"Ensure actions traceable to individual users.",   status:"MET",    mechanism:"userId stamped on every audit log entry",                      gpReceipt:"EVEP-CR", otComplyFilter:"AU.L2-3.3.2" },
  { id:"AU.L2-3.3.3", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Review Audit Logs",      description:"Review and update logged events.",                status:"MET",    mechanism:"CMMC Monitor dashboard + SpiderClaw daily sweep",              gpReceipt:"EVVR-CR", otComplyFilter:"AU.L2-3.3.3" },
  { id:"AU.L2-3.3.4", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Audit Failure Alerting", description:"Alert in the event of an audit logging failure.", status:"MET",    mechanism:"Relay heartbeat detects audit chain gaps",                     gpReceipt:"EVVR-CR", otComplyFilter:"AU.L2-3.3.4" },
  { id:"AU.L2-3.3.5", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Audit Correlation",      description:"Correlate audit record review, analysis, reporting.", status:"MET", mechanism:"SIEM Bridge correlates across audit events",                   gpReceipt:"EVID-CR", otComplyFilter:"AU.L2-3.3.5" },
  { id:"AU.L2-3.3.6", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Audit Reduction",        description:"Provide audit record reduction and report generation.", status:"MET", mechanism:"Weekly/monthly report generation pipeline",                   gpReceipt:"EVID-CR", otComplyFilter:"AU.L2-3.3.6" },
  { id:"AU.L2-3.3.7", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"System Clocks",          description:"Provide a system capability to compare and synchronize internal clocks.", status:"MET", mechanism:"NTP sync via IaaS; timestamp on every audit event",        gpReceipt:"EVID-CR", otComplyFilter:"AU.L2-3.3.7" },
  { id:"AU.L2-3.3.8", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Protect Audit Information", description:"Protect audit information from unauthorized access.", status:"MET", mechanism:"Audit table write-only for app; HMAC integrity check",      gpReceipt:"EVID-CR", otComplyFilter:"AU.L2-3.3.8" },
  { id:"AU.L2-3.3.9", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Manage Audit Logging",   description:"Limit management of audit logging to privileged users.", status:"MET", mechanism:"Only superAdmin can purge audit logs",                        gpReceipt:"EVID-CR", otComplyFilter:"AU.L2-3.3.9" },
  // CM
  { id:"CM.L2-3.4.1", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Establish Baselines",         description:"Establish and maintain baseline configurations.",     status:"MET",     mechanism:"pnpm lockfile + Drizzle schema as baseline; CI enforces", gpReceipt:"CM-001-CR", otComplyFilter:"CM.L2-3.4.1" },
  { id:"CM.L2-3.4.2", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Establish Config Settings",   description:"Establish and enforce security configuration settings.", status:"MET",   mechanism:"Hardened vite.config + CORS + CSP headers",               gpReceipt:"CM-002-CR", otComplyFilter:"CM.L2-3.4.2" },
  { id:"CM.L2-3.4.3", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Track Changes",               description:"Track, review, approve, and log changes.",            status:"MET",     mechanism:"Git commit chain + audit log on config changes",           gpReceipt:"CM-001-CR", otComplyFilter:"CM.L2-3.4.3" },
  { id:"CM.L2-3.4.4", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Analyze Security Impact",     description:"Analyze security impact of changes prior to implementation.", status:"MET", mechanism:"Security scan CI step + SAST before merge",             gpReceipt:"CM-002-CR", otComplyFilter:"CM.L2-3.4.4" },
  { id:"CM.L2-3.4.5", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Restrict Change Access",      description:"Define and enforce physical and logical access restrictions.", status:"MET", mechanism:"requireAdmin on all config-mutating routes",            gpReceipt:"CM-001-CR", otComplyFilter:"CM.L2-3.4.5" },
  { id:"CM.L2-3.4.6", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Least Functionality",         description:"Configure the system to only essential capabilities.", status:"MET",   mechanism:"Nonessential ports disabled; API surface minimal",         gpReceipt:"CM-002-CR", otComplyFilter:"CM.L2-3.4.6" },
  { id:"CM.L2-3.4.7", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Nonessential Functions",      description:"Restrict nonessential programs, ports, protocols.",   status:"MET",     mechanism:"CSP + CORS allowlist prevents unauthorized origins",       gpReceipt:"CM-002-CR", otComplyFilter:"CM.L2-3.4.7" },
  { id:"CM.L2-3.4.8", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Application Allowlisting",    description:"Apply deny-by-exception policy.",                     status:"PARTIAL", mechanism:"SSRF allowlist in place; broader allowlisting in progress",gpReceipt:"CM-002-CR", otComplyFilter:"CM.L2-3.4.8" },
  { id:"CM.L2-3.4.9", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"User-Installed Software",     description:"Control and monitor user-installed software.",        status:"MET",     mechanism:"pnpm workspace controls all dependencies; no user installs",gpReceipt:"CM-001-CR", otComplyFilter:"CM.L2-3.4.9" },
  // IA
  { id:"IA.L1-3.5.1",  domain:"IA", domainFull:"Identification & Authentication", level:"L1", title:"Identify Users",          description:"Identify system users, processes, and devices.",       status:"MET", mechanism:"Clerk-managed identity; unique UID per user",           gpReceipt:"L1IA-CR", otComplyFilter:"IA.L1-3.5.1" },
  { id:"IA.L1-3.5.2",  domain:"IA", domainFull:"Identification & Authentication", level:"L1", title:"Authenticate Users",       description:"Authenticate identities before allowing access.",      status:"MET", mechanism:"Clerk JWT; requireAuth on all protected routes",         gpReceipt:"L1IA-CR", otComplyFilter:"IA.L1-3.5.2" },
  { id:"IA.L2-3.5.3",  domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Multifactor Authentication",description:"Use MFA for local and network access.",                status:"MET", mechanism:"Clerk MFA available; admin routes require MFA",          gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.3" },
  { id:"IA.L2-3.5.4",  domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Replay-Resistant Auth",    description:"Employ replay-resistant authentication mechanisms.",   status:"MET", mechanism:"Clerk JWT with short expiry + refresh tokens",           gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.4" },
  { id:"IA.L2-3.5.5",  domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Identifier Reuse",         description:"Prohibit reuse of identifiers for a defined period.",  status:"MET", mechanism:"Clerk prevents identifier reuse by design",              gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.5" },
  { id:"IA.L2-3.5.6",  domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Identifier Handling",      description:"Disable identifiers after defined inactivity.",        status:"MET", mechanism:"Clerk deactivates inactive users on schedule",            gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.6" },
  { id:"IA.L2-3.5.7",  domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Password Complexity",      description:"Enforce minimum password complexity.",                 status:"MET", mechanism:"Clerk password policy: min 8 chars, complexity required", gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.7" },
  { id:"IA.L2-3.5.8",  domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Password Reuse",           description:"Prohibit password reuse for a specified number.",      status:"MET", mechanism:"Clerk password history enforced",                        gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.8" },
  { id:"IA.L2-3.5.9",  domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Temporary Passwords",      description:"Allow temporary password use with change requirement.",status:"MET", mechanism:"Clerk temporary password flow enabled",                  gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.9" },
  { id:"IA.L2-3.5.10", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Cryptographic Passwords",  description:"Store and transmit only cryptographically-protected passwords.", status:"MET", mechanism:"Clerk bcrypt storage; TLS in transit",          gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.10" },
  { id:"IA.L2-3.5.11", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Obscure Feedback",         description:"Obscure feedback of authentication information.",      status:"MET", mechanism:"No password echo in login UI",                           gpReceipt:"L1IA-CR", otComplyFilter:"IA.L2-3.5.11" },
  // IR
  { id:"IR.L2-3.6.1", domain:"IR", domainFull:"Incident Response", level:"L2", title:"IR Capability",         description:"Establish an operational incident-handling capability.", status:"MET", mechanism:"Incident response plan documented; SIEM bridge active",  gpReceipt:"CAIR-CR", otComplyFilter:"IR.L2-3.6.1" },
  { id:"IR.L2-3.6.2", domain:"IR", domainFull:"Incident Response", level:"L2", title:"Track & Report Incidents", description:"Track, document, and report incidents to authorities.", status:"MET", mechanism:"Incidents logged with VeriGate CRTA; relay to authorities",gpReceipt:"CAIR-CR", otComplyFilter:"IR.L2-3.6.2" },
  { id:"IR.L2-3.6.3", domain:"IR", domainFull:"Incident Response", level:"L2", title:"Test IR Capability",     description:"Test the organizational incident response capability.", status:"MET",    mechanism:"AI escape simulation pen test gate quarterly",            gpReceipt:"CAIR-CR", otComplyFilter:"IR.L2-3.6.3" },
  // MA
  { id:"MA.L2-3.7.1", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Perform Maintenance",      description:"Perform maintenance on organizational systems.",          status:"N/A",     mechanism:"Cloud-hosted; maintenance by IaaS provider SLA",          gpReceipt:"L1SI-CR", otComplyFilter:"MA.L2-3.7.1" },
  { id:"MA.L2-3.7.2", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Control Maintenance",      description:"Provide controls on tools and personnel for maintenance.", status:"N/A",    mechanism:"Cloud-hosted; maintenance tooling inherited from IaaS",   gpReceipt:"L1SI-CR", otComplyFilter:"MA.L2-3.7.2" },
  { id:"MA.L2-3.7.3", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Equipment Sanitization",   description:"Ensure equipment removed for maintenance is sanitized.",  status:"N/A",     mechanism:"Cloud-hosted; physical media N/A",                        gpReceipt:"L1SI-CR", otComplyFilter:"MA.L2-3.7.3" },
  { id:"MA.L2-3.7.4", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Check Media",              description:"Check media containing diagnostic programs for malicious code.", status:"MET", mechanism:"SAST scan on all tooling; HoundDog secrets scanner",  gpReceipt:"L1SI-CR", otComplyFilter:"MA.L2-3.7.4" },
  { id:"MA.L2-3.7.5", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Nonlocal Maintenance",     description:"Require MFA for remote maintenance sessions.",            status:"PARTIAL", mechanism:"Admin routes require MFA; remote maintenance SOP documented",gpReceipt:"L1IA-CR", otComplyFilter:"MA.L2-3.7.5" },
  { id:"MA.L2-3.7.6", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Maintenance Personnel",    description:"Supervise maintenance activities of personnel without required access.", status:"N/A", mechanism:"Cloud-hosted; datacenter maintenance supervision by IaaS", gpReceipt:"L1SI-CR", otComplyFilter:"MA.L2-3.7.6" },
  // MP
  { id:"MP.L2-3.8.1", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Protect System Media",        description:"Protect system media, both paper and digital.",        status:"MET",     mechanism:"Object storage encrypted at rest; access-controlled",     gpReceipt:"L1MP-CR", otComplyFilter:"MP.L2-3.8.1" },
  { id:"MP.L2-3.8.2", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Media Access Limits",         description:"Limit access to CUI on system media to authorized users.", status:"MET",  mechanism:"Object storage scoped by user; no anonymous reads",       gpReceipt:"L1MP-CR", otComplyFilter:"MP.L2-3.8.2" },
  { id:"MP.L1-3.8.3", domain:"MP", domainFull:"Media Protection", level:"L1", title:"Media Sanitization",          description:"Sanitize or destroy system media before disposal.",     status:"MET",     mechanism:"Cloud decommission processes via IaaS provider SLA",       gpReceipt:"L1MP-CR", otComplyFilter:"MP.L1-3.8.3" },
  { id:"MP.L2-3.8.4", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Mark Media",                  description:"Mark media with necessary CUI markings.",              status:"PARTIAL", mechanism:"CUI markings on generated documents; physical marking N/A",gpReceipt:"L1MP-CR", otComplyFilter:"MP.L2-3.8.4" },
  { id:"MP.L2-3.8.5", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Control Media Access",        description:"Control access to media containing CUI during transport.", status:"MET",  mechanism:"Encrypted transfer; TLS enforced on all data in transit",  gpReceipt:"L1MP-CR", otComplyFilter:"MP.L2-3.8.5" },
  { id:"MP.L2-3.8.6", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Portable Storage Encryption", description:"Implement cryptographic mechanisms to protect CUI on portable storage.", status:"MET", mechanism:"No CUI on portable storage; encrypted object storage only", gpReceipt:"L1MP-CR", otComplyFilter:"MP.L2-3.8.6" },
  { id:"MP.L2-3.8.7", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Control Removable Media",     description:"Control use of removable media on system components.", status:"N/A",      mechanism:"Cloud-hosted; no removable media access",                 gpReceipt:"L1MP-CR", otComplyFilter:"MP.L2-3.8.7" },
  { id:"MP.L2-3.8.8", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Prohibit Removable Media",    description:"Prohibit use of portable storage without identifiable owner.", status:"N/A", mechanism:"Cloud-hosted; N/A",                                    gpReceipt:"L1MP-CR", otComplyFilter:"MP.L2-3.8.8" },
  { id:"MP.L2-3.8.9", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Protect Backups",             description:"Protect the confidentiality of backup CUI.",          status:"MET",     mechanism:"Encrypted backups; access-controlled storage",            gpReceipt:"L1MP-CR", otComplyFilter:"MP.L2-3.8.9" },
  // PE
  { id:"PE.L1-3.10.1", domain:"PE", domainFull:"Physical Protection", level:"L1", title:"Limit Physical Access",       description:"Limit physical access to authorized individuals.",    status:"N/A",     mechanism:"Cloud-hosted; physical access governed by IaaS provider",  gpReceipt:"L1PE-CR", otComplyFilter:"PE.L1-3.10.1" },
  { id:"PE.L2-3.10.2", domain:"PE", domainFull:"Physical Protection", level:"L2", title:"Monitor Facility",             description:"Protect and monitor the physical facility.",           status:"N/A",     mechanism:"Cloud-hosted; facility monitoring by IaaS provider SLA",   gpReceipt:"L1PE-CR", otComplyFilter:"PE.L2-3.10.2" },
  { id:"PE.L1-3.10.3", domain:"PE", domainFull:"Physical Protection", level:"L1", title:"Escort Visitors",              description:"Escort visitors and monitor visitor activity.",        status:"N/A",     mechanism:"Cloud-hosted; visitor controls by IaaS provider",          gpReceipt:"L1PE-CR", otComplyFilter:"PE.L1-3.10.3" },
  { id:"PE.L1-3.10.4", domain:"PE", domainFull:"Physical Protection", level:"L1", title:"Audit Physical Access Logs",   description:"Maintain audit logs of physical access.",             status:"N/A",     mechanism:"Cloud-hosted; physical access logs by IaaS provider",      gpReceipt:"L1PE-CR", otComplyFilter:"PE.L1-3.10.4" },
  { id:"PE.L1-3.10.5", domain:"PE", domainFull:"Physical Protection", level:"L1", title:"Manage Physical Access Devices",description:"Control and manage physical access devices.",         status:"N/A",     mechanism:"Cloud-hosted; N/A",                                        gpReceipt:"L1PE-CR", otComplyFilter:"PE.L1-3.10.5" },
  { id:"PE.L2-3.10.6", domain:"PE", domainFull:"Physical Protection", level:"L2", title:"Alternative Work Sites",      description:"Enforce safeguarding measures for CUI at alternate work sites.", status:"MET", mechanism:"VPN + Clerk auth for remote work; policy documented",    gpReceipt:"L1PE-CR", otComplyFilter:"PE.L2-3.10.6" },
  // PL
  { id:"PL.L2-3.8.1b", domain:"PL", domainFull:"Planning", level:"L2", title:"Rules of Behavior",  description:"Establish and provide rules of behavior for authorized users.", status:"MET", mechanism:"Acceptable use policy in security briefing",              gpReceipt:"PLSP-CR", otComplyFilter:"PL.L2-3.8.1b" },
  { id:"PL.L2-3.8.2b", domain:"PL", domainFull:"Planning", level:"L2", title:"System Security Plan",description:"Develop, document, and update system security plans.",           status:"MET", mechanism:"SSP documented via PLSP-CR / PLSA-CR chain",               gpReceipt:"PLSP-CR", otComplyFilter:"PL.L2-3.8.2b" },
  // PS
  { id:"PS.L2-3.9.1", domain:"PS", domainFull:"Personnel Security", level:"L2", title:"Screen Individuals",   description:"Screen individuals prior to authorizing access.", status:"MET", mechanism:"Background check requirement documented in HR policy",  gpReceipt:"L1SP-CR", otComplyFilter:"PS.L2-3.9.1" },
  { id:"PS.L2-3.9.2", domain:"PS", domainFull:"Personnel Security", level:"L2", title:"Terminate Access",     description:"Protect CUI during and after personnel actions.",  status:"MET", mechanism:"Clerk account deactivation on offboarding; access revocation SOP", gpReceipt:"L1SP-CR", otComplyFilter:"PS.L2-3.9.2" },
  // RA
  { id:"RA.L2-3.11.1", domain:"RA", domainFull:"Risk Assessment", level:"L2", title:"Risk Assessment",          description:"Periodically assess risk to organizational operations.", status:"MET", mechanism:"SpiderClaw continuous risk assessment; monthly review",  gpReceipt:"RASC-CR", otComplyFilter:"RA.L2-3.11.1" },
  { id:"RA.L2-3.11.2", domain:"RA", domainFull:"Risk Assessment", level:"L2", title:"Vulnerability Scanning",   description:"Scan for vulnerabilities periodically.",                status:"MET", mechanism:"pnpm audit + SAST + HoundDog on every push",             gpReceipt:"RARS-CR", otComplyFilter:"RA.L2-3.11.2" },
  { id:"RA.L2-3.11.3", domain:"RA", domainFull:"Risk Assessment", level:"L2", title:"Remediate Vulnerabilities",description:"Remediate vulnerabilities in accordance with risk assessments.", status:"MET", mechanism:"KEV catalog cross-check; critical vulns patched in <7 days", gpReceipt:"RACR-CR", otComplyFilter:"RA.L2-3.11.3" },
  // CA
  { id:"CA.L2-3.12.1", domain:"CA", domainFull:"Security Assessment", level:"L2", title:"Assess Security Controls", description:"Periodically assess security controls.", status:"MET", mechanism:"SpiderClaw + CASC-CR periodic assessment chain",           gpReceipt:"CASC-CR", otComplyFilter:"CA.L2-3.12.1" },
  { id:"CA.L2-3.12.2", domain:"CA", domainFull:"Security Assessment", level:"L2", title:"Plan of Action",          description:"Develop and implement plans of action to correct deficiencies.", status:"MET", mechanism:"PoAM generated via SpiderClaw gap analysis; ATOR-CR",   gpReceipt:"CAFN-CR", otComplyFilter:"CA.L2-3.12.2" },
  { id:"CA.L2-3.12.3", domain:"CA", domainFull:"Security Assessment", level:"L2", title:"Monitor Security Controls",description:"Monitor security controls on an ongoing basis.", status:"MET",    mechanism:"Continuous monitoring: SpiderClaw + AIGoverner cycle",    gpReceipt:"CAPT-CR", otComplyFilter:"CA.L2-3.12.3" },
  { id:"CA.L2-3.12.4", domain:"CA", domainFull:"Security Assessment", level:"L2", title:"System Security Plan",    description:"Develop, document, and periodically update system security plans.", status:"MET", mechanism:"SSP via PLSP-CR chain; updated on policy change",      gpReceipt:"CASC-CR", otComplyFilter:"CA.L2-3.12.4" },
  // SC
  { id:"SC.L1-3.13.1",  domain:"SC", domainFull:"System & Comms Protection", level:"L1", title:"Boundary Protection",        description:"Monitor, control, and protect communications at external boundaries.", status:"MET", mechanism:"CORS + SSRF guard + proxy boundary", gpReceipt:"L1SC-CR", otComplyFilter:"SC.L1-3.13.1" },
  { id:"SC.L2-3.13.2",  domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Architectural Design",       description:"Employ architectural designs and systems engineering principles.",     status:"MET", mechanism:"Separation of frontend/API/DB layers; enclave boundary",gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.2" },
  { id:"SC.L2-3.13.3",  domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Separate User & Mgmt",      description:"Separate user functionality from system management functionality.",    status:"MET", mechanism:"Admin routes on separate path prefix; no shared code",  gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.3" },
  { id:"SC.L2-3.13.4",  domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Shared Resource Control",    description:"Prevent unauthorized information transfer via shared system resources.", status:"MET", mechanism:"Process isolation; no shared memory between tenants",  gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.4" },
  { id:"SC.L1-3.13.5",  domain:"SC", domainFull:"System & Comms Protection", level:"L1", title:"Public/Non-Public Separation",description:"Implement subnetworks for publicly accessible system components.",    status:"MET", mechanism:"Public routes separated from internal API routes",     gpReceipt:"L1SC-CR", otComplyFilter:"SC.L1-3.13.5" },
  { id:"SC.L2-3.13.6",  domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Network Comms by Exception", description:"Deny network communications traffic by default.",                    status:"MET", mechanism:"Default-deny CORS; explicit allowlist for each origin", gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.6" },
  { id:"SC.L2-3.13.7",  domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Split Tunneling",            description:"Prevent split tunneling for remote devices.",                        status:"MET", mechanism:"VPN policy enforced; no split tunnel allowed",          gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.7" },
  { id:"SC.L2-3.13.8",  domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Data in Transit",            description:"Implement cryptographic mechanisms to prevent unauthorized disclosure.", status:"MET", mechanism:"TLS 1.3 enforced on all endpoints; HSTS enabled",    gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.8" },
  { id:"SC.L2-3.13.9",  domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Network Disconnect",         description:"Terminate network connections after defined period of inactivity.",    status:"MET", mechanism:"Session timeout 30 min; API keepalive bounded",        gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.9" },
  { id:"SC.L2-3.13.10", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Key Management",             description:"Establish and manage cryptographic keys.",                           status:"MET", mechanism:"SESSION_SECRET in Replit secrets vault; key rotation policy", gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.10" },
  { id:"SC.L2-3.13.11", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"FIPS Validated Cryptography",description:"Employ FIPS-validated cryptography.",                               status:"PARTIAL", mechanism:"Node.js FIPS mode enabled on enclave; full FIPS in progress", gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.11" },
  { id:"SC.L2-3.13.12", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Prohibit Remote Activation", description:"Prohibit remote activation of collaborative computing devices.",     status:"MET", mechanism:"No collaborative computing features exposed to end users", gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.12" },
  { id:"SC.L2-3.13.13", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Mobile Code",                description:"Control and monitor the use of mobile code.",                        status:"MET", mechanism:"CSP prevents unauthorized script execution",             gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.13" },
  { id:"SC.L2-3.13.14", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"VoIP",                       description:"Control and monitor the use of VoIP technologies.",                  status:"N/A",    mechanism:"No VoIP functionality in the system",                    gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.14" },
  { id:"SC.L2-3.13.15", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Communications Authenticity", description:"Protect the authenticity of communications sessions.",               status:"MET", mechanism:"JWT session tokens + HMAC audit chain",                  gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.15" },
  { id:"SC.L2-3.13.16", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Data at Rest",               description:"Protect the confidentiality of CUI at rest.",                        status:"MET", mechanism:"Postgres encrypted at rest via IaaS; object storage encrypted", gpReceipt:"L1SC-CR", otComplyFilter:"SC.L2-3.13.16" },
  // SI
  { id:"SI.L1-3.14.1", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Flaw Remediation",      description:"Identify, report, and correct system flaws.",          status:"MET", mechanism:"pnpm audit CI gate; SAST; Snyk",                       gpReceipt:"L1SI-CR", otComplyFilter:"SI.L1-3.14.1" },
  { id:"SI.L1-3.14.2", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Malicious Code Protection",description:"Provide protection from malicious code.",              status:"MET", mechanism:"SAST + HoundDog + dependency audit on every push",    gpReceipt:"L1SI-CR", otComplyFilter:"SI.L1-3.14.2" },
  { id:"SI.L2-3.14.3", domain:"SI", domainFull:"System & Info Integrity", level:"L2", title:"Security Alerts",       description:"Monitor security alerts and advisories.",              status:"MET", mechanism:"CISA KEV daily ingest; alert relay to admin",          gpReceipt:"L1SI-CR", otComplyFilter:"SI.L2-3.14.3" },
  { id:"SI.L1-3.14.4", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Update Malicious Code", description:"Update malicious code protection mechanisms.",         status:"MET", mechanism:"Automated dependency update pipeline; SAST updated weekly", gpReceipt:"L1SI-CR", otComplyFilter:"SI.L1-3.14.4" },
  { id:"SI.L1-3.14.5", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Periodic Scans",        description:"Perform periodic scans of systems.",                  status:"MET", mechanism:"Security scan workflow runs on schedule + every push",   gpReceipt:"L1SI-CR", otComplyFilter:"SI.L1-3.14.5" },
  { id:"SI.L1-3.14.6", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Monitor Security",       description:"Monitor systems to detect attacks and indicators.",   status:"MET", mechanism:"SIEM bridge + SpiderClaw anomaly detection",           gpReceipt:"L1SI-CR", otComplyFilter:"SI.L1-3.14.6" },
  { id:"SI.L1-3.14.7", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Identify Unauthorized Use",description:"Identify unauthorized use of systems.",             status:"MET", mechanism:"Audit log + anomaly alert on unexpected admin actions", gpReceipt:"L1SI-CR", otComplyFilter:"SI.L1-3.14.7" },
  // SA
  { id:"SA.L2-3.15.1", domain:"SA", domainFull:"System & Services Acquisition", level:"L2", title:"Security Reqs in Acquisition",description:"Include security requirements in acquisition contracts.", status:"PARTIAL", mechanism:"Vendor security questionnaire in progress; DSSC-CR chain", gpReceipt:"DSSC-CR", otComplyFilter:"SA.L2-3.15.1" },
  { id:"SA.L2-3.15.2", domain:"SA", domainFull:"System & Services Acquisition", level:"L2", title:"Control External Services",  description:"Control and monitor the use of external systems.", status:"MET",     mechanism:"External service allowlist; CORS + SSRF guard enforced",   gpReceipt:"DSSC-CR", otComplyFilter:"SA.L2-3.15.2" },
  // SR
  { id:"SR.L2-3.16.1", domain:"SR", domainFull:"Supply Chain Risk Management", level:"L2", title:"Supply Chain Risk Assessment",description:"Periodically assess risk in supply chain.", status:"PARTIAL", mechanism:"DSCR-CR supply chain assessment; formal SCRM plan in progress", gpReceipt:"DSCR-CR", otComplyFilter:"SR.L2-3.16.1" },
  { id:"SR.L2-3.16.2", domain:"SR", domainFull:"Supply Chain Risk Management", level:"L2", title:"Notify Re Supply Chain",     description:"Notify organizations of supply chain risks.", status:"MET",     mechanism:"KEV catalog cross-check for supply chain vulns; relay to BFS",    gpReceipt:"DSCR-CR", otComplyFilter:"SR.L2-3.16.2" },
  { id:"SR.L2-3.16.3", domain:"SR", domainFull:"Supply Chain Risk Management", level:"L2", title:"Use Trustworthy Components",  description:"Employ only trustworthy components.", status:"MET",            mechanism:"pnpm lockfile pinning; dependency audit CI gate",                  gpReceipt:"DSSC-CR", otComplyFilter:"SR.L2-3.16.3" },
];

// ── Score helpers ─────────────────────────────────────────────────────────────

function computeScore(practices: Practice[]) {
  const met     = practices.filter(p => p.status === "MET").length;
  const partial = practices.filter(p => p.status === "PARTIAL").length;
  const notMet  = practices.filter(p => p.status === "NOT_MET").length;
  const na      = practices.filter(p => p.status === "N/A").length;
  const applicable = practices.length - na;
  const sprs = met - (partial * 1) - (notMet * 5);  // simplified SPRS
  return { met, partial, notMet, na, applicable, total: practices.length, sprs };
}

function buildDomainSummary() {
  const map = new Map<string, { domainFull: string; practices: Practice[] }>();
  for (const p of PRACTICES) {
    if (!map.has(p.domain)) map.set(p.domain, { domainFull: p.domainFull, practices: [] });
    map.get(p.domain)!.practices.push(p);
  }
  return Array.from(map.entries()).map(([domain, { domainFull, practices }]) => {
    const { met, partial, notMet, na, applicable, total } = computeScore(practices);
    const pct = applicable > 0 ? Math.round((met / applicable) * 100) : 100;
    return { domain, domainFull, total, met, partial, notMet, na, pct };
  });
}

// ── GET /status ───────────────────────────────────────────────────────────────

router.get("/status", requireAuth, (_req: Request, res: Response) => {
  const score = computeScore(PRACTICES);
  const domains = buildDomainSummary();
  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  const evidenceCount = Object.keys(remarks).length;

  res.json({
    generatedAt: new Date().toISOString(),
    framework: "CMMC Level 2",
    version: "v2.0",
    reference: "32 CFR Part 170 · NIST SP 800-171 Rev 2",
    score: {
      total: score.total,
      met: score.met,
      partial: score.partial,
      notMet: score.notMet,
      na: score.na,
      applicable: score.applicable,
      pct: score.applicable > 0 ? Math.round((score.met / score.applicable) * 100) : 100,
      sprs: score.sprs,
    },
    domains,
    evidenceItemsRecorded: evidenceCount,
    otComplyIntelligenceUrl: "/api/otcomply/intelligence/parsed",
    poamCount: PRACTICES.filter(p => p.status === "NOT_MET" || p.status === "PARTIAL").length,
    overdueCount: 0,   // CMMC hub uses a separate POAM store; overdue detection in a follow-up
    readyForAssessment: score.notMet === 0,
  });
});

// ── GET /evidence ─────────────────────────────────────────────────────────────

router.get("/evidence", requireAuth, (_req: Request, res: Response) => {
  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  const practices = PRACTICES.map(p => ({
    ...p,
    remarks: remarks[p.id] ?? "",
    otComplyLink: `otcomply://intelligence?practice=${encodeURIComponent(p.id)}`,
    otComplyApiLink: `/api/otcomply/intelligence/parsed?practice=${encodeURIComponent(p.id)}`,
    hasOtComplyEvidence: false, // will be enriched when OTComply parses upload
  }));
  res.json({ practices, total: practices.length });
});

// ── PATCH /evidence/:id/remarks ───────────────────────────────────────────────

router.patch("/evidence/:id/remarks", requireAuth, (req: Request, res: Response) => {
  const id = String(req.params["id"] ?? "");
  const { remarks } = req.body as { remarks?: string };
  if (typeof remarks !== "string") { res.status(400).json({ error: "remarks must be a string" }); return; }
  const existing = readJson<Record<string, string>>(REMARKS_PATH, {});
  existing[id] = remarks;
  writeJson(REMARKS_PATH, existing);
  res.json({ ok: true, id, remarks });
});

// ── GET /poam ─────────────────────────────────────────────────────────────────

router.get("/poam", requireAuth, (_req: Request, res: Response) => {
  const notes = readJson<Record<string, string[]>>(POAM_NOTES_PATH, {});
  const items = PRACTICES
    .filter(p => p.status === "NOT_MET" || p.status === "PARTIAL")
    .map((p, i) => ({
      poamId:           `GP-POAM-${(i + 1).toString().padStart(3, "0")}`,
      practiceId:       p.id,
      domain:           p.domain,
      domainFull:       p.domainFull,
      title:            p.title,
      status:           p.status,
      weakness:         p.status === "PARTIAL" ? `Partial coverage — ${p.mechanism}` : `Not implemented — ${p.description}`,
      scheduledCompletion: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10), // 90 days
      resourcesRequired: "Platform engineering team",
      milestonesWithDates: [
        { milestone: "Gap analysis complete",   date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) },
        { milestone: "Remediation implemented", date: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) },
        { milestone: "Evidence recorded",       date: new Date(Date.now() + 75 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) },
        { milestone: "Control validated",       date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) },
      ],
      notes: notes[p.id] ?? [],
    }));
  res.json({ items, count: items.length, generatedAt: new Date().toISOString() });
});

// ── POST /poam/:id/note ───────────────────────────────────────────────────────

router.post("/poam/:id/note", requireAuth, (req: Request, res: Response) => {
  const id = String(req.params["id"] ?? "");
  const { note } = req.body as { note?: string };
  if (!note?.trim()) { res.status(400).json({ error: "note is required" }); return; }
  const all = readJson<Record<string, string[]>>(POAM_NOTES_PATH, {});
  const existing: string[] = all[id] ?? [];
  existing.push(`${new Date().toISOString()} — ${note.trim()}`);
  all[id] = existing;
  writeJson(POAM_NOTES_PATH, all);
  res.json({ ok: true, id, notes: all[id] });
});

// ── GET /export/compliance.xlsx ───────────────────────────────────────────────

router.get("/export/compliance.xlsx", requireAuth, async (_req: Request, res: Response) => {
  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  const wb = new ExcelJS.Workbook();
  wb.creator = "Guardian Posse CMMC Evidence Hub";
  wb.created = new Date();

  // ── Sheet 1: Compliance Scorecard ──────────────────────────────────────────
  const scoreSheet = wb.addWorksheet("Compliance Scorecard");
  scoreSheet.columns = [
    { header: "Practice ID",    key: "id",          width: 20 },
    { header: "Domain",         key: "domain",       width: 12 },
    { header: "Domain Name",    key: "domainFull",   width: 32 },
    { header: "Level",          key: "level",        width: 8  },
    { header: "Title",          key: "title",        width: 38 },
    { header: "Status",         key: "status",       width: 14 },
    { header: "Mechanism / Evidence",key: "mechanism",width: 60 },
    { header: "GP Receipt",     key: "gpReceipt",    width: 14 },
    { header: "OT Comply Link", key: "otComplyLink", width: 50 },
    { header: "Remarks",        key: "remarks",      width: 50 },
  ];
  // Style header row
  const scoreHeader = scoreSheet.getRow(1);
  scoreHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  scoreHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A237E" } };
  scoreHeader.alignment = { wrapText: true };

  const STATUS_COLOR: Record<string, string> = {
    MET:     "FFE8F5E9",
    PARTIAL: "FFFFF9C4",
    NOT_MET: "FFFFEBEE",
    "N/A":   "FFF5F5F5",
  };

  PRACTICES.forEach(p => {
    const row = scoreSheet.addRow({
      id:          p.id,
      domain:      p.domain,
      domainFull:  p.domainFull,
      level:       p.level,
      title:       p.title,
      status:      p.status,
      mechanism:   p.mechanism,
      gpReceipt:   p.gpReceipt,
      otComplyLink:`/api/otcomply/intelligence/parsed?practice=${p.id}`,
      remarks:     remarks[p.id] ?? "",
    });
    const color = STATUS_COLOR[p.status] ?? "FFF5F5F5";
    row.getCell("status").fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
    row.alignment = { wrapText: true };
  });

  // Freeze top row
  scoreSheet.views = [{ state: "frozen", ySplit: 1 }];
  scoreSheet.autoFilter = { from: "A1", to: "J1" };

  // ── Sheet 2: Domain Summary ────────────────────────────────────────────────
  const domainSheet = wb.addWorksheet("Domain Summary");
  domainSheet.columns = [
    { header: "Domain",    key: "domain",    width: 12 },
    { header: "Name",      key: "domainFull",width: 32 },
    { header: "Total",     key: "total",     width: 10 },
    { header: "MET",       key: "met",       width: 10 },
    { header: "PARTIAL",   key: "partial",   width: 10 },
    { header: "NOT MET",   key: "notMet",    width: 10 },
    { header: "N/A",       key: "na",        width: 10 },
    { header: "Score %",   key: "pct",       width: 12 },
    { header: "SPRS Est.", key: "sprs",      width: 12 },
  ];
  const domainHeader = domainSheet.getRow(1);
  domainHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  domainHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A237E" } };

  buildDomainSummary().forEach(d => {
    const sprsEst = d.met - d.partial - (d.notMet * 5);
    domainSheet.addRow({ ...d, sprs: sprsEst });
  });

  const score = computeScore(PRACTICES);
  domainSheet.addRow({});
  const totalRow = domainSheet.addRow({
    domain: "TOTAL", domainFull: "All Domains", total: score.total,
    met: score.met, partial: score.partial, notMet: score.notMet, na: score.na,
    pct: score.applicable > 0 ? Math.round((score.met / score.applicable) * 100) : 100,
    sprs: score.sprs,
  });
  totalRow.font = { bold: true };

  domainSheet.views = [{ state: "frozen", ySplit: 1 }];

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-cmmc-l2-compliance-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// ── GET /export/poam.xlsx ─────────────────────────────────────────────────────

router.get("/export/poam.xlsx", requireAuth, async (_req: Request, res: Response) => {
  const notes = readJson<Record<string, string[]>>(POAM_NOTES_PATH, {});
  const poamItems = PRACTICES.filter(p => p.status === "NOT_MET" || p.status === "PARTIAL");

  const wb = new ExcelJS.Workbook();
  wb.creator = "Guardian Posse CMMC Evidence Hub";
  wb.created = new Date();

  const sheet = wb.addWorksheet("Plan of Action & Milestones");

  // DoD 12-column PoAM format
  sheet.columns = [
    { header: "PoAM ID",                   key: "poamId",          width: 18 },
    { header: "Control Number",             key: "practiceId",      width: 18 },
    { header: "Domain",                     key: "domain",          width: 12 },
    { header: "Domain Name",                key: "domainFull",      width: 28 },
    { header: "Weakness Name",              key: "title",           width: 36 },
    { header: "Weakness Description",       key: "weakness",        width: 55 },
    { header: "Point of Contact",           key: "poc",             width: 24 },
    { header: "Resources Required",         key: "resources",       width: 30 },
    { header: "Scheduled Completion",       key: "scheduledCompletion", width: 20 },
    { header: "Milestone with Completion Date", key: "milestones",  width: 60 },
    { header: "Status",                     key: "status",          width: 12 },
    { header: "Notes / Corrective Actions", key: "notes",           width: 60 },
  ];

  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC62828" } };
  header.alignment = { wrapText: true };

  poamItems.forEach((p, i) => {
    const milestones = [
      `14 days: Gap analysis complete`,
      `60 days: Remediation implemented`,
      `75 days: Evidence recorded`,
      `90 days: Control validated`,
    ].join("\n");
    const scheduled = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const poamId = `GP-POAM-${(i + 1).toString().padStart(3, "0")}`;
    const itemNotes = (notes[p.id] ?? []).join("\n") || "(no notes yet)";
    const row = sheet.addRow({
      poamId,
      practiceId:         p.id,
      domain:             p.domain,
      domainFull:         p.domainFull,
      title:              p.title,
      weakness:           p.status === "PARTIAL" ? `Partial coverage — ${p.mechanism}` : p.description,
      poc:                "Platform Engineering / ISSO",
      resources:          "Platform engineering team + CMMC consultant",
      scheduledCompletion: scheduled,
      milestones,
      status:             p.status,
      notes:              itemNotes,
    });
    row.alignment = { wrapText: true, vertical: "top" };
    const statusColor = p.status === "PARTIAL" ? "FFFFF9C4" : "FFFFEBEE";
    row.getCell("status").fill = { type: "pattern", pattern: "solid", fgColor: { argb: statusColor } };
  });

  // Summary at top
  sheet.insertRow(1, {});
  sheet.insertRow(1, { poamId: `Guardian Posse CMMC L2 Plan of Action & Milestones — Generated ${new Date().toISOString().slice(0,10)}` });
  sheet.insertRow(2, { poamId: `Total PoAM Items: ${poamItems.length} | Partial: ${poamItems.filter(p=>p.status==="PARTIAL").length} | Not Met: ${poamItems.filter(p=>p.status==="NOT_MET").length}` });
  sheet.insertRow(3, {});
  const titleRow = sheet.getRow(1);
  titleRow.font = { bold: true, size: 14 };

  sheet.views = [{ state: "frozen", ySplit: 5 }];

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-cmmc-l2-poam-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// ── GET /export/status-report.xlsx ───────────────────────────────────────────

router.get("/export/status-report.xlsx", requireAuth, async (_req: Request, res: Response) => {
  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  const notes   = readJson<Record<string, string[]>>(POAM_NOTES_PATH, {});
  const score   = computeScore(PRACTICES);
  const domains = buildDomainSummary();

  const wb = new ExcelJS.Workbook();
  wb.creator = "Guardian Posse CMMC Evidence Hub";
  wb.created = new Date();

  // ── Executive Summary ─────────────────────────────────────────────────────
  const summarySheet = wb.addWorksheet("Executive Summary");
  const now = new Date().toISOString().slice(0, 10);

  const addSummaryRow = (label: string, value: string | number, bold = false) => {
    const row = summarySheet.addRow([label, value]);
    if (bold) { row.font = { bold: true }; }
    row.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE3F2FD" } };
  };

  summarySheet.getColumn(1).width = 40;
  summarySheet.getColumn(2).width = 40;

  summarySheet.addRow(["GUARDIAN POSSE — CMMC L2 STATUS REPORT", now]).font = { bold: true, size: 16 };
  summarySheet.addRow([]);
  addSummaryRow("Framework", "CMMC Level 2 (32 CFR Part 170)", true);
  addSummaryRow("Assessment Date", now, true);
  addSummaryRow("Total Practices", score.total);
  addSummaryRow("MET", score.met);
  addSummaryRow("PARTIAL", score.partial);
  addSummaryRow("NOT MET", score.notMet);
  addSummaryRow("N/A (Cloud/IaaS)", score.na);
  addSummaryRow("Applicable Practices", score.applicable);
  addSummaryRow("Score %", `${Math.round((score.met / score.applicable) * 100)}%`, true);
  addSummaryRow("SPRS Estimate", score.sprs, true);
  addSummaryRow("Open PoAM Items", score.partial + score.notMet);
  addSummaryRow("Evidence Remarks Recorded", Object.keys(remarks).length);
  addSummaryRow("Assessment Status", score.notMet === 0 ? "READY FOR C3PAO PRE-ASSESSMENT" : "IN PROGRESS — PoAM ITEMS OPEN");

  summarySheet.addRow([]);
  summarySheet.addRow(["DOMAIN BREAKDOWN"]).font = { bold: true };
  summarySheet.addRow(["Domain", "Total", "MET", "PARTIAL", "NOT MET", "N/A", "Score %"]);
  domains.forEach(d => { summarySheet.addRow([d.domainFull, d.total, d.met, d.partial, d.notMet, d.na, `${d.pct}%`]); });

  // ── Compliance Detail ─────────────────────────────────────────────────────
  const detailSheet = wb.addWorksheet("Compliance Detail");
  detailSheet.columns = [
    { header: "Practice ID", key: "id",        width: 18 },
    { header: "Domain",      key: "domain",    width: 10 },
    { header: "Level",       key: "level",     width: 8  },
    { header: "Title",       key: "title",     width: 38 },
    { header: "Status",      key: "status",    width: 12 },
    { header: "GP Receipt",  key: "gpReceipt", width: 14 },
    { header: "Mechanism",   key: "mechanism", width: 55 },
    { header: "Remarks",     key: "remarks",   width: 40 },
  ];
  detailSheet.getRow(1).font = { bold: true };
  detailSheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A237E" } };
  detailSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  PRACTICES.forEach(p => {
    const row = detailSheet.addRow({ id: p.id, domain: p.domain, level: p.level, title: p.title, status: p.status, gpReceipt: p.gpReceipt, mechanism: p.mechanism, remarks: remarks[p.id] ?? "" });
    row.alignment = { wrapText: true };
  });

  // ── PoAM Summary ──────────────────────────────────────────────────────────
  const poamSheet = wb.addWorksheet("PoAM Summary");
  poamSheet.columns = [
    { header: "PoAM ID",    key: "poamId",    width: 16 },
    { header: "Control",    key: "id",        width: 18 },
    { header: "Domain",     key: "domain",    width: 10 },
    { header: "Title",      key: "title",     width: 38 },
    { header: "Status",     key: "status",    width: 12 },
    { header: "Due",        key: "due",       width: 14 },
    { header: "Notes",      key: "notes",     width: 50 },
  ];
  poamSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  poamSheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC62828" } };
  PRACTICES.filter(p => p.status !== "MET" && p.status !== "N/A").forEach((p, i) => {
    const due = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    poamSheet.addRow({ poamId: `GP-POAM-${(i+1).toString().padStart(3,"0")}`, id: p.id, domain: p.domain, title: p.title, status: p.status, due, notes: (notes[p.id] ?? []).join("; ") || "" });
  });

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-cmmc-l2-status-report-${new Date().toISOString().slice(0,10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// ── GET /export/status-report.pdf ─────────────────────────────────────────────

router.get("/export/status-report.pdf", requireAuth, async (_req: Request, res: Response) => {
  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  const score   = computeScore(PRACTICES);
  const domains = buildDomainSummary();
  const now     = new Date().toISOString().slice(0, 10);

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="gp-cmmc-l2-status-report-${now}.pdf"`);

  const doc = new PDFDocument({ margin: 60, size: "LETTER" });
  doc.pipe(res);

  const GP_NAVY  = "#1A237E";
  const GP_TEAL  = "#00838F";
  const MET_GRN  = "#2E7D32";
  const WARN_AMB = "#F57F17";
  const ERR_RED  = "#C62828";

  // ── Title page ────────────────────────────────────────────────────────────
  doc.fontSize(24).fillColor(GP_NAVY).font("Helvetica-Bold")
    .text("Guardian Posse", { align: "center" });
  doc.fontSize(18).fillColor(GP_TEAL).font("Helvetica")
    .text("CMMC Level 2 — Compliance Status Report", { align: "center" });
  doc.moveDown(0.5);
  doc.fontSize(12).fillColor("#555").text(`Generated: ${now}`, { align: "center" });
  doc.moveDown(2);

  // Score summary box
  const pct = score.applicable > 0 ? Math.round((score.met / score.applicable) * 100) : 100;
  doc.rect(doc.page.margins.left, doc.y, doc.page.width - doc.page.margins.left * 2, 90)
    .fill(GP_NAVY);
  const boxTop = doc.y - 90;
  doc.fillColor("#FFFFFF").fontSize(14).font("Helvetica-Bold")
    .text(`Score: ${pct}%   |   SPRS: ${score.sprs}`, doc.page.margins.left + 20, boxTop + 14, { width: 400 });
  doc.fontSize(11).font("Helvetica")
    .text(`MET: ${score.met}  |  PARTIAL: ${score.partial}  |  NOT MET: ${score.notMet}  |  N/A: ${score.na}`, doc.page.margins.left + 20, boxTop + 42);
  doc.text(`Open PoAM Items: ${score.partial + score.notMet}   |   Assessment: ${score.notMet === 0 ? "READY FOR C3PAO PRE-ASSESSMENT" : "IN PROGRESS"}`,
    doc.page.margins.left + 20, boxTop + 62);
  doc.y = boxTop + 100;
  doc.moveDown();

  // ── Domain summary table ──────────────────────────────────────────────────
  doc.addPage();
  doc.fillColor(GP_NAVY).fontSize(16).font("Helvetica-Bold").text("Domain Summary", { underline: false });
  doc.moveDown(0.5);

  const domCols = [100, 150, 50, 50, 55, 55, 55, 60];
  const domHeaders = ["Domain", "Name", "Total", "MET", "PARTIAL", "NOT MET", "N/A", "Score"];
  let x = doc.page.margins.left;
  const headerY = doc.y;
  doc.rect(x, headerY, doc.page.width - doc.page.margins.left * 2, 18).fill(GP_NAVY);
  doc.fillColor("#FFFFFF").fontSize(9).font("Helvetica-Bold");
  domHeaders.forEach((h, i) => {
    doc.text(h, x + 3, headerY + 4, { width: domCols[i]! - 4, lineBreak: false });
    x += domCols[i]!;
  });
  doc.y = headerY + 20;

  domains.forEach((d, ri) => {
    x = doc.page.margins.left;
    const rowY = doc.y;
    if (ri % 2 === 0) doc.rect(x, rowY, doc.page.width - doc.page.margins.left * 2, 16).fill("#F5F5F5");
    doc.fillColor(d.pct === 100 ? MET_GRN : d.pct >= 80 ? WARN_AMB : ERR_RED).fontSize(8).font("Helvetica");
    const rowData = [d.domain, d.domainFull, d.total, d.met, d.partial, d.notMet, d.na, `${d.pct}%`];
    rowData.forEach((v, i) => {
      doc.fillColor(i >= 2 ? (i === 3 ? MET_GRN : i === 4 ? WARN_AMB : i === 5 ? ERR_RED : "#555") : "#222");
      doc.text(String(v), x + 3, rowY + 3, { width: (domCols[i] ?? 60) - 4, lineBreak: false });
      x += domCols[i] ?? 60;
    });
    doc.y = rowY + 18;
  });

  doc.moveDown(1.5);

  // ── PoAM items ────────────────────────────────────────────────────────────
  const poamItems = PRACTICES.filter(p => p.status === "NOT_MET" || p.status === "PARTIAL");
  if (poamItems.length > 0) {
    doc.addPage();
    doc.fillColor(GP_NAVY).fontSize(16).font("Helvetica-Bold").text("Plan of Action & Milestones (PoAM)");
    doc.moveDown(0.5);
    doc.fillColor("#555").fontSize(9).font("Helvetica").text(`${poamItems.length} open items · Scheduled completion: 90 days`);
    doc.moveDown();

    poamItems.forEach((p, i) => {
      if (doc.y > doc.page.height - 120) doc.addPage();
      const iColor = p.status === "PARTIAL" ? WARN_AMB : ERR_RED;
      doc.fillColor(iColor).fontSize(10).font("Helvetica-Bold")
        .text(`GP-POAM-${(i+1).toString().padStart(3,"0")}  |  ${p.id}  |  ${p.status}`);
      doc.fillColor("#222").fontSize(9).font("Helvetica").text(`${p.domainFull} — ${p.title}`);
      doc.fillColor("#555").fontSize(8).text(`Mechanism: ${p.mechanism}`);
      const rem = remarks[p.id];
      if (rem) doc.fillColor(GP_TEAL).text(`Remarks: ${rem}`);
      doc.moveDown(0.5);
    });
  }

  // ── Practice detail (MET) ─────────────────────────────────────────────────
  doc.addPage();
  doc.fillColor(GP_NAVY).fontSize(16).font("Helvetica-Bold").text("Practice Evidence — MET Controls");
  doc.moveDown(0.5);
  const metItems = PRACTICES.filter(p => p.status === "MET");
  metItems.forEach(p => {
    if (doc.y > doc.page.height - 80) doc.addPage();
    doc.fillColor(MET_GRN).fontSize(9).font("Helvetica-Bold").text(`✓ ${p.id} — ${p.title}`);
    doc.fillColor("#555").fontSize(8).font("Helvetica").text(`${p.mechanism}`);
    const rem = remarks[p.id];
    if (rem) doc.fillColor(GP_TEAL).text(`Remarks: ${rem}`);
    doc.moveDown(0.3);
  });

  // Footer
  const totalPages = (doc as unknown as { bufferedPageRange?: () => { count: number } })
    .bufferedPageRange?.()?.count ?? 1;
  for (let pg = 0; pg < totalPages; pg++) {
    doc.switchToPage(pg);
    doc.fillColor("#AAA").fontSize(8)
      .text(`Guardian Posse CMMC L2 Status Report · ${now} · Page ${pg + 1} · Self-generated posture artifact — not a C3PAO certification`,
        doc.page.margins.left, doc.page.height - 40, { width: doc.page.width - doc.page.margins.left * 2, align: "center" });
  }

  doc.end();
});

// ── POST /export/email ────────────────────────────────────────────────────────

router.post("/export/email", requireAuth, async (req: Request, res: Response) => {
  const { to, subject, reportType, note } = req.body as {
    to: string; subject?: string; reportType: "compliance" | "poam" | "status"; note?: string;
  };
  if (!to || !to.includes("@")) { res.status(400).json({ error: "valid 'to' email required" }); return; }
  if (!["compliance","poam","status"].includes(reportType)) {
    res.status(400).json({ error: "reportType must be compliance | poam | status" }); return;
  }

  const gmailUser = process.env["GMAIL_USER"] ?? "kojie@guardianposse.com";
  const gmailPass = process.env["GMAIL_APP_PASSWORD"];
  if (!gmailPass) { res.status(503).json({ error: "Email not configured (GMAIL_APP_PASSWORD not set)" }); return; }

  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  const notes   = readJson<Record<string, string[]>>(POAM_NOTES_PATH, {});
  const score   = computeScore(PRACTICES);
  const now     = new Date().toISOString().slice(0, 10);
  const pct     = score.applicable > 0 ? Math.round((score.met / score.applicable) * 100) : 100;

  // Build Excel attachment in memory
  const wb = new ExcelJS.Workbook();
  wb.creator = "Guardian Posse CMMC Evidence Hub";
  wb.created = new Date();

  if (reportType === "compliance" || reportType === "status") {
    const sheet = wb.addWorksheet("Compliance Scorecard");
    sheet.columns = [
      { header: "Practice ID",    key: "id",        width: 20 },
      { header: "Domain",         key: "domain",    width: 12 },
      { header: "Level",          key: "level",     width: 8  },
      { header: "Title",          key: "title",     width: 38 },
      { header: "Status",         key: "status",    width: 14 },
      { header: "GP Receipt",     key: "gpReceipt", width: 14 },
      { header: "Mechanism",      key: "mechanism", width: 55 },
      { header: "OT Comply Link", key: "otComplyLink", width: 50 },
      { header: "Remarks",        key: "remarks",   width: 50 },
    ];
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A237E" } };
    PRACTICES.forEach(p => {
      sheet.addRow({ id: p.id, domain: p.domain, level: p.level, title: p.title, status: p.status, gpReceipt: p.gpReceipt, mechanism: p.mechanism, otComplyLink: `/api/otcomply/intelligence/parsed?practice=${p.id}`, remarks: remarks[p.id] ?? "" });
    });
  }

  if (reportType === "poam" || reportType === "status") {
    const poamSheet = wb.addWorksheet("PoAM");
    poamSheet.columns = [
      { header: "PoAM ID",   key: "poamId", width: 16 },
      { header: "Control",   key: "id",     width: 18 },
      { header: "Domain",    key: "domain", width: 10 },
      { header: "Title",     key: "title",  width: 38 },
      { header: "Status",    key: "status", width: 12 },
      { header: "Due",       key: "due",    width: 14 },
      { header: "Notes",     key: "notes",  width: 50 },
    ];
    poamSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    poamSheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC62828" } };
    PRACTICES.filter(p => p.status !== "MET" && p.status !== "N/A").forEach((p, i) => {
      const due = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      poamSheet.addRow({ poamId: `GP-POAM-${(i+1).toString().padStart(3,"0")}`, id: p.id, domain: p.domain, title: p.title, status: p.status, due, notes: (notes[p.id] ?? []).join("; ") });
    });
  }

  const buffer = await wb.xlsx.writeBuffer();

  const fileNameMap = { compliance: "gp-cmmc-compliance", poam: "gp-cmmc-poam", status: "gp-cmmc-status-report" };
  const fileName = `${fileNameMap[reportType]}-${now}.xlsx`;

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: gmailUser, pass: gmailPass },
  });

  const emailSubject = subject ?? `Guardian Posse CMMC L2 — ${reportType === "compliance" ? "Compliance Scorecard" : reportType === "poam" ? "Plan of Action & Milestones" : "Status Report"} — ${now}`;

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 600px;">
      <div style="background: #1A237E; color: white; padding: 24px 32px; border-radius: 8px 8px 0 0;">
        <h1 style="margin: 0; font-size: 20px;">Guardian Posse</h1>
        <p style="margin: 4px 0 0; opacity: 0.8;">CMMC Level 2 — ${reportType === "compliance" ? "Compliance Scorecard" : reportType === "poam" ? "Plan of Action & Milestones" : "Status Report"}</p>
      </div>
      <div style="background: #F5F5F5; padding: 24px 32px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
          <tr><td style="padding: 6px 0; color: #555;">Date</td><td style="font-weight: bold;">${now}</td></tr>
          <tr><td style="padding: 6px 0; color: #555;">Score</td><td style="font-weight: bold; color: #1A237E;">${pct}%</td></tr>
          <tr><td style="padding: 6px 0; color: #555;">SPRS Estimate</td><td style="font-weight: bold;">${score.sprs}</td></tr>
          <tr><td style="padding: 6px 0; color: #555;">MET / PARTIAL / NOT MET</td><td>${score.met} / ${score.partial} / ${score.notMet}</td></tr>
          <tr><td style="padding: 6px 0; color: #555;">Open PoAM Items</td><td style="color: ${score.partial + score.notMet > 0 ? "#C62828" : "#2E7D32"};">${score.partial + score.notMet}</td></tr>
          <tr><td style="padding: 6px 0; color: #555;">Assessment Status</td><td style="font-weight: bold;">${score.notMet === 0 ? "Ready for C3PAO Pre-Assessment" : "In Progress"}</td></tr>
        </table>
        ${note ? `<p style="border-left: 3px solid #1A237E; padding-left: 12px; color: #333;">${note}</p>` : ""}
        <p style="color: #777; font-size: 12px;">The attached Excel file contains the full ${reportType === "status" ? "status report with compliance scorecard and PoAM" : reportType} details. This is a self-generated posture artifact — not a C3PAO certification.</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `Guardian Posse Evidence Hub <${gmailUser}>`,
    to,
    subject: emailSubject,
    html: htmlBody,
    attachments: [{ filename: fileName, content: Buffer.from(buffer) }],
  });

  res.json({ ok: true, to, fileName, sentAt: new Date().toISOString() });
});

// ── POST /evidence/upload ─────────────────────────────────────────────────────

router.post("/evidence/upload", requireAuth, upload.single("file"), (req: Request, res: Response) => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
  const { practiceId, description } = req.body as { practiceId?: string; description?: string };
  const meta = {
    uploadId:    crypto.randomUUID(),
    practiceId:  practiceId ?? "unlinked",
    originalName:req.file.originalname,
    size:        req.file.size,
    mimetype:    req.file.mimetype,
    storedName:  req.file.filename,
    description: description ?? "",
    uploadedAt:  new Date().toISOString(),
    path:        req.file.path,
  };

  // Persist metadata alongside the file
  const metaPath = path.join(UPLOADS_DIR, `${req.file.filename}.meta.json`);
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));

  res.json({ ok: true, ...meta });
});

// ── GET /evidence/uploads ─────────────────────────────────────────────────────

router.get("/evidence/uploads", requireAuth, (_req: Request, res: Response) => {
  const files = fs.readdirSync(UPLOADS_DIR)
    .filter(f => f.endsWith(".meta.json"))
    .map(f => {
      try { return JSON.parse(fs.readFileSync(path.join(UPLOADS_DIR, f), "utf8")); }
      catch { return null; }
    })
    .filter(Boolean);
  res.json({ uploads: files, count: files.length });
});

export default router;
