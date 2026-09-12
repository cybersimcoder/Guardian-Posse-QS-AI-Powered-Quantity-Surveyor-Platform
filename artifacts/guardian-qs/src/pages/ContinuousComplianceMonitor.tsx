/**
 * FAM-CPM — Continuous Compliance Posture Monitor Dashboard
 * GP-#2465–#2474 · GP-NP-153
 *
 * Live control health across NIST/CMMC/FedRAMP, composite score engine,
 * evidence freshness tracking, drift detection, multi-framework mapping,
 * deficiency pipeline, executive attestation.
 */
import { useState, useEffect, useCallback } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Control {
  id: number;
  control_id: string;
  family: string;
  framework: string;
  title: string;
  status: string;
  weight: number;
  evidence_ref: string | null;
  evidence_at: string | null;
  next_review_date: string | null;
  deficiency_note: string | null;
  receipt_crta: string;
  updated_at: string;
}

interface Stats {
  total_controls: number;
  compliant: number;
  partially_compliant: number;
  non_compliant: number;
  unknown: number;
  latest_score: number | null;
  last_drift: number;
  open_deficiencies: number;
}

interface ScoreResult {
  score: number;
  by_family: Record<string, number>;
  by_status: Record<string, number>;
  rating: string;
}

interface Snapshot {
  snapshot_id: string;
  score: number;
  drift_from_prev: number;
  control_count: number;
  receipt_crta: string;
  created_at: string;
}

interface Attestation {
  attestation_id: string;
  score: number;
  rating: string;
  attested_by: string;
  statement: string;
  valid_days: number;
  expires_at: string;
  receipt_crta: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
async function cpmFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE}/api/cpm${path}`, {
    ...options,
    credentials: "include",
    headers: apiHeaders(options.headers as Record<string, string> | undefined),
  });
  const payload = await response.json().catch(() => null) as ({ error?: string } & T) | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Continuous Compliance API returned HTTP ${response.status}`);
  }
  if (!payload) throw new Error("Continuous Compliance API returned an empty response");
  return payload;
}

function fmt(iso: string) {
  try { return new Date(iso).toLocaleDateString(undefined, { dateStyle: "short" }); }
  catch { return iso; }
}

function scoreColor(s: number) {
  return s >= 85 ? "text-emerald-400" : s >= 70 ? "text-amber-400" : s >= 50 ? "text-orange-400" : "text-red-400";
}
function scoreBg(s: number) {
  return s >= 85 ? "border-emerald-500/25 bg-emerald-500/5" : s >= 70 ? "border-amber-500/25 bg-amber-500/5" :
    s >= 50 ? "border-orange-500/25 bg-orange-500/5" : "border-red-500/25 bg-red-500/5";
}

const STATUS_PILL: Record<string, string> = {
  compliant:           "text-emerald-400 border-emerald-500/30",
  partially_compliant: "text-amber-400 border-amber-500/30",
  non_compliant:       "text-red-400 border-red-500/30",
  unknown:             "text-white/30 border-white/10",
};

// CPMC gauge
function ScoreGauge({ score }: { score: number }) {
  const r = 52, c = 2 * Math.PI * r;
  const filled = (score / 100) * c;
  const col = score >= 85 ? "#34d399" : score >= 70 ? "#f59e0b" : score >= 50 ? "#f97316" : "#ef4444";
  return (
    <svg width="140" height="140" viewBox="0 0 140 140">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#0f172a" strokeWidth="10" />
      <circle cx="70" cy="70" r={r} fill="none" stroke={col} strokeWidth="10"
        strokeDasharray={`${filled} ${c}`} strokeLinecap="round" transform="rotate(-90 70 70)" />
      <text x="70" y="65" textAnchor="middle" fill={col} fontSize="28" fontWeight="700" fontFamily="monospace">{score}</text>
      <text x="70" y="85" textAnchor="middle" fill="rgba(255,255,255,0.3)" fontSize="10" fontFamily="monospace">/100</text>
    </svg>
  );
}

