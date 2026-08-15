// OfflineBusinessOps.tsx
// FAM-BO — Offline Business Operations Continuity Chain
// GP-#609–#612 · PCM-CCCCXCVI–CCCCXCIX

import React, { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { SpiderClawPaywallGate } from '@/components/SpiderClawPaywallGate';
import {
  Server, Shield, ArrowRight, CheckCircle2, ChevronRight,
  Download, FileText, RefreshCw, BarChart2, GitMerge,
  WifiOff, Wifi, Clock, AlertTriangle, Lock, Database,
  Terminal, Package, Layers, Building2,
  FileSpreadsheet, X, Cpu, Network, HardDrive, Zap, Cable, MonitorSmartphone,
  Plus, Play, Globe, Bot, Webhook,
} from 'lucide-react';
import { PATENT_609, PATENT_610, PATENT_611, PATENT_612 } from '@/lib/patent';

// ─── Live operations log demo ─────────────────────────────────────────────────
const OPS_LOG = [
  { seq: 1, type: 'invoice.create',    entity: 'INV-2026-0722-001', actor: 'alice@brownai.com', ts: '06:12:03', receipt: 'BLOC-001', color: 'text-emerald-400', dot: 'bg-emerald-500' },
  { seq: 2, type: 'contract.sign',     entity: 'CTR-2026-001',      actor: 'bob@brownai.com',   ts: '09:44:17', receipt: 'BLOC-002', color: 'text-cyan-400',    dot: 'bg-cyan-500' },
  { seq: 3, type: 'report.generate',   entity: 'RPT-Q3-2026',       actor: 'system',            ts: '12:00:01', receipt: 'BREP-001', color: 'text-violet-400',  dot: 'bg-violet-500' },
  { seq: 4, type: 'invoice.update',    entity: 'INV-2026-0722-002', actor: 'alice@brownai.com', ts: '14:22:45', receipt: 'BLOC-003', color: 'text-emerald-400', dot: 'bg-emerald-500' },
  { seq: 5, type: 'customer.update',   entity: 'CUST-00044',        actor: 'carol@brownai.com', ts: '15:55:09', receipt: 'BLOC-004', color: 'text-yellow-400',  dot: 'bg-yellow-500' },
  { seq: 6, type: 'continuity.check',  entity: 'BCTR-2026-07-22',  actor: 'system',            ts: '18:00:00', receipt: 'BCTR-001', color: 'text-primary',     dot: 'bg-primary' },
];

function OpsLogDemo() {
  const [visible, setVisible] = useState(1);
  const [phase, setPhase] = useState<'offline'|'syncing'|'online'>('offline');
  const [cycleKey, setCycleKey] = useState(0);

  useEffect(() => {
    let i = 1;
    setVisible(1);
    setPhase('offline');
    const advance = setInterval(() => {
      i++;
      if (i <= OPS_LOG.length) {
        setVisible(i);
      } else {
        clearInterval(advance);
        setTimeout(() => setPhase('syncing'), 600);
        setTimeout(() => setPhase('online'), 2000);
        setTimeout(() => setCycleKey(k => k + 1), 4200);
      }
    }, 900);
    return () => clearInterval(advance);
  }, [cycleKey]);

  return (
    <div className="rounded-2xl border border-border bg-[#060d0a] overflow-hidden relative flex flex-col" style={{ height: 340 }}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(52,211,153,0.05),transparent_60%)] pointer-events-none" />

      {/* Status bar — fixed height, never shifts */}
      <div className="relative shrink-0 flex items-center gap-3 px-6 pt-5 pb-3" style={{ minHeight: 44 }}>
        <AnimatePresence mode="wait">
          {phase === 'offline' && (
            <motion.div key="offline" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-mono text-amber-400 uppercase tracking-widest">Air-gap active · BLOC chain running</span>
            </motion.div>
          )}
          {phase === 'syncing' && (
            <motion.div key="syncing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-blue-400 animate-spin" />
              <span className="text-xs font-mono text-blue-400 uppercase tracking-widest">Network restored · BSYN-CR generating…</span>
            </motion.div>
          )}
          {phase === 'online' && (
            <motion.div key="online" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="flex items-center gap-2">
              <Wifi className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-mono text-emerald-400 uppercase tracking-widest">Sync complete · 6 mutations proved · 0 conflicts</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Log entries — scrollable flex-1, never pushes sibling elements */}
      <div className="relative flex-1 overflow-hidden px-6">
        <div className="space-y-1.5 font-mono text-xs">
          {OPS_LOG.slice(0, visible).map((e) => (
            <motion.div
              key={e.seq}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25 }}
              className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white/2 hover:bg-white/4 transition-colors"
            >
              <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${e.dot}`} />
              <span className="text-muted-foreground/40 w-14 shrink-0">{e.ts}</span>
              <span className={`${e.color} shrink-0 w-32`}>{e.type}</span>
              <span className="text-muted-foreground/55 flex-1 truncate">{e.entity}</span>
              <span className="text-muted-foreground/30 hidden md:block w-36 truncate">{e.actor}</span>
              <div className={`shrink-0 px-2 py-0.5 rounded border text-[13px] uppercase tracking-wider ${
                e.receipt.startsWith('BREP') ? 'border-violet-500/30 text-violet-400/70 bg-violet-500/5' :
                e.receipt.startsWith('BCTR') ? 'border-primary/30 text-primary/70 bg-primary/5' :
                'border-emerald-500/30 text-emerald-400/70 bg-emerald-500/5'
              }`}>
                {e.receipt}
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* BSYN row — always reserves its height; only opacity changes, no layout shift */}
      <div className="relative shrink-0 px-6 pt-2" style={{ minHeight: 52 }}>
        <AnimatePresence>
          {(phase === 'syncing' || phase === 'online') && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className={`flex items-center gap-3 px-3 py-2 rounded-lg border ${
                phase === 'online'
                  ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400'
                  : 'border-blue-500/30 bg-blue-500/5 text-blue-400'
              }`}>
                {phase === 'syncing'
                  ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  : <CheckCircle2 className="w-4 h-4 shrink-0" />
                }
                <span className="text-xs font-mono truncate">
                  {phase === 'syncing'
                    ? 'BSYN-CR: sealing delta proof — 6 BLOC mutations · chain-tip binding…'
                    : 'BSYN-CR sealed · pre-sync tip: a7f3… → post-sync tip: d0a6… · 0 conflicts surfaced'
                  }
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer stats — always pinned at bottom, fixed height */}
      <div className="relative shrink-0 px-6 pb-4 pt-1 text-[11px] font-mono text-muted-foreground/30 flex flex-wrap gap-x-6 gap-y-1">
        <span>BLOC chain: 4 mutation receipts</span>
        <span>BREP chain: 1 report receipt</span>
        <span>BCTR: 1 continuity check</span>
        <span className="ml-auto text-muted-foreground/45">Network: Wi-Fi Off · Air-gap · 2026-07-22</span>
      </div>
    </div>
  );
}

// ─── Four mechanisms ──────────────────────────────────────────────────────────
const MECHANISMS = [
  {
    receipt: 'BLOC-CR',
    gp:      'GP-#609',
    icon:    Database,
    color:   'border-emerald-500/35 bg-emerald-500/5',
    badge:   'text-emerald-400 border-emerald-500/30 bg-emerald-500/8',
    title:   'Business Log-Of-Change Receipt',
    tagline: 'Every mutation gets a receipt. Offline.',
    body:    "Every business data change — invoice created, contract signed, customer record updated — commits to an HMAC-SHA-256 receipt with a prevHash field. The chain creates a tamper-evident change log that works without any network connection. Who changed what, and when, is cryptographically proved without a central server.",
    claims: [
      'Mutation binding: (type, entityId, actorId, deltaHash, timestamp) committed',
      'Actor identity: binds local user identity key — no central IdP required',
      'Conflict detection: two nodes modifying same entity → BLOC-CONFLICT on sync',
      'AGPP integration: BLOC chain packageable in the offline auditor evidence bundle',
    ],
  },
  {
    receipt: 'BREP-CR',
    gp:      'GP-#610',
    icon:    BarChart2,
    color:   'border-violet-500/35 bg-violet-500/5',
    badge:   'text-violet-400 border-violet-500/30 bg-violet-500/8',
    title:   'Business Report Proof Receipt',
    tagline: 'The report was generated from this exact data.',
    body:    "Offline business analytics and reports commit to a Merkle root over the exact input data set that generated them, the algorithm version, and the output content HMAC. An auditor can verify the report was generated from unmodified data by checking the BREP-CR against the BLOC chain — without system access or network.",
    claims: [
      'Data-state binding: report commits to Merkle root of input data; any change invalidates',
      'Computation binding: algorithm version + parameters committed alongside data hash',
      'Output integrity: report content HMAC committed one-way post-generation',
      'Chain linkage: BREP-CR links to BLOC receipts for the reporting period',
    ],
  },
  {
    receipt: 'BSYN-CR',
    gp:      'GP-#611',
    icon:    GitMerge,
    color:   'border-blue-500/35 bg-blue-500/5',
    badge:   'text-blue-400 border-blue-500/30 bg-blue-500/8',
    title:   'Business Sync Provenance Token',
    tagline: 'Reconnect safely. Nothing is ambiguous.',
    body:    "When an air-gapped deployment reconnects, BSYN-CR proves exactly what changed during the offline period, in what order, by whom — so the cloud system absorbs offline changes safely. Conflicts from multiple offline nodes are surfaced explicitly, never silently merged. The sync event is sealed with a receipt binding pre-sync and post-sync chain states.",
    claims: [
      'Delta proof: sync token includes the BLOC chain segment covering the offline period',
      'Order preservation: BLOC sequence is cryptographically total-ordered; no ordering ambiguity',
      'Conflict surface: conflicting mutations from multiple nodes are explicit, not silently merged',
      'Sync receipt: BSYN-CR seals the event binding pre-sync and post-sync chain tips',
    ],
  },
  {
    receipt: 'BCTR-CR',
    gp:      'GP-#612',
    icon:    Clock,
    color:   'border-amber-500/35 bg-amber-500/5',
    badge:   'text-amber-400 border-amber-500/30 bg-amber-500/8',
    title:   'Business Continuity Receipt',
    tagline: 'Prove the business ran normally during the gap.',
    body:    "A self-contained proof that the business operated at normal rates during the air-gap period — not just that data exists, but that operations continued (invoice processing, contract turnaround, customer service). Useful for insurance claims after outages, regulatory SLA submissions, and demonstrating operational resilience to auditors without system access.",
    claims: [
      'Operational baseline: normal activity rates anchored at last online sync',
      'Activity proof: BLOC chain provides cryptographic evidence of continued operation',
      'Gap detection: activity drops > configured threshold trigger BCTR-ALERT records',
      'Continuity bundle: self-contained JSON + summary proof of continued operation',
    ],
  },
];

// Use cases
const USE_CASES = [
  {
    icon: Shield,
    head: 'Classified / SCIF environments',
    body: 'Contractors in air-gapped SCIF facilities running business operations — invoicing, contracts, project management — without any external network connectivity.',
    color: 'text-cyan-400',
    bg:   'bg-cyan-400/8 border-cyan-500/20',
  },
  {
    icon: Building2,
    head: 'Manufacturing floor',
    body: 'Production facilities with OT/IT segregation where the business-operations network is deliberately isolated from internet to meet IEC 62443 segmentation requirements.',
    color: 'text-emerald-400',
    bg:   'bg-emerald-400/8 border-emerald-500/20',
  },
  {
    icon: Package,
    head: 'Field teams in remote areas',
    body: 'Field engineers and sales teams in locations with intermittent connectivity — they work offline for days, reconnect, and BSYN proves exactly what happened while they were dark.',
    color: 'text-amber-400',
    bg:   'bg-amber-400/8 border-amber-500/20',
  },
  {
    icon: AlertTriangle,
    head: 'Disaster recovery / outage proof',
    body: 'After a network outage, BCTR-CR generates a continuity receipt proving the business operated normally — critical for SLA disputes, insurance claims, and regulatory submissions.',
    color: 'text-rose-400',
    bg:   'bg-rose-400/8 border-rose-500/20',
  },
];

// ─── Local Automation Bridge — LSOA + Zapier + MCP ───────────────────────────

type ZapierHook = { id: string; name: string; webhook_url: string; event_type: string; fire_count: number; active?: boolean };
type McpStatus  = { available: boolean; reason?: string; endpoint?: string };
type BridgeTab  = 'lsoa' | 'zapier' | 'mcp';

const BRIDGE_TABS: { id: BridgeTab; label: string; icon: React.ElementType; color: string }[] = [
  { id: 'lsoa',   label: 'Desktop Agent',       icon: Bot,     color: 'text-violet-400' },
  { id: 'zapier', label: 'Zapier Automation',   icon: Zap,     color: 'text-orange-400' },
  { id: 'mcp',    label: 'MCP Local Tools',     icon: Network, color: 'text-cyan-400'   },
];

function LocalAutomationBridge() {
  const [tab,       setTab]       = useState<BridgeTab>('lsoa');
  const [hooks,     setHooks]     = useState<ZapierHook[]>([]);
  const [mcpStatus, setMcpStatus] = useState<McpStatus | null>(null);
  const [hookName,  setHookName]  = useState('');
  const [hookUrl,   setHookUrl]   = useState('');
  const [hookEvent, setHookEvent] = useState('task_complete');
  const [mcpTool,   setMcpTool]   = useState('');
  const [mcpArgs,   setMcpArgs]   = useState('{}');
  const [result,    setResult]    = useState<string | null>(null);
  const [busy,      setBusy]      = useState(false);

  useEffect(() => {
    fetch('/api/offline-ops/zapier-hooks')
      .then(r => r.json()).then(d => setHooks(d.hooks ?? [])).catch(() => {});
    fetch('/api/offline-ops/mcp/status')
      .then(r => r.json()).then(d => setMcpStatus(d)).catch(() => {});
  }, []);

  async function addHook() {
    if (!hookName || !hookUrl) return;
    setBusy(true);
    try {
      const r = await fetch('/api/offline-ops/zapier-hooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: hookName, webhook_url: hookUrl, event_type: hookEvent }),
      }).then(r => r.json());
      if (r.ok) {
        setHookName(''); setHookUrl('');
        fetch('/api/offline-ops/zapier-hooks').then(r => r.json()).then(d => setHooks(d.hooks ?? [])).catch(() => {});
      }
    } catch {}
    setBusy(false);
  }

  async function triggerZapier(event: string) {
    setBusy(true); setResult(null);
    try {
      const r = await fetch('/api/offline-ops/zapier/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event }),
      }).then(r => r.json());
      setResult(r.queued
        ? `⏸ Queued offline — fires on reconnect (task: ${r.taskId ?? '—'})`
        : `✓ Fired: HTTP ${r.status ?? '—'}`);
    } catch { setResult('Error triggering hook'); }
    setBusy(false);
  }

  async function invokeMcp() {
    if (!mcpTool.trim()) return;
    setBusy(true); setResult(null);
    let args: object = {};
    try { args = JSON.parse(mcpArgs); } catch {}
    try {
      const r = await fetch('/api/offline-ops/mcp/invoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: mcpTool, args }),
      }).then(r => r.json());
      setResult(r.queued
        ? `⏸ Queued offline — task ID: ${r.taskId ?? '—'}`
        : JSON.stringify(r.result ?? r, null, 2));
    } catch { setResult('Error invoking tool'); }
    setBusy(false);
  }

  const tabData = BRIDGE_TABS.find(t => t.id === tab)!;

  return (
    <section className="border-b border-border/40 py-20 bg-gradient-to-b from-background to-card/20">
      <div className="mx-auto max-w-7xl px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.5 }}
          className="mb-10 text-center"
        >
          <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
            FAM-LSOA · FAM-ZEB · FAM-MCP · Offline-First Automation
          </div>
          <h2 className="text-3xl md:text-4xl font-display font-bold mb-3">
            Offline Agent Automation{' '}
            <span className="text-primary">Bridge</span>
          </h2>
          <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl mx-auto">
            Your desktop agent, Zapier workflows, and MCP tool suite — all offline-capable.
            When the network is dark, every invocation queues locally with a BLOC-CR receipt.
            On reconnect, the queue drains and the chain proves what ran and when.
          </p>
        </motion.div>

        {/* ── Capability overview pills */}
        <div className="grid sm:grid-cols-3 gap-4 mb-10">
          {[
            {
              icon: Bot, color: 'text-violet-400', bg: 'border-violet-500/25 bg-violet-500/5',
              label: 'LSOA Desktop Agent',
              desc:  'Local Sovereign Operator Agent — Ollama + MCP + Zapier wired to your Pi. Runs offline, receipts every action.',
              tags: ['Ollama llama3.1:32b', 'M365 calendar', 'Local LAN scan', 'CRTA-sealed actions'],
            },
            {
              icon: Zap, color: 'text-orange-400', bg: 'border-orange-500/25 bg-orange-500/5',
              label: 'Zapier Automation',
              desc:  'Register event hooks, fire triggers on FAM-BO events. Offline → BLOC-CR queue. Online → fires immediately.',
              tags: ['task_complete', 'report_ready', 'sync_done', 'continuity_check'],
            },
            {
              icon: Network, color: 'text-cyan-400', bg: 'border-cyan-500/25 bg-cyan-500/5',
              label: 'MCP Local Tools',
              desc:  'Model Context Protocol tool invocations — queued when dark, executed on reconnect, each sealed with a receipt.',
              tags: ['Local queue', 'Tool registry', 'CRTA receipt', 'Offline-first'],
            },
          ].map(({ icon: Icon, color, bg, label, desc, tags }) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className={`rounded-2xl border p-5 ${bg}`}
            >
              <div className="flex items-center gap-2 mb-3">
                <Icon className={`w-5 h-5 ${color}`} />
                <span className={`text-sm font-semibold ${color}`}>{label}</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mb-3">{desc}</p>
              <div className="flex flex-wrap gap-1.5">
                {tags.map(t => (
                  <span key={t} className={`px-2 py-0.5 rounded text-[11px] font-mono border ${bg} ${color} opacity-80`}>{t}</span>
                ))}
              </div>
            </motion.div>
          ))}
        </div>

        {/* ── Interactive panel */}
        <div className="rounded-2xl border border-border/60 bg-card/40 overflow-hidden">

          {/* Tab bar */}
          <div className="flex items-center border-b border-border/40 bg-black/20 px-1 pt-1">
            {BRIDGE_TABS.map(t => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => { setTab(t.id); setResult(null); }}
                  className={`flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-t-lg transition-colors ${
                    tab === t.id
                      ? `bg-card border-t border-l border-r border-border/40 ${t.color}`
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
            <div className="ml-auto flex items-center gap-2 px-4">
              <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-[11px] font-mono text-amber-400/70">air-gap mode</span>
            </div>
          </div>

          <div className="p-6">
            <AnimatePresence mode="wait">

              {/* ── LSOA Desktop Agent tab */}
              {tab === 'lsoa' && (
                <motion.div key="lsoa" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}>
                  <div className="grid md:grid-cols-2 gap-6">

                    {/* Left: LSOA connection topology */}
                    <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-5">
                      <div className="flex items-center gap-2 mb-4">
                        <Bot className="w-4 h-4 text-violet-400" />
                        <span className="text-sm font-semibold text-violet-300">Local Sovereign Operator Agent</span>
                      </div>
                      <div className="space-y-3 font-mono text-xs">
                        {[
                          { label: 'LLM engine',        value: 'Ollama llama3.1:32b · local',      status: 'ok'  },
                          { label: 'MCP bridge',         value: 'localhost:3001 · connected',        status: 'ok'  },
                          { label: 'Zapier relay',       value: 'offline-queued · 0 pending',        status: 'warn'},
                          { label: 'M365 calendar',      value: 'sync-on-reconnect configured',      status: 'ok'  },
                          { label: 'LAN scanner',        value: 'mDNS sweep · 4 devices visible',    status: 'ok'  },
                          { label: 'CRTA chain',         value: 'last sealed LSOA-CR-2026-08-15',    status: 'ok'  },
                        ].map(({ label, value, status }) => (
                          <div key={label} className="flex items-center gap-3 py-1.5 border-b border-border/20 last:border-0">
                            <div className={`w-2 h-2 rounded-full shrink-0 ${
                              status === 'ok' ? 'bg-emerald-400' : status === 'warn' ? 'bg-amber-400 animate-pulse' : 'bg-red-400'
                            }`} />
                            <span className="text-muted-foreground/50 w-28 shrink-0">{label}</span>
                            <span className="text-foreground/70 truncate">{value}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Right: Deploy command + offline action log */}
                    <div className="space-y-4">
                      <div className="rounded-xl border border-violet-500/20 bg-[#08040d] overflow-hidden">
                        <div className="px-4 py-2 border-b border-violet-500/15 flex items-center gap-2">
                          <Terminal className="w-3.5 h-3.5 text-violet-400/60" />
                          <span className="text-[11px] font-mono text-violet-400/50 uppercase tracking-widest">LSOA Deploy Command</span>
                        </div>
                        <div className="p-4 font-mono text-xs text-violet-200 leading-relaxed select-all">
                          <span className="text-muted-foreground/40"># Install LSOA with offline-ops + Zapier + MCP</span><br />
                          curl -fsSL https://kojie.works/lsoa/install.sh | bash<br />
                          {'  '}--profile offline-business-ops \<br />
                          {'  '}--enable zapier,mcp,lan-scan \<br />
                          {'  '}--bloc-chain fam-bo<br /><br />
                          <span className="text-muted-foreground/40"># Start agent daemon</span><br />
                          lsoa agent start --offline-first
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/40 bg-black/20 p-4">
                        <div className="text-[11px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-3">Recent Offline Actions (LSOA-CR)</div>
                        <div className="space-y-1.5">
                          {[
                            { ts: '09:41:02', action: 'calendar.read',      receipt: 'LSOA-001', ok: true  },
                            { ts: '10:02:17', action: 'zapier.queue',        receipt: 'LSOA-002', ok: true  },
                            { ts: '10:15:44', action: 'mcp.invoke.queued',   receipt: 'LSOA-003', ok: true  },
                            { ts: '10:22:08', action: 'lan.scan',            receipt: 'LSOA-004', ok: true  },
                          ].map(a => (
                            <div key={a.ts} className="flex items-center gap-2 text-xs font-mono py-1.5 border-b border-border/10 last:border-0">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span className="text-muted-foreground/40 w-14 shrink-0">{a.ts}</span>
                              <span className="text-foreground/60 flex-1">{a.action}</span>
                              <span className="text-primary/60 border border-primary/20 rounded px-1.5 py-0.5 text-[11px]">{a.receipt}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* ── Zapier Automation tab */}
              {tab === 'zapier' && (
                <motion.div key="zapier" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}>
                  <div className="grid md:grid-cols-2 gap-6">

                    {/* Left: Registered hooks */}
                    <div>
                      <div className="text-sm font-semibold text-orange-300 mb-3 flex items-center gap-2">
                        <Webhook className="w-4 h-4 text-orange-400" />
                        Registered Zapier Hooks
                      </div>
                      {hooks.length === 0 ? (
                        <div className="rounded-xl border border-border/30 bg-card/30 p-6 text-center">
                          <Zap className="w-6 h-6 text-muted-foreground/30 mx-auto mb-2" />
                          <p className="text-xs text-muted-foreground/50">No hooks registered yet — add one below.</p>
                          <p className="text-[11px] text-muted-foreground/30 mt-1">Hooks fire on FAM-BO events. Queue when offline.</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {hooks.map(h => (
                            <div key={h.id} className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 flex items-start gap-3">
                              <Zap className="w-4 h-4 text-orange-400 mt-0.5 shrink-0" />
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-orange-200 truncate">{h.name}</div>
                                <div className="text-[11px] font-mono text-muted-foreground/50 truncate">{h.webhook_url}</div>
                                <div className="text-[11px] text-muted-foreground/40 mt-0.5">event: {h.event_type} · fired: {h.fire_count ?? 0}×</div>
                              </div>
                              <button
                                onClick={() => triggerZapier(h.event_type)}
                                disabled={busy}
                                className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-500/15 border border-orange-500/30 text-xs text-orange-300 hover:bg-orange-500/25 disabled:opacity-50 transition-colors"
                              >
                                <Play className="w-3 h-3" />
                                Fire
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Right: Add hook form */}
                    <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-5">
                      <div className="text-sm font-semibold text-orange-300 mb-4 flex items-center gap-2">
                        <Plus className="w-4 h-4" />
                        Register New Hook
                      </div>
                      <div className="space-y-3">
                        <div>
                          <label className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest">Hook Name</label>
                          <input
                            value={hookName}
                            onChange={e => setHookName(e.target.value)}
                            placeholder="e.g. Invoice Notify"
                            className="mt-1 w-full rounded-lg border border-border/40 bg-black/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-orange-500/50"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest">Zapier Webhook URL</label>
                          <input
                            value={hookUrl}
                            onChange={e => setHookUrl(e.target.value)}
                            placeholder="https://hooks.zapier.com/..."
                            className="mt-1 w-full rounded-lg border border-border/40 bg-black/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-orange-500/50"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest">FAM-BO Event Type</label>
                          <select
                            value={hookEvent}
                            onChange={e => setHookEvent(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-border/40 bg-black/30 px-3 py-2 text-sm text-foreground focus:outline-none focus:border-orange-500/50"
                          >
                            {['task_complete', 'report_ready', 'sync_done', 'continuity_check', 'alert_triggered', 'invoice_created', 'contract_signed'].map(e => (
                              <option key={e} value={e}>{e}</option>
                            ))}
                          </select>
                        </div>
                        <button
                          onClick={addHook}
                          disabled={busy || !hookName || !hookUrl}
                          className="w-full flex items-center justify-center gap-2 rounded-lg bg-orange-500/20 border border-orange-500/40 px-4 py-2.5 text-sm font-semibold text-orange-300 hover:bg-orange-500/30 disabled:opacity-40 transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                          Register Hook
                        </button>
                        <div className="flex items-start gap-2 mt-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
                          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-amber-400/70 leading-relaxed">
                            Offline-first: triggers queue as BLOC-CR records when the network is dark. The queue drains on reconnect — Zapier receives every event in order, with a BSYN-CR proving the sequence.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                  {result && (
                    <div className="mt-4 rounded-lg border border-border/30 bg-black/30 px-4 py-3 font-mono text-xs text-foreground/70">
                      {result}
                    </div>
                  )}
                </motion.div>
              )}

              {/* ── MCP Local Tools tab */}
              {tab === 'mcp' && (
                <motion.div key="mcp" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}>
                  <div className="grid md:grid-cols-2 gap-6">

                    {/* Left: MCP status + available tools */}
                    <div className="space-y-4">
                      {/* Status badge */}
                      <div className={`rounded-xl border p-4 flex items-center gap-3 ${
                        mcpStatus?.available
                          ? 'border-emerald-500/30 bg-emerald-500/5'
                          : 'border-amber-500/30 bg-amber-500/5'
                      }`}>
                        <Globe className={`w-5 h-5 ${mcpStatus?.available ? 'text-emerald-400' : 'text-amber-400'}`} />
                        <div>
                          <div className={`text-sm font-semibold ${mcpStatus?.available ? 'text-emerald-300' : 'text-amber-300'}`}>
                            {mcpStatus == null ? 'Checking MCP status…' : mcpStatus.available ? 'MCP Server Online' : 'MCP Offline — Queue Mode'}
                          </div>
                          <div className="text-xs text-muted-foreground/50 mt-0.5">
                            {mcpStatus?.reason ?? mcpStatus?.endpoint ?? 'Invocations queue locally when offline'}
                          </div>
                        </div>
                      </div>

                      {/* Tool catalogue */}
                      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                        <div className="text-[11px] font-mono text-cyan-400/50 uppercase tracking-widest mb-3">Local Tool Registry</div>
                        <div className="space-y-1.5">
                          {[
                            { name: 'bloc.record',       desc: 'Emit a BLOC-CR mutation receipt'    },
                            { name: 'brep.generate',     desc: 'Generate BREP-CR report proof'      },
                            { name: 'bsyn.token',        desc: 'Issue BSYN sync-provenance token'   },
                            { name: 'bctr.check',        desc: 'Run business continuity check'      },
                            { name: 'lsoa.schedule',     desc: 'Schedule local agent task'          },
                            { name: 'lsoa.lan.scan',     desc: 'Trigger LAN device discovery'       },
                            { name: 'zapier.trigger',    desc: 'Fire queued Zapier event'           },
                          ].map(t => (
                            <button
                              key={t.name}
                              onClick={() => setMcpTool(t.name)}
                              className={`w-full text-left flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
                                mcpTool === t.name
                                  ? 'bg-cyan-500/15 border border-cyan-500/30'
                                  : 'hover:bg-cyan-500/8 border border-transparent'
                              }`}
                            >
                              <Network className="w-3.5 h-3.5 text-cyan-400/60 shrink-0" />
                              <div>
                                <div className="text-xs font-mono text-cyan-300">{t.name}</div>
                                <div className="text-[11px] text-muted-foreground/40">{t.desc}</div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Right: Invocation form */}
                    <div className="rounded-xl border border-cyan-500/20 bg-[#040a0f] overflow-hidden">
                      <div className="px-5 py-3 border-b border-cyan-500/15 flex items-center gap-2">
                        <Terminal className="w-3.5 h-3.5 text-cyan-400/60" />
                        <span className="text-[11px] font-mono text-cyan-400/50 uppercase tracking-widest">MCP Invoke</span>
                      </div>
                      <div className="p-5 space-y-4">
                        <div>
                          <label className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest">Tool Name</label>
                          <input
                            value={mcpTool}
                            onChange={e => setMcpTool(e.target.value)}
                            placeholder="e.g. bloc.record"
                            className="mt-1 w-full rounded-lg border border-border/40 bg-black/40 px-3 py-2 text-sm font-mono text-cyan-200 placeholder:text-muted-foreground/20 focus:outline-none focus:border-cyan-500/50"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest">Arguments (JSON)</label>
                          <textarea
                            value={mcpArgs}
                            onChange={e => setMcpArgs(e.target.value)}
                            rows={4}
                            className="mt-1 w-full rounded-lg border border-border/40 bg-black/40 px-3 py-2 text-xs font-mono text-cyan-200/70 placeholder:text-muted-foreground/20 focus:outline-none focus:border-cyan-500/50 resize-none"
                          />
                        </div>
                        <button
                          onClick={invokeMcp}
                          disabled={busy || !mcpTool.trim()}
                          className="w-full flex items-center justify-center gap-2 rounded-lg bg-cyan-500/15 border border-cyan-500/35 px-4 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-40 transition-colors"
                        >
                          {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                          {busy ? 'Invoking…' : 'Invoke Tool'}
                        </button>
                        {result && (
                          <div className="rounded-lg border border-border/30 bg-black/50 px-4 py-3 font-mono text-xs text-foreground/60 max-h-32 overflow-auto whitespace-pre-wrap">
                            {result}
                          </div>
                        )}
                        <div className="flex items-start gap-2 rounded-lg border border-amber-500/15 bg-amber-500/5 p-3">
                          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-amber-400/70 leading-relaxed">
                            Offline mode: tool invocations are queued as BLOC-CR records and executed in sequence on reconnect. Each queued call is cryptographically ordered — no silent drops, no ordering ambiguity.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

            </AnimatePresence>
          </div>
        </div>

        {/* ── Receipt chain summary */}
        <div className="mt-6 grid sm:grid-cols-4 gap-3">
          {[
            { tag: 'BLOC-CR', desc: 'Every automation action receipted', color: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/5' },
            { tag: 'BSYN-CR', desc: 'Queue drains proved on reconnect',  color: 'text-blue-400   border-blue-500/25   bg-blue-500/5'   },
            { tag: 'LSOA-CR', desc: 'Agent action fully sealed',         color: 'text-violet-400 border-violet-500/25 bg-violet-500/5' },
            { tag: 'MCP-CR',  desc: 'Tool invocation chain receipt',     color: 'text-cyan-400   border-cyan-500/25   bg-cyan-500/5'   },
          ].map(({ tag, desc, color }) => (
            <div key={tag} className={`rounded-xl border px-4 py-3 flex items-center gap-3 ${color}`}>
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${color.split(' ')[0]}`} />
              <div>
                <div className={`text-xs font-mono font-bold ${color.split(' ')[0]}`}>{tag}</div>
                <div className="text-[11px] text-muted-foreground/50">{desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PatentBadge({ status }: { status: typeof PATENT_609 }) {
  const map: Record<string, { label: string; cls: string }> = {
    preparing: { label: 'Preparing',      cls: 'border-muted text-muted-foreground' },
    submitted: { label: 'Filed',          cls: 'border-amber-500/40 text-amber-400' },
    pending:   { label: 'Patent Pending', cls: 'border-emerald-500/40 text-emerald-400' },
    granted:   { label: 'Granted',        cls: 'border-primary/40 text-primary' },
  };
  const s = map[status.stage] ?? map.preparing;
  return (
    <span className={`text-[13px] font-mono px-2 py-0.5 rounded border ${s.cls} bg-background/50`}>
      {s.label}
    </span>
  );
}

export default function OfflineBusinessOps() {
  const patents = [PATENT_609, PATENT_610, PATENT_611, PATENT_612];

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ══════════════════════════════════════════════════════════════ HERO */}
      <section className="relative overflow-hidden border-b border-border/60 bg-[#06100a]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(52,211,153,0.08),transparent_65%)] pointer-events-none" />
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage: 'linear-gradient(to right,currentColor 1px,transparent 1px),linear-gradient(to bottom,currentColor 1px,transparent 1px)',
            backgroundSize: '44px 44px',
            color: 'rgb(52,211,153)',
            maskImage: 'radial-gradient(ellipse at top, black, transparent 70%)',
          }}
        />

        <div className="relative mx-auto max-w-5xl px-6 py-20 sm:py-28 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/8 px-4 py-1.5 text-sm font-mono text-emerald-400 mb-6">
              <Server className="h-3.5 w-3.5" />
              FAM-BO · GP-#609–#612 · PCM-CCCCXCVI–CCCCXCIX
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-tight mb-5">
              Your business runs when the{' '}
              <span className="text-emerald-400">network doesn't</span>
            </h1>

            <p className="text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-4">
              Four patent-pending mechanisms keeping business operations fully chain-receipted
              during an air-gap — every change, every report, every reconnection, every proof
              of continued operation — without any network connectivity.
            </p>
            <p className="text-sm text-muted-foreground/60 max-w-2xl mx-auto leading-relaxed mb-10">
              Business Log-Of-Change receipts prove every offline mutation.
              Report Proof receipts bind analytics to exact data states.
              Sync Provenance tokens make reconnection unambiguous.
              Business Continuity receipts prove normal operations for SLA and insurance.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link href="/on-prem-deploy"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-5 py-2.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-all">
                <Download className="h-4 w-4" />
                Install SpiderClaw
              </Link>
              <Link href="/bo-agent-dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-primary/15 border border-primary/40 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/25 transition-all">
                <Layers className="h-4 w-4" />
                Agent Dashboard
              </Link>
              <Link href="/offline-governance-proof"
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/50 px-5 py-2.5 text-sm font-semibold hover:border-emerald-400/40 hover:text-emerald-300 transition-all">
                Governance proof chain
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ════════════════════════════════════════════ FOUR MECHANISMS */}
      <section className="border-b border-border/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-12 text-center"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              FAM-BO · Four Operation Mechanisms
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold">
              From mutation to reconnect.{' '}
              <span className="text-primary">All receipted.</span>
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto text-sm leading-relaxed">
              Each mechanism addresses a different phase of offline business operations.
              They stack — BLOC provides the change log that BREP, BSYN, and BCTR build upon.
            </p>
          </motion.div>

          <div className="grid lg:grid-cols-2 gap-6">
            {MECHANISMS.map((m, i) => {
              const Icon = m.icon;
              return (
                <motion.div
                  key={m.receipt}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.5, delay: (i % 2) * 0.08 }}
                  className={`rounded-2xl border p-7 ${m.color}`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${m.badge}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[13px] font-mono px-2 py-0.5 rounded border ${m.badge}`}>
                            {m.receipt}
                          </span>
                          <span className="text-[13px] font-mono text-muted-foreground/50">{m.gp}</span>
                        </div>
                        <h3 className="font-display font-bold text-base">{m.title}</h3>
                      </div>
                    </div>
                    <PatentBadge status={patents[i]} />
                  </div>
                  <p className={`text-xs font-mono mb-3 ${m.badge.split(' ')[0]}`}>{m.tagline}</p>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-5">{m.body}</p>
                  <div className="space-y-1.5">
                    {m.claims.map(c => (
                      <div key={c} className="flex items-start gap-2 text-xs text-muted-foreground/75">
                        <ChevronRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary/50" />
                        {c}
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════ LIVE OPS LOG DEMO */}
      <section className="border-b border-border/40 py-20 bg-gradient-to-br from-card/30 via-background to-background">
        <div className="mx-auto max-w-5xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-10"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              FAM-BO · Live Operations Demo
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-3">
              A full business day, offline
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl">
              Every invoice, contract, and report gets a BLOC or BREP receipt as it happens.
              When the network comes back, BSYN seals the reconnect event.
              The demo loops — watch the cycle from air-gap to sync.
            </p>
          </motion.div>
          <OpsLogDemo />
        </div>
      </section>

      {/* ════════════════════════════════════════ HOW BSYN RECONNECT WORKS */}
      <section className="border-b border-border/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-12 text-center"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-blue-400 mb-3">
              BSYN-CR · Reconnect Safely
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold">
              Coming back online.{' '}
              <span className="text-blue-400">Nothing is ambiguous.</span>
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                phase: '01 · Offline',
                icon:  WifiOff,
                color: 'text-amber-400',
                bg:    'border-amber-500/25 bg-amber-500/5',
                head:  'Operations running',
                body:  'BLOC chain accumulates mutation receipts. Every change gets a prevHash-linked receipt. BCTR measures activity rates against the baseline anchored at last sync.',
                items: ['BLOC-001 through BLOC-N generated', 'BREP receipts seal each report', 'BCTR baseline comparison running'],
              },
              {
                phase: '02 · Network restored',
                icon:  RefreshCw,
                color: 'text-blue-400',
                bg:    'border-blue-500/25 bg-blue-500/5',
                head:  'BSYN-CR generating',
                body:  'BSYN-CR packages the offline BLOC chain segment into a delta proof. Conflicts from multiple nodes are surfaced explicitly. Pre-sync and post-sync chain tips are bound.',
                items: ['Delta proof: offline BLOC segment included', 'Conflicts surfaced — never silently merged', 'Pre/post sync chain tips bound in receipt'],
              },
              {
                phase: '03 · Sync complete',
                icon:  Wifi,
                color: 'text-emerald-400',
                bg:    'border-emerald-500/25 bg-emerald-500/5',
                head:  'Cloud absorbs changes',
                body:  'Cloud system verifies the BSYN delta proof against the local BLOC chain. Total ordering from chain sequence eliminates ambiguity. Sync event is permanently sealed.',
                items: ['0 ambiguities about mutation ordering', 'Every conflict visible before merge', 'BSYN-CR permanently seals the event'],
              },
            ].map(s => {
              const Icon = s.icon;
              return (
                <motion.div
                  key={s.phase}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.45 }}
                  className={`rounded-2xl border p-6 ${s.bg}`}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${s.bg}`}>
                      <Icon className={`w-5 h-5 ${s.color}`} />
                    </div>
                    <div>
                      <div className={`text-[13px] font-mono ${s.color} opacity-70`}>{s.phase}</div>
                      <div className="font-semibold text-sm">{s.head}</div>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-4">{s.body}</p>
                  <div className="space-y-1.5">
                    {s.items.map(item => (
                      <div key={item} className="flex items-start gap-2 text-xs text-muted-foreground/75">
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${s.color} opacity-60`} />
                        {item}
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ═════════════════════════════════════════════════ USE CASES */}
      <section className="border-b border-border/40 py-20 bg-gradient-to-br from-emerald-950/10 via-background to-background">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-12"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              Who it's built for
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold">
              Operations that can't pause when the{' '}
              <span className="text-primary">network does</span>
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-5">
            {USE_CASES.map((u, i) => {
              const Icon = u.icon;
              return (
                <motion.div
                  key={u.head}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.08 }}
                  className={`flex items-start gap-4 rounded-xl border p-5 ${u.bg}`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${u.bg} shrink-0`}>
                    <Icon className={`w-5 h-5 ${u.color}`} />
                  </div>
                  <div>
                    <div className={`font-semibold mb-1.5 ${u.color}`}>{u.head}</div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{u.body}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════ SPREADSHEET AUTOMATION */}
      <section className="border-b border-border/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-12"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-amber-400 mb-3">
              FAM-BO · Spreadsheet Replacement
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-3">
              Every manual entry you're still doing.{' '}
              <span className="text-amber-400">Automated and receipted.</span>
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl">
              These are the exact spreadsheet operations teams run manually today — copy-pasting rows,
              exporting CSVs, reconciling after outages. FAM-BO eliminates every one of them
              and replaces them with cryptographic receipts that are auditable without admin access.
            </p>
          </motion.div>

          <div className="rounded-2xl border border-border overflow-hidden">
            {/* Header */}
            <div className="grid grid-cols-[1fr_auto_1fr] bg-card/80 border-b border-border px-6 py-3 text-[11px] font-mono uppercase tracking-widest text-muted-foreground/50">
              <span className="flex items-center gap-2"><FileSpreadsheet className="w-3.5 h-3.5" /> Manual spreadsheet operation</span>
              <span />
              <span className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400/60" /> FAM-BO automated receipt</span>
            </div>

            {[
              {
                manual:   'Invoice entry log — paste new rows into a shared Google Sheet or Excel file each time an invoice is created, updated, or voided',
                receipt:  'BLOC-CR',
                auto:     'Every invoice mutation (create / update / void) auto-commits a HMAC-SHA-256 BLOC receipt with actor ID, delta hash, and prevHash chain link — no manual entry',
                color:    'emerald',
              },
              {
                manual:   'Expense report export — manually run a CSV export, rename the file, attach it to an email, and hand-reconcile line items back to source records',
                receipt:  'BREP-CR',
                auto:     'BREP-CR binds every report to the exact Merkle root of the input data set — any downstream edit invalidates the receipt. No CSV, no manual attachment',
                color:    'violet',
              },
              {
                manual:   'Contract signature log — copy DocuSign or PDF timestamps into a tracker spreadsheet; manually audit who signed what and when',
                receipt:  'BLOC-CR',
                auto:     'Contract sign events commit a BLOC receipt with signer identity key, document hash, and timestamp — chain-linked, verifiable offline without DocuSign access',
                color:    'emerald',
              },
              {
                manual:   'Post-outage reconciliation worksheet — after a network outage, manually compare local files to cloud records, list discrepancies, email IT, wait for resolution',
                receipt:  'BSYN-CR',
                auto:     'BSYN-CR auto-generates a delta proof the moment the network restores — every offline mutation, in order, with all conflicts explicitly surfaced before any merge',
                color:    'blue',
              },
              {
                manual:   'Customer record change log — manually note who changed a customer record, copy the old and new values into a change-log tab, date-stamp each row',
                receipt:  'BLOC-CR',
                auto:     'Customer record mutations auto-commit BLOC receipts with prevHash linking — a tamper-evident change log with no manual tracking and no admin required to verify',
                color:    'emerald',
              },
              {
                manual:   'SLA / continuity checklist — fill in a Word or Sheets template after an outage documenting that operations continued, gather signatures, submit to insurer or regulator',
                receipt:  'BCTR-CR',
                auto:     'BCTR-CR generates a self-contained JSON continuity bundle with cryptographic proof of operational activity during the gap — accepted directly for SLA and insurance submissions',
                color:    'amber',
              },
            ].map((row, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ delay: i * 0.05 }}
                className="grid grid-cols-[1fr_auto_1fr] items-start gap-4 px-6 py-5 border-b border-border/40 last:border-0 hover:bg-white/[0.015] transition-colors"
              >
                {/* Manual side */}
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg border border-rose-500/25 bg-rose-500/8 flex items-center justify-center shrink-0 mt-0.5">
                    <X className="w-3.5 h-3.5 text-rose-400/70" />
                  </div>
                  <p className="text-sm text-muted-foreground/70 leading-relaxed">{row.manual}</p>
                </div>

                {/* Arrow */}
                <div className="flex flex-col items-center gap-1 pt-1">
                  <ArrowRight className="w-4 h-4 text-muted-foreground/30" />
                  <span className={`text-[11px] font-mono px-1.5 py-0.5 rounded border ${
                    row.color === 'emerald' ? 'border-emerald-500/30 text-emerald-400/70 bg-emerald-500/8' :
                    row.color === 'violet'  ? 'border-violet-500/30 text-violet-400/70 bg-violet-500/8' :
                    row.color === 'blue'    ? 'border-blue-500/30 text-blue-400/70 bg-blue-500/8' :
                                             'border-amber-500/30 text-amber-400/70 bg-amber-500/8'
                  }`}>{row.receipt}</span>
                </div>

                {/* Auto side */}
                <div className="flex items-start gap-3">
                  <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${
                    row.color === 'emerald' ? 'border-emerald-500/25 bg-emerald-500/8' :
                    row.color === 'violet'  ? 'border-violet-500/25 bg-violet-500/8' :
                    row.color === 'blue'    ? 'border-blue-500/25 bg-blue-500/8' :
                                             'border-amber-500/25 bg-amber-500/8'
                  }`}>
                    <CheckCircle2 className={`w-3.5 h-3.5 ${
                      row.color === 'emerald' ? 'text-emerald-400/70' :
                      row.color === 'violet'  ? 'text-violet-400/70' :
                      row.color === 'blue'    ? 'text-blue-400/70' :
                                               'text-amber-400/70'
                    }`} />
                  </div>
                  <p className="text-sm text-foreground/80 leading-relaxed">{row.auto}</p>
                </div>
              </motion.div>
            ))}
          </div>

          <motion.p
            initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
            className="mt-5 text-center text-xs text-muted-foreground/35 font-mono"
          >
            All six operations run offline with no network dependency · receipts chain-link to each other · auditable without system access
          </motion.p>
        </div>
      </section>

      {/* ════════════════════════════════════ RASPBERRY PI DEPLOYMENT */}
      <section className="border-b border-border/40 py-20 bg-gradient-to-br from-cyan-950/10 via-background to-background">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-12"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-cyan-400 mb-3">
              Hardware Deployment · Pi Node
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-3">
              Plug it in.{' '}
              <span className="text-cyan-400">Governance starts immediately.</span>
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl">
              We ship a Raspberry Pi pre-loaded with SpiderClaw and FAM-BO. When your customer
              receives it, they connect it directly to any machine already on the network they want
              governed — one crossover Ethernet cable, no switch, no router configuration, no IT ticket.
            </p>
          </motion.div>

          {/* Network topology diagram */}
          <div className="rounded-2xl border border-cyan-500/20 bg-[#04100f] p-8 mb-10 overflow-x-auto">
            <div className="flex items-center justify-center gap-0 min-w-[520px]">

              {/* Pi node */}
              <div className="flex flex-col items-center gap-2">
                <div className="w-20 h-20 rounded-2xl border border-cyan-500/40 bg-cyan-500/8 flex flex-col items-center justify-center gap-1">
                  <Cpu className="w-7 h-7 text-cyan-400" />
                  <span className="text-[10px] font-mono text-cyan-400/70">GP NODE</span>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground/50 text-center leading-tight">Raspberry Pi<br/>SpiderClaw + FAM-BO<br/><span className="text-cyan-400/60">10.0.0.1</span></span>
              </div>

              {/* Crossover cable */}
              <div className="flex flex-col items-center gap-1 px-3">
                <div className="flex items-center gap-1">
                  <div className="w-3 h-0.5 bg-cyan-500/40" />
                  <div className="w-16 h-0.5 bg-cyan-500/60 border-dashed" style={{ borderTop: '1px dashed rgba(34,211,238,0.5)', height: 0 }} />
                  <Cable className="w-4 h-4 text-cyan-400/60" />
                  <div className="w-16 h-0.5 bg-cyan-500/60 border-dashed" style={{ borderTop: '1px dashed rgba(34,211,238,0.5)', height: 0 }} />
                  <div className="w-3 h-0.5 bg-cyan-500/40" />
                </div>
                <span className="text-[10px] font-mono text-muted-foreground/35 whitespace-nowrap">crossover Ethernet</span>
              </div>

              {/* Workstation on governed network */}
              <div className="flex flex-col items-center gap-2">
                <div className="w-20 h-20 rounded-2xl border border-border/60 bg-card/60 flex flex-col items-center justify-center gap-1">
                  <MonitorSmartphone className="w-7 h-7 text-muted-foreground/50" />
                  <span className="text-[10px] font-mono text-muted-foreground/40">WORKSTATION</span>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground/50 text-center leading-tight">Any LAN machine<br/>Browser → gp-node.local<br/><span className="text-muted-foreground/30">10.0.0.2</span></span>
              </div>

              {/* LAN switch */}
              <div className="flex flex-col items-center gap-1 px-3">
                <div className="flex items-center gap-1">
                  <div className="w-20 h-0.5 bg-border/40" />
                  <Network className="w-4 h-4 text-muted-foreground/30" />
                  <div className="w-20 h-0.5 bg-border/40" />
                </div>
                <span className="text-[10px] font-mono text-muted-foreground/50 whitespace-nowrap">existing LAN</span>
              </div>

              {/* Rest of network */}
              <div className="flex flex-col items-center gap-2">
                <div className="w-20 h-20 rounded-2xl border border-border/30 bg-card/30 flex flex-col items-center justify-center gap-1">
                  <HardDrive className="w-7 h-7 text-muted-foreground/50" />
                  <span className="text-[10px] font-mono text-muted-foreground/50">GOVERNED<br/>SYSTEMS</span>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground/30 text-center leading-tight">Servers, printers,<br/>workstations, OT gear<br/>being governed</span>
              </div>
            </div>
          </div>

          {/* Steps */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 mb-10">
            {[
              {
                step: '01',
                icon: Package,
                color: 'text-cyan-400',
                bg: 'border-cyan-500/25 bg-cyan-500/5',
                head: 'Receive the Pi',
                body: 'Ships pre-loaded with SpiderClaw, FAM-BO, and your org\'s governance profile. No OS setup, no package installs, no configuration files to edit.',
              },
              {
                step: '02',
                icon: Cable,
                color: 'text-emerald-400',
                bg: 'border-emerald-500/25 bg-emerald-500/5',
                head: 'Connect crossover cable',
                body: 'One Cat5e/Cat6 crossover cable from the Pi\'s Ethernet port directly into any machine already on the target network. No switch, no router port, no IT department.',
              },
              {
                step: '03',
                icon: Zap,
                color: 'text-amber-400',
                bg: 'border-amber-500/25 bg-amber-500/5',
                head: 'Auto-discovery',
                body: 'Pi assigns itself 10.0.0.1 and broadcasts mDNS as gp-node.local. Any browser on the LAN reaches the SpiderClaw dashboard in under 30 seconds of boot.',
              },
              {
                step: '04',
                icon: Database,
                color: 'text-violet-400',
                bg: 'border-violet-500/25 bg-violet-500/5',
                head: 'BLOC chain starts',
                body: 'FAM-BO begins recording every business operation mutation immediately. When connectivity to the cloud is available, BSYN-CR auto-generates the delta proof.',
              },
            ].map((s, i) => {
              const Icon = s.icon;
              return (
                <motion.div
                  key={s.step}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.07 }}
                  className={`rounded-2xl border p-5 ${s.bg}`}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${s.bg}`}>
                      <Icon className={`w-5 h-5 ${s.color}`} />
                    </div>
                    <span className={`text-[13px] font-mono ${s.color} opacity-60`}>{s.step}</span>
                  </div>
                  <div className={`font-semibold text-sm mb-2 ${s.color}`}>{s.head}</div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{s.body}</p>
                </motion.div>
              );
            })}
          </div>

          {/* Network spec callout */}
          <div className="grid md:grid-cols-3 gap-4">
            {[
              {
                label: 'Cable type',
                value: 'Cat5e or Cat6 crossover (or auto-MDI/X straight-through)',
                icon: Cable,
                color: 'text-cyan-400',
              },
              {
                label: 'IP addressing',
                value: 'Static 10.0.0.1 on Pi · 10.0.0.2 on workstation · mDNS gp-node.local broadcast',
                icon: Network,
                color: 'text-emerald-400',
              },
              {
                label: 'No internet required',
                value: 'Full FAM-BO governance runs air-gapped · BSYN-CR queued until connectivity available',
                icon: WifiOff,
                color: 'text-amber-400',
              },
            ].map(spec => {
              const Icon = spec.icon;
              return (
                <div key={spec.label} className="flex items-start gap-3 rounded-xl border border-border/50 bg-card/30 p-4">
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${spec.color}`} />
                  <div>
                    <div className="text-xs font-mono text-muted-foreground/50 mb-1">{spec.label}</div>
                    <div className="text-sm text-foreground/80 leading-snug">{spec.value}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════ SDK & FULL-STACK INSTALL */}
      <section className="border-b border-border/40 py-20 bg-gradient-to-br from-card/40 via-background to-background">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-10"
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              Full-Stack Deployment · SDK &amp; Install
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-3">
              Install commands and SDK access.{' '}
              <span className="text-primary">Subscribers only.</span>
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl">
              The Pi install script, developer SDK, and node registration token are
              gated to active subscriptions. Sign in and subscribe to unlock. Every command
              is scoped to your org — tokens are not transferable.
            </p>
          </motion.div>

          <SpiderClawPaywallGate label="SpiderClaw SDK &amp; install commands">
            <div className="grid lg:grid-cols-2 gap-6">

              {/* Pi deploy install */}
              <div className="rounded-2xl border border-emerald-500/25 bg-[#04100a] overflow-hidden">
                <div className="flex items-center gap-3 px-5 py-3 border-b border-emerald-500/15 bg-emerald-500/5">
                  <Cpu className="w-4 h-4 text-emerald-400" />
                  <span className="text-[11px] font-mono uppercase tracking-widest text-emerald-400/70">Raspberry Pi · Node Install</span>
                </div>
                <div className="p-5 space-y-4 font-mono text-xs">
                  <div>
                    <div className="text-muted-foreground/40 mb-1.5">1 · Flash &amp; boot</div>
                    <div className="rounded-lg bg-black/40 border border-emerald-500/15 px-4 py-3 text-emerald-300 select-all leading-relaxed">
                      # Pi ships pre-flashed — skip if ordered from us<br />
                      curl -fsSL https://kojie.works/spiderclaw/install.sh | bash
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground/40 mb-1.5">2 · Register node to your org</div>
                    <div className="rounded-lg bg-black/40 border border-emerald-500/15 px-4 py-3 text-emerald-300 select-all leading-relaxed">
                      spiderclaw node register \<br />
                      {'  '}--org-token <span className="text-amber-400">$SPIDERCLAW_ORG_TOKEN</span> \<br />
                      {'  '}--profile offline-business-ops \<br />
                      {'  '}--name "site-alpha-pi-001"
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground/40 mb-1.5">3 · Start agent daemon</div>
                    <div className="rounded-lg bg-black/40 border border-emerald-500/15 px-4 py-3 text-emerald-300 select-all">
                      spiderclaw agent start --all-fam-bo
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground/40 mb-1.5">4 · Open dashboard</div>
                    <div className="rounded-lg bg-black/40 border border-emerald-500/15 px-4 py-3 text-emerald-300 select-all">
                      open http://gp-node.local/bo-agent-dashboard
                    </div>
                  </div>
                </div>
              </div>

              {/* Developer SDK */}
              <div className="rounded-2xl border border-cyan-500/25 bg-[#040d10] overflow-hidden">
                <div className="flex items-center gap-3 px-5 py-3 border-b border-cyan-500/15 bg-cyan-500/5">
                  <Database className="w-4 h-4 text-cyan-400" />
                  <span className="text-[11px] font-mono uppercase tracking-widest text-cyan-400/70">Developer SDK · TypeScript / Node</span>
                </div>
                <div className="p-5 space-y-4 font-mono text-xs">
                  <div>
                    <div className="text-muted-foreground/40 mb-1.5">Install</div>
                    <div className="rounded-lg bg-black/40 border border-cyan-500/15 px-4 py-3 text-cyan-300 select-all">
                      npm install @guardian-posse/spiderclaw-sdk
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground/40 mb-1.5">Initialize with your org token</div>
                    <div className="rounded-lg bg-black/40 border border-cyan-500/15 px-4 py-3 text-cyan-200 select-all leading-relaxed">
                      <span className="text-muted-foreground/50">import</span> {'{ SpiderClaw }'} <span className="text-muted-foreground/50">from</span> <span className="text-amber-400">'@guardian-posse/spiderclaw-sdk'</span>;<br /><br />
                      <span className="text-muted-foreground/50">const</span> sc = <span className="text-muted-foreground/50">new</span> <span className="text-cyan-300">SpiderClaw</span>({'{'}<br />
                      {'  '}orgToken: <span className="text-amber-400">process.env.SPIDERCLAW_ORG_TOKEN</span>,<br />
                      {'  '}profile: <span className="text-amber-400">'offline-business-ops'</span>,<br />
                      {'}'});
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground/40 mb-1.5">Emit a BLOC-CR receipt</div>
                    <div className="rounded-lg bg-black/40 border border-cyan-500/15 px-4 py-3 text-cyan-200 select-all leading-relaxed">
                      <span className="text-muted-foreground/50">await</span> sc.<span className="text-cyan-300">bloc</span>({'{'}<br />
                      {'  '}type: <span className="text-amber-400">'invoice.create'</span>,<br />
                      {'  '}entityId: invoice.id,<br />
                      {'  '}actorId: user.id,<br />
                      {'  '}delta: invoice,<br />
                      {'}'});
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Org token note */}
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-5 py-4">
              <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-muted-foreground/70 leading-relaxed">
                <span className="text-amber-400 font-semibold">Your org token is scoped to your subscription.</span>{' '}
                It authorises node registration and SDK calls. Do not share it — any node registered with your token
                counts against your seat limit. Rotate it from your account dashboard if compromised.
              </div>
            </div>
          </SpiderClawPaywallGate>
        </div>
      </section>

      <LocalAutomationBridge />

      {/* ══════════════════════════════════════════════════════════════ CTA */}
      <section className="py-20 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              Complete the stack
            </div>
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-4">
              Governance + Business Ops.{' '}
              <span className="text-emerald-400">One install.</span>
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed mb-8 max-w-xl mx-auto">
              SpiderClaw ships with FAM-PG (governance proof) and FAM-BO (business ops continuity)
              built in. BLOC/BREP/BSYN/BCTR receipts are generated automatically alongside
              SCHC/AGPP/PHAR/XNWT — no additional configuration.
            </p>

            <div className="grid sm:grid-cols-2 gap-4 max-w-xl mx-auto mb-8">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-left">
                <div className="text-[13px] font-mono text-emerald-400/70 mb-2">FAM-BO (this page)</div>
                <div className="space-y-1 text-xs text-muted-foreground/70">
                  {['BLOC-CR — change log', 'BREP-CR — report proof', 'BSYN-CR — sync token', 'BCTR-CR — continuity'].map(i => (
                    <div key={i} className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400/60 shrink-0" />
                      {i}
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4 text-left">
                <div className="text-[13px] font-mono text-cyan-400/70 mb-2">FAM-PG (governance proof)</div>
                <div className="space-y-1 text-xs text-muted-foreground/70">
                  {['SCHC-CR — hash chain', 'AGPP-CR — auditor bundle', 'PHAR-CR — physical QR', 'XNWT-CR — cross-node'].map(i => (
                    <div key={i} className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-cyan-400/60 shrink-0" />
                      {i}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 mb-8">
              <Link href="/on-prem-deploy"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors">
                <Download className="w-4 h-4" />
                Install SpiderClaw
              </Link>
              <Link href="/offline-governance-proof"
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/8 px-6 py-3 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/15 transition-colors">
                Governance proof chain
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <SpiderClawPaywallGate label="install command" showInstallToken>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/8 px-4 py-2 text-xs font-mono text-primary/80">
                <Terminal className="w-3.5 h-3.5 text-primary" />
                curl -fsSL https://kojie.works/spiderclaw/install.sh | bash
              </div>
            </SpiderClawPaywallGate>

            <p className="mt-8 text-[13px] text-muted-foreground/40 leading-relaxed">
              FAM-BO · BLOC-CR (GP-#609) · BREP-CR (GP-#610) · BSYN-CR (GP-#611) · BCTR-CR (GP-#612) ·
              PCM-CCCCXCVI–CCCCXCIX · stage: preparing · Guardian Posse LLC
            </p>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
