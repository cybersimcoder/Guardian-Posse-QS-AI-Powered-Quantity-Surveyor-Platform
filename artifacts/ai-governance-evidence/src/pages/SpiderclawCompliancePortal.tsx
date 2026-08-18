import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

interface Control {
  id: string; domain: string; title: string;
  status: "evidence_submitted" | "auto_pass" | "needs_evidence";
  evidence: { type: string; updatedAt: string; policyGenerated: boolean } | null;
  autoCheck: { status: string; checkedAt: string } | null;
}
interface DomainSummary { domain: string; total: number; covered: number; pct: number; }
interface Report {
  total: number; covered: number; pct: number;
  controls: Control[]; domainSummary: DomainSummary[];
  generatedAt: string;
}
interface Token { token: string; label: string; created_at: string; expires_at: string; used_count: number; }

function StatusIcon({ s }: { s: Control["status"] }) {
  if (s === "evidence_submitted") return <span className="text-emerald-400 font-bold">✅</span>;
  if (s === "auto_pass")          return <span className="text-sky-400 font-bold">🤖</span>;
  return <span className="text-slate-500">⏳</span>;
}

export default function SpiderclawCompliancePortal() {
  const [report, setReport] = useState<Report | null>(null);
  const [tokens, setTokens] = useState<Token[]>([]);
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [tokenLabel, setTokenLabel] = useState("Assessor Link");
  const [creatingToken, setCreatingToken] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    try {
      const r = await fetch(`${API}api/spiderclaw/compliance-portal/report`);
      setReport(await r.json());
    } catch { /* ignore */ }
  }, []);

  const loadTokens = useCallback(async () => {
    try {
      const r = await fetch(`${API}api/spiderclaw/compliance-portal/assessor-tokens`);
      const d = await r.json();
      setTokens(d.tokens ?? []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadReport(); loadTokens(); }, [loadReport, loadTokens]);

  async function createToken() {
    setCreatingToken(true);
    try {
      await fetch(`${API}api/spiderclaw/compliance-portal/assessor-token`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: tokenLabel, expiryDays: 30 }),
      });
      setTokenLabel("Assessor Link");
      await loadTokens();
    } finally { setCreatingToken(false); }
  }

  async function revokeToken(token: string) {
    await fetch(`${API}api/spiderclaw/compliance-portal/assessor-token/${token}`, { method: "DELETE" });
    await loadTokens();
  }

  function exportReport() {
    window.open(`${API}api/spiderclaw/compliance-portal/export-html`, "_blank");
  }

  function copyToken(token: string) {
    navigator.clipboard.writeText(token);
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
  }

  const domains = ["ALL", ...new Set(report?.controls.map(c => c.domain) ?? [])];
  const filteredControls = domainFilter === "ALL"
    ? (report?.controls ?? [])
    : (report?.controls ?? []).filter(c => c.domain === domainFilter);

  return (
    <div className="min-h-screen bg-[#030810] text-white p-6">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-bold text-white">Compliance Portal</h1>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-700/50 text-emerald-400 bg-emerald-400/5 tracking-wider">AI GOVERNANCE THROUGH ALIGNMENT</span>
            </div>
            <p className="text-slate-400 text-sm">
              CMMC L1 posture for customers and assessors.{" "}
              <span className="text-slate-500 text-xs">Compliance measures instruction-following. Character alignment (FAM-CTF) measures whether agents are worth following in the first place.</span>
            </p>
          </div>
          <div className="flex gap-3">
            <button onClick={loadReport} className="px-4 py-2 rounded-lg bg-slate-700 text-slate-300 text-sm hover:bg-slate-600 transition">
              Refresh
            </button>
            <button onClick={exportReport} className="px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-500 transition">
              Export Report ↗
            </button>
          </div>
        </div>

        {/* Coverage Ring + Domain Bars */}
        {report && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 flex flex-col items-center justify-center">
              <svg width="120" height="120" viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="50" fill="none" stroke="#1e293b" strokeWidth="12" />
                <circle
                  cx="60" cy="60" r="50" fill="none"
                  stroke={report.pct >= 80 ? "#22c55e" : report.pct >= 50 ? "#f59e0b" : "#ef4444"}
                  strokeWidth="12" strokeLinecap="round"
                  strokeDasharray={`${report.pct * 3.14} 314`}
                  transform="rotate(-90 60 60)"
                />
                <text x="60" y="55" textAnchor="middle" fill="white" fontSize="22" fontWeight="bold">{report.covered}</text>
                <text x="60" y="73" textAnchor="middle" fill="#94a3b8" fontSize="11">of {report.total}</text>
              </svg>
              <div className="text-sm text-slate-400 mt-2">CMMC L1 Coverage</div>
              <div className="text-2xl font-bold text-white mt-1">{report.pct}%</div>
            </div>

            <div className="md:col-span-2 bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-3">
              <h2 className="text-white font-semibold">Domain Breakdown</h2>
              {report.domainSummary.map(d => (
                <div key={d.domain} className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span className="font-medium text-slate-300">{d.domain}</span>
                    <span>{d.covered}/{d.total}</span>
                  </div>
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${d.pct}%`, background: d.pct === 100 ? "#22c55e" : d.pct >= 50 ? "#f59e0b" : "#ef4444" }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Control Table */}
        <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 flex-wrap gap-2">
            <h2 className="text-white font-semibold">Control Status</h2>
            <div className="flex gap-1 flex-wrap">
              {domains.map(d => (
                <button
                  key={d}
                  onClick={() => setDomainFilter(d)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${domainFilter === d ? "bg-sky-600 text-white" : "bg-slate-700 text-slate-400 hover:bg-slate-600"}`}
                >{d}</button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-slate-400 text-xs">
                  <th className="text-left px-5 py-3">Control</th>
                  <th className="text-left px-5 py-3">Title</th>
                  <th className="text-left px-5 py-3">Status</th>
                  <th className="text-left px-5 py-3">Evidence Date</th>
                </tr>
              </thead>
              <tbody>
                {filteredControls.map(c => (
                  <tr key={c.id} className="border-b border-slate-800 hover:bg-slate-800/50">
                    <td className="px-5 py-3 font-mono text-xs text-sky-300">{c.id}</td>
                    <td className="px-5 py-3 text-slate-300">{c.title}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <StatusIcon s={c.status} />
                        <span className="text-xs text-slate-400">
                          {c.status === "evidence_submitted" ? "Evidence on file" :
                           c.status === "auto_pass" ? "Auto-verified" : "Needs evidence"}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {c.evidence?.updatedAt ? new Date(c.evidence.updatedAt).toLocaleDateString() :
                       c.autoCheck?.checkedAt ? new Date(c.autoCheck.checkedAt).toLocaleDateString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Assessor Token Manager */}
        <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-4">
          <h2 className="text-white font-semibold">Assessor Access</h2>
          <p className="text-slate-400 text-xs">Generate read-only links for third-party assessors. Each link expires in 30 days.</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={tokenLabel}
              onChange={e => setTokenLabel(e.target.value)}
              placeholder="Link label (e.g. DCSA Assessor)"
              className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              onClick={createToken}
              disabled={creatingToken}
              className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-600 transition disabled:opacity-50"
            >
              {creatingToken ? "Generating…" : "Generate Link"}
            </button>
          </div>
          {tokens.length > 0 ? (
            <div className="space-y-2">
              {tokens.map(t => (
                <div key={t.token} className="flex items-center gap-3 bg-slate-800 rounded-lg px-4 py-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-white font-medium">{t.label}</div>
                    <div className="text-xs text-slate-500 font-mono truncate">{t.token.slice(0, 24)}…</div>
                    <div className="text-xs text-slate-500">
                      Expires {new Date(t.expires_at).toLocaleDateString()} · Used {t.used_count}×
                    </div>
                  </div>
                  <button onClick={() => copyToken(t.token)} className="px-3 py-1.5 rounded-lg text-xs bg-slate-700 text-slate-300 hover:bg-slate-600 transition">
                    {copied === t.token ? "Copied!" : "Copy"}
                  </button>
                  <button onClick={() => revokeToken(t.token)} className="px-3 py-1.5 rounded-lg text-xs bg-red-900/40 text-red-400 hover:bg-red-900 transition">
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-slate-500 text-sm text-center py-4">No active assessor links. Generate one above.</div>
          )}
        </div>

      </div>
    </div>
  );
}
