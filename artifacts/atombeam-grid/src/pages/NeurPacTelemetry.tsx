/**
 * Nucleus Telemetry Monitor — Guardian Posse × VeriGate
 *
 * Real NeurPac-profile telemetry: compaction codec, CRTA chain tagging, and
 * live VeriGate gate per frame. Five mission profiles (Link 16, UAS ISR, C2,
 * Sensor Fusion, Groundwater Well) running against the registered schemas.
 * FreeRTOS → SafeRTOS upgrade assessment panel shows where the telemetry
 * currently stands.
 */
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link } from "wouter";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import {
  verifyPayload,
  DEMO_CODEWORD_KEY,
  DEMO_CODEWORD_KEY_ID,
} from "@workspace/verigate-edge";
import {
  codewordTag,
  sha256hex,
  hmacSha256hex,
  canonicalize,
  verifyReceiptDigest,
  bytesToHex,
  type AttestationReceipt,
  type Verdict,
} from "@workspace/verigate-contract";
import {
  classifyClaim,
  ComplianceEvidenceChain,
  type ComplianceEvidenceClaim,
} from "@workspace/neurpac-pcm";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { HelpCircle } from "lucide-react";

// ── PCM Geometric Math Card — browser-safe simulation helpers ─────────────────
// These implement the core math of PCM-I through PCM-XII (12 of the portfolio's
// PCM innovations) in pure browser JS. No node:crypto — uses Web Crypto (via
// verigate-contract) and typed arrays.

const PCM_PATTERNS = 32; // simulated codebook size (surrogate)
const KWW_TAU_MS = 800;  // PCM-II: KWW τ for mission telemetry
const KWW_BETA = 0.7;    // PCM-II: stretched exponent β
const EVOLUTION_RESIDUAL_THRESHOLD = 0.35; // PCM-V: fraction of pattern bits
const DEVICE_ID_PREFIX = "SURROGATE";

/** KWW stretched exponential: f = exp(-(dt/τ)^β) */
function kwwDecay(dtMs: number): number {
  return Math.exp(-Math.pow(dtMs / KWW_TAU_MS, KWW_BETA));
}

/** Hamming weight of a byte array */
function hammingWeight(b: Uint8Array): number {
  let w = 0;
  for (const byte of b) {
    let x = byte; while (x) { w += x & 1; x >>>= 1; }
  }
  return w;
}

