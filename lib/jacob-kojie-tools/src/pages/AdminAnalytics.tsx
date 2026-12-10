import { useState, useEffect, useCallback } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  Lock, BarChart2, Users, Zap, Clock, TrendingUp,
  RefreshCw, ExternalLink, Activity, Shield, Eye
} from "lucide-react";

const BASE     = import.meta.env.BASE_URL;
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");
const PLAUSIBLE_URL = "https://plausible.io/kojie.works";
const SESSION_KEY   = "kojie_admin_key";

/* ─── Types ───────────────────────────────────────────────────────────────── */
interface Totals {
  totalEvents: number; uniqueTools: number; uniqueVisitors: number;
  last24h: number; last7d: number; last30d: number;
}
interface ToolRow   { tool: string; category: string | null; count: number; uniqueVisitors: number; lastSeen: string }
interface DayRow    { day: string; count: number; visitors: number }
interface CatRow    { category: string; count: number }
interface HourRow   { hour: number; count: number }
interface RecentRow { tool: string; ip: string | null; createdAt: string }
interface Summary {
  totals: Totals; topTools: ToolRow[]; daily: DayRow[];
  byCategory: CatRow[]; recentActivity: RecentRow[]; hourly: HourRow[];
}

const fmt  = (n: number) => n.toLocaleString("en-US");
const pct  = (n: number, total: number) => total > 0 ? Math.round((n / total) * 100) : 0;

/* ─── Category colour map ─────────────────────────────────────────────────── */
const CAT_COLORS: Record<string, string> = {
  "Nuclear Calculator":  "bg-orange-500",
  "Data Center":         "bg-blue-500",
  "Project Controls":    "bg-purple-500",
  "Electrical":          "bg-yellow-500",
  "Instrumentation":     "bg-cyan-500",
  "Mechanical":          "bg-green-500",
  "Civil & Structural":  "bg-pink-500",
  "uncategorized":       "bg-muted-foreground",
};
function catColor(cat: string | null) {
  return CAT_COLORS[cat ?? "uncategorized"] ?? "bg-primary";
}

