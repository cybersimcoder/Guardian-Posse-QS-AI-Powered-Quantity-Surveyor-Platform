/**
 * Nuclear Decommissioning — Synthetic Telemetry Demo + Real API Chain
 *
 * Bridges MARSSIM survey data, ALARA dose events, and contamination
 * mapper readings to the VeriGate audit chain. Every survey result
 * gets hash-anchored (SHA-256 by default, hash-agile to CNSA 2.0
 * SHA-384/512 — see PCM-XL/HACR), CRTA-chained, and (where co-located)
 * bundled into a Gap B MARSSIM co-location proof.
 *
 * Guardian Posse dark theme.
 */
import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { API_BASE } from "@/lib/api";
import { motion, AnimatePresence } from "framer-motion";
import { sha256hex } from "@workspace/verigate-contract";
import DonateButton from "@/components/DonateButton";
import {
  Activity,
  Shield,
  Layers,
  Radio,
  ChevronRight,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Database,
  Zap,
  Cpu,
  GitBranch,
  FileText,
  Building2,
  ArrowUpRight,
  Droplets,
  Waves,
  FlaskConical,
  Radiation,
  ArrowRight,
  GitMerge,
  BookOpen,
  MapPin,
} from "lucide-react";

// ─── constants ──────────────────────────────────────────────────────────────

const BASE = import.meta.env.BASE_URL;
const HOT_ROOMS  = ["2013 Cell", "Rm 3017", "Rm 2007", "Rm 1004", "Rm 2019"];
const GRID_ROWS  = "ABCDEFGHIJ".split("");
const GRID_COLS  = ["a","b","c","d","e","f"];
const INSTRUMENTS = [
  "Ludlum 2241-2 / 44-9 pancake",
  "Mirion RDS-31",
  "Thermo FH-40GL",
  "Bicron RSO-5",
  "Berthold LB 6500",
];
const DELTA_MS = 180; // Gap B synchrony window

function randGrid() {
  return `${GRID_ROWS[Math.floor(Math.random() * GRID_ROWS.length)]}${GRID_COLS[Math.floor(Math.random() * GRID_COLS.length)]}`;
}
function randRoom() { return HOT_ROOMS[Math.floor(Math.random() * HOT_ROOMS.length)]; }
function randInst() { return INSTRUMENTS[Math.floor(Math.random() * INSTRUMENTS.length)]; }
function randFloat(lo: number, hi: number, dp = 1) {
  return +(Math.random() * (hi - lo) + lo).toFixed(dp);
}

// ─── survey ingestion types ─────────────────────────────────────────────────

type ToolSource =
  | "MARSSIM WRS"
  | "Contamination Mapper"
  | "ALARA Dose Budget"
  | "Air Sample Calc"
  | "NDA Report Builder";

type SurveyReading = {
  id: string;
  tool: ToolSource;
  room: string;
  grid: string;
  instrument: string;
  label: string;       // human-readable measurement
  regulation: string;
  verdict: "PASS" | "FAIL" | "WARN" | "DATA";
  ts: number;
  hash: string;
};

const TOOL_COLORS: Record<ToolSource, string> = {
  "MARSSIM WRS":          "text-cyan-400",
  "Contamination Mapper": "text-yellow-400",
  "ALARA Dose Budget":    "text-orange-400",
  "Air Sample Calc":      "text-violet-400",
  "NDA Report Builder":   "text-rose-400",
};

const TOOL_SLUGS: Record<ToolSource, string> = {
  "MARSSIM WRS":          "/kojie-tools/wrs-calculator",
  "Contamination Mapper": "/kojie-tools/contamination-mapper",
  "ALARA Dose Budget":    "/kojie-tools/alara-dose-budget",
  "Air Sample Calc":      "/kojie-tools/air-sample-calculator",
  "NDA Report Builder":   "/kojie-tools/nda-report",
};

function generateReading(seq: number): SurveyReading {
  const room = randRoom();
  const grid = randGrid();
  const ts   = Date.now();
  const tool: ToolSource = (
    [
      "MARSSIM WRS",
      "Contamination Mapper",
      "ALARA Dose Budget",
      "Air Sample Calc",
      "NDA Report Builder",
    ] as ToolSource[]
  )[seq % 5];

  let label = "";
  let regulation = "";
  let verdict: SurveyReading["verdict"] = "DATA";

  if (tool === "MARSSIM WRS") {
    const W_s        = randFloat(1.2, 3.8);
    const W_critical = randFloat(2.0, 4.2);
    const pass       = W_s <= W_critical;
    label      = `WRS: W_s=${W_s} / W_crit=${W_critical} · n=42 · m=41`;
    regulation = "NUREG-1575 §9.3.3 · 10 CFR 20.1402";
    verdict    = pass ? "PASS" : "FAIL";
  } else if (tool === "Contamination Mapper") {
    const dpm        = randFloat(120, 2400, 0);
    const dcgl       = 1000;
    const removable  = randFloat(8, 32, 1);
    const elevated   = dpm > dcgl;
    label      = `${dpm.toLocaleString()} dpm/100cm² · removable ${removable}% · ${elevated ? "ELEVATED" : "below DCGL"}`;
    regulation = "10 CFR 835.603 · MARSSIM DCGL_W";
    verdict    = elevated ? "WARN" : "PASS";
  } else if (tool === "ALARA Dose Budget") {
    const dose    = randFloat(0.04, 0.58);
    const al1pct  = randFloat(12, 81, 0);
    label      = `Dose: ${dose} mSv · AL-1 ${al1pct}% · Task RT-2026-${String(40 + seq).padStart(3,"0")}`;
    regulation = "NRC RG 8.29 · 10 CFR 20.1101(b)";
    verdict    = al1pct > 75 ? "WARN" : "DATA";
  } else if (tool === "Air Sample Calc") {
    const dacFrac = randFloat(0.02, 0.38, 3);
    const vol     = randFloat(40, 200, 0);
    label      = `DAC fraction: ${dacFrac} · vol: ${vol} L · ${dacFrac < 0.1 ? "< 10% DAC" : "Investigational"}`;
    regulation = "10 CFR 835.209 · NRC RP Handbook";
    verdict    = dacFrac < 0.1 ? "PASS" : "WARN";
  } else {
    const isotope = ["C-14", "H-3", "Co-60", "Cs-137", "Ni-63"][seq % 5];
    const act     = randFloat(0.08, 4.2, 2);
    label      = `${isotope}: ${act} µCi · container Cat-A · DOE/RW-0006`;
    regulation = "10 CFR 61.55 · DOE/RW-0006";
    verdict    = "DATA";
  }

  const hash = sha256hex(`${tool}:${room}:${grid}:${label}:${ts}:${seq}`);
  return { id: `R-${seq.toString().padStart(4,"0")}`, tool, room, grid, instrument: randInst(), label, regulation, verdict, ts, hash };
}

// ─── Nuclear water problem data ─────────────────────────────────────────────

