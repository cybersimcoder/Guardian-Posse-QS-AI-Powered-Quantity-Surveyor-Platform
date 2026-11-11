// ComplianceAgentDashboard.tsx
// Offline Business Ops — Browser dashboard for monitoring & tasking compliance agents

import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { SpiderClawPaywallGate } from "@/components/SpiderClawPaywallGate";
import {
  Activity, AlertTriangle, ArrowLeft, BarChart2, CheckCircle2,
  ChevronRight, Clock, Cpu, Database, FileText, GitMerge,
  HardDrive, Layers, Network, Package, Play, Plus, RefreshCw,
  Server, Shield, Terminal, Wifi, WifiOff, X, Zap, Circle,
  ListTodo, Radio, SquareCheck,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

type AgentStatus = 'running' | 'idle' | 'syncing' | 'blocked' | 'scheduled';
type TaskStatus  = 'queued' | 'running' | 'done' | 'failed';
type TaskPriority = 'critical' | 'high' | 'normal';
type ReceiptType = 'BLOC-CR' | 'BREP-CR' | 'BSYN-CR' | 'BCTR-CR' | 'AUDIT' | 'NODE';

interface Agent {
  id: string;
  label: string;
  receipt: ReceiptType;
  icon: React.ElementType;
  status: AgentStatus;
  load: number;          // 0-100
  receiptsToday: number;
  lastSeen: string;
  color: string;
  bg: string;
  description: string;
}

interface Task {
  id: string;
  agentId: string;
  receipt: ReceiptType;
  label: string;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
  queuedAt: string;
  completedAt?: string;
  error?: string;
}

interface Receipt {
  id: string;
  receipt: ReceiptType;
  entity: string;
  actor: string;
  ts: string;
  agentId: string;
}

// ─── Initial data ─────────────────────────────────────────────────────────────

const INIT_AGENTS: Agent[] = [
  {
    id: 'bloc', label: 'BLOC-AGENT', receipt: 'BLOC-CR', icon: Database,
    status: 'running', load: 62, receiptsToday: 14, lastSeen: 'now',
    color: 'text-emerald-400', bg: 'border-emerald-500/30 bg-emerald-500/8',
    description: 'Mutation receipt generator — chains every business data change',
  },
  {
    id: 'brep', label: 'BREP-AGENT', receipt: 'BREP-CR', icon: BarChart2,
    status: 'idle', load: 12, receiptsToday: 3, lastSeen: '2m ago',
    color: 'text-violet-400', bg: 'border-violet-500/30 bg-violet-500/8',
    description: 'Report proof generator — Merkle-binds reports to exact data state',
  },
  {
    id: 'bsyn', label: 'BSYN-AGENT', receipt: 'BSYN-CR', icon: GitMerge,
    status: 'scheduled', load: 0, receiptsToday: 1, lastSeen: '18m ago',
    color: 'text-blue-400', bg: 'border-blue-500/30 bg-blue-500/8',
    description: 'Sync provenance token — seals reconnect events with delta proofs',
  },
  {
    id: 'bctr', label: 'BCTR-AGENT', receipt: 'BCTR-CR', icon: Clock,
    status: 'running', load: 28, receiptsToday: 2, lastSeen: 'now',
    color: 'text-amber-400', bg: 'border-amber-500/30 bg-amber-500/8',
    description: 'Continuity receipt generator — proves normal operations during gaps',
  },
  {
    id: 'audit', label: 'AUDIT-AGENT', receipt: 'AUDIT', icon: Shield,
    status: 'syncing', load: 88, receiptsToday: 7, lastSeen: 'now',
    color: 'text-cyan-400', bg: 'border-cyan-500/30 bg-cyan-500/8',
    description: 'Cross-chain integrity verifier — validates prevHash linkage across all chains',
  },
  {
    id: 'node', label: 'NODE-AGENT', receipt: 'NODE', icon: Cpu,
    status: 'running', load: 41, receiptsToday: 48, lastSeen: 'now',
    color: 'text-primary', bg: 'border-primary/30 bg-primary/8',
    description: 'Pi node monitor — tracks hardware health, network state, and chain storage',
  },
];

const INIT_TASKS: Task[] = [
  { id: 't1', agentId: 'audit', receipt: 'AUDIT',   label: 'Full chain integrity scan — all BLOC receipts', priority: 'critical', status: 'running',  progress: 67, queuedAt: '06:00:00' },
  { id: 't2', agentId: 'bctr',  receipt: 'BCTR-CR', label: 'Generate Q3 continuity bundle for insurance submission', priority: 'high',     status: 'queued',   progress: 0,  queuedAt: '09:15:22' },
  { id: 't3', agentId: 'brep',  receipt: 'BREP-CR', label: 'Bind July expense report to BLOC chain segment', priority: 'high',     status: 'queued',   progress: 0,  queuedAt: '10:02:11' },
  { id: 't4', agentId: 'bsyn',  receipt: 'BSYN-CR', label: 'Prepare delta proof for pending cloud reconnect', priority: 'normal',   status: 'queued',   progress: 0,  queuedAt: '11:44:05' },
  { id: 't5', agentId: 'bloc',  receipt: 'BLOC-CR', label: 'Flush mutation queue — 6 pending receipts', priority: 'normal',   status: 'done',     progress: 100, queuedAt: '05:30:00', completedAt: '05:30:18' },
  { id: 't6', agentId: 'node',  receipt: 'NODE',    label: 'Prune chain storage — rotate BLOC receipts > 90 days', priority: 'normal',   status: 'failed',   progress: 44, queuedAt: '04:00:00', error: 'Insufficient storage — 94% full on /dev/mmcblk0p2' },
];

const INIT_RECEIPTS: Receipt[] = [
  { id: 'r1', receipt: 'BLOC-CR', entity: 'INV-2026-0722-001', actor: 'alice@brownai.com', ts: '06:12:03', agentId: 'bloc' },
  { id: 'r2', receipt: 'BLOC-CR', entity: 'CTR-2026-001',      actor: 'bob@brownai.com',   ts: '09:44:17', agentId: 'bloc' },
  { id: 'r3', receipt: 'BREP-CR', entity: 'RPT-Q2-2026',       actor: 'system',            ts: '10:00:01', agentId: 'brep' },
  { id: 'r4', receipt: 'BLOC-CR', entity: 'INV-2026-0722-002', actor: 'alice@brownai.com', ts: '10:22:45', agentId: 'bloc' },
  { id: 'r5', receipt: 'AUDIT',   entity: 'CHAIN-VERIFY-001',  actor: 'audit-agent',       ts: '11:00:00', agentId: 'audit' },
  { id: 'r6', receipt: 'BCTR-CR', entity: 'BCTR-2026-07-22',   actor: 'system',            ts: '12:00:00', agentId: 'bctr' },
  { id: 'r7', receipt: 'BSYN-CR', entity: 'SYNC-2026-07-22',   actor: 'bsyn-agent',        ts: '14:30:00', agentId: 'bsyn' },
  { id: 'r8', receipt: 'NODE',    entity: 'HEALTH-CHECK-001',  actor: 'node-agent',        ts: '15:00:00', agentId: 'node' },
];

const TASK_TYPES = [
  { label: 'Flush mutation queue',               receipt: 'BLOC-CR' as ReceiptType, agentId: 'bloc'  },
  { label: 'Bind report to BLOC chain',          receipt: 'BREP-CR' as ReceiptType, agentId: 'brep'  },
  { label: 'Prepare delta proof for reconnect',  receipt: 'BSYN-CR' as ReceiptType, agentId: 'bsyn'  },
  { label: 'Generate continuity bundle',         receipt: 'BCTR-CR' as ReceiptType, agentId: 'bctr'  },
  { label: 'Run full chain integrity scan',      receipt: 'AUDIT'   as ReceiptType, agentId: 'audit' },
  { label: 'Prune chain storage',                receipt: 'NODE'    as ReceiptType, agentId: 'node'  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function receiptColor(r: ReceiptType) {
  switch (r) {
    case 'BLOC-CR': return { text: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/8' };
    case 'BREP-CR': return { text: 'text-violet-400',  border: 'border-violet-500/30',  bg: 'bg-violet-500/8'  };
    case 'BSYN-CR': return { text: 'text-blue-400',    border: 'border-blue-500/30',    bg: 'bg-blue-500/8'    };
    case 'BCTR-CR': return { text: 'text-amber-400',   border: 'border-amber-500/30',   bg: 'bg-amber-500/8'   };
    case 'AUDIT':   return { text: 'text-cyan-400',    border: 'border-cyan-500/30',    bg: 'bg-cyan-500/8'    };
    case 'NODE':    return { text: 'text-primary',     border: 'border-primary/30',     bg: 'bg-primary/8'     };
  }
}

function statusColor(s: AgentStatus) {
  switch (s) {
    case 'running':   return { dot: 'bg-emerald-400', label: 'text-emerald-400', text: 'Running' };
    case 'idle':      return { dot: 'bg-muted-foreground/40', label: 'text-muted-foreground/50', text: 'Idle' };
    case 'syncing':   return { dot: 'bg-blue-400',    label: 'text-blue-400',    text: 'Syncing' };
    case 'blocked':   return { dot: 'bg-rose-400',    label: 'text-rose-400',    text: 'Blocked' };
    case 'scheduled': return { dot: 'bg-amber-400',   label: 'text-amber-400',   text: 'Scheduled' };
  }
}

function priorityStyle(p: TaskPriority) {
  switch (p) {
    case 'critical': return 'border-rose-500/40 text-rose-400 bg-rose-500/8';
    case 'high':     return 'border-amber-500/40 text-amber-400 bg-amber-500/8';
    case 'normal':   return 'border-border text-muted-foreground/60 bg-card/50';
  }
}

function taskStatusIcon(s: TaskStatus) {
  switch (s) {
    case 'queued':  return <Clock className="w-3.5 h-3.5 text-muted-foreground/40" />;
    case 'running': return <RefreshCw className="w-3.5 h-3.5 text-blue-400 animate-spin" />;
    case 'done':    return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />;
    case 'failed':  return <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />;
  }
}

function nowTs() {
  return new Date().toTimeString().slice(0, 8);
}

function randId() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function AgentCard({ agent, onRun }: { agent: Agent; onRun: () => void }) {
  const s = statusColor(agent.status);
  const Icon = agent.icon;
  const isActive = agent.status === 'running' || agent.status === 'syncing';

  return (
    <motion.div
      layout
      className={`rounded-xl border p-4 ${agent.bg} flex flex-col gap-3 min-w-[200px]`}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${agent.bg}`}>
            <Icon className={`w-4 h-4 ${agent.color}`} />
          </div>
          <div>
            <div className={`text-[11px] font-mono font-bold ${agent.color}`}>{agent.label}</div>
            <div className={`text-[10px] font-mono ${s.label} flex items-center gap-1`}>
              <span className={`w-1.5 h-1.5 rounded-full ${s.dot} ${isActive ? 'animate-pulse' : ''}`} />
              {s.text}
            </div>
          </div>
        </div>
        <button
          onClick={onRun}
          className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors hover:bg-white/10 ${agent.bg}`}
          title="Queue task for agent"
        >
          <Play className={`w-3 h-3 ${agent.color}`} />
        </button>
      </div>

      {/* Load bar */}
      <div>
        <div className="flex justify-between text-[10px] font-mono text-muted-foreground/40 mb-1">
          <span>load</span><span>{agent.load}%</span>
        </div>
        <div className="h-1 rounded-full bg-white/5 overflow-hidden">
          <motion.div
            className={`h-full rounded-full ${
              agent.load > 80 ? 'bg-rose-400' : agent.load > 50 ? 'bg-amber-400' : agent.color.replace('text-', 'bg-')
            }`}
            animate={{ width: `${agent.load}%` }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        </div>
      </div>

      <div className="flex justify-between text-[10px] font-mono text-muted-foreground/40">
        <span>{agent.receiptsToday} receipts today</span>
        <span>{agent.lastSeen}</span>
      </div>
    </motion.div>
  );
}

function TaskRow({ task, agents, onRun, onDismiss }: {
  task: Task; agents: Agent[];
  onRun: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  const agent = agents.find(a => a.id === task.agentId);
  const rc = receiptColor(task.receipt);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 8 }}
      className={`rounded-lg border border-border/50 bg-card/30 p-3 ${task.status === 'failed' ? 'border-rose-500/30 bg-rose-500/5' : ''}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">{taskStatusIcon(task.status)}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${rc.border} ${rc.text} ${rc.bg}`}>
              {task.receipt}
            </span>
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${priorityStyle(task.priority)}`}>
              {task.priority}
            </span>
            {agent && (
              <span className="text-[10px] font-mono text-muted-foreground/35">{agent.label}</span>
            )}
          </div>
          <div className="text-xs text-foreground/80 leading-snug mb-1">{task.label}</div>
          {task.status === 'failed' && task.error && (
            <div className="text-[11px] text-rose-400/70 font-mono mt-1 leading-snug">{task.error}</div>
          )}
          {task.status === 'running' && (
            <div className="mt-2">
              <div className="h-1 rounded-full bg-white/5 overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-blue-400"
                  animate={{ width: `${task.progress}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
              <div className="text-[10px] font-mono text-blue-400/60 mt-0.5">{task.progress}%</div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {task.status === 'queued' && (
            <button
              onClick={() => onRun(task.id)}
              className="w-6 h-6 rounded border border-emerald-500/30 bg-emerald-500/8 flex items-center justify-center hover:bg-emerald-500/20 transition-colors"
              title="Run now"
            >
              <Play className="w-3 h-3 text-emerald-400" />
            </button>
          )}
          {(task.status === 'done' || task.status === 'failed') && (
            <button
              onClick={() => onDismiss(task.id)}
              className="w-6 h-6 rounded border border-border/40 flex items-center justify-center hover:bg-white/5 transition-colors"
              title="Dismiss"
            >
              <X className="w-3 h-3 text-muted-foreground/40" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function ReceiptRow({ r }: { r: Receipt }) {
  const rc = receiptColor(r.receipt);
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white/[0.015] hover:bg-white/[0.03] font-mono text-xs transition-colors"
    >
      <span className={`${rc.text} text-[10px] px-1.5 py-0.5 rounded border ${rc.border} ${rc.bg} shrink-0`}>
        {r.receipt}
      </span>
      <span className="text-muted-foreground/35 w-14 shrink-0">{r.ts}</span>
      <span className="text-foreground/70 flex-1 truncate">{r.entity}</span>
      <span className="text-muted-foreground/30 hidden sm:block truncate w-36">{r.actor}</span>
    </motion.div>
  );
}

// ─── New Task Modal ───────────────────────────────────────────────────────────

function NewTaskModal({ agents, onAdd, onClose }: {
  agents: Agent[];
  onAdd: (t: Task) => void;
  onClose: () => void;
}) {
  const [typeIdx, setTypeIdx] = useState(0);
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [label, setLabel] = useState(TASK_TYPES[0].label);

  const chosen = TASK_TYPES[typeIdx];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="relative w-full max-w-md rounded-2xl border border-border bg-[#07110a] p-6 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="text-[11px] font-mono text-primary uppercase tracking-widest">New Agent Task</div>
          <button onClick={onClose} className="w-7 h-7 rounded-lg border border-border flex items-center justify-center hover:bg-white/5">
            <X className="w-4 h-4 text-muted-foreground/50" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-wider block mb-2">Task type</label>
            <div className="grid grid-cols-2 gap-2">
              {TASK_TYPES.map((t, i) => {
                const rc = receiptColor(t.receipt);
                return (
                  <button
                    key={i}
                    onClick={() => { setTypeIdx(i); setLabel(t.label); }}
                    className={`text-left rounded-lg border p-2.5 transition-all text-xs ${
                      typeIdx === i ? `${rc.border} ${rc.bg}` : 'border-border/40 bg-card/30 hover:border-border'
                    }`}
                  >
                    <div className={`text-[10px] font-mono ${rc.text} mb-0.5`}>{t.receipt}</div>
                    <div className="text-foreground/70 leading-snug">{t.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-wider block mb-2">Description (optional)</label>
            <input
              value={label}
              onChange={e => setLabel(e.target.value)}
              className="w-full rounded-lg border border-border bg-card/40 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-primary/50"
              placeholder="Task description…"
            />
          </div>

          <div>
            <label className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-wider block mb-2">Priority</label>
            <div className="flex gap-2">
              {(['normal', 'high', 'critical'] as TaskPriority[]).map(p => (
                <button
                  key={p}
                  onClick={() => setPriority(p)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-mono capitalize transition-all ${
                    priority === p ? priorityStyle(p) : 'border-border/40 text-muted-foreground/40 hover:border-border'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 rounded-lg border border-border py-2.5 text-sm text-muted-foreground/60 hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              const agent = agents.find(a => a.id === chosen.agentId)!;
              onAdd({
                id: randId(),
                agentId: chosen.agentId,
                receipt: chosen.receipt,
                label,
                priority,
                status: 'queued',
                progress: 0,
                queuedAt: nowTs(),
              });
              onClose();
            }}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Queue task
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Chain health bar ─────────────────────────────────────────────────────────

const CHAINS = [
  { label: 'BLOC',  receipts: 14, color: 'bg-emerald-400', pct: 88 },
  { label: 'BREP',  receipts: 3,  color: 'bg-violet-400',  pct: 62 },
  { label: 'BSYN',  receipts: 1,  color: 'bg-blue-400',    pct: 44 },
  { label: 'BCTR',  receipts: 2,  color: 'bg-amber-400',   pct: 71 },
  { label: 'AUDIT', receipts: 7,  color: 'bg-cyan-400',    pct: 93 },
];

// ─── Main page ────────────────────────────────────────────────────────────────

export default function ComplianceAgentDashboard() {
  const [agents, setAgents] = useState<Agent[]>(INIT_AGENTS);
  const [tasks, setTasks]   = useState<Task[]>(INIT_TASKS);
  const [receipts, setReceipts] = useState<Receipt[]>(INIT_RECEIPTS);
  const [showNewTask, setShowNewTask] = useState(false);
  const [quickAgentId, setQuickAgentId] = useState<string | null>(null);
  const [networkState, setNetworkState] = useState<'offline' | 'online'>('offline');

  // Tick running tasks forward
  useEffect(() => {
    const t = setInterval(() => {
      setTasks(prev => prev.map(task => {
        if (task.status !== 'running') return task;
        const next = Math.min(task.progress + Math.floor(Math.random() * 8 + 2), 100);
        if (next >= 100) {
          // Emit a receipt
          const agent = INIT_AGENTS.find(a => a.id === task.agentId);
          setReceipts(r => [{
            id: randId(),
            receipt: task.receipt,
            entity: `${task.receipt.replace('-CR', '')}-${randId()}`,
            actor: agent?.id === 'node' || agent?.id === 'audit' ? 'system' : 'auto-agent',
            ts: nowTs(),
            agentId: task.agentId,
          }, ...r].slice(0, 24));
          return { ...task, status: 'done', progress: 100, completedAt: nowTs() };
        }
        return { ...task, progress: next };
      }));
    }, 900);
    return () => clearInterval(t);
  }, []);

  // Oscillate agent load slightly
  useEffect(() => {
    const t = setInterval(() => {
      setAgents(prev => prev.map(a => ({
        ...a,
        load: Math.max(0, Math.min(100, a.load + (Math.random() * 10 - 5))),
        lastSeen: ['running', 'syncing'].includes(a.status) ? 'now' : a.lastSeen,
      })));
    }, 3000);
    return () => clearInterval(t);
  }, []);

  // Toggle network state
  useEffect(() => {
    const t = setInterval(() => {
      setNetworkState(s => s === 'offline' ? 'online' : 'offline');
    }, 12000);
    return () => clearInterval(t);
  }, []);

  const runTask = useCallback((id: string) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status: 'running', progress: 0 } : t));
  }, []);

  const dismissTask = useCallback((id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
  }, []);

  const addTask = useCallback((task: Task) => {
    setTasks(prev => [task, ...prev]);
  }, []);

  const openNewTaskFor = useCallback((agentId: string) => {
    setQuickAgentId(agentId);
    setShowNewTask(true);
  }, []);

  const activeTasks  = tasks.filter(t => t.status === 'running');
  const queuedTasks  = tasks.filter(t => t.status === 'queued');
  const finishedTasks = tasks.filter(t => t.status === 'done' || t.status === 'failed');

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Header ────────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-30 border-b border-border/60 bg-background/90 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-6 py-3 flex items-center gap-4">
          <Link href="/offline-business-ops"
            className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground/50 hover:text-foreground transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Offline Business Ops
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/30" />
          <span className="text-xs font-mono text-primary">Agent Dashboard</span>
          <div className="ml-auto flex items-center gap-3">
            {/* Network indicator */}
            <AnimatePresence mode="wait">
              {networkState === 'offline' ? (
                <motion.div key="off" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="flex items-center gap-1.5 text-[11px] font-mono text-amber-400">
                  <WifiOff className="w-3.5 h-3.5" /> Air-gap active
                </motion.div>
              ) : (
                <motion.div key="on" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
                  <Wifi className="w-3.5 h-3.5" /> Network online
                </motion.div>
              )}
            </AnimatePresence>
            <button
              onClick={() => setShowNewTask(true)}
              className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> New task
            </button>
          </div>
        </div>
      </div>

      <SpiderClawPaywallGate label="Compliance Agent Dashboard">
      <><div className="mx-auto max-w-7xl px-6 py-8 space-y-8">

        {/* ── Agent status cards ─────────────────────────────────────── */}
        <section>
          <div className="flex items-center gap-3 mb-4">
            <Radio className="w-4 h-4 text-primary animate-pulse" />
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-muted-foreground/50">
              Active agents — {agents.filter(a => ['running','syncing'].includes(a.status)).length} live
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {agents.map(agent => (
              <AgentCard key={agent.id} agent={agent} onRun={() => openNewTaskFor(agent.id)} />
            ))}
          </div>
        </section>

        {/* ── Chain health ────────────────────────────────────────────── */}
        <section className="rounded-xl border border-border/50 bg-card/20 p-4">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-muted-foreground/40 mb-4">
            Chain health — receipt integrity scores
          </div>
          <div className="grid grid-cols-5 gap-3">
            {CHAINS.map(c => (
              <div key={c.label} className="space-y-1.5">
                <div className="flex justify-between text-[10px] font-mono text-muted-foreground/40">
                  <span>{c.label}</span><span>{c.pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                  <motion.div
                    className={`h-full rounded-full ${c.color}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${c.pct}%` }}
                    transition={{ duration: 1, ease: 'easeOut', delay: 0.2 }}
                  />
                </div>
                <div className="text-[10px] font-mono text-muted-foreground/30">{c.receipts} receipts</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Main content: task queue + receipt feed ─────────────────── */}
        <div className="grid lg:grid-cols-[1fr_420px] gap-6">

          {/* Task queue */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <ListTodo className="w-4 h-4 text-muted-foreground/40" />
                <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-muted-foreground/50">
                  Task queue
                </span>
                {activeTasks.length > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-blue-500/30 text-blue-400 bg-blue-500/8">
                    {activeTasks.length} running
                  </span>
                )}
                {queuedTasks.length > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-border/50 text-muted-foreground/50 bg-card/30">
                    {queuedTasks.length} queued
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              {/* Running first */}
              {activeTasks.length > 0 && (
                <div className="text-[10px] font-mono text-muted-foreground/30 px-1 mb-1 uppercase tracking-widest">Running</div>
              )}
              <AnimatePresence mode="popLayout">
                {activeTasks.map(t => (
                  <TaskRow key={t.id} task={t} agents={agents} onRun={runTask} onDismiss={dismissTask} />
                ))}
              </AnimatePresence>

              {queuedTasks.length > 0 && (
                <div className="text-[10px] font-mono text-muted-foreground/30 px-1 mb-1 mt-3 uppercase tracking-widest">Queued</div>
              )}
              <AnimatePresence mode="popLayout">
                {queuedTasks.map(t => (
                  <TaskRow key={t.id} task={t} agents={agents} onRun={runTask} onDismiss={dismissTask} />
                ))}
              </AnimatePresence>

              {finishedTasks.length > 0 && (
                <div className="text-[10px] font-mono text-muted-foreground/30 px-1 mb-1 mt-3 uppercase tracking-widest">Completed / failed</div>
              )}
              <AnimatePresence mode="popLayout">
                {finishedTasks.map(t => (
                  <TaskRow key={t.id} task={t} agents={agents} onRun={runTask} onDismiss={dismissTask} />
                ))}
              </AnimatePresence>

              {tasks.length === 0 && (
                <div className="rounded-xl border border-border/30 bg-card/20 py-10 flex flex-col items-center gap-3 text-muted-foreground/30">
                  <SquareCheck className="w-8 h-8" />
                  <span className="text-sm font-mono">No tasks in queue</span>
                </div>
              )}
            </div>
          </section>

          {/* Receipt feed */}
          <section>
            <div className="flex items-center gap-3 mb-4">
              <Activity className="w-4 h-4 text-muted-foreground/40" />
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-muted-foreground/50">
                Receipt feed — {receipts.length} today
              </span>
            </div>

            <div className="rounded-xl border border-border/40 bg-[#060d0a] overflow-hidden" style={{ height: 520 }}>
              <div className="px-3 py-2 border-b border-border/30 flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[10px] font-mono text-muted-foreground/40 uppercase tracking-widest">Live chain output</span>
              </div>
              <div className="overflow-y-auto" style={{ height: 'calc(100% - 36px)' }}>
                <div className="p-2 space-y-0.5">
                  <AnimatePresence mode="popLayout">
                    {receipts.map(r => <ReceiptRow key={r.id} r={r} />)}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* ── Footer note ─────────────────────────────────────────────── */}
        <div className="text-center text-[11px] text-muted-foreground/50 font-mono pb-4">
          FAM-BO · BLOC-CR (GP-#609) · BREP-CR (GP-#610) · BSYN-CR (GP-#611) · BCTR-CR (GP-#612) · Guardian Posse LLC
        </div>
      </div>

      {/* ── New task modal ────────────────────────────────────────────── */}
      <AnimatePresence>
        {showNewTask && (
          <NewTaskModal
            agents={agents}
            onAdd={addTask}
            onClose={() => { setShowNewTask(false); setQuickAgentId(null); }}
          />
        )}
      </AnimatePresence>
      </>
      </SpiderClawPaywallGate>
    </div>
  );
}
