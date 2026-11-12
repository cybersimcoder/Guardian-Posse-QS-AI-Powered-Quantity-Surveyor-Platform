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
 * POST /api/cmmc-hub/evidence/upload — retired legacy filesystem upload (410)
 *
 * ── CMMC Evidence Registry (durable, PostgreSQL-backed) ──────────────────────
 * POST /api/cmmc-hub/evidence/upload-url  — issue presigned PUT into evidence/ prefix
 * POST /api/cmmc-hub/evidence/artifacts   — finalize after client PUT; SHA-256; create links
 * GET  /api/cmmc-hub/evidence/artifacts   — list artifacts (optional ?controlId / ?projectId)
 * GET  /api/cmmc-hub/evidence/artifacts/:id/download — owner/admin-gated download
 * PATCH /api/cmmc-hub/evidence/links/:id  — accept or reject a suggested link
 */

import { Router, type Request, type Response } from "express";
import { requireClerkAdminOrLegacyAuth } from "../middleware/clerkOrLegacyAdmin.js";
import { getUserEmail, isAdmin, requireAdmin, requireActionToken } from "../middleware/security.js";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";
import * as crypto from "node:crypto";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import nodemailer from "nodemailer";
import { db, auditLogsTable } from "@workspace/db";
import {
  cmmcEvidenceArtifactsTable,
  cmmcEvidenceLinksTable,
  cmmcPolicyDocumentsTable,
  projectsTable,
  otcomplyProjectBindingsTable,
} from "@workspace/db";
import { eq, and, inArray, isNull } from "drizzle-orm";
import { ObjectStorageService, ObjectNotFoundError } from "../lib/objectStorage.js";
import { appendChainedAudit } from "../lib/audit-chain.js";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { isOTComplyProjectBindingSchemaReady } from "../lib/otcomplyProjectBindingSchema.js";
import { loadVerifiedNucleusFieldReceipt } from "../lib/nucleusFieldReceiptVerification.js";
import { cmmcReviewStatus } from "../services/evidencePackageIntegrity.js";
import {
  domainHash,
  emitGovernedTrainingEvent,
  type GovernedTrainingEventInput,
} from "../services/governedTrainingBridge.js";
import {
  LocalHubDocumentWriterError,
  writeLocalHubDocumentBytes,
  type LocalHubDocumentReceipt,
} from "../services/localHubDocumentWriter.js";

const router = Router();

/**
 * Produces a hash-only receipt for an actual evidence-mapping review. The
 * evidence fingerprint is the artifact's immutable SHA-256, not a label,
 * filename, rationale, or document body.
 */
export function evidenceMappingReviewTrainingEvent(input: {
  actorId: string;
  linkId: number;
  artifactId: string;
  artifactSha256: string;
  controlId: string;
  priorState: string;
  decision: "accepted" | "rejected";
}): GovernedTrainingEventInput {
  const actionId = `${input.linkId}:${input.artifactId}:${input.decision}`;
  return {
    eventClass: "approval.reviewed",
    tenantId: input.actorId,
    actorId: input.actorId,
    idempotencyKey: domainHash(
      "cmmc/evidence-mapping-review/idempotency/v1",
      `${actionId}:${input.artifactSha256}`,
    ),
    toolId: "cmmc-evidence-hub",
    toolVersion: "v1",
    runHash: domainHash("cmmc/evidence-mapping-review/run/v1", actionId),
    inputHash: domainHash(
      "cmmc/evidence-mapping-review/input/v1",
      `${input.artifactSha256}:${input.controlId}:${input.priorState}`,
    ),
    outputHash: domainHash(
      "cmmc/evidence-mapping-review/output/v1",
      `${input.artifactSha256}:${input.controlId}:${input.decision}`,
    ),
    contextHash: domainHash("cmmc/evidence-fingerprint/v1", input.artifactSha256),
    outcome: input.decision === "accepted" ? "accepted" : "rejected",
  };
}

/**
 * The primary review is already committed when this is called. If the
 * independent governed ledger is unavailable, retain a hash-only audit marker
 * without rolling back or misrepresenting the review outcome.
 */
async function emitEvidenceMappingReviewAfterSuccess(input: Parameters<typeof evidenceMappingReviewTrainingEvent>[0]): Promise<void> {
  try {
    await emitGovernedTrainingEvent(evidenceMappingReviewTrainingEvent(input));
  } catch {
    try {
      await db.insert(auditLogsTable).values({
        eventType: "governed_training.emission_failed",
        userEmail: null,
        ipAddress: null,
        userAgent: null,
        method: null,
        path: null,
        statusCode: null,
        latencyMs: null,
        metadata: {
          action: "evidence_mapping_review",
          failureClass: "emitter_unavailable",
          idempotencyKey: domainHash(
            "cmmc/evidence-mapping-review/failure-idempotency/v1",
            `${input.linkId}:${input.artifactId}:${input.decision}:${input.artifactSha256}`,
          ),
          evidenceFingerprint: input.artifactSha256,
          reviewRunHash: domainHash(
            "cmmc/evidence-mapping-review/run/v1",
            `${input.linkId}:${input.artifactId}:${input.decision}`,
          ),
        },
      });
    } catch {
      // The action remains successful even if both independently auditable
      // ledgers are unavailable; no customer content is logged or retained.
    }
  }
}

// ── State files ───────────────────────────────────────────────────────────────

const HUB_DIR        = path.join(os.homedir(), ".local", "state", "cmmc-evidence-hub");
const REMARKS_PATH   = path.join(HUB_DIR, "remarks.json");
const POAM_NOTES_PATH = path.join(HUB_DIR, "poam-notes.json");

fs.mkdirSync(HUB_DIR, { recursive: true });

function readJson<T>(p: string, def: T): T {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return def; }
}
function writeJson(p: string, v: unknown): void {
  fs.writeFileSync(p, JSON.stringify(v, null, 2));
}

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
  { id:"AU.L2-3.3.7", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"System Clocks", description:"Provide a system capability to compare and synchronize internal clocks.", status:"PARTIAL", mechanism:"Read-only API-host time-daemon observations and retained snapshots at /audit-evidence; authoritative-source approval and target-host synchronization require evidence and review.", gpReceipt:"", otComplyFilter:"AU.L2-3.3.7" },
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
];

export const CMMC_LEVEL_2_BASELINE = {
  framework: "CMMC Level 2",
  cmmcVersion: "2.0",
  nistBaseline: "NIST SP 800-171 Revision 2",
  requirementCount: 110,
  domainCount: 14,
  phaseStatus: "Phase II suspended July 13, 2026; Phase I self-assessment requirements remain in effect.",
  lastReviewed: "2026-08-29",
  sources: [
    {
      label: "32 CFR Part 170",
      url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-D/part-170",
    },
    {
      label: "DoW CIO CMMC program",
      url: "https://dodcio.defense.gov/CMMC/",
    },
    {
      label: "NIST SP 800-171 Revision 2",
      url: "https://csrc.nist.gov/pubs/sp/800/171/r2/upd1/final",
    },
  ],
} as const;

const practiceIds = new Set(PRACTICES.map(practice => practice.id));
const practiceDomains = new Set(PRACTICES.map(practice => practice.domain));
if (
  PRACTICES.length !== CMMC_LEVEL_2_BASELINE.requirementCount
  || practiceIds.size !== CMMC_LEVEL_2_BASELINE.requirementCount
  || practiceDomains.size !== CMMC_LEVEL_2_BASELINE.domainCount
) {
  throw new Error(
    `CMMC Level 2 catalog drift: expected ${CMMC_LEVEL_2_BASELINE.requirementCount} unique requirements across ${CMMC_LEVEL_2_BASELINE.domainCount} domains`,
  );
}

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

router.get("/status", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const score = computeScore(PRACTICES);
  const domains = buildDomainSummary();
  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }
  const evidencePosture = await getEvidencePosture(email);
  const evidenceCount = evidencePosture.artifactCount;

  res.json({
    generatedAt: new Date().toISOString(),
    framework: CMMC_LEVEL_2_BASELINE.framework,
    version: `v${CMMC_LEVEL_2_BASELINE.cmmcVersion}`,
    reference: `32 CFR Part 170 · ${CMMC_LEVEL_2_BASELINE.nistBaseline}`,
    baseline: CMMC_LEVEL_2_BASELINE,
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
    evidencePosture: evidencePosture.summary,
    // A clean label set is not assessment readiness. Readiness requires no
    // open partials and both independently approved documentation and
    // accepted implementation evidence for every applicable practice.
    readyForAssessment:
      score.notMet === 0
      && score.partial === 0
      && evidencePosture.summary.evidenceComplete >= score.applicable,
  });
});

// ── GET /evidence ─────────────────────────────────────────────────────────────

router.get("/evidence", requireClerkAdminOrLegacyAuth, (_req: Request, res: Response) => {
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

router.patch("/evidence/:id/remarks", requireClerkAdminOrLegacyAuth, (req: Request, res: Response) => {
  const id = String(req.params["id"] ?? "");
  const { remarks } = req.body as { remarks?: string };
  if (typeof remarks !== "string") { res.status(400).json({ error: "remarks must be a string" }); return; }
  const existing = readJson<Record<string, string>>(REMARKS_PATH, {});
  existing[id] = remarks;
  writeJson(REMARKS_PATH, existing);
  res.json({ ok: true, id, remarks });
});

// ── GET /poam ─────────────────────────────────────────────────────────────────

router.get("/poam", requireClerkAdminOrLegacyAuth, (_req: Request, res: Response) => {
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

router.post("/poam/:id/note", requireClerkAdminOrLegacyAuth, (req: Request, res: Response) => {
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

router.get("/export/compliance.xlsx", requireClerkAdminOrLegacyAuth, async (_req: Request, res: Response) => {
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

  const date = new Date().toISOString().slice(0, 10);
  const filename = `gp-cmmc-l2-compliance-${date}.xlsx`;
  const bytes = Buffer.from(await wb.xlsx.writeBuffer());
  let receipt: LocalHubDocumentReceipt | null;
  try {
    receipt = await retainGeneratedDocument(bytes, filename);
  } catch {
    localHubFailure(res);
    return;
  }
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", String(bytes.length));
  exposeLocalHubReceipt(res, receipt);
  res.send(bytes);
});

// ── GET /export/poam.xlsx ─────────────────────────────────────────────────────

router.get("/export/poam.xlsx", requireClerkAdminOrLegacyAuth, async (_req: Request, res: Response) => {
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

  const date = new Date().toISOString().slice(0, 10);
  const filename = `gp-cmmc-l2-poam-${date}.xlsx`;
  const bytes = Buffer.from(await wb.xlsx.writeBuffer());
  let receipt: LocalHubDocumentReceipt | null;
  try {
    receipt = await retainGeneratedDocument(bytes, filename);
  } catch {
    localHubFailure(res);
    return;
  }
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", String(bytes.length));
  exposeLocalHubReceipt(res, receipt);
  res.send(bytes);
});

// ── GET /export/status-report.xlsx ───────────────────────────────────────────

router.get("/export/status-report.xlsx", requireClerkAdminOrLegacyAuth, async (_req: Request, res: Response) => {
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

  const date = new Date().toISOString().slice(0, 10);
  const filename = `gp-cmmc-l2-status-report-${date}.xlsx`;
  const bytes = Buffer.from(await wb.xlsx.writeBuffer());
  let receipt: LocalHubDocumentReceipt | null;
  try {
    receipt = await retainGeneratedDocument(bytes, filename);
  } catch {
    localHubFailure(res);
    return;
  }
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", String(bytes.length));
  exposeLocalHubReceipt(res, receipt);
  res.send(bytes);
});

// ── GET /export/status-report.pdf ─────────────────────────────────────────────

router.get("/export/status-report.pdf", requireClerkAdminOrLegacyAuth, async (_req: Request, res: Response) => {
  const remarks = readJson<Record<string, string>>(REMARKS_PATH, {});
  const score   = computeScore(PRACTICES);
  const domains = buildDomainSummary();
  const now     = new Date().toISOString().slice(0, 10);

  const doc = new PDFDocument({ margin: 60, size: "LETTER" });
  const pdfChunks: Buffer[] = [];
  const pdfBytesPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => pdfChunks.push(Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(pdfChunks)));
    doc.on("error", reject);
  });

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
  let bytes: Buffer;
  try {
    bytes = await pdfBytesPromise;
  } catch {
    localHubFailure(res);
    return;
  }
  const filename = `gp-cmmc-l2-status-report-${now}.pdf`;
  let receipt: LocalHubDocumentReceipt | null;
  try {
    receipt = await retainGeneratedDocument(bytes, filename);
  } catch {
    localHubFailure(res);
    return;
  }
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", String(bytes.length));
  exposeLocalHubReceipt(res, receipt);
  res.send(bytes);
});

// ── POST /export/email ────────────────────────────────────────────────────────

router.post("/export/email", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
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
  const attachmentBytes = Buffer.from(buffer);
  let receipt: LocalHubDocumentReceipt | null;
  try {
    receipt = await retainGeneratedDocument(attachmentBytes, fileName);
  } catch {
    localHubFailure(res);
    return;
  }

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
    attachments: [{ filename: fileName, content: attachmentBytes }],
  });

  res.json({
    ok: true,
    to,
    fileName,
    sentAt: new Date().toISOString(),
    ...(receipt ? {
      localHub: {
        hubId: receipt.hubId,
        relativePath: receipt.relativePath,
        bytes: receipt.bytes,
        sha256: receipt.sha256,
        persistedAt: receipt.persistedAt,
      },
    } : {}),
  });
});

// ── Retired legacy filesystem upload endpoints ───────────────────────────────
// The old implementation had no durable owner field and allowed any signed-in
// user to enumerate every legacy upload. Fail closed and direct clients to the
// private App Storage-backed registry instead.
router.post("/evidence/upload", requireClerkAdminOrLegacyAuth, (_req: Request, res: Response) => {
  res.status(410).json({
    error: "legacy_upload_retired",
    replacement: "/api/cmmc-hub/evidence/upload-url",
  });
});