const WATER_SITES = [
  {
    site: "Hanford Site, WA", agency: "DOE-EM",
    color: "text-amber-400", border: "border-amber-500/30", bg: "bg-amber-500/6",
    contamination: "Cs-137 · Sr-90 · Tritium · TcO₄⁻",
    scale: "~200 billion gallons contaminated groundwater migrating toward Columbia River",
    inventions: "GP-#132/135/136", href: "/nuclear-water-wells",
  },
  {
    site: "Savannah River Site, SC", agency: "DOE-EM",
    color: "text-rose-400", border: "border-rose-500/30", bg: "bg-rose-500/6",
    contamination: "H-3 (Tritium) · Cs-137 · Sr-90 · organic solvents",
    scale: "127M+ gal high-level waste in tanks; tritium plume in Tuscaloosa aquifer",
    inventions: "GP-#132/133/134", href: "/nuclear-water-wells",
  },
  {
    site: "Idaho National Lab, ID", agency: "DOE-EM",
    color: "text-blue-400", border: "border-blue-500/30", bg: "bg-blue-500/6",
    contamination: "Sr-90 · Tc-99 · I-129 · industrial solvents",
    scale: "Snake River Plain Aquifer — drinking water for 300,000 people downstream",
    inventions: "GP-#132/133/137", href: "/nuclear-water-wells",
  },
  {
    site: "Colorado River Basin", agency: "USBR + IBWC",
    color: "text-teal-400", border: "border-teal-500/30", bg: "bg-teal-500/6",
    contamination: "U-mill tailings · Salinity TDS >2,000 mg/L · diversion over-allocation",
    scale: "40M people · 7 states · Mexico · 2021 first-ever Tier 1 shortage",
    inventions: "GP-#210–215", href: "/colorado-river-chain",
  },
];

const WATER_INNOVATIONS = [
  {
    id: "GP-#132", pcm: "FAM-NW", abbr: "GWC-CR",
    name: "Groundwater Contamination CRTA Receipt",
    subtitle: "Real-time tritium/Sr-90/Cs-137 sealed per sample cycle — tampered results diverge the chain on next verification, not the next NRC inspection.",
    color: "text-amber-400", border: "border-amber-500/40", bg: "bg-amber-500/6",
    icon: <FlaskConical className="w-6 h-6" />,
  },
  {
    id: "GP-#135", pcm: "FAM-NW", abbr: "RTW-AR",
    name: "Radiological Trace-in-Water Attestation",
    subtitle: "MARSSIM-compatible sample provenance at the instrument — chain-of-custody substitution detected cryptographically, not by inspectors.",
    color: "text-rose-400", border: "border-rose-500/40", bg: "bg-rose-500/6",
    icon: <Radiation className="w-6 h-6" />,
  },
  {
    id: "GP-#136", pcm: "FAM-NW", abbr: "WMP-BR",
    name: "Water Monitoring Plan Balance Receipt",
    subtitle: "GWC + WQA + TDR bridged into one unified receipt — the full site water compliance posture as a single verifiable hash.",
    color: "text-sky-400", border: "border-sky-500/40", bg: "bg-sky-500/6",
    icon: <GitMerge className="w-6 h-6" />,
  },
  {
    id: "GP-#211", pcm: "FAM-CRW", abbr: "ELV-SR",
    name: "Reservoir Elevation Sync Receipt",
    subtitle: "Lake Mead 1,075 ft shortage trigger sealed at the gauge sensor before USBR SCADA entry — the declaration that cuts 512,000 acre-feet.",
    color: "text-blue-400", border: "border-blue-500/40", bg: "bg-blue-500/6",
    icon: <Waves className="w-6 h-6" />,
  },
  {
    id: "GP-#212", pcm: "FAM-CRW", abbr: "SAL-CR",
    name: "Salinity Accountability CRTA Receipt",
    subtitle: "IBWC Minute 242 binational compensation sealed at the border sensor — adversarially verifiable before IBWC database entry.",
    color: "text-teal-400", border: "border-teal-500/40", bg: "bg-teal-500/6",
    icon: <FlaskConical className="w-6 h-6" />,
  },
  {
    id: "GP-#214", pcm: "FAM-CRW", abbr: "CRW-BR",
    name: "Colorado River Water Bridge Receipt",
    subtitle: "DIV + ELV + SAL + COM bridged into one compact root — full water accountability posture across the Law of the River.",
    color: "text-indigo-400", border: "border-indigo-500/40", bg: "bg-indigo-500/6",
    icon: <Droplets className="w-6 h-6" />,
  },
];

const WATERSHEDS = [
  { label: "Colorado River Chain",  href: "/colorado-river-chain",   icon: <Droplets className="w-4 h-4" />,    color: "text-teal-400",   border: "border-teal-500/25" },
  { label: "Nuclear Water Wells",   href: "/nuclear-water-wells",    icon: <FlaskConical className="w-4 h-4" />, color: "text-amber-400",  border: "border-amber-500/25" },
  { label: "Water Treatment Chain", href: "/water-treatment-chain",  icon: <Activity className="w-4 h-4" />,    color: "text-cyan-400",   border: "border-cyan-500/25" },
  { label: "Water Conservation",    href: "/water-conservation",     icon: <Waves className="w-4 h-4" />,       color: "text-blue-400",   border: "border-blue-500/25" },
  { label: "Water Deluge Chain",    href: "/water-deluge-chain",     icon: <Database className="w-4 h-4" />,    color: "text-sky-400",    border: "border-sky-500/25" },
];

const GP_FIELD_NOTES = [
  {
    date: "Jun 15, 2026",
    title: "Hanford's Groundwater Problem Is a Chain-of-Custody Problem",
    excerpt: "200 billion gallons of contaminated groundwater is moving toward the Columbia River. The monitoring network runs on self-reported readings and quarterly NRC inspections. A hardware-rooted CRTA chain changes the trust model — not the sensors.",
    tag: "FIELD NOTE · FAM-NW", color: "text-amber-400", border: "border-amber-500/30",
    href: "/nuclear-water-wells",
  },
  {
    date: "Jun 28, 2026",
    title: "The Colorado River Shortage That Wasn't Verified",
    excerpt: "The first Tier 1 shortage in Colorado River history was declared on a SCADA gauge reading — written after the measurement, updatable before the official filing. The ELV-SR receipt would have made it adversarially verifiable at the sensor.",
    tag: "FIELD NOTE · FAM-CRW", color: "text-teal-400", border: "border-teal-500/30",
    href: "/colorado-river-chain",
  },
  {
    date: "Jul 10, 2026",
    title: "Why MARSSIM Water Surveys Fail at Attestation",
    excerpt: "NUREG-1575's water body survey requirements are technically sound. The gap is attestation: proving the readings in the report are the readings the instrument produced. VeriGate closes this at the calculator — before the FSS report exists.",
    tag: "FIELD NOTE · NUCLEAR FSS", color: "text-rose-400", border: "border-rose-500/30",
    href: "/nuclear-water-wells",
  },
];

const wFade = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.5 } } };

// ─── Survey Ingestion Ticker ────────────────────────────────────────────────

