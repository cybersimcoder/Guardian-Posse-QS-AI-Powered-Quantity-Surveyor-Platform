/**
 * FAM-MOC — Mac Hub Mission Operations Center Panel
 * GP-#2060–#2069 · Patent GP-NP-117 (preparing)
 *
 * Command layer for a cleared Mac Hub: start missions, run live SITREP,
 * harvest compliance evidence, respond to incidents, reassess fleet posture,
 * file after-action reports, hand off operators, check for OS downgrades,
 * abort gracefully, and seal the mission record with a PQ anchor.
 *
 * UI tone: Mac terminal command center — dark, precise, operational.
 */

import { useState, useCallback } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { HubGovernanceTelemetry } from "@/components/HubGovernanceTelemetry";
import { NucleusOperatorTelemetry } from "@/components/NucleusOperatorTelemetry";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type OpStatus = "idle" | "running" | "pass" | "fail" | "warn";

interface OpResult {
  gp: string;
  receipt: string;
  crtaTag?: string;
  missionCrtaTag?: string;
  pqTag?: string;
  threatLevel?: string;
  postureGreen?: boolean;
  driftCount?: number;
  integrityViolation?: boolean;
  anomalyCount?: number;
  outcome?: string;
  aarId?: string;
  [key: string]: unknown;
}

interface MocOp {
  id: string;
  gp: string;
  receipt: string;
  phase: "READINESS" | "ACTIVE" | "POST-MISSION";
  name: string;
  subtitle: string;
  description: string;
  regulatory: string;
  method: "POST" | "GET";
  endpoint: string;
  buildBody: (missionId: string) => object | null;
  status: OpStatus;
  result?: OpResult;
}

const DEMO_MISSION_ID = `MISSION-${Date.now()}`;
const DEMO_OPERATOR = "OPERATOR-001";
const DEMO_NODES = ["pi-node-001", "pi-node-002", "pi-node-003"];