router.get("/evidence/uploads", requireClerkAdminOrLegacyAuth, (_req: Request, res: Response) => {
  res.status(410).json({
    error: "legacy_upload_listing_retired",
    replacement: "/api/cmmc-hub/evidence/artifacts",
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CMMC Evidence Registry — durable PostgreSQL-backed routes
// Contract-compliant with EvidenceCollectionCard frontend.
// ═══════════════════════════════════════════════════════════════════════════════

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "application/zip",
]);
const MAX_EVIDENCE_BYTES = 20 * 1024 * 1024; // 20 MB
const UPLOAD_TOKEN_TTL_MS = 15 * 60 * 1000;  // 15 minutes

// ── Set of all valid CMMC practice IDs, derived from the canonical PRACTICES array.
// Used to validate explicit controlIds before upload finalization.
const ALL_PRACTICE_IDS: Set<string> = new Set(PRACTICES.map(p => p.id));

// ── HMAC-authenticated upload token ──────────────────────────────────────────
//
// Grant payload (signed with SESSION_SECRET / HMAC-SHA-256):
//   { objectPath, ownerEmail, name, size, contentType, expiresAt }
//
// The signed payload is base64url-encoded JSON. The signature is appended as
//   <base64url(payload)>.<base64url(signature)>
// Never expose objectPath in any API response except through this token
// (which callers must echo back to finalize — but we only use it server-side).

const UPLOAD_TOKEN_SECRET = process.env.SESSION_SECRET;

function buildUploadToken(payload: {
  objectPath: string;
  ownerEmail: string;
  name: string;
  size: number;
  contentType: string;
  expiresAt: number;
}): string {
  if (!UPLOAD_TOKEN_SECRET) throw new Error("SESSION_SECRET not configured");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig  = crypto
    .createHmac("sha256", UPLOAD_TOKEN_SECRET)
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

interface UploadTokenPayload {
  objectPath: string;
  ownerEmail: string;
  name: string;
  size: number;
  contentType: string;
  expiresAt: number;
}

/**
 * Verify an upload token.
 * Returns the decoded payload on success, or a string error reason on failure.
 * Uses timingSafeEqual for the HMAC comparison to prevent timing side-channels.
 */
function verifyUploadToken(
  token: string,
  callerEmail: string,
): UploadTokenPayload | string {
  if (!UPLOAD_TOKEN_SECRET) return "server_misconfigured";

  const dot = token.lastIndexOf(".");
  if (dot === -1) return "malformed_token";

  const body = token.slice(0, dot);
  const sig  = token.slice(dot + 1);

  // Verify signature
  const expected = crypto
    .createHmac("sha256", UPLOAD_TOKEN_SECRET)
    .update(body)
    .digest("base64url");

  let sigBuf: Buffer, expBuf: Buffer;
  try {
    sigBuf = Buffer.from(sig,      "base64url");
    expBuf = Buffer.from(expected, "base64url");
  } catch {
    return "malformed_token";
  }
  if (sigBuf.length !== expBuf.length) return "forged_token";
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return "forged_token";

  // Decode payload
  let payload: UploadTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString()) as UploadTokenPayload;
  } catch {
    return "malformed_token";
  }

  // Check expiry
  if (Date.now() > payload.expiresAt) return "expired_token";

  // Check owner binding
  if (payload.ownerEmail !== callerEmail) return "wrong_user";

  return payload;
}

// Sanitize a filename for Content-Disposition without filesystem path leakage
function safeContentDisposition(filename: string): string {
  const base = path.basename(filename).replace(/[^\w.\-_ ]/g, "_").slice(0, 200);
  const encoded = encodeURIComponent(base);
  return `attachment; filename="${base}"; filename*=UTF-8''${encoded}`;
}

/**
 * Retain generated documents only when an operator explicitly configured a
 * local Hub.  In PI mode archival is part of the request contract; outside PI
 * mode a missing/unavailable local Hub leaves the hosted download/email path
 * unchanged.  The writer's receipt contains only a relative path.
 */
async function retainGeneratedDocument(
  bytes: Uint8Array,
  basename: string,
  segments: readonly string[] = ["cmmc", "exports"],
): Promise<LocalHubDocumentReceipt | null> {
  const configured = Boolean(process.env.GP_LOCAL_HUB_DIR && process.env.GP_LOCAL_HUB_ID);
  if (!configured && process.env.PI_HUB_MODE === "1") {
    throw new LocalHubDocumentWriterError(
      "LOCAL_HUB_UNCONFIGURED",
      "local Hub archival is required in PI hub mode",
    );
  }
  if (!configured) return null;
  try {
    return await writeLocalHubDocumentBytes({ basename, segments, bytes });
  } catch (error) {
    if (error instanceof LocalHubDocumentWriterError) throw error;
    throw new LocalHubDocumentWriterError("LOCAL_HUB_IO_ERROR", "local Hub archival failed");
  }
}

function localHubFailure(res: Response): void {
  if (!res.headersSent) {
    res.status(503).json({ error: "local_hub_unavailable" });
  }
}

function exposeLocalHubReceipt(res: Response, receipt: LocalHubDocumentReceipt | null): void {
  if (!receipt) return;
  // This header intentionally contains no configured root or absolute path.
  res.setHeader("X-Local-Hub-Receipt", JSON.stringify({
    hubId: receipt.hubId,
    relativePath: receipt.relativePath,
    bytes: receipt.bytes,
    sha256: receipt.sha256,
    persistedAt: receipt.persistedAt,
  }));
}

/**
 * Format a single artifact row into the public API shape.
 * Never exposes: ownerEmail, objectPath, reviewedBy.
 */
function formatArtifact(
  a: typeof cmmcEvidenceArtifactsTable.$inferSelect,
  links: (typeof cmmcEvidenceLinksTable.$inferSelect)[],
  projectOwnerEmail: string | null = null,
) {
  const manualCustodyReceipt = a.sourceType === "manual"
    && a.receiptId?.startsWith("CMMC-MANUAL-CUSTODY-AUDIT/");
  return {
    id:             a.id,
    projectId:      a.projectId ?? null,
    sourceType:     a.sourceType,
    sourceRecordId: a.sourceRecordId ?? null,
    filename:       a.originalFilename,
    mimeType:       a.mimeType,
    sizeBytes:      a.sizeBytes,
    sha256:         a.sha256,
    description:    a.description,
    nativeFileStored: Boolean(a.objectPath),
    reviewRequired: links.some(link => link.state === "suggested"),
    custodyReceiptStatus: a.sourceType !== "manual"
      ? null
      : manualCustodyReceipt
        ? a.receiptTag ? "recorded_keyed_chain_tag" : "recorded_unsigned_chain_reference"
        : "not_recorded",
    collectedAt:    a.createdAt,
    createdAt:      a.createdAt,
    receipt: (a.receiptId || a.receiptTag)
      ? {
          id: a.receiptId,
          tag: a.receiptTag,
          prevTag: a.receiptPrevTag,
          ts: a.receiptTs,
          ...(manualCustodyReceipt ? {
            kind: "server-audit-hash-chain",
            authenticated: Boolean(a.receiptTag),
            independentSignature: false,
            limitation: a.receiptTag
              ? "Keyed audit-chain tag; not an independent signature."
              : "Unsigned audit-chain reference; a metadata checksum alone is not an independent signature.",
          } : {}),
        }
      : null,
    otcomplyDelivery: (() => {
      const delivery = formatOTComplyDelivery(a.otcomplyDelivery);
      return delivery ? publicOTComplyDelivery(delivery) : null;
    })(),
    links: links.map(l => ({
      id:          l.id,
      controlId:   l.controlId,
      mappingType: l.mappingType,
      confidence:  l.confidence,
      proposedBy:  l.proposedBy,
      state:       l.state,
      rationale:   l.rationale,
      reviewedAt:  l.reviewedAt ?? null,
      reviewAudit: cmmcReviewStatus({
        state: l.state,
        reviewer: l.reviewedBy,
        originatorEmail: a.ownerEmail,
        proposerEmail: l.proposedBy,
        projectOwnerEmail,
      }),
    })),
  };
}

async function getProjectOwnerEmails(
  artifacts: (typeof cmmcEvidenceArtifactsTable.$inferSelect)[],
): Promise<Map<number, string | null>> {
  const projectIds = [...new Set(artifacts.flatMap(artifact =>
    artifact.projectId === null ? [] : [artifact.projectId],
  ))];
  if (projectIds.length === 0) return new Map();
  const projects = await db.select({ id: projectsTable.id, ownerEmail: projectsTable.ownerEmail })
    .from(projectsTable)
    .where(inArray(projectsTable.id, projectIds));
  return new Map(projects.map(project => [project.id, project.ownerEmail ?? null]));
}

/**
 * Bind a finalized manual upload to the existing server audit chain. Receipt
 * tags are copied only from the appended audit row's real integrity envelope;
 * no signature or authenticated status is synthesized when signing is absent.
 */
async function appendManualCustodyReceipt(
  artifact: typeof cmmcEvidenceArtifactsTable.$inferSelect,
): Promise<typeof cmmcEvidenceArtifactsTable.$inferSelect> {
  try {
    const auditRowId = await appendChainedAudit({
      stream: "cmmc-evidence-custody",
      eventType: "cmmc.manual_artifact_finalized",
      userEmail: artifact.ownerEmail,
      method: "POST",
      path: "/cmmc-hub/evidence/artifacts",
      statusCode: 201,
      metadata: {
        artifactId: artifact.id,
        sourceType: "manual",
        objectPath: artifact.objectPath,
        objectGeneration: artifact.objectGeneration,
        sizeBytes: artifact.sizeBytes,
        mimeType: artifact.mimeType,
        sha256: artifact.sha256,
        receiptBasis: "immutable-object-generation-and-sha256",
        independentSignature: false,
      },
    });
    if (auditRowId === null) return artifact;

    const [auditRow] = await db.select().from(auditLogsTable)
      .where(eq(auditLogsTable.id, auditRowId));
    if (!auditRow) return artifact;
    const integrity = (auditRow.metadata as Record<string, any> | null)?.integrity;
    const actualMac = integrity?.keyed === true && typeof integrity.mac === "string"
      ? integrity.mac
      : null;
    const actualPrevMac = actualMac && typeof integrity.prevMac === "string"
      ? integrity.prevMac
      : null;
    const receiptTimestamp = auditRow.createdAt instanceof Date
      ? auditRow.createdAt.toISOString()
      : new Date(auditRow.createdAt ?? Date.now()).toISOString();
    const [updated] = await db.update(cmmcEvidenceArtifactsTable).set({
      receiptId: `CMMC-MANUAL-CUSTODY-AUDIT/${auditRowId}`,
      receiptTag: actualMac,
      receiptPrevTag: actualPrevMac,
      receiptTs: receiptTimestamp,
      updatedAt: new Date(),
    }).where(eq(cmmcEvidenceArtifactsTable.id, artifact.id)).returning();
    return updated ?? artifact;
  } catch (err: any) {
    console.error("[evidence] Failed to append manual custody receipt:", err?.message);
    return artifact;
  }
}

type OTComplyDelivery = {
  provider: "otcomply";
  clientId: string;
  recordId: string;
  bundleId: string | null;
  status: string;
  providerHash: string | null;
  localSha256: string;
  controlIds: string[];
  uploadedAt: string;
  responseHash: string;
  generatedDocumentation: null | {
    kind: "generated-draft";
    basis: "SANS Institute example documentation";
    status: "review-required";
    documentId: string | null;
  };
};

function formatOTComplyDelivery(value: unknown): OTComplyDelivery | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const d = value as Partial<OTComplyDelivery>;
  if (d.provider !== "otcomply" || typeof d.recordId !== "string") return null;
  return {
    provider: "otcomply",
    clientId: typeof d.clientId === "string" ? d.clientId : "",
    recordId: d.recordId,
    bundleId: typeof d.bundleId === "string" ? d.bundleId : null,
    status: typeof d.status === "string" ? d.status : "unknown",
    providerHash: typeof d.providerHash === "string" ? d.providerHash : null,
    localSha256: typeof d.localSha256 === "string" ? d.localSha256 : "",
    controlIds: Array.isArray(d.controlIds) ? d.controlIds.filter((id): id is string => typeof id === "string") : [],
    uploadedAt: typeof d.uploadedAt === "string" ? d.uploadedAt : "",
    responseHash: typeof d.responseHash === "string" ? d.responseHash : "",
    generatedDocumentation: d.generatedDocumentation?.kind === "generated-draft"
      ? {
          kind: "generated-draft",
          basis: "SANS Institute example documentation",
          status: "review-required",
          documentId: typeof d.generatedDocumentation.documentId === "string"
            ? d.generatedDocumentation.documentId
            : null,
        }
      : null,
  };
}

const LEGACY_OTCOMPLY_DESTINATION = Symbol("legacy OTComply destination");

function getStoredOTComplyDestination(value: unknown): string | null | typeof LEGACY_OTCOMPLY_DESTINATION {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) return LEGACY_OTCOMPLY_DESTINATION;
  const clientId = (value as Record<string, unknown>).clientId;
  return typeof clientId === "string" && OT_COMPLY_CLIENT_ID_PATTERN.test(clientId)
    ? clientId
    : LEGACY_OTCOMPLY_DESTINATION;
}

async function getProjectOTComplyDeliveryConflict(
  projectId: number,
  expectedClientId: string,
): Promise<"legacy_delivery_requires_reconciliation" | "delivery_destination_mismatch" | null> {
  const artifacts = await db.select().from(cmmcEvidenceArtifactsTable)
    .where(eq(cmmcEvidenceArtifactsTable.projectId, projectId));
  for (const artifact of artifacts) {
    const destination = getStoredOTComplyDestination(artifact.otcomplyDelivery);
    if (destination === LEGACY_OTCOMPLY_DESTINATION) return "legacy_delivery_requires_reconciliation";
    if (destination !== null && destination !== expectedClientId) {
      return "delivery_destination_mismatch";
    }
  }
  return null;
}

function publicOTComplyDelivery(delivery: OTComplyDelivery): Omit<OTComplyDelivery, "clientId"> {
  const { clientId: _clientId, ...publicDelivery } = delivery;
  return publicDelivery;
}

/**
 * Build the aggregate summary object for a set of visible artifacts + their links.
 * accepted = total accepted links with an identified independent reviewer
 * suggested = total suggested links across all artifacts
 * stale = artifacts with no independently accepted links (may need review)
 */
function buildSummary(
  artifacts: (typeof cmmcEvidenceArtifactsTable.$inferSelect)[],
  allLinks: (typeof cmmcEvidenceLinksTable.$inferSelect)[][],
  projectOwnerEmails: Map<number, string | null>,
): { total: number; accepted: number; suggested: number; stale: number } {
  let accepted = 0;
  let suggested = 0;
  let stale = 0;
  for (let i = 0; i < artifacts.length; i++) {
    const links = allLinks[i];
    const artifact = artifacts[i]!;
    const projectOwnerEmail = artifact.projectId === null ? null : projectOwnerEmails.get(artifact.projectId) ?? null;
    const a = links.filter(l => l.state === "accepted" &&
      cmmcReviewStatus({
        state: l.state,
        reviewer: l.reviewedBy,
        originatorEmail: artifact.ownerEmail,
        proposerEmail: l.proposedBy,
        projectOwnerEmail,
      }) === "reviewer_identity_recorded").length;
    const s = links.filter(l => l.state === "suggested").length;
    accepted  += a;
    suggested += s;
    if (a === 0) stale++;
  }
  return { total: artifacts.length, accepted, suggested, stale };
}

