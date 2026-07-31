/**
 * VeriGate² — Dual Gate Analysis
 * Gate A: Structural Integrity (7 layers)  ×  Gate B: Semantic Coherence (6 layers)
 * Handshake-bound combined verdict across any data format.
 * GP-#1272–#1279 (FAM-VG2)
 */
import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, AlertTriangle, XCircle, Activity,
  Download, ChevronDown, Play, RotateCcw,
  FileJson, Database, Zap, Layers, GitMerge, Lock,
  BarChart2, Cpu,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";
import { API_BASE } from "@/lib/api";

// ── Types ──────────────────────────────────────────────────────────────────────
type V2Verdict = "VERIFIED²" | "VERIFIED/A" | "CAVEATED" | "CONTESTED" | "REJECTED";
type LVerdict  = "PASS" | "WARN" | "FAIL" | "SKIP";
type Tab       = "json" | "csv" | "demo";
type Phase     = "idle" | "running" | "done";

interface GateLayer  { id: string; name: string; verdict: LVerdict; note?: string; value?: string }
interface GateResult { verdict: string; layers: GateLayer[]; merkle_root?: string }
interface V2Receipt  {
  run_id: string; record_index: number; source_id: string;
  combined_verdict: V2Verdict; confidence: number;
  gate_a: GateResult; gate_b: GateResult;
  handshake_hash: string; payload_hash: string;
}
interface RunSummary {
  total: number; verified_sq: number; verified_a: number;
  caveated: number; contested: number; rejected: number; avg_confidence: number;
}
interface RunResult { ok: boolean; runId: string; summary: RunSummary; receipts: V2Receipt[] }
interface RunRow    { run_id: string; source_label: string; record_count: number; summary: RunSummary; started_at: string }

// ── Demo datasets ──────────────────────────────────────────────────────────────
interface DemoDataset { id: string; label: string; desc: string; tag: string; tagColor: string; data: Record<string,unknown>[] }

const DEMOS: DemoDataset[] = [
  {
    id: "iot",
    label: "IoT Sensor Stream",
    desc: "Temperature / pressure / humidity — temperature spike at record 9",
    tag: "CAVEATED AT R9",
    tagColor: "text-amber-400",
    data: (() => {
      const base = [72,71,73,72,70,72,73,71,72];
      return [
        ...base.map((t,i)=>({ seq:i, source:"sensor-alpha", ts:1700000000000+i*5000, temp:t+Math.random()*0.4, pressure:14.69+Math.random()*0.03, humidity:44.5+Math.random()*1.5 })),
        { seq:9,  source:"sensor-alpha", ts:1700000045000, temp:487.3, pressure:14.70, humidity:44.8 },
        { seq:10, source:"sensor-alpha", ts:1700000050000, temp:72.1, pressure:14.70, humidity:44.9 },
        { seq:11, source:"sensor-alpha", ts:1700000055000, temp:71.8, pressure:14.69, humidity:45.1 },
      ].map(r=>({ ...r, temp:Number(r.temp.toFixed?.(2) ?? r.temp), pressure:Number(r.pressure.toFixed(3)), humidity:Number(r.humidity.toFixed(2)) }));
    })(),
  },
  {
    id: "ai_log",
    label: "AI Inference Log",
    desc: "Confidence / latency / tokens — model version rotation at record 7",
    tag: "VERSION DRIFT R7",
    tagColor: "text-cyan-400",
    data: (() => {
      return Array.from({length:10},(_,i)=>({
        seq:i, source:"inference-node", ts:1700000000000+i*3000,
        model_version: i<7 ? "gpt-4-v1" : "gpt-4-v2",
        confidence:    i===7 ? 0.42 : 0.88+Math.random()*0.08,
        latency_ms:    i===7 ? 890  : 260+Math.floor(Math.random()*60),
        tokens_out:    128+Math.floor(Math.random()*32),
      })).map(r=>({...r, confidence:Number(r.confidence.toFixed(3)), latency_ms:Number(r.latency_ms)}));
    })(),
  },
  {
    id: "replay",
    label: "Financial Transactions",
    desc: "Amount / merchant — seq #1 replayed at index 5 → Gate A REJECTED",
    tag: "REPLAY AT R5",
    tagColor: "text-red-400",
    data: [
      { seq:0, source:"payment-gw", ts:1700000000000, amount:142.50, merchant_id:"MCH-001", account:"ACC-7712" },
      { seq:1, source:"payment-gw", ts:1700000010000, amount:58.00,  merchant_id:"MCH-002", account:"ACC-3341" },
      { seq:2, source:"payment-gw", ts:1700000020000, amount:209.75, merchant_id:"MCH-001", account:"ACC-7712" },
      { seq:3, source:"payment-gw", ts:1700000030000, amount:33.20,  merchant_id:"MCH-003", account:"ACC-9901" },
      { seq:4, source:"payment-gw", ts:1700000040000, amount:88.90,  merchant_id:"MCH-002", account:"ACC-3341" },
      { seq:1, source:"payment-gw", ts:1700000050000, amount:58.00,  merchant_id:"MCH-002", account:"ACC-3341" },
      { seq:5, source:"payment-gw", ts:1700000060000, amount:174.30, merchant_id:"MCH-001", account:"ACC-7712" },
      { seq:6, source:"payment-gw", ts:1700000070000, amount:62.10,  merchant_id:"MCH-004", account:"ACC-5522" },
      { seq:7, source:"payment-gw", ts:1700000080000, amount:95.00,  merchant_id:"MCH-002", account:"ACC-3341" },
      { seq:8, source:"payment-gw", ts:1700000090000, amount:187.45, merchant_id:"MCH-003", account:"ACC-9901" },
    ],
  },
  {
    id: "contested",
    label: "Cross-Gate Contested",
    desc: "Structurally valid chain — extreme value spike at record 6 triggers Gate B FAIL",
    tag: "CONTESTED AT R6",
    tagColor: "text-orange-400",
    data: (() => {
      const baseline = Array.from({length:6},(_,i)=>({
        seq:i, source:"ot-edge", ts:1700000000000+i*2000,
        vibration:0.12+Math.random()*0.04, rpm:1450+Math.floor(Math.random()*30), temp:68+Math.random()*2,
      }));
      return [
        ...baseline,
        { seq:6, source:"ot-edge", ts:1700000012000, vibration:9841.5, rpm:148390, temp:4127.0 },
        { seq:7, source:"ot-edge", ts:1700000014000, vibration:0.14,   rpm:1462,   temp:68.9   },
      ].map(r=>({...r, vibration:Number(r.vibration.toFixed(4)), rpm:Number(r.rpm.toFixed?.(0)??r.rpm), temp:Number(r.temp.toFixed(2))}));
    })(),
  },
];

