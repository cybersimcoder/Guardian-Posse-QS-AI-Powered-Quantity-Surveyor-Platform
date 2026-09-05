import { useState, useMemo } from 'react';
import {
  Activity, Shield, Lock, Download, Database, ChevronRight,
  Search, Filter, Calendar, Zap, AlertTriangle, Key, Plus,
  Trash2, X, CheckCircle2, Clock, Check
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import {
  useAgentActivityLedger,
  useAgentActivityCoverageHealth,
  useAgentActivityVerify,
  useAgentActivitySourceKeys,
  useAgentActivityEnrollSourceKey,
  useAgentActivityRevokeSourceKey,
  useAgentActivityExport,
  useAgentActivityEvent,
  AgentActivityEventBrief,
  ObservabilityLevel
} from '@/hooks/use-agent-activity';

const COVERAGE_LIMITATION_MAP: Record<string, string> = {
  PROMPT_OMITTED: 'Prompt content omitted for privacy',
  INPUT_OMITTED: 'Input content omitted for privacy',
  OUTPUT_OMITTED: 'Output content omitted for privacy',
  DOCUMENT_OMITTED: 'Document text omitted for privacy',
  NO_TOKENS: 'Token metrics unavailable',
  NO_LATENCY: 'Latency metrics unavailable',
  UNSUPPORTED_BY_VENDOR: 'Metrics unsupported by vendor API'
};

const formatUTC = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toISOString().replace('T', ' ').substring(0, 19);
  } catch {
    return dateStr;
  }
};

const formatUTCMs = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toISOString().replace('T', ' ').substring(0, 23);
  } catch {
    return dateStr;
  }
};

const formatUTCTimeOnly = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toISOString().substring(11, 23);
  } catch {
    return dateStr;
  }
};

const formatUTCDateOnly = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toISOString().substring(0, 10);
  } catch {
    return dateStr;
  }
};

