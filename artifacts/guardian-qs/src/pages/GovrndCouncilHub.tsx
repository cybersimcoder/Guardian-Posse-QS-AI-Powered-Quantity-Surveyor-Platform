/**
 * Gov^rnd Council Hub — canonical council command center
 * GP-#2190–#2199 (FAM-GPCR) · GP-NP-130
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "wouter";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { useAuth } from "@/lib/authContext";
import { councilApiUrl, councilResponse, councilSources } from "@/lib/govrnd-council";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";
import {
  Shield, GitMerge, AlertTriangle, CheckCircle,
  Network, RefreshCw, Activity, Lock, BarChart3,
  ArrowRight, Zap, Eye,
} from "lucide-react";

const API = getApiBase();

interface Decision {
  id: number; agent_id: string; verdict: string;
  council_epoch: string | null; layers_affected: string[];
  ai_confidence: number; sta_signal_id: number | null;
  scm_change_id: number | null; fcc_command_id: string | null;
  crta_hash: string; dispatched_at: string | null; created_at: string;
}
interface Feedback {
  id: number; decision_id: number; source_layer: string;
  outcome: string; agent_id: string; verdict: string;
  crta_hash: string; recorded_at: string;
}
interface Bridge { family: string; status: string; count: number; }
interface Correlate {
  gov_decisions_7d: { verdict: string; n: number }[];
  sta_gov_signals_7d: number;
  svc_open_vulns: number;
  scm_pending_changes: number;
}
interface PendingOrder {
  id: number; node_id: string; change_summary: string;
  requested_by: string; status: string; requested_at: string;
}
interface AuditEntry {
  id: number; action: string; actor: string;
  decision_id: number | null; hmac: string; created_at: string;
}

type Tab = "overview" | "decisions" | "scm-gate" | "feedback" | "audit";

const VERDICT_CLS: Record<string, string> = {
  "approve":         "text-emerald-300 bg-emerald-500/15 border-emerald-500/40",
  "council-approve": "text-emerald-200 bg-emerald-500/15 border-emerald-500/50",
  "reject":          "text-red-300    bg-red-500/15    border-red-500/40",
  "escalate":        "text-orange-300 bg-orange-500/15 border-orange-500/40",
  "defer":           "text-amber-300  bg-amber-500/15  border-amber-500/40",
  "pending":         "text-slate-300  bg-slate-500/15  border-slate-500/30",
};
const OUTCOME_CLS: Record<string, string> = {
  mitigated: "text-emerald-300", closed:    "text-emerald-200",
  persisted: "text-amber-300",   worsened:  "text-red-300",
  escalated: "text-orange-300",  pending:   "text-slate-400",
};

function Badge({ v, map }: { v: string; map: Record<string, string> }) {
  return (
    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${map[v] ?? "text-slate-300 bg-slate-500/15 border-slate-500/30"}`}>
      {v}
    </span>
  );
}

function SectionHead({
  icon, title, why, accent = "fuchsia",
}: {
  icon: React.ReactNode; title: string; why: string; accent?: string;
}) {
  const bar: Record<string, string> = {
    fuchsia: "bg-fuchsia-500", violet: "bg-violet-500",
    blue: "bg-blue-500", emerald: "bg-emerald-500", amber: "bg-amber-500",
  };
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2.5 mb-1.5">
        <span className={`h-5 w-0.5 rounded-full ${bar[accent] ?? bar.fuchsia}`} />
        <span className="text-slate-300">{icon}</span>
        <span className="text-sm font-semibold text-white">{title}</span>
      </div>
      <p className="text-xs text-slate-400 ml-3 leading-relaxed">{why}</p>
    </div>
  );
}

const GOV_LINKS = [
  { label: "Gov Agent Chain",     path: "/gov-agent-chain",         desc: "Review recorded agent proposals and votes",     color: "fuchsia", icon: <GitMerge size={14}/> },
  { label: "AI Governor",         path: "/ai-governer",             desc: "Review project policies, authority and recorded decisions",     color: "violet",  icon: <Shield size={14}/> },
  { label: "Hive Mind",           path: "/govrnd-hive-mind",        desc: "Review reported agent observations and drift",   color: "blue",    icon: <Network size={14}/> },
  { label: "Cross-Chain",         path: "/govrnd-cross-chain",      desc: "Compare cross-chain records; shared bindings require verification",     color: "cyan",    icon: <Lock size={14}/> },
  { label: "Threat Analytics",    path: "/sovereign-threat",        desc: "Real-time threat signals correlated across your Pi fleet",         color: "orange",  icon: <AlertTriangle size={14}/> },
  { label: "Vulnerability Chain", path: "/sovereign-vulnerability", desc: "CVE lifecycle from discovery to patch attestation",                color: "red",     icon: <Zap size={14}/> },
  { label: "Config Management",   path: "/sovereign-config",        desc: "HMAC-sealed baselines — unauthorized changes trigger instant alert", color: "emerald", icon: <Activity size={14}/> },
];

const LINK_COLORS: Record<string, string> = {
  fuchsia: "border-fuchsia-500/40 hover:border-fuchsia-400/70 hover:bg-fuchsia-500/5",
  violet:  "border-violet-500/40  hover:border-violet-400/70  hover:bg-violet-500/5",
  blue:    "border-blue-500/40    hover:border-blue-400/70    hover:bg-blue-500/5",
  cyan:    "border-cyan-500/40    hover:border-cyan-400/70    hover:bg-cyan-500/5",
  orange:  "border-orange-500/40  hover:border-orange-400/70  hover:bg-orange-500/5",
  red:     "border-red-500/40     hover:border-red-400/70     hover:bg-red-500/5",
  emerald: "border-emerald-500/40 hover:border-emerald-400/70 hover:bg-emerald-500/5",
};
const LINK_TEXT: Record<string, string> = {
  fuchsia: "text-fuchsia-400", violet: "text-violet-400", blue: "text-blue-400",
  cyan: "text-cyan-400", orange: "text-orange-400", red: "text-red-400", emerald: "text-emerald-400",
};

export default function GovrndCouncilHub() {
  const auth = useAuth();
  const clerkUserId = auth.authSource === "clerk" ? auth.userId : null;
  const [tab, setTab] = useState<Tab>("overview");

  const [bridges,   setBridges]   = useState<Bridge[]>([]);
  const [correlate, setCorrelate] = useState<Correlate | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [feedback,  setFeedback]  = useState<Feedback[]>([]);
  const [pending,   setPending]   = useState<PendingOrder[]>([]);
  const [audit,     setAudit]     = useState<AuditEntry[]>([]);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const readController = useRef<AbortController | null>(null);
  const actionController = useRef<AbortController | null>(null);

  const [dForm, setDForm] = useState({
    agent_id: "GGAC", verdict: "approve", council_epoch: "",
    rationale: "", ai_confidence: "0.9",
  });
  const [dMsg, setDMsg] = useState<string | null>(null);
  const [gForm, setGForm] = useState({ change_id: "", verdict: "approve", rationale: "" });
  const [gMsg,  setGMsg]  = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, init?: RequestInit) => {
      if (!auth.isLoaded || !auth.isSignedIn || auth.apiSessionStatus !== "ready" || !auth.userId) {
        return Promise.reject(Error("Verified API session required"));
      }
      return hubFetch(url, init ?? {}, clerkUserId);
    },
    [clerkUserId, auth.userId, auth.authSource, auth.isLoaded, auth.isSignedIn, auth.apiSessionStatus],
  );

  const loadAll = useCallback(async () => {
    readController.current?.abort();
    const controller = new AbortController();
    readController.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setLoading(true); setError(null);
    setBridges([]); setCorrelate(null); setDecisions([]); setFeedback([]); setPending([]); setAudit([]);
    try {
      const errors: string[] = [];
      await Promise.all(Object.entries(councilSources).map(async ([name, spec]) => {
        try {
          const raw = await councilResponse(await doFetch(councilApiUrl(API, spec.path), { signal: controller.signal }));
          const value = spec.schema.parse(raw);
          if (controller.signal.aborted) return;
          if ("bridges" in value) setBridges(value.bridges);
          else if ("gov_decisions_7d" in value) setCorrelate(value);
          else if ("decisions" in value) setDecisions(value.decisions);
          else if ("feedback" in value) setFeedback(value.feedback);
          else if ("change_orders" in value) setPending(value.change_orders);
          else if ("audit" in value) setAudit(value.audit);
        } catch (e) {
          errors.push(`${name}: ${e instanceof Error && /HTTP \d{3}/.test(e.message) ? e.message : "source unavailable or invalid"}`);
        }
      }));
      if (readController.current === controller) {
        setError(controller.signal.aborted ? "Council read timed out; partial reads are not a complete snapshot." : errors.length ? errors.join(" · ") : null);
      }
    } finally {
      clearTimeout(timeout);
      if (readController.current === controller) setLoading(false);
    }
  }, [doFetch]);

  useEffect(() => {
    setDMsg(null); setGMsg(null); setBusy(false);
    void loadAll();
    const poll = setInterval(() => void loadAll(), 30000);
    return () => {
      clearInterval(poll);
      readController.current?.abort();
      readController.current = null;
      actionController.current?.abort();
      actionController.current = null;
    };
  }, [loadAll]);

  const mutate = async (path: string, body: unknown, message: (value: string) => void) => {
    if (actionController.current) return;
    const controller = new AbortController();
    actionController.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setBusy(true); message("");
    try {
      const raw = await councilResponse(await doFetch(councilApiUrl(API, path), {
        method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }));
      if (controller.signal.aborted) throw Error("Action confirmation timed out; outcome unknown. Review audit evidence before retrying.");
      message(raw && typeof raw === "object" && "message" in raw && typeof raw.message === "string"
        ? raw.message : "API accepted the request; independently review its recorded outcome.");
      await loadAll();
    } catch (e) {
      if (actionController.current === controller) message(controller.signal.aborted
        ? "Action confirmation timed out; outcome unknown. Review audit evidence before retrying."
        : `Action not confirmed: ${e instanceof Error ? e.message : "request failed"}. Review audit evidence before retrying.`);
    } finally {
      clearTimeout(timeout);
      if (actionController.current === controller) { actionController.current = null; setBusy(false); }
    }
  };

  const registerDecision = async () => {
    const confidence = Number(dForm.ai_confidence);
    if (!dForm.agent_id.trim() || !dForm.rationale.trim() || !dForm.ai_confidence.trim() ||
        !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      setDMsg("Agent, rationale and a confidence from 0 to 1 are required."); return;
    }
    await mutate("/gpcr/decision", { ...dForm, ai_confidence: confidence }, setDMsg);
  };

  const councilVote = async () => {
    const id = Number(gForm.change_id);
    if (!/^[1-9]\d*$/.test(gForm.change_id) || !Number.isSafeInteger(id) || !gForm.rationale.trim()) {
      setGMsg("A positive integer change ID and rationale are required."); return;
    }
    await mutate(`/gpcr/scm-gate/${id}`, { verdict: gForm.verdict, rationale: gForm.rationale, agent_id: "GGAC" }, setGMsg);
  };

  const dispatch = async (id: number) => {
    await mutate(`/gpcr/decisions/${id}/dispatch`, {}, setDMsg);
  };

  const TABS: { id: Tab; label: string; badge?: number }[] = [
    { id: "overview",  label: "Overview" },
    { id: "decisions", label: "Decisions",  badge: decisions.filter(d => !d.dispatched_at).length },
    { id: "scm-gate",  label: "SCM Gate",   badge: pending.length },
    { id: "feedback",  label: "Feedback",   badge: feedback.filter(f => f.outcome === "worsened").length },
    { id: "audit",     label: "Audit" },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Gov^rnd Council"
        adminEmail={auth.userEmail ?? undefined}
        getData={() => [
          { title: "Gov^rnd Council Summary", rows: [
            { label: "Bridge Records", value: (bridges ?? []).length },
            { label: "Correlations", value: correlate?.gov_decisions_7d.length ?? 0 },
            { label: "Council Decisions", value: (decisions ?? []).length },
            { label: "Feedback Items", value: (feedback ?? []).length },
            { label: "Pending Items", value: (pending ?? []).length },
            { label: "Audit Entries", value: (audit ?? []).length },
            { label: "Active Tab", value: tab },
          ]},
          { title: "Last Actions", rows: [
            { label: "Decision Msg", value: dMsg ?? "—" },
            { label: "Feedback Msg", value: gMsg ?? "—" },
          ]},
        ]}
      />

      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div className="mb-7">
        <div className="flex items-center gap-2 mb-2">
          <span className="h-2 w-2 rounded-full bg-fuchsia-500 animate-pulse" />
          <span className="text-[10px] font-mono text-fuchsia-400 tracking-widest uppercase">
            Gov^rnd Council Hub · FAM-GPCR · GP-#2190–#2199 · GP-NP-130
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-2">Gov^rnd Council</h1>
        <p className="text-base text-slate-200 font-medium max-w-2xl mb-2">
          Guardian Posse · AI Governance — council review, recorded decisions and source checks.
        </p>
        <p className="text-sm text-slate-400 max-w-2xl mb-4 leading-relaxed">
          A connected bridge means its database query succeeded, not that an operation was delivered,
          approved or independently verified. Dispatch is an explicit privileged request; review its
          recorded outcome before treating a downstream action as complete. Regulatory references below
          are candidate mappings, not approved project requirements or compliance findings.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "NIST AI RMF GOVERN 1.1", color: "fuchsia" },
            { label: "NIST AI RMF MANAGE 2.2", color: "fuchsia" },
            { label: "EU AI Act Art. 14",        color: "blue" },
            { label: "NIST CA-7",               color: "slate" },
            { label: "CMMC CA.L2-3.12.3",       color: "slate" },
          ].map(r => (
            <span key={r.label}
              className={`text-[10px] font-mono px-2 py-0.5 rounded border
                ${r.color === "fuchsia" ? "bg-fuchsia-500/10 border-fuchsia-500/30 text-fuchsia-300"
                  : r.color === "violet" ? "bg-violet-500/10 border-violet-500/30 text-violet-300"
                  : r.color === "blue"   ? "bg-blue-500/10   border-blue-500/30   text-blue-300"
                  : "bg-[#0e0e18] border-[#2a2a3a] text-slate-400"}`}>
              {r.label}
            </span>
          ))}
        </div>
      </div>

      {/* ── Tabs ─────────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-1 mb-5 border-b border-[#1e1e2e] pb-2">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium rounded-t transition-colors flex items-center gap-1.5
              ${tab === t.id
                ? "bg-[#161620] text-white border-b-2 border-fuchsia-500"
                : "text-slate-400 hover:text-slate-200 hover:bg-[#12121c]"}`}>
            {t.label}
            {t.badge !== undefined && t.badge > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9px] bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">{t.badge}</span>
            )}
          </button>
        ))}
        <button onClick={loadAll} disabled={loading}
          className="ml-auto flex items-center gap-1.5 px-3 py-2 text-xs text-slate-400 hover:text-slate-200 disabled:opacity-40 transition-colors">
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {dMsg && <p role="status" className="mb-4 rounded border border-fuchsia-800 p-3 text-sm text-slate-200">{dMsg}</p>}
      {gMsg && <p role="status" className="mb-4 rounded border border-violet-800 p-3 text-sm text-slate-200">{gMsg}</p>}
      {error && (
        <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
          ⚠ {error}
        </div>
      )}

      {/* ══ OVERVIEW ═══════════════════════════════════════════════════════════ */}
      {tab === "overview" && (
        <div className="space-y-6">

          {/* KPI Row */}
          {correlate && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Council Decisions",   v: decisions.length,             sub: "CRTA-sealed verdicts",   accent: "fuchsia", icon: <Shield size={16}/> },
                { label: "Gov Signals to STA",  v: correlate.sta_gov_signals_7d, sub: "7-day threat fan-out",   accent: "blue",    icon: <Activity size={16}/> },
                { label: "Open Vulnerabilities",v: correlate.svc_open_vulns,     sub: "awaiting remediation",   accent: "orange",  icon: <AlertTriangle size={16}/> },
                { label: "Config Changes Queued",v: correlate.scm_pending_changes,sub: "awaiting council vote", accent: "violet",  icon: <GitMerge size={16}/> },
              ].map(k => (
                <div key={k.label} className={`bg-[#161620] border border-[#2a2a3a] rounded-xl p-4 hover:border-${k.accent}-500/30 transition-colors`}>
                  <div className={`text-${k.accent}-400 mb-2`}>{k.icon}</div>
                  <div className={`text-2xl font-bold font-mono text-${k.accent}-300`}>{k.v}</div>
                  <div className="text-xs text-slate-300 font-medium mt-1">{k.label}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{k.sub}</div>
                </div>
              ))}
            </div>
          )}

          <Link href="/hub-governance" className="inline-block text-xs text-cyan-300 underline">Operator View · Nucleus, codebooks, VeriGate and requirement checkpoints</Link>
          {/* Chain Connection Status */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <SectionHead
              icon={<Network size={15}/>}
              title="Chain Connection Status"
              why="Shows whether each sovereignty chain is reachable and how many records it holds. If a chain goes offline, decisions stop propagating — a broken link here is your earliest warning."
            />
            {bridges.length === 0 && loading && (
              <div className="text-slate-500 text-sm">Polling chains…</div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {bridges.map(b => (
                <div key={b.family}
                  className={`flex items-center gap-3 rounded-lg px-3 py-3 border transition-colors
                    ${b.status === "connected"
                      ? "bg-emerald-500/5 border-emerald-500/25 hover:border-emerald-500/50"
                      : "bg-red-500/5 border-red-500/25 hover:border-red-500/40"}`}>
                  <span className={`h-2.5 w-2.5 rounded-full flex-shrink-0 ${b.status === "connected" ? "bg-emerald-400 shadow-[0_0_6px_#34d399]" : "bg-red-400"}`} />
                  <div>
                    <div className="text-xs font-semibold text-slate-200">FAM-{b.family}</div>
                    <div className="text-xs text-slate-300 mt-0.5">{b.count.toLocaleString()} records</div>
                  </div>
                </div>
              ))}
              {bridges.length === 0 && !loading && (
                <div className="col-span-4 text-slate-500 text-xs text-center py-4">
                  Bridge source unavailable or not yet read. No connection or empty-ledger result is inferred.
                </div>
              )}
            </div>
          </div>

          {/* Register a Decision */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <SectionHead
              icon={<CheckCircle size={15}/>}
              title="Register a Council Decision"
              why="Every action your AI agents take should be logged here. Once registered, the decision is cryptographically sealed, broadcast to threat analytics, and — if it touches config — held pending SCM approval. This is how you prove governance to auditors without lifting a finger."
              accent="emerald"
            />
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-3">
              <select value={dForm.agent_id} onChange={e => setDForm(f => ({ ...f, agent_id: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-fuchsia-500/50 focus:outline-none">
                {["GGAD","GGAV","GGAW","GGAM","GGAH","GGAC","GGAP","GGASD"].map(a => <option key={a}>{a}</option>)}
              </select>
              <select value={dForm.verdict} onChange={e => setDForm(f => ({ ...f, verdict: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-fuchsia-500/50 focus:outline-none">
                {["approve","council-approve","reject","escalate","defer","pending"].map(v => <option key={v}>{v}</option>)}
              </select>
              <input value={dForm.council_epoch} onChange={e => setDForm(f => ({ ...f, council_epoch: e.target.value }))}
                placeholder="epoch (optional)"
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-fuchsia-500/50 focus:outline-none" />
              <input value={dForm.ai_confidence} onChange={e => setDForm(f => ({ ...f, ai_confidence: e.target.value }))}
                placeholder="confidence 0–1"
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-fuchsia-500/50 focus:outline-none" />
              <input value={dForm.rationale} onChange={e => setDForm(f => ({ ...f, rationale: e.target.value }))}
                placeholder="rationale"
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-fuchsia-500/50 focus:outline-none" />
            </div>
            <button onClick={registerDecision} disabled={busy}
              className="px-5 py-2.5 text-sm font-semibold bg-fuchsia-600/20 border border-fuchsia-500/50 text-fuchsia-300 rounded-xl hover:bg-fuchsia-600/30 hover:border-fuchsia-400/70 transition-colors">
              Register Decision →
            </button>
          </div>

          {/* Gov^rnd Network */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <SectionHead
              icon={<BarChart3 size={15}/>}
              title="Gov^rnd Network"
              why="Each link below is a live governance chain. They all report into this council. Click into any one to see its current posture, submit actions, or review its sealed audit log."
              accent="violet"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {GOV_LINKS.map(l => (
                <Link key={l.path} href={l.path}
                  className={`bg-[#0d0d17] border rounded-xl p-3.5 transition-all block group ${LINK_COLORS[l.color] ?? LINK_COLORS.fuchsia}`}>
                  <div className={`mb-2 ${LINK_TEXT[l.color] ?? "text-fuchsia-400"}`}>{l.icon}</div>
                  <div className="text-sm font-semibold text-slate-100 group-hover:text-white mb-1">{l.label}</div>
                  <div className="text-[11px] text-slate-400 leading-relaxed">{l.desc}</div>
                  <div className={`mt-2 text-[10px] ${LINK_TEXT[l.color] ?? "text-fuchsia-400"} flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity`}>
                    Open <ArrowRight size={10}/>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ══ DECISIONS ══════════════════════════════════════════════════════════ */}
      {tab === "decisions" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <SectionHead
              icon={<CheckCircle size={15}/>}
              title="Council Decisions"
              why="Every row here is a CRTA-sealed agent verdict. Undispatched decisions (those without a ✓ in the FCC column) are still queued — click 'Dispatch' to fan them out to the fleet."
            />
          </div>
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-[#2a2a3a] bg-[#0e0e18]/60">
                  {["ID","Agent","Verdict","Epoch","Layers","Confidence","STA Signal","FCC Dispatched","CRTA","Actions"].map(h => (
                    <th key={h} className="text-left px-3 py-2.5 text-slate-300 font-semibold text-[11px]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {decisions.map(d => (
                  <tr key={d.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/60 transition-colors">
                    <td className="px-3 py-2.5 text-slate-400">{d.id}</td>
                    <td className="px-3 py-2.5 text-fuchsia-300 font-mono font-semibold">{d.agent_id}</td>
                    <td className="px-3 py-2.5"><Badge v={d.verdict} map={VERDICT_CLS} /></td>
                    <td className="px-3 py-2.5 text-slate-400">{d.council_epoch ?? "—"}</td>
                    <td className="px-3 py-2.5 text-slate-400">{(d.layers_affected as unknown as string[]).join(", ") || "—"}</td>
                    <td className="px-3 py-2.5 text-slate-300">{(d.ai_confidence * 100).toFixed(0)}%</td>
                    <td className="px-3 py-2.5">{d.sta_signal_id ? <span className="text-emerald-300">#{d.sta_signal_id}</span> : <span className="text-slate-500">—</span>}</td>
                    <td className="px-3 py-2.5">{d.dispatched_at ? <span className="text-emerald-300 font-bold">✓</span> : <span className="text-slate-500">—</span>}</td>
                    <td className="px-3 py-2.5 text-slate-400 text-[9px] truncate max-w-[50px]" title={d.crta_hash}>{d.crta_hash.slice(0,10)}…</td>
                    <td className="px-3 py-2.5">
                      {!d.dispatched_at && (
                        <button onClick={() => dispatch(d.id)} disabled={busy}
                          className="text-[11px] text-fuchsia-300 hover:text-fuchsia-200 font-semibold border border-fuchsia-500/30 px-2 py-0.5 rounded hover:bg-fuchsia-500/10 transition-colors">
                          Dispatch →
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!decisions.length && (
                  <tr><td colSpan={10} className="px-3 py-8 text-slate-400 text-center text-sm">
                    No decisions yet — register one in the Overview tab
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ SCM GATE ═══════════════════════════════════════════════════════════ */}
      {tab === "scm-gate" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-violet-500/30 rounded-xl p-5">
            <SectionHead
              icon={<Lock size={15}/>}
              title="Configuration Change Council Gate"
              why="Before any Pi node configuration can change, the council must approve it here. This prevents unauthorized configuration drift — the #1 cause of silent security regressions in distributed fleets. Your approval is CRTA-sealed and becomes the audit record that proves the change was governed."
              accent="violet"
            />
            <div className="grid grid-cols-3 gap-3 mb-3">
              <input value={gForm.change_id} onChange={e => setGForm(f => ({ ...f, change_id: e.target.value }))}
                placeholder="SCM change order ID"
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-violet-500/50 focus:outline-none" />
              <select value={gForm.verdict} onChange={e => setGForm(f => ({ ...f, verdict: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-violet-500/50 focus:outline-none">
                <option value="approve">Approve</option>
                <option value="reject">Reject</option>
              </select>
              <input value={gForm.rationale} onChange={e => setGForm(f => ({ ...f, rationale: e.target.value }))}
                placeholder="rationale (required for audit)"
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:border-violet-500/50 focus:outline-none" />
            </div>
            <button onClick={councilVote} disabled={busy}
              className="px-5 py-2.5 text-sm font-semibold bg-violet-600/20 border border-violet-500/50 text-violet-300 rounded-xl hover:bg-violet-600/30 hover:border-violet-400/70 transition-colors">
              Submit Council Verdict →
            </button>
          </div>

          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#2a2a3a] flex items-center gap-2">
              <span className="h-4 w-0.5 rounded-full bg-violet-500"/>
              <span className="text-sm font-semibold text-white">Pending Change Orders</span>
              {pending.length > 0 && (
                <span className="ml-1 text-xs px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300">{pending.length} waiting</span>
              )}
            </div>
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-[#2a2a3a] bg-[#0e0e18]/60">
                  {["ID","Node","Summary","Requested By","Status","Requested"].map(h => (
                    <th key={h} className="text-left px-3 py-2.5 text-slate-300 font-semibold text-[11px]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pending.map(o => (
                  <tr key={o.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/60">
                    <td className="px-3 py-2.5 text-slate-400">{o.id}</td>
                    <td className="px-3 py-2.5 text-slate-200 truncate">{o.node_id}</td>
                    <td className="px-3 py-2.5 text-slate-400 truncate max-w-[150px]">{o.change_summary}</td>
                    <td className="px-3 py-2.5 text-slate-400">{o.requested_by}</td>
                    <td className="px-3 py-2.5"><span className="text-amber-300 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30">{o.status}</span></td>
                    <td className="px-3 py-2.5 text-slate-400">{new Date(o.requested_at).toLocaleDateString()}</td>
                  </tr>
                ))}
                {!pending.length && (
                  <tr><td colSpan={6} className="px-3 py-8 text-slate-400 text-center text-sm">
                    No pending change orders — all configs are council-approved ✓
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ FEEDBACK ═══════════════════════════════════════════════════════════ */}
      {tab === "feedback" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <SectionHead
              icon={<Eye size={15}/>}
              title="Operational Feedback Loop"
              why="After a decision dispatches, the operational chain reports back whether it helped. 'Mitigated' means the threat resolved. 'Worsened' means you need to escalate. This feedback is what makes your governance adaptive — not just a compliance checkbox."
              accent="blue"
            />
          </div>
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-[#2a2a3a] bg-[#0e0e18]/60">
                  {["ID","Decision","Agent","Verdict","Layer","Outcome","CRTA","Recorded"].map(h => (
                    <th key={h} className="text-left px-3 py-2.5 text-slate-300 font-semibold text-[11px]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {feedback.map(f => (
                  <tr key={f.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/60">
                    <td className="px-3 py-2.5 text-slate-400">{f.id}</td>
                    <td className="px-3 py-2.5 text-slate-300">#{f.decision_id}</td>
                    <td className="px-3 py-2.5 text-fuchsia-300 font-semibold">{f.agent_id}</td>
                    <td className="px-3 py-2.5"><Badge v={f.verdict} map={VERDICT_CLS} /></td>
                    <td className="px-3 py-2.5 text-slate-400">{f.source_layer}</td>
                    <td className={`px-3 py-2.5 font-semibold ${OUTCOME_CLS[f.outcome] ?? "text-slate-400"}`}>{f.outcome}</td>
                    <td className="px-3 py-2.5 text-slate-400 text-[9px]" title={f.crta_hash}>{f.crta_hash.slice(0,10)}…</td>
                    <td className="px-3 py-2.5 text-slate-400">{new Date(f.recorded_at).toLocaleString()}</td>
                  </tr>
                ))}
                {!feedback.length && (
                  <tr><td colSpan={8} className="px-3 py-8 text-slate-400 text-center text-sm">
                    No feedback received yet — decisions will report back here after dispatch
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ AUDIT ══════════════════════════════════════════════════════════════ */}
      {tab === "audit" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <SectionHead
              icon={<Lock size={15}/>}
              title="Tamper-Evident Audit Log"
              why="Every action taken in this council — every registration, dispatch, or vote — is recorded here with an HMAC-SHA256 seal. If anyone ever asks 'what happened and when', this log is your answer. It cannot be altered without breaking the HMAC chain."
              accent="amber"
            />
          </div>
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-[#2a2a3a] bg-[#0e0e18]/60">
                  {["ID","Action","Actor","Decision","HMAC","When"].map(h => (
                    <th key={h} className="text-left px-3 py-2.5 text-slate-300 font-semibold text-[11px]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {audit.map(a => (
                  <tr key={a.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/60">
                    <td className="px-3 py-2.5 text-slate-400">{a.id}</td>
                    <td className="px-3 py-2.5 text-slate-200 font-semibold">{a.action}</td>
                    <td className="px-3 py-2.5 text-slate-300">{a.actor}</td>
                    <td className="px-3 py-2.5 text-slate-400">{a.decision_id ?? "—"}</td>
                    <td className="px-3 py-2.5 text-slate-400 text-[9px] truncate" title={a.hmac}>{a.hmac.slice(0,12)}…</td>
                    <td className="px-3 py-2.5 text-slate-400">{new Date(a.created_at).toLocaleTimeString()}</td>
                  </tr>
                ))}
                {!audit.length && (
                  <tr><td colSpan={6} className="px-3 py-8 text-slate-400 text-center text-sm">
                    No audit entries yet — actions will appear here as they happen
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
