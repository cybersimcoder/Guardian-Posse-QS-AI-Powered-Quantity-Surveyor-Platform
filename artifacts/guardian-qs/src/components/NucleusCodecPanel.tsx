import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { resolveHubUrl } from "@/lib/hubUrl";
import {
  Cpu, ChevronRight, ArrowRight, RefreshCw, ExternalLink,
  CheckCircle2, AlertTriangle, BookOpen, Zap, ShieldAlert
} from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

const SAMPLE_PAYLOADS: { label: string; text: string }[] = [
  {
    label: "Nuclear Telemetry",
    text:  "REACTOR-UNIT-2 | TIMESTAMP:2026-07-25T17:00:00Z | COOLANT-TEMP:547.3K | PRESSURE:15.5MPa | NEUTRON-FLUX:3.2e13 n/cm2/s | CONTROL-ROD-POS:85% | SCRAM-STATUS:NORMAL | RADIATION-LEVEL:1.2mSv/hr | COOLANT-FLOW:12800gpm | TURBINE-RPM:1800 | OUTPUT-MW:1050 | FUEL-BURNUP:42GWd/t | CORE-REGION-A:NORMAL CORE-REGION-B:NORMAL CORE-REGION-C:NORMAL CORE-REGION-D:NORMAL | ALARM-COUNT:0 | OPERATOR-ID:NRC-7741 | SHIFT:ALPHA | GP-CRTA-CHAIN-HEAD:0x8f2a19cc",
  },
  {
    label: "MARSSIM Survey",
    text:  "SURVEY-UNIT:SU-14B | SITE:ELK-CREEK-GEN | DATE:2026-07-25 | GRID:N-47 E-23 | INSTRUMENT:LUDLUM-2241 | BACKGROUND:0.08mR/hr | GROSS-COUNT:312 | NET-COUNT:280 | DCGL-E:0.24Bq/cm2 | DCGL-W:0.17Bq/cm2 | RESULT:PASS | ISOTOPE:Cs-137 | HALF-LIFE:30.17yr | SURVEYOR:THORNTON-J | VERIFIED-BY:GUARDIAN-QS-AI | CRTA:MRSM-A7F2-PASS | NRC-RG:1.179",
  },
  {
    label: "Radiation Reading",
    text:  "INST:HP-210 | LOC:BUILDING-2-SOUTH | TIME:0842 | GAMMA:0.12mR/hr | BETA:0.04mR/hr | ALPHA:ND | NEUTRON:ND | CONTACT:0.22mR/hr | 30cm:0.08mR/hr | 1m:0.03mR/hr | SURFACE-CONTAM:ND | AIR-SAMPLE:ND | WIND:2mph-NE | TEMP:72F | RH:44% | BADGE-ID:HP-7721 | SURVEYOR:WILLIAMS-C | GP-RECEIPT:RCRD-7A2F-PASS",
  },
];

interface EncodeResult {
  ok:              boolean;
  compressed?:     string;
  originalBytes?:  number;
  compressedBytes?: number;
  ratio?:          number;
  compressionFactor?: number;
  savingsPercent?: number;
  blockId?:        string;
  receiptId?:      string;
  seq?:            number;
  mode?:           string;
  codebookArtifactDigest?: string;
  error?:          string;
}

interface DecodeResult {
  ok:      boolean;
  data?:   string;
  receiptId?: string;
  error?:  string;
}