// ── Verdict helpers ────────────────────────────────────────────────────────────
function verdictColor(v: V2Verdict) {
  switch(v) {
    case "VERIFIED²":  return "text-emerald-400";
    case "VERIFIED/A": return "text-cyan-400";
    case "CAVEATED":   return "text-amber-400";
    case "CONTESTED":  return "text-orange-400";
    case "REJECTED":   return "text-red-400";
  }
}
function verdictBg(v: V2Verdict) {
  switch(v) {
    case "VERIFIED²":  return "bg-emerald-500/10 border-emerald-500/40";
    case "VERIFIED/A": return "bg-cyan-500/10 border-cyan-500/40";
    case "CAVEATED":   return "bg-amber-500/10 border-amber-500/40";
    case "CONTESTED":  return "bg-orange-500/10 border-orange-500/40";
    case "REJECTED":   return "bg-red-500/10 border-red-500/40";
  }
}
function layerColor(v: LVerdict) {
  switch(v) {
    case "PASS": return "text-emerald-400";
    case "WARN": return "text-amber-400";
    case "FAIL": return "text-red-400";
    case "SKIP": return "text-slate-500";
  }
}
function gateVerdictColor(v: string) {
  if (v==="PASS")          return "text-emerald-400 border-emerald-500/40 bg-emerald-500/10";
  if (v==="WARN")          return "text-amber-400 border-amber-500/40 bg-amber-500/10";
  if (v==="FAIL")          return "text-red-400 border-red-500/40 bg-red-500/10";
  if (v==="INCONCLUSIVE")  return "text-cyan-400 border-cyan-500/40 bg-cyan-500/10";
  return "text-slate-400 border-slate-500/40 bg-slate-500/10";
}

const GATE_A_LAYERS = [
  { id:"schema",          name:"Schema Presence"      },
  { id:"hash_integrity",  name:"Payload Hash Integrity"},
  { id:"crta_continuity", name:"CRTA Tag Continuity"  },
  { id:"codebook_lock",   name:"Codebook / Version Lock"},
  { id:"sequence_monotone",name:"Monotonic Sequence Gate"},
  { id:"merkle_window",   name:"Merkle Window Root"   },
  { id:"entropy_floor",   name:"Shannon Entropy Floor" },
];
const GATE_B_LAYERS = [
  { id:"field_consistency",  name:"Field Schema Consistency"},
  { id:"zscore_drift",       name:"Z-Score Drift Detection" },
  { id:"temporal_coherence", name:"Temporal Coherence"      },
  { id:"cross_correlation",  name:"Cross-Field Correlation" },
  { id:"range_plausibility", name:"Range Plausibility Gate" },
  { id:"spike_null",         name:"Spike & Null Detection"  },
];

