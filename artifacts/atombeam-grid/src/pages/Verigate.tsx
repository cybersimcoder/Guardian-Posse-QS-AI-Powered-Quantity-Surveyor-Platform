import { useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "wouter";
import { Header } from "@/components/Header";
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
    file: "neurpac-measurement-report.pdf",
    kind: "PDF",
    label: "Measurement report",
  },
  {
    file: "neurpac-cmmc-mapping.pdf",
    kind: "PDF",
    label: "CMMC 2.0 / NIST 800-171 mapping",
  },
  {
    file: "neurpac-telemetry.jsonl",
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

// Latency tiering: which deterministic edge tier each check belongs to.
// Tier 0 = cheap admission/structural gates; Tier 1 = semantic/physical checks.
// (Tier 2 is the deferred multi-agent core consensus, run off the hot path.)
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

/** Client-side 64-bit Hamming distance between two 16-char hex pHash strings. */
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

/** Inline panel showing image anchor details when an ISR payload is in a row. */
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
      <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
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

/** Inline panel showing video frame anchor details when a video payload is in a row. */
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
      <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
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
            <span className="text-primary/70"> · keyframe</span>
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

export default function Verigate() {
  const [rows, setRows] = useState<Row[]>([]);
  const [relay, setRelay] = useState<{
    pending: number;
    ok: number;
    failed: number;
    last?: RelayOutcome;
  }>({ pending: 0, ok: 0, failed: 0 });
  const issued = new Date().getFullYear();
  const reduce = useReducedMotion();

  function build(scenario: ScenarioKind): Row {
    const payload = makeTrack(scenario);
    const { receipt, timing } = verifyPayload(payload);
    return {
      scenario,
      payload,
      receipt,
      timing,
      digestValid: verifyReceiptDigest(receipt),
    };
  }

  function buildImage(scenario: ImageScenarioKind): Row {
    const payload = makeImageAnchor(scenario);
    const { receipt, timing } = verifyPayload(payload);
    return {
      scenario,
      payload,
      receipt,
      timing,
      digestValid: verifyReceiptDigest(receipt),
    };
  }

  // Relay every produced receipt to the durable ledger on the core (kojie.works
  // api-server), which in turn pushes it to Guardian Posse. Best-effort with a
  // bounded timeout + retry/backoff (see lib/relay): a failed relay surfaces a
  // status line but never blocks or breaks the edge demo.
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

  function buildVideo(scenario: VideoScenarioKind): Row {
    const payload = makeVideoFrame(scenario);
    const { receipt, timing } = verifyPayload(payload);
    return {
      scenario,
      payload,
      receipt,
      timing,
      digestValid: verifyReceiptDigest(receipt),
    };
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
    <div className="min-h-[100dvh] bg-background text-foreground verigate-page">
      <Header />

      <main className="container mx-auto px-4 md:px-8 pt-28 pb-10 max-w-4xl">
        {/* ── Document masthead / letterhead ──────────────────────── */}
        <motion.article
          className="border-2 border-border bg-card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span>Guardian Posse, LLC · Verified AI Systems</span>
            <motion.span
              className="text-amber-300/90"
              animate={reduce ? undefined : { opacity: [0.7, 1, 0.7] }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            >
              Unclassified // Synthetic Evidence
            </motion.span>
          </div>

          <div className="px-5 md:px-10 py-8 text-center">
            <motion.div
              className="text-[10px] font-mono uppercase tracking-[0.35em] text-primary mb-4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.4 }}
            >
              Prototype · Proposed Solution for Verification Gate
            </motion.div>
            <motion.h1
              className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              VeriGate
            </motion.h1>
            <motion.p
              className="font-serif text-base md:text-lg text-foreground/90 mt-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.45, duration: 0.5 }}
            >
              Edge Verification Gate — Technical Specification &amp; Disclosure
              of Capability
            </motion.p>
            <motion.p
              className="text-xs md:text-sm text-muted-foreground mt-2 italic"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.55, duration: 0.5 }}
            >
              for NeurPac-decoded autonomy data, at the decode boundary
            </motion.p>
          </div>

          <dl className="grid grid-cols-2 md:grid-cols-4 border-t border-border divide-x divide-y md:divide-y-0 divide-border text-center">
            {[
              { k: "Document No.", v: "VG-SPEC-001" },
              { k: "Revision", v: "rev. C" },
              { k: "Issued", v: `${issued}` },
              { k: "Status", v: "Prototype" },
            ].map((m, i) => (
              <motion.div
                key={m.k}
                className="px-3 py-3"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.65 + i * 0.07, duration: 0.35 }}
              >
                <dt className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  {m.k}
                </dt>
                <dd className="font-mono text-sm font-semibold mt-0.5">
                  {m.v}
                </dd>
              </motion.div>
            ))}
          </dl>
        </motion.article>

        {/* ── Recitals / preamble ─────────────────────────────────── */}
        <motion.section
          className="mt-8"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-3">
            Recitals
          </div>
          <div className="border-l-2 border-border pl-4 space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
            <p>
              <a
                href="https://kojie.works"
                className="font-semibold text-foreground hover:text-primary transition-colors"
                data-testid="link-about-kojie-works"
              >
                Guardian Posse™
              </a>{" "}
              builds <strong>Verified AI Systems</strong> — tools where an
              independent layer re-derives every result before it is trusted.
              <strong> Energration</strong> is the energy and grid partner.{" "}
              <strong>AtomBeam</strong> compresses more telemetry over the
              constrained links common at the edge. Together they form the
              edge-data stack this gate sits in front of.
            </p>
            <p>
              <strong>What this document covers.</strong> VeriGate applies that
              same verification discipline at the <em>decode boundary</em>. It is
              a deterministic edge gate that checks decoded autonomy telemetry and
              returns <span className="text-primary">verified</span> /{" "}
              <span className="text-amber-300">caveated</span> /{" "}
              <span className="text-red-300">rejected</span> before autonomy acts.
              The core then re-derives the verdict independently from a
              tamper-evident receipt. This document covers what is built, what is
              measured, and what is proposed. It states current capability only —
              not fielded performance.
            </p>
          </div>
        </motion.section>

        {/* ── Field Toolkit download ───────────────────────────────── */}
        <div className="border border-primary/40 bg-primary/5 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-primary/70 mb-0.5">
              Field Toolkit · VG-HOW-001 · Rev. A
            </div>
            <div className="font-serif text-base font-bold text-foreground leading-tight">
              How To: VeriGate Telemetry Verification &amp; Live Data Integration
            </div>
            <div className="text-xs text-muted-foreground mt-1 max-w-xl">
              Step-by-step: browser demo → 6-scenario smoke test → live AtomBeam NeurPac SDK
              swap-in → Raspberry Pi Docker deployment. Covers CRTA key provisioning, codebook
              registration, and &lt;1 ms rebuild verification.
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

        {/* ── §1 Scope & architecture ─────────────────────────────── */}
        <Article
          n="1"
          kicker="Scope of the instrument"
          title="A two-tier, latency-budgeted verification gate"
        >
          <p>
            The <strong>edge tier</strong> runs in your browser — deterministic,
            lightweight, sub-millisecond. It stamps a digest-backed attestation
            receipt and measures its speed against a fixed budget. Flagged or
            rejected receipts are sent off the hot path to the{" "}
            <strong>core tier</strong> (multi-agent consensus in the API server).
          </p>
          <p>
            <strong>Why two tiers.</strong> Guardian Posse is built on one rule:{" "}
            <strong>never act alone</strong>. The edge proposes a verdict. The
            core doesn&apos;t take it on faith — it{" "}
            <strong>re-derives the answer from the raw payload</strong> and only
            agrees when both sides match. A forged receipt has nothing to agree
            with, so it gets caught.
          </p>
        </Article>

        {/* ── §2 Material limitations & honest disclosure ─────────── */}
        <Article
          n="2"
          kicker="Material limitations"
          title="Honest disclosure of scope"
          accent="border-amber-500/60"
          seal={<Seal tone="disclosure">Disclosure</Seal>}
          bodyClass="text-amber-100/90"
        >
          <p>
            The telemetry is <strong className="text-amber-200">synthetic</strong>.
            The edge checks are real and run locally. That includes a{" "}
            <strong className="text-amber-200">cross-field consistency</strong>{" "}
            check that catches impossible field <em>combinations</em> even when
            each field is in range on its own. Soft rules caveat; hard rules
            reject. The core does{" "}
            <strong className="text-amber-200">not</strong> trust the receipt — it{" "}
            <strong className="text-amber-200">
              re-derives the verdict from the payload
            </strong>
            , so a forged receipt is caught.
          </p>
          <p>
            Two authentication layers are{" "}
            <strong className="text-amber-200">separate</strong>. The{" "}
            <strong className="text-amber-200">CRTA tag (§5) is keyed</strong>{" "}
            — HMAC-SHA256 over the codeword–codebook binding — and the
            production key-provisioning pattern (
            <code className="text-amber-100 text-[11px]">CRTA_KEY_ID</code> +{" "}
            <code className="text-amber-100 text-[11px]">CRTA_KEY</code>,
            out-of-band) is already documented in the Integration Testbed
            onboarding package (VG-INTEG-001). The{" "}
            <strong className="text-amber-200">receipt digest</strong> is still
            non-keyed (tamper-evidence, not authentication); per-receipt signing
            and per-node key management are{" "}
            <strong className="text-amber-200">future work</strong>. The core
            &ldquo;agents&rdquo; are{" "}
            <strong className="text-amber-200">deterministic heuristics</strong>,
            not AI models. Latency figures are{" "}
            <strong className="text-amber-200">measured on this host</strong> —
            not a real-time deployment guarantee. The Python testbed (§6) backs
            these claims with regenerable evidence, but on{" "}
            <strong className="text-amber-200">synthetic</strong> telemetry
            through a <strong className="text-amber-200">surrogate codec</strong>.
            Its figures validate the measurement pipeline,{" "}
            <strong className="text-amber-200">not</strong> NeurPac performance.
            Codebook auto-retraining (US11422978B2) is handled gracefully:{" "}
            <strong className="text-amber-200">CAVEATED</strong> on the first
            drift frame, <strong className="text-amber-200">VERIFIED</strong>{" "}
            once the new codebook converges — a live exhibit is on the AtomBeam
            Path Forward page.
          </p>
        </Article>

        {/* ── §3 Operating domain & customer base ─────────────────── */}
        <Article
          n="3"
          kicker="Operating domain"
          title="Intended customer base — the edge-autonomy frontier"
          accent="border-primary/60"
          seal={<Seal tone="posture">Posture</Seal>}
        >
          <p>
            <strong>Who this is for.</strong> VeriGate targets environments
            where the cloud is not in the decision loop:{" "}
            <strong>drones and UAS</strong>,{" "}
            <strong>ground robots and AMR fleets</strong>,{" "}
            <strong>autonomous and crewed vessels</strong>,{" "}
            <strong>satellites and ISR sensors</strong>,{" "}
            <strong>field and clinical systems</strong>,{" "}
            <strong>industrial and nuclear sensor networks</strong> running
            safety-certified RTOSes (SafeRTOS / IEC 61508 SIL 3), and{" "}
            <strong>law-firm and legal-intelligence platforms</strong> requiring
            SOC II Type II processing-integrity evidence (PI1 series). In each
            of these, latency and connectivity constraints mean{" "}
            <em>bad data must be refused locally</em>, in real time. These are
            targets under <strong>pursuit</strong>, not active deployments.
          </p>
          <p>
            <strong>Where VeriGate fits.</strong> Edge-autonomy platforms need
            to refuse data they can&apos;t trust. VeriGate makes that refusal{" "}
            <strong>provable</strong> — a deterministic, no-LLM gate that
            returns{" "}
            <span className="text-primary">verified</span> /{" "}
            <span className="text-amber-300">caveated</span> /{" "}
            <span className="text-red-300">rejected</span> on decoded data
            before autonomy acts. The core independently re-derives the verdict
            from the same receipt. VeriGate is a{" "}
            <strong>standalone gate</strong>. Integration with any specific
            edge stack — including AtomBeam&rsquo;s — is the intent, not a
            current claim.
          </p>
          <div className="grid gap-2 pt-1">
            <Provision tone="built">
              Deterministic, dependency-light gate —{" "}
              <strong>no model inference on the hot path</strong>; the verdict is
              a pure function of the payload and local config.
            </Provision>
            <Provision tone="built">
              <strong>Refusal is structural</strong> — hard checks reject, soft
              checks caveat; the gate falls out of the VTS math (a single hard
              failure bounds the score), not a post-hoc clamp.
            </Provision>
            <Provision tone="measured">
              Fast-path latency is{" "}
              <strong>measured against a budget on this host</strong> (tens of
              microseconds in-browser) — a measured target,{" "}
              <strong>not</strong> a fielded real-time guarantee.
            </Provision>
            <Provision tone="built">
              <strong>Tamper-evident receipt</strong> — the core re-derives the
              verdict from the payload, so a forged receipt is caught.
            </Provision>
            <Provision tone="built">
              Keyed <strong>codeword round-trip attestation</strong> (CRTA, §5)
              is <strong>built</strong> — HMAC-SHA256 over the codeword–codebook
              binding, recomputed at decode. The production key-provisioning
              pattern (
              <code className="font-mono text-[10px]">CRTA_KEY_ID</code> +{" "}
              <code className="font-mono text-[10px]">CRTA_KEY</code>, out of
              band) is documented in the{" "}
              <Link
                href="/verigate-integration"
                className="underline underline-offset-2 hover:text-primary transition-colors"
              >
                Integration Testbed onboarding package (VG-INTEG-001)
              </Link>
              . Demo today uses a co-located synthetic key.
            </Provision>
            <Provision tone="proposed">
              The <strong>receipt digest</strong> is still non-keyed
              (tamper-evidence, not authentication); per-receipt signing and
              per-node key management are <strong>future work</strong>.
              Encoder-side integration with the real NeurPac SDK is the
              remaining step for the keyed CRTA path.
            </Provision>
            <Provision tone="synthetic">
              All telemetry here is <strong>synthetic</strong> through a surrogate
              codec; figures validate the harness, <strong>not</strong> NeurPac
              performance or any fielded deployment.
            </Provision>
          </div>
        </Article>

        {/* ── §4 RTOS telemetry capture — lossless video & images ─── */}
        <Article
          n="4"
          kicker="RTOS media capture"
          title="Lossless video and image verification from RTOS-equipped edge devices"
          accent="border-sky-500/60"
          seal={<Seal tone="built">Built</Seal>}
          bodyClass="text-sky-100/90"
        >
          <p>
            <strong className="text-sky-100">Why this matters.</strong> Drones,
            UAS, ground robots, and ISR sensors running real-time operating
            systems (FreeRTOS, <strong className="text-sky-100">SafeRTOS</strong>, VxWorks, Zephyr, INTEGRITY, LynxOS) capture
            continuous video and still imagery at the edge. That media travels
            over constrained, adversarially-observable links before it is acted
            on. <strong className="text-sky-100">A lossy codec, a splice, a
            dropped frame, or a substituted image cannot be detected by the
            naked eye</strong> — and many RTOS platforms have no built-in
            chain-of-custody layer. VeriGate fills that gap: a deterministic
            gate that verifies the integrity of lossless media at the decode
            boundary, before autonomy acts on it.
          </p>
          <p>
            <strong className="text-sky-100">
              Image anchor — layers C · A · B.
            </strong>{" "}
            For still imagery (ISR frames, EO/IR snapshots, mapping runs),
            VeriGate runs a three-layer evidence chain at the edge:
          </p>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>
              <strong className="text-sky-100">Perceptual hash gate (C).</strong>{" "}
              Hamming distance between the arriving frame's pHash and the
              reference pHash committed at capture time. Distances above 0
              but ≤ threshold caveat (re-encode in transit); distances above
              the scene-change threshold hard-reject (doctored frame). No pixel
              data crosses the link for this check.
            </li>
            <li>
              <strong className="text-sky-100">Content anchor (A).</strong>{" "}
              sha256 of the raw decoded bytes is committed in the receipt.
              This is the non-repudiable fingerprint of exactly what the decoder
              saw.
            </li>
            <li>
              <strong className="text-sky-100">Merkle geometry (B).</strong>{" "}
              Chunk count × chunk size is validated against the declared image
              size. A Merkle-inconsistent image cannot be re-hashed and caught
              later — it is flagged at the boundary.
            </li>
          </ol>
          <p>
            <strong className="text-sky-100">
              Video chain-of-custody — layers A · C · B · D · E.
            </strong>{" "}
            For lossless video streams (mission footage, sensor logs, body-worn
            camera feeds), VeriGate verifies five evidence families per frame:
          </p>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>
              <strong className="text-sky-100">Codec lossless allowlist (A).</strong>{" "}
              Only codec identifiers proven lossless (
              <code className="text-sky-200">raw</code>,{" "}
              <code className="text-sky-200">lossless-h264</code>,{" "}
              <code className="text-sky-200">lossless-h265</code>,{" "}
              <code className="text-sky-200">lossless-vp9</code>,{" "}
              <code className="text-sky-200">png-sequence</code>) are
              accepted. Any lossy codec — including plain{" "}
              <code className="text-sky-200">h264</code> — is hard-rejected at
              the gate. A sha256 over the raw decoded bytes is only meaningful
              when the codec is provably lossless.
            </li>
            <li>
              <strong className="text-sky-100">Temporal pHash chain (C).</strong>{" "}
              Hamming distance between consecutive frame perceptual hashes:
              0–25 bits = natural motion (VERIFIED); 26–45 = possible scene
              cut (CAVEATED, flagged for review); &gt;45 = anomalous splice or
              substitution (hard REJECTED). No pixel data is transmitted for
              this check — only the 64-bit hash.
            </li>
            <li>
              <strong className="text-sky-100">GOP Merkle root (B).</strong>{" "}
              Group-of-pictures Merkle root and frame count committed per GOP.
              The edge validates presence and geometry; the core re-hashes on
              the full GOP buffer.
            </li>
            <li>
              <strong className="text-sky-100">Frame sequence integrity (D).</strong>{" "}
              <code className="text-sky-200">frame_index</code> is compared
              against the expected sequence. A gap of ≥ 1 hard-rejects (dropped
              frames); a negative gap hard-rejects (loop or replay of a prior
              frame).
            </li>
            <li>
              <strong className="text-sky-100">
                CRTA temporal frame chain — Invention #01 (application in preparation) (E).
              </strong>{" "}
              Each frame tag binds{" "}
              <code className="text-sky-200">
                stream_id · frame_index · pts_us · sha256 · phash · prev_frame_tag
              </code>{" "}
              under HMAC-SHA256. The chain is iterative: any edit to any prior
              frame invalidates every tag that follows it — without moving a
              single byte of video data. A splice, reorder, or frame
              substitution is caught at the decode boundary. This is the same
              CRTA keyed-authentication principle applied to the video time axis.
            </li>
          </ol>
          {/* ── Linac / Optical Lab use case ────────────────────────── */}
          <p>
            <strong className="text-sky-100">
              Application: radiographic linear accelerator (linac) optical
              laboratory — HD camera frame integrity.
            </strong>{" "}
            High-energy linac systems used in industrial nondestructive
            examination (NDE) — inspection of nuclear reactor pressure vessels,
            aerospace castings, pipeline sections, and cargo screening — capture
            lossless HD video from a flat-panel detector or scintillator camera.{" "}
            <strong className="text-sky-100">
              Every pixel matters: a single lossy re-encode can erase or mask a
              defect
            </strong>{" "}
            that a regulatory-compliant NDE report must surface. VeriGate's
            five-family chain-of-custody is the integrity layer for this
            capture path:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sky-100/80">
            <li>
              <strong className="text-sky-100">Family A (codec allowlist)</strong>{" "}
              — hard-rejects any lossy codec at the frame-grabber boundary.
              Only <code className="text-sky-200">raw</code>,{" "}
              <code className="text-sky-200">lossless-h264</code>,{" "}
              <code className="text-sky-200">lossless-h265</code>,{" "}
              or <code className="text-sky-200">png-sequence</code> are accepted
              for a radiographic capture session.
            </li>
            <li>
              <strong className="text-sky-100">Family C (temporal pHash chain)</strong>{" "}
              — consecutive-frame Hamming gate catches any substituted or
              spliced frame before it reaches the NDE workstation.
            </li>
            <li>
              <strong className="text-sky-100">Family B (GOP Merkle root)</strong>{" "}
              — proves no scan frames were dropped from the group-of-pictures
              buffer between capture and archive.
            </li>
            <li>
              <strong className="text-sky-100">Family D (frame sequence gap)</strong>{" "}
              — any gap ≥ 1 in the frame index hard-rejects; a re-played prior
              frame is equally caught. The scan session is gap-free or it does
              not pass.
            </li>
            <li>
              <strong className="text-sky-100">Family E (CRTA iterative chain)</strong>{" "}
              — each frame tag binds stream ID, frame index, timestamp, sha256,
              pHash, and the previous tag under HMAC-SHA256. A splice or
              reorder at any point in the capture session invalidates every
              downstream tag — detected at the decode boundary, not at audit
              time.
            </li>
          </ul>
          <p className="text-sky-100/70 text-sm border-l-2 border-sky-500/40 pl-4 mt-2">
            <strong className="text-sky-100">Compaction note.</strong> The
            lossless radiographic frames themselves are{" "}
            <em>not</em> compacted — bit-exact is non-negotiable for NDE
            defect analysis. AtomBeam compaction applies to the{" "}
            <em>positioning and control telemetry</em> streams: linac gantry
            geometry, flat-panel acquisition parameters, kV/mA control data,
            and inspection-procedure metadata. These structured streams achieve
            5–7× reduction; the image pipeline is untouched. Patents #01
            (CRTA) and #02 (VeriGate edge attestation) cover the frame-integrity
            layer.
          </p>

          <div className="grid gap-2 pt-2">
            <Provision tone="built">
              <strong>
                No pixel or frame bytes required at the edge
              </strong>{" "}
              for the Hamming gate or the CRTA chain — only a 64-bit pHash,
              a 256-bit sha256, and a 256-bit HMAC tag per frame. Bandwidth
              overhead is minimal on constrained RTOS links.
            </Provision>
            <Provision tone="built">
              <strong>Hard/soft verdict structure applies identically</strong>{" "}
              to media and telemetry: lossy codec, sequence gap, Hamming &gt;
              SCENE_MAX, and CRTA mismatch are all hard (reject); Hamming in
              the motion–scene range is soft (caveat). The VTS score (§7)
              accounts for all five evidence families.
            </Provision>
            <Provision tone="proposed">
              <strong>On-device attestation</strong> — stamping the frame tag{" "}
              <em>inside</em> the RTOS capture pipeline (before the link) is
              the production architecture. The demo today uses synthetic frames
              and a co-located key. Real per-device key provisioning and
              encoder-side integration are <strong>future work</strong>.
            </Provision>
            <Provision tone="synthetic">
              All media shown in this document is{" "}
              <strong>synthetic</strong>. Codec enforcement is spec-level;
              pHash thresholds are calibrated on surrogate data; frame tags
              use a co-located demo key. This validates the gate logic —
              not NeurPac, any RTOS, or any fielded deployment.
            </Provision>
          </div>
        </Article>

        {/* ── §5 Codeword Round-Trip Attestation — built ──────────── */}
        <Article
          n="5"
          kicker="Keyed authentication"
          title="Codeword Round-Trip Attestation (CRTA)"
          accent="border-sky-500/60"
          seal={<Seal tone="built">Built</Seal>}
          bodyClass="text-sky-100/90"
        >
          <p>
            <strong className="text-sky-100">The gap it closes.</strong> The
            other six checks verify the <em>decoded payload</em> — codebook
            id/version, schema, value range, decode-size drift, cross-field
            consistency, and an optional self-checksum. None of them can prove
            that the <strong className="text-sky-100">codeword</strong> the
            decoder consumed is bit-identical to the one the{" "}
            <strong className="text-sky-100">encoder</strong> sent. A drifted or
            swapped codebook can decode into a valid-looking payload that passes
            every other check — silently.
          </p>
          <p>
            <strong className="text-sky-100">What is built.</strong> The encoder
            stamps each codeword block with a{" "}
            <strong className="text-sky-100">keyed HMAC-SHA256 tag</strong> over
            the codebook id, version, codeword bits, and sequence number. At the
            decode window, the gate recomputes that tag from what the decoder
            actually consumed. If encoder-tag and decoder-tag don&apos;t match,
            the payload is{" "}
            <strong className="text-sky-100">
              rejected at the decode boundary
            </strong>{" "}
            as check seven:{" "}
            <code className="text-sky-100">codeword.roundtrip</code>. The core
            re-derives this check independently through a dedicated{" "}
            <code className="text-sky-100">codeword-auditor</code> agent.
            Because the tag is <em>keyed</em>, an attacker without the shared
            key can&apos;t forge a match. This is{" "}
            <strong className="text-sky-100">true authentication</strong> of the
            codeword–codebook binding.
          </p>
          <p>
            <strong className="text-sky-100">What is in the onboarding package.</strong>{" "}
            The production key-provisioning pattern is already documented:{" "}
            <code className="text-sky-100 text-[11px]">CRTA_KEY_ID</code> (a
            shared key identifier, e.g.{" "}
            <code className="text-sky-100 text-[11px]">prod-link16-2026</code>)
            and{" "}
            <code className="text-sky-100 text-[11px]">CRTA_KEY</code> (64-hex
            HMAC-SHA256 key, provisioned out of band, never committed to source)
            are specified in{" "}
            <Link
              href="/verigate-integration"
              className="underline underline-offset-2 hover:text-sky-50 transition-colors"
            >
              VG-INTEG-001 — Integration Testbed §4 (Docker Deployment)
            </Link>
            . The 6-scenario smoke suite in VG-INTEG-001 maps each scenario to
            AICPA SOC II Trust Service Criteria (CC6, CC7, PI1 series) — the
            keyed path is the core of the SOC II audit evidence package for
            law-firm deployments.
          </p>
          <p>
            <strong className="text-sky-100">Remaining future work.</strong> The
            demo today runs on{" "}
            <strong className="text-sky-100">synthetic</strong> codeword bits
            with a{" "}
            <strong className="text-sky-100">co-located demo key</strong>.
            Encoder-side integration — stamping CRTA tags inside the real
            AtomBeam NeurPac SDK before the link (pending SDK handoff) — is the
            remaining step. Key provisioning itself is documented and
            production-ready today.
          </p>
        </Article>

        {/* ── §6 Measurement testbed ──────────────────────────────── */}
        <Article
          n="6"
          kicker="Evidence of method"
          title="Python measurement testbed — defensible compaction evidence"
          accent="border-emerald-500/60"
          seal={<Seal tone="built">Built</Seal>}
          bodyClass="text-emerald-100/90"
        >
          <p>
            <strong className="text-emerald-50">Why Python.</strong> Trust comes
            from <em>reproducible, auditable measurement</em> — not assertions.
            One command runs the full pipeline:{" "}
            <code className="text-emerald-100">
              corpus → encode/decode → timing/size/hash → entropy → drift →
              adversarial → report
            </code>
            . Every figure can be regenerated from the raw inputs.
          </p>
          <p>
            <strong className="text-emerald-50">What it produces.</strong> Each
            run outputs three artifacts: a{" "}
            <strong className="text-emerald-50">measurement report PDF</strong>,
            a{" "}
            <strong className="text-emerald-50">
              CMMC 2.0 / NIST SP 800-171 evidence-mapping PDF
            </strong>
            , and a{" "}
            <strong className="text-emerald-50">hash-chained, tamper-evident</strong>{" "}
            JSONL audit log that re-verifies its own chain. Checks include
            bit-perfect SHA-256 round-trips, tail-percentile timing against
            a fast-path budget, entropy-relative compaction efficiency,
            distribution{" "}
            <strong className="text-emerald-50">drift detection</strong>{" "}
            (Jensen-Shannon / KS / Wasserstein), and{" "}
            <strong className="text-emerald-50">adversarial controls</strong>{" "}
            (random and pre-compressed inputs are correctly flagged as
            incompressible).
          </p>
          <p>
            <strong className="text-emerald-50">Honest scope.</strong> The
            testbed runs on{" "}
            <strong className="text-emerald-50">synthetic</strong> telemetry
            through a{" "}
            <strong className="text-emerald-50">surrogate codec</strong> — a
            trained zstd dictionary standing in for the real learned codebook.
            It makes{" "}
            <strong className="text-emerald-50">no NeurPac performance
            claims</strong>. Swapping in the AtomBeam SDK leaves every
            downstream stage — metrics, drift, adversarial, report, CMMC
            mapping — unchanged.
          </p>
          <div className="pt-1">
            <p className="mb-2">
              The CMMC 2.0 / NIST 800-171 mapping below is exercised live in the{" "}
              <Link
                href="/cmmc"
                className="text-emerald-100 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-50"
                data-testid="link-readiness-map"
              >
                control-family readiness map
              </Link>{" "}
              — a self-assessment of the codebase, not a certification.
            </p>
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-200/80 mb-2">
              Schedule A — mock-run artifacts (synthetic · surrogate codec)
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
                  <span className="font-mono text-[10px] text-emerald-300">
                    {a.kind}
                  </span>
                  {a.label}
                </a>
              ))}
            </div>
          </div>
        </Article>

        {/* ── §7 Trust score method (VTS) ─────────────────────────── */}
        <Article
          n="7"
          kicker="Method — how the confidence score is computed"
          title="VeriGate Trust Score (VTS) — how the confidence number is computed"
          accent="border-violet-500/60"
          seal={<Seal tone="built">Built</Seal>}
          bodyClass="text-violet-100/90"
        >
          <p>
            <strong className="text-violet-50">Per-check margins.</strong> Each
            check gives more than a pass/fail. It also emits a{" "}
            <em>margin</em>{" "}
            <code className="text-violet-100">mᵢ ∈ [0,1]</code> — how
            comfortably the payload cleared the check. For numeric range checks,
            it is the distance inside the allowed range. For decode-size drift,
            it is the distance from the center of the drift window (1 = exact
            center, 0 = at the edge). Structural checks (codebook, schema,
            checksum, cross-field consistency) are binary and carry no margin.
          </p>
          <p>
            <strong className="text-violet-50">Margin → reliability.</strong>{" "}
            Each margin maps to a reliability score{" "}
            <code className="text-violet-100">rᵢ ∈ [ε_hard, 1]</code>. A
            passing check with margin gives{" "}
            <code className="text-violet-100">ρ_floor + (1−ρ_floor)·mᵢ</code>.
            A passing structural check gives{" "}
            <code className="text-violet-100">1</code>. A failed check gives a
            fixed floor — lower for hard failures{" "}
            (<code className="text-violet-100">ε_hard ≪ ε_soft</code>).
          </p>
          <p>
            <strong className="text-violet-50">Final score.</strong> The
            reliabilities are combined as a weighted geometric mean in the log
            domain:
          </p>
          <div className="my-1 border border-violet-500/30 bg-background/40 px-3 py-2 text-center font-mono text-violet-100">
            T = exp( Σ wᵢ·ln rᵢ / Σ wᵢ ) ∈ [ε_hard, 1] &nbsp;·&nbsp; confidence =
            round(100·T)
          </div>
          <p>
            <strong className="text-violet-50">Proven properties.</strong> These
            are not asserted — they are{" "}
            <strong className="text-violet-50">proven</strong>:
          </p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              <strong className="text-violet-50">Bounded.</strong> T always
              falls in{" "}
              <code className="text-violet-100">[ε_hard, 1]</code>, so
              confidence is always in [0,100].
            </li>
            <li>
              <strong className="text-violet-50">Monotone.</strong> Improving
              any single check margin never lowers the overall score.
            </li>
            <li>
              <strong className="text-violet-50">
                Severity gating by design.
              </strong>{" "}
              One hard failure caps{" "}
              <code className="text-violet-100">T ≤ ε_hard^(wᵢ/Σw)</code>.
              This comes from the math — it is not an after-the-fact clamp.
            </li>
          </ol>
          <p>
            <strong className="text-violet-50">Honest scope.</strong> The
            combiner itself is classical — the weighted noisy-AND / log-evidence
            family. VeriGate does not claim to have invented it. What is
            bespoke is the <em>per-check margin definitions</em>. Those margins
            are{" "}
            <strong className="text-violet-50">
              heuristics calibrated on synthetic data
            </strong>
            , not validated on real deployments. Weights and floors are tunable
            policy and{" "}
            <strong className="text-violet-50">may need revision</strong> when
            real operational data is available.
          </p>
        </Article>

        {/* ── §8 Live demonstration ───────────────────────────────── */}
        <Article
          n="8"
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

          {/* ISR Image Verification — C → A → B */}
          <div className="mt-4 pt-4 border-t border-border/50">
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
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

          {/* Lossless Video Chain-of-Custody — A · C · B · D · E */}
          <div className="mt-4 pt-4 border-t border-border/50">
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-1">
              Lossless video chain-of-custody — codec (A) · pHash temporal
              chain (C) · GOP Merkle (B) · sequence (D) · CRTA frame chain (E)
            </div>
            <div className="mb-3 space-y-1">
              <p className="text-[10px] font-mono uppercase tracking-[0.15em] text-muted-foreground">
                VeriGate-applicable inventions — all applications in preparation
              </p>
              <ul className="text-xs text-muted-foreground space-y-0.5">
                <li><span className="text-foreground/60">#01</span> — CRTA: Codeword Round-Trip Attestation + iterative frame chain binding</li>
                <li><span className="text-foreground/60">#02</span> — VeriGate edge attestation + Trust Score (VTS) per-frame confidence</li>
                <li><span className="text-foreground/60">#05</span> — OPM: Outvoting-Prevention Monitor — runtime formal property assertion</li>
                <li><span className="text-foreground/60">#06</span> — Adversarial-Verifier Duality + VTS sensitivity analysis</li>
                <li><span className="text-foreground/60">#28</span> — Attestation Composition Algebra ("Trust Monoid") — no-laundering severity floor · ⊕ associative-commutative composition over content-addressed receipts</li>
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
                    <Metric
                      label="Edge latency"
                      value={`${r.latencyMicros} µs`}
                    />
                    <Metric
                      label="Digest"
                      value={row.digestValid ? "intact" : "TAMPERED"}
                    />
                    <Metric label="Checks" value={`${r.checksRun.length}`} />
                  </div>

                  <TierBar timing={row.timing} checks={r.checksRun} />

                  {failed.length > 0 && (
                    <ul className="my-3 space-y-1 text-xs">
                      {failed.map((c) => (
                        <li key={c.checkId} className="text-muted-foreground">
                          <span className="font-mono text-[10px] text-muted-foreground/70 mr-1">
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

                  {r.checksRun.some((c) =>
                    c.checkId.startsWith("image_anchor"),
                  ) && (
                    <ImageAnchorPanel
                      payload={row.payload}
                      checks={r.checksRun}
                    />
                  )}

                  {r.checksRun.some((c) =>
                    c.checkId.startsWith("video_anchor"),
                  ) && (
                    <VideoFramePanel
                      payload={row.payload}
                      checks={r.checksRun}
                    />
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
        </Article>

        {/* ── §9 Live Pipeline — full CRTA stream in action ────────── */}
        <motion.section
          className="mt-8 pt-6 border-t border-border"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="flex items-baseline gap-3 mb-4">
            <span className="font-mono text-sm font-bold text-primary shrink-0 tabular-nums">
              §9
            </span>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  Exhibit — continuous CRTA stream
                </span>
                <span className="inline-flex shrink-0 items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest bg-emerald-500/80 text-background">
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
              The demo above (§8) runs individual scenarios on demand. Below is
              the <strong>continuous pipeline</strong> — a simulated VxWorks
              RTOS telemetry stream with CRTA chain binding. Clean, drifted,
              injected, forged, and replay attacks fire automatically. Watch the
              chain hash advance, the verdict badges flip, and the uplink counter
              add receipts to the core ledger in real time.
            </p>
            <p>
              <strong>Nothing here is pre-recorded.</strong> Every frame is
              built, stamped, and verified by the same{" "}
              <code>verifyPayload()</code> call used in §8. The pipeline just
              runs it continuously with scheduled attack injection.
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
                <span className="text-[10px] font-mono uppercase tracking-widest text-primary">
                  Live · CRTA pipeline
                </span>
              </div>
              <Link
                href="/pipeline"
                className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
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

        {/* ── Attestation & revision block ────────────────────────── */}
        <motion.section
          className="mt-10 border-2 border-border bg-card px-5 md:px-8 py-6"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-primary mb-3">
            Attestation &amp; revision
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground max-w-3xl">
            This specification reflects the <strong>current state</strong> of
            VeriGate — a working prototype proposed as a verification gate
            solution. Its methods are{" "}
            <strong>deterministic and reproducible</strong>. Its core algorithmic
            properties — bounded, monotone, and severity-gated — are{" "}
            <strong>proven</strong>. All quantitative figures come from{" "}
            <strong>synthetic telemetry through a surrogate codec</strong> and
            are <strong>illustrative of the measurement harness, not of
            NeurPac or any fielded system</strong>. Heuristics, weights, and
            floors are tunable policy and{" "}
            <strong>may need updates</strong> as real operational data arrives.
            Nothing here is a flight-critical, safety-certified, or
            certification-ready claim without separate written validation per
            deployment.
          </p>
          <div className="mt-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-t border-border pt-4">
            <div>
              <div className="font-serif text-lg text-foreground">
                Guardian Posse, LLC
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                Verified AI Systems · Guardian Posse™ × Energration × AtomBeam
              </div>
            </div>
            <div className="text-right text-xs font-mono uppercase tracking-widest text-muted-foreground">
              VG-SPEC-001 · rev. C · {issued}
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
}

type SealTone =
  | "built"
  | "measured"
  | "proposed"
  | "synthetic"
  | "disclosure"
  | "posture";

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
      className={`inline-flex shrink-0 items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}
    >
      {children}
    </span>
  );
}

function Provision({
  tone,
  children,
}: {
  tone: SealTone;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 text-muted-foreground">
      <span
        className={`mt-0.5 inline-flex shrink-0 items-center px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}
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
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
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
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="font-mono font-medium">{value}</div>
    </div>
  );
}

function TierBar({
  timing,
  checks,
}: {
  timing: EdgeTiming;
  checks: CheckResult[];
}) {
  const t0 = checks.filter((c) => tierOf(c.checkId) === 0).length;
  const t1 = checks.filter((c) => tierOf(c.checkId) === 1).length;
  return (
    <div className="border border-border/60 bg-background/40 px-3 py-2 text-[11px] font-mono flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="uppercase tracking-widest text-muted-foreground">
        Fast path
      </span>
      <span>
        <span className="text-muted-foreground">T0 admission</span> {t0}
      </span>
      <span>
        <span className="text-muted-foreground">T1 semantic</span> {t1}
      </span>
      <span>
        <span className="text-muted-foreground">latency</span>{" "}
        {timing.totalMicros} / {timing.budgetMicros} µs
      </span>
      <span
        className={timing.withinBudget ? "text-primary" : "text-red-400"}
        data-testid="badge-budget"
      >
        {timing.withinBudget ? "within budget" : "over budget"}
      </span>
    </div>
  );
}

function DeepPanel({
  deep,
}: {
  deep: DeepCheckResult | { error: string };
}) {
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
            <span
              className={`font-mono ${a.passed ? "text-primary" : "text-red-400"}`}
            >
              {a.passed ? "✓" : "✗"} {a.agentId}
            </span>{" "}
            <span className="text-muted-foreground">({a.confidence}) </span>
            <span>{a.rationale}</span>
          </div>
        ))}
      </div>
      {deep.notes && (
        <p className="mt-3 text-[11px] italic text-muted-foreground">
          {deep.notes}
        </p>
      )}
    </div>
  );
}