// ── Control row ───────────────────────────────────────────────────────────────
function ControlRow({ control, onUpdate }: {
  control: Control;
  onUpdate: (id: string, data: object) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [newStatus, setNewStatus] = useState(control.status);
  const [evidenceRef, setEvidenceRef] = useState(control.evidence_ref ?? "");
  const [note, setNote] = useState(control.deficiency_note ?? "");

  return (
    <div className={`border rounded-xl overflow-hidden transition-all ${
      control.status === "non_compliant" ? "border-red-500/25" :
      control.status === "partially_compliant" ? "border-amber-500/20" :
      control.status === "compliant" ? "border-emerald-500/15" : "border-white/8"
    }`}>
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setExpanded(e => !e)}>
        <span className="font-mono text-xs text-sky-400/70 w-12 shrink-0">{control.control_id}</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-white/70 truncate">{control.title}</p>
          <p className="text-[10px] text-white/25 font-mono">{control.family} · w={control.weight}</p>
        </div>
        {control.evidence_at && (
          <span className="text-[9px] text-white/20 font-mono hidden sm:block">Evid: {fmt(control.evidence_at)}</span>
        )}
        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded shrink-0 ${STATUS_PILL[control.status] ?? "text-white/20 border-white/8"}`}>
          {control.status.replace(/_/g," ")}
        </span>
      </div>
      {expanded && (
        <div className="border-t border-white/8 p-4 space-y-3">
          {editing ? (
            <div className="space-y-2">
              <select value={newStatus} onChange={e => setNewStatus(e.target.value)}
                className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none">
                {["compliant","partially_compliant","non_compliant","unknown"].map(s => (
                  <option key={s} value={s}>{s.replace(/_/g," ")}</option>
                ))}
              </select>
              <input type="text" value={evidenceRef} onChange={e => setEvidenceRef(e.target.value)}
                placeholder="Evidence reference (ticket, doc, scan result…)"
                className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-white/30"
              />
              <input type="text" value={note} onChange={e => setNote(e.target.value)}
                placeholder="Deficiency note (if non-compliant)…"
                className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400"
              />
              <div className="flex gap-2">
                <button onClick={async () => {
                  await onUpdate(control.control_id, { status: newStatus, evidence_ref: evidenceRef || undefined, deficiency_note: note || undefined });
                  setEditing(false);
                }} className="px-3 py-1.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs rounded-lg hover:bg-emerald-500/25 transition-all">
                  Save
                </button>
                <button onClick={() => setEditing(false)} className="px-3 py-1.5 border border-white/10 text-white/30 text-xs rounded-lg hover:border-white/20 transition-all">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setEditing(true)}
                className="text-xs border border-white/15 text-white/40 px-3 py-1.5 rounded-lg hover:border-white/25 transition-all">
                Update Status
              </button>
              <a href={`${BASE}/api/cpm/framework-map/${control.family}`} target="_blank" rel="noreferrer"
                className="text-xs border border-sky-500/20 text-sky-400/60 px-3 py-1.5 rounded-lg hover:border-sky-500/30 transition-all">
                Framework Map (CPMF)
              </a>
            </div>
          )}
          {control.deficiency_note && (
            <p className="text-xs text-red-400/60 font-mono">{control.deficiency_note}</p>
          )}
          <p className="text-[8px] font-mono text-white/15 truncate">{control.receipt_crta}</p>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ContinuousComplianceMonitor() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [scoreResult, setScoreResult] = useState<ScoreResult | null>(null);
  const [controls, setControls] = useState<Control[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [deficiencies, setDeficiencies] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview"|"controls"|"drift"|"deficiencies"|"attest">("overview");
  const [familyFilter, setFamilyFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [attesting, setAttesting] = useState(false);
  const [attestResult, setAttestResult] = useState<Attestation | null>(null);
  const [attestBy, setAttestBy] = useState("CISO");
  const [snapshotting, setSnapshotting] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (familyFilter) params.set("family", familyFilter);
      if (statusFilter) params.set("status", statusFilter);
      const [sd, sc, cd, snapd, defd] = await Promise.all([
        cpmFetch<Stats>("/stats"),
        cpmFetch<ScoreResult>("/score"),
        cpmFetch<{ controls: Control[] }>(`/controls?${params}`),
        cpmFetch<{ snapshots: Snapshot[] }>("/drift?limit=15"),
        cpmFetch<{ deficiencies: unknown[] }>("/deficiencies"),
      ]);
      setStats(sd);
      setScoreResult(sc);
      setControls(cd.controls ?? []);
      setSnapshots(snapd.snapshots ?? []);
      setDeficiencies(defd.deficiencies ?? []);
      setLastRefreshedAt(new Date().toISOString());
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Unable to load compliance posture" });
    }
    finally { setLoading(false); }
  }, [familyFilter, statusFilter]);

  useEffect(() => { load(); }, [load]);

  async function updateControl(id: string, data: object) {
    await cpmFetch(`/controls/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    await load();
  }

  async function attest() {
    setAttesting(true);
    setNotice(null);
    try {
      const r = await cpmFetch<Attestation>("/attest", {
        method: "POST",
        body: JSON.stringify({ attested_by: attestBy }),
      });
      setAttestResult(r);
      setNotice({ kind: "success", text: `Attestation ${r.attestation_id} generated and retained.` });
      await load();
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Attestation generation failed" });
    } finally { setAttesting(false); }
  }

  async function triggerSnapshot() {
    setSnapshotting(true);
    setNotice(null);
    try {
      const result = await cpmFetch<{ snapshot: Snapshot }>("/snapshot", { method: "POST" });
      await load();
      setNotice({
        kind: "success",
        text: `Posture refreshed · ${result.snapshot.score}/100 · drift ${result.snapshot.drift_from_prev >= 0 ? "+" : ""}${result.snapshot.drift_from_prev}.`,
      });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Posture refresh failed" });
    } finally { setSnapshotting(false); }
  }

  const ALL_FAMILIES = [
    "access-control","audit-accountability","configuration-mgmt","incident-response",
    "identification-authn","risk-assessment","system-integrity","protection-assessment",
    "media-protection","personnel-security",
  ];

  const TABS = ["overview","controls","drift","deficiencies","attest"] as const;

  return (
    <>
      <SiteMeta title="Continuous Compliance Monitor · GP" description="FAM-CPM — Live NIST/CMMC control health, compliance score engine, drift detection, deficiency pipeline, executive attestation." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-CPM · GP-#2465–#2474 · GP-NP-153</p>
            <h1 className="text-2xl font-bold">Continuous Compliance Posture Monitor</h1>
            <p className="text-white/40 text-sm mt-1">NIST SP 800-137 ISCM · CMMC L2 CA.2.157 · Evidence freshness · Drift detection · Attestation</p>
          </div>
          <button onClick={triggerSnapshot} disabled={snapshotting}
            className="shrink-0 flex items-center gap-2 px-4 py-2 bg-sky-500/15 border border-sky-500/30 text-sky-400 text-sm rounded-lg hover:bg-sky-500/25 transition-all disabled:opacity-50">
            {snapshotting ? "…" : "⟳"} Refresh Posture
          </button>
        </div>

        <div className="mb-5 flex flex-col gap-2">
          {lastRefreshedAt && (
            <p className="text-[10px] font-mono text-white/25">
              Live posture loaded {new Date(lastRefreshedAt).toLocaleString()}
            </p>
          )}
          {notice && (
            <div role="status" className={`rounded-lg border px-4 py-3 text-xs ${
              notice.kind === "success"
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/25 bg-red-500/10 text-red-300"
            }`}>
              {notice.text}
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-sky-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading compliance posture…</p>
          </div>
        ) : (
          <>
            {/* Stats strip */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                {[
                  { label: "Compliant", value: stats.compliant, color: "text-emerald-400" },
                  { label: "Partial", value: stats.partially_compliant, color: "text-amber-400" },
                  { label: "Non-Compliant", value: stats.non_compliant, color: stats.non_compliant > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Open Deficiencies", value: stats.open_deficiencies, color: stats.open_deficiencies > 0 ? "text-orange-400" : "text-emerald-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-sky-400 text-sky-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Overview */}
            {tab === "overview" && scoreResult && (
              <div className="grid sm:grid-cols-[auto_1fr] gap-6">
                <div className="flex flex-col items-center gap-3">
                  <ScoreGauge score={scoreResult.score} />
                  <span className={`text-sm font-bold font-mono ${scoreColor(scoreResult.score)}`}>{scoreResult.rating}</span>
                  {stats?.last_drift !== 0 && (
                    <span className={`text-xs font-mono ${(stats?.last_drift ?? 0) > 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {(stats?.last_drift ?? 0) > 0 ? "+" : ""}{stats?.last_drift ?? 0} pts vs last snapshot (CPME)
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">Compliance Score by Control Family (CPMC)</p>
                  <div className="space-y-2">
                    {Object.entries(scoreResult.by_family).sort((a,b) => a[1] - b[1]).map(([family, score]) => (
                      <div key={family}>
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-xs text-white/40 capitalize">{family.replace(/-/g," ")}</span>
                          <span className={`text-xs font-mono ${scoreColor(score)}`}>{score}%</span>
                        </div>
                        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${score >= 85 ? "bg-emerald-500/50" : score >= 70 ? "bg-amber-500/50" : "bg-red-500/50"}`}
                            style={{ width: `${score}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Controls */}
            {tab === "controls" && (
              <div>
                <div className="flex flex-wrap gap-2 mb-4">
                  <select value={familyFilter} onChange={e => setFamilyFilter(e.target.value)}
                    className="bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none">
                    <option value="">All families</option>
                    {ALL_FAMILIES.map(f => <option key={f} value={f}>{f.replace(/-/g," ")}</option>)}
                  </select>
                  {["","compliant","partially_compliant","non_compliant","unknown"].map(s => (
                    <button key={s} onClick={() => setStatusFilter(s)}
                      className={`text-xs font-mono border px-2.5 py-1.5 rounded-lg transition-all ${
                        statusFilter === s ? "border-sky-500/40 bg-sky-500/15 text-sky-400" : "border-white/10 text-white/30 hover:border-white/20"
                      }`}>{s.replace(/_/g," ") || "all"}</button>
                  ))}
                </div>
                <div className="space-y-2">
                  {controls.map(c => (
                    <ControlRow key={c.control_id} control={c} onUpdate={updateControl} />
                  ))}
                </div>
              </div>
            )}

            {/* Drift */}
            {tab === "drift" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CPME · Compliance Drift History — snapshots every 30 minutes</p>
                {snapshots.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">No snapshots yet — first snapshot runs at startup.</div>
                ) : (
                  <>
                    <div className="flex items-end gap-1 h-24 mb-4 border-b border-white/5 pb-2">
                      {snapshots.slice().reverse().map((s, i) => (
                        <div key={i} className="flex-1 flex flex-col items-center justify-end">
                          <div className={`w-full rounded-t-sm ${scoreColor(s.score).replace("text-","bg-").replace("400","500/50")}`}
                            style={{ height: `${s.score}%`, opacity: 0.6 }}
                            title={`${s.score}/100 — ${new Date(s.created_at).toLocaleTimeString()}`} />
                        </div>
                      ))}
                    </div>
                    <div className="border border-white/8 rounded-xl overflow-hidden">
                      {snapshots.map(s => (
                        <div key={s.snapshot_id} className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-white/5 last:border-0 text-xs">
                          <span className={`font-bold font-mono ${scoreColor(s.score)}`}>{s.score}/100</span>
                          <span className={`font-mono text-[10px] ${(s.drift_from_prev ?? 0) > 0 ? "text-emerald-400" : (s.drift_from_prev ?? 0) < 0 ? "text-red-400" : "text-white/20"}`}>
                            {(s.drift_from_prev ?? 0) > 0 ? "↑" : (s.drift_from_prev ?? 0) < 0 ? "↓" : "="}{Math.abs(s.drift_from_prev ?? 0)}
                          </span>
                          <span className="text-white/30">{s.control_count} controls</span>
                          <span className="text-white/20 font-mono text-[9px] ml-auto">{fmt(s.created_at)}</span>
                          <a href={`${BASE}/api/cpm/evidence/${s.snapshot_id}`} target="_blank" rel="noreferrer"
                            className="text-[9px] text-white/20 hover:text-white/40 transition-colors">CPMJ →</a>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Deficiencies */}
            {tab === "deficiencies" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CPMH · Deficiency Pipeline — gaps → SOC/VPR/POAM actions</p>
                {deficiencies.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">
                    No deficiencies — update a control to non_compliant to generate one.
                  </div>
                ) : (
                  <div className="border border-white/8 rounded-xl overflow-hidden">
                    {(deficiencies as Array<Record<string, string>>).map(d => (
                      <div key={d.deficiency_id} className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-white/5 last:border-0 text-xs">
                        <span className={`font-mono text-[9px] border px-1.5 py-0.5 rounded ${
                          d.severity === "critical" || d.severity === "high" ? "text-red-400 border-red-500/25" :
                          d.severity === "moderate" ? "text-amber-400 border-amber-500/25" : "text-white/30 border-white/10"
                        }`}>{d.severity}</span>
                        <span className="text-sky-400/60 font-mono text-[10px]">{d.control_id}</span>
                        <span className="text-white/60 flex-1">{d.description}</span>
                        {d.action_type && <span className="text-purple-400/60 text-[9px] font-mono">{d.action_type}</span>}
                        <span className="text-white/20 font-mono text-[9px]">{fmt(d.created_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Attestation */}
            {tab === "attest" && (
              <div className="grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-4">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">CPMI · Compliance Attestation Generator</p>
                  <div>
                    <label className="block text-xs text-white/40 mb-1">Attested By</label>
                    <input type="text" value={attestBy} onChange={e => setAttestBy(e.target.value)}
                      placeholder="CISO, Compliance Officer…"
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  {scoreResult && (
                    <div className={`border rounded-lg p-3 ${scoreBg(scoreResult.score)}`}>
                      <p className="text-xs text-white/40 mb-1">Current Posture</p>
                      <p className={`text-2xl font-bold font-mono ${scoreColor(scoreResult.score)}`}>{scoreResult.score}/100 — {scoreResult.rating}</p>
                    </div>
                  )}
                  <button onClick={attest} disabled={attesting || !attestBy.trim()}
                    className="w-full py-2.5 bg-sky-500/15 border border-sky-500/30 text-sky-400 text-sm font-mono rounded-lg hover:bg-sky-500/25 transition-all disabled:opacity-50">
                    {attesting ? "Generating…" : "Generate Attestation (CPMI)"}
                  </button>
                </div>
                <div>
                  {attestResult ? (
                    <div className={`border rounded-xl p-5 space-y-4 ${scoreBg(attestResult.score)}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest">Attestation generated</p>
                          <p className="mt-1 text-xs font-mono text-white/45">{attestResult.attestation_id}</p>
                        </div>
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-mono text-emerald-300">
                          RETAINED
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <div>
                          <p className="text-[9px] uppercase tracking-wider text-white/25">Posture</p>
                          <p className={`text-xl font-bold font-mono ${scoreColor(attestResult.score)}`}>{attestResult.score}/100</p>
                        </div>
                        <div>
                          <p className="text-[9px] uppercase tracking-wider text-white/25">Rating</p>
                          <p className="text-sm font-mono text-white/70">{attestResult.rating}</p>
                        </div>
                        <div>
                          <p className="text-[9px] uppercase tracking-wider text-white/25">Validity</p>
                          <p className="text-sm font-mono text-white/70">{attestResult.valid_days} days</p>
                        </div>
                      </div>
                      <p className="text-xs text-white/60 leading-relaxed">{attestResult.statement}</p>
                      <div className="grid sm:grid-cols-2 gap-2 text-xs text-white/40">
                        <div>Attested by: <span className="text-white/65">{attestResult.attested_by}</span></div>
                        <div>Valid until: <span className="text-white/65">{fmt(attestResult.expires_at)}</span></div>
                      </div>
                      <div className="rounded-lg border border-white/8 bg-black/20 p-3">
                        <p className="mb-1 text-[9px] uppercase tracking-wider text-white/25">CRTA receipt</p>
                        <p className="break-all text-[10px] font-mono text-sky-300/70">{attestResult.receipt_crta}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="border border-white/8 rounded-xl p-5 flex flex-col items-center justify-center h-full min-h-64 text-white/20">
                      <p className="text-3xl mb-2">✦</p>
                      <p className="text-sm">Click Generate to produce a CRTA-sealed compliance attestation</p>
                      <p className="text-xs mt-1 text-center opacity-60">Regulatory refs: NIST CA-7 · FISMA §3554 · CMMC CA.3.161</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-CPM Invention Manifest · GP-NP-153</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["CPMA","GP-#2465","Control Health Monitor — live control status across NIST/CMMC"],
                  ["CPMB","GP-#2466","Evidence Freshness Tracker — stale evidence detection (90-day)"],
                  ["CPMC","GP-#2467","Compliance Score Engine — real-time weighted composite 0–100"],
                  ["CPMD","GP-#2468","Regulatory Change Detector — reg updates → control impact map"],
                  ["CPME","GP-#2469","Compliance Drift Detector — posture degradation alerting (30m)"],
                  ["CPMF","GP-#2470","Multi-Framework Mapper — NIST↔CMMC↔FedRAMP↔DISA mapping"],
                  ["CPMG","GP-#2471","Compliance Scheduler — periodic control reassessment queue"],
                  ["CPMH","GP-#2472","Deficiency Pipeline — gaps → SOC/VPR/POAM action items"],
                  ["CPMI","GP-#2473","Compliance Attestation Generator — exec CRTA-sealed attestation"],
                  ["CPMJ","GP-#2474","Compliance Evidence Archive — immutable CRTA-chained snapshots"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-sky-400/60 w-10 shrink-0">{id}</span>
                    <span className="text-white/20 font-mono w-16 shrink-0">{gp}</span>
                    <span className="text-white/40">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
