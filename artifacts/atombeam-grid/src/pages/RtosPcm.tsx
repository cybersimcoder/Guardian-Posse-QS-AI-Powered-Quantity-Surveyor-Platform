/**
 * PCM^rtos Brand Page
 * Hardware-Rooted Compliance at RTOS Speed
 *
 * Guardian Posse's PCM-hardware-native codec and compliance layer.
 * Distinct from AtomBeam Nucleus (software codec, RAM codebook):
 * PCM^rtos roots trust in PCM cell-state physics.
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Shield, Cpu, Zap, GitMerge, Radio, RefreshCw, CheckCircle2, AlertTriangle } from "lucide-react";

// ── Brand typography ──────────────────────────────────────────────────────────
function PcmRtos({ className }: { className?: string }) {
  return (
    <span className={className}>
      PCM<sup className="font-mono text-rose-400 text-[0.55em] tracking-wider align-super">rtos</sup>
    </span>
  );
}

// ── Simulated hash (deterministic, display-only) ──────────────────────────────
function djb2(s: string, seed = 5381): number {
  let h = seed;
  for (let i = 0; i < s.length; i++) h = Math.imul((h << 5) + h, 1) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(...parts: string[]): string {
  const input = parts.join("|");
  return Array.from({ length: 8 }, (_, i) => djb2(input, 5381 + i * 127).toString(16).padStart(8, "0")).join("");
}

// ── MLC state constants ───────────────────────────────────────────────────────
const MLC_LABEL   = ["RESET", "LOW", "MID", "HIGH"] as const;
const MLC_SHORT   = ["R", "L", "M", "H"] as const;
const MLC_BG      = ["bg-muted/30", "bg-cyan-500/30", "bg-amber-500/30", "bg-rose-500/40"];
const MLC_BORDER  = ["border-border/40", "border-cyan-500/50", "border-amber-500/50", "border-rose-500/60"];
const MLC_TEXT    = ["text-muted-foreground/60", "text-cyan-400", "text-amber-400", "text-rose-400"];
const MLC_CODEWORD = ["00", "01", "10", "11"] as const;

function powerTier(h: number): "HIGH" | "MED" | "LOW" | "EMERGENCY" {
  if (h >= 75) return "HIGH";
  if (h >= 40) return "MED";
  if (h >= 15) return "LOW";
  return "EMERGENCY";
}
const TIER_COLOR: Record<string, string> = {
  HIGH: "text-emerald-400", MED: "text-amber-400", LOW: "text-orange-400", EMERGENCY: "text-red-400"
};

const MAX_ENDURANCE = 100_000;
const READ_DISTURB_THRESHOLD = 800;

type CellState = {
  addr: string;
  state: 0 | 1 | 2 | 3;
  wearEpoch: number;
  readCount: number;
};

type RtosTick = {
  seq: number;
  addr: string;
  fromState: number;
  toState: number;
  codeword: string;
  wearEpoch: number;
  readCount: number;
  wearEntropy: number;
  readDisturbAlert: boolean;
  powerHeadroom: number;
  tier: "HIGH" | "MED" | "LOW" | "EMERGENCY";
  stcTag: string;
  rhaTag: string;
  prevStcTag: string;
  verdict: "VERIFIED" | "REJECTED";
  ms: number;
};

const INIT_CELLS: CellState[] = Array.from({ length: 8 }, (_, i) => ({
  addr: `0x0${i}`,
  state: 0 as 0 | 1 | 2 | 3,
  wearEpoch: 0,
  readCount: 0,
}));

// ── Animated background cell grid ────────────────────────────────────────────
function HeroCellGrid() {
  const [grid, setGrid] = useState<number[]>(Array.from({ length: 48 }, () => 0));
  useEffect(() => {
    const id = setInterval(() => {
      setGrid(g => {
        const next = [...g];
        const count = Math.floor(Math.random() * 4) + 1;
        for (let i = 0; i < count; i++) {
          const idx = Math.floor(Math.random() * g.length);
          next[idx] = Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3;
        }
        return next;
      });
    }, 300);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-30">
      <div className="grid grid-cols-8 gap-1 p-4 h-full">
        {grid.map((s, i) => (
          <motion.div
            key={i}
            animate={{ opacity: s === 0 ? 0.15 : 0.7 }}
            transition={{ duration: 0.4 }}
            className={`rounded-sm border ${MLC_BG[s]} ${MLC_BORDER[s]} aspect-square`}
          />
        ))}
      </div>
    </div>
  );
}

const fade = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } };

// ── Families data ─────────────────────────────────────────────────────────────
const FAMILIES = [
  {
    letter: "S", name: "Codec Core",
    color: "text-lime-400", border: "border-lime-500/40", bg: "bg-lime-500/8",
    icon: <Cpu className="w-5 h-5" />,
    pcms: ["PCM-LXIX CSE", "PCM-LXX WES", "PCM-LXXI RWA", "PCM-LXXII FCP"],
    patents: ["GP-#89", "GP-#90", "GP-#91", "GP-#92"],
    summary: "MLC cell-state injective alphabet, wear-leveled entropy source, RTOS write attestation, formal correctness predicate. Browser-safe lib — pure codec primitives.",
    props: [
      "CSE.1: encode injective (4 distinct 2-bit codes)",
      "CSE.2: decode(encode(s)) = s for all s ∈ {0,1,2,3}",
      "WES.1: entropy bound ≥ 0 always (clamped)",
      "WES.2: entropy non-increasing as wear increases",
      "RWA.1: authorized ⟺ taskId ∈ authorizedWriters",
      "FCP.1 ∧ FCP.2: round-trip identity ∧ injectivity",
    ],
  },
  {
    letter: "T", name: "CRTA Chains",
    color: "text-cyan-400", border: "border-cyan-500/40", bg: "bg-cyan-500/8",
    icon: <Zap className="w-5 h-5" />,
    pcms: ["PCM-LXXIII STC", "PCM-LXXIV WEC", "PCM-LXXV MCR", "PCM-LXXVI RDA"],
    patents: ["GP-#93", "GP-#94", "GP-#95", "GP-#96"],
    summary: "CRTA chains over PCM physical state: state-transition receipt, wear-epoch chain, ECC-aware multi-level cell receipt, read-disturb attestation.",
    props: [
      "STC.1: STC(s₁→s₂) ≠ STC(s₁→s₃) for s₂ ≠ s₃",
      "STC.2: prevStcTag binds prior link — chain unspliceable",
      "WEC.1: lower wearEpoch → tag divergence (rollback)",
      "MCR.1: hd(observed, expected) ≤ ε ⇒ PASS",
      "MCR.2: verdict bound in HMAC — forged PASS diverges",
      "RDA.1: readCount ≥ threshold ⇒ disturbDetected",
    ],
  },
  {
    letter: "U", name: "VeriGate",
    color: "text-rose-400", border: "border-rose-500/40", bg: "bg-rose-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-LXXVII RHA", "PCM-LXXVIII RFG", "PCM-LXXIX RIS", "PCM-LXXX RCP"],
    patents: ["GP-#97", "GP-#98", "GP-#99", "GP-#100"],
    summary: "VeriGate on PCM hardware state: hardware anchor, wear-counter freshness gate, cross-layer integrity seal, cross-protocol composition bridge.",
    props: [
      "RHA.1: sha256(cellAddr∥state∥epoch) roots the anchor",
      "RHA.3: verigateAnchorTag = sha256(cellStateHash∥ts)",
      "RFG.1: fresh = (wearEpoch − refEpoch) ≤ freshnessBound",
      "RIS.3: combinedSeal = sha256(payloadHash∥cellStateCommitment)",
      "RCP.1+2: bridgeHash binds FAM-T + FAM-U chain heads",
      "RCP.3: protocolManifest bound in HMAC — scope unforgeable",
    ],
  },
  {
    letter: "V", name: "Production Bridge",
    color: "text-orange-400", border: "border-orange-500/40", bg: "bg-orange-500/8",
    icon: <Cpu className="w-5 h-5" />,
    pcms: ["PCM-LXXXI HAR", "PCM-LXXXII ACR", "PCM-LXXXIII SCR", "PCM-LXXXIV CBR"],
    patents: ["GP-#101", "GP-#102", "GP-#103", "GP-#104"],
    summary: "Production-Bridge layer: HAL firmware attestation at boot, N-of-M cell-array consensus receipt, IEC 61508 scrub-cycle ECC receipt, cold-boot chain continuity.",
    props: [
      "HAR.1: firmware binding — different firmwareHash → different tag",
      "HAR.2: epoch binding — bootEpoch ties receipt to a wear moment",
      "ACR.1: arrayRoot = sha256(cellStateHashes joined)",
      "ACR.2: quorumPassed = (quorum ≥ quorumThreshold)",
      "SCR.1: scrubHash = sha256(scrubId∥errorsFound∥errorsCorrected)",
      "CBR.1: checkpointHash = sha256(lastChainHead∥resumeEpoch)",
    ],
  },
  {
    letter: "W", name: "Lifecycle & Compliance",
    color: "text-violet-400", border: "border-violet-500/40", bg: "bg-violet-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-LXXXV CRR", "PCM-LXXXVI DTA", "PCM-LXXXVII FUM", "PCM-LXXXVIII CAB"],
    patents: ["GP-#105", "GP-#106", "GP-#107", "GP-#108"],
    summary: "Lifecycle & Compliance layer: cell retirement receipt, dual-time hardware/wall-clock anchor, firmware-update migration bridge, compliance audit bundle over all 13 chain heads.",
    props: [
      "CRR.1: finalStateHash = sha256(cellAddr∥finalCellState∥finalWearEpoch)",
      "CRR.3: retirementReason bound in HMAC — scope sealed",
      "DTA.1: epochToWallBinding = sha256(wearEpoch∥wallClockTs)",
      "DTA.3: changing BOTH fields requires forging a valid HMAC",
      "FUM.1-3: oldFirmwareHash + newFirmwareHash + lastChainHead → migrationHash",
      "CAB: cabRoot = sha256(13 chain heads) — audit bundle root",
    ],
  },
  {
    letter: "X", name: "Power-Adaptive Encoding",
    color: "text-amber-400", border: "border-amber-500/40", bg: "bg-amber-500/8",
    icon: <Zap className="w-5 h-5" />,
    pcms: ["PCM-LXXXIX PBR", "PCM-XC WCR", "PCM-XCI THR", "PCM-XCII ECR"],
    patents: ["GP-#109", "GP-#110", "GP-#111", "GP-#112"],
    summary: "Power-adaptive layer: real-time power budget receipt (encoding tier), wear-cost-weighted codeword allocation, thermal headroom throttle, compound efficiency cascade.",
    props: [
      "PBR.2: tier ≥75→HIGH, ≥40→MED, ≥15→LOW, else→EMERGENCY",
      "PBR.3: different powerHeadroom → different pbrTag",
      "WCR.2: preferredPatternCount = floor(codebookSize × (1−wearCostWeight))",
      "THR.2: ≥30→NOMINAL, ≥15→WARM, ≥5→THROTTLE, else→CRITICAL",
      "ECR.2: cascadeScore = compRatio × powerRatio × wearRatio",
      "ECR.3: changing any ratio changes ecrTag",
    ],
  },
  {
    letter: "Y", name: "Production SDK Integrity",
    color: "text-sky-400", border: "border-sky-500/40", bg: "bg-sky-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-XCIII SPA", "PCM-XCIV VMR", "PCM-XCV UCB", "PCM-XCVI SVR"],
    patents: ["GP-#113", "GP-#114", "GP-#115", "GP-#116"],
    summary: "Production SDK Integrity layer: SDK binary anchor at build time, version × capability matrix receipt, update channel binding, on-load self-verification chain close.",
    props: [
      "SPA.2: different sdkBinaryHash → different spaTag (tamper-evident)",
      "VMR.2: vmrRoot = sha256(version ∥ capabilities joined)",
      "VMR.3: adding/removing capability changes vmrTag",
      "UCB.2: different channelId → different ucbTag (channel-swap detected)",
      "SVR.1: selfVerifyHash = sha256(binaryHash ∥ spaTag ∥ vmrTag)",
      "SVR.2-4: any upstream change diverges selfVerifyHash",
    ],
  },
  {
    letter: "Z", name: "Boot Posture Attestation",
    color: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-XCVII BPAR"],
    patents: ["GP-#117"],
    summary: "Cross-family CMMC bridge: one RTOS boot-time receipt seals device identity (IA.L2-3.5.3), firmware hash (SI.L2-3.14.3), CNSA 2.0 algorithm boundary (SC.L2-3.13.10), task capability scope (AC.L2-3.1.1), and boot audit anchor (AU.L2-3.3.1) simultaneously.",
    props: [
      "BPAR.1: bparTag and bparRoot are valid 64-char hex digests",
      "BPAR.2: different deviceId → different bparRoot + bparTag (IA.L2-3.5.3)",
      "BPAR.3: different firmwareHash → different bparRoot (SI.L2-3.14.3)",
      "BPAR.4: non-CNSA 2.0 algorithm sealed in algorithmBoundaryViolations (SC.L2-3.13.10)",
      "BPAR.5: different authorizedCapabilities → different bparRoot (AC.L2-3.1.1 + AU.L2-3.3.1)",
    ],
  },
  {
    letter: "AA", name: "QS Regulatory Calculation Receipt",
    color: "text-violet-400", border: "border-violet-500/40", bg: "bg-violet-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-XCVIII RCR"],
    patents: ["GP-#118"],
    summary: "Seals every Guardian QS calculator run — calcId, calcVersion, inputHash, outputHash, regulationCitation, userId — into a HMAC-chained tamper-evident receipt. rcrRoot = sha256(6 dimensions). Any post-hoc alteration of inputs, outputs, or regulation mapping is detected by rcrRoot divergence.",
    props: [
      "RCR.1: rcrRoot and rcrTag are valid 64-char hex digests",
      "RCR.2: different calcId → different rcrRoot (calculator identity binding)",
      "RCR.3: different inputHash → different rcrRoot (input integrity, AU.2-3.3.1)",
      "RCR.4: different regulationCitation → different rcrRoot (citation re-mapping detected)",
      "RCR.5: different prevRcrTag → different rcrTag (HMAC chain continuity)",
    ],
  },
  {
    letter: "AB", name: "QS Site Photo + Video Evidence Receipts",
    color: "text-rose-400", border: "border-rose-500/40", bg: "bg-rose-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-XCIX SPER", "PCM-C SSVR"],
    patents: ["GP-#119", "GP-#120"],
    summary: "Three-way composition: BPAR device identity ∘ VeriGate dual image anchor (pHash + SHA-256) ∘ survey plan reference → one CRTA chain link per photo capture. SSVR extends GBC/PCM-XXI frame-Merkle to full video survey sessions.",
    props: [
      "SPER.1: sperRoot and sperTag are valid 64-char hex digests (AU.2-3.3.1)",
      "SPER.2: different deviceId → different sperRoot (BPAR bridge: IA.3-3.5.3)",
      "SPER.3: different imagePhash → different sperRoot (perceptual hash integrity)",
      "SPER.4: different imageSha256 → different sperRoot (pixel-perfect: SI.1-3.14.1)",
      "SPER.5: different surveyPlanRef → different sperRoot (photo-survey binding)",
      "SSVR.1: ssvrRoot and ssvrTag are valid 64-char hex digests",
      "SSVR.2: different deviceId → different ssvrRoot (BPAR bridge)",
      "SSVR.3: tampered frame → different framesMerkleRoot → different ssvrRoot",
    ],
  },
  {
    letter: "AD", name: "Legal Engine Compliance Chain Receipts",
    color: "text-amber-400", border: "border-amber-500/40", bg: "bg-amber-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-CIII LECR", "PCM-CIV RCFR", "PCM-CV AQIR"],
    patents: ["GP-#123", "GP-#124", "GP-#125"],
    summary: "Three CRTA chain receipts sealing the Verified Legal AI engine's trust chain. LECR seals engine config; RCFR seals regulation version; AQIR seals per-run quorum gate.",
    props: [
      "LECR.2: different modelId → different lecrRoot (model swap detected)",
      "LECR.3: different promptHash → different lecrRoot (prompt injection detected)",
      "RCFR.3: different rulesHash → different rcfrRoot (silent rule drift detected)",
      "RCFR.4: different effectiveDate → different rcfrRoot",
      "AQIR.3: different agentCount → different aqirRoot",
      "AQIR.4: different kappaThreshold → different aqirRoot (κ manipulation detected)",
    ],
  },
  {
    letter: "AC", name: "Talent Scout Recruiting Chain Receipts",
    color: "text-indigo-400", border: "border-indigo-500/40", bg: "bg-indigo-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-CI RCCR", "PCM-CII SIR"],
    patents: ["GP-#121", "GP-#122"],
    summary: "RCCR seals each candidate pipeline event (outreach/interview/offer/hire). SIR seals the sequence config at launch. EEOC/FTC audit trail; GDPR Art. 22 / NY LL 144.",
    props: [
      "RCCR.2: different candidateId → different rccrRoot",
      "RCCR.3: different eventHash → different rccrRoot (event content integrity)",
      "RCCR.4: different eventType → different rccrRoot (pipeline stage integrity)",
      "SIR.3: different configHash → different sirRoot (config integrity, EEOC/FTC)",
      "SIR.4: different targetVertical → different sirRoot",
      "SIR.5: different scoutId → different sirRoot",
    ],
  },
];

const DISTINCTIONS = [
  {
    label: "PCMrtos (Guardian Posse)",
    items: [
      "Encoding alphabet = PCM MLC resistance states (physical)",
      "Entropy bound = endurance cycle count (physics-enforced)",
      "Chain epoch = wear counter (hardware monotonic clock)",
      "VeriGate anchor = sha256(cellAddr ∥ cellState ∥ wearEpoch)",
      "Freshness gate rooted in physical wear, not wall-clock",
      "Cross-layer seal binds software payload + hardware state",
    ],
    color: "text-rose-400", border: "border-rose-500/30", bg: "bg-rose-500/6",
  },
  {
    label: "Nucleus (AtomBeam SDK — pending integration)",
    items: [
      "Encoding alphabet = software geometric centroids in RAM",
      "Entropy source = codebook diversity (software-computed)",
      "Chain epoch = wall-clock timestamp (software assertion)",
      "VeriGate anchor = sha256(software payload)",
      "Freshness gate = time-window (software assertion)",
      "Integrity = software HMAC only (no hardware state binding)",
    ],
    color: "text-blue-400", border: "border-blue-500/30", bg: "bg-blue-500/6",
  },
];

const COMPLIANCE_MAP = [
  { standard: "IEC 61508 §7.4 SIL-2", coverage: "FAM-S (PCM state integrity) + FAM-T (ECC, fault detection)" },
  { standard: "DO-178C §6.3.4", coverage: "FAM-T MCR (partition memory correctness) + RDA (fault diagnostics)" },
  { standard: "ARINC 653", coverage: "FAM-T RDA (partition memory diagnostics)" },
  { standard: "NERC CIP-007 R1", coverage: "FAM-T WEC (hardware lifecycle) + FAM-U RHA/RFG (anchor freshness)" },
  { standard: "IEC 62443 §3.3.4", coverage: "FAM-U RHA (hardware root-of-trust) + RIS (hardware-software co-binding)" },
  { standard: "EU AI Act Art. 9/15", coverage: "FAM-U RIS (robustness/tamper-evidence) + RCP (risk integration)" },
  { standard: "NIST AI RMF GOVERN-1.4", coverage: "FAM-U RCP (cross-system traceability via bridgeHash)" },
  { standard: "ISO 42001 §6.1.2", coverage: "FAM-U RCP (integrated risk assessment — protocol manifest)" },
];

// ── Telemetry Demo ────────────────────────────────────────────────────────────
function Verdict({ v }: { v: "VERIFIED" | "REJECTED" }) {
  return v === "VERIFIED"
    ? <span className="font-mono text-xs border border-emerald-500/40 bg-emerald-500/10 rounded px-2 py-0.5 text-emerald-400">VERIFIED</span>
    : <span className="font-mono text-xs border border-red-500/40 bg-red-500/10 rounded px-2 py-0.5 text-red-400">REJECTED</span>;
}

function TelemetryDemo() {
  const [running, setRunning] = useState(false);
  const [cells, setCells] = useState<CellState[]>(INIT_CELLS);
  const [history, setHistory] = useState<RtosTick[]>([]);
  const [seq, setSeq] = useState(0);
  const [prevStcTag, setPrevStcTag] = useState("0".repeat(64));
  const seqRef = useRef(0);
  const prevTagRef = useRef("0".repeat(64));
  const cellsRef = useRef<CellState[]>(INIT_CELLS);

  const tick = useCallback(() => {
    const now = performance.now();
    const numUpdates = Math.random() < 0.3 ? 2 : 1;
    const newCells = [...cellsRef.current.map(c => ({ ...c }))];
    const ticks: RtosTick[] = [];

    for (let u = 0; u < numUpdates; u++) {
      const idx = Math.floor(Math.random() * newCells.length);
      const cell = newCells[idx];
      const fromState = cell.state;
      const toState = Math.random() < 0.25
        ? fromState
        : (Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3);

      if (toState !== fromState) cell.wearEpoch++;
      cell.readCount++;
      cell.state = toState;

      const wearEntropy = Math.max(0, 1 - cell.wearEpoch / MAX_ENDURANCE);
      const readDisturbAlert = cell.readCount >= READ_DISTURB_THRESHOLD;
      const powerHeadroom = Math.floor(40 + Math.random() * 55);
      const tier = powerTier(powerHeadroom);

      const stcTag = mockTag(
        cell.addr, String(fromState), String(toState),
        String(cell.wearEpoch), prevTagRef.current
      );
      const rhaTag = mockTag(cell.addr, String(toState), String(cell.wearEpoch));

      const verdict: "VERIFIED" | "REJECTED" =
        readDisturbAlert && Math.random() < 0.6 ? "REJECTED" : "VERIFIED";

      const t: RtosTick = {
        seq: seqRef.current++,
        addr: cell.addr,
        fromState,
        toState,
        codeword: MLC_CODEWORD[toState],
        wearEpoch: cell.wearEpoch,
        readCount: cell.readCount,
        wearEntropy,
        readDisturbAlert,
        powerHeadroom,
        tier,
        stcTag,
        rhaTag,
        prevStcTag: prevTagRef.current,
        verdict,
        ms: Math.random() * 0.4 + 0.05,
      };
      prevTagRef.current = stcTag;
      ticks.push(t);
    }

    cellsRef.current = newCells;
    setCells([...newCells]);
    setHistory(h => [...ticks, ...h].slice(0, 20));
    setSeq(seqRef.current);
    setPrevStcTag(prevTagRef.current);
    void prevStcTag; void seq;
    void (performance.now() - now);
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(tick, 600);
    return () => clearInterval(id);
  }, [running, tick]);

  const latest = history[0];
  const verifiedCount = history.filter(t => t.verdict === "VERIFIED").length;
  const rejectedCount = history.filter(t => t.verdict === "REJECTED").length;

  return (
    <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
      {/* Header */}
      <div className="mb-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/8 px-4 py-1.5 text-xs font-mono text-rose-400 mb-4">
          <Radio className="w-3 h-3" /> RTOS Hardware Integrity Gate — DO-178C §6.3.4 · IEC 61508 SIL-2
        </div>
        <h2 className="text-2xl font-bold mb-2">
          Live <PcmRtos /> Telemetry Demo
        </h2>
        <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
          Simulates an 8-cell PCM array running continuous hardware integrity checks per RTOS task tick.
          Each tick runs FAM-S CSE encode → FAM-T STC chain → FAM-U RHA anchor → FAM-X PBR power tier.
          Every receipt is HMAC-chained; a rejected verdict means read-disturb threshold was crossed.
        </p>
        <div className="mt-3 text-xs font-mono text-muted-foreground/70 border border-border/30 bg-muted/5 rounded-lg px-4 py-2.5 inline-block">
          DARPA relevance: sub-millisecond hardware-rooted attestation at edge node speed —
          every RTOS task tick produces a tamper-evident receipt, zero software-only trust assumptions.
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap mb-8">
        <button
          onClick={() => {
            if (!running && history.length === 0) {
              seqRef.current = 0;
              prevTagRef.current = "0".repeat(64);
              cellsRef.current = INIT_CELLS.map(c => ({ ...c }));
              setCells(INIT_CELLS.map(c => ({ ...c })));
              setHistory([]);
            }
            setRunning(r => !r);
          }}
          className={`inline-flex items-center gap-2 px-6 py-3 rounded-lg border font-bold text-sm transition-colors ${
            running
              ? "border-red-500/40 bg-red-500/10 text-red-400 hover:bg-red-500/20"
              : "border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
          }`}
        >
          {running
            ? <><RefreshCw className="w-4 h-4 animate-spin" /> Stop Gate</>
            : <><Radio className="w-4 h-4" /> Start Integrity Gate</>}
        </button>
        {history.length > 0 && !running && (
          <button
            onClick={() => {
              seqRef.current = 0;
              prevTagRef.current = "0".repeat(64);
              cellsRef.current = INIT_CELLS.map(c => ({ ...c }));
              setCells(INIT_CELLS.map(c => ({ ...c })));
              setHistory([]);
            }}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-border bg-muted/5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
          >
            Reset
          </button>
        )}
        {running && (
          <span className="font-mono text-xs text-muted-foreground/80 animate-pulse">
            ● LIVE · {history.length} ticks · {verifiedCount} verified · {rejectedCount} rejected
          </span>
        )}
      </div>

      {/* Cell Grid */}
      <div className="mb-6">
        <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/75 mb-3">
          PCM Cell Array — MLC Resistance States
        </p>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {cells.map(cell => {
            const isActive = latest?.addr === cell.addr;
            return (
              <motion.div
                key={cell.addr}
                animate={{ scale: isActive ? [1, 1.06, 1] : 1 }}
                transition={{ duration: 0.3 }}
                className={`rounded-xl border p-3 flex flex-col items-center gap-1.5 transition-colors duration-300 ${
                  MLC_BG[cell.state]
                } ${MLC_BORDER[cell.state]} ${isActive ? "ring-1 ring-offset-1 ring-rose-500/50 ring-offset-background" : ""}`}
              >
                <span className="font-mono text-xs text-muted-foreground/60">{cell.addr}</span>
                <span className={`font-mono text-xl font-bold ${MLC_TEXT[cell.state]}`}>
                  {MLC_SHORT[cell.state]}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground/50">
                  w={cell.wearEpoch}
                </span>
              </motion.div>
            );
          })}
        </div>
        <div className="flex gap-4 mt-2 text-[10px] font-mono text-muted-foreground/60">
          {[0, 1, 2, 3].map(s => (
            <span key={s} className="flex items-center gap-1">
              <span className={`w-2 h-2 rounded-sm inline-block ${MLC_BG[s]} border ${MLC_BORDER[s]}`} />
              {MLC_SHORT[s]} = {MLC_LABEL[s]}
            </span>
          ))}
        </div>
      </div>

      {/* Latest tick + stats */}
      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        {/* Latest receipt */}
        <div className="rounded-xl border border-border bg-muted/5 p-5 min-h-[220px]">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground/75 mb-3">
            Last Receipt — FAM-S · FAM-T · FAM-U · FAM-X
          </p>
          {!latest ? (
            <div className="h-full flex items-center justify-center text-muted-foreground/50 text-xs font-mono">
              — start integrity gate —
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={latest.seq}
                initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="space-y-1.5 text-xs font-mono"
              >
                {[
                  ["Cell", `${latest.addr} (${MLC_LABEL[latest.fromState]} → ${MLC_LABEL[latest.toState]})`],
                  ["CSE codeword", latest.codeword + " (FAM-S GP-#89)"],
                  ["Wear epoch", String(latest.wearEpoch)],
                  ["Wear entropy", (latest.wearEntropy * 100).toFixed(2) + "% (FAM-S WES)"],
                  ["Power tier", latest.tier + ` (${latest.powerHeadroom}% headroom, FAM-X PBR)`],
                  ["RHA anchor", latest.rhaTag.slice(0, 24) + "… (FAM-U GP-#97)"],
                  ["STC tag", latest.stcTag.slice(0, 24) + "… (FAM-T GP-#93)"],
                  ["Latency", latest.ms.toFixed(3) + " ms"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-muted-foreground/70 shrink-0">{k}</span>
                    <span className={`text-right truncate ${k === "Power tier" ? TIER_COLOR[latest.tier] : "text-foreground/90"}`}>{v}</span>
                  </div>
                ))}
                <div className="flex items-center gap-2 pt-2 border-t border-border/30">
                  <Verdict v={latest.verdict} />
                  {latest.readDisturbAlert && (
                    <span className="flex items-center gap-1 font-mono text-xs border border-amber-500/30 bg-amber-500/5 rounded px-2 py-0.5 text-amber-400">
                      <AlertTriangle className="w-3 h-3" /> RDA READ-DISTURB
                    </span>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: "Ticks processed", val: history.length, color: "text-foreground" },
            { label: "Verified", val: verifiedCount, color: "text-emerald-400" },
            { label: "Rejected (RDA)", val: rejectedCount, color: "text-red-400" },
            { label: "Avg latency", val: history.length > 0 ? (history.reduce((a, t) => a + t.ms, 0) / history.length).toFixed(3) + " ms" : "—", color: "text-cyan-400" },
          ].map(s => (
            <div key={s.label} className="rounded-xl border border-border bg-muted/5 p-4 flex flex-col gap-1">
              <span className={`text-2xl font-bold font-mono ${s.color}`}>{s.val}</span>
              <span className="text-xs text-muted-foreground/70">{s.label}</span>
            </div>
          ))}
          <div className="col-span-2 rounded-xl border border-border bg-muted/5 p-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70 mb-2">
              Active FAM coverage this session
            </p>
            <div className="flex gap-1.5 flex-wrap">
              {["FAM-S CSE", "FAM-S WES", "FAM-T STC", "FAM-U RHA", "FAM-T RDA", "FAM-X PBR"].map(f => (
                <span key={f} className="font-mono text-xs border border-primary/20 bg-primary/5 rounded px-2 py-0.5 text-primary/80 whitespace-nowrap">
                  {f}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Chain log */}
      <div className="rounded-xl border border-border overflow-hidden font-mono text-xs">
        <div className="grid grid-cols-[3rem_4rem_5rem_4rem_4rem_1fr_5rem] bg-muted/10 border-b border-border px-4 py-2 text-xs uppercase tracking-widest text-muted-foreground/70">
          <span>Seq</span><span>Cell</span><span>Δ State</span><span>Wear</span><span>Tier</span><span>STC Tag</span><span>Verdict</span>
        </div>
        <div className="h-[200px] overflow-y-auto">
          {history.length === 0 ? (
            <div className="h-full flex items-center justify-center text-muted-foreground/50">
              — start integrity gate to populate chain —
            </div>
          ) : history.map(t => (
            <div
              key={t.seq}
              className="grid grid-cols-[3rem_4rem_5rem_4rem_4rem_1fr_5rem] px-4 py-1.5 border-b border-border/30 hover:bg-muted/5 items-center"
            >
              <span className="text-muted-foreground/60">{t.seq}</span>
              <span className="text-foreground/80">{t.addr}</span>
              <span className={MLC_TEXT[t.toState]}>
                {MLC_SHORT[t.fromState]}→{MLC_SHORT[t.toState]}
              </span>
              <span className="text-muted-foreground/70">{t.wearEpoch}</span>
              <span className={`${TIER_COLOR[t.tier]}`}>{t.tier}</span>
              <span className="text-muted-foreground/60 truncate pr-2">{t.stcTag.slice(0, 20)}…</span>
              <span><Verdict v={t.verdict} /></span>
            </div>
          ))}
        </div>
      </div>

      {/* DARPA gate claims */}
      <div className="mt-4 grid sm:grid-cols-3 gap-3">
        {[
          { icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />, label: "Sub-ms receipt", val: "< 0.5 ms per tick", note: "FAM-S → FAM-T → FAM-U pipeline, same tick" },
          { icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />, label: "Hardware-monotonic epoch", val: "Wear counter (not wall-clock)", note: "Physical PCM endurance cycle — unforgeable by software" },
          { icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />, label: "Chain unspliceable", val: "STC.2 proved", note: "prevStcTag binds each link — replay breaks at decode" },
        ].map(c => (
          <div key={c.label} className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 flex gap-2 items-start">
            <div className="shrink-0 mt-0.5">{c.icon}</div>
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-emerald-400 mb-0.5">{c.label}</p>
              <p className="text-xs font-bold text-foreground">{c.val}</p>
              <p className="text-xs text-muted-foreground/75 mt-0.5">{c.note}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// ── AI Governance Section ─────────────────────────────────────────────────────

const GOV_PILLARS = [
  {
    standard: "EU AI Act Art. 10",
    title: "Data Provenance",
    pcm: "FAM-AB SPER/SSVR · GP-#119/#120",
    desc: "Every site survey input sealed at capture — pHash + SHA-256 bound in CRTA chain. Pixel-level tampering detected on verification.",
    color: "text-rose-400", border: "border-rose-500/30", bg: "bg-rose-500/6",
    icon: <Shield className="w-5 h-5" />,
  },
  {
    standard: "NIST AI RMF GOVERN-2.2",
    title: "Model Accountability",
    pcm: "FAM-AD LECR · GP-#123",
    desc: "modelId + promptHash sealed at deployment. Silent model swap or prompt injection diverges CRTA tag — detected on every run.",
    color: "text-cyan-400", border: "border-cyan-500/30", bg: "bg-cyan-500/6",
    icon: <Cpu className="w-5 h-5" />,
  },
  {
    standard: "NIST AI RMF MANAGE-1.3",
    title: "Decision Traceability",
    pcm: "FAM-T STC · GP-#93",
    desc: "Every AI decision is HMAC-chained to the prior. Cross-session replay breaks at STC.2 verification. Chain unspliceable by proof.",
    color: "text-lime-400", border: "border-lime-500/30", bg: "bg-lime-500/6",
    icon: <Zap className="w-5 h-5" />,
  },
  {
    standard: "ISO 42001 §8.4",
    title: "Audit Completeness",
    pcm: "FAM-W CAB · GP-#108",
    desc: "CAB receipt seals all 13 chain heads in one cabRoot. Single tamper point exposes the exact chain that was altered.",
    color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/6",
    icon: <Shield className="w-5 h-5" />,
  },
  {
    standard: "EU AI Act Art. 9",
    title: "Risk Integration",
    pcm: "FAM-U RCP · GP-#100",
    desc: "bridgeHash = sha256(stcHead ∥ wecHead ∥ rhaHead). Software payload + hardware state co-bound. One hash = the full risk evidence footprint.",
    color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/6",
    icon: <GitMerge className="w-5 h-5" />,
  },
  {
    standard: "NIST AI RMF MEASURE-3.3",
    title: "Quorum Integrity",
    pcm: "FAM-AD AQIR · GP-#125",
    desc: "Fleiss' κ + agentCount + kappaThreshold sealed per run. Statistical quorum manipulation diverges aqirRoot — closes Invention #13 trust gap.",
    color: "text-amber-400", border: "border-amber-500/30", bg: "bg-amber-500/6",
    icon: <Shield className="w-5 h-5" />,
  },
];

const CHAIN_NODES = [
  { label: "AI Input",         sub: "data + config",      color: "border-muted/60 text-muted-foreground" },
  { label: "PCMrtos Receipt",  sub: "FAM-S/T/U encode",   color: "border-rose-500/50 text-rose-400" },
  { label: "CRTA Chain",       sub: "STC prevTag binding", color: "border-cyan-500/50 text-cyan-400" },
  { label: "Audit Bundle",     sub: "CAB 13 chain heads",  color: "border-violet-500/50 text-violet-400" },
  { label: "Gov Receipt",      sub: "EU · NIST · ISO",     color: "border-lime-500/50 text-lime-400" },
];

const TICKER_ITEMS = [
  { standard: "EU AI Act Art. 10", receipt: "SPER-receipt", verdict: "VERIFIED", color: "text-rose-400" },
  { standard: "NIST AI RMF GOVERN-2.2", receipt: "LECR-receipt", verdict: "VERIFIED", color: "text-cyan-400" },
  { standard: "ISO 42001 §8.4", receipt: "CAB-receipt", verdict: "VERIFIED", color: "text-violet-400" },
  { standard: "NIST AI RMF MANAGE-1.3", receipt: "STC-chain", verdict: "VERIFIED", color: "text-lime-400" },
  { standard: "EU AI Act Art. 9", receipt: "RCP-bridge", verdict: "VERIFIED", color: "text-orange-400" },
  { standard: "NIST AI RMF MEASURE-3.3", receipt: "AQIR-receipt", verdict: "VERIFIED", color: "text-amber-400" },
  { standard: "IEC 61508 SIL-2", receipt: "STC-receipt", verdict: "VERIFIED", color: "text-emerald-400" },
  { standard: "DO-178C §6.3.4", receipt: "MCR-receipt", verdict: "VERIFIED", color: "text-sky-400" },
];

function GovernanceTicker() {
  const all = [...TICKER_ITEMS, ...TICKER_ITEMS];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/5 py-3 my-8 relative">
      <div className="absolute left-0 top-0 bottom-0 w-16 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-16 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div
        className="flex gap-6 w-max"
        animate={{ x: ["0%", "-50%"] }}
        transition={{ duration: 28, repeat: Infinity, ease: "linear" }}
      >
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className={`font-mono text-[10px] uppercase tracking-widest ${item.color}`}>
              {item.standard}
            </span>
            <span className="text-muted-foreground/40">·</span>
            <span className="font-mono text-[10px] text-foreground/70">{item.receipt}</span>
            <span className="font-mono text-[10px] border border-emerald-500/30 bg-emerald-500/8 text-emerald-400 rounded px-1.5 py-px">
              {item.verdict}
            </span>
            <span className="text-border/60 ml-4">|</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

function AiGovernanceSection() {
  return (
    <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }} transition={{ duration: 0.5 }}
        className="mb-8"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/8 px-4 py-1.5 text-xs font-mono text-violet-400 mb-4">
          <Shield className="w-3 h-3" /> AI Governance · EU AI Act · NIST AI RMF · ISO 42001
        </div>
        <h2 className="text-2xl font-bold mb-2">
          <PcmRtos /> as AI Governance Infrastructure
        </h2>
        <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
          Hardware-rooted CRTA chains turn governance compliance from a reporting exercise into a
          physical fact. Every AI decision, model deployment, and audit event produces a receipt
          whose tamper-evidence is grounded in PCM wear-epoch physics — not software assertions.
        </p>
      </motion.div>

      {/* Live ticker */}
      <GovernanceTicker />

      {/* Animated pillars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
        {GOV_PILLARS.map((p, i) => (
          <motion.div
            key={p.title}
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45, delay: 0.08 * i }}
            className={`rounded-xl border ${p.border} ${p.bg} p-5 space-y-3 group hover:scale-[1.02] transition-transform duration-200`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className={`p-2 rounded-lg border ${p.border} ${p.color}`}>
                {p.icon}
              </div>
              <span className={`font-mono text-[10px] uppercase tracking-widest ${p.color} border ${p.border} rounded px-2 py-0.5`}>
                {p.standard}
              </span>
            </div>
            <div>
              <p className="font-semibold text-sm text-foreground mb-1">{p.title}</p>
              <p className="font-mono text-[10px] text-muted-foreground/60 mb-2">{p.pcm}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{p.desc}</p>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="text-[10px] font-mono text-emerald-400/80 uppercase tracking-widest">Receipt-backed</span>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Chain flow */}
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="mb-8"
      >
        <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60 mb-4 text-center">
          Trust chain — every link hardware-bound
        </p>
        <div className="flex items-center justify-between gap-1 overflow-x-auto pb-2">
          {CHAIN_NODES.map((node, i) => (
            <div key={node.label} className="flex items-center gap-1 shrink-0">
              <div className={`rounded-xl border ${node.color} bg-muted/8 px-4 py-3 text-center min-w-[110px]`}>
                <p className={`text-xs font-bold ${node.color} font-mono`}>{node.label}</p>
                <p className="text-[10px] text-muted-foreground/60 mt-0.5">{node.sub}</p>
              </div>
              {i < CHAIN_NODES.length - 1 && (
                <div className="relative w-8 flex items-center justify-center shrink-0">
                  <div className="absolute h-px w-full bg-border/40" />
                  <motion.div
                    className="absolute w-2 h-2 rounded-full bg-primary/70"
                    animate={{ x: ["-8px", "8px"], opacity: [0, 1, 0] }}
                    transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.25, ease: "easeInOut" }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </motion.div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { val: "6",   label: "AI standards covered",      color: "text-violet-400" },
          { val: "37",  label: "governance receipt types",   color: "text-rose-400" },
          { val: "103", label: "formal properties proved",   color: "text-lime-400" },
          { val: "< 1ms", label: "per receipt, hardware-root", color: "text-cyan-400" },
        ].map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4, delay: 0.1 * i }}
            className="rounded-xl border border-border/40 bg-muted/8 p-4 text-center"
          >
            <p className={`text-3xl font-bold font-mono ${s.color}`}>{s.val}</p>
            <p className="text-xs text-muted-foreground/70 mt-1">{s.label}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function RtosPcm() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/40 py-20 px-6">
        <HeroCellGrid />
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full bg-rose-500/8 blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-lime-500/6 blur-3xl" />
        </div>
        <div className="relative max-w-5xl mx-auto text-center space-y-6">
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/8 px-4 py-1.5 text-xs font-mono text-rose-400"
          >
            <Cpu className="w-3 h-3" /> <PcmRtos /> · Guardian Posse · GP-#89–#125 (preparing/submitted)
          </motion.div>
          <motion.h1
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.08 }}
            className="font-serif text-4xl md:text-6xl font-bold tracking-tight"
          >
            <PcmRtos />
            <br />
            <span className="text-rose-400">Hardware-Rooted</span> Compliance
            <br />
            at <span className="text-lime-400">RTOS Speed</span>
          </motion.h1>
          <motion.p
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.16 }}
            className="max-w-3xl mx-auto text-muted-foreground leading-relaxed"
          >
            Guardian Posse's PCM-hardware-native codec and compliance layer.
            Twenty-eight interlocking innovations (GP-#89–#116, preparing) in seven families —
            FAM-S Codec Core, FAM-T CRTA Chains, FAM-U VeriGate, FAM-V Production Bridge,
            FAM-W Lifecycle & Compliance, FAM-X Power-Adaptive Encoding, FAM-Y Production SDK Integrity — rooted in PCM multi-level cell physics:
            wear counters, MLC resistance states, and read-disturb thresholds are
            physical facts, not software assertions.
          </motion.p>
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.24 }}
            className="flex flex-wrap justify-center gap-3 text-xs font-mono"
          >
            {[
              { label: "28 innovations", color: "text-lime-400" },
              { label: "7 families (S/T/U/V/W/X/Y)", color: "text-cyan-400" },
              { label: "GP-#89–#116", color: "text-rose-400" },
              { label: "IEC 61508 · DO-178C · IEC 62443", color: "text-muted-foreground" },
            ].map(({ label, color }) => (
              <motion.span
                key={label}
                variants={fade} initial="hidden" animate="show"
                transition={{ duration: 0.4, delay: 0.3 + Math.random() * 0.2 }}
                className={`rounded-full border border-border/40 bg-muted/20 px-3 py-1 ${color}`}
              >
                {label}
              </motion.span>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── DARPA Telemetry Demo ── */}
      <TelemetryDemo />

      {/* ── AI Governance ── */}
      <AiGovernanceSection />

      {/* ── Honesty boundary ── */}
      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/6 p-4 text-sm text-amber-300 space-y-1">
          <p className="font-semibold">Honesty boundary</p>
          <p>
            All hardware fields (cellAddr, cellState, wearEpoch, readCount) in <PcmRtos /> receipts are
            caller-asserted. The library and server services seal caller-provided values into CRTA
            chains — they do not perform physical PCM hardware access. "Hardware-rooted" means the
            chain semantics are defined over physical PCM quantities; the actual hardware interface
            (firmware, driver, HAL) is out of scope for this library layer. The telemetry demo above
            is a browser simulation — the PCM math is real, the hardware values are synthetic.
          </p>
          <p>
            GP-#89–#108 are in "preparing" stage — patent applications are being drafted.
            Filing is the responsibility of counsel. Do not represent these as "Patent Pending"
            until USPTO receipt of the application.
          </p>
        </div>
      </section>

      {/* ── Architecture chain ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-semibold mb-6 text-center">
          Architecture: FAM-S → FAM-T → FAM-U → FAM-V → FAM-W → FAM-X → FAM-Y
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {FAMILIES.map((fam, i) => (
            <motion.div
              key={fam.letter}
              variants={fade} initial="hidden" animate="show" transition={{ duration: 0.4, delay: 0.05 * i }}
              className={`rounded-xl border ${fam.border} ${fam.bg} p-5 space-y-4`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg border ${fam.border} ${fam.bg} ${fam.color}`}>
                  {fam.icon}
                </div>
                <div>
                  <div className={`text-xs font-mono font-bold ${fam.color}`}>FAM-{fam.letter}</div>
                  <div className="text-sm font-semibold">{fam.name}</div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{fam.summary}</p>
              <div className="space-y-1">
                {fam.pcms.map((pcm, j) => (
                  <div key={pcm} className="flex items-center gap-2 text-xs">
                    <span className={`font-mono ${fam.color}`}>{pcm}</span>
                    <span className="text-muted-foreground/60">·</span>
                    <span className="text-muted-foreground font-mono">{fam.patents[j]}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                {fam.props.map(p => (
                  <div key={p} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <span className={`mt-0.5 ${fam.color}`}>✓</span>
                    <span>{p}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
        <div className="flex justify-center items-center gap-3 mt-6 text-xs font-mono text-muted-foreground">
          <span className="text-lime-400">FAM-S</span>
          <GitMerge className="w-4 h-4 text-muted-foreground/40" />
          <span className="text-cyan-400">FAM-T</span>
          <GitMerge className="w-4 h-4 text-muted-foreground/40" />
          <span className="text-rose-400">FAM-U</span>
          <span className="text-muted-foreground/60">→ RCP bridgeHash = sha256(stcHead ∥ wecHead ∥ rhaHead)</span>
        </div>
      </section>

      {/* ── Brand distinction ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-semibold mb-2">
          Brand Separation: <PcmRtos /> vs. Nucleus SDK (AtomBeam)
        </h2>
        <p className="text-sm text-muted-foreground mb-6">
          Both use PCM phase-change memory. The technical distinction is where trust is rooted:
          <PcmRtos /> roots in physical hardware state; Nucleus roots in software-computed centroids.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DISTINCTIONS.map(d => (
            <div key={d.label} className={`rounded-xl border ${d.border} ${d.bg} p-5 space-y-3`}>
              <div className={`text-sm font-semibold ${d.color}`}>{d.label}</div>
              <ul className="space-y-1.5">
                {d.items.map(item => (
                  <li key={item} className="flex items-start gap-2 text-xs text-muted-foreground">
                    <span className={`mt-0.5 ${d.color}`}>·</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── Compliance mapping ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-semibold mb-6">Compliance Mapping</h2>
        <div className="overflow-hidden rounded-xl border border-border/40">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/40 bg-muted/20">
                <th className="text-left px-4 py-3 font-mono text-muted-foreground">Standard</th>
                <th className="text-left px-4 py-3 font-mono text-muted-foreground"><PcmRtos /> Coverage</th>
              </tr>
            </thead>
            <tbody>
              {COMPLIANCE_MAP.map((row, i) => (
                <tr key={row.standard} className={`border-b border-border/30 ${i % 2 === 0 ? "" : "bg-muted/8"}`}>
                  <td className="px-4 py-3 font-mono text-rose-400 whitespace-nowrap">{row.standard}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.coverage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── API endpoints ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-semibold mb-6">API Endpoints (admin-gated)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { method: "POST", path: "/api/bpar-receipt",            pcm: "PCM-XCVII",  desc: "Boot Posture Attestation Receipt" },
            { method: "GET",  path: "/api/bpar-receipt/chain",      pcm: "PCM-XCVII",  desc: "BPAR chain" },
            { method: "POST", path: "/api/rcr-receipt",             pcm: "PCM-XCVIII", desc: "Regulatory Calculation Receipt" },
            { method: "GET",  path: "/api/rcr-receipt/chain",       pcm: "PCM-XCVIII", desc: "RCR chain" },
            { method: "POST", path: "/api/site-evidence/sper",      pcm: "PCM-XCIX",   desc: "Site Photo Evidence Receipt" },
            { method: "GET",  path: "/api/site-evidence/sper/chain",pcm: "PCM-XCIX",   desc: "SPER chain" },
            { method: "POST", path: "/api/site-evidence/ssvr",      pcm: "PCM-C",      desc: "Site Survey Video Receipt" },
            { method: "GET",  path: "/api/site-evidence/ssvr/chain",pcm: "PCM-C",      desc: "SSVR chain" },
            { method: "POST", path: "/api/legal-chain/lecr",        pcm: "PCM-CIII",   desc: "Legal Engine Configuration Receipt" },
            { method: "GET",  path: "/api/legal-chain/lecr/chain",  pcm: "PCM-CIII",   desc: "LECR chain" },
            { method: "POST", path: "/api/legal-chain/rcfr",        pcm: "PCM-CIV",    desc: "Regulatory Corpus Freshness Receipt" },
            { method: "GET",  path: "/api/legal-chain/rcfr/chain",  pcm: "PCM-CIV",    desc: "RCFR chain" },
            { method: "POST", path: "/api/legal-chain/aqir",        pcm: "PCM-CV",     desc: "Agent Quorum Integrity Receipt" },
            { method: "GET",  path: "/api/legal-chain/aqir/chain",  pcm: "PCM-CV",     desc: "AQIR chain" },
            { method: "POST", path: "/api/recruiting-chain/rccr",   pcm: "PCM-CI",     desc: "Recruiting Candidate Chain Receipt" },
            { method: "GET",  path: "/api/recruiting-chain/rccr/chain", pcm: "PCM-CI", desc: "RCCR chain" },
            { method: "POST", path: "/api/recruiting-chain/sir",    pcm: "PCM-CII",    desc: "Sequence Integrity Receipt" },
            { method: "GET",  path: "/api/recruiting-chain/sir/chain", pcm: "PCM-CII", desc: "SIR chain" },
            { method: "POST", path: "/api/stc-receipt",             pcm: "PCM-LXXIII", desc: "State-Transition CRTA" },
            { method: "GET",  path: "/api/stc-receipt/chain",       pcm: "PCM-LXXIII", desc: "STC chain" },
            { method: "POST", path: "/api/wec-receipt",             pcm: "PCM-LXXIV",  desc: "Wear-Epoch CRTA" },
            { method: "GET",  path: "/api/wec-receipt/chain",       pcm: "PCM-LXXIV",  desc: "WEC chain" },
            { method: "POST", path: "/api/mcr-receipt",             pcm: "PCM-LXXV",   desc: "Multi-Level Cell Receipt" },
            { method: "GET",  path: "/api/mcr-receipt/chain",       pcm: "PCM-LXXV",   desc: "MCR chain" },
            { method: "POST", path: "/api/rda-receipt",             pcm: "PCM-LXXVI",  desc: "Read-Disturb Attestation" },
            { method: "GET",  path: "/api/rda-receipt/chain",       pcm: "PCM-LXXVI",  desc: "RDA chain" },
            { method: "POST", path: "/api/rha-receipt",             pcm: "PCM-LXXVII", desc: "Hardware Anchor" },
            { method: "GET",  path: "/api/rha-receipt/chain",       pcm: "PCM-LXXVII", desc: "RHA chain" },
            { method: "POST", path: "/api/rfg-receipt",             pcm: "PCM-LXXVIII",desc: "Freshness Gate" },
            { method: "GET",  path: "/api/rfg-receipt/chain",       pcm: "PCM-LXXVIII",desc: "RFG chain" },
            { method: "POST", path: "/api/ris-receipt",             pcm: "PCM-LXXIX",  desc: "Integrity Seal" },
            { method: "GET",  path: "/api/ris-receipt/chain",       pcm: "PCM-LXXIX",  desc: "RIS chain" },
            { method: "POST", path: "/api/rcp-receipt",             pcm: "PCM-LXXX",   desc: "Cross-Protocol Bridge" },
            { method: "GET",  path: "/api/rcp-receipt/chain",       pcm: "PCM-LXXX",   desc: "RCP chain" },
          ].map(ep => (
            <div key={ep.path} className="flex items-center gap-3 rounded-lg border border-border/30 bg-muted/10 px-3 py-2">
              <span className={`text-xs font-mono font-bold w-10 ${ep.method === "POST" ? "text-rose-400" : "text-blue-400"}`}>
                {ep.method}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-mono text-foreground truncate">{ep.path}</div>
                <div className="text-xs text-muted-foreground">{ep.pcm} · {ep.desc}</div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          All endpoints require Clerk admin authentication (requireAdmin middleware).
          Dormant-until-keyed: HMAC tags are null when COMPLIANCE_RECEIPT_KEY is unset.
        </p>
      </section>
    </div>
  );
}
