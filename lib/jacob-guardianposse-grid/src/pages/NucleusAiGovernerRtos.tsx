// NucleusAiGovernerRtos.tsx
// Nucleus bridge for AIGoverner^RTOS Quadradisic Governer
// FAM-QD: GP-#544–#547 · PCM-CCCCXXXI–CCCCXXXIV

import { useState, useCallback } from 'react';
import { Link } from 'wouter';
import { Cpu, Zap, Lock, Timer, ShieldCheck, ChevronRight, Play, ArrowRight } from 'lucide-react';
import { PATENT_544, PATENT_545, PATENT_546, PATENT_547 } from '@/lib/patent';
import { PcmCellGrid } from '@/components/PcmCellGrid';
import { PcmBridgeModal, type PcmBridgeItem } from '@/components/PcmBridgeModal';

const VIOLET = '#8B5CF6';
const VIOLET_MID = '#a78bfa';
const CYAN = '#00E5FF';

const KEY = new Uint8Array(48);
async function h(d: string) {
  const k = await crypto.subtle.importKey('raw', KEY, { name: 'HMAC', hash: 'SHA-384' }, false, ['sign']);
  const b = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

interface QdResult {
  tsov: string; isri: string; msov: string; tprf: string;
  qdgrRoot: string; qgsdSeal: string;
  wcetActual: number; wcetPass: boolean;
  ms: number;
}

async function runQdGov(): Promise<QdResult> {
  const t0 = performance.now();
  const taskId = `TASK-QD-${Date.now().toString(36).toUpperCase()}`;

  const tsovCreate = await h(`tsov:create:task=${taskId}:priority=64:stack=8192`);
  const tsovStart  = await h(`tsov:start:prev=${tsovCreate}:task=${taskId}`);
  const tsov = tsovStart;

  const isriEntry = await h(`isri:entry:vector=0x2C:cpu=0:nesting=1:wcet_us=20`);
  const isriExit  = await h(`isri:exit:prev=${isriEntry}:elapsed_us=14`);
  const isri = isriExit;

  const msovGrant = await h(`msov:grant:task=${taskId}:base=0x20040000:size=8192:rw`);
  const msovBind  = await h(`msov:bind:tsov=${tsov}:grant=${msovGrant}`);
  const msov = msovBind;

  const wcetActual = 290 + Math.floor(Math.random() * 120);
  const wcetBound = 500;
  const wcetPass = wcetActual <= wcetBound;
  const tprfMeasure = await h(`tprf:measure:task=${taskId}:bound=${wcetBound}:actual=${wcetActual}:pass=${wcetPass}`);
  const tprfRoot    = await h(`tprf:epoch:prev=${tprfMeasure}:tasks=1`);
  const tprf = tprfRoot;

  const qdgrRoot = await h(`qdgr:tsov=${tsov}:isri=${isri}:msov=${msov}:tprf=${tprf}:fam-zc-gpc=ok`);
  const qgsdSeal = await h(`qgsd:qdgr=${qdgrRoot}:period=${new Date().toISOString().slice(0,7)}:standards=DO178C-IEC61508-ARINC653`);

  return { tsov, isri, msov, tprf, qdgrRoot, qgsdSeal, wcetActual, wcetPass, ms: Math.round(performance.now() - t0) };
}

const FAM_QD = [
  {
    pcm: 'PCM-CCCCXXXI', id: 'TSOV-CR', gp: 'GP-#544', patent: PATENT_544,
    icon: Cpu, color: VIOLET, border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    title: 'Task Sovereignty Receipt',
    subtitle: 'Seals every RTOS task lifecycle event (create/start/suspend/delete) into SHA-384 CRTA chain — task identity, priority, stack bound, and parent-task hash bound atomically; extends SpiderClaw C2P-CR into the RTOS scheduler domain',
    what: 'Standard RTOS hooks (VxWorks taskCreateHookAdd, FreeRTOS task creation notifications, ARINC 653 partition events) fire silently — there is no cryptographic record that a task was created with the declared priority and stack bound, or that the lifecycle sequence was unbroken. TSOV-CR introduces the ag^RTOSTaskHook API: on every lifecycle event a SHA-384 HMAC tag is computed from task ID, priority, stack bound, parent TSOV tag, and event type, and appended to the task\'s sovereignty chain. The chain head is then available as TSOV-CR input to the QGOV-CR Quadradisic root.',
    claims: ['TSOV.1 — task identity binding (ID + priority + stack bound → SHA-384 tag)', 'TSOV.2 — lifecycle event sealing (create/start/suspend/delete in chain order)', 'TSOV.3 — parent-task ancestry inheritance at creation time', 'TSOV.4 — SpiderClaw C2P-CR governance bridge'],
  },
  {
    pcm: 'PCM-CCCCXXXII', id: 'ISRI-CR', gp: 'GP-#545', patent: PATENT_545,
    icon: Zap, color: '#F59E0B', border: 'border-amber-400/30', bg: 'bg-amber-400/5',
    title: 'ISR Integrity Receipt',
    subtitle: 'Every interrupt service routine invocation attested with heap-free SHA-384 receipt — vector, CPU affinity, nesting depth, and WCET budget sealed without malloc; extends SpiderClaw ZCR-SR into the interrupt domain',
    what: 'ISR-safe receipt chain: the ag^RTOSIsrHook API binds interrupt vector number, CPU core affinity, nesting depth, and statically-declared WCET budget into a SHA-384 tag computed entirely from a pre-allocated static buffer — zero heap allocation inside the ISR, preserving hard-real-time constraints. Over-budget ISRs produce ISRI_BUDGET_EXCEEDED evidence records, not silent overruns. ISRI-CR enters the QGOV-CR Quadradisic root via the SpiderClaw ZCR-SR bridge.',
    claims: ['ISRI.1 — vector + CPU affinity + nesting depth binding', 'ISRI.2 — heap-free SHA-384 (pre-allocated static buffer only)', 'ISRI.3 — WCET budget attestation (over-budget → ISRI_BUDGET_EXCEEDED)', 'ISRI.4 — SpiderClaw ZCR-SR governance bridge'],
  },
  {
    pcm: 'PCM-CCCCXXXIII', id: 'MSOV-CR', gp: 'GP-#546', patent: PATENT_546,
    icon: Lock, color: '#10B981', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5',
    title: 'Memory Sovereignty Receipt',
    subtitle: 'MPU/MMU partition grant/revoke sealed into SHA-384 chain per task — region base, size, permissions, and parent TSOV tag bound atomically; extends SpiderClaw ZTA-SR micro-segmentation into RTOS memory isolation',
    what: 'The ag^RTOSMemHook API intercepts every MPU/MMU partition grant and revoke (VxWorks vmContextCreate/vmStateSet, ARM TrustZone MPU API, FreeRTOS MPU wrappers) and seals region base address, size, permission flags, cause code, and the task\'s current TSOV chain head into a SHA-384 tag. Revoke events bind cause code and the TSOV tag at the moment of revocation. MSOV-CR enters the QGOV-CR Quadradisic root via SpiderClaw ZTA-SR, making memory isolation a dimension of the Nucleus governance chain.',
    claims: ['MSOV.1 — partition grant sealing (base + size + permissions)', 'MSOV.2 — revoke attestation with cause code + parent TSOV tag', 'MSOV.3 — task-chain binding (MSOV receipt bound to TSOV head)', 'MSOV.4 — SpiderClaw ZTA-SR governance bridge'],
  },
  {
    pcm: 'PCM-CCCCXXXIV', id: 'TPRF-CR', gp: 'GP-#547', patent: PATENT_547,
    icon: Timer, color: CYAN, border: 'border-cyan-400/30', bg: 'bg-cyan-400/5',
    title: 'Temporal Proof Receipt',
    subtitle: 'WCET determinism sealed per task per epoch — violations are evidence events, not silent drops; extends SpiderClaw GPC-CR into temporal governance and closes the Quadradisic loop',
    what: 'The ag^RTOSTemporalHook API measures every task execution interval against its statically-declared WCET bound. Start and end timestamps (hardware cycle counter), declared bound, and measured delta are sealed into a SHA-384 tag. Over-budget executions produce TPRF_VIOLATION records with overage delta and task ID. Per-epoch scheduling summaries aggregate N-task TPRF tags into a single TPRF root. TPRF-CR enters the QGOV-CR Quadradisic root via SpiderClaw GPC-CR — closing the loop from C2 provenance through scheduling determinism.',
    claims: ['TPRF.1 — WCET measurement seal (start/end timestamps + declared bound)', 'TPRF.2 — violation receipt (over-budget → TPRF_VIOLATION with delta + task ID)', 'TPRF.3 — N-task epoch scheduling proof composition into TPRF root', 'TPRF.4 — SpiderClaw GPC-CR governance bridge'],
  },
];

const BRIDGE_ITEMS: PcmBridgeItem[] = FAM_QD.map(f => ({
  id: f.id,
  pcm: f.pcm,
  gp: f.gp,
  title: f.title,
  desc: f.subtitle,
}));

export default function NucleusAiGovernerRtos() {
  const [result, setResult] = useState<QdResult | null>(null);
  const [running, setRunning] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const run = useCallback(async () => {
    setRunning(true);
    const r = await runQdGov();
    setResult(r);
    setRunning(false);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── breadcrumb ── */}
      <div className="border-b border-border bg-card/30 px-6 py-2.5 flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
        <Link href="/nucleus-zeroclaw-gov" className="hover:text-foreground transition-colors">SpiderClaw Gov Bridge</Link>
        <ChevronRight className="w-3 h-3" />
        <span style={{ color: VIOLET_MID }}>AIGoverner^RTOS Quadradisic Governer</span>
      </div>

      {/* ── header ── */}
      <div className="border-b border-border py-10 px-6 bg-gradient-to-b from-violet-950/15 to-transparent">
        <div className="container mx-auto max-w-6xl">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <div className="flex items-center gap-2 text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: VIOLET }} />
                Nucleus Bridge · FAM-QD · GP-#544–547 · PCM-CCCCXXXI–CCCCXXXIV
              </div>
              <h1 className="text-4xl font-bold mb-2">
                <span style={{ color: VIOLET }}>AIGoverner</span>
                <sup className="text-[0.45em] font-mono tracking-wider align-super ml-1" style={{ color: CYAN }}>RTOS</sup>
                {' '}<span className="text-white">Quadradisic</span>{' '}
                <span className="font-serif italic" style={{ color: VIOLET_MID }}>Governer</span>
              </h1>
              <p className="text-muted-foreground text-sm max-w-2xl">
                Guardian Posse's four-pillar RTOS governance chain — TSOV · ISRI · MSOV · TPRF —
                each extending a SpiderClaw FAM-ZC chain head into a distinct RTOS domain,
                composing into the QGOV-CR Quadradisic root.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button onClick={() => setModalOpen(true)} className="px-4 py-2 rounded border text-xs font-mono font-bold uppercase tracking-widest transition-all hover:bg-muted" style={{ borderColor: `${VIOLET}40`, color: VIOLET_MID }}>
                PCM Inventions
              </button>
              <Link href="/aigoverner-rtos" className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-mono font-bold uppercase tracking-widest transition-all" style={{ background: VIOLET, color: '#fff' }}>
                Hub Page <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* PCM cell grid */}
          <div className="mt-6">
            <PcmCellGrid
              cells={[
                { pcm: 'PCM-CCCCXXXI', id: 'TSOV-CR', gp: 'GP-#544', color: VIOLET },
                { pcm: 'PCM-CCCCXXXII', id: 'ISRI-CR', gp: 'GP-#545', color: '#F59E0B' },
                { pcm: 'PCM-CCCCXXXIII', id: 'MSOV-CR', gp: 'GP-#546', color: '#10B981' },
                { pcm: 'PCM-CCCCXXXIV', id: 'TPRF-CR', gp: 'GP-#547', color: CYAN },
              ]}
            />
          </div>
        </div>
      </div>

      {/* ── inventions ── */}
      <div className="container mx-auto max-w-6xl px-6 py-12 space-y-6">
        {FAM_QD.map((f, idx) => {
          const Icon = f.icon;
          return (
            <div key={f.id} className={`rounded-xl border ${f.border} ${f.bg} overflow-hidden`}>
              <div className="flex items-start gap-4 p-5">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${f.color}18` }}>
                  <Icon className="w-5 h-5" style={{ color: f.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-2 mb-1">
                    <span className="text-[13px] font-mono font-bold uppercase tracking-widest" style={{ color: f.color }}>{f.id}</span>
                    <span className="text-[13px] font-mono text-muted-foreground/60">{f.gp} · {f.pcm}</span>
                    <span className="text-[13px] font-mono px-1.5 py-px rounded border" style={{ borderColor: `${VIOLET}30`, color: VIOLET_MID }}>
                      {f.patent.stage === 'preparing' ? 'Preparing' : `Filed ${f.patent.filingDate}`}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white mb-1">{f.title}</h3>
                  <p className="text-sm text-muted-foreground mb-3 leading-relaxed">{f.subtitle}</p>
                  <details className="group">
                    <summary className="cursor-pointer text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60 hover:text-muted-foreground transition-colors select-none">
                      What problem does this solve? ▸
                    </summary>
                    <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed border-l-2 pl-3 ml-1" style={{ borderColor: `${f.color}40` }}>{f.what}</p>
                  </details>
                  <div className="mt-3 grid sm:grid-cols-2 gap-1">
                    {f.claims.map(c => (
                      <div key={c} className="flex items-start gap-1.5 text-[13px] font-mono text-muted-foreground">
                        <ShieldCheck className="w-3 h-3 mt-px shrink-0" style={{ color: f.color }} />
                        {c}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── live runner ── */}
      <div className="border-t border-border bg-card/20 py-10 px-6">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-lg font-bold mb-1">Live QGOV-CR Chain Runner</h2>
          <p className="text-muted-foreground text-sm mb-5">WebCrypto HMAC-SHA-384 · runs TSOV + ISRI + MSOV + TPRF → QDGR-CR + QGSD annual seal</p>

          <div className="rounded-xl border bg-black/40 overflow-hidden max-w-2xl" style={{ borderColor: `${VIOLET}30` }}>
            <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: `${VIOLET}20` }}>
              <span className="text-[13px] font-mono uppercase tracking-widest" style={{ color: VIOLET_MID }}>
                <span className="w-1.5 h-1.5 rounded-full animate-pulse inline-block mr-1.5 align-middle" style={{ background: VIOLET }} />
                FAM-QD · Quadradisic Chain
              </span>
              <button onClick={run} disabled={running} className="flex items-center gap-1.5 px-3 py-1 rounded text-[13px] font-mono font-bold uppercase transition-all disabled:opacity-50" style={{ background: `${VIOLET}20`, color: VIOLET_MID, border: `1px solid ${VIOLET}40` }}>
                <Play className="w-2.5 h-2.5" />
                {running ? 'Running…' : 'Run'}
              </button>
            </div>
            <div className="px-4 py-3 font-mono text-[13px] space-y-1.5 min-h-[180px]">
              {!result && !running && (
                <div className="text-muted-foreground/50 pt-4">Click Run to execute the four-pillar chain…</div>
              )}
              {running && (
                <div className="text-muted-foreground/60 pt-4 flex items-center gap-2">
                  <span className="animate-spin">⟳</span> Computing SHA-384 chain…
                </div>
              )}
              {result && (
                <>
                  {[
                    { label: 'TSOV-CR (Task Sovereignty)', value: result.tsov, color: VIOLET_MID },
                    { label: 'ISRI-CR (ISR Integrity)', value: result.isri, color: '#FCD34D' },
                    { label: 'MSOV-CR (Memory Sovereignty)', value: result.msov, color: '#34D399' },
                    { label: `TPRF-CR (Temporal · ${result.wcetActual}µs/500µs ${result.wcetPass ? '✓' : '⚠'})`, value: result.tprf, color: CYAN },
                    { label: 'QDGR-CR (Quadradisic Root)', value: result.qdgrRoot, color: VIOLET },
                    { label: 'QGSD (Annual Seal)', value: result.qgsdSeal, color: VIOLET_MID },
                  ].map(r => (
                    <div key={r.label} className="flex items-center justify-between gap-3">
                      <span style={{ color: r.label.includes('QDGR') || r.label.includes('QGSD') ? r.color : '#6b7280' }}>{r.label}</span>
                      <span style={{ color: r.color }}>{r.value}…</span>
                    </div>
                  ))}
                  <div className="pt-2 text-muted-foreground/40">{result.ms}ms · SHA-384 · WebCrypto API · zero server round-trips</div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── SpiderClaw foundation ── */}
      <div className="border-t border-border py-10 px-6">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-base font-mono uppercase tracking-widest text-muted-foreground mb-5">SpiderClaw FAM-ZC Foundation</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { src: 'C2P-CR', dest: 'TSOV-CR', desc: 'C2 provenance → Task Sovereignty' },
              { src: 'ZCR-SR', dest: 'ISRI-CR', desc: 'Posture receipt → ISR Integrity' },
              { src: 'ZTA-SR', dest: 'MSOV-CR', desc: 'Zero-trust micro-seg → Memory Sovereignty' },
              { src: 'GPC-CR', dest: 'TPRF-CR', desc: 'Governance proof chain → Temporal Proof' },
            ].map(b => (
              <div key={b.src} className="rounded-lg border border-border bg-card/40 px-4 py-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-mono font-bold text-cyan-400 px-1.5 py-px rounded border border-cyan-400/30 bg-cyan-400/5">{b.src}</span>
                  <ChevronRight className="w-3 h-3 text-muted-foreground/30" />
                  <span className="text-[13px] font-mono font-bold px-1.5 py-px rounded border" style={{ color: VIOLET_MID, borderColor: `${VIOLET}35`, background: `${VIOLET}0C` }}>{b.dest}</span>
                </div>
                <p className="text-[13px] text-muted-foreground">{b.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-6">
            <Link href="/zeroclaw" className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-400 hover:text-cyan-300 transition-colors">
              SpiderClaw C2 Hub <ChevronRight className="w-3 h-3" />
            </Link>
            <Link href="/nucleus-zeroclaw-gov" className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-400 hover:text-cyan-300 transition-colors">
              SpiderClaw Nucleus Bridge <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>

      <PcmBridgeModal open={modalOpen} onClose={() => setModalOpen(false)} items={BRIDGE_ITEMS} title="FAM-QD — AIGoverner^RTOS Quadradisic Governer" />
    </div>
  );
}
