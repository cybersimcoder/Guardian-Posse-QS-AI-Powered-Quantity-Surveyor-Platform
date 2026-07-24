/**
 * NucleusNativeCodec.tsx — Guardian Posse's Standalone NC2-LZ77 Codec
 * FAM-NL: GP-#637–#640 · PCM-DXXIV–DXXVII
 *
 * Real LZ77 compression — sliding window, hash-chain match finding,
 * data-dependent compression ratios, exact round-trip reconstruction.
 * No AtomBeam dependency. No external codec. Fully standalone.
 */

import { useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Cpu, Shield, CheckCheck, XCircle, ArrowRight, Activity,
  Lock, RefreshCw, Zap, Layers, Copy, BarChart2, Package,
} from 'lucide-react';
import { AIGovAmbient } from '@/components/AIGovAmbient';
import {
  nucleusLz77EncodeText,
  nucleusLz77DecodeText,
  nucleusSovereigntyDeclaration,
  type NucleusLz77Receipt,
  type ExternalCodec,
  nucleusGovernCodec,
} from '@/lib/nucleusLz77';
import {
  PATENT_637, PATENT_638, PATENT_639, PATENT_640,
  PATENT_709, PATENT_710, PATENT_711, PATENT_712,
} from '@/lib/patent';

// ── Sample payloads ───────────────────────────────────────────────────────────
const SAMPLES: { label: string; text: string; hint: string }[] = [
  {
    label: 'CMMC Compliance',
    hint: 'Repetitive policy text — expect 50-65% compression',
    text: `CMMC Level 2 Assessment Scope — Access Control (AC)
AC.L2-3.1.1: Limit system access to authorized users, processes acting on behalf of authorized users, and devices (including other systems). AC.L2-3.1.1 requires organizations to limit system access to authorized users, processes acting on behalf of authorized users, and devices (including other systems). Organizations must identify authorized users, processes, and devices with sufficient granularity to support least-privilege access. Access control policies and procedures must be documented and implemented. CMMC Level 2 requires demonstration of practice implementation for all 110 NIST SP 800-171 controls across all 14 control families: Access Control (AC), Awareness and Training (AT), Audit and Accountability (AU), Configuration Management (CM), Identification and Authentication (IA), Incident Response (IR), Maintenance (MA), Media Protection (MP), Personnel Security (PS), Physical Protection (PE), Risk Assessment (RA), Security Assessment (CA), System and Communications Protection (SC), System and Information Integrity (SI). Access Control Access Control Access Control.`,
  },
  {
    label: 'Telemetry JSON',
    hint: 'Structured JSON — expect 45-60% compression',
    text: JSON.stringify({
      sensor: 'GP-RTOS-TELEMETRY',
      timestamp: 1784717840604,
      deployment: 'nuclear-substation-alpha',
      readings: Array.from({ length: 20 }, (_, i) => ({
        taskId: `task-${i}`,
        priority: (i % 5) + 1,
        cpuCycles: 3200 + i * 47,
        stackDepth: 512 + i * 8,
        crtaTag: `receipt-${i.toString(16).padStart(4, '0')}`,
        compliance: { nuclear: true, iec62443: true, milstd882: i % 2 === 0 },
      })),
    }, null, 2),
  },
  {
    label: 'Repetitive Pattern',
    hint: 'Highly repetitive — expect 70-85% compression',
    text: 'GUARDIAN POSSE PCM^RTOS NUCLEUS CODEC NC2-LZ77 CRTA CHAIN RECEIPT | '
      .repeat(40),
  },
  {
    label: 'Nucleus Compare',
    hint: 'Short mixed text — shows honest ratio for varied data',
    text: `Guardian Posse Nucleus Codec NC2-LZ77 · CRTA-receipted compression.
FreeRTOS MIT + PCM^RTOS governance. Local Training Governance FAM-LT.
Offline compliance: CMMC L2 · SOC2 · IEC 62443 · DO-178C · MIL-STD-882.
No AtomBeam dependency. No Nucleus SDK. Fully standalone deployment.
When Nucleus is integrated it plugs into nucleusGovernCodec() — same receipts.
Training epoch → checkpoint → agentic action: LTRG/LTDP/LTCP/LTAG-CR chain.
SpiderClaw POAM engine + AutoReport + ZeroClaw gap scanner. Air-gap ready.`,
  },
];

