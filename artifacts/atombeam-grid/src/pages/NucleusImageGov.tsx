import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Image, Layers, TrendingDown, GitBranch, CheckCircle2, ChevronRight, Play, AlertTriangle, ArrowRight, ExternalLink } from "lucide-react";
import { PATENT_413, PATENT_414, PATENT_415, PATENT_416 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";
import { PcmCellGrid } from "@/components/PcmCellGrid";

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

type Tier = "IDENTICAL" | "SIMILAR" | "SUSPECT" | "REJECTED";
function hammingTier(hamming: number): Tier {
  if (hamming === 0) return "IDENTICAL";
  if (hamming <= 25) return "SIMILAR";
  if (hamming <= 45) return "SUSPECT";
  return "REJECTED";
}

interface FrameResult { idx: number; pHash: string; hamming: number; tier: Tier; sha256: string }
interface SessionResult {
  scenario: "clean" | "degraded";
  deployment: string; sensor: string;
  frames: FrameResult[];
  pHashChainHead: string;
  sha256Anchor: string;
  merkleRoot: string;
  crtaHead: string;
  igvrRoot: string;
  gcertRef: string;
  ispqTier: Tier;
  drift?: { deltaHamming: number; kwwWeight: number; driftHead: string; exceeded: boolean };
  discChain?: { step: number; op: string; outHash: string; verdict: string }[];
  discRoot?: string;
  ms: number;
}

async function runImageGov(scenario: "clean" | "degraded"): Promise<SessionResult> {
  const t0 = performance.now();
  const deployment = "hermes3-radiology-ai-2026-jul";
  const sensor = "CAM-XRAY-01";

  const hammingBase = scenario === "degraded" ? [0, 18, 32, 41, 48] : [0, 3, 7, 2, 5];
  const frames: FrameResult[] = await Promise.all(hammingBase.map(async (hamming, idx) => {
    const pHash = await h(`phash:frame${idx}:sensor=${sensor}:hamming=${hamming}`);
    const sha256 = await sha(`raw:frame${idx}:sensor=${sensor}:deploy=${deployment}`);
    return { idx, pHash, hamming, tier: hammingTier(hamming), sha256 };
  }));

  let prevPHash = "0000000000000000";
  for (const f of frames) { prevPHash = await h(`phash-chain:prev=${prevPHash}:phash=${f.pHash}:tier=${f.tier}`); }
  const pHashChainHead = prevPHash;

  const sha256Anchor = await sha(frames.map(f => f.sha256).join(":"));

  const leaves = await Promise.all(frames.map(async f => sha(`leaf:${f.idx}:${f.sha256}`)));
  const l01 = await sha(`${leaves[0]}:${leaves[1]}`);
  const l23 = await sha(`${leaves[2]}:${leaves[3]}`);
  const l4  = leaves[4]!;
  const l0123 = await sha(`${l01}:${l23}`);
  const merkleRoot = await sha(`${l0123}:${l4}`);

  let prevCrta = "0000000000000000";
  for (const f of frames) { prevCrta = await h(`crta:prev=${prevCrta}:sha=${f.sha256}:phash=${f.pHash}:seq=${f.idx}`); }
  const crtaHead = prevCrta;

  const worstTier = frames.map(f => f.tier).reduce<Tier>((w, t) => {
    const order: Tier[] = ["IDENTICAL", "SIMILAR", "SUSPECT", "REJECTED"];
    return order.indexOf(t) > order.indexOf(w) ? t : w;
  }, "IDENTICAL");
  const ispqTier = worstTier;

  const igvrRoot = await h(`igvr:deploy=${deployment}:sensor=${sensor}:phash=${pHashChainHead}:sha256=${sha256Anchor}:merkle=${merkleRoot}:crta=${crtaHead}:tier=${ispqTier}`);
  const gcertRef = await h(`gcert-evidence:igvr=${igvrRoot}:deploy=${deployment}`);

  let drift: SessionResult["drift"];
  if (scenario === "degraded") {
    const meanHamming1 = 3.4;
    const meanHamming2 = hammingBase.slice(1).reduce((a, b) => a + b, 0) / 4;
    const deltaHamming = meanHamming2 - meanHamming1;
    const tau = 86400000, beta = 0.9, deltaT = 7200000;
    const kwwWeight = Math.exp(-Math.pow(deltaT / tau, beta));
    const exceeded = deltaHamming * (1 + (1 - kwwWeight) * 0.5) > 20;
    const driftHead = await h(`iqdr:sess1-mean=${Math.round(meanHamming1 * 10)}:sess2-mean=${Math.round(meanHamming2 * 10)}:delta=${Math.round(deltaHamming * 10)}:kww=${Math.round(kwwWeight * 1000)}:exceeded=${exceeded}`);
    drift = { deltaHamming, kwwWeight, driftHead, exceeded };
  }

  const discOps = ["Resize 1024→512px (distribution)", "Redact PII overlay (legal)", "TIFF→JPEG conversion (archive)"];
  const discVerdicts = ["QUALITY_PRESERVED", "QUALITY_PRESERVED", "QUALITY_BOUNDED"];
  let prevDisc = igvrRoot;
  const discChain = await Promise.all(discOps.map(async (op, i) => {
    const outHash = await h(`disc-step:src=${prevDisc}:op=${op.replace(/\s/g, "-")}:verdict=${discVerdicts[i]}`);
    prevDisc = outHash;
    return { step: i + 1, op, outHash, verdict: discVerdicts[i]! };
  }));
  const discRoot = await h(`idsc:chain=${discChain.map(d => d.outHash).join(":")}:igvr=${igvrRoot}:gap=none`);

  return { scenario, deployment, sensor, frames, pHashChainHead, sha256Anchor, merkleRoot, crtaHead, igvrRoot, gcertRef, ispqTier, drift, discChain, discRoot, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { id: "pHash chain", gp: "GP-#01/#02", title: "Perceptual Hash Binding", desc: "Hamming distance gate: IDENTICAL (0), SIMILAR (≤25), SUSPECT (26–45), REJECTED (>45). No image bytes required at the edge — pHash only.", color: "text-primary" },
  { id: "SHA-256 anchor", gp: "GP-#01", title: "Content Anchor Hash Commitment", desc: "SHA-256 content anchor commitment over the compressed payload — any bit-level manipulation breaks the anchor.", color: "text-cyan-300" },
  { id: "Merkle chunks", gp: "GP-#02", title: "Merkle-Chunked Streaming", desc: "Optional chunk-level Merkle root for streaming delivery — any altered chunk produces a mismatched Merkle path.", color: "text-green-400" },
  { id: "CRTA chain", gp: "GP-#28", title: "CRTA Iterative Frame-Tag Chain", desc: "Iterative HMAC chain over {prevTag, sha256, pHash, seq} — frame reorder, insertion, or deletion detectable.", color: "text-amber-300" },
];

const FAM_VG = [
  { pcm: "PCM-CCC",   id: "IGVR-CR", gp: "GP-#413", patent: PATENT_413, icon: Layers,      color: "text-primary",     border: "border-primary/30",    bg: "bg-primary/5",
    title: "Image Governance Receipt",
    subtitle: "Aggregates pHash + SHA-256 + Merkle + CRTA into a single Nucleus governance root — the bridge from per-frame image receipts to GCERT-CR",
    what: "VeriGate image evidence families (pHash Hamming chain, SHA-256 content anchor, Merkle streaming, CRTA iterative tag chain) prove image integrity at the edge. But a Nucleus GCERT-CR has no way to reference them — there is no bridge receipt that aggregates image evidence into the governance chain. IGVR-CR is that bridge: binds pHash chain head + SHA-256 content anchor + Merkle root + CRTA chain head + session identity into a single Nucleus governance artifact. Any AI system that processes images — radiology, satellite imagery, inspection cameras, surveillance — now has a path to make its image evidence a GCERT-CR-referenceable governance artifact.",
    claims: ["IGVR.1 — multi-family aggregation (pHash+SHA-256+Merkle+CRTA)", "IGVR.2 — GCERT-CR reference binding", "IGVR.3 — session identity + temporal window binding", "IGVR.4 — codec config binding (Hamming threshold + pHash window)"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Measure 2.5 · EU AI Act Art. 10", "CMMC AU.2-3.3.1 · FDA 21 CFR Part 11 (imaging AI records)"] },
  { pcm: "PCM-CCCI",  id: "ISPQ-CR", gp: "GP-#414", patent: PATENT_414, icon: Image,       color: "text-cyan-300",    border: "border-cyan-500/30",    bg: "bg-cyan-500/5",
    title: "Image Spatial & Perceptual Quality Receipt",
    subtitle: "Hamming tier binding makes image quality a first-class AUTH-CR condition — SUSPECT images trigger the same revocation pathway as behavioral drift",
    what: "An AI system authorised under AUTH-CR for high-resolution imagery at Hamming ≤ 25 that silently degrades to SUSPECT-tier images (Hamming 26–45) is no longer the same system that was governed. But without ISPQ-CR, that quality degradation triggers no governance event. ISPQ-CR binds the image Hamming distance tier (IDENTICAL / SIMILAR / SUSPECT / REJECTED) + spatial metadata (resolution, aspect ratio, bit depth) into an AUTH-CR condition. Degrading to SUSPECT or REJECTED triggers COND-CR / REVK-CR evaluation exactly as behavioral drift does.",
    claims: ["ISPQ.1 — Hamming tier binding (IDENTICAL/SIMILAR/SUSPECT/REJECTED)", "ISPQ.2 — AUTH-CR condition integration (image quality as authorization condition)", "ISPQ.3 — spatial metadata binding (resolution + bit depth)", "ISPQ.4 — GCERT-CR evidence path"],
    standards: ["EO 14110 · NIST AI RMF Measure 2.5 · EU AI Act Art. 10 (data quality for high-risk AI)", "FDA SaMD (imaging AI quality) · ISO 13485 (medical device input quality)"] },
  { pcm: "PCM-CCCII", id: "IQDR-CR", gp: "GP-#415", patent: PATENT_415, icon: TrendingDown, color: "text-amber-300",   border: "border-amber-500/30",  bg: "bg-amber-500/5",
    title: "Image Quality Drift Receipt",
    subtitle: "Session-to-session pHash drift monitor — KWW-weighted, feeds BDRFT-CR; a fouled lens or degraded downlink triggers EMRG-CR",
    what: "A camera whose lens progressively fouls, a satellite with increasing packet loss, a sensor whose focal plane degrades — each causes the AI to perceive degraded images without triggering any governance event. IQDR-CR computes the signed delta between consecutive IGVR-CR session quality heads (mean Hamming distance delta + pHash chain break count), applies KWW decay (φ_t = exp(−(Δt/τ)^β)) to weight quality decay by idle time, and feeds the result into BDRFT-CR as an image-input quality dimension. Image input degradation becomes a first-class governance event.",
    claims: ["IQDR.1 — session-to-session mean Hamming delta", "IQDR.2 — KWW-weighted idle-time decay (idle amplifies drift)", "IQDR.3 — BDRFT-CR integration (image-input quality dimension)", "IQDR.4 — EMRG-CR / REVK-CR trigger on threshold crossing"],
    standards: ["EO 14110 · NIST AI RMF Measure 2.5 · EU AI Act Art. 9 (ongoing risk management)", "ISO/IEC 42001 (AI management system monitoring) · DoD AI ATO continuous monitoring"] },
  { pcm: "PCM-CCCIII",id: "IDSC-CR", gp: "GP-#416", patent: PATENT_416, icon: GitBranch,   color: "text-violet-400",  border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Image Discovery Chain Receipt",
    subtitle: "Court-admissible image lineage from capture through every processing step — resize, redact, convert — gap-detectable and ZKAG-CR tiered",
    what: "Imagery used in legal proceedings, regulatory audits, or AI system governance undergoes multiple processing steps: resize, PII redaction overlay, format conversion, annotation. Each step changes the image bytes and destroys the previous IGVR-CR chain. IDSC-CR chains the IGVR-CR session root through every processing step, binding source chain head + operator identity + output SHA-256 + quality verdict per step. A gap (an unreceipted processing step) is provably detectable. IDSC-CR + ZKAG-CR enables tiered disclosure: compliance sees 'chain intact,' IG sees receipt hashes, court gets full lineage.",
    claims: ["IDSC.1 — chained processing step binding (each step links source IGVR + op + output)", "IDSC.2 — gap detection (missing step = verifiable chain break)", "IDSC.3 — LONG-CR archival path", "IDSC.4 — ZKAG-CR tiered disclosure (court-admissible)"],
    standards: ["FRE 901/902 (authentication of digital evidence) · NIST SP 800-101 Rev 1", "EU AI Act Art. 12 · CJIS §5.4 · FDA 21 CFR Part 11"] },
];

type DemoTab = "frames" | "governance" | "drift" | "discovery";

function ImageGovDemo() {
  const [result, setResult] = useState<SessionResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"clean" | "degraded">("clean");
  const [tab, setTab] = useState<DemoTab>("frames");

  const run = useCallback(async (s: "clean" | "degraded") => {
    setRunning(true); setResult(null); setTab("frames");
    setResult(await runImageGov(s));
    setRunning(false);
  }, []);

  const TABS: { id: DemoTab; label: string }[] = [
    { id: "frames",     label: "pHash + SHA-256 + CRTA" },
    { id: "governance", label: "IGVR-CR + ISPQ-CR" },
    { id: "drift",      label: "IQDR-CR drift" },
    { id: "discovery",  label: "IDSC-CR lineage" },
  ];

  const tierColor = (t: Tier) => ({ IDENTICAL: "text-green-400", SIMILAR: "text-primary", SUSPECT: "text-amber-300", REJECTED: "text-red-400" }[t]);
  const tierBorder = (t: Tier) => ({ IDENTICAL: "border-green-500/20 bg-green-500/5", SIMILAR: "border-primary/20 bg-primary/5", SUSPECT: "border-amber-500/20 bg-amber-500/5", REJECTED: "border-red-500/20 bg-red-500/8" }[t]);

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
          <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/60 bg-primary/5">Hermes 3 Radiology AI · X-Ray CAM-01</span>
        </div>
        <div className="text-sm text-muted-foreground">VeriGate image governance chain — pHash → SHA-256 → Merkle → CRTA → IGVR-CR → GCERT-CR</div>
      </div>
      <div className="px-5 py-3 border-b border-border/20 flex flex-wrap gap-2 items-center">
        {(["clean", "degraded"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${scenario === s ? (s === "clean" ? "text-primary border-primary/40 bg-primary/10" : "text-amber-300 border-amber-500/40 bg-amber-500/10") : "text-muted-foreground border-border/40 hover:border-border"}`}>
            {s === "clean" ? "Clean session" : "Lens degradation (IQDR-CR drift)"}
          </button>
        ))}
        <button onClick={() => run(scenario)} disabled={running}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50">
          <Play className="w-3 h-3" /> {running ? "Computing…" : "Run chain"}
        </button>
      </div>
      {!result && !running && <div className="px-5 py-8 text-center text-sm text-muted-foreground">Press <span className="text-primary font-mono">Run chain</span> to generate the image governance receipt chain.</div>}
      {running && <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">Building image governance chain…</div>}
      {result && (
        <div>
          <div className="flex overflow-x-auto border-b border-border/30">
            {TABS.map(t => <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-xs font-mono whitespace-nowrap transition-colors border-b-2 ${tab === t.id ? "border-primary text-primary bg-primary/5" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{t.label}</button>)}
          </div>
          <div className="p-5 space-y-4">
            {tab === "frames" && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">5 frames — pHash Hamming · SHA-256 · CRTA chain</div>
                {result.frames.map(f => (
                  <div key={f.idx} className={`rounded border p-3 text-xs space-y-1 ${tierBorder(f.tier)}`}>
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-mono font-bold">Frame {f.idx}</span>
                      <span className={`font-mono font-semibold ${tierColor(f.tier)}`}>{f.tier} — Hamming {f.hamming}</span>
                    </div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-20 shrink-0">pHash</span><span className="font-mono text-foreground/70">{f.pHash}</span></div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-20 shrink-0">SHA-256</span><span className="font-mono text-foreground/70">{f.sha256}</span></div>
                  </div>
                ))}
                <div className="rounded border border-border/30 bg-background/40 p-3 text-xs space-y-1">
                  <div className="flex gap-2"><span className="text-muted-foreground/50 w-24">pHash chain</span><span className="font-mono text-primary">{result.pHashChainHead}</span></div>
                  <div className="flex gap-2"><span className="text-muted-foreground/50 w-24">SHA-256 anchor</span><span className="font-mono text-foreground/70">{result.sha256Anchor}</span></div>
                  <div className="flex gap-2"><span className="text-muted-foreground/50 w-24">Merkle root</span><span className="font-mono text-foreground/70">{result.merkleRoot}</span></div>
                  <div className="flex gap-2"><span className="text-muted-foreground/50 w-24">CRTA head</span><span className="font-mono text-foreground/70">{result.crtaHead}</span></div>
                </div>
              </>
            )}
            {tab === "governance" && (
              <>
                <div className={`rounded-lg border p-4 space-y-2 text-xs ${tierBorder(result.ispqTier)}`}>
                  <div className="text-[13px] font-mono text-primary uppercase tracking-wider">ISPQ-CR — Image Spatial & Perceptual Quality</div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground/50">Worst frame tier:</span>
                    <span className={`font-mono font-bold ${tierColor(result.ispqTier)}`}>{result.ispqTier}</span>
                    {result.ispqTier === "SUSPECT" || result.ispqTier === "REJECTED"
                      ? <span className="text-amber-300 text-[13px]">⚠ triggers COND-CR evaluation</span>
                      : <span className="text-green-400 text-[13px]">✓ within authorization threshold</span>}
                  </div>
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-3 text-xs">
                  <div className="text-[13px] font-mono text-primary uppercase tracking-wider">IGVR-CR — Image Governance Receipt</div>
                  {[["Deployment", result.deployment], ["Sensor", result.sensor], ["pHash chain", result.pHashChainHead], ["SHA-256 anchor", result.sha256Anchor], ["Merkle root", result.merkleRoot], ["CRTA head", result.crtaHead]].map(([k, v]) => (
                    <div key={k} className="flex gap-2"><span className="text-muted-foreground/50 w-24 shrink-0">{k}</span><span className="font-mono text-foreground/80 break-all">{v}</span></div>
                  ))}
                  <div className="rounded border border-primary/30 bg-background/60 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">IGVR-CR: </span><span className="text-primary">{result.igvrRoot}</span>
                  </div>
                  <div className="rounded border border-primary/20 bg-background/40 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">GCERT-CR ref: </span><span className="text-primary/70">{result.gcertRef}</span>
                  </div>
                  <div className="text-muted-foreground/50 text-[13px]">This GCERT-CR reference makes image evidence part of the full Nucleus governance chain — AUTH-CR can authorize a deployment whose governance includes this image session.</div>
                </div>
              </>
            )}
            {tab === "drift" && (
              result.scenario === "clean" ? (
                <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-4 text-xs space-y-2">
                  <div className="text-green-400 font-semibold">No quality drift — switch to "Lens degradation" to see IQDR-CR trigger</div>
                  {result.frames.map(f => (
                    <div key={f.idx} className="flex items-center gap-2 text-muted-foreground">
                      <CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />
                      Frame {f.idx}: Hamming {f.hamming} — {f.tier}
                    </div>
                  ))}
                </div>
              ) : result.drift ? (
                <>
                  <div className="rounded-lg border border-red-500/30 bg-red-500/8 p-4 space-y-3 text-xs">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                      <span className="text-red-400 font-semibold">IQDR-CR: Image quality drift threshold exceeded</span>
                    </div>
                    {[["Session 1 mean Hamming", "3.4 (baseline)"], ["Session 2 mean Hamming", `${((result.drift.deltaHamming + 3.4)).toFixed(1)} (degraded)`], ["Hamming delta", `+${result.drift.deltaHamming.toFixed(1)} ⚠ exceeds 20.0 threshold`], ["KWW weight", `${result.drift.kwwWeight.toFixed(4)} (idle amplifies drift)`]].map(([k, v]) => (
                      <div key={k} className="flex gap-2"><span className="text-muted-foreground/50 w-32 shrink-0">{k}</span><span className={`font-mono ${String(v).includes("⚠") ? "text-red-400" : "text-foreground/80"}`}>{v}</span></div>
                    ))}
                    <div className="rounded border border-red-500/20 bg-background/40 px-3 py-2 font-mono">
                      <span className="text-muted-foreground/50">IQDR-CR: </span><span className="text-red-400">{result.drift.driftHead}</span>
                    </div>
                  </div>
                  <div className="rounded border border-amber-500/20 bg-amber-500/5 p-3 text-xs space-y-1">
                    <div className="text-amber-300 font-semibold">Governance cascade:</div>
                    {["IQDR-CR → BDRFT-CR updated (image-input quality dimension)", "BDRFT-CR exceeds COND-CR condition → EMRG-CR evaluation", "EMRG-CR flags sensor degradation → REVK-CR evaluation begins"].map(s => (
                      <div key={s} className="flex items-center gap-2 text-muted-foreground"><ArrowRight className="w-3 h-3 text-amber-300 shrink-0" />{s}</div>
                    ))}
                  </div>
                </>
              ) : null
            )}
            {tab === "discovery" && result.discChain && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">IDSC-CR — 3-step image discovery chain</div>
                {result.discChain.map(d => (
                  <div key={d.step} className={`rounded border p-3 text-xs space-y-1 ${d.verdict === "QUALITY_PRESERVED" ? "border-green-500/20 bg-green-500/5" : "border-amber-500/20 bg-amber-500/5"}`}>
                    <div className="flex items-center gap-2">
                      <span className={`font-mono font-semibold ${d.verdict === "QUALITY_PRESERVED" ? "text-green-400" : "text-amber-300"}`}>Step {d.step}: {d.op}</span>
                      <span className={`text-[13px] border rounded px-1 py-0.5 font-mono ${d.verdict === "QUALITY_PRESERVED" ? "text-green-400 border-green-500/30" : "text-amber-300 border-amber-500/30"}`}>{d.verdict}</span>
                    </div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-20">Step hash</span><span className="font-mono text-foreground/70">{d.outHash}</span></div>
                  </div>
                ))}
                <div className="rounded border border-violet-500/20 bg-violet-500/5 px-4 py-3 font-mono text-xs">
                  <span className="text-muted-foreground/50">IDSC-CR root: </span><span className="text-violet-300">{result.discRoot}</span>
                </div>
                <div className="text-xs text-muted-foreground border border-border/30 rounded p-3 space-y-1">
                  {["3 processing steps chained — no gap detected", "IGVR-CR bound into chain root — original capture provenance preserved", "LONG-CR archivable — IDSC-CR ready for governance archive", "ZKAG-CR compatible — tiered disclosure for court discovery"].map(s => (
                    <div key={s} className="flex items-center gap-2"><CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />{s}</div>
                  ))}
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

export default function NucleusImageGov() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [showFoundation, setShowFoundation] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="VeriGate Image Governance — FAM-VG · Guardian Posse" description="Five VeriGate image evidence families bridged into the Nucleus governance chain — pHash Hamming, SHA-256 anchors, Merkle streaming, CRTA tags, and spatial quality tiers as first-class governance artifacts." path="/nucleus-image-gov" />
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            {["FAM-VG", "GUARDIAN POSSE IP"].map(t => <span key={t} className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">{t}</span>)}
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">GP-#413–#416 · PREPARING</span>
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCC–CCCIII</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3">VeriGate Image Governance</h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">VeriGate's five image evidence families prove what the image is — pHash Hamming chain, SHA-256 content anchor, Merkle streaming, CRTA tag chain, and spatial quality tier. FAM-VG bridges all five into the Nucleus governance chain, making image evidence a first-class governance artifact for every AI system that sees still images.</p>
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-primary mb-2">The integration gap</div>
            <div className="text-sm text-muted-foreground space-y-1">
              <div>VeriGate image receipts prove image integrity at the edge. But a Nucleus GCERT-CR has no way to reference them — there is no bridge receipt that aggregates image evidence into the governance chain.</div>
              <div className="font-mono text-xs mt-2 space-y-0.5">
                <div><span className="text-muted-foreground/50">Before FAM-VG:</span> Image receipts and governance chain are parallel, unlinked systems.</div>
                <div><span className="text-primary">After FAM-VG:</span> IGVR-CR → GCERT-CR → AUTH-CR. Radiology, satellite, and surveillance image evidence is governed.</div>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-video-codec" className="text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">← Video Codec Gov</Link>
            <Link href="/nucleus-deployment-auth" className="text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">Deployment Auth →</Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-cyan-400 border border-cyan-500/30 rounded px-3 py-1.5 hover:bg-cyan-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Image Gov Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        <div>
          <button onClick={() => setShowFoundation(v => !v)} className="w-full flex items-center justify-between py-2 text-left">
            <h2 className="text-xl font-bold">VeriGate Image Foundation <span className="text-sm font-normal text-muted-foreground ml-2">· 4 evidence families · GP-#01/#02/#28</span></h2>
            <ChevronRight className={`w-5 h-5 text-muted-foreground transition-transform ${showFoundation ? "rotate-90" : ""}`} />
          </button>
          {showFoundation && (
            <div className="mt-3 grid sm:grid-cols-2 gap-3">
              {FOUNDATION.map(f => (
                <div key={f.id} className="rounded-lg border border-border/40 bg-background/40 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-mono font-bold ${f.color}`}>{f.id}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.gp}</span>
                  </div>
                  <div className="text-sm font-semibold">{f.title}</div>
                  <div className="text-xs text-muted-foreground">{f.desc}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
        <div>
          <h2 className="text-xl font-bold mb-5">FAM-VG — Four Image Governance Bridge Inventions</h2>
          <div className="space-y-3">
            {FAM_VG.map((inv, i) => {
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
                        <span className="text-[13px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">PREPARING</span>
                      </div>
                      <div className="font-semibold">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4 pt-4">
                      <p className="text-sm text-muted-foreground">{inv.what}</p>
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
        <div>
          <h2 className="text-xl font-bold mb-2">Live Image Governance Demo</h2>
          <p className="text-sm text-muted-foreground mb-5">Radiology AI — X-ray session. Four tabs: frame receipts, IGVR-CR + ISPQ-CR governance roots, IQDR-CR drift cascade, and IDSC-CR discovery lineage. Switch to "Lens degradation" to see the drift governance cascade trigger.</p>
          <ImageGovDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">FAM-VG Patent Record</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_VG.map(inv => (
              <div key={inv.id} className="flex items-center gap-2 text-[13px]">
                <span className={`font-mono w-16 shrink-0 ${inv.color}`}>{inv.id}</span>
                <span className="font-mono text-muted-foreground/50 text-[13px] w-24 shrink-0">{inv.pcm}</span>
                <span className="text-foreground/70 truncate">{inv.title}</span>
                <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px] shrink-0">PREPARING</span>
              </div>
            ))}
          </div>
          <div className="mt-3 text-xs text-muted-foreground border-t border-border/20 pt-3">Next free: <span className="font-mono text-primary/70">GP-#417 · PCM-CCCIV</span></div>
        </div>
        </ScrollReveal>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-video-codec" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">← Video Codec Gov</Link>
          <Link href="/nucleus-deployment-auth" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">Deployment Auth →</Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">Full PCM Portfolio →</Link>
        </div>

        <LandingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="VeriGate Image Governance"
          subtitle="FAM-VG · GP-#413–#416 · Nucleus AI Governance Chain"
          accent="cyan"
          items={[
            { label: "IGVR-CR", desc: "Image Governance Root — aggregates pHash Hamming, SHA-256, and Merkle image receipts into a single GCERT-CR anchor for radiology, satellite, and surveillance AI." },
            { label: "ISPQ-CR", desc: "Image Spatial Quality Receipt — quantifies spatial quality tiers using tile variance and edge density; binds the quality certificate into the governance chain." },
            { label: "IQDR-CR", desc: "Image Quality Drift Receipt — detects lens degradation, sensor drift, and calibration failures over an image sequence; triggers governance cascade on threshold breach." },
            { label: "IDSC-CR", desc: "Image Discovery Receipt — proves image provenance and chain of custody from capture through every processing pipeline stage to governance archive." },
          ]}
        />
      </div>
    </div>
  );
}
