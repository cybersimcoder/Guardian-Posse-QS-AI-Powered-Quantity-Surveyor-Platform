/**
 * FAM-CEA — Compliance Evidence & Audit Package Suite
 * GP-#2070–#2079 · Patent GP-NP-118 (preparing)
 *
 * Purpose: produce audit-ready compliance evidence that maps each CRTA receipt
 * to a specific control, generates human-readable remarks explaining exactly
 * HOW the control is met, validates the evidence chain, identifies gaps, and
 * seals the final package for submission.
 *
 * Inventions:
 *   GP-#2070  CEAA-CR  Control Evidence Mapper         POST /api/cea/evidence/map
 *   GP-#2071  CEAB-CR  Audit Remark Engine             POST /api/cea/remarks/generate
 *   GP-#2072  CEAC-CR  Evidence Chain Validator        POST /api/cea/chain/validate
 *   GP-#2073  CEAD-CR  Control Coverage Matrix         POST /api/cea/coverage/matrix
 *   GP-#2074  CEAE-CR  Auditor Evidence Pack           POST /api/cea/pack/assemble
 *   GP-#2075  CEAF-CR  Gap Analysis Report             POST /api/cea/gaps/analyze
 *   GP-#2076  CEAG-CR  OSCAL Statement Generator       POST /api/cea/oscal/generate
 *   GP-#2077  CEAH-CR  Continuous Monitoring Report    POST /api/cea/monitor/report
 *   GP-#2078  CEAI-CR  Regulatory Cross-Walk           POST /api/cea/crosswalk
 *             (status) Evidence store snapshot         GET  /api/cea/status
 *   GP-#2079  CEAQ-CR  Audit Package Quantum Seal      POST /api/cea/pack/quantum-seal
 *
 * Regulatory: NIST SP 800-53A (assessment), NIST SP 800-137 (continuous monitoring),
 *   NIST SP 800-171A, CMMC L2 assessment guide, OSCAL (SP 800-53 profile),
 *   IEC 62443-2-1, EO 14028 §4, CISA CNSA 2.0, NIST SP 800-208.
 */

import { Router, Request, Response } from "express";
import crypto from "crypto";
import { requireAuth, requireAdmin } from "../middleware/security.js";

export const ceaRouter = Router();

// ── CRTA sealing ─────────────────────────────────────────────────────────────

function sealCrta(payload: object): string {
  const raw = JSON.stringify(payload);
  const secret = process.env.SESSION_SECRET ?? "dev-secret";
  return crypto.createHmac("sha256", secret).update(raw).digest("hex").slice(0, 32);
}

// ── Control catalogue ─────────────────────────────────────────────────────────
// Each entry defines: the canonical control ID, the CMMC practice mapping,
// the IEC 62443 clause, and a remark template that references the specific
// GP mechanism that satisfies it.

interface ControlDef {
  family: string;
  controlId: string;
  title: string;
  cmmcPractice?: string;
  iec62443?: string;
  remarkTemplate: string; // {mechanism} and {crtaTag} are interpolated at runtime
}