async function readEvidenceObject(
  objectFile: Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>,
): Promise<{ bytes: Buffer; sha256: string }> {
  const chunks: Buffer[] = [];
  let total = 0;
  const hash = crypto.createHash("sha256");
  const nodeStream = objectFile.createReadStream();

  await new Promise<void>((resolve, reject) => {
    nodeStream.on("data", (chunk: Buffer | Uint8Array | string) => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += bytes.length;
      if (total > MAX_EVIDENCE_BYTES) {
        nodeStream.destroy(new Error("evidence_object_too_large"));
        return;
      }
      chunks.push(bytes);
      hash.update(bytes);
    });
    nodeStream.on("end", resolve);
    nodeStream.on("error", reject);
  });

  return { bytes: Buffer.concat(chunks, total), sha256: hash.digest("hex") };
}

const evidenceStorage = new ObjectStorageService();

type CollectorMethod = "command" | "config" | "file-integrity" | "process" | "network" | "log";
type CollectorResult = "observed" | "error" | "unsupported";

interface CollectorObservationInput {
  observationId?: string;
  controlId: string;
  method: CollectorMethod;
  result: CollectorResult;
  title: string;
  summary: string;
  observedAt: string;
  freshnessHours: number;
  details?: Record<string, unknown>;
}

interface CollectorRunInput {
  runId: string;
  collector: { id: string; version: string };
  scope: { environment: string; host: string; boundary?: string };
  projectId?: number | null;
  observations: CollectorObservationInput[];
  rejectSourceReplay?: boolean;
}

interface NucleusRuntimeReceiptInput {
  type?: string;
  receiptId?: string;
  nodeId: string;
  sessionId: string;
  chainHead: string;
  blockCount: number;
  originalBytes: number;
  compressionRatio?: number;
  chainValid: boolean;
  failedBlocks?: string[];
  ts: string;
  runtimeVersion?: string;
  codebookSha256?: string;
  algorithm?: string;
}

const COLLECTOR_METHODS = new Set<CollectorMethod>(["command", "config", "file-integrity", "process", "network", "log"]);
const COLLECTOR_RESULTS = new Set<CollectorResult>(["observed", "error", "unsupported"]);
const NUCLEUS_RECEIPT_KEYS = new Set([
  "type", "receiptId", "nodeId", "sessionId", "chainHead", "blockCount", "originalBytes",
  "compressionRatio", "chainValid", "failedBlocks", "ts", "runtimeVersion", "codebookSha256", "algorithm",
]);
const NUCLEUS_REQUEST_KEYS = new Set(["projectId", "environment", "boundary", "receipt"]);

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

async function validateProjectAccess(projectId: number | null, email: string): Promise<string | null> {
  if (projectId === null) return null;
  if (!Number.isInteger(projectId) || projectId <= 0) return "invalid_project_id";
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));
  if (!project) return "project_not_found";
  if (!isAdmin(email) && project.ownerEmail !== email) return "project_access_denied";
  return null;
}

const CMMC_POLICY_TEMPLATES = [
  {
    key: "access-control-and-account-management",
    title: "Access Control and Account Management Policy",
    controlIds: ["AC.L1-3.1.1", "AC.L1-3.1.2", "AC.L2-3.1.5", "AC.L2-3.1.6", "AC.L2-3.1.7"],
    purpose: "defines account authorization, least privilege, privileged-function restrictions, and periodic account review",
  },
  {
    key: "separation-of-duties",
    title: "Separation of Duties Policy",
    controlIds: ["AC.L2-3.1.4", "AC.L2-3.1.5"],
    purpose: "defines incompatible duties, independent review, and documented exceptions",
  },
  {
    key: "cui-flow-and-marking",
    title: "CUI Flow, Handling, and Marking Policy",
    controlIds: ["AC.L2-3.1.3", "MP.L2-3.8.1", "MP.L2-3.8.2", "MP.L2-3.8.4"],
    purpose: "defines the authorized CUI boundary, handling rules, access limits, and required markings",
  },
  {
    key: "incident-response",
    title: "Incident Response Policy",
    controlIds: ["IR.L2-3.6.1", "IR.L2-3.6.2", "IR.L2-3.6.3"],
    purpose: "defines preparation, reporting, containment, recovery, testing, and retained incident records",
  },
  {
    key: "security-awareness-training",
    title: "Security Awareness and Role-Based Training Policy",
    controlIds: ["AT.L2-3.2.1", "AT.L2-3.2.2", "AT.L2-3.2.3"],
    purpose: "defines initial, recurring, role-based, and insider-threat training requirements",
  },
  {
    key: "media-protection",
    title: "Media Protection and Sanitization Policy",
    controlIds: ["MP.L2-3.8.1", "MP.L2-3.8.2", "MP.L2-3.8.4", "MP.L2-3.8.5", "MP.L2-3.8.6"],
    purpose: "defines custody, transport, encryption, marking, sanitization, and disposal rules for CUI media",
  },
  {
    key: "cryptographic-key-management",
    title: "Cryptographic Key Management Policy",
    controlIds: ["SC.L2-3.13.8", "SC.L2-3.13.10", "SC.L2-3.13.11", "SC.L2-3.13.16"],
    purpose: "defines approved cryptography, key custody, rotation, revocation, and evidence retention",
  },
  {
    key: "system-security-plan-and-poam",
    title: "System Security Plan and Plan of Action Policy",
    controlIds: ["CA.L2-3.12.1", "CA.L2-3.12.2", "CA.L2-3.12.3", "CA.L2-3.12.4"],
    purpose: "defines assessment, continuous monitoring, deficiency tracking, and SSP maintenance",
  },
] as const;

const DOMAIN_POLICY_TEMPLATES = Array.from(
  PRACTICES.reduce((domains, practice) => {
    const current = domains.get(practice.domain) ?? {
      domain: practice.domain,
      domainFull: practice.domainFull,
      controlIds: [] as string[],
    };
    current.controlIds.push(practice.id);
    domains.set(practice.domain, current);
    return domains;
  }, new Map<string, { domain: string; domainFull: string; controlIds: string[] }>())
    .values(),
).map(domain => ({
  key: `domain-${domain.domain.toLowerCase()}-governance`,
  title: `${domain.domainFull} Governance Policy`,
  controlIds: domain.controlIds,
  purpose: `defines governance, assigned responsibilities, required procedures, exceptions, and evidence retention for the ${domain.domainFull} domain`,
}));

const ALL_POLICY_TEMPLATES = [...CMMC_POLICY_TEMPLATES, ...DOMAIN_POLICY_TEMPLATES];
const CONTROL_DOCUMENT_TEMPLATES = PRACTICES.map(practice => ({
  key: `control-${practice.id.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
  title: `${practice.id} — ${practice.title} Evidence Worksheet`,
  controlIds: [practice.id] as string[],
  practice,
}));

const CONFIGURATION_MANAGEMENT_PLAN_ID = "GP-CM-PLAN-001";
const CONFIGURATION_MANAGEMENT_PLAN_ROUTE = "/kojie-tools/config-management";

function configurationManagementReference(policyKey: string): string {
  return `CMMC-POLICY/${policyKey}`;
}

function policyContent(title: string, purpose: string, controlIds: readonly string[], cmPlanRef: string): string {
  return `# ${title}

Status: DRAFT — NOT YET APPROVED
Version: 0.1
CMMC Level 2 practices: ${controlIds.join(", ")}

## 1. Purpose
This policy ${purpose}. It is a documentation control and does not, by itself, establish that any linked CMMC practice is implemented or MET.

## 2. Scope
This policy applies only to the approved organizational and system boundary identified by the policy owner. Systems, personnel, facilities, and data outside that boundary are excluded unless added through documented review.

## 3. Policy
The organization shall establish, operate, review, and retain objective evidence for the controls described in this policy. Each control owner shall preserve records sufficient to identify who performed the action, what was reviewed, when it occurred, and the exact system or data boundary involved.

## 4. Responsibilities
The policy owner maintains this document. Control owners operate the procedures. An authorized reviewer independent of the draft author approves or rejects the policy. Approval does not replace implementation testing or evidence review.

## 5. Evidence and Review
Evidence shall be access-controlled, integrity-bound where practicable, and linked to the exact CMMC practice. Exceptions require a documented owner, rationale, compensating measure, expiration date, and approval.

## 6. Approval
This draft becomes effective only after authenticated administrative approval. Rejected drafts retain the reviewer rationale. Superseded versions remain historical records and shall not be presented as current policy.

## 7. Configuration Management
Configuration Management Plan: ${CONFIGURATION_MANAGEMENT_PLAN_ID}
Controlled configuration item: ${cmPlanRef}

This policy is governed as a controlled document under the configuration management plan. Changes require version identification, impact review, approval, retention of superseded versions, and traceability to the applicable CMMC practices. This configuration-management relationship does not constitute implementation evidence and does not change any practice score.`;
}

function controlDocumentContent(
  practice: (typeof PRACTICES)[number],
  cmPlanRef: string,
): string {
  return `# ${practice.id} — ${practice.title} Evidence Worksheet

Status: DRAFT — REVIEW REQUIRED
Version: 0.1
Framework: CMMC Level 2 / NIST SP 800-171 Revision 2
Control ID: ${practice.id}
Domain: ${practice.domainFull} (${practice.domain})

## 1. Requirement
${practice.description}

## 2. Intended Scope
Identify the exact organizational unit, system boundary, facilities, users, devices, applications, data flows, and CUI involved. Items outside the approved boundary are excluded until documented through change review.

## 3. Responsible Role
Primary owner: Designated ${practice.domainFull} control owner.
Supporting roles: System owner, security lead, evidence custodian, and an independent reviewer.

## 4. Evidence Expectations
Collect objective, boundary-specific records that demonstrate the requirement in operation. Expected starting evidence includes the documented mechanism below, plus applicable configurations, approvals, logs, tickets, screenshots, test results, training records, inventories, or signed receipts.

Current mechanism reference:
${practice.mechanism}

## 5. Implementation Notes
Document the implemented people, process, and technology measures here. Record who operates them, where they apply, how often they run, exception handling, retention periods, and links to immutable evidence artifacts.

[Customer implementation notes required before submission.]

## 6. Review State
This worksheet begins as a Guardian Posse-created draft. It must be completed, submitted, and independently reviewed. Approval of this document establishes documentation evidence only; implementation evidence must be reviewed separately.

## 7. Configuration Management
Configuration Management Plan: ${CONFIGURATION_MANAGEMENT_PLAN_ID}
Controlled configuration item: ${cmPlanRef}

## Documentation-Only Disclaimer
This starter document is not a certification, assessment result, or representation that ${practice.id} is implemented or MET. It does not change compliance posture. Generated or example language must be validated against the customer's actual environment before approval.`;
}

function formatPolicy(p: typeof cmmcPolicyDocumentsTable.$inferSelect) {
  return {
    id: p.id,
    projectId: p.projectId ?? null,
    policyKey: p.policyKey,
    cmPlanRef: p.cmPlanRef,
    title: p.title,
    version: p.version,
    content: p.content,
    controlIds: p.controlIds,
    contentSha256: p.contentSha256,
    status: p.status,
    createdBy: p.createdBy,
    submittedBy: p.submittedBy ?? null,
    submittedAt: p.submittedAt ?? null,
    reviewedBy: p.reviewedBy ?? null,
    reviewedAt: p.reviewedAt ?? null,
    reviewRationale: p.reviewRationale ?? null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    documentationOnly: true,
    complianceEffect: "none",
    configurationManagement: {
      planId: CONFIGURATION_MANAGEMENT_PLAN_ID,
      entryId: p.cmPlanRef,
      relationship: "controlled-document",
      route: CONFIGURATION_MANAGEMENT_PLAN_ROUTE,
      evidenceEffect: "none",
    },
  };
}

async function visiblePolicies(email: string, controlId?: string, projectId?: number) {
  const rows = await db.select().from(cmmcPolicyDocumentsTable);
  let ownedProjectIds = new Set<number>();
  if (!isAdmin(email)) {
    const owned = await db.select().from(projectsTable).where(eq(projectsTable.ownerEmail, email));
    ownedProjectIds = new Set(owned.map(project => project.id));
  }
  return rows.filter(policy =>
    (isAdmin(email)
      || policy.ownerEmail === email
      || (policy.projectId !== null && ownedProjectIds.has(policy.projectId)))
    && (!controlId || policy.controlIds.includes(controlId))
    && (projectId === undefined || policy.projectId === projectId)
  );
}

async function getEvidencePosture(email: string) {
  const policies = await visiblePolicies(email);
  const allArtifacts = await db.select().from(cmmcEvidenceArtifactsTable);
  let ownedProjectIds = new Set<number>();
  if (!isAdmin(email)) {
    const owned = await db.select().from(projectsTable).where(eq(projectsTable.ownerEmail, email));
    ownedProjectIds = new Set(owned.map(project => project.id));
  }
  const artifacts = isAdmin(email)
    ? allArtifacts
    : allArtifacts.filter(artifact =>
        artifact.ownerEmail === email
        || (artifact.projectId !== null && ownedProjectIds.has(artifact.projectId))
      );
  const artifactIds = new Set(artifacts.map(artifact => artifact.id));
  const links = (await db.select().from(cmmcEvidenceLinksTable))
    .filter(link => artifactIds.has(link.artifactId));
  const approvedDocumentation = new Set(
    policies
      .filter(policy => policy.status === "approved")
      .flatMap(policy => policy.controlIds),
  );
  const acceptedImplementation = new Set(
    links.filter(link => link.state === "accepted").map(link => link.controlId),
  );
  const applicable = PRACTICES.filter(practice => practice.status !== "N/A");
  const evidenceComplete = applicable.filter(practice =>
    approvedDocumentation.has(practice.id) && acceptedImplementation.has(practice.id),
  ).length;
  return {
    artifactCount: artifacts.length,
    summary: {
      totalControls: PRACTICES.length,
      applicableControls: applicable.length,
      approvedDocumentation: applicable.filter(practice => approvedDocumentation.has(practice.id)).length,
      acceptedImplementationEvidence: applicable.filter(practice => acceptedImplementation.has(practice.id)).length,
      evidenceComplete,
      policiesInDraft: policies.filter(policy => policy.status === "draft").length,
      policiesPendingReview: policies.filter(policy => policy.status === "pending_review").length,
    },
  };
}

async function persistCollectorRun(input: CollectorRunInput, ownerEmail: string) {
  const projectId = input.projectId ?? null;
  const prepared: Array<{
    artifactId: string;
    sourceRecordId: string;
    bytes: Buffer;
    sha256: string;
    receiptTag: string;
    receiptPrevTag: string;
    capturedAt: Date;
    payload: Record<string, unknown>;
    stored: { objectPath: string; objectGeneration: string };
    observation: CollectorObservationInput;
  }> = [];
  let previousTag = "genesis";

  try {
    for (let index = 0; index < input.observations.length; index++) {
    const observation = input.observations[index];
    const observationId = observation.observationId!;
    const sourceRecordId = `${input.runId}:${observationId}`;
    const artifactId = crypto.randomUUID();
    const capturedAt = new Date();
    const payload = {
      schema: "guardian-posse-cmmc-collector-observation/v1",
      runId: input.runId,
      observationId,
      collector: input.collector,
      scope: input.scope,
      controlId: observation.controlId,
      method: observation.method,
      result: observation.result,
      title: observation.title,
      summary: observation.summary,
      observedAt: observation.observedAt,
      freshnessHours: observation.freshnessHours,
      details: observation.details ?? {},
      capturedAt: capturedAt.toISOString(),
      nonCertifying: true,
    };
    const bytes = Buffer.from(canonicalJson(payload), "utf8");
    const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    const receiptPrevTag = previousTag;
    const receiptTag = crypto.createHmac("sha256", process.env.SESSION_SECRET || "cmmc-evidence")
      .update(canonicalJson({ sourceRecordId, sha256, receiptPrevTag }))
      .digest("hex");
    const stored = await evidenceStorage.storeEvidenceObject(artifactId, bytes);
    prepared.push({ artifactId, sourceRecordId, bytes, sha256, receiptTag, receiptPrevTag, capturedAt, payload, stored, observation });
    previousTag = receiptTag;
    }

    const persistedArtifacts = await db.transaction(async (tx) => {
      const created: ReturnType<typeof formatArtifact>[] = [];
      for (const item of prepared) {
        const artifactValues = {
          id: item.artifactId,
          projectId,
          ownerEmail,
          sourceType: "collector",
          sourceRecordId: item.sourceRecordId,
          originalFilename: `cmmc-observation-${item.observation.controlId}-${item.observation.observationId}.json`,
          mimeType: "application/json",
          sizeBytes: item.bytes.length,
          objectPath: item.stored.objectPath,
          objectGeneration: item.stored.objectGeneration,
          sha256: item.sha256,
          description: canonicalJson(item.payload),
          receiptId: "CMMC-COLLECTOR-CR",
          receiptTag: item.receiptTag,
          receiptPrevTag: item.receiptPrevTag,
          receiptTs: item.capturedAt.toISOString(),
          createdAt: item.capturedAt,
          updatedAt: item.capturedAt,
        };
        const [insertedArtifact] = await tx.insert(cmmcEvidenceArtifactsTable)
          .values(artifactValues)
          .onConflictDoNothing()
          .returning();
        let artifact = insertedArtifact;
        let link: typeof cmmcEvidenceLinksTable.$inferSelect | undefined;

        if (!artifact) {
          const [existingArtifact] = await tx.select().from(cmmcEvidenceArtifactsTable)
            .where(and(
              eq(cmmcEvidenceArtifactsTable.ownerEmail, ownerEmail),
              eq(cmmcEvidenceArtifactsTable.sourceType, "collector"),
              eq(cmmcEvidenceArtifactsTable.sourceRecordId, item.sourceRecordId),
            ))
            .limit(1);
          if (!existingArtifact || existingArtifact.projectId !== projectId) {
            throw Object.assign(new Error("collector source identity conflict"), {
              code: "CMMC_SOURCE_IDENTITY_MISMATCH",
            });
          }
          if (input.rejectSourceReplay) {
            throw Object.assign(new Error("single-use source receipt replay"), {
              code: "CMMC_SOURCE_REPLAY",
            });
          }
          let storedPayload: Record<string, unknown>;
          try {
            storedPayload = JSON.parse(existingArtifact.description);
          } catch {
            throw Object.assign(new Error("collector source identity metadata invalid"), {
              code: "CMMC_SOURCE_IDENTITY_MISMATCH",
            });
          }
          const { capturedAt: _storedCapturedAt, ...storedSourcePayload } = storedPayload;
          const { capturedAt: _currentCapturedAt, ...currentSourcePayload } = item.payload;
          if (canonicalJson(storedSourcePayload) !== canonicalJson(currentSourcePayload)) {
            throw Object.assign(new Error("collector source identity content conflict"), {
              code: "CMMC_SOURCE_IDENTITY_MISMATCH",
            });
          }
          artifact = existingArtifact;
          [link] = await tx.select().from(cmmcEvidenceLinksTable)
            .where(and(
              eq(cmmcEvidenceLinksTable.artifactId, existingArtifact.id),
              eq(cmmcEvidenceLinksTable.controlId, item.observation.controlId),
            ))
            .limit(1);
          if (!link) {
            throw Object.assign(new Error("collector source identity mapping conflict"), {
              code: "CMMC_SOURCE_IDENTITY_MISMATCH",
            });
          }
        } else {
          [link] = await tx.insert(cmmcEvidenceLinksTable).values({
            artifactId: item.artifactId,
            framework: "cmmc-l2",
            controlId: item.observation.controlId,
            mappingType: "exact",
            confidence: 1,
            proposedBy: ownerEmail,
            state: "suggested",
            rationale: "Exact practice ID supplied by authenticated collector; independent review required",
          }).onConflictDoNothing().returning();
        }
        if (!link) throw new Error("collector artifact was persisted without its exact mapping");
        created.push(formatArtifact(artifact, [link]));
      }
      return created;
    });
    await Promise.all(prepared.map(item => {
      const persisted = persistedArtifacts.find(artifact => artifact.sourceRecordId === item.sourceRecordId);
      return persisted?.id === item.artifactId
        ? Promise.resolve()
        : evidenceStorage.deleteObjectEntity(item.stored.objectPath).catch(() => undefined);
    }));
    return persistedArtifacts;
  } catch (error) {
    await Promise.all(prepared.map(item =>
      evidenceStorage.deleteObjectEntity(item.stored.objectPath).catch(() => undefined)));
    throw error;
  }
}

// Authenticated customer/Pi collector ingestion. Exact mappings enter review;
// collection by itself never changes the practice scorecard.
router.post("/evidence/collector-runs", requireClerkAdminOrLegacyAuth, requireAdmin, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }
  const input = req.body as Partial<CollectorRunInput>;
  if (!input.runId || !/^[A-Za-z0-9._:-]{8,160}$/.test(input.runId)) {
    res.status(400).json({ error: "invalid_run_id" }); return;
  }
  if (!input.collector?.id || !input.collector?.version || !input.scope?.environment || !input.scope?.host) {
    res.status(400).json({ error: "collector_and_scope_required" }); return;
  }
  if (input.collector.id !== email) {
    res.status(403).json({ error: "collector_identity_mismatch" }); return;
  }
  if (!Array.isArray(input.observations) || input.observations.length < 1 || input.observations.length > 50) {
    res.status(400).json({ error: "observations_required", max: 50 }); return;
  }
  for (const observation of input.observations) {
    const observedMs = Date.parse(observation.observedAt);
    if (!observation.observationId || !/^[A-Za-z0-9._:-]{4,160}$/.test(observation.observationId) ||
        !ALL_PRACTICE_IDS.has(observation.controlId) ||
        !COLLECTOR_METHODS.has(observation.method) ||
        !COLLECTOR_RESULTS.has(observation.result) ||
        !observation.title?.trim() || !observation.summary?.trim() ||
        !Number.isFinite(observedMs) || observedMs > Date.now() + 300_000 ||
        !Number.isFinite(observation.freshnessHours) || observation.freshnessHours <= 0) {
      res.status(400).json({ error: "invalid_observation", controlId: observation.controlId }); return;
    }
  }
  const projectId = input.projectId ?? null;
  const projectError = await validateProjectAccess(projectId, email);
  if (projectError) {
    res.status(projectError === "project_not_found" ? 404 : projectError === "project_access_denied" ? 403 : 400)
      .json({ error: projectError });
    return;
  }
  try {
    const artifacts = await persistCollectorRun(input as CollectorRunInput, email);
    res.status(201).json({ ok: true, runId: input.runId, reviewState: "suggested", artifacts });
  } catch (error: any) {
    if (error?.code === "23505") {
      res.status(409).json({ error: "collector_run_replay" }); return;
    }
    if (error?.code === "CMMC_SOURCE_IDENTITY_MISMATCH") {
      res.status(409).json({ error: "collector_source_identity_conflict" }); return;
    }
    console.error("[cmmc-evidence] Collector run failed:", error?.message ?? error);
    res.status(502).json({ error: "collector_persistence_failed" });
  }
});

