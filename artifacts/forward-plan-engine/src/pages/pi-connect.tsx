import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'wouter';
import { PageHeader } from '@/components/fpe/shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useGetPiNodeFleet, useGetPiConnectCommand, useSimulatePiHeartbeat } from '@/lib/api';
import type { PiFleetNode } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  Cpu, Copy, Check, Wifi, Zap, ArrowRight, RefreshCw, Radio,
  Terminal, Activity, Database, CheckCircle2, Clock, LayoutDashboard,
  ShieldAlert, BellRing, Wrench, XCircle, AlertTriangle, Eye,
} from 'lucide-react';

// ── Helpers ───────────────────────────────────────────────────────────────────

function relativeTs(ts: string | null): string {
  if (!ts) return 'never';
  const diff = (Date.now() - new Date(ts).getTime()) / 1000;
  if (diff < 5)  return 'just now';
  if (diff < 60) return `${Math.round(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

const TIER_COLOR: Record<string, string> = {
  turbo:    '#00e5ff',
  standard: '#34d399',
  unknown:  '#64748b',
};

// ── LED pulsing dot ───────────────────────────────────────────────────────────

function Led({ online, size = 10 }: { online: boolean; size?: number }) {
  return (
    <span style={{ position: 'relative', display: 'inline-block', width: size, height: size }}>
      <span
        style={{
          position: 'absolute', inset: 0, borderRadius: '50%',
          background: online ? '#34d399' : '#334155',
          boxShadow: online ? '0 0 8px #34d399' : 'none',
        }}
      />
      {online && (
        <span
          style={{
            position: 'absolute', inset: -3, borderRadius: '50%',
            background: '#34d399', opacity: 0.3,
            animation: 'piPulse 2s ease-in-out infinite',
          }}
        />
      )}
    </span>
  );
}

// ── Fleet node row ─────────────────────────────────────────────────────────────

function NodeRow({ node, highlight }: { node: PiFleetNode; highlight?: boolean }) {
  const tierColor = TIER_COLOR[node.tier] ?? TIER_COLOR.unknown;
  return (
    <div
      className={cn(
        'flex items-center gap-3 px-4 py-2.5 border-b border-border/50 last:border-b-0 transition-all duration-500',
        highlight && 'bg-emerald-950/30 border-l-2 border-l-emerald-500',
      )}
    >
      <Led online={node.online} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground truncate">{node.name}</span>
          {highlight && (
            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 rounded px-1 py-0.5">
              <Zap className="h-2 w-2" /> Live
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono">
          <span style={{ color: tierColor }}>{node.tier}</span>
          {node.firmwareVersion && <span>fw {node.firmwareVersion}</span>}
          <Clock className="h-2.5 w-2.5" />
          <span>{relativeTs(node.lastHeartbeatTs)}</span>
        </div>
        {node.reportedNodeId && (
          <div className="mt-1 flex items-center gap-2 text-[9px] text-muted-foreground/70 font-mono">
            <span>reported ID: {node.reportedNodeId}</span>
            {node.receiptType && <span>· {node.receiptType}</span>}
          </div>
        )}
      </div>
      <span
        className={cn(
          'font-mono text-[9px] font-bold uppercase tracking-wider',
          node.online
            ? 'text-emerald-400'
            : node.lastHeartbeatTs
              ? 'text-destructive/70'
              : 'text-muted-foreground/40',
        )}
      >
        {node.online ? 'Online' : node.lastHeartbeatTs ? 'Offline' : 'Undeployed'}
      </span>
    </div>
  );
}

// ── Harvest preview cards ─────────────────────────────────────────────────────

const HARVEST_PREVIEW = [
  { label: 'Activities Scanned',   value: '847',   unit: 'total',      color: '#00e5ff' },
  { label: 'Schedule Delta',       value: '+3',     unit: 'days',       color: '#f59e0b' },
  { label: 'Cost Perf Index',      value: '0.94',   unit: 'CPI',        color: '#34d399' },
  { label: 'Critical Path Float',  value: '0',      unit: 'days',       color: '#ef4444' },
  { label: 'CRTA Receipts',        value: '12',     unit: 'sealed',     color: '#a78bfa' },
  { label: 'Last Harvest Ago',     value: '14',     unit: 'sec',        color: '#34d399' },
];

function HarvestPreview() {
  return (
    <div className="rounded-lg border border-emerald-800/50 bg-emerald-950/20 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-emerald-800/40 bg-emerald-950/30">
        <div className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" style={{ animation: 'piPulse 2s infinite' }} />
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-400">
          FPE-HARVEST-Pi — Live Feed
        </span>
        <Badge variant="outline" className="ml-auto text-[9px] border-emerald-800 text-emerald-400">
          CRTA-sealed
        </Badge>
      </div>
      <div className="grid grid-cols-3 gap-px bg-emerald-900/20 sm:grid-cols-6">
        {HARVEST_PREVIEW.map((item) => (
          <div key={item.label} className="bg-background/80 px-3 py-3 text-center">
            <div className="font-mono text-xl font-bold" style={{ color: item.color }}>
              {item.value}
            </div>
            <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">{item.unit}</div>
            <div className="mt-0.5 text-[9px] text-muted-foreground/70 leading-tight">{item.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Mission use case row ──────────────────────────────────────────────────────

function UseCaseRow({
  icon: Icon, color, label, text,
}: { icon: React.ElementType; color: string; label: string; text: string }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-3 w-3 shrink-0" style={{ color }} />
      <div className="min-w-0">
        <span className="font-semibold text-foreground/70" style={{ color }}>{label}: </span>
        <span className="text-muted-foreground">{text}</span>
      </div>
    </div>
  );
}

// ── Copy button ───────────────────────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <button
      onClick={copy}
      className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied!' : 'Copy'}
    </button>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

const STEPS = [
  {
    num: '01',
    icon: Terminal,
    title: 'Run on your Pi',
    description: 'Paste the install command into a terminal on any Raspberry Pi 4/5 (or Ubuntu edge node). The script self-configures based on your relay credentials.',
  },
  {
    num: '02',
    icon: Wifi,
    title: 'Pi enrolls via ARCS',
    description: 'The node auto-certifies against your Guardian Posse Hub using ARCS (Automated Relay Cert System). You\'ll see it appear in the Fleet Status panel.',
  },
  {
    num: '03',
    icon: Activity,
    title: 'Harvest flows into FPE',
    description: 'The FPE-HARVEST-Pi begins scanning local schedule & cost files every 60 seconds. Data appears on the Forward Plan Engine dashboard with CRTA receipts.',
  },
];

export default function PiConnect() {
  const fleetQ        = useGetPiNodeFleet();
  const commandQ      = useGetPiConnectCommand();
  const simulateMut   = useSimulatePiHeartbeat();
  const pollRef       = useRef<ReturnType<typeof setInterval> | null>(null);

  const nodes = fleetQ.data?.nodes ?? [];
  const harvestNode = nodes.find((n) => n.id === 'harvest-pi');
  const harvestOnline = harvestNode?.online ?? false;
  const anyOnline = nodes.some((n) => n.online);

  // Fast-poll fleet while waiting for a connection
  useEffect(() => {
    pollRef.current = setInterval(() => void fleetQ.refetch(), 5_000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSimulate = useCallback(async () => {
    await simulateMut.mutateAsync();
    await fleetQ.refetch();
  }, [simulateMut, fleetQ]);

  const command = commandQ.data?.command ?? 'Loading…';
  const onlineCount = nodes.filter((n) => n.online).length;

  return (
    <>
      {/* keyframes injected via style tag */}
      <style>{`
        @keyframes piPulse { 0%,100% { opacity:0.7; transform:scale(1); } 50% { opacity:0.2; transform:scale(1.8); } }
        @keyframes piGlow  { 0%,100% { box-shadow: 0 0 0 0 rgba(52,211,153,0); } 50% { box-shadow: 0 0 20px 6px rgba(52,211,153,0.25); } }
      `}</style>

      <div className="flex-1 overflow-y-auto pb-16">
        <PageHeader
          eyebrow="SovereignPi"
          title="Pi Connect"
          description="Connect an edge Pi node to the Forward Plan Engine schedule &amp; cost intelligence feed."
          actions={
            <div className="flex items-center gap-2">
              <Badge className="border-amber-500/50 bg-amber-950/40 text-amber-400 text-[10px]">DEMO READY</Badge>
              <Link href="/">
                <Button variant="outline" size="sm">
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  Dashboard
                </Button>
              </Link>
            </div>
          }
        />

        <div className="space-y-6 px-4 py-6 md:px-8">

          {/* Success banner */}
          {harvestOnline && (
            <div
              className="flex items-center gap-3 rounded-lg border border-emerald-700/60 bg-emerald-950/30 px-4 py-3"
              style={{ animation: 'piGlow 3s ease-in-out infinite' }}
            >
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <div className="text-sm font-semibold text-emerald-300">FPE-HARVEST-Pi is Online</div>
                <div className="text-xs text-emerald-400/70">Schedule &amp; cost harvest is active — data is flowing into the Forward Plan Engine.</div>
              </div>
              <Link href="/" className="ml-auto">
                <Button size="sm" className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs">
                  View Dashboard <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          )}

          {/* Main two-column grid */}
          <div className="grid gap-6 lg:grid-cols-2">

            {/* LEFT — Install command + steps */}
            <div className="space-y-5">

              {/* Install command card */}
              <div className="rounded-lg border border-card-border bg-card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 bg-muted/30">
                  <Terminal className="h-3.5 w-3.5 text-primary" />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Step 1 — Install Command
                  </span>
                  <div className="ml-auto flex items-center gap-1.5">
                    {commandQ.isLoading && <RefreshCw className="h-3 w-3 animate-spin text-muted-foreground" />}
                    {!commandQ.isLoading && commandQ.data && <CopyButton text={command} />}
                  </div>
                </div>
                <div className="p-4">
                  <pre className="rounded-md border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-primary/90 whitespace-pre-wrap break-all select-all">
                    {command}
                  </pre>
                  <p className="mt-2.5 text-[11px] text-muted-foreground">
                    Run this on any Raspberry Pi 4/5 or ARM64 edge node. Requires internet access on first install.
                  </p>
                </div>
              </div>

              {/* Steps */}
              <div className="space-y-3">
                {STEPS.map((step) => (
                  <div key={step.num} className="flex gap-3 rounded-lg border border-border bg-card p-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-primary/20 bg-primary/5">
                      <step.icon className="h-4 w-4 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold text-muted-foreground/50">{step.num}</span>
                        <span className="text-sm font-semibold text-foreground">{step.title}</span>
                      </div>
                      <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{step.description}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Demo shortcut */}
              <div className="rounded-lg border border-amber-700/40 bg-amber-950/20 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-400" />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-400">
                    Demo Shortcut
                  </span>
                  <Badge variant="outline" className="border-amber-700/50 text-amber-500 text-[9px]">No Pi needed</Badge>
                </div>
                <p className="mb-3 text-[12px] text-muted-foreground">
                  Simulate a Pi heartbeat to show the live connection flow — FPE-HARVEST-Pi will appear online in the fleet and harvest data will start streaming.
                </p>
                <Button
                  onClick={() => void handleSimulate()}
                  disabled={simulateMut.isPending || harvestOnline}
                  className={cn(
                    'w-full text-sm font-bold transition-all',
                    harvestOnline
                      ? 'bg-emerald-700/40 text-emerald-300 cursor-default'
                      : 'bg-amber-600 hover:bg-amber-500 text-white',
                  )}
                >
                  {simulateMut.isPending ? (
                    <><RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Connecting…</>
                  ) : harvestOnline ? (
                    <><CheckCircle2 className="mr-2 h-4 w-4" /> Pi is Online — Harvest Active</>
                  ) : (
                    <><Radio className="mr-2 h-4 w-4" /> Simulate Pi Heartbeat</>
                  )}
                </Button>
              </div>
            </div>

            {/* RIGHT — Live fleet status */}
            <div className="space-y-5">
              <div className="rounded-lg border border-card-border bg-card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 bg-muted/30">
                  <Cpu className="h-3.5 w-3.5 text-primary" />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Fleet Status — Live
                  </span>
                  {!fleetQ.isLoading && (
                    <span className="ml-1 font-mono text-[9px] text-muted-foreground/50">
                      {onlineCount}/{nodes.length} online
                    </span>
                  )}
                  <button
                    onClick={() => void fleetQ.refetch()}
                    disabled={fleetQ.isFetching}
                    className="ml-auto flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[9px] text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
                  >
                    <RefreshCw className={cn('h-2.5 w-2.5', fleetQ.isFetching && 'animate-spin')} />
                    {fleetQ.isFetching ? 'Polling…' : 'Refresh'}
                  </button>
                </div>

                {fleetQ.isLoading && (
                  <div className="space-y-0">
                    {Array.from({ length: 7 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3 border-b border-border/50 px-4 py-2.5 last:border-b-0">
                        <div className="h-2.5 w-2.5 animate-pulse rounded-full bg-muted" />
                        <div className="h-3 w-40 animate-pulse rounded bg-muted" />
                        <div className="ml-auto h-3 w-16 animate-pulse rounded bg-muted" />
                      </div>
                    ))}
                  </div>
                )}

                {!fleetQ.isLoading && nodes.length > 0 && (
                  <div>
                    {nodes.map((node) => (
                      <NodeRow
                        key={node.id}
                        node={node}
                        highlight={node.id === 'harvest-pi' && node.online}
                      />
                    ))}
                  </div>
                )}

                <div className="border-t border-border px-4 py-1.5 font-mono text-[9px] text-muted-foreground/40">
                  Auto-refreshes every 5s · POST /api/pi-node/demo-heartbeat · GET /api/pi-node/fleet
                </div>
              </div>

              {/* What you'll see */}
              <div className="rounded-lg border border-card-border bg-card p-4">
                <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  What You'll See
                </div>
                <div className="space-y-2.5">
                  {[
                    { icon: Activity,  text: 'Live schedule delta + EV metrics appear on the FPE dashboard' },
                    { icon: Database,  text: 'CRTA-sealed harvest receipts logged to the evidence chain' },
                    { icon: Cpu,       text: 'Node temperature, CPU, memory telemetry visible in fleet panel' },
                    { icon: CheckCircle2, text: 'ARCS compliance certificate issued and pinned to node profile' },
                  ].map((item) => (
                    <div key={item.text} className="flex items-start gap-2.5 text-[12px] text-muted-foreground">
                      <item.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/60" />
                      {item.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ── Mission Use Cases ─────────────────────────────────────────── */}
          <div>
            <div className="mb-1 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-primary" />
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Mission Assurance · Runtime Control
              </span>
            </div>
            <p className="mb-4 text-[12px] text-muted-foreground max-w-2xl">
              The Pi enforces sovereign boundaries on every agentic action — in real time, on the edge, without cloud dependency.
              Each scenario below shows how a deviation is caught, who gets notified, and what remediation is required before work resumes.
            </p>

            <div className="grid gap-4 md:grid-cols-3">

              {/* Use case 1 — Schedule slip */}
              <div className="rounded-lg border border-border bg-card overflow-hidden flex flex-col">
                <div className="border-b border-border px-4 py-3 bg-amber-950/20 flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span className="text-[11px] font-bold text-amber-300 leading-tight">
                    Agent Schedule Slip — Blocked
                  </span>
                </div>
                <div className="p-4 flex-1 space-y-3 text-[12px]">
                  <p className="text-muted-foreground leading-relaxed">
                    An AI scheduling agent auto-approves a change order that moves the critical-path milestone 21 days. The Pi checks it against the approved variance gate — anything over 5 days on a zero-float activity requires human sign-off.
                  </p>
                  <div className="space-y-1.5">
                    <UseCaseRow icon={XCircle}   color="#ef4444" label="Deviation"    text="21-day slip on Activity ID 4471 — float 0, variance gate ≤5 days" />
                    <UseCaseRow icon={BellRing}   color="#f59e0b" label="Notified"     text="Project Manager + Cost Engineer — alert within 3 seconds of rejection" />
                    <UseCaseRow icon={Wrench}     color="#34d399" label="Remediation"  text="PM must review AI rationale, accept or modify, then countersign. No approve-without-review path." />
                  </div>
                  <div className="rounded bg-muted/30 border border-border px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">
                    CRTA receipt: <span className="text-primary/80">SCHED-GATE-4471 · sealed · non-repudiable</span>
                  </div>
                </div>
              </div>

              {/* Use case 2 — Unauthorized command */}
              <div className="rounded-lg border border-border bg-card overflow-hidden flex flex-col">
                <div className="border-b border-border px-4 py-3 bg-red-950/20 flex items-center gap-2">
                  <ShieldAlert className="h-3.5 w-3.5 text-red-400 shrink-0" />
                  <span className="text-[11px] font-bold text-red-300 leading-tight">
                    Unauthorized Command — Rejected
                  </span>
                </div>
                <div className="p-4 flex-1 space-y-3 text-[12px]">
                  <p className="text-muted-foreground leading-relaxed">
                    An external system attempts to push a work order through the Pi relay without a valid HMAC token. The Pi ingress guard rejects the request before it touches any data, logs the source, and fires an alert in under 2 seconds.
                  </p>
                  <div className="space-y-1.5">
                    <UseCaseRow icon={XCircle}   color="#ef4444" label="Deviation"    text="POST /relay/work-order — HMAC missing or expired (relay ID not enrolled)" />
                    <UseCaseRow icon={BellRing}   color="#f59e0b" label="Notified"     text="Security Lead — rejection reason, source IP, timestamp, and relay ID logged" />
                    <UseCaseRow icon={Wrench}     color="#34d399" label="Remediation"  text="Re-enroll the relay node with a valid ticket. Existing sessions unaffected." />
                  </div>
                  <div className="rounded bg-muted/30 border border-border px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">
                    CRTA receipt: <span className="text-primary/80">RELAY-REJECT-001 · source IP logged · chain intact</span>
                  </div>
                </div>
              </div>

              {/* Use case 3 — Inference drift */}
              <div className="rounded-lg border border-border bg-card overflow-hidden flex flex-col">
                <div className="border-b border-border px-4 py-3 bg-violet-950/20 flex items-center gap-2">
                  <Eye className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                  <span className="text-[11px] font-bold text-violet-300 leading-tight">
                    Inference Confidence Drift — Paused
                  </span>
                </div>
                <div className="p-4 flex-1 space-y-3 text-[12px]">
                  <p className="text-muted-foreground leading-relaxed">
                    The AI cost estimator's confidence score drops below 0.70 on three consecutive runs. The Pi pauses inference mid-session, marks all pending outputs as provisional, and notifies the lead estimator before any figure reaches a report.
                  </p>
                  <div className="space-y-1.5">
                    <UseCaseRow icon={XCircle}   color="#ef4444" label="Deviation"    text="Confidence 0.61 → 0.58 → 0.53 across runs — threshold 0.70, 3-strike policy" />
                    <UseCaseRow icon={BellRing}   color="#f59e0b" label="Notified"     text="Lead Estimator + QA — drift magnitude, affected cost codes, and run IDs" />
                    <UseCaseRow icon={Wrench}     color="#34d399" label="Remediation"  text="Roll back to last verified model checkpoint or provide corrected input data. Inference resumes only after manual approval." />
                  </div>
                  <div className="rounded bg-muted/30 border border-border px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">
                    CRTA receipt: <span className="text-primary/80">INFER-DRIFT-RUN3 · provisional flag · checkpoint pinned</span>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Harvest preview (visible once online) */}
          {anyOnline && (
            <div>
              <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Harvest Intelligence Preview
              </div>
              <HarvestPreview />
              <div className="mt-3 flex justify-end">
                <Link href="/">
                  <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
                    <LayoutDashboard className="mr-2 h-4 w-4" />
                    View on Dashboard
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