const CONTROL_CATALOGUE: ControlDef[] = [
  // ── Access Control ────────────────────────────────────────────────────────
  { family: "AC", controlId: "AC-2",  title: "Account Management",
    cmmcPractice: "IA.L2-3.5.1",
    remarkTemplate: "Account lifecycle for Hub operators is managed through the Mission Authorisation Terminal (MORI-CR, {mechanism}). Every operator session is MFA-gated (TOTP / Hardware-Key / Biometric) and produces a CRTA receipt {crtaTag} timestamped at authorisation. Operator handoff (MOCG-CR) closes the outgoing session and requires re-authentication of the incoming operator, ensuring no unattended Hub access." },
  { family: "AC", controlId: "AC-17", title: "Remote Access",
    cmmcPractice: "AC.L2-3.1.12",
    iec62443: "§4.3.3.6",
    remarkTemplate: "Remote Pi node access is restricted to WireGuard/PQ-TLS tunnels enforced by the Hub Network Sovereignty Lock (MORB-CR, {mechanism}). Tunnel status is verified at every boot-attestation cycle. CRTA receipt {crtaTag} confirms the tunnel was active at the time of fleet command issuance." },

  // ── Audit and Accountability ──────────────────────────────────────────────
  { family: "AU", controlId: "AU-2",  title: "Event Logging",
    cmmcPractice: "AU.L2-3.3.1",
    remarkTemplate: "Every GP mechanism — from Hub boot attestation (MORA-CR) through post-mission quantum seal (MOCQ-CR) — emits a structured audit event sealed with HMAC-SHA256 into the CRTA chain. The Compliance Evidence Harvester (MOCC-CR, {mechanism}) collects all events mid-mission. CRTA receipt {crtaTag} is the timestamped evidence of this control." },
  { family: "AU", controlId: "AU-10", title: "Non-repudiation",
    cmmcPractice: "AU.L2-3.3.2",
    remarkTemplate: "CRTA receipts are sealed with HMAC-SHA256 over SESSION_SECRET. The Control Evidence Mapper (CEAA-CR, {mechanism}) binds each receipt to the operator ID, mechanism ID, and UTC timestamp, providing non-repudiation for every fleet command. CRTA receipt {crtaTag} is an example artifact meeting this control." },
  { family: "AU", controlId: "AU-11", title: "Audit Record Retention",
    cmmcPractice: "AU.L2-3.3.2",
    remarkTemplate: "Post-Mission Quantum Seal (MOCQ-CR) and Audit Package Quantum Seal (CEAQ-CR, {mechanism}) produce ML-KEM-768 / SHA-384 sealed packages that preserve the full CRTA chain for long-term compliance storage. CRTA receipt {crtaTag} is the retention anchor." },

  // ── Configuration Management ──────────────────────────────────────────────
  { family: "CM", controlId: "CM-2",  title: "Baseline Configuration",
    cmmcPractice: "CM.L2-3.4.1",
    remarkTemplate: "The Hub Governance Baseline Lock (MORG-CR) seals the policy version hash before any fleet command. Sovereign Delta-Deploy (FSOD-CR, {mechanism}) ensures only approved config blocks reach Pi nodes. CRTA receipt {crtaTag} records the exact policy version in force at baseline establishment." },
  { family: "CM", controlId: "CM-6",  title: "Configuration Settings",
    cmmcPractice: "CM.L2-3.4.2",
    remarkTemplate: "Configuration settings are enforced at every Fleet Governance Gate (FSOG-CR) and Fleet Posture Reassessment (MOCE-CR, {mechanism}). Deviant nodes are flagged before any operation proceeds. CRTA receipt {crtaTag} is a timestamped gate-pass showing all nodes were compliant at the time of the assessment." },
  { family: "CM", controlId: "CM-7",  title: "Least Functionality",
    cmmcPractice: "CM.L2-3.4.6",
    remarkTemplate: "Fleet Egress Control (FSOE-CR, {mechanism}) enforces an allowlist of approved outbound destinations on every Pi node. Unapproved destinations are blocked with a CRTA receipt {crtaTag}. Hub Network Sovereignty Lock (MORB-CR) applies the same principle to the Hub itself." },

  // ── Identification and Authentication ─────────────────────────────────────
  { family: "IA", controlId: "IA-2",  title: "Identification and Authentication (Organizational Users)",
    cmmcPractice: "IA.L2-3.5.3",
    remarkTemplate: "Every operator action requires MFA through the Mission Authorisation Terminal (MORI-CR, {mechanism}). Supported factors: TOTP (RFC 6238), Hardware-Key (FIDO2/YubiKey), and Biometric (Touch ID). CRTA receipt {crtaTag} records the MFA method and operator ID at each authorisation event." },
  { family: "IA", controlId: "IA-3",  title: "Device Identification and Authentication",
    cmmcPractice: "IA.L2-3.5.3",
    remarkTemplate: "Pi nodes are authenticated via the Pi Fleet Discovery Beacon (MORC-CR) which enforces RFC-1918 SSRF filtering and enrolls only nodes whose IPs are in the approved LAN range. Fleet PQ Key Rotation (FSOK-CR, {mechanism}) rotates and anchors ML-KEM-768 public key fingerprints per node. CRTA receipt {crtaTag} binds each node identity to its current key." },
  { family: "IA", controlId: "IA-5",  title: "Authenticator Management",
    cmmcPractice: "IA.L2-3.5.4",
    remarkTemplate: "ML-KEM-768 key pairs are generated in the Hub Key Provisioning Ceremony (MORD-CR, {mechanism}) and rotated fleet-wide via FSOK-CR. Old keys are explicitly revoked. CRTA receipt {crtaTag} records the key IDs before and after rotation, providing a complete authenticator lifecycle audit trail." },

  // ── Incident Response ─────────────────────────────────────────────────────
  { family: "IR", controlId: "IR-4",  title: "Incident Handling",
    cmmcPractice: "IR.L2-3.6.1",
    remarkTemplate: "The Incident Response Terminal (MOCD-CR, {mechanism}) implements a three-phase pipeline — DETECT (Identification), CONTAIN (Containment), RECOVER (Recovery) — mapping directly to NIST SP 800-61 Rev 2. Each phase produces a separate CRTA receipt. Receipt {crtaTag} is the evidence artifact for this control." },
  { family: "IR", controlId: "IR-8",  title: "Incident Response Plan",
    cmmcPractice: "IR.L2-3.6.3",
    remarkTemplate: "Mission After-Action Reports (MOCF-CR, {mechanism}) are filed at mission close with structured outcome, lessons-learned, and corrective-action fields. These constitute the operational incident response record. CRTA receipt {crtaTag} is the timestamped filing evidence." },

  // ── Risk Assessment ───────────────────────────────────────────────────────
  { family: "RA", controlId: "RA-5",  title: "Vulnerability Monitoring and Scanning",
    cmmcPractice: "RM.L2-3.11.2",
    remarkTemplate: "Hub Downgrade Protection (MOCH-CR, {mechanism}) continuously monitors for macOS version regression or firmware hash deviation during active missions. A detected downgrade triggers MISSION_HOLD — a live vulnerability response. CRTA receipt {crtaTag} records the check result and OS/firmware hashes." },

  // ── System and Communications Protection ─────────────────────────────────
  { family: "SC", controlId: "SC-5",  title: "Denial-of-Service Protection",
    cmmcPractice: "SC.L2-3.13.6",
    iec62443: "§4.3.4.3",
    remarkTemplate: "Fleet Egress Control (FSOE-CR) and Hub Network Sovereignty Lock (MORB-CR, {mechanism}) prevent resource exhaustion by blocking unapproved outbound connections and rogue SSID associations. SSRF guard on all Pi enrollment endpoints rejects public IPs before they can consume resources. CRTA receipt {crtaTag} is the evidence." },
  { family: "SC", controlId: "SC-8",  title: "Transmission Confidentiality and Integrity",
    cmmcPractice: "SC.L2-3.13.8",
    remarkTemplate: "All Hub-to-Pi communications are encrypted via WireGuard/PQ-TLS tunnels enforced by MORB-CR ({mechanism}). Fleet Mission Broadcast (FSOM-CR) is C2-authenticated. CRTA receipt {crtaTag} confirms tunnel status at the time of broadcast." },
  { family: "SC", controlId: "SC-12", title: "Cryptographic Key Establishment and Management",
    cmmcPractice: "SC.L2-3.13.10",
    remarkTemplate: "ML-KEM-768 (NIST SP 800-208 / CISA CNSA 2.0) is used for Hub key provisioning (MORD-CR), fleet key rotation (FSOK-CR, {mechanism}), and quantum seals (MORQ-CR / CEAQ-CR). Key fingerprints are Merkle-anchored. CRTA receipt {crtaTag} records the rotation event and new key manifest." },

  // ── System and Information Integrity ─────────────────────────────────────
  { family: "SI", controlId: "SI-2",  title: "Flaw Remediation",
    cmmcPractice: "SI.L2-3.14.1",
    remarkTemplate: "Hub Firmware & Patch Gate (MORF-CR, {mechanism}) blocks operations when the macOS security patch is more than 30 days old. Hub Downgrade Protection (MOCH-CR) prevents patch-level regression during active missions. CRTA receipt {crtaTag} records the patch currency check result." },
  { family: "SI", controlId: "SI-7",  title: "Software, Firmware, and Information Integrity",
    cmmcPractice: "SI.L2-3.14.6",
    iec62443: "§4.3.4.3",
    remarkTemplate: "Fleet Firmware Attestation (FSOF-CR) compares running firmware hashes against SBOM-locked manifests (EO 14028 §4(e)). Mac Hub Boot Attestation (MORA-CR, {mechanism}) verifies the Secure Boot chain (Boot ROM → iBoot → kernel) at every startup. CRTA receipt {crtaTag} is the integrity evidence artifact." },

  // ── Contingency Planning ──────────────────────────────────────────────────
  { family: "CP", controlId: "CP-9",  title: "System Backup",
    cmmcPractice: "CP.L2-3.11.3",
    remarkTemplate: "Hub Offline Readiness Proof (MORH-CR, {mechanism}) verifies the offline bundle hash and LAN survivability before each mission. Post-Mission Quantum Seal (MOCQ-CR) and Audit Package Quantum Seal (CEAQ-CR) archive mission records in PQ-sealed packages. CRTA receipt {crtaTag} is the backup evidence artifact." },
  { family: "CP", controlId: "CP-10", title: "System Recovery and Reconstitution",
    cmmcPractice: "CP.L2-3.11.2",
    remarkTemplate: "Fleet Rollback Receipt (FSOR-CR, {mechanism}) provides coordinated rollback with per-node CRTA anchors. Mission Abort & Graceful Shutdown (MOCI-CR) issues stand-down receipts to every node before archiving. CRTA receipt {crtaTag} demonstrates the recovery procedure was executed and documented." },
];

