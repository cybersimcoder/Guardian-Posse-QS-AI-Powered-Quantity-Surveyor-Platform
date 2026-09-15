import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, Activity, Server, Terminal, Building2,
  Check, Radio, FileText
} from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { useAuth, useClerk } from '@clerk/react';
import { AIGovAmbient } from '@/components/AIGovAmbient';
import { Link } from 'wouter';
import { API_BASE } from '@/lib/api';

// ── Live GP_RTOS API hooks (Preserved) ──────────────────────────────────────

type GpRtosStatus = {
  ok: boolean; version: string; uptimeHuman: string;
  taskCount: number; readyTasks: number; runningTasks: number;
  totalDispatches: number; hostArch: string; hostCpus: number;
  hostFreeMemMb: number; hostTotalMemMb: number; serverTime: string;
};

type DispatchEvent = {
  runId: string; taskId: string; dispatchedAt: string;
  durationMs: number; status: string; cdcrId: string;
};

function useGpRtosStatus(pollMs = 5000) {
  const [data, setData] = useState<GpRtosStatus | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const r = await fetch(`${API_BASE}gp-rtos/status`);
        if (r.ok) { const d = await r.json(); if (mounted) { setData(d); setLive(true); } }
      } catch { if (mounted) setLive(false); }
    };
    poll();
    const id = setInterval(poll, pollMs);
    return () => { mounted = false; clearInterval(id); };
  }, [pollMs]);
  return { data, live };
}

function useGpRtosDispatchLog(pollMs = 2000) {
  const [events, setEvents] = useState<DispatchEvent[]>([]);
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const r = await fetch(`${API_BASE}gp-rtos/dispatch-log`);
        if (r.ok) { const d = await r.json(); if (mounted) setEvents(d.events?.slice(0, 6) ?? []); }
      } catch { /* offline fallback handles this */ }
    };
    poll();
    const id = setInterval(poll, pollMs);
    return () => { mounted = false; clearInterval(id); };
  }, [pollMs]);
  return events;
}

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function shortHash(seed: string): string {
  const a = djb2(seed);
  const b = djb2(seed + '|gr');
  return a.toString(16).padStart(8, '0') + b.toString(16).slice(0, 4) + '…' + djb2(seed + 'z').toString(16).slice(-4);
}

// ── Real Billing Integration ──────────────────────────────────────────────────

function useBilling() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [localJwt, setLocalJwt] = useState<string | null>(null);
  const [status, setStatus] = useState<any>(null);
  const [plans, setPlans] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  // Exchange Clerk token for backend JWT
  useEffect(() => {
    let mounted = true;
    const initAuth = async () => {
      if (!isLoaded || !isSignedIn) {
        if (mounted) { setLocalJwt(null); setStatus(null); setPlans(null); }
        return;
      }
      try {
        const clerkToken = await getToken();
        if (!clerkToken) return;
        const res = await fetch(`${API_BASE}auth/clerk-exchange`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clerkToken}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (mounted && data.token) setLocalJwt(data.token);
        }
      } catch (e) {
        console.error("Clerk exchange error", e);
      }
    };
    initAuth();
    return () => { mounted = false; };
  }, [isLoaded, isSignedIn, getToken]);

  // Fetch billing state with local JWT
  useEffect(() => {
    if (!localJwt) return;
    let mounted = true;
    const fetchBilling = async () => {
      try {
        const [plansRes, statusRes] = await Promise.all([
          fetch(`${API_BASE}stripe/gp-rtos/plans`, { headers: { Authorization: `Bearer ${localJwt}` } }),
          fetch(`${API_BASE}stripe/gp-rtos/status`, { headers: { Authorization: `Bearer ${localJwt}` } })
        ]);
        if (plansRes.ok) {
          const p = await plansRes.json();
          if (mounted) setPlans(p.plans || p);
        }
        if (statusRes.ok) {
          const s = await statusRes.json();
          if (mounted) setStatus(s);
        }
      } catch (e) {
        console.error("Billing fetch error", e);
      }
    };
    fetchBilling();
    return () => { mounted = false; };
  }, [localJwt]);

  const checkout = async (plan: 'monthly' | 'annual') => {
    if (!localJwt) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}stripe/gp-rtos/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localJwt}` },
        body: JSON.stringify({ plan })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.url) window.location.href = data.url;
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const portal = async () => {
    if (!localJwt) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}stripe/gp-rtos/portal`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localJwt}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.url) window.location.href = data.url;
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return { status, plans, loading, checkout, portal, isLoaded, isSignedIn, localJwt };
}

