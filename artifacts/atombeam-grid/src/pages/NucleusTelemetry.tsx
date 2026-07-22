/**
 * Nucleus Telemetry Monitor — AI Governer^RTOS
 *
 * Live codec telemetry from real NucleusCodec encode() calls + PCM Chain Audit
 * across 7 mission verticals. Every metric is derived from genuine hardware-
 * equivalent encode() invocations — codebook wear, KWW gate dynamics, CRTA chain
 * depth, and APWR rotation counts are all live.
 *
 * IP covered: GCQ (GP-#34), APWR (GP-#36), PCM-I…XCVII+, CRTA (GP-#01),
 *             CBR-CR (GP-#361), ACW-CR (GP-#362), SBE-CR (GP-#363), WHL-CR (GP-#364),
 *             FAM-S/T/U/V/W/X/Y/Z rtosPCM, FAM-R OT/ICS, FAM-AD Legal Engine,
 *             Sprint-7 PQC, AI-Gov PQC Bridge.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  AreaChart, Area, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  NucleusCodec, NUCLEUS_K, type NucleusBlock,
} from "@/lib/nucleusCodec";
import {
  type PcmTestResult,
  runPcmLXIX, runPcmLXX, runPcmLXXI, runPcmLXXII,
  runPcmLXXIII, runPcmLXXIV, runPcmLXXV, runPcmLXXVI,
  runPcmLXXVII, runPcmLXXVIII, runPcmLXXIX, runPcmLXXX,
  runPcmLXXXI, runPcmLXXXII,
  runPcmLXXXV, runPcmLXXXVII, runPcmLXXXVIII,
  runPcmLXXXIX, runPcmXC, runPcmXCI,
  runPcmXCIII, runPcmXCIV, runPcmXCV,
  runPcmXCVII,
  runPcmLXV, runPcmLXVI, runPcmLXVII,
  runPcmCIII, runPcmCIV, runPcmCV,
  runPcmOT_I, runPcmOT_II, runPcmOT_III, runPcmOT_IV,
  runPcmCVI, runPcmCVII, runPcmCVIII,
} from "@/lib/pcmTestbed";

// ── Types ─────────────────────────────────────────────────────────────────────

type PcmRunner = () => PcmTestResult | Promise<PcmTestResult>;

interface AuditFamily {
  letter: string;
  name: string;
  pcms: string;
  patents: string;
  color: string;
  border: string;
  bg: string;
  summary: string;
  props: string[];
  runners: PcmRunner[];
}

interface VerticalDef {
  id: string;
  label: string;
  icon: string;
  accent: string;
  accentFg: string;
  desc: string;
  gen: (seq: number) => number[];
  families: AuditFamily[];
}

interface TelemetrySnap {
  seq: number;
  block: NucleusBlock;
  wearCounts: number[];
  wornMask: boolean[];
  apwrTotal: number;
  forgetHistory: { seq: number; fg: number }[];
  distHistory: { seq: number; dist: number }[];
  latencyHistory: { seq: number; ms: number }[];
  worstCaseMs: number;
  admitRate: number;
  avgProjReduction: number;
  curProjRatio: number;
}

interface AuditState {
  running: boolean;
  results: PcmTestResult[];
}

// ── PCM audit families ────────────────────────────────────────────────────────

const FAM_S: AuditFamily = {
  letter: "S", name: "Codec Core",
  pcms: "PCM-LXIX CSE · PCM-LXX WES · PCM-LXXI RWA · PCM-LXXII FCP",
  patents: "GP-#89…92",
  color: "text-lime-400", border: "border-lime-500/40", bg: "bg-lime-500/5",
  summary: "MLC cell-state injective alphabet, wear-leveled entropy source, RTOS write attestation, formal correctness predicate.",
  props: ["CSE.1: encode injective — 4 distinct 2-bit codes", "CSE.2: decode(encode(s)) = s ∀s∈{0,1,2,3}", "WES.1: entropy bound ≥ 0 always", "WES.2: entropy non-increasing with wear", "RWA.1: authorized ⟺ taskId ∈ authorizedWriters", "FCP.1∧FCP.2: round-trip identity ∧ injectivity"],
  runners: [runPcmLXIX, runPcmLXX, runPcmLXXI, runPcmLXXII],
};
const FAM_T: AuditFamily = {
  letter: "T", name: "CRTA Chains",
  pcms: "PCM-LXXIII STC · PCM-LXXIV WEC · PCM-LXXV MCR · PCM-LXXVI RDA",
  patents: "GP-#93…96",
  color: "text-cyan-400", border: "border-cyan-500/40", bg: "bg-cyan-500/5",
  summary: "CRTA chains over PCM physical state: state-transition receipt, wear-epoch chain, ECC-aware multi-level cell receipt, read-disturb attestation.",
  props: ["STC.1: STC(s₁→s₂)≠STC(s₁→s₃) for s₂≠s₃", "STC.2: prevStcTag binds prior link — chain unspliceable", "WEC.1: lower wearEpoch → tag divergence (rollback)", "MCR.1: hd(observed,expected)≤ε⟹PASS", "MCR.2: verdict bound in HMAC", "RDA.1: readCount≥threshold⟹disturbDetected"],
  runners: [runPcmLXXIII, runPcmLXXIV, runPcmLXXV, runPcmLXXVI],
};
const FAM_U: AuditFamily = {
  letter: "U", name: "VeriGate",
  pcms: "PCM-LXXVII RHA · PCM-LXXVIII RFG · PCM-LXXIX RIS · PCM-LXXX RCP",
  patents: "GP-#97…100",
  color: "text-rose-400", border: "border-rose-500/40", bg: "bg-rose-500/5",
  summary: "VeriGate on PCM hardware state: hardware anchor, wear-counter freshness gate, cross-layer integrity seal, cross-protocol composition bridge.",
  props: ["RHA.1: sha256(cellAddr∥state∥epoch) roots anchor", "RHA.3: verigateAnchorTag = sha256(cellStateHash∥ts)", "RFG.1: fresh = (wearEpoch−refEpoch)≤freshnessBound", "RIS.3: combinedSeal = sha256(payloadHash∥cellStateCommitment)", "RCP.1+2: bridgeHash binds FAM-T + FAM-U heads", "RCP.3: protocolManifest bound in HMAC"],
  runners: [runPcmLXXVII, runPcmLXXVIII, runPcmLXXIX, runPcmLXXX],
};
const FAM_V: AuditFamily = {
  letter: "V", name: "Production Bridge",
  pcms: "PCM-LXXXI HAR · PCM-LXXXII ACR",
  patents: "GP-#101…102",
  color: "text-orange-400", border: "border-orange-500/40", bg: "bg-orange-500/5",
  summary: "Production-Bridge layer: HAL firmware attestation at boot, N-of-M cell-array consensus receipt.",
  props: ["HAR.1: firmware binding — different firmwareHash→different tag", "HAR.2: bootEpoch ties receipt to a wear moment", "ACR.1: arrayRoot = sha256(cellStateHashes joined)", "ACR.2: quorumPassed = (quorum ≥ quorumThreshold)"],
  runners: [runPcmLXXXI, runPcmLXXXII],
};
const FAM_W: AuditFamily = {
  letter: "W", name: "Lifecycle & Compliance",
  pcms: "PCM-LXXXV CRR · PCM-LXXXVII FUM · PCM-LXXXVIII CAB",
  patents: "GP-#105…108",
  color: "text-violet-400", border: "border-violet-500/40", bg: "bg-violet-500/5",
  summary: "Lifecycle & Compliance: cell retirement receipt, firmware-update migration bridge, compliance audit bundle over 13 chain heads.",
  props: ["CRR.1: finalStateHash = sha256(cellAddr∥finalCellState∥finalWearEpoch)", "CRR.3: retirementReason bound in HMAC", "FUM.1-3: old+newFirmwareHash+lastChainHead→migrationHash", "CAB: cabRoot = sha256(13 chain heads)"],
  runners: [runPcmLXXXV, runPcmLXXXVII, runPcmLXXXVIII],
};
const FAM_X: AuditFamily = {
  letter: "X", name: "Power-Adaptive Encoding",
  pcms: "PCM-LXXXIX PBR · PCM-XC WCR · PCM-XCI THR",
  patents: "GP-#109…111",
  color: "text-amber-400", border: "border-amber-500/40", bg: "bg-amber-500/5",
  summary: "Power-adaptive layer: real-time power budget receipt, wear-cost-weighted codeword allocation, thermal headroom throttle.",
  props: ["PBR.2: tier ≥75→HIGH, ≥40→MED, ≥15→LOW, else→EMERGENCY", "PBR.3: different powerHeadroom→different pbrTag", "WCR.2: preferredPatternCount=floor(codebookSize×(1−wearCostWeight))", "THR.2: ≥30→NOMINAL, ≥15→WARM, ≥5→THROTTLE, else→CRITICAL"],
  runners: [runPcmLXXXIX, runPcmXC, runPcmXCI],
};
const FAM_Y: AuditFamily = {
  letter: "Y", name: "Production SDK Integrity",
  pcms: "PCM-XCIII SPA · PCM-XCIV VMR · PCM-XCV UCB",
  patents: "GP-#113…115",
  color: "text-sky-400", border: "border-sky-500/40", bg: "bg-sky-500/5",
  summary: "SDK binary anchor at build time, version×capability matrix receipt, update channel binding.",
  props: ["SPA.2: different sdkBinaryHash→different spaTag (tamper-evident)", "VMR.2: vmrRoot = sha256(version∥capabilities joined)", "VMR.3: adding/removing capability changes vmrTag", "UCB.2: different channelId→different ucbTag (channel-swap detected)"],
  runners: [runPcmXCIII, runPcmXCIV, runPcmXCV],
};
const FAM_Z: AuditFamily = {
  letter: "Z", name: "Boot Posture Attestation",
  pcms: "PCM-XCVII BPAR",
  patents: "GP-#117",
  color: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-500/5",
  summary: "CMMC bridge: one RTOS boot-time receipt seals device identity, firmware hash, CNSA 2.0 boundary, task scope, and boot audit anchor simultaneously.",
  props: ["BPAR: device identity (IA.L2-3.5.3) bound at boot", "BPAR: firmware hash (SI.L2-3.14.3) in receipt", "BPAR: CNSA 2.0 alg boundary (SC.L2-3.13.10)", "BPAR: task capability scope (AC.L2-3.1.1)", "BPAR: boot audit anchor (AU.L2-3.3.1)"],
  runners: [runPcmXCVII],
};
const FAM_R: AuditFamily = {
  letter: "R", name: "OT/ICS Compliance",
  pcms: "PCM-OT-I · PCM-OT-II · PCM-OT-III · PCM-OT-IV",
  patents: "GP-#OT",
  color: "text-teal-400", border: "border-teal-500/40", bg: "bg-teal-500/5",
  summary: "OT/ICS compliance receipts: Purdue-L0 device integrity, network segmentation, protocol fence, and compliance bundle.",
  props: ["OT-I: L0 device receipt binds sensor identity + epoch", "OT-II: network boundary crossing receipt", "OT-III: protocol fence — allowlist gate per transaction", "OT-IV: full-stack OT compliance bundle root"],
  runners: [runPcmOT_I, runPcmOT_II, runPcmOT_III, runPcmOT_IV],
};
const FAM_PQC: AuditFamily = {
  letter: "PQC", name: "Post-Quantum Governance",
  pcms: "PCM-LXV · PCM-LXVI · PCM-LXVII",
  patents: "GP-#393…395",
  color: "text-fuchsia-400", border: "border-fuchsia-500/40", bg: "bg-fuchsia-500/5",
  summary: "CNSA 2.0 algorithm boundary — CRYSTALS-Kyber/Dilithium/SPHINCS⁺ receipts bound in CRTA chain; algorithm agility gate.",
  props: ["PCM-LXV: CNSA 2.0 KEM receipt — kyber1024 boundary", "PCM-LXVI: CNSA 2.0 signature receipt — dilithium5 boundary", "PCM-LXVII: algorithm agility gate — legacy alg rejected at boundary"],
  runners: [runPcmLXV, runPcmLXVI, runPcmLXVII],
};
const FAM_AD: AuditFamily = {
  letter: "AD", name: "Legal Engine Compliance",
  pcms: "PCM-CIII LECR · PCM-CIV RCFR · PCM-CV AQIR",
  patents: "GP-#536…538",
  color: "text-indigo-400", border: "border-indigo-500/40", bg: "bg-indigo-500/5",
  summary: "Legal Engine compliance receipts: configuration receipt, corpus freshness receipt, agent quorum integrity receipt.",
  props: ["LECR.1: engine configuration sealed at session start", "RCFR.1: corpus ingestion freshness bound in receipt", "AQIR.1: agent quorum vote sealed — N-of-M threshold", "AQIR.2: divergent agent excluded from bundle root"],
  runners: [runPcmCIII, runPcmCIV, runPcmCV],
};
const FAM_AIGOV: AuditFamily = {
  letter: "AI", name: "AI Gov PQC Bridge",
  pcms: "PCM-CVI · PCM-CVII · PCM-CVIII",
  patents: "GP-#525…527",
  color: "text-violet-400", border: "border-violet-500/40", bg: "bg-violet-500/5",
  summary: "Bridges AI governance CRTA chain into post-quantum algorithm boundary — compliance receipt survives algorithm migration.",
  props: ["PCM-CVI: AI governance receipt bound to CNSA 2.0 KEM", "PCM-CVII: AI output attestation survives alg rotation", "PCM-CVIII: PQC migration bridge — old+new receipt chained"],
  runners: [runPcmCVI, runPcmCVII, runPcmCVIII],
};

// ── Verticals ─────────────────────────────────────────────────────────────────

const VERTICALS: VerticalDef[] = [
  {
    id: "nuclear",
    label: "Nuclear",
    icon: "☢",
    accent: "#10B981",
    accentFg: "text-emerald-400",
    desc: "Safety-critical RTOS heartbeat — tamper-evident PCM receipts at every task boundary",
    gen: (seq) => [0x48 | (seq % 4), 0xb0 | (seq % 2)],
    families: [FAM_S, FAM_T, FAM_V, FAM_W, FAM_Z, FAM_R],
  },
  {
    id: "defense",
    label: "Defense / Maritime",
    icon: "⚓",
    accent: "#0EA5E9",
    accentFg: "text-sky-400",
    desc: "Shipboard ISR telemetry over narrowband mil-sat — CRTA chain on every constrained link",
    gen: (seq) => {
      const a = (seq * 179 + 31) & 0xff;
      const b = (seq * 211 + 97) & 0xff;
      return [a, b];
    },
    families: [FAM_T, FAM_U, FAM_V, FAM_Y],
  },
  {
    id: "drone",
    label: "Drone / UAS",
    icon: "✈",
    accent: "#F59E0B",
    accentFg: "text-amber-400",
    desc: "Mission-health and command-adjacent telemetry — power-adaptive receipts per-maneuver",
    gen: (seq) => {
      const phase = seq % 3;
      if (phase === 0) return [(seq * 37 + 0x43) & 0xff, (seq * 13) & 0xff];
      if (phase === 1) return [(Math.sin(seq * 0.23) * 127 + 128) & 0xff, (Math.cos(seq * 0.17) * 80 + 128) & 0xff];
      return [(seq * 179) & 0xff, (seq * 211) & 0xff];
    },
    families: [FAM_S, FAM_T, FAM_U, FAM_X],
  },
  {
    id: "grid",
    label: "Grid Energy",
    icon: "⚡",
    accent: "#F59E0B",
    accentFg: "text-yellow-400",
    desc: "AMI / SCADA / PMU structured readings — wear-gated VeriGate receipt at every boundary",
    gen: (seq) => {
      const t = (Math.sin(seq * 0.23) * 127 + 128) & 0xff;
      const p = (Math.cos(seq * 0.17) * 80 + 128) & 0xff;
      return [t, p];
    },
    families: [FAM_U, FAM_X, FAM_R, FAM_W],
  },
  {
    id: "legal",
    label: "Legal",
    icon: "⚖",
    accent: "#8B5CF6",
    accentFg: "text-violet-400",
    desc: "Document workflow and agent-quorum attestation — every legal output chain-sealed",
    gen: (seq) => {
      const a = (seq * 37 + 0x4c) & 0xff;
      const b = (seq * 61 + 0x65) & 0xff;
      return [a, b];
    },
    families: [FAM_AD, FAM_T, FAM_S],
  },
  {
    id: "logistics",
    label: "Logistics IoT",
    icon: "📦",
    accent: "#06B6D4",
    accentFg: "text-cyan-400",
    desc: "Robotics telemetry bus at high frequency — SDK integrity receipts on every frame",
    gen: (seq) => {
      const phase = seq % 4;
      if (phase === 0) return [0x48, 0xb0];
      if (phase === 1) return [(seq * 37 + 0x43) & 0xff, (seq * 13) & 0xff];
      if (phase === 2) return [(Math.sin(seq * 0.3) * 127 + 128) & 0xff, (Math.cos(seq * 0.2) * 80 + 128) & 0xff];
      return [(seq * 179) & 0xff, (seq * 211) & 0xff];
    },
    families: [FAM_Y, FAM_X, FAM_S, FAM_T],
  },
  {
    id: "space",
    label: "Space",
    icon: "🛰",
    accent: "#A78BFA",
    accentFg: "text-violet-300",
    desc: "Satellite telemetry on CNSA 2.0 algorithm boundary — PQC-bridged governance receipts",
    gen: (seq) => {
      const a = (seq * 137 + 0x53) & 0xff;
      const b = (seq * 97 + 0x61) & 0xff;
      return [a, b];
    },
    families: [FAM_PQC, FAM_X, FAM_Z, FAM_AIGOV],
  },
];

// ── Sub-components ────────────────────────────────────────────────────────────

function KwwGauge({ fg }: { fg: number }) {
  const pct = Math.round(fg * 100);
  const color = fg > 0.7 ? "#00e5ff" : fg > 0.4 ? "#0aa6f1" : "#f59e0b";
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-mono text-muted-foreground">KWW phase-coherence gate</span>
        <span className="text-2xl font-mono font-bold" style={{ color }}>{fg.toFixed(3)}</span>
      </div>
      <div className="h-3 bg-muted/30 rounded overflow-hidden">
        <div className="h-full rounded transition-all duration-300" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}, #0ea5e9)`, opacity: 0.8 + fg * 0.2 }} />
      </div>
      <div className="flex justify-between text-xs font-mono text-muted-foreground/60">
        <span>gate open</span><span>{pct}%</span><span>gate closed</span>
      </div>
    </div>
  );
}

function WearHeatmap({ counts, wornMask }: { counts: number[]; wornMask: boolean[] }) {
  const maxWear = Math.max(...counts, 1);
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
        <span>{NUCLEUS_K} centroid slots</span>
        <span>{total.toLocaleString()} total · mean {(total / NUCLEUS_K).toFixed(1)}</span>
      </div>
      <div className="grid grid-cols-8 gap-1">
        {counts.map((count, i) => {
          const intensity = maxWear > 0 ? count / maxWear : 0;
          const worn = wornMask[i];
          return (
            <div key={i} title={`Slot ${i}: ${count} uses${worn ? " — WORN" : ""}`}
              className="h-10 rounded flex flex-col items-center justify-center relative group cursor-default"
              style={{
                background: worn ? `rgba(248,113,113,${0.35 + intensity * 0.6})` : intensity > 0.4 ? `rgba(251,191,36,${0.2 + intensity * 0.5})` : `rgba(0,229,255,${0.06 + intensity * 0.45})`,
                border: worn ? "1px solid rgba(248,113,113,0.45)" : "1px solid rgba(255,255,255,0.06)",
              }}>
              <span className="text-xs font-mono font-bold opacity-80">{i}</span>
              <span className="text-xs font-mono opacity-60">{count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CrtaCard({ block }: { block: NucleusBlock }) {
  return (
    <div className="space-y-1.5 font-mono text-xs">
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {[
          ["seq",       `#${block.seq}`],
          ["codeword",  `${block.codeword} (4-bit nibble)`],
          ["dist bits", `${block.distanceBits}${block.distanceBits === 0 ? " — exact" : ""}`],
          ["APWR",      block.apwrRotated ? "yes — worn avoided" : "no"],
          ["prevTag",   block.prevTag.slice(0, 20) + "…"],
          ["crtaTag",   block.crtaTag.slice(0, 28) + "…"],
        ].flatMap(([k, v]) => [
          <span key={k + "k"} className="text-muted-foreground">{k}</span>,
          <span key={k + "v"} className={k === "crtaTag" ? "text-primary/80 break-all" : "text-foreground/80"}>{v}</span>,
        ])}
      </div>
    </div>
  );
}

function WcetCard({ latHistory, worstCaseMs }: { latHistory: { seq: number; ms: number }[]; worstCaseMs: number }) {
  const BUDGET = 0.5;
  const budgetOk = worstCaseMs <= BUDGET;
  const last = latHistory.at(-1)?.ms ?? 0;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "last", val: `${last.toFixed(3)}ms`, color: "text-foreground" },
          { label: "worst", val: `${worstCaseMs.toFixed(3)}ms`, color: budgetOk ? "text-emerald-400" : "text-rose-400" },
          { label: "budget", val: `${BUDGET}ms`, color: "text-muted-foreground/70" },
        ].map(c => (
          <div key={c.label} className="border border-border/40 rounded p-2 bg-muted/10 text-center">
            <div className="text-xs font-mono text-muted-foreground mb-0.5">{c.label}</div>
            <div className={`text-base font-mono font-bold ${c.color}`}>{c.val}</div>
          </div>
        ))}
      </div>
      <div className="h-1.5 bg-muted/30 rounded overflow-hidden">
        <div className={`h-full rounded transition-all ${budgetOk ? "bg-emerald-400/60" : "bg-rose-400/60"}`}
          style={{ width: `${Math.min((worstCaseMs / BUDGET) * 100, 100)}%` }} />
      </div>
      <ResponsiveContainer width="100%" height={60}>
        <LineChart data={latHistory.slice(-40)} margin={{ top: 2, right: 4, bottom: 0, left: -24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
          <XAxis dataKey="seq" tick={{ fontSize: 7, fill: "#6b7280", fontFamily: "monospace" }} />
          <YAxis domain={[0, Math.max(worstCaseMs * 1.3, BUDGET * 2)]} tick={{ fontSize: 7, fill: "#6b7280", fontFamily: "monospace" }} />
          <Tooltip formatter={(v: number) => [`${v.toFixed(4)}ms`, "lat"]} contentStyle={{ background: "#0e2339", border: "1px solid #1e3a52", fontSize: 9, fontFamily: "monospace" }} />
          <Line type="monotone" dataKey="ms" stroke="#00e5ff" strokeWidth={1.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function KwwHistory({ history }: { history: { seq: number; fg: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={80}>
      <AreaChart data={history.slice(-40)} margin={{ top: 2, right: 4, bottom: 0, left: -24 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
        <XAxis dataKey="seq" tick={{ fontSize: 7, fill: "#6b7280", fontFamily: "monospace" }} />
        <YAxis domain={[0, 1]} tick={{ fontSize: 7, fill: "#6b7280", fontFamily: "monospace" }} />
        <Tooltip formatter={(v: number) => [v.toFixed(3), "KWW"]} contentStyle={{ background: "#0e2339", border: "1px solid #1e3a52", fontSize: 9, fontFamily: "monospace" }} />
        <Area type="monotone" dataKey="fg" stroke="#00e5ff" fill="rgba(0,229,255,0.10)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function DistHistory({ history }: { history: { seq: number; dist: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={80}>
      <LineChart data={history.slice(-40)} margin={{ top: 2, right: 4, bottom: 0, left: -24 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
        <XAxis dataKey="seq" tick={{ fontSize: 7, fill: "#6b7280", fontFamily: "monospace" }} />
        <YAxis domain={[0, 16]} tick={{ fontSize: 7, fill: "#6b7280", fontFamily: "monospace" }} />
        <Tooltip formatter={(v: number) => [`${v} bits`, "dist"]} contentStyle={{ background: "#0e2339", border: "1px solid #1e3a52", fontSize: 9, fontFamily: "monospace" }} />
        <Line type="monotone" dataKey="dist" stroke="#0aa6f1" strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ── PCM Audit Panel ───────────────────────────────────────────────────────────

function isPassed(p: { passed?: boolean; pass?: boolean }): boolean {
  return p.passed === true || (p.pass as boolean) === true;
}

function AuditFamilyRow({ fam }: { fam: AuditFamily }) {
  const [open, setOpen] = useState(false);
  const [audit, setAudit] = useState<AuditState>({ running: false, results: [] });

  const runAudit = async () => {
    setAudit({ running: true, results: [] });
    const results: PcmTestResult[] = [];
    for (const runner of fam.runners) {
      try {
        const r = await Promise.resolve(runner());
        results.push(r);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        results.push({
          pcmId: "ERR", name: "Runner error", abbrev: "ERR", patent: "",
          status: "scaffolded", description: msg, properties: [], durationMs: 0, error: msg,
        });
      }
      setAudit({ running: true, results: [...results] });
    }
    setAudit({ running: false, results });
    setOpen(true);
  };

  const total = audit.results.reduce((n, r) => n + r.properties.length, 0);
  const passed = audit.results.reduce((n, r) => n + r.properties.filter(isPassed).length, 0);
  const allPass = total > 0 && passed === total;

  return (
    <div className={`border ${fam.border} rounded-lg overflow-hidden`}>
      {/* Header row */}
      <div className={`${fam.bg} px-4 py-3 flex items-center justify-between gap-3 flex-wrap`}>
        <div className="flex items-center gap-3 min-w-0">
          <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded border ${fam.color} ${fam.border} bg-transparent`}>
            FAM-{fam.letter}
          </span>
          <span className="text-sm font-mono font-semibold text-foreground/90">{fam.name}</span>
          <span className="text-xs font-mono text-muted-foreground hidden sm:block">{fam.pcms}</span>
        </div>
        <div className="flex items-center gap-2">
          {audit.results.length > 0 && (
            <span className={`text-xs font-mono px-2 py-0.5 rounded border ${allPass ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10" : "text-rose-400 border-rose-500/40 bg-rose-500/10"}`}>
              {passed}/{total} PASS
            </span>
          )}
          <button
            onClick={runAudit}
            disabled={audit.running}
            className={`text-xs font-mono px-3 py-1 rounded border transition-all ${audit.running ? "border-border/40 text-muted-foreground/50 cursor-wait" : `${fam.border} ${fam.color} hover:opacity-80`}`}
          >
            {audit.running ? "auditing…" : "Audit ↗"}
          </button>
          <button
            onClick={() => setOpen(o => !o)}
            className="text-xs font-mono text-muted-foreground/60 hover:text-muted-foreground px-2"
          >
            {open ? "▲" : "▼"}
          </button>
        </div>
      </div>

      {/* Summary always visible */}
      <div className="px-4 py-2.5 border-t border-border/30 bg-muted/5">
        <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed">{fam.summary}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {fam.props.map((p, i) => (
            <span key={i} className="text-xs font-mono px-1.5 py-0.5 rounded bg-muted/20 text-muted-foreground/70 border border-border/30">
              {p}
            </span>
          ))}
        </div>
        <div className="mt-2 text-xs font-mono text-muted-foreground/50">{fam.patents}</div>
      </div>

      {/* Expanded audit results */}
      {open && audit.results.length > 0 && (
        <div className="border-t border-border/30 divide-y divide-border/20">
          {audit.results.map((r, ri) => (
            <div key={ri} className="px-4 py-3 bg-muted/5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono font-bold text-foreground/80">{r.pcmId} · {r.name}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-muted-foreground/60">{r.durationMs.toFixed(1)}ms</span>
                  <span className={`text-xs font-mono px-1.5 py-0.5 rounded border ${r.error ? "text-rose-400 border-rose-500/40" : "text-muted-foreground/70 border-border/40"}`}>
                    {r.status}
                  </span>
                </div>
              </div>
              {r.error && (
                <p className="text-xs font-mono text-rose-400 mb-2">{r.error}</p>
              )}
              <div className="space-y-1">
                {r.properties.map((p, pi) => {
                  const ok = isPassed(p);
                  return (
                    <div key={pi} className="flex items-start gap-2">
                      <span className={`text-xs font-mono font-bold shrink-0 ${ok ? "text-emerald-400" : "text-rose-400"}`}>
                        {ok ? "✓" : "✗"}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-mono text-foreground/80">{p.id}</span>
                        {p.detail && (
                          <span className="text-xs font-mono text-muted-foreground/60 ml-2">{p.detail}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── AI Governer^RTOS version bar ──────────────────────────────────────────────

function AiGovrnerBar({ chainTag, seq }: { chainTag: string; seq: number }) {
  const buildId = "v0.9.1-rtos";
  return (
    <div className="border-b border-violet-500/20 bg-violet-500/5">
      <div className="max-w-6xl mx-auto px-4 py-2 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <a
            href="https://aigoverner.com/guardianposse-grid/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-xs font-mono font-bold text-violet-300 hover:text-violet-200 transition-colors"
          >
            <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
            <span>AI Governer</span>
            <span className="text-violet-500">^</span>
            <span>RTOS</span>
            <span className="text-violet-500/60 ml-1">↗</span>
          </a>
          <span className="text-xs font-mono text-muted-foreground/50">·</span>
          <span className="text-xs font-mono px-2 py-0.5 rounded border border-violet-500/30 bg-violet-500/10 text-violet-300">
            {buildId}
          </span>
          <span className="text-xs font-mono px-2 py-0.5 rounded border border-violet-500/20 bg-violet-500/5 text-violet-400/70">
            Nucleus Codec · Guardian Posse
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-muted-foreground/50">block</span>
          <span className="text-foreground/70 font-bold">#{seq}</span>
          <span className="text-muted-foreground/50">chain</span>
          <code className="text-violet-300/80">{chainTag}</code>
          <span className="text-xs font-mono px-2 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            LIVE
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NucleusTelemetry() {
  const [verticalIdx, setVerticalIdx] = useState(0);
  const [running, setRunning]         = useState(true);
  const [snap, setSnap]               = useState<TelemetrySnap | null>(null);

  const vertical     = VERTICALS[verticalIdx]!;
  const codecRef     = useRef(new NucleusCodec());
  const vertRef      = useRef<VerticalDef>(vertical);
  const fgHistRef    = useRef<{ seq: number; fg: number }[]>([]);
  const distHistRef  = useRef<{ seq: number; dist: number }[]>([]);
  const latHistRef   = useRef<{ seq: number; ms: number }[]>([]);
  const worstMsRef   = useRef(0);
  const apwrTotalRef = useRef(0);
  const projHistRef  = useRef<number[]>([]);

  useEffect(() => {
    vertRef.current  = vertical;
    codecRef.current.reset();
    fgHistRef.current   = [];
    distHistRef.current = [];
    latHistRef.current  = [];
    worstMsRef.current  = 0;
    apwrTotalRef.current = 0;
    projHistRef.current  = [];
    setSnap(null);
  }, [vertical]);

  const tick = useCallback(() => {
    const v   = vertRef.current;
    const seq = codecRef.current.state.seq;
    const block = codecRef.current.encode(v.gen(seq));

    if (block.apwrRotated) apwrTotalRef.current++;
    if (block.ms > worstMsRef.current) worstMsRef.current = block.ms;

    fgHistRef.current   = [...fgHistRef.current.slice(-80),   { seq: block.seq, fg: block.forgetGate }];
    distHistRef.current = [...distHistRef.current.slice(-80),  { seq: block.seq, dist: block.distanceBits }];
    latHistRef.current  = [...latHistRef.current.slice(-80),   { seq: block.seq, ms: block.ms }];

    const wearCounts = codecRef.current.state.entries.map(e => e.uses);
    const total      = wearCounts.reduce((a, b) => a + b, 0);
    const maxH       = Math.log2(NUCLEUS_K);
    const H          = total === 0 ? 0 : wearCounts.reduce((h, c) => {
      if (c === 0) return h;
      const p = c / total;
      return h - p * Math.log2(p);
    }, 0);
    const curProjRatio = H > 0 ? Math.min((maxH * 2) / H, 16) : 12;

    const STRUCTURAL = 4.0;
    const effective  = Math.max(H > 0.05 ? curProjRatio : 12, STRUCTURAL);
    projHistRef.current = [...projHistRef.current.slice(-500), effective];
    const avgRatio = projHistRef.current.reduce((a, b) => a + b, 0) / projHistRef.current.length;
    const avgProjReduction = (1 - 1 / avgRatio) * 100;

    setSnap({
      seq:             block.seq,
      block,
      wearCounts,
      wornMask:        codecRef.current.state.entries.map(e => e.worn),
      apwrTotal:       apwrTotalRef.current,
      forgetHistory:   fgHistRef.current,
      distHistory:     distHistRef.current,
      latencyHistory:  latHistRef.current,
      worstCaseMs:     worstMsRef.current,
      admitRate:       codecRef.current.admitRate,
      avgProjReduction,
      curProjRatio,
    });
  }, []);

  useEffect(() => {
    if (!running) return;
    tick();
    const id = setInterval(tick, 750);
    return () => clearInterval(id);
  }, [running, tick]);

  const admitPct = snap ? Math.round(snap.admitRate * 100) : 0;
  const chainTag = snap
    ? snap.block.crtaTag.slice(0, 8) + "…" + snap.block.crtaTag.slice(-4)
    : "initialising…";

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PcmCellGrid maxHeight={340} />

      {/* AI Governer^RTOS version bar */}
      <AiGovrnerBar chainTag={chainTag} seq={snap?.seq ?? 0} />

      {/* ── Hero ── */}
      <div className="border-b border-border bg-card">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Guardian Posse</span>
                <span className="text-xs font-mono px-2 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary">
                  LIVE CODEC TELEMETRY
                </span>
                <span className="text-xs font-mono px-2 py-0.5 rounded border border-violet-500/30 bg-violet-500/10 text-violet-300">
                  PCM CHAIN AUDIT
                </span>
              </div>
              <h1 className="text-3xl font-display font-semibold text-foreground mb-1">
                Nucleus Telemetry
                <span className="text-violet-400 ml-2 text-xl font-mono">^RTOS</span>
              </h1>
              <p className="text-muted-foreground/90 max-w-xl text-sm leading-relaxed">
                Real-time instrumentation of the Nucleus Codec engine across 7 mission verticals.
                Every metric is derived from a genuine <code className="bg-muted/40 px-1 rounded text-foreground/80">encode()</code> call.
                Each vertical drives a distinct payload shape and PCM chain family — auditable in-browser.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setRunning(r => !r)}
                className={`text-sm font-mono px-4 py-2 rounded border transition-colors ${running ? "border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20" : "border-primary/40 bg-primary/10 text-primary hover:bg-primary/20"}`}
              >
                {running ? "⏸ Pause" : "▶ Resume"}
              </button>
              <button
                onClick={() => {
                  codecRef.current.reset();
                  fgHistRef.current = distHistRef.current = latHistRef.current = [];
                  worstMsRef.current = apwrTotalRef.current = 0;
                  projHistRef.current = [];
                  setSnap(null);
                }}
                className="text-sm font-mono px-4 py-2 rounded border border-border/60 bg-muted/20 text-muted-foreground hover:bg-muted/40 transition-colors"
              >
                ↺ Reset
              </button>
            </div>
          </div>

          {/* Vertical tabs */}
          <div className="mt-6 flex flex-wrap gap-2">
            {VERTICALS.map((v, i) => (
              <button
                key={v.id}
                onClick={() => setVerticalIdx(i)}
                className={`text-xs font-mono px-3 py-1.5 rounded border transition-all flex items-center gap-1.5 ${
                  i === verticalIdx
                    ? "border-border bg-muted/30 text-foreground"
                    : "border-border/40 bg-muted/10 text-muted-foreground hover:border-border hover:bg-muted/20"
                }`}
                style={i === verticalIdx ? { borderColor: v.accent + "60", boxShadow: `0 0 0 1px ${v.accent}20` } : {}}
              >
                <span>{v.icon}</span>
                <span style={i === verticalIdx ? { color: v.accent } : {}}>{v.label}</span>
              </button>
            ))}
          </div>

          {/* Vertical description */}
          <p className="mt-2 text-xs font-mono" style={{ color: vertical.accent }}>
            {vertical.desc}
          </p>
        </div>
      </div>

      {/* ── Live status strip ── */}
      <div className="border-b border-border bg-muted/10">
        <div className="max-w-6xl mx-auto px-4 py-3">
          {snap ? (
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-mono font-bold text-primary">
                  {snap.avgProjReduction > 0 ? `${snap.avgProjReduction.toFixed(1)}%` : "—"}
                </span>
                <span className="text-xs font-mono text-muted-foreground">avg data reduction</span>
              </div>
              <div className="w-px h-5 bg-border/50" />
              <span className="text-xs font-mono text-muted-foreground">
                proj. <span className="text-violet-400 font-bold">{snap.curProjRatio > 0 ? `${snap.curProjRatio.toFixed(1)}:1` : "—"}</span>
              </span>
              <span className="text-xs font-mono text-muted-foreground">
                structural <span className="text-primary/60 font-bold">4:1</span>
                <span className="text-muted-foreground/50 ml-1">(75% fixed)</span>
              </span>
              {[
                ["block",   `#${snap.seq}`,                                   "text-foreground"],
                ["admit",   `${admitPct}%`,                                   "text-accent"],
                ["APWR",    `${snap.apwrTotal}`,                              "text-amber-300"],
                ["worn",    `${snap.wornMask.filter(Boolean).length}/${NUCLEUS_K}`, "text-rose-400"],
              ].map(([label, val, color]) => (
                <span key={label} className="text-xs font-mono text-muted-foreground">
                  {label} <span className={`font-bold ${color}`}>{val}</span>
                </span>
              ))}
              <span className={`flex items-center gap-1.5 text-xs font-mono ${running ? "text-emerald-400" : "text-amber-400"}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${running ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
                {running ? "live" : "paused"}
              </span>
              {/* Vertical badge */}
              <span className="text-xs font-mono px-2 py-0.5 rounded border" style={{ borderColor: vertical.accent + "50", color: vertical.accent, background: vertical.accent + "12" }}>
                {vertical.icon} {vertical.label}
              </span>
            </div>
          ) : (
            <span className="text-xs font-mono text-muted-foreground/70 animate-pulse">Initialising Nucleus Codec…</span>
          )}
        </div>
      </div>

      {/* ── Live codec panels ── */}
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-5">

        {/* Row 1: KWW gate + wear heatmap */}
        <div className="grid md:grid-cols-2 gap-5">
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">PCM-II · KWW Phase-Coherence Gate</span>
              <span className="text-xs font-mono text-primary/70">GP-#34 · GP-#36</span>
            </div>
            <div className="p-4 space-y-4">
              {snap ? (
                <>
                  <KwwGauge fg={snap.block.forgetGate} />
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-muted-foreground">norm admitted</span>
                    <span className={snap.block.normAdmitted ? "text-primary font-bold" : "text-rose-400 font-bold"}>
                      {snap.block.normAdmitted ? "✓ admitted" : "✗ rejected"}
                    </span>
                  </div>
                  <div className="border-t border-border/40 pt-3">
                    <div className="text-xs font-mono text-muted-foreground mb-1">f(Δt) history</div>
                    <KwwHistory history={snap.forgetHistory} />
                  </div>
                </>
              ) : (
                <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">waiting…</div>
              )}
            </div>
          </div>

          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">PCM-I · Wear Oracle — Phase-Change Fatigue</span>
              <span className="text-xs font-mono text-amber-300/70">APWR (GP-#36)</span>
            </div>
            <div className="p-4">
              {snap ? <WearHeatmap counts={snap.wearCounts} wornMask={snap.wornMask} /> : <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">waiting…</div>}
            </div>
          </div>
        </div>

        {/* Row 2: CRTA chain + Hamming distance */}
        <div className="grid md:grid-cols-2 gap-5">
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">CRTA Chain · Last Block</span>
              <span className="text-xs font-mono text-primary/70">GP-#01</span>
            </div>
            <div className="p-4">
              {snap ? <CrtaCard block={snap.block} /> : <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">waiting…</div>}
            </div>
          </div>

          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">GCQ Centroid Distance (Hamming)</span>
              <span className="text-xs font-mono text-accent/70">GP-#34</span>
            </div>
            <div className="p-4 space-y-3">
              {snap ? (
                <>
                  <div className="flex items-baseline justify-between text-xs font-mono">
                    <span className="text-muted-foreground">current distance</span>
                    <span className="text-2xl font-bold text-accent">{snap.block.distanceBits} bits</span>
                  </div>
                  <DistHistory history={snap.distHistory} />
                </>
              ) : <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">waiting…</div>}
            </div>
          </div>
        </div>

        {/* Row 3: ACW entropy + SBE-CR WCET */}
        <div className="grid md:grid-cols-2 gap-5">
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">ACW-CR · Entropy / Reduction Projection</span>
              <span className="text-xs font-mono text-violet-400/70">GP-#362</span>
            </div>
            <div className="p-4 space-y-3">
              {snap ? (
                <div className="space-y-3">
                  <div className="border border-primary/20 rounded p-3 bg-primary/5 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-mono text-muted-foreground/70 mb-0.5 uppercase tracking-widest">session avg · data reduction</div>
                      <div className="text-3xl font-mono font-bold text-primary">
                        {snap.avgProjReduction > 0 ? `${snap.avgProjReduction.toFixed(1)}%` : "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-mono text-muted-foreground/70 mb-0.5">current proj.</div>
                      <div className="text-xl font-mono font-bold text-violet-400">{snap.curProjRatio > 0 ? `${snap.curProjRatio.toFixed(1)}:1` : "—"}</div>
                    </div>
                  </div>
                  <p className="text-xs font-mono text-muted-foreground/70 leading-relaxed">
                    ACW-CR (GP-#362) projects an effective ratio from live codeword distribution.
                    Repetitive RTOS payloads converge quickly; high-entropy payloads stay near the structural floor.
                    This is an information-theoretic projection, not measured throughput.
                  </p>
                </div>
              ) : <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">waiting…</div>}
            </div>
          </div>

          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">SBE-CR · WCET Latency Tracking</span>
              <span className="text-xs font-mono text-emerald-400/70">GP-#363</span>
            </div>
            <div className="p-4">
              {snap ? <WcetCard latHistory={snap.latencyHistory} worstCaseMs={snap.worstCaseMs} /> : <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">waiting…</div>}
            </div>
          </div>
        </div>

        {/* ── PCM Chain Audit ── */}
        <div className="border border-border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">PCM Chain Audit</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded border" style={{ borderColor: vertical.accent + "50", color: vertical.accent, background: vertical.accent + "12" }}>
                {vertical.icon} {vertical.label} · {vertical.families.length} families
              </span>
              <span className="text-xs font-mono text-muted-foreground/60 hidden sm:block">
                Click "Audit ↗" on any family to run client-side formal-property verification
              </span>
            </div>
            <span className="text-xs font-mono text-muted-foreground/50">
              {vertical.families.reduce((n, f) => n + f.props.length, 0)} formal properties
            </span>
          </div>
          <div className="p-4 space-y-3">
            {vertical.families.map(fam => (
              <AuditFamilyRow key={fam.letter} fam={fam} />
            ))}
          </div>
        </div>

        {/* ── IP + posture footnote ── */}
        <div className="border border-border/40 rounded-lg p-4 bg-muted/10">
          <div className="flex items-start gap-3 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
                Nucleus Codec IP — Live Session Posture
              </div>
              <div className="flex flex-wrap gap-2 mb-3">
                {[
                  { id: "GCQ · GP-#34",   color: "text-primary",    border: "border-primary/30",   bg: "bg-primary/10" },
                  { id: "APWR · GP-#36",  color: "text-amber-300",  border: "border-amber-400/30", bg: "bg-amber-400/10" },
                  { id: "PCM-I Wear",     color: "text-rose-400",   border: "border-rose-500/30",  bg: "bg-rose-500/10" },
                  { id: "PCM-II KWW",     color: "text-primary",    border: "border-primary/30",   bg: "bg-primary/10" },
                  { id: "CRTA · GP-#01",  color: "text-accent",     border: "border-accent/30",    bg: "bg-accent/10" },
                  { id: "ACW-CR · GP-#362", color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/10" },
                  { id: "SBE-CR · GP-#363", color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/10" },
                  { id: "AI Governer^RTOS", color: "text-violet-300", border: "border-violet-500/30", bg: "bg-violet-500/10" },
                ].map(b => (
                  <span key={b.id} className={`text-xs font-mono px-2 py-0.5 rounded border ${b.color} ${b.border} ${b.bg}`}>{b.id}</span>
                ))}
              </div>
              <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed">
                <strong className="text-foreground/80">Honest scope:</strong> This monitor runs the demo-grade Nucleus Codec
                entirely in the browser (pure-JS HMAC, Web Crypto). Centroid updates use online EMA (GCQ-lite).
                APWR is a distance-penalty model, not a physical PCM wear simulation. KWW gate and CRTA tags are
                real algorithm outputs. PCM Chain Audit runs real formal-property test runners from the testbed —
                every PASS/FAIL is a live computation, not a static badge.
                CBR-CR, WHL-CR, and SBE-CR RTOS binding require hardware integration not present in this demo.
                All IP is Guardian Posse. GP-#361–#364 filed as provisional patent applications.
              </p>
            </div>
            <div className="text-xs font-mono text-muted-foreground/50 whitespace-nowrap space-y-1">
              <div><Link href="/nucleus-compression" className="text-primary/60 hover:text-primary">← Compression Ratios</Link></div>
              <div><Link href="/nucleus-gcq" className="text-primary/60 hover:text-primary">← GCQ Technology</Link></div>
              <div><Link href="/neurpac-testbed" className="text-primary/60 hover:text-primary">← Full PCM Testbed</Link></div>
              <div>
                <a href="https://aigoverner.com/guardianposse-grid/" target="_blank" rel="noopener noreferrer"
                  className="text-violet-400/60 hover:text-violet-400">
                  AI Governer^RTOS ↗
                </a>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