// Runs bounded, read-only checks on the current API host through the same
// persistence path used by customer collectors.
router.post("/evidence/collect-host", requireClerkAdminOrLegacyAuth, requireAdmin, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }
  const requestedProjectId = req.body?.projectId === undefined || req.body?.projectId === null
    ? null
    : Number(req.body.projectId);
  const projectError = await validateProjectAccess(requestedProjectId, email);
  if (projectError) {
    res.status(projectError === "project_not_found" ? 404 : projectError === "project_access_denied" ? 403 : 400)
      .json({ error: projectError });
    return;
  }
  const lockPath = path.resolve(process.cwd(), "../../pnpm-lock.yaml");
  const lockBytes = fs.existsSync(lockPath) ? fs.readFileSync(lockPath) : null;
  const now = new Date().toISOString();
  const input: CollectorRunInput = {
    runId: `host-${Date.now()}-${crypto.randomUUID()}`,
    collector: { id: "guardian-posse-api-host", version: "1.0.0" },
    scope: { environment: process.env.NODE_ENV || "development", host: os.hostname(), boundary: "API runtime host" },
    projectId: requestedProjectId,
    observations: [
      {
        observationId: crypto.randomUUID(),
        controlId: "AC.L1-3.1.1", method: "process", result: "observed",
        title: "Authenticated evidence collection boundary",
        summary: "The collector request passed the configured authenticated admin boundary.",
        observedAt: now, freshnessHours: 24,
        details: { authBoundary: "requireClerkAdminOrLegacyAuth", processId: process.pid },
      },
      {
        observationId: crypto.randomUUID(),
        controlId: "CM.L2-3.4.1", method: "file-integrity", result: lockBytes ? "observed" : "error",
        title: "Runtime dependency baseline",
        summary: lockBytes ? "The deployed workspace dependency lockfile was observed and hashed." : "The workspace dependency lockfile was not available to the collector.",
        observedAt: now, freshnessHours: 24,
        details: {
          node: process.version, platform: process.platform, arch: process.arch,
          lockfileSha256: lockBytes ? crypto.createHash("sha256").update(lockBytes).digest("hex") : null,
        },
      },
    ],
  };
  try {
    const artifacts = await persistCollectorRun(input, email);
    res.status(201).json({ ok: true, runId: input.runId, reviewState: "suggested", artifacts });
  } catch (error: any) {
    console.error("[cmmc-evidence] Host collection failed:", error?.message ?? error);
    res.status(502).json({ error: "collector_persistence_failed" });
  }
});

// Accepts metadata-only runtime receipts from real Nucleus deployments. Raw
// payload/CUI fields are rejected. Every derived control link remains suggested
// until a different authenticated reviewer accepts or rejects it.
router.post("/evidence/collect-nucleus-receipt", requireClerkAdminOrLegacyAuth, requireAdmin, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }

  const body = req.body as {
    projectId?: number | null;
    environment?: string;
    boundary?: string;
    receipt?: Partial<NucleusRuntimeReceiptInput>;
  };
  const unexpectedRequestKeys = Object.keys(body ?? {}).filter(key => !NUCLEUS_REQUEST_KEYS.has(key));
  if (unexpectedRequestKeys.length > 0) {
    res.status(400).json({ error: "raw_or_unknown_request_fields_rejected", fields: unexpectedRequestKeys }); return;
  }
  const receipt = body.receipt;
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
    res.status(400).json({ error: "nucleus_receipt_required" }); return;
  }
  const unexpectedKeys = Object.keys(receipt).filter(key => !NUCLEUS_RECEIPT_KEYS.has(key));
  if (unexpectedKeys.length > 0) {
    res.status(400).json({ error: "raw_or_unknown_receipt_fields_rejected", fields: unexpectedKeys }); return;
  }

  const safeId = (value: unknown, min: number, max: number) =>
    typeof value === "string" && value.length >= min && value.length <= max && /^[A-Za-z0-9._:-]+$/.test(value);
  const observedMs = Date.parse(String(receipt.ts ?? ""));
  const failedBlocks = receipt.failedBlocks ?? [];
  const validNumber = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;

  if (!safeId(receipt.nodeId, 2, 160)
      || !safeId(receipt.sessionId, 2, 160)
      || !/^[0-9a-f]{64}$/i.test(String(receipt.chainHead ?? ""))
      || !validNumber(receipt.blockCount)
      || !validNumber(receipt.originalBytes)
      || (receipt.compressionRatio !== undefined
        && (!validNumber(receipt.compressionRatio) || receipt.compressionRatio > 1000))
      || typeof receipt.chainValid !== "boolean"
      || !Number.isFinite(observedMs)
      || observedMs > Date.now() + 300_000
      || !Array.isArray(failedBlocks)
      || failedBlocks.length > 100
      || failedBlocks.some(block => !safeId(block, 1, 160))
      || (receipt.codebookSha256 !== undefined && !/^[0-9a-f]{64}$/i.test(receipt.codebookSha256))
      || (receipt.runtimeVersion !== undefined && !safeId(receipt.runtimeVersion, 1, 80))
      || (receipt.algorithm !== undefined && !safeId(receipt.algorithm, 1, 80))
      || (receipt.receiptId !== undefined && !safeId(receipt.receiptId, 1, 160))) {
    res.status(400).json({ error: "invalid_nucleus_receipt" }); return;
  }
  if (!safeId(body.environment, 2, 80) || !safeId(body.boundary, 3, 120)) {
    res.status(400).json({ error: "nucleus_scope_required" }); return;
  }
  const validatedReceipt = receipt as NucleusRuntimeReceiptInput;
  const environment = body.environment as string;
  const boundary = body.boundary as string;

  const projectId = body.projectId === undefined || body.projectId === null ? null : Number(body.projectId);
  const projectError = await validateProjectAccess(projectId, email);
  if (projectError) {
    res.status(projectError === "project_not_found" ? 404 : projectError === "project_access_denied" ? 403 : 400)
      .json({ error: projectError });
    return;
  }

  const receiptDetails = {
    source: "nucleus-runtime-receipt",
    sourceAuthenticity: "unverified-admin-submitted-runtime-export",
    receiptType: validatedReceipt.type ?? "FIELD-RECEIPT",
    receiptId: validatedReceipt.receiptId ?? null,
    nodeId: validatedReceipt.nodeId,
    sessionId: validatedReceipt.sessionId,
    chainHead: validatedReceipt.chainHead.toLowerCase(),
    blockCount: validatedReceipt.blockCount,
    originalBytes: validatedReceipt.originalBytes,
    compressionRatio: validatedReceipt.compressionRatio ?? null,
    chainValid: validatedReceipt.chainValid,
    failedBlocks,
    runtimeVersion: validatedReceipt.runtimeVersion ?? null,
    codebookSha256: validatedReceipt.codebookSha256?.toLowerCase() ?? null,
    algorithm: validatedReceipt.algorithm ?? null,
    rawPayloadRetained: false,
  };
  const integrityObserved = validatedReceipt.chainValid && failedBlocks.length === 0;
  const configurationObserved = Boolean(validatedReceipt.runtimeVersion && validatedReceipt.codebookSha256);
  const runId = `nucleus-${validatedReceipt.nodeId}-${validatedReceipt.sessionId}-${validatedReceipt.chainHead.slice(0, 16)}`;
  const observations: CollectorObservationInput[] = [
    {
      observationId: "audit-event",
      controlId: "AU.L2-3.3.1",
      method: "log",
      result: "observed",
      title: "Nucleus runtime receipt captured",
      summary: "An administrator-submitted, metadata-only Nucleus runtime export was captured with node, session, timestamp, byte count, and chain-head fields. Runtime origin remains unverified pending independent review.",
      observedAt: validatedReceipt.ts,
      freshnessHours: 24,
      details: receiptDetails,
    },
    {
      observationId: "integrity-result",
      controlId: "SI.L2-3.14.1",
      method: "file-integrity",
      result: integrityObserved ? "observed" : "error",
      title: "Nucleus chain-integrity result",
      summary: integrityObserved
        ? "The submitted runtime export reported a valid chain and no failed blocks; the platform has not independently verified its runtime signature or origin."
        : "The submitted runtime export reported an invalid chain or one or more failed blocks.",
      observedAt: validatedReceipt.ts,
      freshnessHours: 24,
      details: receiptDetails,
    },
  ];
  if (configurationObserved) {
    observations.push({
      observationId: "configuration-fingerprint",
      controlId: "CM.L2-3.4.1",
      method: "config",
      result: "observed",
      title: "Nucleus runtime configuration fingerprint",
      summary: "The submitted runtime export identified both the Nucleus version and the exact codebook SHA-256 fingerprint; runtime origin remains unverified pending independent review.",
      observedAt: validatedReceipt.ts,
      freshnessHours: 24,
      details: receiptDetails,
    });
  }
  const input: CollectorRunInput = {
    runId,
    collector: { id: email, version: "nucleus-runtime-receipt/v1" },
    scope: {
      environment,
      host: validatedReceipt.nodeId,
      boundary,
    },
    projectId,
    observations,
    rejectSourceReplay: true,
  };

  try {
    const artifacts = await persistCollectorRun(input, email);
    res.status(201).json({
      ok: true,
      runId,
      reviewState: "suggested",
      nonCertifying: true,
      mappedControls: input.observations.map(observation => ({
        controlId: observation.controlId,
        result: observation.result,
      })),
      artifacts,
    });
  } catch (error: any) {
    if (error?.code === "23505" || error?.code === "CMMC_SOURCE_REPLAY") {
      res.status(409).json({ error: "nucleus_receipt_replay" }); return;
    }
    console.error("[cmmc-evidence] Nucleus receipt collection failed:", error?.message ?? error);
    res.status(502).json({ error: "nucleus_receipt_persistence_failed" });
  }
});

