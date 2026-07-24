import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Film, Layers, Wifi, TrendingDown, GitBranch, CheckCircle2,
  ChevronRight, Play, RotateCcw, AlertTriangle, ArrowRight,
  BarChart2, Cpu, Eye, ExternalLink,
} from "lucide-react";
import {
  PATENT_38, PATENT_39, PATENT_40, PATENT_41, PATENT_42, PATENT_43,
  PATENT_409, PATENT_410, PATENT_411, PATENT_412,
} from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── Web Crypto helpers ───────────────────────────────────────────────────────
const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
async function sha(d: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ─── Demo simulation ──────────────────────────────────────────────────────────
interface GopResult   { gopIdx: number; iFrameHash: string; merkleRoot: string; frameCount: number }
interface QualResult  { session: number; psnr: number; ssim: number; chainHead: string }
interface RateResult  { ratio: number; psnrFloor: number; rqaHead: string; floorMet: boolean }
interface VcgrResult  { vcgrRoot: string; gcertRef: string }
interface DriftResult { delta: number; kwwWeight: number; driftHead: string; exceeded: boolean }

interface VideoCodecDemoResult {
  scenario:    "clean" | "drift";
  deployment:  string;
  sensor:      string;
  gops:        GopResult[];
  quality:     QualResult[];
  rate:        RateResult;
  vcgr:        VcgrResult;
  drift?:      DriftResult;
  vstlHead?:   string;
  vtprChain?:  { step: number; format: string; tprHead: string; qualityVerdict: string }[];
  vtprRoot?:   string;
  ms: number;
}

const DEPLOYMENT = "hermes3-isr-drone-2026-jul";
const SENSOR     = "CAM-FWD-01";

async function runVideoCodec(scenario: "clean" | "drift"): Promise<VideoCodecDemoResult> {
  const t0 = performance.now();

  // ── GBC: I-frame commitment chain (3 GOPs) ──────────────────────────────────
  const gops: GopResult[] = await Promise.all([0, 1, 2].map(async (i) => {
    const iFrameHash  = await sha(`iframe:gop${i}:session=2026-07-16T08:${String(i * 12).padStart(2, "0")}:00Z`);
    const frameHashes = await Promise.all([0, 1, 2, 3].map(j => sha(`frame:gop${i}:f${j}:hash`)));
    // I-frame as mandatory leaf 0 (GBC.1)
    const leaf0 = iFrameHash;
    const leaf1 = await sha(`${frameHashes[0]}:${frameHashes[1]}`);
    const leaf2 = await sha(`${frameHashes[2]}:${frameHashes[3]}`);
    const merkleRoot = await sha(`${leaf0}:${leaf1}:${leaf2}`);
    return { gopIdx: i, iFrameHash, merkleRoot, frameCount: 4 };
  }));

  // ── PQA: quality chain over the session ─────────────────────────────────────
  const baseSession1Psnr = scenario === "drift" ? 41.8 : 42.3;
  const baseSession2Psnr = scenario === "drift" ? 34.1 : 42.6;  // Degraded if drift
  const qualityData = [
    { session: 1, psnr: baseSession1Psnr, ssim: scenario === "drift" ? 0.931 : 0.947 },
    { session: 2, psnr: baseSession2Psnr, ssim: scenario === "drift" ? 0.782 : 0.949 },
  ];
  let prevQHead = "0000000000000000";
  const quality: QualResult[] = await Promise.all(qualityData.map(async (q) => {
    const psnrInt  = Math.round(q.psnr * 100);
    const ssimInt  = Math.round(q.ssim * 10000);
    const chainHead = await h(`pqa:prev=${prevQHead}:psnr=${psnrInt}:ssim=${ssimInt}:session=${q.session}`);
    prevQHead = chainHead;
    return { ...q, chainHead };
  }));

  // ── RQA: rate-quality attestation ───────────────────────────────────────────
  const compressionRatio = 4.21;
  const psnrFloor = 38.0;
  const rqaFloorMet = baseSession1Psnr >= psnrFloor;
  const rqaHead = await h(`rqa:ratio=${Math.round(compressionRatio * 1000)}:psnrFloor=${Math.round(psnrFloor * 100)}:met=${rqaFloorMet}:qualHead=${quality[0]!.chainHead}`);

  // ── VCGR-CR: aggregate codec receipts into governance root ──────────────────
  const gopMerkleChain = await sha(gops.map(g => g.merkleRoot).join(":"));
  const vcgrRoot = await h(`vcgr:deployment=${DEPLOYMENT}:sensor=${SENSOR}:gop-chain=${gopMerkleChain}:pqa-head=${quality[0]!.chainHead}:rqa=${rqaHead}:window=08:00:00-08:36:00Z`);
  const gcertRef = await h(`gcert-evidence:vcgr=${vcgrRoot}:deployment=${DEPLOYMENT}`);
  const vcgr: VcgrResult = { vcgrRoot, gcertRef };

  // ── VSTL-CR: video + telemetry link (clean scenario) ────────────────────────
  let vstlHead: string | undefined;
  if (scenario === "clean") {
    const mtlHead = await h("mtl-cr:hermes3-isr-drone:telemetry:gps+imu+sensor-state");
    const cstbRoot = await sha(`cstb:cam-fwd=${gops[0]!.merkleRoot}:cam-side=${gops[1]!.merkleRoot}:cam-down=${gops[2]!.merkleRoot}:jitter=12ms`);
    vstlHead = await h(`vstl:cstb=${cstbRoot}:mtl=${mtlHead}:vcgr=${vcgrRoot}:co-capture=verified`);
  }

  // ── VQDR-CR: video quality drift ─────────────────────────────────────────────
  let drift: DriftResult | undefined;
  if (scenario === "drift") {
    const psnrDelta = quality[0]!.psnr - quality[1]!.psnr;  // positive = degraded
    const tau = 10000, beta = 0.9, deltaT = 1800000; // 30 min idle
    const kwwWeight = Math.exp(-Math.pow(deltaT / tau, beta));
    const weightedDrift = psnrDelta * (1 + (1 - kwwWeight) * 0.5);  // idle amplifies drift
    const exceeded = weightedDrift > 5.0;  // 5dB PSNR drift threshold
    const driftHead = await h(`vqdr:session1=${quality[0]!.chainHead}:session2=${quality[1]!.chainHead}:psnr-delta=${Math.round(psnrDelta * 100)}:kww=${Math.round(kwwWeight * 1000)}:exceeded=${exceeded}`);
    drift = { delta: psnrDelta, kwwWeight, driftHead, exceeded };
  }

  // ── VTPR-CR: transcoding provenance chain ────────────────────────────────────
  const formats  = ["RAW H.265 (capture)", "H.265 → AV1 (distribution)", "AV1 → MKV/VP9 (archive)"];
  const verdicts = ["QUALITY_PRESERVED", "QUALITY_PRESERVED", "QUALITY_BOUNDED"];
  let prevTprHead = vcgrRoot;
  const vtprChain = await Promise.all(formats.map(async (fmt, i) => {
    const tprHead = await h(`tpr:src=${prevTprHead}:transcoder=${fmt.replace(/\s/g, "-")}:verdict=${verdicts[i]}:psnr-floor=${psnrFloor}`);
    prevTprHead = tprHead;
    return { step: i + 1, format: fmt, tprHead, qualityVerdict: verdicts[i]! };
  }));
  const vtprRoot = await h(`vtpr:chain=${vtprChain.map(t => t.tprHead).join(":")}:steps=3:gap=none:vcgr=${vcgrRoot}`);

  return {
    scenario, deployment: DEPLOYMENT, sensor: SENSOR,
    gops, quality, rate: { ratio: compressionRatio, psnrFloor, rqaHead, floorMet: rqaFloorMet },
    vcgr, drift, vstlHead, vtprChain, vtprRoot,
    ms: Math.round(performance.now() - t0),
  };
}

// ─── Foundation video inventions (existing, submitted 2026-07-07) ─────────────
const FOUNDATION = [
  { pcm: "PCM-XVIII", id: "TRP", gp: "GP-#38", patent: PATENT_38, title: "Temporal Residual PCM",
    desc: "KWW-gated inter-frame residual codec. φ_t < θ_scene → scene cut + state reset. L∞ ≤ ε → PSNR ≥ 20·log₁₀(255/ε). Proved PSNR lower bound on every lossy frame.", color: "text-primary" },
  { pcm: "PCM-XIX",  id: "PQA", gp: "GP-#39", patent: PATENT_39, title: "Perceptual Quality Attestation",
    desc: "Binds PSNR + block-SSIM into a CRTA-compatible chain tag. PSNR ≥ T_dB → linf ≤ ε(T). HMAC over {prevTag, psnrInt, ssimInt, frameHash, seq} eliminates float serialisation variance.", color: "text-cyan-300" },
  { pcm: "PCM-XX",   id: "RQA", gp: "GP-#40", patent: PATENT_40, title: "Rate-Quality Attestation",
    desc: "Binds compression ratio + PSNR floor into one receipt. PSNR floor is antitone in compressionRatio — inflated ratio cannot coexist with a high quality claim. Closes the unattested '4× compression' gap.", color: "text-green-400" },
  { pcm: "PCM-XXI",  id: "GBC", gp: "GP-#41", patent: PATENT_41, title: "GOP Boundary Commitment",
    desc: "I-frame SHA-256 as mandatory Merkle leaf 0. Splice attacks replacing frames between GOP boundaries are detectable. gopIndex strictly increasing — reordered GOPs hard-gate.", color: "text-amber-300" },
  { pcm: "PCM-XXII", id: "TPR", gp: "GP-#42", patent: PATENT_42, title: "Transcoding Provenance Receipt",
    desc: "Transcoding (H.264→AV1, abcodec→H.265) destroys all VeriGate evidence families. TPR binds source CRTA chain head to transcoded output — format conversion is governed, not a chain break.", color: "text-violet-400" },
  { pcm: "PCM-XXIII",id: "CSTB",gp: "GP-#43", patent: PATENT_43, title: "Cross-Stream Temporal Binding",
    desc: "Multi-sensor sync Merkle root over sorted stream heads. CSTB.1: substituting any stream breaks the root. CSTB.2: jitter bound is monotone-increasing in stream count. Master chain inheritance.", color: "text-orange-400" },
];

// ─── FAM-VC governance inventions ─────────────────────────────────────────────
const FAM_VC = [
  {
    pcm: "PCM-CCXCVI", id: "VCGR-CR", gp: "GP-#409", patent: PATENT_409,
    icon: Layers, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Video Codec Governance Receipt",
    subtitle: "Aggregates GBC + PQA + RQA into a single Nucleus-chain governance root — the bridge from per-frame receipts to GCERT-CR",
    what: "The six existing video codec inventions each produce per-frame or per-GOP receipts. No mechanism aggregates these into a single Nucleus-chain-compatible governance artifact that can be referenced from GCERT-CR, authorized by AUTH-CR, or archived in LONG-CR. VCGR-CR is that aggregation: binds the GBC-XXI GOP Merkle root (I-frame commitment chain), the PQA-XIX quality chain head (PSNR + SSIM over a session window), and the RQA-XX rate-quality chain head (compression ratio + PSNR floor attestation) into a single governance root. Any change to any codec receipt within the window breaks the VCGR-CR root. The governance artifact is tamper-evident end-to-end from frame capture to chain reference.",
    why: "Before VCGR-CR, the six video inventions proved what the video is. But a governance chain (GCERT-CR) had no way to reference them — they were codec artifacts, not governance receipts. VCGR-CR is the translation layer. Every AI system that processes video inputs now has a path to make its video evidence part of the governance chain.",
    claims: ["VCGR.1 — multi-receipt aggregation (GBC-XXI + PQA-XIX + RQA-XX → governance root)", "VCGR.2 — GCERT-CR reference binding (root usable as evidence in governance chain)", "VCGR.3 — session identity and temporal window binding", "VCGR.4 — codec configuration binding (TRP ε + PQA PSNR floor + RQA ratio bound)"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Measure 2.5 · DoD ISR AI governance", "CMMC AU.2-3.3.1 · EU AI Act Art. 10 (video data governance)"],
  },
  {
    pcm: "PCM-CCXCVII", id: "VSTL-CR", gp: "GP-#410", patent: PATENT_410,
    icon: Wifi, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Video Stream Telemetry Link",
    subtitle: "Binds CSTB multi-stream video Merkle root to MTL-CR telemetry chain — the video+telemetry governance link for ISR and autonomous systems",
    what: "Deployed AI systems that process video also produce telemetry streams — positioning data, sensor state, environmental readings. CSTB-XXIII proves multiple video streams were captured in a bounded time window. FAM-NP MTL-CR proves telemetry integrity. But no primitive binds CSTB's multi-stream video Merkle root to the deployment's MTL-CR telemetry chain head. VSTL-CR is that link: binds CSTB-XXIII sync Merkle root + MTL-CR telemetry chain head + VCGR-CR governance root into a single Nucleus chain artifact. For an ISR drone: proves that video streams AND telemetry stream were captured in the same temporal window under the same deployment identity.",
    why: "A surveillance or ISR AI system that can prove its video receipts (VCGR-CR) but cannot prove the video and telemetry were co-captured in the same window is still vulnerable to a substitution attack — real telemetry, replaced video. VSTL-CR closes this with the co-capture proof.",
    claims: ["VSTL.1 — CSTB-XXIII + MTL-CR binding (video sync + telemetry chain in one receipt)", "VSTL.2 — VCGR-CR integration (video governance root feeds into VSTL)", "VSTL.3 — temporal co-location proof (jitter bound extends to video+telemetry co-capture)", "VSTL.4 — GCERT-CR reference path (VSTL-CR usable as sensor fusion evidence)"],
    standards: ["EO 14110 §4.2 · DoD ISR AI fusion governance · NATO STANAG 4586", "NIST AI RMF Measure 2.5 · EU AI Act Art. 10 (multi-modal AI data governance)"],
  },
  {
    pcm: "PCM-CCXCVIII", id: "VQDR-CR", gp: "GP-#411", patent: PATENT_411,
    icon: TrendingDown, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Video Quality Drift Receipt",
    subtitle: "Continuous governance for AI video INPUT quality — KWW-weighted PSNR drift feeds into BDRFT-CR, triggering EMRG-CR if the camera degrades",
    what: "PQA-XIX attests quality per-session. BDRFT-CR attests behavioral drift in model outputs. But no primitive monitors video INPUT quality drift over time and feeds it into the Nucleus continuous governance chain. A degraded camera, dirty lens, or accumulated compression artifacts causes the AI system to perceive degraded video without triggering any governance alert. VQDR-CR computes the signed PSNR floor delta between consecutive VCGR-CR session quality chain heads, applies the KWW coherence model (φ_t = exp(−(Δt/τ)^β)) to weight quality decay by idle time, and produces a drift receipt that feeds into BDRFT-CR as a video-input quality dimension.",
    why: "An AI system operating on degraded video is not the same system that was governed and authorized. VQDR-CR is the governance primitive that makes video input quality a first-class governance dimension — drift in camera quality triggers the same EMRG-CR / REVK-CR pathway as drift in model behavior.",
    claims: ["VQDR.1 — session-to-session VCGR-CR quality delta (PSNR + ratio + GOP gap)", "VQDR.2 — KWW-weighted quality decay (idle time gates acceptable drift)", "VQDR.3 — BDRFT-CR integration (VQDR-CR feeds as video-input dimension)", "VQDR.4 — EMRG-CR / REVK-CR pathway trigger on threshold crossing"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Measure 2.5 (input quality monitoring)", "DoD AI ATO continuous monitoring · EU AI Act Art. 9 · ISO/IEC 42001"],
  },
  {
    pcm: "PCM-CCXCIX", id: "VTPR-CR", gp: "GP-#412", patent: PATENT_412,
    icon: GitBranch, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Video Transcoding Provenance Governance Receipt",
    subtitle: "Chains N TPR receipts into a Nucleus governance artifact — court-admissible video lineage from capture through every format conversion",
    what: "TPR-XXII proves a single transcoding event. Video evidence for governance and legal purposes undergoes multiple transcoding steps: raw capture → lossless archive → lossy distribution → format-converted discovery export. Each step destroys the previous TPR-XXII chain. VTPR-CR chains N consecutive TPR-XXII receipts into a Nucleus-level governance receipt that proves full lineage from original capture to current format. A gap in the TPR chain (a step without a receipt) is provably detectable. The VTPR-CR root can be presented in a legal discovery package as a court-admissible provenance record. When combined with ZKAG-CR (FAM-ZK), VTPR-CR supports tiered disclosure of transcoding lineage.",
    why: "Without VTPR-CR, video that passes through three format conversions loses its governance chain at every step. The chain of custody that existed at capture is gone by the time the evidence reaches a courtroom or IG audit. VTPR-CR is the first mechanism that maintains cryptographic video lineage through the complete multi-step transcoding lifecycle.",
    claims: ["VTPR.1 — chained TPR-XXII binding (N-step transcoding lineage in one receipt)", "VTPR.2 — gap detection (missing TPR step creates verifiable chain break)", "VTPR.3 — LONG-CR archival path (VTPR-CR root archives with governance chain)", "VTPR.4 — ZKAG-CR tiered disclosure (court-admissible disclosure with tiered lineage access)"],
    standards: ["EO 14110 §4.2 · FRE 901/902 (authentication of digital evidence)", "NIST SP 800-101 Rev 1 (digital forensics chain of custody) · DoD ISR video preservation", "EU AI Act Art. 12 · CJIS Security Policy §5.4"],
  },
];

// ─── Demo component ───────────────────────────────────────────────────────────
type DemoView = "codec" | "governance" | "drift" | "transcoding";

function VideoCodecDemo() {
  const [result, setResult] = useState<VideoCodecDemoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"clean" | "drift">("clean");
  const [view, setView] = useState<DemoView>("codec");

  const run = useCallback(async (s: "clean" | "drift") => {
    setRunning(true); setResult(null); setView("codec");
    setResult(await runVideoCodec(s));
    setRunning(false);
  }, []);

  const VIEWS: { id: DemoView; label: string }[] = [
    { id: "codec",       label: "GBC + PQA + RQA" },
    { id: "governance",  label: "VCGR-CR + VSTL-CR" },
    { id: "drift",       label: "VQDR-CR drift" },
    { id: "transcoding", label: "VTPR-CR lineage" },
  ];

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
          <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/60 bg-primary/5">
            Hermes 3 ISR Drone · fwd camera
          </span>
        </div>
        <div className="text-sm text-muted-foreground">Video codec governance chain — from I-frame commitment to GCERT-CR evidence</div>
      </div>

      <div className="px-5 py-3 border-b border-border/20 flex flex-wrap gap-2 items-center">
        <button onClick={() => setScenario("clean")}
          className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${scenario === "clean" ? "text-primary border-primary/40 bg-primary/10" : "text-muted-foreground border-border/40 hover:border-border"}`}>
          Clean session
        </button>
        <button onClick={() => setScenario("drift")}
          className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${scenario === "drift" ? "text-amber-300 border-amber-500/40 bg-amber-500/10" : "text-muted-foreground border-border/40 hover:border-border"}`}>
          Camera degradation (VQDR-CR drift)
        </button>
        <button onClick={() => run(scenario)} disabled={running}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50">
          <Play className="w-3 h-3" /> {running ? "Computing…" : "Run chain"}
        </button>
      </div>

      {!result && !running && (
        <div className="px-5 py-8 text-center text-sm text-muted-foreground">
          Press <span className="text-primary font-mono">Run chain</span> to generate the full video codec governance receipt chain.
        </div>
      )}
      {running && <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">Building video codec governance chain…</div>}

      {result && (
        <div>
          <div className="flex overflow-x-auto border-b border-border/30">
            {VIEWS.map(v => (
              <button key={v.id} onClick={() => setView(v.id)}
                className={`px-4 py-2.5 text-xs font-mono whitespace-nowrap transition-colors border-b-2 ${view === v.id ? "border-primary text-primary bg-primary/5" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                {v.label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-4">

            {/* Codec receipts */}
            {view === "codec" && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">GBC — I-frame commitment chain ({result.gops.length} GOPs)</div>
                <div className="space-y-2">
                  {result.gops.map(g => (
                    <div key={g.gopIdx} className="rounded border border-amber-500/20 bg-amber-500/5 p-3 text-xs space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-amber-300">GOP-{g.gopIdx}</span>
                        <span className="text-muted-foreground/50">{g.frameCount} frames · I-frame is Merkle leaf 0</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-muted-foreground/50 w-24 shrink-0">I-frame SHA-256</span>
                        <span className="font-mono text-amber-300/80">{g.iFrameHash}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-muted-foreground/50 w-24 shrink-0">GOP Merkle root</span>
                        <span className="font-mono text-foreground/70">{g.merkleRoot}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider mt-4">PQA — quality chain</div>
                <div className="space-y-2">
                  {result.quality.map(q => {
                    const drifted = q.psnr < 38;
                    return (
                      <div key={q.session} className={`rounded border p-3 text-xs space-y-1 ${drifted ? "border-red-500/20 bg-red-500/5" : "border-cyan-500/20 bg-cyan-500/5"}`}>
                        <div className={`font-mono font-semibold ${drifted ? "text-red-400" : "text-cyan-300"}`}>
                          Session {q.session}: PSNR {q.psnr.toFixed(1)} dB · SSIM {q.ssim.toFixed(3)} {drifted ? "⚠ below floor" : "✓"}
                        </div>
                        <div className="flex gap-2"><span className="text-muted-foreground/50 w-20 shrink-0">PQA chain head</span><span className="font-mono text-foreground/70">{q.chainHead}</span></div>
                      </div>
                    );
                  })}
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider mt-4">RQA — rate-quality attestation</div>
                <div className={`rounded border p-3 text-xs space-y-1 ${result.rate.floorMet ? "border-green-500/20 bg-green-500/5" : "border-red-500/20 bg-red-500/5"}`}>
                  <div className={`font-mono font-semibold ${result.rate.floorMet ? "text-green-400" : "text-red-400"}`}>
                    Ratio {result.rate.ratio}× · Floor {result.rate.psnrFloor} dB · {result.rate.floorMet ? "FLOOR MET ✓" : "FLOOR VIOLATED ✗"}
                  </div>
                  <div className="flex gap-2"><span className="text-muted-foreground/50 w-20 shrink-0">RQA chain head</span><span className="font-mono text-foreground/70">{result.rate.rqaHead}</span></div>
                  <div className="text-muted-foreground/50 text-[13px]">Antitone: ratio 4.21× cannot coexist with floor violation at ≥38 dB</div>
                </div>
              </>
            )}

            {/* Governance roots */}
            {view === "governance" && (
              <>
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-3 text-xs">
                  <div className="text-[13px] font-mono text-primary uppercase tracking-wider">VCGR-CR — Video Codec Governance Receipt</div>
                  <div className="space-y-1.5">
                    {[
                      ["Deployment", result.deployment],
                      ["Sensor", result.sensor],
                      ["GOP chain bound", result.gops.map(g => g.merkleRoot.slice(0, 6)).join("→")],
                      ["PQA head bound",  result.quality[0]!.chainHead],
                      ["RQA head bound",  result.rate.rqaHead],
                    ].map(([k, v]) => (
                      <div key={k} className="flex gap-2">
                        <span className="text-muted-foreground/50 w-28 shrink-0">{k}</span>
                        <span className="font-mono text-foreground/80 break-all">{v}</span>
                      </div>
                    ))}
                  </div>
                  <div className="rounded border border-primary/30 bg-background/60 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">VCGR-CR: </span><span className="text-primary">{result.vcgr.vcgrRoot}</span>
                  </div>
                  <div className="rounded border border-primary/20 bg-background/40 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">GCERT-CR ref: </span><span className="text-primary/70">{result.vcgr.gcertRef}</span>
                  </div>
                  <div className="text-muted-foreground/50 text-[13px]">This GCERT-CR reference can now be included as evidence within the full Nucleus governance chain. AUTH-CR can authorize a deployment whose governance includes this video codec evidence.</div>
                </div>

                {result.vstlHead ? (
                  <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-4 space-y-2 text-xs">
                    <div className="text-[13px] font-mono text-cyan-300 uppercase tracking-wider">VSTL-CR — Video + Telemetry Link</div>
                    <div className="text-muted-foreground">CSTB multi-stream video Merkle root + MTL-CR telemetry chain head + VCGR-CR governance root bound into a single sensor fusion governance receipt.</div>
                    <div className="rounded border border-cyan-500/20 bg-background/40 px-3 py-2 font-mono">
                      <span className="text-muted-foreground/50">VSTL-CR: </span><span className="text-cyan-300">{result.vstlHead}</span>
                    </div>
                    <div className="text-muted-foreground/50 text-[13px]">Proves: video streams AND telemetry stream co-captured in the same 36-minute window under the same deployment identity.</div>
                  </div>
                ) : (
                  <div className="rounded border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-300">
                    VSTL-CR skipped in drift scenario — telemetry link requires a clean VCGR-CR session to be meaningful.
                  </div>
                )}
              </>
            )}

            {/* Drift */}
            {view === "drift" && (
              <>
                {result.scenario === "clean" ? (
                  <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-4 text-xs space-y-2">
                    <div className="text-green-400 font-semibold">No quality drift detected — run with "Camera degradation" scenario to see VQDR-CR in action</div>
                    <div className="space-y-1">
                      {result.quality.map(q => (
                        <div key={q.session} className="flex items-center gap-2 text-muted-foreground">
                          <CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />
                          Session {q.session}: PSNR {q.psnr.toFixed(1)} dB — within threshold (floor 38.0 dB)
                        </div>
                      ))}
                    </div>
                  </div>
                ) : result.drift ? (
                  <>
                    <div className="rounded-lg border border-red-500/30 bg-red-500/8 p-4 space-y-3 text-xs">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                        <span className="text-red-400 font-semibold">VQDR-CR: Video quality drift threshold exceeded — governance alert triggered</span>
                      </div>
                      <div className="space-y-1.5">
                        {[
                          ["Session 1 PSNR", `${result.quality[0]!.psnr.toFixed(1)} dB (baseline)`],
                          ["Session 2 PSNR", `${result.quality[1]!.psnr.toFixed(1)} dB (degraded)`],
                          ["PSNR delta",     `−${result.drift.delta.toFixed(1)} dB ⚠ exceeds 5.0 dB threshold`],
                          ["KWW weight",     `${result.drift.kwwWeight.toFixed(4)} (30 min idle amplifies drift)`],
                        ].map(([k, v]) => (
                          <div key={k} className="flex gap-2">
                            <span className="text-muted-foreground/50 w-28 shrink-0">{k}</span>
                            <span className={`font-mono ${typeof v === "string" && v.includes("⚠") ? "text-red-400" : "text-foreground/80"}`}>{v}</span>
                          </div>
                        ))}
                      </div>
                      <div className="rounded border border-red-500/20 bg-background/40 px-3 py-2 font-mono">
                        <span className="text-muted-foreground/50">VQDR-CR: </span><span className="text-red-400">{result.drift.driftHead}</span>
                      </div>
                      <div className="text-muted-foreground/50">This VQDR-CR feeds into BDRFT-CR as video-input quality dimension. If AUTH-CR drift threshold is exceeded, EMRG-CR fires → REVK-CR evaluation begins.</div>
                    </div>
                    <div className="rounded border border-amber-500/20 bg-amber-500/5 p-3 text-xs space-y-1">
                      <div className="text-amber-300 font-semibold">Downstream cascade:</div>
                      {["VQDR-CR threshold crossed → BDRFT-CR updated (video-input dimension)", "BDRFT-CR > COND-CR condition → EMRG-CR evaluation", "EMRG-CR flags capability degradation → REVK-CR evaluation begins"].map(s => (
                        <div key={s} className="flex items-center gap-2 text-muted-foreground"><ArrowRight className="w-3 h-3 text-amber-300 shrink-0" />{s}</div>
                      ))}
                    </div>
                  </>
                ) : null}
              </>
            )}

            {/* Transcoding */}
            {view === "transcoding" && result.vtprChain && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">VTPR-CR — 3-step transcoding provenance chain</div>
                <div className="space-y-2">
                  {result.vtprChain.map((t) => (
                    <div key={t.step} className={`rounded border p-3 text-xs space-y-1 ${t.qualityVerdict === "QUALITY_PRESERVED" ? "border-green-500/20 bg-green-500/5" : "border-amber-500/20 bg-amber-500/5"}`}>
                      <div className="flex items-center gap-2">
                        <span className={`font-mono font-semibold ${t.qualityVerdict === "QUALITY_PRESERVED" ? "text-green-400" : "text-amber-300"}`}>
                          Step {t.step}: {t.format}
                        </span>
                        <span className={`text-[13px] border rounded px-1 py-0.5 font-mono ${t.qualityVerdict === "QUALITY_PRESERVED" ? "text-green-400 border-green-500/30 bg-green-500/5" : "text-amber-300 border-amber-500/30 bg-amber-500/5"}`}>
                          {t.qualityVerdict}
                        </span>
                      </div>
                      <div className="flex gap-2"><span className="text-muted-foreground/50 w-20 shrink-0">TPR receipt</span><span className="font-mono text-foreground/70">{t.tprHead}</span></div>
                    </div>
                  ))}
                </div>
                <div className="rounded border border-violet-500/20 bg-violet-500/5 px-4 py-3 font-mono text-xs">
                  <span className="text-muted-foreground/50">VTPR-CR (full lineage root): </span>
                  <span className="text-violet-300">{result.vtprRoot}</span>
                </div>
                <div className="text-xs text-muted-foreground border border-border/30 rounded p-3 space-y-1">
                  <div className="font-semibold text-foreground/80">Chain properties:</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />3 TPR receipts chained — no gap detected</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />VCGR-CR bound into chain root — original capture provenance preserved</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />LONG-CR archivable — VTPR-CR root ready for governance archive</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />ZKAG-CR compatible — tiered disclosure available for court discovery</div>
                </div>
              </>
            )}

            <div className="text-[13px] font-mono text-muted-foreground/40">Generated in {result.ms}ms · Web Crypto SHA-256 + HMAC-SHA-256</div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Architecture diagram ─────────────────────────────────────────────────────
function ArchDiagram() {
  const codec = [
    { id: "TRP", label: "TRP · PCM-XVIII", sub: "Temporal residual" },
    { id: "PQA", label: "PQA · PCM-XIX",  sub: "PSNR + SSIM chain" },
    { id: "RQA", label: "RQA · PCM-XX",   sub: "Ratio + PSNR floor" },
    { id: "GBC", label: "GBC · PCM-XXI",  sub: "I-frame Merkle" },
    { id: "TPR", label: "TPR · PCM-XXII", sub: "Transcode receipt" },
    { id: "CSTB",label: "CSTB · PCM-XXIII",sub: "Multi-stream sync" },
  ];
  const bridge = [
    { id: "VCGR", label: "VCGR-CR", sub: "Codec → governance root", color: "text-primary border-primary/30 bg-primary/5" },
    { id: "VSTL", label: "VSTL-CR", sub: "Video + telemetry link",  color: "text-cyan-300 border-cyan-500/30 bg-cyan-500/5" },
    { id: "VQDR", label: "VQDR-CR", sub: "Quality drift monitor",   color: "text-amber-300 border-amber-500/30 bg-amber-500/5" },
    { id: "VTPR", label: "VTPR-CR", sub: "Transcoding lineage",     color: "text-violet-400 border-violet-500/30 bg-violet-500/5" },
  ];
  const chain = [
    { label: "GCERT-CR",  sub: "Governance certification chain" },
    { label: "AUTH-CR",   sub: "Deployment authorization" },
    { label: "LONG-CR",   sub: "Annual archive" },
  ];
  return (
    <div className="rounded-xl border border-border/40 bg-card/40 p-5">
      <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-5">Integration architecture</div>
      <div className="grid sm:grid-cols-3 gap-6 items-start">
        {/* Existing codec */}
        <div>
          <div className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">6 codec inventions (submitted)</div>
          <div className="space-y-1.5">
            {codec.map(c => (
              <div key={c.id} className="rounded border border-border/40 bg-background/40 px-2.5 py-1.5 text-xs">
                <div className="font-mono text-foreground/80">{c.label}</div>
                <div className="text-muted-foreground/50 text-[13px]">{c.sub}</div>
              </div>
            ))}
          </div>
        </div>
        {/* FAM-VC bridge */}
        <div className="flex flex-col items-center">
          <div className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">FAM-VC bridge (new)</div>
          <div className="space-y-1.5 w-full">
            {bridge.map(b => (
              <div key={b.id} className={`rounded border px-2.5 py-1.5 text-xs ${b.color}`}>
                <div className="font-mono font-semibold">{b.label}</div>
                <div className="text-[13px] opacity-70">{b.sub}</div>
              </div>
            ))}
          </div>
          <div className="text-[13px] font-mono text-muted-foreground/40 mt-2 text-center">GP-#409–412 · preparing</div>
        </div>
        {/* Nucleus governance chain */}
        <div>
          <div className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">Nucleus governance chain</div>
          <div className="space-y-1.5">
            {chain.map(c => (
              <div key={c.label} className="rounded border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-xs">
                <div className="font-mono text-primary font-semibold">{c.label}</div>
                <div className="text-muted-foreground/50 text-[13px]">{c.sub}</div>
              </div>
            ))}
            <div className="text-[13px] text-muted-foreground/40 px-1">
              → ZKRC-CR (ZK commitment)<br />
              → ZKAG-CR (tiered disclosure)<br />
              → REVK-CR (kill switch)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function NucleusVideoCodec() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [showFoundation, setShowFoundation] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Video Codec Governance — FAM-VC · Guardian Posse" description="Six submitted video codec inventions bridged into the Nucleus governance chain — temporal residuals, perceptual quality, GOP boundaries, rate-distortion, and transcoding provenance as first-class governance artifacts." path="/nucleus-video-codec" />

        {/* Hero */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            {["FAM-VC", "GUARDIAN POSSE IP"].map(t => <span key={t} className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">{t}</span>)}
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">GP-#409–#412 · PREPARING</span>
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCXCVI–CCXCIX</span>
            <span className="text-[13px] font-mono border border-green-500/30 rounded px-1.5 py-0.5 text-green-400/70 bg-green-500/5">GP-#38–43 · SUBMITTED 2026-07-07</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">Video Codec Governance</h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            Six submitted video inventions prove what the video is — temporal residuals, perceptual quality, GOP boundaries, rate-distortion, transcoding provenance, cross-stream sync. FAM-VC bridges all six into the Nucleus governance chain, making video evidence a first-class governance artifact for AI systems that see the world.
          </p>
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-primary mb-2">The integration gap</div>
            <div className="text-sm text-muted-foreground space-y-1">
              <div>TRP/PQA/RQA/GBC/TPR/CSTB receipts live in the VeriGate codec world. They prove video integrity. But a Nucleus GCERT-CR has no way to reference them — there is no bridge receipt that aggregates codec evidence into the governance chain.</div>
              <div className="font-mono text-xs mt-2 space-y-0.5">
                <div><span className="text-muted-foreground/50">Before FAM-VC:</span> Video receipts and governance chain are parallel, unlinked systems.</div>
                <div><span className="text-primary">After FAM-VC:</span> VCGR-CR → GCERT-CR → AUTH-CR. Video evidence is a governed, authorized, archivable artifact.</div>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-supply-chain" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              ← Model Supply Chain
            </Link>
            <Link href="/nucleus-post-quantum" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              Post-Quantum Chain →
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-violet-400 border border-violet-500/30 rounded px-3 py-1.5 hover:bg-violet-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Video Codec Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        {/* Architecture */}
        <div>
          <h2 className="text-xl font-bold mb-4">Integration Architecture</h2>
          <ArchDiagram />
        </div>

        {/* Foundation inventions */}
        <div>
          <button onClick={() => setShowFoundation(v => !v)}
            className="w-full flex items-center justify-between px-0 py-2 text-left group">
            <h2 className="text-xl font-bold">Video Codec Foundation <span className="text-sm font-normal text-green-400 ml-2">· 6 inventions · submitted 2026-07-07</span></h2>
            <ChevronRight className={`w-5 h-5 text-muted-foreground transition-transform ${showFoundation ? "rotate-90" : ""}`} />
          </button>
          {showFoundation && (
            <div className="mt-3 grid sm:grid-cols-2 gap-3">
              {FOUNDATION.map(f => (
                <div key={f.id} className="rounded-lg border border-border/40 bg-background/40 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-mono font-bold ${f.color}`}>{f.id}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.pcm} · {f.gp}</span>
                    <span className="text-[13px] font-mono border border-green-500/30 rounded px-1 py-0.5 text-green-400 bg-green-500/5">SUBMITTED</span>
                  </div>
                  <div className="text-sm font-semibold text-foreground/90">{f.title}</div>
                  <div className="text-xs text-muted-foreground">{f.desc}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        </ScrollReveal>

        <ScrollReveal delay={60}>
        {/* FAM-VC inventions */}
        <div>
          <h2 className="text-xl font-bold mb-5">FAM-VC — Four Governance Bridge Inventions</h2>
          <div className="space-y-3">
            {FAM_VC.map((inv, i) => {
              const Icon = inv.icon; const open = openIdx === i;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                  <button onClick={() => setOpenIdx(open ? null : i)} className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left">
                    <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}><Icon className={`w-4 h-4 ${inv.color}`} /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                        <span className="text-[13px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">{inv.gp} · {inv.patent.stage.toUpperCase()}</span>
                      </div>
                      <div className="font-semibold">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4 pt-4">
                      <p className="text-sm text-muted-foreground">{inv.what}</p>
                      <p className="text-sm text-muted-foreground italic">{inv.why}</p>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-1">{inv.claims.map(c => <div key={c} className="text-xs font-mono text-foreground/80 flex gap-2"><span className={inv.color}>·</span>{c}</div>)}</div>
                        <div className="space-y-1">{inv.standards.map(s => <div key={s} className="text-xs text-muted-foreground flex gap-2"><span className={inv.color}>·</span>{s}</div>)}</div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Demo */}
        <div>
          <h2 className="text-xl font-bold mb-2">Live Video Codec Governance Demo</h2>
          <p className="text-sm text-muted-foreground mb-5">
            ISR drone forward camera. Four tabs: codec receipts (GBC/PQA/RQA), governance root (VCGR-CR + VSTL-CR), quality drift (VQDR-CR), and transcoding lineage (VTPR-CR). Switch to "Camera degradation" to see VQDR-CR drift trigger the governance cascade.
          </p>
          <VideoCodecDemo />
        </div>

        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* Patent summary */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">Video Codec Governance · Complete Patent Record</div>
          <div className="mb-3">
            <div className="text-[13px] font-mono text-green-400/70 uppercase tracking-wider mb-2">Foundation (submitted 2026-07-07)</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {FOUNDATION.map(f => (
                <div key={f.id} className="flex items-center gap-2 text-[13px]">
                  <span className={`font-mono w-10 shrink-0 ${f.color}`}>{f.id}</span>
                  <span className="font-mono text-muted-foreground/50 text-[13px] w-20 shrink-0">{f.pcm}</span>
                  <span className="text-foreground/70 truncate">{f.title}</span>
                  <span className="font-mono text-green-400/70 border border-green-500/20 bg-green-500/5 rounded px-1 py-0.5 text-[13px] shrink-0">SUBMITTED</span>
                </div>
              ))}
            </div>
          </div>
          <div className="border-t border-border/20 pt-3">
            <div className="text-[13px] font-mono text-primary/60 uppercase tracking-wider mb-2">FAM-VC bridge (preparing)</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {FAM_VC.map(inv => (
                <div key={inv.id} className="flex items-center gap-2 text-[13px]">
                  <span className={`font-mono w-16 shrink-0 ${inv.color}`}>{inv.id}</span>
                  <span className="font-mono text-muted-foreground/50 text-[13px] w-28 shrink-0">{inv.pcm}</span>
                  <span className="text-foreground/70 truncate">{inv.title}</span>
                  <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px] shrink-0">PREPARING</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            <span className="font-mono text-foreground/70">10 total video patents</span> — 6 codec foundation (submitted) + 4 FAM-VC governance bridge (preparing).
            Next free: <span className="font-mono text-primary/70">GP-#413 · PCM-CCC</span>.
          </div>
        </div>

        </ScrollReveal>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-supply-chain" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">← Model Supply Chain</Link>
          <Link href="/nucleus-post-quantum" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">Post-Quantum Chain →</Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">Full PCM Portfolio →</Link>
        </div>

        <LandingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Video Codec Governance"
          subtitle="FAM-VC · GP-#409–#412 · Nucleus AI Governance Chain"
          accent="violet"
          items={[
            { label: "VCGR-CR", desc: "Video Codec Governance Root — aggregates all six VeriGate codec receipts (TRP/PQA/RQA/GBC/TPR/CSTB) into a single GCERT-CR-compatible governance chain anchor." },
            { label: "VSTL-CR", desc: "Video Stream Lifecycle Receipt — tracks video stream lifecycle events (ingestion, transcoding, archival) with governance chain binding from capture to archive." },
            { label: "VQDR-CR", desc: "Video Quality Drift Receipt — monitors frame-level quality degradation over time and triggers governance cascade when perceptual thresholds are crossed." },
            { label: "VTPR-CR", desc: "Video Transcoding Provenance Receipt — cryptographic lineage chain proving each transcoding hop preserved content integrity within authorized codec parameters." },
          ]}
        />
      </div>
    </div>
  );
}
