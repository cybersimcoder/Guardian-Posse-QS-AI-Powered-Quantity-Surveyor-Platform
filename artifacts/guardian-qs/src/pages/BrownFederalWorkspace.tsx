import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import {
  ShieldCheck, AlertTriangle, CheckCircle2, Clock,
  Activity, Server, ChevronRight, RefreshCw, Lock,
  Network, XCircle, Monitor, X, Download
} from 'lucide-react';
import { getApiBase } from '@/lib/api';
import { useAuth } from '@/lib/authContext';

interface WorkspaceBrand {
  slug: string;
  name: string;
  abbrev: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  logoSvg?: string;
}

interface SourcePosture {
  firewallEnabled?: boolean;
  peerCount?: number;
  processCount?: number;
  adminCount?: number;
}

interface Source {
  id: string;
  label: string;
  sourceType: 'desktop' | 'cloud-edge' | 'cloud-relay' | 'cloud-hub';
  status: 'online' | 'stale' | 'offline' | 'unknown';
  lastSeen: string | null;
  platform?: string;
  role?: string;
  posture?: SourcePosture;
}

interface TelemetryEvent {
  id: string;
  sourceId: string;
  sourceLabel: string;
  sourceType: 'desktop' | 'cloud-edge' | 'cloud-relay' | 'cloud-hub';
  eventType: string;
  receivedAt: string;
  accepted: boolean;
  verificationStatus: 'verified' | 'legacy' | 'failed';
  receiptHash?: string;
  epochSequence?: number;
  summary: string;
  payload: Record<string, unknown>;
}

interface TelemetrySummary {
  sourceCount: number;
  onlineCount: number;
  staleCount: number;
  verifiedEventCount: number;
  legacyEventCount: number;
  newestEventAt: string | null;
}

interface TelemetryError {
  source: 'desktop' | 'cloud';
  message: string;
}

interface TelemetryResponse {
  workspace: WorkspaceBrand;
  summary: TelemetrySummary;
  sources: Source[];
  events: TelemetryEvent[];
  errors: TelemetryError[];
}

type DesktopAgentState = 'online' | 'stale' | 'offline' | 'unavailable' | 'not-enrolled' | 'not-ready';

interface DesktopStatusNode {
  source: {
    nodeId: string;
    hostname?: string | null;
    platform?: string | null;
  };
  state: DesktopAgentState;
  freshness: { lastAcceptedReceiptAt: string | null };
}

interface DesktopStatusResponse {
  format: 'white-label-desktop-status/v1';
  nodes: DesktopStatusNode[];
}

const desktopStateLabel: Record<DesktopAgentState, string> = {
  online: 'Live / verified',
  stale: 'Stale',
  offline: 'Offline',
  unavailable: 'Unavailable',
  'not-enrolled': 'Not enrolled',
  'not-ready': 'Not ready',
};

function BfsLogo({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="chrome" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D4DDE8" />
          <stop offset="40%" stopColor="#8BA0B8" />
          <stop offset="100%" stopColor="#4A6280" />
        </linearGradient>
        <linearGradient id="blueSide" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2680E8" />
          <stop offset="100%" stopColor="#0F4FA0" />
        </linearGradient>
        <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C0CEDD" />
          <stop offset="50%" stopColor="#6A8AAE" />
          <stop offset="100%" stopColor="#1A6FD6" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="56" stroke="url(#ring)" strokeWidth="5" fill="none" />
      <path d="M60 12 A48 48 0 0 0 60 108 Z" fill="url(#chrome)" />
      <path d="M60 12 A48 48 0 0 1 60 108 Z" fill="url(#blueSide)" />
      <text x="34" y="74" fontSize="40" fontWeight="900" fill="#0A1628" fontFamily="Arial, sans-serif">B</text>
      <text x="64" y="74" fontSize="40" fontWeight="900" fill="#E8F0FA" fontFamily="Arial, sans-serif">F</text>
      <line x1="60" y1="12" x2="60" y2="108" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
    </svg>
  );
}

function WorkspaceLogo({ svg, size = 48 }: { svg?: string; size?: number }) {
  if (!svg) return <BfsLogo size={size} />;
  return (
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      alt=""
      width={size}
      height={size}
      className="object-contain"
      aria-hidden="true"
    />
  );
}

function formatTime(isoString: string | null) {
  if (!isoString) return '--:--:--';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '--:--:--';
    return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '--:--:--';
  }
}

function sourceTypeLabel(sourceType: Source['sourceType']) {
  switch (sourceType) {
    case 'desktop': return 'Sovereign Desktop Agent';
    case 'cloud-relay': return 'Cloud Relay';
    case 'cloud-hub': return 'Cloud Hub';
    default: return 'Cloud Edge';
  }
}

type CardState = 'loading' | 'error' | 'empty' | 'active';

