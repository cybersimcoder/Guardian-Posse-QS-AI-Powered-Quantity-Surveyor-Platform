import { useMemo, useState } from "react";
import { useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, ExternalLink, Download, Filter, AlertTriangle, Info, FileText, Wrench, CalendarClock, Package, Lock, Trash2, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

interface Regulation {
  id: string;
  framework: string;
  frameworkLabel: string;
  section: string;
  title: string;
  summary: string;
  url: string;
  domains: string[];
}

interface ComplianceEvent {
  id: number;
  createdAt: string;
  eventType: string;
  userEmail: string | null;
  ipAddress: string | null;
  metadata: {
    projectId: number;
    entityKind: string;
    entityId: number | string;
    summary: string;
    regulations: string[];
    bundles: string[];
    detail: Record<string, any>;
  };
}

const EVENT_ICON: Record<string, React.ElementType> = {
  "compliance:wo.create": Wrench,
  "compliance:wo.complete": Wrench,
  "compliance:wo.loto_acknowledged": Lock,
  "compliance:pm.generate": CalendarClock,
  "compliance:part.issue": Package,
  "compliance:part.receive": Package,
  "compliance:part.adjust": Package,
  "compliance:part.delete_forced": Trash2,
  "compliance:config.change": Settings,
};

const EVENT_LABEL: Record<string, string> = {
  "compliance:wo.create": "WO created",
  "compliance:wo.complete": "WO completed",
  "compliance:wo.loto_acknowledged": "LOTO acknowledged",
  "compliance:pm.generate": "PM → WO generated",
  "compliance:part.issue": "Part issued",
  "compliance:part.receive": "Part received",
  "compliance:part.adjust": "Inventory adjusted",
  "compliance:part.delete_forced": "Records destroyed",
  "compliance:config.change": "Configuration change",
};

const EVENT_TONE: Record<string, string> = {
  "compliance:wo.create": "bg-sky-500/10 text-sky-400 border-sky-500/20",
  "compliance:wo.complete": "bg-primary/10 text-primary border-primary/20",
  "compliance:wo.loto_acknowledged": "bg-orange-500/10 text-orange-400 border-orange-500/20",
  "compliance:pm.generate": "bg-violet-500/10 text-violet-400 border-violet-500/20",
  "compliance:part.issue": "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  "compliance:part.receive": "bg-primary/10 text-primary border-primary/20",
  "compliance:part.adjust": "bg-muted text-muted-foreground border-border",
  "compliance:part.delete_forced": "bg-red-500/10 text-red-400 border-red-500/20",
  "compliance:config.change": "bg-violet-500/10 text-violet-400 border-violet-500/20",
};

export default function ComplianceTrailPage() {
  const [, params] = useRoute("/projects/:id/compliance-trail");
  const projectId = params?.id;
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [regFilter, setRegFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");

  const { data: regulations = {} } = useQuery<Record<string, Regulation>>({
    queryKey: ["regulations"],
    queryFn: () => fetch(`${API_BASE}/api/regulations`, { headers: apiHeaders() }).then(r => r.json()),
  });

  const { data: events = [], isLoading } = useQuery<ComplianceEvent[]>({
    queryKey: ["compliance-events", projectId, typeFilter, regFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (typeFilter) qs.set("type", typeFilter);
      if (regFilter) qs.set("reg", regFilter);
      qs.set("limit", "1000");
      return fetch(`${API_BASE}/api/projects/${projectId}/compliance-events?${qs}`, { headers: apiHeaders() }).then(r => r.json());
    },
    enabled: !!projectId,
  });

  const filteredEvents = useMemo(() => {
    if (!search.trim()) return events;
    const q = search.toLowerCase();
    return events.filter(e =>
      e.metadata?.summary?.toLowerCase().includes(q)
      || e.eventType.toLowerCase().includes(q)
      || e.userEmail?.toLowerCase().includes(q)
      || e.metadata?.regulations?.some(r => r.toLowerCase().includes(q))
    );
  }, [events, search]);

  // Citation usage frequency — surfaces which regulations this project is
  // most heavily exercising. Useful as a top-level audit dashboard.
  const citationCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of events) {
      for (const r of e.metadata?.regulations ?? []) {
        m[r] = (m[r] ?? 0) + 1;
      }
    }
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [events]);

  const downloadCsv = () => {
    window.open(`${API_BASE}/api/projects/${projectId}/compliance-events.csv`, "_blank");
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-primary" /> Compliance Audit Trail
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Citation-bearing record of every quality- and safety-significant action on this project.
          </p>
        </div>
        <Button onClick={downloadCsv} className="bg-primary text-primary-foreground gap-2">
          <Download className="w-4 h-4" /> Export CSV (auditor-ready)
        </Button>
      </div>

      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="text-sm text-foreground/90 leading-relaxed">
          Each event below cites the specific regulation section (10 CFR / 29 CFR / 49 CFR / ASME NQA-1 / NFPA 70E / INPO AP-913 / ISO 9001 / DOE O 413.3B) that governs it, drawn from a centralized registry. The CSV export emits one row per (event × cited section) so an auditor can filter, sort, and reconcile against their own checklist without reformatting. Unknown citation IDs are refused at write-time — every regulation that appears here is verifiable against the registry.
        </div>
      </div>

      {/* Citation frequency strip */}
      {citationCounts.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2">
            <Filter className="w-3 h-3" /> Most-cited regulations on this project
          </div>
          <div className="flex flex-wrap gap-2">
            {citationCounts.slice(0, 12).map(([id, count]) => {
              const r = regulations[id];
              const active = regFilter === id;
              return (
                <button
                  key={id}
                  onClick={() => setRegFilter(active ? "" : id)}
                  className={`text-xs px-3 py-1.5 rounded-md border transition-colors ${active ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border text-foreground hover:border-primary"}`}
                  title={r?.title}
                >
                  <span className="font-mono">{r?.frameworkLabel ?? id}</span>
                  <span className="opacity-60"> {r?.section ?? ""}</span>
                  <span className="ml-2 opacity-80">×{count}</span>
                </button>
              );
            })}
            {regFilter && <Button size="sm" variant="ghost" onClick={() => setRegFilter("")}>Clear filter</Button>}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
          className="bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground">
          <option value="">All event types</option>
          {Object.entries(EVENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <Input placeholder="Search summary, user, citation…" value={search} onChange={e => setSearch(e.target.value)} className="max-w-sm" />
        <span className="text-xs text-muted-foreground">{filteredEvents.length} of {events.length} events</span>
      </div>

      {/* Event list */}
      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading audit trail…</div>
      ) : filteredEvents.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-muted-foreground">
          {events.length === 0
            ? "No compliance events recorded yet on this project. Create or complete a work order, generate a PM, or move stock on a safety-related part to populate the trail."
            : "No events match the current filters."}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredEvents.map(e => {
            const Icon = EVENT_ICON[e.eventType] ?? FileText;
            const tone = EVENT_TONE[e.eventType] ?? "bg-muted text-muted-foreground border-border";
            const ts = new Date(e.createdAt);
            return (
              <div key={e.id} className="bg-card border border-border rounded-xl p-4">
                <div className="flex items-start gap-3">
                  <div className={`p-2 rounded-md border ${tone}`}><Icon className="w-4 h-4" /></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className={`${tone} border text-xs`}>{EVENT_LABEL[e.eventType] ?? e.eventType}</Badge>
                      <span className="text-foreground">{e.metadata?.summary}</span>
                      {e.eventType === "compliance:part.delete_forced" && (
                        <Badge className="bg-red-500/10 text-red-400 border-red-500/20 text-xs gap-1">
                          <AlertTriangle className="w-3 h-3" /> destructive
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">
                      {ts.toISOString().replace("T", " ").slice(0, 19)} UTC
                      {e.userEmail && <> · by <span className="text-foreground">{e.userEmail}</span></>}
                      {e.ipAddress && <> · {e.ipAddress}</>}
                      {" · "}{e.metadata?.entityKind} #{e.metadata?.entityId}
                    </div>

                    {/* Regulation citations */}
                    <div className="mt-2 grid gap-1.5">
                      {(e.metadata?.regulations ?? []).map(id => {
                        const r = regulations[id];
                        if (!r) {
                          return (
                            <div key={id} className="text-xs flex items-center gap-2 text-red-400">
                              <AlertTriangle className="w-3 h-3" /> Unknown citation: {id}
                            </div>
                          );
                        }
                        return (
                          <a key={id} href={r.url} target="_blank" rel="noreferrer"
                            className="text-xs flex items-start gap-2 group hover:bg-background/60 rounded px-2 py-1 -mx-2">
                            <FileText className="w-3 h-3 mt-0.5 shrink-0 text-primary" />
                            <span>
                              <span className="font-mono text-foreground font-semibold">{r.frameworkLabel} {r.section}</span>
                              <span className="text-muted-foreground"> — {r.title}</span>
                              <ExternalLink className="w-3 h-3 inline-block ml-1 opacity-0 group-hover:opacity-60" />
                              <div className="text-muted-foreground/80 mt-0.5">{r.summary}</div>
                            </span>
                          </a>
                        );
                      })}
                    </div>

                    {/* Optional structured detail */}
                    {e.metadata?.detail && Object.keys(e.metadata.detail).length > 0 && (
                      <details className="mt-2 text-xs">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Structured detail</summary>
                        <pre className="mt-1 p-2 bg-background/60 rounded border border-border text-foreground/80 overflow-x-auto">{JSON.stringify(e.metadata.detail, null, 2)}</pre>
                      </details>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
