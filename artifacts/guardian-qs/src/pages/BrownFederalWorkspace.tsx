import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { motion, type Variants } from 'framer-motion';
import { 
  ShieldCheck, AlertTriangle, CheckCircle2, Clock, 
  Activity, Server, ChevronRight, RefreshCw, 
  Network, XCircle, Database, ArrowRight
} from 'lucide-react';
import { getApiBase } from '@/lib/api';
import { useAuth } from '@/lib/authContext';

// ── Types ──────────────────────────────────────────────────────────────────

interface TelemetryNode {
  node_id: string;
  role: 'field' | 'relay' | 'hub';
  label: string;
  status: 'online' | 'offline' | 'unknown';
  last_seen: string | null;
  ip_address: string | null;
}

interface TelemetryPacket {
  id: number;
  node_id: string;
  epoch_seq: number | string;
  payload: Record<string, unknown>;
  crta_hash: string;
  verified: boolean;
  accepted?: boolean;
  crypto_status?: 'verified' | 'legacy' | 'failed';
  received_at: string;
}

interface NodesResponse {
  nodes: TelemetryNode[];
  subscribers?: number;
}

interface PacketsResponse {
  packets: TelemetryPacket[];
}

// ── Metadata Hook ──────────────────────────────────────────────────────────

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

// ── Components ─────────────────────────────────────────────────────────────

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