function IndicatorCard({ 
  title, state, value, subtitle, errorMsg, emptyMsg, emptySub, icon: Icon, alertLevel, testId 
}: { 
  title: string;
  state: CardState;
  value?: string | number;
  subtitle?: string;
  errorMsg?: string;
  emptyMsg?: string;
  emptySub?: string;
  icon: React.ElementType;
  alertLevel: 'good' | 'warning' | 'critical' | 'neutral';
  testId: string;
}) {
  const isError = state === 'error';
  const isEmpty = state === 'empty';
  const isLoading = state === 'loading';

  let colorClass = 'text-white';
  let borderClass = 'border-[#1A6FD6]/15';
  let bgClass = 'bg-[#0A1628]/60';
  let iconColor = 'text-[#1A6FD6]';

  if (isError) {
    colorClass = 'text-red-400';
    borderClass = 'border-red-500/20';
    bgClass = 'bg-red-500/5';
    iconColor = 'text-red-400';
  } else if (alertLevel === 'warning') {
    colorClass = 'text-amber-400';
    borderClass = 'border-amber-500/20';
    bgClass = 'bg-amber-500/5';
    iconColor = 'text-amber-400';
  } else if (alertLevel === 'critical') {
    colorClass = 'text-red-400';
    borderClass = 'border-red-500/30';
    bgClass = 'bg-red-500/10';
    iconColor = 'text-red-400';
  } else if (alertLevel === 'good') {
    colorClass = 'text-emerald-400';
  }

  return (
    <div data-testid={testId} className={`rounded-xl p-5 border shadow-lg backdrop-blur-sm transition-all duration-300 ${bgClass} ${borderClass}`}>
       <div className="flex justify-between items-start mb-4">
         <div className={`w-10 h-10 rounded-lg bg-[#050D1A]/50 border border-white/5 flex items-center justify-center`}>
           <Icon className={`w-5 h-5 ${iconColor}`} />
         </div>
         {isLoading && <div className="w-2 h-2 rounded-full bg-[#1A6FD6] animate-pulse" title="Loading..." />}
         {!isLoading && isError && <span className="text-[10px] uppercase font-bold text-red-400 tracking-wider">UNAVAILABLE</span>}
       </div>
       <h4 className="text-[#7A9ABE] text-xs font-semibold uppercase tracking-wider mb-1">{title}</h4>
       
       {isLoading && (
         <div className="h-8 flex items-center">
           <div className="h-5 bg-[#1A6FD6]/10 w-24 rounded animate-pulse" />
         </div>
       )}
       {isError && (
         <>
           <p className="text-xl font-bfs-serif font-bold text-red-400 mb-1">Source Error</p>
           <p className="text-xs text-red-400/70 truncate" title={errorMsg}>{errorMsg || 'Connection failed'}</p>
         </>
       )}
       {isEmpty && (
         <>
           <p className="text-xl font-bfs-serif font-bold text-[#5A7EA8] mb-1">{emptyMsg || 'No Data'}</p>
           <p className="text-xs text-[#5A7EA8]">{emptySub || 'Awaiting transmission'}</p>
         </>
       )}
       {state === 'active' && (
         <>
           <p className={`text-2xl font-bfs-serif font-bold ${colorClass} mb-1`}>{value}</p>
           <p className="text-xs text-[#5A7EA8] font-medium">{subtitle}</p>
         </>
       )}
    </div>
  );
}

function useBrownFederalWorkspaceMetadata() {
  useEffect(() => {
    const PAGE_TITLE = 'Brown Federal Services | Connected Workspace';
    const PAGE_DESCRIPTION = 'Authenticated executive overview of connected telemetry, receipt status, and operational attention.';
    const previousTitle = document.title;
    document.title = PAGE_TITLE;

    const metadata = [
      ['meta[name="description"]', PAGE_DESCRIPTION],
      ['meta[name="theme-color"]', '#050D1A'],
      ['meta[property="og:title"]', PAGE_TITLE],
      ['meta[property="og:description"]', PAGE_DESCRIPTION],
      ['meta[property="og:site_name"]', 'Brown Federal Services'],
      ['meta[property="og:url"]', `${window.location.origin}/brown-federal-workspace`],
      ['meta[name="twitter:title"]', PAGE_TITLE],
      ['meta[name="twitter:description"]', PAGE_DESCRIPTION],
    ] as const;

    const previousMetadata = metadata.map(([selector, content]) => {
      const element = document.querySelector<HTMLMetaElement>(selector);
      const previousContent = element?.content;
      if (element) element.content = content;
      return { element, previousContent };
    });

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const previousCanonical = canonical?.href;
    if (canonical) canonical.href = `${window.location.origin}/brown-federal-workspace`;

    return () => {
      document.title = previousTitle;
      for (const { element, previousContent } of previousMetadata) {
        if (element && previousContent !== undefined) element.content = previousContent;
      }
      if (canonical && previousCanonical) canonical.href = previousCanonical;
    };
  }, []);
}