// ── Gate Panel ─────────────────────────────────────────────────────────────────
function GatePanel({
  gate, title, color, borderColor, layers, phase, aggResult,
}: {
  gate: "A"|"B"; title: string; color: string; borderColor: string;
  layers: {id:string;name:string}[];
  phase: Phase;
  aggResult: GateResult | null;
}) {
  const [revealed, setRevealed] = useState(0);

  useEffect(()=>{
    if (phase!=="done" || !aggResult) { setRevealed(0); return; }
    const delay = gate==="B" ? 200 : 0;
    let idx = 0;
    const t = setTimeout(()=>{
      const iv = setInterval(()=>{
        idx++;
        setRevealed(idx);
        if (idx>=layers.length) clearInterval(iv);
      }, 110);
      return ()=>clearInterval(iv);
    }, delay);
    return ()=>clearTimeout(t);
  }, [phase, aggResult, gate, layers.length]);

  return (
    <div className={`flex-1 min-w-0 border rounded-xl ${borderColor} overflow-hidden`} style={{ background: "rgba(217,70,239,0.04)" }}>
      {/* Header */}
      <div className={`px-5 py-3 border-b ${borderColor} flex items-center justify-between`}>
        <div className="flex items-center gap-2">
          <span className={`font-mono font-bold text-xs uppercase tracking-widest ${color}`}>Gate {gate}</span>
          <span className="text-white font-mono text-xs">— {title}</span>
        </div>
        {aggResult && (
          <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded border ${gateVerdictColor(aggResult.verdict)}`}>
            {aggResult.verdict}
          </span>
        )}
        {phase==="running" && (
          <span className="text-xs font-mono text-fuchsia-300 animate-pulse">SCANNING…</span>
        )}
      </div>
      {/* Layers */}
      <div className="p-3 space-y-1.5">
        {layers.map((layer, i)=>{
          const result = aggResult?.layers.find(l=>l.id===layer.id);
          const shown  = i < revealed;
          return (
            <div key={layer.id}
              className={`flex items-start gap-2 px-3 py-2 rounded-lg font-mono text-xs transition-all duration-300 ${
                phase==="running" ? "bg-fuchsia-950/15 border border-fuchsia-500/25 animate-pulse" :
                shown ? "bg-fuchsia-950/15 border border-fuchsia-500/25" : "bg-fuchsia-950/20 border border-fuchsia-900/30"
              }`}
            >
              {/* Layer index */}
              <span className="text-fuchsia-400/70 shrink-0 w-4">L{i}</span>
              {/* Status dot */}
              {phase==="running" && (
                <span className="text-fuchsia-400 shrink-0">·</span>
              )}
              {phase==="done" && shown && result && (
                <span className={`shrink-0 font-bold text-[10px] ${layerColor(result.verdict)}`}>
                  {result.verdict}
                </span>
              )}
              {phase==="done" && !shown && (
                <span className="shrink-0 text-slate-400 text-[10px]">···</span>
              )}
              {phase==="idle" && (
                <span className="shrink-0 text-slate-400 text-[10px]">···</span>
              )}
              {/* Name + note */}
              <div className="flex-1 min-w-0">
                <span className={`${shown && result ? layerColor(result.verdict) : "text-white"}`}>{layer.name}</span>
                {shown && result?.note && (
                  <div className="text-fuchsia-300 text-[10px] mt-0.5 truncate" title={result.note}>{result.note}</div>
                )}
              </div>
              {/* Value */}
              {shown && result?.value && (
                <span className="text-fuchsia-200 text-[10px] shrink-0 font-mono">{result.value}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Binding Animation ──────────────────────────────────────────────────────────
function BindingBadge({ phase, receipts }: { phase: Phase; receipts: V2Receipt[] }) {
  const [show, setShow] = useState(false);

  useEffect(()=>{
    if (phase!=="done") { setShow(false); return; }
    const t = setTimeout(()=>setShow(true), 1400);
    return ()=>clearTimeout(t);
  }, [phase]);

  if (phase!=="done") return (
    <div className="flex flex-col items-center justify-center py-6 gap-3">
      <div className="w-px h-8 bg-fuchsia-500/35"/>
      <div className="border border-fuchsia-500/35 rounded-lg px-4 py-2 text-fuchsia-300 font-mono text-xs">
        {phase==="running" ? "binding…" : "HANDSHAKE PENDING"}
      </div>
      <div className="w-px h-8 bg-fuchsia-500/35"/>
    </div>
  );

  const handshake = receipts[receipts.length-1]?.handshake_hash ?? "···";

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}} transition={{duration:0.4}}
          className="flex flex-col items-center justify-center py-6 gap-2"
        >
          <div className="w-px h-6 bg-gradient-to-b from-fuchsia-500/60 to-fuchsia-400/40"/>
          <div className="border border-fuchsia-500/45 bg-fuchsia-500/8 rounded-xl px-5 py-3 text-center"
            style={{ boxShadow: "0 0 20px rgba(217,70,239,0.15)" }}>
            <div className="flex items-center gap-2 justify-center mb-1">
              <GitMerge className="w-3.5 h-3.5 text-fuchsia-400"/>
              <span className="text-fuchsia-300 font-mono text-[10px] uppercase tracking-widest font-bold">Gate Handshake Bound</span>
            </div>
            <div className="text-fuchsia-200 font-mono text-[10px]">
              SHA-256(A∶B∶payload∶epoch∶idx)
            </div>
            <div className="text-fuchsia-300/70 font-mono text-[10px] mt-1">{handshake.slice(0,24)}…</div>
          </div>
          <div className="w-px h-6 bg-gradient-to-b from-fuchsia-500/40 to-fuchsia-400/20"/>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── Verdict Badge ──────────────────────────────────────────────────────────────
function VerdictBadge({ v, size="md" }: { v: V2Verdict; size?: "sm"|"md"|"lg" }) {
  const sz = size==="lg" ? "text-2xl px-6 py-3 font-bold" : size==="md" ? "text-sm px-3 py-1.5" : "text-xs px-2 py-0.5";
  if (v==="CONTESTED") return (
    <span className={`inline-flex font-mono font-bold border rounded ${sz} border-orange-500/40 bg-orange-500/10`}>
      <span className="text-amber-400">CONTES</span><span className="text-red-400">TED</span>
    </span>
  );
  return (
    <span className={`inline-block font-mono font-bold border rounded ${sz} ${verdictBg(v)} ${verdictColor(v)}`}>{v}</span>
  );
}

// ── Summary Bar ────────────────────────────────────────────────────────────────
function SummaryBar({ summary }: { summary: RunSummary }) {
  const items = [
    { label:"VERIFIED²",  val:summary.verified_sq,  color:"text-emerald-400" },
    { label:"VERIFIED/A", val:summary.verified_a,   color:"text-cyan-400"    },
    { label:"CAVEATED",   val:summary.caveated,      color:"text-amber-400"   },
    { label:"CONTESTED",  val:summary.contested,     color:"text-orange-400"  },
    { label:"REJECTED",   val:summary.rejected,      color:"text-red-400"     },
  ].filter(x=>x.val>0);
  return (
    <div className="flex flex-wrap gap-4 items-center">
      {items.map(x=>(
        <div key={x.label} className="flex items-baseline gap-1.5">
          <span className={`font-mono font-bold text-lg ${x.color}`}>{x.val}</span>
          <span className="font-mono text-xs text-slate-200">{x.label}</span>
        </div>
      ))}
      <div className="ml-auto flex items-baseline gap-1.5">
        <span className="font-mono font-bold text-lg text-white">{(summary.avg_confidence*100).toFixed(1)}%</span>
        <span className="font-mono text-xs text-slate-200">avg confidence</span>
      </div>
    </div>
  );
}

// ── Receipt Row ────────────────────────────────────────────────────────────────
function ReceiptRow({ r, idx }: { r: V2Receipt; idx: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-fuchsia-500/25 rounded-lg overflow-hidden">
      <button
        onClick={()=>setOpen(o=>!o)}
        className="w-full flex items-center gap-3 px-4 py-2.5 transition-colors text-left"
        style={{ background: "rgba(217,70,239,0.06)" }}
        onMouseEnter={e=>(e.currentTarget as HTMLButtonElement).style.background="rgba(217,70,239,0.10)"}
        onMouseLeave={e=>(e.currentTarget as HTMLButtonElement).style.background="rgba(217,70,239,0.06)"}
      >
        <span className="text-fuchsia-400/70 font-mono text-xs w-6">{idx}</span>
        <span className="text-white font-mono text-xs">{r.source_id}</span>
        <VerdictBadge v={r.combined_verdict} size="sm"/>
        {/* Confidence bar */}
        <div className="flex-1 flex items-center gap-2">
          <div className="flex-1 max-w-[80px] h-1 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                r.combined_verdict==="VERIFIED²" ? "bg-emerald-500" :
                r.combined_verdict==="VERIFIED/A" ? "bg-cyan-500" :
                r.combined_verdict==="CAVEATED"   ? "bg-amber-500" :
                r.combined_verdict==="CONTESTED"  ? "bg-orange-500" : "bg-red-500"
              }`}
              style={{width:`${r.confidence*100}%`}}
            />
          </div>
          <span className="text-slate-100 font-mono text-[10px]">{(r.confidence*100).toFixed(0)}%</span>
        </div>
        <span className="text-fuchsia-300/70 font-mono text-[10px]">{r.handshake_hash.slice(0,12)}…</span>
        <ChevronDown className={`w-3.5 h-3.5 text-fuchsia-400 transition-transform ${open?"rotate-180":""}`}/>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
            transition={{duration:0.2}}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-2 grid grid-cols-1 md:grid-cols-2 gap-4" style={{ background: "rgba(217,70,239,0.04)" }}>
              {/* Gate A */}
              <div>
                <div className="text-[10px] font-mono text-fuchsia-300 uppercase tracking-widest mb-2">Gate A — Structural</div>
                <div className="space-y-1">
                  {r.gate_a.layers.map(l=>(
                    <div key={l.id} className="flex items-start gap-2 text-[10px] font-mono">
                      <span className={`shrink-0 font-bold ${layerColor(l.verdict)}`}>{l.verdict}</span>
                      <span className="text-white">{l.name}</span>
                      {l.note && <span className="text-fuchsia-300/80 truncate ml-auto" title={l.note}>{l.note.slice(0,50)}{l.note.length>50?"…":""}</span>}
                    </div>
                  ))}
                </div>
              </div>
              {/* Gate B */}
              <div>
                <div className="text-[10px] font-mono text-fuchsia-300 uppercase tracking-widest mb-2">Gate B — Semantic</div>
                <div className="space-y-1">
                  {r.gate_b.layers.map(l=>(
                    <div key={l.id} className="flex items-start gap-2 text-[10px] font-mono">
                      <span className={`shrink-0 font-bold ${layerColor(l.verdict)}`}>{l.verdict}</span>
                      <span className="text-white">{l.name}</span>
                      {l.note && <span className="text-fuchsia-300/80 truncate ml-auto" title={l.note}>{l.note.slice(0,50)}{l.note.length>50?"…":""}</span>}
                    </div>
                  ))}
                </div>
              </div>
              {/* Handshake */}
              <div className="md:col-span-2 border-t border-fuchsia-500/20 pt-3">
                <div className="flex items-center gap-3 font-mono text-[10px] text-slate-100">
                  <GitMerge className="w-3 h-3 text-fuchsia-400"/>
                  <span className="text-fuchsia-400/80">handshake</span>
                  <span className="text-fuchsia-300/80">{r.handshake_hash}</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[10px] mt-1">
                  <span className="text-fuchsia-400/40 w-3"/>
                  <span className="text-slate-300">payload</span>
                  <span className="text-fuchsia-300/50">{r.payload_hash}</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Run History ────────────────────────────────────────────────────────────────
function RunHistory() {
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async()=>{
    try {
      const r = await fetch(`${API_BASE}verigate2/runs`);
      const d = await r.json();
      setRuns(d.runs??[]);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  },[]);
  useEffect(()=>{ void load(); },[load]);

  if (loading) return <div className="text-fuchsia-300 font-mono text-xs py-4 text-center">loading history…</div>;
  if (runs.length===0) return <div className="text-slate-100 font-mono text-xs py-4 text-center">no prior runs</div>;

  return (
    <div className="space-y-2">
      {runs.map(row=>(
        <div key={row.run_id} className="flex items-center gap-3 px-4 py-2.5 border border-fuchsia-500/25 rounded-lg font-mono text-xs" style={{ background: "rgba(217,70,239,0.05)" }}>
          <span className="text-slate-100">{new Date(row.started_at).toLocaleTimeString()}</span>
          <span className="text-white">{row.source_label}</span>
          <span className="text-slate-200">{row.record_count} records</span>
          <div className="flex items-center gap-2 ml-auto">
            {row.summary.verified_sq>0 && <span className="text-emerald-400">{row.summary.verified_sq} V²</span>}
            {row.summary.caveated>0    && <span className="text-amber-400">{row.summary.caveated} CAV</span>}
            {row.summary.contested>0   && <span className="text-orange-400">{row.summary.contested} CON</span>}
            {row.summary.rejected>0    && <span className="text-red-400">{row.summary.rejected} REJ</span>}
          </div>
          <a
            href={`${API_BASE}verigate2/export/${row.run_id}`}
            download className="text-fuchsia-300 hover:text-fuchsia-100 transition-colors"
          >
            <Download className="w-3.5 h-3.5"/>
          </a>
        </div>
      ))}
    </div>
  );
}

// ── Aggregate gate result across all receipts ──────────────────────────────────
function aggGate(receipts: V2Receipt[], gate: "gate_a"|"gate_b"): GateResult | null {
  if (receipts.length===0) return null;
  // Worst-case verdict, merged layer notes
  const layerMap = new Map<string, GateLayer>();
  let worstVerdict = "PASS";
  const order = ["FAIL","WARN","PASS","SKIP","INCONCLUSIVE"];
  for (const r of receipts) {
    const g = r[gate];
    if (order.indexOf(g.verdict)<order.indexOf(worstVerdict)) worstVerdict=g.verdict;
    for (const l of g.layers) {
      const existing = layerMap.get(l.id);
      if (!existing || order.indexOf(l.verdict)<order.indexOf(existing.verdict))
        layerMap.set(l.id, l);
    }
  }
  return { verdict:worstVerdict, layers:Array.from(layerMap.values()) };
}

// ── Main page ──────────────────────────────────────────────────────────────────
export default function VeigateSquared() {
  const [tab, setTab]           = useState<Tab>("demo");
  const [selectedDemo, setSelectedDemo] = useState<string|null>(null);
  const [jsonInput, setJsonInput] = useState("");
  const [csvInput, setCsvInput]   = useState("");
  const [phase, setPhase]       = useState<Phase>("idle");
  const [error, setError]       = useState<string|null>(null);
  const [result, setResult]     = useState<RunResult|null>(null);
  const [visibleCount, setVisibleCount] = useState(0);
  const [showCombined, setShowCombined] = useState(false);

  const gateAAgg = result ? aggGate(result.receipts,"gate_a") : null;
  const gateBAgg = result ? aggGate(result.receipts,"gate_b") : null;

  // Progressive receipt reveal
  useEffect(()=>{
    if (phase!=="done"||!result) { setVisibleCount(0); setShowCombined(false); return; }
    setVisibleCount(0);
    const iv = setInterval(()=>{
      setVisibleCount(c=>{
        if (c>=result.receipts.length) { clearInterval(iv); return c; }
        return c+1;
      });
    }, 60);
    const t = setTimeout(()=>setShowCombined(true), 1800);
    return ()=>{ clearInterval(iv); clearTimeout(t); };
  },[phase,result]);

  async function runAnalysis() {
    setError(null); setPhase("running"); setResult(null);
    try {
      let body: Record<string,unknown>;
      if (tab==="demo") {
        const ds = DEMOS.find(d=>d.id===selectedDemo);
        if (!ds) { setError("Select a demo dataset"); setPhase("idle"); return; }
        body = { records:ds.data, source_label:ds.id };
      } else if (tab==="json") {
        let parsed: unknown;
        try { parsed=JSON.parse(jsonInput); } catch { setError("Invalid JSON"); setPhase("idle"); return; }
        if (!Array.isArray(parsed)) { setError("JSON must be an array of objects"); setPhase("idle"); return; }
        body = { records:parsed as unknown[], source_label:"json-intake" };
      } else {
        body = { format:"csv", csv:csvInput, source_label:"csv-intake" };
      }

      const resp = await fetch(`${API_BASE}verigate2/run`, {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(body),
      });
      const data: RunResult = await resp.json();
      if (!resp.ok) throw new Error((data as any).error ?? "analysis failed");
      setResult(data);
      setPhase("done");
    } catch(e:unknown) {
      setError(e instanceof Error ? e.message : "unknown error");
      setPhase("idle");
    }
  }

  function reset() {
    setPhase("idle"); setResult(null); setError(null);
    setVisibleCount(0); setShowCombined(false);
  }

  const canRun = (tab==="demo" && selectedDemo!==null) ||
                 (tab==="json" && jsonInput.trim().length>2) ||
                 (tab==="csv"  && csvInput.trim().length>2);

  return (
    <div className="min-h-screen text-white" style={{ background: "#07030f" }}>
      <PageMeta
        title="VeriGate² — Dual Gate Analysis | Guardian Posse"
        description="Dual mathematical gate stack — Structural Integrity × Semantic Coherence — handshake-bound verdict across any data format."
      />

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden" style={{ borderBottom: "1px solid rgba(217,70,239,0.20)" }}>
        {/* Dot grid — same pattern as VeriGate 1 */}
        <div className="absolute inset-0" style={{
          backgroundImage: "radial-gradient(circle, rgba(217,70,239,0.18) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
          opacity: 0.55,
        }} />
        {/* Radial glow */}
        <div className="absolute inset-0 pointer-events-none" style={{
          background: "radial-gradient(ellipse 70% 55% at 50% -5%, rgba(217,70,239,0.22) 0%, transparent 65%)",
        }} />
        {/* Top spectrum bar */}
        <div className="absolute top-0 inset-x-0 h-[3px]" style={{
          background: "linear-gradient(90deg, #d946ef, #e879f9, #f0abfc, #e879f9, #d946ef)",
        }} />

        <div className="relative z-10 max-w-6xl mx-auto px-4 py-20 text-center">
          {/* Live badge — VeriGate 1 style */}
          <div className="inline-flex items-center gap-2 mb-8 px-4 py-2 rounded-full border font-mono text-xs font-bold uppercase tracking-[0.18em]"
            style={{ background: "rgba(217,70,239,0.10)", borderColor: "rgba(217,70,239,0.45)", color: "#f0abfc" }}>
            <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: "#d946ef", boxShadow: "0 0 8px #d946ef" }} />
            VeriGate² · Dual Gate Analysis · Live
          </div>

          {/* Wordmark — styled to match VeriGate 1's split-color approach */}
          <h1 className="font-bold tracking-tight mb-5 leading-none" style={{ fontSize: "clamp(56px, 9vw, 100px)" }}>
            <span style={{ color: "#f0abfc" }}>Veri</span><span style={{ color: "#d946ef" }}>Gate</span><sup
              style={{ fontSize: "0.45em", color: "#e879f9", marginLeft: "0.05em", verticalAlign: "super",
                textShadow: "0 0 20px rgba(217,70,239,0.8)" }}>²</sup>
          </h1>

          {/* Subtitle — same weight/rhythm as VeriGate 1 */}
          <p className="font-semibold mb-4 text-white" style={{ fontSize: "clamp(18px, 2.5vw, 26px)" }}>
            The dual gate verdict machine.
          </p>

          {/* Body copy with colored verdict labels */}
          <p className="max-w-2xl mx-auto leading-relaxed mb-10" style={{ fontSize: 16, color: "rgba(255,255,255,0.85)" }}>
            Every payload. Every record. Every data stream. Stamped{" "}
            <span className="font-bold text-emerald-400">VERIFIED²</span>,{" "}
            <span className="font-bold text-amber-400">CAVEATED</span>, or{" "}
            <span className="font-bold text-red-400">REJECTED</span> by two
            independent mathematical gates — before any system acts on it.{" "}
            <span className="font-bold text-white">Not logged after. Before.</span>
          </p>

          {/* Gate stats */}
          <div className="flex flex-wrap justify-center gap-10">
            {[
              { v: "7",  l: "Gate A Layers",     c: "#f0abfc" },
              { v: "6",  l: "Gate B Layers",      c: "#d946ef" },
              { v: "5",  l: "Possible Verdicts",  c: "#e879f9" },
              { v: "1",  l: "Handshake Binding",  c: "#f0abfc" },
            ].map(s => (
              <div key={s.l} className="text-center">
                <div className="font-bold" style={{ fontSize: 40, color: s.c, lineHeight: 1 }}>{s.v}</div>
                <div className="font-mono text-xs uppercase tracking-wider mt-1" style={{ color: "rgba(255,255,255,0.65)" }}>{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-10">

        {/* ── Breadcrumb ── */}
        <div className="flex items-center gap-2 text-xs font-mono mb-8" style={{ color: "rgba(217,70,239,0.60)" }}>
          <Link href="/verigate-pi-testbed" className="transition-colors" style={{ color: "rgba(217,70,239,0.60)" }}
            onMouseEnter={e=>(e.currentTarget as HTMLAnchorElement).style.color="rgba(240,171,252,0.9)"}
            onMouseLeave={e=>(e.currentTarget as HTMLAnchorElement).style.color="rgba(217,70,239,0.60)"}>
            VeriGate
          </Link>
          <span>›</span>
          <span style={{ color: "rgba(255,255,255,0.85)" }}>VeriGate²</span>
        </div>

        {/* ── Gate architecture diagram ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10 font-mono text-xs">
          {[
            { title:"Gate A", sub:"Structural Integrity", color:"text-fuchsia-300", border:"border-fuchsia-500/35 bg-fuchsia-500/4", layers:GATE_A_LAYERS, icon:<Layers className="w-4 h-4"/> },
            { title:"Binding", sub:"Handshake Consensus", color:"text-fuchsia-200", border:"border-fuchsia-400/40 bg-fuchsia-500/6", layers:null, icon:<GitMerge className="w-4 h-4"/> },
            { title:"Gate B", sub:"Semantic Coherence",   color:"text-fuchsia-300", border:"border-fuchsia-500/35 bg-fuchsia-500/4", layers:GATE_B_LAYERS, icon:<BarChart2 className="w-4 h-4"/> },
          ].map((col,ci)=>(
            <div key={ci} className={`border ${col.border} rounded-xl p-4`}>
              <div className={`flex items-center gap-2 ${col.color} mb-3`}>
                {col.icon}
                <span className="font-bold uppercase tracking-wider">{col.title}</span>
                <span className="text-slate-100 normal-case font-normal">— {col.sub}</span>
              </div>
              {col.layers ? (
                <ul className="space-y-1">
                  {col.layers.map((l,li)=>(
                    <li key={l.id} className="flex items-center gap-2 text-white">
                      <span className="text-fuchsia-400/70">L{li}</span>
                      <span>{l.name}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="space-y-3 text-white">
                  <div className="text-fuchsia-200 font-semibold">SHA-256(A∶B∶payload∶epoch∶idx)</div>
                  <div className="text-slate-100">Links Gate A and Gate B output into a single tamper-evident receipt.</div>
                  <div className="pt-2 space-y-1 text-[10px]">
                    <div className="text-emerald-400 font-bold">VERIFIED²</div>
                    <div className="text-cyan-400">VERIFIED/A</div>
                    <div className="text-amber-400">CAVEATED</div>
                    <div className="text-orange-400">CONTESTED</div>
                    <div className="text-red-400">REJECTED</div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* ── Data Intake ── */}
        <div className="border border-fuchsia-500/30 rounded-xl mb-8 overflow-hidden" style={{ background: "rgba(217,70,239,0.04)" }}>
          <div className="border-b border-fuchsia-500/30 px-5 py-3 flex items-center gap-4">
            <span className="text-xs font-mono text-fuchsia-300 uppercase tracking-widest">Data Intake</span>
            <div className="flex gap-1 ml-2">
              {(["demo","json","csv"] as Tab[]).map(t=>(
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-3 py-1 rounded font-mono text-xs transition-colors ${tab===t ? "bg-fuchsia-600 text-white" : "text-slate-200 hover:text-white"}`}
                >
                  {t==="demo"?"Demo Datasets":t.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5">
            {/* Demo tab */}
            {tab==="demo" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DEMOS.map(ds=>(
                  <button
                    key={ds.id}
                    onClick={()=>setSelectedDemo(ds.id)}
                    className={`text-left p-4 rounded-xl border transition-all ${
                      selectedDemo===ds.id
                        ? "border-cyan-500/50 bg-cyan-500/5"
                        : "border-fuchsia-500/20 hover:border-fuchsia-400/45"
                    }`}
                    style={selectedDemo!==ds.id ? { background: "rgba(217,70,239,0.05)" } : undefined}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono font-bold text-sm text-white">{ds.label}</span>
                      <span className={`font-mono text-[10px] ${ds.tagColor}`}>{ds.tag}</span>
                    </div>
                    <div className="text-slate-100 text-xs">{ds.desc}</div>
                    <div className="text-fuchsia-300/70 text-[10px] font-mono mt-2">{ds.data.length} records · {Object.keys(ds.data[0]).join(" / ")}</div>
                  </button>
                ))}
              </div>
            )}

            {/* JSON tab */}
            {tab==="json" && (
              <div className="space-y-2">
                <div className="text-xs text-slate-100 font-mono">Paste a JSON array of objects. Any shape accepted — the gates auto-detect numeric, timestamp, and version fields.</div>
                <textarea
                  value={jsonInput}
                  onChange={e=>setJsonInput(e.target.value)}
                  placeholder='[{"seq":0,"source":"node-a","ts":1700000000,"temp":72.3,"pressure":14.7},...]'
                  className="w-full h-40 border border-fuchsia-500/30 rounded-lg p-3 font-mono text-xs text-white focus:outline-none focus:border-fuchsia-400 resize-y"
                  style={{ background: "#0d0318", caretColor: "#e879f9" }}
                />
              </div>
            )}

            {/* CSV tab */}
            {tab==="csv" && (
              <div className="space-y-2">
                <div className="text-xs text-slate-100 font-mono">First row = headers. Numeric values auto-detected. Timestamp columns: ts, timestamp, time, created_at.</div>
                <textarea
                  value={csvInput}
                  onChange={e=>setCsvInput(e.target.value)}
                  placeholder={"seq,source,ts,temp,pressure\n0,sensor-a,1700000000000,72.3,14.7\n1,sensor-a,1700000005000,71.9,14.69"}
                  className="w-full h-40 border border-fuchsia-500/30 rounded-lg p-3 font-mono text-xs text-white focus:outline-none focus:border-fuchsia-400 resize-y"
                  style={{ background: "#0d0318", caretColor: "#e879f9" }}
                />
              </div>
            )}
          </div>

          {/* Run bar */}
          <div className="border-t border-fuchsia-500/30 px-5 py-3 flex items-center gap-3">
            {error && <span className="text-red-400 font-mono text-xs">{error}</span>}
            <div className="flex items-center gap-2 ml-auto">
              {result && (
                <button onClick={reset}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-fuchsia-500/40 text-fuchsia-300 hover:text-white rounded font-mono text-xs transition-colors"
                >
                  <RotateCcw className="w-3 h-3"/> Reset
                </button>
              )}
              <button
                onClick={runAnalysis}
                disabled={!canRun||phase==="running"}
                className="flex items-center gap-2 px-5 py-2 rounded font-mono text-sm font-bold transition-all bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-500 hover:to-pink-500 text-white disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ boxShadow: "0 0 18px rgba(217,70,239,0.35)" }}
              >
                {phase==="running" ? (
                  <><Activity className="w-4 h-4 animate-pulse"/>Analyzing…</>
                ) : (
                  <><Play className="w-4 h-4"/>Run Dual Gate Analysis</>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ── Dual Gate Panels ── */}
        <div className="mb-8">
          <div className="flex gap-4 items-start">
            {/* Gate A */}
            <GatePanel
              gate="A" title="Structural Integrity"
              color="text-cyan-400" borderColor="border-cyan-500/25"
              layers={GATE_A_LAYERS} phase={phase} aggResult={gateAAgg}
            />
            {/* Binding */}
            <div className="w-48 shrink-0">
              <BindingBadge phase={phase} receipts={result?.receipts??[]}/>
            </div>
            {/* Gate B */}
            <GatePanel
              gate="B" title="Semantic Coherence"
              color="text-fuchsia-400" borderColor="border-fuchsia-500/30"
              layers={GATE_B_LAYERS} phase={phase} aggResult={gateBAgg}
            />
          </div>
        </div>

        {/* ── Combined Verdict ── */}
        <AnimatePresence>
          {showCombined && result && (
            <motion.div
              initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}
              className="mb-10"
            >
              <div className={`border rounded-2xl p-6 ${verdictBg(result.summary.verified_sq>0&&result.summary.rejected===0&&result.summary.contested===0&&result.summary.caveated===0 ? "VERIFIED²" : result.summary.rejected>0 ? "REJECTED" : result.summary.contested>0 ? "CONTESTED" : "CAVEATED")}`}>
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <div>
                    <div className="text-xs font-mono text-slate-300 uppercase tracking-widest mb-2">Combined Verdict — {result.summary.total} records</div>
                    <SummaryBar summary={result.summary}/>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={`${API_BASE}verigate2/export/${result.runId}`}
                      download
                      className="flex items-center gap-1.5 px-4 py-2 border border-slate-600 text-white hover:text-fuchsia-200 rounded font-mono text-xs transition-colors"
                    >
                      <FileJson className="w-3.5 h-3.5"/> JSON Audit Package
                    </a>
                  </div>
                </div>
                <div className="text-xs font-mono text-slate-300 flex items-center gap-2">
                  <Lock className="w-3 h-3 text-fuchsia-400/60"/>
                  Run ID: {result.runId}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Receipt Table ── */}
        {result && visibleCount>0 && (
          <div className="mb-12">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-mono text-fuchsia-300/80 uppercase tracking-widest">
                Receipt Log — {visibleCount}/{result.receipts.length}
              </h2>
            </div>
            <div className="space-y-1.5">
              {result.receipts.slice(0, visibleCount).map((r,i)=>(
                <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{duration:0.2}}>
                  <ReceiptRow r={r} idx={i}/>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* ── Run History ── */}
        <div className="mb-12">
          <h2 className="text-sm font-mono text-fuchsia-300/70 uppercase tracking-widest mb-4">Prior Runs</h2>
          <RunHistory/>
        </div>

        {/* ── Patent strip ── */}
        <div className="border-t border-slate-800/50 pt-8">
          <div className="text-xs font-mono text-fuchsia-400/50 uppercase tracking-widest mb-4">FAM-VG2 — VeriGate² Patent Family · USPTO Applications Pending</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ["GP-#1272","VG2GS","Gate Stack Architecture"],
              ["GP-#1273","VG2SE","Statistical Engine"],
              ["GP-#1274","VG2MR","Merkle Window Root"],
              ["GP-#1275","VG2TC","Temporal Coherence Gate"],
              ["GP-#1276","VG2UI","Universal Data Intake"],
              ["GP-#1277","VG2BC","Binding Consensus Hash"],
              ["GP-#1278","VG2VD","Verdict Display System"],
              ["GP-#1279","VG2SD-CR","System Disclosure Receipt"],
            ].map(([id,code,name])=>(
              <div key={id} className="border border-fuchsia-500/20 rounded-lg p-3 font-mono"
                style={{ background: "rgba(217,70,239,0.05)" }}>
                <div className="text-fuchsia-400/70 text-[10px] mb-0.5">{id}</div>
                <div className="text-white text-xs font-bold">{code}</div>
                <div className="text-slate-300 text-[10px]">{name}</div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