function makeMocOps(): MocOp[] {
  return [
    {
      id: "moca",
      gp: "GP-#2060",
      receipt: "MOCA-CR",
      phase: "ACTIVE",
      name: "Active Mission Controller",
      subtitle: "Start sovereign mission · CRTA per step",
      description:
        "Launches a sovereign mission from the cleared Mac Hub. Each mission step receives its own CRTA receipt, building a tamper-evident chain of custody from first command to completion.",
      regulatory: "NIST CP-2 · AU-10 · SP 800-137 · CMMC CP.L2-3.11.1",
      method: "POST",
      endpoint: "moc/mission/start",
      buildBody: (mid) => ({
        missionId: mid,
        operatorId: DEMO_OPERATOR,
        objective: "Sovereign network sweep and compliance verification",
        initialSteps: [
          { stepId: "S01", name: "Fleet health check" },
          { stepId: "S02", name: "Governance gate re-verification" },
          { stepId: "S03", name: "Egress policy enforcement" },
        ],
      }),
      status: "idle",
    },
    {
      id: "mocb",
      gp: "GP-#2061",
      receipt: "MOCB-CR",
      phase: "ACTIVE",
      name: "Sovereign Situational Awareness",
      subtitle: "Live fleet SITREP · threat level GREEN/AMBER/RED",
      description:
        "Aggregates real-time telemetry from all Pi nodes into a unified Situation Report on the Mac Hub. CRTA-sealed — the snapshot is admissible as compliance evidence at any moment.",
      regulatory: "NIST SI-4 · AU-6 · SP 800-137 · CMMC SI.L2-3.14.6/7",
      method: "POST",
      endpoint: "moc/sitrep",
      buildBody: (mid) => ({
        missionId: mid,
        nodeReports: [
          { nodeId: "pi-node-001", cpuPct: 22, memPct: 41, diskPct: 38, netLatencyMs: 5, anomalyFlag: false },
          { nodeId: "pi-node-002", cpuPct: 18, memPct: 37, diskPct: 42, netLatencyMs: 6, anomalyFlag: false },
          { nodeId: "pi-node-003", cpuPct: 31, memPct: 55, diskPct: 44, netLatencyMs: 8, anomalyFlag: false },
        ],
      }),
      status: "idle",
    },
    {
      id: "mocc",
      gp: "GP-#2062",
      receipt: "MOCC-CR",
      phase: "ACTIVE",
      name: "Compliance Evidence Harvester",
      subtitle: "Auto-collect CRTA chain → signed audit pack",
      description:
        "Harvests all CRTA receipts emitted during the mission into a signed audit package. Ensures auditors have a complete chain of custody even if the mission ends abruptly.",
      regulatory: "NIST AU-10 · AU-11 · CMMC AU.L2-3.3.1/2 · EO 14028 §4",
      method: "POST",
      endpoint: "moc/evidence/harvest",
      buildBody: (mid) => ({
        missionId: mid,
        harvestReason: "Mid-mission compliance snapshot",
        crtaReceipts: [
          { receiptId: "R01", op: "MOCA-CR", crtaTag: "aabbcc001", issuedAt: new Date().toISOString() },
          { receiptId: "R02", op: "MOCB-CR", crtaTag: "ddeeff002", issuedAt: new Date().toISOString() },
        ],
      }),
      status: "idle",
    },
    {
      id: "mocd",
      gp: "GP-#2063",
      receipt: "MOCD-CR",
      phase: "ACTIVE",
      name: "Incident Response Terminal",
      subtitle: "Detect → Contain → Recover · SP 800-61 Rev 2",
      description:
        "Three-phase IR pipeline directly from the Mac Hub. Each phase — Detection, Containment, Recovery — is individually CRTA-anchored. Maps directly to NIST SP 800-61 Rev 2.",
      regulatory: "NIST IR-4/5/6/8 · SP 800-61 Rev 2 · CMMC IR.L2-3.6.1/2 · EO 14028 §4",
      method: "POST",
      endpoint: "moc/incident/respond",
      buildBody: (mid) => ({
        incidentId: `INC-${Date.now()}`,
        missionId: mid,
        affectedNodes: ["pi-node-002"],
        severity: "MEDIUM",
        phase: "CONTAIN",
        containmentActions: ["isolate-node", "revoke-session-token"],
      }),
      status: "idle",
    },
    {
      id: "moce",
      gp: "GP-#2064",
      receipt: "MOCE-CR",
      phase: "ACTIVE",
      name: "Fleet Posture Reassessment",
      subtitle: "Mid-mission governance gate re-run",
      description:
        "Re-runs the governance gate and health attestation mid-mission. Confirms the fleet hasn't drifted from its cleared-for-ops baseline. Flags any deviant nodes for immediate remediation.",
      regulatory: "NIST CM-6/7 · SI-4 · SP 800-137 · CMMC CM.L2-3.4.6",
      method: "POST",
      endpoint: "moc/posture/reassess",
      buildBody: (mid) => ({
        missionId: mid,
        nodePostureCheckins: DEMO_NODES.map((nodeId) => ({
          nodeId,
          policyHash: "gp-policy:v2.4.1",
          healthTag: `sha256:${nodeId}-health`,
        })),
      }),
      status: "idle",
    },
    {
      id: "mocf",
      gp: "GP-#2065",
      receipt: "MOCF-CR",
      phase: "POST-MISSION",
      name: "Mission After-Action Report",
      subtitle: "Structured AAR → compliance record",
      description:
        "Files a structured After-Action Report to the compliance record at mission close. Includes outcome, lessons-learned, corrective actions, and total CRTA chain count.",
      regulatory: "NIST IR-8 · AU-11 · CMMC IR.L2-3.6.3 · AU.L2-3.3.2",
      method: "POST",
      endpoint: "moc/mission/aar",
      buildBody: (mid) => ({
        missionId: mid,
        operatorId: DEMO_OPERATOR,
        outcome: "SUCCESS",
        lessonsLearned: ["Pi-node-003 showed elevated CPU — review workload allocation"],
        correctiveActions: ["Increase Pi-node-003 swap limit before next mission"],
        totalCrtas: 12,
      }),
      status: "idle",
    },
    {
      id: "mocg",
      gp: "GP-#2066",
      receipt: "MOCG-CR",
      phase: "ACTIVE",
      name: "Operator Handoff Ceremony",
      subtitle: "Secure control transfer · MFA re-auth",
      description:
        "Securely transfers Mac Hub command authority between operators. Outgoing session is closed, incoming operator re-authenticates with MFA, and a CRTA-anchored handoff receipt is issued.",
      regulatory: "NIST IA-2 · IA-5 · AU-10 · SP 800-63B · CMMC IA.L2-3.5.3",
      method: "POST",
      endpoint: "moc/operator/handoff",
      buildBody: (mid) => ({
        handoffId: `HO-${Date.now()}`,
        outgoingOperatorId: DEMO_OPERATOR,
        incomingOperatorId: "OPERATOR-002",
        mfaMethod: "Biometric",
        mfaToken: "654321",
        missionId: mid,
      }),
      status: "idle",
    },
    {
      id: "moch",
      gp: "GP-#2067",
      receipt: "MOCH-CR",
      phase: "ACTIVE",
      name: "Hub Downgrade Protection",
      subtitle: "Detect OS/firmware rollback during ops",
      description:
        "Detects macOS version rollback or firmware regression during an active mission. A downgrade triggers MISSION_HOLD — the fleet cannot receive commands until integrity is restored.",
      regulatory: "NIST SI-2 · SI-7 · CMMC SI.L2-3.14.1/4 · EO 14028 §4",
      method: "POST",
      endpoint: "moc/hub/downgrade-check",
      buildBody: (mid) => ({
        missionId: mid,
        currentMacosVersion: "15.5.1",
        baselineMacosVersion: "15.5.1",
        currentFirmwareSha: "sha256:abc123def456",
        baselineFirmwareSha: "sha256:abc123def456",
      }),
      status: "idle",
    },
    {
      id: "moci",
      gp: "GP-#2068",
      receipt: "MOCI-CR",
      phase: "POST-MISSION",
      name: "Mission Abort & Graceful Shutdown",
      subtitle: "Sovereign fleet stand-down · per-node receipts",
      description:
        "Coordinates a sovereign fleet stand-down from the Mac Hub. Issues CRTA-anchored stand-down receipts to all Pi nodes before archiving the mission with ABORTED status.",
      regulatory: "NIST CP-4 · CP-10 · IR-4 · CMMC CP.L2-3.11.2",
      method: "POST",
      endpoint: "moc/mission/abort",
      buildBody: () => ({
        missionId: `ABORT-DEMO-${Date.now()}`,
        operatorId: DEMO_OPERATOR,
        abortReason: "Scheduled maintenance window — planned graceful shutdown",
        affectedNodes: DEMO_NODES,
      }),
      status: "idle",
    },
    {
      id: "mocq",
      gp: "GP-#2069",
      receipt: "MOCQ-CR",
      phase: "POST-MISSION",
      name: "Post-Mission Quantum Seal",
      subtitle: "ML-KEM-768 / SHA-384 · long-term compliance archive",
      description:
        "PQ-sealed mission package for long-term compliance storage. Bundles all mission metadata, CRTA chain summary, and AAR reference into one sealed artifact. Only issuable on a completed or aborted mission.",
      regulatory: "NIST AU-11 · CP-9 · SP 800-208 · CMMC AU.L2-3.3.2 · CISA CNSA 2.0",
      method: "POST",
      endpoint: "moc/mission/quantum-seal",
      buildBody: (mid) => ({
        missionId: mid,
        sealId: `POST-SEAL-${Date.now()}`,
        packageCrtaCount: 12,
      }),
      status: "idle",
    },
  ];
}