function SurveyIngestionFeed({ onReading }: { onReading: (r: SurveyReading) => void }) {
  const [readings, setReadings] = useState<SurveyReading[]>([]);
  const seqRef = useRef(0);

  useEffect(() => {
    const emit = () => {
      const r = generateReading(seqRef.current++);
      setReadings(prev => [r, ...prev].slice(0, 8));
      onReading(r);
    };
    emit();
    const iv = setInterval(emit, 2800);
    return () => clearInterval(iv);
  }, [onReading]);

  const verdictStyle: Record<string, string> = {
    PASS: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
    FAIL: "text-red-400 border-red-500/30 bg-red-500/10",
    WARN: "text-yellow-400 border-yellow-500/30 bg-yellow-500/10",
    DATA: "text-sky-400 border-sky-500/30 bg-sky-500/10",
  };

  return (
    <div className="rounded-lg border border-primary/30 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-primary/20 bg-primary/5">
        <div className="flex items-center gap-2">
          <motion.div animate={{ opacity:[1,0.3,1] }} transition={{ duration:2.4, repeat:Infinity }}
            className="w-2 h-2 rounded-full bg-primary" />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            Synthetic survey readings · browser generator · not instrument data
          </span>
        </div>
        <span className="text-xs text-primary/80">demo cadence · ~1 / 2.8 s</span>
      </div>

      <div className="grid grid-cols-[auto_auto_1fr_auto] gap-x-3 px-4 py-1.5 text-xs uppercase tracking-widest text-muted-foreground/70 border-b border-border/20">
        <div>tool</div><div>location</div><div>measurement</div><div>verdict</div>
      </div>

      <div className="h-[280px] overflow-hidden">
        <AnimatePresence initial={false}>
          {readings.map(r => (
            <motion.div
              key={r.id}
              initial={{ opacity:0, backgroundColor:"rgba(0,229,255,0.08)" }}
              animate={{ opacity:1, backgroundColor:"rgba(0,0,0,0)" }}
              transition={{ duration:0.7 }}
              className="border-b border-border/10 last:border-0 px-4 py-2.5"
            >
              <div className="grid grid-cols-[auto_auto_1fr_auto] gap-x-3 items-start">
                <span className={`${TOOL_COLORS[r.tool]} text-xs font-bold w-28 shrink-0 leading-snug`}>
                  {r.tool}
                </span>
                <span className="text-xs text-muted-foreground/80 w-20 shrink-0 leading-snug">
                  {r.room}<br/><span className="text-muted-foreground/70">Grid {r.grid}</span>
                </span>
                <span className="text-xs text-muted-foreground/85 leading-snug break-words">
                  {r.label}
                </span>
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded border shrink-0 ${verdictStyle[r.verdict]}`}>
                  DEMO · {r.verdict}
                </span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground/68 leading-tight">
                {r.regulation} · {r.hash.slice(0,24)}…
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ─── VeriGate Chain Processing ──────────────────────────────────────────────

type ChainFrame = {
  frameIdx: number;
  readingId: string;
  tool: string;
  room: string;
  prevHash: string;
  frameHash: string;
  sessionIdx: number;
};

function VeriGateChainPanel({ latestReading }: { latestReading: SurveyReading | null }) {
  const [frames, setFrames] = useState<ChainFrame[]>([]);
  const stateRef = useRef({ sessionIdx: 0, prevHash: "genesis", frameIdx: 0 });

  useEffect(() => {
    if (!latestReading) return;
    const { sessionIdx, prevHash, frameIdx } = stateRef.current;

    // Simulate a session boundary occasionally (every ~12 frames)
    const newSession = frameIdx > 0 && frameIdx % 12 === 0;
    const actualSession = newSession ? sessionIdx + 1 : sessionIdx;
    const actualPrev    = newSession ? sha256hex(`BOUNDARY:${sessionIdx}:${frameIdx}`) : prevHash;

    const frameHash = sha256hex(`${actualPrev}:${latestReading.hash}:${actualSession}:${frameIdx}`);

    stateRef.current = {
      sessionIdx: actualSession,
      prevHash: frameHash,
      frameIdx: frameIdx + 1,
    };

    setFrames(prev => [
      {
        frameIdx,
        readingId: latestReading.id,
        tool: latestReading.tool,
        room: latestReading.room,
        prevHash: actualPrev,
        frameHash,
        sessionIdx: actualSession,
      },
      ...prev,
    ].slice(0, 6));
  }, [latestReading]);

  const { sessionIdx, frameIdx } = stateRef.current;

  return (
    <div className="rounded-lg border border-emerald-500/30 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-emerald-500/20 bg-emerald-500/5">
        <div className="flex items-center gap-2">
          <motion.div animate={{ opacity:[1,0.3,1] }} transition={{ duration:1.8, repeat:Infinity }}
            className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            Simulated local hash chain — Session S-{String(sessionIdx).padStart(3,"0")}
          </span>
        </div>
        <span className="text-xs text-emerald-400/50">{frameIdx} frames</span>
      </div>

      {/* Chain stats */}
      <div className="grid grid-cols-3 gap-px bg-border/30 border-b border-border/30">
        {[
          { label: "Session",    val: `S-${String(sessionIdx).padStart(3,"0")}` },
          { label: "Frames",     val: String(frameIdx) },
          { label: "Chain head", val: frames[0] ? frames[0].frameHash.slice(0,10) + "…" : "—" },
        ].map(s => (
          <div key={s.label} className="px-4 py-2 bg-background/30">
            <div className="text-xs uppercase tracking-widest text-muted-foreground/75">{s.label}</div>
            <div className="text-xs font-bold text-emerald-400 mt-0.5">{s.val || "—"}</div>
          </div>
        ))}
      </div>

      <div className="h-[200px] overflow-hidden">
        <AnimatePresence initial={false}>
          {frames.map(f => (
            <motion.div
              key={`${f.sessionIdx}-${f.frameIdx}`}
              initial={{ opacity:0, backgroundColor:"rgba(52,211,153,0.10)" }}
              animate={{ opacity:1, backgroundColor:"rgba(0,0,0,0)" }}
              transition={{ duration:0.5 }}
              className="border-b border-border/10 last:border-0 px-4 py-2"
            >
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-emerald-400/70 w-12 shrink-0">
                  F-{String(f.frameIdx).padStart(4,"0")}
                </span>
                <span className="text-xs text-muted-foreground/75 shrink-0 w-24">{f.tool.slice(0,12)}</span>
                <span className="text-xs text-muted-foreground/85 truncate">
                  {f.prevHash.slice(0,14)}… → {f.frameHash.slice(0,14)}…
                </span>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {frames.length === 0 && (
          <div className="h-[200px] flex items-center justify-center text-xs text-muted-foreground/68 uppercase tracking-widest">
            Awaiting first survey reading…
          </div>
        )}
      </div>

      <div className="px-4 py-2 border-t border-border/20 bg-muted/5 text-xs text-muted-foreground/72 font-mono space-y-0.5">
        <div>frameHash = sha256(prevHash ‖ readingHash ‖ sessionIdx ‖ frameIdx)</div>
        <div className="text-emerald-400/60">Demo chain only · does not attest real survey results or prove gap-free operation across reboots</div>
      </div>
    </div>
  );
}

// ─── MARSSIM Co-location Bundle Ticker (Gap B) ──────────────────────────────

const BUNDLE_SENSORS = [
  { id:"γ-scan",   label:"Gamma scan",    color:"text-yellow-400" },
  { id:"n-flux",   label:"Neutron flux",  color:"text-orange-400" },
  { id:"dose-r",   label:"Dose rate",     color:"text-rose-400"   },
];

type BundleRecord = {
  bundleIdx: number;
  room: string;
  grid: string;
  anchor: number;
  streams: Array<{ id:string; label:string; color:string; ts:number; delta:number; hash:string; reading:string }>;
  spread: number;
  withinWindow: boolean;
  bundleHash: string;
  passedDCGL: boolean;
};

function MarssimBundleTicker() {
  const [bundles, setBundles] = useState<BundleRecord[]>([]);
  const idxRef = useRef(0);

  useEffect(() => {
    const emit = () => {
      const idx  = idxRef.current++;
      const room = randRoom();
      const grid = randGrid();
      const anchor = Date.now();

      const streams = BUNDLE_SENSORS.map(s => {
        const jitter = (Math.random() * 2 - 1) * DELTA_MS * 0.85;
        const ts     = anchor + jitter;
        const reading =
          s.id === "γ-scan"  ? `${randFloat(80, 920, 0)} dpm/100cm²` :
          s.id === "n-flux"  ? `${randFloat(0.2, 8.4, 1)} mrem/h` :
                               `${randFloat(0.1, 3.6, 2)} µSv/h`;
        const hash = sha256hex(`${s.id}:${room}:${grid}:${ts.toFixed(0)}:${idx}`);
        return { ...s, ts, delta: jitter, hash, reading };
      });

      const spread = Math.max(...streams.map(s=>s.ts)) - Math.min(...streams.map(s=>s.ts));
      const withinWindow = spread <= 2 * DELTA_MS;
      const bundleHash = sha256hex(streams.map(s=>s.hash).join(":"));
      const passedDCGL = Math.random() > 0.25;

      setBundles(prev => [{bundleIdx:idx, room, grid, anchor, streams, spread, withinWindow, bundleHash, passedDCGL}, ...prev].slice(0,4));
    };

    emit();
    const iv = setInterval(emit, 7500);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="rounded-lg border border-rose-500/30 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-rose-500/20 bg-rose-500/5">
        <div className="flex items-center gap-2">
          <motion.div animate={{ opacity:[1,0.3,1] }} transition={{ duration:3.1, repeat:Infinity }}
            className="w-2 h-2 rounded-full bg-rose-400" />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            Synthetic Gap B example · generated 3-sensor values · not field measurements
          </span>
        </div>
        <span className="text-xs text-rose-400/40">δ={DELTA_MS}ms · ~1 bundle / 7.5s</span>
      </div>

      <div className="h-[320px] overflow-hidden">
        {bundles.length === 0 ? (
          <div className="h-[320px] flex items-center justify-center text-xs text-muted-foreground/68 uppercase tracking-widest">
            Awaiting first co-location bundle…
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {bundles.map(b => (
              <motion.div
                key={b.bundleIdx}
                initial={{ opacity:0, backgroundColor:"rgba(244,63,94,0.10)" }}
                animate={{ opacity:1, backgroundColor:"rgba(0,0,0,0)" }}
                transition={{ duration:0.6 }}
                className="border-b border-border/10 last:border-0 px-4 py-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground/80">
                      Bundle #{String(b.bundleIdx).padStart(4,"0")}
                    </span>
                    <span className="text-xs font-bold text-foreground">{b.room} · Grid {b.grid}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold px-1.5 py-0.5 rounded border ${
                      b.withinWindow
                        ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                        : "text-red-400 border-red-500/30 bg-red-500/10"
                    }`}>
                      {b.withinWindow ? `≤2δ ✓` : `>2δ ✗`}
                    </span>
                    <span className={`text-xs font-bold px-1.5 py-0.5 rounded border ${
                      b.passedDCGL
                        ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                        : "text-red-400 border-red-500/30 bg-red-500/10"
                    }`}>
                      DEMO DCGL · {b.passedDCGL ? "PASS" : "FAIL"}
                    </span>
                    <span className="text-xs text-muted-foreground/72">
                      spread {b.spread.toFixed(1)}ms
                    </span>
                  </div>
                </div>

                <div className="grid gap-1.5">
                  {b.streams.map(s => (
                    <div key={s.id} className="flex items-center gap-3 text-xs">
                      <span className={`${s.color} w-14 font-bold shrink-0`}>{s.id}</span>
                      <span className="text-muted-foreground/85 w-24 shrink-0">{s.reading}</span>
                      <span className="text-muted-foreground/72 w-14 shrink-0">
                        {s.delta >= 0 ? "+" : ""}{s.delta.toFixed(1)}ms
                      </span>
                      <span className="text-muted-foreground/75 truncate">{s.hash.slice(0,20)}…</span>
                    </div>
                  ))}
                </div>

                <div className="text-xs text-muted-foreground/68 truncate">
                  bundleHash: {b.bundleHash.slice(0,40)}…
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      <div className="px-4 py-2 border-t border-border/20 bg-muted/5 text-xs text-muted-foreground/72 font-mono space-y-0.5">
        <div>bundleHash = sha256(γHash ‖ nHash ‖ doseHash) · spread ≤ 2δ proves MARSSIM Class 1 co-location</div>
        <div className="text-rose-400/35">Isabelle: bundle_window_spread · bundle_sync_pairwise (CrossStream_Properties.thy)</div>
      </div>
    </div>
  );
}

// ─── Section head ───────────────────────────────────────────────────────────

function SectionHead({ label, title, sub }: { label:string; title:string; sub?:string }) {
  return (
    <div className="space-y-2 mb-8">
      <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/88">{label}</p>
      <h2 className="font-serif text-2xl md:text-3xl font-bold tracking-tight">{title}</h2>
      {sub && <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">{sub}</p>}
    </div>
  );
}

// ─── Animated hero background ────────────────────────────────────────────────

function HeroNuclear() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      {/* Teal grid */}
      <svg className="absolute inset-0 w-full h-full opacity-[0.04]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="nucGrid" width="44" height="44" patternUnits="userSpaceOnUse">
            <path d="M 44 0 L 0 0 0 44" fill="none" stroke="rgb(20,184,166)" strokeWidth="0.6"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#nucGrid)" />
      </svg>
      {/* Radial decay pulse rings */}
      {[0,1,2,3,4].map(n => (
        <motion.div key={n}
          className="absolute rounded-full border border-teal-400/10"
          style={{ top: "55%", left: "18%", transform: "translate(-50%,-50%)" }}
          animate={{ width: ["20px","1100px"], height: ["20px","1100px"], opacity: [0.5, 0] }}
          transition={{ duration: 7, repeat: Infinity, delay: n * 1.4, ease: "linear" }}
        />
      ))}
      {/* Chain-node particle stream */}
      {[0,1,2,3,4,5,6,7].map(n => (
        <motion.div key={`p${n}`}
          className="absolute w-1 h-1 rounded-full bg-teal-400/70"
          style={{ top: `${13 + n * 9}%` }}
          animate={{ left: ["-2%","102%"], opacity: [0, 0.9, 0.9, 0] }}
          transition={{ duration: 5 + (n % 3) * 1.2, repeat: Infinity, delay: n * 0.85, ease: "linear" }}
        />
      ))}
      {/* Contamination amber glow — upper right */}
      <div className="absolute top-0 right-0 w-72 h-72 rounded-full bg-amber-500/5 blur-3xl" />
      {/* Chain-origin teal glow — bottom left */}
      <div className="absolute bottom-0 left-0 w-96 h-72 rounded-full bg-teal-500/7 blur-3xl" />
      {/* Scrolling water wave at bottom — translateX avoids SVG d-morph issues */}
      <div className="absolute bottom-0 left-0 right-0 h-16 overflow-hidden opacity-[0.14]">
        <svg viewBox="0 0 2400 50" className="absolute bottom-0" style={{ width:"200%", height:"100%" }} preserveAspectRatio="none">
          <motion.g
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: 10, repeat: Infinity, ease: "linear" }}>
            <path
              d="M0,28 C150,4 300,50 450,28 C600,4 750,50 900,28 C1050,4 1200,50 1350,28 C1500,4 1650,50 1800,28 C1950,4 2100,50 2250,28 C2400,4 2400,50 2400,28 L2400,50 L0,50 Z"
              fill="rgb(20,184,166)"
            />
          </motion.g>
        </svg>
      </div>
    </div>
  );
}

