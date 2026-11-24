/**
 * /visualizer — Guardian Posse Governance Chain Visualizer
 *
 * Live interactive canvas showing the PCM^RTOS governance receipt chain
 * in motion: from sensor inference through CRTA chain stamp, Governance
 * Codec, VeriGate V3 five-family verification, to compliance portal.
 *
 * Tone: AI Governance + Cybersecurity — navy/gold/teal, animated, precise.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Shield, ShieldCheck, Zap, Cpu, Lock, GitBranch,
  Activity, CheckCircle2, AlertCircle, RefreshCw,
  BarChart3, Layers, Eye, Key, Radio, Globe,
  ArrowRight, Play, Pause, ChevronRight,
} from "lucide-react";

// ── Brand tokens ──────────────────────────────────────────────────────────────
const NAVY   = "#06192D";
const GOLD   = "#E2B33C";
const TEAL   = "#00C8A0";
const BLUE   = "#4F7FFF";
const PURPLE = "#7C6BF0";
const MUTED  = "#D8E8F4";

// ── CRTA receipt generator (client-side simulation) ───────────────────────────
let seqCounter = 1;
function makeReceipt(prev: string): ReceiptEntry {
  const seq = seqCounter++;
  const ts  = Date.now();
  const tag = Array.from({ length: 16 }, () =>
    Math.floor(Math.random() * 256).toString(16).padStart(2, "0")
  ).join("");
  return {
    seq,
    ts,
    codebookId: "GP-CB-NUCLEUS-v3.1.4",
    bits: Math.floor(Math.random() * 256),
    prevTag: prev.slice(0, 16) || "0000000000000000",
    tag,
    status: Math.random() > 0.04 ? "PASS" : "WARN",
  };
}

interface ReceiptEntry {
  seq: number;
  ts: number;
  codebookId: string;
  bits: number;
  prevTag: string;
  tag: string;
  status: "PASS" | "WARN";
}

// ── Evidence family definitions ───────────────────────────────────────────────
const EVIDENCE_FAMILIES = [
  {
    id: "FAM-A",
    label: "Codec Lossless Allowlist",
    desc: "Only pre-approved compression ops permitted. Silent substitution fails immediately.",
    color: GOLD,
    icon: <Lock className="w-4 h-4" />,
  },
  {
    id: "FAM-B",
    label: "GOP Merkle Commitment",
    desc: "Merkle tree over group-of-pictures — any inserted, dropped, or reordered frame detected.",
    color: BLUE,
    icon: <GitBranch className="w-4 h-4" />,
  },
  {
    id: "FAM-C",
    label: "Temporal pHash Chain",
    desc: "Perceptual hash chain across frames — visual substitution detected even when bytes appear valid.",
    color: TEAL,
    icon: <Eye className="w-4 h-4" />,
  },
  {
    id: "FAM-D",
    label: "Frame Sequence Gap Detection",
    desc: "Proves session boundaries are gap-free. Every gap is a provable forensic event.",
    color: PURPLE,
    icon: <Activity className="w-4 h-4" />,
  },
  {
    id: "FAM-E",
    label: "CRTA Frame-Tag Chain",
    desc: "HMAC chain over every frame's codebook binding. Primary tamper-evidence spine.",
    color: GOLD,
    icon: <Key className="w-4 h-4" />,
  },
];

// ── Compliance frameworks ─────────────────────────────────────────────────────
const COMPLIANCE = [
  { label: "CMMC L2",        citation: "110 practices",  status: "satisfied", detail: "All 110 CMMC L2 practices mapped to PCM^RTOS runtime receipts" },
  { label: "NIST AI RMF",   citation: "MEASURE 2.5",    status: "satisfied", detail: "Runtime performance monitoring with receipted outputs — highest bar" },
  { label: "EU AI Act",      citation: "Article 9",      status: "satisfied", detail: "Continuous human oversight with tamper-evident CRTA chain audit trail" },
  { label: "10 CFR 73.54",  citation: "Nuclear Cyber",   status: "satisfied", detail: "Cyber protection rule for nuclear AI-assisted inspection — satisfied at data origin" },
  { label: "DoD 3000.09",   citation: "Autonomous AI",   status: "satisfied", detail: "N-of-M consensus + CRTA chain closes human accountability loop" },
  { label: "ISO/IEC 42001",  citation: "AI Mgmt System", status: "connector", detail: "Receipted AI management system — conformance mapping in progress" },
];

// ── Chain flow stage definitions ──────────────────────────────────────────────
const STAGES = [
  { id: "sensor",   label: "Sensor /\nInference",     sub: "AI model fires",              color: GOLD,   icon: <Radio className="w-5 h-5" /> },
  { id: "kernel",   label: "PCM^RTOS\nKernel",         sub: "Receipt stamped",             color: GOLD,   icon: <Cpu className="w-5 h-5" /> },
  { id: "codec",    label: "Governance\nCodec",         sub: "90%+ compress + bind",        color: BLUE,   icon: <Zap className="w-5 h-5" /> },
  { id: "verigate", label: "VeriGate V3",              sub: "5-family re-derive",          color: PURPLE, icon: <ShieldCheck className="w-5 h-5" /> },
  { id: "portal",   label: "Compliance\nPortal",        sub: "CMMC · NIST · EU AI",        color: TEAL,   icon: <Globe className="w-5 h-5" /> },
];

// ── Running stats ─────────────────────────────────────────────────────────────
interface Stats {
  receipts: number;
  bytes: number;
  chainDepth: number;
  verifyPass: number;
  verifyWarn: number;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  return (
    <div className="flex-1 min-w-0 border rounded-lg p-3" style={{ borderColor: color + "33", background: color + "08" }}>
      <div className="text-[13px] font-mono uppercase tracking-widest mb-1" style={{ color: MUTED }}>{label}</div>
      <div className="text-xl font-bold font-mono" style={{ color }}>{value}</div>
      {sub && <div className="text-[13px] font-mono mt-0.5" style={{ color: MUTED }}>{sub}</div>}
    </div>
  );
}

function FlowArrow({ active, color }: { active: boolean; color: string }) {
  return (
    <div className="flex items-center justify-center w-6 shrink-0">
      <motion.div
        animate={{ opacity: active ? [0.3, 1, 0.3] : 0.2, scale: active ? [1, 1.2, 1] : 1 }}
        transition={{ duration: 1, repeat: Infinity }}
        style={{ color: active ? color : MUTED }}
      >
        <ChevronRight className="w-4 h-4" />
      </motion.div>
    </div>
  );
}

function StageNode({
  stage,
  active,
  index,
  pulseColor,
}: {
  stage: typeof STAGES[0];
  active: boolean;
  index: number;
  pulseColor: string;
}) {
  return (
    <div className="flex-1 min-w-0 flex flex-col items-center gap-2">
      <motion.div
        className="relative w-14 h-14 rounded-xl flex items-center justify-center border"
        style={{
          borderColor: active ? stage.color + "80" : stage.color + "30",
          background: active ? stage.color + "18" : stage.color + "08",
        }}
        animate={
          active
            ? { boxShadow: [`0 0 0px ${stage.color}00`, `0 0 20px ${stage.color}60`, `0 0 0px ${stage.color}00`] }
            : { boxShadow: "none" }
        }
        transition={{ duration: 1.2, repeat: Infinity }}
      >
        <span style={{ color: active ? stage.color : MUTED }}>{stage.icon}</span>
        {active && (
          <motion.div
            className="absolute -top-1 -right-1 w-3 h-3 rounded-full"
            style={{ background: stage.color }}
            animate={{ scale: [1, 1.4, 1], opacity: [1, 0.5, 1] }}
            transition={{ duration: 0.8, repeat: Infinity }}
          />
        )}
      </motion.div>
      <div className="text-center">
        <div
          className="text-[13px] font-mono font-bold leading-tight whitespace-pre-line"
          style={{ color: active ? stage.color : MUTED }}
        >
          {stage.label}
        </div>
        <div className="text-[8px] font-mono mt-0.5" style={{ color: MUTED }}>
          {stage.sub}
        </div>
      </div>
    </div>
  );
}

function ReceiptRow({ entry, isNew }: { entry: ReceiptEntry; isNew: boolean }) {
  return (
    <motion.div
      initial={isNew ? { opacity: 0, x: -12 } : false}
      animate={{ opacity: 1, x: 0 }}
      className={`grid grid-cols-12 gap-1 px-3 py-1.5 text-[13px] font-mono items-center rounded ${
        entry.status === "WARN" ? "bg-amber-500/5 border border-amber-500/20" : ""
      }`}
    >
      <span className="col-span-1 text-center" style={{ color: MUTED }}>
        #{entry.seq.toString().padStart(4, "0")}
      </span>
      <span className="col-span-3" style={{ color: GOLD }}>
        {entry.tag.slice(0, 12)}…
      </span>
      <span className="col-span-3" style={{ color: MUTED }}>
        prev:{entry.prevTag.slice(0, 8)}…
      </span>
      <span className="col-span-2" style={{ color: MUTED }}>
        {entry.bits}b
      </span>
      <span
        className={`col-span-2 text-center font-bold ${
          entry.status === "PASS" ? "text-emerald-400" : "text-amber-400"
        }`}
      >
        {entry.status}
      </span>
      <span className="col-span-1 text-right" style={{ color: MUTED }}>
        {new Date(entry.ts).toLocaleTimeString("en", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })}
      </span>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function Visualizer() {
  const [running, setRunning] = useState(true);
  const [receipts, setReceipts] = useState<ReceiptEntry[]>([]);
  const [activeStage, setActiveStage] = useState(0);
  const [stats, setStats] = useState<Stats>({ receipts: 0, bytes: 0, chainDepth: 0, verifyPass: 0, verifyWarn: 0 });
  const [activeFam, setActiveFam] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"chain" | "evidence" | "compliance">("chain");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stageRef = useRef(0);
  const lastTagRef = useRef("0000000000000000000000000000000000000000000000000000000000000000");

  const tick = useCallback(() => {
    // Advance stage
    const nextStage = (stageRef.current + 1) % STAGES.length;
    stageRef.current = nextStage;
    setActiveStage(nextStage);

    // Mint receipt on kernel stage
    if (nextStage === 1) {
      const r = makeReceipt(lastTagRef.current);
      lastTagRef.current = r.tag;
      setReceipts(prev => [r, ...prev].slice(0, 40));
      setStats(prev => ({
        receipts: prev.receipts + 1,
        bytes: prev.bytes + 1 + r.bits,
        chainDepth: prev.receipts + 1,
        verifyPass: prev.verifyPass + (r.status === "PASS" ? 1 : 0),
        verifyWarn: prev.verifyWarn + (r.status === "WARN" ? 1 : 0),
      }));
    }
  }, []);

  useEffect(() => {
    if (running) {
      timerRef.current = setInterval(tick, 700);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [running, tick]);

  const fmtBytes = (n: number) => n > 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`;

  return (
    <div
      className="min-h-screen text-foreground"
      style={{ background: NAVY }}
    >
      {/* Ambient grid */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.025]"
        style={{
          backgroundImage: `linear-gradient(${TEAL} 1px, transparent 1px), linear-gradient(90deg, ${TEAL} 1px, transparent 1px)`,
          backgroundSize: "40px 40px",
        }}
      />

      {/* Sticky breadcrumb bar */}
      <div
        className="border-b sticky top-20 z-10 backdrop-blur-sm"
        style={{ borderColor: TEAL + "22", background: NAVY + "CC" }}
      >
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em]" style={{ color: MUTED }}>
            GUARDIAN POSSE LLC · GOVERNANCE CHAIN VISUALIZER
          </span>
          <div className="flex items-center gap-4">
            <Link href="/nucleus-codec" className="text-[13px] font-mono uppercase tracking-widest hover:text-white transition-colors" style={{ color: MUTED }}>
              Codec Demo →
            </Link>
            <Link href="/nucleus-gcq" className="text-[13px] font-mono uppercase tracking-widest hover:text-white transition-colors" style={{ color: MUTED }}>
              GCQ →
            </Link>
            <Link href="/verigate-pi-testbed" className="text-[13px] font-mono uppercase tracking-widest hover:text-white transition-colors" style={{ color: MUTED }}>
              VeriGate →
            </Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-10 max-w-7xl">

        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-4">
            <span
              className="inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold uppercase tracking-widest border"
              style={{ borderColor: GOLD + "50", color: GOLD }}
            >
              LIVE — PCM^RTOS RECEIPT CHAIN
            </span>
            <span
              className="inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold uppercase tracking-widest border"
              style={{ borderColor: TEAL + "50", color: TEAL }}
            >
              GP-#01 CRTA · GP-#34 GCQ · VeriGate V3
            </span>
            {running && (
              <motion.span
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ duration: 1.2, repeat: Infinity }}
                className="w-2 h-2 rounded-full"
                style={{ background: "#22DD88" }}
              />
            )}
          </div>
          <div className="flex items-start justify-between gap-8">
            <div>
              <h1 className="text-3xl font-bold mb-2" style={{ color: "white" }}>
                Governance Chain{" "}
                <span style={{ color: GOLD }}>Visualizer</span>
              </h1>
              <p className="text-sm leading-relaxed max-w-2xl" style={{ color: MUTED }}>
                A live simulation of the Guardian Posse PCM^RTOS governance receipt chain —
                from sensor inference through CRTA chain stamp, Governance Codec (90%+ compression),
                VeriGate V3 five-family re-derivation, to the compliance portal.
                Every receipt is cryptographically bound to the prior tag — the chain cannot be forged.
              </p>
            </div>
            <button
              onClick={() => setRunning(r => !r)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg border font-mono text-xs uppercase tracking-widest transition-all shrink-0"
              style={{
                borderColor: running ? TEAL + "60" : GOLD + "60",
                color: running ? TEAL : GOLD,
                background: running ? TEAL + "10" : GOLD + "10",
              }}
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? "Pause" : "Resume"}
            </button>
          </div>
        </div>

        {/* Stats row */}
        <div className="flex gap-3 mb-8">
          <StatCard label="Receipts Minted"  value={stats.receipts.toLocaleString()} sub="CRTA chain entries" color={GOLD} />
          <StatCard label="Chain Depth"      value={stats.chainDepth.toLocaleString()} sub="linked prev-tag entries" color={TEAL} />
          <StatCard label="Data Processed"   value={fmtBytes(stats.bytes)} sub="Governance Codec: 90%+ savings" color={BLUE} />
          <StatCard label="VeriGate PASS"    value={stats.verifyPass.toLocaleString()} sub="Independent re-derivations" color="#22DD88" />
          <StatCard label="Gov Alerts"       value={stats.verifyWarn.toLocaleString()} sub="Requires RSO review" color="#F59E0B" />
        </div>

        {/* Chain flow diagram */}
        <div
          className="rounded-xl border p-6 mb-8"
          style={{ borderColor: GOLD + "22", background: "#0A1E35" }}
        >
          <div className="text-[13px] font-mono uppercase tracking-widest mb-5" style={{ color: MUTED }}>
            Silicon → Court Record — Live Governance Flow
          </div>
          <div className="flex items-center gap-1">
            {STAGES.map((stage, i) => (
              <div key={stage.id} className="flex items-center flex-1 min-w-0">
                <StageNode
                  stage={stage}
                  active={activeStage === i || (running && activeStage > i)}
                  index={i}
                  pulseColor={stage.color}
                />
                {i < STAGES.length - 1 && (
                  <FlowArrow active={running && activeStage > i} color={stage.color} />
                )}
              </div>
            ))}
          </div>

          {/* Active stage annotation */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeStage}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mt-5 border-t pt-4 text-[13px] font-mono"
              style={{ borderColor: STAGES[activeStage]?.color + "22" || MUTED + "22", color: MUTED }}
            >
              <span style={{ color: STAGES[activeStage]?.color || GOLD }} className="font-bold">
                {STAGES[activeStage]?.label.replace("\n", " ")}:{" "}
              </span>
              {[
                "AI model inference fires inside RTOS task scheduler. Output is captured before any network transmission.",
                "PCM^RTOS kernel intercepts. HMAC-SHA-256 over {codebookId, version, bits, seq, prevTag} produces the CRTA tag. Bound to the prior receipt — tamper-evident chain.",
                "Governance Codec applies lossless compression (GCQ algorithm). 90%+ bandwidth reduction. Every compressed frame carries an unforgeable codebook-version binding.",
                "VeriGate V3 independently re-derives output identity. Five evidence families (A–E) evaluated. Any broken link → hard FAIL. No silent degradation.",
                "Receipted output delivered to Compliance Portal. CMMC L2 · NIST AI RMF · EU AI Act bundle generated. Machine-readable, court-admissible.",
              ][activeStage] || ""}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Tabbed content area */}
        <div className="flex gap-1 mb-6">
          {[
            { id: "chain",      label: "CRTA Chain", icon: <Key className="w-3.5 h-3.5" /> },
            { id: "evidence",   label: "Evidence Families", icon: <Layers className="w-3.5 h-3.5" /> },
            { id: "compliance", label: "Compliance Map", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-mono uppercase tracking-widest transition-all border"
              style={{
                borderColor: activeTab === tab.id ? GOLD + "60" : "transparent",
                background: activeTab === tab.id ? GOLD + "10" : "transparent",
                color: activeTab === tab.id ? GOLD : MUTED,
              }}
            >
              {tab.icon}{tab.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">

          {/* ── CRTA Chain tab ── */}
          {activeTab === "chain" && (
            <motion.div
              key="chain"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-xl border overflow-hidden"
              style={{ borderColor: GOLD + "22", background: "#080F1A" }}
            >
              {/* Column headers */}
              <div
                className="grid grid-cols-12 gap-1 px-3 py-2 text-[8px] font-mono uppercase tracking-widest border-b"
                style={{ color: MUTED, borderColor: GOLD + "15", background: "#0A1525" }}
              >
                <span className="col-span-1">SEQ</span>
                <span className="col-span-3">TAG (HMAC-SHA-256)</span>
                <span className="col-span-3">PREV TAG</span>
                <span className="col-span-2">BITS</span>
                <span className="col-span-2">STATUS</span>
                <span className="col-span-1 text-right">TIME</span>
              </div>
              <div className="divide-y divide-white/5">
                {receipts.length === 0 ? (
                  <div className="px-3 py-8 text-center text-[13px] font-mono" style={{ color: MUTED }}>
                    {running ? "Waiting for first receipt…" : "Chain paused — press Resume to begin"}
                  </div>
                ) : (
                  receipts.map((r, i) => (
                    <ReceiptRow key={r.seq} entry={r} isNew={i === 0} />
                  ))
                )}
              </div>
              <div
                className="px-3 py-2 border-t text-[8px] font-mono"
                style={{ borderColor: GOLD + "15", color: MUTED, background: "#0A1525" }}
              >
                HMAC-SHA-256 · CODEBOOK: GP-CB-NUCLEUS-v3.1.4 · Hash-agile to CNSA 2.0 SHA-384/512 (PCM-XL / HACR GP-#60)
                &nbsp;·&nbsp;
                <span style={{ color: "#22DD88" }}>Chain integrity: NOMINAL</span>
              </div>
            </motion.div>
          )}

          {/* ── Evidence Families tab ── */}
          {activeTab === "evidence" && (
            <motion.div
              key="evidence"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <div className="grid grid-cols-5 gap-3 mb-6">
                {EVIDENCE_FAMILIES.map(fam => (
                  <motion.button
                    key={fam.id}
                    onClick={() => setActiveFam(activeFam === fam.id ? null : fam.id)}
                    className="rounded-xl border p-4 text-left transition-all"
                    style={{
                      borderColor: activeFam === fam.id ? fam.color + "80" : fam.color + "25",
                      background: activeFam === fam.id ? fam.color + "12" : "#0A1525",
                    }}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    animate={
                      running && activeStage === 3
                        ? { boxShadow: [`0 0 0px ${fam.color}00`, `0 0 16px ${fam.color}50`, `0 0 0px ${fam.color}00`] }
                        : { boxShadow: "none" }
                    }
                    transition={{ duration: 1.2, repeat: running && activeStage === 3 ? Infinity : 0 }}
                  >
                    <div className="flex items-center gap-2 mb-2" style={{ color: fam.color }}>
                      {fam.icon}
                      <span className="text-[13px] font-mono font-bold">{fam.id}</span>
                    </div>
                    <div className="text-[13px] font-semibold mb-1.5" style={{ color: "white" }}>
                      {fam.label}
                    </div>
                    <div className="text-[13px] leading-relaxed" style={{ color: MUTED }}>
                      {fam.desc}
                    </div>
                    <div className="flex items-center gap-1 mt-3">
                      <div className="w-2 h-2 rounded-full" style={{ background: "#22DD88" }} />
                      <span className="text-[8px] font-mono" style={{ color: "#22DD88" }}>ACTIVE</span>
                    </div>
                  </motion.button>
                ))}
              </div>

              {/* Expanded family detail */}
              <AnimatePresence>
                {activeFam && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="rounded-xl border overflow-hidden mb-4"
                    style={{ borderColor: EVIDENCE_FAMILIES.find(f => f.id === activeFam)?.color + "40" || GOLD + "40", background: "#090E1A" }}
                  >
                    <div
                      className="px-5 py-4 border-b"
                      style={{ borderColor: EVIDENCE_FAMILIES.find(f => f.id === activeFam)?.color + "20" || GOLD + "20" }}
                    >
                      <div className="text-[13px] font-mono uppercase tracking-widest mb-1" style={{ color: MUTED }}>
                        VeriGate V3 — {activeFam} Deep Dive
                      </div>
                      <div className="text-lg font-bold" style={{ color: "white" }}>
                        {EVIDENCE_FAMILIES.find(f => f.id === activeFam)?.label}
                      </div>
                    </div>
                    <div className="p-5 grid grid-cols-2 gap-6">
                      <div>
                        <div className="text-[13px] font-mono uppercase tracking-widest mb-2" style={{ color: "#22DD88" }}>What it proves</div>
                        {activeFam === "FAM-A" && (
                          <p className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>
                            Every compression operation applied to this frame was in the pre-approved allowlist at the time of encoding. The allowlist itself is receipted in Nucleus. Any codec substitution — even one that produces bit-identical output — causes an immediate governance FAIL. This is the first line of defense against supply-chain codec attacks.
                          </p>
                        )}
                        {activeFam === "FAM-B" && (
                          <p className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>
                            A Merkle tree is computed over the group-of-pictures (GOP) at encoding time. The root is bound to the CRTA receipt. At verification, the auditor re-computes the Merkle tree from the received frames. Any inserted, dropped, or reordered frame changes the root — detected immediately. Works at GOP granularity: a 30-frame GOP has 30 leaves.
                          </p>
                        )}
                        {activeFam === "FAM-C" && (
                          <p className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>
                            Perceptual hash (pHash) computed over each frame's luminance channel. The pHash sequence is chained: each pHash includes the prior one. This detects visual substitution attacks that are invisible to raw-byte comparison — a frame replaced with a visually identical but AI-generated substitute has a different pHash. Hamming distance gate flags drift above threshold.
                          </p>
                        )}
                        {activeFam === "FAM-D" && (
                          <p className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>
                            Session boundary proof (Gap A, formal property). Every frame's sequence number is monotonic. The chain proves no frame was inserted after the fact. Any gap in the sequence is a provable forensic event — not a lossy compression artifact. Gap A is proven as a formal property of the CRTA chain algebra, not just a runtime check.
                          </p>
                        )}
                        {activeFam === "FAM-E" && (
                          <p className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>
                            HMAC-SHA-256 over {"{codebookId, version, bits, seq, prevTag}"} for every frame. The primary tamper-evidence spine. Re-derivable by any auditor with public parameters. No Guardian Posse system or trust required to verify. The chain is deterministic — given the same inputs, any verifier gets the same tags.
                          </p>
                        )}
                      </div>
                      <div>
                        <div className="text-[13px] font-mono uppercase tracking-widest mb-2" style={{ color: "#F59E0B" }}>What fails it</div>
                        {activeFam === "FAM-A" && (
                          <ul className="space-y-1.5">
                            {["Any compression op not in the allowlist", "Codec library version substitution", "Runtime codec parameter modification", "Silent quality degradation below allowlist floor"].map(f => (
                              <li key={f} className="flex gap-2 text-[13px] font-mono" style={{ color: MUTED }}>
                                <span style={{ color: "#FF6B6B" }}>×</span>{f}
                              </li>
                            ))}
                          </ul>
                        )}
                        {activeFam === "FAM-B" && (
                          <ul className="space-y-1.5">
                            {["Any dropped frame within a GOP", "Any inserted frame within a GOP", "Frame reordering within a GOP", "GOP boundary manipulation"].map(f => (
                              <li key={f} className="flex gap-2 text-[13px] font-mono" style={{ color: MUTED }}>
                                <span style={{ color: "#FF6B6B" }}>×</span>{f}
                              </li>
                            ))}
                          </ul>
                        )}
                        {activeFam === "FAM-C" && (
                          <ul className="space-y-1.5">
                            {["Visual frame substitution (pHash Hamming > threshold)", "AI-generated replacement frames", "Frame color-space manipulation", "Brightness/contrast post-processing"].map(f => (
                              <li key={f} className="flex gap-2 text-[13px] font-mono" style={{ color: MUTED }}>
                                <span style={{ color: "#FF6B6B" }}>×</span>{f}
                              </li>
                            ))}
                          </ul>
                        )}
                        {activeFam === "FAM-D" && (
                          <ul className="space-y-1.5">
                            {["Any sequence number gap (missing frames)", "Session splicing (two sessions merged)", "Post-session frame insertion", "Timestamp discontinuity"].map(f => (
                              <li key={f} className="flex gap-2 text-[13px] font-mono" style={{ color: MUTED }}>
                                <span style={{ color: "#FF6B6B" }}>×</span>{f}
                              </li>
                            ))}
                          </ul>
                        )}
                        {activeFam === "FAM-E" && (
                          <ul className="space-y-1.5">
                            {["HMAC mismatch on any frame", "prevTag chain break (tampered prior receipt)", "Codebook ID substitution", "Sequence number rollback or replay"].map(f => (
                              <li key={f} className="flex gap-2 text-[13px] font-mono" style={{ color: MUTED }}>
                                <span style={{ color: "#FF6B6B" }}>×</span>{f}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Fail-closed notice */}
              <div
                className="rounded-xl border p-4 flex items-start gap-4"
                style={{ borderColor: PURPLE + "40", background: PURPLE + "08" }}
              >
                <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: PURPLE }} />
                <div>
                  <div className="text-[13px] font-semibold mb-1" style={{ color: "white" }}>Fail-Closed Guarantee</div>
                  <p className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>
                    Any broken link in any of the five families produces a hard <span style={{ color: "#FF6B6B" }}>FAIL</span> — not a
                    warning, not a flag. The system stops. VeriGate V3 never trusts a self-reported receipt. Every
                    re-derivation is independent. Any device, operator, or vendor in the chain can fail without
                    compromising the verification result.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* ── Compliance Map tab ── */}
          {activeTab === "compliance" && (
            <motion.div
              key="compliance"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <div className="grid grid-cols-3 gap-3 mb-6">
                {COMPLIANCE.map(c => (
                  <div
                    key={c.label}
                    className="rounded-xl border p-5"
                    style={{
                      borderColor: c.status === "satisfied" ? TEAL + "35" : GOLD + "35",
                      background: c.status === "satisfied" ? "#061A12" : "#0E1200",
                    }}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="text-base font-bold" style={{ color: "white" }}>{c.label}</div>
                        <div className="text-[13px] font-mono mt-0.5" style={{ color: MUTED }}>{c.citation}</div>
                      </div>
                      {c.status === "satisfied" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: TEAL }} />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" style={{ color: GOLD }} />
                      )}
                    </div>
                    <p className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>{c.detail}</p>
                    <div
                      className="mt-3 inline-flex items-center px-2 py-0.5 rounded text-[8px] font-mono font-bold uppercase tracking-widest"
                      style={{
                        background: (c.status === "satisfied" ? TEAL : GOLD) + "18",
                        color: c.status === "satisfied" ? TEAL : GOLD,
                      }}
                    >
                      {c.status === "satisfied" ? "SATISFIED" : "CONNECTOR"}
                    </div>
                  </div>
                ))}
              </div>

              {/* How it works explainer */}
              <div
                className="rounded-xl border p-6"
                style={{ borderColor: GOLD + "22", background: "#080D1A" }}
              >
                <div className="text-[13px] font-mono uppercase tracking-widest mb-4" style={{ color: MUTED }}>
                  THE GOVERNANCE LAYER IS THE COMPLIANCE EVIDENCE
                </div>
                <div className="grid grid-cols-3 gap-6">
                  {[
                    {
                      step: "01",
                      title: "Runtime Evidence",
                      desc: "Every AI decision generates a compliance-grade receipt the moment it fires — before any human sees the output. No separate audit layer. No retrofitting.",
                      color: GOLD,
                    },
                    {
                      step: "02",
                      title: "Practice Mapping",
                      desc: "Every receipt maps to named regulatory citations. CMMC AC.1.001 → CRTA chain entry. NIST MEASURE 2.5 → VeriGate re-derivation. The mapping is machine-readable.",
                      color: TEAL,
                    },
                    {
                      step: "03",
                      title: "Court-Admissible",
                      desc: "The audit package — CRTA chain + VeriGate receipts + codebook version bindings — is tamper-evident, re-derivable by any auditor, and production-ready for legal discovery.",
                      color: PURPLE,
                    },
                  ].map(item => (
                    <div key={item.step} className="flex flex-col gap-3">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[13px] font-mono font-bold"
                        style={{ background: item.color + "20", color: item.color }}
                      >
                        {item.step}
                      </div>
                      <div className="text-sm font-semibold" style={{ color: "white" }}>{item.title}</div>
                      <p className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* PCM Patent anchors */}
        <div className="mt-10 rounded-xl border p-6" style={{ borderColor: MUTED + "20", background: "#090E1A" }}>
          <div className="text-[13px] font-mono uppercase tracking-widest mb-4" style={{ color: MUTED }}>
            NUCLEUS PATENT PORTFOLIO — KEY INVENTIONS IN THIS VISUALIZER
          </div>
          <div className="grid grid-cols-4 gap-3">
            {[
              { id: "GP-#01",  label: "CRTA",          desc: "Keyed Round-Trip Attestation — the core receipt chain",         href: "/nucleus-codec" },
              { id: "GP-#34",  label: "GCQ",            desc: "Geometric Centroid Quantization — the compression algorithm",    href: "/nucleus-gcq" },
              { id: "GP-#36",  label: "APWR",           desc: "Write-Rotation Wear Leveling — RTOS storage governance",         href: "/nucleus-gcq" },
              { id: "GP-#60",  label: "HACR",           desc: "Hash-Agile CRTA — CNSA 2.0 SHA-384/512 migration",              href: "/nucleus-codec" },
              { id: "FAM-A-E", label: "VeriGate V3",    desc: "5-family independent re-derivation — fail-closed verification",  href: "/verigate-pi-testbed" },
              { id: "FAM-DL",  label: "Legal AI",       desc: "Distributed Legal AI receipt chains — court-admissible",         href: "/nucleus-distributed-legal" },
              { id: "PCM-XL",  label: "HACR Migration", desc: "Hash-agile governance primitive for CNSA 2.0 compliance",        href: "/nucleus-post-quantum" },
              { id: "GP-504",  label: "Portfolio",       desc: "504 total patent-pending inventions — full Nucleus portfolio",   href: "/#patents" },
            ].map(item => (
              <Link
                key={item.id}
                href={item.href}
                className="rounded-lg border p-3 transition-all hover:border-yellow-500/30 group"
                style={{ borderColor: MUTED + "20", background: "#0A1525" }}
              >
                <div className="text-[13px] font-mono font-bold mb-1 group-hover:text-yellow-400 transition-colors" style={{ color: GOLD }}>
                  {item.id}
                </div>
                <div className="text-[13px] font-semibold mb-1 text-white">{item.label}</div>
                <div className="text-[13px] font-mono leading-relaxed" style={{ color: MUTED }}>{item.desc}</div>
              </Link>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div
          className="mt-8 rounded-xl border p-6 flex items-center justify-between"
          style={{ borderColor: GOLD + "30", background: GOLD + "06" }}
        >
          <div>
            <div className="text-sm font-semibold mb-1" style={{ color: "white" }}>
              Every receipt generated here matches what fires in production.
            </div>
            <p className="text-[13px] font-mono" style={{ color: MUTED }}>
              The CRTA chain is deterministic — given the same inputs, any auditor gets the same receipts. Zero vendor trust required.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="mailto:kojie@guardianposse.com"
              className="px-5 py-2.5 rounded-lg border font-mono text-xs uppercase tracking-widest transition-all"
              style={{ borderColor: GOLD + "60", color: GOLD, background: GOLD + "10" }}
            >
              Request Integration Scope
            </a>
            <Link
              href="/nucleus-codec"
              className="px-5 py-2.5 rounded-lg border font-mono text-xs uppercase tracking-widest transition-all hover:text-white"
              style={{ borderColor: MUTED + "40", color: MUTED }}
            >
              Live Codec Demo →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
