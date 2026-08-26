/**
 * FAM-CAC — Compliance Automation & Control Suite
 * GP-#2335–#2344 · GP-NP-142
 *
 * End-to-end compliance data flow orchestration with cryptographic control gates,
 * multi-system connection mesh, and automated remediation dispatch.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const API = getApiBase();
const A = (p: string) => `${API}/api/cac${p}`;

// ── Types ─────────────────────────────────────────────────────────────────────

interface CacSpec {
  protocol: string; version: string; family: string; invention: string; patent: string;
  modules: { id: string; gp: string; name: string; route: string }[];
  triggerTypes: string[]; targetSystems: string[]; frameworks: string[];
  gatePolicy: { auto_pass_below: number; require_human_above: number; description: string };
}

interface Trigger {
  id: number; trigger_type: string; source: string; severity: string;
  status: string; crta_tag: string; fired_at: string;
}

interface GateEntry {
  id: number; trigger_id: number | null; action_intent: string; action_target: string;
  risk_score: number; decision: string | null; decided_by: string | null;
  crta_tag: string; proposed_at: string; decided_at: string | null;
}

interface Connection {
  id: number; name: string; system_type: string; posture_score: number;
  last_ping_ok: boolean; compliance_tags: string[]; active: boolean; registered_at: string;
}

interface LedgerEntry {
  id: number; control_id: string; framework: string; assertion: string;
  evidence_ref: string | null; asserted_by: string; crta_tag: string; asserted_at: string;
}

interface Remediation {
  id: number; action_type: string; target_system: string; priority: string;
  status: string; sla_minutes: number; dispatched_at: string | null; crta_tag: string;
}

interface Reconciliation {
  id: number; connections_scanned: number; drift_events: number; posture_score: number;
  discrepancies: { type: string; detail: string; severity: string }[];
  crta_tag: string; ran_at: string;
}

interface AuditRow {
  id: number; event: string; module: string; detail: Record<string, unknown>;
  prev_crta: string | null; crta_tag: string; created_at: string;
}

interface ConvergenceReport {
  module: string; gp: string; patent: string; generatedAt: string;
  posture_score: number; drift_events: number;
  connections: { total: number; healthy: number };
  trigger_summary: Record<string, number>;
  gate_summary: Record<string, number>;
  flow_summary: Record<string, number>;
  ledger_by_framework: Record<string, Record<string, number>>;
  remediation_summary: Record<string, number>;
  total_audit_events: number;
  crta_tag: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url, { credentials: "include" });
  const j = await r.json();
  if (!j.ok && r.status !== 200) throw new Error(j.error ?? "API error");
  return j;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok && r.status !== 200) throw new Error(j.error ?? "API error");
  return j;
}

const SEV_COLOR: Record<string, string> = {
  critical: "bg-red-500/15 text-red-300 border-red-500/30",
  high:     "bg-orange-500/15 text-orange-300 border-orange-500/30",
  medium:   "bg-yellow-500/15 text-yellow-300 border-yellow-500/30",
  low:      "bg-slate-500/15 text-slate-300 border-slate-500/30",
};

const STATUS_COLOR: Record<string, string> = {
  fired:       "bg-yellow-500/15 text-yellow-300",
  routed:      "bg-blue-500/15 text-blue-300",
  dispatched:  "bg-indigo-500/15 text-indigo-300",
  resolved:    "bg-green-500/15 text-green-300",
  pass:        "bg-green-500/15 text-green-300",
  fail:        "bg-red-500/15 text-red-300",
  na:          "bg-slate-500/15 text-slate-300",
  queued:      "bg-slate-500/15 text-slate-300",
  complete:    "bg-green-500/15 text-green-300",
  running:     "bg-blue-500/15 text-blue-300",
  failed:      "bg-red-500/15 text-red-300",
  auto_pass:   "bg-green-500/15 text-green-300",
  human_pass:  "bg-teal-500/15 text-teal-300",
  human_fail:  "bg-red-500/15 text-red-300",
};

const SYS_ICON: Record<string, string> = {
  m365:        "𝕄",
  zapier:      "⚡",
  twilio:      "📱",
  cmms:        "🔧",
  cmmc_portal: "🛡",
  slack:       "💬",
  email:       "✉",
  api:         "🔌",
  custom:      "⚙",
};

function badge(val: string) {
  return (STATUS_COLOR[val] ?? "bg-slate-500/15 text-slate-300") + " inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border border-white/10";
}

function ts(v: string) {
  return new Date(v).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function crta(tag: string) {
  return <span className="font-mono text-[9px] text-slate-500 break-all">{tag?.slice(0, 28)}…</span>;
}

// ═════════════════════════════════════════════════════════════════════════════

export default function ComplianceAutomation() {
  const [tab, setTab] = useState<
    "overview" | "triggers" | "gate" | "flow" | "connections" | "ledger" | "remediation" | "reconcile" | "audit" | "report"
  >("overview");

  const [spec, setSpec] = useState<CacSpec | null>(null);
  const [triggers, setTriggers] = useState<Trigger[]>([]);
  const [pendingGate, setPendingGate] = useState<GateEntry[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [remediation, setRemediation] = useState<Remediation[]>([]);
  const [recons, setRecons] = useState<Reconciliation[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [report, setReport] = useState<ConvergenceReport | null>(null);

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [lastCrta, setLastCrta] = useState<string | null>(null);

  // Fire trigger form
  const [ft, setFt] = useState({ trigger_type: "drift", source: "lsoa-agent", severity: "high", payload_json: "" });
  // Gate decide form
  const [gd, setGd] = useState({ gateId: "", decision: "human_pass", decided_by: "", notes: "" });
  // Flow run form
  const [fr, setFr] = useState({ flow_name: "drift-to-evidence", context_json: "" });
  // Control assertion form
  const [ca, setCa] = useState({ control_id: "AC-2", framework: "nist", assertion: "pass", evidence_ref: "", asserted_by: "" });
  // Remediation form
  const [rd, setRd] = useState({ action_type: "teams_alert", target_system: "m365", priority: "high", sla_minutes: "480", payload_json: "" });

  const flash = (text: string, ok = true) => { setMsg({ text, ok }); setTimeout(() => setMsg(null), 5000); };

  const load = useCallback(async () => {
    try {
      const [s, t, g, c, l, r, rc, a] = await Promise.all([
        get<{ spec: CacSpec }>(A("/spec")),
        get<{ triggers: Trigger[] }>(A("/triggers")),
        get<{ queue: GateEntry[] }>(A("/control-gate/queue")),
        get<{ connections: Connection[] }>(A("/connections")),
        get<{ ledger: LedgerEntry[] }>(A("/ledger")),
        get<{ queue: Remediation[] }>(A("/remediation")),
        get<{ history: Reconciliation[] }>(A("/reconcile/history")),
        get<{ audit: AuditRow[] }>(A("/audit?limit=50")),
      ]);
      setSpec(s.spec);
      setTriggers(t.triggers ?? []);
      setPendingGate(g.queue ?? []);
      setConnections(c.connections ?? []);
      setLedger(l.ledger ?? []);
      setRemediation(r.queue ?? []);
      setRecons(rc.history ?? []);
      setAudit(a.audit ?? []);
    } catch (e: any) { flash(e.message, false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function doFireTrigger() {
    setLoading(true);
    try {
      let payload = {};
      try { payload = ft.payload_json ? JSON.parse(ft.payload_json) : {}; } catch { flash("Invalid JSON in payload", false); return; }
      const r = await post<{ triggerId: number; crta_tag: string }>(A("/triggers/fire"), { ...ft, payload });
      setLastCrta(r.crta_tag);
      flash(`CACA ✓ Trigger #${r.triggerId} fired · ${r.crta_tag.slice(0, 24)}…`);
      await load();
    } catch (e: any) { flash(e.message, false); } finally { setLoading(false); }
  }

  async function doGateDecide() {
    setLoading(true);
    try {
      const r = await post<{ crta_tag: string }>(A(`/control-gate/${gd.gateId}/decide`), { decision: gd.decision, decided_by: gd.decided_by, notes: gd.notes });
      setLastCrta(r.crta_tag);
      flash(`CACB ✓ Gate #${gd.gateId} decided: ${gd.decision}`);
      await load();
    } catch (e: any) { flash(e.message, false); } finally { setLoading(false); }
  }

  async function doRunFlow() {
    setLoading(true);
    try {
      const r = await post<{ flowRunId: number; crta_tag: string; hops: unknown[] }>(A("/flow/run"), { flow_name: fr.flow_name });
      setLastCrta(r.crta_tag);
      flash(`CACC ✓ Flow #${r.flowRunId} complete — ${r.hops.length} hops sealed`);
    } catch (e: any) { flash(e.message, false); } finally { setLoading(false); }
  }

  async function doAssertControl() {
    setLoading(true);
    try {
      const r = await post<{ ledgerId: number; crta_tag: string }>(A("/ledger"), ca);
      setLastCrta(r.crta_tag);
      flash(`CACF ✓ Control ${ca.control_id} / ${ca.framework} → ${ca.assertion} · Ledger #${r.ledgerId}`);
      await load();
    } catch (e: any) { flash(e.message, false); } finally { setLoading(false); }
  }

  async function doDispatchRemediation() {
    setLoading(true);
    try {
      let payload = {};
      try { payload = rd.payload_json ? JSON.parse(rd.payload_json) : {}; } catch { flash("Invalid JSON in payload", false); return; }
      const r = await post<{ remediationId: number; crta_tag: string }>(A("/remediation/dispatch"), { ...rd, sla_minutes: Number(rd.sla_minutes), payload });
      setLastCrta(r.crta_tag);
      flash(`CACG ✓ Remediation #${r.remediationId} dispatched → ${rd.target_system}`);
      await load();
    } catch (e: any) { flash(e.message, false); } finally { setLoading(false); }
  }

  async function doReconcile() {
    setLoading(true);
    try {
      const r = await post<{ reconId: number; posture_score: number; drift_events: number; crta_tag: string }>(A("/reconcile"), {});
      setLastCrta(r.crta_tag);
      flash(`CACH ✓ Reconciliation #${r.reconId}: posture=${r.posture_score}, drift=${r.drift_events}`);
      await load();
    } catch (e: any) { flash(e.message, false); } finally { setLoading(false); }
  }

  async function doLoadReport() {
    setLoading(true);
    try {
      const r = await get<{ report: ConvergenceReport }>(A("/convergence-report"));
      setReport(r.report);
      setLastCrta(r.report.crta_tag);
    } catch (e: any) { flash(e.message, false); } finally { setLoading(false); }
  }

  const TABS = [
    { id: "overview",     label: "Overview" },
    { id: "triggers",     label: `Triggers (${triggers.length})` },
    { id: "gate",         label: `Control Gate (${pendingGate.length} pending)` },
    { id: "flow",         label: "Data Flow" },
    { id: "connections",  label: `Connections (${connections.length})` },
    { id: "ledger",       label: `Ledger (${ledger.length})` },
    { id: "remediation",  label: `Remediation (${remediation.length})` },
    { id: "reconcile",    label: "Reconcile" },
    { id: "audit",        label: `Audit (${audit.length})` },
    { id: "report",       label: "Convergence Report" },
  ] as const;

  const latestRecon = recons[0];

  return (
    <div className="min-h-screen bg-background text-foreground p-6 max-w-7xl mx-auto">
      <SiteMeta title="Compliance Automation — FAM-CAC" description="Automate compliance evidence collection and control monitoring." />

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="mb-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-[10px] text-primary bg-primary/10 border border-primary/20 rounded px-2 py-0.5">FAM-CAC · GP-#2335–#2344</span>
              <span className="font-mono text-[10px] text-slate-500 bg-slate-800 border border-slate-700 rounded px-2 py-0.5">GP-NP-142 · preparing</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight">Compliance Automation & Control Suite</h1>
            <p className="text-sm text-slate-400 mt-1 max-w-3xl">
              End-to-end compliance data flow orchestration — event triggers → cryptographic control gates →
              multi-hop pipelines → connection mesh (M365 / Zapier / Twilio / CMMS) → append-only control ledger →
              automated remediation → multi-system reconciliation. Every step CRTA-sealed.
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            {latestRecon && (
              <div className="text-center">
                <div className={`text-3xl font-black font-mono ${latestRecon.posture_score >= 80 ? "text-green-400" : latestRecon.posture_score >= 60 ? "text-yellow-400" : "text-red-400"}`}>
                  {latestRecon.posture_score}
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-widest">Posture Score</div>
              </div>
            )}
            <button onClick={load} className="text-xs text-primary hover:underline">↻ Refresh</button>
          </div>
        </div>

        {msg && (
          <div className={`mt-3 px-4 py-2 rounded-lg border text-sm font-mono ${msg.ok ? "bg-green-500/10 border-green-500/30 text-green-300" : "bg-red-500/10 border-red-500/30 text-red-300"}`}>
            {msg.text}
          </div>
        )}
        {lastCrta && (
          <div className="mt-2 text-[10px] font-mono text-slate-600">Last CRTA: {lastCrta}</div>
        )}
      </div>

      {/* ── Evidence Hub cross-link ─────────────────────────────────────────── */}
      <a
        href="/ai-governance-evidence/evidence-hub"
        className="flex items-center justify-between gap-4 mb-5 px-4 py-3 rounded-xl border border-orange-700/30 bg-orange-900/10 hover:bg-orange-900/20 transition-colors group"
      >
        <div className="flex items-center gap-3">
          <span className="text-orange-400 text-lg">🛡</span>
          <div>
            <div className="text-sm font-bold text-orange-300 group-hover:text-orange-200 transition-colors">
              Multi-Framework Evidence Hub
            </div>
            <div className="text-[11px] text-slate-400">
              Live POA&M registers + Excel exports for CMMC · FedRAMP · HIPAA · NERC CIP · SOC 2
            </div>
          </div>
        </div>
        <span className="text-orange-400/60 group-hover:text-orange-400 transition-colors text-sm">↗</span>
      </a>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="flex gap-0.5 flex-wrap mb-6 border-b border-border pb-0">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-all whitespace-nowrap ${
              tab === t.id ? "border-primary text-white" : "border-transparent text-slate-400 hover:text-white"
            }`}
          >{t.label}</button>
        ))}
      </div>

      {/* ═══════════════════════════════ OVERVIEW ════════════════════════════ */}
      {tab === "overview" && (
        <div className="space-y-6">
          {/* Module grid */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-3">10 Modules — GP-#2335–#2344</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {spec?.modules.map(m => (
                <div key={m.id} className="bg-card border border-border rounded-xl p-3 flex items-start gap-3">
                  <div className="shrink-0">
                    <span className="font-mono text-[10px] text-primary bg-primary/10 border border-primary/20 rounded px-1.5 py-0.5">{m.id}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">{m.name}</span>
                      <span className="font-mono text-[9px] text-slate-500">{m.gp}</span>
                    </div>
                    <span className="font-mono text-[9px] text-slate-600">{m.route}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Connections",  val: connections.length, sub: `${connections.filter(c => c.last_ping_ok).length} healthy`, color: "text-primary" },
              { label: "Triggers",     val: triggers.length, sub: `${triggers.filter(t => t.status === "fired").length} unrouted`, color: "text-yellow-400" },
              { label: "Pending Gate", val: pendingGate.length, sub: "require decision", color: pendingGate.length > 0 ? "text-orange-400" : "text-slate-400" },
              { label: "Audit Events", val: audit.length, sub: "CRTA-chained", color: "text-cyan-400" },
            ].map(s => (
              <div key={s.label} className="bg-card border border-border rounded-xl p-4 text-center">
                <div className={`text-3xl font-black font-mono ${s.color}`}>{s.val}</div>
                <div className="text-xs font-bold mt-1">{s.label}</div>
                <div className="text-[10px] text-slate-500">{s.sub}</div>
              </div>
            ))}
          </div>

          {/* Gate policy */}
          {spec && (
            <div className="bg-card border border-primary/20 rounded-xl p-4">
              <h3 className="text-xs font-bold text-primary uppercase tracking-widest mb-2">Control Gate Policy — CACB</h3>
              <p className="text-xs text-slate-400">{spec.gatePolicy.description}</p>
              <div className="flex gap-4 mt-2">
                <div className="text-center">
                  <div className="text-lg font-black font-mono text-green-400">&lt;{spec.gatePolicy.auto_pass_below}</div>
                  <div className="text-[10px] text-slate-500">Auto-pass</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-black font-mono text-orange-400">{spec.gatePolicy.auto_pass_below}–{spec.gatePolicy.require_human_above - 1}</div>
                  <div className="text-[10px] text-slate-500">Auto-pass + log</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-black font-mono text-red-400">≥{spec.gatePolicy.require_human_above}</div>
                  <div className="text-[10px] text-slate-500">Human required</div>
                </div>
              </div>
            </div>
          )}

          {/* Connection mesh */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">Connection Mesh — CACD</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {connections.map(c => (
                <div key={c.id} className={`bg-card border rounded-xl p-3 ${c.last_ping_ok ? "border-border" : "border-red-500/30"}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-lg">{SYS_ICON[c.system_type] ?? "⚙"}</span>
                    <span className="text-xs font-bold truncate">{c.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-mono font-bold ${c.posture_score >= 80 ? "text-green-400" : c.posture_score >= 60 ? "text-yellow-400" : "text-red-400"}`}>
                      {c.posture_score}/100
                    </span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${c.last_ping_ok ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                      {c.last_ping_ok ? "online" : "offline"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-0.5 mt-1">
                    {c.compliance_tags.map(t => (
                      <span key={t} className="text-[8px] font-mono bg-primary/10 text-primary px-1 rounded">{t}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Data flow diagram */}
          <div className="bg-card border border-border rounded-xl p-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-3">End-to-End Data Flow — CACC</h3>
            <div className="flex items-center gap-1 flex-wrap text-[10px] font-mono">
              {[
                { label: "LSOA / Pi Agent", color: "bg-primary/10 text-primary border-primary/20" },
                { arrow: "→" },
                { label: "CACA Trigger", color: "bg-yellow-500/10 text-yellow-300 border-yellow-500/20" },
                { arrow: "→" },
                { label: "CACB Control Gate", color: "bg-orange-500/10 text-orange-300 border-orange-500/20" },
                { arrow: "→" },
                { label: "CACC Orchestrator", color: "bg-blue-500/10 text-blue-300 border-blue-500/20" },
                { arrow: "→" },
                { label: "CACD Connections", color: "bg-purple-500/10 text-purple-300 border-purple-500/20" },
                { arrow: "→" },
                { label: "CACE Evidence Relay", color: "bg-cyan-500/10 text-cyan-300 border-cyan-500/20" },
                { arrow: "→" },
                { label: "CACF Control Ledger", color: "bg-teal-500/10 text-teal-300 border-teal-500/20" },
                { arrow: "→" },
                { label: "CACG Remediation", color: "bg-red-500/10 text-red-300 border-red-500/20" },
                { arrow: "→" },
                { label: "CACH Reconcile", color: "bg-indigo-500/10 text-indigo-300 border-indigo-500/20" },
                { arrow: "→" },
                { label: "CACQ Convergence", color: "bg-green-500/10 text-green-300 border-green-500/20" },
              ].map((step, i) => (
                "arrow" in step
                  ? <span key={i} className="text-slate-600 font-bold">{step.arrow}</span>
                  : <span key={i} className={`px-2 py-1 rounded border ${step.color} whitespace-nowrap`}>{step.label}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ TRIGGERS (CACA) ══════════════════════ */}
      {tab === "triggers" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="font-mono text-[10px] bg-primary/10 text-primary border border-primary/20 rounded px-1.5 py-0.5">CACA</span>
              Fire a Compliance Trigger
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Trigger Type</label>
                <select value={ft.trigger_type} onChange={e => setFt(p => ({ ...p, trigger_type: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                  {(spec?.triggerTypes ?? ["drift","ncr","kev","attestation_fail","poam_overdue","manual"]).map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Severity</label>
                <select value={ft.severity} onChange={e => setFt(p => ({ ...p, severity: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                  {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Source</label>
              <input value={ft.source} onChange={e => setFt(p => ({ ...p, source: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm" placeholder="lsoa-agent / marssim / kev-scanner / ats-scheduler…" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Payload JSON (optional)</label>
              <textarea value={ft.payload_json} onChange={e => setFt(p => ({ ...p, payload_json: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm font-mono h-16 resize-none" placeholder='{"action":"remediate_cm3","target":"cmms"}' />
            </div>
            <button onClick={doFireTrigger} disabled={loading} className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-bold rounded-lg px-4 py-2 text-sm">
              {loading ? "…" : "Fire Trigger — CACA GP-#2335"}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono border border-border rounded-xl overflow-hidden">
              <thead className="bg-card border-b border-border">
                <tr>
                  {["ID","Type","Source","Severity","Status","CRTA","Fired"].map(h => (
                    <th key={h} className="text-left px-3 py-2 text-slate-400 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {triggers.map(t => (
                  <tr key={t.id} className="border-b border-border/40 hover:bg-card/50">
                    <td className="px-3 py-2 text-slate-400">#{t.id}</td>
                    <td className="px-3 py-2 text-white font-bold">{t.trigger_type}</td>
                    <td className="px-3 py-2 text-slate-300">{t.source}</td>
                    <td className="px-3 py-2"><span className={badge(t.severity)}>{t.severity}</span></td>
                    <td className="px-3 py-2"><span className={badge(t.status)}>{t.status}</span></td>
                    <td className="px-3 py-2">{crta(t.crta_tag)}</td>
                    <td className="px-3 py-2 text-slate-500">{ts(t.fired_at)}</td>
                  </tr>
                ))}
                {!triggers.length && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No triggers yet — fire one above.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ CONTROL GATE (CACB) ═════════════════ */}
      {tab === "gate" && (
        <div className="space-y-4">
          {pendingGate.length > 0 && (
            <div className="bg-orange-500/5 border border-orange-500/20 rounded-xl p-4">
              <h2 className="text-sm font-bold text-orange-300 mb-3">⚠ {pendingGate.length} action(s) pending human approval — risk ≥ 80</h2>
              <div className="space-y-2">
                {pendingGate.map(g => (
                  <div key={g.id} className="bg-card border border-border rounded-lg p-3 flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold">Gate #{g.id}</span>
                        <span className={`font-mono text-[10px] font-bold ${g.risk_score >= 80 ? "text-red-400" : "text-orange-400"}`}>risk={g.risk_score}</span>
                      </div>
                      <p className="text-[11px] text-slate-300">{g.action_intent}</p>
                      <p className="text-[10px] text-slate-500">→ {g.action_target} · {ts(g.proposed_at)}</p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button onClick={() => setGd(p => ({ ...p, gateId: String(g.id), decision: "human_pass" }))} className="text-[10px] px-2 py-1 rounded bg-green-500/10 border border-green-500/20 text-green-300 hover:bg-green-500/20">Approve</button>
                      <button onClick={() => setGd(p => ({ ...p, gateId: String(g.id), decision: "human_fail" }))} className="text-[10px] px-2 py-1 rounded bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/20">Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="font-mono text-[10px] bg-primary/10 text-primary border border-primary/20 rounded px-1.5 py-0.5">CACB</span>
              Human Override Decision
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Gate ID</label>
                <input value={gd.gateId} onChange={e => setGd(p => ({ ...p, gateId: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm" placeholder="Gate #" />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Decision</label>
                <select value={gd.decision} onChange={e => setGd(p => ({ ...p, decision: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                  <option value="human_pass">Approve (human_pass)</option>
                  <option value="human_fail">Reject (human_fail)</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Decided By</label>
                <input value={gd.decided_by} onChange={e => setGd(p => ({ ...p, decided_by: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm" placeholder="Your name" />
              </div>
            </div>
            <input value={gd.notes} onChange={e => setGd(p => ({ ...p, notes: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm" placeholder="Decision notes (optional)" />
            <button onClick={doGateDecide} disabled={loading || !gd.gateId} className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-bold rounded-lg px-4 py-2 text-sm">
              Submit Decision — CACB GP-#2336
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ FLOW ORCHESTRATOR (CACC) ════════════ */}
      {tab === "flow" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="font-mono text-[10px] bg-primary/10 text-primary border border-primary/20 rounded px-1.5 py-0.5">CACC</span>
              Run End-to-End Compliance Data Flow
            </h2>
            <p className="text-xs text-slate-400">Each flow run executes 5 hops: ingest → normalize → framework-map → CRTA-seal → CEA-package. Every hop gets its own provenance tag chained to the next.</p>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Flow Name</label>
              <select value={fr.flow_name} onChange={e => setFr(p => ({ ...p, flow_name: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                {["drift-to-evidence","ncr-to-remediation","kev-to-poam","access-audit-relay","config-change-seal","incident-to-ir","m365-audit-ingest","zapier-evidence-relay"].map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
            <button onClick={doRunFlow} disabled={loading} className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-bold rounded-lg px-4 py-2 text-sm">
              Run Flow — CACC GP-#2337
            </button>
          </div>

          {/* Flow diagram legend */}
          <div className="bg-card border border-border rounded-xl p-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-3">Pipeline Hops</h3>
            <div className="space-y-2">
              {[
                { hop: 1, system: "trigger-ingest",       desc: "Receive compliance event from LSOA / Pi / external system", framework: "CACA" },
                { hop: 2, system: "normalize",            desc: "Standardize event schema — extract entity, control, severity", framework: "CACC" },
                { hop: 3, system: "framework-mapper",     desc: "Map to NIST / CMMC / FedRAMP / ISO 27001 / NERC CIP controls", framework: "CACE" },
                { hop: 4, system: "crta-seal",            desc: "Mint CRTA receipt — prev hash chained, input hash locked", framework: "CACF" },
                { hop: 5, system: "cea-evidence-package", desc: "Assemble evidence bundle for CEA vault — audit-ready", framework: "CACQ" },
              ].map(h => (
                <div key={h.hop} className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="text-[10px] font-black text-primary">{h.hop}</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white font-mono">{h.system}</span>
                      <span className="text-[9px] bg-primary/10 text-primary border border-primary/20 rounded px-1">{h.framework}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">{h.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ CONNECTIONS (CACD) ═════════════════ */}
      {tab === "connections" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {connections.map(c => (
              <div key={c.id} className={`bg-card border rounded-xl p-4 ${!c.last_ping_ok ? "border-red-500/30" : "border-border"}`}>
                <div className="flex items-start gap-2 mb-2">
                  <span className="text-2xl">{SYS_ICON[c.system_type] ?? "⚙"}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold truncate">{c.name}</div>
                    <div className="text-[10px] font-mono text-slate-500">{c.system_type}</div>
                  </div>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${c.posture_score >= 80 ? "bg-green-500/10 text-green-400" : c.posture_score >= 60 ? "bg-yellow-500/10 text-yellow-400" : "bg-red-500/10 text-red-400"}`}>
                    {c.posture_score}/100
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {c.compliance_tags.map(t => (
                    <span key={t} className="text-[9px] font-mono bg-primary/10 text-primary px-1.5 py-0.5 rounded border border-primary/20">{t.toUpperCase()}</span>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${c.last_ping_ok ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                    {c.last_ping_ok ? "● ONLINE" : "● OFFLINE"}
                  </span>
                  <span className="text-[9px] text-slate-600">{ts(c.registered_at)}</span>
                </div>
              </div>
            ))}
          </div>

          {/* What flows through */}
          <div className="bg-card border border-border rounded-xl p-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-3">Connection Data Flows — CACD GP-#2338</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {[
                { sys: "M365 / SharePoint", flows: ["Email audit logs", "Teams messages", "SharePoint document access", "OneDrive file events", "Calendar meeting records"], icon: "𝕄" },
                { sys: "Zapier Automation", flows: ["Incoming webhook events", "Zap trigger receipts", "Compliance alert routing", "Cross-app evidence relay", "Automated task creation"], icon: "⚡" },
                { sys: "Twilio SMS", flows: ["Remediation alerts → RP/HP", "SLA breach escalations", "NCR notifications", "Control fail alerts", "POAM overdue reminders"], icon: "📱" },
                { sys: "CMMS Work Orders", flows: ["Remediation work orders", "Asset maintenance tasks", "Corrective action tickets", "Inspection scheduling", "Completion receipts"], icon: "🔧" },
                { sys: "CMMC Portal", flows: ["Evidence package uploads", "CRTA receipt submissions", "Control assertion records", "POA&M imports", "Assessment artifacts"], icon: "🛡" },
                { sys: "Custom / API", flows: ["Generic webhook ingestion", "REST API evidence pull", "Scheduled compliance polls", "Cross-system reconciliation", "Multi-format normalization"], icon: "🔌" },
              ].map(s => (
                <div key={s.sys} className="border border-border rounded-lg p-3">
                  <div className="flex items-center gap-1.5 mb-2">
                    <span>{s.icon}</span>
                    <span className="text-xs font-bold">{s.sys}</span>
                  </div>
                  <ul className="space-y-0.5">
                    {s.flows.map(f => (
                      <li key={f} className="text-[10px] text-slate-400 flex items-center gap-1">
                        <span className="text-primary shrink-0">›</span>{f}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ LEDGER (CACF) ═══════════════════════ */}
      {tab === "ledger" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="font-mono text-[10px] bg-primary/10 text-primary border border-primary/20 rounded px-1.5 py-0.5">CACF</span>
              Assert a Compliance Control — GP-#2340
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Control ID</label>
                <input value={ca.control_id} onChange={e => setCa(p => ({ ...p, control_id: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm font-mono" placeholder="AC-2, CM.L2-3.4.1, CIP-007-6…" />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Framework</label>
                <select value={ca.framework} onChange={e => setCa(p => ({ ...p, framework: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                  {["nist","cmmc","fedramp","iso27001","nerc_cip"].map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Assertion</label>
                <select value={ca.assertion} onChange={e => setCa(p => ({ ...p, assertion: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                  <option value="pass">Pass ✓</option>
                  <option value="fail">Fail ✗</option>
                  <option value="na">N/A</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Asserted By</label>
                <input value={ca.asserted_by} onChange={e => setCa(p => ({ ...p, asserted_by: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm" placeholder="cac-automation / your name" />
              </div>
            </div>
            <input value={ca.evidence_ref} onChange={e => setCa(p => ({ ...p, evidence_ref: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm" placeholder="Evidence reference / URL / CRTA tag (optional)" />
            <button onClick={doAssertControl} disabled={loading} className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-bold rounded-lg px-4 py-2 text-sm">
              Record to Ledger — CACF GP-#2340
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono border border-border rounded-xl overflow-hidden">
              <thead className="bg-card border-b border-border">
                <tr>
                  {["ID","Control","Framework","Assertion","Asserted By","CRTA (prev→new)","Time"].map(h => (
                    <th key={h} className="text-left px-3 py-2 text-slate-400 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ledger.map(l => (
                  <tr key={l.id} className="border-b border-border/40 hover:bg-card/50">
                    <td className="px-3 py-2 text-slate-400">#{l.id}</td>
                    <td className="px-3 py-2 text-white font-bold">{l.control_id}</td>
                    <td className="px-3 py-2"><span className="bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded text-[9px]">{l.framework}</span></td>
                    <td className="px-3 py-2"><span className={badge(l.assertion)}>{l.assertion}</span></td>
                    <td className="px-3 py-2 text-slate-400">{l.asserted_by}</td>
                    <td className="px-3 py-2">{crta(l.crta_tag)}</td>
                    <td className="px-3 py-2 text-slate-500">{ts(l.asserted_at)}</td>
                  </tr>
                ))}
                {!ledger.length && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No control assertions yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ REMEDIATION (CACG) ══════════════════ */}
      {tab === "remediation" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="font-mono text-[10px] bg-primary/10 text-primary border border-primary/20 rounded px-1.5 py-0.5">CACG</span>
              Dispatch Remediation Action — GP-#2341
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Action Type</label>
                <select value={rd.action_type} onChange={e => setRd(p => ({ ...p, action_type: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                  {["teams_alert","work_order","sms","zapier","email","api_call"].map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Target System</label>
                <select value={rd.target_system} onChange={e => setRd(p => ({ ...p, target_system: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                  {["m365","cmms","twilio","zapier","email","api"].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">Priority</label>
                <select value={rd.priority} onChange={e => setRd(p => ({ ...p, priority: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm">
                  {["critical","high","normal","low"].map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wide block mb-1">SLA (minutes)</label>
                <input type="number" value={rd.sla_minutes} onChange={e => setRd(p => ({ ...p, sla_minutes: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm" />
              </div>
            </div>
            <textarea value={rd.payload_json} onChange={e => setRd(p => ({ ...p, payload_json: e.target.value }))} className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm font-mono h-16 resize-none" placeholder='{"message":"CM-3 control failing — initiate change review","assignee":"RP Lead"}' />
            <button onClick={doDispatchRemediation} disabled={loading} className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-bold rounded-lg px-4 py-2 text-sm">
              Dispatch — CACG GP-#2341
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono border border-border rounded-xl overflow-hidden">
              <thead className="bg-card border-b border-border">
                <tr>
                  {["ID","Action","Target","Priority","SLA (min)","Status","Dispatched"].map(h => (
                    <th key={h} className="text-left px-3 py-2 text-slate-400 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {remediation.map(r => (
                  <tr key={r.id} className="border-b border-border/40 hover:bg-card/50">
                    <td className="px-3 py-2 text-slate-400">#{r.id}</td>
                    <td className="px-3 py-2 text-white font-bold">{r.action_type}</td>
                    <td className="px-3 py-2">{SYS_ICON[r.target_system] ?? "⚙"} {r.target_system}</td>
                    <td className="px-3 py-2"><span className={badge(r.priority)}>{r.priority}</span></td>
                    <td className="px-3 py-2">{r.sla_minutes}</td>
                    <td className="px-3 py-2"><span className={badge(r.status)}>{r.status}</span></td>
                    <td className="px-3 py-2 text-slate-500">{r.dispatched_at ? ts(r.dispatched_at) : "—"}</td>
                  </tr>
                ))}
                {!remediation.length && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No remediation actions yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ RECONCILE (CACH) ════════════════════ */}
      {tab === "reconcile" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <button onClick={doReconcile} disabled={loading} className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-bold rounded-lg px-4 py-2 text-sm">
              {loading ? "Running…" : "Run Reconciliation — CACH GP-#2342"}
            </button>
            <p className="text-xs text-slate-400">Scans all active connections and cross-references the control ledger. Surfaces posture discrepancies as drift events.</p>
          </div>

          <div className="space-y-3">
            {recons.map(r => (
              <div key={r.id} className={`bg-card border rounded-xl p-4 ${r.drift_events > 0 ? "border-orange-500/30" : "border-border"}`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-bold">Recon #{r.id}</span>
                      <span className={`font-mono text-lg font-black ${r.posture_score >= 80 ? "text-green-400" : r.posture_score >= 60 ? "text-yellow-400" : "text-red-400"}`}>{r.posture_score}</span>
                    </div>
                    <p className="text-[10px] text-slate-400">{r.connections_scanned} connections scanned · {r.drift_events} drift events · {ts(r.ran_at)}</p>
                    {crta(r.crta_tag)}
                  </div>
                </div>
                {r.discrepancies?.length > 0 && (
                  <div className="space-y-1 mt-2">
                    {r.discrepancies.map((d: any, i: number) => (
                      <div key={i} className={`flex items-start gap-2 text-[11px] rounded px-2 py-1 ${d.severity === "critical" ? "bg-red-500/10 text-red-300" : d.severity === "high" ? "bg-orange-500/10 text-orange-300" : "bg-yellow-500/10 text-yellow-300"}`}>
                        <span className="shrink-0 font-bold">[{d.type}]</span>
                        <span>{d.detail}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {!recons.length && <p className="text-slate-500 text-sm py-6 text-center">No reconciliation runs yet — click the button above.</p>}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ AUDIT (CACI) ════════════════════════ */}
      {tab === "audit" && (
        <div className="space-y-3">
          <p className="text-xs text-slate-400">CRTA-chained audit trail — every automation action is sealed and cannot be modified without breaking the chain. GP-#2343 (CACI).</p>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono border border-border rounded-xl overflow-hidden">
              <thead className="bg-card border-b border-border">
                <tr>
                  {["ID","Event","Module","Detail (summary)","prev CRTA","CRTA","Time"].map(h => (
                    <th key={h} className="text-left px-3 py-2 text-slate-400 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {audit.map(a => (
                  <tr key={a.id} className="border-b border-border/40 hover:bg-card/50">
                    <td className="px-3 py-2 text-slate-400">#{a.id}</td>
                    <td className="px-3 py-2 text-white font-bold">{a.event}</td>
                    <td className="px-3 py-2"><span className="bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded text-[9px]">{a.module}</span></td>
                    <td className="px-3 py-2 text-slate-300 max-w-32 truncate">{JSON.stringify(a.detail).slice(0, 60)}…</td>
                    <td className="px-3 py-2">{a.prev_crta ? crta(a.prev_crta) : <span className="text-slate-600">genesis</span>}</td>
                    <td className="px-3 py-2">{crta(a.crta_tag)}</td>
                    <td className="px-3 py-2 text-slate-500">{ts(a.created_at)}</td>
                  </tr>
                ))}
                {!audit.length && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No audit events yet — fire a trigger or run a flow.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════ CONVERGENCE REPORT (CACQ) ══════════ */}
      {tab === "report" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <button onClick={doLoadReport} disabled={loading} className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-bold rounded-lg px-4 py-2 text-sm">
              {loading ? "Generating…" : "Generate Convergence Report — CACQ GP-#2344"}
            </button>
          </div>

          {report && (
            <div className="space-y-4">
              <div className="bg-card border border-primary/20 rounded-xl p-4">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-[10px] bg-primary/10 text-primary border border-primary/20 rounded px-1.5 py-0.5">{report.module} · {report.gp}</span>
                      <span className="font-mono text-[10px] text-slate-500">{report.patent}</span>
                    </div>
                    <h2 className="text-sm font-bold">Compliance Automation Convergence Report</h2>
                    <p className="text-[10px] text-slate-500">{new Date(report.generatedAt).toLocaleString()}</p>
                  </div>
                  <div className="text-center">
                    <div className={`text-4xl font-black font-mono ${report.posture_score >= 80 ? "text-green-400" : report.posture_score >= 60 ? "text-yellow-400" : "text-red-400"}`}>
                      {report.posture_score}
                    </div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest">Posture</div>
                  </div>
                </div>
                <div className="font-mono text-[10px] text-slate-500 mt-2">{crta(report.crta_tag)}</div>
              </div>

              {/* Stats grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: "Connections", val: `${report.connections.healthy}/${report.connections.total}`, sub: "healthy", color: "text-primary" },
                  { label: "Drift Events", val: report.drift_events, sub: "last reconciliation", color: report.drift_events > 0 ? "text-orange-400" : "text-green-400" },
                  { label: "Audit Events", val: report.total_audit_events, sub: "CRTA-chained", color: "text-cyan-400" },
                  { label: "Gate Pending", val: report.gate_summary["pending"] ?? 0, sub: "require human", color: (report.gate_summary["pending"] ?? 0) > 0 ? "text-red-400" : "text-slate-400" },
                ].map(s => (
                  <div key={s.label} className="bg-card border border-border rounded-xl p-3 text-center">
                    <div className={`text-2xl font-black font-mono ${s.color}`}>{s.val}</div>
                    <div className="text-[10px] font-bold mt-0.5">{s.label}</div>
                    <div className="text-[9px] text-slate-500">{s.sub}</div>
                  </div>
                ))}
              </div>

              {/* Ledger by framework */}
              <div className="bg-card border border-border rounded-xl p-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-3">Control Assertions by Framework — CACF</h3>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {Object.entries(report.ledger_by_framework).map(([fw, assertions]) => (
                    <div key={fw} className="border border-border rounded-lg p-2 text-center">
                      <div className="text-[10px] font-mono font-bold text-primary uppercase mb-1">{fw}</div>
                      {Object.entries(assertions as Record<string, number>).map(([a, n]) => (
                        <div key={a} className="flex items-center justify-between text-[10px] font-mono">
                          <span className={a === "pass" ? "text-green-400" : a === "fail" ? "text-red-400" : "text-slate-400"}>{a}</span>
                          <span className="text-white font-bold">{n}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                  {!Object.keys(report.ledger_by_framework).length && (
                    <div className="col-span-5 text-center text-slate-500 text-xs py-2">No control assertions recorded yet.</div>
                  )}
                </div>
              </div>

              {/* Summaries */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { title: "Triggers", data: report.trigger_summary },
                  { title: "Flows",    data: report.flow_summary },
                  { title: "Remediation", data: report.remediation_summary },
                ].map(s => (
                  <div key={s.title} className="bg-card border border-border rounded-xl p-3">
                    <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">{s.title}</h3>
                    {Object.entries(s.data).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between text-[11px] font-mono py-0.5">
                        <span className={badge(k)}>{k}</span>
                        <span className="text-white font-bold">{v}</span>
                      </div>
                    ))}
                    {!Object.keys(s.data).length && <p className="text-[10px] text-slate-600">No data</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