// ─── Nuclear Water section ───────────────────────────────────────────────────

function NuclearWaterSection() {
  return (
    <section className="mb-16">
      <div className="flex items-center gap-3 mb-6">
        <motion.div animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 2.6, repeat: Infinity }}
          className="w-2 h-2 rounded-full bg-teal-400" />
        <span className="text-[13px] font-mono uppercase tracking-[0.3em] text-teal-400/80">
          The Nuclear Water Problem · GP Solution
        </span>
      </div>

      <motion.h2 initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }} className="font-serif text-2xl md:text-3xl font-bold mb-3">
        Every Nuclear Site Has a Groundwater Story.
        <br className="hidden md:block" />
        <span className="text-teal-400"> The Chain Has Always Been Paper.</span>
      </motion.h2>
      <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
        viewport={{ once: true }} transition={{ delay: 0.15 }}
        className="text-sm text-muted-foreground mb-8 max-w-3xl leading-relaxed">
        Hanford. Savannah River. Idaho. The Colorado River basin. The same failure repeats across every site:
        readings are taken, data is entered, reports are filed — but the chain between the instrument and
        the regulator's record is paper. Any operator with database access can modify it before inspection.
        VeriGate closes that gap at the instrument, before the network hop.
      </motion.p>

      {/* Site contamination cards */}
      <motion.div className="grid sm:grid-cols-2 gap-4 mb-12"
        variants={{ show: { transition: { staggerChildren: 0.09 } } }}
        initial="hidden" whileInView="show" viewport={{ once: true }}>
        {WATER_SITES.map(site => (
          <motion.a key={site.site} href={site.href} variants={wFade}
            className={`group rounded-2xl border p-5 hover:bg-muted/10 transition-colors block ${site.border} ${site.bg}`}>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <div className={`text-[13px] font-mono uppercase tracking-widest mb-0.5 ${site.color}`}>{site.agency}</div>
                <div className="text-sm font-bold text-foreground">{site.site}</div>
              </div>
              <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 shrink-0 ${site.color} ${site.border}`}>
                {site.inventions}
              </span>
            </div>
            <div className={`text-[13px] font-mono mb-1.5 ${site.color}`}>{site.contamination}</div>
            <div className="text-[13px] font-mono text-muted-foreground/70 leading-relaxed">{site.scale}</div>
            <div className={`text-[13px] font-mono mt-3 opacity-0 group-hover:opacity-80 transition-opacity ${site.color}`}>
              View chain →
            </div>
          </motion.a>
        ))}
      </motion.div>

      {/* PCM Water Innovation Squares */}
      <div className="flex items-center gap-3 mb-6">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent to-border/40" />
        <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground/60">
          GP Water Chain Inventions · FAM-NW + FAM-CRW
        </span>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent to-border/40" />
      </div>
      <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        variants={{ show: { transition: { staggerChildren: 0.07 } } }}
        initial="hidden" whileInView="show" viewport={{ once: true, margin: "-40px" }}>
        {WATER_INNOVATIONS.map(inv => (
          <motion.div key={inv.id} variants={wFade}
            className={`rounded-2xl border p-5 space-y-3 hover:bg-muted/8 transition-colors ${inv.border} ${inv.bg}`}>
            <div className="flex items-start justify-between gap-2">
              <div className={`inline-flex items-center justify-center w-10 h-10 rounded-xl bg-black/30 ${inv.color}`}>
                {inv.icon}
              </div>
              <div className="text-right">
                <span className={`text-[13px] font-mono font-bold border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>
                  {inv.id}
                </span>
                <div className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">{inv.pcm}</div>
              </div>
            </div>
            <div>
              <div className={`text-[13px] font-bold font-mono tracking-widest ${inv.color}`}>{inv.abbr}</div>
              <div className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.name}</div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">{inv.subtitle}</p>
          </motion.div>
        ))}
      </motion.div>
    </section>
  );
}

