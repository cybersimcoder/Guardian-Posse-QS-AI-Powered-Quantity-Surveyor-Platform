/**
 * HubProvisionPanel — FAM-HPA Hub Provisioning Automation Suite
 * GP-#2030–#2039 · Patent GP-NP-114 (preparing)
 *
 * Displays the 10-step automated provisioning pipeline status and lets
 * operators trigger each step or run the full auto-sequence.
 *
 * Regulatory controls visible per step:
 *   NIST SP 800-53 CM-2/CM-6/CM-7/IA-3/SC-5/SC-8/SI-7/AU-10
 *   CMMC L2 CM.L2-3.4.x, IA.L2-3.5.3, SC.L2-3.13.x
 *   IEC 62443-2-1 §4.3.3.6 · NIST SP 800-208 · CISA CNSA 2.0
 */
import { useState, useEffect, useRef } from "react";
import {
  Wifi, MapPin, Download, FileText, ShieldCheck,
  KeySquare, Package, Shield, RefreshCw, Link2,
  CheckCircle2, Clock, AlertCircle, Play, Loader2,
} from "lucide-react";
import { getApiBase } from "@/lib/api";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

// ── Types ─────────────────────────────────────────────────────────────────────
type StepStatus = "idle" | "running" | "done" | "error";

interface Step {
  id: string;
  gp: string;
  name: string;
  receipt: string;
  icon: React.ReactNode;
  nist: string;
  cmmc: string;
  apiPath: string;
  method: "GET" | "POST";
}

interface StepState {
  status: StepStatus;
  crtaTag?: string;
  detail?: string;
  completedAt?: string;
}

// ── Step definitions ──────────────────────────────────────────────────────────
const STEPS: Step[] = [
  {
    id: "scan",
    gp: "GP-#2030",
    name: "Auto-Scan Crossover Link",
    receipt: "HPAS-CR",
    icon: <Wifi className="w-4 h-4" />,
    nist: "SC-5, CM-2",
    cmmc: "CM.L2-3.4.1",
    apiPath: "/api/hub-provision/scan",
    method: "POST",
  },
  {
    id: "assign",
    gp: "GP-#2031",
    name: "Static IP Assignment Receipt",
    receipt: "HPAD-CR",
    icon: <MapPin className="w-4 h-4" />,
    nist: "CM-6, IA-3",
    cmmc: "CM.L2-3.4.1",
    apiPath: "/api/hub-provision/assign-ip",
    method: "POST",
  },
  {
    id: "bundle",
    gp: "GP-#2032",
    name: "Bundle Stream Deploy (SSE)",
    receipt: "HPAB-CR",
    icon: <Download className="w-4 h-4" />,
    nist: "CM-2, CM-7",
    cmmc: "CM.L2-3.4.2",
    apiPath: "/api/hub-provision/bundle-launch",
    method: "POST",
  },
  {
    id: "config",
    gp: "GP-#2033",
    name: "Config Chain Receipt",
    receipt: "HPAC-CR",
    icon: <FileText className="w-4 h-4" />,
    nist: "CM-2, CM-6, SC-8",
    cmmc: "CM.L2-3.4.1",
    apiPath: "/api/hub-provision/config-chain",
    method: "POST",
  },
  {
    id: "verify",
    gp: "GP-#2034",
    name: "Verified Provisioning Receipt",
    receipt: "HPAV-CR",
    icon: <ShieldCheck className="w-4 h-4" />,
    nist: "AU-10, SI-7",
    cmmc: "CM.L2-3.4.2, IA.L2-3.5.3",
    apiPath: "/api/hub-provision/verified-receipt",
    method: "POST",
  },
  {
    id: "pqkey",
    gp: "GP-#2035",
    name: "PQ Key Bootstrap (ML-KEM-768)",
    receipt: "HPAQ-CR",
    icon: <KeySquare className="w-4 h-4" />,
    nist: "NIST SP 800-208",
    cmmc: "SC.L2-3.13.10",
    apiPath: "/api/hub-provision/pq-key-bootstrap",
    method: "POST",
  },
  {
    id: "manifest",
    gp: "GP-#2036",
    name: "Manifest Lock (SBOM Seal)",
    receipt: "HPAM-CR",
    icon: <Package className="w-4 h-4" />,
    nist: "SI-7, CM-2",
    cmmc: "CM.L2-3.4.1",
    apiPath: "/api/hub-provision/manifest-lock",
    method: "POST",
  },
  {
    id: "policy",
    gp: "GP-#2037",
    name: "Policy Baseline Push (CM-7)",
    receipt: "HPAP-CR",
    icon: <Shield className="w-4 h-4" />,
    nist: "CM-7, CM-6",
    cmmc: "CM.L2-3.4.6, CM.L2-3.4.8",
    apiPath: "/api/hub-provision/policy-push",
    method: "POST",
  },
  {
    id: "reprovision",
    gp: "GP-#2038",
    name: "Idempotent Re-Provision Check",
    receipt: "HPAR-CR",
    icon: <RefreshCw className="w-4 h-4" />,
    nist: "SI-7, AU-10",
    cmmc: "CM.L2-3.4.2",
    apiPath: "/api/hub-provision/reprovision-check",
    method: "POST",
  },
  {
    id: "crosscert",
    gp: "GP-#2039",
    name: "Cross-Certification Exchange",
    receipt: "HPAX-CR",
    icon: <Link2 className="w-4 h-4" />,
    nist: "IA-3, IA-9",
    cmmc: "IA.L2-3.5.3, SC.L2-3.13.15",
    apiPath: "/api/hub-provision/cross-cert",
    method: "POST",
  },
];

