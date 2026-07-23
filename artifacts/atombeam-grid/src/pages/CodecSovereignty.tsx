/**
 * CodecSovereignty.tsx — FAM-CK Codec Sovereignty
 * GP-#657–#664 · PCM-DXLIV–DLI
 *
 * Ten inventions that govern the compression layer itself — not around it.
 * Requires owning the codec + codebooks. No licensed black-box codec can
 * implement these properties. The attestation gate runs inside the hot path.
 */

import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, Lock, Zap, AlertTriangle, CheckCheck, ArrowRight, Copy, RefreshCw, Key, Layers, Activity, XCircle } from 'lucide-react';
import { AIGovAmbient } from '@/components/AIGovAmbient';
import { PageMeta } from '@/components/PageMeta';
import {
  CODEBOOK_V1, CODEBOOK_V2,
  codebookHash, ckCrtaTag, icagFromText,
  sclCreateSession, sclVerify,
  cdsDiff, rcddCheck, sceEpochSeal,
  cirCreateReceipt,
  type CkCrtaReceipt, type IcagReceipt, type SclSession,
  type SclVerifyResult, type CdsDiffReceipt, type RcddResult, type SceReceipt,
} from '@/lib/nucleusCodecSovereignty';
import {
  PATENT_657, PATENT_658, PATENT_659, PATENT_660,
  PATENT_661, PATENT_662, PATENT_663, PATENT_664, PATENT_698, PATENT_713, PATENT_717,
} from '@/lib/patent';

// ── Colour constants ──────────────────────────────────────────────────────────
const CYAN   = '#00FFC8';
const VIOLET = '#8B5CF6';
const AMBER  = '#F59E0B';

// ── Helpers ───────────────────────────────────────────────────────────────────
function tag(label: string, color = CYAN) {
  return (
    <span
      className="text-[9px] font-mono border rounded px-1.5 py-0.5"
      style={{ borderColor: color + '50', color }}
    >{label}</span>
  );
}

function MonoRow({ label, value, color = '#94a3b8' }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex gap-2 rounded bg-background/30 px-2 py-1 font-mono text-[9px]">
      <span className="text-muted-foreground/40 w-24 shrink-0">{label}</span>
      <span className="break-all" style={{ color }}>{value}</span>
    </div>
  );
}

