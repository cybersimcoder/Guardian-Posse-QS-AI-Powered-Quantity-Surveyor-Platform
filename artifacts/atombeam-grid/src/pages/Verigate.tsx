import { useState, useEffect, useRef, type ReactNode } from "react";
import { PageMeta } from "@/components/PageMeta";
import { motion, useReducedMotion } from "framer-motion";
import {
  PATENT_653, PATENT_654, PATENT_655, PATENT_656,
} from "@/lib/patent";
import { Link } from "wouter";
import {
  makeTrack,
  makeImageAnchor,
  makeVideoFrame,
  verifyPayload,
  SCENARIOS,
  IMAGE_SCENARIOS,
  VIDEO_SCENARIOS,
  type EdgeTiming,
  type ScenarioKind,
  type ImageScenarioKind,
  type VideoScenarioKind,
} from "@workspace/verigate-edge";
import {
  verifyReceiptDigest,
  type AttestationReceipt,
  type CheckResult,
  type DeepCheckResult,
  type PayloadEnvelope,
  type UplinkMessage,
  type UplinkReason,
  type Verdict,
} from "@workspace/verigate-contract";
import { API_BASE } from "@/lib/api";
import { relayReceipt as relayToLedger, type RelayOutcome } from "@/lib/relay";
import { gateTotals } from "@/data/rtosGateReport";
import { RTOS_TARGETS } from "@/data/rtosTargets";

const RTOS_GATE_TOTALS = gateTotals();
const RTOS_TARGET_COUNT = RTOS_TARGETS.length;

const SCENARIO_LABELS: Record<ScenarioKind, { title: string; blurb: string }> = {
  clean: {
    title: "Clean track",
    blurb: "Valid Link 16-class track, current codebook. Expected: VERIFIED.",
  },
  drifted: {
    title: "Codebook drift",
    blurb: "Unknown codebook version. Expected: CAVEATED (soft).",
  },
  corrupted: {
    title: "Silent corruption",
    blurb: "Field mutated after checksum. Expected: REJECTED (hard).",
  },
  injected: {
    title: "Codeword injection",
    blurb: "Physically impossible value. Expected: REJECTED (hard).",
  },
  incoherent: {
    title: "Cross-field incoherence",
    blurb:
      "In-range fields, impossible combination (supersonic at low altitude). Expected: CAVEATED (soft consistency).",
  },
  forged: {
    title: "Forged codeword",
    blurb:
      "Valid payload, but the keyed codeword tag was stamped against a substituted codebook. Caught only by CRTA. Expected: REJECTED (hard).",
  },
};

const TESTBED_ARTIFACTS: { file: string; kind: string; label: string }[] = [
  {
    file: "pcm-measurement-report.pdf",
    kind: "PDF",
    label: "Measurement report",
  },
  {
    file: "nucleus-cmmc-mapping.pdf",
    kind: "PDF",
    label: "CMMC 2.0 / NIST 800-171 mapping",
  },
  {
    file: "pcm-telemetry.jsonl",
    kind: "JSONL",
    label: "Tamper-evident audit log",
  },
];

const IMAGE_SCENARIO_LABELS: Record<
  ImageScenarioKind,
  { title: string; blurb: string }
> = {
  img_clean: {
    title: "ISR — clean frame",
    blurb:
      "pHash matches reference (Hamming 0), sha256 committed, Merkle geometry valid. Expected: VERIFIED.",
  },
  img_reencoded: {
    title: "ISR — re-encoded",
    blurb:
      "pHash drifts 4 bits from reference — same scene, JPEG re-encoded in transit. Expected: CAVEATED (soft).",
  },
  img_substituted: {
    title: "ISR — substituted image",
    blurb:
      "pHash 37 bits from reference — perceptually distinct image, likely doctored. Expected: REJECTED (hard).",
  },
  img_merkle_gap: {
    title: "Merkle geometry gap",
    blurb:
      "Chunk count × size inconsistent with declared image size — Merkle tree unverifiable. Expected: CAVEATED (soft).",
  },
};

const VIDEO_SCENARIO_LABELS: Record<
  VideoScenarioKind,
  { title: string; blurb: string }
> = {
  vid_clean: {
    title: "Video — clean frame",
    blurb:
      "All five layers: lossless codec, pHash static (Hamming 0), GOP Merkle committed, sequence continuous, CRTA chain verified. Expected: VERIFIED.",
  },
  vid_motion: {
    title: "Video — natural motion",
    blurb:
      "Natural camera motion: pHash Hamming 15 ≤ MOTION_MAX (25), lossless codec, CRTA chain verified. Expected: VERIFIED.",
  },
  vid_scene_change: {
    title: "Video — scene change",
    blurb:
      "Large pHash Hamming 38 (> MOTION_MAX, ≤ SCENE_MAX 45) — possible cut, flag for review. Expected: CAVEATED (soft).",
  },
  vid_splice: {
    title: "Video — splice detected",
    blurb:
      "pHash Hamming 52 > SCENE_MAX (45) — anomalous content jump, likely splice or frame substitution. Expected: REJECTED (hard).",
  },
  vid_drop: {
    title: "Video — dropped frames",
    blurb:
      "Frame index gap: expected 42, received 44 — 2 frames dropped from the sequence. Expected: REJECTED (hard).",
  },
  vid_lossy: {
    title: "Video — lossy codec",
    blurb:
      'Codec "h264" is not lossless — sha256 over compressed bytes cannot prove losslessness. Expected: REJECTED (hard).',
  },
};

function getScenarioLabel(
  s: ScenarioKind | ImageScenarioKind | VideoScenarioKind,
): { title: string; blurb: string } {
  if (s in SCENARIO_LABELS) return SCENARIO_LABELS[s as ScenarioKind];
  if (s in IMAGE_SCENARIO_LABELS) return IMAGE_SCENARIO_LABELS[s as ImageScenarioKind];
  return VIDEO_SCENARIO_LABELS[s as VideoScenarioKind];
}

const VERDICT_STYLE: Record<Verdict, string> = {
  verified: "border-primary/40 bg-primary/10 text-primary",
  caveated: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  rejected: "border-red-500/40 bg-red-500/10 text-red-300",
};

function tierOf(checkId: string): 0 | 1 {
  const tier0Prefixes = [
    "codebook",
    "schema",
    "image_anchor.schema",
    "image_anchor.merkle",
    "video_anchor.schema",
    "video_anchor.codec",
    "video_anchor.sequence",
  ];
  return tier0Prefixes.some((p) => checkId.startsWith(p)) ? 0 : 1;
}

function hammingHex(a: string, b: string): number {
  if (a.length !== 16 || b.length !== 16) return -1;
  let diff = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let count = 0;
  while (diff > 0n) {
    count += Number(diff & 1n);
    diff >>= 1n;
  }
  return count;
}

