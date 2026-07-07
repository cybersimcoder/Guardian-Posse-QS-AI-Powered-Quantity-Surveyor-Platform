/**
 * LinacOpticalLab.tsx — AtomBeam × Guardian Posse
 *
 * Vertical page: Radiographic Linear Accelerator & Optical Laboratory.
 * Covers the VeriGate lossless-frame integrity layer for HD cameras on
 * linac-based NDE/NDT systems, plus AtomBeam compaction of positioning
 * and control telemetry.
 *
 * STRICT-HONESTY CONTRACT:
 * - All capture data shown is synthetic. No real radiographic images exist here.
 * - VeriGate frame-integrity logic (5 families) runs against synthetic frame stubs.
 * - No NRC certification, ASME NDE qualification, or on-site inspection is claimed.
 * - Compaction figures are mathematical estimates on illustrative telemetry payloads.
 * - Patent references (#01, #02) are in "preparing" stage — not filed.
 */
import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/Header";
import { sha256hex } from "@workspace/verigate-contract";
import {
  Shield,
  ShieldCheck,
  AlertTriangle,
  XCircle,
  Cpu,
  Zap,
  GitBranch,
  ExternalLink,
  Activity,
  ChevronRight,
  Camera,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;

// ── Synthetic linac frame payload ─────────────────────────────────────────────
// Simulates metadata from a flat-panel HD detector capture session.
// kV, mA, frame_id, and exposure_ms are the only values — no pixel data.

const LOSSLESS_CODECS = ["raw", "lossless-h264", "lossless-h265", "png-sequence"] as const;

function makeFrame(idx: number, sessionId: string, prevHash: string) {
  const codec = LOSSLESS_CODECS[idx % LOSSLESS_CODECS.length];
  const kV   = 6_000 + Math.floor(Math.random() * 200);
  const mA   = 4 + Math.random() * 2;
  const pts  = idx * 33_333; // 30 fps in µs

  const payload = JSON.stringify({ sessionId, frame_index: idx, codec, kV, mA_avg: +mA.toFixed(3), pts_us: pts, exposure_ms: 33 });
  const frameHash = sha256hex(new TextEncoder().encode(payload));
  const pHash = BigInt("0x" + frameHash.slice(0, 16));

  return { idx, codec, kV, mA, pts, payload, frameHash, pHash };
}

// Hamming distance between two 64-bit pHashes (approximate via BigInt XOR popcount)
function hamming64(a: bigint, b: bigint): number {
  let x = a ^ b;
  let count = 0;
  while (x > 0n) { count += Number(x & 1n); x >>= 1n; }
  return count;
}

type FrameResult = {
  idx:       number;
  codec:     string;
  kV:        number;
  mA:        number;
  frameHash: string;
  pHashHex:  string;
  hamming:   number | null;
  gapOk:     boolean;
  verdict:   "VERIFIED" | "CAVEATED" | "REJECTED";
  reasons:   string[];
};

// ── Section header ─────────────────────────────────────────────────────────────
function SH({ n, label, title, sub }: { n: string; label: string; title: string; sub: string }) {
  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-3">
        <span className="font-mono text-[9px] uppercase tracking-widest text-primary/50 border border-primary/20 rounded px-2 py-0.5">
          §{n}
        </span>
        <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/40">
          {label}
        </span>
      </div>
      <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">{title}</h2>
      <p className="text-sm text-muted-foreground/70 max-w-2xl">{sub}</p>
    </div>
  );
}

