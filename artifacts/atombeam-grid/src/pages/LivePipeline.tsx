/**
 * Guardian Posse™ VeriGate — CRTA Live Pipeline Demo
 *
 * Purpose: ARTOS / VxWorks embedded telemetry verification.
 * Simulates an AtomBeam NeurPac decoder running on a VxWorks RTOS node,
 * stamping each frame with a CRTA chain tag, and verifying it through
 * the Guardian Posse VeriGate edge gate in real time.
 *
 * Patent applications in preparation:
 *   #01 CRTA — Codeword Round-Trip Attestation + Chain Binding
 *   #02 VeriGate edge attestation + Trust Score system
 *   #05 OPM — Runtime formal property assertion
 *   #06 Adversarial-Verifier Duality + Sensitivity Analysis
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import {
  verifyPayload,
  DEMO_CODEWORD_KEY,
  DEMO_CODEWORD_KEY_ID,
} from "@workspace/verigate-edge";
import {
  codewordTag,
  sha256hex,
  canonicalize,
  verifyReceiptDigest,
  type AttestationReceipt,
  type CheckSensitivity,
  type Verdict,
  type PayloadEnvelope,
} from "@workspace/verigate-contract";
import { relayReceipt as relayToLedger, type RelayOutcome } from "@/lib/relay";

// A wrong HMAC key for CRTA-forge simulation — same length, different bits.
const WRONG_KEY = "aabb" + DEMO_CODEWORD_KEY.slice(4);

// ── Attack modes ────────────────────────────────────────────────────────────

type AttackMode =
  | "clean"
  | "drift"
  | "inject"
  | "crta_forge"
  | "chain_break";

const ATTACK_CFG: Record<
  AttackMode,
  { label: string; blurb: string; color: string; badge: string }
> = {
  clean: {
    label: "Clean stream",
    blurb:
      "Normal VxWorks telemetry — all 7 checks pass, CRTA chain verified.",
    color: "text-primary",
    badge: "bg-primary/10 text-primary border-primary/20",
  },
  drift: {
    label: "Codebook drift",
    blurb:
      "VxWorks firmware updated with a new codebook; version mismatch detected by the codebook check (soft). CRTA still verifies the tag — the mismatch is version, not key.",
    color: "text-amber-400",
    badge: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  },
  inject: {
    label: "Field injection",
    blurb:
      "Adversary injects lat=412.7°— impossible GPS coordinate. Range check triggers a hard rejection. The checksum is internally consistent so only the range gate catches it.",
    color: "text-red-400",
    badge: "bg-red-500/10 text-red-300 border-red-500/20",
  },
  crta_forge: {
    label: "CRTA forge attempt",
    blurb:
      "Adversary without the shared HMAC key tries to stamp a valid CRTA tag. The tag recomputation at the decoder boundary fails — caught ONLY by the CRTA check. Patent #01.",
    color: "text-red-400",
    badge: "bg-red-500/10 text-red-300 border-red-500/20",
  },
  chain_break: {
    label: "Replay attack",
    blurb:
      "Adversary replays an old frame mid-stream. The tag was computed with a different chain state (wrong prevTag) — the CRTA chain check detects the broken link. Patent #01 Chain Binding.",
    color: "text-red-400",
    badge: "bg-red-500/10 text-red-300 border-red-500/20",
  },
};

// ── Frame model ──────────────────────────────────────────────────────────────

interface PipelineFrame {
  seq: number;
  timestamp: string;
  verdict: Verdict;
  confidence: number;
  checksPassed: number;
  checksTotal: number;
  receipt: AttestationReceipt;
  mode: AttackMode;
  chainTag: string;
  prevTag: string | undefined;
  latencyMs: number;
  digestValid: boolean;
  codewordPassed: boolean;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const VERDICT_DOT: Record<Verdict, string> = {
  verified: "bg-primary animate-none",
  caveated: "bg-amber-400",
  rejected: "bg-red-400",
};
const VERDICT_PILL: Record<Verdict, string> = {
  verified: "border-primary/30 bg-primary/10 text-primary",
  caveated: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  rejected: "border-red-500/30 bg-red-500/10 text-red-300",
};

function fmtTag(tag: string): string {
  return tag.slice(0, 8) + "…";
}
function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// ── Main component ────────────────────────────────────────────────────────────

export default function LivePipeline() {
  const [running, setRunning] = useState(false);
  const [frames, setFrames] = useState<PipelineFrame[]>([]);
  const [attackMode, setAttackMode] = useState<AttackMode>("clean");
  const [chainEnabled, setChainEnabled] = useState(true);
  const [speedHz, setSpeedHz] = useState<number>(1);
  const [relayStat, setRelayStat] = useState<{
    ok: number;
    failed: number;
    last?: RelayOutcome;
  }>({ ok: 0, failed: 0 });
  const recordRelay = useCallback((o: RelayOutcome) => {
    setRelayStat((s) => ({
      ok: s.ok + (o.ok ? 1 : 0),
      failed: s.failed + (o.ok ? 0 : 1),
      last: o,
    }));
  }, []);

  // Refs so the interval closure always reads the latest value without re-creating
  const lastTagRef = useRef<string | undefined>(undefined);
  const seqRef = useRef(0);
  const modeRef = useRef<AttackMode>("clean");
  const chainRef = useRef(true);

  useEffect(() => {
    modeRef.current = attackMode;
  }, [attackMode]);
  useEffect(() => {
    chainRef.current = chainEnabled;
  }, [chainEnabled]);

  // ── Frame generator ────────────────────────────────────────────────────────
  const generateAndVerify = useCallback((): PipelineFrame => {
    const seq = seqRef.current++;
    const lastTag = lastTagRef.current;
    const mode = modeRef.current;
    const useChain = chainRef.current;

    // Sinusoidal flight path — looks like a real orbit
    const t = seq;
    const rawData: Record<string, unknown> = {
      trackId: `ARTOS-VXW-${String(seq).padStart(4, "0")}`,
      lat: 36.174 + Math.sin(t * 0.08) * 0.07,
      lon: -115.136 + Math.cos(t * 0.06) * 0.05,
      altM: 9144 + Math.round(Math.sin(t * 0.04) * 250),
      headingDeg: Math.round((t * 9) % 360),
      speedMps: Math.round(235 + Math.sin(t * 0.12) * 12),
    };

    // Attack mutations
    if (mode === "inject") rawData.lat = 412.7; // impossible GPS

    const codebookId = "nrp-link16";
    const codebookVersion = mode === "drift" ? "9.9.9" : "1.1.0";

    // Checksum over (possibly mutated) data — internally consistent
    const { checksum: _drop, ...cleanRaw } = rawData;
    const withChecksum = {
      ...cleanRaw,
      checksum: sha256hex(canonicalize(cleanRaw)),
    };

    // Synthetic codeword bits — hash-derived stand-in for real NeurPac bits
    const bits = sha256hex(canonicalize(withChecksum)).slice(0, 40);

    // CRTA chain logic
    let computedPrevTag: string | undefined;
    let attestedPrevTag: string | undefined;

    if (useChain && lastTag) {
      attestedPrevTag = lastTag;
      if (mode === "chain_break") {
        // Replay attack: compute tag with wrong prevTag (adversary can't forge HMAC)
        // but state the correct prevTag so the frame appears legitimate.
        // Verifier recomputes with the stated prevTag — mismatch detected.
        computedPrevTag = "dead" + lastTag.slice(4);
      } else {
        computedPrevTag = lastTag;
      }
    }

    const keyHex =
      mode === "crta_forge" ? WRONG_KEY : DEMO_CODEWORD_KEY;

    const tag = codewordTag(keyHex, {
      codebookId,
      codebookVersion,
      bits,
      sequence: seq,
      prevTag: computedPrevTag,
    });

    const payload: PayloadEnvelope = {
      payloadId: `artos-${Date.now().toString(36)}-${seq}`,
      codebook: {
        id: codebookId,
        version: codebookVersion,
        sourceNode: "vxw-alpha",
      },
      schemaId: "link16.track",
      decodedAt: new Date().toISOString(),
      data: withChecksum,
      decodedBytes: 96,
      codeword: {
        keyId: DEMO_CODEWORD_KEY_ID,
        bits,
        sequence: seq,
        tag,
        prevTag: attestedPrevTag,
      },
    };

    const { receipt, timing } = verifyPayload(payload);

    // Advance chain — always with the actual tag emitted this frame
    lastTagRef.current = tag;

    const codewordCheck = receipt.checksRun.find(
      (c) =>
        c.checkId === "codeword.chain" ||
        c.checkId === "codeword.roundtrip",
    );

    // Relay receipt — bounded timeout + retry/backoff (lib/relay), never blocks
    // the pipeline; the outcome feeds a small ledger-relay status indicator.
    relayToLedger(receipt).then(recordRelay);

    return {
      seq,
      timestamp: new Date().toISOString(),
      verdict: receipt.verdict,
      confidence: receipt.confidence,
      checksPassed: receipt.checksRun.filter((c) => c.passed).length,
      checksTotal: receipt.checksRun.length,
      receipt,
      mode,
      chainTag: tag,
      prevTag: attestedPrevTag,
      latencyMs: Math.round(timing.totalMicros / 10) / 100,
      digestValid: verifyReceiptDigest(receipt),
      codewordPassed: codewordCheck?.passed ?? true,
    };
  }, [recordRelay]);

  // ── Interval runner ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!running) return;
    const ms = Math.round(1000 / speedHz);
    const id = window.setInterval(() => {
      const frame = generateAndVerify();
      setFrames((prev) => [frame, ...prev].slice(0, 60));
    }, ms);
    return () => window.clearInterval(id);
  }, [running, speedHz, generateAndVerify]);

  // ── Derived stats ──────────────────────────────────────────────────────────
  const totalFrames = frames.length;
  const verified = frames.filter((f) => f.verdict === "verified").length;
  const rejected = frames.filter((f) => f.verdict === "rejected").length;
  const chainDepth = frames.filter((f) => f.prevTag !== undefined).length;

  // Last non-verified frame for sensitivity panel
  const lastFailed = frames.find(
    (f) => f.verdict !== "verified",
  );
  const topSensitivity: CheckSensitivity[] =
    lastFailed?.receipt.checkSensitivity?.slice(0, 4) ?? [];

  function handleReset() {
    setFrames([]);
    seqRef.current = 0;
    lastTagRef.current = undefined;
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-[100dvh] bg-background text-foreground font-mono">

      {/* ── Header ── */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/verigate"
              className="text-xs text-muted-foreground hover:text-foreground transition-colors uppercase tracking-widest flex-shrink-0"
            >
              ← VeriGate
            </Link>
            <span className="text-border">|</span>
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`flex-shrink-0 w-2 h-2 rounded-full ${
                  running
                    ? "bg-primary animate-pulse"
                    : "bg-muted-foreground"
                }`}
              />
              <span className="text-xs font-bold uppercase tracking-widest text-foreground truncate">
                Guardian Posse™ VeriGate
              </span>
              <span className="hidden sm:block text-xs text-muted-foreground uppercase tracking-widest">
                — CRTA Live Pipeline
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <span className="hidden md:block text-[10px] text-muted-foreground uppercase tracking-widest">
              AtomBeam × Energration · VxWorks RTOS
            </span>
            <div className="text-[9px] uppercase tracking-widest text-muted-foreground border border-border rounded px-2 py-1">
              Patent Appl. Filed
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 md:px-8 py-6 max-w-7xl space-y-5">

        {/* ── Pipeline architecture diagram ── */}
        <div className="border border-border rounded-lg p-5">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-4">
            Live data pipeline · ARTOS / VxWorks embedded telemetry verification
          </div>
          <div className="flex flex-wrap items-center gap-0">
            <NodeBox
              label="Source"
              title="VxWorks RTOS"
              sub="NeurPac decoder · AtomBeam codec"
              highlight={false}
            />
            <Arrow label="CRTA stamp" sub={chainEnabled ? "HMAC chain ↗" : "HMAC only"} highlight />
            <NodeBox
              label="VeriGate Edge Gate"
              title="7-check · deterministic"
              sub="≤1 ms · OPM formal assertion"
              highlight
            />
            <Arrow label="receipt" sub="SHA-256 attested" highlight={false} />
            <NodeBox
              label="Guardian Posse"
              title="GP Evidence Ledger"
              sub="relay · persistence"
              highlight={false}
            />
            <div className="flex-1" />
            {/* Live counters */}
            <div className="grid grid-cols-4 gap-x-6 gap-y-1 ml-4 flex-shrink-0">
              <Stat value={totalFrames} label="frames" />
              <Stat value={verified} label="verified" color="text-primary" />
              <Stat value={rejected} label="rejected" color="text-red-400" />
              <Stat value={chainDepth} label="chain depth" color="text-primary" />
            </div>
          </div>
          {(relayStat.ok > 0 || relayStat.failed > 0) && (
            <div
              className="mt-3 pt-3 border-t border-border text-[10px] uppercase tracking-widest text-muted-foreground"
              data-testid="text-relay-status"
            >
              ledger relay —{" "}
              <span className="text-primary">{relayStat.ok} ok</span>
              {relayStat.failed > 0 && (
                <span className="text-red-400">, {relayStat.failed} failed</span>
              )}
              {relayStat.last && !relayStat.last.ok && relayStat.last.error && (
                <>
                  {" "}· last: {relayStat.last.error} (×{relayStat.last.attempts})
                </>
              )}{" "}
              · best-effort, never blocks the pipeline
            </div>
          )}
        </div>

        {/* ── Controls ── */}
        <div className="border border-border rounded-lg p-4 flex flex-wrap items-center gap-3">
          {/* Start / Stop */}
          <button
            onClick={() => setRunning((r) => !r)}
            className={`px-4 py-2 rounded text-xs font-bold uppercase tracking-widest border transition-all flex items-center gap-2 ${
              running
                ? "bg-red-500/15 text-red-300 border-red-500/30 hover:bg-red-500/25"
                : "bg-primary/15 text-primary border-primary/30 hover:bg-primary/25"
            }`}
          >
            {running ? "⏸ Pause" : "▶ Start"}
          </button>

          <div className="flex items-center gap-2">
            <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Mode
            </label>
            <select
              value={attackMode}
              onChange={(e) => setAttackMode(e.target.value as AttackMode)}
              className="bg-background border border-border rounded px-2 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary/50"
            >
              {(Object.keys(ATTACK_CFG) as AttackMode[]).map((m) => (
                <option key={m} value={m}>
                  {ATTACK_CFG[m].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
              CRTA Chain
            </label>
            <button
              onClick={() => setChainEnabled((c) => !c)}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-widest border transition-all ${
                chainEnabled
                  ? "bg-primary/15 text-primary border-primary/30"
                  : "bg-background text-muted-foreground border-border"
              }`}
            >
              {chainEnabled ? "ON" : "OFF"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Rate
            </label>
            <select
              value={speedHz}
              onChange={(e) => setSpeedHz(Number(e.target.value))}
              className="bg-background border border-border rounded px-2 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary/50"
            >
              <option value={0.5}>0.5 Hz</option>
              <option value={1}>1 Hz</option>
              <option value={2}>2 Hz</option>
              <option value={4}>4 Hz</option>
            </select>
          </div>

          <div
            className={`flex-1 min-w-[200px] text-xs ${ATTACK_CFG[attackMode].color}`}
          >
            <span className="font-bold">{ATTACK_CFG[attackMode].label}: </span>
            {ATTACK_CFG[attackMode].blurb}
          </div>

          <button
            onClick={handleReset}
            className="text-[10px] uppercase tracking-widest text-muted-foreground border border-border rounded px-2.5 py-1 hover:text-foreground hover:border-foreground/30 transition-colors"
          >
            Reset
          </button>
        </div>

        {/* ── Main two-column ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* ── CRTA Chain column ── */}
          <div className="border border-border rounded-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-border bg-card/30 flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-foreground">
                  CRTA Chain Ledger
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">
                  tag_N = HMAC(k, &#123;id, ver, bits, seq
                  {chainEnabled ? ", prevTag_{N−1}" : ""}&#125;)
                </div>
              </div>
              <div className="text-[10px] uppercase tracking-widest text-primary border border-primary/20 rounded px-1.5 py-0.5 flex-shrink-0">
                Patent #01
              </div>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[430px] divide-y divide-border">
              {frames.length === 0 ? (
                <div className="px-4 py-10 text-center text-muted-foreground text-xs">
                  Press <span className="text-primary">▶ Start</span> to begin the pipeline
                </div>
              ) : (
                frames.slice(0, 15).map((f, i) => (
                  <div
                    key={f.seq}
                    className={`px-4 py-2.5 ${i === 0 ? "bg-primary/4" : ""}`}
                  >
                    {/* Row header */}
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`flex-shrink-0 w-1.5 h-1.5 rounded-full ${VERDICT_DOT[f.verdict]}`}
                      />
                      <span className="text-[10px] text-muted-foreground tabular-nums">
                        seq={String(f.seq).padStart(4, "0")}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {fmtTime(f.timestamp)}
                      </span>
                      <div className="flex-1" />
                      <span
                        className={`text-[10px] uppercase tracking-widest px-1.5 py-0.5 rounded border font-bold ${VERDICT_PILL[f.verdict]}`}
                      >
                        {f.verdict} {f.confidence}
                      </span>
                    </div>
                    {/* Chain tags */}
                    <div className="grid grid-cols-2 gap-x-3 text-[9px]">
                      <div>
                        <span className="text-muted-foreground/50">tag  </span>
                        <span className="text-foreground/70 font-mono">
                          {fmtTag(f.chainTag)}
                        </span>
                      </div>
                      {f.prevTag ? (
                        <div>
                          <span className="text-muted-foreground/50">prev </span>
                          <span
                            className={`font-mono ${f.codewordPassed ? "text-foreground/70" : "text-red-400"}`}
                          >
                            {fmtTag(f.prevTag)}
                          </span>
                        </div>
                      ) : (
                        <div className="text-muted-foreground/30">
                          {chainEnabled ? "genesis" : "no chain"}
                        </div>
                      )}
                    </div>
                    {/* Attack alert */}
                    {!f.codewordPassed && (
                      <div className="mt-1 text-[9px] text-red-400 uppercase tracking-widest font-bold">
                        ⚠{" "}
                        {f.mode === "chain_break"
                          ? "replay detected — chain link broken"
                          : "CRTA tag mismatch — forge attempt blocked"}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* ── Receipt Stream column ── */}
          <div className="border border-border rounded-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-border bg-card/30 flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-foreground">
                  Attestation Receipt Stream
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  SHA-256 attested · provedProperties · OPM assertions
                </div>
              </div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground border border-border rounded px-1.5 py-0.5 flex-shrink-0">
                Patent #02
              </div>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[430px] divide-y divide-border">
              {frames.length === 0 ? (
                <div className="px-4 py-10 text-center text-muted-foreground text-xs">
                  Receipts appear here as frames are verified
                </div>
              ) : (
                frames.slice(0, 18).map((f, i) => (
                  <div
                    key={f.seq}
                    className={`px-4 py-2.5 ${i === 0 ? "bg-primary/4" : ""}`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`flex-shrink-0 w-1.5 h-1.5 rounded-full ${VERDICT_DOT[f.verdict]}`}
                      />
                      <span className="text-[10px] text-muted-foreground">
                        {fmtTime(f.timestamp)}
                      </span>
                      <span
                        className={`text-[10px] uppercase tracking-widest px-1.5 py-0.5 rounded border font-bold ${VERDICT_PILL[f.verdict]}`}
                      >
                        {f.verdict}
                      </span>
                      <span className="text-xs font-bold text-foreground tabular-nums">
                        {f.confidence}
                      </span>
                      <div className="flex-1" />
                      <span className="text-[9px] text-muted-foreground tabular-nums">
                        {f.checksPassed}/{f.checksTotal} ✓
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[9px] text-muted-foreground">
                      <span
                        className={`${ATTACK_CFG[f.mode].color} font-bold`}
                      >
                        {ATTACK_CFG[f.mode].label}
                      </span>
                      <span>·</span>
                      <span>{f.latencyMs.toFixed(2)}ms</span>
                      <span>·</span>
                      <span
                        className={`${f.digestValid ? "text-primary" : "text-red-400"}`}
                      >
                        digest {f.digestValid ? "✓" : "✗"}
                      </span>
                      <span>·</span>
                      <span className="text-muted-foreground/50 truncate font-mono">
                        {f.receipt.receiptId.slice(0, 22)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ── Sensitivity / Adversarial-Verifier Duality ── */}
        <div className="border border-border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-card/30 flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-foreground">
                Adversarial-Verifier Priority Table
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">
                Isabelle/HOL{" "}
                <span className="font-mono">vts_dual_symmetry</span> ·
                highest-lift failing check = adversary's optimal target ·{" "}
                <span className="font-mono">vts_adversarial_optimal</span>
              </div>
            </div>
            <div className="text-[10px] uppercase tracking-widest text-primary border border-primary/20 rounded px-1.5 py-0.5 flex-shrink-0">
              Patent #06
            </div>
          </div>

          {topSensitivity.length === 0 ? (
            <div className="px-4 py-6 text-center text-muted-foreground text-xs">
              Priority table appears after a non-verified frame · inject an attack to populate
            </div>
          ) : (
            <div className="divide-y divide-border">
              {topSensitivity.map((s, i) => (
                <div
                  key={s.checkId}
                  className={`px-4 py-3 flex items-start gap-4 ${
                    i === 0 && !s.passed
                      ? "bg-red-500/4"
                      : ""
                  }`}
                >
                  <div className="w-5 text-center text-xs text-muted-foreground flex-shrink-0 mt-0.5">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`flex-shrink-0 w-1.5 h-1.5 rounded-full mt-0.5 ${
                          s.passed ? "bg-primary" : "bg-red-400"
                        }`}
                      />
                      <span className="text-xs font-bold text-foreground font-mono">
                        {s.checkId}
                      </span>
                      {!s.passed && i === 0 && (
                        <span className="text-[9px] text-red-400 uppercase tracking-widest border border-red-400/30 bg-red-500/5 rounded px-1 py-0.5">
                          adversarial dual
                        </span>
                      )}
                      {!s.passed && i === 0 && (
                        <span className="text-[9px] text-amber-400 uppercase tracking-widest border border-amber-400/30 bg-amber-500/5 rounded px-1 py-0.5">
                          highest repair priority
                        </span>
                      )}
                    </div>
                    <div className="text-[9px] text-muted-foreground mt-1 leading-relaxed break-words">
                      {s.detail.slice(0, 160)}
                      {s.detail.length > 160 ? "…" : ""}
                    </div>
                    <div className="text-[9px] text-muted-foreground/60 mt-0.5">
                      weight {s.weight.toFixed(1)} · share{" "}
                      {(s.weightShare * 100).toFixed(1)}% of total evidence
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 min-w-[80px]">
                    {s.sensitivityType === "counterfactual_lift" ? (
                      <>
                        <div className="text-base font-bold text-red-300 tabular-nums">
                          {s.sensitivityValue.toFixed(1)}×
                        </div>
                        <div className="text-[9px] text-muted-foreground">
                          lift factor
                        </div>
                        {s.recoveredConfidence !== undefined && (
                          <div className="text-[9px] text-primary font-bold">
                            → {s.recoveredConfidence} conf
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="text-base font-bold text-foreground tabular-nums">
                          {s.sensitivityValue.toFixed(2)}
                        </div>
                        <div className="text-[9px] text-muted-foreground">
                          ∂conf/∂margin
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Platform branding footer ── */}
        <div className="border border-border rounded-lg p-5 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
              Guardian Posse™ VeriGate
            </div>
            <p className="text-xs text-foreground leading-relaxed">
              Deterministic telemetry verification for RTOS-embedded systems.
              Every receipt is SHA-256 attested and persisted to the durable
              evidence ledger, then wired to the Guardian Posse™ relay (dormant
              until a live session is configured). Formal proofs in Isabelle/HOL
              — no sorry items in the production theorem set.
            </p>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
              AtomBeam × Energration
            </div>
            <p className="text-xs text-foreground leading-relaxed">
              NeurPac codecs run on VxWorks RTOS embedded nodes. Guardian
              Posse VeriGate verifies the codeword↔codebook binding at the
              decode boundary — an attestation layer standard telemetry
              pipelines don&rsquo;t provide. Designed for ARTOS / VxWorks
              deployment at the network perimeter.
            </p>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
              Patent Appl. Filed 2026-06-22
            </div>
            <div className="space-y-1.5">
              {[
                "#01 · CRTA — Codeword Round-Trip Attestation + Chain Binding",
                "#02 · VeriGate edge attestation + Trust Score system",
                "#05 · OPM — Runtime formal property assertion (Isabelle)",
                "#06 · Adversarial-Verifier Duality + Sensitivity Analysis",
              ].map((p) => (
                <div
                  key={p}
                  className="text-[9px] text-muted-foreground flex items-start gap-1.5"
                >
                  <span className="w-1 h-1 rounded-full bg-primary flex-shrink-0 mt-1" />
                  {p}
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────────────────────

function NodeBox({
  label,
  title,
  sub,
  highlight,
}: {
  label: string;
  title: string;
  sub: string;
  highlight: boolean;
}) {
  return (
    <div
      className={`flex-shrink-0 rounded px-3 py-2 text-center min-w-[110px] border ${
        highlight
          ? "border-primary/40 bg-primary/6"
          : "border-border bg-card/30"
      }`}
    >
      <div
        className={`text-[9px] uppercase tracking-widest mb-0.5 ${
          highlight ? "text-primary" : "text-muted-foreground"
        }`}
      >
        {label}
      </div>
      <div className="text-xs font-bold text-foreground">{title}</div>
      <div className="text-[9px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function Arrow({
  label,
  sub,
  highlight,
}: {
  label: string;
  sub: string;
  highlight: boolean;
}) {
  return (
    <div className="flex-shrink-0 flex flex-col items-center px-1.5 min-w-[70px]">
      <div
        className={`text-[9px] uppercase tracking-widest mb-0.5 ${
          highlight ? "text-primary" : "text-muted-foreground"
        }`}
      >
        {label}
      </div>
      <div
        className={`flex items-center gap-0.5 ${
          highlight ? "text-primary" : "text-muted-foreground"
        }`}
      >
        <div
          className={`h-px w-10 ${
            highlight ? "bg-primary/60" : "bg-border"
          }`}
        />
        <span className="text-[10px]">▶</span>
      </div>
      <div className="text-[9px] text-muted-foreground/60">{sub}</div>
    </div>
  );
}

function Stat({
  value,
  label,
  color,
}: {
  value: number;
  label: string;
  color?: string;
}) {
  return (
    <div className="text-center">
      <div
        className={`text-lg font-bold tabular-nums ${color ?? "text-foreground"}`}
      >
        {value}
      </div>
      <div className="text-[9px] text-muted-foreground uppercase tracking-widest">
        {label}
      </div>
    </div>
  );
}
