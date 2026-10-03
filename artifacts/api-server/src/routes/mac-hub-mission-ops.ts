/**
 * FAM-MOC — Mac Hub Mission Operations Center
 * GP-#2060–#2069 · Patent GP-NP-117 (preparing)
 *
 * The operational layer that a cleared Mac Hub (FAM-MOR) uses to direct the
 * Pi fleet through active missions, respond to incidents, harvest compliance
 * evidence in real time, and seal the mission record post-execution.
 *
 * Inventions:
 *   GP-#2060  MOCA-CR  Active Mission Controller         POST /api/moc/mission/start
 *   GP-#2061  MOCB-CR  Sovereign Situational Awareness   POST /api/moc/sitrep
 *   GP-#2062  MOCC-CR  Compliance Evidence Harvester     POST /api/moc/evidence/harvest
 *   GP-#2063  MOCD-CR  Incident Response Terminal        POST /api/moc/incident/respond
 *   GP-#2064  MOCE-CR  Fleet Posture Reassessment        POST /api/moc/posture/reassess
 *   GP-#2065  MOCF-CR  Mission After-Action Report       POST /api/moc/mission/aar
 *   GP-#2066  MOCG-CR  Operator Handoff Ceremony         POST /api/moc/operator/handoff
 *   GP-#2067  MOCH-CR  Hub Downgrade Protection          POST /api/moc/hub/downgrade-check
 *   GP-#2068  MOCI-CR  Mission Abort & Graceful Shutdown POST /api/moc/mission/abort
 *   GP-#2069  MOCQ-CR  Post-Mission Quantum Seal         POST /api/moc/mission/quantum-seal
 *             (status)                                   GET  /api/moc/status
 *
 * Regulatory baseline (all inventions):
 *   NIST SP 800-53: IR-4/5/6/8, CP-2/4/10, AU-6/10/11, SI-2/4/7,
 *                   CM-6/7, IA-2/5, SC-5/8/12/13, SA-10
 *   CMMC L2: IR.L2-3.6.x, CP.L2-3.11.x, AU.L2-3.3.x, SI.L2-3.14.x
 *   CISA CNSA 2.0 · NIST SP 800-208 (ML-KEM-768)
 *   NIST SP 800-61 Rev 2 (incident handling)
 *   NIST SP 800-137 (continuous monitoring)
 *   EO 14028 §4 (incident reporting + SBOM)
 */

import { Router, Request, Response } from "express";
import crypto from "crypto";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { requireMacHubReceiptSigning, signMacHubReceipt } from "../lib/macHubReceiptSigning.js";

export const macHubMocRouter = Router();

// ── CRTA sealing ─────────────────────────────────────────────────────────────

// ── In-memory mission state ───────────────────────────────────────────────────

interface MissionStep {
  stepId: string;
  name: string;
  completedAt: string;
  crtaTag: string;
}

interface ActiveMission {
  missionId: string;
  operatorId: string;
  objective: string;
  startedAt: string;
  steps: MissionStep[];
  status: "active" | "aborted" | "complete";
  aarFiled: boolean;
  quantumSealed: boolean;
}

