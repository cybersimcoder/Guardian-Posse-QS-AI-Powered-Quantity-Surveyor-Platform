import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { getApiBase } from "@/lib/api";
import { openPrintReport } from "@/lib/print-report";
import {
  Shield, CheckCircle2, AlertTriangle, Clock, Hash, ExternalLink, Printer,
} from "lucide-react";

const API_BASE = getApiBase();

interface ScorecardData {
  token: string;
  label: string;
  project_id: number | null;
  snapshot: Record<string, number> | null;
  receipt_hash: string | null;
  updated_at: string;
  created_at: string;
}

const SCORE_META: Array<{ key: string; label: string; color: string; description: string }> = [
  { key: "cmmc_l2",    label: "CMMC L2",      color: "text-primary",    description: "CMMC Level 2 — 110 practices across 14 families" },
  { key: "fedramp",    label: "FedRAMP Mod.",  color: "text-violet-400", description: "FedRAMP Moderate — 325 controls mapped" },
  { key: "nist_ai_rmf",label: "NIST AI RMF",  color: "text-[#FFB800]",  description: "GOVERN · MAP · MEASURE · MANAGE" },
  { key: "cisa_cpg",   label: "CISA CPG",      color: "text-emerald-400",description: "CISA Cross-Sector Cybersecurity Performance Goals" },
  { key: "iec_62443",  label: "IEC 62443",     color: "text-sky-400",    description: "Nuclear CDAs · SCADA/DCS · OT systems" },
];

function ScoreGauge({ pct, color }: { pct: number; color: string }) {
  const r = 44;
  const circ = 2 * Math.PI * r;
  const dash = ((100 - pct) / 100) * circ;
  return (
    <svg width="100" height="100" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-border/30" />
      <circle
        cx="50" cy="50" r={r}
        fill="none" strokeWidth="8" className={color}
        stroke="currentColor"
        strokeDasharray={circ}
        strokeDashoffset={dash}
        strokeLinecap="round"
        transform="rotate(-90 50 50)"
        style={{ transition: "stroke-dashoffset 0.8s ease" }}
      />
      <text x="50" y="56" textAnchor="middle" className="fill-current" style={{ fontSize: 18, fontWeight: 700, fontFamily: "Space Mono, monospace" }}>
        {pct}%
      </text>
    </svg>
  );
}