// ─── Watersheds section (hidden but accessible links) ───────────────────────

function WatershedsSection() {
  return (
    <section className="mb-16 border-t border-border/20 pt-10">
      <div className="flex items-center gap-3 mb-4">
        <Droplets className="w-3.5 h-3.5 text-muted-foreground/35" />
        <span className="text-[13px] font-mono uppercase tracking-[0.3em] text-muted-foreground/40">
          Active Watershed Accountability Chains
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        {WATERSHEDS.map(w => (
          <Link href={w.href} key={w.href}
            className={`group rounded-xl border p-4 hover:bg-muted/10 transition-all ${w.border}`}>
            <div className={`mb-2 opacity-50 group-hover:opacity-100 transition-opacity ${w.color}`}>{w.icon}</div>
            <div className="text-[13px] font-mono text-muted-foreground/45 group-hover:text-muted-foreground/80 transition-colors leading-snug mb-1">
              {w.label}
            </div>
            <div className={`text-[8px] font-mono opacity-0 group-hover:opacity-50 transition-opacity ${w.color}`}>
              Chain →
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ─── GP Field Notes (blog) ───────────────────────────────────────────────────

function FieldNotesSection() {
  return (
    <section className="mb-16 pt-12 border-t border-border/25">
      <SectionHead
        label="GP Field Notes"
        title="Nuclear Water — From the Field"
        sub="Where paper attestation breaks the nuclear water monitoring chain — and where VeriGate closes it."
      />
      <div className="grid sm:grid-cols-3 gap-4">
        {GP_FIELD_NOTES.map(note => (
          <Link href={note.href} key={note.title}
            className={`group rounded-xl border ${note.border} bg-muted/5 hover:bg-muted/10 transition-colors p-5 space-y-3 block`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[8px] font-mono uppercase tracking-widest ${note.color}`}>{note.tag}</span>
              <span className="text-[8px] font-mono text-muted-foreground/40">{note.date}</span>
            </div>
            <h3 className="text-sm font-bold text-foreground leading-snug group-hover:text-primary transition-colors">
              {note.title}
            </h3>
            <p className="text-xs text-muted-foreground/80 leading-relaxed line-clamp-3">{note.excerpt}</p>
            <div className={`text-[13px] font-mono opacity-0 group-hover:opacity-60 transition-opacity flex items-center gap-1 ${note.color}`}>
              <ArrowRight className="w-3 h-3" /> Read more
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function NuclearTelemetry() {
  const [latestReading, setLatestReading] = useState<SurveyReading | null>(null);

  // ── Real API chain state ──────────────────────────────────────────────────
  const [realChain, setRealChain]     = useState<Record<string, unknown> | null>(null);
  const [realAnchors, setRealAnchors] = useState<any[]>([]);
  const [realChainError, setRealChainError] = useState<string | null>(null);
  const [realAnchorsError, setRealAnchorsError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [chainRes, anchorsRes] = await Promise.all([
          fetch(`${API_BASE}verigate/nuclear/chain`),
          fetch(`${API_BASE}verigate/nuclear/anchors?limit=6`),
        ]);
        if (chainRes.ok) {
          const chain = await chainRes.json();
          setRealChain(chain && typeof chain === "object" ? chain : null);
          setRealChainError(chain && typeof chain === "object" ? null : "Chain API returned an invalid response.");
        } else {
          setRealChain(null);
          setRealChainError(`Chain API returned ${chainRes.status}${chainRes.statusText ? ` ${chainRes.statusText}` : ""}.`);
        }
        if (anchorsRes.ok) {
          const payload = await anchorsRes.json();
          if (Array.isArray(payload?.anchors)) {
            setRealAnchors(payload.anchors);
            setRealAnchorsError(null);
          } else {
            setRealAnchors([]);
            setRealAnchorsError("Anchors API returned an invalid response.");
          }
        } else {
          setRealAnchors([]);
          setRealAnchorsError(`Anchors API returned ${anchorsRes.status}${anchorsRes.statusText ? ` ${anchorsRes.statusText}` : ""}.`);
        }
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : "Network request failed.";
        setRealChain(null);
        setRealAnchors([]);
        setRealChainError(`Chain API unavailable: ${message}`);
        setRealAnchorsError(`Anchors API unavailable: ${message}`);
      }
    };
    load();
    const iv = setInterval(load, 15_000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="pt-28 pb-24">
        <div className="container mx-auto px-6 max-w-5xl">

          {/* ── Hero — animated ─────────────────────────────────────── */}
          <div className="relative mb-16 rounded-3xl overflow-hidden border border-teal-500/20 bg-[#030d17] px-8 pt-14 pb-16">
            <HeroNuclear />
            <div className="relative z-10">

              {/* Stagger-animated badge pills */}
              <motion.div className="flex flex-wrap items-center gap-2 mb-6"
                variants={{ show: { transition: { staggerChildren: 0.09 } } }}
                initial="hidden" animate="show">
                {[
                  { label: "Guardian Posse™",         color: "text-teal-400 border-teal-500/40" },
                  { label: "NRC · DOE/EM · 10 CFR 835", color: "text-emerald-400/80 border-emerald-500/30" },
                  { label: "MARSSIM NUREG-1575",       color: "text-yellow-400/70 border-yellow-500/30" },
                  { label: "Synthetic demo · no live instruments", color: "text-rose-400/80 border-rose-500/40" },
                  { label: "Colorado River Chain ↗",  color: "text-blue-400/60 border-blue-500/25" },
                ].map(b => (
                  <motion.span key={b.label}
                    variants={{ hidden: { opacity: 0, x: -12 }, show: { opacity: 1, x: 0 } }}
                    className={`text-xs font-mono uppercase tracking-[0.3em] border px-2 py-1 rounded ${b.color}`}>
                    {b.label}
                  </motion.span>
                ))}
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35, duration: 0.6 }}
                className="font-serif text-4xl md:text-5xl font-bold tracking-tight mb-3 leading-tight">
                The First Self-Verifying
                <br />
                <span className="text-teal-400">Nuclear FSS Package.</span>
              </motion.h1>

              <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="text-xl font-semibold text-foreground/70 mb-5 leading-snug">
                The regulator asked for a tamper-evident audit trail.
                <br className="hidden sm:block" /> We built it into the physics.
              </motion.p>

              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.62 }}>
                <p className="text-base text-muted-foreground leading-relaxed max-w-2xl mb-4">
                  For NRC license holders, DOE/EM contractors, and decommissioning project managers —
                  the bottleneck has never been the survey work. It has been <strong className="text-foreground">attestation</strong>.
                  Proving to a regulator that the data was not touched between the instrument and the Final Status
                  Survey report has always required human sign-off, manual chain-of-custody logs, and weeks of audit review.
                </p>
                <p className="text-base text-muted-foreground leading-relaxed max-w-2xl mb-7">
                  Guardian Posse built a different answer. Every MARSSIM reading, ALARA dose event, and contamination
                  scan is{" "}<span className="text-foreground font-medium">cryptographically receipted the moment it leaves the calculator</span>{" "}—
                  hash-anchored (SHA-256 by default, hash-agile to CNSA 2.0 SHA-384/512) and CRTA-chained before any
                  network hop. Session boundaries are provably gap-free (Gap A). Multi-sensor co-location is a
                  mathematical proof, not a human attestation (Gap B).{" "}
                  <span className="text-foreground font-medium">Any auditor can re-derive the entire chain
                  without trusting the device, the software, or the operator.</span>
                </p>
              </motion.div>

              {/* Audience value cards */}
              <motion.div className="grid sm:grid-cols-3 gap-3 mb-7"
                variants={{ show: { transition: { staggerChildren: 0.1 } } }}
                initial="hidden" whileInView="show" viewport={{ once: true }}>
                {[
                  {
                    icon: <Shield className="w-4 h-4" />, color: "text-teal-400 border-teal-500/25",
                    label: "NRC License Holders",
                    body: "FSS data packages that satisfy NRC NUREG-1575 chain-of-custody requirements automatically — no manual attestation forms.",
                  },
                  {
                    icon: <Building2 className="w-4 h-4" />, color: "text-yellow-400 border-yellow-500/25",
                    label: "DOE / EM Contractors",
                    body: "Automated audit trails replace weeks of manual record review. Every site, every instrument, every reading — receipted and verifiable.",
                  },
                  {
                    icon: <Zap className="w-4 h-4" />, color: "text-emerald-400 border-emerald-500/25",
                    label: "Investors & Partners",
                    body: "First-mover position in a $500B+ nuclear decommissioning market that still runs on paper attestation.",
                  },
                ].map(c => (
                  <motion.div key={c.label} variants={wFade}
                    className={`rounded-xl border ${c.color.split(" ")[1]} bg-black/20 px-4 py-4 space-y-2`}>
                    <div className={`flex items-center gap-2 ${c.color.split(" ")[0]}`}>
                      {c.icon}
                      <span className="text-xs font-bold uppercase tracking-widest">{c.label}</span>
                    </div>
                    <p className="text-xs text-muted-foreground/88 leading-relaxed">{c.body}</p>
                  </motion.div>
                ))}
              </motion.div>

              <div className="flex flex-wrap gap-3">
                <a href="/kojie-tools/#nuclear-vertical"
                  className="inline-flex items-center gap-2 border border-teal-500/60 bg-teal-500/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-teal-400 hover:bg-teal-500/20 transition-colors font-bold">
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Nuclear Tools
                </a>
                <Link href="/verigate-first-use-case"
                  className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
                  Gap A + Gap B Reference
                  <ChevronRight className="w-3 h-3" />
                </Link>
                <Link href="/colorado-river-chain"
                  className="inline-flex items-center gap-2 border border-teal-500/30 bg-teal-500/6 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-teal-400 hover:bg-teal-500/12 transition-colors">
                  <Droplets className="w-3.5 h-3.5" />
                  Colorado River Chain
                </Link>
                <a
                  href="mailto:kojie@guardianposse.com?subject=Nuclear%20Decommissioning%20Partnership"
                  className="inline-flex items-center gap-2 border border-yellow-500/30 bg-yellow-500/5 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-yellow-400 hover:bg-yellow-500/10 transition-colors font-bold">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Partner / License
                </a>
                <DonateButton />
              </div>
            </div>
          </div>

          <NuclearWaterSection />
          <WatershedsSection />

          {/* ── §1 Synthetic ingestion + local demo chain ──────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§1 — Synthetic browser demonstration"
              title="Generated survey examples → local demo hash chain"
              sub="The ticker generates example values in this browser; they are not readings from nuclear tools or instruments. The displayed hashes and local chain are demonstration computations, not a production survey or attestation."
            />
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/75 mb-3">
                  Synthetic example feed — 5 tool-shaped sources
                </p>
                <SurveyIngestionFeed onReading={setLatestReading} />
              </div>
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/75 mb-3">
                  Local synthetic chain — demo frames
                </p>
                <VeriGateChainPanel latestReading={latestReading} />
              </div>
            </div>
          </section>

          {/* ── §2 MARSSIM co-location bundles ─────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§2 — MARSSIM co-location · Gap B"
              title="Three sensors, one cryptographic survey-point proof"
              sub="When gamma, neutron flux, and dose-rate readings arrive from the same grid cell within 2δ = 360 ms, a Gap B bundle is formed. One hash proves all three were co-located in time — satisfying MARSSIM Class 1 multi-sensor survey requirements without operator attestation."
            />
            <MarssimBundleTicker />
          </section>

          {/* ── §3 Connection workflow ─────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§3 — How it connects"
              title="From calculator output to tamper-evident receipt"
              sub="Each nuclear calculator produces a structured result object. VeriGate consumes it, anchors it, and returns a chain receipt that travels with the FSS data package."
            />

            <div className="grid md:grid-cols-4 gap-3 mb-8">
              {[
                {
                  step: "01", icon: <Cpu className="w-4 h-4" />, color: "text-primary border-primary/30",
                  label: "Calculator Output",
                  body: "MARSSIM WRS returns { W_s, W_critical, pass, n, m }. ALARA returns { dose_mSv, al1_pct }. Each is a typed JSON result with a regulation ref.",
                },
                {
                  step: "02", icon: <Shield className="w-4 h-4" />, color: "text-emerald-400 border-emerald-500/30",
                  label: "Hash Anchor",
                  body: "sha256(tool ‖ room ‖ grid ‖ result ‖ ts) by default, hash-agile to CNSA 2.0 SHA-384/512 — computed at the edge before any network hop. The hash is the tamper-evident identity of this exact measurement.",
                },
                {
                  step: "03", icon: <GitBranch className="w-4 h-4" />, color: "text-violet-400 border-violet-500/30",
                  label: "CRTA Chain",
                  body: "frameHash = hash(prevHash ‖ readingHash ‖ sessionIdx ‖ frameIdx), SHA-256 by default with a CNSA 2.0 SHA-384/512 upgrade path. Session boundaries are bound across reboots via Gap A boundary records.",
                },
                {
                  step: "04", icon: <FileText className="w-4 h-4" />, color: "text-rose-400 border-rose-500/30",
                  label: "Receipt",
                  body: "VeriGate returns { chainRoot, sessionIdx, frameIdx, ts, verdictLabel }. Attach to the FSS data package. Any auditor can re-derive the chain without trusting the device.",
                },
              ].map(s => (
                <div key={s.step} className={`rounded-lg border ${s.color.split(" ")[1]} bg-muted/5 px-4 py-4 space-y-2`}>
                  <div className="flex items-center gap-2">
                    <span className={`${s.color.split(" ")[0]}`}>{s.icon}</span>
                    <span className={`text-xs font-mono font-bold ${s.color.split(" ")[0]} border border-current/30 rounded px-1.5 py-0.5`}>{s.step}</span>
                  </div>
                  <p className={`text-xs font-bold uppercase tracking-widest ${s.color.split(" ")[0]}`}>{s.label}</p>
                  <p className="text-xs text-muted-foreground/88 leading-relaxed">{s.body}</p>
                </div>
              ))}
            </div>

            {/* Tool link cards */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {([
                { tool:"MARSSIM WRS" as ToolSource,          desc:"WRS + Sign Test · NUREG-1575 §9.3.3 · outputs W_s/W_critical/pass verdict" },
                { tool:"Contamination Mapper" as ToolSource, desc:"Grid-based smear map · 10 CFR 835.603 · outputs dpm/100cm² + isopleth" },
                { tool:"ALARA Dose Budget" as ToolSource,    desc:"Per-task collective dose · NRC RG 8.29 · outputs dose_mSv + AL triggers" },
                { tool:"Air Sample Calc" as ToolSource,      desc:"Flow×time→DAC fraction · 10 CFR 835.209 · outputs DAC-Hours" },
                { tool:"NDA Report Builder" as ToolSource,   desc:"Gamma spectra → isotope ID · DOE/RW-0006 · outputs container category" },
              ]).map(({ tool, desc }) => (
                <a key={tool} href={TOOL_SLUGS[tool]}
                  className="group flex items-start gap-3 rounded-lg border border-border bg-muted/5 px-4 py-3 hover:bg-muted/10 transition-colors">
                  <div>
                    <p className={`text-xs font-bold uppercase tracking-widest ${TOOL_COLORS[tool]}`}>{tool}</p>
                    <p className="text-xs text-muted-foreground/85 leading-relaxed mt-1">{desc}</p>
                    <p className={`text-xs font-mono mt-2 ${TOOL_COLORS[tool]} opacity-50 group-hover:opacity-100 transition-opacity`}>
                      Open tool →
                    </p>
                  </div>
                  <ExternalLink className="w-3 h-3 text-muted-foreground/70 shrink-0 mt-0.5" />
                </a>
              ))}
            </div>
          </section>

          {/* ── §4 What goes in the FSS package ───────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§4 — FSS report package"
              title="What the verified stack adds to your data package"
              sub="NUREG-1757 Vol. 2 requires that FSS data be traceable, reproducible, and auditable by a third party. VeriGate provides the cryptographic layer that makes those requirements self-evidently satisfied."
            />

            <div className="grid md:grid-cols-2 gap-4">
              {[
                {
                  icon:<Database className="w-4 h-4 text-emerald-400" />, border:"border-emerald-500/30",
                  label:"Session-indexed measurement log",
                  items:[
                    "Every WRS result, smear reading, and dose event in sequence order",
                    "Session boundary records prove no frames were inserted or deleted",
                    "Gap-free across planned outages and watchdog resets (Gap A)",
                    "Independent re-verification path: no trusted server required",
                  ],
                },
                {
                  icon:<Layers className="w-4 h-4 text-rose-400" />, border:"border-rose-500/30",
                  label:"MARSSIM Class 1 co-location bundles",
                  items:[
                    "Each survey grid point gets a bundle hash committing all three sensor streams",
                    "Cryptographic proof that gamma, neutron, and dose-rate were co-located in time",
                    "Spread ≤ 2δ = 360 ms demonstrated, not just asserted by the operator",
                    "NUREG-1575 Class 1 multi-sensor requirement satisfied without attestation",
                  ],
                },
                {
                  icon:<Shield className="w-4 h-4 text-violet-400" />, border:"border-violet-500/30",
                  label:"Per-survey-unit chain receipts",
                  items:[
                    "chainRoot + sessionIdx + frameRange identifies the exact block of measurements",
                    "Attach to the Survey Unit Summary Report per NUREG-1757 §3.7",
                    "Auditor verifies: sha256 the same inputs, get the same root",
                    "Tamper-evident: any change in any reading changes the chain root",
                  ],
                },
                {
                  icon:<Activity className="w-4 h-4 text-primary" />, border:"border-primary/30",
                  label:"GP relay evidence push",
                  items:[
                    "Boundary records + bundle envelopes dispatched to gpcybersecurity.com",
                    "submitEvidence() dormant until CROSS_PLATFORM_SSO_SECRET configured",
                    "compliance_check commands picked up by platform dispatch loop",
                    "Results returned to the Guardian QS project MARSSIM dashboard",
                  ],
                },
              ].map(card => (
                <div key={card.label} className={`rounded-lg border ${card.border} bg-muted/5 px-5 py-4 space-y-2`}>
                  <div className="flex items-center gap-2">
                    {card.icon}
                    <p className="text-sm font-bold text-foreground">{card.label}</p>
                  </div>
                  <ul className="space-y-1.5">
                    {card.items.map(item => (
                      <li key={item} className="flex items-start gap-2 text-xs text-muted-foreground/92 leading-relaxed">
                        <span className="text-muted-foreground/75 shrink-0 mt-0.5 text-xs">›</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* ── §4.5 Real API — server-reported chain state ─────────────── */}
          <section className="mb-12">
            <SectionHead
              label="GP-PCM-TEL-001 · Real API source"
              title="VeriGate Anchor Chain API"
              sub="Independent API data: GET /api/verigate/nuclear/chain and /anchors, polled every 15 seconds. This source is separate from the synthetic browser demo above."
            />

            <div className="mb-3 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3 text-xs font-mono text-primary/90">
              Source: API response only. HTTP errors (including 403) and unavailable responses are shown as errors; no synthetic values are substituted.
            </div>
            {realChainError && (
              <div role="alert" className="mb-3 rounded-lg border border-yellow-500/30 bg-yellow-500/5 px-5 py-4 text-xs font-mono text-yellow-400">
                <AlertTriangle className="w-4 h-4 inline-block mr-2 align-text-bottom" />
                {realChainError}
              </div>
            )}
            {realAnchorsError && (
              <div role="alert" className="mb-3 rounded-lg border border-yellow-500/30 bg-yellow-500/5 px-5 py-4 text-xs font-mono text-yellow-400">
                <AlertTriangle className="w-4 h-4 inline-block mr-2 align-text-bottom" />
                {realAnchorsError}
              </div>
            )}
            {!realChainError && (
              <div className="space-y-4">
                {/* Chain state bar */}
                <div className="rounded-xl border border-primary/25 bg-primary/5 px-5 py-4 space-y-3 font-mono">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Shield className="w-4 h-4 text-primary" />
                    <span className="text-xs font-bold text-primary uppercase tracking-widest">
                      Chain State — API-reported
                    </span>
                    <span className="text-xs text-muted-foreground/75 ml-auto">15 s refresh</span>
                  </div>

                  {realChain ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      {[
                        { label: "Session Idx",      value: String(realChain.sessionIdx ?? "—") },
                        { label: "Frame Idx",         value: String(realChain.frameIdx ?? "—") },
                        { label: "Last Boundary",     value: String(realChain.lastBoundaryFrame ?? "—") },
                        { label: "Updated",           value: realChain.updatedAt ? new Date(realChain.updatedAt as string).toLocaleTimeString() : "—" },
                      ].map(s => (
                        <div key={s.label} className="bg-muted/10 rounded-lg px-3 py-2">
                          <p className="text-muted-foreground/75 text-xs uppercase tracking-widest mb-0.5">{s.label}</p>
                          <p className="text-foreground font-bold">{s.value}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground/75">
                      <Cpu className="w-3.5 h-3.5" /> Awaiting first chain API response…
                    </div>
                  )}

                  {typeof realChain?.chainHead === "string" && realChain.chainHead && (
                    <div className="bg-black/20 rounded px-3 py-1.5 text-xs font-mono">
                      <span className="text-muted-foreground/75 mr-2">chainHead:</span>
                      <span className="text-primary/92 break-all">{realChain.chainHead}</span>
                    </div>
                  )}
                </div>

                {/* Recent real anchors */}
                {!realAnchorsError && realAnchors.length > 0 && (
                  <div className="rounded-xl border border-border overflow-hidden">
                    <div className="bg-muted/10 border-b border-border px-4 py-2 font-mono text-xs uppercase tracking-widest text-muted-foreground/80">
                      Recent Real Anchors
                    </div>
                    <table className="w-full text-xs font-mono">
                      <tbody>
                        {realAnchors.map((a: any, i: number) => (
                          <tr key={i} className="border-b border-border/50 hover:bg-muted/5 transition-colors">
                            <td className="px-3 py-1.5 w-20">
                              <span className={`px-1.5 py-0.5 rounded text-xs border font-bold ${
                                a.record_type === "reading"     ? "text-cyan-400 border-cyan-500/30 bg-cyan-500/10"     :
                                a.record_type === "boundary"    ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" :
                                a.record_type === "calibration" ? "text-yellow-400 border-yellow-500/30 bg-yellow-500/10"  :
                                                                  "text-violet-400 border-violet-500/30 bg-violet-500/10"
                              }`}>{a.record_type}</span>
                            </td>
                            <td className="px-3 py-1.5 text-foreground/90">{a.tool ?? a.record_type}</td>
                            <td className="px-3 py-1.5 text-primary/92">frame {a.frame_idx}</td>
                            <td className="px-3 py-1.5 text-muted-foreground/75 hidden sm:table-cell">
                              {a.frame_hash?.slice(0, 12)}…
                            </td>
                            <td className="px-3 py-1.5 text-muted-foreground/70">
                              {new Date(a.created_at).toLocaleTimeString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {!realAnchorsError && realChain && realAnchors.length === 0 && (
                  <div className="text-xs font-mono text-muted-foreground/75 text-center py-3">
                    No anchors yet — open Guardian QS → MARSSIM project → VeriGate Chain tab to write the first anchor.
                  </div>
                )}

                {/* Link to Guardian QS to write real anchors */}
                <a
                  href="/projects"
                  className="flex items-center gap-3 px-4 py-3 rounded-lg border border-primary/20 bg-primary/5 hover:bg-primary/10 transition-colors text-xs font-mono font-bold text-primary"
                >
                  <GitBranch className="w-4 h-4" />
                  Open Guardian QS → MARSSIM → VeriGate Chain tab to submit survey readings to the real API
                  <ExternalLink className="w-3 h-3 ml-auto" />
                </a>
              </div>
            )}
          </section>

          {/* ── §5 Honesty posture ──────────────────────────────────────── */}
          <section className="mb-16">
            <div className="rounded-lg border border-border bg-muted/5 px-6 py-5">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80 mb-4">
                Honest posture — what this is and is not
              </p>
              <div className="grid md:grid-cols-2 gap-4 text-xs text-muted-foreground/80 leading-relaxed">
                {[
                  { title:"What it IS", mark:"✓", col:"text-emerald-400", items:[
                    "Real sha256 computations from @workspace/verigate-contract in every ticker",
                    "Realistic MARSSIM data vocabulary (WRS W_s/W_critical, dpm/100cm², DAC fractions)",
                    "Gap A + Gap B formally proved — SessionBoundary + CrossStream Isabelle theories, 0 sorry",
                    "The kojie-tools nuclear calculators are production code running real regulations",
                    "Guardian QS MARSSIM project module stores and manages real survey data",
                  ]},
                  { title:"What it IS NOT", mark:"—", col:"text-muted-foreground/75", items:[
                    "Live data from real instruments — readings are simulated surrogates",
                    "A certified NRC measurement system — proofs are mathematical, not regulatory approval",
                    "On-target hardware — all tickers run on build host (not RTOS or field device)",
                    "GP relay live — gpcybersecurity.com Fleet API returns 403 until configured",
                    "Isabelle CI-gated yet — Gap A/B proofs are source-level; promote after build",
                  ]},
                ].map(col => (
                  <div key={col.title} className="space-y-2">
                    <p className={`text-xs font-bold uppercase tracking-widest ${col.col}`}>{col.title}</p>
                    <ul className="space-y-1.5">
                      {col.items.map(item => (
                        <li key={item} className="flex items-start gap-2">
                          <span className={`${col.col} shrink-0 font-mono`}>{col.mark}</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── CTA band ────────────────────────────────────────────────── */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-6 py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-foreground mb-1">Run a real MARSSIM WRS test</p>
              <p className="text-xs text-muted-foreground/88 max-w-lg">
                Open the WRS calculator in kojie-tools, enter your survey data, and get a
                regulation-grounded result that VeriGate can anchor and chain.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <a href="/kojie-tools/wrs-calculator"
                className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold whitespace-nowrap">
                <ExternalLink className="w-3.5 h-3.5" />
                MARSSIM WRS Calc
              </a>
              <a href="/projects"
                className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap">
                Guardian QS Projects
                <ChevronRight className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* ── Linac cross-link ────────────────────────────────────────── */}
          <div className="mt-8 rounded-xl border border-border hover:border-primary/30 bg-muted/5 hover:bg-primary/5 transition-colors p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-mono uppercase tracking-widest text-primary/83 mb-1">Adjacent vertical</p>
              <p className="text-sm font-bold text-foreground mb-1">Radiographic Linac & Optical Lab</p>
              <p className="text-xs text-muted-foreground/85 leading-relaxed max-w-lg">
                Nuclear pressure-vessel NDE uses HD radiographic cameras on linac-based inspection
                rigs. The same VeriGate five-family chain-of-custody that anchors survey telemetry
                here also proves every lossless frame from flat-panel capture to NDE workstation —
                without touching pixel data.
              </p>
            </div>
            <a href={`${BASE}linac`}
              className="shrink-0 inline-flex items-center gap-2 border border-primary/30 bg-primary/10 px-4 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold whitespace-nowrap">
              <ExternalLink className="w-3.5 h-3.5" />
              Linac Frame Integrity
            </a>
          </div>

          <FieldNotesSection />

        </div>
      </main>
    </div>
  );
}