export default function BrownFederalWorkspace() {
  useBrownFederalWorkspaceMetadata();
  const { apiSessionStatus } = useAuth();
  
  const [data, setData] = useState<TelemetryResponse | null>(null);
  const [dataError, setDataError] = useState<Error | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState<string | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [desktopStatus, setDesktopStatus] = useState<DesktopStatusResponse | null>(null);
  const [desktopStatusError, setDesktopStatusError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (apiSessionStatus !== 'ready') return;
    setIsRefreshing(true);

    try {
      const res = await fetch(`${getApiBase()}/api/white-label-workspaces/brown-federal-services/telemetry?limit=40`, {
        credentials: 'include'
      });

      if (res.status === 401 || res.status === 403) {
        throw new Error('Workspace access is unavailable for this signed-in account.');
      }

      if (!res.ok) {
        throw new Error(`Telemetry Source HTTP ${res.status}`);
      }

      const body = await res.json() as TelemetryResponse;
      setData(body);
      setDataError(null);
      try {
        const desktopRes = await fetch(`${getApiBase()}/api/white-label-workspaces/brown-federal-services/desktop-status`, {
          credentials: 'include'
        });
        if (desktopRes.ok) {
          const desktopBody = await desktopRes.json() as Partial<DesktopStatusResponse>;
          if (desktopBody.format === 'white-label-desktop-status/v1' && Array.isArray(desktopBody.nodes)) {
            setDesktopStatus(desktopBody as DesktopStatusResponse);
            setDesktopStatusError(null);
          } else {
            setDesktopStatus(null);
            setDesktopStatusError('Desktop status response was not recognized.');
          }
        } else {
          setDesktopStatus(null);
          setDesktopStatusError('Desktop status is temporarily unavailable.');
        }
      } catch {
        setDesktopStatus(null);
        setDesktopStatusError('Desktop status is temporarily unavailable.');
      }
      setLastRefresh(new Date());
    } catch (err) {
      setDataError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setIsRefreshing(false);
    }
  }, [apiSessionStatus]);

  useEffect(() => {
    if (apiSessionStatus === 'error') {
      setDataError(new Error('Secure workspace session unavailable'));
      return;
    }
    if (apiSessionStatus !== 'ready') return;
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [apiSessionStatus, fetchData]);

  const downloadProof = async (eventId: string) => {
    try {
      setIsDownloading(eventId);
      setProofError(null);
      const res = await fetch(`${getApiBase()}/api/white-label-workspaces/brown-federal-services/telemetry/events/${encodeURIComponent(eventId)}/proof`, {
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Receipt proof is currently unavailable.');
      const proofJson = await res.json();

      const blob = new Blob([JSON.stringify(proofJson, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `receipt-proof-${eventId.replace(':', '-')}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setProofError(err instanceof Error ? err.message : 'Receipt proof is currently unavailable.');
    } finally {
      setIsDownloading(null);
    }
  };

  const summary = data?.summary;
  const sources = data?.sources || [];
  const events = data?.events || [];
  const errors = data?.errors || [];

  const onlineCount = summary?.onlineCount || 0;
  const sourceCount = summary?.sourceCount || 0;

  const acceptedReceiptCount = events.filter(event => event.accepted).length;
  const totalPackets = events.length;
  const receiptAcceptancePct = totalPackets > 0 ? Math.round((acceptedReceiptCount / totalPackets) * 100) : 0;

  const attentionSources = sources.filter(s => s.status !== 'online');
  const offlineNodes = sources.filter(s => s.status === 'offline' || s.status === 'unknown');
  const staleNodes = sources.filter(s => s.status === 'stale');
  const flaggedReceipts = events.filter(e => e.verificationStatus === 'failed');
  const totalAttention = attentionSources.length + flaggedReceipts.length + errors.length;

  const freshnessStatus = useMemo(() => {
    if (!summary?.newestEventAt) return { status: 'Unknown', isFresh: false, time: '--:--:--' };
    const d = new Date(summary.newestEventAt);
    if (Number.isNaN(d.getTime())) return { status: 'Invalid Data', isFresh: false, time: '--:--:--' };

    const ageMs = Date.now() - d.getTime();
    const isFresh = ageMs <= 300000;
    return {
      status: isFresh ? 'Fresh' : 'Stale',
      isFresh,
      time: formatTime(summary.newestEventAt)
    };
  }, [summary?.newestEventAt, lastRefresh]);

  const sourcesState: CardState =
    (!data && !dataError) ? 'loading' :
    (!data && dataError) ? 'error' :
    (sourceCount === 0) ? 'empty' : 'active';

  const eventsState: CardState =
    (!data && !dataError) ? 'loading' :
    (!data && dataError) ? 'error' :
    (totalPackets === 0) ? 'empty' : 'active';

  const attentionState: CardState =
    (!data && !dataError) ? 'loading' :
    (!data && dataError) ? 'error' :
    'active';

  const attentionSub: string[] = [];
  if (offlineNodes.length > 0) attentionSub.push(`${offlineNodes.length} offline or awaiting`);
  if (staleNodes.length > 0) attentionSub.push(`${staleNodes.length} stale`);
  if (flaggedReceipts.length > 0) attentionSub.push(`${flaggedReceipts.length} flagged`);
  if (errors.length > 0) attentionSub.push(`${errors.length} source error${errors.length > 1 ? 's' : ''}`);

  const viewReconciliation = useMemo(() => {
    const desktopSources = sources.filter(source => source.sourceType === 'desktop');
    const cloudSources = sources.filter(source => source.sourceType !== 'desktop');
    const desktopEvents = events.filter(event => event.sourceType === 'desktop');
    const cloudEvents = events.filter(event => event.sourceType !== 'desktop');
    const desktopOnline = desktopSources.filter(source => source.status === 'online').length;
    const cloudOnline = cloudSources.filter(source => source.status === 'online').length;
    const hasBothViews = desktopSources.length > 0 && cloudSources.length > 0;
    const bothReporting = desktopEvents.length > 0 && cloudEvents.length > 0;
    const hasAttention = attentionSources.length > 0 || flaggedReceipts.length > 0 || errors.length > 0;

    let reconciliation = 'Awaiting both views';
    let reconciliationDetail = 'Assign and connect both a Local Sovereign Operator Agent inside Sovereign Desktop Agent and a cloud or Pi source.';
    let reconciliationTone: 'good' | 'warning' | 'neutral' = 'neutral';
    if (hasBothViews && bothReporting && !hasAttention) {
      reconciliation = 'Views reporting';
      reconciliationDetail = 'Inside and outside sources are both current. This confirms reporting coverage, not content equivalence.';
      reconciliationTone = 'good';
    } else if (hasBothViews && bothReporting) {
      reconciliation = 'Review required';
      reconciliationDetail = 'Both views are reporting, but freshness, connectivity, or receipt posture needs attention.';
      reconciliationTone = 'warning';
    } else if (hasBothViews) {
      reconciliation = 'Partially reporting';
      reconciliationDetail = 'Both views are assigned, but one side has not produced recent activity.';
      reconciliationTone = 'warning';
    }

    return {
      desktopSources,
      cloudSources,
      desktopEvents,
      cloudEvents,
      desktopOnline,
      cloudOnline,
      reconciliation,
      reconciliationDetail,
      reconciliationTone,
    };
  }, [attentionSources.length, errors.length, events, flaggedReceipts.length, sources]);

  const fadeUp: Variants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.25, 0.4, 0.25, 1] } },
  };
  const stagger: Variants = { show: { transition: { staggerChildren: 0.08 } } };

  const selectedEvent = events.find(e => e.id === selectedEventId);
  const workspaceStyle = {
    backgroundColor: data?.workspace.backgroundColor ?? '#050D1A',
    '--workspace-primary': data?.workspace.primaryColor ?? '#1A6FD6',
    '--workspace-secondary': data?.workspace.secondaryColor ?? '#C0CEDD',
  } as React.CSSProperties;

  return (
    <div
      className="min-h-screen text-[#E8EDF4] font-sans selection:bg-[#1A6FD6]/30 relative overflow-x-hidden flex flex-col"
      style={workspaceStyle}
    >
      <style>
        {`
          @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&display=swap');
          .font-bfs-serif {
            font-family: 'Playfair Display', Georgia, serif;
          }
          .bfs-scrollbar::-webkit-scrollbar {
            width: 6px;
            height: 6px;
          }
          .bfs-scrollbar::-webkit-scrollbar-track {
            background: transparent;
          }
          .bfs-scrollbar::-webkit-scrollbar-thumb {
            background: rgba(26, 111, 214, 0.2);
            border-radius: 10px;
          }
          .bfs-scrollbar::-webkit-scrollbar-thumb:hover {
            background: rgba(26, 111, 214, 0.4);
          }
        `}
      </style>

      {/* Background grid */}
      <div className="pointer-events-none fixed inset-0 z-0" style={{
        backgroundImage: "radial-gradient(circle, rgba(26,111,214,0.07) 1px, transparent 1px)",
        backgroundSize: "28px 28px",
      }} />

      {/* Navigation */}
      <nav className="border-b border-[#1A6FD6]/15 bg-[#050D1A]/90 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-4">
          <WorkspaceLogo svg={data?.workspace.logoSvg} size={32} />
          <div>
            <p className="text-white font-bold text-xs leading-none tracking-wide">{data?.workspace?.name || 'BROWN FEDERAL'}</p>
            <p className="text-[#5A7EA8] text-[9px] tracking-[0.18em] uppercase mt-0.5">{data?.workspace?.tagline || 'S E R V I C E S'}</p>
          </div>
        </div>
        <a 
          href="/brown-federal-demo" 
          className="text-[#7A9ABE] hover:text-white text-xs font-medium transition-colors flex items-center gap-1.5"
          data-testid="link-demo-exit"
        >
          Exit Workspace <ChevronRight className="w-3.5 h-3.5" />
        </a>
      </nav>

      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-10 relative z-10 flex flex-col gap-10">
        <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-8">
          
          {/* Header */}
          <motion.div variants={fadeUp} className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <h1 className="font-bfs-serif text-3xl sm:text-4xl font-bold text-white mb-2 tracking-tight">
                Where Cybersecurity Meets AI Governance
              </h1>
              <div className="flex flex-wrap items-center gap-2 sm:gap-4 mt-1 mb-2 text-[10px] sm:text-xs font-bold text-[#6A9ED8] uppercase tracking-wider">
                <span className="flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> See Risk</span>
                <ChevronRight className="w-3 h-3 text-[#1A6FD6]/40" />
                <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Prove Controls</span>
                <ChevronRight className="w-3 h-3 text-[#1A6FD6]/40" />
                <span className="flex items-center gap-1.5"><Activity className="w-3.5 h-3.5" /> Govern AI</span>
                <ChevronRight className="w-3 h-3 text-[#1A6FD6]/40" />
                <span className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Install Guardrails</span>
                <ChevronRight className="w-3 h-3 text-[#1A6FD6]/40" />
                <span className="flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Keep Checking</span>
              </div>
              <p className="text-[#7A9ABE] text-sm font-medium flex items-center gap-2">
                <Activity className="w-4 h-4" /> Operational Telemetry & Receipt Ledger
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <div className="flex items-center gap-3 text-xs bg-[#0A1628]/80 backdrop-blur-sm border border-[#1A6FD6]/15 rounded-xl px-4 py-2.5 shadow-lg">
                <div className="flex flex-col">
                  <span className="text-[#5A7EA8] uppercase tracking-wider font-semibold mb-0.5 text-[9px]">Last Sync Attempt</span>
                  <span className="text-[#C0CEDD] font-mono" data-testid="text-last-refresh">
                    {lastRefresh ? formatTime(lastRefresh.toISOString()) : '--:--:--'}
                  </span>
                </div>
                <div className="w-px h-6 bg-[#1A6FD6]/15 mx-1" />
                <button
                  type="button"
                  onClick={fetchData}
                  disabled={isRefreshing}
                  aria-label="Refresh connected telemetry and evidence"
                  data-testid="button-refresh"
                  className="flex items-center gap-2 text-[#1A6FD6] hover:text-[#6A9ED8] transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin motion-reduce:animate-none' : ''}`} />
                  <span className="font-semibold">{isRefreshing ? 'Syncing...' : 'Refresh Now'}</span>
                </button>
              </div>
            </div>
          </motion.div>

          {/* Error Banner if totally failed & no data */}
          {!data && dataError && (
             <motion.div variants={fadeUp} className="bg-red-500/10 border border-red-500/20 rounded-xl p-5 flex items-start gap-4">
               <AlertTriangle className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
               <div>
                 <h3 className="text-red-400 font-bold mb-1">System Unavailable</h3>
                 <p className="text-red-400/80 text-sm">{dataError.message}</p>
               </div>
             </motion.div>
          )}

          {/* Stale data warning */}
          {data && dataError && (
             <motion.div variants={fadeUp} className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 flex items-center gap-3">
               <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
               <span className="text-sm text-amber-400 font-medium">Background sync failed. Displaying stale telemetry data.</span>
             </motion.div>
          )}

          {/* Indicators Grid */}
          <motion.div variants={fadeUp} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <IndicatorCard
              title="Source Availability"
              state={sourcesState}
              value={sourcesState === 'active' ? `${onlineCount} / ${sourceCount}` : undefined}
              subtitle={sourcesState === 'active' ? 'Online approved sources' : undefined}
              errorMsg={dataError?.message}
              emptyMsg="No Sources"
              emptySub="No assigned sources"
              icon={Network}
              alertLevel={sourcesState === 'active' && onlineCount < sourceCount ? 'warning' : 'good'}
              testId="metric-availability"
            />
            <IndicatorCard
              title="Receipt Acceptance"
              state={eventsState}
              value={eventsState === 'active' ? `${receiptAcceptancePct}%` : undefined}
              subtitle={eventsState === 'active' ? `${acceptedReceiptCount} of ${totalPackets} accepted by API` : undefined}
              errorMsg={dataError?.message}
              icon={ShieldCheck}
              alertLevel={eventsState === 'active' && receiptAcceptancePct < 100 ? 'warning' : 'good'}
              testId="metric-receipt-status"
            />
            <IndicatorCard
              title="Telemetry Freshness"
              state={eventsState}
              value={eventsState === 'active' ? freshnessStatus.status : undefined}
              subtitle={eventsState === 'active' ? `Last: ${freshnessStatus.time}` : undefined}
              errorMsg={dataError?.message}
              icon={Clock}
              alertLevel={
                eventsState === 'active'
                  ? (freshnessStatus.isFresh ? 'good' : 'warning')
                  : 'neutral'
              }
              testId="metric-freshness"
            />
            <IndicatorCard
              title="Attention Required"
              state={attentionState}
              value={attentionState === 'active' ? String(totalAttention) : undefined}
              subtitle={attentionState === 'active' ? (attentionSub.length > 0 ? attentionSub.join(', ') : 'All systems normal') : undefined}
              errorMsg="Multiple sources unavailable"
              icon={AlertTriangle}
              alertLevel={
                attentionState === 'active'
                ? (totalAttention > 0 ? 'critical' : 'good')
                : 'neutral'
              }
              testId="metric-attention"
            />
          </motion.div>

          <motion.section
            variants={fadeUp}
            aria-labelledby="reconciliation-heading"
            className="grid grid-cols-1 md:grid-cols-3 gap-5"
          >
            <h2 id="reconciliation-heading" className="sr-only">Inside, outside, and reconciliation views</h2>
            <div
              className="rounded-xl border border-[#1A6FD6]/15 bg-[#0A1628]/80 p-5 shadow-lg"
              data-testid="view-inside"
            >
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#1A6FD6]/15 bg-[#050D1A]">
                  <Monitor className="h-4 w-4 text-[#6A9ED8]" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5A7EA8]">Inside View</p>
                  <h3 className="text-sm font-semibold text-white">Sovereign Desktop Agent</h3>
                </div>
              </div>
              <p className="text-2xl font-bfs-serif font-bold text-white">
                {viewReconciliation.desktopOnline} / {viewReconciliation.desktopSources.length}
              </p>
              <p className="mt-1 text-xs text-[#7A9ABE]">Approved Local Sovereign Operator Agent sources online</p>
              <p className="mt-4 text-[11px] text-[#5A7EA8]">
                {viewReconciliation.desktopEvents.length} recent desktop event{viewReconciliation.desktopEvents.length === 1 ? '' : 's'}
              </p>
            </div>

            <div
              className="rounded-xl border border-[#1A6FD6]/15 bg-[#0A1628]/80 p-5 shadow-lg"
              data-testid="view-outside"
            >
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#1A6FD6]/15 bg-[#050D1A]">
                  <Server className="h-4 w-4 text-[#6A9ED8]" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5A7EA8]">Outside View</p>
                  <h3 className="text-sm font-semibold text-white">Cloud and Pi Systems</h3>
                </div>
              </div>
              <p className="text-2xl font-bfs-serif font-bold text-white">
                {viewReconciliation.cloudOnline} / {viewReconciliation.cloudSources.length}
              </p>
              <p className="mt-1 text-xs text-[#7A9ABE]">Approved cloud or Pi sources online</p>
              <p className="mt-4 text-[11px] text-[#5A7EA8]">
                {viewReconciliation.cloudEvents.length} recent outside event{viewReconciliation.cloudEvents.length === 1 ? '' : 's'}
              </p>
            </div>

            <div
              className={`rounded-xl border p-5 shadow-lg ${
                viewReconciliation.reconciliationTone === 'good'
                  ? 'border-emerald-500/20 bg-emerald-500/5'
                  : viewReconciliation.reconciliationTone === 'warning'
                    ? 'border-amber-500/20 bg-amber-500/5'
                    : 'border-[#1A6FD6]/15 bg-[#0A1628]/80'
              }`}
              data-testid="view-reconciliation"
            >
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#1A6FD6]/15 bg-[#050D1A]">
                  <Network className="h-4 w-4 text-[#6A9ED8]" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5A7EA8]">Reconciliation</p>
                  <h3 className="text-sm font-semibold text-white">Cross-view coverage</h3>
                </div>
              </div>
              <p className={`text-lg font-bfs-serif font-bold ${
                viewReconciliation.reconciliationTone === 'good'
                  ? 'text-emerald-400'
                  : viewReconciliation.reconciliationTone === 'warning'
                    ? 'text-amber-400'
                    : 'text-[#C0CEDD]'
              }`}>
                {viewReconciliation.reconciliation}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#7A9ABE]">
                {viewReconciliation.reconciliationDetail}
              </p>
            </div>
          </motion.section>

          <motion.div variants={fadeUp} className="flex flex-col gap-2">
            <p
              className="text-[11px] leading-relaxed text-[#5A7EA8]"
              data-testid="text-data-provenance"
            >
              Read-only source: approved Local Sovereign Operator Agent inside Sovereign Desktop Agent and cloud/Pi telemetry. “Verified” means an Ed25519 receipt passed enrolled-key, timestamp, sequence, continuity, and replay checks. “Accepted (Legacy)” is retained for compatibility and is not independently cryptographically verified. Unavailable sources are never replaced with simulated data.
            </p>
            <div>
              <a href="/brown-federal-workspace#telemetry-activity" data-testid="link-telemetry" className="text-[#1A6FD6] hover:text-[#6A9ED8] transition-colors text-xs font-medium">Telemetry Activity</a>
            </div>
          </motion.div>

          <motion.section
            variants={fadeUp}
            aria-labelledby="desktop-agent-status-heading"
            data-testid="desktop-agent-status"
            className="rounded-xl border border-[#1A6FD6]/20 bg-[#0A1628]/80 p-5 shadow-lg"
          >
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6A9ED8]">
                  Application-layer status
                </p>
                <h2 id="desktop-agent-status-heading" className="mt-1 text-lg font-semibold text-white">
                  Local Sovereign Operator Agent inside Sovereign Desktop Agent
                </h2>
              </div>
              <span className="text-[10px] uppercase tracking-wider text-[#5A7EA8]">
                GUI running: not asserted
              </span>
            </div>

            {desktopStatusError && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">
                Unavailable — {desktopStatusError} No runtime conclusion can be made.
              </div>
            )}

            {!desktopStatusError && desktopStatus && desktopStatus.nodes.length === 0 && (
              <div className="rounded-lg border border-[#1A6FD6]/15 bg-[#050D1A]/50 p-4 text-sm text-[#7A9ABE]">
                Not enrolled — this workspace has no assigned desktop-agent nodes.
              </div>
            )}

            {!desktopStatusError && desktopStatus && desktopStatus.nodes.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {desktopStatus.nodes.map((node) => (
                  <article key={node.source.nodeId} className="rounded-lg border border-[#1A6FD6]/15 bg-[#050D1A]/55 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {node.source.hostname || node.source.nodeId}
                        </p>
                        <p className="mt-1 text-[11px] text-[#5A7EA8]">
                          {node.source.platform || 'Platform unavailable'}
                        </p>
                      </div>
                      <span className="shrink-0 rounded border border-[#1A6FD6]/25 bg-[#1A6FD6]/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6A9ED8]">
                        {desktopStateLabel[node.state]}
                      </span>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-[#7A9ABE]">
                      {node.freshness.lastAcceptedReceiptAt
                        ? `Last authenticated receipt: ${formatTime(node.freshness.lastAcceptedReceiptAt)}`
                        : 'No authenticated runtime receipt is available.'}
                    </p>
                    <p className="mt-2 text-[10px] leading-relaxed text-[#5A7EA8]">
                      Receipt freshness is evidence of reporting only; it does not prove that a desktop GUI is currently running.
                    </p>
                  </article>
                ))}
              </div>
            )}
          </motion.section>

          {/* Main layout: Sources and Activity */}
          <motion.div variants={fadeUp} className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Sources List */}
            <div className="lg:col-span-1 bg-[#0A1628]/80 backdrop-blur-sm border border-[#1A6FD6]/15 rounded-xl shadow-lg flex flex-col h-[500px]">
              <div className="px-5 py-4 border-b border-[#1A6FD6]/10 bg-[#0F1F3A]/40 rounded-t-xl">
                <h3 className="font-semibold text-sm text-[#E8EDF4] uppercase tracking-wider">Monitored Sources</h3>
              </div>
              <div className="flex-1 overflow-y-auto bfs-scrollbar p-4 flex flex-col gap-3">
                {sourcesState === 'loading' && (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="w-6 h-6 border-2 border-[#1A6FD6]/30 border-t-[#1A6FD6] rounded-full animate-spin" />
                  </div>
                )}
                {sourcesState === 'empty' && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center">
                     <Network className="w-8 h-8 text-[#1A6FD6]/20 mb-3" />
                     <p className="text-[#7A9ABE] text-sm">No assigned sources.</p>
                  </div>
                )}
                {sourcesState === 'active' && sources.map(source => {
                  const isDesktop = source.sourceType === 'desktop';
                  const IconComp = isDesktop ? Monitor : Server;
                   const statusColor = source.status === 'online' ? 'bg-emerald-500' :
                                       source.status === 'stale' ? 'bg-amber-500' :
                                      source.status === 'offline' ? 'bg-red-500' : 'bg-gray-500';

                  return (
                    <div key={source.id} className="flex flex-col p-3 rounded-lg border border-[#1A6FD6]/10 bg-[#050D1A]/60">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <IconComp className="w-5 h-5 text-[#6A9ED8]" />
                          <div className={`absolute -bottom-1 -right-1 w-2.5 h-2.5 rounded-full ${statusColor} border-2 border-[#050D1A]`} />
                        </div>
                        <div className="flex flex-col flex-1 min-w-0">
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-sm font-medium text-[#E8EDF4] truncate">{source.label}</span>
                             <span className="text-[9px] text-[#7A9ABE] uppercase shrink-0">{sourceTypeLabel(source.sourceType)}</span>
                          </div>
                           <div className="flex items-center justify-between gap-2 text-xs text-[#5A7EA8]">
                             <span className="truncate">{source.platform || source.role || 'Awaiting first report'}</span>
                             <span className="shrink-0 font-mono text-[9px]">
                               {source.lastSeen ? formatTime(source.lastSeen) : 'No activity'}
                             </span>
                           </div>
                        </div>
                      </div>
                      {source.posture && (
                         <div className="mt-3 pt-2 border-t border-[#1A6FD6]/10 flex flex-wrap gap-x-4 gap-y-2 text-[10px] text-[#5A7EA8]">
                          {source.posture.firewallEnabled !== undefined && (
                            <span className="flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-[#1A6FD6]" /> FW: {source.posture.firewallEnabled ? 'ON' : 'OFF'}</span>
                          )}
                          {source.posture.peerCount !== undefined && (
                            <span className="flex items-center gap-1"><Network className="w-3 h-3 text-[#1A6FD6]" /> Peers: {source.posture.peerCount}</span>
                          )}
                           {source.posture.processCount !== undefined && (
                             <span>Processes: {source.posture.processCount}</span>
                           )}
                           {source.posture.adminCount !== undefined && (
                             <span>Admins: {source.posture.adminCount}</span>
                           )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Telemetry Activity */}
            <div className="lg:col-span-2 flex flex-col" id="telemetry-activity">
              {errors.length > 0 && (
                <div className="mb-4 px-4 py-3 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center gap-3">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="flex flex-col">
                    <span className="text-xs text-amber-400 font-medium">Partial data unavailable. Some sources failed to synchronize.</span>
                    <span className="text-[10px] text-amber-400/80">{errors.map(e => `${e.source}: ${e.message}`).join(' | ')}</span>
                  </div>
                </div>
              )}

              <div className="bg-[#0A1628]/80 backdrop-blur-sm border border-[#1A6FD6]/15 rounded-xl shadow-lg flex flex-col h-[500px]">
                <div className="px-5 py-4 border-b border-[#1A6FD6]/10 flex items-center justify-between bg-[#0F1F3A]/40 rounded-t-xl">
                  <div className="flex items-center gap-2.5">
                    <Activity className="w-4 h-4 text-[#1A6FD6]" />
                    <h3 className="font-semibold text-sm text-[#E8EDF4] uppercase tracking-wider">Telemetry Activity</h3>
                  </div>
                </div>
                <div className="flex-1 overflow-hidden flex flex-col">
                   {eventsState === 'loading' && (
                     <div className="flex-1 flex items-center justify-center" data-testid="loading-activity">
                       <div className="w-8 h-8 border-2 border-[#1A6FD6]/30 border-t-[#1A6FD6] rounded-full animate-spin" />
                     </div>
                   )}
                   {eventsState === 'error' && (
                     <div className="flex-1 flex flex-col items-center justify-center p-8 text-center" data-testid="error-activity">
                       <div className="w-12 h-12 rounded-full bg-red-500/5 border border-red-500/10 flex items-center justify-center mb-3">
                         <XCircle className="w-6 h-6 text-red-400/60" />
                       </div>
                       <p className="text-red-400 font-medium mb-1">Unable to load activity</p>
                       <p className="text-red-400/70 text-xs">{dataError?.message}</p>
                     </div>
                   )}
                   {eventsState === 'empty' && (
                     <div className="flex-1 flex flex-col items-center justify-center p-8 text-center" data-testid="empty-activity">
                       <div className="w-12 h-12 rounded-full bg-[#1A6FD6]/5 border border-[#1A6FD6]/10 flex items-center justify-center mb-3">
                         <Activity className="w-6 h-6 text-[#1A6FD6]/40" />
                       </div>
                       <p className="text-[#7A9ABE] text-sm">No telemetry packets recorded.</p>
                     </div>
                   )}
                   {eventsState === 'active' && (
                     <div className="flex-1 overflow-auto bfs-scrollbar">
                       <table className="w-full text-left text-sm min-w-[600px] border-collapse">
                         <thead className="sticky top-0 bg-[#0A1628]/95 backdrop-blur z-10 shadow-sm">
                           <tr className="text-[#5A7EA8] border-b border-[#1A6FD6]/20 text-[10px] uppercase tracking-wider">
                             <th className="py-3 px-5 font-semibold w-[120px]">Time (Local)</th>
                             <th className="py-3 px-5 font-semibold">Source</th>
                             <th className="py-3 px-5 font-semibold">Event</th>
                             <th className="py-3 px-5 font-semibold text-right">Status</th>
                           </tr>
                         </thead>
                         <tbody className="divide-y divide-[#1A6FD6]/10">
                           {events.map(event => {
                             return (
                                <tr
                                  key={event.id}
                                 onClick={() => setSelectedEventId(event.id)}
                                  onKeyDown={(keyboardEvent) => {
                                    if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
                                      keyboardEvent.preventDefault();
                                      setSelectedEventId(event.id);
                                    }
                                  }}
                                  tabIndex={0}
                                  role="button"
                                  aria-label={`Inspect ${event.eventType} from ${event.sourceLabel}`}
                                  className="group hover:bg-[#1A6FD6]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1A6FD6] transition-colors cursor-pointer"
                                 data-testid={`row-packet-${event.id}`}
                               >
                                 <td className="py-3 px-5 font-mono text-[11px] text-[#8BA0B8] whitespace-nowrap">
                                   {formatTime(event.receivedAt)}
                                 </td>
                                 <td className="py-3 px-5">
                                   <div className="font-medium text-[#C0CEDD] text-xs">{event.sourceLabel}</div>
                                   <div className="text-[9px] text-[#5A7EA8] uppercase mt-0.5">{event.sourceType}</div>
                                 </td>
                                 <td className="py-3 px-5">
                                   <div className="text-xs font-medium text-[#E8EDF4]">{event.eventType}</div>
                                   <div className="text-[10px] text-[#7A9ABE] mt-0.5 truncate max-w-[200px]" title={event.summary}>{event.summary}</div>
                                 </td>
                                 <td className="py-3 px-5 text-right">
                                    {event.verificationStatus === 'verified' ? (
                                     <span className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                                     </span>
                                    ) : event.verificationStatus === 'legacy' ? (
                                     <span className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Accepted
                                     </span>
                                    ) : (
                                     <span className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                                        <AlertTriangle className="w-3.5 h-3.5" /> Failed
                                     </span>
                                    )}
                                 </td>
                               </tr>
                             );
                           })}
                         </tbody>
                       </table>
                     </div>
                   )}
                </div>
              </div>
            </div>

          </motion.div>
        </motion.div>
      </main>

      {/* Side Panel for Event Details */}
      <AnimatePresence>
        {selectedEvent && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#050D1A]/80 backdrop-blur-sm z-50 lg:hidden"
              onClick={() => setSelectedEventId(null)}
            />
            <motion.div
              initial={{ x: '100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 right-0 w-full sm:w-[450px] bg-[#0A1628] border-l border-[#1A6FD6]/20 shadow-2xl z-50 flex flex-col"
              role="dialog"
              aria-modal="true"
              aria-labelledby="event-inspection-title"
            >
              <div className="flex items-center justify-between p-5 border-b border-[#1A6FD6]/15 bg-[#0F1F3A]/60">
                <h3 id="event-inspection-title" className="font-semibold text-[#E8EDF4]">Event Inspection</h3>
                <button
                  type="button"
                  onClick={() => setSelectedEventId(null)}
                  className="p-1.5 rounded-lg text-[#7A9ABE] hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Close event inspection"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto bfs-scrollbar p-6 flex flex-col gap-6">
                <div>
                  <div className="text-[10px] text-[#5A7EA8] uppercase tracking-wider mb-1.5 font-semibold">Status</div>
                  <div className="bg-[#050D1A] p-3 rounded-lg border border-white/5 inline-block">
                    {selectedEvent.verificationStatus === 'verified' ? (
                       <div>
                         <span className="flex items-center gap-2 text-sm font-bold text-emerald-400"><CheckCircle2 className="w-4 h-4" /> Cryptographically Verified</span>
                         <p className="mt-2 max-w-sm text-[11px] leading-relaxed text-[#7A9ABE]">The signed receipt can be checked independently with its exported canonical payload and enrolled public key.</p>
                       </div>
                    ) : selectedEvent.verificationStatus === 'legacy' ? (
                       <div>
                         <span className="flex items-center gap-2 text-sm font-bold text-sky-400"><CheckCircle2 className="w-4 h-4" /> Accepted (Legacy)</span>
                         <p className="mt-2 max-w-sm text-[11px] leading-relaxed text-[#7A9ABE]">Accepted for compatibility. This event does not carry an independently verifiable enrolled-key signature.</p>
                       </div>
                    ) : (
                      <span className="flex items-center gap-2 text-sm font-bold text-amber-400"><AlertTriangle className="w-4 h-4" /> Verification Failed</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[10px] text-[#5A7EA8] uppercase tracking-wider mb-1 font-semibold">Time Received</div>
                    <div className="text-xs font-mono text-[#E8EDF4]">{new Date(selectedEvent.receivedAt).toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#5A7EA8] uppercase tracking-wider mb-1 font-semibold">Sequence Epoch</div>
                    <div className="text-xs font-mono text-[#E8EDF4]">{selectedEvent.epochSequence ?? 'N/A'}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[10px] text-[#5A7EA8] uppercase tracking-wider mb-1 font-semibold">Source</div>
                    <div className="text-sm text-[#E8EDF4] font-medium">{selectedEvent.sourceLabel}</div>
                    <div className="text-[10px] text-[#7A9ABE] uppercase mt-0.5">{selectedEvent.sourceType}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#5A7EA8] uppercase tracking-wider mb-1 font-semibold">Event Type</div>
                    <div className="text-sm text-[#E8EDF4] font-medium">{selectedEvent.eventType}</div>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-[#5A7EA8] uppercase tracking-wider mb-1 font-semibold">Summary</div>
                  <div className="text-sm text-[#C0CEDD] leading-relaxed bg-[#050D1A] p-3 rounded-lg border border-white/5">{selectedEvent.summary}</div>
                </div>

                {selectedEvent.receiptHash && (
                  <div>
                    <div className="text-[10px] text-[#5A7EA8] uppercase tracking-wider mb-1 font-semibold">Receipt Hash</div>
                    <div className="text-[11px] font-mono text-[#8BA0B8] break-all bg-[#050D1A] p-3 rounded-lg border border-white/5">{selectedEvent.receiptHash}</div>
                  </div>
                )}

                <div className="flex-1">
                  <div className="text-[10px] text-[#5A7EA8] uppercase tracking-wider mb-2 font-semibold">Raw Payload</div>
                  <pre className="text-[11px] font-mono text-[#8BA0B8] bg-[#050D1A] p-4 rounded-xl border border-white/5 overflow-x-auto whitespace-pre-wrap leading-relaxed shadow-inner">
                    {JSON.stringify(selectedEvent.payload, null, 2)}
                  </pre>
                </div>
              </div>

              <div className="p-5 border-t border-[#1A6FD6]/15 bg-[#0A1628]">
                {proofError && (
                  <p className="mb-3 text-center text-xs text-red-400" role="alert">{proofError}</p>
                )}
                <button
                  type="button"
                  onClick={() => downloadProof(selectedEvent.id)}
                  disabled={isDownloading === selectedEvent.id}
                  className="w-full flex items-center justify-center gap-2 bg-[#1A6FD6] hover:bg-[#2680E8] text-white py-3 px-4 rounded-xl font-medium transition-colors shadow-lg shadow-[#1A6FD6]/20 disabled:opacity-50 disabled:shadow-none"
                  data-testid="button-export-proof"
                >
                  {isDownloading === selectedEvent.id ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
                  Export Receipt Proof
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
  );
}