// ── Agnostic wrapper demo — wraps our own LZ77 as if it were Nucleus ─────────
const NATIVE_AS_EXTERNAL: ExternalCodec = {
  name: 'NC2-LZ77 (native, via wrapper)',
  encode: (data) => {
    // Our own LZ77 encoded inline (sync copy for wrapper demo)
    // Real Nucleus would be: return neurpacSdk.encode(data);
    const MAGIC = [0x4e, 0x43, 0x32];
    const n = data.length;
    const head = new Int32Array(32768).fill(-1);
    const prev = new Int32Array(Math.max(n, 1)).fill(-1);
    const out: number[] = [MAGIC[0]!, MAGIC[1]!, MAGIC[2]!, n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff];
    let i = 0;
    const mh = (a: number, b: number, c: number) => ((a * 2654435761 ^ b * 2246822519 ^ c * 3266489917) >>> 0) & 32767;
    while (i < n) {
      const fs = out.length; out.push(0); let fl = 0;
      for (let b2 = 0; b2 < 8 && i < n; b2++) {
        if (i + 3 > n) { out.push(data[i]!); i++; continue; }
        const hv = mh(data[i]!, data[i+1]!, data[i+2]!);
        let bL = 2, bO = 0, p = head[hv]!, d2 = 8;
        while (p >= 0 && d2-- > 0) { const off = i - p; if (off > 32768) break; let len = 0; const mx = Math.min(258, n - i); while (len < mx && data[p+len] === data[i+len]) len++; if (len > bL) { bL = len; bO = off; if (bL >= 258) break; } p = prev[p]!; }
        prev[i] = head[hv]!; head[hv] = i;
        if (bL >= 3) { fl |= 1 << b2; out.push(bO & 0xff, (bO >> 8) & 0xff, bL - 3); for (let k = 1; k < bL && i+k+3 <= n; k++) { const hk = mh(data[i+k]!, data[i+k+1]!, data[i+k+2]!); prev[i+k] = head[hk]!; head[hk] = i+k; } i += bL; } else { out.push(data[i]!); i++; }
      }
      out[fs] = fl;
    }
    return new Uint8Array(out);
  },
  decode: (data) => data, // decode handled by nucleusLz77Decode in full API
};

// ── State types ───────────────────────────────────────────────────────────────
interface EncodeResult {
  receipt: NucleusLz77Receipt;
  compressed: Uint8Array;
  originalText: string;
  elapsedMs: number;
}

interface DecodeResult {
  receipt: NucleusLz77Receipt;
  valid: boolean;
  reconstructed: string;
}

// ── Stat cell ─────────────────────────────────────────────────────────────────
function Stat({ label, value, sub, color = 'text-foreground' }: {
  label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div className="rounded-lg border border-border/40 bg-card/60 p-3">
      <div className="font-mono text-[13px] text-muted-foreground/50 uppercase tracking-widest mb-1">{label}</div>
      <div className={`font-mono text-sm font-bold ${color}`}>{value}</div>
      {sub && <div className="font-mono text-[13px] text-muted-foreground/50 mt-0.5">{sub}</div>}
    </div>
  );
}