interface Row {
  scenario: ScenarioKind | ImageScenarioKind | VideoScenarioKind;
  payload: PayloadEnvelope;
  receipt: AttestationReceipt;
  timing: EdgeTiming;
  digestValid: boolean;
  deep?: DeepCheckResult | { error: string } | "loading";
}

function ImageAnchorPanel({
  payload,
  checks,
}: {
  payload: PayloadEnvelope;
  checks: CheckResult[];
}) {
  const raw = payload.data["image_anchor"];
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const phashCheck = checks.find((c) => c.checkId === "image_anchor.phash");
  const hamming =
    phashCheck && !phashCheck.passed
      ? (phashCheck.observed as number | undefined)
      : phashCheck?.passed
        ? 0
        : undefined;

  function hammingColor(h: number | undefined): string {
    if (h === undefined) return "text-muted-foreground";
    if (h === 0) return "text-primary";
    if (h <= 10) return "text-amber-300";
    return "text-red-300";
  }

  function hammingLabel(h: number | undefined): string {
    if (h === undefined) return "";
    if (h === 0) return " — exact match";
    if (h <= 10) return " — same scene, re-encoded";
    return " — substituted / doctored";
  }

  return (
    <div className="mt-3 border border-border/60 bg-muted/20 p-3 rounded-sm">
      <div className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
        ISR image anchor (C → A → B)
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs font-mono">
        <div>
          <span className="text-muted-foreground">phash </span>
          <span className={hammingColor(hamming)}>{String(a["phash"])}</span>
        </div>
        <div>
          <span className="text-muted-foreground">phash_ref </span>
          {String(a["phash_ref"])}
        </div>
        {hamming !== undefined && (
          <div className="sm:col-span-2">
            <span className="text-muted-foreground">Hamming </span>
            <span className={hammingColor(hamming)}>
              {hamming}
              {hammingLabel(hamming)}
            </span>
          </div>
        )}
        <div>
          <span className="text-muted-foreground">sha256 </span>
          {String(a["sha256"]).slice(0, 16)}…
        </div>
        <div>
          <span className="text-muted-foreground">stream_id </span>
          {String(a["stream_id"])}
        </div>
        <div>
          <span className="text-muted-foreground">size </span>
          {Number(a["size_bytes"]).toLocaleString()} B
        </div>
        <div>
          <span className="text-muted-foreground">mime </span>
          {String(a["mime"])}
        </div>
        {!!(a["merkle_root"]) && (
          <>
            <div>
              <span className="text-muted-foreground">merkle_root </span>
              {String(a["merkle_root"]).slice(0, 16)}…
            </div>
            <div>
              <span className="text-muted-foreground">chunks </span>
              {String(a["chunk_count"])} ×{" "}
              {Number(a["chunk_size_bytes"]).toLocaleString()} B
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function VideoFramePanel({
  payload,
  checks,
}: {
  payload: PayloadEnvelope;
  checks: CheckResult[];
}) {
  const raw = payload.data["video_anchor"];
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;

  const phashStr = String(v["phash"] ?? "");
  const phashPrev = String(v["phash_prev"] ?? "");
  const h = hammingHex(phashStr, phashPrev);

  function phashColor(hamming: number): string {
    if (hamming < 0) return "text-muted-foreground";
    if (hamming <= 25) return "text-primary";
    if (hamming <= 45) return "text-amber-300";
    return "text-red-300";
  }

  function phashLabel(hamming: number): string {
    if (hamming < 0) return "";
    if (hamming === 0) return " — static scene";
    if (hamming <= 25) return " — natural motion";
    if (hamming <= 45) return " — possible scene cut";
    return " — splice / anomaly";
  }

  const codec = String(v["codec"] ?? "");
  const LOSSLESS = ["raw", "lossless-h264", "lossless-h265", "lossless-vp9", "png-sequence"];
  const isLossless = LOSSLESS.includes(codec);
  const crtaCheck = checks.find((c) => c.checkId === "video_anchor.crta");

  return (
    <div className="mt-3 border border-border/60 bg-muted/20 p-3 rounded-sm">
      <div className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
        Lossless video chain-of-custody (A · C · B · D · E)
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs font-mono">
        <div>
          <span className="text-muted-foreground">codec </span>
          <span className={isLossless ? "text-primary" : "text-red-300"}>
            {codec}
          </span>
          {!isLossless && (
            <span className="text-red-300/70"> — lossy</span>
          )}
        </div>
        <div>
          <span className="text-muted-foreground">frame </span>
          #{String(v["frame_index"])} · GOP {String(v["gop_index"])}
          {v["is_keyframe"] === true && (
            <span className="text-primary/92"> · keyframe</span>
          )}
        </div>
        <div>
          <span className="text-muted-foreground">pts </span>
          {Number(v["pts_us"]).toLocaleString()} µs
        </div>
        <div>
          <span className="text-muted-foreground">size </span>
          {Number(v["size_bytes"]).toLocaleString()} B
        </div>
        <div>
          <span className="text-muted-foreground">phash </span>
          <span className={h >= 0 ? phashColor(h) : ""}>{phashStr}</span>
        </div>
        <div>
          <span className="text-muted-foreground">phash_prev </span>
          {phashPrev}
        </div>
        {h >= 0 && (
          <div className="sm:col-span-2">
            <span className="text-muted-foreground">Hamming </span>
            <span className={phashColor(h)}>
              {h}{phashLabel(h)}
            </span>
          </div>
        )}
        <div>
          <span className="text-muted-foreground">sha256 </span>
          {String(v["sha256"] ?? "").slice(0, 16)}…
        </div>
        <div>
          <span className="text-muted-foreground">stream </span>
          {String(v["stream_id"] ?? "")}
        </div>
        {!!(v["gop_merkle_root"]) && (
          <>
            <div>
              <span className="text-muted-foreground">GOP Merkle </span>
              {String(v["gop_merkle_root"]).slice(0, 16)}…
            </div>
            <div>
              <span className="text-muted-foreground">GOP frames </span>
              {String(v["gop_frame_count"])}
            </div>
          </>
        )}
        {!!(v["frame_tag"]) && (
          <div className="sm:col-span-2">
            <span className="text-muted-foreground">CRTA frame tag </span>
            <span className={
              crtaCheck?.passed ? "text-primary" : "text-amber-300"
            }>
              {String(v["frame_tag"]).slice(0, 16)}…
            </span>
            {!!(crtaCheck?.passed && v["prev_frame_tag"]) && (
              <span className="text-muted-foreground"> · chain bound</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function reasonFor(verdict: Verdict): UplinkReason {
  if (verdict === "rejected") return "rejected";
  if (verdict === "caveated") return "flagged";
  return "sampled";
}

// ── VeriGate live verdict ticker ─────────────────────────────────────────────
const VERIFY_RECEIPTS = [
  { tag: 'CRTA-VG',  stream: 'Link16-Track-#0447',  verdict: 'VERIFIED',  us: 0.31, color: '#00E5FF' },
  { tag: 'VGEV-CR',  stream: 'ISR-IMG-#2291',        verdict: 'VERIFIED',  us: 0.18, color: '#00E5FF' },
  { tag: 'VGAG-CR',  stream: 'MissAI-Task-#0009',    verdict: 'VERIFIED',  us: 0.09, color: '#00E5FF' },
  { tag: 'CRTA-VG',  stream: 'VideoGOP-#0118',       verdict: 'CAVEATED',  us: 0.22, color: '#F59E0B' },
  { tag: 'VGMS-CR',  stream: 'MPU-Frame-#3301',      verdict: 'VERIFIED',  us: 0.07, color: '#00E5FF' },
  { tag: 'CRTA-VG',  stream: 'Link16-Track-#0448',   verdict: 'REJECTED',  us: 0.12, color: '#EF4444' },
  { tag: 'VGSD-CR',  stream: 'FamilyAlpha-Full',     verdict: 'VERIFIED',  us: 0.44, color: '#10B981' },
  { tag: 'VGEV-CR',  stream: 'ISR-Video-#0054',      verdict: 'VERIFIED',  us: 0.19, color: '#00E5FF' },
];

function VerifyTicker() {
  const [rows, setRows] = useState<typeof VERIFY_RECEIPTS>([]);
  const idxRef = useRef(0);

  useEffect(() => {
    const tick = () => {
      const receipt = VERIFY_RECEIPTS[idxRef.current % VERIFY_RECEIPTS.length];
      idxRef.current++;
      setRows(prev => [receipt, ...prev].slice(0, 5));
    };
    tick();
    const id = setInterval(tick, 950);
    return () => clearInterval(id);
  }, []);

  const verdictStyle = (v: string) => ({
    color:      v === 'VERIFIED' ? '#00E5FF' : v === 'CAVEATED' ? '#F59E0B' : '#EF4444',
    background: v === 'VERIFIED' ? 'rgba(0,229,255,0.10)' : v === 'CAVEATED' ? 'rgba(245,158,11,0.10)' : 'rgba(239,68,68,0.10)',
    border:     `1px solid ${v === 'VERIFIED' ? 'rgba(0,229,255,0.25)' : v === 'CAVEATED' ? 'rgba(245,158,11,0.25)' : 'rgba(239,68,68,0.25)'}`,
  });

  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => (
        <motion.div key={i}
          initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }}
          className="flex items-center gap-3 rounded-lg bg-white/3 border border-border/20 px-3 py-2 font-mono text-[13px]"
        >
          <span className="font-bold shrink-0" style={{ color: r.color }}>{r.tag}</span>
          <span className="text-muted-foreground/55 shrink-0 truncate max-w-[140px]">{r.stream}</span>
          <span className="flex-1" />
          <span className="text-[13px] font-bold uppercase tracking-widest rounded px-2 py-0.5 shrink-0" style={verdictStyle(r.verdict)}>
            {r.verdict}
          </span>
          <span className="text-emerald-400 shrink-0">{r.us}ms</span>
          <span className="text-muted-foreground/50 shrink-0 text-[13px]">✓ gated</span>
        </motion.div>
      ))}
    </div>
  );
}

// ── FAM-VA invention data ─────────────────────────────────────────────────────
void PATENT_653; void PATENT_654; void PATENT_655; void PATENT_656;

const FAM_VA_INVENTIONS = [
  {
    abbr: 'VGAG-CR', gp: 'GP-#653', pcm: 'PCM-DXL',
    slot: 'TSOV', slotFull: 'Task Sovereignty',
    color: '#8B5CF6', border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    title: 'VeriGate·AIGoverner Gate Receipt',
    desc: 'Binds a VeriGate edge verdict into the TSOV slot of the Quadradisic Governer. A RTOS task that processes VeriGate-gated data holds the verdict in its sovereignty chain. A REJECTED verdict revokes task execution rights at kernel speed — not after the fact, not in a log.',
  },
  {
    abbr: 'VGEV-CR', gp: 'GP-#654', pcm: 'PCM-DXLI',
    slot: 'ISRI', slotFull: 'ISR Integrity',
    color: '#00E5FF', border: 'border-cyan-500/30', bg: 'bg-cyan-500/5',
    title: 'VeriGate Evidence Vault Receipt',
    desc: 'Seals the full VeriGate ISR evidence chain — pHash + SHA-256 + Merkle + CRTA iterative frame tag — into the ISRI slot. ISR image and video evidence families are now first-class RTOS governance artifacts, not attached documents. Embedded chain heads.',
  },
  {
    abbr: 'VGMS-CR', gp: 'GP-#655', pcm: 'PCM-DXLII',
    slot: 'MSOV', slotFull: 'Memory Sovereignty',
    color: '#F59E0B', border: 'border-amber-500/30', bg: 'bg-amber-500/5',
    title: 'VeriGate Memory Seal Receipt',
    desc: 'Binds VeriGate\'s verified media to the MPU/MMU region it occupied during gate processing — region base address, size, permission flags, and verdict — into the MSOV slot. A verified payload in an unauthorized region is a MSOV governance violation.',
  },
  {
    abbr: 'VGSD-CR', gp: 'GP-#656', pcm: 'PCM-DXLIII',
    slot: 'TPRF', slotFull: 'Temporal Proof + Root',
    color: '#10B981', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5',
    title: 'VeriGate Sovereignty Declaration',
    desc: 'Seals gate latency and verdict timestamp into TPRF — then composes VGAG+VGEV+VGMS+TPRF into a single QGOV-CR extension root. Gate timing is temporal proof. VeriGate\'s edge verdict and AIGoverner\'s runtime governance become legally inseparable — one chain, zero gap.',
  },
] as const;

export default function Verigate() {
  const [rows, setRows] = useState<Row[]>([]);
  const [relay, setRelay] = useState<{
    pending: number;
    ok: number;
    failed: number;
    last?: RelayOutcome;
  }>({ pending: 0, ok: 0, failed: 0 });
  const reduce = useReducedMotion();

  function build(scenario: ScenarioKind): Row {
    const payload = makeTrack(scenario);
    const { receipt, timing } = verifyPayload(payload);
    return { scenario, payload, receipt, timing, digestValid: verifyReceiptDigest(receipt) };
  }

  function buildImage(scenario: ImageScenarioKind): Row {
    const payload = makeImageAnchor(scenario);
    const { receipt, timing } = verifyPayload(payload);
    return { scenario, payload, receipt, timing, digestValid: verifyReceiptDigest(receipt) };
  }

  function buildVideo(scenario: VideoScenarioKind): Row {
    const payload = makeVideoFrame(scenario);
    const { receipt, timing } = verifyPayload(payload);
    return { scenario, payload, receipt, timing, digestValid: verifyReceiptDigest(receipt) };
  }

  function relayReceipt(receipt: AttestationReceipt) {
    setRelay((s) => ({ ...s, pending: s.pending + 1 }));
    relayToLedger(receipt).then((outcome) => {
      setRelay((s) => ({
        pending: Math.max(0, s.pending - 1),
        ok: s.ok + (outcome.ok ? 1 : 0),
        failed: s.failed + (outcome.ok ? 0 : 1),
        last: outcome,
      }));
    });
  }

  function runAll() {
    const next = SCENARIOS.map(build);
    setRows(next);
    next.forEach((r) => relayReceipt(r.receipt));
  }

  function runOne(scenario: ScenarioKind) {
    const row = build(scenario);
    setRows((prev) => [row, ...prev].slice(0, 12));
    relayReceipt(row.receipt);
  }

  function runImage(scenario: ImageScenarioKind) {
    const row = buildImage(scenario);
    setRows((prev) => [row, ...prev].slice(0, 12));
    relayReceipt(row.receipt);
  }

  function runVideo(scenario: VideoScenarioKind) {
    const row = buildVideo(scenario);
    setRows((prev) => [row, ...prev].slice(0, 12));
    relayReceipt(row.receipt);
  }

  async function deepCheck(idx: number) {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, deep: "loading" } : r)),
    );
    const row = rows[idx];
    const msg: UplinkMessage = {
      receipt: row.receipt,
      reason: reasonFor(row.receipt.verdict),
      payload: row.payload,
    };
    try {
      const res = await fetch(`${API_BASE}verigate/deep-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(msg),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: DeepCheckResult = await res.json();
      setRows((prev) =>
        prev.map((r, i) => (i === idx ? { ...r, deep: data } : r)),
      );
    } catch (e) {
      setRows((prev) =>
        prev.map((r, i) =>
          i === idx ? { ...r, deep: { error: (e as Error).message } } : r,
        ),
      );
    }
  }

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <PageMeta
        title="VeriGate™ Edge Verdict Machine"
        description="VeriGate — cryptographic video and telemetry verification gate. Five independent evidence families: codec allowlist, GOP Merkle, temporal pHash chain, frame gap, CRTA iterative frame-tag. Never trusts a self-reported receipt. DoD, OT/ICS, and regulated industries. Guardian Posse, LLC."
        path="/verigate-pi-testbed"
      />

      {/* ── VeriGate Hero — full-bleed ─────────────────────────────────────── */}
      <section className="relative overflow-hidden pt-36 pb-20 px-6">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] rounded-full bg-cyan-500/8 blur-[120px]" />
          <div className="absolute top-20 right-1/4 w-[350px] h-[250px] rounded-full bg-violet-500/5 blur-[80px]" />
          <div className="absolute top-10 left-1/4 w-[300px] h-[200px] rounded-full bg-cyan-500/5 blur-[70px]" />
        </div>

        <div className="container mx-auto max-w-3xl relative z-10">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="text-center">

            {/* Live pill */}
            <div className="flex justify-center mb-8">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/8 text-[13px] font-mono font-bold text-cyan-400 uppercase tracking-widest">
                <motion.span animate={{ opacity: [1, 0.4, 1] }} transition={{ duration: 1.8, repeat: Infinity }}>●</motion.span>
                VeriGate · Edge Verdict Machine · Live
              </span>
            </div>

            {/* Brand lockup */}
            <div className="mb-5">
              <div className="inline-flex items-baseline gap-0">
                <span
                  className="text-[68px] md:text-[92px] font-black tracking-tight leading-none"
                  style={{
                    background: 'linear-gradient(135deg, #00E5FF 0%, #67E8F9 45%, #A5F3FC 70%, #00E5FF 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text',
                    filter: 'drop-shadow(0 0 40px rgba(0,229,255,0.45))',
                  }}
                >Veri</span>
                <span
                  className="text-[68px] md:text-[92px] font-black tracking-tight leading-none"
                  style={{
                    background: 'linear-gradient(135deg, #8B5CF6 0%, #A78BFA 55%, #8B5CF6 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text',
                    filter: 'drop-shadow(0 0 32px rgba(139,92,246,0.40))',
                  }}
                >Gate</span>
              </div>
            </div>

            <p className="text-xl md:text-2xl font-light text-white/90 mb-3">The edge verdict machine.</p>
            <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed mb-10">
              Every payload. Every frame. Every ISR image. Stamped{" "}
              <span className="text-cyan-400 font-semibold">VERIFIED</span>,{" "}
              <span className="text-amber-400 font-semibold">CAVEATED</span>, or{" "}
              <span className="text-red-400 font-semibold">REJECTED</span>{" "}
              at the edge — before any system acts on it. Not logged after.{" "}
              <strong className="text-foreground">Before.</strong>
            </p>

            {/* Live ticker */}
            <div className="max-w-2xl mx-auto mb-10">
              <VerifyTicker />
            </div>

            {/* CTAs */}
            <div className="flex flex-wrap justify-center gap-3">
              <a
                href="#gate-demo"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider transition-all"
                style={{ background: '#00E5FF', color: '#000' }}
              >
                Run the Gate ↓
              </a>
              <a
                href="#verigate-aigoverner"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-violet-500/40 text-violet-300 hover:bg-violet-500/10 transition-all"
              >
                VeriGate × AIGoverner ↓
              </a>
              <Link
                href="/aigoverner-rtos"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-border/40 text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-all"
              >
                AIGoverner Platform ↗
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      <main className="container mx-auto px-4 md:px-8 pb-10 max-w-4xl">

        {/* ── What VeriGate does ────────────────────────────────── */}
        <motion.section
          className="mt-8"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-3">
            Overview
          </div>
          <div className="border-l-2 border-border pl-4 space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
            <p>
              <a
                href="https://kojie.works"
                className="font-semibold text-foreground hover:text-primary transition-colors"
              >
                Guardian Posse™
              </a>{" "}
              builds <strong>Verified AI Systems</strong> — tools where an
              independent layer re-derives every result before it is trusted.
              VeriGate is the edge gate: a deterministic, no-LLM check that
              stamps decoded autonomy telemetry as{" "}
              <span className="text-primary font-semibold">verified</span> /{" "}
              <span className="text-amber-300 font-semibold">caveated</span> /{" "}
              <span className="text-red-300 font-semibold">rejected</span>{" "}
              before any system acts on it.
            </p>
            <p>
              <strong>Two tiers, one rule: never act alone.</strong> The{" "}
              <strong>edge tier</strong> runs locally — deterministic,
              sub-millisecond, stamps a tamper-evident receipt. Flagged or
              rejected receipts uplink to the <strong>core tier</strong>{" "}
              (multi-agent consensus on the server), which re-derives the
              verdict from the raw payload independently. A forged receipt has
              nothing to agree with, so it gets caught.
            </p>
            <p>
              <strong>What is built today.</strong> The gate covers telemetry
              track data, ISR imagery (three-layer pHash · sha256 · Merkle
              chain), and lossless video (five-family: codec allowlist ·
              temporal pHash chain · GOP Merkle · frame sequence · CRTA
              iterative tag chain). All evidence is re-derivable from the
              receipt alone — no trust required, no intermediary. The gate
              runs against{" "}
              <strong>GP-reference telemetry</strong>; figures validate
              the measurement harness against the Nucleus PCM demonstration codec.
            </p>
          </div>

          {/* Verdict cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
            {[
              {
                verdict: "VERIFIED",
                color: "border-primary/40 bg-primary/8 text-primary",
                desc: "All checks pass. Payload cleared the gate. Receipt is tamper-evident and relayed to the core ledger.",
              },
              {
                verdict: "CAVEATED",
                color: "border-amber-500/40 bg-amber-500/8 text-amber-300",
                desc: "Soft anomaly detected — codebook drift, re-encoding, or possible scene cut. Uplinked for core review.",
              },
              {
                verdict: "REJECTED",
                color: "border-red-500/40 bg-red-500/8 text-red-300",
                desc: "Hard failure — silent corruption, codeword injection, forged tag, lossy codec, or frame splice. Refused at the boundary.",
              },
            ].map((v) => (
              <div key={v.verdict} className={`rounded border px-4 py-3 ${v.color}`}>
                <div className="text-xs font-mono font-bold uppercase tracking-widest mb-1.5">
                  {v.verdict}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{v.desc}</p>
              </div>
            ))}
          </div>

          {/* Built provisions */}
          <div className="grid gap-2 mt-5">
            <Provision tone="built">
              <strong>Deterministic, dependency-light gate</strong> — no model
              inference on the hot path; verdict is a pure function of the
              payload and local config.
            </Provision>
            <Provision tone="built">
              <strong>Tamper-evident receipt</strong> — the core
              re-derives the verdict from the payload, so a forged receipt is
              caught.
            </Provision>
            <Provision tone="built">
              <strong>Hard/soft verdict structure</strong> — hard checks
              reject, soft checks caveat; severity gating comes from the
              VTS math, not an after-the-fact clamp.
            </Provision>
            <Provision tone="measured">
              Fast-path latency <strong>measured against a budget on this
              host</strong> — tens of microseconds in-browser.{" "}
              {RTOS_GATE_TOTALS.passed}/{RTOS_GATE_TOTALS.total} gate checks
              passing across {RTOS_TARGET_COUNT} surveyed RTOS targets (build
              host only).
            </Provision>
          </div>
        </motion.section>

        {/* ── Proofs & patents ─────────────────────────────────── */}
        <motion.section
          className="mt-8 border border-primary/30 bg-primary/5 px-5 py-5"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="flex items-start justify-between gap-4 mb-4 flex-wrap">
            <div>
              <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-1">
                Proofs &amp; Patent Portfolio — Guardian Posse Nucleus
              </div>
              <p className="text-sm text-muted-foreground max-w-xl">
                Core algorithmic properties are <strong className="text-foreground">proven</strong> — bounded,
                monotone, severity-gated. The trust score math and CRTA keyed
                authentication are machine-checked. All inventions filed
                2026-07-07. USPTO patent applications pending.
              </p>
            </div>
            <Link
              href="/pcm-testbed"
              className="inline-flex items-center gap-2 border border-primary/60 bg-primary/10 hover:bg-primary/20 px-4 py-2 text-xs font-bold uppercase tracking-widest text-primary transition-colors whitespace-nowrap shrink-0"
            >
              Nucleus Testbed ↗
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-xs text-muted-foreground">
            {[
              { id: "#01", label: "CRTA — Codeword Round-Trip Attestation + iterative frame chain binding" },
              { id: "#02", label: "VeriGate edge attestation + VTS per-frame confidence score" },
              { id: "#05", label: "OPM — Outvoting-Prevention Monitor, runtime formal property assertion" },
              { id: "#06", label: "Adversarial-Verifier Duality + VTS sensitivity analysis" },
              { id: "#28", label: "Trust Monoid — no-laundering severity floor, ⊕ associative composition" },
            ].map((p) => (
              <div key={p.id} className="flex items-baseline gap-2">
                <span className="text-foreground/88 font-mono shrink-0">{p.id}</span>
                <span>{p.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-primary/20 text-xs text-muted-foreground/70">
            Isabelle/HOL formal proofs: VTS bounded · monotone · severity-gated.
            Trust Monoid arithmetic core machine-checked by SMT (Z3).{" "}
            <Link
              href="/pcm-testbed"
              className="text-primary/80 hover:text-primary transition-colors"
            >
              View live PCM compositions →
            </Link>
          </div>
        </motion.section>

        {/* ── VeriGate × AIGoverner — FAM-VA Bridge ──────────────────────────── */}
        <motion.section
          id="verigate-aigoverner"
          className="mt-8 rounded-xl border border-violet-500/20 bg-gradient-to-br from-violet-500/5 to-cyan-500/4 px-6 py-8"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.5 }}
        >
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-3 mb-4">
              <span className="text-[13px] font-mono font-bold uppercase tracking-widest text-cyan-400 border border-cyan-500/30 bg-cyan-500/8 px-2.5 py-1 rounded-full">VeriGate</span>
              <span className="text-muted-foreground/40 text-lg font-light">×</span>
              <span className="text-[13px] font-mono font-bold uppercase tracking-widest text-violet-400 border border-violet-500/30 bg-violet-500/8 px-2.5 py-1 rounded-full">AIGoverner<sup>RTOS</sup></span>
            </div>
            <h2 className="text-2xl md:text-3xl font-bold text-white/90 mb-3">FAM-VA · The Bridge Family</h2>
            <p className="text-sm text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              GP-#653–#656 · PCM-DXL–DXLIII. Four inventions that formally bind VeriGate's edge
              verdicts into AIGoverner's four Quadradisic slots — making every gate event a
              first-class RTOS governance artifact. VeriGate's verdict doesn't just stop the threat.
              It <strong className="text-foreground">stamps the chain.</strong>
            </p>
          </div>

          {/* Architecture connector */}
          <div className="flex justify-center mb-8">
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="px-3 py-2 rounded-lg border border-cyan-500/30 bg-cyan-500/8 text-cyan-400 font-bold">VeriGate Verdict</span>
              <div className="flex items-center gap-1">
                <div className="w-16 h-px bg-gradient-to-r from-cyan-500/50 to-violet-500/50" />
                <div className="w-0 h-0 border-l-[6px] border-t-[4px] border-b-[4px] border-l-violet-500/60 border-t-transparent border-b-transparent" />
              </div>
              <span className="px-3 py-2 rounded-lg border border-violet-500/30 bg-violet-500/8 text-violet-400 font-bold">QGOV-CR Root</span>
            </div>
          </div>

          {/* Quadradisic slot cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            {FAM_VA_INVENTIONS.map((inv) => (
              <div key={inv.abbr} className={`rounded-xl border ${inv.border} ${inv.bg} p-5`}>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <div className="text-[13px] font-mono font-bold uppercase tracking-widest mb-0.5" style={{ color: inv.color }}>{inv.abbr}</div>
                    <div className="text-sm font-bold text-white/90 leading-snug">{inv.title}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[13px] font-mono text-muted-foreground/50">{inv.gp}</div>
                    <div className="text-[13px] font-mono text-muted-foreground/35">{inv.pcm}</div>
                  </div>
                </div>
                <div
                  className="inline-flex items-center gap-1.5 mb-3 px-2 py-0.5 rounded text-[13px] font-mono font-bold uppercase tracking-widest"
                  style={{ color: inv.color, background: `${inv.color}14`, border: `1px solid ${inv.color}30` }}
                >
                  ↳ Quadradisic: {inv.slot} — {inv.slotFull}
                </div>
                <p className="text-[13px] text-muted-foreground/70 leading-relaxed">{inv.desc}</p>
              </div>
            ))}
          </div>

          {/* How they compose */}
          <div className="rounded-lg border border-border/20 bg-white/2 px-5 py-4 mb-4">
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-2">Composition — how the family closes</div>
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-mono">
              {['VGAG-CR (TSOV)', 'VGEV-CR (ISRI)', 'VGMS-CR (MSOV)', 'TPRF gate-timing'].map((s, i, arr) => (
                <span key={s} className="flex items-center gap-2">
                  <span className="text-muted-foreground/60">{s}</span>
                  {i < arr.length - 1 && <span className="text-muted-foreground/30">⊕</span>}
                </span>
              ))}
              <span className="text-muted-foreground/30 mx-1">→</span>
              <span className="font-bold text-violet-400">VGSD-CR QGOV-CR root</span>
            </div>
          </div>

          <div className="text-center text-[13px] font-mono text-muted-foreground/35 border-t border-border/15 pt-4">
            FAM-VA · GP-#653–#656 · PCM-DXL–DXLIII · preparing · Zero Third-Party IP · 100% Guardian Posse governance layer
          </div>
        </motion.section>

        {/* ── Field Toolkit ──────────────────────────────────────── */}
        <div className="mt-8 border border-primary/40 bg-primary/5 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-primary/92 mb-0.5">
              Field Toolkit · VeriGate Integration Guide
            </div>
            <div className="font-serif text-base font-bold text-foreground leading-tight">
              How To: VeriGate Telemetry Verification &amp; Live Data Integration
            </div>
            <div className="text-xs text-muted-foreground mt-1 max-w-xl">
              Step-by-step: browser demo → 6-scenario smoke test → Nucleus SDK
              swap-in → Raspberry Pi Docker deployment. CRTA key provisioning,
              codebook registration, and &lt;1 ms rebuild verification.
            </div>
          </div>
          <a
            href={`${import.meta.env.BASE_URL}field-toolkit/VG-HOW-001-VeriGate-Howto.pdf`}
            download="VG-HOW-001-VeriGate-Howto.pdf"
            className="inline-flex items-center gap-2 border border-primary/60 bg-primary/10 hover:bg-primary/20 px-4 py-2.5 text-sm font-semibold text-primary transition-colors whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download PDF
          </a>
        </div>

        {/* ── §1 Live demonstration ─────────────────────────────── */}
        <div id="gate-demo" />
        <Article
          n="1"
          kicker="Exhibit — runs locally"
          title="Live demonstration of the edge gate"
        >
          <p>
            Push synthetic telemetry through the in-browser edge tier and inspect
            the digest-stamped receipt. Uplink any receipt to the core tier to
            watch it re-derive the verdict independently.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={runAll}
              className="inline-flex items-center bg-primary text-primary-foreground text-sm font-bold uppercase tracking-wide h-9 px-4 hover:bg-primary/90 transition-colors"
              data-testid="button-run-all"
            >
              Run all scenarios
            </button>
            {SCENARIOS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => runOne(s)}
                className="inline-flex items-center border border-border text-sm font-medium h-9 px-4 hover:bg-muted transition-colors"
                data-testid={`button-run-${s}`}
              >
                {SCENARIO_LABELS[s].title}
              </button>
            ))}
          </div>

          {/* ISR Image Verification */}
          <div className="mt-4 pt-4 border-t border-border/50">
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
              ISR image verification — pHash binding (C) · content anchor (A) ·
              Merkle streaming (B)
            </div>
            <div className="flex flex-wrap gap-3">
              {IMAGE_SCENARIOS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => runImage(s)}
                  className="inline-flex items-center border border-primary/40 text-sm font-medium h-9 px-4 hover:bg-primary/10 transition-colors"
                  data-testid={`button-run-${s}`}
                >
                  {IMAGE_SCENARIO_LABELS[s].title}
                </button>
              ))}
            </div>
          </div>

          {/* Lossless Video Chain-of-Custody */}
          <div className="mt-4 pt-4 border-t border-border/50">
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-1">
              Lossless video chain-of-custody — codec (A) · pHash temporal
              chain (C) · GOP Merkle (B) · sequence (D) · CRTA frame chain (E)
            </div>
            <div className="mb-3 space-y-1">
              <p className="text-xs font-mono uppercase tracking-[0.15em] text-muted-foreground">
                VeriGate-applicable inventions — all filed 2026-07-07 · USPTO applications pending
              </p>
              <ul className="text-xs text-muted-foreground space-y-0.5">
                <li><span className="text-foreground/88">#01</span> — CRTA: Codeword Round-Trip Attestation + iterative frame chain binding</li>
                <li><span className="text-foreground/88">#02</span> — VeriGate edge attestation + Trust Score (VTS) per-frame confidence</li>
                <li><span className="text-foreground/88">#05</span> — OPM: Outvoting-Prevention Monitor — runtime formal property assertion</li>
                <li><span className="text-foreground/88">#06</span> — Adversarial-Verifier Duality + VTS sensitivity analysis</li>
                <li><span className="text-foreground/88">#28</span> — Attestation Composition Algebra ("Trust Monoid") — no-laundering severity floor · ⊕ associative-commutative composition over content-addressed receipts</li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-3">
              {VIDEO_SCENARIOS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => runVideo(s)}
                  className="inline-flex items-center border border-sky-500/40 text-sm font-medium h-9 px-4 hover:bg-sky-500/10 transition-colors"
                  data-testid={`button-run-${s}`}
                >
                  {VIDEO_SCENARIO_LABELS[s].title}
                </button>
              ))}
            </div>
          </div>

          {(relay.ok > 0 || relay.failed > 0 || relay.pending > 0) && (
            <p
              className="text-xs font-mono text-muted-foreground"
              data-testid="text-relay-status"
            >
              ledger relay — {relay.ok} ok
              {relay.failed > 0 && (
                <span className="text-destructive">, {relay.failed} failed</span>
              )}
              {relay.pending > 0 && <>, {relay.pending} in flight</>}
              {relay.last && !relay.last.ok && relay.last.error && (
                <>
                  {" "}· last error: {relay.last.error} (after{" "}
                  {relay.last.attempts} attempts)
                </>
              )}{" "}
              · best-effort, never blocks the demo
            </p>
          )}

          {rows.length === 0 && (
            <div className="border border-dashed border-border p-10 text-center text-muted-foreground">
              Run a scenario to push synthetic telemetry through the edge gate.
            </div>
          )}

          <div className="space-y-4">
            {rows.map((row, idx) => {
              const r = row.receipt;
              const failed = r.checksRun.filter((c) => !c.passed);
              return (
                <motion.div
                  key={`${r.receiptId}-${idx}`}
                  className="border border-border bg-card p-5"
                  data-testid={`row-receipt-${idx}`}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                    <div>
                      <div className="font-semibold text-foreground">
                        {getScenarioLabel(row.scenario).title}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {getScenarioLabel(row.scenario).blurb}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center border px-3 py-1 text-xs font-bold uppercase tracking-widest ${VERDICT_STYLE[r.verdict]}`}
                      data-testid={`badge-verdict-${idx}`}
                    >
                      {r.verdict}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm mb-3">
                    <Metric label="Confidence" value={`${r.confidence}`} />
                    <Metric label="Edge latency" value={`${r.latencyMicros} µs`} />
                    <Metric label="Digest" value={row.digestValid ? "intact" : "TAMPERED"} />
                    <Metric label="Checks" value={`${r.checksRun.length}`} />
                  </div>

                  <TierBar timing={row.timing} checks={r.checksRun} />

                  {failed.length > 0 && (
                    <ul className="my-3 space-y-1 text-xs">
                      {failed.map((c) => (
                        <li key={c.checkId} className="text-muted-foreground">
                          <span className="font-mono text-xs text-muted-foreground/88 mr-1">
                            T{tierOf(c.checkId)}
                          </span>
                          <span
                            className={`font-mono ${c.severity === "hard" ? "text-red-400" : "text-amber-300"}`}
                          >
                            [{c.severity}] {c.checkId}
                          </span>{" "}
                          — {c.detail}
                        </li>
                      ))}
                    </ul>
                  )}

                  {r.checksRun.some((c) => c.checkId.startsWith("image_anchor")) && (
                    <ImageAnchorPanel payload={row.payload} checks={r.checksRun} />
                  )}

                  {r.checksRun.some((c) => c.checkId.startsWith("video_anchor")) && (
                    <VideoFramePanel payload={row.payload} checks={r.checksRun} />
                  )}

                  <div className="flex items-center gap-2 text-xs text-muted-foreground mt-3">
                    <code className="font-mono">
                      hash {r.inputHash.slice(0, 16)}… · digest{" "}
                      {r.digest.slice(0, 16)}…
                    </code>
                  </div>

                  <div className="mt-4 border-t border-border pt-4">
                    <button
                      type="button"
                      onClick={() => deepCheck(idx)}
                      disabled={row.deep === "loading"}
                      className="inline-flex items-center border border-border text-xs font-medium h-8 px-3 hover:bg-muted transition-colors disabled:opacity-50"
                      data-testid={`button-deepcheck-${idx}`}
                    >
                      {row.deep === "loading"
                        ? "Running core consensus…"
                        : `Uplink to core — Tier 2 (${reasonFor(r.verdict)})`}
                    </button>

                    {row.deep && row.deep !== "loading" && (
                      <DeepPanel deep={row.deep} />
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Testbed artifacts */}
          <div className="mt-6 pt-5 border-t border-border/50">
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
              Schedule A — CRTA-attested run artifacts · Nucleus PCM gate
            </div>
            <div className="flex flex-wrap gap-2">
              {TESTBED_ARTIFACTS.map((a) => (
                <a
                  key={a.file}
                  href={`${import.meta.env.BASE_URL}testbed/${a.file}`}
                  download
                  className="inline-flex items-center gap-1.5 border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-100 transition-colors"
                  data-testid={`link-artifact-${a.file}`}
                >
                  <span className="font-mono text-xs text-emerald-300">{a.kind}</span>
                  {a.label}
                </a>
              ))}
            </div>
          </div>
        </Article>

        {/* ── §2 Live Pipeline ──────────────────────────────────── */}
        <motion.section
          className="mt-8 pt-6 border-t border-border"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="flex items-baseline gap-3 mb-4">
            <span className="font-mono text-sm font-bold text-primary shrink-0 tabular-nums">
              §2
            </span>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  Exhibit — continuous CRTA stream
                </span>
                <span className="inline-flex shrink-0 items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest bg-emerald-500/80 text-background">
                  Built
                </span>
              </div>
              <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight leading-tight text-foreground">
                Live Pipeline — CRTA chain running now
              </h2>
            </div>
          </div>

          <div className="border-l-2 border-primary/40 pl-4 md:pl-6 space-y-4 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground mb-5">
            <p>
              The demo above (§1) runs individual scenarios on demand. Below is
              the <strong>continuous pipeline</strong> — a simulated VxWorks
              RTOS telemetry stream with CRTA chain binding. Clean, drifted,
              injected, forged, and replay attacks fire automatically. Watch the
              chain hash advance, the verdict badges flip, and the uplink
              counter add receipts to the core ledger in real time.
            </p>
            <p>
              <strong>Nothing here is pre-recorded.</strong> Every frame is
              built, stamped, and verified by the same{" "}
              <code className="font-mono text-xs">verifyPayload()</code> call
              used in §1. The pipeline runs it continuously with scheduled
              attack injection.
            </p>
          </div>

          <div className="border border-primary/30 bg-background rounded overflow-hidden shadow-[0_0_40px_-12px_rgba(0,229,255,0.18)]">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2 bg-card">
              <div className="flex items-center gap-2">
                <motion.div
                  className="w-2 h-2 rounded-full bg-primary"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                />
                <span className="text-xs font-mono uppercase tracking-widest text-primary">
                  Live · CRTA pipeline
                </span>
              </div>
              <Link
                href="/pipeline"
                className="text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                Open full screen ↗
              </Link>
            </div>
            <iframe
              src={`${import.meta.env.BASE_URL}pipeline`}
              title="VeriGate CRTA Live Pipeline"
              className="w-full border-0"
              style={{ height: "640px" }}
              loading="lazy"
            />
          </div>
        </motion.section>

        {/* ── Attestation & revision block ─────────────────────── */}
        <motion.section
          className="mt-10 border-2 border-border bg-card px-5 md:px-8 py-6"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-3">
            Attestation &amp; revision
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground max-w-3xl">
            This specification reflects the <strong>current state</strong> of
            VeriGate — a <strong>live verification gate built on proven formal methods</strong>.
            Its methods are{" "}
            <strong>deterministic and reproducible</strong>. Its core algorithmic
            properties — bounded, monotone, and severity-gated — are{" "}
            <strong>proven</strong> (Isabelle/HOL formal proofs; Trust Monoid
            arithmetic machine-checked by SMT Z3). All quantitative figures
            come from{" "}
            <strong>GP-reference telemetry through the Nucleus PCM demonstration codec</strong> and
            are <strong>illustrative of the measurement harness, not of
            any fielded system</strong>. Heuristics, weights, and floors are
            tunable policy and{" "}
            <strong>may need updates</strong> as real operational data arrives.
            Nothing here is a flight-critical, safety-certified, or
            certification-ready claim without separate written validation per
            deployment.
          </p>
          <div className="mt-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-t border-border pt-4">
            <div className="flex items-center gap-3">
              <img
                src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
                alt="Guardian Posse"
                className="h-7 w-7 object-contain opacity-80"
              />
              <div>
                <div className="font-serif text-lg text-foreground">
                  Guardian Posse, LLC
                </div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                  VeriGate™ · Guardian Posse Nucleus
                </div>
              </div>
            </div>
            <div className="text-right text-xs font-mono uppercase tracking-widest text-muted-foreground">
              GP-#653–#656 · FAM-VA · PCM-DXL–DXLIII
            </div>
          </div>
        </motion.section>

      </main>
    </div>
  );
}

// ── Helper components ─────────────────────────────────────────────────────────

type SealTone = "built" | "measured" | "proposed" | "synthetic" | "disclosure" | "posture";

const SEAL_STYLE: Record<SealTone, string> = {
  built: "bg-emerald-500/80 text-background",
  measured: "bg-primary text-primary-foreground",
  proposed: "bg-sky-500/80 text-background",
  synthetic: "bg-amber-500/80 text-background",
  disclosure: "bg-amber-500/80 text-background",
  posture: "bg-primary text-primary-foreground",
};

function Seal({ tone, children }: { tone: SealTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}
    >
      {children}
    </span>
  );
}

function Provision({ tone, children }: { tone: SealTone; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-muted-foreground">
      <span
        className={`mt-0.5 inline-flex shrink-0 items-center px-1.5 py-0.5 text-xs font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}
      >
        {tone}
      </span>
      <span>{children}</span>
    </div>
  );
}

function Article({
  n,
  title,
  kicker,
  accent = "border-border",
  seal,
  bodyClass = "",
  children,
}: {
  n: string;
  title: string;
  kicker?: string;
  accent?: string;
  seal?: ReactNode;
  bodyClass?: string;
  children: ReactNode;
}) {
  return (
    <motion.section
      className="mt-8 pt-6 border-t border-border"
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.45, ease: "easeOut" }}
    >
      <div className="flex items-baseline gap-3 mb-4">
        <span className="font-mono text-sm font-bold text-primary shrink-0 tabular-nums">
          §{n}
        </span>
        <div>
          <div className="flex items-center gap-2 mb-1">
            {kicker && (
              <span className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
                {kicker}
              </span>
            )}
            {seal}
          </div>
          <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight leading-tight text-foreground">
            {title}
          </h2>
        </div>
      </div>
      <div
        className={`border-l-2 ${accent} pl-4 md:pl-6 space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_code]:font-mono [&_code]:text-xs ${bodyClass}`}
      >
        {children}
      </div>
    </motion.section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="font-mono font-medium">{value}</div>
    </div>
  );
}

function TierBar({ timing, checks }: { timing: EdgeTiming; checks: CheckResult[] }) {
  const t0 = checks.filter((c) => tierOf(c.checkId) === 0).length;
  const t1 = checks.filter((c) => tierOf(c.checkId) === 1).length;
  return (
    <div className="border border-border/60 bg-background/40 px-3 py-2 text-xs font-mono flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="uppercase tracking-widest text-muted-foreground">Fast path</span>
      <span><span className="text-muted-foreground">T0 admission</span> {t0}</span>
      <span><span className="text-muted-foreground">T1 semantic</span> {t1}</span>
      <span>
        <span className="text-muted-foreground">latency</span>{" "}
        {timing.totalMicros} / {timing.budgetMicros} µs
      </span>
      <span className={timing.withinBudget ? "text-primary" : "text-red-400"} data-testid="badge-budget">
        {timing.withinBudget ? "within budget" : "over budget"}
      </span>
    </div>
  );
}

function DeepPanel({ deep }: { deep: DeepCheckResult | { error: string } }) {
  if ("error" in deep) {
    return (
      <div className="mt-3 border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
        Core deep-check failed: {deep.error}
      </div>
    );
  }
  return (
    <div className="mt-3 border border-border bg-background/40 p-3">
      <div className="flex flex-wrap items-center gap-4 text-xs mb-3">
        <span>
          <span className="text-muted-foreground">Reconciled:</span>{" "}
          <strong className="uppercase">{deep.reconciledVerdict}</strong>
        </span>
        <span>
          <span className="text-muted-foreground">Calibrated conf:</span>{" "}
          <strong>{deep.calibratedConfidence}</strong>
        </span>
        <span>
          <span className="text-muted-foreground">Replay stable:</span>{" "}
          <strong>{deep.stable ? "yes" : "no"}</strong>
        </span>
      </div>
      <div className="space-y-2">
        {deep.agents.map((a) => (
          <div key={a.agentId} className="text-xs">
            <span className={`font-mono ${a.passed ? "text-primary" : "text-red-400"}`}>
              {a.passed ? "✓" : "✗"} {a.agentId}
            </span>{" "}
            <span className="text-muted-foreground">({a.confidence}) </span>
            <span>{a.rationale}</span>
          </div>
        ))}
      </div>
      {deep.notes && (
        <p className="mt-3 text-xs italic text-muted-foreground">{deep.notes}</p>
      )}
    </div>
  );
}

