/**
 * FAM-IOP — Inside/Outside Posture Convergence Suite
 * GP-#2345–#2354 · GP-NP-143
 */

import { useState, useEffect, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";

const API = getApiBase();

// ── Types ────────────────────────────────────────────────────────────────────

interface InsideSnapshot {
  snapshot_id: string;
  source: string;
  lan_device_count: number | null;
  open_port_count: number | null;
  risk_score: number;
  framework_scores: Record<string, number>;
  crta_tag: string;
  captured_at: string;
}

interface OutsideBroadcast {
  broadcast_id: string;
  title: string;
  audience: string;
  framework_scores: Record<string, number>;
  control_count: number;
  crta_tag: string;
  created_at: string;
}

interface DivergenceAlert {
  alert_id: string;
  divergence_type: string;
  inside_value: string;
  outside_value: string;
  delta: number;
  severity: string;
  status: string;
  detected_at: string;
  crta_tag: string;
}

interface VisibilityGate {
  gate_id: string;
  stakeholder: string;
  stakeholder_type: string;
  visible_fields: string[];
  masked_fields: string[];
  active: boolean;
}

interface AuditEntry {
  event_type: string;
  actor: string;
  payload: Record<string, unknown>;
  crta_tag: string;
  prev_crta_tag: string | null;
  ts: string;
}

interface ConvReport {
  generated_at: string;
  convergence_score: number | null;
  convergence_posture: string;
  inside: { latest_snapshot: InsideSnapshot | null; total_snapshots: number };
  outside: { latest_broadcast: OutsideBroadcast | null; total_broadcasts: number };
  divergences: { total: number; open: number; resolved: number };
  evidence_relays_total: number;
  regulatory_submissions_total: number;
  report_crta_tag: string;
}

interface EvidenceRelay {
  relay_id: string;
  direction: string;
  evidence_type: string;
  payload_hash: string;
  destination: string;
  crta_tag: string;
  relayed_at: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const SEVERITY_COLOR: Record<string, string> = {
  critical: "text-red-400 bg-red-500/10 border-red-500/30",
  high:     "text-orange-400 bg-orange-500/10 border-orange-500/30",
  medium:   "text-yellow-400 bg-yellow-500/10 border-yellow-500/30",
  low:      "text-blue-400 bg-blue-500/10 border-blue-500/30",
};

const AUDIENCE_COLOR: Record<string, string> = {
  regulator: "bg-red-500/10 text-red-400 border-red-500/30",
  auditor:   "bg-yellow-500/10 text-yellow-400 border-yellow-500/30",
  executive: "bg-purple-500/10 text-purple-400 border-purple-500/30",
  public:    "bg-slate-500/10 text-slate-400 border-slate-500/30",
};

function ScoreBar({ label, value }: { label: string; value: number }) {
  const color = value >= 80 ? "bg-emerald-500" : value >= 60 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-400 truncate">{label.replace(/_/g, " ")}</span>
        <span className="text-slate-200 font-mono ml-2">{value}</span>
      </div>
      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function CrtaTag({ tag }: { tag: string }) {
  return (
    <span className="font-mono text-[10px] text-emerald-400/60 bg-emerald-400/5 px-1 rounded">
      {tag.slice(0, 12)}…
    </span>
  );
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString();
}

// ── Main Component ────────────────────────────────────────────────────────────

const TABS = [
  "Overview",
  "Inside View",
  "Outside View",
  "Divergence Alerts",
  "Perimeter Relay",
  "Visibility Gates",
  "Regulatory Bridge",
  "Audit Trail",
  "Convergence Report",
] as const;

type Tab = (typeof TABS)[number];

export default function InsideOutsidePosture() {
  const [tab, setTab] = useState<Tab>("Overview");
  const [report, setReport] = useState<ConvReport | null>(null);
  const [snapshots, setSnapshots] = useState<InsideSnapshot[]>([]);
  const [broadcasts, setBroadcasts] = useState<OutsideBroadcast[]>([]);
  const [divergences, setDivergences] = useState<DivergenceAlert[]>([]);
  const [relays, setRelays] = useState<EvidenceRelay[]>([]);
  const [gates, setGates] = useState<VisibilityGate[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  // ── Forms
  const [ingestForm, setIngestForm] = useState({ source: "lsoa", risk_score: 65, lan_device_count: 12, open_port_count: 8 });
  const [broadcastForm, setBroadcastForm] = useState({ title: "Q3 2026 Posture Report", audience: "regulator" });
  const [relayForm, setRelayForm] = useState({ evidence_type: "posture_snapshot", payload_hash: "", destination: "NRC Regulator" });
  const [submitForm, setSubmitForm] = useState({ framework: "NIST_800_53", broadcast_id: "" });

  const loadAll = useCallback(async () => {
    setLoading(true);
    const read = async (path: string) => {
      const response = await fetch(`${API}${path}`, { credentials: "include", headers: apiHeaders() });
      if (!response.ok) throw new Error(`Posture request failed (${response.status}). Please check your sign-in and retry.`);
      return response.json();
    };
    try {
      const [r, s, b, d, rl, g, a] = await Promise.all([
        read("/api/iop/convergence-report"),
        read("/api/iop/inside/snapshots"),
        read("/api/iop/outside/broadcasts"),
        read("/api/iop/divergence"),
        read("/api/iop/evidence-relay"),
        read("/api/iop/visibility-gates"),
        read("/api/iop/audit"),
      ]);
      if (!r.error) setReport(r);
      if (Array.isArray(s)) setSnapshots(s);
      if (Array.isArray(b)) setBroadcasts(b);
      if (Array.isArray(d)) setDivergences(d);
      if (Array.isArray(rl)) setRelays(rl);
      if (Array.isArray(g)) setGates(g);
      if (Array.isArray(a)) setAudit(a);
    } catch (error) {
      setReport(null); setSnapshots([]); setBroadcasts([]); setDivergences([]);
      setRelays([]); setGates([]); setAudit([]);
      setStatus(error instanceof Error ? error.message : "Posture data could not be loaded.");
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  async function post(path: string, body: object) {
    try {
      const r = await fetch(`${API}${path}`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await r.json();
      return r.ok ? data : { ok: false, error: data.error ?? `Posture request failed (${r.status}).` };
    } catch {
      return { ok: false, error: "Posture request could not be completed." };
    }
  }

  async function handleIngest() {
    setStatus("Ingesting inside snapshot…");
    const fwScores = { NIST_800_53: 72, CMMC_L2: 68, FedRAMP_Mod: 71, ISO_27001: 75, NERC_CIP: 70 };
    const res = await post("/api/iop/inside/ingest", { ...ingestForm, framework_scores: fwScores });
    setStatus(res.ok ? `✓ Snapshot ingested — ${res.snapshot_id}` : `Error: ${res.error}`);
    loadAll();
  }

  async function handleBroadcast() {
    setStatus("Composing outside broadcast…");
    const res = await post("/api/iop/outside/broadcast", broadcastForm);
    setStatus(res.ok
      ? `✓ Broadcast sealed — ${res.broadcast_id} | Divergences detected: ${res.divergences_detected}`
      : `Error: ${res.error}`);
    setBroadcastForm(f => ({ ...f })); // keep form
    loadAll();
  }

  async function handleRelay() {
    setStatus("Creating perimeter evidence relay…");
    const hash = relayForm.payload_hash || `sha256-${Math.random().toString(36).slice(2)}`;
    const res = await post("/api/iop/evidence-relay/create", { ...relayForm, payload_hash: hash });
    setStatus(res.ok ? `✓ Relay sealed — ${res.relay_id}` : `Error: ${res.error}`);
    loadAll();
  }

  async function handleRegSubmit() {
    if (!submitForm.broadcast_id) {
      setStatus("Select a broadcast to submit first.");
      return;
    }
    setStatus("Submitting to regulatory framework…");
    const res = await post("/api/iop/regulatory/submit", submitForm);
    setStatus(res.ok ? `✓ Submitted — ref: ${res.submission_ref}` : `Error: ${res.error}`);
    loadAll();
  }

  async function reconcile(alertId: string) {
    await post(`/api/iop/divergence/reconcile/${alertId}`, { actor: "admin" });
    setStatus(`✓ Divergence ${alertId.slice(0, 8)} reconciled`);
    loadAll();
  }

  const openDiv = divergences.filter(d => d.status === "open").length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <span className="text-2xl">⚖️</span>
          <div>
            <h1 className="text-2xl font-bold text-white">Inside / Outside Posture Convergence</h1>
            <p className="text-slate-400 text-sm">FAM-IOP · GP-#2345–#2354 · GP-NP-143</p>
          </div>
          {report && (
            <div className={`ml-auto px-4 py-2 rounded-lg border text-sm font-bold ${
              report.convergence_posture === "CONVERGED"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : report.convergence_posture === "DRIFTING"
                  ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-400"
                  : "bg-red-500/10 border-red-500/30 text-red-400"
            }`}>
              {report.convergence_posture} · {report.convergence_score === null ? "Score unavailable" : `${report.convergence_score}/100`}
            </div>
          )}
        </div>

        {status && (
          <div className="mt-3 px-4 py-2 bg-slate-800 border border-slate-700 rounded text-sm text-slate-300">
            {status}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 mb-6 border-b border-slate-800 pb-3">
        {TABS.map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-xs rounded-md font-medium transition-colors relative ${
              tab === t ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            {t}
            {t === "Divergence Alerts" && openDiv > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center">
                {openDiv}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading && <div className="text-slate-500 text-sm mb-4">Loading…</div>}

      {/* ── Overview ─────────────────────────────────────────────────────── */}
      {tab === "Overview" && (
        <div className="space-y-6">
          {/* Stats row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Convergence Score", value: report?.convergence_score ?? "—", sub: "inside ↔ outside" },
              { label: "Open Divergences",  value: openDiv, sub: "require reconciliation", red: openDiv > 0 },
              { label: "Inside Snapshots",  value: snapshots.length, sub: "LSOA/LNA feeds" },
              { label: "Outside Broadcasts", value: broadcasts.length, sub: "CRTA-sealed" },
            ].map(s => (
              <div key={s.label} className={`p-4 rounded-xl border ${
                s.red ? "bg-red-500/5 border-red-500/30" : "bg-slate-900 border-slate-800"
              }`}>
                <div className={`text-2xl font-bold ${s.red ? "text-red-400" : "text-white"}`}>{s.value}</div>
                <div className="text-slate-400 text-xs mt-0.5">{s.label}</div>
                <div className="text-slate-600 text-[10px]">{s.sub}</div>
              </div>
            ))}
          </div>

          {/* Dual-view posture diagram */}
          <div className="grid md:grid-cols-2 gap-4">
            {/* Inside */}
            <div className="p-5 rounded-xl border border-blue-500/20 bg-blue-500/5">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-blue-400">🔵</span>
                <span className="font-semibold text-blue-300">Inside View</span>
                <span className="text-slate-500 text-xs ml-auto">LSOA / LNA</span>
              </div>
              {report?.inside.latest_snapshot ? (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Risk Score</span>
                    <span className="text-blue-300 font-bold">{report.inside.latest_snapshot.risk_score}/100</span>
                  </div>
                  <div className="space-y-2">
                    {Object.entries((report.inside.latest_snapshot.framework_scores as Record<string,number>) || {}).map(([fw, val]) => (
                      <ScoreBar key={fw} label={fw} value={val} />
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <CrtaTag tag={report.inside.latest_snapshot.crta_tag} />
                    <span className="text-slate-600 text-[10px]">{fmt(report.inside.latest_snapshot.captured_at)}</span>
                  </div>
                </div>
              ) : (
                <p className="text-slate-500 text-sm">No inside snapshot yet — ingest from LSOA/LNA below.</p>
              )}
            </div>

            {/* Outside */}
            <div className="p-5 rounded-xl border border-purple-500/20 bg-purple-500/5">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-purple-400">🟣</span>
                <span className="font-semibold text-purple-300">Outside View</span>
                <span className="text-slate-500 text-xs ml-auto">Regulatory / Stakeholder</span>
              </div>
              {report?.outside.latest_broadcast ? (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">{report.outside.latest_broadcast.title}</span>
                    <span className={`text-xs px-2 py-0.5 rounded border ${AUDIENCE_COLOR[report.outside.latest_broadcast.audience] ?? ""}`}>
                      {report.outside.latest_broadcast.audience}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {Object.entries((report.outside.latest_broadcast.framework_scores as Record<string,number>) || {}).map(([fw, val]) => (
                      <ScoreBar key={fw} label={fw} value={val} />
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <CrtaTag tag={report.outside.latest_broadcast.crta_tag} />
                    <span className="text-slate-600 text-[10px]">{fmt(report.outside.latest_broadcast.created_at)}</span>
                  </div>
                </div>
              ) : (
                <p className="text-slate-500 text-sm">No outside broadcast yet — compose one below.</p>
              )}
            </div>
          </div>

          {/* Module grid */}
          <div>
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">10 Modules · GP-#2345–#2354</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {[
                { id:"IOPA", gp:"#2345", name:"Inside Posture Aggregator",       desc:"Collects LSOA/LNA telemetry into unified snapshots", color:"blue" },
                { id:"IOPB", gp:"#2346", name:"Outside Posture Broadcaster",      desc:"CRTA-seals the stakeholder-facing posture report",    color:"purple" },
                { id:"IOPC", gp:"#2347", name:"Perimeter Evidence Relay",         desc:"Cryptographic boundary handoff at the network edge",  color:"teal" },
                { id:"IOPD", gp:"#2348", name:"Divergence Detector",              desc:"Alerts when inside ≠ outside beyond threshold",       color:"red" },
                { id:"IOPE", gp:"#2349", name:"Stakeholder Visibility Gate",       desc:"Controls exactly what each party can see",            color:"amber" },
                { id:"IOPF", gp:"#2350", name:"Regulatory Submission Bridge",      desc:"Pushes sealed posture to NIST/CMMC/FedRAMP",         color:"green" },
                { id:"IOPG", gp:"#2351", name:"Cross-Domain Trust Negotiator",     desc:"Establishes trust at network boundaries",            color:"cyan" },
                { id:"IOPH", gp:"#2352", name:"Sovereign View Compositor",         desc:"Curates the official external posture view",         color:"violet" },
                { id:"IOPI", gp:"#2353", name:"Convergence Audit Seal",            desc:"CRTA chain-links both views for replay",             color:"emerald" },
                { id:"IOPQ", gp:"#2354", name:"Dual-View Convergence Report",      desc:"Side-by-side inside vs. outside posture report",     color:"slate" },
              ].map(m => (
                <div key={m.id} className="flex gap-3 p-3 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="shrink-0 w-16 text-center">
                    <div className="text-xs font-bold text-indigo-400">{m.id}</div>
                    <div className="text-[10px] text-slate-600">GP-{m.gp}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-slate-200">{m.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{m.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Inside View ──────────────────────────────────────────────────── */}
      {tab === "Inside View" && (
        <div className="space-y-5">
          <div className="p-4 rounded-xl border border-blue-500/20 bg-slate-900">
            <h3 className="font-semibold text-slate-200 mb-3">IOPA — Ingest Inside Snapshot</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
              {[
                { label:"Source", key:"source", type:"select", options:["lsoa","lna","manual"] },
                { label:"Risk Score (0-100)", key:"risk_score", type:"number" },
                { label:"LAN Devices", key:"lan_device_count", type:"number" },
                { label:"Open Ports", key:"open_port_count", type:"number" },
              ].map(f => (
                <div key={f.key}>
                  <label className="text-xs text-slate-500 block mb-1">{f.label}</label>
                  {f.type === "select" ? (
                    <select
                      value={(ingestForm as Record<string,unknown>)[f.key] as string}
                      onChange={e => setIngestForm(p => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                    >
                      {f.options!.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input
                      type="number"
                      value={(ingestForm as Record<string,unknown>)[f.key] as number}
                      onChange={e => setIngestForm(p => ({ ...p, [f.key]: parseInt(e.target.value) || 0 }))}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                    />
                  )}
                </div>
              ))}
            </div>
            <button onClick={handleIngest} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm font-medium">
              Ingest Inside Snapshot (IOPA)
            </button>
          </div>

          <div className="space-y-2">
            {snapshots.length === 0 ? (
              <div className="text-center py-12 text-slate-600">No inside snapshots yet</div>
            ) : snapshots.map(s => (
              <div key={s.snapshot_id} className="p-4 rounded-xl border border-blue-500/10 bg-slate-900">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs px-2 py-0.5 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded">{s.source.toUpperCase()}</span>
                      <CrtaTag tag={s.crta_tag} />
                    </div>
                    <div className="text-xs text-slate-500 mt-1">{fmt(s.captured_at)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold text-blue-300">{s.risk_score}<span className="text-sm text-slate-500">/100</span></div>
                    <div className="text-[10px] text-slate-500">risk score</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  {Object.entries((s.framework_scores as Record<string,number>) || {}).map(([fw, val]) => (
                    <ScoreBar key={fw} label={fw} value={val} />
                  ))}
                </div>
                {(s.lan_device_count || s.open_port_count) && (
                  <div className="flex gap-4 mt-2 text-xs text-slate-500">
                    {s.lan_device_count != null && <span>🖥 {s.lan_device_count} LAN devices</span>}
                    {s.open_port_count != null && <span>🔓 {s.open_port_count} open ports</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Outside View ─────────────────────────────────────────────────── */}
      {tab === "Outside View" && (
        <div className="space-y-5">
          <div className="p-4 rounded-xl border border-purple-500/20 bg-slate-900">
            <h3 className="font-semibold text-slate-200 mb-3">IOPH — Compose Outside Broadcast</h3>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-xs text-slate-500 block mb-1">Report Title</label>
                <input
                  value={broadcastForm.title}
                  onChange={e => setBroadcastForm(p => ({ ...p, title: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Audience</label>
                <select
                  value={broadcastForm.audience}
                  onChange={e => setBroadcastForm(p => ({ ...p, audience: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                >
                  {["regulator","auditor","executive","public"].map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Pulls latest inside snapshot, applies conservative projection (+CRTA seal), and auto-detects divergences (IOPD).
            </p>
            <button onClick={handleBroadcast} className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded text-sm font-medium">
              Compose &amp; Seal Broadcast (IOPH + IOPB)
            </button>
          </div>

          <div className="space-y-2">
            {broadcasts.length === 0 ? (
              <div className="text-center py-12 text-slate-600">No broadcasts yet</div>
            ) : broadcasts.map(b => (
              <div key={b.broadcast_id} className="p-4 rounded-xl border border-purple-500/10 bg-slate-900">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="font-medium text-slate-200">{b.title}</div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs px-2 py-0.5 rounded border ${AUDIENCE_COLOR[b.audience] ?? ""}`}>{b.audience}</span>
                      <CrtaTag tag={b.crta_tag} />
                    </div>
                    <div className="text-xs text-slate-500 mt-1">{fmt(b.created_at)}</div>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <div className="font-mono">{b.control_count} controls</div>
                    <button
                      onClick={() => setSubmitForm(p => ({ ...p, broadcast_id: b.broadcast_id }))}
                      className="mt-1 text-green-400 hover:text-green-300 text-xs underline"
                    >
                      Select for submission →
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  {Object.entries((b.framework_scores as Record<string,number>) || {}).map(([fw, val]) => (
                    <ScoreBar key={fw} label={fw} value={val} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Divergence Alerts ────────────────────────────────────────────── */}
      {tab === "Divergence Alerts" && (
        <div className="space-y-3">
          <p className="text-slate-500 text-sm">
            IOPD auto-detects when an inside framework score diverges from its outside broadcast by more than 15 points.
            Reconcile each alert once the gap is explained or corrected.
          </p>
          {divergences.length === 0 ? (
            <div className="text-center py-12 text-slate-600">No divergence alerts — inside and outside views are converged</div>
          ) : divergences.map(d => (
            <div key={d.alert_id} className={`p-4 rounded-xl border ${SEVERITY_COLOR[d.severity] ?? "border-slate-700"}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-2 py-0.5 rounded border ${SEVERITY_COLOR[d.severity]}`}>{d.severity.toUpperCase()}</span>
                    <span className="text-sm font-medium text-slate-200">{d.divergence_type.replace("framework_gap:", "")}</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${d.status === "open" ? "bg-red-500/10 text-red-400" : "bg-green-500/10 text-green-400"}`}>
                      {d.status}
                    </span>
                  </div>
                  <div className="flex gap-4 mt-2 text-sm">
                    <div><span className="text-blue-400">Inside:</span> <span className="text-slate-300">{d.inside_value}</span></div>
                    <div><span className="text-purple-400">Outside:</span> <span className="text-slate-300">{d.outside_value}</span></div>
                    <div><span className="text-slate-500">Δ</span> <span className="text-slate-300">{d.delta}</span></div>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <CrtaTag tag={d.crta_tag} />
                    <span className="text-slate-600 text-xs">{fmt(d.detected_at)}</span>
                  </div>
                </div>
                {d.status === "open" && (
                  <button onClick={() => reconcile(d.alert_id)} className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded text-xs font-medium shrink-0">
                    Reconcile
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Perimeter Relay ───────────────────────────────────────────────── */}
      {tab === "Perimeter Relay" && (
        <div className="space-y-5">
          <div className="p-4 rounded-xl border border-teal-500/20 bg-slate-900">
            <h3 className="font-semibold text-slate-200 mb-3">IOPC — Create Perimeter Evidence Relay</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
              <div>
                <label className="text-xs text-slate-500 block mb-1">Evidence Type</label>
                <select
                  value={relayForm.evidence_type}
                  onChange={e => setRelayForm(p => ({ ...p, evidence_type: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                >
                  {["posture_snapshot","drift","attestation","ncr","kev_match"].map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Destination</label>
                <input
                  value={relayForm.destination}
                  onChange={e => setRelayForm(p => ({ ...p, destination: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Payload Hash (auto if blank)</label>
                <input
                  placeholder="sha256-auto"
                  value={relayForm.payload_hash}
                  onChange={e => setRelayForm(p => ({ ...p, payload_hash: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                />
              </div>
            </div>
            <button onClick={handleRelay} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded text-sm font-medium">
              Seal &amp; Record Relay (IOPC)
            </button>
          </div>
          <div className="space-y-2">
            {relays.length === 0 ? <div className="text-center py-12 text-slate-600">No relay records yet</div>
              : relays.map(r => (
              <div key={r.relay_id} className="flex items-center gap-4 p-3 rounded-lg bg-slate-900 border border-slate-800 text-sm">
                <span className={`text-xs px-2 py-0.5 rounded border ${r.direction === "inside_to_outside" ? "bg-teal-500/10 text-teal-400 border-teal-500/30" : "bg-orange-500/10 text-orange-400 border-orange-500/30"}`}>
                  {r.direction === "inside_to_outside" ? "→ OUT" : "← IN"}
                </span>
                <span className="text-slate-300 font-medium">{r.evidence_type}</span>
                <span className="text-slate-500">→ {r.destination}</span>
                <CrtaTag tag={r.crta_tag} />
                <span className="text-slate-600 text-xs ml-auto">{fmt(r.relayed_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Visibility Gates ──────────────────────────────────────────────── */}
      {tab === "Visibility Gates" && (
        <div className="space-y-4">
          <p className="text-slate-500 text-sm">IOPE — Controls exactly which fields each external stakeholder can see in the outside broadcast.</p>
          {gates.length === 0 ? <div className="text-center py-12 text-slate-600">No gates configured</div>
            : gates.map(g => (
            <div key={g.gate_id} className="p-4 rounded-xl border border-amber-500/10 bg-slate-900">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="font-medium text-slate-200">{g.stakeholder}</div>
                  <span className="text-xs px-2 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded mt-1 inline-block">{g.stakeholder_type}</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded border ${g.active ? "bg-green-500/10 text-green-400 border-green-500/30" : "bg-slate-700 text-slate-500 border-slate-600"}`}>
                  {g.active ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-500 mb-1">✅ Visible</div>
                  <div className="flex flex-wrap gap-1">
                    {(g.visible_fields as string[]).map((f: string) => (
                      <span key={f} className="px-1.5 py-0.5 bg-green-500/10 text-green-400 rounded">{f}</span>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 mb-1">🚫 Masked</div>
                  <div className="flex flex-wrap gap-1">
                    {(g.masked_fields as string[]).map((f: string) => (
                      <span key={f} className="px-1.5 py-0.5 bg-red-500/10 text-red-400 rounded">{f}</span>
                    ))}
                    {(g.masked_fields as string[]).length === 0 && <span className="text-slate-600">none</span>}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Regulatory Bridge ────────────────────────────────────────────── */}
      {tab === "Regulatory Bridge" && (
        <div className="space-y-5">
          <div className="p-4 rounded-xl border border-green-500/20 bg-slate-900">
            <h3 className="font-semibold text-slate-200 mb-3">IOPF — Submit to Regulatory Framework</h3>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-xs text-slate-500 block mb-1">Framework</label>
                <select
                  value={submitForm.framework}
                  onChange={e => setSubmitForm(p => ({ ...p, framework: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                >
                  {["NIST_800_53","CMMC_L2","FedRAMP_Mod","ISO_27001","NERC_CIP"].map(f => <option key={f} value={f}>{f.replace(/_/g," ")}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Broadcast to Submit</label>
                <select
                  value={submitForm.broadcast_id}
                  onChange={e => setSubmitForm(p => ({ ...p, broadcast_id: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200"
                >
                  <option value="">— select a broadcast —</option>
                  {broadcasts.map(b => <option key={b.broadcast_id} value={b.broadcast_id}>{b.title} ({b.audience})</option>)}
                </select>
              </div>
            </div>
            <button onClick={handleRegSubmit} className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded text-sm font-medium">
              Submit to Framework (IOPF)
            </button>
          </div>
          <p className="text-slate-500 text-sm">Each submission is CRTA-sealed with a unique GP-IOP reference number for chain-of-custody.</p>
        </div>
      )}

      {/* ── Audit Trail ───────────────────────────────────────────────────── */}
      {tab === "Audit Trail" && (
        <div className="space-y-2">
          <p className="text-slate-500 text-sm mb-3">IOPI — Every IOP event is CRTA-chain-linked for replay.</p>
          {audit.length === 0 ? <div className="text-center py-12 text-slate-600">No audit events yet</div>
            : audit.map((e, i) => (
            <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs">
              <div className="shrink-0 w-40 text-slate-500">{fmt(e.ts)}</div>
              <div className="flex-1">
                <span className="text-indigo-400 font-mono">{e.event_type}</span>
                <span className="text-slate-600 mx-2">·</span>
                <span className="text-slate-400">{e.actor}</span>
                {Object.keys(e.payload || {}).length > 0 && (
                  <div className="text-slate-600 mt-0.5 font-mono truncate">{JSON.stringify(e.payload)}</div>
                )}
              </div>
              <CrtaTag tag={e.crta_tag} />
              {e.prev_crta_tag && (
                <span className="text-slate-700 text-[10px] font-mono">← {e.prev_crta_tag.slice(0,8)}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Convergence Report ────────────────────────────────────────────── */}
      {tab === "Convergence Report" && (
        <div className="space-y-5">
          {report ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label:"Convergence Score",    value:report.convergence_score === null ? "Unavailable" : `${report.convergence_score}/100`, badge:report.convergence_posture },
                  { label:"Inside Snapshots",      value:String(report.inside.total_snapshots) },
                  { label:"Outside Broadcasts",    value:String(report.outside.total_broadcasts) },
                  { label:"Open Divergences",      value:String(report.divergences.open), red: report.divergences.open > 0 },
                ].map(s => (
                  <div key={s.label} className={`p-4 rounded-xl border ${s.red ? "bg-red-500/5 border-red-500/30" : "bg-slate-900 border-slate-800"}`}>
                    <div className={`text-2xl font-bold ${s.red ? "text-red-400" : "text-white"}`}>{s.value}</div>
                    {s.badge && (
                      <div className={`text-xs mt-0.5 font-semibold ${
                        s.badge === "CONVERGED" ? "text-emerald-400"
                        : s.badge === "DRIFTING" ? "text-yellow-400"
                        : "text-red-400"
                      }`}>{s.badge}</div>
                    )}
                    <div className="text-slate-500 text-xs">{s.label}</div>
                  </div>
                ))}
              </div>

              <div className="grid md:grid-cols-3 gap-4 text-sm">
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400 font-semibold mb-2">Divergence Summary</div>
                  <div className="space-y-1 text-slate-300">
                    <div className="flex justify-between"><span>Total detected</span><span>{report.divergences.total}</span></div>
                    <div className="flex justify-between"><span className="text-red-400">Open</span><span>{report.divergences.open}</span></div>
                    <div className="flex justify-between"><span className="text-green-400">Resolved</span><span>{report.divergences.resolved}</span></div>
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400 font-semibold mb-2">Evidence Activity</div>
                  <div className="space-y-1 text-slate-300">
                    <div className="flex justify-between"><span>Perimeter relays</span><span>{report.evidence_relays_total}</span></div>
                    <div className="flex justify-between"><span>Regulatory submissions</span><span>{report.regulatory_submissions_total}</span></div>
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400 font-semibold mb-2">Report Seal</div>
                  <div className="space-y-1">
                    <CrtaTag tag={report.report_crta_tag} />
                    <div className="text-slate-600 text-xs mt-1">{fmt(report.generated_at)}</div>
                  </div>
                </div>
              </div>

              <button onClick={loadAll} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-sm font-medium">
                Refresh Report (IOPQ)
              </button>
            </>
          ) : (
            <div className="text-center py-12 text-slate-600">Generating report…</div>
          )}
        </div>
      )}
    </div>
  );
}