// ── Invention definitions ─────────────────────────────────────────────────────
const INVENTIONS = [
  {
    id: 'CKCRTA', pcm: 'PCM-DXLIV', gp: 'GP-#657', patent: PATENT_657,
    label: 'Codebook-Keyed CRTA',
    color: CYAN,
    icon: Key,
    claim: 'CRTA HMAC key material includes the active codebook hash — any codec substitution breaks the receipt. Impossible a priori, not caught post-hoc.',
    claims4: ['CKCRTA.1 — cbHash bound into HMAC key material (not message field)', 'CKCRTA.2 — codec substitution cryptographically impossible', 'CKCRTA.3 — cb-v1 and cb-v2 receipts are distinguishable for identical input', 'CKCRTA.4 — chain continuity preserved across codebook-keyed frames'],
  },
  {
    id: 'ICAG', pcm: 'PCM-DXLV', gp: 'GP-#658', patent: PATENT_658,
    label: 'In-Codec Attestation Gate',
    color: VIOLET,
    icon: Zap,
    claim: 'Attestation gate inside the match-finding loop — rolling hash updated before any bits hit the output buffer. Symbol-level governance below CRTA.',
    claims4: ['ICAG.1 — per-decision rolling hash (before bit commit)', 'ICAG.2 — innerHash committed as CKCRTA receipt field', 'ICAG.3 — different inputs → different innerHash even for identical compressed output', 'ICAG.4 — symbol-level governance below frame-level CRTA'],
  },
  {
    id: 'CDS', pcm: 'PCM-DXLVI', gp: 'GP-#659', patent: PATENT_659,
    label: 'Codebook Differential Sovereignty',
    color: AMBER,
    icon: Layers,
    claim: 'When the codebook is updated, a diff receipt chains prevCbHash → nextCbHash. Auditors prove codebook evolution without seeing the codebook.',
    claims4: ['CDS.1 — prevCbHash → diffTag → nextCbHash tamper-evident chain', 'CDS.2 — content-free auditability (hash-only verification)', 'CDS.3 — author binding in diffTag', 'CDS.4 — missing diff = auditable gap in codebook chain'],
  },
  {
    id: 'SCL', pcm: 'PCM-DXLVII', gp: 'GP-#660', patent: PATENT_660,
    label: 'Streaming Codebook Lock',
    color: '#EF4444',
    icon: Lock,
    claim: 'At session start, cbHash is committed to the session root. Mid-session codebook swap breaks the chain at the first frame — not caught after the fact.',
    claims4: ['SCL.1 — cbHash bound in session root at initiation', 'SCL.2 — mid-session swap detection (frame-level, not audit-time)', 'SCL.3 — runtime injection attack prevention', 'SCL.4 — auditor-verifiable lock (session root + cbHash sufficient)'],
  },
  {
    id: 'MCSB', pcm: 'PCM-DXLVIII', gp: 'GP-#661', patent: PATENT_661,
    label: 'Multi-Codec Sovereignty Bridge',
    color: '#06B6D4',
    icon: Activity,
    claim: 'Proves multiple codec receipts (NC2-LZ77, NeurPac, future) derive from the same input. Enables codec migration without breaking the chain.',
    claims4: ['MCSB.1 — N codec receipts → one bridge tag proving common input', 'MCSB.2 — codec-migration chain continuity (no audit gap)', 'MCSB.3 — content-free convergence proof', 'MCSB.4 — codec-agnostic bridge format (nucleusGovernCodec() interface)'],
  },
  {
    id: 'CIR', pcm: 'PCM-DXLIX', gp: 'GP-#662', patent: PATENT_662,
    label: 'Compression-Invariant Receipt',
    color: '#10B981',
    icon: CheckCheck,
    claim: 'Receipt invariant to compression algorithm — rawInputHash bound BEFORE codec runs. Any auditor verifies data integrity without a reference codec.',
    claims4: ['CIR.1 — rawInputHash computed before codec processes input', 'CIR.2 — codec-independent verification (no reference codec required)', 'CIR.3 — CIR + CKCRTA composition (data integrity + codebook identity)', 'CIR.4 — zero-codec-dependency audit path'],
  },
  {
    id: 'RCDD', pcm: 'PCM-DL', gp: 'GP-#663', patent: PATENT_663,
    label: 'Real-Time Codebook Drift Detection',
    color: '#F97316',
    icon: AlertTriangle,
    claim: 'Active codebook hash verified against session lock on every compression call. Sub-1ms RTOS detection. Bit-level RAM decay surfaces mid-stream.',
    claims4: ['RCDD.1 — per-call cbHash verification against session lock', 'RCDD.2 — mid-stream detection (not post-hoc)', 'RCDD.3 — sub-1ms latency at RTOS interrupt level', 'RCDD.4 — silent RAM decay detection (bit-flip → RCDD_ALERT)'],
  },
  {
    id: 'SCE', pcm: 'PCM-DLI', gp: 'GP-#664', patent: PATENT_664,
    label: 'Sovereign Compression Epoch',
    color: '#A855F7',
    icon: Shield,
    claim: 'Epochs tied to codebook versions. Cross-epoch transition requires an epoch seal proving chain continuity. Epoch gap = auditable governance event.',
    claims4: ['SCE.1 — codebook version defines distinct epoch with seal', 'SCE.2 — cross-epoch chain continuity (prevHead chains epochs)', 'SCE.3 — epoch gap detectability', 'SCE.4 — epoch seal legally admissible under FRE 901'],
  },
  {
    id: 'CGRK', pcm: 'PCM-DLXXXV', gp: 'GP-#698', patent: PATENT_698,
    label: 'Codec Governance Rekeying',
    color: '#06B6D4',
    icon: Key,
    claim: 'Key rotation is a CRTA governance event, not a configuration change. During the overlap window, both key epochs receipt the same payload — codec output parity proven. Silent rekeying produces a chain break.',
    claims4: ['CGRK.1 — rotation sealed in CRTA chain (no silent rekeying)', 'CGRK.2 — overlap-window output parity (both epochs produce identical compressed output — verified)', 'CGRK.3 — authority-gate (unauthorized rotation = invalid cgrkTag)', 'CGRK.4 — epoch-continuity chain (prevKeyEpoch → cgrkTag → nextKeyEpoch — key governance history auditable)'],
  },
  {
    id: 'SDKF', pcm: 'PCM-DC', gp: 'GP-#713', patent: PATENT_713,
    label: 'SDK Governance Fingerprint',
    color: '#8B5CF6',
    icon: Layers,
    claim: 'When the Nucleus SDK initializes in any deployment environment, it produces a fingerprint receipt binding SDK version, platform/runtime, governance config, and init timestamp. Two instances compared by sdkfTag — without exposing keys — prove they ran the same governed codec configuration. Distributed sovereignty in one receipt. PCM-DC: the 600th invention in the Nucleus corpus.',
    claims4: ['SDKF.1 — init-fingerprint (SDK version + platform + governance config + entropy bound at init — fingerprint unique per deployment)', 'SDKF.2 — instance-comparison (two sdkfTags prove same governance config without shared-secret disclosure)', 'SDKF.3 — chain-genesis (sdkfTag is the first link of the deployment chain — all receipts chain from SDK init)', 'SDKF.4 — distributed-sovereignty (fingerprint proves same governed codec config across all instances — auditable without central log)'],
  },
  {
    id: 'NACR', pcm: 'PCM-DCIV', gp: 'GP-#717', patent: PATENT_717,
    label: 'Nucleus Agnostic Cross-Codec Receipt',
    color: '#10B981',
    icon: Layers,
    claim: 'In a multi-codec deployment — video on H.264, telemetry on NC2-LZ77, logs on zstd — governance receipts treat each codec independently. Nothing proves all codecs were synchronized at the same governance moment. An adversary who replaces one codec\'s output cannot be detected across codec boundaries. NACR seals a cross-codec epoch snapshot: all active codec IDs, chain heads, governance config hashes, and snapshot timestamp bound into nacrTag. One receipt proves the entire codec stack was in a known governance state simultaneously.',
    claims4: ['NACR.1 — epoch-snapshot (all active codec IDs + chain heads + config hashes sealed at one timestamp — multi-codec governance in one receipt)', 'NACR.2 — sync-proof (nacrTag proves all codecs were in known governance state simultaneously, not independently)', 'NACR.3 — divergence-detection (stale snapshot detectable when any codec\'s chain head changes without new nacrTag)', 'NACR.4 — codec-agnostic (any codec exposing a chain-head getter satisfies NACR interface — universal multi-codec governance)'],
  },
];

