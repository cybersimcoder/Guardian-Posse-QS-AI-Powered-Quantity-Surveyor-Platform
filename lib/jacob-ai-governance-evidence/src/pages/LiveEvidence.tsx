import { useQuery } from '@tanstack/react-query';
import { getApiBase, apiHeaders } from '@/lib/api';
import { Link } from 'wouter';
import {
  Activity, RefreshCw, Lock, Shield, Database,
  CheckCircle2, AlertTriangle, ShieldCheck,
  ChevronRight, LockKeyhole
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface PqcChainResponse {
  chain: unknown[];
  count: number;
  verification: {
    valid: boolean;
    count: number;
    legacyCount: number;
    assuranceStartSerial: number;
    fullyPqcVerified: boolean;
    legacyPqcStatus: string;
  };
  anchor?: {
    valid: boolean;
    reason: string;
    latestAnchor?: string;
    latestAnchorSerial?: number;
  };
}

interface EcclEvent {
  id: number;
  event_id: string;
  hub_id: string;
  framework_id: string;
  control_id: string;
  event_type: string;
  artifact_name: string;
  artifact_hash: string;
  crta_receipt: string;
  collected_at: string;
  collected_by: string;
  chain_seq: number;
  prev_hash: string;
  chain_hash: string;
  notes: string;
}

interface EcclResponse {
  ok: boolean;
  count: number;
  events: EcclEvent[];
}

interface CmmcHeartbeatResponse {
  generatedAt: string;
  refreshIntervalSeconds: number;
  overallGrade: 'critical' | 'warning' | 'fair' | 'good';
  healthCounts: Record<string, number>;
  auditCount: number;
  lastAuditAt: string | null;
  openDriftAlerts: number;
  domains: Record<string, unknown>;
  quantumPosture: {
    eo14413: string;
    eo14412: string;
    status: string;
    mechanism: string;
  };
}

const EVENT_TYPE_BADGE: Record<string, string> = {
  EVIDENCE_COLLECTED: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  POAM_GENERATED: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  POLICY_REVIEWED: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
  PARTIAL_REMEDIATION: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  BASELINE_CAPTURED: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
};

export default function LiveEvidence() {
  const { data: pqcData, isLoading: pqcLoading, isError: pqcError, error: pqcErrorObj, refetch: refetchPqc, isFetching: pqcFetching } = useQuery<PqcChainResponse>({
    queryKey: ['pqc-chain-live'],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/pqc-compliance-bundle/chain`, { headers: apiHeaders() });
      if (res.status === 401 || res.status === 403) throw new Error('FORBIDDEN');
      if (!res.ok) throw new Error('ERROR');
      return res.json();
    },
    refetchInterval: 10000,
  });

  const { data: ecclData, isLoading: ecclLoading, isError: ecclError, refetch: refetchEccl, isFetching: ecclFetching } = useQuery<EcclResponse>({
    queryKey: ['eccl-events-live'],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/evidence-hub/eccl/events?days=90&limit=20`, { headers: apiHeaders() });
      if (!res.ok) throw new Error('ERROR');
      return res.json();
    },
    refetchInterval: 10000,
  });

  const { data: cmmcData, isLoading: cmmcLoading, isError: cmmcError, refetch: refetchCmmc, isFetching: cmmcFetching } = useQuery<CmmcHeartbeatResponse>({
    queryKey: ['cmmc-heartbeat-live'],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/cmmc/heartbeat`, { headers: apiHeaders() });
      if (!res.ok) throw new Error('ERROR');
      return res.json();
    },
    refetchInterval: 10000,
  });

  const isAnyFetching = pqcFetching || ecclFetching || cmmcFetching;

  const handleRefreshAll = () => {
    refetchPqc();
    refetchEccl();
    refetchCmmc();
  };

  return (
    <div className="min-h-screen bg-background pt-24 pb-16 text-foreground">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-primary" />
              <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
                Control Room
              </span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight mb-2">Live Evidence</h1>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              Real-time operational view of evidence freshness, cryptographic chain-of-custody, and overall compliance posture.
            </p>
          </div>
          <div className="flex flex-col items-end gap-3 shrink-0">
            <button 
              onClick={handleRefreshAll} 
              disabled={isAnyFetching}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border/60 bg-card text-xs font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnyFetching ? 'animate-spin text-primary' : ''}`} /> 
              {isAnyFetching ? 'Syncing...' : 'Force Sync'}
            </button>
            <div className="flex flex-wrap justify-end gap-2 max-w-[400px]">
              <Link href="/evidence-provenance" className="px-2.5 py-1 rounded text-[10px] font-mono border border-border/40 text-muted-foreground hover:bg-muted/20 transition-colors">/evidence-provenance</Link>
              <Link href="/agent-activity" className="px-2.5 py-1 rounded text-[10px] font-mono border border-border/40 text-muted-foreground hover:bg-muted/20 transition-colors">/agent-activity</Link>
              <Link href="/cmmc-monitor" className="px-2.5 py-1 rounded text-[10px] font-mono border border-border/40 text-muted-foreground hover:bg-muted/20 transition-colors">/cmmc-monitor</Link>
              <Link href="/registry" className="px-2.5 py-1 rounded text-[10px] font-mono border border-border/40 text-muted-foreground hover:bg-muted/20 transition-colors">/registry</Link>
              <Link href="/packages" className="px-2.5 py-1 rounded text-[10px] font-mono border border-border/40 text-muted-foreground hover:bg-muted/20 transition-colors">/packages</Link>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left Column: PQC & CMMC (4 cols wide) */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* PQC Chain Status */}
            <section className="rounded-xl border border-border/60 bg-card/10 overflow-hidden flex flex-col relative">
              {/* Subtle top gradient */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-500/20 to-transparent" />
              
              <div className="p-5 border-b border-border/40 bg-card/30 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <LockKeyhole className="w-4 h-4 text-violet-400" />
                  <h2 className="text-sm font-semibold tracking-wide">PQC Chain of Custody</h2>
                </div>
                {pqcFetching && <RefreshCw className="w-3 h-3 animate-spin text-muted-foreground" />}
              </div>
              <div className="p-5">
                {pqcLoading ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <RefreshCw className="w-3 h-3 animate-spin" /> Fetching ledger state...
                  </div>
                ) : pqcError ? (
                  pqcErrorObj?.message === 'FORBIDDEN' ? (
                    <div className="flex gap-3 p-3 rounded-lg border border-red-500/20 bg-red-500/5">
                      <Shield className="w-4 h-4 text-red-400 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-red-400 mb-0.5">Unavailable: Protected Data</p>
                        <p className="text-[10px] text-muted-foreground">Administrative access is required to view the Post-Quantum Cryptographic compliance chain details.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-red-400 flex items-center gap-2">
                      <AlertTriangle className="w-3 h-3" /> PQC chain endpoint unreachable.
                    </div>
                  )
                ) : pqcData ? (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">Verification State</span>
                      {pqcData.verification?.valid ? (
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-mono text-[10px] px-2 py-0.5">VALID</Badge>
                      ) : (
                        <Badge variant="outline" className="bg-red-500/10 text-red-400 border-red-500/30 font-mono text-[10px] px-2 py-0.5">INVALID</Badge>
                      )}
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">Fully PQC Verified</span>
                      <span className={`font-mono text-[10px] font-bold ${pqcData.verification?.fullyPqcVerified ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {pqcData.verification?.fullyPqcVerified ? 'YES' : 'NO'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-lg border border-emerald-500/10 bg-emerald-500/5">
                        <div className="text-[9px] uppercase tracking-widest text-emerald-400/70 font-mono mb-1">Verified</div>
                        <div className="text-2xl font-bold text-emerald-400">{pqcData.verification?.count ?? 0}</div>
                      </div>
                      <div className="p-3 rounded-lg border border-amber-500/10 bg-amber-500/5">
                        <div className="text-[9px] uppercase tracking-widest text-amber-400/70 font-mono mb-1">Legacy</div>
                        <div className="text-2xl font-bold text-amber-400">{pqcData.verification?.legacyCount ?? 0}</div>
                      </div>
                    </div>

                    {pqcData.anchor && (
                      <div className="p-3 rounded-lg border border-border/40 bg-card/50 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-muted-foreground">Cryptographic Anchor</span>
                          {pqcData.anchor.valid ? (
                            <span className="text-emerald-400 flex items-center gap-1.5 text-[11px] font-semibold"><CheckCircle2 className="w-3.5 h-3.5"/> INTACT</span>
                          ) : (
                            <span className="text-red-400 flex items-center gap-1.5 text-[11px] font-semibold"><AlertTriangle className="w-3.5 h-3.5"/> BROKEN</span>
                          )}
                        </div>
                        {pqcData.anchor.latestAnchor && (
                          <div className="text-[9px] font-mono text-muted-foreground truncate bg-background p-1.5 rounded border border-border/40" title={pqcData.anchor.latestAnchor}>
                            {pqcData.anchor.latestAnchor}
                          </div>
                        )}
                        {pqcData.anchor.latestAnchorSerial !== undefined && (
                          <div className="text-[10px] font-mono text-muted-foreground flex justify-between">
                            <span>Serial:</span>
                            <span className="text-foreground">{pqcData.anchor.latestAnchorSerial}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground">Missing verification data.</div>
                )}
              </div>
            </section>

            {/* CMMC Heartbeat */}
            <section className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-sky-500/20 to-transparent" />
              
              <div className="p-5 border-b border-border/40 bg-card/30 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  <h2 className="text-sm font-semibold tracking-wide">CMMC Posture Heartbeat</h2>
                </div>
                {cmmcFetching && <RefreshCw className="w-3 h-3 animate-spin text-muted-foreground" />}
              </div>
              <div className="p-5">
                {cmmcLoading ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <RefreshCw className="w-3 h-3 animate-spin" /> Syncing posture telemetry...
                  </div>
                ) : cmmcError || !cmmcData ? (
                  <div className="text-xs text-red-400 flex items-center gap-2">
                    <AlertTriangle className="w-3 h-3" /> Heartbeat telemetry unavailable.
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">Overall Grade</span>
                      <Badge variant="outline" className={`font-mono text-[10px] px-2 py-0.5 ${
                        cmmcData.overallGrade === 'good' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                        cmmcData.overallGrade === 'fair' ? 'bg-sky-500/10 text-sky-400 border-sky-500/30' :
                        cmmcData.overallGrade === 'warning' ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' :
                        'bg-red-500/10 text-red-400 border-red-500/30'
                      }`}>
                        {cmmcData.overallGrade.toUpperCase()}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-lg border border-border/40 bg-muted/20">
                        <div className="text-[9px] uppercase tracking-widest text-muted-foreground font-mono mb-1">Audit Events</div>
                        <div className="text-2xl font-bold">{cmmcData.auditCount?.toLocaleString() ?? 0}</div>
                      </div>
                      <div className={`p-3 rounded-lg border ${cmmcData.openDriftAlerts > 0 ? 'border-amber-500/20 bg-amber-500/5' : 'border-emerald-500/10 bg-emerald-500/5'}`}>
                        <div className="text-[9px] uppercase tracking-widest text-muted-foreground font-mono mb-1">Open Alerts</div>
                        <div className={`text-2xl font-bold ${cmmcData.openDriftAlerts > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {cmmcData.openDriftAlerts ?? 0}
                        </div>
                      </div>
                    </div>

                    {cmmcData.lastAuditAt && (
                      <div className="p-2.5 rounded border border-border/40 bg-background flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Last Audit</span>
                        <span className="text-[11px] font-mono text-foreground">
                          {new Date(cmmcData.lastAuditAt).toLocaleString(undefined, {
                            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: ECCL Events (8 cols wide) */}
          <div className="lg:col-span-8 flex flex-col">
            <section className="rounded-xl border border-border/60 bg-card/10 flex-1 flex flex-col relative overflow-hidden h-[600px] lg:h-auto">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500/20 to-transparent" />
              
              <div className="p-5 border-b border-border/40 bg-card/30 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <Database className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-sm font-semibold tracking-wide">Live Evidence Stream (ECCL)</h2>
                  {ecclData?.count !== undefined && (
                    <span className="ml-2 text-[10px] font-mono text-muted-foreground px-2 py-0.5 rounded-full bg-muted/40 border border-border/50">
                      {ecclData.count} total
                    </span>
                  )}
                </div>
                {ecclFetching && <RefreshCw className="w-3 h-3 animate-spin text-muted-foreground" />}
              </div>
              
              <div className="flex-1 overflow-y-auto">
                {ecclLoading ? (
                  <div className="p-8 flex flex-col items-center justify-center text-muted-foreground h-full gap-3">
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span className="text-xs">Streaming ledger events...</span>
                  </div>
                ) : ecclError || !ecclData ? (
                  <div className="p-8 flex items-center justify-center text-red-400 text-xs gap-2 h-full">
                    <AlertTriangle className="w-4 h-4" /> Evidence ledger unavailable.
                  </div>
                ) : !ecclData.events || ecclData.events.length === 0 ? (
                  <div className="p-8 text-center text-sm text-muted-foreground italic h-full flex items-center justify-center">
                    No recent evidence events recorded.
                  </div>
                ) : (
                  <div className="divide-y divide-border/40">
                    {ecclData.events.map((evt, i) => (
                      <div key={evt.id || i} className="p-5 hover:bg-muted/10 transition-colors flex gap-5 group">
                        <div className="flex flex-col items-center pt-0.5 shrink-0">
                          <div className="w-8 h-8 rounded-full border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-center text-[9px] font-mono font-bold text-emerald-400">
                            {evt.chain_seq}
                          </div>
                          {i < ecclData.events.length - 1 && <div className="w-px flex-1 bg-border/40 mt-3 min-h-[1.5rem]" />}
                        </div>
                        
                        <div className="flex-1 min-w-0 pb-2">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                                <Badge variant="outline" className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${EVENT_TYPE_BADGE[evt.event_type] ?? 'bg-muted/20 text-muted-foreground border-border/40'}`}>
                                  {evt.event_type.replace(/_/g, ' ')}
                                </Badge>
                                <span className="text-[10px] font-mono font-bold text-foreground">{evt.control_id}</span>
                                <ChevronRight className="w-3 h-3 text-muted-foreground/30" />
                                <span className="text-[10px] font-mono text-muted-foreground">{evt.framework_id}</span>
                              </div>
                              <p className="text-sm font-medium leading-snug text-foreground/90">{evt.artifact_name}</p>
                            </div>
                            <div className="text-[10px] font-mono text-muted-foreground whitespace-nowrap text-left sm:text-right shrink-0 bg-background/50 px-2 py-1 rounded border border-border/40">
                              <div className="text-foreground/80 font-bold">{new Date(evt.collected_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div>
                              <div className="opacity-60">{new Date(evt.collected_at).toLocaleDateString()}</div>
                              <div className="mt-1 pt-1 border-t border-border/40">{evt.collected_by}</div>
                            </div>
                          </div>
                          
                          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[9px] font-mono bg-muted/20 p-2.5 rounded-lg border border-border/40">
                            {evt.crta_receipt && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-muted-foreground">CRTA:</span>
                                <span className="text-sky-400 font-bold">{evt.crta_receipt}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-1.5 group-hover:opacity-100 transition-opacity">
                              <span className="text-muted-foreground">Chain Hash:</span>
                              <span className="text-emerald-400/80" title={evt.chain_hash}>
                                {evt.chain_hash.slice(0, 12)}...
                              </span>
                            </div>
                            {evt.prev_hash && evt.prev_hash !== 'GENESIS' && (
                              <div className="flex items-center gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
                                <span className="text-muted-foreground">Prev Hash:</span>
                                <span title={evt.prev_hash}>{evt.prev_hash.slice(0, 12)}...</span>
                              </div>
                            )}
                            {evt.prev_hash === 'GENESIS' && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-emerald-400/60 flex items-center gap-1">⊕ GENESIS</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
