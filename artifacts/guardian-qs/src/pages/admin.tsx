/**
 * Admin Panel — restricted to kojie@kojie.works
 * Tracks every user session, lead with scoring, and platform stats.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearch } from "wouter";
import {
  Users, Activity, TrendingUp, Shield, Mail, Building2, Star,
  Download, RefreshCw, ChevronDown, ChevronUp, Filter,
  UserCheck, AlertCircle, BarChart3, Clock, Globe, Zap,
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { isAdminEmail } from "@workspace/admin-emails";
import { LocalHubAdministration } from "@/components/LocalHubAdministration";

const API_BASE = getApiBase();

const PIE_COLORS = ["#00ffc8", "#d4a843", "#FF6B00", "#a78bfa", "#ff4757", "#22d3ee"];

function scoreColor(score: number) {
  if (score >= 50) return "text-primary border-primary/30 bg-primary/10";
  if (score >= 30) return "text-secondary border-secondary/30 bg-secondary/10";
  if (score >= 15) return "text-orange-400 border-orange-400/30 bg-orange-400/10";
  return "text-muted-foreground border-border bg-card";
}

function ScoreBadge({ score }: { score: number }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${scoreColor(score)}`}>
      <Star className="w-2.5 h-2.5" />{score}
    </span>
  );
}

function exportCsv(data: any[], filename: string) {
  if (!data.length) return;
  const keys = Object.keys(data[0]);
  const csv = [keys.join(","), ...data.map(r => keys.map(k => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

export default function AdminPanel() {
  const auth = useAuth();
  if (auth.authSource === "platform") return <LocalHubAdministration />;
  return <HostedAdminPanel />;
}

function parseAdminTab(search: string): "sessions" | "leads" | "stats" {
  const value = new URLSearchParams(search).get("tab");
  if (value === "sessions" || value === "leads" || value === "stats") return value;
  return "stats";
}

function HostedAdminPanel() {
  const auth = useAuth();
  const { userEmail } = auth;
  const search = useSearch();
  const [tab, setTab] = useState<"sessions" | "leads" | "stats">(() => parseAdminTab(search));
  useEffect(() => {
    const requested = new URLSearchParams(search).get("tab");
    if (requested === "sessions" || requested === "leads" || requested === "stats") {
      setTab(requested);
    }
  }, [search]);
  const [sessionFilter, setSessionFilter] = useState("");
  const [leadFilter, setLeadFilter] = useState("");

  const isAllowed = auth.isLoaded && auth.isSignedIn &&
    auth.apiSessionStatus === "ready" && isAdminEmail(userEmail);
  async function readAdmin<T>(path: string): Promise<T> {
    const token = await auth.getApiToken?.();
    if (!token) throw new Error("Administrator session could not be verified. Sign in again.");
    const response = await fetch(`${API_BASE}/api/admin/${path}`, {
      credentials: "include", headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(`Administrator request was refused (${response.status}).`);
    return response.json();
  }

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery<any>({
    queryKey: [`${API_BASE}/api/admin/stats`, auth.userId],
    queryFn: () => readAdmin("stats"),
    enabled: isAllowed,
    staleTime: 60000,
  });

  const { data: sessions = [], isLoading: sessionsLoading, refetch: refetchSessions } = useQuery<any[]>({
    queryKey: [`${API_BASE}/api/admin/sessions`, auth.userId],
    queryFn: () => readAdmin("sessions"),
    enabled: isAllowed && tab === "sessions",
    staleTime: 30000,
  });

  const { data: leads = [], isLoading: leadsLoading, refetch: refetchLeads } = useQuery<any[]>({
    queryKey: [`${API_BASE}/api/admin/leads`, auth.userId],
    queryFn: () => readAdmin("leads"),
    enabled: isAllowed && tab === "leads",
    staleTime: 30000,
  });

  if (!isAllowed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <Shield className="w-12 h-12 text-red-400 mx-auto" />
          <h1 className="text-xl font-display font-black text-foreground">Access Denied</h1>
          <p className="text-muted-foreground text-sm">This panel is restricted to platform administrators.</p>
        </div>
      </div>
    );
  }

  const filteredSessions = sessions.filter(s =>
    !sessionFilter || s.email?.toLowerCase().includes(sessionFilter.toLowerCase()) || s.eventType?.includes(sessionFilter)
  );
  const filteredLeads = leads.filter(l =>
    !leadFilter || l.email?.toLowerCase().includes(leadFilter.toLowerCase()) || l.name?.toLowerCase().includes(leadFilter.toLowerCase()) || l.company?.toLowerCase().includes(leadFilter.toLowerCase())
  );

  return (
    <div className="p-6 md:p-10 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Shield className="w-5 h-5 text-primary" />
            <h1 className="text-3xl font-display font-black text-foreground tracking-wide">
              Admin <span className="text-primary">Panel</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-primary/10 text-primary border border-primary/20 uppercase tracking-wider">Restricted</span>
          </div>
          <p className="text-muted-foreground text-sm">Every login, lead, and platform event — real time.</p>
        </div>
        <button
          onClick={() => { refetchStats(); refetchSessions(); refetchLeads(); }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* KPI strip */}
      {!statsLoading && stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: "Total Sessions",  value: stats.totalSessions,   icon: Activity,   color: "#00ffc8" },
            { label: "Unique Users",    value: stats.uniqueEmails,    icon: Users,      color: "#22d3ee" },
            { label: "Signups",         value: stats.signups,         icon: UserCheck,  color: "#d4a843" },
            { label: "Sign-ins",        value: stats.signins,         icon: Zap,        color: "#a78bfa" },
            { label: "Subscribers",     value: stats.subscribers,     icon: Star,       color: "#51cf66" },
            { label: "Leads",           value: stats.totalLeads,      icon: Mail,       color: "#ffd43b" },
            { label: "Avg Score",       value: stats.avgLeadScore,    icon: TrendingUp, color: "#FF6B00" },
          ].map(k => (
            <div key={k.label} className="rounded-xl bg-card border border-border p-4">
              <div className="flex items-center gap-2 mb-2">
                <k.icon className="w-3.5 h-3.5" style={{ color: k.color }} />
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider truncate">{k.label}</p>
              </div>
              <p className="text-2xl font-display font-black" style={{ color: k.color }}>{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tab navigation */}
      <div className="flex gap-1 border-b border-border pb-0">
        {(["stats", "sessions", "leads"] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-all capitalize ${tab === t ? "bg-card border border-b-card border-border text-foreground -mb-px" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t === "stats" ? "Analytics" : t === "sessions" ? "User Sessions" : "Leads"}
          </button>
        ))}
      </div>

      {/* ── Stats tab ── */}
      {tab === "stats" && !statsLoading && stats && (
        <div className="space-y-6">
          {/* Daily activity chart */}
          <div className="bg-card border border-border rounded-xl p-5">
            <p className="text-sm font-display font-bold text-foreground mb-4">Daily Activity — Last 30 Days</p>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={stats.dailyActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
                <XAxis dataKey="date" tick={{ fill: "#888", fontSize: 10 }} tickFormatter={d => d.slice(5)} />
                <YAxis tick={{ fill: "#888", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="signups" stroke="#d4a843" fill="#d4a84322" strokeWidth={2} name="Signups" />
                <Area type="monotone" dataKey="signins" stroke="#00ffc8" fill="#00ffc822" strokeWidth={2} name="Sign-ins" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Event breakdown */}
            <div className="bg-card border border-border rounded-xl p-5">
              <p className="text-sm font-display font-bold text-foreground mb-4">Event Breakdown</p>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={stats.eventBreakdown} dataKey="count" nameKey="event" cx="50%" cy="50%" outerRadius={70} label={({ event, percent }) => `${event} ${(percent * 100).toFixed(0)}%`}>
                    {(stats.eventBreakdown ?? []).map((_: any, i: number) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* UTM source breakdown */}
            <div className="bg-card border border-border rounded-xl p-5">
              <p className="text-sm font-display font-bold text-foreground mb-4">Lead Sources (UTM)</p>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={stats.sourceBreakdown} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
                  <XAxis type="number" tick={{ fill: "#888", fontSize: 10 }} />
                  <YAxis type="category" dataKey="source" tick={{ fill: "#888", fontSize: 10 }} width={60} />
                  <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
                  <Bar dataKey="count" fill="#d4a843" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ── Sessions tab ── */}
      {tab === "sessions" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input value={sessionFilter} onChange={e => setSessionFilter(e.target.value)}
                placeholder="Filter by email or event type…"
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
            </div>
            <button onClick={() => exportCsv(filteredSessions, "sessions")}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border text-sm text-muted-foreground hover:text-foreground transition-all">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <span className="text-xs text-muted-foreground font-mono">{filteredSessions.length} sessions</span>
          </div>

          {sessionsLoading ? (
            <div className="text-center py-10 text-muted-foreground text-sm">Loading sessions…</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-card/60">
                    {["Time", "Email", "Event", "Admin", "Subscribed", "IP", "UTM Source", "Referrer"].map(h => (
                      <th key={h} className="px-4 py-3 text-left font-mono text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredSessions.map(s => (
                    <tr key={s.id} className="border-b border-border/40 hover:bg-white/2 transition-colors">
                      <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                        {new Date(s.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </td>
                      <td className="px-4 py-3 text-foreground/80 font-mono">{s.email}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-bold ${
                          s.eventType === "signup" ? "bg-primary/10 text-primary" :
                          s.eventType === "clerk_signin" ? "bg-emerald-500/10 text-emerald-400" :
                          s.eventType === "platform_signin" ? "bg-cyan-500/10 text-cyan-400" :
                          s.eventType === "signin" ? "bg-blue-500/10 text-blue-400" :
                          "bg-muted/40 text-muted-foreground"}`}>{s.eventType}</span>
                      </td>
                      <td className="px-4 py-3">{s.isAdmin ? <span className="text-primary font-bold">✓</span> : <span className="text-muted-foreground/30">—</span>}</td>
                      <td className="px-4 py-3">{s.hasSubscription ? <span className="text-green-400 font-bold">✓</span> : <span className="text-muted-foreground/30">—</span>}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{s.ipAddress ?? "—"}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{s.utmSource ?? "direct"}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground max-w-[160px] truncate">{s.referrer ?? "—"}</td>
                    </tr>
                  ))}
                  {!filteredSessions.length && (
                    <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">No sessions recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Leads tab ── */}
      {tab === "leads" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input value={leadFilter} onChange={e => setLeadFilter(e.target.value)}
                placeholder="Filter by email, name or company…"
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
            </div>
            <button onClick={() => exportCsv(filteredLeads, "leads")}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border text-sm text-muted-foreground hover:text-foreground transition-all">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <span className="text-xs text-muted-foreground font-mono">{filteredLeads.length} leads</span>
          </div>

          {leadsLoading ? (
            <div className="text-center py-10 text-muted-foreground text-sm">Loading leads…</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-card/60">
                    {["Date", "Email", "Name", "Company", "Role", "Score", "Qualified", "Source", "How Found", "Follow-up"].map(h => (
                      <th key={h} className="px-4 py-3 text-left font-mono text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map(l => (
                    <tr key={l.id} className="border-b border-border/40 hover:bg-white/2 transition-colors">
                      <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                        {new Date(l.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })}
                      </td>
                      <td className="px-4 py-3 font-mono text-foreground/80">{l.email}</td>
                      <td className="px-4 py-3 text-foreground/70">{l.name ?? "—"}</td>
                      <td className="px-4 py-3 text-foreground/70">{l.company ?? "—"}</td>
                      <td className="px-4 py-3 text-foreground/60">{l.role ?? "—"}</td>
                      <td className="px-4 py-3"><ScoreBadge score={l.leadScore ?? 0} /></td>
                      <td className="px-4 py-3">{l.isQualified ? <span className="text-primary font-bold">✓ Yes</span> : <span className="text-muted-foreground/30">No</span>}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{l.utmSource ?? "direct"}</td>
                      <td className="px-4 py-3 text-foreground/60">{l.howFound ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${l.followupStage === "new" ? "bg-primary/10 text-primary" : "bg-muted/40 text-muted-foreground"}`}>{l.followupStage}</span>
                      </td>
                    </tr>
                  ))}
                  {!filteredLeads.length && (
                    <tr><td colSpan={10} className="px-4 py-10 text-center text-muted-foreground">No leads captured yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