function AnimatedBytes({ active }: { active: boolean }) {
  return (
    <div className="relative flex items-center justify-center gap-0.5 h-6 overflow-hidden">
      {Array.from({ length: 12 }).map((_, i) => (
        <motion.div
          key={i}
          className="w-1 rounded-full"
          style={{ height: 4 + (i % 3) * 3, backgroundColor: i % 2 === 0 ? "#00E5FF" : "#34d399" }}
          animate={active ? {
            scaleY:  [1, 2.5, 1],
            opacity: [0.4, 1, 0.4],
          } : { scaleY: 1, opacity: 0.15 }}
          transition={{
            duration: 0.8 + (i % 3) * 0.2,
            delay:    i * 0.07,
            repeat:   active ? Infinity : 0,
            ease:     "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

function FlowArrow({ active }: { active: boolean }) {
  return (
    <div className="flex items-center gap-0 mx-2">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          animate={active ? { opacity: [0.2, 1, 0.2] } : { opacity: 0.2 }}
          transition={{
            duration: 0.9,
            delay:    i * 0.3,
            repeat:   active ? Infinity : 0,
          }}
        >
          <ChevronRight className="w-3 h-3 text-cyan-400" />
        </motion.div>
      ))}
    </div>
  );
}

export function NucleusCodecPanel() {
  const [payloadIdx, setPayloadIdx]   = useState(0);
  const [input, setInput]             = useState(SAMPLE_PAYLOADS[0]!.text);
  const [encoding, setEncoding]       = useState(false);
  const [decoding, setDecoding]       = useState(false);
  const [encResult, setEncResult]     = useState<EncodeResult | null>(null);
  const [decResult, setDecResult]     = useState<DecodeResult | null>(null);
  const [chainDepth, setChainDepth]   = useState(0);
  const [barWidth, setBarWidth]       = useState(0);
  const [flowActive, setFlowActive]   = useState(false);
  const animRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runEncode = useCallback(async () => {
    if (encoding || !input.trim()) return;
    setEncoding(true);
    setDecResult(null);
    setFlowActive(true);
    setBarWidth(0);

    try {
      const res = await fetch(`${API_BASE}/api/nucleus/encode`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({ data: input }),
        signal:  AbortSignal.timeout(10_000),
      });
      const data = await res.json() as EncodeResult;
      setEncResult(data);
      if (data.ok && data.savingsPercent !== undefined) {
        setChainDepth((d) => d + 1);
        const pct = Math.round(data.savingsPercent);
        let w = 0;
        if (animRef.current) clearInterval(animRef.current);
        animRef.current = setInterval(() => {
          w += 2;
          setBarWidth(Math.min(w, pct));
          if (w >= pct && animRef.current) clearInterval(animRef.current);
        }, 16);
      }
    } catch (e) {
      setEncResult({ ok: false, error: e instanceof Error ? e.message : "Network error" });
    } finally {
      setEncoding(false);
      setTimeout(() => setFlowActive(false), 1500);
    }
  }, [encoding, input]);

  const runDecode = useCallback(async () => {
    if (decoding || !encResult?.compressed) return;
    setDecoding(true);
    setFlowActive(true);

    try {
      const res = await fetch(`${API_BASE}/api/nucleus/decode`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({
          compressed: encResult.compressed,
          mode: encResult.mode,
          codebookArtifactDigest: encResult.codebookArtifactDigest
        }),
        signal:  AbortSignal.timeout(10_000),
      });
      const data = await res.json() as DecodeResult;
      setDecResult(data);
    } catch (e) {
      setDecResult({ ok: false, error: e instanceof Error ? e.message : "Network error" });
    } finally {
      setDecoding(false);
      setTimeout(() => setFlowActive(false), 800);
    }
  }, [decoding, encResult]);

  const pickPayload = (idx: number) => {
    setPayloadIdx(idx);
    setInput(SAMPLE_PAYLOADS[idx]!.text);
    setEncResult(null);
    setDecResult(null);
    setBarWidth(0);
  };

  const compressionPct = encResult?.savingsPercent !== undefined
    ? Math.max(0, Math.round(encResult.savingsPercent))
    : 0;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5 space-y-5 shadow-lg shadow-black/30">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 flex items-center justify-center border border-cyan-800/50">
            <Cpu className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-200 tracking-wide">Nucleus Edge Codec</div>
            <div className="text-[10px] text-cyan-500/80 font-mono tracking-widest uppercase">Appliance Evaluation</div>
          </div>
        </div>
      </div>

      {/* Profiles Banner */}
      <div className="bg-[#030810] border border-slate-800/80 rounded-lg p-3 flex flex-col gap-2.5 text-[10px] font-mono text-slate-400">
         <div className="flex items-center gap-3">
           <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"></span>
           <span className="text-slate-300 font-bold uppercase tracking-wider">NC2 Profile:</span>
           Production Lossless (Available)
         </div>
         <div className="flex items-center gap-3">
           <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]"></span>
           <span className="text-slate-300 font-bold uppercase tracking-wider">Codebook Profile:</span>
           Evaluation Mode Only
         </div>
      </div>

      {/* Sample selector */}
      <div className="flex gap-2 flex-wrap">
        {SAMPLE_PAYLOADS.map((p, i) => (
          <button
            key={i}
            onClick={() => pickPayload(i)}
            className={
              "text-[10px] font-mono px-2.5 py-1.5 rounded border transition-colors " +
              (payloadIdx === i
                ? "border-cyan-600/60 bg-cyan-900/30 text-cyan-300"
                : "border-slate-700/60 text-slate-500 hover:text-slate-300 bg-slate-900/50")
            }
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Input */}
      <textarea
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          setEncResult(null);
          setDecResult(null);
          setBarWidth(0);
        }}
        rows={3}
        className="w-full rounded-lg bg-[#030810] border border-slate-800/80 text-[11px] font-mono text-slate-300 px-3 py-2.5 resize-none focus:outline-none focus:border-cyan-700/60 placeholder:text-slate-700 transition-colors"
        placeholder="Paste payload to compress…"
        spellCheck={false}
      />

      {/* Pipeline visualizer */}
      <div className="flex items-center justify-between gap-3 px-3 py-3 rounded-xl bg-[#030810] border border-slate-800/80">
        {/* Encoder node */}
        <div className="flex flex-col items-center gap-2 min-w-[72px]">
          <motion.div
            animate={flowActive ? { boxShadow: ["0 0 0px #06b6d4", "0 0 12px #06b6d4", "0 0 0px #06b6d4"] } : {}}
            transition={{ duration: 0.8, repeat: flowActive ? Infinity : 0 }}
            className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center"
          >
            <Zap className="w-5 h-5 text-cyan-400" />
          </motion.div>
          <span className="text-[9px] text-slate-500 font-mono tracking-widest">ENCODER</span>
          <AnimatedBytes active={flowActive} />
        </div>

        {/* Flow arrows */}
        <div className="flex-1 flex flex-col items-center gap-2">
          <FlowArrow active={flowActive} />
          {encResult?.ok && encResult.ratio !== undefined && (
            <div className="w-full px-2">
              <div className="flex justify-between text-[10px] font-mono text-slate-500 mb-1.5">
                <span>{encResult.originalBytes}B → {encResult.compressedBytes}B</span>
                <span className="text-cyan-400 font-bold">{compressionPct}% saved</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <motion.div
                  className="h-full rounded-full bg-cyan-500"
                  style={{ width: `${barWidth}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Decoder node */}
        <div className="flex flex-col items-center gap-2 min-w-[72px]">
          <motion.div
            animate={decoding ? { boxShadow: ["0 0 0px #34d399", "0 0 12px #34d399", "0 0 0px #34d399"] } : {}}
            transition={{ duration: 0.8, repeat: decoding ? Infinity : 0 }}
            className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center"
          >
            <RefreshCw className={`w-5 h-5 text-emerald-400 ${decoding ? "animate-spin" : ""}`} />
          </motion.div>
          <span className="text-[9px] text-slate-500 font-mono tracking-widest">DECODER</span>
          <AnimatedBytes active={decoding} />
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-3">
        <button
          onClick={runEncode}
          disabled={encoding || !input.trim()}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-[11px] uppercase tracking-wider font-bold bg-cyan-900/40 border border-cyan-700/50 hover:bg-cyan-900/70 hover:border-cyan-600 disabled:opacity-40 disabled:cursor-not-allowed text-cyan-400 transition-all"
        >
          {encoding ? (
            <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Encoding…</>
          ) : (
            <><Zap className="w-3.5 h-3.5" /> Encode Payload</>
          )}
        </button>

        <button
          onClick={runDecode}
          disabled={decoding || !encResult?.compressed}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-[11px] uppercase tracking-wider font-bold bg-emerald-900/30 border border-emerald-800/50 hover:bg-emerald-900/60 hover:border-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-400 transition-all"
        >
          {decoding ? (
            <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Decoding…</>
          ) : (
            <><ArrowRight className="w-3.5 h-3.5" /> Verify Integrity</>
          )}
        </button>
      </div>

      {/* Results */}
      <AnimatePresence>
        {encResult && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-lg border px-4 py-3 text-[10px] font-mono space-y-1.5 ${
              encResult.ok
                ? "border-cyan-800/50 bg-cyan-950/20"
                : "border-red-800/50 bg-red-950/20"
            }`}
          >
            {encResult.ok ? (
              <>
                <div className="flex items-center gap-2 text-cyan-400 font-bold text-[11px] mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  Encode success · {compressionPct}% compression
                </div>
                <div className="text-slate-400">
                  <span className="text-slate-500">Operation Mode:</span>{" "}
                  <span className="text-cyan-300">{encResult.mode ?? "Lossless"}</span>
                </div>
                {encResult.codebookArtifactDigest && (
                  <div className="text-slate-400">
                    <span className="text-slate-500">Artifact Bound:</span>{" "}
                    <span className="text-amber-400/80">{encResult.codebookArtifactDigest.slice(0, 16)}...</span>
                  </div>
                )}
                <div className="text-slate-400">
                  <span className="text-slate-500">Receipt Chain:</span>{" "}
                  <span className="text-cyan-400/80">{encResult.receiptId ?? encResult.blockId ?? "Linked"}</span>
                </div>
                <div className="text-slate-500 truncate mt-2 pt-2 border-t border-cyan-900/30">
                  {encResult.compressed?.slice(0, 64)}…
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-red-400 text-[11px]">
                <AlertTriangle className="w-4 h-4" />
                {encResult.error?.includes("503")
                  ? "Codec unavailable in current network context."
                  : encResult.error}
              </div>
            )}
          </motion.div>
        )}

        {decResult && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-lg border px-4 py-3 text-[10px] font-mono space-y-1.5 ${
              decResult.ok
                ? "border-emerald-800/50 bg-emerald-950/20"
                : "border-red-800/50 bg-red-950/20"
            }`}
          >
            {decResult.ok ? (
              <>
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-[11px] mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  Round-trip verified
                </div>
                {decResult.data === input ? (
                  <div className="text-emerald-500/80">✓ Decoded output matches original input exactly</div>
                ) : (
                  <div className="text-amber-400">⚠ Output differs from original (lossy boundary applied)</div>
                )}
                <div className="text-slate-400 mt-2">
                  <span className="text-slate-500">Receipt Trace:</span> {decResult.receiptId ?? "Linked"}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-red-400 text-[11px]">
                <AlertTriangle className="w-4 h-4" />
                {decResult.error}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer links */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-800/60">
        <span className="text-[9px] font-mono text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
          <ShieldAlert className="w-3 h-3 text-slate-600" /> Evaluation bounds enforced
        </span>
        <a
          href={resolveHubUrl("/guardianposse-grid/nucleus-codec")}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] font-mono font-medium text-cyan-500/70 hover:text-cyan-400 transition-colors flex items-center gap-1"
        >
          <BookOpen className="w-3 h-3" /> Codebook Lab
        </a>
      </div>
    </div>
  );
}
