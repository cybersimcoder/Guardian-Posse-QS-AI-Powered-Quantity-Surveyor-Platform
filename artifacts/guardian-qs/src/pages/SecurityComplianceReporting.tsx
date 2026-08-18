/**
 * FAM-SCR — Security Compliance Reporting Dashboard
 * GP-#2605–#2614 · GP-NP-167
 *
 * Control library (20 seeded), test engine, deficiency tracker,
 * POAM generator, evidence links, score trend, gap analyzer,
 * attestation workflow, compliance brief.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface ControlRow { control_id: string; name: string; framework: string; family: string; severity: string; last_result: string | null; }
interface Deficiency { deficiency_id: string; control_id: string; control_name?: string; title: string; severity: string; status: string; found_at: string; owner: string | null; }
interface PoamRow { poam_id: string; deficiency_id: string; weakness: string; status: string; scheduled_completion: string | null; deficiency_title?: string; severity?: string; }
interface Stats { total_controls: number; controls_passing: number; controls_failing: number; controls_not_tested: number; pct_passing: number; open_deficiencies: number; overdue_poams: number; }
interface Brief { total_controls: number; frameworks_covered: number; controls_passing: number; controls_failing: number; controls_not_tested: number; open_deficiencies: number; critical_deficiencies: number; total_poams: number; overdue_poams: number; signed_attestations: number; receipt_crta: string; }
interface GapResult { framework: string; total_controls: number; passing: number; gap_count: number; pct_passing: number; gaps: ControlRow[]; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
const SEV_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30", high: "text-orange-400 border-orange-500/25",
  medium: "text-amber-400 border-amber-500/20", low: "text-emerald-400 border-emerald-500/15",
};
const RESULT_STYLE: Record<string, string> = {
  pass: "text-emerald-400 border-emerald-500/25", fail: "text-red-400 border-red-500/25",
  partial: "text-amber-400 border-amber-500/20", not_tested: "text-white/25 border-white/10", not_applicable: "text-white/15 border-white/8",
};

export default function SecurityComplianceReporting() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [controls, setControls] = useState<ControlRow[]>([]);
  const [deficiencies, setDeficiencies] = useState<Deficiency[]>([]);
  const [poams, setPoams] = useState<PoamRow[]>([]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"controls"|"deficiencies"|"poams"|"gap"|"brief">("controls");

  // Test form
  const [testForm, setTestForm] = useState({ control_id: "", result: "pass", tester: "", notes: "" });
  const [testResult, setTestResult] = useState<string | null>(null);

  // Deficiency form
  const [defForm, setDefForm] = useState({ control_id: "", title: "", severity: "medium", owner: "" });
  const [defResult, setDefResult] = useState<string | null>(null);

  // POAM form
  const [poamForm, setPoamForm] = useState({ deficiency_id: "", weakness: "", remediation: "", responsible_role: "" });
  const [poamResult, setPoamResult] = useState<string | null>(null);

  // Gap analyzer
  const [gapFramework, setGapFramework] = useState("NIST 800-53");
  const [gapResult, setGapResult] = useState<GapResult | null>(null);

  // Attestation form
  const [attForm, setAttForm] = useState({ framework: "NIST 800-53", attestor: "", scope: "", statement: "" });
  const [attResult, setAttResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, cd, dd, pd, bd] = await Promise.all([
        fetch(`${BASE}/scr/stats`).then(r => r.json()),
        fetch(`${BASE}/scr/controls?limit=30`).then(r => r.json()),
        fetch(`${BASE}/scr/deficiencies?limit=20`).then(r => r.json()),
        fetch(`${BASE}/scr/poams?limit=15`).then(r => r.json()),
        fetch(`${BASE}/scr/brief`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setControls((cd.controls ?? []) as ControlRow[]);
      setDeficiencies((dd.deficiencies ?? []) as Deficiency[]);
      setPoams((pd.poams ?? []) as PoamRow[]);
      setBrief(bd as Brief);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function runTest() {
    if (!testForm.control_id || !testForm.result) return;
    const r = await fetch(`${BASE}/scr/tests`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(testForm),
    }).then(d => d.json()) as { test_id?: string };
    setTestResult(`Test: ${r.test_id} · Result: ${testForm.result}`);
    await load();
  }

  async function addDeficiency() {
    if (!defForm.control_id || !defForm.title) return;
    const r = await fetch(`${BASE}/scr/deficiencies`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(defForm),
    }).then(d => d.json()) as { deficiency_id?: string };
    setDefResult(`Deficiency: ${r.deficiency_id}`);
    await load();
  }

  async function createPoam() {
    if (!poamForm.deficiency_id || !poamForm.weakness) return;
    const r = await fetch(`${BASE}/scr/poams`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(poamForm),
    }).then(d => d.json()) as { poam_id?: string };
    setPoamResult(`POAM: ${r.poam_id}`);
    await load();
  }

  async function runGap() {
    const r = await fetch(`${BASE}/scr/gap/${encodeURIComponent(gapFramework)}`).then(d => d.json());
    setGapResult(r as GapResult);
  }

  async function takeSnapshot() {
    await fetch(`${BASE}/scr/snapshot`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ framework: "ALL" }),
    });
    await load();
  }

  async function addAttestation() {
    if (!attForm.framework || !attForm.attestor) return;
    const r = await fetch(`${BASE}/scr/attestations`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(attForm),
    }).then(d => d.json()) as { attestation_id?: string };
    setAttResult(`Attestation: ${r.attestation_id}`);
  }

  async function closeDeficiency(id: string) {
    await fetch(`${BASE}/scr/deficiencies/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "closed" }),
    });
    await load();
  }

  const TABS = ["controls","deficiencies","poams","gap","brief"] as const;
  const RESULTS = ["pass","fail","partial","not_tested","not_applicable"] as const;
  const FRAMEWORKS = ["NIST 800-53","CMMC L1","CMMC L2","PCI DSS v4"] as const;

  const pctColor = (pct: number) => pct >= 80 ? "text-emerald-400" : pct >= 60 ? "text-amber-400" : "text-red-400";

  return (
    <>
      <SiteMeta title="Compliance Reporting · GP" description="FAM-SCR — Control library, test engine, POAM generator, gap analyzer, score trending. NIST 800-53, CMMC, PCI DSS." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-SCR · GP-#2605–#2614 · GP-NP-167</p>
          <h1 className="text-2xl font-bold">Security Compliance Reporting</h1>
          <p className="text-white/40 text-sm mt-1">Control library · Test engine · Deficiency tracker · POAM generator · Evidence matrix · Score trend · Gap analyzer · NIST SP 800-53 Rev5 · CMMC L2 · PCI DSS v4</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-sky-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading compliance posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-8">
                {[
                  { label: "Controls",    value: stats.total_controls,        color: "text-white/40" },
                  { label: "Passing",     value: stats.controls_passing,      color: "text-emerald-400" },
                  { label: "Failing",     value: stats.controls_failing,      color: stats.controls_failing > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Not Tested",  value: stats.controls_not_tested,   color: stats.controls_not_tested > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "% Passing",   value: `${stats.pct_passing}%`,    color: pctColor(stats.pct_passing) },
                  { label: "Open Defs",   value: stats.open_deficiencies,     color: stats.open_deficiencies > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Overdue POAMs",value: stats.overdue_poams,       color: stats.overdue_poams > 0 ? "text-red-400" : "text-emerald-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-lg font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-sky-400 text-sky-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Controls */}
            {tab === "controls" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SCRA · Control Library — {controls.length} controls loaded</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">SCRB · Run Control Test</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={testForm.control_id} onChange={e => setTestForm(p => ({ ...p, control_id: e.target.value }))}
                      placeholder="Control ID (AC-2, CMMC-AC.1.001…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <select value={testForm.result} onChange={e => setTestForm(p => ({ ...p, result: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {RESULTS.map(r => <option key={r} value={r}>{r.replace("_"," ")}</option>)}
                    </select>
                    <input type="text" value={testForm.tester} onChange={e => setTestForm(p => ({ ...p, tester: e.target.value }))}
                      placeholder="Tester name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={runTest} disabled={!testForm.control_id}
                      className="py-2 px-5 bg-sky-500/15 border border-sky-500/30 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/25 transition-all disabled:opacity-50">
                      Record Test (SCRB)
                    </button>
                    <button onClick={takeSnapshot}
                      className="py-2 px-4 bg-white/5 border border-white/10 text-white/30 text-xs font-mono rounded-lg hover:text-white/50 hover:border-white/20 transition-all">
                      Take Score Snapshot (SCRF)
                    </button>
                    {testResult && <p className="text-xs text-emerald-400 font-mono">{testResult}</p>}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {controls.map(c => (
                    <div key={c.control_id} className="border border-white/8 rounded-xl p-3 flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                          <span className="text-[9px] font-mono text-white/30 border border-white/8 px-1 py-0.5 rounded">{c.control_id}</span>
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[c.severity] ?? "text-white/20 border-white/8"}`}>{c.severity}</span>
                          {c.last_result && <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${RESULT_STYLE[c.last_result] ?? "text-white/15 border-white/8"}`}>{c.last_result.replace("_"," ")}</span>}
                        </div>
                        <p className="text-[10px] text-white/50 font-semibold truncate">{c.name}</p>
                        <p className="text-[9px] text-white/20 font-mono">{c.framework} · {c.family}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Deficiencies */}
            {tab === "deficiencies" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SCRC · Deficiency Tracker — {deficiencies.filter(d => d.status === "open").length} open</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Deficiency</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={defForm.control_id} onChange={e => setDefForm(p => ({ ...p, control_id: e.target.value }))}
                      placeholder="Control ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <input type="text" value={defForm.title} onChange={e => setDefForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Deficiency description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={defForm.severity} onChange={e => setDefForm(p => ({ ...p, severity: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <button onClick={addDeficiency} disabled={!defForm.control_id || !defForm.title}
                    className="py-2 px-5 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                    Log Deficiency (SCRC)
                  </button>
                  {defResult && <p className="text-xs text-emerald-400 font-mono">{defResult}</p>}
                </div>
                <div className="space-y-2">
                  {deficiencies.map(d => (
                    <div key={d.deficiency_id} className={`border rounded-xl p-4 flex items-start gap-3 ${d.severity === "critical" ? "border-red-500/25" : "border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[d.severity] ?? ""}`}>{d.severity}</span>
                          <span className="text-[9px] font-mono text-white/20">{d.control_id}</span>
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${d.status === "open" ? "text-amber-400 border-amber-500/25" : "text-emerald-400 border-emerald-500/20"}`}>{d.status}</span>
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(d.found_at)}</span>
                        </div>
                        <p className="text-xs text-white/60">{d.title}</p>
                        {d.owner && <p className="text-[9px] text-white/20 font-mono">Owner: {d.owner}</p>}
                      </div>
                      {d.status === "open" && (
                        <button onClick={() => closeDeficiency(d.deficiency_id)}
                          className="text-[9px] font-mono border border-white/8 text-white/20 px-2 py-1 rounded hover:text-emerald-400 hover:border-emerald-500/25 transition-all shrink-0">
                          close
                        </button>
                      )}
                    </div>
                  ))}
                  {deficiencies.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No deficiencies logged.</div>}
                </div>
              </div>
            )}

            {/* POAMs */}
            {tab === "poams" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SCRD · Plan of Action & Milestones — {poams.length} total</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Create POAM</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={poamForm.deficiency_id} onChange={e => setPoamForm(p => ({ ...p, deficiency_id: e.target.value }))}
                      placeholder="Deficiency ID (DEF-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <input type="text" value={poamForm.responsible_role} onChange={e => setPoamForm(p => ({ ...p, responsible_role: e.target.value }))}
                      placeholder="Responsible role" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={poamForm.weakness} onChange={e => setPoamForm(p => ({ ...p, weakness: e.target.value }))} rows={2}
                      placeholder="Describe weakness" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                    <textarea value={poamForm.remediation} onChange={e => setPoamForm(p => ({ ...p, remediation: e.target.value }))} rows={2}
                      placeholder="Remediation steps" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={createPoam} disabled={!poamForm.deficiency_id || !poamForm.weakness}
                    className="py-2 px-5 bg-sky-500/15 border border-sky-500/30 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/25 transition-all disabled:opacity-50">
                    Create POAM (SCRD) — NIST SP 800-53 CA-5
                  </button>
                  {poamResult && <p className="text-xs text-emerald-400 font-mono">{poamResult}</p>}
                </div>
                <div className="space-y-2">
                  {poams.map(p => (
                    <div key={p.poam_id} className="border border-white/8 rounded-xl p-4">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${p.status === "completed" ? "text-emerald-400 border-emerald-500/25" : p.status === "on_track" ? "text-sky-400 border-sky-500/25" : p.status === "delayed" ? "text-red-400 border-red-500/25" : "text-amber-400 border-amber-500/20"}`}>{p.status.replace("_"," ")}</span>
                        {p.severity && <span className={`text-[9px] font-mono border px-1 py-0.5 rounded ${SEV_STYLE[p.severity] ?? ""}`}>{p.severity}</span>}
                        <span className="text-[9px] text-white/15 ml-auto font-mono">Due: {fmt(p.scheduled_completion)}</span>
                      </div>
                      <p className="text-xs text-white/60 font-semibold">{p.weakness}</p>
                      {p.deficiency_title && <p className="text-[9px] text-white/25">Finding: {p.deficiency_title}</p>}
                      <p className="text-[9px] font-mono text-white/15">{p.poam_id}</p>
                    </div>
                  ))}
                  {poams.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No POAMs created yet.</div>}
                </div>
              </div>
            )}

            {/* Gap Analyzer */}
            {tab === "gap" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SCRG · Regulatory Gap Analyzer</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Run Gap Analysis</p>
                    <select value={gapFramework} onChange={e => setGapFramework(e.target.value)}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {FRAMEWORKS.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <button onClick={runGap}
                      className="w-full py-2 bg-sky-500/15 border border-sky-500/30 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/25 transition-all">
                      Analyze Gaps (SCRG)
                    </button>
                  </div>
                  {gapResult && (
                    <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                      <p className="text-[10px] font-mono text-white/20 mb-2">{gapResult.framework}</p>
                      <div className="grid grid-cols-3 gap-2 mb-3">
                        <div>
                          <p className={`text-xl font-bold font-mono ${pctColor(gapResult.pct_passing)}`}>{gapResult.pct_passing}%</p>
                          <p className="text-[9px] text-white/20">compliance</p>
                        </div>
                        <div>
                          <p className="text-xl font-bold font-mono text-red-400">{gapResult.gap_count}</p>
                          <p className="text-[9px] text-white/20">gaps</p>
                        </div>
                        <div>
                          <p className="text-xl font-bold font-mono text-emerald-400">{gapResult.passing}</p>
                          <p className="text-[9px] text-white/20">passing</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                {gapResult && gapResult.gaps.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[10px] text-white/20 font-mono mb-2">Gap Controls</p>
                    {gapResult.gaps.slice(0, 20).map(c => (
                      <div key={c.control_id} className="border border-white/8 rounded-lg p-2.5 flex items-center gap-3">
                        <span className="text-[9px] font-mono text-white/20 w-28 shrink-0">{c.control_id}</span>
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded shrink-0 ${SEV_STYLE[c.severity] ?? ""}`}>{c.severity}</span>
                        <span className="text-[10px] text-white/40 flex-1 min-w-0 truncate">{c.name}</span>
                        <span className={`text-[9px] font-mono border px-1 py-0.5 rounded shrink-0 ${RESULT_STYLE[c.last_result ?? "not_tested"] ?? ""}`}>{(c.last_result ?? "not_tested").replace("_"," ")}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Attestation */}
                <div className="mt-6 border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">SCRH · Attestation Workflow</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={attForm.framework} onChange={e => setAttForm(p => ({ ...p, framework: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {FRAMEWORKS.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <input type="text" value={attForm.attestor} onChange={e => setAttForm(p => ({ ...p, attestor: e.target.value }))}
                      placeholder="Attestor name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <textarea value={attForm.statement} onChange={e => setAttForm(p => ({ ...p, statement: e.target.value }))} rows={2}
                      placeholder="Attestation statement" className="col-span-2 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={addAttestation} disabled={!attForm.attestor}
                    className="py-2 px-5 bg-sky-500/10 border border-sky-500/20 text-sky-400/70 text-xs font-mono rounded-lg hover:bg-sky-500/20 transition-all disabled:opacity-50">
                    Submit Attestation (SCRH)
                  </button>
                  {attResult && <p className="text-xs text-emerald-400 font-mono">{attResult}</p>}
                </div>
              </div>
            )}

            {/* Brief */}
            {tab === "brief" && brief && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">SCRI · Compliance Brief</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    { label: "Total Controls",       value: brief.total_controls,        color: "text-white/40" },
                    { label: "Frameworks",           value: brief.frameworks_covered,    color: "text-sky-400" },
                    { label: "Passing",              value: brief.controls_passing,      color: "text-emerald-400" },
                    { label: "Failing",              value: brief.controls_failing,      color: brief.controls_failing > 0 ? "text-red-400" : "text-emerald-400" },
                    { label: "Not Tested",           value: brief.controls_not_tested,   color: brief.controls_not_tested > 0 ? "text-amber-400" : "text-emerald-400" },
                    { label: "Open Deficiencies",    value: brief.open_deficiencies,     color: brief.open_deficiencies > 0 ? "text-orange-400" : "text-emerald-400" },
                    { label: "Critical Deficiencies",value: brief.critical_deficiencies, color: brief.critical_deficiencies > 0 ? "text-red-400" : "text-emerald-400" },
                    { label: "Total POAMs",          value: brief.total_poams,           color: "text-white/30" },
                    { label: "Overdue POAMs",        value: brief.overdue_poams,         color: brief.overdue_poams > 0 ? "text-red-400" : "text-emerald-400" },
                  ].map(s => (
                    <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                      <div className={`text-2xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                      <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono">{s.label}</div>
                    </div>
                  ))}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                  <p className="text-[10px] font-mono text-white/20 mb-2">Regulatory Coverage</p>
                  {["NIST SP 800-53 Rev5","CMMC L2 110 practices","PCI DSS v4.0","ISO 27001:2022","NIST CSF 2.0","FedRAMP Moderate"].map(r => (
                    <span key={r} className="inline-block mr-2 mb-1 text-[9px] font-mono border border-white/8 text-white/30 px-2 py-0.5 rounded">{r}</span>
                  ))}
                  <p className="text-[9px] font-mono text-white/10 mt-2 break-all">{brief.receipt_crta?.slice(0,28)}…</p>
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-SCR Invention Manifest · GP-NP-167</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["SCRA","GP-#2605","Control Library Manager — 20 seeded controls (NIST/CMMC/PCI); add custom"],
                  ["SCRB","GP-#2606","Control Test Engine — pass/fail/partial/not_tested/N/A per control"],
                  ["SCRC","GP-#2607","Deficiency Tracker — finding registry with severity + owner + status"],
                  ["SCRD","GP-#2608","POAM Generator — NIST SP 800-53 CA-5 POA&M per deficiency"],
                  ["SCRE","GP-#2609","Evidence Traceability Matrix — control→evidence type linkage"],
                  ["SCRF","GP-#2610","Compliance Score Trend — 30-day rolling snapshot per framework"],
                  ["SCRG","GP-#2611","Regulatory Gap Analyzer — per-framework gap report with coverage %"],
                  ["SCRH","GP-#2612","Attestation Workflow — sign-off queue per framework"],
                  ["SCRI","GP-#2613","Compliance Brief — CRTA-sealed exec compliance summary"],
                  ["SCRJ","GP-#2614","Compliance Report Bundle — CRTA-sealed full compliance pack"],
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