// ── Phase label ───────────────────────────────────────────────────────────────

const PHASE_STYLES: Record<string, string> = {
  READINESS: "text-sky-500 border-sky-800",
  ACTIVE: "text-emerald-500 border-emerald-800",
  "POST-MISSION": "text-violet-400 border-violet-800",
};

function PhaseChip({ phase }: { phase: string }) {
  return (
    <span className={`text-xs font-mono border rounded px-1.5 py-0.5 ${PHASE_STYLES[phase] ?? "text-slate-400 border-slate-700"}`}>
      {phase}
    </span>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────

function StatusDot({ status }: { status: OpStatus }) {
  const map: Record<OpStatus, string> = {
    idle: "bg-slate-700",
    running: "bg-amber-400 animate-pulse",
    pass: "bg-emerald-400",
    fail: "bg-red-500",
    warn: "bg-amber-500",
  };
  return <div className={`h-2 w-2 rounded-full shrink-0 ${map[status]}`} />;
}

function StatusLabel({ status }: { status: OpStatus }) {
  const labels: Record<OpStatus, string> = { idle: "IDLE", running: "RUN", pass: "PASS", fail: "FAIL", warn: "HOLD" };
  const colors: Record<OpStatus, string> = {
    idle: "text-slate-600", running: "text-amber-400 animate-pulse",
    pass: "text-emerald-400", fail: "text-red-400", warn: "text-amber-400",
  };
  return <span className={`text-xs font-mono ${colors[status]}`}>{labels[status]}</span>;
}

// ── Result pane ───────────────────────────────────────────────────────────────

function ResultPane({ op }: { op: MocOp }) {
  if (!op.result) return null;
  const r = op.result;

  if (op.status === "fail") {
    return (
      <div className="mt-2 px-3 py-2 rounded bg-red-950/40 border border-red-800/40 text-xs font-mono text-red-400">
        {JSON.stringify(r).slice(0, 200)}
      </div>
    );
  }

  return (
    <div className="mt-2 rounded bg-[#0a0a14] border border-[#1e1e32] px-3 py-2 text-xs font-mono space-y-0.5">
      {r.crtaTag && (
        <div><span className="text-slate-400">CRTA  </span><span className="text-emerald-300">{String(r.crtaTag)}</span></div>
      )}
      {r.missionCrtaTag && (
        <div><span className="text-slate-400">MCRTA </span><span className="text-emerald-300">{String(r.missionCrtaTag)}</span></div>
      )}
      {r.pqTag && (
        <div><span className="text-slate-400">PQ    </span><span className="text-violet-300">{String(r.pqTag).slice(0, 40)}…</span></div>
      )}
      {r.threatLevel && (
        <div>
          <span className="text-slate-400">SITREP </span>
          <span className={r.threatLevel === "GREEN" ? "text-emerald-400" : r.threatLevel === "AMBER" ? "text-amber-400" : "text-red-400"}>
            ● {String(r.threatLevel)} — {String(r.anomalyCount ?? 0)} anomaly node(s)
          </span>
        </div>
      )}
      {r.postureGreen != null && (
        <div className={r.postureGreen ? "text-emerald-400" : "text-red-400"}>
          Posture: {r.postureGreen ? "GREEN — all nodes compliant" : `DRIFT — ${String(r.driftCount)} node(s) off baseline`}
        </div>
      )}
      {r.integrityViolation != null && (
        <div className={r.integrityViolation ? "text-amber-400 font-bold" : "text-emerald-400"}>
          {r.integrityViolation ? "⚠ MISSION HOLD — OS/firmware integrity violation" : "✓ No downgrade detected"}
        </div>
      )}
      {r.aarId && (
        <div><span className="text-slate-400">AAR   </span><span className="text-sky-300">{String(r.aarId)}</span></div>
      )}
      {r.outcome && (
        <div><span className="text-slate-400">Outcome </span>
          <span className={r.outcome === "SUCCESS" ? "text-emerald-400" : r.outcome === "ABORTED" ? "text-amber-400" : "text-red-400"}>
            {String(r.outcome)}
          </span>
        </div>
      )}
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

export default function MacHubMissionOpsPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;
  const [ops, setOps] = useState<MocOp[]>(makeMocOps);
  const [running, setRunning] = useState(false);
  const [complete, setComplete] = useState(false);
  const [missionId] = useState(DEMO_MISSION_ID);

  const updateOp = useCallback((id: string, patch: Partial<MocOp>) =>
    setOps((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o))), []);

  async function runOp(op: MocOp) {
    updateOp(op.id, { status: "running", result: undefined });
    try {
      const body = op.buildBody(missionId);
      const r = await hubFetch(`${API}api/${op.endpoint}`, {
        method: op.method,
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
      }, clerkUserId);
      const data: OpResult = await r.json();
      // MOCH downgrade check returns 422 with integrityViolation — treat as warn, not fail
      const status: OpStatus = r.ok ? "pass" : data.integrityViolation ? "warn" : "fail";
      updateOp(op.id, { status, result: data });
    } catch (err) {
      updateOp(op.id, { status: "fail", result: { error: String(err), gp: op.gp, receipt: op.receipt } });
    }
  }

  async function runFullSequence() {
    setRunning(true);
    setComplete(false);
    const fresh = makeMocOps();
    setOps(fresh);
    // MOCI (abort) and MOCQ (quantum-seal) need a separate mission ID to avoid
    // conflicts with the primary mission.  Run them independently at the end.
    for (const op of fresh) {
      await runOp(op);
    }
    setRunning(false);
    setComplete(true);
  }

  const passCount = ops.filter((o) => o.status === "pass").length;
  const warnCount = ops.filter((o) => o.status === "warn").length;
  const failCount = ops.filter((o) => o.status === "fail").length;
  const doneCount = passCount + warnCount + failCount;
  const pct = Math.round((doneCount / ops.length) * 100);

  const groupByPhase = (phase: string) => ops.filter((o) => o.phase === phase);

  const renderPhaseGroup = (phase: string, label: string) => {
    const phaseOps = groupByPhase(phase);
    if (!phaseOps.length) return null;
    return (
      <div key={phase}>
        <div className="flex items-center gap-3 mb-3">
          <div className="h-px flex-1 bg-[#1a1a2e]" />
          <span className="text-xs font-mono text-slate-400 tracking-widest uppercase">{label}</span>
          <div className="h-px flex-1 bg-[#1a1a2e]" />
        </div>
        <div className="space-y-3">
          {phaseOps.map((op, idx) => (
            <div key={op.id} className="relative pl-5">
              {/* Connector */}
              {idx < phaseOps.length - 1 && (
                <div className="absolute left-[5px] top-4 bottom-0 w-px bg-[#1a1a2e]" />
              )}
              <div className="absolute left-0 top-1.5">
                <StatusDot status={op.status} />
              </div>

              <div
                className={`rounded-xl border p-4 transition-all duration-300 ${
                  op.status === "pass"
                    ? "border-emerald-900/50 bg-emerald-950/15"
                    : op.status === "fail"
                      ? "border-red-900/50 bg-red-950/15"
                      : op.status === "warn"
                        ? "border-amber-800/50 bg-amber-950/15"
                        : op.status === "running"
                          ? "border-amber-700/40 bg-[#0f0f1a]"
                          : "border-[#1a1a2e] bg-[#0a0a14]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <span className="text-xs font-mono text-slate-400">{op.gp}</span>
                      <span className="text-xs font-mono text-emerald-600">{op.receipt}</span>
                      <PhaseChip phase={op.phase} />
                    </div>
                    <div className="font-semibold text-white text-sm">{op.name}</div>
                    <div className="text-xs text-slate-400 font-mono">{op.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusLabel status={op.status} />
                    <button
                      onClick={() => runOp(op)}
                      disabled={running}
                      className="px-2 py-1 text-xs rounded bg-[#14142a] hover:bg-[#1e1e3a] text-slate-500 hover:text-slate-300 transition-colors disabled:opacity-40 font-mono"
                    >
                      Run
                    </button>
                  </div>
                </div>

                <p className="mt-2 text-xs text-slate-500 leading-relaxed">{op.description}</p>
                <div className="mt-1 text-xs font-mono text-slate-400">{op.regulatory}</div>
                <ResultPane op={op} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#06060f] text-slate-100 p-6 font-sans">
      <p className="mb-4 rounded border border-amber-700/50 p-3 text-sm text-amber-300" data-testid="mission-evidence-boundary">
        Mission exercises use supplied inputs, including example operator and node identifiers.
        A sealed statement is not proof of a live scan, containment or installed-Mac protection.
        No active mission is started by this telemetry view.
      </p>
      <NucleusOperatorTelemetry compact />
      <ClusterAdminReport
        pageTitle="Mission Operations Center"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Mission Operations Summary", rows: [
            { label: "Mission ID", value: missionId ?? "—" },
            { label: "Operations Run", value: (ops ?? []).length },
            { label: "Running", value: running },
            { label: "Complete", value: complete },
          ]},
        ]}
      />

      {/* Mac menubar strip */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f0f1a] border border-[#1a1a2e] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — MacBook Pro M3 Max — Mission Operations Center
        </span>
        <span className="text-slate-400">FAM-MOC · GP-NP-117</span>
      </div>

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <div className={`h-2 w-2 rounded-full ${complete && failCount === 0 ? "bg-emerald-400 animate-pulse" : "bg-slate-700"}`} />
          <span className="text-xs font-mono text-emerald-600 tracking-widest uppercase">
            FAM-MOC · GP-#2060–#2069 · GP-NP-117 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Mission Operations Center</h1>
        <p className="text-slate-500 text-sm max-w-2xl leading-relaxed">
          Command layer for a cleared Mac Hub. Start and sequence active missions, maintain
          sovereign situational awareness, harvest live compliance evidence, run IR pipeline,
          reassess fleet posture, file after-action reports, hand off operators, protect against
          OS downgrades, abort gracefully, and seal the mission record with a PQ anchor.
        </p>

        {/* Mission ID strip */}
        <div className="mt-4 flex items-center gap-3 px-3 py-2 rounded-lg bg-[#0f0f1a] border border-[#1a1a2e] text-xs font-mono">
          <span className="text-slate-400">ACTIVE MISSION</span>
          <span className="text-emerald-400">{missionId}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600">OPERATOR</span>
          <span className="text-sky-400">{DEMO_OPERATOR}</span>
        </div>

        {/* Regulatory badges */}
        <div className="mt-3 flex flex-wrap gap-2">
          {["NIST SP 800-53", "NIST SP 800-61 Rev 2", "CMMC L2", "CISA CNSA 2.0", "SP 800-208 ML-KEM-768", "EO 14028"].map((r) => (
            <span key={r} className="px-2 py-0.5 rounded text-xs font-mono bg-[#0f0f1a] text-emerald-600 border border-emerald-950">
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* Progress */}
      {(running || complete) && (
        <div className="mb-6">
          <div className="flex justify-between text-xs font-mono text-slate-600 mb-1">
            <span>{doneCount}/{ops.length} operations · {pct}%</span>
            <span className="space-x-3">
              <span className="text-emerald-600">{passCount} PASS</span>
              {warnCount > 0 && <span className="text-amber-600">{warnCount} HOLD</span>}
              {failCount > 0 && <span className="text-red-600">{failCount} FAIL</span>}
            </span>
          </div>
          <div className="h-px rounded-full bg-[#1a1a2e] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${failCount > 0 ? "bg-red-600" : warnCount > 0 ? "bg-amber-500" : "bg-emerald-600"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {complete && failCount === 0 && (
            <div className="mt-3 px-4 py-3 rounded-xl bg-emerald-950/40 border border-emerald-800/40 text-emerald-400 text-sm font-mono">
              ✓ MOC sequence complete · Mission logged · CRTA chain sealed · PQ-archived
            </div>
          )}
        </div>
      )}

      {/* Controls */}
      <div className="mb-8 flex gap-3">
        <button
          onClick={runFullSequence}
          disabled={running}
          className="px-5 py-2.5 rounded-lg bg-[#1a2a1a] hover:bg-[#223022] border border-emerald-800/50 hover:border-emerald-700 disabled:opacity-50 text-emerald-300 font-semibold text-sm transition-colors"
        >
          {running ? "Running MOC Sequence…" : "Run Mission Ops Sequence"}
        </button>
        <button
          onClick={() => { setOps(makeMocOps()); setComplete(false); }}
          disabled={running}
          className="px-4 py-2.5 rounded-lg border border-[#1a1a2e] hover:border-slate-700 text-slate-600 hover:text-slate-400 text-sm transition-colors disabled:opacity-40"
        >
          Reset
        </button>
      </div>

      {/* Phase sections */}
      <div className="space-y-8">
        {renderPhaseGroup("ACTIVE", "Active Mission Operations")}
        {renderPhaseGroup("POST-MISSION", "Post-Mission & Archival")}
      </div>

      <div className="mt-10"><HubGovernanceTelemetry /></div>
      {/* Security posture footer */}
      <div className="mt-10 border-t border-[#1a1a2e] pt-6 text-xs font-mono text-slate-400">
        <div className="mb-1 text-slate-600">SECURITY POSTURE</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-1">
          <div>CRTA per step: mission controller chain of custody</div>
          <div>NIST SP 800-61: 3-phase IR (Detect/Contain/Recover)</div>
          <div>Downgrade protection: MISSION_HOLD on OS regression</div>
          <div>ML-KEM-768: post-mission quantum seal</div>
          <div>MFA re-auth: operator handoff ceremony</div>
          <div>Graceful abort: per-node stand-down receipts</div>
        </div>
      </div>
    </div>
  );
}
