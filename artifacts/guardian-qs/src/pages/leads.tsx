import { useQuery } from "@tanstack/react-query";
import { useState, useEffect, useMemo } from "react";
import { Mail, Building2, MessageSquare, Globe, Calendar, Download, TrendingUp, DollarSign, Target, Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getApiBase } from "@/lib/api";

const API_BASE = getApiBase();

type Lead = {
  id: number;
  email: string;
  name: string | null;
  company: string | null;
  message: string | null;
  source: string;
  createdAt: string;
};

type Stage = "new" | "qualified" | "proposal" | "won" | "lost";
type PipelineEntry = { stage: Stage; contractValue: number };
type PipelineState = Record<number, PipelineEntry>;

const STAGE_META: Record<Stage, { label: string; cls: string }> = {
  new:      { label: "New Lead",          cls: "bg-slate-700 text-slate-300 border-slate-600" },
  qualified:{ label: "Qualified",         cls: "bg-blue-500/20 text-blue-300 border-blue-500/30" },
  proposal: { label: "Proposal Sent",     cls: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30" },
  won:      { label: "Won",               cls: "bg-green-500/20 text-green-300 border-green-500/30" },
  lost:     { label: "Lost",              cls: "bg-red-500/20 text-red-300 border-red-500/30" },
};

const SOURCE_LABELS: Record<string, string> = {
  home: "Home Page",
  blog: "Blog",
  "dcgl-calculator": "DCGL Calc",
  "wrs-calculator": "WRS Calc",
  marssim: "MARSSIM",
  website: "Website",
};

const SOURCE_COLORS: Record<string, string> = {
  home: "bg-primary/10 text-primary border-primary/20",
  blog: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  "dcgl-calculator": "bg-secondary/10 text-secondary border-secondary/20",
  "wrs-calculator": "bg-purple-500/10 text-purple-400 border-purple-500/20",
  marssim: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  website: "bg-muted/40 text-muted-foreground border-border",
};

const LS_KEY = "gqs-bd-pipeline";
const ADMIN_KEY = "collinsfederalservices";

function loadPipeline(): PipelineState {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? "{}"); }
  catch { return {}; }
}

function savePipeline(p: PipelineState) {
  localStorage.setItem(LS_KEY, JSON.stringify(p));
}

function fmtVal(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toLocaleString()}`;
}

function exportCsv(leads: Lead[], pipeline: PipelineState) {
  const header = ["ID", "Email", "Name", "Company", "Source", "Stage", "Contract Value ($)", "Message", "Submitted"];
  const rows = leads.map(l => {
    const p = pipeline[l.id];
    return [
      l.id, l.email, l.name ?? "", l.company ?? "", l.source,
      p?.stage ?? "new", p?.contractValue ?? 0,
      (l.message ?? "").replace(/\n/g, " "),
      new Date(l.createdAt).toISOString(),
    ];
  });
  const csv = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `leads-pipeline-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  URL.revokeObjectURL(url);
}