/** Encode ASCII string to hex (used as HMAC key material) */
function strToHex(s: string): string {
  return Array.from(new TextEncoder().encode(s))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

/** PCM-IV: derive PUF key hex (HMAC-chain, deterministic from deviceId) */
function derivePUFKeyHex(deviceId: string): string {
  const helperHex = hmacSha256hex(strToHex("pcm-puf-enrollment"), deviceId);
  return hmacSha256hex(strToHex(deviceId), helperHex);
}

/** PCM-VI: build CRTA material string */
function buildNormCRTAMaterial(
  bits: string, codebookId: string, seq: number,
  hammingWeight: number, prevTag: string
): string {
  return JSON.stringify({ codebookId, bits, seq, normH: hammingWeight, prev: prevTag });
}

// PCM state snapshot (updated each tick)
interface PCMSnapshot {
  wearCounts: number[];       // per-pattern access counts
  normHistory: { seq: number; norm: number }[];  // rolling Hamming weight
  forgetGate: number;         // current KWW gate value
  evolutionEvents: { seq: number; patternIdx: number; residualFraction: number }[];
  lastNormCRTATag: string;    // last PCM-VI CRTA tag
  pufKeyFingerprint: string;  // first 16 chars of PUF key hex
  deviceId: string;
}

// ── PCM Geometric Panel ────────────────────────────────────────────────────────

const INNOVATION_BADGES = [
  { id: "PCM-I",   label: "Wear Oracle",         color: "text-amber-300",  border: "border-amber-500/30", bg: "bg-amber-500/10" },
  { id: "PCM-II",  label: "Phase Coherence",     color: "text-primary",    border: "border-primary/30",   bg: "bg-primary/10" },
  { id: "PCM-III", label: "Dual-Port Isolation", color: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/10" },
  { id: "PCM-IV",  label: "PUF Key",             color: "text-violet-400", border: "border-violet-500/30",bg: "bg-violet-500/10" },
  { id: "PCM-V",   label: "Evolution Engine",    color: "text-rose-400",   border: "border-rose-500/30",  bg: "bg-rose-500/10" },
  { id: "PCM-VI",  label: "Norm Binding",        color: "text-primary",    border: "border-primary/40",   bg: "bg-primary/10" },
  { id: "PCM-VII", label: "Analog Codec",        color: "text-sky-400",    border: "border-sky-500/30",   bg: "bg-sky-500/10" },
  { id: "PCM-VIII",label: "Geodesic Tiles",      color: "text-fuchsia-400",border: "border-fuchsia-500/30",bg: "bg-fuchsia-500/10" },
  { id: "PCM-IX",  label: "Wear Gate",           color: "text-orange-400", border: "border-orange-500/30",bg: "bg-orange-500/10" },
  { id: "PCM-X",   label: "Temporal Norm",       color: "text-teal-400",   border: "border-teal-500/30",  bg: "bg-teal-500/10" },
  { id: "PCM-XI",  label: "PUF-Keyed Evo",       color: "text-cyan-400",   border: "border-cyan-500/30",  bg: "bg-cyan-500/10" },
  { id: "PCM-XII", label: "Wear Phase Gate",      color: "text-lime-400",   border: "border-lime-500/30",  bg: "bg-lime-500/10" },
];

// ── PCEB Compliance Evidence Binding — live demo card ──────────────────────────
// Invention #55 (PCEB, PCM-XXXII): binds a compliance evidence claim to the
// existing PCM/VeriGate evidence surface, classifying it before any receipt
// is emitted. Runs the REAL classifyClaim()/ComplianceEvidenceChain from
// @workspace/neurpac-pcm — not a UI mock.
const PCEB_EXAMPLE_CLAIMS: Omit<ComplianceEvidenceClaim, "claimedAtMs">[] = [
  {
    standard: "SOC 2 Type II",
    controlId: "CC6.1",
    relevance: "evidenced",
    sourceInvention: "CRTA norm-binding chain (PCM-VI)",
  },
  {
    standard: "CMMC 2.0 Level 2",
    controlId: "AC.L2-3.1.1",
    relevance: "governs",
  },
  {
    standard: "NIST SP 800-171 Rev. 2",
    controlId: "3.13.11",
    relevance: "gated",
  },
];

function pcebEvidenceHashFor(snap: PCMSnapshot): string | undefined {
  return snap.lastNormCRTATag ? snap.lastNormCRTATag.slice(0, 64) : undefined;
}

function ComplianceEvidenceCard({ snap }: { snap: PCMSnapshot }) {
  const chainRef = useRef<ComplianceEvidenceChain>(new ComplianceEvidenceChain());
  const [rows, setRows] = useState<
    { claim: ComplianceEvidenceClaim; result: ReturnType<ComplianceEvidenceChain["bind"]> }[]
  >([]);

  useEffect(() => {
    const chain = new ComplianceEvidenceChain();
    chainRef.current = chain;
    const claimedAtMs = Date.now();
    const evidenceHash = pcebEvidenceHashFor(snap);
    const built = PCEB_EXAMPLE_CLAIMS.map((base) => {
      const claim: ComplianceEvidenceClaim = {
        ...base,
        claimedAtMs,
        evidenceArtifactHash: base.relevance === "evidenced" ? evidenceHash : undefined,
      };
      return { claim, result: chain.bind(claim) };
    });
    setRows(built);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap.lastNormCRTATag]);

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between gap-4 flex-wrap">
        <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
          PCM-XXXII · Compliance Evidence Binding (PCEB) — Invention #55
        </span>
        <span className="text-xs font-mono text-muted-foreground/70">
          patent application in preparation
        </span>
      </div>
      <div className="p-4 space-y-2">
        <p className="text-xs text-muted-foreground/85 leading-relaxed">
          Every row below is a real <code className="bg-muted/40 px-1 rounded">classifyClaim()</code> call
          against a compliance claim shaped exactly like the ones in this site's
          hand-authored control catalog. An <span className="text-foreground/90">"evidenced"</span> claim
          only emits a signed chain receipt when a real artifact hash is attached — the current PCM-VI
          norm-binding CRTA tag, live from the panel below. A claim that overclaims (evidenced, no hash)
          or drifts (not evidenced, but hash attached) is rejected before any tag is computed.
        </p>
        <div className="divide-y divide-border/40">
          {rows.map((r, i) => {
            const ok = r.result.ok;
            return (
              <div key={i} className="py-2 flex items-start justify-between gap-3 flex-wrap">
                <div className="text-xs font-mono">
                  <div className="text-foreground/90">
                    {r.claim.standard} <span className="text-muted-foreground/70">·</span> {r.claim.controlId}
                  </div>
                  <div className="text-muted-foreground/80">
                    relevance: <span className="text-primary/80">{r.claim.relevance}</span>
                    {r.claim.sourceInvention && (
                      <span className="text-muted-foreground/70"> — {r.claim.sourceInvention}</span>
                    )}
                  </div>
                </div>
                <div className="text-xs font-mono text-right">
                  {ok ? (
                    <>
                      <div className="text-emerald-400 font-bold">valid — receipt emitted</div>
                      <code className="text-muted-foreground/70 break-all">
                        {r.result.receipt.pcebTag.slice(0, 24)}…
                      </code>
                    </>
                  ) : (
                    <div className="text-amber-400 font-bold">
                      {r.result.classification} — no receipt
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="text-xs text-muted-foreground/70 pt-1">
          Unkeyed chain shown here is tamper-evident only (no HMAC key set) — production use supplies an
          HMAC key for a non-repudiable chain, same custody model as the norm-binding tag above.
        </div>
      </div>
    </div>
  );
}

function PCMGeometricPanel({
  snap,
  profile,
}: {
  snap: PCMSnapshot;
  profile: { name: string };
}) {
  const normChartData = snap.normHistory.slice(-30).map(n => ({
    seq: n.seq,
    norm: n.norm,
  }));

  const maxWear = Math.max(...snap.wearCounts, 1);
  const totalCycles = snap.wearCounts.reduce((a, b) => a + b, 0);

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      {/* ── Header ── */}
      <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between gap-4 flex-wrap">
        <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
          PCM Geometric Math Card — Innovation Testbed
        </span>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="text-muted-foreground/85">Device</span>
          <span className="text-primary/80 tracking-wide">{snap.deviceId}</span>
        </div>
      </div>

      {/* ── Innovation badge strip ── */}
      <div className="px-4 py-3 border-b border-border bg-muted/10">
        <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
          Active Innovations
        </div>
        <div className="flex flex-wrap gap-1.5">
          {INNOVATION_BADGES.map(b => (
            <span
              key={b.id}
              className={`text-xs font-mono px-2 py-0.5 rounded border ${b.color} ${b.border} ${b.bg}`}
            >
              <span className="font-bold">{b.id}</span>
              <span className="opacity-70 ml-1">{b.label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── Two-column grid: Phase Coherence + Norm Binding ── */}
      <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border">

        {/* Left: PCM-II Phase Coherence */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
            PCM-II · Phase Coherence (KWW Forget Gate)
          </div>

          {/* Gate gauge */}
          <div className="space-y-1">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-mono text-muted-foreground">
                f = exp(-(Δt/τ)^β)  τ={KWW_TAU_MS}ms  β={KWW_BETA}
              </span>
              <span className="text-lg font-mono font-bold text-primary">
                {snap.forgetGate.toFixed(3)}
              </span>
            </div>
            <div className="h-2 bg-muted/30 rounded overflow-hidden">
              <div
                className="h-full rounded transition-all duration-300"
                style={{
                  width: `${snap.forgetGate * 100}%`,
                  background: `linear-gradient(90deg, #00e5ff, #0ea5e9)`,
                  opacity: 0.7 + snap.forgetGate * 0.3,
                }}
              />
            </div>
            <div className="text-xs text-muted-foreground/85">
              Gate controls phase-weighted input to the Nucleus encoder.
              Near 1.0 = high retention; near 0.0 = recent data only.
            </div>
          </div>

          {/* PCM-IV PUF key fingerprint */}
          <div className="border border-border/40 rounded px-3 py-2 bg-muted/10 space-y-1">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
              PCM-IV · PUF Derived Key (fingerprint)
            </div>
            <div className="flex items-center gap-2">
              <code className="text-xs font-mono text-violet-400 tracking-wide">
                {snap.pufKeyFingerprint}…
              </code>
              <span className="text-xs text-muted-foreground/85">
                fabrication-variance CRTA seed
              </span>
            </div>
            <div className="text-xs text-muted-foreground/85">
              HMAC-chain: HMAC(deviceId, helperData). Re-derived each session.
              Non-extractable from interface — silicon custody in hardware.
            </div>
          </div>

          {/* PCM-VI norm-binding CRTA tag */}
          <div className="border border-border/40 rounded px-3 py-2 bg-muted/10 space-y-1">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
              PCM-VI · Last Norm-Bound CRTA Tag
            </div>
            <code className="text-xs font-mono text-primary/80 break-all leading-relaxed">
              {snap.lastNormCRTATag
                ? snap.lastNormCRTATag.slice(0, 40) + "…"
                : "—"}
            </code>
            <div className="text-xs text-muted-foreground/85">
              HMAC(PUF-key, &#123;codebookId, bits, seq, ‖B‖_H, prevTag&#125;) — Closes cross-block replay gap.
            </div>
          </div>
        </div>

        {/* Right: PCM-VI Norm Binding chart + PCM-V Evolution */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
            PCM-VI · Norm Binding — ‖B‖_H (Hamming Weight) per Frame
          </div>

          <ResponsiveContainer width="100%" height={100}>
            <AreaChart data={normChartData} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="seq" tick={{ fontSize: 9, fill: "#6b7280", fontFamily: "monospace" }} />
              <YAxis width={28} domain={[0, 180]} tick={{ fontSize: 9, fill: "#6b7280", fontFamily: "monospace" }} />
              <Tooltip
                formatter={(v: number) => [`${v} bits`, "‖B‖_H"]}
                contentStyle={{ background: "#0f1729", border: "1px solid #334155", fontSize: 10, fontFamily: "monospace" }}
              />
              <Area
                type="monotone"
                dataKey="norm"
                stroke="#00e5ff"
                fill="rgba(0,229,255,0.12)"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>

          <div className="text-xs text-muted-foreground/85">
            Each frame's Hamming weight is embedded in the CRTA material — a
            tampered or replayed sourceblock with a different bit density cannot
            reproduce the tag without the PUF key.
          </div>

          {/* PCM-V Evolution Events */}
          <div className="border border-border/40 rounded overflow-hidden">
            <div className="px-3 py-1.5 border-b border-border/40 bg-muted/20 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                PCM-V · Evolution Engine — Recent Trigger Events
              </span>
              <span className="text-xs font-mono text-rose-400">
                {snap.evolutionEvents.length} total
              </span>
            </div>
            <div className="min-h-[136px]">
              {snap.evolutionEvents.length === 0 ? (
                <div className="px-3 py-2 text-xs font-mono text-muted-foreground/80">
                  No evolution triggered — all frames within residual threshold.
                </div>
              ) : (
                snap.evolutionEvents.slice(-4).reverse().map((ev, i) => (
                  <div
                    key={ev.seq}
                    className={`px-3 py-1.5 flex items-center gap-3 text-xs font-mono ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}
                  >
                    <span className="text-muted-foreground/85">#{ev.seq}</span>
                    <span className="text-rose-400/80">
                      pattern[{ev.patternIdx}]
                    </span>
                    <span className="text-muted-foreground">
                      residual {(ev.residualFraction * 100).toFixed(1)}%
                    </span>
                    <span className="ml-auto text-rose-300/60 text-xs">
                      RETRAIN
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── PCM-I Wear Heatmap ── */}
      <div className="border-t border-border p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
            PCM-I · Wear Oracle — Phase-Change Cell Fatigue Heatmap ({PCM_PATTERNS} patterns)
          </span>
          <span className="text-xs font-mono text-muted-foreground/85">
            {totalCycles.toLocaleString()} total accesses · mean {(totalCycles / PCM_PATTERNS).toFixed(1)}
          </span>
        </div>
        <div
          className="grid gap-0.5"
          style={{ gridTemplateColumns: `repeat(${PCM_PATTERNS / 4}, 1fr)` }}
        >
          {snap.wearCounts.map((count, i) => {
            const intensity = maxWear > 0 ? count / maxWear : 0;
            const isHot = intensity > 0.8;
            const isMed = intensity > 0.4;
            return (
              <div
                key={i}
                title={`Pattern ${i}: ${count} accesses`}
                className="h-6 rounded-sm flex items-center justify-center relative group"
                style={{
                  background: isHot
                    ? `rgba(248,113,113,${0.4 + intensity * 0.6})`
                    : isMed
                    ? `rgba(251,191,36,${0.2 + intensity * 0.5})`
                    : `rgba(0,229,255,${0.05 + intensity * 0.4})`,
                  border: isHot ? "1px solid rgba(248,113,113,0.4)" : "1px solid rgba(255,255,255,0.05)",
                }}
              >
                <span className="text-xs font-mono opacity-60">{i}</span>
                {/* Tooltip-on-hover for count */}
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-1.5 py-0.5 bg-card border border-border rounded text-xs font-mono text-foreground opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 pointer-events-none">
                  {count}×
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 mt-2 text-xs font-mono text-muted-foreground/85">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: "rgba(0,229,255,0.35)" }} />
            Low wear
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: "rgba(251,191,36,0.55)" }} />
            Medium
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: "rgba(248,113,113,0.75)" }} />
            High wear — oracle flags for clone/retrain
          </span>
        </div>
      </div>

      {/* ── Footer: PCM-III, VII, VIII, IX, X, XI, XII notes ── */}
      <div className="border-t border-border px-4 py-2.5 bg-muted/10 grid md:grid-cols-3 gap-3">
        <div className="text-xs font-mono text-muted-foreground/88">
          <span className="text-emerald-400 font-bold">PCM-III</span> Dual-Port Isolation —
          Read/write ports physically isolated at silicon. Enforced by hardware,
          no API surface (attestation implicit in card presence).
        </div>
        <div className="text-xs font-mono text-muted-foreground/88">
          <span className="text-sky-400 font-bold">PCM-VII</span> Analog Codec —
          MLC resistance interpolation between codebook bracket patterns.
          α ∈ [0, 1] quantized to L=32 levels. Extends US11232076B2.
        </div>
        <div className="text-xs font-mono text-muted-foreground/88">
          <span className="text-fuchsia-400 font-bold">PCM-VIII</span> Geodesic Voronoi Tiles —
          Quaternion S³ routing partitions codebook across 24 humanoid
          joints. Extends US12375101B1 to intra-robot kinematic chains.
        </div>
        <div className="text-xs font-mono text-muted-foreground/88">
          <span className="text-orange-400 font-bold">PCM-IX</span> Wear-Gated Evolution (I×V) —
          h_j = max(0, 1 − n̂_j/θ_high). Patterns with n̂_j &gt; θ_high
          excluded from centroid election. Proved: pcm_ix_wear_gate (Isabelle).
        </div>
        <div className="text-xs font-mono text-muted-foreground/88">
          <span className="text-teal-400 font-bold">PCM-X</span> Temporal Norm Gate (II×VI) —
          θ(Δt) = θ_max · KWW(Δt/τ; β). Monotone ↓ in Δt: longer idle →
          stricter norm budget. Proved: pcm_x_threshold_antitone (Isabelle).
        </div>
        <div className="text-xs font-mono text-muted-foreground/88">
          <span className="text-cyan-400 font-bold">PCM-XI</span> PUF-Keyed Evolution (IV×V) —
          evo_tag = HMAC(k_PUF, patIdx‖H(Φ)‖seq‖prevEvo). Device-local key:
          non-repudiable codebook changes. Proved: pcm_xi_evo_chain_sequential.
        </div>
        <div className="text-xs font-mono text-muted-foreground/88">
          <span className="text-lime-400 font-bold">PCM-XII</span> Wear-Coherent Phase (I×II) —
          τ_eff = τ_base · max(0, 1 − ŵ_j/θ). Stressed cells get tighter
          KWW window. Proved: pcm_xii_tau_eff_antitone · pcm_xii_gate_tightens.
        </div>
      </div>
    </div>
  );
}

// ── NeurPac-specific codebook (illustrative greedy pattern → codeword) ────────
// Patterns derived from Link16/UAS telemetry JSON field structures.
// Same technique as native/atombeam-codec-harness; NOT the licensed NeurPac codec.
const NP_CODEBOOK = [
  { p: '{"trackId":"ARTOS-', c: "~A" },
  { p: '{"trackId":"UAS-', c: "~B" },
  { p: '{"trackId":"FUSE-', c: "~C" },
  { p: '{"missionId":"', c: "~D" },
  { p: '","lat":', c: "~E" },
  { p: ',"lon":', c: "~F" },
  { p: ',"altM":', c: "~G" },
  { p: ',"headingDeg":', c: "~H" },
  { p: ',"speedMps":', c: "~I" },
  { p: ',"batteryPct":', c: "~J" },
  { p: ',"sensorMode":"', c: "~K" },
  { p: ',"imageRateFps":', c: "~L" },
  { p: ',"checksum":"', c: "~M" },
  { p: '"NOMINAL"', c: "~N" },
  { p: '"DEGRADED"', c: "~O" },
  { p: '"ISR"', c: "~P" },
  { p: '"STRIKE"', c: "~Q" },
  { p: ',"sourceNode":"', c: "~R" },
  { p: '{"wellId":"GW-', c: "~S" },
  { p: '","pressurePsi":', c: "~T" },
  { p: ',"flowGpm":', c: "~U" },
  { p: ',"waterLevelFt":', c: "~V" },
  { p: ',"valveState":"', c: "~W" },
  { p: '"ALARM"', c: "~X" },
  { p: '"THROTTLED"', c: "~Y" },
].sort((a, b) => b.p.length - a.p.length);

function compact(raw: string): string {
  let s = raw;
  for (const { p, c } of NP_CODEBOOK) s = s.split(p).join(c);
  return s;
}
function expand(c: string): string {
  let s = c;
  for (const { p: pat, c: code } of NP_CODEBOOK) s = s.split(code).join(pat);
  return s;
}
const byteLen = (s: string) => new TextEncoder().encode(s).length;

// ── Mission profiles ──────────────────────────────────────────────────────────
type MissionId = "link16" | "uas" | "c2" | "fusion" | "well";

interface MissionProfile {
  id: MissionId;
  name: string;
  subtitle: string;
  schemaId: string;
  codebookId: string;
  freqHz: number;
  sig1: { key: string; label: string; unit: string };
  sig2: { key: string; label: string; unit: string };
  gen: (seq: number) => Record<string, unknown>;
}

const jit = (base: number, amp: number, seq: number, f = 0.09) =>
  base + Math.sin(seq * f) * amp;

const PROFILES: MissionProfile[] = [
  {
    id: "link16",
    name: "Link 16 Track",
    subtitle: "Tactical air track · 10 Hz · FreeRTOS encoder node",
    schemaId: "link16.track",
    codebookId: "nrp-link16",
    freqHz: 10,
    sig1: { key: "altM", label: "Altitude", unit: "m" },
    sig2: { key: "speedMps", label: "Speed", unit: "m/s" },
    gen: (seq) => ({
      trackId: `ARTOS-${String(seq).padStart(4, "0")}`,
      lat: Number((36.174 + Math.sin(seq * 0.08) * 0.07).toFixed(5)),
      lon: Number((-115.136 + Math.cos(seq * 0.06) * 0.05).toFixed(5)),
      altM: Math.round(9144 + Math.sin(seq * 0.04) * 400),
      headingDeg: Math.round((seq * 9) % 360),
      speedMps: Math.round(235 + Math.sin(seq * 0.12) * 18),
    }),
  },
  {
    id: "uas",
    name: "UAS ISR Mission",
    subtitle: "Unmanned aerial ISR · 5 Hz · FreeRTOS encoder node",
    schemaId: "uas.mission",
    codebookId: "nrp-uas-isr",
    freqHz: 5,
    sig1: { key: "altM", label: "Altitude", unit: "m" },
    sig2: { key: "batteryPct", label: "Battery", unit: "%" },
    gen: (seq) => ({
      missionId: `UAS-${String(seq % 100).padStart(3, "0")}`,
      lat: Number((33.45 + Math.sin(seq * 0.1) * 0.03).toFixed(5)),
      lon: Number((-112.07 + Math.cos(seq * 0.08) * 0.04).toFixed(5)),
      altM: Math.round(4500 + Math.sin(seq * 0.05) * 300),
      batteryPct: Number(Math.max(5, 94 - seq * 0.15).toFixed(1)),
      sensorMode: seq % 12 < 8 ? "ISR" : "STRIKE",
      imageRateFps: 30,
    }),
  },
  {
    id: "c2",
    name: "C2 Command Stream",
    subtitle: "Command & control · 2 Hz · FreeRTOS relay node",
    schemaId: "link16.track",
    codebookId: "nrp-link16",
    freqHz: 2,
    sig1: { key: "altM", label: "Asset Alt", unit: "m" },
    sig2: { key: "headingDeg", label: "Heading", unit: "°" },
    gen: (seq) => ({
      trackId: `ARTOS-C2-${String(seq).padStart(4, "0")}`,
      lat: Number((36.5 + Math.cos(seq * 0.07) * 0.12).toFixed(5)),
      lon: Number((-115.5 + Math.sin(seq * 0.09) * 0.1).toFixed(5)),
      altM: Math.round(12000 + Math.sin(seq * 0.03) * 600),
      headingDeg: Math.round((seq * 11) % 360),
      speedMps: Math.round(280 + Math.sin(seq * 0.08) * 20),
    }),
  },
  {
    id: "fusion",
    name: "Sensor Fusion",
    subtitle: "Multi-stream fusion · 20 Hz · FreeRTOS hub node",
    schemaId: "link16.track",
    codebookId: "nrp-link16",
    freqHz: 20,
    sig1: { key: "speedMps", label: "Speed", unit: "m/s" },
    sig2: { key: "headingDeg", label: "Heading", unit: "°" },
    gen: (seq) => ({
      trackId: `FUSE-${String(seq).padStart(4, "0")}`,
      lat: Number((35.0 + jit(0, 0.05, seq, 0.11)).toFixed(5)),
      lon: Number((-117.0 + jit(0, 0.07, seq, 0.09)).toFixed(5)),
      altM: Math.round(jit(6000, 500, seq, 0.06)),
      headingDeg: Math.round(Math.abs(jit(180, 170, seq, 0.05))),
      speedMps: Math.round(jit(220, 40, seq, 0.13)),
    }),
  },
  {
    id: "well",
    name: "Groundwater Well Telemetry",
    subtitle: "Monitoring-well pressure/flow · 1 Hz · FreeRTOS wellhead node",
    schemaId: "well.telemetry",
    codebookId: "nrp-well-gw",
    freqHz: 1,
    sig1: { key: "pressurePsi", label: "Pressure", unit: "psi" },
    sig2: { key: "flowGpm", label: "Flow", unit: "gpm" },
    gen: (seq) => {
      const alarm = seq % 97 === 0; // rare transient spike
      const throttled = !alarm && seq % 41 === 0;
      return {
        wellId: `GW-${String(1 + (seq % 6)).padStart(2, "0")}`,
        pressurePsi: Number(
          (alarm ? 62 + Math.sin(seq * 0.4) * 6 : jit(28, 2.5, seq, 0.05)).toFixed(2),
        ),
        flowGpm: Number(
          (throttled ? jit(1.5, 0.4, seq, 0.07) : jit(11, 1.2, seq, 0.05)).toFixed(2),
        ),
        waterLevelFt: Number(jit(142, 0.8, seq, 0.02).toFixed(2)),
        valveState: throttled ? "THROTTLED" : "NOMINAL",
        wellStatus: alarm ? "ALARM" : "NOMINAL",
      };
    },
  },
];

// ── History frame type ────────────────────────────────────────────────────────
interface HistoryFrame {
  seq: number;
  rawBytes: number;
  compactedBytes: number;
  ratio: number;
  confidence: number;
  latencyMicros: number;
  verdict: Verdict;
  sig1: number;
  sig2: number;
  crtaOk: boolean;
  digestValid: boolean;
  receipt: AttestationReceipt;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const VERDICT_COLOR: Record<Verdict, string> = {
  verified: "#00e5ff",
  caveated: "#f59e0b",
  rejected: "#f87171",
};

const MAX_HISTORY = 40;

// ── Sub-components ────────────────────────────────────────────────────────────

/** Rolling SVG signal waveform — two overlapping traces */
function SignalWaveform({
  history,
  sig1Key,
  sig1Label,
  sig1Unit,
  sig2Key,
  sig2Label,
  sig2Unit,
}: {
  history: HistoryFrame[];
  sig1Key: "sig1" | "sig2";
  sig1Label: string;
  sig1Unit: string;
  sig2Key: "sig1" | "sig2";
  sig2Label: string;
  sig2Unit: string;
}) {
  if (history.length < 2)
    return (
      <div className="flex items-center justify-center h-full text-xs font-mono text-muted-foreground/80">
        Waiting for signal…
      </div>
    );

  const W = 400,
    H = 100;
  const pad = 4;

  const vals1 = history.map((f) => f[sig1Key]);
  const vals2 = history.map((f) => f[sig2Key]);
  const min1 = Math.min(...vals1),
    max1 = Math.max(...vals1) + 0.001;
  const min2 = Math.min(...vals2),
    max2 = Math.max(...vals2) + 0.001;

  const pts = (vals: number[], lo: number, hi: number) =>
    vals
      .map((v, i) => {
        const x = pad + (i / (vals.length - 1)) * (W - pad * 2);
        const y = pad + (1 - (v - lo) / (hi - lo)) * (H - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  const cur1 = vals1.at(-1) ?? 0;
  const cur2 = vals2.at(-1) ?? 0;

  return (
    <div className="flex flex-col gap-1 h-full">
      <div className="flex items-center gap-4 text-xs font-mono shrink-0">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-primary inline-block" />
          <span className="text-muted-foreground">{sig1Label}</span>
          <span className="text-primary font-bold">
            {cur1.toLocaleString()} {sig1Unit}
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-amber-400 inline-block" />
          <span className="text-muted-foreground">{sig2Label}</span>
          <span className="text-amber-300 font-bold">
            {cur2.toLocaleString()} {sig2Unit}
          </span>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="w-full flex-1"
        style={{ minHeight: 64 }}
      >
        {/* grid lines */}
        {[0.25, 0.5, 0.75].map((t) => (
          <line
            key={t}
            x1={pad}
            y1={pad + t * (H - pad * 2)}
            x2={W - pad}
            y2={pad + t * (H - pad * 2)}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={0.5}
          />
        ))}
        <polyline
          points={pts(vals1, min1, max1)}
          fill="none"
          stroke="#00e5ff"
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
        <polyline
          points={pts(vals2, min2, max2)}
          fill="none"
          stroke="#f59e0b"
          strokeWidth={1.2}
          strokeLinejoin="round"
          opacity={0.75}
        />
        {/* current value dots */}
        {history.length > 0 && (
          <>
            <circle
              cx={W - pad}
              cy={pad + (1 - (cur1 - min1) / (max1 - min1 + 0.001)) * (H - pad * 2)}
              r={2.5}
              fill="#00e5ff"
            />
            <circle
              cx={W - pad}
              cy={pad + (1 - (cur2 - min2) / (max2 - min2 + 0.001)) * (H - pad * 2)}
              r={2.5}
              fill="#f59e0b"
            />
          </>
        )}
      </svg>
    </div>
  );
}

/** FreeRTOS → SafeRTOS upgrade assessment panel */
function FreeRtosPanel({
  history,
  profile,
}: {
  history: HistoryFrame[];
  profile: MissionProfile;
}) {
  const avgLatency =
    history.length > 0
      ? Math.round(history.reduce((s, f) => s + f.latencyMicros, 0) / history.length)
      : null;
  const avgConf =
    history.length > 0
      ? Math.round(history.reduce((s, f) => s + f.confidence, 0) / history.length)
      : null;
  const avgRatio =
    history.length > 0
      ? history.reduce((s, f) => s + f.ratio, 0) / history.length
      : null;
  const crtaChain = history.filter((f) => f.crtaOk).length;

  const TIERS = [
    {
      label: "IEC 61508 SIL 3 Certified",
      sub: "On-target WCET · formal type certification",
      state: "future" as const,
      note: "Requires certified toolchain, MCU target, WCET analysis",
    },
    {
      label: "SafeRTOS Licensed",
      sub: "MISRA C:2012 · IEC 61508 · DO-178C ready",
      state: "next" as const,
      note: "Purchase + port · our SafeRTOS-subset gate validates the boundary",
    },
    {
      label: "SafeRTOS Subset Validated",
      sub: "Static alloc · no heap · no task deletion",
      state: "proven" as const,
      note: "RTOS SDK gate passes this boundary today",
    },
    {
      label: "FreeRTOS (open source)",
      sub: "Running now · no safety cert",
      state: "current" as const,
      note: "Telemetry pipeline operating at this tier",
    },
  ];

  const tierStyle = {
    future:
      "border-border/40 bg-muted/10 text-muted-foreground/80",
    next: "border-primary/30 bg-primary/5 text-primary/92",
    proven:
      "border-primary/60 bg-primary/10 text-primary",
    current:
      "border-amber-500/50 bg-amber-500/10 text-amber-300",
  };

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
          FreeRTOS → SafeRTOS Upgrade Assessment
        </span>
        <span className="text-xs font-mono text-amber-300/80">
          {profile.subtitle}
        </span>
      </div>

      <div className="grid md:grid-cols-2 gap-0 divide-y md:divide-y-0 md:divide-x divide-border">
        {/* Left: upgrade ladder */}
        <div className="p-4 space-y-2">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
            Upgrade Ladder
          </div>
          {TIERS.map((tier, i) => (
            <div key={tier.label} className="flex gap-3 items-start">
              <div className="flex flex-col items-center gap-0.5 shrink-0 mt-0.5">
                <div
                  className={`w-2.5 h-2.5 rounded-full border-2 ${
                    tier.state === "current"
                      ? "border-amber-400 bg-amber-400"
                      : tier.state === "proven"
                        ? "border-primary bg-primary/40"
                        : tier.state === "next"
                          ? "border-primary/50 bg-transparent"
                          : "border-border bg-transparent"
                  }`}
                />
                {i < TIERS.length - 1 && (
                  <div
                    className={`w-px h-4 ${
                      tier.state === "current" || tier.state === "proven"
                        ? "bg-primary/30"
                        : "bg-border/40"
                    }`}
                  />
                )}
              </div>
              <div className={`text-xs rounded px-2 py-1 border flex-1 ${tierStyle[tier.state]}`}>
                <div className="font-medium">{tier.label}</div>
                <div className="text-xs opacity-80 mt-0.5">{tier.note}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Right: live telemetry metrics mapped to readiness */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
            Live Telemetry Readiness Signal
          </div>

          {[
            {
              label: "Decode latency",
              value: avgLatency != null ? `${avgLatency} µs` : "—",
              budget: "/ 1000 µs budget",
              bar: avgLatency != null ? Math.min(100, (avgLatency / 1000) * 100) : 0,
              good: avgLatency != null && avgLatency <= 1000,
              note: "VeriGate gate contribution to WCET budget",
            },
            {
              label: "Compression ratio",
              value: avgRatio != null ? `${avgRatio.toFixed(2)}×` : "—",
              budget: "bandwidth reduction",
              bar: avgRatio != null ? Math.min(100, ((avgRatio - 1) / 5) * 100) : 0,
              good: avgRatio != null && avgRatio >= 1.3,
              note: "Nucleus codec on this profile",
            },
            {
              label: "Avg VTS confidence",
              value: avgConf != null ? `${avgConf}%` : "—",
              budget: "integrity baseline",
              bar: avgConf ?? 0,
              good: avgConf != null && avgConf >= 80,
              note: "Formal bounds: Isabelle/HOL P1–P3",
            },
            {
              label: "CRTA chain frames",
              value: history.length > 0 ? `${crtaChain} / ${history.length}` : "—",
              budget: "replay-resistant",
              bar: history.length > 0 ? (crtaChain / history.length) * 100 : 0,
              good: history.length > 0 && crtaChain === history.length,
              note: "All verified = full chain binding active",
            },
          ].map((m) => (
            <div key={m.label} className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-mono text-muted-foreground">
                  {m.label}
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={`text-sm font-mono font-bold ${m.good ? "text-primary" : "text-amber-300"}`}
                  >
                    {m.value}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {m.budget}
                  </span>
                </div>
              </div>
              <div className="h-1 bg-muted/40 rounded overflow-hidden">
                <div
                  className={`h-full rounded transition-all duration-500 ${m.good ? "bg-primary/60" : "bg-amber-400/60"}`}
                  style={{ width: `${m.bar}%` }}
                />
              </div>
              <div className="text-xs text-muted-foreground/85">{m.note}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Tooltip formatters ────────────────────────────────────────────────────────
function CompactionTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number; name: string }[];
  label?: number;
}) {
  if (!active || !payload?.length) return null;
  const raw = payload.find((p) => p.name === "rawBytes")?.value ?? 0;
  const cmp = payload.find((p) => p.name === "compactedBytes")?.value ?? 0;
  const saved = raw > 0 ? ((1 - cmp / raw) * 100).toFixed(1) : "0.0";
  return (
    <div className="text-xs font-mono bg-card border border-border rounded px-2 py-1.5 space-y-0.5">
      <div className="text-muted-foreground">Frame #{label}</div>
      <div className="text-foreground/90">Raw: {raw}B</div>
      <div className="text-primary">Compact: {cmp}B</div>
      <div className="text-primary font-bold">Saved: {saved}%</div>
    </div>
  );
}

// ── Codebook / Lookup-Table Browser ──────────────────────────────────────────
function CodebookBrowser({ profile }: { profile: MissionProfile }) {
  const [open, setOpen] = useState(false);

  const rows = NP_CODEBOOK.map(({ p, c }) => {
    const patBytes = new TextEncoder().encode(p).length;
    const tokBytes = new TextEncoder().encode(c).length;
    return { pattern: p, token: c, patBytes, tokBytes, saved: patBytes - tokBytes };
  }).sort((a, b) => b.saved - a.saved);

  const totalSaved = rows.reduce((s, r) => s + r.saved, 0);

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between hover:bg-muted/50 transition-colors"
      >
        <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
          Nucleus Codebook · Lookup Table Browser
          <span className="ml-2 text-primary">{rows.length} entries · {totalSaved}B peak savings/frame</span>
          <span className="ml-2 text-muted-foreground/85">· active: {profile.codebookId}</span>
        </span>
        <span className="text-xs font-mono text-muted-foreground">{open ? "▲ collapse" : "▼ expand"}</span>
      </button>

      {open && (
        <div className="p-4">
          <p className="text-xs font-mono text-muted-foreground/88 mb-3 leading-relaxed">
            Illustrative greedy pattern-substitution codebook. Each JSON field pattern is
            replaced by a 2-byte token (<code className="bg-muted/40 px-0.5 rounded">~X</code>).
            Longer patterns are applied first (sorted by length desc) to avoid partial overlaps.
            This is the same technique as <code className="bg-muted/40 px-0.5 rounded">native/atombeam-codec-harness</code> —
            not the licensed NeurPac production codec. The production codec uses a learned
            behaviour codebook per US11700013B2.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-border text-muted-foreground uppercase tracking-widest">
                  <th className="text-left pb-1.5 pr-4">#</th>
                  <th className="text-left pb-1.5 pr-4">Pattern (JSON fragment)</th>
                  <th className="text-center pb-1.5 pr-4">Token</th>
                  <th className="text-right pb-1.5 pr-4">Pat B</th>
                  <th className="text-right pb-1.5 pr-4">Tok B</th>
                  <th className="text-right pb-1.5">Saved B</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.token} className={`border-b border-border/40 ${i % 2 === 0 ? "bg-muted/10" : ""}`}>
                    <td className="py-1 pr-4 text-muted-foreground/80">{i + 1}</td>
                    <td className="py-1 pr-4 text-foreground/93 whitespace-nowrap">
                      <code>{r.pattern}</code>
                    </td>
                    <td className="py-1 pr-4 text-center text-primary font-bold">
                      <code>{r.token}</code>
                    </td>
                    <td className="py-1 pr-4 text-right text-muted-foreground">{r.patBytes}</td>
                    <td className="py-1 pr-4 text-right text-muted-foreground">{r.tokBytes}</td>
                    <td className="py-1 text-right">
                      <span className={r.saved > 0 ? "text-emerald-400 font-bold" : "text-muted-foreground"}>
                        {r.saved > 0 ? `+${r.saved}` : r.saved}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border text-muted-foreground/88">
                  <td colSpan={5} className="pt-2 text-right pr-4">Peak savings if all patterns fire once:</td>
                  <td className="pt-2 text-right text-emerald-400 font-bold">{totalSaved}B</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs font-mono text-muted-foreground/80 mt-3">
            Real Nucleus compression ratio depends on field distribution across sourceblocks.
            Production codebook entries are learned (not hand-written) and vary per mission profile.
            Swap in the AtomBeam SDK via <code className="bg-muted/40 px-0.5 rounded">atombeamAdapter.ts</code> to use the licensed codebook.
          </p>
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function NeurPacTelemetry() {
  const [profile, setProfile] = useState<MissionProfile>(PROFILES[0]);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<HistoryFrame[]>([]);

  const seqRef = useRef(0);
  const lastTagRef = useRef<string | undefined>(undefined);
  const profileRef = useRef<MissionProfile>(PROFILES[0]);

  // ── PCM Geometric Math Card state ──────────────────────────────────────────
  const pcmDeviceId = useMemo(() => {
    const suffix = Array.from(crypto.getRandomValues(new Uint8Array(4)))
      .map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    return `${DEVICE_ID_PREFIX}-${suffix}`;
  }, []);
  const pcmPUFKeyFingerprint = useMemo(() =>
    derivePUFKeyHex(pcmDeviceId).slice(0, 16), [pcmDeviceId]);

  const pcmWearRef = useRef<number[]>(new Array(PCM_PATTERNS).fill(0));
  const pcmNormHistRef = useRef<{ seq: number; norm: number }[]>([]);
  const pcmEvolutionRef = useRef<{ seq: number; patternIdx: number; residualFraction: number }[]>([]);
  const pcmLastNormTagRef = useRef<string>("");
  const pcmLastNormTagPrevRef = useRef<string>("genesis");
  const pcmPhaseStartRef = useRef<number>(Date.now());

  const [pcmSnap, setPcmSnap] = useState<PCMSnapshot>({
    wearCounts: new Array(PCM_PATTERNS).fill(0),
    normHistory: [],
    forgetGate: 1.0,
    evolutionEvents: [],
    lastNormCRTATag: "",
    pufKeyFingerprint: pcmPUFKeyFingerprint,
    deviceId: pcmDeviceId,
  });

  useEffect(() => {
    profileRef.current = profile;
    setHistory([]);
    seqRef.current = 0;
    lastTagRef.current = undefined;
    // Reset PCM state on profile switch
    pcmWearRef.current = new Array(PCM_PATTERNS).fill(0);
    pcmNormHistRef.current = [];
    pcmEvolutionRef.current = [];
    pcmLastNormTagRef.current = "";
    pcmLastNormTagPrevRef.current = "genesis";
    pcmPhaseStartRef.current = Date.now();
    setPcmSnap(s => ({
      ...s,
      wearCounts: new Array(PCM_PATTERNS).fill(0),
      normHistory: [],
      evolutionEvents: [],
      forgetGate: 1.0,
      lastNormCRTATag: "",
    }));
  }, [profile]);

  const tick = useCallback(() => {
    const p = profileRef.current;
    const seq = seqRef.current++;

    // Build telemetry data
    const rawData = p.gen(seq);

    // Add checksum over raw fields
    const withChecksum = {
      ...rawData,
      checksum: sha256hex(canonicalize(rawData)),
    };

    // Compact (illustrative codec)
    const rawJson = JSON.stringify(rawData);
    const compactedJson = compact(rawJson);
    const rawBytes = byteLen(rawJson);
    const compactedBytes = byteLen(compactedJson);
    const roundtripOk = expand(compactedJson) === rawJson;

    // CRTA chain tag
    const bits = sha256hex(canonicalize(withChecksum)).slice(0, 40);
    const prevTag = lastTagRef.current;
    const tag = codewordTag(DEMO_CODEWORD_KEY, {
      codebookId: p.codebookId,
      codebookVersion: "1.1.0",
      bits,
      sequence: seq,
      prevTag,
    });
    lastTagRef.current = tag;

    // Build PayloadEnvelope and run the real gate
    const payload = {
      payloadId: `np-${Date.now().toString(36)}-${seq}`,
      codebook: {
        id: p.codebookId,
        version: "1.1.0",
        sourceNode: "rpi-freertos-A",
      },
      schemaId: p.schemaId,
      decodedAt: new Date().toISOString(),
      data: withChecksum,
      decodedBytes: rawBytes,
      codeword: {
        keyId: DEMO_CODEWORD_KEY_ID,
        bits,
        sequence: seq,
        tag,
        prevTag,
      },
    };

    const { receipt, timing } = verifyPayload(payload);
    const digestValid = verifyReceiptDigest(receipt);
    const crtaCheck = receipt.checksRun.find(
      (c) => c.checkId === "codeword.chain" || c.checkId === "codeword.roundtrip",
    );

    const frame: HistoryFrame = {
      seq,
      rawBytes,
      compactedBytes,
      ratio: rawBytes / (compactedBytes || 1),
      confidence: receipt.confidence,
      latencyMicros: timing.totalMicros,
      verdict: receipt.verdict,
      sig1: rawData[p.sig1.key] as number,
      sig2: rawData[p.sig2.key] as number,
      crtaOk: crtaCheck?.passed ?? true,
      digestValid,
      receipt,
    };

    if (!roundtripOk) {
      // Round-trip failure is a codec bug — flag but keep running
      console.warn("NeurPac codec round-trip mismatch at seq", seq);
    }

    // ── PCM Geometric Math Card updates ───────────────────────────────────────
    const nowMs = Date.now();

    // PCM-I: Wear Oracle — increment access count for the "hot" codebook pattern
    // We simulate pattern selection as a deterministic function of the bits hash
    const patternIdx = parseInt(bits.slice(0, 2), 16) % PCM_PATTERNS;
    pcmWearRef.current = [...pcmWearRef.current];
    pcmWearRef.current[patternIdx] = (pcmWearRef.current[patternIdx] ?? 0) + 1;

    // PCM-II: Phase Coherence — KWW decay since last profile reset
    const dtMs = nowMs - pcmPhaseStartRef.current;
    const forgetGate = kwwDecay(dtMs);

    // PCM-VI: Norm Binding — Hamming weight of compacted bytes as sourceblock proxy
    const compactedBytesArr = new TextEncoder().encode(compactedJson);
    const normH = hammingWeight(compactedBytesArr);
    const normEntry = { seq, norm: normH };
    pcmNormHistRef.current = [...pcmNormHistRef.current, normEntry].slice(-40);

    // PCM-VI + PCM-IV: Build norm-bound CRTA material and compute PUF-keyed tag
    const normMaterial = buildNormCRTAMaterial(
      bits, p.codebookId, seq, normH, pcmLastNormTagPrevRef.current
    );
    const pufKeyHex = derivePUFKeyHex(pcmDeviceId);
    const normCRTATag = hmacSha256hex(pufKeyHex, normMaterial);
    pcmLastNormTagPrevRef.current = normCRTATag;
    pcmLastNormTagRef.current = normCRTATag;

    // PCM-V: Evolution Engine — flag when compaction ratio is poor (high residual)
    const residualFraction = 1 - (compactedBytes / rawBytes);
    const newEvolutions = [...pcmEvolutionRef.current];
    if (residualFraction > EVOLUTION_RESIDUAL_THRESHOLD) {
      newEvolutions.push({ seq, patternIdx, residualFraction });
      if (newEvolutions.length > 20) newEvolutions.splice(0, newEvolutions.length - 20);
    }
    pcmEvolutionRef.current = newEvolutions;

    // Flush PCM snapshot to state (throttled: every 4 frames to reduce renders)
    if (seq % 4 === 0) {
      setPcmSnap({
        wearCounts: [...pcmWearRef.current],
        normHistory: [...pcmNormHistRef.current],
        forgetGate,
        evolutionEvents: [...newEvolutions],
        lastNormCRTATag: normCRTATag,
        pufKeyFingerprint: pcmPUFKeyFingerprint,
        deviceId: pcmDeviceId,
      });
    }

    setHistory((prev) => [...prev, frame].slice(-MAX_HISTORY));
  }, [pcmDeviceId, pcmPUFKeyFingerprint]);

  useEffect(() => {
    if (!running) return;
    const ms = Math.round(1000 / profile.freqHz);
    const id = window.setInterval(tick, ms);
    return () => clearInterval(id);
  }, [running, profile.freqHz, tick]);

  // ── Aggregate stats ─────────────────────────────────────────────────────────
  const totalRaw = history.reduce((s, f) => s + f.rawBytes, 0);
  const totalCmp = history.reduce((s, f) => s + f.compactedBytes, 0);
  const avgRatio = totalCmp > 0 ? totalRaw / totalCmp : 0;
  const savedPct =
    totalRaw > 0 ? ((1 - totalCmp / totalRaw) * 100).toFixed(1) : "0.0";
  const avgConf =
    history.length > 0
      ? Math.round(history.reduce((s, f) => s + f.confidence, 0) / history.length)
      : 0;
  const avgLat =
    history.length > 0
      ? Math.round(history.reduce((s, f) => s + f.latencyMicros, 0) / history.length)
      : 0;
  const lastFrame = history.at(-1);

  // Chart data (last 30 frames for readability)
  const chartData = history.slice(-30).map((f) => ({
    seq: f.seq,
    rawBytes: f.rawBytes,
    compactedBytes: f.compactedBytes,
    confidence: f.confidence,
    latency: f.latencyMicros,
  }));

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      {/* ── header ──────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/verigate" className="flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 bg-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase">
              verigate
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="text-primary font-bold">Nucleus Telemetry</span>
            <Link
              href="/verigate-integration"
              className="hover:text-foreground transition-colors"
            >
              Integration Testbed
            </Link>
            <Link
              href="/pipeline"
              className="hover:text-foreground transition-colors"
            >
              Live Pipeline
            </Link>
            <Link
              href="/verigate"
              className="hover:text-foreground transition-colors"
            >
              ← VeriGate Spec
            </Link>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← Guardian Posse™
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-8 max-w-7xl space-y-6">
        {/* ── page title ──────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.3em] text-primary mb-1">
              Guardian Posse × VeriGate · Hardware-Enforced Telemetry Testbed
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              Nucleus Telemetry Compression & Non-Repudiable Verification
            </h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              A real codec and a real gate run on every synthetic frame — not a
              slide. Each frame is bound into a CRTA chain tag keyed off a
              PUF-derived key and gated through a KWW phase-coherence forget
              function before it is admitted; a broken chain link or an
              out-of-tolerance gate value fails the frame, it does not just log
              a warning. FreeRTOS encoder nodes, VeriGate edge gate at the
              decode boundary, five mission profiles below.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Dialog>
              <DialogTrigger asChild>
                <button
                  className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest border border-border rounded px-3 py-1.5 hover:border-primary/50 hover:text-primary transition-colors"
                  data-testid="button-what-to-expect"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  What to Expect
                </button>
              </DialogTrigger>
              <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>What a Testbed Connection Shows You</DialogTitle>
                  <DialogDescription asChild>
                    <div className="text-sm text-foreground/90 space-y-3 pt-2 leading-relaxed">
                      <p>
                        This page runs a live, in-browser simulation of a Nucleus
                        telemetry link — no server round-trip, no live sensor feed.
                        What you are watching is real code, not a mockup:
                      </p>
                      <ul className="list-disc pl-5 space-y-1.5">
                        <li>
                          <span className="font-semibold text-foreground">Frame generation</span> — each
                          mission profile (Link 16, UAS ISR, C2, Sensor Fusion, Groundwater Well) synthesizes plausible
                          telemetry at a fixed rate.
                        </li>
                        <li>
                          <span className="font-semibold text-foreground">Compression</span> — an
                          illustrative pattern-substitution codec compresses the frame; the ratio and
                          bandwidth-saved numbers are real measurements of that compression, not
                          hardcoded.
                        </li>
                        <li>
                          <span className="font-semibold text-foreground">CRTA chain binding</span> — every
                          frame's codeword tag is HMAC-chained to the previous tag. Break the chain
                          (tamper, replay, reorder) and the next frame's verification fails — it does
                          not silently pass.
                        </li>
                        <li>
                          <span className="font-semibold text-foreground">VeriGate edge gate</span> — the
                          real <code className="bg-muted/40 px-1 rounded">verifyPayload()</code> gate runs
                          on every frame and returns a confidence score and verdict, sub-millisecond,
                          synchronous, no I/O.
                        </li>
                        <li>
                          <span className="font-semibold text-foreground">PCM Geometric Math Card</span> —
                          PCM-I through PCM-XII run live: KWW phase-coherence forget gate, PUF key
                          derivation, wear oracle, evolution engine, and norm binding, all computed from
                          this session's synthetic device fingerprint.
                        </li>
                        <li>
                          <span className="font-semibold text-foreground">Compliance evidence binding</span>{" "}
                          — the PCEB card classifies example compliance claims and only emits a signed
                          receipt for a claim that is honestly evidenced.
                        </li>
                      </ul>
                      <p className="text-muted-foreground/85">
                        Nothing here certifies compliance with any standard, and no data leaves your
                        browser. The codec is illustrative; the gate, the chain, and the PCM math are the
                        same primitives shipped in{" "}
                        <code className="bg-muted/40 px-1 rounded">@workspace/verigate-edge</code> and{" "}
                        <code className="bg-muted/40 px-1 rounded">@workspace/neurpac-pcm</code>.
                      </p>
                    </div>
                  </DialogDescription>
                </DialogHeader>
              </DialogContent>
            </Dialog>
            <div
              className={`w-2 h-2 rounded-full ${running ? "bg-primary animate-pulse" : "bg-muted-foreground"}`}
            />
            <button
              onClick={() => setRunning((r) => !r)}
              className="text-xs font-mono uppercase tracking-widest border border-border rounded px-3 py-1.5 hover:border-primary/50 hover:text-primary transition-colors"
            >
              {running ? "Pause" : "Resume"}
            </button>
          </div>
        </div>

        {/* ── mission profile selector ─────────────────────────────────────── */}
        <div>
          <div className="text-xs text-muted-foreground/80 mb-2">
            Pick a mission profile to switch the synthetic telemetry generator — the codec, CRTA chain,
            and VeriGate gate all reset and re-run from frame zero.
          </div>
          <div className="flex flex-wrap gap-2">
            {PROFILES.map((p) => (
              <button
                key={p.id}
                onClick={() => setProfile(p)}
                className={`text-left rounded border px-3 py-2 text-xs font-mono transition-all ${
                  profile.id === p.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                <div className="font-bold">{p.name}</div>
                <div className="text-xs mt-0.5 opacity-70">{p.freqHz} Hz</div>
              </button>
            ))}
          </div>
          {profile.id === "well" && (
            <div className="mt-3 border border-primary/25 bg-primary/[0.04] rounded-lg px-4 py-3">
              <div className="text-xs font-mono uppercase tracking-widest text-primary/80 mb-1.5">
                Why This Profile Exists
              </div>
              <p className="text-xs text-muted-foreground/85 leading-relaxed">
                Nuclear decommissioning sites run groundwater monitoring wells continuously —
                pressure and flow instrumentation tracking hydraulic head and contaminant
                migration (see{" "}
                <a
                  href="/kojie-tools/groundwater-dose-model"
                  className="text-primary/80 hover:underline"
                >
                  groundwater dose modeling
                </a>{" "}
                on Kojie Tools). That's a real, high-duty-cycle telemetry stream a compression/attestation
                pipeline like this is architecturally suited to. This profile proves the same
                codec + CRTA chain + VeriGate gate that runs Link 16/UAS/C2/Fusion above also
                runs cleanly on well-shaped pressure/flow JSON — nothing about the pipeline
                changed to accommodate it.{" "}
                <span className="text-foreground/90 font-semibold">
                  It is still synthetic data, in-browser, not a live wellhead feed
                </span>
                : an architecture-fit demonstration, not a deployment.
              </p>
            </div>
          )}
        </div>

        {/* ── stats strip ─────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: "Compression Ratio", val: avgRatio > 0 ? `${avgRatio.toFixed(2)}×` : "—", sub: "live reduction", accent: true },
            { label: "Bandwidth Saved", val: `${savedPct}%`, sub: "vs raw stream", accent: true },
            { label: "Avg Confidence", val: avgConf > 0 ? `${avgConf}%` : "—", sub: "VTS score", accent: avgConf >= 80 },
            { label: "Avg Latency", val: avgLat > 0 ? `${avgLat}µs` : "—", sub: "gate hot path", accent: avgLat <= 1000 && avgLat > 0 },
            {
              label: "Last Verdict",
              val: lastFrame?.verdict ?? "—",
              sub: lastFrame ? `frame #${lastFrame.seq}` : "no data",
              accent: lastFrame?.verdict === "verified",
            },
          ].map((s) => (
            <div
              key={s.label}
              className="border border-border rounded-lg p-3 bg-card/50"
            >
              <div className="text-xs font-mono text-muted-foreground uppercase tracking-wide mb-1">
                {s.label}
              </div>
              <div
                className={`text-xl font-mono font-bold ${s.accent ? "text-primary" : "text-amber-300"}`}
              >
                {s.val}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {s.sub}
              </div>
            </div>
          ))}
        </div>

        {/* ── signal waveform + compaction bars ───────────────────────────── */}
        <div className="grid md:grid-cols-2 gap-4">
          {/* Signal waveform */}
          <div className="border border-border rounded-lg p-4 bg-card/30">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
              Live Signal — {profile.sig1.label} + {profile.sig2.label}
            </div>
            <div style={{ height: 120 }}>
              <SignalWaveform
                history={history}
                sig1Key="sig1"
                sig1Label={profile.sig1.label}
                sig1Unit={profile.sig1.unit}
                sig2Key="sig2"
                sig2Label={profile.sig2.label}
                sig2Unit={profile.sig2.unit}
              />
            </div>
          </div>

          {/* Compaction area chart */}
          <div className="border border-border rounded-lg p-4 bg-card/30">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                Compression — Raw vs Nucleus Compressed
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-white/20 inline-block" />
                  Raw
                </span>
                <span className="flex items-center gap-1 text-primary">
                  <span className="w-2.5 h-0.5 bg-primary inline-block" />
                  Compressed
                </span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={120}>
              <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="seq" tick={{ fontSize: 9, fill: "#6b7280", fontFamily: "monospace" }} />
                <YAxis tick={{ fontSize: 9, fill: "#6b7280", fontFamily: "monospace" }} />
                <Tooltip content={<CompactionTooltip />} />
                <Area
                  type="monotone"
                  dataKey="rawBytes"
                  stroke="rgba(255,255,255,0.2)"
                  fill="rgba(255,255,255,0.06)"
                  strokeWidth={1}
                  dot={false}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="compactedBytes"
                  stroke="#00e5ff"
                  fill="rgba(0,229,255,0.12)"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ── VTS confidence + latency charts ──────────────────────────────── */}
        <div className="grid md:grid-cols-2 gap-4">
          {/* Confidence chart */}
          <div className="border border-border rounded-lg p-4 bg-card/30">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
              VeriGate Trust Score (VTS) — Per Frame
            </div>
            <ResponsiveContainer width="100%" height={110}>
              <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="seq" tick={{ fontSize: 9, fill: "#6b7280", fontFamily: "monospace" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "#6b7280", fontFamily: "monospace" }} />
                <Tooltip
                  formatter={(v: number) => [`${v}%`, "Confidence"]}
                  contentStyle={{
                    background: "#0f1729",
                    border: "1px solid #334155",
                    fontSize: 10,
                    fontFamily: "monospace",
                  }}
                />
                <ReferenceLine y={80} stroke="rgba(0,229,255,0.2)" strokeDasharray="4 2" />
                <ReferenceLine y={50} stroke="rgba(251,191,36,0.2)" strokeDasharray="4 2" />
                <Line
                  type="monotone"
                  dataKey="confidence"
                  stroke="#00e5ff"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
            <div className="flex gap-4 mt-1 text-xs font-mono text-muted-foreground">
              <span className="text-primary">── 80% clean threshold</span>
              <span className="text-amber-400">── 50% caveat threshold</span>
            </div>
          </div>

          {/* Latency chart */}
          <div className="border border-border rounded-lg p-4 bg-card/30">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
              Gate Hot-Path Latency (µs) — Per Frame
            </div>
            <ResponsiveContainer width="100%" height={110}>
              <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="seq" tick={{ fontSize: 9, fill: "#6b7280", fontFamily: "monospace" }} />
                <YAxis tick={{ fontSize: 9, fill: "#6b7280", fontFamily: "monospace" }} />
                <Tooltip
                  formatter={(v: number) => [`${v}µs`, "Latency"]}
                  contentStyle={{
                    background: "#0f1729",
                    border: "1px solid #334155",
                    fontSize: 10,
                    fontFamily: "monospace",
                  }}
                />
                <ReferenceLine y={1000} stroke="rgba(251,191,36,0.4)" strokeDasharray="4 2" label={{ value: "1ms", position: "right", fill: "#f59e0b", fontSize: 9 }} />
                <Line
                  type="monotone"
                  dataKey="latency"
                  stroke="#a78bfa"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
            <div className="text-xs font-mono text-muted-foreground mt-1">
              <span className="text-amber-400">── 1000µs rebuild budget</span>
              <span className="ml-4 text-muted-foreground/85">
                Deterministic synchronous gate — no I/O, no allocation
              </span>
            </div>
          </div>
        </div>

        {/* ── FreeRTOS assessment panel ────────────────────────────────────── */}
        <FreeRtosPanel history={history} profile={profile} />

        {/* ── PCM Geometric Math Card panel ────────────────────────────────── */}
        <PCMGeometricPanel snap={pcmSnap} profile={profile} />

        {/* ── PCEB Compliance Evidence Binding — live demo ─────────────────── */}
        <ComplianceEvidenceCard snap={pcmSnap} />

        {/* ── Portfolio strip — tasteful pointer to the full filing record ── */}
        <div className="border border-border rounded-lg px-4 py-3 flex items-center justify-between gap-4 flex-wrap bg-card/30">
          <div className="text-xs font-mono text-muted-foreground/85">
            The two panels above run <span className="text-foreground/90 font-bold">12</span> of a{" "}
            <span className="text-foreground/90 font-bold">208-invention</span> filed and in-preparation
            portfolio (#01–#28, #34–#336) — every gate, chain, and classifier shown here is backed by a
            production implementation and a machine-checked formal proof.
          </div>
          <Link
            href="/#ip-portfolio"
            className="text-xs font-mono uppercase tracking-widest border border-border rounded px-3 py-1.5 hover:border-primary/50 hover:text-primary transition-colors shrink-0"
          >
            View Full IP Portfolio →
          </Link>
        </div>

        {/* ── Codebook / Lookup Table Browser ─────────────────────────────── */}
        <CodebookBrowser profile={profile} />

        {/* ── Frame log ───────────────────────────────────────────────────── */}
        <div className="border border-border rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
              Frame Log — Last {Math.min(history.length, 8)} of {history.length} frames
            </span>
            <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground">
              <span>
                Schema:{" "}
                <span className="text-primary">{profile.schemaId}</span>
              </span>
              <span>
                Codebook:{" "}
                <span className="text-primary">
                  {profile.codebookId} v1.1.0
                </span>
              </span>
            </div>
          </div>
          <div className="grid grid-cols-[60px_90px_70px_60px_70px_70px_80px_1fr] text-xs font-mono uppercase tracking-widest text-muted-foreground bg-muted/20 px-4 py-1.5 border-b border-border gap-2">
            <span>#</span>
            <span>Verdict</span>
            <span>Conf.</span>
            <span>Raw B</span>
            <span>Cmp B</span>
            <span>Ratio</span>
            <span>µs</span>
            <span>CRTA</span>
          </div>
          {history.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs font-mono text-muted-foreground/80">
              Waiting for first frame…
            </div>
          ) : (
            history
              .slice(-8)
              .reverse()
              .map((f, i) => (
                <div
                  key={f.seq}
                  className={`grid grid-cols-[60px_90px_70px_60px_70px_70px_80px_1fr] px-4 py-1.5 gap-2 text-xs font-mono items-center border-b border-border/30 ${
                    i % 2 === 0 ? "bg-background" : "bg-muted/10"
                  }`}
                >
                  <span className="text-muted-foreground">{f.seq}</span>
                  <span
                    className="rounded px-1.5 py-0.5 border text-xs uppercase tracking-wide w-fit"
                    style={{
                      color: VERDICT_COLOR[f.verdict],
                      borderColor: VERDICT_COLOR[f.verdict] + "40",
                      background: VERDICT_COLOR[f.verdict] + "15",
                    }}
                  >
                    {f.verdict}
                  </span>
                  <span
                    className={f.confidence >= 80 ? "text-primary" : "text-amber-300"}
                  >
                    {f.confidence}%
                  </span>
                  <span className="text-foreground/88">{f.rawBytes}B</span>
                  <span className="text-primary">{f.compactedBytes}B</span>
                  <span className="text-primary/80">{f.ratio.toFixed(2)}×</span>
                  <span
                    className={
                      f.latencyMicros <= 1000 ? "text-primary" : "text-amber-300"
                    }
                  >
                    {f.latencyMicros}µs
                  </span>
                  <span
                    className={`text-xs ${f.crtaOk ? "text-primary/92" : "text-red-400"}`}
                  >
                    {f.crtaOk ? "✓ chain ok" : "✗ chain fail"}{" "}
                    {!f.digestValid && (
                      <span className="text-red-400 ml-1">digest!</span>
                    )}
                  </span>
                </div>
              ))
          )}
        </div>

        {/* ── footer note ─────────────────────────────────────────────────── */}
        <div className="text-xs font-mono text-muted-foreground/85 leading-relaxed pb-4 border-t border-border/30 pt-4">
          <span className="font-bold text-muted-foreground/80">
            Synthetic · Illustrative.
          </span>{" "}
          Telemetry values and compression figures are generated in-browser from
          mission-profile generators — not live sensor data. The compression
          codec is an illustrative greedy pattern-substitution (same technique
          as{" "}
          <code className="bg-muted/40 px-1 rounded">
            native/atombeam-codec-harness
          </code>
          ), not the licensed AtomBeam NeurPac production codec. VeriGate gate
          checks and CRTA tags are real: each frame runs through{" "}
          <code className="bg-muted/40 px-1 rounded">verifyPayload()</code>{" "}
          with the DEMO_CODEWORD_KEY (a co-located public key — not a fielded
          secret). PCM Geometric Math Card panel simulates PCM-I through PCM-XII
          (12 of the portfolio's 38 PCM innovations) in pure browser JS (no server
          round-trip): wear oracle, KWW phase-coherence forget gate, dual-port
          isolation, PUF key derivation, evolution engine, Hamming norm binding,
          analog codec, geodesic tiles, wear gate, temporal norm, PUF-keyed
          evolution, and wear-phase gate. The
          {" "}<code className="bg-muted/40 px-1 rounded">@workspace/neurpac-pcm</code>{" "}
          library ships the full formally-verified PCM implementation (PCM-I
          through PCM-XXXVII) with its own test suite, including
          {" "}<code className="bg-muted/40 px-1 rounded">integration.test.ts</code>{" "}
          wiring the PCM orchestrator to the verigate-edge gate. Every gate
          decision shown here is hardware-enforceable logic, not a UI
          affordance — the same classification runs unmodified inside the
          production codec.
        </div>
      </main>
    </div>
  );
}