function formatTime(isoString: string) {
  if (!isoString) return '--:--:--';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '--:--:--';
    return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '--:--:--';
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

// ── Main Page Component ────────────────────────────────────────────────────

export default function BrownFederalWorkspace() {
  useBrownFederalWorkspaceMetadata();
  const { apiSessionStatus } = useAuth();
  
  const [data, setData] = useState<{
    nodes: TelemetryNode[] | null;
    packets: TelemetryPacket[] | null;
    nodesError: Error | null;
    packetsError: Error | null;
    lastRefresh: Date | null;
  }>({
    nodes: null,
    packets: null,
    nodesError: null,
    packetsError: null,
    lastRefresh: null,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    if (apiSessionStatus !== 'ready') return;
    setIsRefreshing(true);
    
    const apiBase = getApiBase();
    
    const [nodesRes, packetsRes] = await Promise.allSettled([
      fetch(`${apiBase}/api/telemetry/nodes`, { credentials: 'include' }).then(async r => {
        if (!r.ok) throw new Error(`Node Source HTTP ${r.status}`);
        const body = await r.json() as NodesResponse;
        if (!Array.isArray(body.nodes)) throw new Error('Node Source returned an invalid response');
        return body;
      }),
      fetch(`${apiBase}/api/telemetry/packets?limit=24`, { credentials: 'include' }).then(async r => {
        if (!r.ok) throw new Error(`Telemetry Source HTTP ${r.status}`);
        const body = await r.json() as PacketsResponse;
        if (!Array.isArray(body.packets)) throw new Error('Telemetry Source returned an invalid response');
        return body;
      })
    ]);

    setData(prev => {
      return {
        nodes: nodesRes.status === 'fulfilled' ? nodesRes.value.nodes : prev.nodes,
        packets: packetsRes.status === 'fulfilled' ? packetsRes.value.packets : prev.packets,
        nodesError: nodesRes.status === 'rejected' ? nodesRes.reason : null,
        packetsError: packetsRes.status === 'rejected' ? packetsRes.reason : null,
        lastRefresh: new Date(),
      };
    });
    
    setIsRefreshing(false);
  }, [apiSessionStatus]);

  useEffect(() => {
    if (apiSessionStatus === 'error') {
      setData({
        nodes: null,
        packets: null,
        nodesError: new Error('Secure workspace session unavailable'),
        packetsError: new Error('Secure workspace session unavailable'),
        lastRefresh: new Date(),
      });
      return;
    }
    if (apiSessionStatus !== 'ready') return;
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [apiSessionStatus, fetchData]);

  // Derived Metrics
  const activeNodes = useMemo(() => {
    if (!data.nodes) return [];
    // Only count field and relay units as connected edge units. The hub alone means 0 edge nodes.
    return data.nodes.filter(n => n.role === 'field' || n.role === 'relay');
  }, [data.nodes]);

  const offlineNodes = useMemo(() => {
    return activeNodes.filter(n => n.status === 'offline' || n.status === 'unknown');
  }, [activeNodes]);

  const onlineCount = activeNodes.filter(n => n.status === 'online').length;
  const totalCount = activeNodes.length;

  const acceptedReceiptCount = data.packets?.filter(p => p.accepted ?? p.verified).length || 0;
  const totalPackets = data.packets?.length || 0;
  const receiptAcceptancePct = totalPackets > 0 ? Math.round((acceptedReceiptCount / totalPackets) * 100) : 0;

  const flaggedReceipts = useMemo(() => {
    return data.packets?.filter(p => !(p.accepted ?? p.verified)) || [];
  }, [data.packets]);

  const newestPacket = useMemo(() => {
    let latest: TelemetryPacket | null = null;
    let latestMs = Number.NEGATIVE_INFINITY;
    for (const packet of data.packets ?? []) {
      const receivedMs = new Date(packet.received_at).getTime();
      if (!Number.isNaN(receivedMs) && receivedMs > latestMs) {
        latest = packet;
        latestMs = receivedMs;
      }
    }
    return latest;
  }, [data.packets]);

  const freshnessStatus = useMemo(() => {
    if (!newestPacket || !newestPacket.received_at) return { status: 'Unknown', isFresh: false, time: '--:--:--' };
    const d = new Date(newestPacket.received_at);
    if (Number.isNaN(d.getTime())) return { status: 'Invalid Data', isFresh: false, time: '--:--:--' };
    
    const ageMs = Date.now() - d.getTime();
    const isFresh = ageMs <= 300000; // 5 minutes
    return {
      status: isFresh ? 'Fresh' : 'Stale',
      isFresh,
      time: formatTime(newestPacket.received_at)
    };
  }, [newestPacket, data.lastRefresh]); // re-evaluate when refresh fires

  // View States
  const nodesState: CardState = 
    (!data.nodes && !data.nodesError) ? 'loading' :
    (!data.nodes && data.nodesError) ? 'error' :
    (activeNodes.length === 0) ? 'empty' : 'active';

  const packetsState: CardState = 
    (!data.packets && !data.packetsError) ? 'loading' :
    (!data.packets && data.packetsError) ? 'error' :
    ((data.packets?.length ?? 0) === 0) ? 'empty' : 'active';

  const attentionState: CardState = 
    (!data.nodes && !data.packets && !data.nodesError && !data.packetsError) ? 'loading' :
    (!data.nodes && !data.packets && (data.nodesError || data.packetsError)) ? 'error' :
    'active';

  const errorCount = (data.nodesError ? 1 : 0) + (data.packetsError ? 1 : 0);
  const totalAttention = offlineNodes.length + flaggedReceipts.length + errorCount;
  
  const attentionSub: string[] = [];
  if (offlineNodes.length > 0) attentionSub.push(`${offlineNodes.length} offline`);
  if (flaggedReceipts.length > 0) attentionSub.push(`${flaggedReceipts.length} flagged receipt${flaggedReceipts.length > 1 ? 's' : ''}`);
  if (errorCount > 0) attentionSub.push(`${errorCount} source error${errorCount > 1 ? 's' : ''}`);
  
  const fadeUp: Variants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.25, 0.4, 0.25, 1] } },
  };
  const stagger: Variants = { show: { transition: { staggerChildren: 0.08 } } };

  return (
    <div className="min-h-screen bg-[#050D1A] text-[#E8EDF4] font-sans selection:bg-[#1A6FD6]/30 relative overflow-x-hidden flex flex-col">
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
      <nav className="border-b border-[#1A6FD6]/15 bg-[#050D1A]/90 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <BfsLogo size={32} />
          <div>
            <p className="text-white font-bold text-xs leading-none tracking-wide">BROWN FEDERAL</p>
            <p className="text-[#5A7EA8] text-[9px] tracking-[0.18em] uppercase mt-0.5">S E R V I C E S</p>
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

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-10 relative z-10">
        <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-10">
          
          {/* Header */}
          <motion.div variants={fadeUp} className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <h1 className="font-bfs-serif text-3xl sm:text-4xl font-bold text-white mb-2 tracking-tight">
                Connected Workspace
              </h1>
              <p className="text-[#7A9ABE] text-sm font-medium flex items-center gap-2">
                <Activity className="w-4 h-4" /> Operational Telemetry & Receipt Ledger
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <div className="flex items-center gap-3 text-xs bg-[#0A1628]/80 backdrop-blur-sm border border-[#1A6FD6]/15 rounded-xl px-4 py-2.5 shadow-lg">
                <div className="flex flex-col">
                  <span className="text-[#5A7EA8] uppercase tracking-wider font-semibold mb-0.5 text-[9px]">Last Sync Attempt</span>
                  <span className="text-[#C0CEDD] font-mono" data-testid="text-last-refresh">
                    {data.lastRefresh ? formatTime(data.lastRefresh.toISOString()) : '--:--:--'}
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

          <motion.p
            variants={fadeUp}
            className="-mt-6 text-[11px] leading-relaxed text-[#5A7EA8]"
            data-testid="text-data-provenance"
          >
            Read-only source: connected telemetry nodes and API receipts. Receipt status reflects server acceptance, not independent cryptographic or hash-chain validation. This summary refreshes every 30 seconds; unavailable sources are never replaced with simulated data.
          </motion.p>

          {/* Indicators Grid */}
          <motion.div variants={fadeUp} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <IndicatorCard
              title="Node Availability"
              state={nodesState}
              value={nodesState === 'active' ? `${onlineCount} / ${totalCount}` : undefined}
              subtitle={nodesState === 'active' ? "Online field/relay units" : undefined}
              errorMsg={data.nodesError?.message}
              emptyMsg="No Edge Nodes"
              emptySub="No field or relay units connected"
              icon={Network}
              alertLevel={nodesState === 'active' && onlineCount < totalCount ? 'warning' : 'good'}
              testId="metric-availability"
            />
            <IndicatorCard
              title="Receipt Acceptance"
              state={packetsState}
              value={packetsState === 'active' ? `${receiptAcceptancePct}%` : undefined}
              subtitle={packetsState === 'active' ? `${acceptedReceiptCount} of ${totalPackets} accepted by API` : undefined}
              errorMsg={data.packetsError?.message}
              icon={ShieldCheck}
              alertLevel={packetsState === 'active' && receiptAcceptancePct < 100 ? 'warning' : 'good'}
              testId="metric-receipt-status"
            />
            <IndicatorCard
              title="Telemetry Freshness"
              state={packetsState}
              value={packetsState === 'active' ? freshnessStatus.status : undefined}
              subtitle={packetsState === 'active' ? `Last: ${freshnessStatus.time}` : undefined}
              errorMsg={data.packetsError?.message}
              icon={Clock}
              alertLevel={
                packetsState === 'active' 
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

          {/* Main Activity View */}
          <motion.div variants={fadeUp} className="flex flex-col">
            {/* Outage / Stale Banners */}
            {data.nodesError && (
              <div className="mb-4 px-4 py-3 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-xs text-amber-400 font-medium">
                  {data.nodes 
                    ? "Node index sync failed. Displaying stale node status." 
                    : "Node index is unavailable. Showing raw telemetry evidence without enriched source details."}
                </span>
              </div>
            )}
            {data.packetsError && (
              <div className="mb-4 px-4 py-3 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-xs text-amber-400 font-medium">
                  {data.packets 
                    ? "Telemetry stream sync failed. Displaying stale activity data." 
                    : "Telemetry stream is unavailable. Operational node status is up to date, but recent activity cannot be displayed."}
                </span>
              </div>
            )}

            <div className="bg-[#0A1628]/80 backdrop-blur-sm border border-[#1A6FD6]/15 rounded-xl shadow-lg flex flex-col h-[400px]">
              <div className="px-5 py-4 border-b border-[#1A6FD6]/10 flex items-center justify-between bg-[#0F1F3A]/40 rounded-t-xl">
                <div className="flex items-center gap-2.5">
                  <Server className="w-4 h-4 text-[#1A6FD6]" />
                  <h3 className="font-semibold text-sm text-[#E8EDF4] uppercase tracking-wider">Recent Telemetry Activity</h3>
                </div>
              </div>
              <div className="flex-1 overflow-hidden flex flex-col">
                 {packetsState === 'loading' && (
                   <div className="flex-1 flex items-center justify-center" data-testid="loading-activity">
                     <div className="w-8 h-8 border-2 border-[#1A6FD6]/30 border-t-[#1A6FD6] rounded-full animate-spin" />
                   </div>
                 )}
                 {packetsState === 'error' && (
                   <div className="flex-1 flex flex-col items-center justify-center p-8 text-center" data-testid="error-activity">
                     <div className="w-12 h-12 rounded-full bg-red-500/5 border border-red-500/10 flex items-center justify-center mb-3">
                       <XCircle className="w-6 h-6 text-red-400/60" />
                     </div>
                     <p className="text-red-400 font-medium mb-1">Unable to load activity</p>
                     <p className="text-red-400/70 text-xs">{data.packetsError?.message}</p>
                   </div>
                 )}
                 {packetsState === 'empty' && (
                   <div className="flex-1 flex flex-col items-center justify-center p-8 text-center" data-testid="empty-activity">
                     <div className="w-12 h-12 rounded-full bg-[#1A6FD6]/5 border border-[#1A6FD6]/10 flex items-center justify-center mb-3">
                       <Activity className="w-6 h-6 text-[#1A6FD6]/40" />
                     </div>
                     <p className="text-[#7A9ABE] text-sm">No telemetry packets recorded.</p>
                   </div>
                 )}
                 {packetsState === 'active' && data.packets && (
                   <div className="flex-1 overflow-auto bfs-scrollbar">
                     <table className="w-full text-left text-sm min-w-[600px] border-collapse">
                       <thead className="sticky top-0 bg-[#0A1628]/95 backdrop-blur z-10 shadow-sm">
                         <tr className="text-[#5A7EA8] border-b border-[#1A6FD6]/20 text-[11px] uppercase tracking-wider">
                           <th className="py-3 px-5 font-semibold w-[140px]">Time (Local)</th>
                           <th className="py-3 px-5 font-semibold">Source Node</th>
                            <th className="py-3 px-5 font-semibold">Receipt Reference</th>
                            <th className="py-3 px-5 font-semibold text-right">API Status</th>
                         </tr>
                       </thead>
                       <tbody className="divide-y divide-[#1A6FD6]/10">
                         {data.packets.map(p => {
                           const node = data.nodes?.find(n => n.node_id === p.node_id);
                           const isAccepted = p.accepted ?? p.verified;
                           const isCryptographicallyVerified = p.crypto_status === 'verified';
                           return (
                             <tr key={p.id} className="group hover:bg-[#1A6FD6]/5 transition-colors" data-testid={`row-packet-${p.id}`}>
                               <td className="py-3 px-5 font-mono text-[11px] text-[#8BA0B8] whitespace-nowrap">
                                 {formatTime(p.received_at)}
                               </td>
                               <td className="py-3 px-5">
                                 <div className="flex items-center gap-2">
                                   <span className="font-medium text-[#C0CEDD]">{node ? node.label : p.node_id}</span>
                                   {node && (
                                     <span 
                                       className={`w-1.5 h-1.5 rounded-full ${node.status === 'online' ? 'bg-emerald-400' : node.status === 'offline' ? 'bg-red-400' : 'bg-amber-400'}`} 
                                       title={node.status} 
                                     />
                                   )}
                                 </div>
                                 <div className="text-[10px] text-[#5A7EA8] uppercase mt-0.5">{node ? node.role : 'Unknown Source'}</div>
                               </td>
                               <td className="py-3 px-5">
                                 <div className="flex items-center gap-1.5">
                                    <Database className="w-3 h-3 text-[#5A7EA8]" />
                                   <span className="font-mono text-[11px] text-[#8BA0B8] truncate max-w-[140px]" title={p.crta_hash}>
                                     {p.crta_hash || 'N/A'}
                                   </span>
                                 </div>
                               </td>
                               <td className="py-3 px-5 text-right">
                                  {isCryptographicallyVerified ? (
                                   <span className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Verified (Ed25519)
                                   </span>
                                ) : isAccepted ? (
                                   <span className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Accepted (Legacy)
                                   </span>
                                 ) : (
                                   <span className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                                      <AlertTriangle className="w-3.5 h-3.5" /> Flagged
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
          </motion.div>

          {/* Specialist Tools Destinations */}
          <motion.div variants={fadeUp} className="mt-4">
            <h2 className="text-xs font-semibold text-[#6A9ED8] tracking-[0.1em] uppercase mb-4 flex items-center gap-2">
              <Database className="w-4 h-4" /> Specialist Tools
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <a 
                href="/ai-governance-evidence/evidence-provenance" 
                data-testid="link-evidence"
                className="flex items-center justify-between p-4 bg-[#0A1628]/60 hover:bg-[#0F1F3A] border border-[#1A6FD6]/15 hover:border-[#1A6FD6]/40 rounded-xl transition-all group shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#1A6FD6]/10 border border-[#1A6FD6]/20 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ShieldCheck className="w-5 h-5 text-[#1A6FD6]" />
                  </div>
                  <div>
                    <h3 className="text-[#E8EDF4] font-medium text-sm">AI Governance Evidence</h3>
                    <p className="text-[#7A9ABE] text-xs">Verify algorithmic provenance</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#5A7EA8] group-hover:text-[#1A6FD6] transition-colors group-hover:translate-x-1" />
              </a>

              <a 
                href="/brown-federal-workspace#telemetry-activity"
                data-testid="link-telemetry"
                className="flex items-center justify-between p-4 bg-[#0A1628]/60 hover:bg-[#0F1F3A] border border-[#1A6FD6]/15 hover:border-[#1A6FD6]/40 rounded-xl transition-all group shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#1A6FD6]/10 border border-[#1A6FD6]/20 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Activity className="w-5 h-5 text-[#1A6FD6]" />
                  </div>
                  <div>
                    <h3 className="text-[#E8EDF4] font-medium text-sm">Telemetry Activity</h3>
                    <p className="text-[#7A9ABE] text-xs">Review connected workspace signals</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#5A7EA8] group-hover:text-[#1A6FD6] transition-colors group-hover:translate-x-1" />
              </a>
            </div>
          </motion.div>

        </motion.div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#1A6FD6]/10 py-6 px-6 relative z-10 mt-auto bg-[#0A1628]/40">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-[#4A6A8E] text-xs">
          <p>Brown Federal Services · Connected Workspace</p>
          <p>Read-only operational telemetry and evidence provenance.</p>
        </div>
      </footer>
    </div>
  );
}