export default function Leads() {
  const { data: leads = [], isLoading, isError } = useQuery<Lead[]>({
    queryKey: ["/api/leads"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/leads`, { headers: { "x-admin-key": ADMIN_KEY } });
      if (!res.ok) throw new Error("Failed to fetch leads");
      return res.json();
    },
  });

  const [pipeline, setPipeline] = useState<PipelineState>(loadPipeline);

  useEffect(() => { savePipeline(pipeline); }, [pipeline]);

  function setStage(id: number, stage: Stage) {
    setPipeline(p => ({ ...p, [id]: { ...p[id], stage, contractValue: p[id]?.contractValue ?? 0 } }));
  }
  function setContractValue(id: number, val: number) {
    setPipeline(p => ({ ...p, [id]: { ...p[id], contractValue: val, stage: p[id]?.stage ?? "new" } }));
  }

  // ── Pipeline Analytics ─────────────────────────────────────────────────────
  const analytics = useMemo(() => {
    const entries = leads.map(l => ({ lead: l, p: pipeline[l.id] ?? { stage: "new" as Stage, contractValue: 0 } }));
    const won    = entries.filter(e => e.p.stage === "won");
    const lost   = entries.filter(e => e.p.stage === "lost");
    const active = entries.filter(e => e.p.stage !== "lost");

    const wonRevenue      = won.reduce((s, e) => s + e.p.contractValue, 0);
    const pipelineValue   = active.reduce((s, e) => s + e.p.contractValue, 0);
    const winCount        = won.length;
    const lostCount       = lost.length;
    const decidedCount    = winCount + lostCount;
    const winRatePct      = decidedCount > 0 ? (winCount / decidedCount) * 100 : null;
    const wonVal          = won.reduce((s, e) => s + e.p.contractValue, 0);
    const lostVal         = lost.reduce((s, e) => s + e.p.contractValue, 0);
    const winValueRatePct = (wonVal + lostVal) > 0 ? (wonVal / (wonVal + lostVal)) * 100 : null;
    const avgDealSize     = winCount > 0 ? wonRevenue / winCount : null;

    // Source ROI: won revenue by source
    const bySource: Record<string, { total: number; won: number; wonRevenue: number; winRate: number | null }> = {};
    for (const e of entries) {
      const src = e.lead.source;
      if (!bySource[src]) bySource[src] = { total: 0, won: 0, wonRevenue: 0, winRate: null };
      bySource[src].total++;
      if (e.p.stage === "won") { bySource[src].won++; bySource[src].wonRevenue += e.p.contractValue; }
    }
    for (const src of Object.keys(bySource)) {
      const s = bySource[src];
      const decided = s.won + (entries.filter(e => e.lead.source === src && e.p.stage === "lost").length);
      s.winRate = decided > 0 ? (s.won / decided) * 100 : null;
    }

    return { wonRevenue, pipelineValue, winCount, lostCount, decidedCount, winRatePct, winValueRatePct, avgDealSize, bySource };
  }, [leads, pipeline]);

  // Persist pipeline analytics to localStorage → Program Dashboard reads without admin API key
  useEffect(() => {
    if (leads.length === 0) return;
    try {
      localStorage.setItem("gqs-bd-analytics", JSON.stringify({
        pipelineValue:    analytics.pipelineValue,
        wonRevenue:       analytics.wonRevenue,
        winRatePct:       analytics.winRatePct,
        winValueRatePct:  analytics.winValueRatePct,
        avgDealSize:      analytics.avgDealSize,
        winCount:         analytics.winCount,
        lostCount:        analytics.lostCount,
        decidedCount:     analytics.decidedCount,
        totalLeads:       leads.length,
        updatedAt:        new Date().toISOString(),
      }));
    } catch { /* localStorage unavailable */ }
  }, [analytics, leads.length]);

  return (
    <div className="p-6 md:p-10 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-display font-black text-foreground tracking-wide">
            Business Development <span className="text-primary">Pipeline</span>
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Contacts from Kojie.works · Track stage, contract value, win rate, and source ROI
          </p>
        </div>
        {leads.length > 0 && (
          <button
            onClick={() => exportCsv(leads, pipeline)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        )}
      </div>

      {/* ── Win Rate & Pipeline KPIs ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className={analytics.winRatePct != null
          ? analytics.winRatePct >= 50 ? "bg-green-500/5 border-green-500/20" : "bg-yellow-500/5 border-yellow-500/20"
          : ""}>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1">
              <Trophy className="w-4 h-4 text-primary" />
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Win Rate</p>
            </div>
            <p className={`text-3xl font-display font-black ${
              analytics.winRatePct == null ? "text-muted-foreground"
              : analytics.winRatePct >= 50 ? "text-green-400" : "text-yellow-400"
            }`}>
              {analytics.winRatePct != null ? analytics.winRatePct.toFixed(0) + "%" : "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">{analytics.winCount}W / {analytics.lostCount}L of {analytics.decidedCount} decided</p>
          </CardContent>
        </Card>

        <Card className={analytics.winValueRatePct != null
          ? analytics.winValueRatePct >= 50 ? "bg-green-500/5 border-green-500/20" : ""
          : ""}>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1">
              <DollarSign className="w-4 h-4 text-cyan-400" />
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Win Rate ($)</p>
            </div>
            <p className="text-3xl font-display font-black text-cyan-400">
              {analytics.winValueRatePct != null ? analytics.winValueRatePct.toFixed(0) + "%" : "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">Won value ÷ decided value</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="w-4 h-4 text-green-400" />
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Won Revenue</p>
            </div>
            <p className="text-3xl font-display font-black text-green-400">
              {analytics.wonRevenue > 0 ? fmtVal(analytics.wonRevenue) : "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">Avg deal: {analytics.avgDealSize ? fmtVal(analytics.avgDealSize) : "—"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1">
              <Target className="w-4 h-4 text-yellow-400" />
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Active Pipeline</p>
            </div>
            <p className="text-3xl font-display font-black text-yellow-400">
              {analytics.pipelineValue > 0 ? fmtVal(analytics.pipelineValue) : `${leads.length} leads`}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {leads.filter(l => (pipeline[l.id]?.stage ?? "new") !== "lost").length} active contacts
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ── Source ROI Table ── */}
      {Object.keys(analytics.bySource).length > 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-display font-bold flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" /> Source ROI & Win Rate Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-[10px] font-mono text-muted-foreground uppercase">
                    <th className="text-left py-2 pr-4">Source</th>
                    <th className="text-right pr-4">Total Leads</th>
                    <th className="text-right pr-4">Won</th>
                    <th className="text-right pr-4">Win Rate %</th>
                    <th className="text-right">Won Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {Object.entries(analytics.bySource)
                    .sort((a, b) => b[1].wonRevenue - a[1].wonRevenue)
                    .map(([src, data]) => (
                    <tr key={src} className="hover:bg-white/2">
                      <td className="py-2 pr-4">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-mono border ${SOURCE_COLORS[src] ?? SOURCE_COLORS.website}`}>
                          <Globe className="w-2.5 h-2.5" />{SOURCE_LABELS[src] ?? src}
                        </span>
                      </td>
                      <td className="text-right pr-4 font-mono text-xs">{data.total}</td>
                      <td className="text-right pr-4 font-mono text-xs text-green-400">{data.won}</td>
                      <td className={`text-right pr-4 font-mono text-xs font-bold ${
                        data.winRate == null ? "text-muted-foreground"
                        : data.winRate >= 50 ? "text-green-400" : "text-yellow-400"
                      }`}>
                        {data.winRate != null ? data.winRate.toFixed(0) + "%" : "—"}
                      </td>
                      <td className="text-right font-mono text-xs text-green-400 font-bold">
                        {data.wonRevenue > 0 ? fmtVal(data.wonRevenue) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Lead Pipeline Table ── */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-display font-bold text-foreground flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" /> All Contacts
            <span className="text-xs font-mono text-muted-foreground font-normal">— set stage &amp; contract value per row to compute win rate</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && <div className="py-12 text-center text-muted-foreground text-sm animate-pulse">Loading leads…</div>}
          {isError && <div className="py-12 text-center text-red-400 text-sm">Failed to load leads. Check API server.</div>}
          {!isLoading && !isError && leads.length === 0 && (
            <div className="py-16 text-center space-y-3">
              <Mail className="w-10 h-10 text-muted-foreground/30 mx-auto" />
              <p className="text-muted-foreground text-sm">No leads yet.</p>
              <p className="text-xs text-muted-foreground/60">The email capture form on Kojie.works will populate this list.</p>
            </div>
          )}
          {leads.length > 0 && (
            <div className="overflow-x-auto -mx-6">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {["Contact", "Organization", "Source", "Pipeline Stage", "Contract Value ($)", "Message", "Date"].map(h => (
                      <th key={h} className="px-6 py-3 text-left text-xs font-mono text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {leads.map(lead => {
                    const p = pipeline[lead.id] ?? { stage: "new" as Stage, contractValue: 0 };
                    const stageMeta = STAGE_META[p.stage];
                    return (
                      <tr key={lead.id} className="hover:bg-white/2 transition-colors">
                        <td className="px-6 py-3">
                          <div className="font-medium text-foreground">{lead.name ?? <span className="text-muted-foreground italic">—</span>}</div>
                          <a href={`mailto:${lead.email}`} className="text-primary hover:underline text-xs flex items-center gap-1 mt-0.5">
                            <Mail className="w-3 h-3" />{lead.email}
                          </a>
                        </td>
                        <td className="px-6 py-3">
                          {lead.company
                            ? <div className="flex items-center gap-1.5 text-muted-foreground text-xs"><Building2 className="w-3 h-3 shrink-0" />{lead.company}</div>
                            : <span className="text-muted-foreground/40 text-xs italic">—</span>}
                        </td>
                        <td className="px-6 py-3">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-mono border ${SOURCE_COLORS[lead.source] ?? SOURCE_COLORS.website}`}>
                            <Globe className="w-2.5 h-2.5" />{SOURCE_LABELS[lead.source] ?? lead.source}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <select
                            value={p.stage}
                            onChange={e => setStage(lead.id, e.target.value as Stage)}
                            className={`text-xs font-mono px-2 py-1 rounded-md border cursor-pointer bg-transparent focus:outline-none ${stageMeta.cls}`}
                          >
                            {(Object.keys(STAGE_META) as Stage[]).map(s => (
                              <option key={s} value={s} className="bg-background text-foreground">{STAGE_META[s].label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-1">
                            <span className="text-muted-foreground text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={p.contractValue || ""}
                              onChange={e => setContractValue(lead.id, Number(e.target.value))}
                              placeholder="0"
                              className="w-24 text-xs h-7 rounded border border-border bg-muted/20 px-2 text-foreground font-mono focus:outline-none focus:border-primary/40"
                            />
                          </div>
                        </td>
                        <td className="px-6 py-3 max-w-[200px]">
                          {lead.message
                            ? <div className="flex items-start gap-1.5 text-muted-foreground"><MessageSquare className="w-3 h-3 mt-0.5 shrink-0" /><span className="text-xs line-clamp-2">{lead.message}</span></div>
                            : <span className="text-muted-foreground/40 text-xs italic">—</span>}
                        </td>
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <Calendar className="w-3 h-3" />
                            <span className="text-xs tabular-nums">{new Date(lead.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
