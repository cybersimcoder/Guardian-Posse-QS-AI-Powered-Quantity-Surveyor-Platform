import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useGpToken } from "@/hooks/useGpToken";
import { useGpAuthState } from "@/lib/gp-auth";
import {
  Mail, Building2, MessageSquare, Globe, Calendar, Download,
  TrendingUp, DollarSign, Target, Trophy, CheckCircle2, UserPlus,
  Loader2, AlertCircle, Zap, Cpu, Phone, BookOpen,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getListCrmContactsQueryKey } from "@workspace/api-client-react";
import ContactJourney, { JourneyLinks, authScope } from "@/components/ContactJourney";
import ConventionLeadMove from "@/components/ConventionLeadMove";

function getApiBase() {
  return (import.meta.env.VITE_API_BASE as string) ?? "";
}
const API_BASE = getApiBase();

type Lead = {
  id: number;
  email: string;
  name: string | null;
  company: string | null;
  message: string | null;
  source: string;
  followupStage: string;
  isQualified: boolean;
  role: string | null;
  createdAt: string;
  contractValue: number | null;
  crmContactId?: number | null;
};

type Stage = "new" | "qualified" | "proposal" | "won" | "lost";
type ContractState = Record<number, number>;

const STAGE_META: Record<Stage, { label: string; cls: string }> = {
  new:      { label: "New Lead",      cls: "bg-slate-700 text-slate-300 border-slate-600" },
  qualified:{ label: "Qualified",     cls: "bg-blue-500/20 text-blue-300 border-blue-500/30" },
  proposal: { label: "Proposal Sent", cls: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30" },
  won:      { label: "Won",           cls: "bg-green-500/20 text-green-300 border-green-500/30" },
  lost:     { label: "Lost",          cls: "bg-red-500/20 text-red-300 border-red-500/30" },
};

const SOURCE_LABELS: Record<string, string> = {
  home:               "Home Page",
  blog:               "Blog",
  "dcgl-calculator":  "DCGL Calc",
  "wrs-calculator":   "WRS Calc",
  marssim:            "MARSSIM",
  website:            "Website",
  "kojie-tools-gate": "Kojie Tools",
  "contact-form":     "Contact Form",
  "gp-contact":       "GP Contact",
  "verified-legal":   "Verified Legal AI",
  "gp-grid":          "GP Grid",
  convention:         "Convention",
};

const SOURCE_COLORS: Record<string, string> = {
  home:               "bg-primary/10 text-primary border-primary/20",
  blog:               "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  "dcgl-calculator":  "bg-secondary/10 text-secondary border-secondary/20",
  "wrs-calculator":   "bg-purple-500/10 text-purple-400 border-purple-500/20",
  marssim:            "bg-orange-500/10 text-orange-400 border-orange-500/20",
  website:            "bg-muted/40 text-muted-foreground border-border",
  "kojie-tools-gate": "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  "contact-form":     "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "gp-contact":       "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "verified-legal":   "bg-violet-500/10 text-violet-400 border-violet-500/20",
  "gp-grid":          "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  convention:         "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

const CONTRACT_LS_KEY = "gqs-bd-pipeline";
// Only authenticated per-Clerk-identity caches are read or written. Platform /
// signed-out sessions rely on DB values plus in-memory state; legacy shared
// entries ("platform", unscoped) are left untouched and never consumed.
export function isPersistableScope(scope: string): boolean {
  return /^clerk:.+/.test(scope);
}
export function loadContracts(scope: string): ContractState {
  if (!isPersistableScope(scope)) return {};
  try { return JSON.parse(localStorage.getItem(`${CONTRACT_LS_KEY}:${scope}`) ?? "{}"); }
  catch { return {}; }
}
export function saveContracts(scope: string, c: ContractState) {
  if (!isPersistableScope(scope)) return;
  try { localStorage.setItem(`${CONTRACT_LS_KEY}:${scope}`, JSON.stringify(c)); } catch {}
}

function fmtVal(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toLocaleString()}`;
}

function exportCsv(leads: Lead[], contracts: ContractState) {
  const header = ["ID", "Email", "Name", "Company", "Role", "Source", "Stage", "Contract Value ($)", "Qualified", "Message", "Submitted"];
  const rows = leads.map(l => [
    l.id, l.email, l.name ?? "", l.company ?? "", l.role ?? "", l.source,
    l.followupStage, contracts[l.id] ?? 0, l.isQualified ? "Yes" : "No",
    (l.message ?? "").replace(/\n/g, " "),
    new Date(l.createdAt).toISOString(),
  ]);
  const csv = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url;
  a.download = `leads-pipeline-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  URL.revokeObjectURL(url);
}

// ── Promote toast ─────────────────────────────────────────────────────────────
function PromoteResult({ result, onDismiss }: { result: { name: string | null; alreadyExisted: boolean }; onDismiss: () => void }) {
  useEffect(() => { const t = setTimeout(onDismiss, 4000); return () => clearTimeout(t); }, [onDismiss]);
  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-card border border-primary/30 rounded-xl px-4 py-3 shadow-xl animate-in fade-in slide-in-from-bottom-3">
      {result.alreadyExisted
        ? <AlertCircle className="w-4 h-4 text-yellow-400 shrink-0" />
        : <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
      <div>
        <p className="text-xs font-bold text-foreground">
          {result.alreadyExisted ? "Already in CRM" : "Promoted to CRM"}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {result.alreadyExisted
            ? `${result.name ?? "Contact"} is already a CRM contact.`
            : `${result.name ?? "Contact"} added as a CRM prospect.`}
        </p>
      </div>
    </div>
  );
}

export default function LeadPipeline() {
  const token = useGpToken();
  const auth = useGpAuthState();
  const cacheScope = auth.subject ? `clerk:${auth.subject}` : auth.status === "ready" ? "platform" : "signed-out";
  return <LeadPipelineImpl key={cacheScope} token={token} authSubject={auth.subject} cacheScope={cacheScope} />;
}

function LeadPipelineImpl({ token, authSubject, cacheScope }: { token: string | null; authSubject: string | null; cacheScope: string }) {
  const qc = useQueryClient();
  const sessionScope = authScope(useGpAuthState());
  const leadsQueryKey = ["/api/leads", "protected", authSubject, sessionScope] as const;

  // Contract values: optimistic localStorage cache, synced from DB on load, persisted to DB on change.
  const [contracts, setContracts] = useState<ContractState>(() => loadContracts(cacheScope));
  useEffect(() => { saveContracts(cacheScope, contracts); }, [cacheScope, contracts]);

  // Debounce timer ref per-lead
  const cvTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const [promoteResult, setPromoteResult] = useState<{ name: string | null; alreadyExisted: boolean } | null>(null);
  const [promotingId, setPromotingId] = useState<number | null>(null);
  const [promoteErrors, setPromoteErrors] = useState<Record<number, string>>({});

  // ── Fetch leads using Clerk session token ────────────────────────────────
  const { data: leads = [], isLoading, isError, error } = useQuery<Lead[]>({
    queryKey: leadsQueryKey,
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/leads`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Failed to fetch leads (${res.status})`);
      return res.json();
    },
  });

  // ── Seed contracts from DB values whenever leads are (re-)fetched ─────────
  // DB is the source of truth: always overwrite local cache with the server
  // value so updates made on another device are reflected on load.
  useEffect(() => {
    if (leads.length === 0) return;
    setContracts(prev => {
      const next = { ...prev };
      let changed = false;
      for (const lead of leads) {
        // DB value (including null/0) always wins over stale localStorage.
        const dbVal = lead.contractValue ?? 0;
        if (next[lead.id] !== dbVal) {
          next[lead.id] = dbVal;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [leads]);

  // ── Contract value PATCH (debounced server-side persist) ─────────────────
  const cvMutationFn = useCallback(async ({ id, contractValue }: { id: number; contractValue: number }) => {
    const res = await fetch(`${API_BASE}/api/leads/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ contractValue }),
    });
    if (!res.ok) throw new Error("Contract value update failed");
    return res.json() as Promise<Lead>;
  }, [token]);

  const cvMutation = useMutation({
    mutationFn: cvMutationFn,
    onSuccess: (updated) => {
      qc.setQueryData<Lead[]>(leadsQueryKey, (old = []) =>
        old.map(l => l.id === updated.id ? updated : l)
      );
    },
  });

  function handleContractChange(leadId: number, value: number) {
    // Optimistic local update immediately
    setContracts(p => ({ ...p, [leadId]: value }));
    // Debounce the server PATCH by 800 ms
    if (cvTimers.current[leadId]) clearTimeout(cvTimers.current[leadId]);
    cvTimers.current[leadId] = setTimeout(() => {
      cvMutation.mutate({ id: leadId, contractValue: value });
    }, 800);
  }

  // ── Stage mutation (server-side persist) ────────────────────────────────
  const stageMutation = useMutation({
    mutationFn: async ({ id, followupStage }: { id: number; followupStage: string }) => {
      const res = await fetch(`${API_BASE}/api/leads/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ followupStage }),
      });
      if (!res.ok) throw new Error("Stage update failed");
      return res.json() as Promise<Lead>;
    },
    onSuccess: (updated) => {
      qc.setQueryData<Lead[]>(leadsQueryKey, (old = []) =>
        old.map(l => l.id === updated.id ? updated : l)
      );
    },
  });

  // ── Promote mutation ────────────────────────────────────────────────────
  async function promote(lead: Lead) {
    setPromotingId(lead.id);
    setPromoteErrors(e => { const n = { ...e }; delete n[lead.id]; return n; });
    try {
      const res = await fetch(`${API_BASE}/api/leads/${lead.id}/promote`, {
        method: "POST",
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const json = await res.json().catch(() => ({})) as { contact?: { id?: number }; alreadyExisted?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(res.status === 409
          ? (json.error ?? "More than one CRM contact uses this email. Resolve the duplicate in Contacts before linking.")
          : (json.error ?? `Promotion failed (HTTP ${res.status}).`));
      }
      const contactId = json.contact?.id;
      if (typeof contactId !== "number") throw new Error("Promotion response did not include a contact.");
      if (lead.crmContactId && lead.crmContactId !== contactId) {
        throw new Error(`This lead is already linked to contact #${lead.crmContactId}; the server returned #${contactId}. Not overriding the existing link.`);
      }
      setPromoteResult({ name: lead.name, alreadyExisted: Boolean(json.alreadyExisted) });
      qc.setQueryData<Lead[]>(leadsQueryKey, (old = []) =>
        old.map(l => l.id === lead.id ? { ...l, isQualified: true, followupStage: "qualified", crmContactId: contactId } : l)
      );
      void qc.invalidateQueries({ queryKey: getListCrmContactsQueryKey() });
      void qc.invalidateQueries({ queryKey: [`/api/crm/contacts/${contactId}`] });
    } catch (err) {
      setPromoteErrors(e => ({ ...e, [lead.id]: err instanceof Error ? err.message : "Promotion failed." }));
    } finally {
      setPromotingId(null);
    }
  }

  const analytics = useMemo(() => {
    const getStage = (l: Lead): Stage => {
      const s = l.followupStage as Stage;
      return (s in STAGE_META) ? s : "new";
    };
    const entries = leads.map(l => ({ lead: l, stage: getStage(l), cv: contracts[l.id] ?? 0 }));
    const won    = entries.filter(e => e.stage === "won");
    const lost   = entries.filter(e => e.stage === "lost");
    const active = entries.filter(e => e.stage !== "lost");
    const wonRevenue    = won.reduce((s, e) => s + e.cv, 0);
    const pipelineValue = active.reduce((s, e) => s + e.cv, 0);
    const winCount  = won.length;
    const lostCount = lost.length;
    const decided   = winCount + lostCount;
    const winRatePct      = decided > 0 ? (winCount / decided) * 100 : null;
    const winValueRatePct = (wonRevenue + lost.reduce((s, e) => s + e.cv, 0)) > 0
      ? (wonRevenue / (wonRevenue + lost.reduce((s, e) => s + e.cv, 0))) * 100 : null;
    const avgDealSize = winCount > 0 ? wonRevenue / winCount : null;

    const bySource: Record<string, { total: number; won: number; wonRevenue: number; winRate: number | null }> = {};
    for (const e of entries) {
      const src = e.lead.source;
      if (!bySource[src]) bySource[src] = { total: 0, won: 0, wonRevenue: 0, winRate: null };
      bySource[src].total++;
      if (e.stage === "won") { bySource[src].won++; bySource[src].wonRevenue += e.cv; }
    }
    for (const src of Object.keys(bySource)) {
      const s = bySource[src];
      const d = s.won + entries.filter(e => e.lead.source === src && e.stage === "lost").length;
      s.winRate = d > 0 ? (s.won / d) * 100 : null;
    }
    return { wonRevenue, pipelineValue, winCount, lostCount, winRatePct, winValueRatePct, avgDealSize, bySource, totalActive: active.length };
  }, [leads, contracts]);

  useEffect(() => {
    if (leads.length === 0 || !isPersistableScope(cacheScope)) return;
    try {
      localStorage.setItem(`gqs-bd-analytics:${cacheScope}`, JSON.stringify({
        pipelineValue: analytics.pipelineValue, wonRevenue: analytics.wonRevenue,
        winRatePct: analytics.winRatePct, winValueRatePct: analytics.winValueRatePct,
        avgDealSize: analytics.avgDealSize, winCount: analytics.winCount,
        lostCount: analytics.lostCount, totalLeads: leads.length,
        updatedAt: new Date().toISOString(),
      }));
    } catch {}
  }, [analytics, leads.length, cacheScope]);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-wide">
            Business Development <span className="text-primary">Pipeline</span>
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Real-time leads from all platform surfaces · Stage changes persist to the database
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Source legend */}
          <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground/60 border border-border/30 rounded-lg px-3 py-1.5">
            <Zap className="w-3 h-3" />
            <span>KojieGate</span>
            <span className="mx-1 opacity-30">·</span>
            <Cpu className="w-3 h-3" />
            <span>Contact Form</span>
            <span className="mx-1 opacity-30">·</span>
            <Phone className="w-3 h-3" />
            <span>Direct</span>
          </div>
          {leads.length > 0 && (
            <button
              onClick={() => exportCsv(leads, contracts)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          )}
        </div>
      </div>

      <ConventionLeadMove apiBase={API_BASE} token={token} leadsQueryKey={leadsQueryKey} />

      <ContactJourney here="/leads" title="Linked contact journey" />

      {/* ── KPIs ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className={analytics.winRatePct != null
          ? analytics.winRatePct >= 50 ? "bg-green-500/5 border-green-500/20" : "bg-yellow-500/5 border-yellow-500/20"
          : ""}>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1"><Trophy className="w-4 h-4 text-primary" /><p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Win Rate</p></div>
            <p className={`text-3xl font-bold ${analytics.winRatePct == null ? "text-muted-foreground" : analytics.winRatePct >= 50 ? "text-green-400" : "text-yellow-400"}`}>
              {analytics.winRatePct != null ? analytics.winRatePct.toFixed(0) + "%" : "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">{analytics.winCount}W / {analytics.lostCount}L of {analytics.winCount + analytics.lostCount} decided</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1"><DollarSign className="w-4 h-4 text-cyan-400" /><p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Win Rate ($)</p></div>
            <p className="text-3xl font-bold text-cyan-400">
              {analytics.winValueRatePct != null ? analytics.winValueRatePct.toFixed(0) + "%" : "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">Won value ÷ decided value</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1"><TrendingUp className="w-4 h-4 text-green-400" /><p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Won Revenue</p></div>
            <p className="text-3xl font-bold text-green-400">
              {analytics.wonRevenue > 0 ? fmtVal(analytics.wonRevenue) : "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">Avg deal: {analytics.avgDealSize ? fmtVal(analytics.avgDealSize) : "—"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1"><Target className="w-4 h-4 text-yellow-400" /><p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Active Pipeline</p></div>
            <p className="text-3xl font-bold text-yellow-400">
              {analytics.pipelineValue > 0 ? fmtVal(analytics.pipelineValue) : `${analytics.totalActive}`}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">{analytics.totalActive} active · {leads.length} total</p>
          </CardContent>
        </Card>
      </div>

      {/* ── Source ROI ───────────────────────────────────────────── */}
      {Object.keys(analytics.bySource).length > 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" /> Source ROI &amp; Win Rate Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-[10px] font-mono text-muted-foreground uppercase">
                    <th className="text-left py-2 pr-4">Source</th>
                    <th className="text-right pr-4">Total</th>
                    <th className="text-right pr-4">Won</th>
                    <th className="text-right pr-4">Win Rate</th>
                    <th className="text-right">Won Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {Object.entries(analytics.bySource).sort((a, b) => b[1].wonRevenue - a[1].wonRevenue).map(([src, data]) => (
                    <tr key={src} className="hover:bg-white/2">
                      <td className="py-2 pr-4">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-mono border ${SOURCE_COLORS[src] ?? SOURCE_COLORS.website}`}>
                          <Globe className="w-2.5 h-2.5" />{SOURCE_LABELS[src] ?? src}
                        </span>
                      </td>
                      <td className="text-right pr-4 font-mono text-xs">{data.total}</td>
                      <td className="text-right pr-4 font-mono text-xs text-green-400">{data.won}</td>
                      <td className={`text-right pr-4 font-mono text-xs font-bold ${data.winRate == null ? "text-muted-foreground" : data.winRate >= 50 ? "text-green-400" : "text-yellow-400"}`}>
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

      {/* ── Contacts table ───────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" /> All Contacts
            <span className="text-xs font-mono text-muted-foreground font-normal">— stage changes sync to the database · promote sends to CRM Contacts</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && (
            <div className="py-12 text-center text-muted-foreground text-sm flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading leads…
            </div>
          )}
          {isError && (
            <div className="py-12 text-center space-y-2">
              <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
              <p className="text-red-400 text-sm">Failed to load leads.</p>
              <p className="text-xs text-muted-foreground">{(error as Error)?.message}</p>
            </div>
          )}
          {!isLoading && !isError && leads.length === 0 && (
            <div className="py-16 text-center space-y-3">
              <Mail className="w-10 h-10 text-muted-foreground/30 mx-auto" />
              <p className="text-muted-foreground text-sm">No leads yet.</p>
              <p className="text-xs text-muted-foreground/60 max-w-xs mx-auto">
                Leads populate here from the Kojie Tools gate, contact forms on any GP platform surface, and the Stripe paywall.
              </p>
            </div>
          )}
          {leads.length > 0 && (
            <div className="overflow-x-auto -mx-6">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {["Contact", "Organization", "Source", "Pipeline Stage", "Contract Value ($)", "Notes", "Promote", "Date"].map(h => (
                      <th key={h} className="px-6 py-3 text-left text-xs font-mono text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {leads.map(lead => {
                    const stageKey = (lead.followupStage in STAGE_META ? lead.followupStage : "new") as Stage;
                    const stageMeta = STAGE_META[stageKey];
                    const cv = contracts[lead.id] ?? 0;
                    const isPromoting = promotingId === lead.id;
                    return (
                      <tr key={lead.id} className={`hover:bg-white/2 transition-colors ${lead.isQualified ? "opacity-70" : ""}`}>
                        {/* Contact */}
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-1.5">
                            <div className="font-medium text-foreground text-sm">{lead.name ?? <span className="text-muted-foreground italic">—</span>}</div>
                            {lead.isQualified && <Badge variant="outline" className="text-[9px] py-0 px-1 border-emerald-500/30 text-emerald-400">CRM</Badge>}
                          </div>
                          <a href={`mailto:${lead.email}`} className="text-primary hover:underline text-xs flex items-center gap-1 mt-0.5">
                            <Mail className="w-3 h-3" />{lead.email}
                          </a>
                          {lead.role && <p className="text-[11px] text-muted-foreground/60 mt-0.5">{lead.role}</p>}
                        </td>

                        {/* Org */}
                        <td className="px-6 py-3">
                          {lead.company
                            ? <div className="flex items-center gap-1.5 text-muted-foreground text-xs"><Building2 className="w-3 h-3 shrink-0" />{lead.company}</div>
                            : <span className="text-muted-foreground/40 text-xs italic">—</span>}
                        </td>

                        {/* Source */}
                        <td className="px-6 py-3">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-mono border ${SOURCE_COLORS[lead.source] ?? SOURCE_COLORS.website}`}>
                            <Globe className="w-2.5 h-2.5" />{SOURCE_LABELS[lead.source] ?? lead.source}
                          </span>
                        </td>

                        {/* Stage — server-persisted */}
                        <td className="px-6 py-3">
                          <select
                            value={stageKey}
                            onChange={e => stageMutation.mutate({ id: lead.id, followupStage: e.target.value })}
                            disabled={stageMutation.isPending}
                            className={`text-xs font-mono px-2 py-1 rounded-md border cursor-pointer bg-transparent focus:outline-none ${stageMeta.cls}`}
                          >
                            {(Object.keys(STAGE_META) as Stage[]).map(s => (
                              <option key={s} value={s} className="bg-background text-foreground">{STAGE_META[s].label}</option>
                            ))}
                          </select>
                        </td>

                        {/* Contract value — persisted to DB, localStorage is optimistic cache */}
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-1">
                            <span className="text-muted-foreground text-xs">$</span>
                            <input
                              type="number" min="0" step="1000"
                              value={cv || ""}
                              onChange={e => handleContractChange(lead.id, Number(e.target.value))}
                              placeholder="0"
                              className="w-24 text-xs h-7 rounded border border-border bg-muted/20 px-2 text-foreground font-mono focus:outline-none focus:border-primary/40"
                            />
                          </div>
                        </td>

                        {/* Notes / message */}
                        <td className="px-6 py-3 max-w-[180px]">
                          {lead.message
                            ? <div className="flex items-start gap-1.5 text-muted-foreground"><MessageSquare className="w-3 h-3 mt-0.5 shrink-0" /><span className="text-xs line-clamp-2">{lead.message}</span></div>
                            : <span className="text-muted-foreground/40 text-xs italic">—</span>}
                        </td>

                        {/* Promote to CRM */}
                        <td className="px-6 py-3">
                          {lead.crmContactId ? (
                            <div className="space-y-1" data-testid={`lead-linked-${lead.id}`}>
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-mono">
                                <CheckCircle2 className="w-3 h-3" /> Linked #{lead.crmContactId}
                              </span>
                              <JourneyLinks compact contactId={lead.crmContactId} exclude="/leads" />
                            </div>
                          ) : lead.isQualified ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-mono">
                              <CheckCircle2 className="w-3 h-3" /> In CRM
                            </span>
                          ) : (
                            <button
                              onClick={() => promote(lead)}
                              disabled={isPromoting}
                              title="Add as CRM Contact"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-primary/30 bg-primary/5 text-primary text-xs font-mono hover:bg-primary/10 transition-all disabled:opacity-50"
                            >
                              {isPromoting ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}
                              Promote
                            </button>
                          )}
                          {lead.isQualified && !lead.crmContactId && (
                            <button onClick={() => promote(lead)} disabled={isPromoting} data-testid={`button-link-lead-${lead.id}`}
                              className="mt-1 block text-[10px] font-mono text-primary underline disabled:opacity-50">
                              {isPromoting ? "Linking…" : "Link CRM contact"}
                            </button>
                          )}
                          {promoteErrors[lead.id] && (
                            <p role="alert" data-testid={`status-promote-error-${lead.id}`} className="mt-1 max-w-[220px] text-[10px] text-red-400">{promoteErrors[lead.id]}</p>
                          )}
                        </td>

                        {/* Date */}
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <Calendar className="w-3 h-3" />
                            <span className="text-xs tabular-nums whitespace-nowrap">{new Date(lead.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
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

      {/* ── Data coverage note ──────────────────────────────────── */}
      <div className="rounded-xl border border-border/20 bg-card/20 p-4 flex items-start gap-3">
        <BookOpen className="w-4 h-4 text-muted-foreground/60 shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground/70 leading-relaxed space-y-1">
          <p><strong className="text-foreground">Live sources:</strong> Kojie Tools gate (email + username capture on first visit), contact forms on Guardian Posse platform surfaces, Stripe paywall email.</p>
          <p><strong className="text-foreground">Stage persistence:</strong> Pipeline stage is now server-side — changes survive browser clears and sync across devices.</p>
          <p><strong className="text-foreground">Contract value</strong> is now server-side — changes survive browser clears and sync across devices.</p>
          <p><strong className="text-foreground">Promote</strong> creates a linked CRM Contact and marks the lead as qualified, removing it from the unprocessed bucket.</p>
        </div>
      </div>

      {/* ── Promote toast ────────────────────────────────────────── */}
      {promoteResult && (
        <PromoteResult result={promoteResult} onDismiss={() => setPromoteResult(null)} />
      )}
    </div>
  );
}