// Preferred path: receipt metadata is loaded only from the Hub's durable Field
// ledger, then signature, historical credential fingerprint, and Hub tag chain
// are independently verified before any suggested evidence is created.
router.post("/evidence/collect-nucleus-verified", requireClerkAdminOrLegacyAuth, requireAdmin, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }
  const body = req.body as Record<string, unknown>;
  const allowed = new Set(["receiptId", "projectId", "environment", "boundary"]);
  const extra = Object.keys(body ?? {}).filter(key => !allowed.has(key));
  const safeId = (value: unknown, min: number, max: number) =>
    typeof value === "string" && value.length >= min && value.length <= max && /^[A-Za-z0-9._:-]+$/.test(value);
  if (extra.length || typeof body.receiptId !== "string"
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.receiptId)
      || !safeId(body.environment, 2, 80) || !safeId(body.boundary, 3, 120)
      || (body.projectId !== undefined && body.projectId !== null
        && (!Number.isInteger(body.projectId) || (body.projectId as number) <= 0))) {
    res.status(400).json({ error: "invalid_verified_nucleus_receipt_request" }); return;
  }
  const projectId = body.projectId == null ? null : body.projectId as number;
  const projectError = await validateProjectAccess(projectId, email);
  if (projectError) {
    res.status(projectError === "project_not_found" ? 404 : projectError === "project_access_denied" ? 403 : 400)
      .json({ error: projectError });
    return;
  }
  const receipt = await loadVerifiedNucleusFieldReceipt(body.receiptId);
  if (!receipt) { res.status(404).json({ error: "verified_nucleus_receipt_not_found_or_invalid" }); return; }
  const details = {
    source: "nucleus-field-stored-receipt", sourceAuthenticity: "hub-verified-ed25519-and-chain",
    receiptId: receipt.receiptId, sourceReceiptId: receipt.sourceReceiptId, nodeId: receipt.nodeId,
    credentialId: receipt.credentialId, publicKeyFingerprint: receipt.publicKeyFingerprint,
    hubChainTag: receipt.hubChainTag, sessionId: receipt.sessionId, chainHead: receipt.chainHead,
    blockCount: receipt.blockCount, originalBytes: receipt.originalBytes, compressionRatio: receipt.compressionRatio,
    chainValid: receipt.chainValid, failedBlocks: receipt.failedBlocks, runtimeVersion: receipt.runtimeVersion,
    codebookSha256: receipt.codebookArtifactDigest, rawPayloadRetained: false,
  };
  const integrityObserved = receipt.chainValid === true && (receipt.failedBlocks?.length ?? 0) === 0;
  const observations: CollectorObservationInput[] = [
    { observationId: "audit-event", controlId: "AU.L2-3.3.1", method: "log", result: "observed",
      title: "Hub-verified Nucleus Field receipt", summary: "The Hub verified durable receipt provenance and integrity using the historical Ed25519 credential and Hub chain tag.",
      observedAt: receipt.eventTs, freshnessHours: 24, details },
    { observationId: "integrity-result", controlId: "SI.L2-3.14.1", method: "file-integrity", result: integrityObserved ? "observed" : "error",
      title: "Hub-verified Nucleus chain-integrity result", summary: integrityObserved
        ? "The verified receipt reports a valid chain with no failed blocks." : "The verified receipt reports an invalid chain or failed blocks.",
      observedAt: receipt.eventTs, freshnessHours: 24, details },
  ];
  if (receipt.runtimeVersion && receipt.codebookArtifactDigest) observations.push({
    observationId: "configuration-fingerprint", controlId: "CM.L2-3.4.1", method: "config", result: "observed",
    title: "Hub-verified Nucleus runtime configuration fingerprint",
    summary: "The Hub-verified receipt identifies both runtime version and codebook SHA-256.",
    observedAt: receipt.eventTs, freshnessHours: 24, details,
  });
  const input: CollectorRunInput = {
    runId: `nucleus-verified-${receipt.receiptId}`, collector: { id: email, version: "nucleus-field-hub-verified/v1" },
    scope: { environment: body.environment as string, host: receipt.nodeId, boundary: body.boundary as string },
    projectId, observations, rejectSourceReplay: true,
  };
  try {
    const artifacts = await persistCollectorRun(input, email);
    res.status(201).json({ ok: true, runId: input.runId, reviewState: "suggested", nonCertifying: true,
      verification: "hub_verified_receipt_provenance_and_integrity",
      mappedControls: observations.map(observation => ({ controlId: observation.controlId, result: observation.result })), artifacts });
  } catch (error: any) {
    if (error?.code === "23505" || error?.code === "CMMC_SOURCE_REPLAY") {
      res.status(409).json({ error: "nucleus_receipt_replay" }); return;
    }
    res.status(502).json({ error: "nucleus_receipt_persistence_failed" });
  }
});

// ── CMMC policy register ──────────────────────────────────────────────────────

router.get("/policies", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }
  const controlId = typeof req.query.controlId === "string" ? req.query.controlId : undefined;
  if (controlId && !ALL_PRACTICE_IDS.has(controlId)) {
    res.status(400).json({ error: "invalid_control_id", controlId }); return;
  }
  const projectId = req.query.projectId === undefined ? undefined : Number(req.query.projectId);
  if (projectId !== undefined && (!Number.isInteger(projectId) || projectId <= 0)) {
    res.status(400).json({ error: "invalid_project_id" }); return;
  }
  const policies = await visiblePolicies(email, controlId, projectId);
  res.json({ policies: policies.map(formatPolicy) });
});

router.post("/policies/seed", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }
  const projectId = req.body?.projectId == null ? null : Number(req.body.projectId);
  const accessError = await validateProjectAccess(projectId, email);
  if (accessError) {
    res.status(accessError === "project_access_denied" ? 403 : accessError === "project_not_found" ? 404 : 400)
      .json({ error: accessError });
    return;
  }
  const scopeKey = projectId === null ? "account" : `project:${projectId}`;
  let created = 0;
  const starterTemplates = [
    ...ALL_POLICY_TEMPLATES.map(template => ({
      key: template.key,
      title: template.title,
      controlIds: [...template.controlIds],
      content: policyContent(
        template.title,
        template.purpose,
        template.controlIds,
        configurationManagementReference(template.key),
      ),
    })),
    ...CONTROL_DOCUMENT_TEMPLATES.map(template => ({
      key: template.key,
      title: template.title,
      controlIds: template.controlIds,
      content: controlDocumentContent(
        template.practice,
        configurationManagementReference(template.key),
      ),
    })),
  ];
  for (const template of starterTemplates) {
    const cmPlanRef = configurationManagementReference(template.key);
    const content = template.content;
    const id = crypto.createHash("sha256")
      .update(`${email}\0${scopeKey}\0${template.key}`)
      .digest("hex")
      .slice(0, 32);
    const inserted = await db.insert(cmmcPolicyDocumentsTable).values({
      id,
      ownerEmail: email,
      projectId,
      scopeKey,
      policyKey: template.key,
      cmPlanRef,
      title: template.title,
      version: "0.1",
      content,
      controlIds: [...template.controlIds],
      contentSha256: crypto.createHash("sha256").update(content, "utf8").digest("hex"),
      status: "draft",
      createdBy: email,
    }).onConflictDoNothing().returning({ id: cmmcPolicyDocumentsTable.id });
    created += inserted.length;
  }
  const policies = await visiblePolicies(email, undefined, projectId ?? undefined);
  res.status(created > 0 ? 201 : 200).json({
    created,
    starterControlDocuments: CONTROL_DOCUMENT_TEMPLATES.length,
    starterSetSize: starterTemplates.length,
    policies: policies.filter(policy => policy.scopeKey === scopeKey).map(formatPolicy),
  });
});

router.get("/evidence/coverage", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }

  const policies = await visiblePolicies(email);
  const allArtifacts = await db.select().from(cmmcEvidenceArtifactsTable);
  let ownedProjectIds = new Set<number>();
  if (!isAdmin(email)) {
    const ownedProjects = await db.select().from(projectsTable).where(eq(projectsTable.ownerEmail, email));
    ownedProjectIds = new Set(ownedProjects.map(project => project.id));
  }
  const artifacts = isAdmin(email)
    ? allArtifacts
    : allArtifacts.filter(artifact =>
        artifact.ownerEmail === email
        || (artifact.projectId !== null && ownedProjectIds.has(artifact.projectId))
      );
  const artifactIds = new Set(artifacts.map(artifact => artifact.id));
  const links = (await db.select().from(cmmcEvidenceLinksTable))
    .filter(link => artifactIds.has(link.artifactId));

  const controls = PRACTICES.map(practice => {
    const practicePolicies = policies.filter(policy => policy.controlIds.includes(practice.id));
    const practiceLinks = links.filter(link => link.controlId === practice.id);
    const approvedPolicies = practicePolicies.filter(policy => policy.status === "approved").length;
    const acceptedArtifacts = practiceLinks.filter(link => link.state === "accepted").length;
    const pendingArtifacts = practiceLinks.filter(link => link.state === "suggested").length;
    return {
      id: practice.id,
      domain: practice.domain,
      domainFull: practice.domainFull,
      title: practice.title,
      postureStatus: practice.status,
      documentation: {
        total: practicePolicies.length,
        approved: approvedPolicies,
        pendingReview: practicePolicies.filter(policy => policy.status === "pending_review").length,
        draft: practicePolicies.filter(policy => policy.status === "draft").length,
      },
      implementation: {
        accepted: acceptedArtifacts,
        pendingReview: pendingArtifacts,
        rejected: practiceLinks.filter(link => link.state === "rejected").length,
      },
      hasApprovedDocumentation: approvedPolicies > 0,
      hasAcceptedImplementationEvidence: acceptedArtifacts > 0,
      evidenceComplete: approvedPolicies > 0 && acceptedArtifacts > 0,
      evidenceNeeded: [
        ...(approvedPolicies === 0 ? ["approved_documentation"] : []),
        ...(acceptedArtifacts === 0 ? ["accepted_implementation_evidence"] : []),
      ],
      scoringEffect: "none",
    };
  });

  res.json({
    baseline: CMMC_LEVEL_2_BASELINE,
    summary: {
      total: controls.length,
      withApprovedDocumentation: controls.filter(control => control.hasApprovedDocumentation).length,
      withAcceptedImplementationEvidence: controls.filter(control => control.hasAcceptedImplementationEvidence).length,
      evidenceComplete: controls.filter(control => control.evidenceComplete).length,
      needingEvidence: controls.filter(control => !control.evidenceComplete).length,
    },
    controls,
  });
});

router.post("/policies/:id/submit", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }
  const policyId = String(req.params.id);
  const [policy] = await db.select().from(cmmcPolicyDocumentsTable)
    .where(eq(cmmcPolicyDocumentsTable.id, policyId));
  if (!policy) { res.status(404).json({ error: "policy_not_found" }); return; }
  const visible = await visiblePolicies(email);
  if (!visible.some(item => item.id === policy.id)) {
    res.status(403).json({ error: "policy_access_denied" }); return;
  }
  if (!["draft", "rejected"].includes(policy.status)) {
    res.status(409).json({ error: "invalid_policy_transition", status: policy.status }); return;
  }
  const [updated] = await db.update(cmmcPolicyDocumentsTable).set({
    status: "pending_review",
    submittedBy: email,
    submittedAt: new Date(),
    reviewedBy: null,
    reviewedAt: null,
    reviewRationale: null,
    updatedAt: new Date(),
  }).where(and(
    eq(cmmcPolicyDocumentsTable.id, policy.id),
    eq(cmmcPolicyDocumentsTable.status, policy.status),
  )).returning();
  if (!updated) { res.status(409).json({ error: "policy_changed" }); return; }
  res.json({ policy: formatPolicy(updated) });
});