export default function ScoreCard() {
  const params = useParams<{ token: string }>();
  const token = params.token ?? "";

  const { data, isLoading, isError } = useQuery<ScorecardData>({
    queryKey: ["scorecard", token],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/scorecard/${token}`);
      if (!r.ok) throw new Error("Scorecard not found");
      return r.json();
    },
    enabled: !!token && token !== "demo",
    staleTime: 2 * 60 * 1000,
  });

  // Demo mode
  const isDemoMode = token === "demo";
  const demoSnapshot: Record<string, number> = {
    cmmc_l2: 74, fedramp: 68, nist_ai_rmf: 82, cisa_cpg: 79, iec_62443: 71,
  };

  const snapshot = isDemoMode ? demoSnapshot : data?.snapshot;
  const label    = isDemoMode ? "Demo Compliance Posture" : data?.label ?? "Compliance Posture";
  const updated  = isDemoMode ? new Date().toISOString() : data?.updated_at;
  const receipt  = isDemoMode ? "sha256:demo-receipt-not-real" : data?.receipt_hash;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-full border-2 border-primary/30 border-t-primary animate-spin mx-auto" />
          <p className="text-muted-foreground font-mono text-sm">Fetching posture snapshot…</p>
        </div>
      </div>
    );
  }

  if (isError && !isDemoMode) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4 max-w-sm">
          <AlertTriangle className="w-12 h-12 text-destructive mx-auto" />
          <h2 className="text-xl font-bold text-foreground">Scorecard Not Found</h2>
          <p className="text-muted-foreground text-sm">This scorecard token may have expired or been revoked.</p>
          <a href="/" className="inline-block px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity">
            ← Guardian Posse
          </a>
        </div>
      </div>
    );
  }

  const overallPct = snapshot
    ? Math.round(Object.values(snapshot).reduce((a, b) => a + b, 0) / Object.keys(snapshot).length)
    : null;

  function handlePrint() {
    const frameRows = snapshot
      ? SCORE_META.filter(m => snapshot[m.key] != null)
          .map(m => `<tr><td>${m.label}</td><td>${m.description}</td><td style="font-weight:bold">${snapshot[m.key]}%</td></tr>`)
          .join("")
      : "";
    const bodyHtml = `
      <h2>${label}</h2>
      ${overallPct !== null ? `<p><strong>Overall Posture Score: ${overallPct}%</strong> — ${overallPct >= 90 ? "STRONG" : overallPct >= 70 ? "DEVELOPING" : "NEEDS ATTENTION"}</p>` : ""}
      ${frameRows ? `<table><thead><tr><th>Framework</th><th>Description</th><th>Score</th></tr></thead><tbody>${frameRows}</tbody></table>` : ""}
      ${updated ? `<p><strong>Last Verified:</strong> ${new Date(updated).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}</p>` : ""}
      ${receipt ? `<p style="font-size:9px;word-break:break-all"><strong>CRTA Receipt Hash:</strong> ${receipt}</p>` : ""}
      <p style="font-size:9px;color:#666">Posture independently re-derived · sha256 receipt chain · Guardian Posse, LLC</p>
    `;
    openPrintReport(`${label} — Compliance Scorecard`, bodyHtml);
  }

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">

        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FFB800]/10 border border-[#FFB800]/25 text-[#FFB800] text-xs font-mono font-bold uppercase tracking-widest">
            <Shield className="w-3.5 h-3.5" />
            Guardian Posse · Verified Compliance Posture
          </div>
          <h1 className="text-3xl font-display font-bold text-foreground">{label}</h1>
          {isDemoMode && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/25 text-orange-400 text-xs font-mono">
              <AlertTriangle className="w-3 h-3" /> Demo data — not a real attestation
            </div>
          )}
        </div>

        {/* Overall score */}
        {overallPct !== null && (
          <div className="text-center">
            <div className="inline-flex flex-col items-center gap-2 rounded-2xl border border-border/50 bg-card/60 px-10 py-6">
              <ScoreGauge pct={overallPct} color="text-primary" />
              <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Overall Posture Score</div>
              <div className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                overallPct >= 90 ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" :
                overallPct >= 70 ? "text-[#FFB800] bg-[#FFB800]/10 border-[#FFB800]/20" :
                "text-red-400 bg-red-500/10 border-red-500/20"
              }`}>
                {overallPct >= 90 ? "STRONG" : overallPct >= 70 ? "DEVELOPING" : "NEEDS ATTENTION"}
              </div>
            </div>
          </div>
        )}

        {/* Per-framework scores */}
        {snapshot && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {SCORE_META.map(m => {
              const pct = snapshot[m.key] ?? null;
              if (pct === null) return null;
              return (
                <div key={m.key} className="flex items-center gap-4 rounded-xl border border-border/50 bg-card/40 p-4">
                  <ScoreGauge pct={pct} color={m.color} />
                  <div>
                    <div className={`text-sm font-bold ${m.color}`}>{m.label}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{m.description}</div>
                    <div className={`mt-1.5 w-full h-1.5 rounded-full bg-border/30 overflow-hidden`}>
                      <div className={`h-full rounded-full ${m.color.replace("text-", "bg-")}`} style={{ width: `${pct}%`, transition: "width 0.8s ease" }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Receipt + metadata */}
        <div className="rounded-2xl border border-border/40 bg-card/40 divide-y divide-border/30">
          {updated && (
            <div className="flex items-center gap-3 px-5 py-3">
              <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Last Verified</div>
                <div className="text-sm text-foreground font-mono">
                  {new Date(updated).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}
                </div>
              </div>
            </div>
          )}
          {receipt && (
            <div className="flex items-start gap-3 px-5 py-3">
              <Hash className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">CRTA Receipt Hash</div>
                <div className="text-xs text-primary font-mono break-all">{receipt}</div>
              </div>
            </div>
          )}
          <div className="flex items-center gap-3 px-5 py-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="text-xs text-muted-foreground">
              Posture independently re-derived · sha256 receipt chain · Guardian Posse, LLC
            </div>
          </div>
        </div>

        {/* Print / PDF export — task #508 */}
        {snapshot && (
          <div className="text-center">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-card border border-border/50 text-sm text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save as PDF
            </button>
          </div>
        )}

        {/* Footer CTA */}
        <div className="text-center">
          <a
            href="https://kojie.works/guardian-qs/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-card border border-border/50 text-sm text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
          >
            Powered by Guardian Posse QS
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