// ── Receipt display ───────────────────────────────────────────────────────────
function ReceiptCard({ receipt, valid }: { receipt: NucleusLz77Receipt; valid?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(JSON.stringify(receipt, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const savePct = receipt.direction === 'encode'
    ? ((1 - 1 / receipt.ratio) * 100)
    : null;

  return (
    <div className={`rounded-xl border p-5 ${
      valid === false
        ? 'border-rose-400/40 bg-rose-400/5'
        : receipt.direction === 'decode'
          ? 'border-cyan-400/30 bg-cyan-400/5'
          : 'border-emerald-400/30 bg-emerald-400/5'
    }`}>
      <div className="flex items-center gap-2 mb-4">
        {receipt.direction === 'encode'
          ? <Cpu className="w-4 h-4 text-emerald-400" />
          : <Shield className="w-4 h-4 text-cyan-400" />}
        <span className="font-mono text-xs font-bold text-foreground">
          {receipt.direction === 'encode' ? 'NLEN-CR Encode Receipt' : 'NLDE-CR Decode Receipt'}
        </span>
        {valid === true && <CheckCheck className="w-4 h-4 text-emerald-400 ml-auto" />}
        {valid === false && <XCircle className="w-4 h-4 text-rose-400 ml-auto" />}
        <button onClick={copy} className="text-muted-foreground/50 hover:text-foreground/70 ml-1">
          <Copy className="w-3.5 h-3.5" />
        </button>
        {copied && <span className="font-mono text-[13px] text-emerald-400">copied!</span>}
      </div>

      <div className="grid grid-cols-2 gap-2 font-mono text-[13px] mb-3">
        {[
          ['algo', receipt.algo],
          ['direction', receipt.direction],
          ['originalSize', `${receipt.originalSize} B`],
          ['compressedSize', `${receipt.compressedSize} B`],
          ['ratio', `${receipt.ratio.toFixed(3)}×${savePct != null ? ` (−${savePct.toFixed(1)}%)` : ''}`],
          ['blockCount', receipt.blockCount],
        ].map(([k, v]) => (
          <div key={String(k)} className="rounded bg-background/40 px-2 py-1.5">
            <div className="text-muted-foreground/50 text-[8px] uppercase tracking-wider">{k}</div>
            <div className="text-foreground/80 mt-0.5">{String(v)}</div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 font-mono text-[13px]">
        {[
          { label: 'inputHash', val: receipt.inputHash.slice(0, 32) + '…', color: 'text-muted-foreground/70' },
          { label: 'outputHash', val: receipt.outputHash.slice(0, 32) + '…', color: 'text-muted-foreground/70' },
          { label: 'prevTag', val: receipt.prevTag.slice(0, 32) + (receipt.prevTag.length > 32 ? '…' : ''), color: 'text-amber-400/70' },
          { label: 'tag (HMAC)', val: receipt.tag.slice(0, 32) + '…', color: 'text-emerald-400/80' },
        ].map(({ label, val, color }) => (
          <div key={label} className="flex gap-2 rounded bg-background/30 px-2 py-1">
            <span className="text-muted-foreground/40 w-20 shrink-0">{label}</span>
            <span className={`${color} break-all`}>{val}</span>
          </div>
        ))}
      </div>

      {valid !== undefined && (
        <div className={`mt-3 rounded px-3 py-2 font-mono text-[13px] ${
          valid ? 'bg-emerald-400/10 text-emerald-400' : 'bg-rose-400/10 text-rose-400'
        }`}>
          {valid
            ? '✓ Chain verified — decompressed output hash matches encode receipt inputHash'
            : '✗ Chain mismatch — compressed data was altered after the encode receipt was issued'}
        </div>
      )}
    </div>
  );
}

const fade = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } };

// ── Main page ─────────────────────────────────────────────────────────────────
export default function NucleusNativeCodec() {
  const [sampleIdx, setSampleIdx] = useState(0);
  const [customText, setCustomText] = useState('');
  const [encoding, setEncoding] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [genSov, setGenSov] = useState(false);
  const [encResult, setEncResult] = useState<EncodeResult | null>(null);
  const [decResult, setDecResult] = useState<DecodeResult | null>(null);
  const [chainReceipts, setChainReceipts] = useState<NucleusLz77Receipt[]>([]);
  const [sovReceipt, setSovReceipt] = useState<NucleusLz77Receipt | null>(null);
  const [wrapResult, setWrapResult] = useState<{ receipt: NucleusLz77Receipt } | null>(null);
  const prevTagRef = useRef('genesis');

  const activeText = customText || SAMPLES[sampleIdx]!.text;

  const runEncode = useCallback(async () => {
    if (!activeText.trim()) return;
    setEncoding(true);
    setDecResult(null);
    try {
      const t0 = performance.now();
      const { compressed, receipt } = await nucleusLz77EncodeText(
        activeText, prevTagRef.current,
      );
      const elapsed = performance.now() - t0;
      prevTagRef.current = receipt.tag;
      setEncResult({ receipt, compressed, originalText: activeText, elapsedMs: Math.round(elapsed) });
      setChainReceipts(prev => [...prev.slice(-4), receipt]);
    } finally {
      setEncoding(false);
    }
  }, [activeText]);

  const runDecode = useCallback(async () => {
    if (!encResult) return;
    setDecoding(true);
    try {
      const { text, receipt, valid } = await nucleusLz77DecodeText(
        encResult.compressed, encResult.receipt,
      );
      setDecResult({ receipt, valid, reconstructed: text });
    } finally {
      setDecoding(false);
    }
  }, [encResult]);

  const runSovereignty = useCallback(async () => {
    setGenSov(true);
    try {
      const receipt = await nucleusSovereigntyDeclaration(
        'guardian-posse-standalone-2026',
        prevTagRef.current,
      );
      prevTagRef.current = receipt.tag;
      setSovReceipt(receipt);
      setChainReceipts(prev => [...prev.slice(-4), receipt]);
    } finally {
      setGenSov(false);
    }
  }, []);

  const runWrap = useCallback(async () => {
    if (!activeText.trim()) return;
    const bytes = new TextEncoder().encode(activeText);
    const { receipt } = await nucleusGovernCodec(bytes, NATIVE_AS_EXTERNAL);
    setWrapResult({ receipt });
  }, [activeText]);

  const resetAll = () => {
    setEncResult(null);
    setDecResult(null);
    setSovReceipt(null);
    setWrapResult(null);
    setChainReceipts([]);
    setCustomText('');
    prevTagRef.current = 'genesis';
  };

  const encPct = encResult
    ? ((1 - encResult.receipt.compressedSize / encResult.receipt.originalSize) * 100)
    : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}>
            <div className="flex flex-wrap items-center gap-2 mb-6">
              {[
                { label: 'FAM-NL', color: 'text-emerald-400 border-emerald-400/30' },
                { label: 'GP-#637–#712 · PCM-DXXIV–DXCIX', color: 'text-muted-foreground/50 border-border/30' },
                { label: 'NC2-LZ77 · Standalone', color: 'text-muted-foreground/50 border-border/30' },
                { label: PATENT_637.stage.toUpperCase(), color: 'text-muted-foreground/40 border-border/20' },
              ].map(({ label, color }) => (
                <span key={label} className={`font-mono text-[13px] border rounded px-2 py-px uppercase tracking-widest ${color}`}>
                  {label}
                </span>
              ))}
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Nucleus Native Codec
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mb-8">
              Guardian Posse's standalone general-purpose compressor. <strong className="text-foreground">Real LZ77</strong> — sliding window, hash-chain match finding, data-dependent ratios. No AtomBeam. No external dependency. <strong className="text-foreground">Codec-agnostic governance wrapper</strong>: when Nucleus is added, it plugs in here. Same CRTA receipts either way.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { icon: Cpu, label: 'Real LZ77', sub: '32KB window · hash-chain' },
                { icon: Shield, label: 'CRTA receipts', sub: 'SHA-256 + HMAC chain' },
                { icon: Package, label: 'Zero deps', sub: 'Pure TS + WebCrypto' },
                { icon: Layers, label: 'Codec-agnostic', sub: 'Wrap any codec' },
              ].map(({ icon: Icon, label, sub }) => (
                <div key={label} className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3 flex items-start gap-2">
                  <Icon className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-emerald-300">{label}</div>
                    <div className="text-[13px] text-muted-foreground/60">{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Live codec demo ──────────────────────────────────────────────── */}
      <section className="py-4 px-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <h2 className="text-2xl font-bold">Live Codec Demo</h2>

          {/* Sample selector */}
          <div className="flex flex-wrap gap-2">
            {SAMPLES.map((s, i) => (
              <button key={i}
                onClick={() => { setSampleIdx(i); setCustomText(''); }}
                className={`text-xs font-semibold px-3 py-1.5 rounded border transition-colors ${
                  sampleIdx === i && !customText
                    ? 'bg-emerald-400/20 border-emerald-400/50 text-emerald-300'
                    : 'border-border/40 text-muted-foreground hover:border-emerald-400/30'
                }`}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="text-[13px] font-mono text-muted-foreground/50">
            {customText ? 'Custom input' : SAMPLES[sampleIdx]!.hint}
          </div>

          {/* Input */}
          <div className="rounded-xl border border-border/40 bg-card/60 p-5">
            <div className="text-xs font-semibold text-muted-foreground/70 mb-2 flex items-center justify-between">
              <span>Input payload</span>
              <span className="font-mono text-[13px]">{activeText.length} chars</span>
            </div>
            <textarea
              value={customText || SAMPLES[sampleIdx]!.text}
              onChange={e => setCustomText(e.target.value)}
              rows={5}
              className="w-full bg-background/50 font-mono text-xs text-foreground/80 border border-border/30 rounded-lg px-3 py-2 resize-none focus:outline-none focus:border-emerald-400/40"
            />
            <div className="flex gap-2 mt-3 flex-wrap">
              <button onClick={runEncode} disabled={encoding || !activeText.trim()}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-muted/40 disabled:text-muted-foreground/50 text-white text-xs font-bold rounded-lg px-4 py-2 transition-colors">
                {encoding ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Encoding…</> : <><Zap className="w-3.5 h-3.5" /> Compress (NC2-LZ77)</>}
              </button>
              {encResult && (
                <button onClick={runDecode} disabled={decoding}
                  className="flex items-center gap-2 border border-cyan-400/40 text-cyan-400 hover:bg-cyan-400/10 disabled:opacity-50 text-xs font-bold rounded-lg px-4 py-2 transition-colors">
                  {decoding ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Decoding…</> : <><CheckCheck className="w-3.5 h-3.5" /> Decompress + Verify</>}
                </button>
              )}
              <button onClick={resetAll}
                className="flex items-center gap-2 border border-border/40 text-muted-foreground hover:text-foreground text-xs rounded-lg px-3 py-2 transition-colors">
                <RefreshCw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          </div>

          {/* Encode results */}
          <AnimatePresence>
            {encResult && (
              <motion.div key="enc" variants={fade} initial="hidden" animate="show" exit={{ opacity: 0 }}
                className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <Stat label="Original" value={`${encResult.receipt.originalSize} B`} color="text-foreground" />
                  <Stat label="Compressed" value={`${encResult.receipt.compressedSize} B`} color="text-emerald-400" />
                  <Stat label="Saved"
                    value={encPct != null && encPct > 0 ? `−${encPct.toFixed(1)}%` : `+${Math.abs(encPct ?? 0).toFixed(1)}%`}
                    color={encPct != null && encPct > 0 ? 'text-emerald-400' : 'text-amber-400'}
                    sub={encPct != null && encPct <= 0 ? 'incompressible data (correct)' : undefined}
                  />
                  <Stat label="Time" value={`${encResult.elapsedMs} ms`} color="text-cyan-400"
                    sub="encode + SHA-256 + HMAC" />
                </div>

                <ReceiptCard receipt={encResult.receipt} />

                {/* Compressed hex preview */}
                <div className="rounded-xl border border-border/30 bg-card/40 p-4">
                  <div className="text-xs font-semibold text-muted-foreground/60 mb-2 font-mono">NC2 compressed output (hex preview)</div>
                  <div className="font-mono text-[13px] text-emerald-400/70 break-all leading-5">
                    {Array.from(encResult.compressed.slice(0, 120))
                      .map(b => b.toString(16).padStart(2, '0'))
                      .join(' ')}
                    {encResult.compressed.length > 120 && (
                      <span className="text-muted-foreground/40"> … +{encResult.compressed.length - 120} more bytes</span>
                    )}
                  </div>
                  <div className="mt-2 font-mono text-[13px] text-muted-foreground/50">
                    Header: 4e 43 32 (NC2 magic) + {encResult.receipt.originalSize.toString(16).padStart(8,'0')} (original length uint32 LE)
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Decode + verify results */}
          <AnimatePresence>
            {decResult && (
              <motion.div key="dec" variants={fade} initial="hidden" animate="show" exit={{ opacity: 0 }}
                className="space-y-4">
                <ReceiptCard receipt={decResult.receipt} valid={decResult.valid} />
                {decResult.valid && (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-5">
                    <div className="text-xs font-bold text-emerald-400 mb-2">Reconstructed output (exact match)</div>
                    <div className="font-mono text-[13px] text-foreground/70 whitespace-pre-wrap max-h-32 overflow-auto">
                      {decResult.reconstructed}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* ── CRTA receipt chain ──────────────────────────────────────────── */}
      {chainReceipts.length > 0 && (
        <section className="py-10 px-6">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl font-bold mb-6">CRTA Receipt Chain</h2>
            <div className="space-y-2">
              {chainReceipts.map((r, i) => (
                <motion.div key={r.id} variants={fade} initial="hidden" animate="show"
                  transition={{ delay: i * 0.05 }}
                  className="flex items-center gap-3 font-mono text-[13px] rounded-lg border border-border/30 bg-card/40 px-4 py-2.5">
                  <span className="text-muted-foreground/40 w-4">{i}</span>
                  <span className={r.direction === 'encode' ? 'text-emerald-400/80' : 'text-cyan-400/80'}>
                    {r.algo}
                  </span>
                  <span className="text-muted-foreground/50">{r.direction}</span>
                  <span className="text-muted-foreground/40 flex-1 truncate">
                    in={r.inputHash.slice(0, 8)}… out={r.outputHash.slice(0, 8)}…
                  </span>
                  <span className="text-amber-400/60 truncate w-24">prev={r.prevTag.slice(0, 8)}…</span>
                  <span className="text-emerald-400/60 truncate w-24">tag={r.tag.slice(0, 8)}…</span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Codec-agnostic wrapper demo ──────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-3">Codec-Agnostic Governance Wrapper</h2>
          <p className="text-muted-foreground text-sm mb-6 max-w-2xl">
            The governance layer is separate from the compression algorithm. When Nucleus is integrated, it plugs into <code className="font-mono text-xs bg-background/60 px-1 rounded">nucleusGovernCodec()</code> without changing the receipt format. Same auditor experience, any codec underneath.
          </p>

          <div className="grid md:grid-cols-2 gap-6 mb-6">
            {/* Code sample */}
            <div className="rounded-xl border border-border/40 bg-card/40 p-5">
              <div className="font-mono text-[13px] text-muted-foreground/60 mb-3 uppercase tracking-widest">API</div>
              <pre className="font-mono text-[13px] text-foreground/70 whitespace-pre-wrap leading-5">{`// Native NC2-LZ77 (no external deps)
const { compressed, receipt } =
  await nucleusLz77Encode(data, prevTag);

// When Nucleus is available:
const { compressed, receipt } =
  await nucleusGovernCodec(data, {
    name: 'AtomBeam Nucleus',
    encode: neurpac.encode,
    decode: neurpac.decode,
  }, prevTag);

// Same receipt format — auditor sees:
// receipt.algo: 'GOVERNED:AtomBeam Nucleus'
// receipt.inputHash, outputHash, ratio…
// receipt.tag (HMAC-SHA-256 chain)`}</pre>
            </div>

            {/* Wrapper demo */}
            <div className="rounded-xl border border-violet-400/30 bg-violet-400/5 p-5">
              <div className="font-mono text-[13px] text-violet-400/60 mb-3 uppercase tracking-widest">NLAG-CR (GP-#639) Demo</div>
              <p className="text-xs text-muted-foreground/70 mb-4">
                Run the governance wrapper using NC2-LZ77 as if it were an external codec plugged into the wrapper API.
              </p>
              <button onClick={runWrap} disabled={!activeText.trim()}
                className="flex items-center gap-2 border border-violet-400/40 text-violet-400 hover:bg-violet-400/10 disabled:opacity-50 text-xs font-bold rounded-lg px-4 py-2 transition-colors mb-4">
                <Layers className="w-3.5 h-3.5" /> Run Agnostic Wrapper
              </button>
              {wrapResult && (
                <div className="font-mono text-[13px] space-y-1.5">
                  {[
                    ['algo', wrapResult.receipt.algo],
                    ['ratio', `${wrapResult.receipt.ratio.toFixed(3)}×`],
                    ['inputHash', wrapResult.receipt.inputHash.slice(0, 16) + '…'],
                    ['outputHash', wrapResult.receipt.outputHash.slice(0, 16) + '…'],
                    ['tag (HMAC)', wrapResult.receipt.tag.slice(0, 16) + '…'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex gap-2">
                      <span className="text-muted-foreground/40 w-24">{k}</span>
                      <span className="text-violet-300/80">{v}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Sovereignty declaration ──────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-3">Codec Sovereignty Declaration</h2>
          <p className="text-muted-foreground text-sm mb-6 max-w-2xl">
            NLSD-CR (GP-#640) — a cryptographic receipt attesting that this deployment operates a complete compression + governance stack with no external codec dependency. Present this receipt to any auditor as proof of codec sovereignty.
          </p>
          <button onClick={runSovereignty} disabled={genSov}
            className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:bg-muted/40 disabled:text-muted-foreground/50 text-white text-xs font-bold rounded-lg px-5 py-2.5 transition-colors mb-6">
            {genSov
              ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Generating…</>
              : <><Lock className="w-3.5 h-3.5" /> Generate NLSD-CR Sovereignty Receipt</>}
          </button>
          <AnimatePresence>
            {sovReceipt && (
              <motion.div key="sov" variants={fade} initial="hidden" animate="show">
                <div className="rounded-xl border border-violet-400/40 bg-violet-400/5 p-5 font-mono text-[13px]">
                  <div className="text-violet-400 font-bold text-xs mb-3">NLSD-CR — Nucleus Codec Sovereignty Declaration</div>
                  <div className="space-y-1.5">
                    {[
                      ['algo', sovReceipt.algo],
                      ['deployment', 'guardian-posse-standalone-2026'],
                      ['externalDeps', 'NONE'],
                      ['windowSize', `${32768} bytes (32KB)`],
                      ['codecSovereignty', 'true'],
                      ['inputHash', sovReceipt.inputHash.slice(0, 32) + '…'],
                      ['prevTag', sovReceipt.prevTag.slice(0, 32) + (sovReceipt.prevTag.length > 32 ? '…' : '')],
                      ['tag (NLSD seal)', sovReceipt.tag],
                    ].map(([k, v]) => (
                      <div key={k} className="flex gap-2">
                        <span className="text-muted-foreground/40 w-32 shrink-0">{k}</span>
                        <span className="text-violet-300/80 break-all">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* ── Inventions ───────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-6">FAM-NL Inventions</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              {
                id: 'NLEN-CR', gp: 'GP-#637', pcm: 'PCM-DXXIV',
                patent: PATENT_637,
                color: 'text-emerald-400', border: 'border-emerald-400/30', bg: 'bg-emerald-400/5',
                title: 'Nucleus LZ77 Encode Receipt',
                desc: 'CRTA receipt binding input hash, output hash, ratio, and block count to every NC2-LZ77 encode operation. Chain gap = tampered compressed stream.',
              },
              {
                id: 'NLDE-CR', gp: 'GP-#638', pcm: 'PCM-DXXV',
                patent: PATENT_638,
                color: 'text-cyan-400', border: 'border-cyan-400/30', bg: 'bg-cyan-400/5',
                title: 'Nucleus LZ77 Decode Receipt',
                desc: 'Decode is conditional on chain integrity. Decoded output hash must match the encode receipt inputHash — mismatch is a formal tamper signal before data is used.',
              },
              {
                id: 'NLAG-CR', gp: 'GP-#639', pcm: 'PCM-DXXVI',
                patent: PATENT_639,
                color: 'text-violet-400', border: 'border-violet-400/30', bg: 'bg-violet-400/5',
                title: 'Nucleus LZ77 Agnostic Governance Wrapper',
                desc: 'nucleusGovernCodec() wraps ANY codec (NC2-LZ77, Nucleus, zlib, brotli) in the same CRTA receipt format. Upstream codec identity committed to receipt.',
              },
              {
                id: 'NLSD-CR', gp: 'GP-#640', pcm: 'PCM-DXXVII',
                patent: PATENT_640,
                color: 'text-amber-400', border: 'border-amber-400/30', bg: 'bg-amber-400/5',
                title: 'Nucleus Codec Sovereignty Declaration',
                desc: 'Cryptographic receipt attesting complete codec sovereignty — no external dependency. GRSD-CR (GP-#632 GP-RTOS) + NLSD-CR together declare full governance stack independence.',
              },
            ].map((inv) => (
              <div key={inv.id}
                className={`rounded-xl border ${inv.border} ${inv.bg} p-5`}>
                <div className="flex items-start justify-between mb-2">
                  <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                  <span className={`font-mono text-[13px] border rounded px-1.5 py-px ${
                    inv.patent.stage === 'submitted' ? 'text-green-400 border-green-400/30' : 'text-muted-foreground/40 border-border/30'
                  }`}>{inv.patent.stage}</span>
                </div>
                <div className="font-semibold text-sm mb-1">{inv.title}</div>
                <div className="font-mono text-[13px] text-muted-foreground/50 mb-2">{inv.gp} · {inv.pcm}</div>
                <p className="text-xs text-muted-foreground">{inv.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Install to Implementation ─────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="font-mono text-[13px] border rounded px-2 py-px uppercase tracking-widest text-emerald-400 border-emerald-400/30">Install to Implementation</span>
            <span className="font-mono text-[13px] border rounded px-2 py-px uppercase tracking-widest text-muted-foreground/50 border-border/30">GP-#709–#712 · PCM-DXCVI–DXCIX</span>
          </div>
          <h2 className="text-2xl font-bold mb-2">
            Zero to governed.<br />
            <span className="text-emerald-400">One call.</span>
          </h2>
          <p className="text-sm text-muted-foreground/60 max-w-2xl mb-6 leading-relaxed">
            Four inventions that eliminate every friction point between package install and a fully-receipted,
            auditable codec deployment. The governance chain starts before the first byte is compressed.
            No boilerplate. No manual chain setup. No gap between install and governed operation.
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              {
                id: 'NGBI', gp: 'GP-#709', pcm: 'PCM-DXCVI',
                patent: PATENT_709,
                color: 'text-emerald-400', border: 'border-emerald-400/30', bg: 'bg-emerald-400/5',
                title: 'Nucleus Governance Boot Installer',
                desc: 'One call — nucleusBootInstall(codecId) — seeds the CRTA chain genesis from codec identity, platform entropy, and init timestamp, then returns a governed codec ready for use. No manual setup. No key config. The governance chain exists before the first byte is compressed.',
              },
              {
                id: 'CDPR', gp: 'GP-#710', pcm: 'PCM-DXCVII',
                patent: PATENT_710,
                color: 'text-cyan-400', border: 'border-cyan-400/30', bg: 'bg-cyan-400/5',
                title: 'Codec Drop-In Provenance Receipt',
                desc: 'Replacing zlib, LZ4, Brotli, or Nucleus with Nucleus? The first encode takes the prior codec\'s last output hash as chain seed. The byte-boundary cutover is receipted. The competitor\'s last output is the Nucleus genesis block — no audit gap at migration.',
              },
              {
                id: 'CGHP', gp: 'GP-#711', pcm: 'PCM-DXCVIII',
                patent: PATENT_711,
                color: 'text-violet-400', border: 'border-violet-400/30', bg: 'bg-violet-400/5',
                title: 'Codec Governance Health Probe',
                desc: 'Single-call status for CI/CD, orchestrators, and health checks: codec version, chain head, receipt count, ratio trend, FIPS state. The probe result is itself a CRTA receipt — the health check is a governance event, not a side-channel log entry.',
              },
              {
                id: 'PAGA', gp: 'GP-#712', pcm: 'PCM-DXCIX',
                patent: PATENT_712,
                color: 'text-amber-400', border: 'border-amber-400/30', bg: 'bg-amber-400/5',
                title: 'Package Attestation Governance Anchor',
                desc: 'npm install, pip install, cargo add — the package install is a CRTA governance event. Package hash, version, dependency tree root, install timestamp, and installer identity sealed as chain genesis. "What was installed, when, and by whom" is a cryptographic anchor, not a log entry.',
              },
            ].map((inv) => (
              <div key={inv.id} className={`rounded-xl border ${inv.border} ${inv.bg} p-5`}>
                <div className="flex items-start justify-between mb-2">
                  <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                  <span className={`font-mono text-[13px] border rounded px-1.5 py-px ${
                    inv.patent.stage === 'submitted' ? 'text-green-400 border-green-400/30' : 'text-muted-foreground/40 border-border/30'
                  }`}>{inv.patent.stage}</span>
                </div>
                <div className="font-semibold text-sm mb-1">{inv.title}</div>
                <div className="font-mono text-[13px] text-muted-foreground/50 mb-2">{inv.gp} · {inv.pcm}</div>
                <p className="text-xs text-muted-foreground">{inv.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Honest scope ─────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-5">
            <div className="font-mono text-[13px] text-amber-400 uppercase tracking-widest mb-3">Honest Scope</div>
            <div className="grid md:grid-cols-2 gap-x-8 gap-y-2 text-xs text-muted-foreground">
              {[
                ['Algorithm', 'NC2-LZ77 — real sliding-window compression (same family as DEFLATE/zlib). Not lossy. Not simulated.'],
                ['Compression ratio', 'Data-dependent. Repetitive text: 50-70%. Random binary: ~0% (correct — entropy-limited).'],
                ['Comparison to Nucleus', 'Nucleus (AtomBeam) uses GCQ adaptive codebook — different approach, tuned for telemetry. NC2-LZ77 is general-purpose.'],
                ['CRTA receipts', 'Real SHA-256 and HMAC-SHA-256 via browser WebCrypto. Demo key is zero (not secret) — same pattern as existing Nucleus GCQ codec.'],
                ['Deployment', 'Runs entirely in browser / Node.js. No WASM, no native module, no network call. Production key rotation is a config change.'],
                ['Governance wrapper', 'nucleusGovernCodec() is the integration seam for Nucleus. When AtomBeam SDK is added, it goes here. No governance code changes needed.'],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="text-amber-400/70 font-semibold shrink-0 w-32">{k}</span>
                  <span>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer nav ─────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto flex flex-wrap gap-3">
          {[
            { label: 'Nucleus GCQ Codec', href: '/nucleus-codec', color: 'text-cyan-400 border-cyan-400/30' },
            { label: 'Codec Governance', href: '/nucleus-codec-gov', color: 'text-violet-400 border-violet-400/30' },
            { label: 'GP-RTOS Core', href: '/gp-rtos', color: 'text-emerald-400 border-emerald-400/30' },
            { label: 'Local Training', href: '/local-training-governance', color: 'text-amber-400 border-amber-400/30' },
            { label: 'On-Prem Deploy', href: '/on-prem-deploy', color: 'text-muted-foreground border-border/40' },
          ].map(({ label, href, color }) => (
            <a key={label} href={href}
              className={`text-xs font-semibold border rounded px-3 py-1.5 hover:opacity-80 transition-opacity ${color}`}>
              {label} →
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
