/**
 * FAM-STC — Sovereign Threat Classifier Dashboard
 * GP-#2425–#2434 · GP-NP-149
 *
 * MITRE ATT&CK classification, kill-chain mapping, playbook routing,
 * threat correlation into incidents, Navigator export, evidence bundles.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface Classification {
  class_id: string;
  source_type: string;
  raw_text: string;
  tactic: string;
  tactic_id: string;
  technique: string;
  technique_id: string;
  confidence: number;
  kill_chain_stage: string;
  kill_chain_index: number;
  triage: string;
  playbook_ids: string[];
  incident_id: string | null;
  receipt_crta: string;
  created_at: string;
}

interface Incident {
  id: number;
  incident_id: string;
  name: string;
  status: string;
  severity: number;
  tactic_ids: string[];
  class_ids: string[];
  opened_at: string;
}

interface Playbook {
  id: string;
  name: string;
  priority: string;
  tactics: string[];
  nistRef: string;
  steps: string[];
}

interface Stats {
  total_classifications: number;
  by_triage: Record<string, number>;
  top_tactics: Array<{ tactic: string; tacticId: string; count: number }>;
  open_incidents: number;
}

interface ClassifyResult {
  class_id: string;
  tactic: { name: string; id: string };
  technique: { name: string; id: string };
  kill_chain: { stage: string; index: number; description: string };
  confidence: number;
  triage: string;
  playbooks: Array<{ id: string; name: string; priority: string; nistRef: string }>;
  receipt_crta: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(iso: string) {
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const TRIAGE_STYLE: Record<string, string> = {
  ESCALATE: "bg-red-500/15 text-red-400 border-red-500/30",
  QUEUE:    "bg-amber-500/15 text-amber-400 border-amber-500/30",
  MONITOR:  "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

const KC_COLORS = [
  "#334155", "#1e3a5f", "#1e4d3f", "#0e3d6e", "#2d1d60",
  "#3d1d24", "#4a1515",
];

// Kill chain visual
function KillChainBar({ current }: { current: number }) {
  const stages = ["Recon", "Weapon", "Delivery", "Exploit", "Install", "C2", "Actions"];
  return (
    <div className="flex gap-0.5 items-end">
      {stages.map((s, i) => {
        const idx = i + 1;
        const active = idx === current;
        const passed = idx < current;
        return (
          <div key={s} className="flex flex-col items-center gap-0.5 flex-1" title={s}>
            <div
              className={`w-full rounded-sm transition-all ${
                active ? "h-6" : passed ? "h-3" : "h-1.5"
              }`}
              style={{
                background: active ? "#ef4444" : passed ? KC_COLORS[i] : "#1e293b",
                opacity: active ? 1 : passed ? 0.6 : 0.3,
              }}
            />
            <span className={`text-[8px] font-mono ${active ? "text-red-400" : "text-white/20"}`}>
              {idx}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SovereignThreatClassifier() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [classifications, setClassifications] = useState<Classification[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"classify" | "archive" | "incidents" | "playbooks" | "navigator">("classify");

  // Classify form
  const [inputText, setInputText] = useState("");
  const [severity, setSeverity] = useState(50);
  const [sourceType, setSourceType] = useState("manual");
  const [aiEnrich, setAiEnrich] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [lastResult, setLastResult] = useState<ClassifyResult | null>(null);

  // Incident actions
  const [closingId, setClosingId] = useState<string | null>(null);
  const [correlating, setCorrelating] = useState(false);

  // Selected playbook
  const [selectedPlaybook, setSelectedPlaybook] = useState<Playbook | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, cd, id, pd] = await Promise.all([
        fetch(`${BASE}/stc/stats`).then(r => r.json()),
        fetch(`${BASE}/stc/classifications?limit=20`).then(r => r.json()),
        fetch(`${BASE}/stc/incidents?status=open`).then(r => r.json()),
        fetch(`${BASE}/stc/playbooks`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setClassifications((cd.classifications ?? []) as Classification[]);
      setIncidents((id.incidents ?? []) as Incident[]);
      setPlaybooks((pd.playbooks ?? []) as Playbook[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function classify() {
    if (!inputText.trim()) return;
    setClassifying(true);
    setLastResult(null);
    try {
      const r = await fetch(`${BASE}/stc/classify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputText, severity, source_type: sourceType, ai_enrich: aiEnrich }),
      }).then(d => d.json()) as ClassifyResult;
      setLastResult(r);
      await load();
    } finally { setClassifying(false); }
  }

  async function correlate() {
    setCorrelating(true);
    try {
      await fetch(`${BASE}/stc/correlate`, { method: "POST" });
      await load();
    } finally { setCorrelating(false); }
  }

  async function closeIncident(id: string) {
    setClosingId(id);
    try {
      await fetch(`${BASE}/stc/incidents/${id}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: "Closed via STC dashboard" }),
      });
      await load();
    } finally { setClosingId(null); }
  }

  const TABS = ["classify", "archive", "incidents", "playbooks", "navigator"] as const;

  return (
    <>
      <SiteMeta title="Sovereign Threat Classifier · GP" description="FAM-STC — MITRE ATT&CK threat classification, kill-chain mapping, and SP 800-61 playbook routing." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-6xl mx-auto">

        {/* Header */}
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-STC · GP-#2425–#2434 · GP-NP-149</p>
          <h1 className="text-2xl font-bold">Sovereign Threat Classifier</h1>
          <p className="text-white/40 text-sm mt-1">MITRE ATT&CK v14 · Lockheed Martin Kill Chain · NIST SP 800-61 Rev 2 Playbooks</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-red-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading threat intelligence…</p>
          </div>
        ) : (
          <>
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                {[
                  { label: "Total Classifications", value: stats.total_classifications, color: "text-sky-400" },
                  { label: "ESCALATE", value: stats.by_triage?.ESCALATE ?? 0, color: "text-red-400" },
                  { label: "Open Incidents", value: stats.open_incidents, color: "text-orange-400" },
                  { label: "Playbooks", value: 12, color: "text-purple-400" },
                ].map(stat => (
                  <div key={stat.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${stat.color}`}>{stat.value}</div>
                    <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono">{stat.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-red-400 text-red-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}
                >
                  {t}
                  {t === "incidents" && stats && stats.open_incidents > 0 ? ` (${stats.open_incidents})` : ""}
                </button>
              ))}
            </div>

            {/* Classify tab */}
            {tab === "classify" && (
              <div className="grid sm:grid-cols-2 gap-5">
                {/* Input */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-4">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">STCA · Threat Classification Input</p>
                  <div>
                    <label className="block text-xs text-white/50 mb-1.5">Threat indicator / description</label>
                    <textarea
                      rows={5}
                      value={inputText}
                      onChange={e => setInputText(e.target.value)}
                      placeholder="e.g. BBW loot: USB device captured /etc/passwd via HID attack · powershell.exe exec · LSASS dump detected · DNS tunnel to 185.220.x.x"
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-white font-mono resize-none focus:outline-none focus:border-red-400 placeholder-white/20"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-white/50 mb-1.5">Severity ({severity})</label>
                      <input
                        type="range" min={0} max={100} value={severity}
                        onChange={e => setSeverity(Number(e.target.value))}
                        className="w-full accent-red-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-white/50 mb-1.5">Source</label>
                      <select
                        value={sourceType}
                        onChange={e => setSourceType(e.target.value)}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-2 py-2 text-sm text-white focus:outline-none focus:border-red-400"
                      >
                        <option value="manual">Manual</option>
                        <option value="otw">OTW Feed</option>
                        <option value="hnl">HNL Log</option>
                        <option value="bbw">BBW Loot</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="ai-enrich" checked={aiEnrich} onChange={e => setAiEnrich(e.target.checked)} className="accent-red-400" />
                    <label htmlFor="ai-enrich" className="text-xs text-white/40 cursor-pointer">AI enrichment (GPT-4o-mini fallback for unknown indicators)</label>
                  </div>
                  <button
                    onClick={classify}
                    disabled={classifying || !inputText.trim()}
                    className="w-full py-2.5 bg-red-500/20 border border-red-500/30 text-red-400 text-sm font-mono rounded-lg hover:bg-red-500/30 transition-all disabled:opacity-50"
                  >
                    {classifying ? "Classifying…" : "Classify Threat (STCA)"}
                  </button>
                </div>

                {/* Result */}
                <div>
                  {lastResult ? (
                    <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-4">
                      <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Classification Result</p>

                      {/* Triage badge */}
                      <div className={`inline-block border text-xs font-mono font-bold px-3 py-1.5 rounded-lg ${TRIAGE_STYLE[lastResult.triage] ?? "text-white/30 border-white/10"}`}>
                        {lastResult.triage} TRIAGE
                      </div>

                      {/* ATT&CK */}
                      <div>
                        <p className="text-[10px] font-mono text-white/25 mb-1">MITRE ATT&CK</p>
                        <p className="text-sm font-semibold">{lastResult.tactic.name} <span className="text-white/30 text-xs">({lastResult.tactic.id})</span></p>
                        <p className="text-xs text-white/50">{lastResult.technique.name} <span className="text-white/25">({lastResult.technique.id})</span></p>
                        <div className="flex items-center gap-2 mt-1">
                          <div className="flex items-center gap-1">
                            <div className="h-1 bg-white/8 rounded-full w-16 overflow-hidden">
                              <div className="h-full rounded-full bg-sky-400" style={{ width: `${lastResult.confidence}%` }} />
                            </div>
                            <span className="text-[10px] text-sky-400 font-mono">{lastResult.confidence}% conf.</span>
                          </div>
                        </div>
                      </div>

                      {/* Kill Chain */}
                      <div>
                        <p className="text-[10px] font-mono text-white/25 mb-1.5">Kill Chain Stage {lastResult.kill_chain.index}/7</p>
                        <KillChainBar current={lastResult.kill_chain.index} />
                        <p className="text-[10px] text-white/30 mt-1">{lastResult.kill_chain.stage} — {lastResult.kill_chain.description}</p>
                      </div>

                      {/* Playbooks */}
                      {lastResult.playbooks.length > 0 && (
                        <div>
                          <p className="text-[10px] font-mono text-white/25 mb-1.5">Recommended Playbooks</p>
                          <div className="space-y-1.5">
                            {lastResult.playbooks.map(pb => (
                              <div
                                key={pb.id}
                                className="flex items-center justify-between border border-white/8 rounded-lg px-3 py-2 cursor-pointer hover:border-red-500/30 transition-colors"
                                onClick={() => {
                                  const full = playbooks.find(p => p.id === pb.id);
                                  if (full) { setSelectedPlaybook(full); setTab("playbooks"); }
                                }}
                              >
                                <div>
                                  <span className="text-xs font-mono text-white/60">{pb.id}</span>
                                  <span className="text-xs text-white/80 ml-2">{pb.name}</span>
                                </div>
                                <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${pb.priority === "critical" ? "text-red-400 border-red-500/30" : "text-amber-400 border-amber-500/30"}`}>
                                  {pb.priority}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* CRTA */}
                      <div className="text-[9px] text-white/20 font-mono border-t border-white/8 pt-2">
                        {lastResult.receipt_crta}
                      </div>
                    </div>
                  ) : (
                    <div className="border border-white/8 rounded-xl p-5 flex flex-col items-center justify-center h-full min-h-48 text-white/20">
                      <p className="text-3xl mb-2">⊛</p>
                      <p className="text-sm">Enter a threat indicator to classify</p>
                      <p className="text-xs mt-1">Supports text, log snippets, BBW loot, OTW threats</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Archive tab */}
            {tab === "archive" && (
              <div>
                {classifications.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">
                    No classifications yet — use the Classify tab to analyze threats.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {classifications.map(c => (
                      <div key={c.class_id} className="border border-white/8 bg-white/2 rounded-xl p-4">
                        <div className="flex flex-wrap items-start gap-3 mb-2">
                          <span className={`text-[10px] font-mono font-bold border px-2 py-0.5 rounded ${TRIAGE_STYLE[c.triage] ?? "text-white/30 border-white/10"}`}>{c.triage}</span>
                          <span className="text-xs font-semibold text-white/80">{c.tactic} › {c.technique}</span>
                          <span className="text-[10px] font-mono text-white/30 ml-auto">{fmt(c.created_at)}</span>
                        </div>
                        <p className="text-xs text-white/40 font-mono truncate mb-2">{c.raw_text}</p>
                        <div className="flex items-center gap-4">
                          <KillChainBar current={c.kill_chain_index} />
                          <div className="text-[10px] font-mono text-sky-400/60 shrink-0">{c.confidence}%</div>
                          {c.incident_id && (
                            <div className="text-[9px] font-mono text-orange-400/60 shrink-0">INC:{c.incident_id.slice(-8)}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Incidents tab */}
            {tab === "incidents" && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <p className="text-sm text-white/50">STCI · Correlated Threat Incidents</p>
                  <button
                    onClick={correlate}
                    disabled={correlating}
                    className="px-4 py-1.5 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50"
                  >
                    {correlating ? "…" : "⟳ Run Correlation"}
                  </button>
                </div>
                {incidents.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">
                    No open incidents — classify ≥2 threats with the same tactic, then run correlation.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {incidents.map(inc => (
                      <div key={inc.incident_id} className="border border-orange-500/20 bg-orange-500/5 rounded-xl p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold mb-1">{inc.name}</p>
                            <div className="flex items-center gap-3 text-[10px] font-mono text-white/30">
                              <span className="text-orange-400">{inc.severity} risk</span>
                              <span>{inc.class_ids.length} events</span>
                              <span>{fmt(inc.opened_at)}</span>
                              <span className="font-mono text-white/20">{inc.incident_id.slice(0, 20)}…</span>
                            </div>
                          </div>
                          <button
                            onClick={() => closeIncident(inc.incident_id)}
                            disabled={closingId === inc.incident_id}
                            className="shrink-0 px-3 py-1 bg-white/5 border border-white/15 text-white/40 text-xs rounded-lg hover:text-white/60 hover:border-white/25 transition-all disabled:opacity-40"
                          >
                            {closingId === inc.incident_id ? "…" : "Close"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Playbooks tab */}
            {tab === "playbooks" && (
              <div className="grid sm:grid-cols-[240px_1fr] gap-5">
                {/* List */}
                <div className="space-y-1.5">
                  {playbooks.map(pb => (
                    <button
                      key={pb.id}
                      onClick={() => setSelectedPlaybook(pb)}
                      className={`w-full text-left border rounded-lg px-3 py-2.5 transition-colors ${
                        selectedPlaybook?.id === pb.id ? "border-red-500/40 bg-red-500/10" : "border-white/8 bg-white/2 hover:border-white/15"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-[10px] font-mono text-white/30">{pb.id}</span>
                        <span className={`text-[8px] font-mono border px-1 py-0.5 rounded ${
                          pb.priority === "critical" ? "text-red-400 border-red-500/30" :
                          pb.priority === "high" ? "text-amber-400 border-amber-500/30" : "text-white/30 border-white/10"
                        }`}>{pb.priority}</span>
                      </div>
                      <p className="text-xs text-white/70 leading-snug">{pb.name}</p>
                    </button>
                  ))}
                </div>

                {/* Detail */}
                {selectedPlaybook ? (
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <p className="text-[10px] font-mono text-white/25 mb-1">{selectedPlaybook.id} · STCE · SP 800-61 Rev 2</p>
                        <h2 className="text-lg font-bold">{selectedPlaybook.name}</h2>
                        <div className="flex flex-wrap gap-2 mt-2">
                          {selectedPlaybook.tactics.map(t => (
                            <span key={t} className="text-[9px] font-mono border border-white/10 text-white/40 px-1.5 py-0.5 rounded">{t}</span>
                          ))}
                        </div>
                      </div>
                      <span className={`text-xs font-mono font-bold border px-2.5 py-1 rounded-lg ${
                        selectedPlaybook.priority === "critical" ? "text-red-400 border-red-500/30 bg-red-500/10" :
                        selectedPlaybook.priority === "high" ? "text-amber-400 border-amber-500/30 bg-amber-500/10" :
                        "text-white/30 border-white/10"
                      }`}>{selectedPlaybook.priority.toUpperCase()}</span>
                    </div>
                    <p className="text-[10px] font-mono text-white/25 mb-3">Ref: {selectedPlaybook.nistRef}</p>
                    <ol className="space-y-2">
                      {selectedPlaybook.steps.map((step, i) => (
                        <li key={i} className="flex gap-3">
                          <span className="text-xs font-mono text-white/20 w-5 shrink-0 mt-0.5">{i + 1}.</span>
                          <span className="text-sm text-white/70 leading-relaxed">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : (
                  <div className="border border-white/8 rounded-xl p-5 flex items-center justify-center text-white/25 text-sm">
                    Select a playbook to view response steps
                  </div>
                )}
              </div>
            )}

            {/* Navigator tab */}
            {tab === "navigator" && (
              <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-4">STCH · ATT&CK Navigator Export</p>
                <p className="text-sm text-white/50 mb-4">
                  Downloads a MITRE ATT&CK Navigator layer JSON file showing the heatmap of classified techniques from the last 30 days.
                  Import at <span className="font-mono text-sky-400">https://mitre-attack.github.io/attack-navigator/</span>
                </p>
                <div className="grid sm:grid-cols-3 gap-3 mb-5">
                  {[
                    { color: "#ef4444", label: "ESCALATE (score 90–100)", desc: "Immediate action required" },
                    { color: "#f59e0b", label: "QUEUE (score 60–89)", desc: "Investigate within 24h" },
                    { color: "#34d399", label: "MONITOR (score 0–59)", desc: "Log and watch" },
                  ].map(({ color, label, desc }) => (
                    <div key={label} className="border border-white/8 rounded-lg p-3 flex gap-2">
                      <div className="w-3 h-3 rounded-sm mt-0.5 shrink-0" style={{ background: color }} />
                      <div>
                        <p className="text-xs font-mono" style={{ color }}>{label}</p>
                        <p className="text-[10px] text-white/30 mt-0.5">{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <a
                  href={`${BASE}/stc/navigator-layer`}
                  download="gp-stc-navigator-layer.json"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-500/15 border border-red-500/30 text-red-400 text-sm rounded-lg hover:bg-red-500/25 transition-all"
                >
                  ↓ Download Navigator Layer JSON
                </a>
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-STC Invention Manifest · GP-NP-149</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["STCA", "GP-#2425", "Threat Classifier — signature → MITRE ATT&CK tactic mapper"],
                  ["STCB", "GP-#2426", "Kill Chain Mapper — Lockheed Martin 7-stage assignment"],
                  ["STCC", "GP-#2427", "Pattern Recognition Engine — regex + AI hybrid matching"],
                  ["STCD", "GP-#2428", "Playbook Router — threat class → SP 800-61 playbook"],
                  ["STCE", "GP-#2429", "Playbook Library — 12 NIST SP 800-61 Rev 2 playbooks"],
                  ["STCF", "GP-#2430", "Classification Archive — searchable history"],
                  ["STCG", "GP-#2431", "Auto-Triage Gate — severity → ESCALATE/QUEUE/MONITOR"],
                  ["STCH", "GP-#2432", "ATT&CK Navigator Export — layer JSON for heatmap"],
                  ["STCI", "GP-#2433", "Threat Correlation Engine — groups events into incidents"],
                  ["STCJ", "GP-#2434", "Classification Evidence Bundle — CRTA-sealed receipt"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-red-400/60 w-10 shrink-0">{id}</span>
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