/* ─── Main component ─────────────────────────────────────────────────────── */
export default function AdminAnalytics() {
  const [adminKey, setAdminKey]   = useState(() => sessionStorage.getItem(SESSION_KEY) ?? "");
  const [input,    setInput]      = useState("");
  const [authed,   setAuthed]     = useState(() => !!sessionStorage.getItem(SESSION_KEY));
  const [authErr,  setAuthErr]    = useState(false);
  const [loading,  setLoading]    = useState(false);
  const [data,     setData]       = useState<Summary | null>(null);
  const [err,      setErr]        = useState<string | null>(null);
  const [lastFetch, setLastFetch] = useState<Date | null>(null);

  const fetchData = useCallback(async (key: string) => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/analytics/summary`, {
        headers: { "x-admin-key": key },
      });
      if (res.status === 403) {
        setAuthErr(true);
        sessionStorage.removeItem(SESSION_KEY);
        setAuthed(false);
        setAdminKey("");
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: Summary = await res.json();
      setData(json);
      setLastFetch(new Date());
    } catch (e: any) {
      setErr(e.message ?? "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  function handleLogin() {
    if (!input.trim()) return;
    sessionStorage.setItem(SESSION_KEY, input.trim());
    setAdminKey(input.trim());
    setAuthed(true);
    setAuthErr(false);
  }

  useEffect(() => {
    if (authed && adminKey) fetchData(adminKey);
  }, [authed, adminKey, fetchData]);

  /* ── Passcode gate ─────────────────────────────────────────────────────── */
  if (!authed) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-card border border-border rounded-2xl p-8 space-y-6">
          <div className="text-center">
            <div className="w-14 h-14 bg-primary/10 border border-primary/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-7 h-7 text-primary" />
            </div>
            <h1 className="text-xl font-display font-black text-foreground">Admin Access</h1>
            <p className="text-xs text-muted-foreground mt-1">Analytics dashboard — authorized personnel only</p>
          </div>
          {authErr && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 text-xs text-red-400">
              Invalid admin key. Access denied.
            </div>
          )}
          <div className="space-y-3">
            <input
              type="password"
              placeholder="Admin key"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleLogin()}
              className="w-full bg-background border border-border rounded-lg px-4 py-3 text-sm font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <button
              onClick={handleLogin}
              className="w-full bg-primary text-primary-foreground font-bold rounded-lg py-3 text-sm hover:opacity-90 transition-opacity"
            >
              Unlock Dashboard
            </button>
          </div>
          <p className="text-[13px] text-muted-foreground text-center">Guardian Posse, LLC · Kojie.works · Admin</p>
        </div>
      </div>
    );
  }

  /* ── Loading ───────────────────────────────────────────────────────────── */
  if (loading && !data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-primary animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground font-mono">Loading analytics…</p>
        </div>
      </div>
    );
  }

  if (err) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <p className="text-red-400 font-mono text-sm">{err}</p>
          <button onClick={() => fetchData(adminKey)} className="text-xs text-primary underline">Retry</button>
        </div>
      </div>
    );
  }

  const t  = data?.totals;
  const topTools    = data?.topTools    ?? [];
  const daily       = data?.daily       ?? [];
  const byCategory  = data?.byCategory  ?? [];
  const recentActivity = data?.recentActivity ?? [];
  const hourly      = data?.hourly      ?? [];

  const maxToolCount = topTools[0]?.count ?? 1;
  const maxDaily     = Math.max(...daily.map(d => d.count), 1);
  const maxHourly    = Math.max(...hourly.map(h => h.count), 1);

  // Fill in missing days for the last 30 days
  const last30Days: { day: string; count: number; visitors: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(); d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().split("T")[0];
    const found = daily.find(r => r.day === key);
    last30Days.push({ day: key, count: found?.count ?? 0, visitors: found?.visitors ?? 0 });
  }

  return (
    <>
      <SiteMeta
        title="Admin Analytics — Internal · Kojie Tools"
        description="Internal admin analytics dashboard."
        path="/admin/analytics"
      />
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">

        {/* ── Header ────────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1 flex items-center gap-2">
              <Shield className="w-3 h-3" /> Admin · Analytics
            </p>
            <h1 className="text-3xl font-display font-black tracking-tight flex items-center gap-3">
              <BarChart2 className="w-8 h-8 text-primary" />
              Kojie.works Analytics
            </h1>
            <p className="text-xs text-muted-foreground mt-1.5">
              Internal calculator usage data · ADMIN ONLY · Not visible to users
              {lastFetch && <span className="ml-2 opacity-60">Updated {lastFetch.toLocaleTimeString()}</span>}
            </p>
          </div>
          <div className="flex gap-2 shrink-0 flex-wrap">
            <a href={PLAUSIBLE_URL} target="_blank" rel="noreferrer"
              className="flex items-center gap-1.5 text-xs font-mono font-bold bg-primary/10 border border-primary/30 text-primary rounded-lg px-3 py-2 hover:bg-primary/20 transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Plausible Dashboard
            </a>
            <button onClick={() => fetchData(adminKey)} disabled={loading}
              className="flex items-center gap-1.5 text-xs font-mono font-bold bg-muted border border-border text-muted-foreground rounded-lg px-3 py-2 hover:bg-muted/80 transition-colors disabled:opacity-50">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            <button onClick={() => { sessionStorage.removeItem(SESSION_KEY); setAuthed(false); setAdminKey(""); setInput(""); }}
              className="text-xs font-mono text-muted-foreground border border-border rounded-lg px-3 py-2 hover:bg-muted transition-colors">
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* ── KPI Cards ─────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KPICard icon={<Activity className="w-4 h-4" />} label="Total Events"      value={fmt(t?.totalEvents ?? 0)} sub="all time" />
          <KPICard icon={<Zap className="w-4 h-4" />}      label="Unique Tools"      value={fmt(t?.uniqueTools ?? 0)} sub="distinct calcs" />
          <KPICard icon={<Users className="w-4 h-4" />}    label="Unique Visitors"   value={fmt(t?.uniqueVisitors ?? 0)} sub="by IP address" />
          <KPICard icon={<Clock className="w-4 h-4" />}    label="Last 24 Hours"     value={fmt(t?.last24h ?? 0)} sub="events" highlight />
          <KPICard icon={<TrendingUp className="w-4 h-4" />} label="Last 7 Days"     value={fmt(t?.last7d ?? 0)} sub="events" />
          <KPICard icon={<Eye className="w-4 h-4" />}      label="Last 30 Days"      value={fmt(t?.last30d ?? 0)} sub="events" />
        </div>

        {/* ── 30-Day Daily Usage ─────────────────────────────────────────── */}
        <section className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> 30-Day Daily Usage
          </h2>
          <div className="flex items-end gap-1 h-28">
            {last30Days.map((d, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-0.5 group relative" title={`${d.day}\n${d.count} events · ${d.visitors} visitors`}>
                <div className="w-full bg-primary/80 rounded-sm transition-all group-hover:bg-primary"
                  style={{ height: `${Math.max(2, (d.count / maxDaily) * 100)}%` }} />
                {i % 5 === 0 && (
                  <span className="absolute -bottom-5 text-[13px] text-muted-foreground font-mono whitespace-nowrap">
                    {d.day.slice(5)}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[13px] text-muted-foreground font-mono mt-6">
            <span>30 days ago</span>
            <span>Today</span>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* ── Top Tools ───────────────────────────────────────────────── */}
          <section className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
              <BarChart2 className="w-4 h-4" /> Top Calculators
            </h2>
            <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
              {topTools.slice(0, 30).map((t, i) => (
                <div key={t.tool} className="flex items-center gap-2 group">
                  <span className="text-[13px] font-mono text-muted-foreground w-4 shrink-0 text-right">{i + 1}</span>
                  <div className="flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-mono text-foreground truncate">{t.tool}</span>
                      <span className="text-[13px] font-mono font-bold text-foreground shrink-0">{fmt(t.count)}</span>
                    </div>
                    <div className="relative h-1.5 bg-muted/40 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${catColor(t.category)} transition-all`}
                        style={{ width: `${pct(t.count, maxToolCount)}%` }} />
                    </div>
                  </div>
                  <span className="text-[13px] font-mono text-muted-foreground shrink-0 w-12 text-right">{t.uniqueVisitors} uniq</span>
                </div>
              ))}
            </div>
          </section>

          <div className="space-y-6">
            {/* ── Category Breakdown ──────────────────────────────────────── */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Category Breakdown</h2>
              <div className="space-y-2">
                {byCategory.map(c => (
                  <div key={c.category} className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full shrink-0 ${catColor(c.category)}`} />
                    <span className="text-[13px] font-mono text-foreground flex-1 truncate">{c.category}</span>
                    <div className="w-24 h-1.5 bg-muted/40 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${catColor(c.category)}`}
                        style={{ width: `${pct(c.count, t?.totalEvents ?? 1)}%` }} />
                    </div>
                    <span className="text-[13px] font-mono text-muted-foreground w-10 text-right">{fmt(c.count)}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* ── Hourly Distribution ─────────────────────────────────────── */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Hourly Distribution (UTC · last 30d)</h2>
              <div className="flex items-end gap-px h-16">
                {Array.from({ length: 24 }, (_, h) => {
                  const found = hourly.find(r => r.hour === h);
                  const count = found?.count ?? 0;
                  return (
                    <div key={h} className="flex-1 flex flex-col items-center justify-end gap-0.5" title={`${String(h).padStart(2,"0")}:00 UTC — ${count} events`}>
                      <div className="w-full bg-primary/70 rounded-sm hover:bg-primary transition-colors"
                        style={{ height: `${Math.max(2, (count / maxHourly) * 100)}%` }} />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[13px] text-muted-foreground font-mono">
                <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span>
              </div>
            </section>

            {/* ── Recent Activity ─────────────────────────────────────────── */}
            <section className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
                <Activity className="w-4 h-4" /> Recent Activity
              </h2>
              <div className="space-y-1.5">
                {recentActivity.map((r, i) => (
                  <div key={i} className="flex items-center gap-2 py-0.5 border-b border-border/20 last:border-0">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/70 shrink-0" />
                    <span className="text-[13px] font-mono text-foreground flex-1 truncate">{r.tool}</span>
                    <span className="text-[13px] font-mono text-muted-foreground shrink-0">{r.ip ?? "—"}</span>
                    <span className="text-[13px] font-mono text-muted-foreground shrink-0 w-20 text-right">
                      {new Date(r.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* ── Plausible notice ─────────────────────────────────────────────── */}
        <section className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-5 flex items-start gap-3">
          <ExternalLink className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-blue-300">Plausible Analytics — Visitor-Level Data</p>
            <p className="text-xs text-muted-foreground">
              Page views, unique visitors, bounce rate, referrers, geographic distribution, and device breakdown are tracked via Plausible.io.
              The Plausible script is embedded in this site. To view visitor analytics, log in at plausible.io with your kojie.works account.
            </p>
            <a href={PLAUSIBLE_URL} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-mono mt-1">
              Open Plausible Dashboard <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </section>

        <p className="text-[13px] text-muted-foreground text-center font-mono">
          Guardian Posse, LLC · Internal Admin Dashboard · This page is not indexed, not linked from any public page, and requires the ADMIN_KEY to access.
        </p>
      </div>
    </div>
    </>
  );
}

/* ─── KPI card ────────────────────────────────────────────────────────────── */
function KPICard({ icon, label, value, sub, highlight }: {
  icon: React.ReactNode; label: string; value: string; sub?: string; highlight?: boolean;
}) {
  return (
    <div className={`rounded-xl border p-4 space-y-1 ${highlight ? "bg-primary/10 border-primary/30" : "bg-card border-border"}`}>
      <div className={`flex items-center gap-1.5 ${highlight ? "text-primary" : "text-muted-foreground"}`}>
        {icon}
        <span className="text-[13px] font-mono uppercase tracking-wider">{label}</span>
      </div>
      <div className={`text-2xl font-display font-black ${highlight ? "text-primary" : "text-foreground"}`}>{value}</div>
      {sub && <div className="text-[13px] text-muted-foreground font-mono">{sub}</div>}
    </div>
  );
}