export default function AgentActivityLedger() {
  const [projectIdInput, setProjectIdInput] = useState<string>('');
  const [projectId, setProjectId] = useState<number | null>(null);

  const [filters, setFilters] = useState({
    from: '',
    to: '',
    runId: '',
    agentId: '',
    vendor: '',
    status: '',
    observability: ''
  });

  const { data: ledgerData, isLoading: ledgerLoading, isError: ledgerError } = useAgentActivityLedger(projectId!, filters);
  const { data: coverageData, isLoading: coverageLoading, isError: coverageError } = useAgentActivityCoverageHealth(projectId!, filters);
  const { data: verifyData } = useAgentActivityVerify(projectId!);
  const { data: keysData, isLoading: keysLoading } = useAgentActivitySourceKeys(projectId!);
  const enrollKey = useAgentActivityEnrollSourceKey();
  const revokeKey = useAgentActivityRevokeSourceKey();
  const exportEvidence = useAgentActivityExport();

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const { data: selectedEvent, isLoading: selectedEventLoading } = useAgentActivityEvent(projectId!, selectedEventId);

  const [showEnrollKey, setShowEnrollKey] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyPem, setNewKeyPem] = useState('');

  const handleEnrollKey = async () => {
    if (!newKeyName || !newKeyPem || !projectId) return;
    try {
      await enrollKey.mutateAsync({
        projectId,
        sourceId: newKeyName,
        vendor: 'Custom',
        product: 'Gateway',
        publicKeyPem: newKeyPem
      });
      setShowEnrollKey(false);
      setNewKeyName('');
      setNewKeyPem('');
    } catch (e: any) {
      alert(e.message || 'Failed to enroll key');
    }
  };

  const handleRevokeKey = async (sourceId: string, keyId: string) => {
    if (!projectId) return;
    if (confirm('Revoke this source key? This cannot be undone.')) {
      try {
        await revokeKey.mutateAsync({ projectId, sourceId, keyId });
      } catch (e: any) {
        alert(e.message || 'Failed to revoke key');
      }
    }
  };

  const handleExport = async () => {
    if (!projectId) return;
    try {
      await exportEvidence.mutateAsync({ projectId, filters });
    } catch (e: any) {
      alert(e.message || 'Failed to export');
    }
  };

  // Group events by runId
  const groupedEvents = useMemo(() => {
    if (!ledgerData?.events) return {};
    return ledgerData.events.reduce((acc, evt) => {
      if (!acc[evt.run_id]) acc[evt.run_id] = [];
      acc[evt.run_id].push(evt);
      return acc;
    }, {} as Record<string, AgentActivityEventBrief[]>);
  }, [ledgerData?.events]);

  const obsColors: Record<ObservabilityLevel, string> = {
    GATEWAY_OBSERVED: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    VENDOR_REPORTED: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    IMPORT_REPORTED: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    INTERNAL_OBSERVED: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    NOT_PROVIDED: 'bg-muted/40 text-muted-foreground border-border/60',
  };

  if (!projectId) {
    return (
      <div className="min-h-screen bg-background pt-24 pb-16 flex items-center justify-center">
        <div className="p-8 rounded-xl border border-border/60 bg-card/10 text-center space-y-4 max-w-sm">
          <Database className="w-8 h-8 text-primary mx-auto" />
          <div>
            <h2 className="text-xl font-bold tracking-tight">Agent Activity Ledger</h2>
            <p className="text-sm text-muted-foreground mt-2">Enter a Project ID to view the evidence chain.</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = parseInt(projectIdInput, 10);
              if (!isNaN(val) && val > 0) setProjectId(val);
            }}
            className="flex gap-2 pt-2"
          >
            <input
              type="number"
              placeholder="Project ID"
              className="flex-1 px-3 py-2 text-sm rounded bg-background border border-border/50 outline-none"
              value={projectIdInput}
              onChange={e => setProjectIdInput(e.target.value)}
              min="1"
              required
            />
            <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 transition-colors">
              Access
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pt-24 pb-16 text-foreground">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Database className="w-4 h-4 text-primary" />
              <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
                System of Record
              </span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight mb-2">Agent Activity Ledger</h1>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              Provider-neutral cryptographic evidence chain for AI actions.
            </p>
          </div>
        </div>

        {/* Coverage Banner */}
        <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 flex items-start gap-4">
          <Activity className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-blue-400">Observability Coverage & Constraints</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Action telemetry is categorized by evidence origin: <strong className="text-foreground/80">GATEWAY_OBSERVED</strong>, <strong className="text-foreground/80">VENDOR_REPORTED</strong>, <strong className="text-foreground/80">AUDIT/IMPORT_REPORTED</strong>, <strong className="text-foreground/80">INTERNAL_OBSERVED</strong>, or <strong className="text-foreground/80">NOT_PROVIDED</strong>.
              <br/><br/>
              <strong className="text-amber-400/80">Note:</strong> Closed vendor internal reasoning/actions (e.g. latent chain-of-thought in proprietary models) are fundamentally not visible unless explicitly supplied by the vendor via export APIs.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">

          {/* Main Column: Filters & Timeline */}
          <div className="lg:col-span-3 space-y-6">

            {/* Filters */}
            <div className="p-4 rounded-xl border border-border/60 bg-card/30 flex flex-wrap gap-3">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/50 bg-background/50 text-sm">
                <Search className="w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Run ID, Agent, Vendor..."
                  className="bg-transparent border-none outline-none focus:ring-0 w-[160px] text-xs placeholder:text-muted-foreground/50"
                  value={filters.runId || filters.agentId}
                  onChange={(e) => setFilters({ ...filters, runId: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/50 bg-background/50 text-sm">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                <input
                  type="date"
                  className="bg-transparent border-none outline-none focus:ring-0 text-xs text-muted-foreground"
                  value={filters.from}
                  onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                />
                <span className="text-muted-foreground/50">-</span>
                <input
                  type="date"
                  className="bg-transparent border-none outline-none focus:ring-0 text-xs text-muted-foreground"
                  value={filters.to}
                  onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                />
              </div>
              <select className="px-3 py-1.5 rounded-lg border border-border/50 bg-background/50 text-xs outline-none" onChange={(e) => setFilters({...filters, status: e.target.value})}>
                <option value="">Status: All</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILURE">Failure</option>
              </select>
              <select className="px-3 py-1.5 rounded-lg border border-border/50 bg-background/50 text-xs outline-none" onChange={(e) => setFilters({...filters, observability: e.target.value})}>
                <option value="">Coverage: All</option>
                <option value="GATEWAY_OBSERVED">Gateway</option>
                <option value="VENDOR_REPORTED">Vendor</option>
                <option value="INTERNAL_OBSERVED">Internal</option>
              </select>
              <div className="ml-auto flex items-center text-[10px] text-muted-foreground/60 italic px-2">
                Filters apply immediately
              </div>
            </div>

            {/* Content Tabs */}
            <Tabs defaultValue="timeline" className="w-full space-y-6">
              <TabsList className="bg-card/40 border border-border/50">
                <TabsTrigger value="timeline" className="text-xs">Activity Timeline</TabsTrigger>
                <TabsTrigger value="coverage" className="text-xs">Coverage Health</TabsTrigger>
              </TabsList>

              <TabsContent value="timeline" className="m-0">
                <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary/20 to-transparent" />
              <div className="p-5 border-b border-border/40 bg-card/30 flex items-center justify-between">
                <h2 className="text-sm font-semibold tracking-wide">Event Timeline</h2>
                <span className="text-xs text-muted-foreground">{ledgerData?.events?.length ?? 0} events</span>
              </div>

              <div className="p-0">
                {ledgerError ? (
                  <div className="p-12 text-center text-red-400 text-sm">Failed to load ledger events.</div>
                ) : ledgerLoading ? (
                  <div className="p-12 text-center text-muted-foreground text-sm flex flex-col items-center gap-3">
                    <Activity className="w-5 h-5 animate-pulse" /> Loading ledger...
                  </div>
                ) : ledgerData?.events?.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground text-sm">No activity events found for the given criteria.</div>
                ) : (
                  <div className="divide-y divide-border/40">
                    {Object.entries(groupedEvents).map(([runId, runEvents]) => (
                      <div key={runId} className="p-5">
                        <div className="flex items-center gap-2 mb-4">
                          <Zap className="w-4 h-4 text-primary" />
                          <span className="text-xs font-mono font-bold text-foreground">Run Group: {runId}</span>
                        </div>
                        <div className="pl-6 space-y-4 border-l border-border/40 ml-2">
                          {runEvents.map(evt => (
                            <div
                              key={evt.event_id}
                              className="relative bg-card/40 border border-border/50 p-4 rounded-xl hover:border-primary/30 transition-colors cursor-pointer group"
                              onClick={() => setSelectedEventId(evt.event_id)}
                            >
                              <div className="absolute -left-6 top-5 w-2 h-2 rounded-full bg-primary/50 ring-4 ring-background" />

                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <Badge variant="outline" className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${obsColors[evt.observability]}`}>
                                      {evt.observability}
                                    </Badge>
                                    <span className="text-[10px] font-mono text-muted-foreground">{evt.vendor} / {evt.model}</span>
                                  </div>
                                  <p className="text-sm font-medium text-foreground">{evt.action_type}</p>
                                  <div className="text-xs text-muted-foreground">Agent: {evt.initiating_agent_id ?? 'Unknown'}</div>
                                </div>
                                <div className="text-[10px] font-mono text-muted-foreground text-left sm:text-right shrink-0">
                                  <div className="text-foreground/80 font-bold">{formatUTCTimeOnly(evt.occurred_at)}</div>
                                  <div>{formatUTCDateOnly(evt.occurred_at)} UTC</div>
                                  <div className="mt-2 flex justify-start sm:justify-end">
                                    {evt.status === 'SUCCESS' ? (
                                      <span className="flex items-center gap-1 text-emerald-400"><CheckCircle2 className="w-3 h-3" /> SUCCESS</span>
                                    ) : evt.status === 'FAILURE' ? (
                                      <span className="flex items-center gap-1 text-red-400"><AlertTriangle className="w-3 h-3" /> FAILURE</span>
                                    ) : (
                                      <span className="flex items-center gap-1 text-amber-400"><Clock className="w-3 h-3" /> {evt.status ?? 'PENDING'}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="coverage" className="m-0">
            <div className="space-y-6">
              <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500/20 to-transparent" />
                <div className="p-5 border-b border-border/40 bg-card/30 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-blue-400" />
                    <h2 className="text-sm font-semibold tracking-wide">Producer Coverage Health</h2>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {coverageData ? `Checked at ${formatUTC(coverageData.checkedAt)} UTC` : 'Checking...'}
                  </span>
                </div>

                <div className="p-5 text-sm text-muted-foreground border-b border-border/40 bg-card/20">
                  <p>Coverage represents the portion of AI activity actively observable and reported to this ledger. <strong className="text-foreground/80">Absence means NOT OBSERVED, not necessarily that no AI activity occurred.</strong> Ensure all critical agents and vendor integrations are properly enrolled and instrumented.</p>

                  {coverageData?.allTime?.chainVerification && (
                    <div className={`mt-4 p-4 border rounded-lg ${coverageData.allTime.chainVerification.valid ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
                      <h4 className={`text-xs font-bold uppercase tracking-widest ${coverageData.allTime.chainVerification.valid ? 'text-emerald-400' : 'text-red-400'}`}>All-Time Chain Verification</h4>
                      <p className="text-xs text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                         <span className="font-semibold text-foreground/90">{coverageData.allTime.chainVerification.valid ? 'Cryptographic chain intact.' : 'Verification failed.'}</span>
                         <span className="font-mono bg-background/50 px-2 py-0.5 rounded text-[10px]">Invalid Events: {coverageData.allTime.chainVerification.invalidEventCount}</span>
                         <span className="text-[11px]">(Scope: All-time ledger history. Never restricted by date range.)</span>
                      </p>
                    </div>
                  )}

                  {!projectId && (
                      <div className="mt-4 p-4 border border-amber-500/30 bg-amber-500/10 rounded-lg text-amber-400/90 text-xs">
                        <strong>Missing Project Context:</strong> Enter a Project ID to retrieve coverage health details and command next actions.
                      </div>
                  )}
                </div>

                <div className="p-0">
                  {coverageError ? (
                    <div className="p-12 text-center text-red-400 text-sm">Failed to load coverage health.</div>
                  ) : coverageLoading ? (
                    <div className="p-12 text-center text-muted-foreground text-sm flex flex-col items-center gap-3">
                      <Activity className="w-5 h-5 animate-pulse" /> Loading coverage data...
                    </div>
                  ) : !coverageData?.routes?.length ? (
                    <div className="p-12 text-center text-muted-foreground text-sm">No coverage data found. Enroll a source to track coverage.</div>
                  ) : (
                    <div className="divide-y divide-border/40">
                      {coverageData.selectedRange.runs && (coverageData.selectedRange.runs.missingStart > 0 || coverageData.selectedRange.runs.missingTerminal > 0) && (
                        <div className="p-5 bg-amber-500/5 border-b border-border/40 flex items-center gap-6">
                          {coverageData.selectedRange.runs.missingStart > 0 && (
                            <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
                              <AlertTriangle className="w-4 h-4" />
                              Missing Start Events: {coverageData.selectedRange.runs.missingStart}
                            </div>
                          )}
                          {coverageData.selectedRange.runs.missingTerminal > 0 && (
                            <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
                              <AlertTriangle className="w-4 h-4" />
                              Missing Terminal Events: {coverageData.selectedRange.runs.missingTerminal}
                            </div>
                          )}
                        </div>
                      )}
                      {coverageData.routes.map((p, idx) => (
                        <div key={`${p.sourceId}-${p.route}-${idx}`} className="p-5 hover:bg-card/40 transition-colors group">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                            <div>
                              <div className="flex items-center gap-2 mb-1.5">
                                <span className="text-sm font-bold text-foreground">{p.sourceId}</span>
                                <Badge variant="outline" className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                  p.status === 'INSTRUMENTED' ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' :
                                  p.status === 'PARTIAL' ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
                                  p.status === 'SCOPE_REQUIRED' ? 'bg-blue-500/15 text-blue-400 border-blue-500/30' :
                                  'bg-red-500/15 text-red-400 border-red-500/30'
                                }`}>
                                  {p.status}
                                </Badge>
                              </div>
                              <div className="text-[10px] font-mono text-muted-foreground">
                                Route: {p.route}
                              </div>
                            </div>

                            <div className="flex gap-2">
                              {(p.status === 'PARTIAL' || p.status === 'SCOPE_REQUIRED' || p.status === 'NOT_INSTRUMENTED' || p.status === 'NOT_OBSERVED') && (
                                <div className="px-3 py-1.5 rounded-lg border border-primary/20 bg-primary/5 text-primary/90 text-[10px] font-medium tracking-wide">
                                  Next step: <span className="font-bold">{p.status === 'SCOPE_REQUIRED' ? 'Propose Scope Config' : 'Execute Instrumentation'}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                            <div className="p-3 rounded-lg border border-border/40 bg-background/50">
                              <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono mb-1">Invocations (All-Time)</div>
                              <div className="font-mono text-foreground font-bold">{p.allTime.invocationCount}</div>
                              {p.allTime.lastInvocationAt && <div className="text-[9px] text-muted-foreground mt-1">Last: {formatUTC(p.allTime.lastInvocationAt)}</div>}
                            </div>
                            <div className="p-3 rounded-lg border border-border/40 bg-background/50">
                              <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono mb-1">Events (Range)</div>
                              <div className="font-mono text-foreground font-bold">{p.selectedRange.eventCount}</div>
                              <div className="text-[9px] text-muted-foreground mt-1">All-Time: {p.allTime.eventCount}</div>
                            </div>
                            <div className="p-3 rounded-lg border border-border/40 bg-background/50">
                              <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono mb-1">Scoped Actions (All-Time)</div>
                              <div className="font-mono text-foreground font-bold">{p.allTime.scopedInvocationCount}</div>
                            </div>
                            <div className="p-3 rounded-lg border border-border/40 bg-background/50">
                              <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono mb-1">Failures (Range)</div>
                              <div className="font-mono text-red-400 font-bold">{p.selectedRange.failedEventCount}</div>
                            </div>
                          </div>

                          {p.allTime.lastErrorCode && (
                            <div className="mt-4 p-3 rounded-lg border border-red-500/30 bg-red-500/5 space-y-1.5">
                              <div className="text-[10px] uppercase tracking-widest text-red-400/90 font-mono flex items-center gap-1.5 font-bold">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Durable Recorder Fault (Coverage Degraded)
                              </div>
                              <div className="text-xs text-red-400/80 font-mono">
                                Last Error Code: {p.allTime.lastErrorCode}
                              </div>
                            </div>
                          )}

                          {Object.keys(p.selectedRange.limitations || {}).length > 0 && (
                            <div className="mt-4 p-3 rounded-lg border border-border/40 bg-muted/10 space-y-3">
                              <div className="space-y-1.5">
                                <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Range Limitations</div>
                                <div className="flex flex-wrap gap-2">
                                  {Object.entries(p.selectedRange.limitations).map(([limitation, count]) => (
                                    <div key={limitation} className="flex items-center gap-1.5 px-2 py-1 rounded border border-border/50 bg-background/50 text-[10px] font-mono">
                                      <span className="text-muted-foreground">{COVERAGE_LIMITATION_MAP[limitation] || limitation}</span>
                                      <span className="text-foreground font-bold bg-muted/50 px-1 rounded">{count as number}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Right Column: Status & Keys */}
          <div className="lg:col-span-1 space-y-6">

            {/* Chain Head */}
            <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative p-5">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500/20 to-transparent" />
              <div className="flex items-center gap-2 mb-4">
                <Shield className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold">Ledger Verification</h3>
              </div>

              <div className="space-y-4">
                <div className={`p-3 border rounded-lg ${verifyData?.valid ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-red-500/5 border-red-500/20'}`}>
                  <div className={`text-[10px] uppercase tracking-widest font-mono mb-1 ${verifyData?.valid ? 'text-emerald-400' : 'text-red-400'}`}>State</div>
                  <div className={`text-sm font-bold flex items-center gap-1.5 ${verifyData?.valid ? 'text-emerald-400' : 'text-red-400'}`}>
                    {verifyData?.valid ? <><CheckCircle2 className="w-4 h-4"/> VERIFIED INTACT</> : <><AlertTriangle className="w-4 h-4"/> VERIFICATION FAILED</>}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Event Count</div>
                  <div className="text-sm font-mono text-foreground">{verifyData?.eventCount ?? '---'}</div>
                </div>

                <button
                  onClick={handleExport}
                  disabled={exportEvidence.isPending}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-border/60 bg-card text-xs font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
                >
                  {exportEvidence.isPending ? <Activity className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Export Evidence Bundle
                </button>
              </div>
            </div>

            {/* Source Keys */}
            <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-500/20 to-transparent" />
              <div className="p-4 border-b border-border/40 bg-card/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Key className="w-4 h-4 text-violet-400" />
                  <h3 className="text-sm font-semibold">Source Keys</h3>
                </div>
                <button
                  onClick={() => setShowEnrollKey(!showEnrollKey)}
                  className="p-1 rounded hover:bg-muted/50 text-muted-foreground transition-colors"
                  title="Enroll New Key"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="p-0">
                {showEnrollKey && (
                  <div className="p-4 bg-muted/10 border-b border-border/40 space-y-3">
                    <h4 className="text-xs font-medium text-foreground">Enroll Ed25519 Public SPKI PEM</h4>
                    <input
                      type="text"
                      placeholder="Source Name (e.g. Azure Worker)"
                      className="w-full px-3 py-2 text-xs rounded-md bg-background border border-border/50 outline-none"
                      value={newKeyName}
                      onChange={(e) => setNewKeyName(e.target.value)}
                    />
                    <textarea
                      placeholder="Ed25519 public SPKI PEM"
                      className="w-full px-3 py-2 text-[10px] font-mono h-24 rounded-md bg-background border border-border/50 outline-none resize-none"
                      value={newKeyPem}
                      onChange={(e) => setNewKeyPem(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <button onClick={handleEnrollKey} disabled={enrollKey.isPending} className="flex-1 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-semibold rounded hover:bg-primary/90 transition-colors">
                        Enroll
                      </button>
                      <button onClick={() => setShowEnrollKey(false)} className="px-3 py-1.5 bg-muted text-foreground text-xs rounded hover:bg-muted/80 transition-colors">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="divide-y divide-border/30 max-h-[300px] overflow-y-auto">
                  {keysLoading ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">Loading keys...</div>
                  ) : !keysData?.sources || keysData.sources.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">No source keys enrolled.</div>
                  ) : (
                    keysData.sources.map(key => (
                      <div key={`${key.sourceId}-${key.keyId}`} className="p-4 space-y-2 group">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-foreground flex items-center gap-2">
                              {key.sourceId}
                              {key.active ? (
                                <Badge variant="outline" className="text-[8px] px-1 py-0 uppercase bg-emerald-500/10 text-emerald-400 border-emerald-500/20">ACTIVE</Badge>
                              ) : (
                                <Badge variant="outline" className="text-[8px] px-1 py-0 uppercase bg-red-500/10 text-red-400 border-red-500/20">REVOKED</Badge>
                              )}
                            </div>
                            <div className="text-[9px] text-muted-foreground font-mono mt-0.5">Key ID: {key.keyId}</div>
                            {key.fingerprint && <div className="text-[9px] text-muted-foreground/70 font-mono">Fingerprint: {key.fingerprint}</div>}
                            <div className="text-[9px] text-muted-foreground/70 font-mono">Vendor/Product: {key.vendor} / {key.product}</div>
                          </div>
                          {key.active && (
                            <button
                              onClick={() => handleRevokeKey(key.sourceId, key.keyId)}
                              className="text-muted-foreground hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all p-1"
                              title="Revoke Key"
                              data-testid={`btn-revoke-${key.keyId}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="text-[10px] text-muted-foreground/70">Enrolled: {formatUTC(key.createdAt)} UTC</div>
                        {key.revokedAt && <div className="text-[10px] text-red-400/70">Revoked: {formatUTC(key.revokedAt)} UTC</div>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Detail Drawer */}
      <Sheet open={!!selectedEventId} onOpenChange={(open) => !open && setSelectedEventId(null)}>
        <SheetContent side="right" className="w-[400px] sm:w-[540px] p-0 border-l border-border/50 bg-background/95 backdrop-blur-xl flex flex-col">
          <div className="p-6 border-b border-border/40">
            <div className="flex items-center gap-2 mb-2">
              <Database className="w-4 h-4 text-primary" />
              <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
                Event Detail
              </span>
            </div>
            <SheetTitle className="text-xl font-bold">{selectedEvent?.action_type}</SheetTitle>
            <SheetDescription className="text-xs mt-1">
              Recorded {selectedEvent && formatUTCMs(selectedEvent.occurred_at)} UTC
            </SheetDescription>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {selectedEventLoading ? (
              <div className="text-center text-muted-foreground text-sm flex flex-col items-center gap-3">
                <Activity className="w-5 h-5 animate-pulse" /> Loading event details...
              </div>
            ) : selectedEvent ? (
              <>
                {/* Status & Observability */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 rounded-lg border border-border/40 bg-muted/20">
                    <div className="text-[9px] uppercase tracking-widest text-muted-foreground font-mono mb-1">Status</div>
                    <div className={`text-xs font-bold ${selectedEvent.status === 'SUCCESS' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {selectedEvent.status}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-border/40 bg-muted/20">
                    <div className="text-[9px] uppercase tracking-widest text-muted-foreground font-mono mb-1">Coverage</div>
                    <div className="text-[10px] font-mono font-bold text-foreground">
                      {selectedEvent.observability}
                    </div>
                  </div>
                </div>

                {selectedEvent.error_code && (
                  <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-400 font-mono">
                    ERROR: {selectedEvent.error_code}
                  </div>
                )}

                {/* Actor & Context */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground border-b border-border/40 pb-2">Identity & Context</h4>

                  <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-xs">
                    <div>
                      <div className="text-[10px] font-mono text-muted-foreground mb-0.5">Actor Type</div>
                      <div>{selectedEvent.initiating_agent_id ? 'AGENT' : (selectedEvent.initiating_user_id ? 'USER' : 'SYSTEM')}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono text-muted-foreground mb-0.5">Actor Name</div>
                      <div>{selectedEvent.initiating_agent_id || selectedEvent.initiating_user_id || 'Unknown'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono text-muted-foreground mb-0.5">Tenant / Project</div>
                      <div className="font-mono">{selectedEvent.tenant_id} / {selectedEvent.project_id}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono text-muted-foreground mb-0.5">Provider / Model</div>
                      <div>{selectedEvent.provider} - {selectedEvent.model}</div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-[10px] font-mono text-muted-foreground mb-0.5">Action Purpose</div>
                      <div className="text-foreground/80">{selectedEvent.purpose || 'None'}</div>
                    </div>
                  </div>
                </div>

                {/* Governance */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground border-b border-border/40 pb-2">Governance & Policy</h4>
                  <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-xs">
                    <div>
                      <div className="text-[10px] font-mono text-muted-foreground mb-0.5">Policy Applied</div>
                      <div className="font-mono text-sky-400">{selectedEvent.policy_decision || 'N/A'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono text-muted-foreground mb-0.5">Approval ID</div>
                      <div>{selectedEvent.approval_id || 'None'}</div>
                    </div>
                  </div>
                </div>

                {/* References */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground border-b border-border/40 pb-2">References Utilized</h4>
                  <div className="space-y-3 text-[10px] font-mono">
                    {selectedEvent.tool_ref && (
                      <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground uppercase">Tools</span>
                        <div className="flex flex-wrap gap-1.5">
                          <span className="px-1.5 py-0.5 bg-muted/30 border border-border/50 rounded">{selectedEvent.tool_ref}</span>
                        </div>
                      </div>
                    )}
                    {selectedEvent.api_ref && (
                      <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground uppercase">APIs</span>
                        <div className="flex flex-wrap gap-1.5">
                          <span className="px-1.5 py-0.5 bg-muted/30 border border-border/50 rounded text-sky-400/80">{selectedEvent.api_ref}</span>
                        </div>
                      </div>
                    )}
                    {selectedEvent.document_ref && (
                      <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground uppercase">Documents</span>
                        <div className="flex flex-wrap gap-1.5">
                          <span className="px-1.5 py-0.5 bg-muted/30 border border-border/50 rounded text-emerald-400/80">{selectedEvent.document_ref}</span>
                        </div>
                      </div>
                    )}
                    {!selectedEvent.tool_ref && !selectedEvent.api_ref && !selectedEvent.document_ref && (
                      <div className="text-muted-foreground italic">No external references logged.</div>
                    )}
                  </div>
                </div>

                {selectedEvent.coverage_limitations && selectedEvent.coverage_limitations.length > 0 && (
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground border-b border-border/40 pb-2">Coverage Limitations</h4>
                    <div className="space-y-2">
                      {selectedEvent.coverage_limitations.map(lim => (
                        <div key={lim} className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-lg flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {COVERAGE_LIMITATION_MAP[lim] || lim}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Hash Commitments */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground border-b border-border/40 pb-2">Cryptographic Commitments</h4>
                  <div className="p-3 rounded-lg border border-border/40 bg-card/50 space-y-3 font-mono text-[10px]">

                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground uppercase">Prompt Hash</span>
                      <span className="text-foreground/80 break-all">{selectedEvent.prompt_sha256 || '---'}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground uppercase">Input Hash</span>
                      <span className="text-foreground/80 break-all">{selectedEvent.input_sha256 || '---'}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground uppercase">Output Hash</span>
                      <span className="text-foreground/80 break-all">{selectedEvent.output_sha256 || '---'}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground uppercase text-emerald-400/80">Result Hash</span>
                      <span className="text-emerald-400 break-all">{selectedEvent.result_sha256 || '---'}</span>
                    </div>
                  </div>
                </div>

                {/* Chain Linking */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground border-b border-border/40 pb-2">Ledger Custody</h4>
                  <div className="grid grid-cols-1 gap-y-3 text-[10px] font-mono">
                    <div className="flex items-center justify-between p-2 rounded bg-muted/20 border border-border/30">
                      <span className="text-muted-foreground">Chain Sequence</span>
                      <span className="font-bold text-emerald-400">{selectedEvent.stream_sequence}</span>
                    </div>
                    <div className="flex items-center justify-between p-2 rounded bg-muted/20 border border-border/30">
                      <span className="text-muted-foreground">Chain Hash</span>
                      <span className="text-foreground/80 truncate w-[200px] text-right">{selectedEvent.chain_hash}</span>
                    </div>
                    <div className="flex items-center justify-between p-2 rounded bg-muted/20 border border-border/30">
                      <span className="text-muted-foreground">Previous Hash</span>
                      <span className="text-muted-foreground/70 truncate w-[200px] text-right">{selectedEvent.predecessor_hash || '---'}</span>
                    </div>
                  </div>
                </div>

              </>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

    </div>
  );
}