router.patch(
  "/policies/:id/review",
  requireClerkAdminOrLegacyAuth,
  requireAdmin,
  requireActionToken("review_cmmc_policy"),
  async (req: Request, res: Response) => {
    const email = getUserEmail(req);
    if (!email) { res.status(401).json({ error: "auth_required" }); return; }
    const decision = req.body?.decision;
    const rationale = typeof req.body?.rationale === "string" ? req.body.rationale.trim() : "";
    if (decision !== "approved" && decision !== "rejected") {
      res.status(400).json({ error: "decision_must_be_approved_or_rejected" }); return;
    }
    if (!rationale) { res.status(400).json({ error: "review_rationale_required" }); return; }
    const policyId = String(req.params.id);
    const [policy] = await db.select().from(cmmcPolicyDocumentsTable)
      .where(eq(cmmcPolicyDocumentsTable.id, policyId));
    if (!policy) { res.status(404).json({ error: "policy_not_found" }); return; }
    if (policy.status !== "pending_review") {
      res.status(409).json({ error: "invalid_policy_transition", status: policy.status }); return;
    }
    if (decision === "approved" && policy.createdBy === email) {
      res.status(409).json({ error: "independent_reviewer_required" }); return;
    }
    const observedHash = crypto.createHash("sha256").update(policy.content, "utf8").digest("hex");
    if (observedHash !== policy.contentSha256) {
      res.status(409).json({ error: "policy_content_hash_mismatch" }); return;
    }
    const [updated] = await db.update(cmmcPolicyDocumentsTable).set({
      status: decision,
      reviewedBy: email,
      reviewedAt: new Date(),
      reviewRationale: rationale,
      updatedAt: new Date(),
    }).where(and(
      eq(cmmcPolicyDocumentsTable.id, policy.id),
      eq(cmmcPolicyDocumentsTable.status, "pending_review"),
    )).returning();
    if (!updated) { res.status(409).json({ error: "policy_changed" }); return; }
    res.json({ policy: formatPolicy(updated) });
  },
);

// ── POST /evidence/upload-url ──────────────────────────────────────────────────
// Request:  { name: string, size: number, contentType: string }
// Response: { uploadURL: string, uploadToken: string }
//
// uploadToken is an opaque, HMAC-signed, 15-minute grant that binds:
//   objectPath + ownerEmail + name + exact size + contentType + expiresAt
// The token is the ONLY way the client communicates the objectPath back to
// POST /evidence/artifacts — objectPath is never otherwise exposed.

router.post("/evidence/upload-url", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }

  const { name, size, contentType } = req.body as {
    name?: string;
    size?: number;
    contentType?: string;
  };

  if (!name || typeof name !== "string" || !name.trim()) {
    res.status(400).json({ error: "name_required" }); return;
  }
  if (!contentType || !ALLOWED_MIME_TYPES.has(contentType)) {
    res.status(400).json({ error: "unsupported_mime", allowedTypes: [...ALLOWED_MIME_TYPES] }); return;
  }
  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0 || size > MAX_EVIDENCE_BYTES) {
    res.status(400).json({ error: "invalid_size", maxBytes: MAX_EVIDENCE_BYTES }); return;
  }

  try {
    const uploadURL  = await evidenceStorage.getEvidenceUploadURL();
    const objectPath = evidenceStorage.normalizeObjectEntityPath(uploadURL);

    const uploadToken = buildUploadToken({
      objectPath,
      ownerEmail:  email,
      name:        name.trim(),
      size,
      contentType,
      expiresAt:   Date.now() + UPLOAD_TOKEN_TTL_MS,
    });

    // objectPath is intentionally NOT returned — callers use uploadToken
    res.json({ uploadURL, uploadToken });
  } catch (err: any) {
    console.error("[evidence] Failed to generate upload URL:", err?.message);
    res.status(500).json({ error: "storage_error", detail: err?.message });
  }
});

// ── POST /evidence/artifacts ───────────────────────────────────────────────────
// Finalize after the client PUT to the presigned URL.
//
// Request:  {
//   uploadToken: string,   // opaque HMAC grant from POST /evidence/upload-url
//   name: string,          // must match token
//   size: number,          // must match token exactly
//   contentType: string,   // must match token
//   description?: string,
//   projectId?: number,
//   controlIds: string[],  // must all be valid PRACTICE IDs
// }
//
// Derives objectPath only from the verified token.
// Verifies stored GCS size matches declared size exactly (hard reject, not warn).
// Prevents replay via partial unique index on object_path.

router.post("/evidence/artifacts", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }

  const {
    uploadToken,
    name,
    size,
    contentType,
    description,
    projectId,
    controlIds,
  } = req.body as {
    uploadToken?: string;
    name?: string;
    size?: number;
    contentType?: string;
    description?: string;
    projectId?: number | string;
    controlIds?: string[];
  };

  // ── 1. Verify upload token ─────────────────────────────────────────────────
  if (!uploadToken || typeof uploadToken !== "string") {
    res.status(400).json({ error: "uploadToken required" }); return;
  }
  const tokenResult = verifyUploadToken(uploadToken, email);
  if (typeof tokenResult === "string") {
    const status = tokenResult === "expired_token" ? 410
                 : tokenResult === "wrong_user"    ? 403
                 : 400;
    res.status(status).json({ error: tokenResult }); return;
  }
  const grant = tokenResult;

  // ── 2. Validate that request metadata matches the token (prevents metadata swap) ─
  if (!name || name.trim() !== grant.name) {
    res.status(400).json({ error: "name_mismatch" }); return;
  }
  if (typeof size !== "number" || size !== grant.size) {
    res.status(400).json({ error: "size_mismatch" }); return;
  }
  if (!contentType || contentType !== grant.contentType) {
    res.status(400).json({ error: "contentType_mismatch" }); return;
  }

  const normalizedProjectId =
    projectId === undefined || projectId === null || projectId === ""
      ? null
      : Number(projectId);
  if (
    normalizedProjectId !== null &&
    (!Number.isInteger(normalizedProjectId) || normalizedProjectId <= 0)
  ) {
    res.status(400).json({ error: "invalid_project_id" }); return;
  }

  // ── 3. Validate all explicit controlIds against known PRACTICE IDs ──────────
  const trimmedControlIds: string[] = [];
  if (Array.isArray(controlIds)) {
    for (const cid of controlIds) {
      if (typeof cid !== "string" || !cid.trim()) continue;
      const trimmed = cid.trim();
      if (!ALL_PRACTICE_IDS.has(trimmed)) {
        res.status(400).json({ error: "invalid_control_id", controlId: trimmed }); return;
      }
      if (!trimmedControlIds.includes(trimmed)) trimmedControlIds.push(trimmed);
    }
  }

  // ── 4. Project access check ────────────────────────────────────────────────
  let projectOwnerEmail: string | null = null;
  if (normalizedProjectId !== null) {
    const [proj] = await db.select().from(projectsTable).where(eq(projectsTable.id, normalizedProjectId));
    if (!proj) { res.status(404).json({ error: "project_not_found" }); return; }
    if (!isAdmin(email) && proj.ownerEmail !== email) {
      res.status(403).json({ error: "project_access_denied" }); return;
    }
    projectOwnerEmail = proj.ownerEmail ?? null;
  }

  // ── 5. Verify object exists in GCS ────────────────────────────────────────
  const { objectPath } = grant;
  let objectFile: Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>;
  try {
    objectFile = await evidenceStorage.getObjectEntityFile(objectPath);
  } catch (err: any) {
    if (err instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "object_not_found", detail: "Object not in storage — complete the PUT first" }); return;
    }
    console.error("[evidence] Error fetching uploaded evidence object:", err?.message);
    res.status(502).json({ error: "storage_error", detail: err?.message }); return;
  }

  // ── 6. Verify stored size matches declared size exactly (hard reject) ──────
  let gcsMetadata: Record<string, any> = {};
  try {
    const metaResult = await objectFile.getMetadata() as unknown as [Record<string, any>, unknown];
    gcsMetadata = metaResult[0] ?? {};
  } catch (err: any) {
    console.error("[evidence] Failed to read uploaded object metadata:", err?.message);
    res.status(502).json({ error: "metadata_unavailable" }); return;
  }
  const storedSize = Number(gcsMetadata?.size);
  if (!Number.isFinite(storedSize) || storedSize <= 0) {
    res.status(502).json({ error: "metadata_unavailable" }); return;
  }
  if (storedSize !== grant.size) {
    res.status(400).json({ error: "size_mismatch", storedSize, declaredSize: grant.size }); return;
  }
  if (storedSize > MAX_EVIDENCE_BYTES) {
    res.status(400).json({ error: "file_too_large", maxBytes: MAX_EVIDENCE_BYTES }); return;
  }

  // ── 7. Verify contentType is compatible (GCS contentType must start with declared) ─
  const storedCT = String(gcsMetadata?.contentType ?? "").split(";")[0].trim();
  if (!storedCT) {
    res.status(502).json({ error: "metadata_unavailable" }); return;
  }
  if (storedCT !== grant.contentType) {
    res.status(400).json({ error: "contentType_mismatch", storedContentType: storedCT, declaredContentType: grant.contentType }); return;
  }

  // ── 8. Copy into immutable finalized storage, then hash that exact object ─
  let finalizedObjectPath = "";
  try {
    const finalized = await evidenceStorage.finalizeEvidenceObject(objectPath);
    finalizedObjectPath = finalized.objectPath;
    objectFile = finalized.file;
  } catch (err: any) {
    console.error("[evidence] Failed to finalize uploaded evidence object:", err?.message);
    res.status(502).json({ error: "finalization_failed" }); return;
  }

  let finalizedMetadata: Record<string, any> = {};
  try {
    const metaResult = await objectFile.getMetadata() as unknown as [Record<string, any>, unknown];
    finalizedMetadata = metaResult[0] ?? {};
  } catch (err: any) {
    console.error("[evidence] Failed to read finalized object metadata:", err?.message);
    res.status(502).json({ error: "metadata_unavailable" }); return;
  }
  const finalizedSize = Number(finalizedMetadata.size);
  const finalizedContentType = String(finalizedMetadata.contentType ?? "").split(";")[0].trim();
  const objectGeneration = String(finalizedMetadata.generation ?? "").trim();
  if (
    finalizedSize !== storedSize ||
    finalizedContentType !== grant.contentType ||
    !/^\d+$/.test(objectGeneration)
  ) {
    res.status(409).json({ error: "finalized_object_metadata_mismatch" }); return;
  }

  let sha256 = "";
  try {
    sha256 = (await readEvidenceObject(objectFile)).sha256;
  } catch (err: any) {
    console.error("[evidence] Failed to compute SHA-256:", err?.message);
    res.status(502).json({ error: "sha256_failed", detail: err?.message }); return;
  }

  const artifactId = crypto.randomUUID();
  const now = new Date();

  // ── 9. Atomically insert artifact and every suggested manual mapping ───────
  let artifact: typeof cmmcEvidenceArtifactsTable.$inferSelect;
  let linkedLinks: (typeof cmmcEvidenceLinksTable.$inferSelect)[] = [];
  try {
    const result = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(cmmcEvidenceArtifactsTable)
        .values({
          id:               artifactId,
          projectId:        normalizedProjectId,
          ownerEmail:       email,
          sourceType:       "manual",
          originalFilename: grant.name,
          mimeType:         grant.contentType,
          sizeBytes:        finalizedSize,
          objectPath:       finalizedObjectPath,
          objectGeneration,
          sha256,
          description:      description ?? "",
          createdAt:        now,
          updatedAt:        now,
        })
        .returning();

      let links: (typeof cmmcEvidenceLinksTable.$inferSelect)[] = [];
      if (trimmedControlIds.length > 0) {
        links = await tx
          .insert(cmmcEvidenceLinksTable)
          .values(trimmedControlIds.map(controlId => ({
            artifactId,
            framework:   "cmmc-l2",
            controlId,
            mappingType: "manual",
            confidence:  1.0,
            proposedBy:  email,
            state:       "suggested",
            rationale:   "Uploader proposed this control mapping; independent review is required",
            reviewedBy:  null,
            reviewedAt:  null,
          })))
          .onConflictDoNothing()
          .returning();
      }
      return { artifact: inserted, links };
    });
    artifact = result.artifact;
    linkedLinks = result.links;
  } catch (err: any) {
    // Unique violation on finalized object_path = replay attempt
    if (err?.code === "23505" || err?.message?.includes("cmmc_ea_object_path_unique")) {
      res.status(409).json({ error: "token_already_used" }); return;
    }
    console.error("[evidence] Failed to insert artifact:", err?.message);
    res.status(500).json({ error: "db_error", detail: err?.message }); return;
  }

  artifact = await appendManualCustodyReceipt(artifact);

  // Best-effort cleanup of the mutable staging object. Even if cleanup fails,
  // the registry references only the immutable finalized object.
  void evidenceStorage.deleteObjectEntity(objectPath).catch((err: any) => {
    console.warn("[evidence] Staging cleanup failed:", err?.message);
  });

  res.status(201).json({
    ok:       true,
    artifact: formatArtifact(artifact, linkedLinks, projectOwnerEmail),
  });
});

// ── GET /evidence/artifacts ────────────────────────────────────────────────────
// List artifacts visible to the caller (owner or admin).
// Optional query params: ?controlId=AC.L2-3.1.1  ?projectId=42
//
// Response: {
//   artifacts: Array<{
//     id, projectId, sourceType, sourceRecordId, filename, mimeType, sizeBytes,
//     sha256, description, collectedAt, createdAt,
//     receipt: { id, tag, prevTag, ts } | null,
//     links: Array<{ id, controlId, mappingType, confidence, proposedBy, state, rationale, reviewedAt }>
//   }>,
//   summary: { total, accepted, suggested, stale }
// }
//
// Does NOT expose: ownerEmail, objectPath, reviewedBy.
// Empty filtered responses still include summary.