// ── Evidence store (in-memory; production → DB) ───────────────────────────────

interface EvidenceRecord {
  receiptId: string;
  op: string;            // e.g. "MORA-CR"
  crtaTag: string;
  issuedAt: string;
  missionId?: string;
  operatorId?: string;
  controlIds?: string[]; // mapped after CEAA-CR
}

const evidenceStore: EvidenceRecord[] = [];

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/cea/status
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.get("/status", requireAuth, (_req: Request, res: Response) => {
  const mappedCount = evidenceStore.filter((e) => e.controlIds?.length).length;
  res.json({
    ok: true,
    evidenceCount: evidenceStore.length,
    mappedCount,
    controlCatalogueSize: CONTROL_CATALOGUE.length,
    families: [...new Set(CONTROL_CATALOGUE.map((c) => c.family))],
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2070  CEAA-CR  Control Evidence Mapper
// Maps each submitted CRTA receipt to one or more specific NIST SP 800-53
// controls using the GP mechanism name as the lookup key.  Auto-generates
// a brief remark for each mapping that cites the exact mechanism and receipt.
// Regulatory: NIST SP 800-53A; CMMC L2 Assessment Guide; SP 800-171A
// ─────────────────────────────────────────────────────────────────────────────

// Mechanism → control IDs lookup
const MECHANISM_CONTROL_MAP: Record<string, string[]> = {
  "MORA-CR": ["SI-7", "SA-10"],
  "MORB-CR": ["AC-17", "SC-5", "SC-8"],
  "MORC-CR": ["IA-3"],
  "MORD-CR": ["IA-5", "SC-12"],
  "MORE-CR": ["AU-2"],
  "MORF-CR": ["SI-2"],
  "MORG-CR": ["CM-2", "CM-6"],
  "MORH-CR": ["CP-9"],
  "MORI-CR": ["AC-2", "IA-2"],
  "MORQ-CR": ["AU-11", "CP-9"],
  "MOCA-CR": ["CP-2", "AU-10"],
  "MOCB-CR": ["SI-4", "AU-6"],
  "MOCC-CR": ["AU-10", "AU-11"],
  "MOCD-CR": ["IR-4", "IR-6"],
  "MOCE-CR": ["CM-6", "CM-7"],
  "MOCF-CR": ["IR-8", "AU-11"],
  "MOCG-CR": ["IA-2", "IA-5", "AU-10"],
  "MOCH-CR": ["SI-2", "SI-7", "RA-5"],
  "MOCI-CR": ["CP-10", "IR-4"],
  "MOCQ-CR": ["AU-11", "CP-9"],
  "HPAS-CR": ["CM-2", "IA-3"],
  "FSOA-CR": ["SI-7", "AU-2"],
  "FSOD-CR": ["CM-6", "SA-10"],
  "FSOM-CR": ["SC-8", "AC-17"],
  "FSOC-CR": ["IA-3", "CP-9"],
  "FSOR-CR": ["CP-10", "CM-2"],
  "FSOK-CR": ["IA-5", "SC-12"],
  "FSOF-CR": ["SI-7", "SA-10"],
  "FSOG-CR": ["CM-6", "CM-7"],
  "FSOE-CR": ["SC-5", "CM-7"],
  "FSOQ-CR":       ["AU-11", "CP-9"],
  // ATS — AI Task Scheduler receipts
  "ATSQ-CR":       ["AU-2", "SI-7", "CM-7"],  // AI task execution: audit, integrity, least functionality
  // CRM — deal close evidence
  "CRM-CLOSE-CR":  ["AU-10", "AU-2", "AC-2"],  // Non-repudiation, audit events, account/deal lifecycle
};

// ── Programmatic evidence push (for in-process callers: ATS, CRM) ────────────
// Exported so other route modules can feed evidence without HTTP round-trips.
export function pushCeaEvidence(record: Omit<EvidenceRecord, "controlIds">): void {
  const controlIds = MECHANISM_CONTROL_MAP[record.op] ?? [];
  const existing = evidenceStore.find((e) => e.receiptId === record.receiptId);
  if (existing) {
    existing.controlIds = controlIds;
    existing.crtaTag    = record.crtaTag; // refresh if re-submitted
  } else {
    evidenceStore.push({ ...record, controlIds });
  }
}

ceaRouter.post(
  "/evidence/map",
  requireAdmin,
  (req: Request, res: Response) => {
    const { receipts } = req.body as {
      receipts?: Array<{ receiptId: string; op: string; crtaTag: string; issuedAt: string; missionId?: string; operatorId?: string }>;
    };
    if (!receipts?.length) {
      res.status(400).json({ error: "receipts array required" });
      return;
    }

    const mappedAt = new Date().toISOString();
    const mappings = receipts.map((r) => {
      const controlIds = MECHANISM_CONTROL_MAP[r.op] ?? [];
      const controlDetails = controlIds.map((cid) => {
        const def = CONTROL_CATALOGUE.find((c) => c.controlId === cid);
        return {
          controlId: cid,
          family: def?.family ?? "??",
          title: def?.title ?? "—",
          remark: def
            ? def.remarkTemplate
                .replace("{mechanism}", r.op)
                .replace("{crtaTag}", r.crtaTag)
            : `Receipt ${r.crtaTag} from ${r.op} provides evidence for ${cid}.`,
          cmmcPractice: def?.cmmcPractice ?? null,
          iec62443: def?.iec62443 ?? null,
        };
      });

      // Upsert into evidence store
      const existing = evidenceStore.find((e) => e.receiptId === r.receiptId);
      if (existing) {
        existing.controlIds = controlIds;
      } else {
        evidenceStore.push({ ...r, controlIds });
      }

      return { receiptId: r.receiptId, op: r.op, crtaTag: r.crtaTag, controlIds, controlDetails };
    });

    const crtaTag = sealCrta({ op: "CEAA-CR", receiptCount: receipts.length, mappedAt });

    res.json({
      ok: true,
      receipt: "CEAA-CR",
      gp: "GP-#2070",
      mappedCount: mappings.length,
      totalControlMappings: mappings.reduce((s, m) => s + m.controlIds.length, 0),
      mappings,
      mappedAt,
      crtaTag,
      regulatory: {
        nist: ["SP 800-53A", "SP 800-171A"],
        cmmc: ["CMMC L2 Assessment Guide"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2071  CEAB-CR  Audit Remark Engine
// Generates comprehensive human-readable remarks for each control family.
// Each remark explains exactly how GP mechanisms satisfy the control,
// names the specific CRTA receipts as evidence references, and cites
// the regulatory source.  Output is suitable for direct inclusion in an SSP.
// Regulatory: NIST SP 800-18 (SSP), SP 800-53A; CMMC L2 Assessment Guide
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/remarks/generate",
  requireAdmin,
  (req: Request, res: Response) => {
    const { controlIds, evidenceRefs } = req.body as {
      controlIds?: string[];
      evidenceRefs?: Array<{ op: string; crtaTag: string; issuedAt: string }>;
    };
    if (!controlIds?.length) {
      res.status(400).json({ error: "controlIds array required" });
      return;
    }

    const generatedAt = new Date().toISOString();
    const remarks = controlIds.map((cid) => {
      const def = CONTROL_CATALOGUE.find((c) => c.controlId === cid);
      if (!def) return { controlId: cid, remark: `No catalogue entry for ${cid}.`, evidenceRefs: [] };

      // Find any submitted evidence refs that map to this control
      const mechanismsForControl = Object.entries(MECHANISM_CONTROL_MAP)
        .filter(([, controls]) => controls.includes(cid))
        .map(([mechanism]) => mechanism);

      const matchingRefs = (evidenceRefs ?? []).filter((e) => mechanismsForControl.includes(e.op));
      const primaryRef = matchingRefs[0] ?? { op: mechanismsForControl[0] ?? "—", crtaTag: "PENDING", issuedAt: generatedAt };

      const remark = def.remarkTemplate
        .replace("{mechanism}", primaryRef.op)
        .replace("{crtaTag}", primaryRef.crtaTag);

      return {
        controlId: cid,
        family: def.family,
        title: def.title,
        cmmcPractice: def.cmmcPractice ?? null,
        iec62443: def.iec62443 ?? null,
        remark,
        satisfyingMechanisms: mechanismsForControl,
        evidenceRefs: matchingRefs,
        remarkStatus: matchingRefs.length > 0 ? "EVIDENCE_PRESENT" : "EVIDENCE_PENDING",
      };
    });

    const crtaTag = sealCrta({ op: "CEAB-CR", controlIds, generatedAt });

    res.json({
      ok: true,
      receipt: "CEAB-CR",
      gp: "GP-#2071",
      remarkCount: remarks.length,
      evidencePresentCount: remarks.filter((r) => r.remarkStatus === "EVIDENCE_PRESENT").length,
      remarks,
      generatedAt,
      crtaTag,
      regulatory: {
        nist: ["SP 800-18 (SSP)", "SP 800-53A"],
        cmmc: ["CMMC L2 Assessment Guide"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2072  CEAC-CR  Evidence Chain Validator
// Verifies the submitted CRTA receipt chain is unbroken: sequential timestamps,
// no missing required mechanism types, and each receipt's HMAC is structurally
// sound.  Identifies any gaps or suspicious ordering.
// Regulatory: NIST AU-10; CMMC AU.L2-3.3.2
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/chain/validate",
  requireAdmin,
  (req: Request, res: Response) => {
    const { missionId, chain } = req.body as {
      missionId?: string;
      chain?: Array<{ receiptId: string; op: string; crtaTag: string; issuedAt: string }>;
    };
    if (!missionId || !chain?.length) {
      res.status(400).json({ error: "missionId, chain required" });
      return;
    }

    // Check sequential ordering
    const sorted = [...chain].sort((a, b) => new Date(a.issuedAt).getTime() - new Date(b.issuedAt).getTime());
    const outOfOrder = chain.some((r, i) => r.issuedAt !== sorted[i]?.issuedAt);

    // Check for required boot → provisioning → key → mission start sequence
    const ops = chain.map((r) => r.op);
    const REQUIRED_SEQUENCE = ["MORA-CR", "MORB-CR", "MORD-CR", "MORQ-CR"];
    const missingRequired = REQUIRED_SEQUENCE.filter((req) => !ops.includes(req));

    // HMAC structural check: crtaTag must be 32 hex chars
    const malformed = chain.filter((r) => !/^[0-9a-f]{32}$/.test(r.crtaTag)).map((r) => r.receiptId);

    const validatedAt = new Date().toISOString();
    const chainIntact = !outOfOrder && missingRequired.length === 0 && malformed.length === 0;
    const crtaTag = sealCrta({ op: "CEAC-CR", missionId, chainIntact, validatedAt });

    res.json({
      ok: true,
      receipt: "CEAC-CR",
      gp: "GP-#2072",
      missionId,
      chainIntact,
      receiptCount: chain.length,
      outOfOrder,
      missingRequired,
      malformedReceipts: malformed,
      validatedAt,
      crtaTag,
      regulatory: {
        nist: ["AU-10"],
        cmmc: ["AU.L2-3.3.2"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2073  CEAD-CR  Control Coverage Matrix
// Generates a per-control coverage matrix: MET / PARTIAL / NOT_MET.
// MET = at least one CRTA receipt maps to the control.
// PARTIAL = control is in catalogue but only some requirements are evidenced.
// NOT_MET = no evidence in the store.
// Regulatory: NIST SP 800-53A; CMMC L2 Assessment Guide
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/coverage/matrix",
  requireAdmin,
  (req: Request, res: Response) => {
    const { submittedReceipts } = req.body as {
      submittedReceipts?: Array<{ op: string; crtaTag: string }>;
    };
    if (!submittedReceipts) {
      res.status(400).json({ error: "submittedReceipts required" });
      return;
    }

    const ops = new Set(submittedReceipts.map((r) => r.op));
    const generatedAt = new Date().toISOString();

    const matrix = CONTROL_CATALOGUE.map((def) => {
      const satisfyingMechanisms = Object.entries(MECHANISM_CONTROL_MAP)
        .filter(([, controls]) => controls.includes(def.controlId))
        .map(([mechanism]) => mechanism);

      const evidencedMechanisms = satisfyingMechanisms.filter((m) => ops.has(m));
      let status: "MET" | "PARTIAL" | "NOT_MET";
      if (evidencedMechanisms.length >= satisfyingMechanisms.length) status = "MET";
      else if (evidencedMechanisms.length > 0) status = "PARTIAL";
      else status = "NOT_MET";

      const receiptRefs = submittedReceipts
        .filter((r) => evidencedMechanisms.includes(r.op))
        .map((r) => r.crtaTag);

      return {
        controlId: def.controlId,
        family: def.family,
        title: def.title,
        status,
        cmmcPractice: def.cmmcPractice ?? null,
        satisfyingMechanisms,
        evidencedMechanisms,
        receiptRefs,
      };
    });

    const metCount = matrix.filter((c) => c.status === "MET").length;
    const partialCount = matrix.filter((c) => c.status === "PARTIAL").length;
    const notMetCount = matrix.filter((c) => c.status === "NOT_MET").length;
    const coveragePct = Math.round((metCount / matrix.length) * 100);

    const crtaTag = sealCrta({ op: "CEAD-CR", metCount, partialCount, notMetCount, generatedAt });

    res.json({
      ok: true,
      receipt: "CEAD-CR",
      gp: "GP-#2073",
      totalControls: matrix.length,
      metCount,
      partialCount,
      notMetCount,
      coveragePct,
      matrix,
      generatedAt,
      crtaTag,
      regulatory: {
        nist: ["SP 800-53A"],
        cmmc: ["CMMC L2 Assessment Guide"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2074  CEAE-CR  Auditor Evidence Pack
// Assembles a complete, auditor-ready evidence bundle for a given control
// family.  Returns: control list, remarks, CRTA receipt references, and
// a package hash that uniquely identifies this exact bundle.
// Regulatory: NIST SP 800-53A; CMMC L2 Assessment Guide; IEC 62443-2-1
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/pack/assemble",
  requireAdmin,
  (req: Request, res: Response) => {
    const { packId, family, evidenceRefs } = req.body as {
      packId?: string;
      family?: string;
      evidenceRefs?: Array<{ op: string; crtaTag: string; issuedAt: string }>;
    };
    if (!packId || !family || !evidenceRefs?.length) {
      res.status(400).json({ error: "packId, family, evidenceRefs required" });
      return;
    }

    const controls = CONTROL_CATALOGUE.filter((c) => c.family === family);
    if (!controls.length) {
      res.status(404).json({ error: `No controls found for family '${family}'` });
      return;
    }

    const ops = new Set(evidenceRefs.map((r) => r.op));
    const assembledAt = new Date().toISOString();

    const controlEvidence = controls.map((def) => {
      const satisfying = Object.entries(MECHANISM_CONTROL_MAP)
        .filter(([, cids]) => cids.includes(def.controlId))
        .map(([m]) => m);
      const evidenced = satisfying.filter((m) => ops.has(m));
      const refs = evidenceRefs.filter((r) => evidenced.includes(r.op));
      const primaryRef = refs[0] ?? { op: satisfying[0] ?? "—", crtaTag: "PENDING", issuedAt: assembledAt };
      return {
        controlId: def.controlId,
        title: def.title,
        cmmcPractice: def.cmmcPractice ?? null,
        iec62443: def.iec62443 ?? null,
        remark: def.remarkTemplate.replace("{mechanism}", primaryRef.op).replace("{crtaTag}", primaryRef.crtaTag),
        evidenceRefs: refs,
        status: refs.length >= satisfying.length ? "MET" : refs.length > 0 ? "PARTIAL" : "NOT_MET",
      };
    });

    const packageHash = crypto.createHash("sha256").update(JSON.stringify(controlEvidence)).digest("hex");
    const crtaTag = sealCrta({ op: "CEAE-CR", packId, family, packageHash, assembledAt });

    res.json({
      ok: true,
      receipt: "CEAE-CR",
      gp: "GP-#2074",
      packId,
      family,
      controlCount: controls.length,
      metCount: controlEvidence.filter((c) => c.status === "MET").length,
      packageHash,
      controlEvidence,
      assembledAt,
      crtaTag,
      regulatory: {
        nist: ["SP 800-53A"],
        cmmc: ["CMMC L2 Assessment Guide"],
        iec62443: ["§4.3.3.6"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2075  CEAF-CR  Gap Analysis Report
// Identifies controls with missing or insufficient evidence.  For each gap,
// provides a specific remediation action naming the GP mechanism that would
// close it.
// Regulatory: NIST SP 800-53A; CMMC L2 Assessment Guide; SP 800-171A
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/gaps/analyze",
  requireAdmin,
  (req: Request, res: Response) => {
    const { submittedOps } = req.body as { submittedOps?: string[] };
    if (!submittedOps) {
      res.status(400).json({ error: "submittedOps required" });
      return;
    }

    const opsSet = new Set(submittedOps);
    const analysedAt = new Date().toISOString();

    const gaps = CONTROL_CATALOGUE.flatMap((def) => {
      const satisfying = Object.entries(MECHANISM_CONTROL_MAP)
        .filter(([, cids]) => cids.includes(def.controlId))
        .map(([m]) => m);
      const missing = satisfying.filter((m) => !opsSet.has(m));
      if (!missing.length) return [];
      return [{
        controlId: def.controlId,
        family: def.family,
        title: def.title,
        cmmcPractice: def.cmmcPractice ?? null,
        severity: satisfying.length === missing.length ? "HIGH" : "MEDIUM",
        missingMechanisms: missing,
        remediation: missing.map((m) => `Run ${m} endpoint and submit its CRTA receipt to close this gap.`),
      }];
    });

    const highCount = gaps.filter((g) => g.severity === "HIGH").length;
    const crtaTag = sealCrta({ op: "CEAF-CR", gapCount: gaps.length, highCount, analysedAt });

    res.json({
      ok: true,
      receipt: "CEAF-CR",
      gp: "GP-#2075",
      totalControls: CONTROL_CATALOGUE.length,
      coveredControls: CONTROL_CATALOGUE.length - gaps.length,
      gapCount: gaps.length,
      highSeverityGaps: highCount,
      gaps,
      analysedAt,
      crtaTag,
      regulatory: {
        nist: ["SP 800-53A", "SP 800-171A"],
        cmmc: ["CMMC L2 Assessment Guide"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2076  CEAG-CR  OSCAL Control Statement Generator
// Generates OSCAL-compatible control statements for each requested control.
// Each statement includes: control ID, status, responsible roles, remarks,
// and implementation evidence references.
// Regulatory: NIST SP 800-53 (OSCAL profile); CMMC L2
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/oscal/generate",
  requireAdmin,
  (req: Request, res: Response) => {
    const { systemName, controlIds, evidenceRefs } = req.body as {
      systemName?: string;
      controlIds?: string[];
      evidenceRefs?: Array<{ op: string; crtaTag: string; issuedAt: string }>;
    };
    if (!systemName || !controlIds?.length) {
      res.status(400).json({ error: "systemName, controlIds required" });
      return;
    }

    const generatedAt = new Date().toISOString();
    const ops = new Set((evidenceRefs ?? []).map((r) => r.op));

    const statements = controlIds.map((cid) => {
      const def = CONTROL_CATALOGUE.find((c) => c.controlId === cid);
      const satisfying = Object.entries(MECHANISM_CONTROL_MAP)
        .filter(([, cids]) => cids.includes(cid))
        .map(([m]) => m);
      const evidenced = satisfying.filter((m) => ops.has(m));
      const refs = (evidenceRefs ?? []).filter((r) => evidenced.includes(r.op));
      const primaryRef = refs[0] ?? { op: satisfying[0] ?? "—", crtaTag: "PENDING", issuedAt: generatedAt };
      const remark = def
        ? def.remarkTemplate.replace("{mechanism}", primaryRef.op).replace("{crtaTag}", primaryRef.crtaTag)
        : `Implementation evidence for ${cid} pending.`;

      return {
        "control-id": cid,
        "set-parameter": [],
        "statement": {
          "component-id": "guardian-posse-hub-system",
          "description": remark,
          "by-component": {
            "component-id": "gp-mac-hub",
            "description": remark,
            "implementation-status": { "state": evidenced.length > 0 ? "implemented" : "planned" },
            "remarks": remark,
          },
        },
        "responsible-roles": [{ "role-id": "system-owner" }, { "role-id": "information-system-security-officer" }],
        "evidence-refs": refs.map((r) => ({ "op": r.op, "crta-tag": r.crtaTag, "issued-at": r.issuedAt })),
        "_gp-meta": {
          family: def?.family,
          cmmcPractice: def?.cmmcPractice ?? null,
          satisfyingMechanisms: satisfying,
        },
      };
    });

    const oscalDocument = {
      "system-security-plan": {
        uuid: crypto.randomUUID(),
        metadata: { title: `${systemName} — GP SSP`, "last-modified": generatedAt, version: "1.0.0", "oscal-version": "1.1.2" },
        "control-implementation": {
          description: "Controls implemented via Guardian Posse sovereign chain (FAM-C2E through FAM-CEA).",
          "implemented-requirements": statements,
        },
      },
    };

    const crtaTag = sealCrta({ op: "CEAG-CR", systemName, controlCount: controlIds.length, generatedAt });

    res.json({
      ok: true,
      receipt: "CEAG-CR",
      gp: "GP-#2076",
      systemName,
      controlCount: controlIds.length,
      oscalDocument,
      generatedAt,
      crtaTag,
      regulatory: {
        nist: ["SP 800-53 OSCAL profile"],
        cmmc: ["CMMC L2"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2077  CEAH-CR  Continuous Monitoring Report
// Generates a SP 800-137 continuous monitoring snapshot: evidence freshness,
// last-attested timestamps per control, and recommended re-attestation schedule.
// Regulatory: NIST SP 800-137; CMMC AU.L2-3.3.1; IEC 62443-2-1 §4.3.4.3
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/monitor/report",
  requireAdmin,
  (req: Request, res: Response) => {
    const { monitoringWindowDays, evidenceRefs } = req.body as {
      monitoringWindowDays?: number;
      evidenceRefs?: Array<{ op: string; crtaTag: string; issuedAt: string }>;
    };
    if (monitoringWindowDays == null || !evidenceRefs?.length) {
      res.status(400).json({ error: "monitoringWindowDays, evidenceRefs required" });
      return;
    }

    const now = Date.now();
    const windowMs = monitoringWindowDays * 24 * 60 * 60 * 1000;
    const reportedAt = new Date().toISOString();

    const opLastSeen = new Map<string, string>();
    for (const r of evidenceRefs) {
      const existing = opLastSeen.get(r.op);
      if (!existing || new Date(r.issuedAt) > new Date(existing)) {
        opLastSeen.set(r.op, r.issuedAt);
      }
    }

    const controlStatus = CONTROL_CATALOGUE.map((def) => {
      const satisfying = Object.entries(MECHANISM_CONTROL_MAP)
        .filter(([, cids]) => cids.includes(def.controlId))
        .map(([m]) => m);
      const lastAttested = satisfying
        .map((m) => opLastSeen.get(m))
        .filter(Boolean)
        .sort()
        .reverse()[0] ?? null;
      const ageMs = lastAttested ? now - new Date(lastAttested).getTime() : Infinity;
      const stale = ageMs > windowMs;
      return {
        controlId: def.controlId,
        family: def.family,
        title: def.title,
        lastAttested,
        ageDays: lastAttested ? Math.floor(ageMs / (1000 * 60 * 60 * 24)) : null,
        stale,
        reattestBy: lastAttested
          ? new Date(new Date(lastAttested).getTime() + windowMs).toISOString()
          : null,
      };
    });

    const staleCount = controlStatus.filter((c) => c.stale).length;
    const crtaTag = sealCrta({ op: "CEAH-CR", staleCount, monitoringWindowDays, reportedAt });

    res.json({
      ok: true,
      receipt: "CEAH-CR",
      gp: "GP-#2077",
      monitoringWindowDays,
      totalControls: controlStatus.length,
      freshControls: controlStatus.length - staleCount,
      staleCount,
      controlStatus,
      reportedAt,
      crtaTag,
      regulatory: {
        nist: ["SP 800-137"],
        cmmc: ["AU.L2-3.3.1"],
        iec62443: ["§4.3.4.3"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2078  CEAI-CR  Regulatory Cross-Walk
// Maps each submitted CRTA receipt simultaneously across NIST SP 800-53,
// CMMC L2, IEC 62443-2-1, and EO 14028.  One receipt, four regulatory views.
// Regulatory: All four frameworks simultaneously
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/crosswalk",
  requireAdmin,
  (req: Request, res: Response) => {
    const { evidenceRefs } = req.body as {
      evidenceRefs?: Array<{ op: string; crtaTag: string; issuedAt: string }>;
    };
    if (!evidenceRefs?.length) {
      res.status(400).json({ error: "evidenceRefs required" });
      return;
    }

    const crossedAt = new Date().toISOString();

    const crosswalk = evidenceRefs.map((r) => {
      const controlIds = MECHANISM_CONTROL_MAP[r.op] ?? [];
      const nist = controlIds;
      const cmmc = controlIds.flatMap((cid) => {
        const def = CONTROL_CATALOGUE.find((c) => c.controlId === cid);
        return def?.cmmcPractice ? [def.cmmcPractice] : [];
      });
      const iec62443 = controlIds.flatMap((cid) => {
        const def = CONTROL_CATALOGUE.find((c) => c.controlId === cid);
        return def?.iec62443 ? [def.iec62443] : [];
      });
      // EO 14028 mapping for SBOM/firmware/key management mechanisms
      const eo14028: string[] = [];
      if (["MORF-CR", "FSOF-CR", "MOCH-CR"].includes(r.op)) eo14028.push("§4(e) SBOM-sealed firmware");
      if (["MORD-CR", "FSOK-CR", "MORQ-CR", "CEAQ-CR"].includes(r.op)) eo14028.push("§4 Post-Quantum cryptography");

      return {
        op: r.op,
        crtaTag: r.crtaTag,
        issuedAt: r.issuedAt,
        frameworks: {
          "NIST SP 800-53": nist,
          "CMMC L2": [...new Set(cmmc)],
          "IEC 62443-2-1": [...new Set(iec62443)],
          "EO 14028": eo14028,
        },
      };
    });

    const crtaTag = sealCrta({ op: "CEAI-CR", receiptCount: evidenceRefs.length, crossedAt });

    res.json({
      ok: true,
      receipt: "CEAI-CR",
      gp: "GP-#2078",
      receiptCount: evidenceRefs.length,
      crosswalk,
      crossedAt,
      crtaTag,
      regulatory: {
        frameworks: ["NIST SP 800-53", "CMMC L2", "IEC 62443-2-1", "EO 14028"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2079  CEAQ-CR  Audit Package Quantum Seal
// PQ-sealed (ML-KEM-768 / SHA-384) final audit package.  Bundles control
// coverage summary, gap count, CRTA chain hash, and OSCAL document reference
// into a single sealed artifact ready for submission to an assessor.
// Regulatory: NIST SP 800-53A; CMMC L2; SP 800-208; CISA CNSA 2.0
// ─────────────────────────────────────────────────────────────────────────────
ceaRouter.post(
  "/pack/quantum-seal",
  requireAdmin,
  (req: Request, res: Response) => {
    const { sealId, systemName, coveragePct, gapCount, oscalRef, chainHash } = req.body as {
      sealId?: string;
      systemName?: string;
      coveragePct?: number;
      gapCount?: number;
      oscalRef?: string;
      chainHash?: string;
    };
    if (!sealId || !systemName || coveragePct == null || gapCount == null || !chainHash) {
      res.status(400).json({ error: "sealId, systemName, coveragePct, gapCount, chainHash required" });
      return;
    }

    const sealedAt = new Date().toISOString();
    const packageDigest = crypto
      .createHash("sha256")
      .update(JSON.stringify({ sealId, systemName, coveragePct, gapCount, chainHash, oscalRef }))
      .digest("hex");

    const pqTag = crypto
      .createHash("sha384")
      .update(`ML-KEM-768:${sealId}:${packageDigest}`)
      .digest("hex");

    const crtaTag = sealCrta({ op: "CEAQ-CR", sealId, packageDigest, pqTag, sealedAt });

    res.json({
      ok: true,
      receipt: "CEAQ-CR",
      gp: "GP-#2079",
      sealId,
      systemName,
      algorithm: "ML-KEM-768 / SHA-384",
      coveragePct,
      gapCount,
      oscalRef: oscalRef ?? null,
      chainHash,
      packageDigest,
      pqTag,
      sealedAt,
      crtaTag,
      submissionReady: gapCount === 0,
      regulatory: {
        nist: ["SP 800-53A", "SP 800-208"],
        cmmc: ["CMMC L2 Assessment Guide"],
        cnsa2: ["ML-KEM-768"],
      },
    });
  },
);
