import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import { bridgeEvidence, flushBridgeQueue } from "@/lib/evcBridge";

const API = getApiBase();

interface L2Control {
  id: string; domain: string; domainFull: string; title: string;
  description: string; level: "L1" | "L2";
  status: "evidence_submitted" | "needs_evidence";
  evidenceDate: string | null;
}
interface DomainSummary { domain: string; domainFull: string; total: number; covered: number; pct: number; }

const DOMAIN_COLORS: Record<string, string> = {
  AC: "bg-sky-900 text-sky-300", AT: "bg-purple-900 text-purple-300",
  AU: "bg-amber-900 text-amber-300", CM: "bg-orange-900 text-orange-300",
  IA: "bg-indigo-900 text-indigo-300", IR: "bg-red-900 text-red-300",
  MA: "bg-teal-900 text-teal-300", MP: "bg-cyan-900 text-cyan-300",
  PE: "bg-green-900 text-green-300", PS: "bg-pink-900 text-pink-300",
  RA: "bg-yellow-900 text-yellow-300", CA: "bg-lime-900 text-lime-300",
  SC: "bg-blue-900 text-blue-300", SI: "bg-emerald-900 text-emerald-300",
};

export default function SpiderclawCmmcL2() {
  const [controls, setControls] = useState<L2Control[]>([]);
  const [domains, setDomains] = useState<DomainSummary[]>([]);
  const [todayControls, setTodayControls] = useState<L2Control[]>([]);
  const [total, setTotal] = useState(110);
  const [covered, setCovered] = useState(0);
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [selected, setSelected] = useState<L2Control | null>(null);
  const [evidenceText, setEvidenceText] = useState("");
  const [saving, setSaving] = useState(false);
  const [generatingPolicy, setGeneratingPolicy] = useState(false);
  const [policy, setPolicy] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [todayRes, domainsRes] = await Promise.all([
        fetch(`${API}api/spiderclaw/cmmc-l2/today`).then(r => r.json()),
        fetch(`${API}api/spiderclaw/cmmc-l2/domains`).then(r => r.json()),
      ]);
      setTodayControls(todayRes.todayControls ?? []);
      setTotal(todayRes.total ?? 110);
      setCovered(todayRes.covered ?? 0);
      setDomains(domainsRes.domains ?? []);
    } catch { /* ignore */ }
  }, []);

  const loadControls = useCallback(async (domain: string) => {
    try {
      const url = domain === "ALL"
        ? `${API}api/spiderclaw/cmmc-l2/controls`
        : `${API}api/spiderclaw/cmmc-l2/controls?domain=${domain}`;
      const r = await fetch(url);
      const d = await r.json();
      setControls(d.controls ?? []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => { loadControls(domainFilter); }, [loadControls, domainFilter]);
  // Flush any queued bridge payloads once the page is online
  useEffect(() => { void flushBridgeQueue(); }, []);

  async function submitEvidence() {
    if (!selected || !evidenceText.trim()) return;
    setSaving(true);
    // Capture values before state resets
    const capturedId   = selected.id;
    const capturedText = evidenceText;
    try {
      const r = await fetch(`${API}api/spiderclaw/cmmc-l2/evidence`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ controlId: capturedId, evidenceType: "operator_note", content: capturedText }),
      });
      setEvidenceText(""); setSelected(null); setPolicy("");
      await loadAll(); await loadControls(domainFilter);
      // Bridge to FAM-EVC Evidence Collector (fire-and-forget, EVBR-CR GP-#1458)
      if (r.ok) {
        void bridgeEvidence({
          controlId:   capturedId,
          artifact:    capturedText.trim().slice(0, 120),
          artifactType:"note",
          author:      "SpiderClaw L2 Coach",
          note:        capturedText.trim(),
          source:      "spiderclaw",
          sourcePage:  "cmmc-l2-coach",
        });
      }
    } finally { setSaving(false); }
  }

  async function generatePolicy() {
    if (!selected) return;
    setGeneratingPolicy(true); setPolicy("");
    try {
      const r = await fetch(`${API}api/spiderclaw/cmmc-l2/generate-policy`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ controlId: selected.id }),
      });
      const d = await r.json();
      setPolicy(d.policy ?? d.error ?? "Generation failed.");
      await loadAll(); await loadControls(domainFilter);
    } finally { setGeneratingPolicy(false); }
  }

  const pct = total > 0 ? Math.round(covered / total * 100) : 0;

  return (
    <div className="min-h-screen bg-[#030810] text-white p-6">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">CMMC Level 2 Coach</h1>
            <p className="text-slate-400 text-sm mt-1">110 NIST SP 800-171 practices. Work through them 3 at a time.</p>
          </div>
          <div className="flex gap-4">
            <div className="bg-slate-800 rounded-xl px-4 py-3 text-center">
              <div className="text-2xl font-bold text-white">{covered}</div>
              <div className="text-xs text-slate-400">of {total} covered</div>
            </div>
            <div className="bg-slate-800 rounded-xl px-4 py-3 text-center">
              <div className="text-2xl font-bold text-emerald-400">{pct}%</div>
              <div className="text-xs text-slate-400">complete</div>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-sky-600 to-emerald-500 transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>

        {/* Today's 3 */}
        {todayControls.length > 0 ? (
          <div className="bg-gradient-to-br from-sky-900/40 to-emerald-900/20 border border-sky-700/30 rounded-xl p-5 space-y-4">
            <h2 className="text-white font-semibold flex items-center gap-2">
              <span className="text-sky-400">🎯</span> Today's Focus — Next {todayControls.length} Controls
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {todayControls.map(c => (
                <button
                  key={c.id}
                  onClick={() => { setSelected(c); setPolicy(""); setEvidenceText(""); }}
                  className="bg-slate-900 border border-slate-700 rounded-xl p-4 text-left hover:border-sky-500 transition group"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${DOMAIN_COLORS[c.domain] ?? "bg-slate-700 text-slate-300"}`}>{c.domain}</span>
                    <span className="text-xs text-slate-500 font-mono">{c.id.split("-")[1] ?? ""}</span>
                  </div>
                  <div className="text-sm font-medium text-white group-hover:text-sky-300 transition">{c.title}</div>
                  <div className="text-xs text-slate-400 mt-1 line-clamp-2">{c.description}</div>
                  <div className="mt-3 text-xs text-sky-400 group-hover:text-sky-300">Click to record evidence →</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-emerald-900/30 border border-emerald-700/30 rounded-xl p-5 text-center">
            <div className="text-3xl mb-2">🏆</div>
            <div className="text-emerald-300 font-semibold">All 110 controls have evidence on file!</div>
            <div className="text-slate-400 text-sm mt-1">Your CMMC L2 evidence package is complete.</div>
          </div>
        )}

        {/* Domain Breakdown */}
        {domains.length > 0 && (
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-3">
            <h2 className="text-white font-semibold">Domain Coverage</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {domains.map(d => (
                <button
                  key={d.domain}
                  onClick={() => setDomainFilter(domainFilter === d.domain ? "ALL" : d.domain)}
                  className={`rounded-xl p-3 text-left transition border ${domainFilter === d.domain ? "border-sky-500 bg-sky-900/20" : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${DOMAIN_COLORS[d.domain] ?? "bg-slate-700 text-slate-300"}`}>{d.domain}</span>
                    <span className="text-xs text-slate-400">{d.covered}/{d.total}</span>
                  </div>
                  <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${d.pct}%`, background: d.pct === 100 ? "#22c55e" : "#3b82f6" }} />
                  </div>
                  <div className="text-xs text-slate-400 mt-1.5 truncate">{d.domainFull}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Controls Table */}
        <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
            <h2 className="text-white font-semibold">
              {domainFilter === "ALL" ? "All Controls" : `${domainFilter} Domain`}
            </h2>
            {domainFilter !== "ALL" && (
              <button onClick={() => setDomainFilter("ALL")} className="text-xs text-sky-400 hover:text-sky-300">
                Show all →
              </button>
            )}
          </div>
          <div className="overflow-y-auto max-h-80">
            {controls.map(c => (
              <button
                key={c.id}
                onClick={() => { setSelected(c); setPolicy(""); setEvidenceText(""); }}
                className={`w-full flex items-center gap-4 px-5 py-3 border-b border-slate-800 hover:bg-slate-800/60 text-left transition ${selected?.id === c.id ? "bg-sky-900/20" : ""}`}
              >
                <span className={`w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold ${c.status === "evidence_submitted" ? "bg-emerald-500 text-white" : "bg-slate-700 text-slate-500"}`}>
                  {c.status === "evidence_submitted" ? "✓" : ""}
                </span>
                <span className={`px-1.5 py-0.5 rounded text-xs font-bold flex-shrink-0 ${DOMAIN_COLORS[c.domain] ?? "bg-slate-700 text-slate-300"}`}>{c.domain}</span>
                <span className="text-xs text-slate-500 font-mono flex-shrink-0 w-28">{c.id}</span>
                <span className="text-sm text-slate-300 flex-1">{c.title}</span>
                <span className={`text-xs px-2 py-0.5 rounded flex-shrink-0 ${c.level === "L1" ? "bg-amber-900 text-amber-300" : "bg-slate-700 text-slate-400"}`}>{c.level}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Control Detail Modal */}
        {selected && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-lg w-full space-y-4 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${DOMAIN_COLORS[selected.domain] ?? "bg-slate-700 text-slate-300"}`}>{selected.domain}</span>
                    <span className="font-mono text-xs text-slate-400">{selected.id}</span>
                  </div>
                  <h3 className="text-lg font-bold text-white">{selected.title}</h3>
                  <p className="text-slate-400 text-sm mt-1">{selected.description}</p>
                </div>
                <button onClick={() => setSelected(null)} className="text-slate-500 hover:text-white text-xl leading-none mt-1">×</button>
              </div>

              {selected.status === "evidence_submitted" && (
                <div className="bg-emerald-900/30 border border-emerald-700/30 rounded-lg p-3 text-emerald-300 text-sm">
                  ✅ Evidence on file
                </div>
              )}

              <div className="space-y-2">
                <button
                  onClick={generatePolicy}
                  disabled={generatingPolicy}
                  className="w-full py-2 rounded-lg bg-violet-700 text-white text-sm font-semibold hover:bg-violet-600 transition disabled:opacity-50"
                >
                  {generatingPolicy ? "Generating policy…" : "✨ Generate Policy with Local AI"}
                </button>
                {policy && (
                  <div className="bg-slate-800 rounded-lg p-4 text-sm text-slate-300 whitespace-pre-wrap border border-slate-600 max-h-48 overflow-y-auto">
                    {policy}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-sm text-slate-400">Record Evidence Note</label>
                <textarea
                  value={evidenceText}
                  onChange={e => setEvidenceText(e.target.value)}
                  rows={3}
                  placeholder="Describe the evidence you have…"
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
                />
                <button
                  onClick={submitEvidence}
                  disabled={saving || !evidenceText.trim()}
                  className="w-full py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-500 transition disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Mark Evidence Complete"}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