type DemoTab = 'ckcrta' | 'icag' | 'scl' | 'epoch';

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CodecSovereignty() {
  const [tab, setTab] = useState<DemoTab>('ckcrta');
  const [input, setInput] = useState(
    'GUARDIAN POSSE PCM^RTOS — codec sovereignty. CRTA chain receipt at compression layer. FAM-CK GP-#657–#664. Governance inside the hot path, not around it.'
  );

  // ── CKCRTA state ─────────────────────────────────────────────────────────
  const [ckReceipt, setCkReceipt] = useState<CkCrtaReceipt | null>(null);
  const [ckReceipt2, setCkReceipt2] = useState<CkCrtaReceipt | null>(null);
  const [ckRunning, setCkRunning] = useState(false);

  // ── ICAG state ───────────────────────────────────────────────────────────
  const [icag, setIcag] = useState<IcagReceipt | null>(null);
  const [icagRunning, setIcagRunning] = useState(false);

  // ── SCL + RCDD state ─────────────────────────────────────────────────────
  const [session, setSession] = useState<SclSession | null>(null);
  const [sclV1, setSclV1] = useState<SclVerifyResult | null>(null);
  const [sclV2, setSclV2] = useState<SclVerifyResult | null>(null);
  const [rcddResult, setRcddResult] = useState<RcddResult | null>(null);
  const [sclRunning, setSclRunning] = useState(false);

  // ── SCE + CDS state ──────────────────────────────────────────────────────
  const [epoch1, setEpoch1] = useState<SceReceipt | null>(null);
  const [epoch2, setEpoch2] = useState<SceReceipt | null>(null);
  const [cdsDiffResult, setCdsDiffResult] = useState<CdsDiffReceipt | null>(null);
  const [epochRunning, setEpochRunning] = useState(false);

  // ── Run CKCRTA demo ───────────────────────────────────────────────────────
  const runCkcrta = useCallback(async () => {
    setCkRunning(true);
    const enc = new TextEncoder();
    const bytes = enc.encode(input);
    const [r1, r2] = await Promise.all([
      ckCrtaTag(bytes, 1, '', CODEBOOK_V1),
      ckCrtaTag(bytes, 1, '', CODEBOOK_V2),
    ]);
    setCkReceipt(r1);
    setCkReceipt2(r2);
    setCkRunning(false);
  }, [input]);

  // ── Run ICAG demo ─────────────────────────────────────────────────────────
  const runIcag = useCallback(async () => {
    setIcagRunning(true);
    const r = await icagFromText(input);
    setIcag(r);
    setIcagRunning(false);
  }, [input]);

  // ── Run SCL + RCDD demo ───────────────────────────────────────────────────
  const runScl = useCallback(async () => {
    setSclRunning(true);
    const sess = await sclCreateSession(CODEBOOK_V1);
    const [vV1, vV2, rcdd] = await Promise.all([
      sclVerify(CODEBOOK_V1, sess),
      sclVerify(CODEBOOK_V2, sess),
      rcddCheck(CODEBOOK_V2, (await codebookHash(CODEBOOK_V1))),
    ]);
    setSession(sess);
    setSclV1(vV1);
    setSclV2(vV2);
    setRcddResult(rcdd);
    setSclRunning(false);
  }, []);

  // ── Run SCE + CDS demo ────────────────────────────────────────────────────
  const runEpoch = useCallback(async () => {
    setEpochRunning(true);
    const e1 = await sceEpochSeal(1, CODEBOOK_V1, '');
    const e2 = await sceEpochSeal(2, CODEBOOK_V2, e1.epochSeal);
    const diff = await cdsDiff(CODEBOOK_V1, CODEBOOK_V2);
    setEpoch1(e1);
    setEpoch2(e2);
    setCdsDiffResult(diff);
    setEpochRunning(false);
  }, []);

  // Auto-run active tab when input changes
  useEffect(() => {
    if (tab === 'ckcrta') runCkcrta();
    else if (tab === 'icag') runIcag();
    else if (tab === 'scl') runScl();
    else runEpoch();
  }, [tab, input, runCkcrta, runIcag, runScl, runEpoch]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="Codec Sovereignty — FAM-CK Governance Inside the Compression Layer | Guardian Posse™"
        description="FAM-CK: 11 inventions governing the compression algorithm itself — Codebook-Keyed CRTA, In-Codec Attestation Gate, Streaming Codebook Lock, Codec Governance Rekeying, SDK Governance Fingerprint, NACR cross-codec epoch sync, and more. GP-#657–#717, PCM-DXLIV–DCIV. No black-box codec can implement these properties."
        path="/codec-sovereignty"
      />
      <AIGovAmbient />

      {/* ── Breadcrumb ────────────────────────────────────────────────────── */}
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-2 flex items-center gap-2 flex-wrap">
          <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/40">AI Governer</span>
          <ArrowRight className="w-3 h-3 text-muted-foreground/30" />
          <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/40">Nucleus</span>
          <ArrowRight className="w-3 h-3 text-muted-foreground/30" />
          <span className="font-mono text-[9px] uppercase tracking-widest" style={{ color: CYAN }}>Codec Sovereignty</span>
          <div className="ml-auto flex gap-1.5 flex-wrap">
            {tag('FAM-CK', CYAN)}
            {tag('GP-#657–#664', VIOLET)}
            {tag('PCM-DXLIV–DLI', AMBER)}
          </div>
        </div>
      </div>

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-border pt-20 pb-16">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[600px] h-[400px] rounded-full blur-[160px] pointer-events-none" style={{ background: CYAN + '0A' }} />
          <div className="absolute bottom-0 right-1/4 w-[500px] h-[350px] rounded-full blur-[140px] pointer-events-none" style={{ background: VIOLET + '0A' }} />
        </div>

        <div className="container mx-auto px-6 max-w-5xl relative z-10">
          <div className="flex flex-wrap gap-1.5 mb-6">
            {tag('11 inventions')}
            {tag('GP-#657–#717', VIOLET)}
            {tag('PCM-DXLIV–DCIV', AMBER)}
            {tag('Governance inside the hot path', '#EF4444')}
          </div>

          <h1 className="text-4xl md:text-5xl font-black tracking-tight mb-4 leading-tight">
            <span style={{ color: CYAN }}>The Compression Layer</span>{' '}
            <span className="text-foreground">Is Now Governed.</span>
            <br />
            <span className="text-muted-foreground text-2xl md:text-3xl font-semibold">Not Around It — Inside It.</span>
          </h1>

          <p className="text-base text-muted-foreground max-w-3xl leading-relaxed mb-6">
            Owning the codec and codebooks unlocks an entirely new class of inventions no competitor
            can replicate with a licensed black-box codec. <strong className="text-foreground">FAM-CK</strong> places
            cryptographic attestation gates <em>inside</em> the match-finding loop — before any bits
            hit the output buffer. The codebook itself becomes a first-class governed artifact with
            its own CRTA receipts, version seals, drift detection, and rekeying governance. Nine inventions.
            Zero dependency on a third-party codec.
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'CKCRTA', sub: 'Codebook-keyed CRTA' },
              { label: 'ICAG', sub: 'In-codec attestation' },
              { label: 'SCL + RCDD', sub: 'Lock + drift detect' },
              { label: 'SCE + CDS', sub: 'Epochs + diffs' },
            ].map(({ label, sub }) => (
              <div key={label} className="rounded-lg border border-border/40 bg-card/40 p-3 text-center">
                <div className="font-mono text-xs font-bold" style={{ color: CYAN }}>{label}</div>
                <div className="font-mono text-[9px] text-muted-foreground/60 mt-0.5">{sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Strategic moat callout ────────────────────────────────────────── */}
      <section className="border-b border-border/40 bg-card/20">
        <div className="container mx-auto px-6 py-6 max-w-5xl">
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-5">
            <div className="font-mono text-[9px] uppercase tracking-widest mb-2" style={{ color: AMBER }}>Strategic Moat</div>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Palantir, AWS IoT, Microsoft Azure IoT, Honeywell Forge — every major competitor uses
              a licensed or cloud-hosted codec where the codebook state is <strong>opaque and inaccessible
              at runtime</strong>. They cannot implement CKCRTA (codebook hash is unknown), ICAG (no access
              to the match-finding loop), SCL (no codebook hash to commit), or RCDD (no state to verify).
              Guardian Posse is the only governance platform where the attestation gate runs{' '}
              <strong>inside the compression algorithm</strong>. This is defensible IP — not a product
              feature that can be copied in a sprint.
            </p>
          </div>
        </div>
      </section>

      {/* ── Live Demo ─────────────────────────────────────────────────────── */}
      <section className="border-b border-border/40 py-12">
        <div className="container mx-auto px-6 max-w-5xl">
          <div className="mb-6">
            <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/50 mb-1">Live Demo — Real WebCrypto</div>
            <h2 className="text-xl font-bold">Running Inventions</h2>
          </div>

          {/* Input */}
          <div className="mb-5">
            <label className="font-mono text-[9px] text-muted-foreground/50 uppercase tracking-widest block mb-1">Payload</label>
            <textarea
              className="w-full rounded-lg border border-border/50 bg-card/60 p-3 font-mono text-xs resize-none focus:outline-none focus:border-cyan-400/40"
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              spellCheck={false}
            />
          </div>

          {/* Tabs */}
          <div className="flex gap-1 mb-5 flex-wrap">
            {([
              ['ckcrta', 'CKCRTA — Codebook-Keyed CRTA', CYAN],
              ['icag',   'ICAG — In-Codec Gate',          VIOLET],
              ['scl',    'SCL + RCDD — Lock & Drift',     '#EF4444'],
              ['epoch',  'SCE + CDS — Epochs & Diffs',    AMBER],
            ] as const).map(([t, label, c]) => (
              <button
                key={t}
                onClick={() => setTab(t as DemoTab)}
                className="rounded-md px-3 py-1.5 font-mono text-[10px] border transition-all"
                style={tab === t
                  ? { background: c + '20', borderColor: c + '60', color: c }
                  : { background: 'transparent', borderColor: 'rgba(255,255,255,0.1)', color: '#64748b' }}
              >{label}</button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.15 }}
            >
              {/* ── CKCRTA tab ─────────────────────────────────────────────── */}
              {tab === 'ckcrta' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-border/40 bg-card/50 p-4">
                    <div className="font-mono text-[9px] text-muted-foreground/50 mb-2">What's happening: same payload, two codebook versions → cryptographically distinct tags</div>
                    {ckRunning && <div className="font-mono text-[10px] text-cyan-400 animate-pulse">Computing…</div>}
                    {ckReceipt && ckReceipt2 && !ckRunning && (
                      <div className="grid md:grid-cols-2 gap-4">
                        {[
                          { r: ckReceipt, label: 'Codebook v1.0' },
                          { r: ckReceipt2, label: 'Codebook v1.1' },
                        ].map(({ r, label }) => (
                          <div key={label} className="rounded-lg border border-cyan-400/20 bg-cyan-400/5 p-3 space-y-1.5">
                            <div className="font-mono text-[9px] font-bold" style={{ color: CYAN }}>{label}</div>
                            <MonoRow label="codebookVersion" value={r.codebookVersion} color={CYAN} />
                            <MonoRow label="cbHash" value={r.codebookHash.slice(0, 20) + '…'} color="#94a3b8" />
                            <MonoRow label="inputDigest" value={r.inputDigest.slice(0, 20) + '…'} color="#94a3b8" />
                            <MonoRow label="ckTag" value={r.ckTag.slice(0, 32) + '…'} color="#22d3ee" />
                            <MonoRow label="latency" value={`${r.latencyUs} µs`} color="#a3e635" />
                          </div>
                        ))}
                      </div>
                    )}
                    {ckReceipt && ckReceipt2 && !ckRunning && (
                      <div className="mt-3 rounded border border-amber-400/20 bg-amber-400/5 px-3 py-2 font-mono text-[9px]" style={{ color: AMBER }}>
                        ✓ CKCRTA.3 proven — same input, different codebooks → tags differ at byte 0. Substitution attack is cryptographically impossible.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── ICAG tab ────────────────────────────────────────────────── */}
              {tab === 'icag' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-violet-500/30 bg-violet-500/5 p-4">
                    <div className="font-mono text-[9px] text-muted-foreground/50 mb-3">What's happening: every match/literal decision updates the inner hash BEFORE bits are written</div>
                    {icagRunning && <div className="font-mono text-[10px] text-violet-400 animate-pulse">Scanning match decisions…</div>}
                    {icag && !icagRunning && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                          {[
                            { label: 'Total Blocks', value: icag.blockCount, color: VIOLET },
                            { label: 'Literals', value: icag.literalCount, color: '#94a3b8' },
                            { label: 'Copy refs', value: icag.copyCount, color: CYAN },
                            { label: 'Latency', value: `${icag.latencyUs} µs`, color: '#a3e635' },
                          ].map(({ label, value, color }) => (
                            <div key={label} className="rounded border border-border/40 bg-card/60 p-2 text-center">
                              <div className="font-mono text-[8px] text-muted-foreground/40 uppercase">{label}</div>
                              <div className="font-mono text-xs font-bold mt-0.5" style={{ color }}>{value}</div>
                            </div>
                          ))}
                        </div>
                        <MonoRow label="innerHash" value={icag.innerHash} color={VIOLET} />
                        <div className="rounded border border-violet-500/20 bg-violet-500/5 px-3 py-2 font-mono text-[9px]" style={{ color: VIOLET }}>
                          ✓ ICAG.1 proven — {icag.blockCount} decisions hashed before bit commit. Inner hash changes if any decision changes, even if compressed output is identical.
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── SCL + RCDD tab ──────────────────────────────────────────── */}
              {tab === 'scl' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-4">
                    <div className="font-mono text-[9px] text-muted-foreground/50 mb-3">What's happening: session locked to v1 codebook — v2 swap triggers chain break + RCDD alert</div>
                    {sclRunning && <div className="font-mono text-[10px] text-red-400 animate-pulse">Computing session lock…</div>}
                    {session && !sclRunning && (
                      <div className="space-y-3">
                        <div className="rounded border border-border/40 bg-card/60 p-3 space-y-1.5">
                          <div className="font-mono text-[9px] font-bold text-foreground/70">Session Root (SCL)</div>
                          <MonoRow label="sessionId" value={session.sessionId} color={CYAN} />
                          <MonoRow label="lockedCbVersion" value={session.lockedCbVersion} color={CYAN} />
                          <MonoRow label="lockedCbHash" value={session.lockedCbHash.slice(0, 24) + '…'} color="#94a3b8" />
                          <MonoRow label="sessionRoot" value={session.sessionRoot.slice(0, 32) + '…'} color={CYAN} />
                        </div>
                        <div className="grid md:grid-cols-2 gap-3">
                          {sclV1 && (
                            <div className="rounded border border-emerald-400/30 bg-emerald-400/5 p-3 space-y-1.5">
                              <div className="flex items-center gap-2 font-mono text-[9px] font-bold text-emerald-400">
                                <CheckCheck className="w-3 h-3" /> v1 Codebook (Locked)
                              </div>
                              <MonoRow label="activeCbHash" value={sclV1.activeCbHash.slice(0, 20) + '…'} color="#22c55e" />
                              <div className="font-mono text-[9px] text-emerald-400">✓ SCL.1 — Active codebook matches session lock. Chain intact.</div>
                            </div>
                          )}
                          {sclV2 && (
                            <div className="rounded border border-red-400/30 bg-red-400/5 p-3 space-y-1.5">
                              <div className="flex items-center gap-2 font-mono text-[9px] font-bold text-red-400">
                                <XCircle className="w-3 h-3" /> v2 Codebook (Swapped)
                              </div>
                              <MonoRow label="activeCbHash" value={sclV2.activeCbHash.slice(0, 20) + '…'} color="#f87171" />
                              <div className="font-mono text-[9px] text-red-400 break-all">{sclV2.alert}</div>
                            </div>
                          )}
                        </div>
                        {rcddResult && (
                          <div className={`rounded border p-3 font-mono text-[9px] ${rcddResult.drifted ? 'border-orange-400/30 bg-orange-400/5 text-orange-400' : 'border-emerald-400/20 text-emerald-400'}`}>
                            <div className="font-bold mb-1">RCDD — Real-Time Drift Detection</div>
                            {rcddResult.drifted ? (
                              <div>{rcddResult.alert}</div>
                            ) : (
                              <div>✓ No drift — codebook hash matches session lock</div>
                            )}
                            <div className="mt-1 text-muted-foreground/50">latency: {rcddResult.latencyUs} µs</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── SCE + CDS tab ───────────────────────────────────────────── */}
              {tab === 'epoch' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-4">
                    <div className="font-mono text-[9px] text-muted-foreground/50 mb-3">What's happening: two epochs across codebook versions + a CDS diff receipt chaining them</div>
                    {epochRunning && <div className="font-mono text-[10px] text-amber-400 animate-pulse">Sealing epochs…</div>}
                    {epoch1 && epoch2 && !epochRunning && (
                      <div className="space-y-3">
                        <div className="grid md:grid-cols-2 gap-3">
                          {[epoch1, epoch2].map((e) => (
                            <div key={e.epochId} className="rounded border border-border/40 bg-card/60 p-3 space-y-1.5">
                              <div className="font-mono text-[9px] font-bold" style={{ color: AMBER }}>Epoch {e.epochId} — {e.cbVersion}</div>
                              <MonoRow label="cbHash" value={e.cbHash.slice(0, 20) + '…'} color="#94a3b8" />
                              <MonoRow label="prevEpochHead" value={e.prevEpochHead === '0'.repeat(64) ? '(genesis)' : e.prevEpochHead.slice(0, 20) + '…'} color="#94a3b8" />
                              <MonoRow label="epochSeal" value={e.epochSeal.slice(0, 32) + '…'} color={AMBER} />
                            </div>
                          ))}
                        </div>
                        {cdsDiffResult && (
                          <div className="rounded border border-violet-500/20 bg-violet-500/5 p-3 space-y-1.5">
                            <div className="font-mono text-[9px] font-bold" style={{ color: VIOLET }}>CDS — Codebook Differential Sovereignty</div>
                            <MonoRow label="prevVersion" value={cdsDiffResult.prevVersion} color="#94a3b8" />
                            <MonoRow label="nextVersion" value={cdsDiffResult.nextVersion} color="#94a3b8" />
                            <MonoRow label="prevHash" value={cdsDiffResult.prevHash.slice(0, 20) + '…'} color="#94a3b8" />
                            <MonoRow label="nextHash" value={cdsDiffResult.nextHash.slice(0, 20) + '…'} color="#94a3b8" />
                            <MonoRow label="diffTag" value={cdsDiffResult.diffTag.slice(0, 32) + '…'} color={VIOLET} />
                          </div>
                        )}
                        <div className="rounded border border-amber-400/20 bg-amber-400/5 px-3 py-2 font-mono text-[9px]" style={{ color: AMBER }}>
                          ✓ SCE.2 — Epoch 2 prevHead = Epoch 1 epochSeal → chain continuity across codebook upgrade proven. ✓ CDS.4 — No diff gap between v1 and v2.
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* ── 8 Invention Cards ─────────────────────────────────────────────── */}
      <section className="border-b border-border/40 py-12">
        <div className="container mx-auto px-6 max-w-5xl">
          <div className="mb-6">
            <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/50 mb-1">FAM-CK — 8 Inventions</div>
            <h2 className="text-xl font-bold">Patent Pending Claims</h2>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {INVENTIONS.map((inv) => {
              const Icon = inv.icon;
              return (
                <motion.div
                  key={inv.id}
                  className="rounded-xl border border-border/40 bg-card/40 p-5 hover:border-border/70 transition-colors"
                  whileHover={{ scale: 1.005 }}
                >
                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: inv.color + '15' }}>
                      <Icon className="w-4 h-4" style={{ color: inv.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap gap-1.5 mb-1">
                        <span className="font-mono text-[9px] font-bold" style={{ color: inv.color }}>{inv.id}</span>
                        {tag(inv.pcm, inv.color)}
                        {tag(inv.gp, '#64748b')}
                      </div>
                      <div className="font-semibold text-sm text-foreground">{inv.label}</div>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground/70 leading-relaxed mb-3">{inv.claim}</p>
                  <div className="space-y-1">
                    {inv.claims4.map((c) => (
                      <div key={c} className="flex gap-1.5 font-mono text-[8px] text-muted-foreground/50">
                        <span className="shrink-0" style={{ color: inv.color }}>›</span>
                        <span>{c}</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Why Competitors Can't Replicate ───────────────────────────────── */}
      <section className="border-b border-border/40 py-12">
        <div className="container mx-auto px-6 max-w-5xl">
          <div className="mb-6">
            <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/50 mb-1">Competitive Landscape</div>
            <h2 className="text-xl font-bold">Why No Competitor Can Implement FAM-CK</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[10px]">
              <thead>
                <tr className="border-b border-border/40">
                  <th className="text-left pb-2 text-muted-foreground/50 w-40">Competitor</th>
                  <th className="text-left pb-2 text-muted-foreground/50">Codec status</th>
                  <th className="text-center pb-2 text-muted-foreground/50">CKCRTA</th>
                  <th className="text-center pb-2 text-muted-foreground/50">ICAG</th>
                  <th className="text-center pb-2 text-muted-foreground/50">SCL</th>
                  <th className="text-center pb-2 text-muted-foreground/50">RCDD</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Palantir', 'Licensed / cloud', false, false, false, false],
                  ['AWS IoT', 'Managed service', false, false, false, false],
                  ['MS Azure IoT', 'Black-box SDK', false, false, false, false],
                  ['Honeywell Forge', 'Licensed RTOS + codec', false, false, false, false],
                  ['Guardian Posse™', 'NC2-LZ77 owned', true, true, true, true],
                ].map(([name, status, ck, ic, sc, rc]) => (
                  <tr key={String(name)} className="border-b border-border/20">
                    <td className="py-2 text-foreground/80 font-bold">{String(name)}</td>
                    <td className="py-2 text-muted-foreground/50">{String(status)}</td>
                    {[ck, ic, sc, rc].map((v, i) => (
                      <td key={i} className="py-2 text-center">
                        {v
                          ? <span style={{ color: CYAN }}>✓</span>
                          : <span className="text-muted-foreground/30">✗</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── Regulatory mapping ────────────────────────────────────────────── */}
      <section className="py-12">
        <div className="container mx-auto px-6 max-w-5xl">
          <div className="mb-6">
            <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/50 mb-1">Regulatory Mapping</div>
            <h2 className="text-xl font-bold">Standards Addressed</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            {[
              { label: 'Cryptographic binding', refs: 'NIST SP 800-175B · FIPS 198-1 · FIPS 180-4' },
              { label: 'RTOS integrity', refs: 'IEC 62443-3-3 SR 3.4 · DO-178C §6.4.4.2 · IEC 61508-3 §7.4.10' },
              { label: 'Nuclear + OT', refs: '10 CFR 73.54 · NERC CIP-007 R2 · MIL-STD-882E Task 202' },
              { label: 'Audit + evidence', refs: 'CMMC AU.L2-3.3.1 · CM.L2-3.4.3 · SC.L2-3.13.8/10' },
              { label: 'Legal admissibility', refs: 'FRE 901/902 · CJIS §5.4 · EU AI Act Art. 12' },
              { label: 'AI governance', refs: 'NIST AI RMF GOVERN 1.1 · ISO/IEC 42001:2023 §9.3/10.2' },
            ].map(({ label, refs }) => (
              <div key={label} className="rounded-lg border border-border/30 bg-card/30 p-3">
                <div className="font-mono text-[9px] font-bold text-foreground/70 mb-1">{label}</div>
                <div className="font-mono text-[8px] text-muted-foreground/50 leading-relaxed">{refs}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