router.get("/evidence/artifacts", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }

  const { controlId, projectId } = req.query as { controlId?: string; projectId?: string };

  let artifacts: (typeof cmmcEvidenceArtifactsTable.$inferSelect)[];

  if (controlId) {
    // Join through links to find artifacts that have a link for this control
    const links = await db
      .select()
      .from(cmmcEvidenceLinksTable)
      .where(eq(cmmcEvidenceLinksTable.controlId, controlId));
    const artifactIds = links.map(l => l.artifactId);
    if (artifactIds.length === 0) {
      res.json({ artifacts: [], summary: { total: 0, accepted: 0, suggested: 0, stale: 0 } }); return;
    }
    artifacts = await db
      .select()
      .from(cmmcEvidenceArtifactsTable)
      .where(inArray(cmmcEvidenceArtifactsTable.id, artifactIds as string[]));
  } else if (projectId) {
    const pid = Number(projectId);
    if (!Number.isFinite(pid)) {
      res.status(400).json({ error: "invalid_project_id" }); return;
    }
    artifacts = await db
      .select()
      .from(cmmcEvidenceArtifactsTable)
      .where(eq(cmmcEvidenceArtifactsTable.projectId, pid));
  } else {
    artifacts = await db.select().from(cmmcEvidenceArtifactsTable);
  }

  // Enforce owner/admin/project-owner isolation.
  let ownedProjectIds = new Set<number>();
  if (!isAdmin(email)) {
    const ownedProjects = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.ownerEmail, email));
    ownedProjectIds = new Set(ownedProjects.map(p => p.id));
  }
  const visible = isAdmin(email)
    ? artifacts
    : artifacts.filter(a =>
        a.ownerEmail === email ||
        (a.projectId !== null && ownedProjectIds.has(a.projectId))
      );

  if (visible.length === 0) {
    res.json({ artifacts: [], summary: { total: 0, accepted: 0, suggested: 0, stale: 0 } }); return;
  }

  // Fetch links for all visible artifacts (one query per artifact is fine at evidence-hub scale)
  const allLinks = await Promise.all(
    visible.map(a =>
      db.select().from(cmmcEvidenceLinksTable).where(eq(cmmcEvidenceLinksTable.artifactId, a.id))
    )
  );

  const projectOwnerEmails = await getProjectOwnerEmails(visible);
  const result  = visible.map((a, i) =>
    formatArtifact(a, allLinks[i], a.projectId === null ? null : projectOwnerEmails.get(a.projectId) ?? null),
  );
  const summary = buildSummary(visible, allLinks, projectOwnerEmails);

  res.json({ artifacts: result, summary });
});

function resolveOTComplyConfig(clientId: string | null):
  | { ok: true; baseUrl: string; apiKey: string; clientId: string }
  | { ok: false; error: "otcomply_not_configured" | "otcomply_client_not_configured" | "otcomply_endpoint_not_allowed" } {
  const apiKey = (process.env.OTCOMPLY_API_KEY ?? process.env.OTCOMPLY_NODE_KEY ?? "").trim();
  const configuredBase = (
    process.env.OTCOMPLY_BASE_URL ??
    process.env.VPS_PT_URL ??
    "https://otcomply.com"
  ).trim();
  if (!apiKey) return { ok: false, error: "otcomply_not_configured" };
  if (!clientId) return { ok: false, error: "otcomply_client_not_configured" };
  try {
    const url = new URL(configuredBase);
    const configuredAllowedHosts = (process.env.OTCOMPLY_ALLOWED_HOSTS ?? "")
      .split(",")
      .map(host => host.trim().toLowerCase())
      .filter(Boolean);
    const hostname = url.hostname.toLowerCase();
    const isOfficialOTComplyHost =
      hostname === "otcomply.com" || hostname.endsWith(".otcomply.com");
    const isExplicitlyAllowedHost = configuredAllowedHosts.includes(hostname);
    if (
      url.protocol !== "https:" ||
      (!isOfficialOTComplyHost && !isExplicitlyAllowedHost)
    ) {
      return { ok: false, error: "otcomply_endpoint_not_allowed" };
    }
    const pathname = url.pathname.replace(/\/+$/, "");
    const baseUrl = `${url.origin}${pathname}`;
    return { ok: true, baseUrl, apiKey, clientId };
  } catch {
    return { ok: false, error: "otcomply_endpoint_not_allowed" };
  }
}

export function isAllowedOTComplyUploadUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    const allowedHosts = new Set([
      "storage.googleapis.com",
      ...(process.env.OTCOMPLY_STORAGE_ALLOWED_HOSTS ?? "")
        .split(",")
        .map(host => host.trim().toLowerCase())
        .filter(Boolean),
    ]);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      allowedHosts.has(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

const OT_COMPLY_CLIENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

async function getOTComplyProjectBinding(projectId: number) {
  if (!isOTComplyProjectBindingSchemaReady()) return { error: "binding_schema_unavailable" as const };
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
  if (!project) return { error: "project_not_found" as const };
  const [binding] = await db.select().from(otcomplyProjectBindingsTable)
    .where(eq(otcomplyProjectBindingsTable.projectId, projectId)).limit(1);
  return { project, binding: binding ?? null };
}

router.get(
  "/evidence/projects/:projectId/otcomply-binding",
  requireClerkAdminOrLegacyAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const projectId = Number(req.params.projectId);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      res.status(400).json({ error: "invalid_project_id" }); return;
    }
    const result = await getOTComplyProjectBinding(projectId);
    if ("error" in result && result.error === "binding_schema_unavailable") {
      res.status(503).json({ error: result.error }); return;
    }
    if (result.error) { res.status(404).json({ error: result.error }); return; }
    res.json({
      projectId,
      configured: Boolean(result.binding),
      clientId: result.binding?.clientId ?? null,
    });
  },
);

router.put(
  "/evidence/projects/:projectId/otcomply-binding",
  requireClerkAdminOrLegacyAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const email = getUserEmail(req);
    if (!email) { res.status(401).json({ error: "auth_required" }); return; }
    const projectId = Number(req.params.projectId);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      res.status(400).json({ error: "invalid_project_id" }); return;
    }
    const clientId = req.body?.clientId;
    if (typeof clientId !== "string" || !OT_COMPLY_CLIENT_ID_PATTERN.test(clientId)) {
      res.status(400).json({ error: "invalid_client_id" }); return;
    }
    const result = await getOTComplyProjectBinding(projectId);
    if ("error" in result && result.error === "binding_schema_unavailable") {
      res.status(503).json({ error: result.error }); return;
    }
    if (result.error) { res.status(404).json({ error: result.error }); return; }

    if (!result.binding) {
      const deliveryConflict = await getProjectOTComplyDeliveryConflict(projectId, clientId);
      if (deliveryConflict) { res.status(409).json({ error: deliveryConflict }); return; }
      const [created] = await db.insert(otcomplyProjectBindingsTable).values({
        projectId,
        clientId,
        updatedBy: email,
        updatedAt: new Date(),
      }).onConflictDoNothing().returning();
      if (created) {
        res.json({ projectId, configured: true, clientId: created.clientId }); return;
      }
    }

    // A successful prior handoff permanently fixes this project's destination.
    // The atomic locked_at predicate below closes the send/remap race; once a
    // sender claims the binding, its client ID cannot change.
    const [currentBinding] = await db.select().from(otcomplyProjectBindingsTable)
      .where(eq(otcomplyProjectBindingsTable.projectId, projectId)).limit(1);
    if (!currentBinding) { res.status(409).json({ error: "project_binding_required" }); return; }
    if (currentBinding.clientId === clientId) {
      res.json({ projectId, configured: true, clientId }); return;
    }
    const deliveryConflict = await getProjectOTComplyDeliveryConflict(projectId, clientId);
    if (deliveryConflict) { res.status(409).json({ error: deliveryConflict }); return; }
    if (currentBinding.lockedAt) {
      res.status(409).json({ error: "binding_locked_after_delivery" }); return;
    }

    const [updated] = await db.update(otcomplyProjectBindingsTable)
      .set({ clientId, updatedBy: email, updatedAt: new Date() })
      .where(and(
        eq(otcomplyProjectBindingsTable.projectId, projectId),
        isNull(otcomplyProjectBindingsTable.lockedAt),
      ))
      .returning();
    if (!updated) {
      const [latest] = await db.select().from(otcomplyProjectBindingsTable)
        .where(eq(otcomplyProjectBindingsTable.projectId, projectId)).limit(1);
      if (latest?.clientId === clientId) {
        res.json({ projectId, configured: true, clientId }); return;
      }
      res.status(409).json({ error: "binding_locked_after_delivery" }); return;
    }
    res.json({ projectId, configured: true, clientId: updated.clientId });
  },
);

router.get("/evidence/otcomply/status", requireClerkAdminOrLegacyAuth, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const rawProjectId = req.query.projectId;
  const projectId = rawProjectId === undefined ? null : Number(rawProjectId);
  if (rawProjectId !== undefined && (!Number.isInteger(projectId) || (projectId as number) <= 0)) {
    res.status(400).json({ error: "invalid_project_id" }); return;
  }
  if (!isOTComplyProjectBindingSchemaReady()) {
    res.status(503).json({ error: "binding_schema_unavailable" }); return;
  }
  let binding: { clientId: string } | null = null;
  if (projectId !== null) {
    const result = await getOTComplyProjectBinding(projectId);
    if (result.error) { res.status(404).json({ error: result.error }); return; }
    binding = result.binding;
  }
  const config = resolveOTComplyConfig(binding?.clientId ?? null);
  const email = getUserEmail(req);
  res.json({
    configured: config.ok,
    error: config.ok ? null : config.error,
    projectId,
    projectBound: Boolean(binding),
    ...(isAdmin(email) ? { clientId: binding?.clientId ?? null } : {}),
    website: "https://otcomply.com",
    framework: "cmmc-l2",
    vertical: "defense",
    evidenceEffect: "none",
  });
});

// Server-mediated custody handoff. The browser supplies only an artifact ID and
// an optional subset of already-linked controls; credentials and file bytes
// never cross the browser boundary.
router.post(
  "/evidence/artifacts/:id/otcomply-upload",
  requireClerkAdminOrLegacyAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    const email = getUserEmail(req);
    if (!email) { res.status(401).json({ error: "auth_required" }); return; }
    const expectedClientId = req.body?.expectedClientId;
    if (typeof expectedClientId !== "string" || !OT_COMPLY_CLIENT_ID_PATTERN.test(expectedClientId)) {
      res.status(400).json({ error: "expected_client_id_required" }); return;
    }

    const artifactId = String(req.params.id);
    const [artifact] = await db
      .select()
      .from(cmmcEvidenceArtifactsTable)
      .where(eq(cmmcEvidenceArtifactsTable.id, artifactId))
      .limit(1);
    if (!artifact) { res.status(404).json({ error: "not_found" }); return; }

    // A browser cannot choose a destination. Resolve the destination from the
    // durable binding before delivery reuse, object storage, or provider calls.
    if (Object.prototype.hasOwnProperty.call(req.body ?? {}, "clientId")) {
      res.status(400).json({ error: "client_id_server_managed" }); return;
    }
    if (artifact.projectId === null) {
      res.status(409).json({ error: "project_binding_required" }); return;
    }
    const bindingResult = await getOTComplyProjectBinding(artifact.projectId);
    if ("error" in bindingResult) {
      const status = bindingResult.error === "binding_schema_unavailable" ? 503 : 409;
      res.status(status).json({ error: bindingResult.error }); return;
    }
    if (!bindingResult.binding) {
      res.status(409).json({ error: "project_binding_required" }); return;
    }
    if (bindingResult.binding.clientId !== expectedClientId) {
      res.status(409).json({ error: "delivery_destination_mismatch" }); return;
    }
    const deliveryConflict = await getProjectOTComplyDeliveryConflict(
      artifact.projectId,
      bindingResult.binding.clientId,
    );
    if (deliveryConflict) { res.status(409).json({ error: deliveryConflict }); return; }

    let hasAccess = isAdmin(email) || artifact.ownerEmail === email;
    if (!hasAccess && artifact.projectId) {
      hasAccess = (await validateProjectAccess(artifact.projectId, email)) === null;
    }
    if (!hasAccess) { res.status(403).json({ error: "access_denied" }); return; }
    if (!artifact.objectPath || !artifact.objectGeneration) {
      res.status(409).json({ error: "stored_file_required" }); return;
    }

    const links = await db
      .select()
      .from(cmmcEvidenceLinksTable)
      .where(eq(cmmcEvidenceLinksTable.artifactId, artifact.id));
    const linkedControlIds = [...new Set(
      links.map(link => link.controlId).filter(id => PRACTICES.some(practice => practice.id === id)),
    )].sort();
    const requested: string[] = Array.isArray(req.body?.controlIds)
      ? (req.body.controlIds as unknown[]).filter((id): id is string => typeof id === "string")
      : linkedControlIds;
    const controlIds: string[] = [...new Set<string>(requested)].sort();
    if (
      controlIds.length === 0 ||
      controlIds.some(id => !linkedControlIds.includes(id) || !PRACTICES.some(practice => practice.id === id))
    ) {
      res.status(400).json({ error: "invalid_or_unlinked_control_ids" }); return;
    }

    // Check static provider configuration before touching evidence storage.
    const preflightConfig = resolveOTComplyConfig(bindingResult.binding.clientId);
    if (!preflightConfig.ok) {
      res.status(503).json({ error: preflightConfig.error, website: "https://otcomply.com" }); return;
    }

    const existingDelivery = formatOTComplyDelivery(artifact.otcomplyDelivery);
    if (
      existingDelivery &&
      existingDelivery.clientId === bindingResult.binding.clientId &&
      existingDelivery.localSha256 === artifact.sha256 &&
      ["draft", "queued", "accepted", "complete", "completed", "processed"].includes(existingDelivery.status.toLowerCase())
    ) {
      res.json({
        ok: true,
        reused: true,
        delivery: publicOTComplyDelivery(existingDelivery),
        evidenceEffect: "none",
      });
      return;
    }

    let objectFile: Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>;
    try {
      objectFile = await evidenceStorage.getObjectEntityFile(artifact.objectPath, artifact.objectGeneration);
      const metadataResult = await objectFile.getMetadata() as unknown as [Record<string, unknown>, unknown];
      if (String(metadataResult[0]?.generation ?? "") !== artifact.objectGeneration) {
        res.status(409).json({ error: "integrity_generation_mismatch" }); return;
      }
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        res.status(404).json({ error: "object_not_found" }); return;
      }
      res.status(502).json({ error: "storage_error" }); return;
    }

    let bytes: Buffer;
    try {
      const read = await readEvidenceObject(objectFile);
      bytes = read.bytes;
      if (read.sha256 !== artifact.sha256 || bytes.length !== artifact.sizeBytes) {
        res.status(409).json({ error: "integrity_mismatch" }); return;
      }
    } catch {
      res.status(502).json({ error: "storage_read_failed" }); return;
    }

    // Claim only after all local integrity checks. This remains the atomic
    // serialization point with admin remaps, immediately before provider
    // interaction; once interaction starts, keep the binding locked even if
    // the network outcome is uncertain.
    const [deliveryBinding] = await db.update(otcomplyProjectBindingsTable)
      .set({ lockedAt: new Date(), updatedAt: new Date() })
      .where(and(
        eq(otcomplyProjectBindingsTable.projectId, artifact.projectId),
        eq(otcomplyProjectBindingsTable.clientId, expectedClientId),
      ))
      .returning();
    if (!deliveryBinding) {
      const [currentBinding] = await db.select().from(otcomplyProjectBindingsTable)
        .where(eq(otcomplyProjectBindingsTable.projectId, artifact.projectId)).limit(1);
      res.status(409).json({
        error: currentBinding ? "delivery_destination_mismatch" : "project_binding_required",
      });
      return;
    }

    let providerResponse: Awaited<ReturnType<typeof fetchWithTimeout>>;
    let providerStorageHash: string | null = null;
    try {
      const grantResponse = await fetchWithTimeout(`${preflightConfig.baseUrl}/api/storage/uploads/request-url`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${preflightConfig.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: artifact.originalFilename,
          size: bytes.length,
          contentType: artifact.mimeType,
        }),
      }, 30_000);
      const grantText = await grantResponse.text();
      const grant = JSON.parse(grantText) as Record<string, unknown>;
      if (!grantResponse.ok || typeof grant.uploadURL !== "string" || typeof grant.objectPath !== "string") {
        res.status(502).json({ error: "otcomply_upload_grant_rejected", providerStatus: grantResponse.status }); return;
      }
      if (!isAllowedOTComplyUploadUrl(grant.uploadURL)) {
        res.status(502).json({ error: "otcomply_upload_url_not_allowed" }); return;
      }

      const storageResponse = await fetchWithTimeout(grant.uploadURL, {
        method: "PUT",
        headers: { "Content-Type": artifact.mimeType },
        body: new Uint8Array(bytes),
        redirect: "manual",
      }, 30_000);
      if (!storageResponse.ok) {
        res.status(502).json({ error: "otcomply_storage_upload_rejected", providerStatus: storageResponse.status }); return;
      }
      providerStorageHash =
        storageResponse.headers?.get("x-goog-hash") ??
        storageResponse.headers?.get("etag")?.replace(/^"|"$/g, "") ??
        null;

      providerResponse = await fetchWithTimeout(
        `${preflightConfig.baseUrl}/api/clients/${encodeURIComponent(deliveryBinding.clientId)}/documents`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${preflightConfig.apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `cmmc-${deliveryBinding.clientId}-${artifact.id}-${artifact.sha256}`,
          },
          body: JSON.stringify({
            title: artifact.originalFilename,
            type: "evidence",
            framework: "CMMC",
            status: "draft",
            fileUrl: grant.objectPath,
          }),
        },
        30_000,
      );
    } catch {
      res.status(502).json({ error: "otcomply_unreachable" }); return;
    }

    const responseText = await providerResponse.text();
    let providerBody: Record<string, unknown>;
    try {
      providerBody = JSON.parse(responseText) as Record<string, unknown>;
    } catch {
      res.status(502).json({
        error: "otcomply_invalid_response",
        providerStatus: providerResponse.status,
      });
      return;
    }
    if (!providerResponse.ok) {
      res.status(502).json({
        error: "otcomply_rejected_upload",
        providerStatus: providerResponse.status,
      });
      return;
    }

    const bundleId = typeof providerBody.bundleId === "string" ? providerBody.bundleId : null;
    const recordId = typeof providerBody.sourceRecordId === "string"
      ? providerBody.sourceRecordId
      : typeof providerBody.recordId === "string"
        ? providerBody.recordId
        : typeof providerBody.id === "number" || typeof providerBody.id === "string"
          ? String(providerBody.id)
          : bundleId;
    if (!recordId) {
      res.status(502).json({ error: "otcomply_missing_record_id" }); return;
    }
    const documentation = providerBody.documentation && typeof providerBody.documentation === "object"
      ? providerBody.documentation as Record<string, unknown>
      : null;
    const generated = providerBody.generatedDocumentation === true || documentation?.generated === true;
    const delivery: OTComplyDelivery = {
      provider: "otcomply",
      clientId: deliveryBinding.clientId,
      recordId,
      bundleId,
      status: typeof providerBody.status === "string" ? providerBody.status : "queued",
      providerHash: typeof providerBody.documentHash === "string"
        ? providerBody.documentHash
        : typeof providerBody.docHash === "string"
          ? providerBody.docHash
          : providerStorageHash,
      localSha256: artifact.sha256,
      controlIds,
      uploadedAt: new Date().toISOString(),
      responseHash: crypto.createHash("sha256").update(responseText).digest("hex"),
      generatedDocumentation: generated
        ? {
            kind: "generated-draft",
            basis: "SANS Institute example documentation",
            status: "review-required",
            documentId: typeof documentation?.documentId === "string" ? documentation.documentId : null,
          }
        : null,
    };

    const [updated] = await db
      .update(cmmcEvidenceArtifactsTable)
      .set({ otcomplyDelivery: delivery, updatedAt: new Date() })
      .where(eq(cmmcEvidenceArtifactsTable.id, artifact.id))
      .returning();
    if (!updated) {
      res.status(500).json({ error: "delivery_persistence_failed" }); return;
    }
    res.json({
      ok: true,
      reused: false,
      delivery: publicOTComplyDelivery(delivery),
      evidenceEffect: "none",
      generatedDocumentationEffect: generated ? "review_required_documentation_only" : null,
      website: "https://otcomply.com",
    });
  },
);