// ── Status icon ───────────────────────────────────────────────────────────────
function StatusIcon({ status }: { status: StepStatus }) {
  if (status === "done")    return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
  if (status === "running") return <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />;
  if (status === "error")   return <AlertCircle className="w-4 h-4 text-rose-400" />;
  return <Clock className="w-4 h-4 text-slate-500" />;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function HubProvisionPanel() {
  const [nodeId, setNodeId]   = useState("PI-NODE-001");
  const [piIp,   setPiIp]     = useState("192.168.100.2");
  const [hubIp,  setHubIp]    = useState("192.168.100.1");
  const [stepStates, setStepStates] = useState<Record<string, StepState>>({});
  const [autoRunning, setAutoRunning] = useState(false);
  const [bundleProgress, setBundleProgress] = useState<
    Array<{ step: number; total: number; label: string; pct: number }>
  >([]);
  const apiBase = getApiBase();
  const stopRef = useRef(false);

  const apiKey = import.meta.env.VITE_ADMIN_KEY ?? "";

  function setStep(id: string, patch: Partial<StepState>) {
    setStepStates((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { status: "idle" }), ...patch } }));
  }

  async function runStep(step: Step, body: Record<string, unknown>): Promise<string | undefined> {
    setStep(step.id, { status: "running", detail: undefined });
    try {
      const res = await fetch(`${apiBase}${step.apiPath}`, {
        method: step.method,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json() as Record<string, unknown>;
      const tag = (data.crtaTag ?? data.mutualCrtaTag) as string | undefined;
      setStep(step.id, {
        status: "done",
        crtaTag: tag,
        completedAt: new Date().toISOString(),
      });
      return tag;
    } catch (e) {
      setStep(step.id, { status: "error", detail: String(e) });
      return undefined;
    }
  }

  async function runBundleWithSse(): Promise<string | undefined> {
    setStep("bundle", { status: "running" });
    try {
      const launchRes = await fetch(`${apiBase}/api/hub-provision/bundle-launch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify({ nodeId, piIp }),
      });
      const launch = await launchRes.json() as { sessionId?: string; crtaTag?: string };
      const { sessionId, crtaTag } = launch;
      if (!sessionId) throw new Error("No sessionId from bundle-launch");

      // Subscribe to SSE stream
      await new Promise<void>((resolve, reject) => {
        const es = new EventSource(
          `${apiBase}/api/hub-provision/bundle-stream/${sessionId}?apiKey=${encodeURIComponent(apiKey)}`,
        );
        es.addEventListener("step", (e) => {
          const d = JSON.parse((e as MessageEvent).data);
          setBundleProgress((prev) => [...prev.filter((x) => x.step !== d.data.step), d.data]);
        });
        es.addEventListener("complete", () => {
          es.close();
          resolve();
        });
        es.onerror = () => { es.close(); reject(new Error("SSE error")); };
        setTimeout(() => { es.close(); resolve(); }, 15000); // safety timeout
      });

      setStep("bundle", { status: "done", crtaTag, completedAt: new Date().toISOString() });
      return crtaTag;
    } catch (e) {
      setStep("bundle", { status: "error", detail: String(e) });
      return undefined;
    }
  }

  async function runAutoSequence() {
    stopRef.current = false;
    setAutoRunning(true);
    setBundleProgress([]);

    const tags: Record<string, string | undefined> = {};

    // Step 1 — Scan
    tags["scan"] = await runStep(STEPS[0]!, { subnet: `${piIp.split(".").slice(0, 3).join(".")}.0/30` });
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 2 — Assign IP
    tags["assign"] = await runStep(STEPS[1]!, { nodeId, piIp, hubIp });
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 3 — Bundle (SSE)
    tags["bundle"] = await runBundleWithSse();
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 4 — Config chain
    tags["config"] = await runStep(STEPS[3]!, { nodeId, piIp, hubIp });
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 5 — Verified receipt
    tags["verify"] = await runStep(STEPS[4]!, {
      nodeId, piIp, hubIp,
      scanTag: tags["scan"], assignTag: tags["assign"],
      configTag: tags["config"], bundleTag: tags["bundle"],
    });
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 6 — PQ key
    tags["pqkey"] = await runStep(STEPS[5]!, { nodeId, piIp });
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 7 — Manifest lock
    tags["manifest"] = await runStep(STEPS[6]!, { nodeId, piIp });
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 8 — Policy push
    tags["policy"] = await runStep(STEPS[7]!, { nodeId, piIp });
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 9 — Re-provision check
    tags["reprovision"] = await runStep(STEPS[8]!, { nodeId, piIp, lastVerifiedCrtaTag: tags["verify"] });
    if (stopRef.current) { setAutoRunning(false); return; }

    // Step 10 — Cross-cert
    tags["crosscert"] = await runStep(STEPS[9]!, {
      nodeId, piIp, piCrtaTag: tags["verify"] ?? tags["assign"],
    });

    setAutoRunning(false);
  }

  const doneCount = Object.values(stepStates).filter((s) => s.status === "done").length;
  const allDone = doneCount === STEPS.length;

  return (
    <div className="space-y-6">
      <ClusterAdminReport
        pageTitle="Hub Provision Panel"
        getData={() => [
          { title: "Hub Provision Summary", rows: [
            { label: "Node ID", value: nodeId || "not set" },
            { label: "Pi IP", value: piIp || "not set" },
            { label: "Hub IP", value: hubIp || "not set" },
            { label: "Auto-Running", value: autoRunning },
            { label: "Bundle Progress", value: String(bundleProgress ?? "—") },
          ]},
          { title: "Step States", rows: Object.entries(stepStates ?? {}).map(([k, v]) => ({ label: k, value: String(v) })) },
        ]}
      />
      {/* Header */}
      <div className="bg-slate-900 border border-slate-700 rounded-xl p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded">FAM-HPA</span>
              <span className="text-xs font-mono text-slate-400">GP-#2030–#2039</span>
              <span className="text-xs text-slate-500">GP-NP-114 (preparing)</span>
            </div>
            <h2 className="text-lg font-semibold text-white">Hub Provisioning Automation Suite</h2>
            <p className="text-sm text-slate-400 mt-0.5">
              10-step sovereign provisioning pipeline — CRTA-sealed, PQ-bootstrapped, CM-7 hardened.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-2xl font-bold text-white">{doneCount}<span className="text-slate-500 text-base">/{STEPS.length}</span></div>
            <div className="text-xs text-slate-400">steps complete</div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-4 h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all duration-500"
            style={{ width: `${(doneCount / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Network config */}
      <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Network Parameters</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: "Node ID",  value: nodeId, set: setNodeId  },
            { label: "Pi IP",    value: piIp,   set: setPiIp    },
            { label: "Hub IP",   value: hubIp,  set: setHubIp   },
          ].map(({ label, value, set }) => (
            <div key={label}>
              <label className="text-xs text-slate-500 mb-1 block">{label}</label>
              <input
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-1.5 text-sm font-mono text-white focus:outline-none focus:border-cyan-500"
                value={value}
                onChange={(e) => set(e.target.value)}
                disabled={autoRunning}
              />
            </div>
          ))}
        </div>

        <div className="mt-4 flex gap-3">
          <button
            onClick={runAutoSequence}
            disabled={autoRunning || allDone}
            className="flex items-center gap-2 px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
          >
            {autoRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {autoRunning ? "Running…" : allDone ? "Complete" : "Run Auto-Sequence"}
          </button>
          {autoRunning && (
            <button
              onClick={() => { stopRef.current = true; }}
              className="px-4 py-2 bg-rose-900 hover:bg-rose-800 text-rose-300 text-sm font-medium rounded-lg transition-colors"
            >
              Stop
            </button>
          )}
          {!autoRunning && doneCount > 0 && (
            <button
              onClick={() => { setStepStates({}); setBundleProgress([]); }}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium rounded-lg transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Bundle progress (when running) */}
      {bundleProgress.length > 0 && (
        <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Bundle Install Progress (SSE)</div>
          <div className="space-y-1.5">
            {bundleProgress.map((evt) => (
              <div key={evt.step} className="flex items-center gap-3">
                <div className="text-xs font-mono text-cyan-400 w-12">{evt.pct}%</div>
                <div className="flex-1 h-1 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-cyan-500 transition-all" style={{ width: `${evt.pct}%` }} />
                </div>
                <div className="text-xs text-slate-300 w-56 truncate">{evt.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Steps grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {STEPS.map((step) => {
          const state = stepStates[step.id] ?? { status: "idle" };
          return (
            <div
              key={step.id}
              className={`rounded-xl border p-4 transition-colors ${
                state.status === "done"    ? "bg-emerald-950/30 border-emerald-800/50" :
                state.status === "running" ? "bg-cyan-950/30 border-cyan-700/50" :
                state.status === "error"   ? "bg-rose-950/30 border-rose-800/50" :
                "bg-slate-900 border-slate-700"
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <div className="text-slate-400">{step.icon}</div>
                  <div>
                    <div className="text-sm font-medium text-white">{step.name}</div>
                    <div className="text-xs font-mono text-slate-500">{step.receipt} · {step.gp}</div>
                  </div>
                </div>
                <StatusIcon status={state.status} />
              </div>

              <div className="flex flex-wrap gap-1.5 mb-2">
                <span className="text-xs bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-mono">NIST {step.nist}</span>
                <span className="text-xs bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-mono">CMMC {step.cmmc}</span>
              </div>

              {state.crtaTag && (
                <div className="text-xs font-mono text-emerald-400 bg-emerald-950/40 rounded px-2 py-1 truncate">
                  CRTA: {state.crtaTag.slice(0, 32)}…
                </div>
              )}
              {state.detail && (
                <div className="text-xs text-rose-400 mt-1 truncate">{state.detail}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Completion seal */}
      {allDone && (
        <div className="bg-emerald-950/40 border border-emerald-700 rounded-xl p-5 text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
          <div className="text-emerald-300 font-semibold">Provisioning Complete & Sealed</div>
          <div className="text-sm text-emerald-500 mt-1">
            Node <span className="font-mono">{nodeId}</span> ({piIp}) — 10/10 CRTA receipts issued · FAM-HPA GP-NP-114
          </div>
        </div>
      )}
    </div>
  );
}