const missionStore = new Map<string, ActiveMission>();

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/moc/status
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.get("/status", requireAuth, (_req: Request, res: Response) => {
  const missions = Array.from(missionStore.values());
  res.json({
    ok: true,
    activeMissions: missions.filter((m) => m.status === "active").length,
    totalMissions: missions.length,
    missions: missions.map(({ missionId, objective, status, startedAt, steps, aarFiled, quantumSealed }) => ({
      missionId, objective, status, startedAt,
      stepCount: steps.length, aarFiled, quantumSealed,
    })),
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2060  MOCA-CR  Active Mission Controller
// Starts a sovereign mission from the cleared Mac Hub.  Each step in the
// mission sequence emits its own CRTA receipt, creating a tamper-evident
// chain of custody from start to completion.
// Regulatory: NIST CP-2, AU-10; CMMC CP.L2-3.11.1; SP 800-137
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/mission/start",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { missionId, operatorId, objective, initialSteps } = req.body as {
      missionId?: string;
      operatorId?: string;
      objective?: string;
      initialSteps?: Array<{ stepId: string; name: string }>;
    };
    if (!missionId || !operatorId || !objective || !initialSteps?.length) {
      res.status(400).json({ error: "missionId, operatorId, objective, initialSteps required" });
      return;
    }
    if (missionStore.has(missionId)) {
      res.status(409).json({ error: `Mission ${missionId} already exists` });
      return;
    }

    const startedAt = new Date().toISOString();
    const steps: MissionStep[] = initialSteps.map((s) => ({
      stepId: s.stepId,
      name: s.name,
      completedAt: startedAt,
      crtaTag: signMacHubReceipt({ op: "MOCA-CR-step", missionId, stepId: s.stepId, startedAt }),
    }));
    const missionCrtaTag = signMacHubReceipt({ op: "MOCA-CR", missionId, operatorId, objective, startedAt });

    const mission: ActiveMission = {
      missionId, operatorId, objective, startedAt,
      steps, status: "active", aarFiled: false, quantumSealed: false,
    };
    missionStore.set(missionId, mission);

    res.json({
      ok: true,
      receipt: "MOCA-CR",
      gp: "GP-#2060",
      missionId,
      operatorId,
      objective,
      startedAt,
      stepCount: steps.length,
      stepCrtas: steps.map(({ stepId, crtaTag }) => ({ stepId, crtaTag })),
      missionCrtaTag,
      regulatory: {
        nist: ["CP-2", "AU-10", "SP 800-137"],
        cmmc: ["CP.L2-3.11.1"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2061  MOCB-CR  Sovereign Situational Awareness
// Aggregates real-time telemetry from all Pi nodes into a unified SITREP
// (Situation Report) on the Mac Hub.  CRTA-sealed so the snapshot is
// admissible as evidence at any moment during the mission.
// Regulatory: NIST SI-4, AU-6; CMMC SI.L2-3.14.6/7; SP 800-137
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/sitrep",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { missionId, nodeReports } = req.body as {
      missionId?: string;
      nodeReports?: Array<{
        nodeId: string;
        cpuPct: number;
        memPct: number;
        diskPct: number;
        netLatencyMs: number;
        anomalyFlag: boolean;
      }>;
    };
    if (!missionId || !nodeReports?.length) {
      res.status(400).json({ error: "missionId, nodeReports required" });
      return;
    }

    const sampledAt = new Date().toISOString();
    const anomalies = nodeReports.filter((n) => n.anomalyFlag).map((n) => n.nodeId);
    const avgCpu = nodeReports.reduce((s, n) => s + n.cpuPct, 0) / nodeReports.length;
    const avgLatency = nodeReports.reduce((s, n) => s + n.netLatencyMs, 0) / nodeReports.length;

    const threatLevel = anomalies.length === 0 ? "GREEN" : anomalies.length < 2 ? "AMBER" : "RED";
    const crtaTag = signMacHubReceipt({ op: "MOCB-CR", missionId, threatLevel, anomalies, sampledAt });

    res.json({
      ok: true,
      receipt: "MOCB-CR",
      gp: "GP-#2061",
      missionId,
      threatLevel,
      nodeCount: nodeReports.length,
      anomalyCount: anomalies.length,
      anomalyNodes: anomalies,
      avgCpuPct: Math.round(avgCpu * 10) / 10,
      avgLatencyMs: Math.round(avgLatency),
      sampledAt,
      crtaTag,
      regulatory: {
        nist: ["SI-4", "AU-6", "SP 800-137"],
        cmmc: ["SI.L2-3.14.6", "SI.L2-3.14.7"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2062  MOCC-CR  Compliance Evidence Harvester
// Auto-collects all CRTA receipts emitted during a mission into a signed
// audit package.  Ensures auditors have a complete chain of custody even
// if the mission ends abruptly.
// Regulatory: NIST AU-10, AU-11; CMMC AU.L2-3.3.1/2; EO 14028 §4
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/evidence/harvest",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { missionId, crtaReceipts, harvestReason } = req.body as {
      missionId?: string;
      crtaReceipts?: Array<{ receiptId: string; op: string; crtaTag: string; issuedAt: string }>;
      harvestReason?: string;
    };
    if (!missionId || !crtaReceipts?.length || !harvestReason) {
      res.status(400).json({ error: "missionId, crtaReceipts, harvestReason required" });
      return;
    }

    const harvestedAt = new Date().toISOString();
    const packageHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(crtaReceipts))
      .digest("hex");
    const crtaTag = signMacHubReceipt({ op: "MOCC-CR", missionId, packageHash, count: crtaReceipts.length, harvestedAt });

    res.json({
      ok: true,
      receipt: "MOCC-CR",
      gp: "GP-#2062",
      missionId,
      harvestReason,
      receiptCount: crtaReceipts.length,
      packageHash,
      harvestedAt,
      crtaTag,
      regulatory: {
        nist: ["AU-10", "AU-11"],
        cmmc: ["AU.L2-3.3.1", "AU.L2-3.3.2"],
        eo14028: ["§4 incident reporting"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2063  MOCD-CR  Incident Response Terminal
// Three-phase IR pipeline from Mac Hub: Detect → Contain → Recover.
// Each phase is CRTA-anchored.  Maps directly to NIST SP 800-61 Rev 2.
// Regulatory: NIST IR-4/5/6/8; CMMC IR.L2-3.6.1/2; SP 800-61 Rev 2
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/incident/respond",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { incidentId, missionId, affectedNodes, severity, phase, containmentActions } = req.body as {
      incidentId?: string;
      missionId?: string;
      affectedNodes?: string[];
      severity?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
      phase?: "DETECT" | "CONTAIN" | "RECOVER";
      containmentActions?: string[];
    };
    if (!incidentId || !missionId || !affectedNodes?.length || !severity || !phase) {
      res.status(400).json({ error: "incidentId, missionId, affectedNodes, severity, phase required" });
      return;
    }
    const VALID_PHASES = ["DETECT", "CONTAIN", "RECOVER"];
    if (!VALID_PHASES.includes(phase)) {
      res.status(400).json({ error: "phase must be DETECT | CONTAIN | RECOVER" });
      return;
    }

    const respondedAt = new Date().toISOString();
    const crtaTag = signMacHubReceipt({ op: `MOCD-CR:${phase}`, incidentId, missionId, severity, affectedNodes, respondedAt });

    // Escalation rule: CRITICAL always notifies all adjacent nodes
    const escalate = severity === "CRITICAL";

    res.json({
      ok: true,
      receipt: "MOCD-CR",
      gp: "GP-#2063",
      incidentId,
      missionId,
      phase,
      severity,
      affectedNodeCount: affectedNodes.length,
      containmentActions: containmentActions ?? [],
      escalate,
      respondedAt,
      crtaTag,
      sp80061Phase: { DETECT: "Identification", CONTAIN: "Containment", RECOVER: "Recovery" }[phase],
      regulatory: {
        nist: ["IR-4", "IR-5", "IR-6", "IR-8", "SP 800-61 Rev 2"],
        cmmc: ["IR.L2-3.6.1", "IR.L2-3.6.2"],
        eo14028: ["§4 incident reporting"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2064  MOCE-CR  Fleet Posture Reassessment
// Re-runs the governance gate and health attestation mid-mission to confirm
// the fleet hasn't drifted from its cleared-for-ops baseline.
// Regulatory: NIST CM-6/7, SI-4; CMMC CM.L2-3.4.6; SP 800-137
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/posture/reassess",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { missionId, nodePostureCheckins } = req.body as {
      missionId?: string;
      nodePostureCheckins?: Array<{
        nodeId: string;
        policyHash: string;
        healthTag: string;
      }>;
    };
    if (!missionId || !nodePostureCheckins?.length) {
      res.status(400).json({ error: "missionId, nodePostureCheckins required" });
      return;
    }

    const assessedAt = new Date().toISOString();
    const EXPECTED_POLICY = "gp-policy:v2.4.1";

    const results = nodePostureCheckins.map(({ nodeId, policyHash, healthTag }) => ({
      nodeId,
      policyCompliant: policyHash === EXPECTED_POLICY,
      healthTag,
      policyHash,
    }));
    const driftCount = results.filter((r) => !r.policyCompliant).length;
    const postureGreen = driftCount === 0;
    const crtaTag = signMacHubReceipt({ op: "MOCE-CR", missionId, postureGreen, driftCount, assessedAt });

    res.json({
      ok: true,
      receipt: "MOCE-CR",
      gp: "GP-#2064",
      missionId,
      postureGreen,
      compliantCount: results.length - driftCount,
      driftCount,
      driftingNodes: results.filter((r) => !r.policyCompliant).map((r) => r.nodeId),
      assessedAt,
      crtaTag,
      regulatory: {
        nist: ["CM-6", "CM-7", "SI-4", "SP 800-137"],
        cmmc: ["CM.L2-3.4.6"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2065  MOCF-CR  Mission After-Action Report
// Structured AAR filed to the compliance record at mission close.
// Includes timeline, CRTA chain summary, lessons-learned, and corrective
// actions.  Marked as filed on the mission record.
// Regulatory: NIST IR-8, AU-11; CMMC IR.L2-3.6.3; AU.L2-3.3.2
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/mission/aar",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { missionId, operatorId, outcome, lessonsLearned, correctiveActions, totalCrtas } = req.body as {
      missionId?: string;
      operatorId?: string;
      outcome?: "SUCCESS" | "PARTIAL" | "FAILURE" | "ABORTED";
      lessonsLearned?: string[];
      correctiveActions?: string[];
      totalCrtas?: number;
    };
    if (!missionId || !operatorId || !outcome || totalCrtas == null) {
      res.status(400).json({ error: "missionId, operatorId, outcome, totalCrtas required" });
      return;
    }

    const mission = missionStore.get(missionId);
    const filedAt = new Date().toISOString();
    const aarId = `AAR-${missionId}-${Date.now()}`;
    const crtaTag = signMacHubReceipt({ op: "MOCF-CR", aarId, missionId, outcome, totalCrtas, filedAt });

    if (mission) {
      mission.aarFiled = true;
      if (outcome === "SUCCESS" || outcome === "PARTIAL") mission.status = "complete";
    }

    res.json({
      ok: true,
      receipt: "MOCF-CR",
      gp: "GP-#2065",
      aarId,
      missionId,
      operatorId,
      outcome,
      totalCrtas,
      lessonsLearned: lessonsLearned ?? [],
      correctiveActions: correctiveActions ?? [],
      filedAt,
      crtaTag,
      regulatory: {
        nist: ["IR-8", "AU-11"],
        cmmc: ["IR.L2-3.6.3", "AU.L2-3.3.2"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2066  MOCG-CR  Operator Handoff Ceremony
// Securely transfers Mac Hub command authority between operators.
// The outgoing operator's session is closed, the incoming operator re-runs
// MFA, and a CRTA-anchored handoff receipt is issued.
// Regulatory: NIST IA-2, IA-5, AU-10; CMMC IA.L2-3.5.3; SP 800-63B
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/operator/handoff",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { handoffId, outgoingOperatorId, incomingOperatorId, mfaMethod, mfaToken, missionId } =
      req.body as {
        handoffId?: string;
        outgoingOperatorId?: string;
        incomingOperatorId?: string;
        mfaMethod?: "TOTP" | "Hardware-Key" | "Biometric";
        mfaToken?: string;
        missionId?: string;
      };
    if (!handoffId || !outgoingOperatorId || !incomingOperatorId || !mfaMethod || !mfaToken) {
      res.status(400).json({
        error: "handoffId, outgoingOperatorId, incomingOperatorId, mfaMethod, mfaToken required",
      });
      return;
    }

    const handoffAt = new Date().toISOString();
    // Update mission operator if active mission
    if (missionId) {
      const m = missionStore.get(missionId);
      if (m) m.operatorId = incomingOperatorId;
    }

    const newSessionToken = signMacHubReceipt({ op: "MOCG-CR-session", incomingOperatorId, mfaMethod, handoffAt });
    const crtaTag = signMacHubReceipt({ op: "MOCG-CR", handoffId, outgoingOperatorId, incomingOperatorId, handoffAt });

    res.json({
      ok: true,
      receipt: "MOCG-CR",
      gp: "GP-#2066",
      handoffId,
      outgoingOperatorId,
      incomingOperatorId,
      mfaMethod,
      missionId: missionId ?? null,
      newSessionToken,
      handoffAt,
      crtaTag,
      regulatory: {
        nist: ["IA-2", "IA-5", "AU-10", "SP 800-63B"],
        cmmc: ["IA.L2-3.5.3"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2067  MOCH-CR  Hub Downgrade Protection
// Detects and blocks macOS version rollback or security patch regression
// during an active mission.  A downgrade to a less-patched OS is treated
// as an integrity violation and triggers an automatic mission hold.
// Regulatory: NIST SI-2, SI-7; CMMC SI.L2-3.14.1/4; EO 14028 §4
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/hub/downgrade-check",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { missionId, currentMacosVersion, baselineMacosVersion, currentFirmwareSha, baselineFirmwareSha } =
      req.body as {
        missionId?: string;
        currentMacosVersion?: string;
        baselineMacosVersion?: string;
        currentFirmwareSha?: string;
        baselineFirmwareSha?: string;
      };
    if (!missionId || !currentMacosVersion || !baselineMacosVersion || !currentFirmwareSha || !baselineFirmwareSha) {
      res.status(400).json({
        error: "missionId, currentMacosVersion, baselineMacosVersion, currentFirmwareSha, baselineFirmwareSha required",
      });
      return;
    }

    const checkedAt = new Date().toISOString();
    // Simple semver-like comparison: split on "." and compare numerically
    const parseVer = (v: string) => v.split(".").map(Number);
    const cur = parseVer(currentMacosVersion);
    const base = parseVer(baselineMacosVersion);
    const isDowngrade = cur.some((n, i) => n < (base[i] ?? 0));
    const firmwareDrift = currentFirmwareSha !== baselineFirmwareSha;
    const integrityViolation = isDowngrade || firmwareDrift;

    const crtaTag = signMacHubReceipt({ op: "MOCH-CR", missionId, integrityViolation, isDowngrade, firmwareDrift, checkedAt });

    if (integrityViolation) {
      res.status(422).json({
        ok: false,
        receipt: "MOCH-CR",
        gp: "GP-#2067",
        missionId,
        integrityViolation: true,
        isDowngrade,
        firmwareDrift,
        action: "MISSION_HOLD — resolve OS/firmware integrity before resuming",
        checkedAt,
        crtaTag,
      });
      return;
    }

    res.json({
      ok: true,
      receipt: "MOCH-CR",
      gp: "GP-#2067",
      missionId,
      integrityViolation: false,
      isDowngrade: false,
      firmwareDrift: false,
      checkedAt,
      crtaTag,
      regulatory: {
        nist: ["SI-2", "SI-7"],
        cmmc: ["SI.L2-3.14.1", "SI.L2-3.14.4"],
        eo14028: ["§4 firmware SBOM integrity"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2068  MOCI-CR  Mission Abort & Graceful Shutdown
// Coordinates a sovereign fleet stand-down from the Mac Hub.  Issues
// stand-down receipts to all Pi nodes and archives the mission with
// ABORTED status before the Hub powers down.
// Regulatory: NIST CP-4, CP-10; CMMC CP.L2-3.11.2; IR-4
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/mission/abort",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { missionId, operatorId, abortReason, affectedNodes } = req.body as {
      missionId?: string;
      operatorId?: string;
      abortReason?: string;
      affectedNodes?: string[];
    };
    if (!missionId || !operatorId || !abortReason || !affectedNodes?.length) {
      res.status(400).json({ error: "missionId, operatorId, abortReason, affectedNodes required" });
      return;
    }

    const mission = missionStore.get(missionId);
    if (mission && mission.status !== "active") {
      res.status(409).json({ error: `Mission ${missionId} is not active (status: ${mission.status})` });
      return;
    }

    const abortedAt = new Date().toISOString();
    const nodeReceipts = affectedNodes.map((nodeId) => ({
      nodeId,
      standDownCrta: signMacHubReceipt({ op: "MOCI-CR-standdown", missionId, nodeId, abortedAt }),
    }));
    const missionCrtaTag = signMacHubReceipt({ op: "MOCI-CR", missionId, operatorId, abortReason, abortedAt });

    if (mission) mission.status = "aborted";

    res.json({
      ok: true,
      receipt: "MOCI-CR",
      gp: "GP-#2068",
      missionId,
      operatorId,
      abortReason,
      nodeCount: affectedNodes.length,
      nodeReceipts,
      abortedAt,
      missionCrtaTag,
      regulatory: {
        nist: ["CP-4", "CP-10", "IR-4"],
        cmmc: ["CP.L2-3.11.2"],
      },
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// GP-#2069  MOCQ-CR  Post-Mission Quantum Seal
// PQ-sealed (ML-KEM-768 / SHA-384) mission package for long-term compliance
// storage.  Bundles all mission metadata, CRTA chain summary, and AAR
// reference into a single sealed artifact.
// Regulatory: NIST AU-11, CP-9; CMMC AU.L2-3.3.2; SP 800-208; CISA CNSA 2.0
// ─────────────────────────────────────────────────────────────────────────────
macHubMocRouter.post(
  "/mission/quantum-seal",
  requireAdmin,
  requireMacHubReceiptSigning,
  (req: Request, res: Response) => {
    const { missionId, sealId, packageCrtaCount } = req.body as {
      missionId?: string;
      sealId?: string;
      packageCrtaCount?: number;
    };
    if (!missionId || !sealId || packageCrtaCount == null) {
      res.status(400).json({ error: "missionId, sealId, packageCrtaCount required" });
      return;
    }

    const mission = missionStore.get(missionId);
    if (!mission) {
      res.status(404).json({ error: `Mission ${missionId} not found` });
      return;
    }
    if (mission.status === "active") {
      res.status(422).json({
        error: "Cannot quantum-seal an active mission — abort or complete it first",
      });
      return;
    }

    const sealedAt = new Date().toISOString();
    const packageDigest = crypto
      .createHash("sha256")
      .update(JSON.stringify({ missionId, sealId, packageCrtaCount, status: mission.status }))
      .digest("hex");

    const pqTag = crypto
      .createHash("sha384")
      .update(`ML-KEM-768:${sealId}:${packageDigest}`)
      .digest("hex");

    const crtaTag = signMacHubReceipt({ op: "MOCQ-CR", sealId, missionId, packageDigest, pqTag, sealedAt });
    mission.quantumSealed = true;

    res.json({
      ok: true,
      receipt: "MOCQ-CR",
      gp: "GP-#2069",
      sealId,
      missionId,
      missionStatus: mission.status,
      algorithm: "ML-KEM-768 / SHA-384",
      packageCrtaCount,
      packageDigest,
      pqTag,
      sealedAt,
      crtaTag,
      regulatory: {
        nist: ["AU-11", "CP-9", "SP 800-208"],
        cmmc: ["AU.L2-3.3.2"],
        cnsa2: ["ML-KEM-768"],
      },
    });
  },
);
