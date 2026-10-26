// RtosAgnosticWrapper.tsx
// FAM-AW: RTOS-Agnostic AI Governance Wrapper
// GP-#645–#648 · PCM-DXXXII–DXXXV
// AWRT-CR / AWCA-CR / AWAG-CR / AWSD-CR

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Cpu, Shield, CheckCheck, ArrowRight, Layers,
  Activity, GitMerge, Lock, Zap, Package,
  ChevronRight, BarChart2, RefreshCw, ShieldCheck,
} from 'lucide-react';
import { AIGovAmbient } from '@/components/AIGovAmbient';
import { InnovationModal, type InnovationItem } from '@/components/InnovationModal';
import {
  PATENT_645, PATENT_646, PATENT_647, PATENT_648, PATENT_707, PATENT_708,
  PATENT_714, PATENT_715,
} from '@/lib/patent';

// ── Brand helpers ─────────────────────────────────────────────────────────────
function FamAw() {
  return <span className="font-mono font-bold">FAM<sup className="text-indigo-400 text-[0.6em] align-super">AW</sup></span>;
}
function AwTag({ label }: { label: string }) {
  return (
    <span className="font-mono text-[13px] text-indigo-400 border border-indigo-400/30 rounded px-2 py-px uppercase tracking-widest">
      {label}
    </span>
  );
}

// ── AWRT-CR live receipt ticker ───────────────────────────────────────────────
function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function shortTag(seed: string): string {
  return djb2(seed).toString(16).padStart(8, '0') +
    djb2(seed + 'aw').toString(16).slice(0, 6) + '…';
}

const OPS = [
  { op: 'TASK_CREATE',  resource: 'Governor',       color: 'text-indigo-400' },
  { op: 'QUEUE_SEND',   resource: 'PolicyQueue',    color: 'text-cyan-400' },
  { op: 'SEM_TAKE',     resource: 'ComplianceLock', color: 'text-violet-400' },
  { op: 'TASK_YIELD',   resource: 'Encoder',        color: 'text-emerald-400' },
  { op: 'QUEUE_RECV',   resource: 'AuditQueue',     color: 'text-cyan-400' },
  { op: 'TASK_SUSPEND', resource: 'IdleMonitor',    color: 'text-amber-400' },
  { op: 'SEM_GIVE',     resource: 'VaultLock',      color: 'text-indigo-400' },
  { op: 'TASK_DELETE',  resource: 'TempWorker',     color: 'text-rose-400' },
];

const KERNELS = ['FreeRTOS', 'AIGoverner^RTOS', 'SafeRTOS', 'GP-RTOS', 'Zephyr', 'Bare-Metal'];

