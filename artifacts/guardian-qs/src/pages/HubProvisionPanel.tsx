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
  if (status === "done")    return <CheckCircle2 className="w-4 h-4 text-green-500" />;
  if (status === "running") return <Loader2 className="w-4 h-4 text-primary animate-spin" />;
  if (status === "error")   return <AlertCircle className="w-4 h-4 text-destructive" />;
  return <Clock className="w-4 h-4 text-muted-foreground" />;
}

function ExecutionStatusBar({ hub, target, state }: { hub: string, target: string, state: string }) {
  return (
    <div className="flex flex-wrap items-center gap-6 bg-card border rounded-lg p-4 mb-6 text-sm">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Hub</span>
        <span className="text-foreground">{hub || "Not set"}</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Target</span>
        <span className="text-foreground">{target || "Not set"}</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Destination</span>
        <span className="text-muted-foreground">No local output folder selected</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Permission</span>
        <span className="text-foreground">Write</span>
      </div>
      <div className="flex flex-col gap-1 ml-auto text-right">
        <span className="text-xs font-medium text-muted-foreground">Status</span>
        <span className="text-foreground font-medium">{state}</span>
      </div>
    </div>
  );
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
    <div className="space-y-6 max-w-5xl mx-auto px-4 py-8">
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

      <ExecutionStatusBar hub={hubIp} target={piIp} state={autoRunning ? "Running" : allDone ? "Complete" : "Idle"} />

      {/* Header */}
      <div className="bg-card border rounded-lg p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded">FAM-HPA</span>
              <span className="text-xs text-muted-foreground">GP-#2030–#2039</span>
            </div>
            <h2 className="text-xl font-bold text-foreground">Hub Provisioning Automation Suite</h2>
            <p className="text-sm text-muted-foreground mt-1">
              10-step sovereign provisioning pipeline — CRTA-sealed, PQ-bootstrapped, CM-7 hardened.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-3xl font-bold text-foreground">{doneCount}<span className="text-muted-foreground text-lg">/{STEPS.length}</span></div>
            <div className="text-xs text-muted-foreground mt-1">steps complete</div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-6 h-2 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-500"
            style={{ width: `${(doneCount / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Network config */}
      <div className="bg-card border rounded-lg p-6">
        <div className="text-sm font-medium text-foreground mb-4">Network Parameters</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: "Node ID",  value: nodeId, set: setNodeId  },
            { label: "Pi IP",    value: piIp,   set: setPiIp    },
            { label: "Hub IP",   value: hubIp,  set: setHubIp   },
          ].map(({ label, value, set }) => (
            <div key={label}>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
              <input
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                value={value}
                onChange={(e) => set(e.target.value)}
                disabled={autoRunning}
              />
            </div>
          ))}
        </div>

        <div className="mt-6 flex gap-3">
          <button
            onClick={runAutoSequence}
            disabled={autoRunning || allDone}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground text-sm font-medium rounded transition-colors"
          >
            {autoRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {autoRunning ? "Running…" : allDone ? "Complete" : "Run Auto-Sequence"}
          </button>
          {autoRunning && (
            <button
              onClick={() => { stopRef.current = true; }}
              className="px-5 py-2.5 bg-destructive hover:bg-destructive/90 text-destructive-foreground text-sm font-medium rounded transition-colors"
            >
              Stop
            </button>
          )}
          {!autoRunning && doneCount > 0 && (
            <button
              onClick={() => { setStepStates({}); setBundleProgress([]); }}
              className="px-5 py-2.5 bg-muted hover:bg-muted/80 text-foreground text-sm font-medium rounded transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Bundle progress (when running) */}
      {bundleProgress.length > 0 && (
        <div className="bg-card border rounded-lg p-6">
          <div className="text-sm font-medium text-foreground mb-4">Bundle Install Progress (SSE)</div>
          <div className="space-y-2">
            {bundleProgress.map((evt) => (
              <div key={evt.step} className="flex items-center gap-4">
                <div className="text-xs font-medium text-primary w-12">{evt.pct}%</div>
                <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary transition-all" style={{ width: `${evt.pct}%` }} />
                </div>
                <div className="text-xs text-muted-foreground w-64 truncate">{evt.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Steps grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {STEPS.map((step) => {
          const state = stepStates[step.id] ?? { status: "idle" };
          return (
            <div
              key={step.id}
              className={`rounded-lg border p-5 transition-colors ${
                state.status === "done"    ? "bg-green-500/5 border-green-500/30" :
                state.status === "running" ? "bg-primary/5 border-primary/30" :
                state.status === "error"   ? "bg-destructive/5 border-destructive/30" :
                "bg-card border-border"
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-3">
                  <div className="text-muted-foreground">{step.icon}</div>
                  <div>
                    <div className="text-sm font-medium text-foreground">{step.name}</div>
                    <div className="text-xs text-muted-foreground">{step.receipt} · {step.gp}</div>
                  </div>
                </div>
                <StatusIcon status={state.status} />
              </div>

              <div className="flex flex-wrap gap-2 mb-3">
                <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded font-medium">NIST {step.nist}</span>
                <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded font-medium">CMMC {step.cmmc}</span>
              </div>

              {state.crtaTag && (
                <div className="text-xs text-green-600 bg-green-500/10 rounded px-2 py-1 truncate">
                  CRTA: {state.crtaTag.slice(0, 32)}…
                </div>
              )}
              {state.detail && (
                <div className="text-xs text-destructive mt-2 truncate">{state.detail}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Completion seal */}
      {allDone && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-6 text-center">
          <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-3" />
          <div className="text-green-600 font-semibold text-lg">Provisioning Complete & Sealed</div>
          <div className="text-sm text-green-600/80 mt-1">
            Node <span className="font-mono">{nodeId}</span> ({piIp}) — 10/10 CRTA receipts issued · FAM-HPA GP-NP-114
          </div>
        </div>
      )}
    </div>
  );
}