// ── Components ────────────────────────────────────────────────────────────────

const SIM_TASKS = ['NuclearTelemetry', 'VerigateChain', 'SpiderClaw', 'CrtaSeal', 'ComplianceManifest'];
const SIM_PRIORITIES = [1, 2, 3, 4, 5];

function TaskReceiptTicker() {
  const liveEvents = useGpRtosDispatchLog(2000);
  const [simReceipts, setSimReceipts] = useState<{ task: string; prio: number; tag: string; cycles: number }[]>([]);
  const counter = useRef(0);

  useEffect(() => {
    if (liveEvents.length > 0) return;
    const id = setInterval(() => {
      counter.current += 1;
      const task = SIM_TASKS[counter.current % SIM_TASKS.length];
      const prio = SIM_PRIORITIES[counter.current % SIM_PRIORITIES.length];
      const cycles = 3200 + djb2(`c${counter.current}`) % 800;
      const tag = shortHash(`${task}${counter.current}`);
      setSimReceipts(prev => [{ task, prio, tag, cycles }, ...prev].slice(0, 6));
    }, 900);
    return () => clearInterval(id);
  }, [liveEvents.length]);

  const isLive = liveEvents.length > 0;
  const rows = isLive
    ? liveEvents.map((e, i) => ({
        key: e.runId, prio: i + 1, task: e.taskId,
        tag: e.cdcrId.slice(-12), cycles: e.durationMs, isLive: true,
      }))
    : simReceipts.map(r => ({ key: r.tag, prio: r.prio, task: r.task, tag: r.tag.slice(0, 16), cycles: r.cycles, isLive: false }));

  return (
    <div>
      {isLive && (
        <div className="flex items-center gap-1.5 mb-2.5 text-[10px] font-mono text-emerald-400/80 font-bold">
          <Radio className="h-2.5 w-2.5 animate-pulse" /> LIVE DISPATCH LOG
        </div>
      )}
      <div className="font-mono text-[11px] space-y-1.5 max-h-56 overflow-hidden">
        <AnimatePresence initial={false}>
          {rows.map((r, i) => (
            <motion.div key={r.key}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1 - i * 0.14, y: 0 }}
              transition={{ duration: 0.3 }}
              className={`flex items-center gap-2 rounded px-2.5 py-1.5 border ${
                r.isLive ? 'bg-emerald-400/10 border-emerald-400/20 text-emerald-300' : 'bg-emerald-400/5 border-emerald-400/15 text-emerald-400/80'
              }`}>
              <span className="w-4 text-right opacity-50">{r.prio}</span>
              <span className="w-36 truncate font-bold">{r.task}</span>
              <span className="opacity-50 w-16">{r.cycles}{r.isLive ? 'ms' : 'cy'}</span>
              <span className="opacity-50 flex-1 truncate">{r.tag}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function GpRtosLiveBar() {
  const { data, live } = useGpRtosStatus(5000);
  return (
    <div className={`flex flex-wrap items-center gap-4 rounded-lg border px-4 py-3 text-[10px] font-mono font-bold mb-6 uppercase tracking-widest ${
      live ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400' : 'border-amber-500/30 bg-amber-500/5 text-amber-500'
    }`}>
      <div className="flex items-center gap-2 shrink-0">
        <span className={`inline-block h-2 w-2 rounded-full ${live ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]' : 'bg-amber-400'}`} />
        <span>{live ? 'LIVE HOST-PROOF CONNECTION' : 'SIMULATED DISPATCH'}</span>
      </div>
      {live && data && (
        <>
          <span className="opacity-40">|</span>
          <span>v{data.version}</span>
          <span className="opacity-40">|</span>
          <span>{data.taskCount} TASKS</span>
          <span className="opacity-40">|</span>
          <span>UP {data.uptimeHuman}</span>
          <span className="opacity-40">|</span>
          <span>{data.totalDispatches} CYCLES</span>
        </>
      )}
    </div>
  );
}

function ClaimTag({ type }: { type: 'Built' | 'Measured' | 'Proposed' | 'Synthetic' | 'Disclosure' }) {
  const styles = {
    Built: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
    Measured: 'border-primary/30 bg-primary/10 text-primary',
    Proposed: 'border-sky-400/30 bg-sky-400/10 text-sky-400',
    Synthetic: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
    Disclosure: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
  };
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 border text-[9px] font-mono font-bold uppercase tracking-widest rounded-sm ${styles[type]}`}>
      {type}
    </span>
  );
}

// ── Inventions (Preserved Content) ───────────────────────────────────────────
const INVENTIONS = [
  {
    id: 'GRTN-CR',
    state: 'Built' as const,
    title: 'GP-RTOS Task Governance Node',
    subtitle: 'GP-#629 · PCM-DXVI · GRTN-CR',
    color: 'text-emerald-400',
    description: 'The Linux POSIX proof runtime emits task execution receipts that bind task identity, priority, timing, and chain predecessor data. This is host proof behavior, not evidence of kernel-interrupt execution on a physical RTOS target.',
    claims: [
      'Host proof receipts bind task identity, priority, timing, and predecessor',
      'The validation gate requires five successful proof-runtime round trips',
    ]
  },
  {
    id: 'GRMS-CR',
    state: 'Proposed' as const,
    title: 'GP-RTOS Memory Safety Governance',
    subtitle: 'GP-#630 · PCM-DXVII · GRMS-CR',
    color: 'text-emerald-400',
    description: 'A proposed target-runtime contract for chaining allocation and release events. No present field evidence establishes memory-safety enforcement or pre-overflow detection on bare-metal hardware.',
    claims: [
      'Proposed allocation and release receipt continuity',
      'Requires target-specific memory-manager integration and acceptance tests',
    ]
  },
  {
    id: 'GRCM-CR',
    state: 'Proposed' as const,
    title: 'GP-RTOS Compliance Manifest',
    subtitle: 'GP-#631 · PCM-DXVIII · GRCM-CR',
    color: 'text-cyan-400',
    description: 'A proposed boot-time manifest binding tasks and policy references. Existing package manifests and installation receipts do not yet prove a native kernel boot or confer compliance with any mapped framework.',
    claims: [
      'Proposed per-task policy-reference commitment',
      'Framework mappings remain evidence inputs, not assessor determinations',
    ]
  },
  {
    id: 'GRSD-CR',
    state: 'Proposed' as const,
    title: 'GP-RTOS Sovereignty Declaration',
    subtitle: 'GP-#632 · PCM-DXIX · GRSD-CR',
    color: 'text-violet-400',
    description: 'A proposed deployment declaration that records the selected kernel, governance-layer version, trust root, and unresolved assurance gaps. It is not a certification or a statement of regulatory approval.',
    claims: [
      'Proposed explicit declaration of kernel and governance dependencies',
      'Unresolved certification and acceptance gaps remain visible',
    ]
  },
];

// ── Main Page Component ───────────────────────────────────────────────────────

export default function GpRtosCore() {
  const { openSignIn } = useClerk();
  const { status, loading, checkout, portal, isLoaded, isSignedIn, localJwt } = useBilling();

  const isSubscribed = status?.active;
  const currentPlan = status?.plan; // 'monthly' or 'annual'
  const cancelAtPeriodEnd = status?.cancelAtPeriodEnd;

  return (
    <div className="min-h-screen bg-background text-foreground relative selection:bg-primary/30 selection:text-foreground">
      <Helmet>
        <title>GP_RTOS Sovereign Compliance Platform — Guardian Posse</title>
        <meta name="description" content="Technical Specification & Disclosure of Capability for the GP_RTOS Sovereign Compliance Platform. Hardware governance operating layer for critical edge systems." />
        <meta property="og:title" content="GP_RTOS Sovereign Compliance Platform — Guardian Posse" />
        <meta property="og:description" content="Hardware-rooted governance, PCM policy enforcement, and verifiable operational evidence—with current and proposed capability boundaries stated explicitly." />
        <meta property="og:type" content="website" />
      </Helmet>

      <AIGovAmbient />

      <main className="relative z-10 max-w-4xl mx-auto py-24 px-6">

        {/* Masthead */}
        <div className="border-2 border-border/50 bg-card/20 p-6 md:p-10 mb-16 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none text-foreground">
            <Shield className="w-64 h-64 -mt-10 -mr-10" />
          </div>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 border-b border-border/30 pb-8 relative z-10">
            <div className="max-w-2xl">
              <h3 className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3 font-bold">Guardian Posse, LLC · Verified AI Systems</h3>
              <h1 className="font-serif text-3xl md:text-5xl lg:text-6xl font-medium tracking-tight text-foreground leading-[1.1]">
                GP_RTOS Sovereign<br />Compliance Platform
              </h1>
              <p className="text-[13px] font-mono text-emerald-400 mt-4 uppercase tracking-widest font-bold">
                Technical Specification & Disclosure of Capability
              </p>
              <p className="mt-6 max-w-xl text-base text-foreground/90 leading-relaxed">
                Operate critical hardware under explicit policy—and produce evidence of what happened.
              </p>
              <p className="mt-3 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                Deterministic host proof · Tamper-evident receipts · Current scope stated explicitly
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a href="#commercial-terms" className="inline-flex items-center justify-center rounded bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-[0_0_30px_rgba(212,255,0,0.2)] hover:shadow-[0_0_45px_rgba(212,255,0,0.35)]">
                  Review Edge Terms
                </a>
                <Link href="/sovereignpi-series" className="text-xs font-mono text-muted-foreground underline underline-offset-4 hover:text-primary">
                  Read Hardware Spec
                </Link>
              </div>
            </div>
            <div className="text-left md:text-right shrink-0">
              <div className="inline-block border border-amber-500/30 bg-amber-500/5 text-amber-500 text-[9px] font-mono px-2 py-1 uppercase tracking-widest font-bold">
                 Unclassified // Capability-Bounded
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 font-mono text-[10px] text-muted-foreground relative z-10">
            <div>
              <span className="block text-foreground/40 mb-1 font-bold">DOCUMENT NO.</span>
              <span className="text-foreground font-bold">GP-SPEC-800</span>
            </div>
            <div>
              <span className="block text-foreground/40 mb-1 font-bold">REVISION</span>
              <span className="text-foreground font-bold">2.1.0</span>
            </div>
            <div>
              <span className="block text-foreground/40 mb-1 font-bold">ISSUED</span>
               <span className="text-foreground font-bold">2026-09-15</span>
            </div>
            <div>
              <span className="block text-foreground/40 mb-1 font-bold">STATUS</span>
               <span className="text-emerald-400 font-bold">PROOF RELEASE</span>
            </div>
          </div>
        </div>

        {/* Technical Articles */}
        <div className="space-y-16">

          <article className="pl-6 border-l-2 border-border/30 relative">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§1</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
              Architecture & Scope
              <ClaimTag type="Built" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed space-y-4">
              <p>
                The GP_RTOS Sovereign Compliance Platform currently operates as a <strong>Linux x86_64 / aarch64 POSIX proof package</strong>. It integrates the PCM^RTOS governance layer into a POSIX host runtime, demonstrating continuous receipt generation at simulated task-dispatch boundaries.
              </p>
              <p>
                This allows evaluators to inspect chain construction, validation behavior, governance telemetry, and integration endpoints without treating the host proof as embedded-hardware evidence.
              </p>
            </div>
          </article>

          <article className="pl-6 border-l-2 border-border/30 relative mt-16">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§2</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
              Live Demonstration & Telemetry
              <ClaimTag type="Synthetic" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed mb-6">
              <p>
                The telemetry stream below visualizes task-dispatch receipts. The API connection is live when indicated; the source remains a host proof with synthetic task data, not a physical RTOS target.
              </p>
            </div>

            <GpRtosLiveBar />

            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.15 }}
              className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-5 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-400/10 blur-[50px] pointer-events-none" />
              <div className="flex items-center gap-2 mb-4 relative z-10">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span className="font-mono text-[11px] text-emerald-400 uppercase tracking-widest font-bold">Host-Proof Task Dispatch Receipt Chain</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-auto" />
              </div>
              <div className="font-mono text-[11px] text-muted-foreground/50 mb-2 flex gap-4 font-bold border-b border-emerald-400/10 pb-2 relative z-10">
                <span className="w-4">PRI</span>
                <span className="w-36">TASK</span>
                <span className="w-16">TIME</span>
                <span>CDCR / TAG</span>
              </div>
              <div className="relative z-10">
                <TaskReceiptTicker />
              </div>
            </motion.div>
          </article>

          <article className="pl-6 border-l-2 border-border/30 relative mt-16">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§3</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
               Governed Properties
               <ClaimTag type="Disclosure" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed mb-6">
              <p>
                The following mechanisms are represented by the present POSIX proof implementation and its governed receipt contracts. Any mathematical claim is limited to the property checked by its corresponding proof or validation gate; empirical performance on bare-metal MCU hardware has not been established.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              {INVENTIONS.map((inv) => (
                <div key={inv.id} className="rounded-xl border border-border/50 bg-card/20 p-5 hover:bg-card/40 transition-colors">
                  <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${inv.color}`}>
                     {inv.subtitle} <ClaimTag type={inv.state} />
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">{inv.title}</h3>
                  <p className="text-xs text-muted-foreground mb-4 leading-relaxed">{inv.description}</p>
                  <ul className="space-y-1.5 mb-4">
                    {inv.claims.slice(0, 2).map((claim, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-[11px] text-muted-foreground/80">
                        <Check className={`w-3 h-3 mt-0.5 shrink-0 ${inv.color}`} />
                        <span>{claim}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </article>

          <article className="pl-6 border-l-2 border-border/30 relative mt-16">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§4</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
              Honest Disclosure & Limitations
              <ClaimTag type="Disclosure" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed space-y-4">
              <p className="font-bold text-foreground">
                The current deliverable is NOT a native Pi image, bare-metal/MCU runtime, or safety-certified kernel.
              </p>
              <ul className="list-disc pl-5 space-y-2 text-muted-foreground/90">
                <li><strong>No WCET Certification:</strong> The POSIX simulation does not provide Worst-Case Execution Time guarantees typical of DO-178C DAL A or IEC 61508 SIL 3.</li>
                <li><strong>No Automatic Regulatory Compliance:</strong> The platform generates the evidence required for compliance frameworks (e.g., NIST RMF, 10 CFR 73.54), but does not replace the auditor or authorize the system automatically.</li>
                <li><strong>No FIPS Validation:</strong> While cryptographic primitives are CNSA 2.0 aligned, the exact binary implementation is not currently FIPS 140-3 validated.</li>
              </ul>
              <div className="border border-amber-500/20 bg-amber-500/5 p-4 rounded mt-6">
                <p className="text-amber-500 font-mono text-[11px] uppercase font-bold leading-relaxed">
                  Notice: Tunable and pre-fielded elements described herein may or may not require updates or revision as operational data arrives.
                </p>
              </div>
            </div>
          </article>

          <article id="commercial-terms" className="pl-6 border-l-2 border-border/30 relative mt-16 scroll-mt-28">
            <div className="absolute -left-[17px] top-1 bg-background text-muted-foreground font-mono text-sm px-1 font-bold">§5</div>
            <h2 className="font-serif text-2xl font-medium text-foreground mb-3 flex flex-wrap items-center gap-3">
              Product Family & Availability
               <ClaimTag type="Proposed" />
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed mb-6">
              <p>
                The first defined appliance offer is the <strong>GP_RTOS Sovereign Pi Compliance Appliance</strong>. Its native Pi image and hardware acceptance evidence remain proposed and release-gated. The currently downloadable software is the Linux x86_64/aarch64 POSIX proof package.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
              {[
                { name: "Sovereign Pi · Proposed", icon: Server },
                { name: "Pen Testing Pi + HAK5 · Proposed", icon: Shield },
                { name: "Mac Edge · Proposed", icon: Terminal },
                { name: "Site Controller · Proposed", icon: Building2 },
              ].map((Item, i) => (
                <div key={i} className="flex flex-col items-center justify-center p-4 border border-border/40 rounded-lg bg-card/10 text-center">
                  <Item.icon className="w-6 h-6 text-primary mb-2 opacity-80" />
                  <span className="text-[11px] font-mono font-bold text-foreground/80">{Item.name}</span>
                </div>
              ))}
            </div>

            <div className="mb-8">
              <Link href="/sovereignpi-series" className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-primary transition-colors underline underline-offset-4 decoration-border">
                <FileText className="w-3 h-3" />
                Read Hardware Spec: Sovereign Pi Series
              </Link>
            </div>

            {/* PRICING BLOCK */}
            <div className="grid md:grid-cols-3 gap-6 mt-10">

              {/* Free Eval */}
              <div className="rounded-xl border border-border/50 bg-background p-6 flex flex-col">
                <h3 className="font-serif text-xl font-medium text-foreground mb-1">Developer Evaluation</h3>
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-6 font-bold">POSIX Proof Package</p>
                <div className="text-3xl font-bold text-foreground mb-6">Free</div>
                <ul className="space-y-3 text-[13px] text-muted-foreground flex-1 mb-8">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Linux x86_64 / aarch64 POSIX simulator</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>PCM^RTOS continuous governance layer</span>
                  </li>
                </ul>
                <a href={`${API_BASE}gp-rtos/releases/developer`} className="block text-center w-full py-2.5 rounded border border-border/50 text-foreground text-sm font-bold hover:bg-card/80 transition-colors">
                  Download POSIX Proof Package
                </a>
              </div>

              {/* Edge Package (Paid) */}
              <div className="rounded-xl border border-primary/50 bg-card p-6 flex flex-col relative overflow-hidden shadow-[0_0_30px_rgba(0,229,255,0.05)]">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 blur-[50px] pointer-events-none" />
                <h3 className="font-serif text-xl font-medium text-primary mb-1">Edge Package</h3>
                <p className="text-[10px] font-mono text-primary/70 uppercase tracking-widest mb-6 font-bold">Self-Service Appliance</p>

                <div className="mb-6 relative z-10">
                  <div className="flex items-end gap-2 mb-1">
                    <span className="text-3xl font-bold text-foreground">$990</span>
                    <span className="text-muted-foreground pb-1 text-sm">/ month</span>
                  </div>
                  <div className="text-xs text-muted-foreground">or $9,900 / year</div>
                </div>

                <ul className="space-y-3 text-[13px] text-muted-foreground flex-1 mb-8 relative z-10">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                     <span>One governed Edge software entitlement</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                     <span>PCM policy, receipt, and evidence workflows</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                     <span>Verified release and update access</span>
                  </li>
                </ul>

                <div className="relative z-10">
                  {isLoaded ? (
                    !isSignedIn ? (
                      <button onClick={() => openSignIn()} className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition-colors shadow-[0_0_15px_rgba(0,229,255,0.2)] hover:shadow-[0_0_25px_rgba(0,229,255,0.35)]">
                        Sign in to Subscribe
                      </button>
                    ) : isSubscribed ? (
                      <div className="space-y-3">
                        <div className="text-[10px] font-mono text-primary text-center uppercase font-bold bg-primary/10 py-1.5 rounded">
                          Active ({currentPlan})
                          {cancelAtPeriodEnd && <span className="text-amber-500 block mt-0.5">Cancels at period end</span>}
                        </div>
                        <button onClick={portal} disabled={loading} className="w-full py-2 rounded border border-primary/50 text-primary text-sm font-bold hover:bg-primary/10 transition-colors">
                          Manage Billing
                        </button>
                        {localJwt && (
                          <a
                            href={`${API_BASE}gp-rtos/releases/edge`}
                            onClick={async (event) => {
                              event.preventDefault();
                              const response = await fetch(`${API_BASE}gp-rtos/releases/edge`, {
                                headers: { Authorization: `Bearer ${localJwt}` },
                              });
                              if (!response.ok) return;
                              const blob = await response.blob();
                              const url = URL.createObjectURL(blob);
                              const anchor = document.createElement('a');
                              anchor.href = url;
                              anchor.download = 'gp-rtos-pcm-premium-1.0.0-linux.tar.gz';
                              anchor.click();
                              URL.revokeObjectURL(url);
                            }}
                            className="block text-center w-full py-2 rounded border border-emerald-500/40 text-emerald-300 text-xs font-bold hover:bg-emerald-500/10 transition-colors"
                          >
                            Download Entitled Linux Package
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <button onClick={() => checkout('annual')} disabled={loading} className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition-colors shadow-[0_0_15px_rgba(0,229,255,0.2)] hover:shadow-[0_0_25px_rgba(0,229,255,0.35)]">
                          {loading ? 'Processing...' : 'Subscribe Annually'}
                        </button>
                        <button onClick={() => checkout('monthly')} disabled={loading} className="w-full py-2 rounded border border-border/50 text-foreground text-xs font-bold hover:bg-card/80 transition-colors">
                          Subscribe Monthly
                        </button>
                      </div>
                    )
                  ) : (
                    <div className="w-full py-2.5 rounded bg-muted animate-pulse h-10" />
                  )}
                </div>
              </div>

              {/* Site & Mission */}
              <div className="rounded-xl border border-border/50 bg-background p-6 flex flex-col">
                <h3 className="font-serif text-xl font-medium text-foreground mb-1">Site & Mission</h3>
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-6 font-bold">Custom Deployments</p>
                <div className="text-3xl font-bold text-foreground mb-6">Contact Us</div>
                <ul className="space-y-3 text-[13px] text-muted-foreground flex-1 mb-8">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
                    <span>Multi-node Site Controller orchestration</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
                     <span>Customer-specific acceptance plan; certified-kernel work remains separately scoped</span>
                  </li>
                </ul>
                <Link href="/contact" className="block text-center w-full py-2.5 rounded border border-border/50 text-foreground text-sm font-bold hover:bg-card/80 transition-colors">
                  Contact Sales
                </Link>
              </div>

            </div>
          </article>

        </div>

        {/* Attestation Block */}
        <div className="mt-24 border-t-2 border-border/30 pt-8 pb-16">
          <h4 className="font-serif text-lg text-foreground mb-4">Attestation & Revision</h4>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-3xl mb-6">
             This instrument is binding only as a statement of current capability, not of fielded performance. All claims labeled as <ClaimTag type="Built" /> apply solely to the Linux POSIX proof package. Any <ClaimTag type="Measured" /> statement is limited to its named host and harness; this document states no field-performance guarantee. Empirical properties on bare-metal microcontrollers are <ClaimTag type="Proposed" /> and remain subject to physical fielding. Telemetry and receipt outputs displayed herein use <ClaimTag type="Synthetic" /> data to validate the pipeline architecture, not a live physical system.
          </p>
          <div className="flex flex-col gap-1 text-[10px] font-mono text-muted-foreground uppercase tracking-widest font-bold">
            <span>Guardian Posse, LLC</span>
            <span>GP-SPEC-800 // GP_RTOS SOVEREIGN COMPLIANCE PLATFORM</span>
             <span>ISSUED: 2026</span>
          </div>
        </div>
      </main>
    </div>
  );
}