function AwrtTicker() {
  const [rows, setRows] = useState<{ op: string; res: string; color: string; tag: string; kernel: string }[]>([]);
  const c = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      c.current++;
      const entry = OPS[c.current % OPS.length];
      const kernel = KERNELS[Math.floor(c.current / 3) % KERNELS.length];
      const tag = shortTag(`${entry.op}${entry.resource}${c.current}`);
      setRows(prev => [{ op: entry.op, res: entry.resource, color: entry.color, tag, kernel }, ...prev].slice(0, 7));
    }, 750);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="font-mono text-[13px] space-y-1 max-h-52 overflow-hidden">
      <AnimatePresence initial={false}>
        {rows.map((r, i) => (
          <motion.div key={r.tag}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1 - i * 0.11, y: 0 }}
            transition={{ duration: 0.28 }}
            className="grid gap-1 rounded px-2 py-1 bg-indigo-400/5 border border-indigo-400/15"
            style={{ gridTemplateColumns: '1fr 1fr 1fr auto' }}>
            <span className={`${r.color} font-bold truncate`}>{r.op}</span>
            <span className="text-muted-foreground/70 truncate">{r.res}</span>
            <span className="text-muted-foreground/40 truncate">← {r.kernel}</span>
            <span className="text-indigo-400/60 truncate">{r.tag}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ── Stack diagram ─────────────────────────────────────────────────────────────
const STACK_LAYERS = [
  {
    label: 'Application Code',
    sub: 'Task logic · business rules · codec · sensor reads',
    color: 'border-emerald-400/40 bg-emerald-400/5 text-emerald-300',
    tag: null,
  },
  {
    label: 'GP-AIGov Wrapper',
    sub: 'AWRT-CR intercept · AWAG-CR policy gate · AWCA-CR evidence bundle',
    color: 'border-indigo-400/60 bg-indigo-400/10 text-indigo-300',
    tag: 'FAM-AW · THIS IS WHAT GETS CERTIFIED',
  },
  {
    label: 'RTOS Kernel (any)',
    sub: 'FreeRTOS · AIGoverner^RTOS · GP-RTOS · SafeRTOS · Zephyr · bare-metal',
    color: 'border-violet-400/40 bg-violet-400/5 text-violet-300',
    tag: 'swap freely — audit chain is unbroken',
  },
  {
    label: 'Hardware',
    sub: 'ARM Cortex-M/R/A · RISC-V · x86 · MIPS · Raspberry Pi',
    color: 'border-border/40 bg-card/40 text-muted-foreground',
    tag: null,
  },
];

// ── Comparison table ──────────────────────────────────────────────────────────
const COMPARISON = [
  { prop: 'License cost',        vxworks: '$19,000+',       wrapper: '$0 (FreeRTOS MIT)',   good: true },
  { prop: 'Audit trail',         vxworks: 'Vendor-opaque',  wrapper: 'Every op receipted',  good: true },
  { prop: 'Certifiable layer',   vxworks: 'Kernel binary',  wrapper: 'Wrapper (open C)',    good: true },
  { prop: 'Kernel swap',         vxworks: 'Recertify all',  wrapper: 'AWSD-CR continuity',  good: true },
  { prop: 'AI policy gate',      vxworks: 'None',           wrapper: 'AWAG-CR built-in',    good: true },
  { prop: 'DO-178C evidence',    vxworks: 'Vendor cert',    wrapper: 'AWCA-CR bundle',      good: true },
  { prop: 'IEC 61508 SIL 3',     vxworks: 'Licensed SIL 3', wrapper: 'Wrapper + SafeRTOS',  good: false },
  { prop: 'Hard real-time cert', vxworks: 'DAL A certified', wrapper: 'Wrapper + SafeRTOS', good: false },
];

// ── Inventions ────────────────────────────────────────────────────────────────
const INVENTIONS: InnovationItem[] = [
  {
    id: 'AWRT-CR',
    stage: PATENT_645.stage,
    title: 'RTOS Wrapper Governance Receipt',
    subtitle: 'GP-#645 · PCM-DXXXII · AWRT-CR',
    color: 'text-indigo-400',
    description:
      'A governance interception layer between application code and ANY RTOS kernel. Every task-create, queue-send, semaphore-take, and timer callback produces an AWRT-CR receipt before the call is forwarded to the kernel backend. Zero kernel modification — the wrapper calls the unmodified RTOS ABI.',
    claims: [
      'Every RTOS API call intercepted and bound to an AWRT-CR receipt before kernel dispatch',
      'gp_rtos_backend_t interface — kernel is a swappable compile-time or runtime parameter',
      'Monotonic HMAC chain across all operations — gap or break is auditor-detectable',
      'Zero kernel modification — no FreeRTOS / SafeRTOS / VxWorks source files changed',
    ],
    standards: ['DO-178C §6.4', 'IEC 61508-3 §7.4.10', 'CMMC L2 CM.L2-3.4.1', 'MIL-STD-882E', 'ARINC 653'],
  },
  {
    id: 'AWCA-CR',
    stage: PATENT_646.stage,
    title: 'Certification Assurance Audit Bundle',
    subtitle: 'GP-#646 · PCM-DXXXIII · AWCA-CR',
    color: 'text-cyan-400',
    description:
      'Packages accumulated AWRT-CR receipts, epoch seal, and sovereignty declaration into a structured JSON evidence artifact formatted for DO-178C / IEC 61508 / CMMC certifier review. The bundle is auditor-presentable proof that every RTOS interaction was governed — without requiring certifier access to the kernel binary.',
    claims: [
      'AWRT-CR ring + epoch + sovereignty in one JSON artifact — certifier-ready without kernel access',
      'Bundle schema maps AWRT-CR fields to DO-178C §6.4.4.2 and IEC 61508-3 §7.4.10',
      'Kernel-independent — evidence chain is valid regardless of which kernel ran underneath',
      'Incremental bundles compose into a continuous evidence timeline across deployment periods',
    ],
    standards: ['DO-178C §11', 'IEC 61508-2 §7.8', 'CMMC CA.L2-3.12.3', 'EO 14028 §4(e)', 'NIST SP 800-218'],
  },
  {
    id: 'AWAG-CR',
    stage: PATENT_647.stage,
    title: 'AI Governor Policy Gate',
    subtitle: 'GP-#647 · PCM-DXXXIV · AWAG-CR',
    color: 'text-violet-400',
    description:
      'Runtime AI policy enforcement within the wrapper. Before each RTOS call is forwarded to the kernel, the AWAG-CR gate evaluates the AWRT-CR receipt against the declared governance policy. Violations are receipted and blocked — the kernel never sees the non-compliant call. Pluggable: rules engine, on-device ML model, or remote policy oracle.',
    claims: [
      'Pre-dispatch gate: AI policy evaluation occurs BEFORE kernel dispatch — violations blocked with a receipted denial',
      'Pluggable policy: gate callback receives the AWRT-CR receipt; rules engine or ML model share the same ABI',
      'Denial receipting: blocked operations produce an AWAG-CR denial — distinguishable from a gap',
      'Zero-latency bypass: NULL gate = allow-all with no overhead; cost is proportional to policy complexity',
    ],
    standards: ['NIST AI RMF GOVERN 1.1', 'EO 14110 §4.2', 'ISO/IEC 42001:2023 §8.4', 'IEC 62443-3-3 SR 2.12'],
  },
  {
    id: 'AWSD-CR',
    stage: PATENT_648.stage,
    title: 'Sovereignty Declaration Across RTOS',
    subtitle: 'GP-#648 · PCM-DXXXV · AWSD-CR',
    color: 'text-amber-400',
    description:
      'When the underlying kernel is replaced (FreeRTOS → SafeRTOS for a certification upgrade, or SafeRTOS → AIGoverner^RTOS for capability expansion), the wrapper emits an AWSD-CR portability receipt. The receipt chains from the prior kernel\'s last AWRT-CR tag, so audit continuity is cryptographically preserved across the migration.',
    claims: [
      'AWSD-CR chains from prior kernel\'s last tag — migration is auditor-verifiable without replaying the full chain',
      'Kernel identity, operation count, and chain head of the departing kernel committed to the declaration',
      'Wrapper certification remains valid after kernel swap — only the kernel-specific cert changes',
      'Zero downtime evidence: AWSD-CR emitted at the exact migration boundary — no evidence gap',
    ],
    standards: ['DO-178C §7.2', 'IEC 61508-2 §7.5', 'CMMC CM.L2-3.4.2', 'NIST AI RMF MANAGE 4.2', 'MIL-STD-3007F'],
  },
  {
    id: 'WDGR',
    stage: PATENT_707.stage,
    title: 'Watchdog Governance Receipt',
    subtitle: 'GP-#707 · PCM-DXCIV · WDGR',
    color: 'text-rose-400',
    description:
      'The hardware watchdog is the last line of defense in any RTOS system — but who proves it was intentionally serviced vs. accidentally touched? A corrupted task that happens to write the watchdog register is indistinguishable from governed servicing. WDGR seals every service event: which task, at what tick count, at what WCET budget point, under what governance chain head. A watchdog serviced by an unexpected task or at an unexpected interval fires WDGR_ANOMALY — the last-resort mechanism is now itself receipted.',
    claims: [
      'Per-service receipt: task ID + tick count + WCET point + chain head sealed at every watchdog service',
      'Expected-gate: declared servicing task committed at init — unexpected task fires WDGR_ANOMALY receipt',
      'RTOS-agnostic: intercepts at gp_rtos_backend_t level — no kernel modification required',
      'WDGR_ANOMALY is admissible evidence that watchdog firing was a governance failure, not a random fault',
    ],
    standards: ['IEC 61508-2 §7.4.10', 'DO-178C §6.4', 'IEC 62443-3-3 SR 2.12', 'MIL-STD-882E Task 201', 'CMMC SI.L2-3.14.6'],
  },
  {
    id: 'SAGT',
    stage: PATENT_708.stage,
    title: 'Static Allocation Governance Tag',
    subtitle: 'GP-#708 · PCM-DXCV · SAGT',
    color: 'text-emerald-400',
    description:
      'Static allocation (no heap, no malloc) is a DO-178C and IEC 61508 SIL 3 requirement — but the allocation topology itself is never governed. Which task owns which buffer, which queue depth, which stack bound: configured, never receipted. SAGT seals the full static layout at boot. Any runtime access outside the sealed topology fires SAGT_VIOLATION. Buffer overflows and misconfigured boundaries go from silent failures to auditable governance events.',
    claims: [
      'Boot-time topology seal: every buffer, queue, stack, and semaphore assignment committed at init',
      'SAGT_VIOLATION receipt: runtime access outside sealed topology is an admissible governance event',
      'Certifier-ready: SAGT receipt maps directly to DO-178C §6.3.4 data coupling analysis',
      'RTOS-agnostic: intercepts at gp_rtos_backend_t alloc level — kernel sees no modification',
    ],
    standards: ['DO-178C §6.3.4', 'IEC 61508-2 §7.4.10', 'MISRA C:2012 Rule 21.3', 'CMMC CM.L2-3.4.1', 'IEC 62443-4-2 §CR 3.6'],
  },
  {
    id: 'RTGB',
    stage: PATENT_714.stage,
    title: 'RTOS Governance Boot Seal',
    subtitle: 'GP-#714 · PCM-DCI · RTGB',
    color: 'text-cyan-400',
    description:
      'The RTOS kernel initialization sequence — task table setup, scheduler init, memory partition layout — runs before any governed task. An adversary who modifies the task table between power-on and the first governed task runs undetected in any current system. RTGB seals the boot event as the governance chain genesis: kernel version, task table hash, scheduler config hash, and memory layout hash bound into rtgbTag. Every subsequent AWRT-CR receipt chains from rtgbTag. Power-on is the first link. Governance starts before the first task runs.',
    claims: [
      'Boot-genesis receipt: rtgbTag sealed before first task creation — power-on is chain root, not task-0',
      'Kernel binding: kernel version + task table hash + scheduler config committed at init — version drift is detectable',
      'Memory layout proof: static allocation topology sealed in rtgbTag — SAGT violations chain from a proved layout',
      'RTOS-agnostic: kernel version extracted via gp_rtos_backend_t — zero kernel modification required',
    ],
    standards: ['DO-178C §6.3.4', 'IEC 61508-2 §7.4.10', 'CMMC CM.L2-3.4.1', 'NIST SP 800-218 §2.6', 'MIL-STD-3007F §5.2'],
  },
  {
    id: 'TSEL',
    stage: PATENT_715.stage,
    title: 'Task Schedule Event Log',
    subtitle: 'GP-#715 · PCM-DCII · TSEL',
    color: 'text-lime-400',
    description:
      'The RTOS scheduler makes preemption decisions continuously — which task runs next, which is interrupted. These decisions are governance-invisible: a scheduling attack (priority inversion by injecting a high-priority task) is indistinguishable from normal preemption. TSEL intercepts scheduler preemption events at the gp_rtos_backend_t dispatch point and receipts each one: preempting task ID, preempted task ID, tick count, reason code, and chain head. The expected preemption pattern is committed at init — unexpected preemptions fire TSEL_ANOMALY. Priority inversions become admissible governance evidence.',
    claims: [
      'Per-preemption receipt: preempting + preempted task IDs + tick + reason sealed before kernel dispatch',
      'Scheduling attack detection: expected preemption pattern committed at init — deviation fires TSEL_ANOMALY',
      'Priority inversion evidence: TSEL chain is admissible scheduling-attack evidence under FRE 901/902',
      'Zero scheduler modification: intercepts at gp_rtos_backend_t context-switch hook only — kernel unmodified',
    ],
    standards: ['IEC 62443-3-3 SR 2.12', 'DO-178C §6.4', 'MIL-STD-882E Task 203', 'CMMC SI.L2-3.14.6', 'NIST SP 800-82r3 §5.4'],
  },
];

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

export default function RtosAgnosticWrapper() {
  const [activeInv, setActiveInv] = useState<InnovationItem | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="relative py-24 px-6 overflow-hidden">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}>

            <div className="flex flex-wrap items-center gap-2 mb-6">
              <AwTag label="FAM-AW" />
              <AwTag label="GP-#645–#648 · #707–#708 · #714–#715" />
              <AwTag label="PCM-DXXXII–DXXXV · DXCIV–DXCV · DCI–DCII" />
              <AwTag label="100% Guardian Posse IP" />
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              RTOS-Agnostic{' '}
              <span className="text-indigo-400">AI Governance</span>{' '}
              Wrapper
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mb-4">
              A thin governance interception layer that sits between your application and{' '}
              <strong className="text-foreground">any RTOS kernel</strong>. Every task, queue,
              semaphore, and timer call is receipted before the kernel sees it.{' '}
              <strong className="text-foreground">The wrapper is what you certify</strong> —
              not the kernel. Swap FreeRTOS for AIGoverner<sup>RTOS</sup>, SafeRTOS, or
              bare-metal without breaking the audit chain.
            </p>
            <p className="text-base text-indigo-300 font-semibold mb-10">
              More auditable than VxWorks at $19k. More certifiable because every interaction is receipted open-source.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-10">
              {[
                { icon: Shield,   label: '$0 kernel cost',     sub: 'FreeRTOS MIT base' },
                { icon: Layers,   label: 'RTOS-agnostic',      sub: 'Swap kernel freely' },
                { icon: Activity, label: 'Every op receipted', sub: 'AWRT-CR chain' },
                { icon: GitMerge, label: 'Audit continuity',   sub: 'AWSD-CR on swap' },
              ].map(({ icon: Icon, label, sub }) => (
                <div key={label} className="rounded-lg border border-indigo-400/20 bg-indigo-400/5 p-3 flex items-start gap-2">
                  <Icon className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-indigo-300">{label}</div>
                    <div className="text-[13px] text-muted-foreground/60">{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* AWRT-CR live ticker */}
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.15 }}
            className="rounded-xl border border-indigo-400/20 bg-indigo-400/5 p-5">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-indigo-400" />
              <span className="font-mono text-[13px] text-indigo-400 uppercase tracking-widest">
                Live AWRT-CR Governance Receipt Chain
              </span>
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse ml-auto" />
            </div>
            <div className="font-mono text-[13px] text-muted-foreground/50 mb-2"
              style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: '4px' }}>
              <span>OP</span><span>RESOURCE</span><span>KERNEL</span><span>AWRT TAG</span>
            </div>
            <AwrtTicker />
          </motion.div>
        </div>
      </section>

      {/* ── Stack diagram ───────────────────────────────────────────────────── */}
      <section className="py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-2">Architecture</h2>
          <p className="text-sm text-muted-foreground mb-8">
            The wrapper intercepts at the API boundary. The kernel is a replaceable parameter.
          </p>

          <div className="space-y-2 max-w-2xl mb-12">
            {STACK_LAYERS.map((layer, i) => (
              <motion.div key={layer.label}
                variants={fade} initial="hidden" animate="show"
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className={`rounded-lg border p-4 ${layer.color}`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="font-bold text-sm">{layer.label}</div>
                    <div className="text-[13px] mt-0.5 opacity-70">{layer.sub}</div>
                  </div>
                  {layer.tag && (
                    <span className="font-mono text-[13px] shrink-0 opacity-60 border border-current/30 rounded px-1.5 py-0.5">
                      {layer.tag}
                    </span>
                  )}
                </div>
                {i < STACK_LAYERS.length - 1 && (
                  <div className="mt-2 text-center text-muted-foreground/30 text-xs">↓ AWRT-CR receipt before every call ↓</div>
                )}
              </motion.div>
            ))}
          </div>

          {/* ── Comparison table ─────────────────────────────────────────── */}
          <h2 className="text-2xl font-bold mb-6">GP-AIGov Wrapper vs. VxWorks</h2>
          <div className="rounded-xl border border-border/40 overflow-hidden mb-12">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/40 bg-card/60">
                  <th className="text-left p-3 text-muted-foreground font-mono text-xs">Property</th>
                  <th className="text-left p-3 text-muted-foreground font-mono text-xs">VxWorks ($19k+)</th>
                  <th className="text-left p-3 text-indigo-400 font-mono text-xs">GP-AIGov Wrapper</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row, i) => (
                  <tr key={row.prop} className={`border-b border-border/20 ${i % 2 === 0 ? 'bg-card/20' : ''}`}>
                    <td className="p-3 font-medium">{row.prop}</td>
                    <td className="p-3 text-muted-foreground">{row.vxworks}</td>
                    <td className={`p-3 font-semibold ${row.good ? 'text-indigo-300' : 'text-muted-foreground'}`}>
                      {row.wrapper}
                      {!row.good && <span className="ml-1 text-[13px] text-amber-400 font-mono">(+ SafeRTOS)</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ── Kernel compatibility matrix ───────────────────────────────── */}
          <h2 className="text-2xl font-bold mb-6">Supported RTOS Kernels</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
            {[
              { name: 'FreeRTOS 10.x / 11.x', status: 'Built-in backend', tier: 'Free', color: 'text-emerald-400 border-emerald-400/30 bg-emerald-400/5', note: 'MIT · default · POSIX sim for build-host test' },
              { name: 'AIGoverner^RTOS', status: 'FAM-QD integration', tier: 'GP', color: 'text-violet-400 border-violet-400/30 bg-violet-400/5', note: 'FAM-QD four-pillar governance + FAM-AW wrapper' },
              { name: 'GP-RTOS Core', status: 'FAM-GR native', tier: 'GP', color: 'text-indigo-400 border-indigo-400/30 bg-indigo-400/5', note: 'FAM-GR kernel-speed receipts + FAM-AW shim' },
              { name: 'SafeRTOS', status: 'gp_rtos_backend_t', tier: 'SIL 3', color: 'text-cyan-400 border-cyan-400/30 bg-cyan-400/5', note: 'IEC 61508 SIL 3 · DO-178C DAL A · customer licenses' },
              { name: 'Zephyr RTOS', status: 'gp_rtos_backend_t', tier: 'OSS', color: 'text-blue-400 border-blue-400/30 bg-blue-400/5', note: 'Apache 2.0 · Arm / RISC-V · IoT/edge use cases' },
              { name: 'Bare-Metal HAL', status: 'Stub backend', tier: 'Any', color: 'text-amber-400 border-amber-400/30 bg-amber-400/5', note: 'MCU bringup · unit test · no RTOS required at all' },
            ].map(k => (
              <div key={k.name} className={`rounded-lg border p-4 ${k.color}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-sm">{k.name}</span>
                  <span className="font-mono text-[13px] border border-current/30 rounded px-1.5 py-0.5">{k.tier}</span>
                </div>
                <div className="font-mono text-[13px] opacity-70 mb-1">{k.status}</div>
                <div className="text-[13px] text-muted-foreground">{k.note}</div>
              </div>
            ))}
          </div>

          {/* ── Inventions ─────────────────────────────────────────────────── */}
          <h2 className="text-2xl font-bold mb-6">FAM-AW Inventions</h2>
          <div className="grid sm:grid-cols-2 gap-4 mb-12">
            {INVENTIONS.map((inv, i) => (
              <motion.button key={inv.id}
                variants={fade} initial="hidden" animate="show"
                transition={{ duration: 0.4, delay: i * 0.07 }}
                onClick={() => setActiveInv(inv)}
                className="text-left rounded-xl border border-border/40 bg-card/60 p-5 hover:border-indigo-400/40 hover:bg-indigo-400/5 transition-all group">
                <div className="flex items-start justify-between mb-2">
                  <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/30 group-hover:text-indigo-400 transition-colors" />
                </div>
                <div className="font-semibold text-sm mb-1">{inv.title}</div>
                <div className="font-mono text-[13px] text-muted-foreground/50 mb-2">{inv.subtitle}</div>
                <p className="text-xs text-muted-foreground line-clamp-3">{inv.description}</p>
              </motion.button>
            ))}
          </div>

          {/* ── How migration works ────────────────────────────────────────── */}
          <h2 className="text-2xl font-bold mb-6">Kernel Migration — Audit Continuity</h2>
          <div className="rounded-xl border border-border/40 bg-card/40 p-6 font-mono text-xs text-muted-foreground mb-12">
            <div className="grid md:grid-cols-3 gap-6">
              <div>
                <div className="text-emerald-400 font-bold mb-3">① Dev / POC</div>
                <div className="space-y-1 text-[13px]">
                  <div className="text-emerald-400/80">Kernel: FreeRTOS MIT</div>
                  <div>Wrapper: gp_rtos_wrap</div>
                  <div className="text-indigo-400/70">└─ AWRT-CR every op</div>
                  <div className="text-indigo-400/70">└─ AWCA-CR evidence</div>
                  <div className="text-muted-foreground/40 mt-2">Cost: $0</div>
                </div>
              </div>
              <div>
                <div className="text-indigo-400 font-bold mb-3">② Upgrade trigger</div>
                <div className="space-y-1 text-[13px]">
                  <div className="text-indigo-400/80">Swap: FreeRTOS → SafeRTOS</div>
                  <div>Change: 1 line (backend ptr)</div>
                  <div className="text-amber-400/70">└─ AWSD-CR emitted</div>
                  <div className="text-amber-400/70">└─ chains from last AWRT tag</div>
                  <div className="text-muted-foreground/40 mt-2">Evidence gap: zero</div>
                </div>
              </div>
              <div>
                <div className="text-violet-400 font-bold mb-3">③ Certified</div>
                <div className="space-y-1 text-[13px]">
                  <div className="text-violet-400/80">Kernel: SafeRTOS IEC 61508 SIL 3</div>
                  <div>Wrapper cert: unchanged</div>
                  <div className="text-indigo-400/70">└─ AWRT-CR same format</div>
                  <div className="text-indigo-400/70">└─ AWCA-CR bundles compose</div>
                  <div className="text-muted-foreground/40 mt-2">Recertify: wrapper only</div>
                </div>
              </div>
            </div>
          </div>

          {/* ── C harness callout ──────────────────────────────────────────── */}
          <div className="rounded-xl border border-indigo-400/30 bg-indigo-400/5 p-6 mb-4">
            <div className="flex items-start gap-3 mb-3">
              <Package className="w-5 h-5 text-indigo-400 mt-0.5 shrink-0" />
              <div>
                <div className="font-bold text-indigo-300 mb-1">Native C Harness — Verified Build</div>
                <div className="text-sm text-muted-foreground">
                  <code className="font-mono text-[13px] text-indigo-300">native/gp-rtos-harness/src/gp_rtos_wrap.c</code>{' '}
                  + <code className="font-mono text-[13px] text-indigo-300">include/gp_rtos_wrap.h</code>
                </div>
              </div>
            </div>
            <div className="font-mono text-[13px] text-muted-foreground/70 space-y-1">
              <div><span className="text-indigo-400">gp_wrap_init()</span> — initialise wrapper, register policy gate, set deployment ID</div>
              <div><span className="text-indigo-400">gp_wrap_task_create/suspend/resume/delete()</span> — task lifecycle, each AWRT-CR receipted</div>
              <div><span className="text-indigo-400">gp_wrap_queue_send/recv()</span> — queue ops with AWRT-CR chain tag</div>
              <div><span className="text-indigo-400">gp_wrap_sem_take/give()</span> — semaphore ops receipted</div>
              <div><span className="text-indigo-400">gp_wrap_emit_cert_bundle()</span> — AWCA-CR JSON evidence export</div>
              <div><span className="text-indigo-400">gp_wrap_sovereignty_declare()</span> — AWSD-CR kernel migration receipt</div>
              <div><span className="text-indigo-400">gp_wrap_set_backend()</span> — register any gp_rtos_backend_t at runtime</div>
            </div>
            <div className="mt-3 font-mono text-[13px] text-emerald-400">
              Zero external dependencies · Bundled SHA-256 · No OpenSSL required · Compiles on Nix, Pi, any C99 target
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer nav ────────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto flex flex-wrap gap-3">
          {[
            { label: 'GP-RTOS Core',            href: '/gp-rtos',               color: 'text-emerald-400 border-emerald-400/30' },
            { label: 'AIGoverner^RTOS',          href: '/aigoverner-rtos',       color: 'text-violet-400 border-violet-400/30' },
            { label: 'RTOS Safety + Maritime',   href: '/aigoverner-rtos-maritime', color: 'text-cyan-400 border-cyan-400/30' },
            { label: 'Local Training Governance', href: '/local-training-governance', color: 'text-indigo-400 border-indigo-400/30' },
            { label: 'On-Prem Deploy',           href: '/on-prem-deploy',        color: 'text-amber-400 border-amber-400/30' },
            { label: 'Nucleus C2 Deployment',    href: '/nucleus-c2-deploy',     color: 'text-muted-foreground border-border/40' },
          ].map(({ label, href, color }) => (
            <a key={label} href={href}
              className={`text-xs font-semibold border rounded px-3 py-1.5 hover:opacity-80 transition-opacity ${color}`}>
              {label} →
            </a>
          ))}
        </div>
      </section>

      <InnovationModal item={activeInv} onClose={() => setActiveInv(null)} />
    </div>
  );
}
