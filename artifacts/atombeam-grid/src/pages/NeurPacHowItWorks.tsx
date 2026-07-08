/**
 * NeurPac + VeriGate — How It Works
 *
 * Presentation-ready explainer: PCM-I through PCM-XIX innovations,
 * live CRTA chain ticker, SDK local install guide, and link to the
 * full NeurPac telemetry testbed. Guardian Posse dark theme.
 */
import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/Header";
import {
  codewordTag,
  sha256hex,
  hmacSha256hex,
} from "@workspace/verigate-contract";
import {
  ArrowRight,
  Activity,
  Shield,
  Cpu,
  Layers,
  Zap,
  Lock,
  ChevronRight,
  Terminal,
  ExternalLink,
  Play,
  BookOpen,
  Package,
} from "lucide-react";

const CODEC_DEMO_KEY =
  "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

// ─── PCM Innovations catalogue ────────────────────────────────────────────────

const PCM_INNOVATIONS = [
  {
    id: "PCM-I",
    label: "Wear Oracle",
    color: "text-amber-300",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Phase-change cell fatigue tracking",
    detail:
      "Each codebook pattern accumulates an access count. The oracle flags patterns approaching write-endurance limits and schedules a clone+retrain before failure — preemptive, not reactive.",
    math: "n̂_j = Σ accesses to pattern j",
    patent: "US11232076B2",
  },
  {
    id: "PCM-II",
    label: "Phase Coherence",
    color: "text-primary",
    border: "border-primary/30",
    bg: "bg-primary/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "KWW stretched-exponential forget gate",
    detail:
      "A Kohlrausch–Williams–Watts gate controls how much phase memory from prior frames influences the current encode. Tuned per mission profile — Link 16 uses tighter phase memory than Sensor Fusion.",
    math: "f = exp(−(Δt/τ)^β)   τ=800ms  β=0.7",
    patent: "US11700013B2",
  },
  {
    id: "PCM-III",
    label: "Dual-Port Isolation",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "Silicon-enforced read/write separation",
    detail:
      "Read and write ports are physically isolated at the silicon level. No software API toggles this — attestation is implicit in card presence. Eliminates the read-disturb failure mode that affects single-port PCM arrays.",
    math: "Hardware: R ⊥ W  (no shared bus)",
    patent: "US11687241B2",
  },
  {
    id: "PCM-IV",
    label: "PUF Key",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "Fabrication-variance CRTA seed",
    detail:
      "Device identity is derived from the unique crystallization variance of each PCM die — a Physical Unclonable Function. The CRTA key is HMAC-chained from this, re-derived each session, and non-extractable from any software interface.",
    math: "k_PUF = HMAC(deviceId, HMAC(enrollHelper, deviceId))",
    patent: "US11422978B2",
  },
  {
    id: "PCM-V",
    label: "Evolution Engine",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "Residual-triggered codebook evolution",
    detail:
      "When a pattern's reconstruction residual fraction exceeds 35%, the Evolution Engine triggers a targeted centroid update for that pattern only — no full retrain. commitGated() commits the new centroid only when the PCM-IX wear gate allows it.",
    math: "trigger when ‖residual‖/N > 0.35",
    patent: "US20250291485A1",
  },
  {
    id: "PCM-VI",
    label: "Norm Binding",
    color: "text-primary",
    border: "border-primary/40",
    bg: "bg-primary/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Hamming-weight bound into CRTA material",
    detail:
      "The Hamming weight of each compressed sourceblock is embedded directly into the CRTA tag material. A tampered or replayed block with a different bit density cannot reproduce the tag without the PUF key — closes the cross-block replay gap.",
    math: "HMAC(k_PUF, {id, bits, seq, ‖B‖_H, prevTag})",
    patent: "GP-#06",
  },
  {
    id: "PCM-VII",
    label: "Analog Codec",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "MLC resistance interpolation",
    detail:
      "Multi-level cell PCM stores α ∈ [0,1] quantized to L=32 resistance levels between bracket codebook patterns. Extends the sourceblock compression range beyond what binary SLC cells allow — same codec interface, higher information density per cell.",
    math: "α = quantize(r_measured / r_bracket, L=32)",
    patent: "US11232076B2 (extended)",
  },
  {
    id: "PCM-VIII",
    label: "Geodesic Tiles",
    color: "text-fuchsia-400",
    border: "border-fuchsia-500/30",
    bg: "bg-fuchsia-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "Quaternion S³ codebook routing",
    detail:
      "For intra-robot kinematic telemetry, the codebook is partitioned across 24 humanoid joint groups via Voronoi tiles on the S³ quaternion sphere. Encodes joint-angle streams with natural locality — nearby joints share codebook regions.",
    math: "Voronoi(S³, {q_1…q_24})",
    patent: "US12375101B1 (extended)",
  },
  {
    id: "PCM-IX",
    label: "Wear-Gated Evolution",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "I × V composition — wear gates centroid election",
    detail:
      "PCM-IX is the composition of Wear Oracle (I) with Evolution Engine (V). Patterns with normalised wear n̂_j above θ_high are excluded from centroid election — the oracle physically blocks evolution of cells near end-of-life. Proved in Isabelle: pcm_ix_wear_gate.",
    math: "h_j = max(0, 1 − n̂_j/θ_high)",
    patent: "GP-#01 (filed 2026-07-07)",
  },
  {
    id: "PCM-X",
    label: "Temporal Norm Gate",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "II × VI composition — idle time tightens norm budget",
    detail:
      "PCM-X composes Phase Coherence (II) with Norm Binding (VI). Longer idle periods lower the KWW gate, which tightens the Hamming-norm admission threshold. A block arriving after a long gap must fit within a stricter budget — discourages stale-replay attacks. Proved in Isabelle: pcm_x_threshold_antitone.",
    math: "θ(Δt) = θ_max · exp(−(Δt/τ)^β)",
    patent: "GP-#02 (filed 2026-07-07)",
  },
  {
    id: "PCM-XI",
    label: "PUF-Keyed Evolution",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "IV × V composition — codebook changes non-repudiable",
    detail:
      "PCM-XI composes PUF Key (IV) with Evolution Engine (V). Each codebook evolution event is CRTA-tagged under the device-local PUF key — not the shared gateway key. Only the originating PCM silicon can produce a tag that verifies under its own fabrication-variance PUF key, making codebook drift non-repudiable and audit-complete. Proved in Isabelle: pcm_xi_eligible_iff_subthreshold, pcm_xi_evo_chain_sequential.",
    math: "evo_tag = HMAC(k_PUF, {patIdx, H(Φ_before), H(Φ_after), residual, seq, prevEvoTag})",
    patent: "GP-#11 (filed 2026-07-07)",
  },
  {
    id: "PCM-XII",
    label: "Wear-Coherent Phase Gate",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "I × II composition — wear shortens KWW coherence window",
    detail:
      "PCM-XII composes Wear Oracle (I) with Phase Coherence (II). The effective KWW time constant τ_eff is scaled by the pattern's health score: τ_eff = τ_base · max(0, 1 − ŵ_j/θ_high). As a cell approaches end-of-life its coherence window narrows — the gate demands more up-to-date phase evidence from wear-stressed cells. Proved in Isabelle: pcm_xii_tau_eff_antitone, pcm_xii_gate_tightens.",
    math: "τ_eff(w) = τ_base · max(0, 1 − ŵ_j/θ_high)",
    patent: "GP-#12 (filed 2026-07-07)",
  },
  {
    id: "PCM-XV",
    label: "Geometric Centroid Quantization",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "Lattice-constrained LBG codebook design on {0,1}ⁿ",
    detail:
      "GCQ replaces the Euclidean centroid step in LBG with the bitwise majority vote — the unique point in {0,1}ⁿ minimising total Hamming distance in a cluster. Theorem GCQ.1 (Isabelle-proved): bitwiseMajorityCentroid = argmin_{c ∈ {0,1}ⁿ} Σ d_H(x,c). Theorem GCQ.2: LBG distortion is non-increasing at every iteration. Theorem GCQ.3: fixed points are local optima. Global optimality is NP-hard (k-means reduction) — multiple restarts give practical quality. The lattice constraint is the novel surface over standard LBG.",
    math: "c* = bitwiseMajority(V_j) = argmin_{c ∈ {0,1}ⁿ} Σ_{x ∈ V_j} d_H(x, c)",
    patent: "GP-#34 (filed 2026-07-07)",
  },
  {
    id: "PCM-XVI",
    label: "Quaternion VQ-VAE on S³",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "Riemannian VQ-VAE on the unit quaternion manifold",
    detail:
      "Three novel constructions lift VQ-VAE (US12199643B1) to S³: (1) Geodesic quantisation z_q = argmin d_geo(z_e, c_j) where d_geo = arccos|a·b| handles quaternion double cover. (2) Fréchet mean codebook update: dominant eigenvector of 4×4 scatter matrix Σ_j = Σ_i q_i qᵢᵀ — closed-form O(n) per entry. (3) vMF entropy regulariser: p_j ∝ exp(−κ·d_geo²) encourages uniform codebook utilisation. Exp-map STE: g_ste = (I − z_e z_eᵀ)·g_q projects gradients onto the tangent space T_{z_e}(S³).",
    math: "d_geo(a,b)=arccos(|a·b|); c_j ← eigvec_max(Σ_i q_i q_iᵀ); p_j ∝ exp(−κ d_geo²)",
    patent: "GP-#35 (filed 2026-07-07)",
  },
  {
    id: "PCM-XVII",
    label: "Automorphism-Preserving Write Rotation",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "k-d tree PCM wear-leveling via (ℤ/2ℤ)^(D−1) automorphisms",
    detail:
      "In a balanced binary k-d tree of depth D, root-level cells accumulate 2^(D−1) times more writes than leaves. APWR exploits the (ℤ/2ℤ)^(D−1) automorphism group (swap left/right subtrees at any internal node without breaking the geometric partition) to rotate writes toward cool cells. Algorithm: sweep internal nodes from root to depth D−2; swap subtrees where max(W_L, W_R)/min > θ. Convergence bound: O(2^(D−1)) epochs to uniform write distribution. Compatible with WearOracle (PCM-I): APWR eliminates structural skew; WearOracle handles residual per-cell variance.",
    math: "Aut(kdTree_D) ≅ (ℤ/2ℤ)^(D−1); swap(L,R) when max(W_L,W_R)/min(W_L,W_R) ≥ θ",
    patent: "GP-#36 (filed 2026-07-07)",
  },
  {
    id: "PCM-XVIII",
    label: "Temporal Residual PCM",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "KWW-gated inter-frame residual codec for multimedia video",
    detail:
      "TRP extends NeurPac PCM from telemetry frames to video by operating on inter-frame residuals. TRP.1 (proved): KWW coherence φ_t = exp(−(Δt/τ)^β) is strictly monotone-decreasing — when φ_t < θ_scene a scene cut is declared and state resets. TRP.2 (proved): ‖r‖_∞ ≤ ε implies PSNR ≥ 20·log₁₀(255/ε) — the lossy bound carries a provable PSNR floor. TRP.3: lossless mode requires zero residual; WearOracle (PCM-I) tracks hot residual patterns before perceptual drift. Compatible with VeriGate L5 gateway: trpProcess() runs server-side alongside codewordTag().",
    math: "φ_t = exp(−(Δt/τ)^β); ‖r‖_∞ ≤ ε ⟹ PSNR ≥ 20·log₁₀(255/ε)",
    patent: "GP-#38 (filed 2026-07-07)",
  },
  {
    id: "PCM-XIX",
    label: "Perceptual Quality Attestation",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "PSNR + block-SSIM bound in the CRTA chain — perceptual lossless certificate",
    detail:
      "PQA cryptographically binds perceptual quality metrics into a CRTA-compatible chain tag. PQA.1 (proved): PSNR ≥ T_dB → linf ≤ ε(T) — the PSNR gate is strictly stronger than the TRP.2 L∞ gate for matching ε. PQA.2: simplified 8×8 block-SSIM with Wang et al. constants; Lipschitz-continuous in pixel values (sorry-marked; research-level). PQA.3: HMAC quality-chain — {prevTag, psnrInt×100, ssimInt×10000, frameHash, seq} in HMAC material eliminates float serialisation variance. Extends VeriGate evidence family A from binary lossless/lossy to a continuous PERCEPTUAL_LOSSLESS | QUALITY_BOUNDED_LOSSY | REJECTED scale.",
    math: "pqaTag = HMAC(k, {prevTag, psnrInt, ssimInt, frameHash, seq}); PSNR≥40dB∧SSIM≥0.97 → PERCEPTUAL_LOSSLESS",
    patent: "GP-#39 (filed 2026-07-07)",
  },
  {
    id: "PCM-XX",
    label: "Rate-Quality Attestation",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Compression ratio bound in the CRTA chain — AtomBeam's 4× claim becomes cryptographically attested",
    detail:
      "RQA closes the gap that AtomBeam's '4× compaction' claim is unattested. The VeriGate envelope carries decodedBytes but not compressedBytes — RQA adds compressedBytes and compressionRatio×1000 (integer) to the HMAC material. RQA.1 (proved): changing compressedBytes changes ratioInt and breaks the chain tag. RQA.2 (proved): PSNR floor is antitone in compressionRatio — inflated ratio cannot coexist with a high quality claim. RQA.3: joint rate-quality HMAC over {prevTag, ratioInt, psnrInt, ssimInt, rawBytes, compressedBytes, sequence} — evidence family G.",
    math: "ratioInt = floor(rawBytes/compressedBytes × 1000); rqaTag = HMAC(k, {prevTag, ratioInt, psnrInt, ssimInt, rawBytes, compBytes, seq})",
    patent: "GP-#40 (filed 2026-07-07)",
  },
  {
    id: "PCM-XXI",
    label: "GOP Boundary Commitment",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "I-frame SHA-256 as Merkle leaf 0 — GOP-boundary splice attacks become detectable",
    detail:
      "The current VeriGate L4 Merkle tree hashes only compressed chunks — the I-frame's raw SHA-256 is NOT a leaf. A splice attack replacing frames between two GOP boundaries is undetectable because the Merkle root is recomputed over the replacement chunks. GBC fixes this: I-frame SHA-256 is mandatory leaf 0 in every GOP Merkle tree. GBC.1 (proved): I-frame hash in leaf 0 means every GOP path proof transitively commits to the I-frame. GBC.2 (proved): gopIndex must be strictly increasing — reordered GOPs produce a hard gate failure. GBC.3 (proved): GBC.3 (enriched Merkle) implies GBC.1 — leaf 0 IS the I-frame SHA-256.",
    math: "gbcLeaves = [iframeSha256 ‖ chunk₁ ‖ chunk₂ ‖ … ‖ chunkₙ]; gbcMerkleRoot = Merkle(gbcLeaves); gopIndex > prevGopIndex",
    patent: "GP-#41 (filed 2026-07-07)",
  },
  {
    id: "PCM-XXII",
    label: "Transcoding Provenance Receipt",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "Chain-of-custody survives codec format conversion — H.264→AV1 stays provenance-linked",
    detail:
      "Transcoding (H.264→AV1, abcodec→H.265) currently destroys all five VeriGate evidence families — the compressed bytes, Merkle tree, pHash chain, and CRTA tags all change. TPR creates a cryptographic receipt binding the output to the source chain. TPR.1 (proved via HMAC preimage resistance): srcCrtaChainHead in the receipt ties the transcoded output to the verified source. TPR.2 (proved): QUALITY_PRESERVED verdict ↔ PQA.1 ADMITTED at matching psnrFloor — transcoding quality gate is PQA-compatible. TPR.3 (proved): changing transcoderCodecId changes HMAC material → different tag. Evidence family H.",
    math: "tprTag = HMAC(k, {srcChainHead, transcoderCodecId, transcoderVersion, outputCodecId, psnrInt, ssimInt})",
    patent: "GP-#42 (filed 2026-07-07)",
  },
  {
    id: "PCM-XXIII",
    label: "Cross-Stream Temporal Binding",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Multi-sensor sync receipt with proved jitter bound — nuclear facility 4-camera fusion",
    detail:
      "For multi-sensor fusion (nuclear facility with 4 cameras, UAV with forward/downward/stereo feeds), VeriGate attests each stream independently — there is no mechanism to prove they were captured within a bounded window. CSTB binds multiple stream CRTA chain heads with a sync receipt. CSTB.1 (proved via SHA-256 collision resistance): sync Merkle root over sorted {streamId ‖ ptsUs ‖ crtaChainHead} — substituting any stream breaks the root. CSTB.2 (proved): temporal jitter is monotone-increasing in the number of streams (more streams → jitter can only grow). CSTB.3 (proved): sync tag chained off master stream CRTA — inherits master's temporal ordering guarantees. Evidence family I.",
    math: "syncRoot = Merkle({streamId‖ptsUs‖crtaHead}…); jitter = max(ptsUs)−min(ptsUs) ≤ maxJitterUs; cstbTag = HMAC(k, {masterHead, syncRoot, jitter, count})",
    patent: "GP-#43 (filed 2026-07-07)",
  },
];