router.get("/evidence/export/oscal", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }
  const requestedProjectId = req.query.projectId === undefined ? null : Number(req.query.projectId);
  if (requestedProjectId !== null && (!Number.isInteger(requestedProjectId) || requestedProjectId <= 0)) {
    res.status(400).json({ error: "invalid_project_id" }); return;
  }
  if (!isAdmin(email) && requestedProjectId === null) {
    res.status(400).json({ error: "project_id_required" }); return;
  }
  if (requestedProjectId !== null) {
    const accessError = await validateProjectAccess(requestedProjectId, email);
    if (accessError) {
      res.status(accessError === "project_not_found" ? 404 : 403).json({ error: accessError }); return;
    }
  }
  const artifacts = requestedProjectId === null
    ? await db.select().from(cmmcEvidenceArtifactsTable)
    : await db.select().from(cmmcEvidenceArtifactsTable).where(eq(cmmcEvidenceArtifactsTable.projectId, requestedProjectId));
  const visible = isAdmin(email) ? artifacts : artifacts.filter(a => a.projectId === requestedProjectId);
  const linkSets = await Promise.all(visible.map(a =>
    db.select().from(cmmcEvidenceLinksTable).where(eq(cmmcEvidenceLinksTable.artifactId, a.id))));
  const accepted = visible.flatMap((artifact, i) =>
    linkSets[i].filter(link => link.state === "accepted").map(link => ({ artifact, link })));
  const generatedAt = new Date().toISOString();
  const resultUuid = crypto.randomUUID();
  const oscal = {
    "assessment-results": {
      uuid: crypto.randomUUID(),
      metadata: {
        title: "Guardian Posse CMMC Level 2 Evidence Assessment Results",
        "last-modified": generatedAt,
        version: "1.0.0",
        "oscal-version": "1.1.2",
        remarks: "Non-certifying evidence export. Collection and accepted mapping do not constitute a CMMC determination.",
      },
      "import-ap": { href: "urn:guardian-posse:cmmc-l2:assessment-plan" },
      results: [{
        uuid: resultUuid,
        title: "Accepted CMMC Level 2 evidence",
        description: "Owner-scoped accepted evidence links from the Guardian Posse evidence registry.",
        start: accepted[0]?.artifact.createdAt?.toISOString?.() ?? generatedAt,
        end: generatedAt,
        observations: accepted.map(({ artifact, link }) => ({
          uuid: crypto.randomUUID(),
          title: artifact.originalFilename,
          description: artifact.description,
          methods: ["EXAMINE"],
          collected: artifact.createdAt.toISOString(),
          props: [
            { name: "control-id", value: link.controlId },
            { name: "sha256", value: artifact.sha256 },
            { name: "source-type", value: artifact.sourceType },
            { name: "review-state", value: link.state },
          ],
          "relevant-evidence": [{ href: `urn:guardian-posse:evidence:${artifact.id}`, description: artifact.originalFilename }],
        })),
      }],
      "back-matter": {
        resources: accepted.map(({ artifact, link }) => ({
          uuid: artifact.id,
          title: artifact.originalFilename,
          description: `Evidence for ${link.controlId}`,
          props: [
            { name: "sha256", value: artifact.sha256 },
            { name: "size-bytes", value: String(artifact.sizeBytes) },
            { name: "receipt-tag", value: artifact.receiptTag ?? "" },
            { name: "control-id", value: link.controlId },
          ],
        })),
      },
    },
  };
  const filename = `cmmc-oscal-assessment-results-${generatedAt.slice(0, 10)}.json`;
  // Serialize once so the retained artifact and hosted response are byte
  // identical.  In particular, do not use res.json(), which may append a
  // newline or apply a different serialization path.
  const bytes = Buffer.from(JSON.stringify(oscal));
  let receipt: LocalHubDocumentReceipt | null;
  try {
    receipt = await retainGeneratedDocument(bytes, filename, ["cmmc", "evidence", "exports"]);
  } catch {
    localHubFailure(res);
    return;
  }
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", safeContentDisposition(filename));
  res.setHeader("Content-Length", String(bytes.length));
  exposeLocalHubReceipt(res, receipt);
  res.send(bytes);
});

// ── GET /evidence/artifacts/:id/download ──────────────────────────────────────
// Owner/admin-gated streaming download. objectPath is never revealed.

router.get("/evidence/artifacts/:id/download", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }

  const artifactId = String(req.params.id);
  const [artifact] = await db
    .select()
    .from(cmmcEvidenceArtifactsTable)
    .where(eq(cmmcEvidenceArtifactsTable.id, artifactId));

  if (!artifact) { res.status(404).json({ error: "not_found" }); return; }

  // Isolation check — owner or admin only
  if (!isAdmin(email) && artifact.ownerEmail !== email) {
    // Also grant access if user is member of the linked project
    let projectAccess = false;
    if (artifact.projectId) {
      const [proj] = await db.select().from(projectsTable).where(eq(projectsTable.id, artifact.projectId));
      if (proj && (proj.ownerEmail === email || isAdmin(email))) projectAccess = true;
    }
    if (!projectAccess) {
      res.status(403).json({ error: "access_denied" }); return;
    }
  }

  if (!artifact.objectPath) {
    // OTComply-sourced artifact without a stored file
    res.status(404).json({ error: "no_file", detail: "This artifact has no stored file (OTComply-only capture)" }); return;
  }

  if (!artifact.objectGeneration) {
    res.status(409).json({ error: "integrity_metadata_missing" }); return;
  }

  let objectFile: Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>;
  try {
    objectFile = await evidenceStorage.getObjectEntityFile(
      artifact.objectPath,
      artifact.objectGeneration,
    );
  } catch (err) {
    if (err instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "object_not_found" }); return;
    }
    console.error("[evidence] Error fetching evidence object for download:", (err as any)?.message);
    res.status(502).json({ error: "storage_error" }); return;
  }

  try {
    const metaResult = await objectFile.getMetadata() as unknown as [Record<string, any>, unknown];
    const meta = metaResult[0] ?? {};
    if (String(meta.generation ?? "") !== artifact.objectGeneration) {
      res.status(409).json({ error: "integrity_generation_mismatch" }); return;
    }

    const { bytes, sha256: currentSha256 } = await readEvidenceObject(objectFile);
    if (
      currentSha256 !== artifact.sha256 ||
      bytes.length !== artifact.sizeBytes
    ) {
      console.error("[evidence] Integrity mismatch on download:", artifact.id);
      res.status(409).json({ error: "integrity_mismatch" }); return;
    }

    res.setHeader("Content-Type", artifact.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", safeContentDisposition(artifact.originalFilename));
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Length", String(bytes.length));
    res.send(bytes);
  } catch (err: any) {
    console.error("[evidence] Error during download:", err?.message);
    if (!res.headersSent) res.status(502).json({ error: "download_failed" });
  }
});

// ── PATCH /evidence/links/:id ──────────────────────────────────────────────────
// Accept or reject a suggested link. Admins can also accept/reject links
// proposed by others. Non-admins can only modify links on their own artifacts.

router.patch("/evidence/links/:id", requireClerkAdminOrLegacyAuth, async (req: Request, res: Response) => {
  const email = getUserEmail(req);
  if (!email) { res.status(401).json({ error: "auth_required" }); return; }

  const linkId = Number(req.params.id);
  if (!Number.isFinite(linkId)) { res.status(400).json({ error: "invalid_link_id" }); return; }

  const { state: requestedState, rationale } = req.body as { state?: string; rationale?: string };
  if (requestedState !== "accepted" && requestedState !== "rejected") {
    res.status(400).json({ error: "state must be 'accepted' or 'rejected'" }); return;
  }
  const state: "accepted" | "rejected" = requestedState;

  const [link] = await db
    .select()
    .from(cmmcEvidenceLinksTable)
    .where(eq(cmmcEvidenceLinksTable.id, linkId));

  if (!link) { res.status(404).json({ error: "link_not_found" }); return; }

  // Check the caller owns the artifact (or is admin)
  const [artifact] = await db
    .select()
    .from(cmmcEvidenceArtifactsTable)
    .where(eq(cmmcEvidenceArtifactsTable.id, link.artifactId));

  if (!artifact) { res.status(404).json({ error: "artifact_not_found" }); return; }

  if (artifact.sourceType === "collector" && state === "accepted") {
    try {
      const observation = JSON.parse(artifact.description) as {
        observedAt?: string;
        freshnessHours?: number;
      };
      const observedMs = Date.parse(observation.observedAt ?? "");
      const freshnessMs = Number(observation.freshnessHours) * 3_600_000;
      if (
        !Number.isFinite(observedMs) ||
        !Number.isFinite(freshnessMs) ||
        freshnessMs <= 0 ||
        Date.now() - observedMs > freshnessMs
      ) {
        res.status(409).json({ error: "stale_evidence" }); return;
      }
    } catch {
      res.status(409).json({ error: "collector_metadata_invalid" }); return;
    }
  }

  let project: typeof projectsTable.$inferSelect | undefined;
  if (artifact.projectId) {
    [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, artifact.projectId));
  }
  const normalizedEmail = email.trim().toLowerCase();
  const verifiedOwnerIdentities = new Set([
    artifact.ownerEmail,
    link.proposedBy,
    project?.ownerEmail,
  ].filter((identity): identity is string => typeof identity === "string")
    .map(identity => identity.trim().toLowerCase()));
  if (state === "accepted" && verifiedOwnerIdentities.has(normalizedEmail)) {
    res.status(409).json({ error: "independent_reviewer_required" }); return;
  }

  if (!isAdmin(email) && artifact.ownerEmail !== email) {
    const projectAccess = Boolean(project && project.ownerEmail === email);
    if (!projectAccess) {
      res.status(403).json({ error: "access_denied" }); return;
    }
  }

  const [updated] = await db
    .update(cmmcEvidenceLinksTable)
    .set({
      state,
      rationale: rationale ?? link.rationale,
      reviewedBy:  email,
      reviewedAt:  new Date(),
    })
    .where(eq(cmmcEvidenceLinksTable.id, linkId))
    .returning();

  if (!updated) {
    res.status(409).json({ error: "link_changed" }); return;
  }
  await emitEvidenceMappingReviewAfterSuccess({
    actorId: email,
    linkId,
    artifactId: artifact.id,
    artifactSha256: artifact.sha256,
    controlId: link.controlId,
    priorState: link.state,
    decision: state,
  });
  res.json({ ok: true, link: updated });
});

export default router;
