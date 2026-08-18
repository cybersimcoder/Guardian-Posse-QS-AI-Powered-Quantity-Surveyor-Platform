/**
 * FAM-TAI — Threat Actor Intelligence Dashboard
 * GP-#2475–#2484 · GP-NP-154
 *
 * APT/nation-state actor profiles, IOC tracker, attack pattern correlator,
 * probabilistic attribution, dark web monitor, STIX IOC export, org threat score.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Actor {
  actor_id: string; name: string; nation: string | null; category: string;
  aliases: string[]; primary_targets: string[]; primary_tactics: string[];
  motivation: string | null; confidence: number; description: string | null;
}

interface Ioc {
  ioc_id: string; ioc_type: string; value: string; confidence: number;
  severity: string; source: string | null; actor_ref: string | null; tags: string[];
  expires_at: string | null; created_at: string;
}

interface Stats {
  actors: number; active_iocs: number; attributions: number;
  dw_signals_30d: number; org_threat_score: number;
}

function fmt(iso: string) {
  try { return new Date(iso).toLocaleDateString(undefined, { dateStyle: "short" }); }
  catch { return iso; }
}

function threatLevelColor(score: number) {
  return score >= 70 ? "text-red-400" : score >= 50 ? "text-orange-400" : score >= 30 ? "text-amber-400" : "text-emerald-400";
}

function threatLevelLabel(score: number) {
  return score >= 70 ? "CRITICAL" : score >= 50 ? "HIGH" : score >= 30 ? "ELEVATED" : "GUARDED";
}

const CATEGORY_STYLE: Record<string, string> = {
  "nation-state": "text-red-400 border-red-500/30 bg-red-500/5",
  "criminal":     "text-orange-400 border-orange-500/30 bg-orange-500/5",
  "hacktivist":   "text-sky-400 border-sky-500/30 bg-sky-500/5",
  "insider":      "text-purple-400 border-purple-500/30 bg-purple-500/5",
  "unknown":      "text-white/30 border-white/10",
};

const SEV_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/25",
  high:     "text-orange-400 border-orange-500/25",
  medium:   "text-amber-400 border-amber-500/25",
  low:      "text-white/30 border-white/10",
};

// Threat score gauge
function ThreatGauge({ score }: { score: number }) {
  const r = 44, c = 2 * Math.PI * r;
  const filled = (score / 100) * c;
  const col = score >= 70 ? "#ef4444" : score >= 50 ? "#f97316" : score >= 30 ? "#f59e0b" : "#34d399";
  return (
    <svg width="120" height="120" viewBox="0 0 120 120">
      <circle cx="60" cy="60" r={r} fill="none" stroke="#0f172a" strokeWidth="8" />
      <circle cx="60" cy="60" r={r} fill="none" stroke={col} strokeWidth="8"
        strokeDasharray={`${filled} ${c}`} strokeLinecap="round" transform="rotate(-90 60 60)" />
      <text x="60" y="55" textAnchor="middle" fill={col} fontSize="22" fontWeight="700" fontFamily="monospace">{score}</text>
      <text x="60" y="72" textAnchor="middle" fill="rgba(255,255,255,0.3)" fontSize="9" fontFamily="monospace">THREAT</text>
    </svg>
  );
}

export default function ThreatActorIntelligence() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [actors, setActors] = useState<Actor[]>([]);
  const [iocs, setIocs] = useState<Ioc[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"actors"|"iocs"|"correlate"|"attribute"|"darkweb"|"report">("actors");
  const [expandedActor, setExpandedActor] = useState<string | null>(null);

  // IOC form
  const [iocForm, setIocForm] = useState({ ioc_type: "ip", value: "", confidence: 70, severity: "medium", source: "", actor_ref: "", ttl_days: 30 });
  const [submittingIoc, setSubmittingIoc] = useState(false);
  const [iocResult, setIocResult] = useState<object | null>(null);

  // Correlate form
  const [corrForm, setCorrForm] = useState({ event_description: "", tactics: "", techniques: "" });
  const [correlating, setCorrelating] = useState(false);
  const [corrResult, setCorrResult] = useState<object | null>(null);

  // Attribution form
  const [attrForm, setAttrForm] = useState({ event_ref: "", actor_id: "", confidence: 60, note: "" });
  const [attributing, setAttributing] = useState(false);
  const [attrResult, setAttrResult] = useState<object | null>(null);

  // Dark web form
  const [dwForm, setDwForm] = useState({ keyword: "", source_type: "dark-web-forum", context: "", severity: "medium" });
  const [submittingDw, setSubmittingDw] = useState(false);
  const [dwSignals, setDwSignals] = useState<unknown[]>([]);

  // Report
  const [report, setReport] = useState<object | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const load = useCallback(async () => {
    try {
      const [sd, ad, id] = await Promise.all([
        fetch(`${BASE}/tai/stats`).then(r => r.json()),
        fetch(`${BASE}/tai/actors`).then(r => r.json()),
        fetch(`${BASE}/tai/iocs?limit=30`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setActors((ad.actors ?? []) as Actor[]);
      setIocs((id.iocs ?? []) as Ioc[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  const loadDw = useCallback(async () => {
    try {
      const r = await fetch(`${BASE}/tai/dw/signals`).then(d => d.json());
      setDwSignals((r.signals ?? []) as unknown[]);
    } catch { /* non-fatal */ }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab === "darkweb") loadDw(); }, [tab, loadDw]);

  async function submitIoc() {
    setSubmittingIoc(true);
    setIocResult(null);
    try {
      const r = await fetch(`${BASE}/tai/iocs`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...iocForm, tags: [] }),
      }).then(d => d.json());
      setIocResult(r);
      await load();
    } finally { setSubmittingIoc(false); }
  }

  async function correlate() {
    setCorrelating(true);
    setCorrResult(null);
    try {
      const tactics = corrForm.tactics.split(",").map(t => t.trim()).filter(Boolean);
      const techniques = corrForm.techniques.split(",").map(t => t.trim()).filter(Boolean);
      const r = await fetch(`${BASE}/tai/correlate`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_description: corrForm.event_description, tactics, techniques }),
      }).then(d => d.json());
      setCorrResult(r);
    } finally { setCorrelating(false); }
  }

  async function attribute() {
    setAttributing(true);
    setAttrResult(null);
    try {
      const r = await fetch(`${BASE}/tai/attribute`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(attrForm),
      }).then(d => d.json());
      setAttrResult(r);
    } finally { setAttributing(false); }
  }

  async function submitDw() {
    setSubmittingDw(true);
    try {
      await fetch(`${BASE}/tai/dw/signal`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dwForm),
      });
      await loadDw();
      setDwForm({ keyword: "", source_type: "dark-web-forum", context: "", severity: "medium" });
    } finally { setSubmittingDw(false); }
  }

  async function loadReport() {
    setLoadingReport(true);
    try {
      const r = await fetch(`${BASE}/tai/report`).then(d => d.json());
      setReport(r);
    } finally { setLoadingReport(false); }
  }

  const TABS = ["actors","iocs","correlate","attribute","darkweb","report"] as const;
  const NATION_FLAG: Record<string, string> = { Russia: "🇷🇺", China: "🇨🇳", "North Korea": "🇰🇵", Iran: "🇮🇷", USA: "🇺🇸" };

  return (
    <>
      <SiteMeta title="Threat Actor Intelligence · GP" description="FAM-TAI — APT profiles, IOC tracker, attack pattern correlator, attribution engine, dark web monitor." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-TAI · GP-#2475–#2484 · GP-NP-154</p>
          <h1 className="text-2xl font-bold">Threat Actor Intelligence</h1>
          <p className="text-white/40 text-sm mt-1">APT profiles · IOC tracker · ATT&CK correlator · Attribution engine · STIX export</p>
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
              <div className="flex flex-wrap items-center gap-5 mb-8">
                <ThreatGauge score={stats.org_threat_score} />
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Tracked Actors", value: stats.actors, color: "text-red-400" },
                    { label: "Active IOCs", value: stats.active_iocs, color: "text-orange-400" },
                    { label: "Attributions", value: stats.attributions, color: "text-amber-400" },
                    { label: "DW Signals 30d", value: stats.dw_signals_30d, color: "text-purple-400" },
                  ].map(s => (
                    <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-3 text-center">
                      <div className={`text-lg font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                      <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono">{s.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-red-400 text-red-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t === "darkweb" ? "Dark Web" : t}</button>
              ))}
            </div>

            {/* Actors */}
            {tab === "actors" && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {actors.map(a => (
                  <div key={a.actor_id} className={`border rounded-xl overflow-hidden cursor-pointer transition-all ${
                    a.category === "nation-state" ? "border-red-500/20 hover:border-red-500/40" : "border-white/8 hover:border-white/15"
                  }`} onClick={() => setExpandedActor(expandedActor === a.actor_id ? null : a.actor_id)}>
                    <div className="p-4">
                      <div className="flex items-center gap-2 mb-2">
                        {a.nation && <span className="text-lg">{NATION_FLAG[a.nation] ?? "🌐"}</span>}
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${CATEGORY_STYLE[a.category] ?? "text-white/20 border-white/8"}`}>
                          {a.category}
                        </span>
                        <span className="text-[10px] font-mono text-white/25 ml-auto">conf {a.confidence}%</span>
                      </div>
                      <p className="text-sm font-bold text-white/80">{a.actor_id}</p>
                      <p className="text-[10px] text-white/40 mb-2">{a.name}</p>
                      {a.description && <p className="text-[10px] text-white/30 leading-relaxed">{a.description.slice(0, 100)}{a.description.length > 100 ? "…" : ""}</p>}
                    </div>
                    {expandedActor === a.actor_id && (
                      <div className="border-t border-white/8 p-4 space-y-2">
                        {a.aliases?.length > 0 && (
                          <p className="text-[10px] text-white/30"><span className="text-white/20">Aliases:</span> {a.aliases.join(", ")}</p>
                        )}
                        {a.primary_targets?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {a.primary_targets.map(t => (
                              <span key={t} className="text-[8px] font-mono border border-white/10 text-white/25 px-1.5 py-0.5 rounded">{t}</span>
                            ))}
                          </div>
                        )}
                        {a.primary_tactics?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {a.primary_tactics.map(t => (
                              <span key={t} className="text-[8px] font-mono text-sky-400/50 border border-sky-500/15 px-1.5 py-0.5 rounded">{t}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* IOCs */}
            {tab === "iocs" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">TAIB · Add IOC</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-white/30 mb-1">Type</label>
                      <select value={iocForm.ioc_type} onChange={e => setIocForm(p => ({ ...p, ioc_type: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none">
                        {["ip","domain","hash-md5","hash-sha256","url","email","cve"].map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-white/30 mb-1">Severity</label>
                      <select value={iocForm.severity} onChange={e => setIocForm(p => ({ ...p, severity: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none">
                        {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                  <input type="text" value={iocForm.value} onChange={e => setIocForm(p => ({ ...p, value: e.target.value }))}
                    placeholder="IOC value (IP, domain, hash, URL…)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" value={iocForm.source} onChange={e => setIocForm(p => ({ ...p, source: e.target.value }))}
                      placeholder="Source feed / analyst" className="bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={iocForm.actor_ref} onChange={e => setIocForm(p => ({ ...p, actor_ref: e.target.value }))}
                      placeholder="Actor ref (APT29…)" className="bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-white/30 mb-1">Confidence: {iocForm.confidence}%</label>
                    <input type="range" min={10} max={100} value={iocForm.confidence}
                      onChange={e => setIocForm(p => ({ ...p, confidence: Number(e.target.value) }))}
                      className="w-full accent-red-500" />
                  </div>
                  <button onClick={submitIoc} disabled={submittingIoc || !iocForm.value}
                    className="w-full py-2 bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/25 transition-all disabled:opacity-50">
                    {submittingIoc ? "Adding…" : "Add IOC (TAIB)"}
                  </button>
                  {iocResult && (
                    <div className="border border-white/8 bg-white/2 rounded-lg p-3 text-xs space-y-1">
                      {Object.entries(iocResult as Record<string, string>).map(([k,v]) => (
                        <div key={k} className="flex justify-between gap-2">
                          <span className="text-white/30">{k}</span>
                          <span className="text-white/60 font-mono truncate">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Active IOCs</p>
                    <a href={`${BASE}/tai/iocs/export`} target="_blank" rel="noreferrer"
                      className="text-[10px] font-mono text-sky-400/60 border border-sky-500/20 px-2 py-1 rounded hover:border-sky-500/40 transition-all">
                      STIX Export (TAIH)
                    </a>
                  </div>
                  {iocs.length === 0 ? (
                    <div className="text-center py-10 border border-white/8 rounded-xl text-white/25 text-sm">No IOCs yet</div>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {iocs.map(ioc => (
                        <div key={ioc.ioc_id} className="flex items-center gap-2 border border-white/8 rounded-lg px-3 py-2 text-xs">
                          <span className="font-mono text-white/25 text-[9px] w-16 shrink-0">{ioc.ioc_type}</span>
                          <span className="font-mono text-white/60 flex-1 truncate">{ioc.value}</span>
                          <span className={`text-[9px] font-mono border px-1 py-0.5 rounded shrink-0 ${SEV_STYLE[ioc.severity] ?? "text-white/20 border-white/8"}`}>{ioc.severity}</span>
                          <span className="text-[9px] text-white/20 font-mono shrink-0">{ioc.confidence}%</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Correlate */}
            {tab === "correlate" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">TAID · Attack Pattern Correlator</p>
                  <textarea value={corrForm.event_description} onChange={e => setCorrForm(p => ({ ...p, event_description: e.target.value }))}
                    placeholder="Describe the observed event or attack behavior…"
                    rows={3} className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400 resize-none" />
                  <input type="text" value={corrForm.tactics} onChange={e => setCorrForm(p => ({ ...p, tactics: e.target.value }))}
                    placeholder="ATT&CK Tactics (comma-separated): TA0001, TA0003…"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <input type="text" value={corrForm.techniques} onChange={e => setCorrForm(p => ({ ...p, techniques: e.target.value }))}
                    placeholder="Techniques: T1566.001, T1078…"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <button onClick={correlate} disabled={correlating}
                    className="w-full py-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                    {correlating ? "Correlating…" : "Correlate to Actor TTPs (TAID)"}
                  </button>
                </div>
                <div>
                  {corrResult ? (
                    <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                      <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-2">Correlation Results</p>
                      {((corrResult as Record<string, unknown>).correlation_results as Array<Record<string,unknown>>)?.map((r, i) => (
                        <div key={i} className="border border-white/8 rounded-lg p-3">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-sm text-white/80">{r.actor_id as string}</span>
                            <span className={`text-xs font-mono font-bold ${(r.correlation_score as number) >= 50 ? "text-red-400" : "text-amber-400"}`}>Score {r.correlation_score as number}</span>
                          </div>
                          <div className="text-[10px] text-white/30 font-mono">Tactic overlap: {r.tactic_overlap as number} · Tech overlap: {r.technique_overlap as number}</div>
                        </div>
                      ))}
                      {!((corrResult as Record<string, unknown>).correlation_results as unknown[])?.length && (
                        <p className="text-white/30 text-sm">No matching actor TTPs found — add more tactics or techniques.</p>
                      )}
                    </div>
                  ) : (
                    <div className="border border-white/8 rounded-xl p-5 flex items-center justify-center h-full min-h-40 text-white/20 text-sm text-center">
                      Enter tactics (TA0001…) or techniques (T1566…) to correlate against {actors.length} tracked actors
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Attribution */}
            {tab === "attribute" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">TAIE · Attribution Engine</p>
                  <p className="text-[10px] text-white/20">Attribution is probabilistic — confidence represents analytic assessment, not certainty.</p>
                  <input type="text" value={attrForm.event_ref} onChange={e => setAttrForm(p => ({ ...p, event_ref: e.target.value }))}
                    placeholder="Event reference (SOC alert ID, incident description…)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                  <select value={attrForm.actor_id} onChange={e => setAttrForm(p => ({ ...p, actor_id: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    <option value="">— select actor (optional) —</option>
                    {actors.map(a => <option key={a.actor_id} value={a.actor_id}>{a.actor_id} — {a.name}</option>)}
                  </select>
                  <div>
                    <label className="block text-[10px] text-white/30 mb-1">Confidence: {attrForm.confidence}%</label>
                    <input type="range" min={10} max={100} value={attrForm.confidence}
                      onChange={e => setAttrForm(p => ({ ...p, confidence: Number(e.target.value) }))}
                      className="w-full accent-purple-500" />
                  </div>
                  <input type="text" value={attrForm.note} onChange={e => setAttrForm(p => ({ ...p, note: e.target.value }))}
                    placeholder="Analyst note / evidence basis…"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <button onClick={attribute} disabled={attributing || !attrForm.event_ref}
                    className="w-full py-2 bg-purple-500/15 border border-purple-500/30 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50">
                    {attributing ? "Recording…" : "Record Attribution (TAIE)"}
                  </button>
                </div>
                {attrResult && (
                  <div className="border border-purple-500/20 bg-purple-500/5 rounded-xl p-5 space-y-3">
                    <p className="text-[10px] font-mono text-purple-400/60 uppercase tracking-widest">Attribution Recorded</p>
                    {Object.entries(attrResult as Record<string, string>).map(([k,v]) => (
                      <div key={k} className="flex justify-between gap-2 text-xs">
                        <span className="text-white/30">{k}</span>
                        <span className="text-white/60 font-mono text-right">{String(v).slice(0, 60)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Dark Web */}
            {tab === "darkweb" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">TAIF · Dark Web Intel Signal</p>
                  <input type="text" value={dwForm.keyword} onChange={e => setDwForm(p => ({ ...p, keyword: e.target.value }))}
                    placeholder="Keyword (org name, domain, employee data…)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                  <select value={dwForm.source_type} onChange={e => setDwForm(p => ({ ...p, source_type: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {["dark-web-forum","paste","telegram","leak-site"].map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <textarea value={dwForm.context} onChange={e => setDwForm(p => ({ ...p, context: e.target.value }))}
                    placeholder="Context / observed content…" rows={3}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  <select value={dwForm.severity} onChange={e => setDwForm(p => ({ ...p, severity: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button onClick={submitDw} disabled={submittingDw || !dwForm.keyword}
                    className="w-full py-2 bg-purple-500/15 border border-purple-500/30 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50">
                    {submittingDw ? "Recording…" : "Record Signal (TAIF)"}
                  </button>
                </div>
                <div>
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">Dark Web Signals</p>
                  {dwSignals.length === 0 ? (
                    <div className="text-center py-10 border border-white/8 rounded-xl text-white/25 text-sm">No signals recorded</div>
                  ) : (
                    <div className="space-y-2">
                      {(dwSignals as Array<Record<string, string>>).map(s => (
                        <div key={s.signal_id} className="border border-white/8 rounded-lg px-4 py-3">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[s.severity] ?? "text-white/20 border-white/8"}`}>{s.severity}</span>
                            <span className="text-[10px] text-white/25 font-mono">{s.source_type}</span>
                            <span className="text-[9px] text-white/15 ml-auto">{fmt(s.created_at)}</span>
                          </div>
                          <p className="text-sm text-white/70 font-mono">{s.keyword}</p>
                          {s.context && <p className="text-[10px] text-white/30 mt-1">{s.context.slice(0, 80)}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Report */}
            {tab === "report" && (
              <div>
                <button onClick={loadReport} disabled={loadingReport}
                  className="mb-4 px-4 py-2 bg-red-500/15 border border-red-500/30 text-red-400 text-sm rounded-lg hover:bg-red-500/25 transition-all disabled:opacity-50">
                  {loadingReport ? "…" : "Generate TI Report (TAIG)"}
                </button>
                {report && (
                  <div className="space-y-4">
                    <div className={`border rounded-xl p-5 ${
                      (report as Record<string, number>).org_threat_score >= 50 ? "border-red-500/25 bg-red-500/5" : "border-white/8 bg-white/2"
                    }`}>
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-1">Org Threat Score</p>
                          <p className={`text-3xl font-bold font-mono ${threatLevelColor((report as Record<string, number>).org_threat_score)}`}>
                            {(report as Record<string, number>).org_threat_score}/100
                          </p>
                          <p className={`text-sm font-bold mt-0.5 ${threatLevelColor((report as Record<string, number>).org_threat_score)}`}>
                            {threatLevelLabel((report as Record<string, number>).org_threat_score)}
                          </p>
                        </div>
                        <div className="text-right text-xs text-white/30 space-y-0.5">
                          <div>Actors: {(report as Record<string, number>).actor_count}</div>
                          <div>IOCs: {(report as Record<string, number>).active_iocs}</div>
                          <div>Attribs: {(report as Record<string, number>).attributions}</div>
                        </div>
                      </div>
                      <p className="text-sm text-white/60 leading-relaxed">{(report as Record<string, string>).executive_summary}</p>
                    </div>
                    <pre className="border border-white/8 rounded-xl p-4 text-xs text-white/40 font-mono overflow-auto max-h-64 whitespace-pre-wrap">
                      {JSON.stringify(report, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Inventory */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-TAI Invention Manifest · GP-NP-154</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["TAIA","GP-#2475","Threat Actor Profile Database — APT/nation-state/criminal profiles (5 seeded)"],
                  ["TAIB","GP-#2476","IOC Tracker — IOC DB with TTL, confidence scoring, actor linkage"],
                  ["TAIC","GP-#2477","Threat Feed Aggregator — multi-source feed catalog (CISA AIS, OTX, ET…)"],
                  ["TAID","GP-#2478","Attack Pattern Correlator — SOC alerts → ATT&CK TTP overlap scoring"],
                  ["TAIE","GP-#2479","Attribution Engine — probabilistic threat actor attribution + CRTA seal"],
                  ["TAIF","GP-#2480","Dark Web Monitor — keyword-based dark web/paste/Telegram signal tracker"],
                  ["TAIG","GP-#2481","Threat Intel Report Generator — org threat score + executive summary"],
                  ["TAIH","GP-#2482","IOC Export Engine — STIX 2.1 bundle export with ATT&CK pattern field"],
                  ["TAII","GP-#2483","Threat Score Aggregator — org-level score from IOC+attribution+OTW"],
                  ["TAIJ","GP-#2484","Threat Intelligence Evidence — CRTA-sealed TI bundle for compliance"],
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