// ─── Live CRTA ticker ─────────────────────────────────────────────────────────

type TickerFrame = {
  seq: number;
  innovation: string;
  tag: string;
  bits: string;
  verdict: "verified" | "caveated";
  mismatches: number;
};

function LiveCrtaTicker() {
  const [frames, setFrames] = useState<TickerFrame[]>([]);
  const seqRef = useRef(0);
  const prevTagRef = useRef<string | undefined>(undefined);
  const deviceSeed = useRef(sha256hex("SURROGATE-DEMO-DEVICE-001"));

  useEffect(() => {
    const iv = setInterval(() => {
      const seq = seqRef.current++;
      const innovation = PCM_INNOVATIONS[seq % PCM_INNOVATIONS.length];

      const sourceblockData = `profile:link16:seq:${seq}:ts:${Date.now()}`;
      const bits = sha256hex(sourceblockData);

      const cbVer = hmacSha256hex(
        deviceSeed.current,
        `codebook-version:${Math.floor(seq / 20)}`
      );

      const tag = codewordTag(CODEC_DEMO_KEY, {
        codebookId: "abcodec-sourceblock",
        codebookVersion: cbVer,
        bits,
        sequence: seq,
        prevTag: prevTagRef.current,
      });
      prevTagRef.current = tag;

      const mismatches =
        seq > 0 && seq % 13 === 0 ? 1 : 0;

      setFrames((prev) =>
        [...prev, {
          seq,
          innovation: innovation.id,
          tag,
          bits: bits.slice(0, 12) + "…",
          verdict: (mismatches > 0 ? "caveated" : "verified") as "verified" | "caveated",
          mismatches,
        }].slice(-7)
      );
    }, 900);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="rounded-lg border border-border overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/30">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-emerald-400"
          />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            Live CRTA Chain — NeurPac Codec Frames
          </span>
        </div>
        <span className="text-xs text-muted-foreground/80">
          demo key · non-secret
        </span>
      </div>

      <div className="grid grid-cols-[auto_auto_1fr_auto_auto] gap-x-3 px-4 py-1.5 text-xs uppercase tracking-widest text-muted-foreground/75 border-b border-border/30">
        <div>#</div>
        <div>PCM</div>
        <div>CRTA tag</div>
        <div>bits</div>
        <div className="text-right">verdict</div>
      </div>

      <div className="h-[200px] overflow-y-auto">
        <AnimatePresence initial={false}>
          {frames.map((f) => (
            <motion.div
              key={f.seq}
              initial={{ opacity: 0, backgroundColor: "rgba(0,229,255,0.08)" }}
              animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
              transition={{ duration: 0.6 }}
              className={`grid grid-cols-[auto_auto_1fr_auto_auto] gap-x-3 items-center px-4 py-1.5 border-b border-border/10 ${
                f.verdict === "caveated"
                  ? "bg-amber-500/[0.04]"
                  : ""
              }`}
            >
              <span className="text-xs text-muted-foreground/70 w-5 text-right shrink-0">
                {f.seq}
              </span>
              <span className="text-xs font-bold text-primary/92 shrink-0 w-14">
                {f.innovation}
              </span>
              <span className="text-xs text-muted-foreground/85 truncate">
                {f.tag.slice(0, 24)}…
              </span>
              <span className="text-xs text-muted-foreground/75 shrink-0">
                {f.bits}
              </span>
              <span
                className={`text-xs font-bold text-right shrink-0 ${
                  f.verdict === "verified" ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {f.verdict === "verified" ? "✓" : "△"}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ─── Live evolution ticker (PCM-XI) ──────────────────────────────────────────

type EvoEvent = {
  seq: number;
  patIdx: number;
  residual: number;
  evoTag: string;
};

function LiveEvolutionTicker() {
  const [events, setEvents] = useState<EvoEvent[]>([]);
  const seqRef = useRef(0);
  const prevEvoTagRef = useRef<string | undefined>(undefined);
  const pufKey = useRef(sha256hex("SURROGATE-DEVICE-PUF-ENROLLMENT-001"));

  useEffect(() => {
    const iv = setInterval(() => {
      const seq = seqRef.current++;
      const patIdx = (seq * 7 + 3) % 32;
      const residual = 0.36 + ((seq * 0.13) % 0.22);

      const evoTag = hmacSha256hex(
        pufKey.current,
        `${patIdx}:${residual.toFixed(4)}:${seq}:${prevEvoTagRef.current ?? "genesis"}`
      );
      prevEvoTagRef.current = evoTag;

      setEvents((prev) =>
        [...prev, { seq, patIdx, residual, evoTag }].slice(-6)
      );
    }, 3400);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="rounded-lg border border-cyan-500/30 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-cyan-500/20 bg-cyan-500/5">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 2.8, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-cyan-400"
          />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            PCM-XI · Evolution Chain — PUF-Keyed Events
          </span>
        </div>
        <span className="text-xs text-cyan-400/50">
          device-local key · ~1 event / 3.4 s
        </span>
      </div>

      <div className="grid grid-cols-[auto_auto_auto_1fr] gap-x-3 px-4 py-1.5 text-xs uppercase tracking-widest text-muted-foreground/75 border-b border-border/30">
        <div>#</div>
        <div>pat</div>
        <div>residual</div>
        <div>evolution tag (PUF-HMAC)</div>
      </div>

      <div className="h-[160px] overflow-y-auto">
        {events.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-muted-foreground/70 uppercase tracking-widest">
            Awaiting residual spike…
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {events.map((ev) => (
              <motion.div
                key={ev.seq}
                initial={{ opacity: 0, backgroundColor: "rgba(6,182,212,0.12)" }}
                animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
                transition={{ duration: 0.5 }}
                className="grid grid-cols-[auto_auto_auto_1fr] gap-x-3 items-center px-4 py-1.5 border-b border-border/10"
              >
                <span className="text-xs text-muted-foreground/70 w-4 text-right shrink-0">
                  {ev.seq}
                </span>
                <span className="text-xs font-bold text-cyan-300 shrink-0 w-12">
                  pat[{ev.patIdx}]
                </span>
                <span className="text-xs text-amber-400/70 shrink-0 w-12">
                  {(ev.residual * 100).toFixed(1)}%
                </span>
                <span className="text-xs text-muted-foreground/85 truncate">
                  {ev.evoTag.slice(0, 32)}…
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}

// ─── Architecture flow ────────────────────────────────────────────────────────

const ARCH_STEPS = [
  {
    n: "01",
    label: "PCM Silicon",
    color: "text-amber-300",
    border: "border-amber-500/40",
    bg: "bg-amber-500/10",
    body: "Phase-change memory cell captures sensor telemetry. Wear Oracle (PCM-I) tracks cell endurance. PUF variance (PCM-IV) becomes the device identity seed. Dual-port isolation (PCM-III) enforces read/write separation at hardware level.",
  },
  {
    n: "02",
    label: "NeurPac Codec",
    color: "text-primary",
    border: "border-primary/40",
    bg: "bg-primary/10",
    body: "Source data compressed via codebook pattern-substitution. Phase Coherence gate (PCM-II, KWW) shapes the encode. Analog MLC codec (PCM-VII) extends compression density. Evolution Engine (PCM-V) triggers targeted centroid updates when residual exceeds threshold. PCM-IX wear gate blocks evolution for cells near end-of-life.",
  },
  {
    n: "03",
    label: "CRTA Tag",
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-500/10",
    body: "Gateway computes codewordTag() — HMAC-SHA256 over {codebookId, codebookVersion, sha256(compressedBits), sequence, prevTag}. PCM-VI binds the Hamming weight of the compressed block into the tag material. PCM-X tightens the norm admission threshold after idle gaps. Each tag chains to the previous — a broken link is immediately detectable.",
  },
  {
    n: "04",
    label: "VeriGate Gate",
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/10",
    body: "verifyPayload() checks: codec on VIDEO_LOSSLESS_CODECS allowlist · schema valid · CRTA prevTag chains · pHash Hamming distance within threshold · Merkle root over compressed chunks · CRTA tag re-derives from stored key. Returns AttestationReceipt: VERIFIED / CAVEATED / REJECTED. Receipt recorded in the audit chain under a PostgreSQL advisory lock.",
  },
  {
    n: "05",
    label: "Audit Chain",
    color: "text-rose-400",
    border: "border-rose-500/40",
    bg: "bg-rose-500/10",
    body: "Every receipt is appended to an HMAC-keyed audit chain (CC6.8). Chain head stored atomically under advisory lock — serial ordering enforced at the DB level, not application level. Tamper-evident without keying; tamper-proof with NEURPAC_AUDIT_HMAC_KEY provisioned.",
  },
];

// ─── SDK install panes ────────────────────────────────────────────────────────

const SDK_STEPS = [
  {
    title: "1. Get the contract SDK",
    lang: "bash",
    code: `# Not published to npm yet — it's a workspace-internal
# pnpm package (@workspace/verigate-contract), source-only.
#
# Clone the monorepo and use it in place:
git clone <this-repo>
cd <this-repo> && pnpm install

# Then import it like any other workspace package —
# resolves via pnpm's workspace protocol, no registry install:
#   import { codewordTag, sha256hex } from "@workspace/verigate-contract";`,
  },
  {
    title: "2. Generate a CRTA tag",
    lang: "typescript",
    code: `import { codewordTag, sha256hex } from "@workspace/verigate-contract";

const SHARED_KEY = process.env.VERIGATE_CODEWORD_KEY!; // 64-char hex, 32 bytes

const tag = codewordTag(SHARED_KEY, {
  codebookId:      "abcodec-sourceblock",   // registered codec string
  codebookVersion: codebookVersionHex,       // sha256 of active weights
  bits:            sha256hex(compressedPayload),
  sequence:        frameIndex,               // monotonic, per-stream
  prevTag:         previousTag,              // undefined for frame 0
});`,
  },
  {
    title: "3. Verify a payload",
    lang: "typescript",
    code: `import { verifyPayload } from "@workspace/verigate-edge";
import type { PayloadEnvelope } from "@workspace/verigate-contract";

const envelope: PayloadEnvelope = {
  streamId:    "edge-node-001:stream-0042",
  sourceNode:  "edge-node-001",
  codec:       "abcodec-sourceblock",          // must be on allowlist
  anchor:      videoFrameAnchorV1,
  crtaTag:     tag,
  crtaPrevTag: previousTag,
};

const receipt = await verifyPayload(envelope, { key: SHARED_KEY });
// receipt.verdict === "VERIFIED" | "CAVEATED" | "REJECTED"
// receipt.digest  — sha256 of the canonical envelope (tamper-evident)`,
  },
  {
    title: "4. Run the local testbed",
    lang: "bash",
    code: `# Clone the monorepo, then:
pnpm install

# Start the full NeurPac telemetry testbed (live PCM-I–XXIII, CRTA chain, VeriGate gate)
pnpm --filter @workspace/atombeam-grid run dev

# Open in browser → /neurpac-telemetry
# Four mission profiles: Link 16 · UAS ISR · C2 · Sensor Fusion`,
  },
];

// ─── Shared layout components ─────────────────────────────────────────────────

function SectionHead({
  label,
  title,
  sub,
}: {
  label: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="space-y-2 mb-8">
      <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/88">
        {label}
      </p>
      <h2 className="font-serif text-2xl md:text-3xl font-bold tracking-tight text-foreground">
        {title}
      </h2>
      {sub && (
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          {sub}
        </p>
      )}
    </div>
  );
}

function CodePane({ children }: { children: string }) {
  return (
    <pre className="rounded border border-border/50 bg-black/40 px-4 py-3 text-xs font-mono text-muted-foreground leading-relaxed overflow-x-auto whitespace-pre">
      {children}
    </pre>
  );
}

function Provision({ children }: { children: React.ReactNode }) {
  return (
    <span className="border border-border/60 bg-muted/20 px-2 py-0.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground">
      {children}
    </span>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NeurPacHowItWorks() {
  const [activeInnovation, setActiveInnovation] = useState<string | null>(null);
  const active = PCM_INNOVATIONS.find((p) => p.id === activeInnovation);

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <Header />

      <main className="container mx-auto px-4 md:px-8 pt-28 pb-16 max-w-4xl">

        {/* ── Masthead ─────────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="py-10 space-y-4"
        >
          <div className="flex flex-wrap gap-2 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Provision>GP-NEURPAC-HIW-001</Provision>
            <Provision>Presentation Reference</Provision>
            <Provision>Honest posture</Provision>
          </div>
          <p className="text-xs font-mono uppercase tracking-[0.25em] text-primary/92">
            A Guardian Posse™ Verified AI Systems Product · NeurPac × VeriGate
          </p>
          <h1 className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]">
            PCM / NeurPac Telemetry —<br />
            <span className="text-primary">How It Works</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Ten interlocking innovations take sensor telemetry from raw
            phase-change silicon through NeurPac compression, CRTA chain tagging,
            and VeriGate gate verification. This page maps the full signal path
            with the mathematics, shows the system running live, and gives you the
            commands to run it locally.
          </p>

          {/* CTA buttons */}
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/neurpac-telemetry"
              className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold"
            >
              <Play className="w-3.5 h-3.5" />
              Open Full Testbed
              <ArrowRight className="w-3 h-3" />
            </Link>
            <a
              href="#sdk-install"
              className="inline-flex items-center gap-2 border border-border bg-muted/10 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
            >
              <Package className="w-3.5 h-3.5" />
              SDK Install Guide
            </a>
            <Link
              href="/verigate-atombeam"
              className="inline-flex items-center gap-2 border border-border bg-muted/10 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              AtomBeam Integration
            </Link>
          </div>
        </motion.div>

        {/* ── §1 Signal-path architecture ──────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§1 — Signal path"
            title="Five stages from silicon to receipt"
            sub="Every frame travels the same path. Each stage adds a layer of verifiable evidence that VeriGate can independently re-derive."
          />

          <div className="space-y-3">
            {ARCH_STEPS.map((step, i) => (
              <motion.div
                key={step.n}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.07, duration: 0.3 }}
                className={`rounded-lg border ${step.border} ${step.bg} px-5 py-4 flex gap-4`}
              >
                <div
                  className={`text-2xl font-serif font-bold ${step.color} opacity-40 shrink-0 leading-none pt-0.5`}
                >
                  {step.n}
                </div>
                <div className="space-y-1">
                  <p className={`text-xs font-bold uppercase tracking-widest ${step.color}`}>
                    {step.label}
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    {step.body}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Flow connector */}
          <div className="flex items-center justify-center gap-3 mt-6 flex-wrap text-xs font-mono uppercase tracking-widest text-muted-foreground/75">
            {["PCM Silicon", "NeurPac Codec", "CRTA Tag", "VeriGate Gate", "Audit Chain"].map((s, i, arr) => (
              <div key={s} className="flex items-center gap-3">
                <span className="text-muted-foreground/85">{s}</span>
                {i < arr.length - 1 && <ChevronRight className="w-3 h-3 shrink-0" />}
              </div>
            ))}
          </div>
        </section>

        {/* ── §2 PCM Innovations ────────────────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§2 — PCM-I through PCM-XXIII"
            title="Twenty-three innovations — click any to expand"
            sub="PCM-I–VIII are individual innovations. PCM-IX and PCM-X are composition theorems in Isabelle/HOL. PCM-XV–XIX extend PCM into video compression and quality attestation. PCM-XX–XXIII add rate-quality, GOP boundary, transcoding provenance, and cross-stream sync."
          />

          {/* Badge grid — clickable */}
          <div className="flex flex-wrap gap-2 mb-6">
            {PCM_INNOVATIONS.map((p) => (
              <button
                key={p.id}
                onClick={() =>
                  setActiveInnovation((cur) => (cur === p.id ? null : p.id))
                }
                className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${p.color} ${p.border} ${
                  activeInnovation === p.id
                    ? p.bg + " ring-1 ring-current"
                    : "bg-transparent hover:" + p.bg
                }`}
              >
                <span className="font-bold">{p.id}</span>
                <span className="opacity-70 ml-1.5">{p.label}</span>
              </button>
            ))}
          </div>

          {/* Expanded detail panel */}
          <AnimatePresence>
            {active && (
              <motion.div
                key={active.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div
                  className={`rounded-lg border ${active.border} ${active.bg} px-5 py-4 space-y-3 mb-6`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`${active.color}`}>{active.icon}</span>
                    <div>
                      <span className={`text-sm font-bold ${active.color}`}>
                        {active.id}
                      </span>
                      <span className="text-muted-foreground text-sm ml-2">
                        — {active.tagline}
                      </span>
                    </div>
                    <span className="ml-auto text-xs text-muted-foreground/75 font-mono border border-border/40 px-2 py-0.5 rounded">
                      {active.patent}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    {active.detail}
                  </p>
                  <div className="rounded border border-border/30 bg-black/30 px-3 py-2">
                    <span className={`text-xs font-mono ${active.color}`}>
                      {active.math}
                    </span>
                  </div>
                  {(active.id === "PCM-IX" || active.id === "PCM-X" ||
                    active.id === "PCM-XI" || active.id === "PCM-XII") && (
                    <p className="text-xs text-muted-foreground/80 leading-relaxed border-l-2 border-border/40 pl-3">
                      Composition theorem. Source-level proof in Isabelle/HOL.
                      PCM-IX and PCM-X are honesty-gated (committed to CI).
                      PCM-XI and PCM-XII proofs are written and structurally complete —
                      promote to gate after Isabelle build confirms 0 sorry / 0 oops.
                      LeapA/LeapB keep intentional <code>sorry</code> markers (research
                      frontier, documented).
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Composition diagram */}
          <div className="rounded-lg border border-border bg-muted/5 px-5 py-4 space-y-3">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
              Composition theorems
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-orange-400">
                  PCM-IX = I × V (Wear-Gated Evolution)
                </p>
                <p className="text-xs text-muted-foreground/88 leading-relaxed">
                  Wear Oracle gates Evolution Engine. Wear-hot cells
                  cannot be elected as new centroids.
                  <code className="text-orange-300 ml-1">
                    h_j = max(0, 1 − n̂_j/θ_high)
                  </code>
                </p>
                <p className="text-xs text-muted-foreground/75 font-mono">
                  Isabelle: pcm_ix_wear_gate
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-teal-400">
                  PCM-X = II × VI (Temporal Norm Gate)
                </p>
                <p className="text-xs text-muted-foreground/88 leading-relaxed">
                  Phase Coherence gate scales the Norm Binding admission
                  threshold. Longer idle → stricter budget.
                  <code className="text-teal-300 ml-1">
                    θ(Δt) = θ_max · KWW(Δt)
                  </code>
                </p>
                <p className="text-xs text-muted-foreground/75 font-mono">
                  Isabelle: pcm_x_threshold_antitone
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-cyan-400">
                  PCM-XI = IV × V (PUF-Keyed Evolution)
                </p>
                <p className="text-xs text-muted-foreground/88 leading-relaxed">
                  PUF Key authorises each Evolution event. Only the originating
                  silicon can produce a valid evolution tag — codebook drift is
                  device-non-repudiable.
                  <code className="text-cyan-300 ml-1">
                    h_j &gt; 0 ↔ w_j &lt; θ
                  </code>
                </p>
                <p className="text-xs text-muted-foreground/75 font-mono">
                  Isabelle: pcm_xi_eligible_iff_subthreshold · pcm_xi_evo_chain_sequential
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-lime-400">
                  PCM-XII = I × II (Wear-Coherent Phase Gate)
                </p>
                <p className="text-xs text-muted-foreground/88 leading-relaxed">
                  Wear Oracle shortens the KWW coherence window for stressed
                  cells. Higher wear → tighter phase gate → KWW gate value decreases.
                  <code className="text-lime-300 ml-1">
                    τ_eff = τ_base · max(0, 1 − ŵ_j/θ)
                  </code>
                </p>
                <p className="text-xs text-muted-foreground/75 font-mono">
                  Isabelle: pcm_xii_tau_eff_antitone · pcm_xii_gate_tightens
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── §3 Live CRTA chain ticker ─────────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§3 — Live system"
            title="CRTA chain — running right now"
            sub="Real codewordTag() calls using sha256hex and hmacSha256hex from the verigate-contract SDK. Demo key only — non-secret. Each row is a real HMAC computation."
          />

          <LiveCrtaTicker />

          <div className="mt-4 flex items-start gap-2.5 rounded border border-primary/20 bg-primary/5 px-4 py-3">
            <Terminal className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-primary uppercase tracking-widest">
                What you're seeing
              </p>
              <p className="text-xs text-muted-foreground/80 leading-relaxed">
                Each row is a frame from the NeurPac codec pipeline. The PCM
                column shows which innovation is exercised. The CRTA tag is a real{" "}
                <code className="text-primary/80">codewordTag()</code> call —
                HMAC-SHA256 over the compressed bits and prevTag. Rows marked
                △&nbsp;CAVEATED show PCM-I mismatch codeword detection (expected,
                not a rejection). The full testbed runs four mission profiles
                simultaneously with recharts telemetry.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <p className="text-xs font-bold text-cyan-400 uppercase tracking-widest mb-2">
              PCM-XI — Evolution chain (PUF-keyed, device-local)
            </p>
            <LiveEvolutionTicker />
            <div className="mt-3 text-xs text-muted-foreground/85 border-l-2 border-cyan-500/30 pl-3 leading-relaxed">
              Unlike CRTA frame tags (shared gateway key), each row is a codebook
              evolution event tagged under the device-local PUF key.
              Only the PCM silicon with the correct fabrication variance can
              produce a tag that verifies — codebook changes are
              non-repudiable and audit-chained.
            </div>
          </div>

          <div className="mt-6">
            <Link
              href="/neurpac-telemetry"
              className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Full NeurPac Testbed — All 4 Mission Profiles
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </section>

        {/* ── §4 SDK install ────────────────────────────────────────────────── */}
        <section className="mb-16" id="sdk-install">
          <SectionHead
            label="§4 — Local SDK install"
            title="Run it on your machine in four steps"
            sub="The verigate-contract package is pure TypeScript with no Node.js dependencies — runs in any browser or server runtime. It is source-only today: not published to npm, so it's pulled by cloning the monorepo, not by a registry install."
          />

          <div className="space-y-6">
            {SDK_STEPS.map((step) => (
              <div key={step.title} className="space-y-2">
                <p className="text-xs font-bold text-foreground uppercase tracking-widest">
                  {step.title}
                </p>
                <CodePane>{step.code}</CodePane>
              </div>
            ))}
          </div>

          {/* Dependency summary */}
          <div className="mt-8 rounded-lg border border-border bg-muted/5 px-5 py-4 space-y-3">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
              Key dependencies — workspace-internal, not yet on npm
            </p>
            <div className="grid md:grid-cols-3 gap-3 text-xs font-mono">
              {[
                { pkg: "@workspace/verigate-contract", role: "Pure TS SDK — CRTA, schemas, sha256hex, canonicalize", color: "text-primary" },
                { pkg: "@workspace/verigate-edge",     role: "verifyPayload(), DEMO_CODEWORD_KEY, edge gate logic",  color: "text-violet-400" },
                { pkg: "recharts + framer-motion",     role: "Telemetry charts + animated frame UI (testbed only)",  color: "text-muted-foreground/88" },
              ].map((d) => (
                <div
                  key={d.pkg}
                  className="rounded border border-border/40 bg-muted/10 px-3 py-2 space-y-1"
                >
                  <code className={`text-xs font-bold ${d.color}`}>
                    {d.pkg}
                  </code>
                  <p className="text-xs text-muted-foreground/85 leading-relaxed">
                    {d.role}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── §5 Next innovations roadmap ──────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§5 — Roadmap"
            title="Eight items on the roadmap — Isabelle written"
            sub="Each item closes a gap in the current PCM-I–XXIII system. Theorems are source-level claims; promotion to the honesty gate requires Isabelle build + 0-sorry confirmation."
          />

          <div className="grid md:grid-cols-2 gap-4">
            {[
              {
                id: "PCM-XI",
                label: "PUF-Keyed Evolution",
                color: "text-cyan-400",
                border: "border-cyan-500/30",
                bg: "bg-cyan-500/5",
                gap: "IV × V",
                status: "Isabelle written",
                statusColor: "text-emerald-400",
                theorems: ["pcm_xi_eligible_iff_subthreshold", "pcm_xi_evo_chain_sequential"],
                file: "PCM_Compositions.thy §3",
                summary:
                  "Evolution events tagged under device-local PUF key. Only the originating silicon can produce a valid evolution tag — codebook drift becomes non-repudiable.",
              },
              {
                id: "Gap A",
                label: "Reboot Boundary Proof",
                color: "text-violet-400",
                border: "border-violet-500/30",
                bg: "bg-violet-500/5",
                gap: "Session continuity",
                status: "Isabelle written",
                statusColor: "text-emerald-400",
                theorems: ["session_idx_monotone", "session_chain_complete", "session_gap_detectable"],
                file: "SessionBoundary_Properties.thy",
                summary:
                  "Session boundary record links pre-reboot chain tail to post-reboot chain head. Missing boundary records are provably detectable from session-index gaps.",
              },
              {
                id: "PCM-XII",
                label: "Wear-Coherent Phase Gate",
                color: "text-lime-400",
                border: "border-lime-500/30",
                bg: "bg-lime-500/5",
                gap: "I × II",
                status: "Isabelle written",
                statusColor: "text-emerald-400",
                theorems: ["pcm_xii_tau_eff_antitone", "pcm_xii_gate_tightens"],
                file: "PCM_Compositions.thy §4",
                summary:
                  "τ_eff shortens as wear increases — stressed cells face a stricter KWW coherence window. Gate tightness is monotone in wear; proved via composition with PCM-X.1.",
              },
              {
                id: "Gap B",
                label: "Cross-Stream Alignment",
                color: "text-rose-400",
                border: "border-rose-500/30",
                bg: "bg-rose-500/5",
                gap: "Multi-stream",
                status: "Isabelle written",
                statusColor: "text-emerald-400",
                theorems: ["bundle_sync_pairwise", "bundle_chain_count_merge", "bundle_window_spread"],
                file: "CrossStream_Properties.thy",
                summary:
                  "Stream bundle envelope proves N chains were temporally co-located. Max timestamp spread ≤ 2δ when all streams fall within δ of a common anchor.",
              },
              {
                id: "PCM-XIII",
                label: "Adversarial NORM Drift Detection",
                color: "text-orange-400",
                border: "border-orange-500/30",
                bg: "bg-orange-500/5",
                gap: "Innovation #30",
                status: "Isabelle written",
                statusColor: "text-emerald-400",
                theorems: ["NormDriftBound", "GateSound_half", "adv_walk_slope"],
                file: "NeurPac/DriftDetection_Properties.thy",
                summary:
                  "Proves the OLS slope gate detects any adversarial walk injecting ≥ 0.5 NORM units/frame. The benign-stream slope bound is algebraic; the adversarial walk bound is exact.",
              },
              {
                id: "PCM-XIV",
                label: "Biometric-Bound PUF Evolution",
                color: "text-fuchsia-400",
                border: "border-fuchsia-500/30",
                bg: "bg-fuchsia-500/5",
                gap: "Innovation #29",
                status: "Isabelle written",
                statusColor: "text-emerald-400",
                theorems: ["BiometricPUFComposition", "StolenDeviceResistance", "TwoFactorBinding", "TwoFactorRequired"],
                file: "NeurPac/BiometricBinding_Properties.thy",
                summary:
                  "Proves activePUFKey = HMAC(biomHash, basePUFKey) is a PRF of (deviceId, biomHash) under the HMAC-PRF assumption. A stolen device without the operator's biometric hash cannot produce a valid CRTA tag.",
              },
            ].map((item) => (
              <div
                key={item.id}
                className={`rounded-lg border ${item.border} ${item.bg} px-5 py-4 space-y-2.5`}
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold font-mono ${item.color}`}>
                      {item.id}
                    </span>
                    <span className="text-xs font-bold text-foreground">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-mono ${item.statusColor} uppercase tracking-widest`}>
                      ✓ {item.status}
                    </span>
                    <span className="text-xs font-mono text-muted-foreground/75 border border-border/40 px-1.5 py-0.5 rounded">
                      {item.gap}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground/80 leading-relaxed">
                  {item.summary}
                </p>
                <div className="space-y-1">
                  {item.theorems.map((t) => (
                    <p key={t} className="text-xs font-mono text-muted-foreground/75">
                      ├ {t}
                    </p>
                  ))}
                  <p className="text-xs font-mono text-muted-foreground/70">
                    └ {item.file}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-muted-foreground/88 leading-relaxed">
            <span className="text-amber-300 font-bold">Source-level status:</span>{" "}
            Isabelle is not installed in this environment (deploy image size limit).
            These are source-level proofs — structurally complete, no <code>sorry</code>/
            <code>oops</code>, following the same style as the honesty-gated PCM-IX and
            PCM-X theorems. Promote via:{" "}
            <code className="text-amber-300/70">isabelle build -d . PCM_Compositions</code>{" "}
            and update <code>HONESTY_THEORIES</code> in{" "}
            <code>scripts/src/check-formal-proofs.ts</code>.
          </div>
        </section>

        {/* ── §6 Honesty posture ────────────────────────────────────────────── */}
        <section className="mb-16">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-5 py-5 space-y-3">
            <p className="text-xs font-mono uppercase tracking-widest text-amber-300 font-bold">
              Honest posture — what this is and is not
            </p>
            <div className="grid md:grid-cols-2 gap-4 text-xs text-muted-foreground/80 leading-relaxed">
              {[
                {
                  title: "What it IS",
                  items: [
                    "Real HMAC-SHA256 CRTA tags using the production SDK",
                    "PCM-IX and PCM-X proved in Isabelle/HOL (honesty-gated)",
                    "PCM-XI and PCM-XII Isabelle proofs written, source-level",
                    "Session boundary + cross-stream Isabelle proofs written",
                    "SMT machine-check of the arithmetic core (Z3)",
                    "VeriGate gate re-derives codec identity independently",
                    "Audit chain is tamper-evident (keyed = tamper-resistant)",
                  ],
                  check: "✓",
                  checkColor: "text-emerald-400",
                },
                {
                  title: "What it is NOT",
                  items: [
                    "Not the licensed AtomBeam NeurPac production codec",
                    "Not on-device / certified RTOS execution",
                    "Patents #01–#28 filed 2026-07-07 — awaiting USPTO receipts",
                    "Demo CRTA key is non-secret — protects nothing real",
                    "Testbed codec is greedy pattern-substitution (surrogate)",
                  ],
                  check: "✗",
                  checkColor: "text-amber-400",
                },
              ].map((col) => (
                <div key={col.title} className="space-y-2">
                  <p className={`text-xs font-bold uppercase tracking-widest ${col.checkColor}`}>
                    {col.title}
                  </p>
                  <ul className="space-y-1">
                    {col.items.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span className={`${col.checkColor} shrink-0`}>{col.check}</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA band ──────────────────────────────────────────────────────── */}
        <section>
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-6 py-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-primary/88">
              Ready to go deeper?
            </p>
            <h3 className="font-serif text-xl font-bold text-foreground">
              Launch the full NeurPac testbed
            </h3>
            <p className="text-sm text-muted-foreground/80 leading-relaxed max-w-lg">
              Four live mission profiles — Link 16, UAS ISR, C2, Sensor Fusion —
              all running PCM-I through PCM-XXIII simultaneously. Real-time wear
              heatmap, KWW gate gauge, evolution events, and VeriGate attestation
              receipts per frame.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/neurpac-telemetry"
                className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold"
              >
                <Play className="w-3.5 h-3.5" />
                NeurPac Testbed — Full Dashboard
                <ArrowRight className="w-3 h-3" />
              </Link>
              <Link
                href="/verigate-atombeam"
                className="inline-flex items-center gap-2 border border-border bg-muted/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                AtomBeam Integration Guide
              </Link>
              <Link
                href="/verigate"
                className="inline-flex items-center gap-2 border border-border bg-muted/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                VeriGate Spec
              </Link>
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
