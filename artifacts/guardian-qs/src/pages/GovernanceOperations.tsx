import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { 
  ShieldCheck, 
  Download, 
  Cpu, 
  FileText, 
  Shield, 
  Activity, 
  BookOpen, 
  ArrowRight,
  AlertTriangle,
  Server,
  TerminalSquare,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Clock3,
  ShieldAlert,
  Copy,
  Play
} from "lucide-react";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";
import { GovernanceFlowModal } from "@/components/GovernanceFlowModal";
import { apiHeaders, getApiBase } from "@/lib/api";
import { PcmRoundTripOversight } from "@/components/PcmRoundTripOversight";

type GovernanceOutcome = "requested" | "allowed" | "denied" | "executed" | "failed" | "timed_out" | "interrupted";

type GovernanceAction = {
  rowId: number;
  recordedAt: string;
  envelope: {
    actionId: string;
    requestId: string;
    replayOf: string | null;
    replayReferences: string[];
    agent: string;
    actor: string;
    actionType: string;
    target: string;
    phase: string;
    decision: string;
    outcome: GovernanceOutcome;
    requestedAt: string;
    decidedAt: string | null;
    startedAt: string | null;
    completedAt: string | null;
    evidenceHashes: string[];
    receiptIds: string[];
    approvalBoundary: { required: boolean; satisfied: boolean; approver: string | null };
    payloadHashes: Record<string, string>;
  };
};

type ChainVerification = { status: "intact" | "incomplete" | "broken" | "unknown"; valid?: boolean; total?: number; errors?: string[] };

const outcomeStyle: Record<GovernanceOutcome, string> = {
  requested: "bg-amber-500/10 text-amber-300 border-amber-500/30",
  allowed: "bg-sky-500/10 text-sky-300 border-sky-500/30",
  denied: "bg-rose-500/10 text-rose-300 border-rose-500/30",
  executed: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
  failed: "bg-rose-500/10 text-rose-300 border-rose-500/30",
  timed_out: "bg-orange-500/10 text-orange-300 border-orange-500/30",
  interrupted: "bg-violet-500/10 text-violet-300 border-violet-500/30",
};

function formatTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function GovernanceOperations() {
  const [proofOpen, setProofOpen] = useState(false);
  const [actions, setActions] = useState<GovernanceAction[]>([]);
  const [selected, setSelected] = useState<GovernanceAction | null>(null);
  const [chain, setChain] = useState<ChainVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvalReference, setApprovalReference] = useState<string | null>(null);
  const [filters, setFilters] = useState({ agent: "", action: "", outcome: "", receipt: "", from: "", to: "" });

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    return params.toString();
  }, [filters]);

  const refresh = async () => {
    if (typeof fetch !== "function") return;
    setLoading(true);
    setError(null);
    try {
      const base = getApiBase();
      const suffix = queryString ? `?${queryString}` : "";
      const [historyResponse, verifyResponse] = await Promise.all([
        fetch(`${base}/api/governance-actions${suffix}`, { headers: apiHeaders() }),
        fetch(`${base}/api/governance-actions/verify`, { headers: apiHeaders() }),
      ]);
      const history = await historyResponse.json().catch(() => null);
      const verification = await verifyResponse.json().catch(() => null);
      if (!historyResponse.ok || !history?.ok) {
        throw new Error(history?.error ?? "The action history could not be read.");
      }
      setActions(Array.isArray(history.actions) ? history.actions : []);
      setSelected((current) => history.actions?.find((action: GovernanceAction) => action.rowId === current?.rowId) ?? null);
      setChain(verification?.ok ? verification.verification : { status: "unknown", errors: [verification?.error ?? "Verification unavailable"] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The action history could not be read.");
      setChain({ status: "unknown" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(interval);
  }, [queryString]);

  const exportEvidence = async () => {
    try {
      const base = getApiBase();
      const suffix = queryString ? `?${queryString}` : "";
      const response = await fetch(`${base}/api/governance-actions/export${suffix}`, { headers: apiHeaders() });
      if (!response.ok) throw new Error("Evidence export is unavailable.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "guardian-governance-actions.json";
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Evidence export is unavailable.");
    }
  };

  const approveSelected = async () => {
    if (!selected) return;
    try {
      const response = await fetch(`${getApiBase()}/api/governance-actions/approve`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ actionId: selected.envelope.actionId }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.error ?? "Operator approval could not be recorded.");
      setApprovalReference(body.approvalReference);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Operator approval could not be recorded.");
    }
  };

  const steps = [
    {
      id: "prepare-install",
      title: "1. Prepare & Install",
      description: "Acquire the required SDKs and provision initial hardware targets. Ensure host machines meet minimum specification requirements before proceeding.",
      icon: <Download className="w-5 h-5 text-sky-400" />,
      color: "sky",
      links: [
        { name: "Cross-Platform SDK", path: "/sdk-console", icon: <TerminalSquare className="w-4 h-4" /> },
        { name: "Add a New Pi Node", path: "/pi-crossover-provision", icon: <Server className="w-4 h-4" /> },
      ]
    },
    {
      id: "configure-agents",
      title: "2. Configure Local Agents",
      description: "Establish local AI governance parameters. Note: SpiderClaw operates fully offline and will queue operations until network restoration.",
      icon: <Cpu className="w-5 h-5 text-indigo-400" />,
      color: "indigo",
      links: [
        { name: "SpiderClaw Offline Ops", path: "/spiderclaw-offline-ops", icon: <Server className="w-4 h-4" /> },
        { name: "SpiderClaw Agent Hub", path: "/spiderclaw-agent-hub", icon: <Cpu className="w-4 h-4" /> },
        { name: "Sovereign Desktop Agent", path: "/sovereign-desktop-agent", icon: <ShieldCheck className="w-4 h-4" /> },
        { name: "Local Agent Protocol", path: "/local-agent-protocol", icon: <TerminalSquare className="w-4 h-4" /> },
      ]
    },
    {
      id: "establish-logging",
      title: "3. Establish Governance Logging",
      description: "Initialize the CRTA-sealed log chain. Ensure all deployed nodes are successfully reporting to the aggregation sink before advancing.",
      icon: <FileText className="w-5 h-5 text-amber-400" />,
      color: "amber",
      links: [
        { name: "Log Intelligence", path: "/log-agg", icon: <FileText className="w-4 h-4" /> },
        { name: "Command Log", path: "/command-log", icon: <TerminalSquare className="w-4 h-4" /> },
      ]
    },
    {
      id: "verify-evidence",
      title: "4. Verify Evidence",
      description: "Extract tamper-evident receipts for operational actions. Installation and build checks act as operational evidence only, not formal certification.",
      icon: <Shield className="w-5 h-5 text-emerald-400" />,
      color: "emerald",
      links: [
        { name: "Evidence Packages", path: "/evidence-packages", icon: <Shield className="w-4 h-4" /> },
        { name: "Evidence Collection", path: "/evidence-collection-center", icon: <FileText className="w-4 h-4" /> },
        { name: "CMMC L2 Evidence Hub", path: "/cmmc-evidence", icon: <ShieldCheck className="w-4 h-4" /> },
      ]
    },
    {
      id: "monitor-posture",
      title: "5. Monitor Posture",
      description: "Continuously evaluate fleet health, security boundaries, and local network behavior anomalies.",
      icon: <Activity className="w-5 h-5 text-rose-400" />,
      color: "rose",
      links: [
        { name: "Compliance Posture", path: "/cpm-dashboard", icon: <Activity className="w-4 h-4" /> },
        { name: "Security Operations", path: "/soc-dashboard", icon: <Shield className="w-4 h-4" /> },
        { name: "Inside/Outside Posture", path: "/inside-outside-posture", icon: <Server className="w-4 h-4" /> },
        { name: "Live Pi Health", path: "/pi-telemetry", icon: <Activity className="w-4 h-4" /> },
      ]
    },
    {
      id: "maintain-regulatory",
      title: "6. Maintain Regulatory Knowledge",
      description: "Cross-reference observed operational posture against active regulatory frameworks and known vulnerability catalogs.",
      icon: <BookOpen className="w-5 h-5 text-orange-400" />,
      color: "orange",
      links: [
        { name: "Regulation Assistant", path: "/reg-assist", icon: <BookOpen className="w-4 h-4" /> },
        { name: "CMMC Coach", path: "/spiderclaw-cmmc-coach", icon: <ShieldCheck className="w-4 h-4" /> },
        { name: "CISA KEV Catalog", path: "/kev-catalog", icon: <AlertTriangle className="w-4 h-4" /> },
      ]
    }
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <ClusterAdminReport
        pageTitle="Governance Operations"
        getData={() => [
          { title: "Operations Status", rows: [
            { label: "Active Frameworks", value: 6 },
            { label: "System Posture", value: "Operational" },
          ]}
        ]}
      />

      <div className="border-b border-slate-800 bg-slate-900/60 px-6 py-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-display font-bold text-white tracking-tight">Governance Operations Center</h1>
            <span className="text-[10px] font-bold px-2 py-0.5 bg-primary/20 text-primary border border-primary/30 rounded uppercase tracking-widest ml-2">Operator Control</span>
          </div>
          <p className="text-slate-400 text-sm leading-relaxed max-w-3xl">
            A linear progression pathway for deploying and validating local governance systems. Complete these stages in sequential order to establish a secure, auditable operational baseline.
          </p>
          <button
            type="button"
            onClick={() => setProofOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-slate-950 transition-opacity hover:opacity-90"
          >
            <Play className="h-4 w-4" />
            Run Offline Governance Proof
          </button>
          <div className="mt-4 flex items-start gap-3 bg-amber-950/30 border border-amber-900/50 rounded-lg p-4 max-w-3xl">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-200/80 leading-relaxed">
              <strong className="text-amber-400 font-semibold block mb-1">Prerequisite Acknowledgment</strong>
              Installation and build checks serve strictly as operational evidence. They do not constitute formal compliance certification. Follow the established SpiderClaw offline operations and logging chains to build a verifiable regulatory posture.
            </p>
          </div>

          <section className="mt-7 rounded-xl border border-slate-700 bg-slate-950/70 p-5" aria-label="Reviewable agent actions">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                  <h2 className="font-display text-lg font-bold text-white">Reviewable Agent Actions</h2>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Live, redacted LSOA, SpiderClaw, and agent action receipts from the canonical audit chain. Payloads are represented by hashes; this is tamper-evident operational proof, not independent certification.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className={`rounded-full border px-2 py-1 font-semibold ${
                  chain?.status === "intact" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : chain?.status === "incomplete" ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                      : "border-rose-500/40 bg-rose-500/10 text-rose-300"
                }`}>
                  Chain: {chain?.status ?? "checking"}
                </span>
                <button onClick={() => void refresh()} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-slate-300 hover:border-primary hover:text-white">
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
              <input aria-label="Filter by agent" value={filters.agent} onChange={(event) => setFilters({ ...filters, agent: event.target.value })} placeholder="Agent" className="rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500" />
              <input aria-label="Filter by action" value={filters.action} onChange={(event) => setFilters({ ...filters, action: event.target.value })} placeholder="Action type" className="rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500" />
              <select aria-label="Filter by outcome" value={filters.outcome} onChange={(event) => setFilters({ ...filters, outcome: event.target.value })} className="rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white">
                <option value="">All outcomes</option>
                {Object.keys(outcomeStyle).map((outcome) => <option key={outcome} value={outcome}>{outcome.replace("_", " ")}</option>)}
              </select>
              <input aria-label="Filter by receipt or reference" value={filters.receipt} onChange={(event) => setFilters({ ...filters, receipt: event.target.value })} placeholder="Receipt or reference" className="rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500" />
              <input aria-label="Filter from time" type="datetime-local" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} className="rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white" />
              <input aria-label="Filter to time" type="datetime-local" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} className="rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white" />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">{loading ? "Loading action ledger…" : `${actions.length} action receipt${actions.length === 1 ? "" : "s"} visible`}</p>
              <button onClick={() => void exportEvidence()} className="inline-flex items-center gap-1.5 rounded border border-primary/50 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20">
                <Download className="h-3.5 w-3.5" /> Export review record
              </button>
            </div>
            {error && <p role="alert" className="mt-3 rounded border border-rose-900/70 bg-rose-950/30 p-2 text-xs text-rose-200">{error}</p>}

            <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="max-h-80 overflow-auto rounded border border-slate-800">
                {actions.length === 0 && !loading ? <p className="p-4 text-sm text-slate-500">No reviewable action receipts match these filters.</p> : actions.map((action) => (
                  <button key={action.rowId} onClick={() => setSelected(action)} className={`flex w-full items-center gap-3 border-b border-slate-800 p-3 text-left last:border-0 hover:bg-slate-900 ${selected?.rowId === action.rowId ? "bg-primary/10" : ""}`}>
                    {action.envelope.outcome === "executed" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> : action.envelope.outcome === "requested" || action.envelope.outcome === "allowed" ? <Clock3 className="h-4 w-4 shrink-0 text-amber-400" /> : <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-slate-200">{action.envelope.agent} · {action.envelope.actionType}</span>
                      <span className="block truncate text-[11px] text-slate-500">{action.envelope.target} · {formatTime(action.recordedAt)}</span>
                    </span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${outcomeStyle[action.envelope.outcome]}`}>{action.envelope.outcome}</span>
                  </button>
                ))}
              </div>

              <div className="rounded border border-slate-800 bg-slate-900/50 p-4 text-xs">
                {selected ? <>
                  <div className="flex items-center justify-between gap-2"><h3 className="font-bold text-white">Receipt #{selected.rowId}</h3><span className="text-slate-500">{selected.envelope.phase}</span></div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                    <dt className="text-slate-500">Actor</dt><dd className="truncate text-slate-200">{selected.envelope.actor}</dd>
                    <dt className="text-slate-500">Decision</dt><dd className="text-slate-200">{selected.envelope.decision}</dd>
                    <dt className="text-slate-500">Approval</dt><dd className="text-slate-200">{selected.envelope.approvalBoundary.required ? selected.envelope.approvalBoundary.satisfied ? `approved by ${selected.envelope.approvalBoundary.approver ?? "operator"}` : "explicit approval pending" : "not required"}</dd>
                    <dt className="text-slate-500">Action ID</dt><dd className="truncate font-mono text-[10px] text-slate-300">{selected.envelope.actionId}</dd>
                  </dl>
                  <div className="mt-3 border-t border-slate-800 pt-3">
                    <p className="font-semibold text-slate-300">Evidence & references</p>
                    <p className="mt-1 break-all font-mono text-[10px] text-slate-500">Request: {selected.envelope.requestId}</p>
                    {selected.envelope.replayOf && <p className="break-all font-mono text-[10px] text-amber-300">Replay of: {selected.envelope.replayOf}</p>}
                    {selected.envelope.receiptIds.map((id) => <p key={id} className="break-all font-mono text-[10px] text-slate-400">Receipt ref: {id}</p>)}
                    {selected.envelope.evidenceHashes.map((hash) => <p key={hash} className="break-all font-mono text-[10px] text-slate-500">sha256: {hash}</p>)}
                  </div>
                  {selected.envelope.actionType !== "nucleus.nc2.host-roundtrip" && selected.envelope.outcome === "requested" && selected.envelope.approvalBoundary.required && !selected.envelope.approvalBoundary.satisfied ? (
                    <button onClick={() => void approveSelected()} className="mt-3 rounded border border-amber-500/50 bg-amber-500/10 px-3 py-1.5 font-semibold text-amber-200 hover:bg-amber-500/20">
                      Approve this exact action
                    </button>
                  ) : null}
                  {approvalReference ? (
                    <button onClick={() => void navigator.clipboard?.writeText(approvalReference)} className="mt-3 flex w-full items-center gap-2 rounded border border-emerald-500/30 bg-emerald-500/10 p-2 text-left text-emerald-200">
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0"><span className="block font-semibold">Approval reference issued</span><span className="block truncate font-mono text-[10px]">{approvalReference}</span></span>
                    </button>
                  ) : null}
                </> : <div className="flex gap-2 text-slate-500"><ShieldAlert className="h-4 w-4" /> Select a receipt to inspect its approval, outcome, and evidence links.</div>}
              </div>
            </div>
            {chain?.errors?.length ? <p className="mt-3 text-xs text-amber-300">Verification detail: {chain.errors.join("; ")}</p> : null}
          </section>
          <PcmRoundTripOversight
            review={selected?.envelope.actionType === "nucleus.nc2.host-roundtrip"
              ? { id: selected.envelope.actionId, digest: selected.envelope.payloadHashes.pcmJob } : null}
            chainIntact={chain?.status === "intact" && chain.valid === true}
            onChanged={() => void refresh()}
          />
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-12">
        <div className="relative border-l border-slate-800 ml-4 pb-4">
          {steps.map((step, idx) => (
            <div key={step.id} className="mb-12 relative pl-8">
              {/* Step indicator node */}
              <div className={`absolute -left-[17px] top-0 w-8 h-8 rounded-full border border-slate-700 bg-slate-900 flex items-center justify-center`}>
                {step.icon}
              </div>

              <div className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-6 transition-colors hover:border-slate-700 hover:bg-slate-900/60">
                <h2 className="text-lg font-bold text-slate-100 mb-2 font-display">{step.title}</h2>
                <p className="text-sm text-slate-400 mb-6">{step.description}</p>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {step.links.map((link) => (
                    <Link 
                      key={link.path} 
                      href={link.path}
                      className="group flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-slate-950 hover:border-primary/50 hover:bg-primary/5 transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`text-slate-500 group-hover:text-primary transition-colors`}>
                          {link.icon}
                        </div>
                        <span className="text-sm font-medium text-slate-300 group-hover:text-primary-foreground transition-colors">
                          {link.name}
                        </span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-primary transition-transform group-hover:translate-x-1" />
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ))}
          
          {/* End cap */}
          <div className="absolute -left-[5px] bottom-0 w-2.5 h-2.5 rounded-full border border-slate-700 bg-slate-950" />
        </div>
      </div>
      <GovernanceFlowModal
        open={proofOpen}
        onClose={() => setProofOpen(false)}
      />
    </div>
  );
}