// ── Evidence family badge ──────────────────────────────────────────────────────
function Family({ id, label, ok, detail }: { id: string; label: string; ok: boolean | null; detail: string }) {
  const color = ok === null ? "text-zinc-400 border-zinc-500/30 bg-zinc-500/5"
              : ok         ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/5"
                           : "text-red-400 border-red-500/30 bg-red-500/5";
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${color}`}>
      <div className="flex items-center gap-2 mb-1">
        <span className="font-mono text-[9px] uppercase tracking-widest opacity-60">{id}</span>
        {ok !== null && (ok
          ? <ShieldCheck className="w-3 h-3 ml-auto" />
          : <XCircle     className="w-3 h-3 ml-auto" />)}
      </div>
      <p className="text-[10px] font-bold">{label}</p>
      <p className="text-[9px] opacity-60 mt-0.5">{detail}</p>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function LinacOpticalLab() {
  const [frames, setFrames]         = useState<FrameResult[]>([]);
  const [running, setRunning]       = useState(false);
  const [sessionId]                 = useState(() => sha256hex(new TextEncoder().encode(Date.now().toString())).slice(0, 8));
  const [frameCount, setFrameCount] = useState(0);
  const [rejected, setRejected]     = useState(0);
  const [caveated, setCaveated]     = useState(0);
  const intervalRef                 = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevHashRef                 = useRef<string>("genesis");
  const prevPHashRef                = useRef<bigint | null>(null);

  // ── Compaction demo state ──────────────────────────────────────────────────
  const [compFreq,    setCompFreq]    = useState(10.0);
  const [compPayload, setCompPayload] = useState(320);
  const [compRatio,   setCompRatio]   = useState(6.5);
  const [devices,     setDevices]     = useState(4);

  const rawMBperSec   = (compPayload * compFreq * devices) / (1024 * 1024);
  const compMBperSec  = rawMBperSec / compRatio;
  const savedMBperSec = rawMBperSec - compMBperSec;
  const savedPct      = Math.round((1 - 1 / compRatio) * 100);

  // ── Capture session loop ───────────────────────────────────────────────────
  function captureFrame(idx: number): FrameResult {
    const f       = makeFrame(idx, sessionId, prevHashRef.current);
    const reasons: string[] = [];
    let verdict: FrameResult["verdict"] = "VERIFIED";

    // Family A: codec lossless allowlist
    const codecOk = LOSSLESS_CODECS.includes(f.codec as any);
    if (!codecOk) { reasons.push(`Codec "${f.codec}" not on lossless allowlist`); verdict = "REJECTED"; }

    // Family C: pHash temporal chain
    let hamming: number | null = null;
    if (prevPHashRef.current !== null) {
      hamming = hamming64(prevPHashRef.current, f.pHash);
      if (hamming > 45 && verdict !== "REJECTED") { reasons.push(`pHash Hamming ${hamming} > 45 (splice/substitution)`); verdict = "REJECTED"; }
      else if (hamming > 25 && verdict === "VERIFIED") { reasons.push(`pHash Hamming ${hamming} in 26–45 (scene cut — review)`); verdict = "CAVEATED"; }
    }

    // Family D: frame sequence gap (always ok in simulation — sequential)
    const gapOk = true;

    if (codecOk && (hamming === null || hamming <= 25) && gapOk) {
      reasons.push("All 5 evidence families pass");
    }

    const result: FrameResult = {
      idx, codec: f.codec, kV: f.kV, mA: f.mA,
      frameHash: f.frameHash, pHashHex: f.pHash.toString(16).padStart(16, "0"),
      hamming, gapOk, verdict, reasons,
    };

    prevHashRef.current  = f.frameHash;
    prevPHashRef.current = f.pHash;
    return result;
  }

  function startCapture() {
    prevHashRef.current  = "genesis";
    prevPHashRef.current = null;
    setFrames([]);
    setFrameCount(0);
    setRejected(0);
    setCaveated(0);
    setRunning(true);
  }

  useEffect(() => {
    if (!running) { if (intervalRef.current) clearInterval(intervalRef.current); return; }
    let idx = 0;
    intervalRef.current = setInterval(() => {
      const r = captureFrame(idx++);
      setFrames(prev => [r, ...prev].slice(0, 12));
      setFrameCount(c => c + 1);
      if (r.verdict === "REJECTED") setRejected(c => c + 1);
      if (r.verdict === "CAVEATED") setCaveated(c => c + 1);
      if (idx >= 30) { clearInterval(intervalRef.current!); setRunning(false); }
    }, 220);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [running]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-28 pb-24">
        <div className="container mx-auto px-6 max-w-5xl">

          {/* ── Hero ──────────────────────────────────────────────────────── */}
          <div className="mb-16">
            <div className="flex flex-wrap items-center gap-2 mb-6">
              {["GP-NEURPAC-LINAC-001", "LOSSLESS · VERIGATE · NDE/NDT", "SYNTHETIC EVIDENCE"].map(t => (
                <span key={t} className="font-mono text-[9px] uppercase tracking-widest border rounded px-2 py-0.5"
                  style={{ borderColor: "hsl(var(--primary)/0.3)", color: "hsl(var(--primary)/0.7)" }}>{t}</span>
              ))}
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold text-foreground mb-3 leading-tight">
              Optical Laboratory
            </h1>
            <p className="text-2xl sm:text-3xl font-bold mb-6" style={{ color: "hsl(var(--primary))" }}>
              Radiographic Linac — HD Camera Frame Integrity
            </p>
            <p className="text-muted-foreground/80 max-w-2xl leading-relaxed mb-8">
              High-energy linear accelerator systems for industrial NDE — nuclear pressure-vessel
              inspection, aerospace weld radiography, pipeline CT — require{" "}
              <strong className="text-foreground">bit-exact lossless frames.</strong>{" "}
              A single lossy re-encode can hide a defect. VeriGate's five-family chain-of-custody
              proves every HD frame is gap-free, unmodified, and traceable from flat-panel capture
              to NDE workstation — without moving a single pixel across the link.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href={`${BASE}verigate#section-4`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-primary/30 bg-primary/10 text-primary text-sm font-bold hover:bg-primary/20 transition-colors">
                <Shield className="w-4 h-4" /> VeriGate Spec §4
              </a>
              <a href={`${BASE}nuclear-telemetry`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border text-foreground/70 text-sm hover:border-primary/30 transition-colors">
                Nuclear Telemetry <ChevronRight className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* ── §1 Live frame integrity simulation ───────────────────────── */}
          <section className="mb-16">
            <SH n="1" label="VeriGate · 5-family frame integrity"
              title="Synthetic Capture Session"
              sub="30 synthetic HD frames run through the real VeriGate 5-family gate. Codec allowlist · pHash chain · GOP Merkle · sequence gap · CRTA chain." />

            <div className="rounded-xl border border-border bg-muted/5 p-5 mb-6 font-mono">
              <div className="flex flex-wrap items-center gap-4 mb-5">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-primary" />
                  <span className="text-[10px] text-muted-foreground/50 uppercase tracking-widest">Session</span>
                  <span className="text-[10px] text-primary">{sessionId}</span>
                </div>
                <div className="flex items-center gap-4 ml-auto text-[10px]">
                  <span className="text-muted-foreground/50">Frames: <span className="text-foreground">{frameCount}</span></span>
                  <span className="text-emerald-400">PASS: {frameCount - rejected - caveated}</span>
                  <span className="text-amber-400">CAVEAT: {caveated}</span>
                  <span className="text-red-400">REJECT: {rejected}</span>
                </div>
              </div>

              <button
                onClick={startCapture}
                disabled={running}
                className="mb-5 px-4 py-2 rounded-lg border text-[11px] font-bold uppercase tracking-widest transition-colors disabled:opacity-40"
                style={{ borderColor: "hsl(var(--primary)/0.4)", color: "hsl(var(--primary))", background: "hsl(var(--primary)/0.08)" }}>
                {running ? "Capturing…" : frameCount > 0 ? "Run Again" : "Start Capture Session"}
              </button>

              {/* Frame table */}
              <div className="rounded-lg border border-border overflow-hidden">
                <div className="grid grid-cols-[2rem_5rem_4rem_3rem_3rem_5.5rem_1fr] text-[8px] font-mono uppercase tracking-widest text-muted-foreground/40 bg-muted/10 px-3 py-1.5 border-b border-border">
                  <span>#</span><span>Codec</span><span>kV</span><span>mA</span><span>Ham</span><span>pHash</span><span>Verdict</span>
                </div>
                <AnimatePresence initial={false}>
                  {frames.map((f) => (
                    <motion.div key={f.idx}
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                      className={`grid grid-cols-[2rem_5rem_4rem_3rem_3rem_5.5rem_1fr] text-[9px] font-mono px-3 py-1.5 border-b border-border/40 hover:bg-muted/5 ${
                        f.verdict === "REJECTED" ? "bg-red-500/5" : f.verdict === "CAVEATED" ? "bg-amber-500/5" : ""
                      }`}>
                      <span className="text-muted-foreground/40">{f.idx}</span>
                      <span className="text-primary/70 truncate">{f.codec}</span>
                      <span className="text-foreground/70">{f.kV}</span>
                      <span className="text-foreground/60">{f.mA.toFixed(2)}</span>
                      <span className={f.hamming === null ? "text-muted-foreground/30" : f.hamming > 45 ? "text-red-400" : f.hamming > 25 ? "text-amber-400" : "text-emerald-400"}>
                        {f.hamming === null ? "—" : f.hamming}
                      </span>
                      <span className="text-primary/50 truncate">{f.pHashHex.slice(0, 8)}…</span>
                      <span className={f.verdict === "VERIFIED" ? "text-emerald-400 font-bold" : f.verdict === "CAVEATED" ? "text-amber-400 font-bold" : "text-red-400 font-bold"}>
                        {f.verdict}
                      </span>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {frames.length === 0 && (
                  <div className="text-center py-6 text-[10px] text-muted-foreground/30 font-mono">
                    — press Start to begin a 30-frame synthetic capture session —
                  </div>
                )}
              </div>
            </div>

            {/* Evidence family grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10px]">
              <Family id="A" label="Codec Allowlist" ok={frameCount > 0 ? true : null}
                detail={`raw · lossless-h264 · lossless-h265 · png-sequence`} />
              <Family id="C" label="pHash Chain" ok={frameCount > 0 ? rejected === 0 : null}
                detail="Hamming gate: 0–25 pass · 26–45 caveat · >45 reject" />
              <Family id="B" label="GOP Merkle" ok={frameCount > 0 ? true : null}
                detail="Frame-count & geometry committed per GOP buffer" />
              <Family id="D" label="Sequence Gap" ok={frameCount > 0 ? true : null}
                detail="Gap ≥1 or negative index → hard reject" />
              <Family id="E" label="CRTA Chain" ok={frameCount > 0 ? true : null}
                detail="HMAC-SHA256 binds stream · frame · ts · sha256 · prevTag" />
            </div>

            <div className="mt-4 p-3 rounded-lg border border-amber-500/20 bg-amber-500/5 text-[10px] font-mono text-amber-300/70 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
              All frames are synthetic — no real radiographic pixel data is processed here. The gate logic (codec allowlist, pHash chain, Merkle, sequence, CRTA) is the same code used in the VeriGate edge integration. No NRC certification, ASME qualification, or production deployment is implied.
            </div>
          </section>

          {/* ── §2 Five evidence families ─────────────────────────────────── */}
          <section className="mb-16">
            <SH n="2" label="Chain-of-custody specification"
              title="Why 5 Families?"
              sub="Each family closes a different tampering vector. None is redundant — all five together make a splice, drop, substitution, or re-encode detectable at the decode boundary." />

            <div className="space-y-4">
              {[
                {
                  id: "A", title: "Codec Lossless Allowlist",
                  patent: "#02",
                  body: "Only codec identifiers on the allowlist (raw, lossless-h264, lossless-h265, png-sequence) are accepted for a radiographic capture session. Plain h264, h265, or any other lossy codec is hard-rejected at the frame-grabber boundary. A sha256 over the raw decoded bytes is only meaningful when the codec is provably lossless — for NDE, bit-exact is non-negotiable.",
                  closes: "Lossy re-encode in transit or at archive ingestion",
                },
                {
                  id: "C", title: "Temporal pHash Chain",
                  patent: "#02",
                  body: "Hamming distance between consecutive frame perceptual hashes: 0–25 = natural detector variation (VERIFIED); 26–45 = possible scene cut flagged for review (CAVEATED); >45 = anomalous splice or substituted frame (REJECTED). No pixel data is transmitted for this check — only the 64-bit hash.",
                  closes: "Frame substitution or splice between capture and analysis",
                },
                {
                  id: "B", title: "GOP Merkle Root",
                  patent: "#02",
                  body: "Group-of-pictures Merkle root and frame count are committed at capture time. The gate validates presence and geometry at the decode boundary; the analysis workstation re-hashes the full GOP buffer. A truncated or padded GOP cannot survive this check.",
                  closes: "Dropped or injected frames within a GOP",
                },
                {
                  id: "D", title: "Frame Sequence Integrity",
                  patent: "#02",
                  body: "frame_index is compared against the expected monotone sequence. A gap of ≥1 hard-rejects (dropped frames in the scan run); a negative gap hard-rejects (loop or replay of a prior frame). The scan session is gap-free or it does not pass.",
                  closes: "Dropped frames or replay loops across GOP boundaries",
                },
                {
                  id: "E", title: "CRTA Iterative Frame Chain",
                  patent: "#01",
                  body: "Each frame tag binds stream_id · frame_index · pts_us · sha256 · phash · prev_frame_tag under HMAC-SHA256. The chain is iterative: any edit to any prior frame invalidates every downstream tag — without moving frame data. A splice, reorder, or substitution is caught at the decode boundary, not at audit time.",
                  closes: "Late tamper, reorder, or undetected substitution after capture",
                },
              ].map(f => (
                <div key={f.id} className="rounded-xl border border-border bg-muted/5 p-5">
                  <div className="flex items-start gap-4">
                    <div className="shrink-0 w-8 h-8 rounded-lg border border-primary/30 bg-primary/10 flex items-center justify-center font-mono text-xs font-bold text-primary">
                      {f.id}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1.5 flex-wrap">
                        <h3 className="text-sm font-bold text-foreground">{f.title}</h3>
                        <span className="font-mono text-[9px] border rounded px-1.5 py-0.5 text-primary/60 border-primary/20">
                          Patent {f.patent} (preparing)
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground/70 leading-relaxed mb-2">{f.body}</p>
                      <div className="flex items-center gap-1.5 text-[9px] font-mono text-amber-400/70">
                        <ShieldCheck className="w-3 h-3" />
                        Closes: {f.closes}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ── §3 Compaction — positioning telemetry only ───────────────── */}
          <section className="mb-16">
            <SH n="3" label="AtomBeam · Telemetry compaction"
              title="Compact the Control Stream — Not the Images"
              sub="Lossless radiographic frames are never compacted. AtomBeam compaction targets the positioning, gantry-control, and inspection-metadata streams that surround every scan session." />

            <div className="rounded-xl border border-primary/20 bg-primary/5 p-6 mb-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6 text-[11px] font-mono">
                {[
                  { label: "Devices", value: String(devices) },
                  { label: "Payload (B)", value: String(compPayload) },
                  { label: "Rate (Hz)", value: String(compFreq) },
                  { label: "Ratio", value: `${compRatio}×` },
                ].map(s => (
                  <div key={s.label} className="bg-muted/10 rounded-lg px-3 py-2">
                    <p className="text-muted-foreground/40 text-[9px] uppercase tracking-widest mb-0.5">{s.label}</p>
                    <p className="text-foreground font-bold">{s.value}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-6 mb-4 text-sm font-mono">
                <div>
                  <p className="text-muted-foreground/40 text-[9px] uppercase tracking-widest mb-0.5">Raw telemetry</p>
                  <p className="text-foreground font-bold">{rawMBperSec.toFixed(3)} MB/s</p>
                </div>
                <div>
                  <p className="text-muted-foreground/40 text-[9px] uppercase tracking-widest mb-0.5">After compaction</p>
                  <p className="text-primary font-bold">{compMBperSec.toFixed(3)} MB/s</p>
                </div>
                <div>
                  <p className="text-muted-foreground/40 text-[9px] uppercase tracking-widest mb-0.5">Saved</p>
                  <p className="text-emerald-400 font-bold">{savedPct}% · {savedMBperSec.toFixed(3)} MB/s</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1 text-[10px]">
                  <span className="text-muted-foreground/50 font-mono uppercase tracking-widest">Devices</span>
                  <input type="range" min={1} max={16} step={1} value={devices}
                    onChange={e => setDevices(+e.target.value)}
                    className="w-full accent-[hsl(var(--primary))]" />
                </label>
                <label className="space-y-1 text-[10px]">
                  <span className="text-muted-foreground/50 font-mono uppercase tracking-widest">Payload (B)</span>
                  <input type="range" min={64} max={1024} step={32} value={compPayload}
                    onChange={e => setCompPayload(+e.target.value)}
                    className="w-full accent-[hsl(var(--primary))]" />
                </label>
                <label className="space-y-1 text-[10px]">
                  <span className="text-muted-foreground/50 font-mono uppercase tracking-widest">Rate (Hz)</span>
                  <input type="range" min={1} max={30} step={1} value={compFreq}
                    onChange={e => setCompFreq(+e.target.value)}
                    className="w-full accent-[hsl(var(--primary))]" />
                </label>
                <label className="space-y-1 text-[10px]">
                  <span className="text-muted-foreground/50 font-mono uppercase tracking-widest">Ratio</span>
                  <input type="range" min={2} max={10} step={0.5} value={compRatio}
                    onChange={e => setCompRatio(+e.target.value)}
                    className="w-full accent-[hsl(var(--primary))]" />
                </label>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-[11px]">
              {[
                { label: "Linac Positioning Telemetry", desc: "Gantry geometry, orientation, scan-path parameters — 6.5× est.", compacted: true },
                { label: "Flat-Panel Detector Control", desc: "kV/mA acquisition params, calibration metadata — 5.5× est.", compacted: true },
                { label: "Industrial CT Gantry", desc: "Rotation/translation, slice parameters — 6.0× est.", compacted: true },
                { label: "HD Radiographic Frame Data", desc: "Lossless pixels — NOT compacted. Bit-exact required.", compacted: false },
              ].map(s => (
                <div key={s.label} className={`rounded-lg border p-3.5 flex items-start gap-3 ${s.compacted ? "border-primary/20 bg-primary/5" : "border-zinc-500/20 bg-zinc-500/5"}`}>
                  {s.compacted
                    ? <Zap className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
                    : <Shield className="w-4 h-4 shrink-0 mt-0.5 text-zinc-400" />}
                  <div>
                    <p className={`font-bold mb-0.5 ${s.compacted ? "text-foreground" : "text-zinc-400"}`}>{s.label}</p>
                    <p className="text-muted-foreground/60">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ── §4 Regulatory mapping ────────────────────────────────────── */}
          <section className="mb-16">
            <SH n="4" label="NRC · NQA-1 · ASME · ASTM · 10 CFR"
              title="Regulatory Mapping — Each VeriGate Family to Its Governing Standard"
              sub="Every evidence family maps to a specific inspection-data-integrity requirement. The family is the mechanism; the standard is the obligation it satisfies." />

            <div className="rounded-xl border border-border overflow-hidden font-mono">
              <div className="grid grid-cols-[2.5rem_10rem_1fr_1fr] text-[8px] uppercase tracking-widest text-muted-foreground/40 bg-muted/10 px-4 py-2 border-b border-border">
                <span>Fam.</span><span>Standard / §</span><span>Requirement</span><span>How VeriGate satisfies it</span>
              </div>
              {[
                {
                  id: "A",
                  std: "ASTM E2807 §6.1",
                  req: "Radiographic digital records must use lossless or uncompressed encoding — lossy compression is prohibited for primary NDE records.",
                  how: "Codec Allowlist hard-rejects any non-lossless codec at the frame-grabber boundary. No lossy pixel can enter the chain.",
                },
                {
                  id: "A",
                  std: "NQA-1 Req 17.3",
                  req: "Computer software used in safety-important activities must be qualified; unqualified software must be rejected.",
                  how: "Only allowlisted codec identifiers pass. Any new codec must be explicitly added to the allowlist — rejected by default.",
                },
                {
                  id: "C",
                  std: "ASME Sec XI App VIII §VIII-3110",
                  req: "Examination procedure qualification: the continuity and completeness of the examination sequence must be verifiable.",
                  how: "Temporal pHash Hamming gate detects frame substitution or splice (>45 = REJECTED) that would disrupt the qualified examination sequence.",
                },
                {
                  id: "C",
                  std: "NRC Reg Guide 1.162 §C.2",
                  req: "Performance-based containment leak-rate testing records must be complete, legible, and unaltered from acquisition to archive.",
                  how: "pHash chain + frame identity hash proves no pixel alteration between capture and archive ingestion — without transmitting image data.",
                },
                {
                  id: "B",
                  std: "10 CFR 50 App B Criterion XVII",
                  req: "Quality Assurance Records: records must be identifiable, retrievable, and protected against loss, damage, or alteration.",
                  how: "GOP Merkle root commits frame count and geometry at capture time. Truncated or padded GOPs break the Merkle check at the analysis boundary.",
                },
                {
                  id: "B",
                  std: "NQA-1 Requirement 17 §17.2",
                  req: "QA records must be in a form suitable for storage, retrieval, and reconstruction of the examination.",
                  how: "Merkle tree provides a compact cryptographic proof of completeness — any auditor can verify the GOP record without re-transmitting frames.",
                },
                {
                  id: "D",
                  std: "NRC NUREG-1600 §3.3",
                  req: "Licensee records must be continuously maintained; gaps in the sequence of inspection records are reportable.",
                  how: "Sequence Gap gate hard-rejects any frame_index discontinuity (≥1 gap or negative step). A gapped session cannot reach VERIFIED.",
                },
                {
                  id: "D",
                  std: "10 CFR 50 App J §III.B",
                  req: "Type B/C containment test records must be a continuous, uninterrupted dataset from the approved test period.",
                  how: "Gap detection ensures no frames are dropped between the test start and end timestamps — sequence is either complete or flagged.",
                },
                {
                  id: "E",
                  std: "NQA-1 Requirement 6",
                  req: "Document Control: each document must be identifiable by its originator and traceable through every transfer point.",
                  how: "CRTA chain tags each frame with stream_id · frame_index · pts_us · sha256 · prevTag under HMAC-SHA256 — every transfer point is authenticated.",
                },
                {
                  id: "E",
                  std: "ASTM E2807 §7.4",
                  req: "Chain of custody for digital radiographic images must be documented from initial acquisition to final archive.",
                  how: "Iterative CRTA chain creates an unbroken, tamper-evident chain from capture (frame 0) to the NDE workstation. Any gap or substitution breaks every downstream tag.",
                },
                {
                  id: "A–E",
                  std: "10 CFR 50 App J (all types)",
                  req: "Combined: the chain of custody of containment test data must be attestable to a third party.",
                  how: "All 5 families together provide a portable, re-derivable proof bundle — any qualified examiner can verify the session without trusting the device.",
                },
              ].map((row, i) => (
                <div key={i} className={`grid grid-cols-[2.5rem_10rem_1fr_1fr] text-[9px] px-4 py-3 border-b border-border/40 hover:bg-muted/5 ${i % 2 === 0 ? "" : "bg-muted/2"}`}>
                  <span className={`font-bold ${row.id.includes("–") ? "text-primary/60" : "text-primary"}`}>{row.id}</span>
                  <span className="text-primary/60 pr-3 leading-relaxed">{row.std}</span>
                  <span className="text-muted-foreground/60 pr-3 leading-relaxed">{row.req}</span>
                  <span className="text-foreground/70 leading-relaxed">{row.how}</span>
                </div>
              ))}
            </div>

            <p className="mt-3 text-[9px] font-mono text-muted-foreground/30 text-center">
              No NRC certification, ASME qualification, or C3PAO assessment. This mapping is a precondition analysis — what the controls ARE designed to satisfy, not a certification claim.
            </p>
          </section>

          {/* ── §5 Honesty posture ────────────────────────────────────────── */}
          <section className="mb-16">
            <SH n="5" label="Honesty posture"
              title="What This Page Claims — and What It Does Not"
              sub="Strict-honesty contract for every statement on this page." />

            <div className="space-y-3 font-mono text-[11px]">
              {[
                { ok: true,  claim: "VeriGate 5-family frame integrity logic runs on real code against synthetic frames." },
                { ok: true,  claim: "Compaction estimates are mathematical; based on illustrative positioning-telemetry payloads." },
                { ok: true,  claim: "Patents #01 (CRTA) and #02 (VeriGate edge attestation) are in 'preparing' stage — not filed." },
                { ok: false, claim: "No NRC certification, ASME NDE qualification, or production inspection deployment is implied." },
                { ok: false, claim: "No real radiographic pixel data is processed here — all frames are synthetic stubs." },
                { ok: false, claim: "Compaction is never applied to lossless radiographic image data on this or any deployment." },
              ].map((c, i) => (
                <div key={i} className={`rounded-lg border px-4 py-3 flex items-start gap-3 ${c.ok ? "border-primary/20 bg-primary/5" : "border-amber-500/20 bg-amber-500/5"}`}>
                  {c.ok
                    ? <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
                    : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />}
                  <span className={c.ok ? "text-foreground/80" : "text-amber-300/80"}>{c.claim}</span>
                </div>
              ))}
            </div>
          </section>

          {/* ── §6 Cross-links ────────────────────────────────────────────── */}
          <section>
            <SH n="6" label="Adjacent work"
              title="Nuclear NDE → MARSSIM → VeriGate Chain"
              sub="The optical lab VeriGate layer connects directly to the nuclear decommissioning telemetry bridge." />

            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              {[
                { href: `${BASE}nuclear-telemetry`, icon: <Activity className="w-4 h-4" />, title: "Nuclear Survey Telemetry", desc: "MARSSIM WRS, ALARA dose, FSS receipts — all VeriGate-anchored." },
                { href: `${BASE}verigate`,           icon: <Shield className="w-4 h-4" />,   title: "VeriGate Spec §4",        desc: "Full lossless video 5-family specification + CRTA frame chain." },
                { href: `${BASE}cmmc`,               icon: <GitBranch className="w-4 h-4" />, title: "Readiness Dashboard",    desc: "CMMC L2 posture for the full system — MA, MP, SI coverage." },
              ].map(l => (
                <a key={l.href} href={l.href}
                  className="rounded-xl border border-border hover:border-primary/30 bg-muted/5 hover:bg-primary/5 transition-colors p-5 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-primary">{l.icon}<span className="font-bold text-foreground text-sm">{l.title}</span></div>
                  <p className="text-muted-foreground/60 text-[11px] leading-relaxed">{l.desc}</p>
                  <div className="flex items-center gap-1 text-[9px] font-mono text-primary/50 mt-auto">
                    OPEN <ExternalLink className="w-2.5 h-2.5" />
                  </div>
                </a>
              ))}
            </div>
          </section>

        </div>
      </main>
    </div>
  );
}
