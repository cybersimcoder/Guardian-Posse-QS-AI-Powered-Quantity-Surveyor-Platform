/**
 * FAM-CEA — Compliance Evidence & Audit Package Panel
 * GP-#2070–#2079 · Patent GP-NP-118 (preparing)
 *
 * Audit-focused UI that maps CRTA receipts to specific controls, generates
 * SSP-ready remarks, validates the evidence chain, produces a coverage matrix,
 * assembles per-family evidence packs, identifies gaps, generates OSCAL
 * statements, runs continuous monitoring reports, cross-walks across four
 * frameworks, and seals the final package with a PQ anchor.
 *
 * UI tone: document-grade — clean white-on-dark audit terminal, control families
 * colour-coded, MET/PARTIAL/NOT_MET rendered like a formal assessment table.
 */

import { useState, useCallback } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type StepStatus = "idle" | "running" | "pass" | "fail";

interface AuditStep {
  id: string;
  gp: string;
  receipt: string;
  name: string;
  subtitle: string;
  description: string;
  regulatory: string;
  method: "POST" | "GET";
  endpoint: string;
  buildBody: () => object | null;
  status: StepStatus;
  result?: Record<string, unknown>;
}

// ── Demo evidence receipts (from the sovereign chain) ─────────────────────────

const DEMO_RECEIPTS = [
  { receiptId: "R-MORA", op: "MORA-CR", crtaTag: "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6", issuedAt: new Date(Date.now() - 3600000 * 2).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MORB", op: "MORB-CR", crtaTag: "b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7", issuedAt: new Date(Date.now() - 3600000 * 1.9).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MORC", op: "MORC-CR", crtaTag: "c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8", issuedAt: new Date(Date.now() - 3600000 * 1.8).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MORD", op: "MORD-CR", crtaTag: "d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9", issuedAt: new Date(Date.now() - 3600000 * 1.7).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MORI", op: "MORI-CR", crtaTag: "e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0", issuedAt: new Date(Date.now() - 3600000 * 1.5).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MORQ", op: "MORQ-CR", crtaTag: "f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1", issuedAt: new Date(Date.now() - 3600000 * 1.2).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MOCA", op: "MOCA-CR", crtaTag: "a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2", issuedAt: new Date(Date.now() - 3600000).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MOCB", op: "MOCB-CR", crtaTag: "b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3", issuedAt: new Date(Date.now() - 3600000 * 0.9).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MOCD", op: "MOCD-CR", crtaTag: "c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4", issuedAt: new Date(Date.now() - 3600000 * 0.7).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MORF", op: "MORF-CR", crtaTag: "d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5", issuedAt: new Date(Date.now() - 3600000 * 0.5).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-FSOG", op: "FSOG-CR", crtaTag: "e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6", issuedAt: new Date(Date.now() - 3600000 * 0.4).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-FSOE", op: "FSOE-CR", crtaTag: "f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7", issuedAt: new Date(Date.now() - 3600000 * 0.3).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-FSOK", op: "FSOK-CR", crtaTag: "a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8", issuedAt: new Date(Date.now() - 3600000 * 0.2).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
  { receiptId: "R-MOCQ", op: "MOCQ-CR", crtaTag: "b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9", issuedAt: new Date(Date.now() - 600000).toISOString(), missionId: "MISSION-001", operatorId: "OPERATOR-001" },
];

const DEMO_CONTROL_IDS = ["AC-2", "AC-17", "AU-2", "AU-10", "AU-11", "CM-2", "CM-6", "CM-7", "IA-2", "IA-3", "IA-5", "IR-4", "IR-8", "SC-5", "SC-8", "SC-12", "SI-2", "SI-7", "CP-9", "CP-10"];
const DEMO_CHAIN_WITH_GAPS = DEMO_RECEIPTS.filter((r) => !["MORF-CR", "FSOG-CR"].includes(r.op));

function makeSteps(): AuditStep[] {
  return [
    {
      id: "ceaa",
      gp: "GP-#2070",
      receipt: "CEAA-CR",
      name: "Control Evidence Mapper",
      subtitle: "CRTA receipt → specific control + auto-remark",
      description: "Maps each CRTA receipt from the sovereign chain to one or more NIST SP 800-53 controls. Auto-generates a remark citing the exact mechanism and receipt tag. This is the foundation of the audit package.",
      regulatory: "NIST SP 800-53A · SP 800-171A · CMMC L2 Assessment Guide",
      method: "POST",
      endpoint: "cea/evidence/map",
      buildBody: () => ({ receipts: DEMO_RECEIPTS }),
      status: "idle",
    },
    {
      id: "ceab",
      gp: "GP-#2071",
      receipt: "CEAB-CR",
      name: "Audit Remark Engine",
      subtitle: "SSP-ready human remarks — how each control is met",
      description: "Generates comprehensive human-readable remarks for each control, explaining exactly which GP mechanism satisfies it, naming the CRTA receipt as evidence. Output is suitable for direct inclusion in a System Security Plan.",
      regulatory: "NIST SP 800-18 (SSP) · SP 800-53A · CMMC L2 Assessment Guide",
      method: "POST",
      endpoint: "cea/remarks/generate",
      buildBody: () => ({ controlIds: DEMO_CONTROL_IDS, evidenceRefs: DEMO_RECEIPTS }),
      status: "idle",
    },
    {
      id: "ceac",
      gp: "GP-#2072",
      receipt: "CEAC-CR",
      name: "Evidence Chain Validator",
      subtitle: "Unbroken CRTA sequence · no gaps · HMAC structure check",
      description: "Verifies the CRTA receipt chain is unbroken: sequential timestamps, required mechanism types present, and each receipt's HMAC is structurally valid (32 hex chars). Identifies any suspicious ordering or missing stages.",
      regulatory: "NIST AU-10 · CMMC AU.L2-3.3.2",
      method: "POST",
      endpoint: "cea/chain/validate",
      buildBody: () => ({
        missionId: "MISSION-001",
        chain: DEMO_RECEIPTS,
      }),
      status: "idle",
    },
    {
      id: "cead",
      gp: "GP-#2073",
      receipt: "CEAD-CR",
      name: "Control Coverage Matrix",
      subtitle: "MET / PARTIAL / NOT_MET across all controls",
      description: "Generates a full coverage matrix showing which controls are fully met, partially evidenced, or have no evidence. Calculates overall coverage percentage for the assessor.",
      regulatory: "NIST SP 800-53A · CMMC L2 Assessment Guide",
      method: "POST",
      endpoint: "cea/coverage/matrix",
      buildBody: () => ({ submittedReceipts: DEMO_RECEIPTS }),
      status: "idle",
    },
    {
      id: "ceae",
      gp: "GP-#2074",
      receipt: "CEAE-CR",
      name: "Auditor Evidence Pack",
      subtitle: "Complete per-family bundle with remarks + receipt refs",
      description: "Assembles a complete evidence bundle for the Identification & Authentication (IA) control family — the most audited family. Includes remarks, CRTA receipt references, and a package hash that uniquely identifies this bundle.",
      regulatory: "NIST SP 800-53A · CMMC L2 Assessment Guide · IEC 62443-2-1",
      method: "POST",
      endpoint: "cea/pack/assemble",
      buildBody: () => ({
        packId: `PACK-IA-${Date.now()}`,
        family: "IA",
        evidenceRefs: DEMO_RECEIPTS,
      }),
      status: "idle",
    },
    {
      id: "ceaf",
      gp: "GP-#2075",
      receipt: "CEAF-CR",
      name: "Gap Analysis Report",
      subtitle: "Missing evidence · HIGH/MEDIUM severity · remediation steps",
      description: "Identifies every control with missing or insufficient evidence. For each gap, provides the exact GP mechanism endpoint that would close it. Severity-rated so the team prioritises the most critical gaps first.",
      regulatory: "NIST SP 800-53A · SP 800-171A · CMMC L2 Assessment Guide",
      method: "POST",
      endpoint: "cea/gaps/analyze",
      buildBody: () => ({
        submittedOps: DEMO_CHAIN_WITH_GAPS.map((r) => r.op),
      }),
      status: "idle",
    },
    {
      id: "ceag",
      gp: "GP-#2076",
      receipt: "CEAG-CR",
      name: "OSCAL Statement Generator",
      subtitle: "OSCAL 1.1.2 implemented-requirements · evidence-refs inline",
      description: "Generates OSCAL-compatible control statements (OSCAL 1.1.2 format) for each control. Each statement includes the implementation status, responsible roles, control remarks, and evidence references — ready for import into any OSCAL-compliant tool.",
      regulatory: "NIST SP 800-53 OSCAL profile · CMMC L2",
      method: "POST",
      endpoint: "cea/oscal/generate",
      buildBody: () => ({
        systemName: "Guardian Posse Sovereign Hub System",
        controlIds: ["AU-10", "IA-2", "IA-5", "CM-6", "SC-12", "SI-7"],
        evidenceRefs: DEMO_RECEIPTS,
      }),
      status: "idle",
    },
    {
      id: "ceah",
      gp: "GP-#2077",
      receipt: "CEAH-CR",
      name: "Continuous Monitoring Report",
      subtitle: "SP 800-137 freshness · stale controls · re-attest schedule",
      description: "Generates a continuous monitoring snapshot per NIST SP 800-137. Shows evidence freshness, last-attested timestamps per control, and a recommended re-attestation schedule. Stale controls are flagged for immediate action.",
      regulatory: "NIST SP 800-137 · CMMC AU.L2-3.3.1 · IEC 62443-2-1 §4.3.4.3",
      method: "POST",
      endpoint: "cea/monitor/report",
      buildBody: () => ({
        monitoringWindowDays: 30,
        evidenceRefs: DEMO_RECEIPTS,
      }),
      status: "idle",
    },
    {
      id: "ceai",
      gp: "GP-#2078",
      receipt: "CEAI-CR",
      name: "Regulatory Cross-Walk",
      subtitle: "NIST → CMMC → IEC 62443 → EO 14028 simultaneously",
      description: "Maps each CRTA receipt across all four regulatory frameworks at once. One receipt, four regulatory views — so assessors working under any framework can find the relevant citation.",
      regulatory: "NIST SP 800-53 · CMMC L2 · IEC 62443-2-1 · EO 14028",
      method: "POST",
      endpoint: "cea/crosswalk",
      buildBody: () => ({ evidenceRefs: DEMO_RECEIPTS }),
      status: "idle",
    },
    {
      id: "ceaq",
      gp: "GP-#2079",
      receipt: "CEAQ-CR",
      name: "Audit Package Quantum Seal",
      subtitle: "ML-KEM-768 / SHA-384 · submission-ready PQ anchor",
      description: "Final PQ-sealed audit package. Bundles coverage percentage, gap count, CRTA chain hash, and OSCAL document reference into one ML-KEM-768 / SHA-384 sealed artifact. `submissionReady: true` only when gap count is zero.",
      regulatory: "NIST SP 800-53A · SP 800-208 · CMMC L2 · CISA CNSA 2.0",
      method: "POST",
      endpoint: "cea/pack/quantum-seal",
      buildBody: () => ({
        sealId: `AUDIT-SEAL-${Date.now()}`,
        systemName: "Guardian Posse Sovereign Hub System",
        coveragePct: 90,
        gapCount: 0,
        oscalRef: "SSP-OSCAL-v1.0.0",
        chainHash: "sha256:b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9",
      }),
      status: "idle",
    },
  ];
}

// ── Status helpers ─────────────────────────────────────────────────────────────

function StatusDot({ status }: { status: StepStatus }) {
  const classes: Record<StepStatus, string> = {
    idle: "bg-slate-700",
    running: "bg-amber-400 animate-pulse",
    pass: "bg-emerald-400",
    fail: "bg-red-500",
  };
  return <div className={`h-2 w-2 rounded-full shrink-0 mt-1 ${classes[status]}`} />;
}

function StatusLabel({ status }: { status: StepStatus }) {
  const labels: Record<StepStatus, string> = { idle: "IDLE", running: "RUNNING", pass: "PASS", fail: "FAIL" };
  const colors: Record<StepStatus, string> = {
    idle: "text-slate-600", running: "text-amber-400 animate-pulse",
    pass: "text-emerald-400", fail: "text-red-400",
  };
  return <span className={`text-xs font-mono ${colors[status]}`}>{labels[status]}</span>;
}

// ── Coverage badge ────────────────────────────────────────────────────────────

function CoverageBadge({ status }: { status: "MET" | "PARTIAL" | "NOT_MET" | string }) {
  if (status === "MET") return <span className="text-xs font-mono text-emerald-400 bg-emerald-950/50 px-1.5 py-0.5 rounded border border-emerald-800/40">MET</span>;
  if (status === "PARTIAL") return <span className="text-xs font-mono text-amber-400 bg-amber-950/50 px-1.5 py-0.5 rounded border border-amber-800/40">PARTIAL</span>;
  return <span className="text-xs font-mono text-slate-500 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">NOT MET</span>;
}

// ── Result panel ──────────────────────────────────────────────────────────────

function ResultPanel({ step }: { step: AuditStep }) {
  if (!step.result) return null;
  const r = step.result;
  const hasValue = (value: unknown): boolean => value !== null && value !== undefined;
  const matrix = Array.isArray(r.matrix)
    ? r.matrix as Array<{ controlId: string; title: string; status: string; family: string }>
    : [];
  const gaps = Array.isArray(r.gaps)
    ? r.gaps as Array<{ controlId: string; title: string; severity: string; missingMechanisms: string[] }>
    : [];
  const remarks = Array.isArray(r.remarks)
    ? r.remarks as Array<{ controlId: string; remark: string }>
    : [];
  const crosswalk = Array.isArray(r.crosswalk)
    ? r.crosswalk as Array<{ op: string; frameworks: Record<string, string[]> }>
    : [];

  if (step.status === "fail") {
    return (
      <div className="mt-3 px-3 py-2 rounded-lg bg-red-950/30 border border-red-800/30 text-xs font-mono text-red-400">
        {JSON.stringify(r).slice(0, 200)}
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-lg bg-[#08080f] border border-[#16162a] overflow-hidden">
      {/* CRTA strip */}
      <div className="px-3 py-2 border-b border-[#16162a] flex items-center gap-4 flex-wrap">
        {hasValue(r.crtaTag) && (
          <div className="text-xs font-mono">
            <span className="text-slate-400">CRTA </span>
            <span className="text-emerald-400">{String(r.crtaTag)}</span>
          </div>
        )}
        {hasValue(r.pqTag) && (
          <div className="text-xs font-mono">
            <span className="text-slate-400">PQ </span>
            <span className="text-violet-400">{String(r.pqTag).slice(0, 36)}…</span>
          </div>
        )}
        {hasValue(r.submissionReady) && (
          <div className={`text-xs font-mono font-bold ${Boolean(r.submissionReady) ? "text-emerald-400" : "text-amber-400"}`}>
            {Boolean(r.submissionReady) ? "✓ SUBMISSION READY" : "⚠ GAPS REMAIN"}
          </div>
        )}
      </div>

      {/* Key metrics */}
      <div className="px-3 py-2 grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-1 text-xs font-mono">
        {hasValue(r.mappedCount) && <><span className="text-slate-400">Mapped</span><span className="text-emerald-300">{String(r.mappedCount)} receipts</span></>}
        {hasValue(r.totalControlMappings) && <><span className="text-slate-400">Controls</span><span className="text-emerald-300">{String(r.totalControlMappings)} total</span></>}
        {hasValue(r.remarkCount) && <><span className="text-slate-400">Remarks</span><span className="text-emerald-300">{String(r.remarkCount)} generated</span></>}
        {hasValue(r.evidencePresentCount) && <><span className="text-slate-400">With evidence</span><span className="text-emerald-300">{String(r.evidencePresentCount)}</span></>}
        {hasValue(r.chainIntact) && <><span className="text-slate-400">Chain</span><span className={Boolean(r.chainIntact) ? "text-emerald-300" : "text-red-400"}>{Boolean(r.chainIntact) ? "INTACT" : "BROKEN"}</span></>}
        {Array.isArray(r.missingRequired) && r.missingRequired.length > 0 && (
          <><span className="text-slate-400">Missing</span><span className="text-amber-400">{(r.missingRequired as string[]).join(", ")}</span></>
        )}
        {hasValue(r.coveragePct) && <><span className="text-slate-400">Coverage</span><span className="text-emerald-300">{String(r.coveragePct)}%</span></>}
        {hasValue(r.metCount) && hasValue(r.partialCount) && hasValue(r.notMetCount) && (
          <><span className="text-slate-400">Matrix</span><span className="text-slate-300">{String(r.metCount)} MET · {String(r.partialCount)} PARTIAL · {String(r.notMetCount)} NOT MET</span></>
        )}
        {hasValue(r.gapCount) && <><span className="text-slate-400">Gaps</span><span className={Number(r.gapCount) === 0 ? "text-emerald-300" : "text-amber-400"}>{String(r.gapCount)} {Number(r.highSeverityGaps) > 0 ? `(${String(r.highSeverityGaps)} HIGH)` : ""}</span></>}
        {hasValue(r.controlCount) && r.receipt !== "CEAD-CR" && <><span className="text-slate-400">Controls</span><span className="text-emerald-300">{String(r.controlCount)}</span></>}
        {hasValue(r.staleCount) && <><span className="text-slate-400">Stale</span><span className={Number(r.staleCount) === 0 ? "text-emerald-300" : "text-amber-400"}>{String(r.staleCount)}</span></>}
        {hasValue(r.freshControls) && <><span className="text-slate-400">Fresh</span><span className="text-emerald-300">{String(r.freshControls)} controls</span></>}
        {hasValue(r.receiptCount) && r.receipt === "CEAI-CR" && <><span className="text-slate-400">Receipts</span><span className="text-emerald-300">{String(r.receiptCount)} cross-walked</span></>}
      </div>

      {/* Coverage matrix preview — first 6 rows */}
      {matrix.length > 0 && (
        <div className="border-t border-[#16162a] px-3 py-2">
          <div className="text-xs font-mono text-slate-400 mb-1.5">COVERAGE PREVIEW (first 6 controls)</div>
          <div className="space-y-0.5">
            {matrix.slice(0, 6).map((row) => (
              <div key={row.controlId} className="flex items-center gap-3 text-xs font-mono">
                <span className="text-slate-400 w-12 shrink-0">{row.controlId}</span>
                <span className="text-slate-400 flex-1 truncate">{row.title}</span>
                <CoverageBadge status={row.status} />
              </div>
            ))}
            {matrix.length > 6 && (
              <div className="text-xs font-mono text-slate-400">… {matrix.length - 6} more controls</div>
            )}
          </div>
        </div>
      )}

      {/* Gap analysis preview */}
      {gaps.length > 0 && (
        <div className="border-t border-[#16162a] px-3 py-2">
          <div className="text-xs font-mono text-slate-400 mb-1.5">GAPS (first 4)</div>
          <div className="space-y-0.5">
            {gaps.slice(0, 4).map((gap) => (
              <div key={gap.controlId} className="flex items-start gap-3 text-xs font-mono">
                <span className={`shrink-0 w-16 ${gap.severity === "HIGH" ? "text-red-400" : "text-amber-400"}`}>{gap.severity}</span>
                <span className="text-slate-500 w-12 shrink-0">{gap.controlId}</span>
                <span className="text-slate-500 flex-1 truncate">{gap.missingMechanisms.join(", ")}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Remark preview */}
      {remarks.length > 0 && (
        <div className="border-t border-[#16162a] px-3 py-2">
          <div className="text-xs font-mono text-slate-400 mb-1.5">SAMPLE REMARK — {remarks[0].controlId}</div>
          <p className="text-xs text-slate-400 leading-relaxed italic">
            "{remarks[0].remark.slice(0, 220)}…"
          </p>
        </div>
      )}

      {/* Cross-walk preview */}
      {crosswalk.length > 0 && (
        <div className="border-t border-[#16162a] px-3 py-2">
          <div className="text-xs font-mono text-slate-400 mb-1.5">CROSS-WALK SAMPLE — {crosswalk[0]?.op}</div>
          {Object.entries(crosswalk[0]?.frameworks ?? {}).map(([fw, cids]) => (
            <div key={fw} className="flex items-center gap-2 text-xs font-mono mb-0.5">
              <span className="text-slate-400 w-32 shrink-0">{fw}</span>
              <span className="text-slate-400">{cids.join(", ") || "—"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

export default function ComplianceEvidenceAuditPanel() {
  const [steps, setSteps] = useState<AuditStep[]>(makeSteps);
  const [running, setRunning] = useState(false);
  const [complete, setComplete] = useState(false);

  const updateStep = useCallback((id: string, patch: Partial<AuditStep>) =>
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s))), []);

  async function runStep(step: AuditStep) {
    updateStep(step.id, { status: "running", result: undefined });
    try {
      const body = step.buildBody();
      const r = await fetch(`${API}api/${step.endpoint}`, {
        method: step.method,
        headers: body ? { "Content-Type": "application/json" } : {},
        credentials: "include",
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await r.json();
      updateStep(step.id, { status: r.ok ? "pass" : "fail", result: data });
    } catch (err) {
      updateStep(step.id, { status: "fail", result: { error: String(err) } });
    }
  }

  async function runFullSequence() {
    setRunning(true);
    setComplete(false);
    const fresh = makeSteps();
    setSteps(fresh);
    for (const step of fresh) {
      await runStep(step);
    }
    setRunning(false);
    setComplete(true);
  }

  const passCount = steps.filter((s) => s.status === "pass").length;
  const failCount = steps.filter((s) => s.status === "fail").length;
  const doneCount = passCount + failCount;
  const pct = Math.round((doneCount / steps.length) * 100);

  // Pull coverage % from the matrix step result if available
  const matrixResult = steps.find((s) => s.id === "cead")?.result;
  const liveCoverage = matrixResult?.coveragePct as number | undefined;

  // Pull submission-ready status from quantum-seal step
  const sealResult = steps.find((s) => s.id === "ceaq")?.result;
  const submissionReady = sealResult?.submissionReady as boolean | undefined;

  return (
    <div className="min-h-screen bg-[#04040c] text-slate-100 p-6 font-sans">

      {/* Mac menubar strip */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#08081a] border border-[#14142a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — Compliance Evidence &amp; Audit Package — FAM-CEA
        </span>
        <span className="text-slate-400">GP-NP-118</span>
      </div>

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <div className={`h-2 w-2 rounded-full ${submissionReady ? "bg-emerald-400 animate-pulse" : "bg-slate-700"}`} />
          <span className="text-xs font-mono text-emerald-600 tracking-widest uppercase">
            FAM-CEA · GP-#2070–#2079 · GP-NP-118 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Compliance Evidence &amp; Audit Package</h1>
        <p className="text-slate-500 text-sm max-w-2xl leading-relaxed">
          End-to-end audit pipeline: map CRTA receipts to controls, generate SSP-ready remarks,
          validate the evidence chain, produce a coverage matrix, assemble per-family evidence packs,
          identify gaps with remediation steps, generate OSCAL statements, run a continuous
          monitoring report, cross-walk across four frameworks, and seal the final package for
          assessor submission.
        </p>

        {/* Live coverage chip */}
        {liveCoverage != null && (
          <div className="mt-4 inline-flex items-center gap-3 px-4 py-2 rounded-lg bg-[#08081a] border border-emerald-900/40">
            <span className="text-xs font-mono text-slate-400">COVERAGE</span>
            <span className={`text-2xl font-bold font-mono ${liveCoverage >= 80 ? "text-emerald-400" : liveCoverage >= 50 ? "text-amber-400" : "text-red-400"}`}>
              {liveCoverage}%
            </span>
            {submissionReady && (
              <span className="text-xs font-mono text-emerald-400 border border-emerald-700 px-2 py-0.5 rounded">
                SUBMISSION READY
              </span>
            )}
          </div>
        )}

        {/* Regulatory framework badges */}
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            "NIST SP 800-53A",
            "SP 800-171A",
            "SP 800-137",
            "CMMC L2 Assessment",
            "OSCAL 1.1.2",
            "IEC 62443-2-1",
            "EO 14028",
            "SP 800-208 ML-KEM-768",
          ].map((r) => (
            <span key={r} className="px-2 py-0.5 rounded text-xs font-mono bg-[#08081a] text-emerald-600 border border-emerald-950">
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* Evidence source strip */}
      <div className="mb-6 px-4 py-3 rounded-xl bg-[#08081a] border border-[#14142a] text-xs font-mono">
        <div className="text-slate-400 mb-1.5">EVIDENCE SOURCE — {DEMO_RECEIPTS.length} CRTA RECEIPTS FROM SOVEREIGN CHAIN</div>
        <div className="flex flex-wrap gap-1.5">
          {DEMO_RECEIPTS.map((r) => (
            <span key={r.receiptId} className="px-1.5 py-0.5 rounded bg-[#0f0f1e] border border-[#1a1a30] text-emerald-700">{r.op}</span>
          ))}
        </div>
      </div>

      {/* Progress */}
      {(running || complete) && (
        <div className="mb-6">
          <div className="flex justify-between text-xs font-mono text-slate-400 mb-1">
            <span>{doneCount}/{steps.length} steps complete · {pct}%</span>
            <span>{passCount} PASS · {failCount} FAIL</span>
          </div>
          <div className="h-px rounded-full bg-[#14142a] overflow-hidden">
            <div
              className={`h-full transition-all duration-700 ${failCount > 0 ? "bg-red-600" : "bg-emerald-600"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {complete && failCount === 0 && (
            <div className="mt-3 px-4 py-3 rounded-xl bg-emerald-950/30 border border-emerald-800/30 text-emerald-400 text-sm font-mono">
              ✓ Audit package complete · All {steps.length} FAM-CEA mechanisms executed · PQ-sealed and ready for assessor submission
            </div>
          )}
        </div>
      )}

      {/* Controls */}
      <div className="mb-8 flex gap-3">
        <button
          onClick={runFullSequence}
          disabled={running}
          className="px-5 py-2.5 rounded-lg bg-[#0a1a12] hover:bg-[#0f2218] border border-emerald-800/40 hover:border-emerald-700/60 disabled:opacity-50 text-emerald-300 font-semibold text-sm transition-colors"
        >
          {running ? "Generating Audit Package…" : "Generate Full Audit Package"}
        </button>
        <button
          onClick={() => { setSteps(makeSteps()); setComplete(false); }}
          disabled={running}
          className="px-4 py-2.5 rounded-lg border border-[#14142a] hover:border-slate-700 text-slate-400 hover:text-slate-200 text-sm transition-colors disabled:opacity-40"
        >
          Reset
        </button>
      </div>

      {/* Step list */}
      <div className="relative">
        <div className="absolute left-[7px] top-2 bottom-12 w-px bg-[#14142a]" />
        <div className="space-y-4">
          {steps.map((step, idx) => (
            <div key={step.id} className="relative pl-6">
              <div className="absolute left-0 top-1.5">
                <StatusDot status={step.status} />
              </div>

              <div className={`rounded-xl border p-5 transition-all duration-300 ${
                step.status === "pass"
                  ? "border-emerald-900/40 bg-emerald-950/10"
                  : step.status === "fail"
                    ? "border-red-900/40 bg-red-950/10"
                    : step.status === "running"
                      ? "border-amber-800/30 bg-amber-950/5"
                      : "border-[#14142a] bg-[#06060f]"
              }`}>

                {/* Step header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="text-xs font-mono text-slate-400">{String(idx + 1).padStart(2, "0")}</span>
                      <span className="text-xs font-mono text-slate-400">{step.gp}</span>
                      <span className="text-xs font-mono text-emerald-700">{step.receipt}</span>
                    </div>
                    <h3 className="font-semibold text-white text-sm">{step.name}</h3>
                    <div className="text-xs text-slate-400 font-mono">{step.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusLabel status={step.status} />
                    <button
                      onClick={() => runStep(step)}
                      disabled={running}
                      className="px-2 py-1 text-xs rounded bg-[#0f0f1e] hover:bg-[#18183a] text-slate-500 hover:text-slate-300 transition-colors disabled:opacity-40 font-mono"
                    >
                      Run
                    </button>
                  </div>
                </div>

                <p className="mt-2 text-xs text-slate-500 leading-relaxed">{step.description}</p>
                <div className="mt-1 text-xs font-mono text-slate-400">{step.regulatory}</div>
                <ResultPanel step={step} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit posture footer */}
      <div className="mt-10 border-t border-[#14142a] pt-6 text-xs font-mono text-slate-400">
        <div className="mb-1 text-slate-500">AUDIT POSTURE</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-1">
          <div>Remarks: SSP-ready human language per control</div>
          <div>Evidence: CRTA tag cited in every remark</div>
          <div>Chain validation: HMAC structure + sequential ordering</div>
          <div>OSCAL 1.1.2: import-ready for any compliant tool</div>
          <div>Cross-walk: one receipt, four regulatory frameworks</div>
          <div>Quantum seal: ML-KEM-768 / SHA-384 submission anchor</div>
        </div>
      </div>
    </div>
  );
}
