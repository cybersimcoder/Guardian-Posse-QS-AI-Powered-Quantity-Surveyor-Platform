import { useState, useCallback, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import {
  Mail, Calendar, Table, Workflow, Play, RefreshCw, CheckCircle2,
  AlertTriangle, Loader2, ChevronDown, ChevronUp, ExternalLink, Settings,
  ArrowRight, Zap, Clock,
} from "lucide-react";

const API_BASE = getApiBase();

const ICONS: Record<string, React.ElementType> = {
  mail: Mail, calendar: Calendar, table: Table, workflow: Workflow,
};

type AutomationStatus = {
  id: string; name: string; description: string; configured: boolean;
  missingSecrets: string[]; icon: string; chain: string[]; triggers: string[];
};

type RunResult = {
  ok: boolean; processed?: number; urgent?: number; routine?: number;
  ignore?: number; messages?: any[]; date?: string; brief?: string;
  rows?: any[]; error?: string; note?: string;
};

export default function Automations() {
  const { headers } = useAuth();
  const { toast } = useToast();
  const [automations, setAutomations] = useState<AutomationStatus[]>([]);
  const [canSendEmail, setCanSendEmail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, RunResult>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [inputData, setInputData] = useState<Record<string, any>>({});

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/automations/status`, { headers });
      const data = await res.json();
      setAutomations(data.automations ?? []);
      setCanSendEmail(data.canSendEmail ?? false);
    } catch { /* noop */ }
    setLoading(false);
  }, [headers]);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const runAutomation = useCallback(async (id: string, extraBody?: any) => {
    setRunningId(id);
    const endpointMap: Record<string, string> = {
      "gmail-triage":   "/api/automations/gmail-triage",
      "calendar-brief": "/api/automations/calendar-brief",
      "sheets-pipeline": "/api/automations/sheets-pipeline",
      "gmail-to-sheet": "/api/automations/chain/gmail-to-sheet",
    };
    const endpoint = endpointMap[id];
    if (!endpoint) { setRunningId(null); return; }

    try {
      const body = { ...(inputData[id] ?? {}), ...(extraBody ?? {}) };
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json() as RunResult;
      setResults(r => ({ ...r, [id]: data }));
      setExpanded(e => ({ ...e, [id]: true }));
      if (data.ok) {
        toast({ title: `${id} complete`, description: data.processed ? `${data.processed} items processed` : "Done" });
      } else {
        toast({ title: "Automation failed", description: data.error ?? "Unknown error", variant: "destructive" });
      }
    } catch (err: any) {
      setResults(r => ({ ...r, [id]: { ok: false, error: err?.message } }));
      toast({ title: "Run failed", description: err?.message, variant: "destructive" });
    }
    setRunningId(null);
  }, [headers, inputData, toast]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Google Workspace Automations</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Relay-powered AI chains that connect Gmail, Calendar, and Sheets — no Zapier needed.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canSendEmail && (
              <Badge variant="outline" className="text-emerald-400 border-emerald-500/30 bg-emerald-500/5">
                <CheckCircle2 className="w-3 h-3 mr-1" /> Email ready
              </Badge>
            )}
            <Button variant="outline" size="sm" onClick={loadStatus}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-1.5 pt-1">
          <div className="flex items-center gap-1 text-xs text-muted-foreground/60">
            <Zap className="w-3 h-3" /> Powered by relay
          </div>
          <span className="text-muted-foreground/30">·</span>
          <a href="/settings" className="text-xs text-primary/70 hover:text-primary flex items-center gap-1">
            <Settings className="w-3 h-3" /> Set credentials in Settings
          </a>
        </div>
      </div>

      <div className="grid gap-4">
        {automations.map(auto => {
          const Icon = ICONS[auto.icon] ?? Workflow;
          const result = results[auto.id];
          const isRunning = runningId === auto.id;
          const isExpanded = expanded[auto.id];

          return (
            <Card key={auto.id} className={`border ${auto.configured ? "border-border" : "border-border/40 opacity-80"}`}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg border ${auto.configured ? "bg-primary/10 border-primary/20" : "bg-muted/30 border-border/30"}`}>
                      <Icon className={`w-4 h-4 ${auto.configured ? "text-primary" : "text-muted-foreground"}`} />
                    </div>
                    <div>
                      <CardTitle className="text-base">{auto.name}</CardTitle>
                      <CardDescription className="text-xs mt-0.5 max-w-lg">{auto.description}</CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {auto.configured ? (
                      <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 border">
                        <CheckCircle2 className="w-3 h-3 mr-1" /> Ready
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-amber-400 border-amber-500/30 bg-amber-500/5">
                        <AlertTriangle className="w-3 h-3 mr-1" /> Setup needed
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Chain visualization */}
                <div className="flex items-center gap-1 mt-3 pl-11">
                  {auto.chain.map((step, i) => (
                    <div key={i} className="flex items-center gap-1">
                      <span className="text-xs font-mono bg-muted/50 border border-border/30 rounded px-1.5 py-0.5 text-muted-foreground">
                        {step}
                      </span>
                      {i < auto.chain.length - 1 && <ArrowRight className="w-3 h-3 text-muted-foreground/40" />}
                    </div>
                  ))}
                  <div className="flex items-center gap-1 ml-2">
                    {auto.triggers.map(t => (
                      <Badge key={t} variant="outline" className="text-xs h-4 px-1 text-muted-foreground/60 border-border/30">
                        {t === "scheduled" ? <Clock className="w-2.5 h-2.5 mr-0.5" /> : null}{t}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 pt-0 pl-11">
                {/* Missing secrets warning */}
                {!auto.configured && (
                  <div className="flex items-start gap-2 text-xs p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 text-amber-400">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Missing: {auto.missingSecrets.join(", ")} —{" "}
                      <a href="/settings" className="underline underline-offset-2 hover:text-amber-300">add in Settings → Credentials</a>
                    </span>
                  </div>
                )}

                {/* Inline config for sheets pipeline */}
                {auto.id === "sheets-pipeline" && auto.configured && (
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Paste row data (JSON array) or Sheet ID</Label>
                    <Textarea
                      placeholder='[{"name":"Acme","status":"lead"},{"name":"Globex","status":"prospect"}]'
                      className="text-xs font-mono h-20 resize-none"
                      onChange={e => {
                        try {
                          const parsed = JSON.parse(e.target.value);
                          setInputData(d => ({ ...d, [auto.id]: { data: parsed } }));
                        } catch {
                          setInputData(d => ({ ...d, [auto.id]: { sheetId: e.target.value } }));
                        }
                      }}
                    />
                  </div>
                )}

                {/* Calendar brief date */}
                {auto.id === "calendar-brief" && (
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-muted-foreground whitespace-nowrap">Brief for</Label>
                    <Input
                      type="date"
                      defaultValue={new Date().toISOString().slice(0, 10)}
                      className="h-7 text-xs w-40"
                      onChange={e => setInputData(d => ({ ...d, [auto.id]: { date: e.target.value } }))}
                    />
                    <Label className="text-xs text-muted-foreground whitespace-nowrap">Context (optional)</Label>
                    <Input
                      placeholder="e.g. Board meeting at 2pm, sprint demo at 4pm"
                      className="h-7 text-xs flex-1"
                      onChange={e => setInputData(d => ({ ...d, [auto.id]: { ...d[auto.id], context: e.target.value } }))}
                    />
                  </div>
                )}

                {/* Gmail message count */}
                {(auto.id === "gmail-triage" || auto.id === "gmail-to-sheet") && auto.configured && (
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-muted-foreground">Max messages</Label>
                    <Input
                      type="number" defaultValue={10} min={1} max={50}
                      className="h-7 text-xs w-24"
                      onChange={e => setInputData(d => ({ ...d, [auto.id]: { ...d[auto.id], maxMessages: Number(e.target.value) } }))}
                    />
                    <Label className="text-xs text-muted-foreground">Label</Label>
                    <Input
                      placeholder="Notebook"
                      className="h-7 text-xs w-32"
                      onChange={e => setInputData(d => ({ ...d, [auto.id]: { ...d[auto.id], label: e.target.value } }))}
                    />
                  </div>
                )}

                {/* Run button */}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => runAutomation(auto.id)}
                    disabled={isRunning || !auto.configured}
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {isRunning
                      ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Running…</>
                      : <><Play className="w-3.5 h-3.5 mr-1.5" /> Run now</>
                    }
                  </Button>
                  {result && (
                    <Button variant="ghost" size="sm" onClick={() => setExpanded(e => ({ ...e, [auto.id]: !e[auto.id] }))}>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5 mr-1" /> : <ChevronDown className="w-3.5 h-3.5 mr-1" />}
                      {isExpanded ? "Hide" : "Show"} results
                    </Button>
                  )}
                </div>

                {/* Results */}
                {result && isExpanded && (
                  <div className="mt-2 rounded-lg border border-border/40 bg-muted/20 overflow-hidden">
                    <div className={`flex items-center gap-2 px-3 py-2 border-b border-border/30 ${result.ok ? "bg-emerald-500/5" : "bg-red-500/5"}`}>
                      {result.ok
                        ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        : <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      }
                      <span className="text-xs font-medium">
                        {result.ok ? (
                          result.processed != null
                            ? `${result.processed} emails processed · ${result.urgent ?? 0} urgent · ${result.routine ?? 0} routine · ${result.ignore ?? 0} ignored`
                            : result.rows != null
                            ? `${result.rows.length} rows returned`
                            : "Complete"
                        ) : result.error}
                      </span>
                    </div>

                    {/* Gmail triage results */}
                    {auto.id === "gmail-triage" && result.messages && result.messages.length > 0 && (
                      <div className="divide-y divide-border/20 max-h-96 overflow-y-auto">
                        {result.messages.map((m: any, i: number) => (
                          <div key={i} className="px-3 py-2 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <Badge className={`text-xs h-4 px-1.5 ${
                                    m.classification === "urgent" ? "bg-red-500/10 text-red-400 border-red-500/20" :
                                    m.classification === "routine" ? "bg-blue-500/10 text-blue-400 border-blue-500/20" :
                                    "bg-muted/50 text-muted-foreground border-border/30"
                                  } border`}>{m.classification}</Badge>
                                  <span className="text-xs text-foreground font-medium truncate">{m.subject}</span>
                                </div>
                                <div className="text-xs text-muted-foreground">{m.from} · {m.topic}</div>
                                <div className="text-xs text-muted-foreground/70">{m.summary}</div>
                              </div>
                            </div>
                            {m.draft && (
                              <div className="mt-1.5 p-2 rounded bg-muted/30 border border-border/20">
                                <div className="text-xs text-muted-foreground mb-0.5 font-medium">Draft reply:</div>
                                <div className="text-xs text-foreground whitespace-pre-wrap">{m.draft}</div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Calendar brief */}
                    {auto.id === "calendar-brief" && result.brief && (
                      <div className="px-3 py-2 max-h-96 overflow-y-auto">
                        <div className="prose prose-invert prose-xs max-w-none text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                          {result.brief}
                        </div>
                      </div>
                    )}

                    {/* Sheets / chain results */}
                    {result.rows && result.rows.length > 0 && (
                      <div className="max-h-72 overflow-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-muted/30 sticky top-0">
                            <tr>
                              {Object.keys(result.rows[0]).slice(0, 8).map(k => (
                                <th key={k} className="px-2 py-1.5 text-left text-muted-foreground font-medium border-b border-border/20 whitespace-nowrap">{k}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {result.rows.slice(0, 30).map((row: any, i: number) => (
                              <tr key={i} className="border-b border-border/10 hover:bg-muted/10">
                                {Object.values(row).slice(0, 8).map((v: any, j: number) => (
                                  <td key={j} className="px-2 py-1 text-foreground/80 max-w-[200px] truncate">{String(v ?? "")}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {result.rows.length > 30 && (
                          <div className="px-3 py-1.5 text-xs text-muted-foreground border-t border-border/20">
                            Showing 30 of {result.rows.length} rows
                          </div>
                        )}
                      </div>
                    )}

                    {result.note && (
                      <div className="px-3 py-2 text-xs text-muted-foreground">{result.note}</div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Chain Builder CTA */}
      <Card className="border border-primary/20 bg-primary/5">
        <CardContent className="py-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
              <Workflow className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="text-sm font-semibold text-foreground">Build Custom Chains</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Combine AI steps, filters, conditions, and actions into custom multi-step workflows — no code needed.
              </div>
            </div>
          </div>
          <a href="/chain-builder">
            <Button size="sm" className="shrink-0">
              Open Chain Builder <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
            </Button>
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
