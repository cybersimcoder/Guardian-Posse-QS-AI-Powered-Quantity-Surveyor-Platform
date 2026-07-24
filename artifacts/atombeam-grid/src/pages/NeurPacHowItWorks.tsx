/**
 * Nucleus + VeriGate — How It Works
 *
 * Presentation-ready explainer: PCM-I through PCM-XL innovations,
 * live CRTA chain ticker, SDK local install guide, and link to the
 * full Nucleus telemetry testbed. Guardian Posse dark theme.
 */
import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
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
  BookCheck,
  Timer,
  AlertTriangle,
  Anchor,
  Clock,
  GitMerge,
  X,
  Network,
  Download,
} from "lucide-react";
import { AiGovRadialSvg, AI_GOV_FAMILIES } from "@/pages/AiGovGraphicC";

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
    math: "CRTA tag binds block identity, Hamming weight, sequence, and prior tag under PUF key — field layout patent-pending (GP-#06)",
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
    math: "Wear-health gate: eligibility score from 1 → 0 as cell wear approaches end-of-life — exact formula patent-pending (GP-#01)",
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
    math: "KWW coherence modulates norm admission threshold — longer idle tightens the budget; exact composition patent-pending (GP-#02)",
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
    math: "Evolution tag binds codebook-before, codebook-after, residual, and chain sequence under PUF key — field layout patent-pending (GP-#11)",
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
    math: "Effective coherence window shrinks proportionally as cell wear approaches threshold — exact scaling patent-pending (GP-#12)",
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
      "GCQ replaces the Euclidean centroid step in LBG with a lattice-constrained centroid optimised for Hamming distance — the unique binary-vector centroid that minimises total cluster distortion. Isabelle proved three convergence theorems: distortion is non-increasing at every iteration, fixed points are local optima, and the centroid is optimal within its cluster. Global optimality is NP-hard (k-means reduction); multiple restarts give practical quality. The lattice constraint is the novel surface over standard LBG.",
    math: "Bitwise majority over each cluster is the unique Hamming-distance minimiser in {0,1}ⁿ — exact construction patent-pending (GP-#34)",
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
      "Three novel constructions lift VQ-VAE (US12199643B1) to S³: (1) Geodesic quantisation using the quaternion manifold's natural distance metric, correctly handling the unit sphere's double-cover. (2) Fréchet-mean codebook update — closed-form O(n) per entry, respecting the Riemannian geometry of S³. (3) vMF entropy regulariser that encourages uniform codebook utilisation without Euclidean assumptions. Exact constructions and gradient projection method patent-pending (GP-#35).",
    math: "Geodesic quantisation + Fréchet-mean centroid update + vMF entropy regulariser on S³ — exact constructions patent-pending (GP-#35)",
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
      "In a balanced binary k-d tree of depth D, root-level cells accumulate 2^(D−1) times more writes than leaves. APWR exploits the (ℤ/2ℤ)^(D−1) automorphism group of the k-d tree — swapping left/right subtrees at any internal node is a valid geometric automorphism — to rotate write pressure toward cooler cells. The swap trigger condition and convergence bound are patent-pending (GP-#36). Compatible with WearOracle (PCM-I): APWR eliminates structural write skew; WearOracle handles residual per-cell variance.",
    math: "(ℤ/2ℤ)^(D−1) automorphism group enables wear-leveling write rotations — swap trigger condition patent-pending (GP-#36)",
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
      "TRP extends Nucleus PCM from telemetry frames to video by operating on inter-frame residuals. TRP.1 (proved): KWW coherence φ_t = exp(−(Δt/τ)^β) is strictly monotone-decreasing — when φ_t < θ_scene a scene cut is declared and state resets. TRP.2 (proved): ‖r‖_∞ ≤ ε implies PSNR ≥ 20·log₁₀(255/ε) — the lossy bound carries a provable PSNR floor. TRP.3: lossless mode requires zero residual; WearOracle (PCM-I) tracks hot residual patterns before perceptual drift. Compatible with VeriGate L5 gateway: trpProcess() runs server-side alongside codewordTag().",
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
    math: "Quality chain tag binds PSNR + SSIM integers into CRTA material; threshold classification → PERCEPTUAL_LOSSLESS | QUALITY_BOUNDED | REJECTED — field layout and thresholds patent-pending (GP-#39)",
    patent: "GP-#39 (filed 2026-07-07)",
  },
  {
    id: "PCM-XX",
    label: "Rate-Quality Attestation",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Compression ratio bound in the CRTA chain — Nucleus's 4× claim becomes cryptographically attested",
    detail:
      "RQA closes the gap that Nucleus's '4× compaction' claim is unattested. The VeriGate envelope carries decodedBytes but not compressedBytes — RQA adds compressedBytes and compressionRatio×1000 (integer) to the HMAC material. RQA.1 (proved): changing compressedBytes changes ratioInt and breaks the chain tag. RQA.2 (proved): PSNR floor is antitone in compressionRatio — inflated ratio cannot coexist with a high quality claim. RQA.3: joint rate-quality HMAC over {prevTag, ratioInt, psnrInt, ssimInt, rawBytes, compressedBytes, sequence} — evidence family G.",
    math: "Rate-quality chain tag binds compression ratio integer and quality metrics — field layout patent-pending (GP-#40)",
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
    math: "I-frame SHA-256 at Merkle leaf 0 binds every GOP chunk path to the I-frame; GOP index strictly increasing — exact tree construction patent-pending (GP-#41)",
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
    math: "Transcoding receipt tag binds source chain head, codec identities, and quality metrics — field layout patent-pending (GP-#42)",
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
    math: "Sync Merkle root over stream IDs, timestamps, and chain heads; jitter bound + chain tag — field layout patent-pending (GP-#43)",
    patent: "GP-#43 (filed 2026-07-07)",
  },
  {
    id: "PCM-XXIV",
    label: "Wear-Rotation Coherence Gate",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Vetoes a wear-leveling swap that's physically unsafe — WRCG (I × XVII)",
    detail:
      "APWR's write-count-driven swap schedule and WearOracle's physical wear classification were previously independent — a swap could be scheduled by write-count heuristics into a physically over-worn slot. WRCG cross-checks every proposed swap against WearOracle before it's applied. Two claims: veto soundness (WRCG.1), non-interference on the safe subset (WRCG.2).",
    math: "veto ⟺ health(target) = 0; safe swap unaffected when health(target) > 0",
    patent: "GP-#44 (preparing)",
  },
  {
    id: "PCM-XXV",
    label: "Quantization Provenance Binding",
    color: "text-primary",
    border: "border-primary/30",
    bg: "bg-primary/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "Dedicated hash chain over codebook-version events — detects rollback",
    detail:
      "The per-symbol CRTA tag carries a codebookId, but nothing chains codebook-version transitions themselves — a rollback to a stale codebook version is invisible to the per-symbol tag alone. QPB runs an independent HMAC chain over binding events, closing that blind spot. Two claims: chain integrity via HMAC preimage resistance (QPB.1), rollback classification soundness (QPB.2). Creates VeriGate evidence family J.",
    math: "Codebook-version chain tag binds ID, version, and prior tag — field layout patent-pending (GP-#46)",
    patent: "GP-#46 (preparing)",
  },
  {
    id: "PCM-XXVI",
    label: "PUF-Keyed Port Isolation",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "Domain-separated per-port sub-keys — a Port-A tag can't verify on Port-B",
    detail:
      "Dual-Port Isolation is enforced in silicon, but the CRTA key material derived from PUFKeyManager was shared across both ports. PKPI derives distinct sub-keys per port from the single root key via a fixed context string, so a genuine authentication tag for one port never verifies against the other. Two claims: sub-key derivation distinctness (PKPI.1), cross-port verification rejection (PKPI.2).",
    math: "Per-port sub-keys derived from root PUF key via domain separation — exact derivation context patent-pending (GP-#48)",
    patent: "GP-#48 (preparing)",
  },
  {
    id: "PCM-XXVII",
    label: "Triple Retention-Wear Coherence Gate",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "WRCG plus a second, independent retention-floor veto",
    detail:
      "Generalizes WRCG (#44) with a second veto condition: the write-heavier slot's Phase Coherence forgetGateValue falling below a calibrated retention floor. Three claims: retention veto soundness (TRWCG.1), strict subsumption of WRCG whenever retention is safe (TRWCG.2), joint exhaustiveness of the two veto conditions (TRWCG.3).",
    math: "veto ⟺ health(target)=0 ∨ forgetGate(target) < retentionFloor",
    patent: "GP-#50 (preparing)",
  },
  {
    id: "PCM-XXVIII",
    label: "Analog-Digital Norm Bridge",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "Optional analog-companion rung folded into the CRTA norm material",
    detail:
      "Non-invasive extension of NormBinder's CRTA material builder with a deterministic, provably bounded discrete rung derived from AnalogCodec's quantized interpolation coordinate — byte-identical to the unmodified builder's output when no analog companion is supplied. Two claims: level boundedness (ADNB.1), quantization step bound (ADNB.2).",
    math: "Analog coordinate mapped to discrete rung in [0, 2^bits−1]; quantization step bound proved — exact mapping patent-pending (GP-#51)",
    patent: "GP-#51 (preparing)",
  },
  {
    id: "PCM-XXIX",
    label: "Geodesic Port-Bound Tile Attestation",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "Vetoes routed access to a port-mismatched or mixed geodesic tile",
    detail:
      "Classifies GeodesicTileNetwork's joint tiles as pure-A, pure-B, or mixed against Dual-Port Isolation's index-range split, and vetoes any routed access to a mixed tile or a port-mismatched pure tile. Three claims: classification soundness (GPBTA.1), mixed-tile veto soundness (GPBTA.2), non-interference on matching pure tiles (GPBTA.3).",
    math: "class(tile) ∈ {pureA, pureB, mixed}; veto ⟺ class = mixed ∨ class ≠ requestingPort",
    patent: "GP-#52 (preparing)",
  },
  {
    id: "PCM-XXX",
    label: "PUF Entropy-Gated Key Admission",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "Gates a derived key's use on a caller-supplied entropy floor",
    detail:
      "PUFKeyManager already computes a minEntropy field but never reads it. PEGKA gates that field against a caller-supplied floor before a derived key is used as HMAC material — and supports re-evaluating admission at a different floor without re-deriving the key. Two claims: admission soundness (PEGKA.1), floor anti-tone monotonicity (PEGKA.2).",
    math: "admit(k, floor) ⟺ minEntropy(k) ≥ floor; floor₁ < floor₂ ⟹ admit(k,floor₂) ⟹ admit(k,floor₁)",
    patent: "GP-#53 (preparing)",
  },
  {
    id: "PCM-XXXI",
    label: "Geodesic-Gated Evolution Veto",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "Vetoes an evolution commit whose tile ownership is ambiguous",
    detail:
      "Classifies EvolutionEngine's pending candidate patternIndex as orphan, owned-single, or owned-multi against GeodesicTileNetwork's tile index subsets, and vetoes orphan or owned-multi candidates before commit. Three claims: classification exhaustiveness (GGEV.1), unsafe-ownership veto soundness (GGEV.2), non-interference on unambiguous ownership (GGEV.3).",
    math: "class(idx) ∈ {orphan, owned-single, owned-multi}; commit ⟺ class = owned-single",
    patent: "GP-#54 (preparing)",
  },
  {
    id: "PCM-XXXII",
    label: "PCM Compliance Evidence Binding",
    color: "text-fuchsia-400",
    border: "border-fuchsia-500/30",
    bg: "bg-fuchsia-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "Only a genuinely-evidenced compliance claim ever gets a signed receipt",
    detail:
      "Classifies a compliance evidence claim (standard + controlId + relevance + optional evidenceArtifactHash) into valid, missing-evidence, or unauthorized-evidence — an \"evidenced\" row with no real artifact, or a \"governs\"/\"gated\" row with one attached, is rejected before any tag is computed. Two claims: classification soundness (PCEB.1), binding soundness (PCEB.2).",
    math: "Compliance evidence tag binds standard, control, relevance, and artifact hash — computed only when evidence is valid; field layout patent-pending (GP-#55)",
    patent: "GP-#55 (preparing)",
  },
  {
    id: "PCM-XXXIII",
    label: "Geodesic Tile Wear Aggregation",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Aggregates per-pattern wear into per-tile health — vetoes exhausted tiles",
    detail:
      "WearOracle classifies per-pattern wear and GeodesicTileNetwork routes blocks to tiles — but nothing checked whether a tile's entire codebook subset was collectively worn out. GTWA aggregates per-pattern health scores into a per-tile health score and vetoes routing to exhausted tiles.",
    math: "health(tile) = mean({health(p) : p ∈ tileSubset}); veto ⟺ health(tile) = 0",
    patent: "GP-NP-53",
  },
  {
    id: "PCM-XXXIV",
    label: "GCQ Post-Swap Centroid Relabeling",
    color: "text-indigo-400",
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "Keeps GCQ's centroid labels consistent after an APWR wear-leveling swap",
    detail:
      "APWR swaps reindex codebook entries by physically exchanging their positions, but GCQ's centroid-cluster mapping is keyed by pattern index and doesn't follow the swap schedule. GPSR applies the swap schedule to the centroid array to keep the Voronoi partition geometrically consistent with the physical codebook.",
    math: "centroids' = applySwaps(centroids, {(a,b)}); centroids'[a]=centroids[b], centroids'[b]=centroids[a]",
    patent: "GP-NP-54",
  },
  {
    id: "PCM-XXXV",
    label: "Retention-Aware Quality Floor",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "Tightens PQA's PSNR floor for frames arriving after a long idle interval",
    detail:
      "PQA uses a static PSNR floor, but PCM-X shows information fidelity contracts with idle time (KWW decay). A frame arriving after a long idle interval has decayed signal energy — RAQF requires it to clear a HIGHER PSNR floor, proportional to how much the KWW gate has contracted.",
    math: "Effective floor tightens with elapsed time toward a calibrated asymptote — exact formula patent-pending",
    patent: "GP-NP-55",
  },
  {
    id: "PCM-XXXVI",
    label: "PQC LLM Provenance Chain",
    color: "text-pink-400",
    border: "border-pink-500/30",
    bg: "bg-pink-500/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "Post-quantum, asymmetrically-signed chain over LLM output provenance",
    detail:
      "Every other evidence chain in this portfolio is HMAC/SHA-256 keyed — verifying and forging a link are the same capability (the shared key). PLPC's chain-link authenticity instead rests on an ML-DSA-65 (FIPS 204) signature: verifying a link needs only the signer's PUBLIC key; forging one requires breaking a lattice problem with no known efficient quantum attack. Scoped to LLM/AI-generated output provenance — {modelId, promptHash, outputHash, generatedAtMs}. Two claims: chain integrity (PLPC.1), asymmetric verification (PLPC.2).",
    math: "ML-DSA-65 signature over model identity, I/O content hashes, and prior chain tag — field layout patent-pending (GP-#56)",
    patent: "GP-#56 (preparing) — no formal Isabelle/Z3 proof yet, TS-tested only",
  },
  {
    id: "PCM-XXXVII",
    label: "LLM Weight Quantization Provenance",
    color: "text-yellow-400",
    border: "border-yellow-500/30",
    bg: "bg-yellow-500/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "The genuine PCM↔LLM overlap — real GCQ codebook signed + distortion-gated",
    detail:
      "GCQ is a vector-quantization codebook algorithm — the same problem shape as LLM weight/KV-cache quantization (codebook + distortion bound). LWQP runs REAL GCQ quantization, hashes the resulting codebook, gates the distortion against a caller-declared bound, and signs+chains the receipt with PLPC's ML-DSA-65 primitive — so a downstream consumer of a quantized checkpoint can verify which codebook produced it and that its distortion stayed within an approved bound, without a shared secret. It now reads ACTUAL PyTorch safetensors checkpoint files (real container parsing + float→binary quantization bridge over real weight tensors), ships as a one-call SDK function (`verifySafetensorsCheckpoint`), a production CLI (`lwqp:verify`, with list/quantize/verify-only modes), and a browser page — all three call the identical pipeline. SCOPE: reads the safetensors container format only (not PyTorch pickle .bin/.pt, which would require an unpickler this repo intentionally does not ship); modelId/layerId remain caller-asserted labels, not verified against a model registry; the quantizer is a real working uniform binary-pattern scheme, not a drop-in replacement for GPTQ/AWQ/INT4. Two claims: chain integrity (LWQP.1), distortion-gate soundness (LWQP.2).",
    math: "ML-DSA-65 signature over codebook state, distortion metrics, and verdict — field layout patent-pending (GP-#57)",
    patent: "GP-#57 (preparing) — no formal Isabelle/Z3 proof yet, TS-tested only",
  },
  {
    id: "PCM-XL",
    label: "Hash-Agile CRTA",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "CNSA 2.0 SHA-384/512 migration path for CRTA/audit HMAC tags — additive, nothing breaks",
    detail:
      "Every CRTA/audit tag in this portfolio today is a bare hex HMAC-SHA256 digest with no algorithm marker. HACR adds an optional `algId:hex` prefix (0=SHA-256, 1=SHA-384, 2=SHA-512, via Web Crypto) so a caller can opt into CNSA 2.0's recommended hash strengths — while an unprefixed legacy tag still verifies exactly as HMAC-SHA256 always has. The digest itself, not just the label, is bound to its algorithm: relabeling a SHA-512 digest's prefix as SHA-256 does not make it verify (no downgrade-by-relabeling), and tamper detection holds identically at every strength. No existing chain, receipt, or verifier has to change unless and until it opts in — no production call site has switched over yet. Three claims: legacy compatibility (HACR.1), algorithm binding (HACR.2), uniform tamper detection (HACR.3).",
    math: "Hash-agile tag: algorithm identifier prefix + HMAC under selected algorithm; legacy tags auto-detected — exact format patent-pending (GP-#60)",
    patent: "GP-#60 (preparing) — no formal Isabelle/Z3 proof yet, TS-tested only",
  },
  // ── Family R — OT / ICS bridge innovations ────────────────────────────────
  {
    id: "PCM-OT-I",
    label: "PLC Firmware Anchor",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "PLC firmware enrolled as a CI at commissioning — OTA update = mandatory ECP event",
    detail:
      "PLC and DCS firmware images (e.g. OpenPLC Runtime, Allen-Bradley, Siemens S7) are enrolled as CIs via a CRTA chain tag at commissioning time. vendorSig = SHA256(vendorPublicKey ∥ firmwareHash). enrollTag = HMAC(plcPUF, 'PFA' ∥ plcId ∥ firmwareVersion ∥ firmwareHash ∥ vendorSig ∥ ts). PFA.1: firmware hash change after enrollment breaks the chain tag — any post-commissioning modification is detectable. PFA.2: vendorSig binding makes the firmware non-transferable across vendors without chain re-enrollment. Each subsequent OTA firmware update follows the ECP pattern (PCM-CMII-III) — open ECO → approve ECO → new chain tag. Compatible with OpenPLC Runtime v3 (MIT), Codesys IEC 61131-3, and RSLogix/Studio 5000 firmware packages. Maps ISA/IEC 62443-2-2 SR 3.4 (Software & Information Integrity).",
    math: "Firmware enroll tag binds PLC identity, firmware hash, version, and vendor signature under PUF key — field layout patent-pending",
    patent: "PCM-OT-I (preparing)",
  },
  {
    id: "PCM-OT-II",
    label: "Engineering Workstation Change Receipt",
    color: "text-orange-300",
    border: "border-orange-400/30",
    bg: "bg-orange-400/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "EWS configuration changes tracked as ECOs — no unauthorized change escapes the chain",
    detail:
      "Engineering workstation configuration changes — software installs, PLC logic uploads via OpenPLC IDE, network re-routes, tag-register edits — are committed as ECO-class events. beforeHash = SHA256(ewsConfigSnapshot_before). afterHash = SHA256(ewsConfigSnapshot_after). EWS change receipt tag binds change ID, before-state hash, analyst identity, and chain link — field layout patent-pending. approveTag = HMAC(ewsPUF, 'EWCR_APPROVE' ∥ openTag ∥ changeId ∥ afterHash ∥ approverPUF ∥ approvedAt). EWCR.1: EWS config change without opening an ECO leaves a detectable chain gap. EWCR.2: EWS PUF binding makes station identity hardware-rooted and non-transferable. Maps ISA/IEC 62443-2-1 §4.3.4 change management and NERC CIP-010 R1 (baseline configuration). The OpenPLC IDE's project.xml file can be the exact input to SHA256 for beforeHash/afterHash.",
    math: "EWS change receipt tag binds change ID, before-state hash, analyst identity, and chain link — field layout patent-pending (PCM-OT-II)",
    patent: "PCM-OT-II (preparing)",
  },
  {
    id: "PCM-OT-III",
    label: "Control Network Topology Anchor",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "OT network topology sealed as a Merkle forest — any device or zone change is cryptographically detectable",
    detail:
      "The complete OT network topology — zones, conduits, device identities — is enrolled as a set of CIs and sealed with a Merkle root (BSR pattern applied to the ICS network). Each device enrollment follows PFA or equivalent CRTA chain. topoRoot = SHA256(TOPO_SEAL ∥ merkleRoot ∥ zoneVersion ∥ ts). topoTag = HMAC(key, topoRoot). CNTA.1: any device addition/removal/re-routing changes the Merkle root, breaking the topoTag — unauthorized topology changes are detected at the next seal validation. CNTA.2: Merkle proof identifies exactly which zone/conduit changed without exposing the full topology to auditors — selective disclosure for ICS network diagrams. Maps ISA/IEC 62443-3-2 §5.3 zone and conduit model, NERC CIP-005 R1 (Electronic Security Perimeter), and NIST SP 800-82 §5 (network architecture).",
    math: "Topology seal: Merkle over enrolled PLC nodes + zone version under a domain constant — exact construction patent-pending",
    patent: "PCM-OT-III (preparing)",
  },
  {
    id: "PCM-OT-IV",
    label: "Safety Instrumented System Receipt",
    color: "text-red-400",
    border: "border-red-500/30",
    bg: "bg-red-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "SIS function trips and proof-test completions committed into CRTA chain — SIL compliance evidence at cryptographic grade",
    detail:
      "Safety Instrumented System (SIS) function trips, resets, and IEC 61511 proof-test completions are committed into a CRTA chain for Safety Integrity Level compliance documentation. eventHash = SHA256(sisFunctionId ∥ eventType ∥ processValues ∥ ts). sisTag = HMAC(sisPUF, prevTag ∥ 'SISR' ∥ eventHash ∥ analystPUF ∥ ts). SISR.1: any SIS event is non-repudiable — sisPUF makes the event hardware-signed by the safety controller itself. SISR.2: chain ordering proves trip → reset → proof-test sequence without possibility of reordering — the SIS safety case documentation gains cryptographic integrity. Maps IEC 61511 §11.8 (functional safety management), IEC 61508 §7.4 (safety lifecycle), and NERC CIP-007 R5 (cyber security management). The SIS PUF (PCM-IV applied to the SIS controller's unique crystallization variance) makes this the only approach that physically roots the safety event record in the controller hardware.",
    math: "SIS audit receipt tag binds SIS function ID, event type, process values, and analyst identity under PUF key — field layout patent-pending",
    patent: "PCM-OT-IV (preparing)",
  },
  // ── Family CB — AI Governance Compliance Bridge ───────────────────────────
  // PCM-XLI through PCM-LXIV: 24 CRTA-chained receipt types that make
  // AI governance compliance evidence tamper-evident at the point of recording.
  // Each receipt: evidence-n = HMAC(key, …fields… ∥ issuedAt ∥ prevTag).
  // All dormant-until-keyed (COMPLIANCE_RECEIPT_KEY ≥ 32 chars).
  {
    id: "PCM-XLI",
    label: "Human Oversight Receipt",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "Human oversight attestations sealed into a CRTA chain — retroactive erasure of oversight records is chain-detectable",
    detail:
      "PCM-XLI HOR seals human oversight attestations (oversightType, modelId, overseerEmail, contextHash) into a CRTA chain at the moment each oversight action is recorded. HOR-n = HMAC(key, oversightType ∥ modelId ∥ overseerEmail ∥ contextHash ∥ issuedAt ∥ prevHorTag). HOR.1: oversight type binding — changing the declared oversight type (e.g. 'spot-check' → 'full-audit' retroactively) produces a divergent tag. HOR.2: overseer binding — impersonating a more senior reviewer changes the email and produces a divergent tag. HOR.3: context binding — the contextHash seals what was actually reviewed, preventing scope falsification. Maps EU AI Act Art. 14 human oversight requirements, NIST GOVERN 5.1 (accountability), and CMMC AT L1 (awareness training context). Route: POST /api/oversight.",
    math: "Human oversight receipt tag binds oversight type, model, overseer identity, and prior chain tag — field layout patent-pending (GP-#61)",
    patent: "GP-#61 (preparing)",
  },
  {
    id: "PCM-XLII",
    label: "Monitoring Review Receipt",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Scheduled monitoring reviews sealed into a CRTA chain — missed reviews and retroactive date-stamps are both detectable",
    detail:
      "PCM-XLII MRR seals scheduled monitoring review records (reviewType, modelId, findings, reviewerEmail, periodStart, periodEnd) into a CRTA chain. MRR-n = HMAC(key, reviewType ∥ modelId ∥ findings ∥ reviewerEmail ∥ periodStart ∥ periodEnd ∥ issuedAt ∥ prevMrrTag). MRR.1: period binding — the review period (start/end) is chain-bound, so backdating a 'missed' review to fill a gap is detectable (issuedAt is later than periodEnd by a suspicious margin). MRR.2: findings binding — retroactive softening of findings ('critical' → 'minor') changes the findings field and produces a divergent tag. Maps ISO 42001 §9.1 performance evaluation, NIST GOVERN 4.2 (monitoring practices), and EU Art. 9 risk management system ongoing review. Route: POST /api/monitoring-review.",
    math: "Model review receipt tag binds review type, model, findings hash, reviewer identity, and period — field layout patent-pending (GP-#62)",
    patent: "GP-#62 (preparing)",
  },
  {
    id: "PCM-XLIII",
    label: "Accountability Assignment Receipt",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "AI role accountability assignments sealed into a CRTA chain — retroactive reassignment to avoid liability is detectable",
    detail:
      "PCM-XLIII AAR seals AI accountability role assignments (role, assigneeEmail, modelId, scopeHash, assignedBy) into a CRTA chain at the point of assignment. AAR-n = HMAC(key, role ∥ assigneeEmail ∥ modelId ∥ scopeHash ∥ assignedBy ∥ issuedAt ∥ prevAarTag). AAR.1: assignee binding — retroactive reassignment of a role to a different person (to shift liability after an incident) changes the assigneeEmail and produces a divergent tag. AAR.2: scope binding — the scopeHash seals exactly what the assignee was responsible for; scope creep or retroactive narrowing is detectable. AAR.3: chain ordering — who was accountable at what time is provable from the chain sequence. Maps EU AI Act Art. 25 obligations of deployers, NIST GOVERN 6.2 (accountability), ISO 42001 §5.3 organizational roles. Route: POST /api/accountability.",
    math: "Accountability assignment receipt tag binds role, assignee, model, scope, and prior chain tag — field layout patent-pending (GP-#63)",
    patent: "GP-#63 (preparing)",
  },
  {
    id: "PCM-XLIV",
    label: "Compliance Lifecycle Chain",
    color: "text-violet-300",
    border: "border-violet-400/30",
    bg: "bg-violet-400/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "AI compliance lifecycle events (assess→implement→verify→close) sealed into one CRTA chain — phase skipping is detectable",
    detail:
      "PCM-XLIV CLC seals compliance lifecycle phase transitions (phase, modelId, evidenceHash, completedBy, nextPhase) into a CRTA chain. CLC-n = HMAC(key, phase ∥ modelId ∥ evidenceHash ∥ completedBy ∥ nextPhase ∥ issuedAt ∥ prevClcTag). CLC.1: phase ordering — skipping from 'assess' directly to 'close' without an 'implement' and 'verify' receipt creates a detectable chain gap. CLC.2: evidence binding — the evidenceHash seals what evidence was presented to complete each phase; substituting stronger evidence retroactively changes this hash. CLC.3: the full lifecycle from initial risk assessment to closure is a single auditable chain. Maps ISO 42001 §8 operation lifecycle, EU Art. 9 risk management lifecycle, NIST MANAGE 4.1 (response and recovery planning). Route: POST /api/compliance-lifecycle.",
    math: "Lifecycle checkpoint tag binds phase, model, evidence hash, and next-phase transition — field layout patent-pending (GP-#64)",
    patent: "GP-#64 (preparing)",
  },
  {
    id: "PCM-XLV",
    label: "Calibration Anchor Receipt",
    color: "text-fuchsia-400",
    border: "border-fuchsia-500/30",
    bg: "bg-fuchsia-500/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "AI model calibration events sealed into a CRTA chain — post-hoc calibration claims and retroactive parameter adjustments are detectable",
    detail:
      "PCM-XLV CAR seals AI model calibration events (calibrationMethod, preCalibrationHash, postCalibrationHash, calibratedBy, modelId) into a CRTA chain. CAR-n = HMAC(key, calibrationMethod ∥ preCalibrationHash ∥ postCalibrationHash ∥ calibratedBy ∥ modelId ∥ issuedAt ∥ prevCarTag). CAR.1: pre/post binding — both the before and after state are chain-bound, so a calibration event that 'improved' scores by falsifying only the post-state produces a divergent tag. CAR.2: method binding — changing the calibration method retroactively (Temperature Scaling → Platt Scaling after a better result) produces a divergent tag. CAR.3: chain ordering — the full calibration history with timestamps is provable. Maps NIST MEASURE 2.6 (calibration), EU Art. 10 data accuracy, ISO 42001 §8.3 calibration evidence. Route: POST /api/calibration.",
    math: "Calibration receipt tag binds method, pre/post state hashes, calibrator identity, and model — field layout patent-pending (GP-#65)",
    patent: "GP-#65 (preparing)",
  },
  {
    id: "PCM-XLVI",
    label: "Drift Detection Receipt",
    color: "text-fuchsia-400",
    border: "border-fuchsia-500/30",
    bg: "bg-fuchsia-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Model drift detection events sealed into a CRTA chain — suppressed drift signals and retroactive threshold adjustments are detectable",
    detail:
      "PCM-XLVI DDR seals drift detection check results (driftType, driftScore, threshold, verdict, detectedBy, modelId) into a CRTA chain. DDR-n = HMAC(key, driftType ∥ driftScore ∥ threshold ∥ verdict ∥ detectedBy ∥ modelId ∥ issuedAt ∥ prevDdrTag). DDR.1: verdict binding — a 'drift-detected' verdict cannot be flipped to 'no-drift' without producing a divergent tag. DDR.2: threshold binding — silently raising the drift threshold after a near-detection changes the threshold field and produces a divergent tag. DDR.3: drift type binding — switching from population shift (detected) to covariate shift (not detected) after a bad result produces a divergent tag. Maps NIST MEASURE 2.8 (data and model drift), EU Art. 9 risk management continuous update. Route: POST /api/drift.",
    math: "Drift detection receipt tag binds drift type, score, threshold, verdict, and detector identity — field layout patent-pending (GP-#66)",
    patent: "GP-#66 (preparing)",
  },
  {
    id: "PCM-XLVII",
    label: "Incident Closure Receipt",
    color: "text-fuchsia-400",
    border: "border-fuchsia-500/30",
    bg: "bg-fuchsia-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "AI incident lifecycle closure sealed into a CRTA chain — premature closure and retroactive root-cause substitution are detectable",
    detail:
      "PCM-XLVII ICR seals AI incident closure events (incidentId, rootCauseHash, remediationHash, closedBy, phase) into a CRTA chain. ICR-n = HMAC(key, incidentId ∥ phase ∥ rootCauseHash ∥ remediationHash ∥ closedBy ∥ issuedAt ∥ prevIcrTag). ICR.1: root cause binding — retroactively substituting a less embarrassing root cause changes the rootCauseHash and produces a divergent tag. ICR.2: phase ordering — closing before 'remediation-verified' creates a chain gap if any phase receipts are missing. ICR.3: remediation binding — claiming a fix was applied when it was not changes the remediationHash. Maps CMMC IR L1 incident response lifecycle, NIST GOVERN 5.1 accountability, EU Art. 73 incident reporting lifecycle. Route: POST /api/incident-closure.",
    math: "Incident closure receipt tag binds incident ID, phase, root cause, remediation, and closer identity — field layout patent-pending (GP-#67)",
    patent: "GP-#67 (preparing)",
  },
  {
    id: "PCM-XLVIII",
    label: "Evidence Freshness Receipt",
    color: "text-fuchsia-300",
    border: "border-fuchsia-400/30",
    bg: "bg-fuchsia-400/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "Compliance evidence freshness sealed into a CRTA chain — stale evidence passed as current and retroactive re-dating are detectable",
    detail:
      "PCM-XLVIII EFR seals compliance evidence freshness assertions (evidenceId, evidenceHash, vintageDate, freshnessThresholdDays, verdict, assertedBy) into a CRTA chain. EFR-n = HMAC(key, evidenceId ∥ evidenceHash ∥ vintageDate ∥ freshnessThresholdDays ∥ verdict ∥ assertedBy ∥ issuedAt ∥ prevEfrTag). EFR.1: threshold binding — silently raising the freshness threshold to make stale evidence pass produces a divergent tag. EFR.2: vintage binding — re-dating evidence as newer than it is changes the vintageDate field. EFR.3: evidence binding — the evidenceHash makes the actual evidence document tamper-evident. Maps NIST GOVERN 4.2 (practice currency), ISO 42001 §9.1 performance evaluation evidence freshness, FedRAMP continuous monitoring evidence age requirements. Route: POST /api/evidence-freshness.",
    math: "Evidence freshness receipt tag binds evidence hash, vintage, threshold, verdict, and asserter — field layout patent-pending (GP-#68)",
    patent: "GP-#68 (preparing)",
  },
  {
    id: "PCM-XLIX",
    label: "Model Deployment Receipt",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Package className="w-4 h-4" />,
    tagline: "AI model deployment events sealed into a CRTA chain — unauthorized deployments and retroactive version substitution are detectable",
    detail:
      "PCM-XLIX MDR seals AI model deployment events (modelId, modelVersion, deploymentTarget, deployedBy, configHash) into a CRTA chain. MDR-n = HMAC(key, modelId ∥ modelVersion ∥ deploymentTarget ∥ configHash ∥ deployedBy ∥ issuedAt ∥ prevMdrTag). MDR.1: version binding — deploying a different model version than declared changes modelVersion and produces a divergent tag. MDR.2: config binding — the configHash seals the deployment configuration; silent config drift post-deployment is detectable at the next audit. MDR.3: target binding — deploying to a different environment than approved changes deploymentTarget. Maps NIST MANAGE 4.2 (deployment practices), EU Art. 9 risk management deployment phase, ISO 42001 §8.6 AI system operation. Route: POST /api/deployment.",
    math: "Model deployment receipt tag binds model version, target, config hash, and deployer identity — field layout patent-pending (GP-#69)",
    patent: "GP-#69 (preparing)",
  },
  {
    id: "PCM-L",
    label: "Prompt Integrity Receipt",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Terminal className="w-4 h-4" />,
    tagline: "AI system prompt and template versions sealed into a CRTA chain — silent prompt substitution and unauthorized prompt changes are detectable",
    detail:
      "PCM-L PIR seals AI prompt/template changes (promptId, promptHash, promptVersion, changedBy, changeReason) into a CRTA chain. PIR-n = HMAC(key, promptId ∥ promptHash ∥ promptVersion ∥ changedBy ∥ changeReason ∥ issuedAt ∥ prevPirTag). PIR.1: prompt binding — the promptHash (SHA256 of the full prompt text) makes the exact prompt tamper-evident; any character change produces a divergent tag. PIR.2: version sequence — the chain ordering proves which prompt was active at which time, making 'we were using version 3 when the incident occurred' verifiable. PIR.3: change attribution — changedBy seals who made each prompt change, making unauthorized changes attributable. Maps EU Art. 13 transparency (what instructions the AI follows), NIST MAP 2.3 (AI system components), security awareness for prompt injection vectors. Route: POST /api/prompt.",
    math: "Prompt integrity receipt tag binds prompt hash, version, change reason, and changer identity — field layout patent-pending (GP-#70)",
    patent: "GP-#70 (preparing)",
  },
  {
    id: "PCM-LI",
    label: "Data Retention Receipt",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <BookOpen className="w-4 h-4" />,
    tagline: "AI data retention events sealed into a CRTA chain — premature deletion, retention extension, and policy falsification are detectable",
    detail:
      "PCM-LI DRR seals data retention lifecycle events (datasetId, retentionAction, policyHash, retentionEndDate, executedBy) into a CRTA chain. DRR-n = HMAC(key, datasetId ∥ retentionAction ∥ policyHash ∥ retentionEndDate ∥ executedBy ∥ issuedAt ∥ prevDrrTag). DRR.1: policy binding — the policyHash seals the exact retention policy applied; retroactive policy substitution to justify earlier deletion produces a divergent tag. DRR.2: action binding — changing 'deleted' to 'archived' retroactively (after a GDPR request audit) produces a divergent tag. DRR.3: date binding — extending the retention end date after a 'delete by' event to justify non-deletion produces a divergent tag. Maps GDPR Art. 5(1)(e) storage limitation, EU Art. 10 training data governance, ISO 27001 A.8.3 media handling. Route: POST /api/retention.",
    math: "Dataset retention receipt tag binds dataset, action, policy, end date, and executor identity — field layout patent-pending",
    patent: "GP-#71 (preparing)",
  },
  {
    id: "PCM-LII",
    label: "Red Team Receipt",
    color: "text-rose-300",
    border: "border-rose-400/30",
    bg: "bg-rose-400/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "AI red team exercise results sealed into a CRTA chain — cherry-picked findings and retroactive severity downgrades are detectable",
    detail:
      "PCM-LII RTR seals red team exercise results (exerciseId, findingsHash, severityLevel, scopeHash, teamLeadEmail) into a CRTA chain. RTR-n = HMAC(key, exerciseId ∥ findingsHash ∥ severityLevel ∥ scopeHash ∥ teamLeadEmail ∥ issuedAt ∥ prevRtrTag). RTR.1: findings binding — the findingsHash (SHA256 of the full findings report) makes cherry-picking detectable; omitting unfavorable findings changes the hash. RTR.2: severity binding — retroactively downgrading a 'critical' finding to 'low' changes the severityLevel field and produces a divergent tag. RTR.3: scope binding — the scopeHash makes the exercise scope tamper-evident; narrowing scope after a bad result produces a divergent tag. Maps NIST GOVERN 5.1 red team practices, EU Art. 9 risk management testing, CMMC AT L1 (adversarial awareness). Route: POST /api/redteam.",
    math: "Red-team receipt tag binds exercise ID, findings hash, severity, scope, and team lead identity — field layout patent-pending",
    patent: "GP-#72 (preparing)",
  },
  {
    id: "PCM-LIII",
    label: "Audit Trail Receipt",
    color: "text-indigo-400",
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/10",
    icon: <BookOpen className="w-4 h-4" />,
    tagline: "Audit log events sealed into a CRTA chain — log tampering, actor impersonation, and record deletion are all chain-detectable",
    detail:
      "PCM-LIII AUR seals audit events (eventType, actorEmail, resourceId, metadata) into a CRTA chain at the moment of recording. AUR-n = HMAC(key, eventType ∥ actorEmail ∥ resourceId ∥ metadataHash ∥ issuedAt ∥ prevAurTag). AUR.1: actor binding — impersonating a different actor changes the email field and produces a divergent tag. AUR.2: event type binding — retroactively changing 'delete' to 'archive' changes eventType and produces a divergent tag. AUR.3: chain gap detection — deleting an audit record breaks the sequential chain, making the gap visible at the next entry's prevAurTag. Honesty boundary: AUR records DECLARED audit events at submission — it does not independently verify the actor's identity (Clerk MFA covers that separately). Maps NIST GOVERN 4.1 (audit and accountability), EU Art. 12 logging obligations, CMMC AU L1. Route: POST /api/audittrail.",
    math: "Audit event receipt tag binds event type, actor, resource, and metadata hash — field layout patent-pending",
    patent: "GP-#73 (preparing)",
  },
  {
    id: "PCM-LIV",
    label: "Policy Change Receipt",
    color: "text-indigo-400",
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "AI guardrail and policy changes sealed into a CRTA chain — silent rollbacks and shadow-policy substitution are chain-detectable",
    detail:
      "PCM-LIV PCR seals AI policy/guardrail change events (policyId, changeType, policyHash, changedBy, rationale) into a CRTA chain. PCR-n = HMAC(key, policyId ∥ changeType ∥ policyHash ∥ changedBy ∥ rationale ∥ issuedAt ∥ prevPcrTag). PCR.1: change type binding — retroactively relabeling a 'rollback' as a 'scheduled update' changes the changeType field. PCR.2: policy binding — the policyHash (SHA256 of the full policy document) makes the exact policy tamper-evident; substituting a weaker policy retroactively changes this hash. PCR.3: rationale binding — removing a damaging rationale retroactively changes the rationale field. Maps EU Art. 9 risk management system updates, ISO 42001 §6.1 risk treatment changes, NIST GOVERN 1.7 (policy updates). Route: POST /api/policy.",
    math: "Policy change receipt tag binds policy hash, change type, rationale, and changer identity — field layout patent-pending",
    patent: "GP-#74 (preparing)",
  },
  {
    id: "PCM-LV",
    label: "Feedback Binding Receipt",
    color: "text-indigo-400",
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "AI output feedback sealed into a CRTA chain — retroactive rating suppression and detail falsification are chain-detectable",
    detail:
      "PCM-LV FBR seals AI output feedback submissions (outputId, rating, feedbackText, submittedBy) into a CRTA chain. FBR-n = HMAC(key, outputId ∥ rating ∥ SHA256(feedbackText) ∥ submittedBy ∥ issuedAt ∥ prevFbrTag). FBR.1: rating binding — retroactively changing a 1-star rating to 5-star (to suppress negative feedback from a training dataset audit) changes the rating field. FBR.2: text binding — the SHA256 of the feedback text makes verbatim content tamper-evident; retroactive softening of critical feedback changes this hash. FBR.3: chain gap — deleting a negative feedback record breaks the sequential chain. Maps NIST MEASURE 2.10 (human feedback evaluation), EU Art. 9 continuous improvement feedback loops, ISO 42001 §10.1 improvement evidence. Route: POST /api/feedback.",
    math: "Feedback receipt tag binds output ID, rating, feedback hash, and submitter identity — field layout patent-pending",
    patent: "GP-#75 (preparing)",
  },
  {
    id: "PCM-LVI",
    label: "Vulnerability Correction Receipt",
    color: "text-indigo-300",
    border: "border-indigo-400/30",
    bg: "bg-indigo-400/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "AI vulnerability remediation events sealed into a CRTA chain — false fix claims and severity downgrades are chain-detectable",
    detail:
      "PCM-LVI VCR seals vulnerability remediation events (vulnId, severityLevel, fixType, remediatedBy, evidenceHash) into a CRTA chain. VCR-n = HMAC(key, vulnId ∥ severityLevel ∥ fixType ∥ remediatedBy ∥ evidenceHash ∥ issuedAt ∥ prevVcrTag). VCR.1: severity binding — retroactively downgrading a CVSS-9 to CVSS-3 to avoid mandatory disclosure changes the severityLevel field. VCR.2: remediation binding — claiming a fix was 'patched' when it was only 'mitigated' changes the fixType field. VCR.3: evidence binding — the evidenceHash seals the actual remediation evidence; substituting stronger evidence retroactively changes this hash. Maps NIST MANAGE 4.1 (vulnerability response), EU Art. 9 risk management system, CMMC RM L2 risk management. Route: POST /api/vulncorrection.",
    math: "Vulnerability closure receipt tag binds CVE ID, severity, fix type, remediator, and evidence — field layout patent-pending",
    patent: "GP-#76 (preparing)",
  },
  {
    id: "PCM-LVII",
    label: "Supply Chain Receipt",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    icon: <Package className="w-4 h-4" />,
    tagline: "AI model supply chain provenance sealed into a CRTA chain — base model swaps, undisclosed fine-tuners, and SBOM alterations are detectable",
    detail:
      "PCM-LVII SCR seals AI model supply chain provenance (baseModelId, trainingDataSourceHash, fineTunerProvider, sbomHash, certifiedBy) at certification. SCR-n = HMAC(key, modelId ∥ baseModelId ∥ trainingDataSourceHash ∥ fineTunerProvider ∥ sbomHash ∥ certifiedBy ∥ issuedAt ∥ prevScrTag). SCR.1: base model binding — substituting the base model post-certification changes baseModelId. SCR.2: fine-tuner binding — an undisclosed fine-tuning provider changes fineTunerProvider. SCR.3: SBOM binding — any post-certification SBOM alteration changes sbomHash. All three produce a divergent chain — 'the model in production has the certified supply chain' is tamper-evident. Maps NIST GOVERN 6.1, EU Art. 13 transparency. Route: POST /api/supplychain.",
    math: "Supply chain receipt tag binds base model, training data hash, fine-tuner, SBOM, and certifier — field layout patent-pending",
    patent: "GP-#77 (preparing)",
  },
  {
    id: "PCM-LVIII",
    label: "Training Configuration Receipt",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "AI training run configuration sealed at certification — dataset swaps, hyperparameter alterations, and framework mismatches are detectable",
    detail:
      "PCM-LVIII TCR seals training run configuration (datasetHash, hyperparamsHash, frameworkId, computeBudget, certifiedBy) at the moment of model certification. TCR-n = HMAC(key, modelId ∥ datasetHash ∥ hyperparamsHash ∥ frameworkId ∥ computeBudget ∥ certifiedBy ∥ issuedAt ∥ prevTcrTag). TCR.1: dataset binding — a different training dataset changes the datasetHash. TCR.2: hyperparams binding — altered hyperparameters change the hyperparamsHash. TCR.3: framework binding — a different framework version changes frameworkId. All produce a divergent chain — 'this model was trained on this data with these params' is tamper-evident. Maps EU Art. 10, NIST MANAGE 2.2. Route: POST /api/trainingconfig.",
    math: "Training receipt tag binds dataset, hyperparameters, framework, compute budget, and certifier — field layout patent-pending",
    patent: "GP-#78 (preparing)",
  },
  {
    id: "PCM-LIX",
    label: "Bias Assessment Receipt",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Bias evaluation results sealed into a CRTA chain — score inflation and selective metric omission are detectable",
    detail:
      "PCM-LIX BAR seals bias evaluation results (demographicParityDelta, equalizedOddsDelta, evalDatasetHash, metricsHash, assessedBy) into a CRTA chain. BAR-n = HMAC(key, modelId ∥ evalDatasetHash ∥ demographicParityDelta ∥ equalizedOddsDelta ∥ metricsHash ∥ assessedBy ∥ issuedAt ∥ prevBarTag). BAR.1: score binding — retroactively lowering the demographic parity delta (score inflation) changes this field. BAR.2: metrics binding — the metricsHash is SHA256 of the full metrics JSON; selective omission of unfavorable metrics changes this hash. BAR.3: dataset binding — cherry-picking a more favorable evaluation dataset changes evalDatasetHash. All produce a divergent chain. Maps EU Art. 10 non-discrimination, NIST MEASURE 2.5. Route: POST /api/biasassessment.",
    math: "Bias assessment receipt tag binds eval dataset, fairness metrics, and assessor identity — field layout patent-pending",
    patent: "GP-#79 (preparing)",
  },
  {
    id: "PCM-LX",
    label: "Consent & Fairness Receipt",
    color: "text-sky-300",
    border: "border-sky-400/30",
    bg: "bg-sky-400/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "Data consent records sealed into a CRTA chain — retroactive scope expansion and falsified GDPR lawful bases are detectable",
    detail:
      "PCM-LX CFR seals consent records (dataSubjectId, consentScope, consentBasis, purposeHash, expiryHash, recordedBy) into a CRTA chain at the moment of recording. CFR-n = HMAC(key, dataSubjectId ∥ consentScope ∥ consentBasis ∥ purposeHash ∥ expiryHash ∥ recordedBy ∥ issuedAt ∥ prevCfrTag). CFR.1: scope binding — retroactively expanding 'inference_only' to 'training' changes the consentScope field. CFR.2: basis binding — falsifying the GDPR lawful basis changes consentBasis. CFR.3: purpose binding — the purposeHash seals the exact stated purpose; purpose expansion is detectable. dataSubjectId should be pseudonymous (hashed). Maps GDPR Art. 6 lawful basis, EU Art. 10 data governance. Route: POST /api/consentfairness.",
    math: "Consent receipt tag binds subject ID, scope, legal basis, purpose hash, and expiry — field layout patent-pending",
    patent: "GP-#80 (preparing)",
  },
  {
    id: "PCM-LXI",
    label: "Explainability Audit Receipt",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    icon: <BookOpen className="w-4 h-4" />,
    tagline: "Explainability audit results sealed into a CRTA chain — post-hoc method substitution, score inflation, and dataset cherry-picking are detectable",
    detail:
      "PCM-LXI EAR seals explainability evaluation results (explanationMethod, evalDatasetHash, topFeaturesHash, fidelityScore, auditedBy) into a CRTA chain. EAR-n = HMAC(key, modelId ∥ explanationMethod ∥ evalDatasetHash ∥ topFeaturesHash ∥ fidelityScore ∥ auditedBy ∥ issuedAt ∥ prevEarTag). EAR.1: method binding — retroactively substituting SHAP for LIME after a bad SHAP result changes the method field. EAR.2: fidelity binding — inflating the fidelity score (0.72 → 0.92) changes this field. EAR.3: features binding — the topFeaturesHash is SHA256 of the ordered feature importance list; selective omission of inconvenient high-weight features changes this hash. All produce a divergent chain. Maps NIST MEASURE 2.9, EU Art. 13 transparency. Route: POST /api/explainability.",
    math: "Explainability audit receipt tag binds method, eval dataset, feature hash, fidelity score, and auditor — field layout patent-pending",
    patent: "GP-#81 (preparing)",
  },
  {
    id: "PCM-LXII",
    label: "Incident Override Receipt",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "Human AI-decision overrides sealed into a CRTA chain — override erasure, auto-approve impersonation, and reason falsification are detectable",
    detail:
      "PCM-LXII IOR seals human override decisions (incidentId, aiRecommendation, humanDecision, overrideReason, overriddenBy) into a CRTA chain. IOR-n = HMAC(key, incidentId ∥ aiRecommendation ∥ humanDecision ∥ overrideReason ∥ overriddenBy ∥ issuedAt ∥ prevIorTag). IOR.1: erasure detection — deleting an override record breaks the chain sequence (prevIorTag at the next entry no longer matches). IOR.2: attribution binding — recording an AI auto-approve as a human decision with a forged email changes overriddenBy. IOR.3: reason binding — retroactively softening an embarrassing override reason changes this field. All produce a divergent chain — 'a human overrode this AI decision for this reason' is tamper-evident. Maps EU Art. 14 human oversight, NIST GOVERN 5.2. Route: POST /api/override.",
    math: "Override receipt tag binds incident ID, AI recommendation, human decision, override reason, and actor — field layout patent-pending",
    patent: "GP-#82 (preparing)",
  },
  {
    id: "PCM-LXIII",
    label: "Data Currency Receipt",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "Data freshness assessment sealed at deployment — staleness threshold creep, vintage falsification, and suppressed stale-blocked verdicts are detectable",
    detail:
      "PCM-LXIII DCR seals data freshness assessments (datasetVintage, stalenessThresholdDays, dataAgeAtDeploymentDays, verdict, approvedBy) at deployment authorization. DCR-n = HMAC(key, modelId ∥ datasetVintage ∥ stalenessThresholdDays ∥ dataAgeAtDeploymentDays ∥ verdict ∥ approvedBy ∥ issuedAt ∥ prevDcrTag). DCR.1: threshold binding — quietly raising the staleness threshold to justify a stale deployment changes this field. DCR.2: vintage binding — declaring a newer vintage than actual changes the datasetVintage. DCR.3: verdict binding — flipping 'stale-blocked' to 'fresh' changes the verdict field. All produce a divergent chain. Maps EU Art. 10 data quality, NIST MAP 3.1. Route: POST /api/datacurrency.",
    math: "Deprecation receipt tag binds model vintage, threshold, age, verdict, and approver identity — field layout patent-pending",
    patent: "GP-#83 (preparing)",
  },
  {
    id: "PCM-LXIV",
    label: "Post-Market Monitoring Receipt",
    color: "text-teal-300",
    border: "border-teal-400/30",
    bg: "bg-teal-400/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "Post-market monitoring check results sealed into a CRTA chain — suppressed failures, threshold creep, and metric substitution are all detectable",
    detail:
      "PCM-LXIV PMR seals monitoring check results (metricName, measuredValue, threshold, verdict, monitoredBy) into a CRTA chain. PMR-n = HMAC(key, modelId ∥ metricName ∥ measuredValue ∥ threshold ∥ verdict ∥ monitoredBy ∥ issuedAt ∥ prevPmrTag). PMR.1: verdict binding — suppressing a 'fail' verdict (changing to 'pass') changes this field and produces a divergent tag. PMR.2: threshold binding — silently raising the threshold after a near-miss to make the next check pass changes this field. PMR.3: metric binding — switching from 'accuracy' (failed) to 'precision' (passed) after a bad result changes metricName. All produce a divergent chain. Maps EU Art. 72 post-market surveillance, NIST MEASURE 2.7. Route: POST /api/postmarketmonitoring.",
    math: "Performance monitoring receipt tag binds metric name, value, threshold, verdict, and monitor identity — field layout patent-pending",
    patent: "GP-#84 (preparing)",
  },
  // ── Sprint 7: PCM-LXV–LXVIII · PQC × RTOS × Formal Compliance ─────────────
  {
    id: "PCM-LXV",
    label: "PQC-Signed Compliance Bundle Receipt",
    color: "text-purple-300",
    border: "border-purple-400/30",
    bg: "bg-purple-400/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "ML-DSA-65 signs the active CB chain head — any tampered compliance receipt breaks the quantum-safe signature",
    detail:
      "PCM-LXV PQCB bridges Family Q (post-quantum) and Family CB (AI governance): the CB chain head + bundle digest are signed with ML-DSA-65 (FIPS 204), and the signature hash is sealed into a HMAC CRTA chain. PQCB-n = HMAC(key, modelId ∥ cbChainHead ∥ bundleDigest ∥ mlDsaPublicKeyHash ∥ issuedAt ∥ prevPqcbTag). PQCB.1: any tampered CB sub-receipt changes the chain head → ML-DSA sig fails. PQCB.2: sigPayload binds cbChainHead committing all upstream receipts. PQCB.3: verification needs only the public key — forging requires breaking ML-DSA-65. Route: POST /api/pqc-compliance-bundle.",
    math: "Post-quantum codebook receipt tag binds model, codebook chain head, bundle digest, and ML-DSA public key — field layout patent-pending",
    patent: "GP-#85 (preparing)",
  },
  {
    id: "PCM-LXVI",
    label: "RTOS Task-Bound CRTA Receipt",
    color: "text-orange-300",
    border: "border-orange-400/30",
    bg: "bg-orange-400/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "CRTA chain bound to RTOS task context — task substitution, priority spoofing, and stack-overflow bypass are detectable",
    detail:
      "PCM-LXVI RTCR seals a CRTA chain to an RTOS task context (taskId, priorityLevel, stackBytesUsed, schedulerPolicy). RTCR-n = HMAC(key, taskId ∥ priorityLevel ∥ stackBytesUsed ∥ schedulerPolicy ∥ sifContextHash ∥ issuedAt ∥ prevRtcrTag). RTCR.1: task binding — changing taskId diverges the tag. RTCR.2: priority ordering — lower-priority task cannot claim higher-priority context. RTCR.3: stack footprint — stack-overflow bypass changes stackBytesUsed. Maps IEC 61508 SIL-2 task isolation, DO-178C §6.3.4, ARINC 653. Route: POST /api/rtos-task-crta.",
    math: "RTOS task compliance receipt tag binds task ID, priority, stack budget, policy, and SIF context — field layout patent-pending",
    patent: "GP-#86 (preparing)",
  },
  {
    id: "PCM-LXVII",
    label: "Formal Compliance Predicate Receipt",
    color: "text-violet-300",
    border: "border-violet-400/30",
    bg: "bg-violet-400/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "Declarative compliance predicates evaluated and sealed — SAT or UNSAT, non-compliance cannot be silenced",
    detail:
      "PCM-LXVII FCPR evaluates a declarative compliance predicate (EU AI Act Art. 13/22, NIST AI RMF GOVERN, ISO 42001 §6.2.2, CISA AI Security) against a set of CB receipt types. FCPR-n = HMAC(key, predicateId ∥ predicateHash ∥ z3Verdict ∥ witnessHash ∥ issuedAt ∥ prevFcprTag). FCPR.1: predicate binding — different predicate → different predicateHash → divergent tag. FCPR.2: witness integrity — forged SAT verdict without real witness produces divergent witnessHash. FCPR.3: UNSAT integrity — non-compliance is chained, not suppressed. Route: POST /api/formal-compliance-predicate.",
    math: "Formal compliance predicate receipt tag binds predicate hash, Z3 verdict, and witness — field layout patent-pending",
    patent: "GP-#87 (preparing)",
  },
  {
    id: "PCM-LXVIII",
    label: "RTOS PQC Key-Encapsulation Receipt",
    color: "text-purple-400",
    border: "border-purple-500/30",
    bg: "bg-purple-500/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "ML-KEM-768 bound to RTOS task context — first Q × R cross-family receipt, forward secrecy per task",
    detail:
      "PCM-LXVIII RPKER is the first cross-family (Q × R) receipt: binds an ML-KEM-768 key encapsulation to an RTOS task context from a prior RTCR chain. RPKER-n = HMAC(key, taskId ∥ rtcrChainHead ∥ mlKemPublicKeyHash ∥ sharedSecretHash ∥ kemNonce ∥ issuedAt ∥ prevRpkerTag). RPKER.1: shared-secret hash bound (secret never stored). RPKER.2: taskId + rtcrChainHead bind to a specific RTOS context. RPKER.3: unique kemNonce proves a fresh ML-KEM-768 encapsulation per receipt. Satisfies EO 14144 / NSM-10 CNSA 2.0 PQC migration for RTOS targets. Route: POST /api/rtos-pqc-kem.",
    math: "RTOS PQ key exchange receipt tag binds task, compliance chain head, ML-KEM public key, and nonce — field layout patent-pending",
    patent: "GP-#88 (preparing)",
  },
  // ── Sprint 8: rtosPCM FAM-S — Codec Core (PCM-LXIX–LXXII) ───────────────
  // Hardware-rooted in PCM MLC cell-state physics. Distinct from AtomBeam
  // Nucleus (software codec, RAM codebook): rtosPCM uses physical resistance
  // states as the encoding alphabet.
  {
    id: "PCM-LXIX",
    label: "Cell-State Encoder",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    icon: <Cpu className="w-4 h-4" />,
    tagline: "PCM MLC resistance states as an injective 2-bit encoding alphabet — physical cell states root the codec",
    detail:
      "PCM-LXIX CSE: rtosPCM FAM-S Codec Core. MLC cell states (SET/weak-SET/weak-RESET/RESET) form an injective 2-bit encoding alphabet. Distinct from Nucleus (software centroid codebook in RAM): the encoding alphabet is rooted in physical PCM resistance states. CSE.1: injectivity — encode(s) ≠ encode(t) for s ≠ t ∈ {0,1,2,3}. CSE.2: round-trip — decode(encode(s)) = s for all s. CSE.3: distinctness (spot-check). CSE.4: formal correctness predicate (FCP.1 ∧ FCP.2). Browser-safe lib — no server route (pure codec primitive).",
    math: "MLC_ALPHABET = {0→\"00\", 1→\"01\", 2→\"10\", 3→\"11\"}; CSE.1: encode injective; CSE.2: decode(encode(s))=s",
    patent: "GP-#89 (preparing)",
  },
  {
    id: "PCM-LXX",
    label: "Wear-Leveled Entropy Source",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    icon: <Activity className="w-4 h-4" />,
    tagline: "PCM endurance cycle count as a monotonically decreasing entropy bound — wear is a physical clock",
    detail:
      "PCM-LXX WES: rtosPCM FAM-S. PCM endurance cycle count quantifies how much encoding entropy a cell can still reliably contribute. wesEntropyBound(cell) = max(0, 1 − writeCycles/maxEndurance) × bitsPerCell. WES.1: non-negative — clamped at 0 on exhaustion. WES.2: monotone non-increasing as writeCycles increases (physics-enforced). wesGate(cell, requiredBits): returns true iff remaining entropy ≥ required bits. WES.4: exhausted cell (100% wear) returns 0 entropy. Browser-safe lib.",
    math: "wesEntropyBound = max(0, 1 − writeCycles/maxEndurance) × bitsPerCell; wesGate: bound ≥ requiredBits",
    patent: "GP-#90 (preparing)",
  },
  {
    id: "PCM-LXXI",
    label: "RTOS Write Attestation",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    icon: <Shield className="w-4 h-4" />,
    tagline: "RTOS scheduler-bound PCM write gate — per-cell authorized-writers list with auditable verdict",
    detail:
      "PCM-LXXI RWA: rtosPCM FAM-S. A PCM write operation is authorized only if the issuing RTOS task is in the per-cell authorized-writers list. Unauthorized writes produce a divergent HMAC tag when bound into the STC chain (FAM-T). RWA.1: authorized ⟺ taskId ∈ authorizedWriters. RWA.2: unauthorized write → chain divergence at next STC tag. RWA.3: empty list = cell write-locked. RWA.4: verdict reason cites taskId for auditability. Maps IEC 61508 §7.4 SIL-2 access control for PCM-scheduled writes. Browser-safe lib.",
    math: "RWA.1: authorized = taskId ∈ authorizedWriters; RWA.2: unauthorized → chain divergence at STC-n+1",
    patent: "GP-#91 (preparing)",
  },
  {
    id: "PCM-LXXII",
    label: "Formal Correctness Predicate",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    icon: <BookCheck className="w-4 h-4" />,
    tagline: "Source-level structural proof of rtosPCM encode↔decode correctness — no sorry, no Z3 runtime check",
    detail:
      "PCM-LXXII FCP: rtosPCM FAM-S. Structural predicate proving rtosPCM Cell-State Encoder (CSE) correctness. FCP.1: round-trip identity — decode(encode(s)) = s for all s ∈ {0,1,2,3}. FCP.2: injectivity — no two states share a code. Both proved by inspection of MLC_ALPHABET (4 entries, all distinct strings). fcpVerify() returns {roundTripOk, injectiveOk, verdictOk, witness}. verdictOk = FCP.1 ∧ FCP.2. Source-level proof; no sorry, no Z3 call at runtime. Browser-safe lib.",
    math: "FCP.1: ∀s∈{0,1,2,3}: decode(encode(s))=s; FCP.2: ∀s≠t: encode(s)≠encode(t); verdictOk=FCP.1∧FCP.2",
    patent: "GP-#92 (preparing)",
  },
  // ── Sprint 8: rtosPCM FAM-T — CRTA Chains (PCM-LXXIII–LXXVI) ────────────
  {
    id: "PCM-LXXIII",
    label: "State-Transition CRTA",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    icon: <Zap className="w-4 h-4" />,
    tagline: "CRTA chain sealing PCM MLC cell state transitions — substitution, chain, and address binding",
    detail:
      "PCM-LXXIII STC: rtosPCM FAM-T. CRTA chain over PCM MLC cell state transitions. STC-n = HMAC(key, cellAddr ∥ prevState ∥ nextState ∥ stateDelta ∥ issuedAt ∥ prevStcTag). stateDelta = sha256(cellAddr ∥ prevState ∥ nextState). STC.1: substitution detection — STC(s₁→s₂) ≠ STC(s₁→s₃) for s₂ ≠ s₃. STC.2: chain integrity — prevStcTag binds prior link; chain cannot be spliced. STC.3: address binding — changing cellAddr diverges stateDelta and HMAC. Maps IEC 61508 §7.4 SIL-2 PCM state integrity. Route: POST /api/stc-receipt.",
    math: "Cell state transition tag binds address, before/after states, and transition hash — field layout patent-pending",
    patent: "GP-#93 (preparing)",
  },
  {
    id: "PCM-LXXIV",
    label: "Wear-Epoch CRTA",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    icon: <Timer className="w-4 h-4" />,
    tagline: "PCM wear-cycle count as a monotonic hardware epoch — rollback produces chain divergence",
    detail:
      "PCM-LXXIV WEC: rtosPCM FAM-T. CRTA chain binding PCM wear-cycle epoch as a monotonically increasing hardware clock. WEC-n = HMAC(key, cellAddr ∥ wearEpoch ∥ epochHash ∥ issuedAt ∥ prevWecTag). epochHash = sha256(cellAddr ∥ wearEpoch). WEC.1: rollback detection — a lower wearEpoch bound into chain produces tag divergence. WEC.2: epoch integrity — epochHash prevents cellAddr/wearEpoch aliasing. Maps IEC 61508 §7.4 SIL-2 hardware memory lifecycle and NERC CIP-007 R1 authenticated hardware state. Route: POST /api/wec-receipt.",
    math: "Wear epoch tag binds cell address and wear epoch — field layout patent-pending",
    patent: "GP-#94 (preparing)",
  },
  {
    id: "PCM-LXXV",
    label: "Multi-Level Cell Receipt",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    icon: <Layers className="w-4 h-4" />,
    tagline: "ECC-aware hamming-distance gate on 2-bit MLC state — verdict bound in CRTA chain",
    detail:
      "PCM-LXXV MCR: rtosPCM FAM-T. ECC-aware CRTA receipt certifying 2-bit MLC cell state within hamming-distance epsilon of expected. MCR-n = HMAC(key, cellAddr ∥ observedState ∥ expectedState ∥ hammingDist ∥ epsilon ∥ verdict ∥ issuedAt ∥ prevMcrTag). MCR.1: hamming gate — hd(observed, expected) ≤ ε ⇒ PASS. MCR.2: verdict binding — forging PASS on a FAIL changes the HMAC tag. MCR.3: ECC-aware — ε=1 allows single-bit correction without false alarm. Maps IEC 61508 §7.4 SIL-2 ECC/CRC hardware memory correctness. Route: POST /api/mcr-receipt.",
    math: "Memory comparison receipt tag binds cell address, observed/expected values, Hamming distance, threshold, and verdict — field layout patent-pending",
    patent: "GP-#95 (preparing)",
  },
  {
    id: "PCM-LXXVI",
    label: "Read-Disturb Attestation",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    icon: <AlertTriangle className="w-4 h-4" />,
    tagline: "PCM read-disturb event chained as CRTA receipt — physical fault detection in the compliance record",
    detail:
      "PCM-LXXVI RDA: rtosPCM FAM-T. CRTA receipt detecting PCM read-disturb: the physical phenomenon where repeated reads alter cell resistance. RDA-n = HMAC(key, cellAddr ∥ readCount ∥ disturbThreshold ∥ disturbDetected ∥ disturbHash ∥ issuedAt ∥ prevRdaTag). RDA.1: disturb detection — readCount ≥ disturbThreshold ⇒ disturbDetected=true → chain diverges. RDA.2: count binding — inflating readCount changes disturbHash and HMAC tag. RDA.3: threshold binding — threshold change changes verdict. Maps IEC 61508 §7.4 SIL-2 hardware fault detection and ARINC 653 partition memory diagnostics. Route: POST /api/rda-receipt.",
    math: "Read-disturb audit tag binds cell address, read count, threshold, detection verdict, and context — field layout patent-pending",
    patent: "GP-#96 (preparing)",
  },
  // ── Sprint 9: rtosPCM FAM-U — VeriGate (PCM-LXXVII–LXXX) ───────────────
  {
    id: "PCM-LXXVII",
    label: "Hardware Anchor",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Anchor className="w-4 h-4" />,
    tagline: "VeriGate anchor rooted in PCM cell-state physics — sha256 commitment over resistance state + wear epoch",
    detail:
      "PCM-LXXVII RHA: rtosPCM FAM-U. VeriGate-compatible anchor commitment derived from a PCM cell's physical state. Distinct from software VeriGate anchors: the anchor root is a physical resistance state, not a software payload. cellStateHash = sha256(anchorCellAddr ∥ cellState ∥ wearEpoch). verigateAnchorTag = sha256(cellStateHash ∥ issuedAt). RHA-n = HMAC(key, anchorCellAddr ∥ cellStateHash ∥ wearEpoch ∥ verigateAnchorTag ∥ issuedAt ∥ prevRhaTag). RHA.1: cell binding. RHA.2: epoch binding. RHA.3: VeriGate compat. Maps NERC CIP-007 R1 and IEC 62443 §3.3.4 hardware root-of-trust. Route: POST /api/rha-receipt.",
    math: "Cell-state anchor: hash of address, state, and epoch fed into VeriGate anchor and CRTA chain tag — construction patent-pending",
    patent: "GP-#97 (preparing)",
  },
  {
    id: "PCM-LXXVIII",
    label: "Freshness Gate",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Clock className="w-4 h-4" />,
    tagline: "PCM wear counter as a hardware monotonic clock for VeriGate anchor freshness — physics-enforced",
    detail:
      "PCM-LXXVIII RFG: rtosPCM FAM-U. Freshness gate asserting a VeriGate anchor is within freshnessBound write cycles of a reference epoch (from a prior RHA receipt). RFG-n = HMAC(key, cellAddr ∥ wearEpoch ∥ referenceEpoch ∥ freshnessBound ∥ fresh ∥ issuedAt ∥ prevRfgTag). RFG.1: fresh = (wearEpoch − referenceEpoch) ≤ freshnessBound. RFG.2: bound binding — changing freshnessBound changes HMAC tag. RFG.3: epoch monotonicity — PCM wear counter only increases (physics-enforced). Maps NERC CIP-007 R1 hardware lifecycle staleness and IEC 62443 §3.3.4 hardware state freshness. Route: POST /api/rfg-receipt.",
    math: "Freshness gate: wear epoch within reference + bound; receipt tag binds address, epoch, reference, bound, and verdict — field layout patent-pending",
    patent: "GP-#98 (preparing)",
  },
  {
    id: "PCM-LXXIX",
    label: "Integrity Seal",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <Lock className="w-4 h-4" />,
    tagline: "Cross-layer PCM + payload integrity seal — physical disturb and software tampering both break the seal",
    detail:
      "PCM-LXXIX RIS: rtosPCM FAM-U. Tamper-evident seal combining a software payload hash with a PCM cell-state commitment. Physical write-disturb that changes the cell state changes cellStateCommitment, which changes combinedSeal — making tampering detectable across both physical and software layers simultaneously. cellStateCommitment = sha256(cellAddr ∥ cellState). combinedSeal = sha256(payloadHash ∥ cellStateCommitment). RIS-n = HMAC(key, payloadHash ∥ cellStateCommitment ∥ combinedSeal ∥ issuedAt ∥ prevRisTag). RIS.1/2/3: cross-layer binding. Maps EU AI Act Art. 15, NERC CIP-007 R1 integrity monitoring, IEC 62443 §3.3.4. Route: POST /api/ris-receipt.",
    math: "Combined integrity seal: hash of payload + cell-state hash; seal bound into CRTA chain tag — construction patent-pending",
    patent: "GP-#99 (preparing)",
  },
  {
    id: "PCM-LXXX",
    label: "Cross-Protocol Bridge",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    icon: <GitMerge className="w-4 h-4" />,
    tagline: "Formal bridge binding FAM-S → FAM-T → FAM-U into a single sha256 bridgeHash — full rtosPCM composition",
    detail:
      "PCM-LXXX RCP: rtosPCM FAM-U. Cross-protocol bridge receipt formally closing the rtosPCM composition: Codec Core (FAM-S) → CRTA Chains (FAM-T) → VeriGate (FAM-U). bridgeHash = sha256(stcChainHead ∥ wecChainHead ∥ rhaChainHead). RCP-n = HMAC(key, stcChainHead ∥ wecChainHead ∥ rhaChainHead ∥ bridgeHash ∥ protocolManifest ∥ issuedAt ∥ prevRcpTag). RCP.1: FAM-T binding — swapping stcChainHead or wecChainHead diverges bridgeHash. RCP.2: FAM-U binding — swapping rhaChainHead diverges bridgeHash. RCP.3: manifest binding. Maps EU AI Act Art. 9, NIST AI RMF GOVERN-1.4, ISO 42001 §6.1.2. Route: POST /api/rcp-receipt.",
    math: "Bridge hash aggregates three chain heads; bound into root checkpoint tag along with manifest — construction patent-pending",
    patent: "GP-#100 (preparing)",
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
            Live CRTA Chain — Nucleus Codec Frames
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
    label: "Nucleus Codec",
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

# Start the full Nucleus telemetry testbed (live PCM-I–OT-IV, CRTA chain, VeriGate gate)
pnpm --filter @workspace/atombeam-grid run dev

# Open in browser → /neurpac-telemetry
# Four mission profiles: Link 16 · UAS ISR · C2 · Sensor Fusion
# PCM Integration Testbed → /neurpac-testbed
# AI Governance Bridge    → /cyber-ai-governance`,
  },
];

// ─── Family Showcase data ─────────────────────────────────────────────────────

const FAMILY_GROUPS = [
  {
    id: "FAM-K",
    letter: "K",
    name: "Silicon & Codec",
    color: "text-amber-300",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    tagline: "Core PCM hardware primitives — wear, coherence, dual-port isolation, PUF keying, evolution, analog MLC, and geodesic tile routing.",
    pcms: ["PCM-I","PCM-II","PCM-III","PCM-IV","PCM-V","PCM-VI","PCM-VII","PCM-VIII"],
  },
  {
    id: "FAM-L",
    letter: "L",
    name: "Composition Theorems",
    color: "text-blue-400",
    border: "border-blue-500/30",
    bg: "bg-blue-500/10",
    tagline: "Isabelle/HOL proved compositions — wear-gated evolution (I × V), temporal norm gate (II × VI), PUF-keyed evolution (IV × V), wear-coherent phase gate (I × II).",
    pcms: ["PCM-IX","PCM-X","PCM-XI","PCM-XII"],
  },
  {
    id: "FAM-M",
    letter: "M",
    name: "Drift & Biometric",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    tagline: "Adversarial NORM drift detection (OLS slope gate) + biometric-bound PUF evolution (stolen-device resistance).",
    pcms: ["PCM-XIII","PCM-XIV"],
  },
  {
    id: "FAM-N",
    letter: "N",
    name: "Video & Quality",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    tagline: "Temporal video compression provenance — GCQ, QVQ, APWR, TRP, PQA, RQA, GBC, TPR, CSTB across PSNR/SSIM/GOP attestation chains.",
    pcms: ["PCM-XV","PCM-XVI","PCM-XVII","PCM-XVIII","PCM-XIX","PCM-XX","PCM-XXI","PCM-XXII","PCM-XXIII"],
  },
  {
    id: "FAM-P",
    letter: "P",
    name: "Gap Closures",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    tagline: "Extended wear-rotation, quantization provenance, port-key isolation, tile attestation, election eligibility, compliance evidence, and cross-codec binding gaps.",
    pcms: ["PCM-XXIV","PCM-XXV","PCM-XXVI","PCM-XXVII","PCM-XXVIII","PCM-XXIX","PCM-XXX","PCM-XXXI","PCM-XXXII","PCM-XXXIII","PCM-XXXIV","PCM-XXXV"],
  },
  {
    id: "FAM-Q",
    letter: "Q",
    name: "Post-Quantum",
    color: "text-purple-400",
    border: "border-purple-500/30",
    bg: "bg-purple-500/10",
    tagline: "CNSA 2.0 ready — PQC-signed provenance (PLPC/LWQP), hash-agile chain (HACR/PCM-XL), ML-DSA-65 CB bundle signing (PQCB/PCM-LXV), ML-KEM-768 × RTOS binding (RPKER/PCM-LXVIII).",
    pcms: ["PCM-XXXVI","PCM-XXXVII","PCM-XL","PCM-LXV","PCM-LXVIII"],
  },
  {
    id: "FAM-R",
    letter: "R",
    name: "OT/ICS Bridge",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    tagline: "PROBLEM #1 SOLVED — PLC firmware anchor, EWS change receipt, topology Merkle seal, SIS event chain, and RTOS task-bound CRTA receipt (RTCR/PCM-LXVI). IEC 62443 / IEC 61508 / NERC CIP native.",
    pcms: ["PCM-OT-I","PCM-OT-II","PCM-OT-III","PCM-OT-IV","PCM-LXVI"],
    problemSolved: true as const,
  },
  {
    id: "FAM-CB",
    letter: "CB",
    name: "AI Governance",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    tagline: "25 CRTA-chained compliance receipts mapping EU AI Act, NIST AI RMF, ISO 42001, and CISA AI — HOR through PMR plus formal predicate evaluation (FCPR/PCM-LXVII).",
    pcms: [
      "PCM-XLI","PCM-XLII","PCM-XLIII","PCM-XLIV","PCM-XLV","PCM-XLVI",
      "PCM-XLVII","PCM-XLVIII","PCM-XLIX","PCM-L","PCM-LI","PCM-LII",
      "PCM-LIII","PCM-LIV","PCM-LV","PCM-LVI","PCM-LVII","PCM-LVIII",
      "PCM-LIX","PCM-LX","PCM-LXI","PCM-LXII","PCM-LXIII","PCM-LXIV",
      "PCM-LXVII",
    ],
  },
  // ── Sprint 8: Guardian Posse™ rtosPCM FAM-S — Codec Core ──────────────
  {
    id: "FAM-S",
    letter: "S",
    name: "rtosPCM Codec Core",
    owner: "Guardian Posse™",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    tagline: "Hardware-rooted PCM MLC encoding (GP-owned): injective cell-state alphabet, wear-leveled entropy, RTOS write attestation, formal correctness predicate (CSE/WES/RWA/FCP). Distinct from Nucleus software codebook.",
    pcms: ["PCM-LXIX","PCM-LXX","PCM-LXXI","PCM-LXXII"],
  },
  // ── Sprint 8: Guardian Posse™ rtosPCM FAM-T — CRTA Chains ─────────────
  {
    id: "FAM-T",
    letter: "T",
    name: "rtosPCM CRTA Chains",
    owner: "Guardian Posse™",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    tagline: "CRTA chains over PCM physical state (GP-owned): state-transition receipt (STC), wear-epoch chain (WEC), ECC-aware cell receipt (MCR), read-disturb attestation (RDA).",
    pcms: ["PCM-LXXIII","PCM-LXXIV","PCM-LXXV","PCM-LXXVI"],
  },
  // ── Sprint 9: Guardian Posse™ rtosPCM FAM-U — VeriGate ─────────────────
  {
    id: "FAM-U",
    letter: "U",
    name: "rtosPCM VeriGate",
    owner: "Guardian Posse™",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    tagline: "VeriGate on PCM hardware state (GP-owned): hardware anchor (RHA), wear-counter freshness gate (RFG), cross-layer integrity seal (RIS), cross-protocol composition bridge (RCP). Closes FAM-S → FAM-T → FAM-U composition.",
    pcms: ["PCM-LXXVII","PCM-LXXVIII","PCM-LXXIX","PCM-LXXX"],
  },
  // ── Sprint 10: Guardian Posse™ rtosPCM FAM-V — Production Bridge ─────────
  {
    id: "FAM-V",
    letter: "V",
    name: "rtosPCM Production Bridge",
    owner: "Guardian Posse™",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    tagline: "Production-Bridge layer (GP-owned): HAL firmware attestation (HAR), N-of-M cell-array consensus (ACR), IEC 61508 scrub-cycle receipt (SCR), cold-boot chain continuity (CBR). Bridges rtosPCM toward production-readiness.",
    pcms: ["PCM-LXXXI","PCM-LXXXII","PCM-LXXXIII","PCM-LXXXIV"],
  },
  // ── Sprint 10: Guardian Posse™ rtosPCM FAM-W — Lifecycle & Compliance ─────
  {
    id: "FAM-W",
    letter: "W",
    name: "rtosPCM Lifecycle & Compliance",
    owner: "Guardian Posse™",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    tagline: "Lifecycle & Compliance layer (GP-owned): cell retirement receipt (CRR), dual-time anchor (DTA), firmware update migration (FUM), compliance audit bundle export (CAB). Full FAM-S/T/U/V/W lifecycle under one HMAC chain.",
    pcms: ["PCM-LXXXV","PCM-LXXXVI","PCM-LXXXVII","PCM-LXXXVIII"],
  },
  // ── Sprint 11: Guardian Posse™ rtosPCM FAM-X — Power-Adaptive Encoding ─────
  {
    id: "FAM-X",
    letter: "X",
    name: "rtosPCM Power-Adaptive Encoding",
    owner: "Guardian Posse™",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    tagline: "Power-Adaptive Encoding (GP-owned): power budget receipt (PBR) seals encoding tier from live headroom, wear-cost encoding receipt (WCR) weights codeword allocation, thermal headroom receipt (THR) throttles writes, efficiency cascade receipt (ECR) = compRatio × powerRatio × wearRatio.",
    pcms: ["PCM-LXXXIX","PCM-XC","PCM-XCI","PCM-XCII"],
  },
  // ── Sprint 11: Guardian Posse™ rtosPCM FAM-Y — Production SDK Integrity ─────
  {
    id: "FAM-Y",
    letter: "Y",
    name: "rtosPCM Production SDK Integrity",
    owner: "Guardian Posse™",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    tagline: "Production SDK Integrity (GP-owned): SDK binary hash sealed at build time (SPA), version × capability matrix receipt (VMR), authorized update channel binding (UCB), on-load self-verification receipt (SVR) = sha256(binary ∥ spaTag ∥ vmrTag). Closes FAM-Y composition.",
    pcms: ["PCM-XCIII","PCM-XCIV","PCM-XCV","PCM-XCVI"],
  },
  // ── Sprint 12: Guardian Posse™ rtosPCM FAM-Z — Boot Posture Attestation ─────
  {
    id: "FAM-Z",
    letter: "Z",
    name: "rtosPCM Boot Posture Attestation",
    owner: "Guardian Posse™",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    tagline: "Boot Posture Attestation (GP-owned): a single RTOS boot-time receipt sealing device identity (IA), firmware hash (SI), CNSA 2.0 algorithm boundary (SC), task capability scope (AC), and audit chain anchor (AU) — bparRoot = sha256(deviceId ∥ firmwareHash ∥ sorted(algos) ∥ sorted(caps)); cross-family CMMC bridge in one chain link.",
    pcms: ["PCM-XCVII"],
  },
  // ── Sprint 13: QS PCM FAM-AA — Regulatory Calculation Receipt ───────────────
  {
    id: "FAM-AA",
    letter: "AA",
    name: "QS Regulatory Calculation Receipt",
    owner: "Guardian Posse™",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    tagline: "QS Regulatory Calculation Receipt (GP-owned): seals every Guardian QS calculator run — calcId, calcVersion, inputHash, outputHash, and regulation citation — into a HMAC-chained tamper-evident receipt; rcrRoot = sha256(6 dimensions). Any post-hoc alteration of inputs, outputs, or regulation mapping is detected by rcrRoot divergence. CMMC AU.2-3.3.1, AC.3-3.1.2, IA.3-3.5.3; NRC 10 CFR 20.2003, 10 CFR 50.75(g), NUREG-1757 Vol.1 §4.2.",
    pcms: ["PCM-XCVIII"],
  },
  // ── Sprint 14: QS PCM FAM-AB — Site Photo + Video Evidence Receipts ──────
  {
    id: "FAM-AB",
    letter: "AB",
    name: "QS Site Photo + Video Evidence Receipts",
    owner: "Guardian Posse™",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    tagline: "Site Photo Evidence Receipt (SPER, GP-owned): three-way composition — BPAR device identity ∘ VeriGate dual image anchor (pHash + SHA-256) ∘ survey plan reference → one CRTA chain link at capture time; sperRoot = sha256(deviceId ∥ imagePhash ∥ imageSha256 ∥ surveyPlanRef ∥ captureTimestamp ∥ geoTag). Site Survey Video Receipt (SSVR): extends GBC/PCM-XXI frame-Merkle to full video sessions; framesMerkleRoot = sha256(frame0…frameN); any tampered frame, session boundary drift, or device re-attribution detected by ssvrRoot divergence. CMMC: SI.1-3.14.1, AU.2-3.3.1, IA.3-3.5.3. NRC: NUREG-1757 §4.3, MARSSIM §5.5.2, 10 CFR 20.1501.",
    pcms: ["PCM-XCIX", "PCM-C"],
  },
  // ── Sprint 16: Legal Engine PCM FAM-AD — Legal Engine Compliance Chain Receipts ──
  {
    id: "FAM-AD",
    letter: "AD",
    name: "Legal Engine Compliance Chain Receipts",
    owner: "Guardian Posse™",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    tagline: "Legal Engine Configuration Receipt (LECR, GP-owned): seals engine config at deployment — lecrRoot = sha256(modelId ∥ promptHash ∥ tempThreshold ∥ calibrationParamHash ∥ engineVersion ∥ deployedAt); any model swap, prompt injection, or calibration drift detected. Strengthens Invention #04 and NIST AI RMF GOVERN. Regulatory Corpus Freshness Receipt (RCFR): seals each regulation version — rcfrRoot = sha256(corpusId ∥ corpusVersion ∥ rulesHash ∥ effectiveDate ∥ jurisdiction); proves which ABA/NIST/EU AI Act version governed each run. ABA 1.1 (current law) + EU AI Act Art. 13. Agent Quorum Integrity Receipt (AQIR): seals per-run quorum gate — aqirRoot = sha256(runId ∥ agentCount ∥ kappaThreshold ∥ outlierCutoff ∥ quorumAlgorithm ∥ quorumResult); closes trust gap in Invention #13 (Multi-Agent Consensus Gate). NIST AI RMF MEASURE + EU AI Act Art. 14.",
    pcms: ["PCM-CIII", "PCM-CIV", "PCM-CV"],
  },
  // ── Sprint 15: Talent Scout PCM FAM-RC — Recruiting Chain Receipts ──────
  {
    id: "FAM-RC",
    letter: "RC",
    name: "Talent Scout Recruiting Chain Receipts",
    owner: "Guardian Posse™",
    color: "text-indigo-400",
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/10",
    tagline: "Recruiting Candidate Chain Receipt (RCCR, GP-owned): seals each pipeline event (outreach/interview/offer/hire) — rccrRoot = sha256(candidateId ∥ sequenceId ∥ scoutId ∥ eventType ∥ eventHash ∥ eventTimestamp); any pipeline-stage forgery or message-body alteration detected by rccrRoot divergence. Sequence Integrity Receipt (SIR): seals the sequence configuration at launch — configHash = sha256(JSON.stringify(config)); sirRoot = sha256(5 dimensions); any post-launch template change, targeting-criteria drift, or scoring-threshold edit detected. EEOC/FTC documented audit trail; GDPR Art. 22 / NY Local Law 144 AI-recruiting compliance. CMMC: AU.2-3.3.1, AC.3-3.1.2, IA.3-3.5.3.",
    pcms: ["PCM-CI", "PCM-CII"],
  },
  // ── AI Governance Inspector Chains — FAM-AIG through FAM-APV ──────────────
  {
    id: "FAM-AIG",
    letter: "AIG",
    name: "AI Inference Governance",
    owner: "Guardian Posse™",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    tagline: "6 CRTA-chained governance receipts sealing model version, inference runtime, decision class, explanation attribution, and EU AI Act Article 72/86 compliance per inference event — INF-CR, MVR-SR, DEC-AR, EXP-CR, GOV-BR, AIA-PR (GP-#234–#239). Inspector problem: employer controls the logs. The INF-CR is sealed at the inference runtime before the result reaches any employer-controlled system.",
    pcms: ["INF-CR","MVR-SR","DEC-AR","EXP-CR","GOV-BR","AIA-PR"],
    link: "/ai-governance-chain" as const,
  },
  {
    id: "FAM-TDP",
    letter: "TDP",
    name: "Training Data Provenance",
    owner: "Guardian Posse™",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    tagline: "6 CRTA-chained data receipts sealing dataset composition, labeling quality, train/test split integrity, bias assessment, retention lifecycle, and consent scope — DSC-CR, LAB-SR, SPL-AR, BIA-CR, PRV-BR, TDA-PR (GP-#240–#245). Inspector problem: Amazon 2018 — training data provenance entirely internal; no external audit path. DSC-CR seals demographic stratification hash at dataset construction time.",
    pcms: ["DSC-CR","LAB-SR","SPL-AR","BIA-CR","PRV-BR","TDA-PR"],
    link: "/training-data-chain" as const,
  },
  {
    id: "FAM-MDS",
    letter: "MDS",
    name: "Model Drift Surveillance",
    owner: "Guardian Posse™",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    tagline: "6 CRTA-chained monitoring receipts sealing distributional distance, performance metrics, threshold breach, retraining events, service continuity, and FDA PCCP compliance — DRF-CR, PER-SR, THR-AR, RTG-CR, SRV-BR, MDS-PR (GP-#246–#251). Inspector problem: FDA AI/ML SaMD — manufacturer holds the monitoring data. THR-AR seals the threshold breach at detection time; manufacturer cannot retroactively adjust which threshold applied.",
    pcms: ["DRF-CR","PER-SR","THR-AR","RTG-CR","SRV-BR","MDS-PR"],
    link: "/model-drift-chain" as const,
  },
  {
    id: "FAM-AEX",
    letter: "AEX",
    name: "AI Explainability & Contestation",
    owner: "Guardian Posse™",
    color: "text-pink-400",
    border: "border-pink-500/30",
    bg: "bg-pink-500/10",
    tagline: "6 CRTA-chained explainability receipts sealing counterfactual decision, adverse action codes bound to model weights, contestation chain, and audit log access — CFD-CR, ADV-SR, CON-AR, AUD-CR, EXP-BR, AEX-PR (GP-#252–#257). Inspector problem: Apple Card 2019 — Goldman's adverse action codes self-reported; no chain from model computation to explanation. CFD-CR seals the counterfactual at inference time.",
    pcms: ["CFD-CR","ADV-SR","CON-AR","AUD-CR","EXP-BR","AEX-PR"],
    link: "/ai-explainability-chain" as const,
  },
  {
    id: "FAM-ARI",
    letter: "ARI",
    name: "AI Regulatory Incident Reporting",
    owner: "Guardian Posse™",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    tagline: "6 CRTA-chained incident receipts sealing detection timestamp, severity classification, notification timeline, remediation commitment, and EU AI Act Article 73 compliance — INC-CR, SEV-SR, NTF-AR, REM-CR, IRI-BR, ARI-PR (GP-#258–#263). Inspector problem: Epic Deterioration Index 2021 — racial disparity found internally, no public incident report. INC-CR seals detection timestamp before the incident enters any provider-controlled reporting system.",
    pcms: ["INC-CR","SEV-SR","NTF-AR","REM-CR","IRI-BR","ARI-PR"],
    link: "/ai-incident-chain" as const,
  },
  {
    id: "FAM-APV",
    letter: "APV",
    name: "AI Procurement Vendor Audit",
    owner: "Guardian Posse™",
    color: "text-indigo-400",
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/10",
    tagline: "6 CRTA-chained procurement receipts sealing vendor claims, benchmark integrity, local population performance, contract obligations, and EU AI Act Article 25 / OMB M-24-10 compliance — VND-CR, BNK-SR, LOC-AR, CTR-CR, PRC-BR, APV-PR (GP-#264–#269). Inspector problem: COMPAS 2016 — Northpointe never disclosed model or training data to Broward County. VND-CR seals every claim at claim time, bound to the model artifact hash.",
    pcms: ["VND-CR","BNK-SR","LOC-AR","CTR-CR","PRC-BR","APV-PR"],
    link: "/ai-procurement-chain" as const,
  },
  {
    id: "FAM-HR",
    letter: "HR",
    name: "Humanoid Robots",
    owner: "Guardian Posse™",
    color: "text-lime-400",
    border: "border-lime-500/30",
    bg: "bg-lime-500/10",
    tagline: "8 CRTA-chained cognitive-persistence receipts for humanoid robots — PMR-CR, CBC-CR, ETC-SR, WES-HR, KSR-CR, EMR-CR, CGB-CR, RCP-CR (GP-#162–#169). The persistent cognitive machine primitive: seal full cognitive state before any power event, verify byte-identical restore on wakeup, chain task provenance across the full robot lifetime. ISO 10218 / IEC 62443 / EU AI Act Art. 15. All Proposed.",
    pcms: ["PMR-CR","CBC-CR","ETC-SR","WES-HR","KSR-CR","EMR-CR","CGB-CR","RCP-CR"],
    link: "/pcm-humanoid" as const,
  },
  {
    id: "FAM-PR",
    letter: "PR",
    name: "Prosthetic Limbs",
    owner: "Guardian Posse™",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    tagline: "8 CRTA-chained receipts for adaptive prosthetic devices — LMP-CR, FCP-CR, ESM-CR, ADR-CR, SCS-CR, WSP-SR, BFR-CR, FDR-CR (GP-#170–#177). A battery swap should not erase weeks of learned motor patterns. LMP-CR seals the full grasp codebook; BFR-CR proves the restored state matches the enrolled patient. FDA Class III PMA / IEC 62304 Class C / ISO 13485. All Proposed.",
    pcms: ["LMP-CR","FCP-CR","ESM-CR","ADR-CR","SCS-CR","WSP-SR","BFR-CR","FDR-CR"],
    link: "/pcm-prosthetics" as const,
  },
  {
    id: "FAM-SG",
    letter: "SG",
    name: "Surgical Robots",
    owner: "Guardian Posse™",
    color: "text-purple-400",
    border: "border-purple-500/30",
    bg: "bg-purple-500/10",
    tagline: "6 CRTA-chained receipts for intraoperative cognitive continuity — PMC-CR, ORE-SR, SPC-CR, ITC-CR, TSR-SR, TRB-CR (GP-#178–#183). A power event mid-procedure is a patient safety event. PMC-CR seals the intraoperative cognitive state; ITC-CR prevents retained foreign objects; TRB-CR bridges the full OR cognitive state to the time-out record. IEC 62304 Class C / ISO 14971 / FDA SaMD / Joint Commission NPSG. All Proposed.",
    pcms: ["PMC-CR","ORE-SR","SPC-CR","ITC-CR","TSR-SR","TRB-CR"],
    link: "/pcm-surgical" as const,
  },
  {
    id: "FAM-SR",
    letter: "SR",
    name: "Space Robots",
    owner: "Guardian Posse™",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    tagline: "8 CRTA-chained receipts for fully self-sovereign space robotics — ECL-CR, MSC-CR, TRS-CR, AUG-SR, MCR-CR, SOL-CR, RAD-SR, RMV-CR (GP-#198–#205). 16 eclipse cycles per day in LEO; 14-day lunar nights; 40min–9hr round-trip to Mars. ECL-CR seals cognitive state on orbital schedule; RAD-SR dual-ledger separates radiation degradation from operational wear. NASA-STD-8739.8 / ECSS-E-ST-40C / MIL-HDBK-516C. All Proposed.",
    pcms: ["ECL-CR","MSC-CR","TRS-CR","AUG-SR","MCR-CR","SOL-CR","RAD-SR","RMV-CR"],
    link: "/pcm-space-robots" as const,
  },
  {
    id: "FAM-UW",
    letter: "UW",
    name: "Underwater ROVs",
    owner: "Guardian Posse™",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/10",
    tagline: "8 CRTA-chained receipts for subsea cognitive autonomy — PDC-CR, SSM-CR, ACU-SR, PIC-CR, PTA-SR, MLM-SR, TDC-SR, MRC-SR (GP-#206–#213). No RF below 50m. PDC-CR seals cognitive state at pressure-induced shutdown; ACU-SR verifies updates delivered via acoustic modem; TDC-SR seals state at tether-disconnect emergency; MRC-SR chains 50+ dives in a 30-day pipeline survey. DNV-ST-0111 / ISO 13628 / OSPAR. All Proposed.",
    pcms: ["PDC-CR","SSM-CR","ACU-SR","PIC-CR","PTA-SR","MLM-SR","TDC-SR","MRC-SR"],
    link: "/pcm-underwater-rov" as const,
  },
  {
    id: "FAM-AC",
    letter: "AC",
    name: "Authority Continuity",
    owner: "Guardian Posse™",
    color: "text-green-400",
    border: "border-green-500/30",
    bg: "bg-green-500/10",
    tagline: "4 HMAC-chained receipts closing the governance seam between hardware-rooted execution integrity and policy-layer authority continuity (GP-#214–#217). PAC-CR binds the active policy predicate hash into every RTOS tick — silent policy drift diverges the chain. DSB-CR seals the delegation chain state — scope shrinkage between grant and execution is detected and chained. EEB-CR binds evidence freshness windows — the exact tick a credential lapses is permanently chained. ACM-BR is the explicit integration seam: bridgeHash = sha256(pcmTickHead ∥ PAC ∥ DSB ∥ EEB) — any external governance layer binds its SHA-256 chain here without protocol changes. EU AI Act Art. 9/22/53 · NIST AI RMF GOVERN 1.7/6.2 · NIST SP 800-207 ZTA §4.3/4.4 · CMMC 2.0 IA.3.083. All Proposed.",
    pcms: ["PAC-CR","DSB-CR","EEB-CR","ACM-BR"],
    link: "/pcm-authority-continuity" as const,
  },
  {
    id: "FAM-ND",
    letter: "ND",
    name: "OT Network Defense",
    owner: "Guardian Posse™",
    color: "text-red-400",
    border: "border-red-500/30",
    bg: "bg-red-500/10",
    tagline: "4 HMAC-chained receipts closing the evidence gap between zone segmentation posture and active network attack detection (GP-#218–#221). NDR-CR seals OT protocol packet observations — unauthorized function codes (Modbus FC=6 on a read-only segment) are detected and chained. DMZ-CR binds DMZ host configuration at each scan window — silent malware-installed listeners diverge the chain. EWT-CR chains east-west traffic flows against an approved pair matrix — lateral movement from a compromised EWS to an RTU is chained at the exact tick. ZEF-CR seals outbound zone volume over a configurable window — historian exfiltration through an approved port to an unexpected CIDR is permanently receipted. ISA/IEC 62443-3-3 SR-5.2/6.2/7.6 · NERC CIP-007-6 R3/R4 · NERC CIP-010-4 R1 · NIST 800-82 SI-4/CM-2/SC-7. MITRE ATT&CK for ICS T0869/T0866/T0812/T0884. All Proposed.",
    pcms: ["NDR-CR","DMZ-CR","EWT-CR","ZEF-CR"],
    link: "/ot-network-defense" as const,
  },
  {
    id: "FAM-AG",
    letter: "AG",
    name: "AI Governance Evidence",
    owner: "Guardian Posse™",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    tagline: "4 HMAC-chained receipts closing the evidence gap between AI system deployment integrity and AI governance compliance at the exact inference tick (GP-#222–#225). MIA-CR seals the deployed model artifact hash and inference configuration — a silently swapped model binary or a post-approval temperature raise diverges the chain. IAR-CR seals every inference request/response pair (inputHash, outputHash, modelVersion, latencyMs) — a doctored response or version substitution is permanently detectable. ACL-CR chains the authorization decision per requestor and scope — scope creep (caller granted GPT-4 access on a GPT-3.5 authorization) is receipted at the grant tick. RDP-CR binds the regulatory governance posture (EU AI Act risk level, NIST AI RMF tier, ABA Opinion 512 compliance) to the IAR-CR inference tag — closing the 'what was the governance posture when the AI said that?' gap. EU AI Act Art. 9/12/13/17/52 · NIST AI RMF MAP 1.5/MEASURE 2.5/GOVERN 1.7/6.2 · NIST SP 800-53 AU-2/AU-12 · CMMC AC.2.005/AC.3.017 · ABA Formal Opinion 512. All Proposed.",
    pcms: ["MIA-CR","IAR-CR","ACL-CR","RDP-CR"],
    link: "/ai-governance-evidence" as const,
  },
  {
    id: "FAM-CM",
    letter: "CM",
    name: "Configuration Management Evidence",
    owner: "Guardian Posse™",
    color: "text-blue-400",
    border: "border-blue-500/30",
    bg: "bg-blue-500/10",
    tagline: "4 HMAC-chained receipts closing the evidence gap between the CNTA topology anchor and any subsequent authorized or unauthorized change to the approved baseline (GP-#226–#229). CFG-CR seals the approved configuration snapshot per OT asset (PLC, RTU, HMI, historian) — firmware version, tag addresses, and I/O BOM committed at the approval tick. CHG-CR seals each authorized change against the baseline — pre/post config hashes, scope delta, and CAB receipt tag all bound (bypassing the CAB process leaves no CHG-CR, and the next DFT-CR will find the hash diverging). DFT-CR seals detected unauthorized drift at the exact scan tick — expected hash vs observed hash, specific drift items, and severity all chained (severity downgrade diverges tag permanently). CAB-CR seals the Change Advisory Board decision — quorum, vote outcome, member hash, and maintenance window committed (backdated CAB receipts diverge from the CHG-CR issuedAt chain). NERC CIP-010-4 R1/R1.1/R1.2/R2 · ISA/IEC 62443-2-1 §4.3.4 · NIST SP 800-82 CM-2/CM-3/CM-6/CM-8 · CMMC CM.2.061/CM.2.062/CM.3.068. All Proposed.",
    pcms: ["CFG-CR","CHG-CR","DFT-CR","CAB-CR"],
    link: "/config-mgmt-evidence" as const,
  },
  {
    id: "FAM-IR",
    letter: "IR",
    name: "Incident Response Evidence",
    owner: "Guardian Posse™",
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/10",
    tagline: "4 HMAC-chained receipts closing the evidence gap between attack detection (FAM-ND) or drift detection (FAM-CM) and remediation closure (GP-#230–#233). INC-CR seals the incident at classification time — the NDR-CR or DFT-CR detection tag, severity tier, affected assets, and classifying analyst all bound (retroactive severity downgrade from SEV-1 to SEV-4 diverges tag). CTN-CR seals each containment action — isolation type, target asset scope, and authorizing role chained (unauthorized containment of out-of-scope assets diverges tag). EVD-CR seals forensic evidence collection — artifact hash per collected file (pcap, historian export, ladder logic backup), collection method, and chain of custody all bound (tampering any artifact diverges the root hash permanently). RCA-CR closes the incident chain — root cause determination tied to the EVD-CR tag, contributing factors, remediation plan, and regulatory notification status all committed (suppressing NERC E-ISAC notification diverges tag). NIST SP 800-61r2 §3.2/3.3/3.4 · NERC CIP-008-6 R1/R2/R3/R3.2 · ISA/IEC 62443-2-1 §4.3.6 · CMMC IR.2.092/IR.2.093/IR.3.098. All Proposed.",
    pcms: ["INC-CR","CTN-CR","EVD-CR","RCA-CR"],
    link: "/incident-response-evidence" as const,
  },
  {
    id: "FAM-IT",
    letter: "IT",
    name: "IT/OT Bridge Evidence",
    owner: "Guardian Posse™",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/10",
    tagline: "4 HMAC-chained receipts sealing the L3.5 industrial DMZ boundary — the primary initial-access vector for 70% of OT incidents (GP-#234–#237). DMZ-CR seals the approved DMZ posture (gateway type, protocol list, remote access policy) at baseline time — a data diode downgraded to a standard firewall diverges the tag. IAM-CR seals the IT/OT identity posture per principal (AD groups, MFA enrollment state, access scope, expiry) — a compromised IT credential with OT access scope that bypasses MFA diverges IAM.3. DXF-CR seals each approved data flow across the IT/OT boundary (historian→BI, IIoT cloud connector, ERP→MES) with directionality and volume constraints — an unauthorized exfiltration path to an external cloud endpoint diverges DXF.3. RAS-CR seals each remote access session (VPN, jump server, vendor) with a session activity hash — a threat actor substituting lateral movement for legitimate historian reads diverges RAS.3 permanently. NERC CIP-005-6 R1/R2/R2.3 · ISA/IEC 62443-3-3 SR 5.2/1.1/1.13 · NIST SP 800-82 SC-7/IA-2/AC-4/AC-17 · CMMC SC.3.187/IA.3.083/AC.2.006. All Proposed.",
    pcms: ["DMZ-CR","IAM-CR","DXF-CR","RAS-CR"],
    link: "/it-ot-bridge" as const,
  },
  {
    id: "FAM-DA",
    letter: "DA",
    name: "Distributed Architecture Evidence",
    owner: "Guardian Posse™",
    color: "text-green-400",
    border: "border-green-500/30",
    bg: "bg-green-500/10",
    tagline: "4 HMAC-chained receipts closing the evidence gap in distributed OT deployments — pipelines, power grids, water treatment networks with multiple sites (GP-#238–#241). WAN-CR seals the approved inter-site WAN topology (MPLS/SD-WAN circuits, firewall rules, latency bounds) — a rogue node inserted in the MPLS path between sites diverges the circuit topology hash. SIT-CR seals each site's identity (Purdue zone topology hash, active PCM chain heads, site-unique key fingerprint) — a compromised site with a modified PLC topology diverges from its identity hash. REP-CR seals historian replication between sites (source SIT-CR tag, data window, row count, content hash) — deleted anomaly rows or tampered historian data diverges REP.4 permanently. SYN-CR seals cross-site time synchronization state (GPS/NTP source, max drift bound, per-site sync state) — a site with NTP drift exceeding the bound is flagged, invalidating cross-site forensic correlation. NERC CIP-002-5 R1/CIP-005-6 R1/CIP-007-6 R3 · ISA/IEC 62443-3-2 §4.1/62443-3-3 SR 5.2/6.1/6.2 · NIST SP 800-82 RA-2/SC-7/AU-8/AU-9 · IEEE 1588 PTP. All Proposed.",
    pcms: ["WAN-CR","SIT-CR","REP-CR","SYN-CR"],
    link: "/distributed-arch" as const,
  },
  {
    id: "FAM-NP",
    letter: "NP",
    name: "Nucleus Deployment Evidence",
    owner: "Guardian Posse™",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    tagline: "8 HMAC-chained receipts across two phases — Secure Deployment (GP-#242–#245) and Telemetry Channel (GP-#246–#249) — proving the Nucleus/VeriGate instance at each distributed OT site is the canonical build, running with the correct site-specific key, transmitting over an authenticated mTLS channel, with every bundle VeriGate-verified and every site's coverage permanently aggregated. Phase 1: INS-CR seals the binary install against the canonical build hash anchored to the site's SIT-CR identity — a swapped binary diverges INS.2 permanently. PRV-CR seals key provisioning via KDF(master,siteId) — a cloned key from another site diverges the derivation path. HLT-CR seals the running instance health (version, encode ticks, chain head, codec stats) — a rogue stub with zero encode history diverges HLT.4. DPL-CR folds INS+PRV+HLT+engineer IAM-CR into one auditable deployment record. Phase 2: MTL-CR seals the mTLS session cert fingerprints — a MITM rogue certificate diverges MTL.1. BDL-CR seals each PCM bundle with sequence number and site SIT-CR anchor — replayed bundles diverge BDL.3. VFY-CR seals VeriGate's verification outcome (bundle digest, pHash delta, CRTA chain tag, verdict) — verdicts are bound and cannot be retroactively changed. AGG-CR seals the cross-site coverage view — a silently absent site is permanently flagged in AGG.3, no gap erasure possible. NERC CIP-010-3/005-6/007-6 R1.6/R2.1/R4/R5/R6.1 · ISA/IEC 62443-2-2/3-3 SR 7.7/4.1/3.1/6.1 · NIST SP 800-52r2/147B/133r2/82 · CMMC SI.2.216/SC.3.177/AU.3.045. All Proposed.",
    pcms: ["INS-CR","PRV-CR","HLT-CR","DPL-CR","MTL-CR","BDL-CR","VFY-CR","AGG-CR"],
    link: "/neurpac-deployment" as const,
  },
  {
    id: "FAM-OP",
    letter: "OP",
    name: "Nucleus Operational Evidence",
    owner: "Guardian Posse™",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    tagline: "4 HMAC-chained receipts that continuously re-seal the Nucleus codec's operating state after FAM-NP deployment — because INS-CR proves the binary was clean at install time, but only FAM-OP proves it stays clean (GP-#250–#253). ENC-CR seals the runtime encode parameters (algo version, block size, codebook ID, quantization mode) against the DPL-CR deployment config hash — a remote maintenance session that changes the block size from 256 to 512 diverges ENC.2 permanently, even though INS-CR still passes. CRD-CR seals the rolling compression ratio statistics against the deployment baseline using a z-score drift model — a lossless codec whose CR drops from 0.918 to 0.735 is running in a different mode or encoding adversarially injected data; the drift flag is bound and cannot be retroactively cleared. CBK-CR seals the codebook state (ID, content hash, age, entropy score) — Site-01's codebook loaded at Site-03 diverges CBK.1; a codebook not refreshed within policy diverges CBK.3; a degraded codebook with duplicate entries diverges CBK.4. FLT-CR seals fleet-wide encoder consistency across all sites — a site whose CR z-score exceeds the fleet sigma, or whose block size diverges from the fleet canonical, is permanently enumerated in FLT.3, even if that site's own ENC-CR passes its individual baseline. NERC CIP-010-3 R1.1/R1.2/CIP-007-6 R3/R4 · ISA/IEC 62443-3-3 SR 7.7/3.4/3.3/6.2 · NIST SP 800-82 CM-6/SI-7/RA-5/CA-7 · CMMC CM.2.062/SI.1.211/CM.2.064/AU.2.042. All Proposed.",
    pcms: ["ENC-CR","CRD-CR","CBK-CR","FLT-CR"],
    link: "/neurpac-operational" as const,
  },
  {
    id: "FAM-RV",
    letter: "RV",
    name: "Recovery Verification Evidence",
    owner: "Guardian Posse™",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    tagline: "4 HMAC-chained receipts that close the loop on FAM-IR incident response — because FAM-IR seals what went wrong, but only FAM-RV proves the recovery was genuine (GP-#254–#257). REM-CR seals the specific remediation action (patch/reconfig/key-rotation/rollback) with before/after state hashes — a 'paper remediation' that changes nothing produces identical hashes, diverging REM.2 permanently. RST-CR re-anchors the restored instance against the original DPL-CR deployment baseline hash, not just 'something running' — a partial restoration that misses a codebook version diverges RST.3. CHK-CR seals the gap in the FAM-OP chain caused by the incident, committing the last clean receipt before the gap and the first clean receipt after restoration — synthetic receipts backfilled during the gap cannot chain from the committed pre-gap tag. RCV-CR seals the fleet re-convergence state — a site that was silently affected by the same attack but not declared in the incident diverges its post-recovery state hash in RCV.3 and is permanently flagged. NERC CIP-010-3 R2/CIP-007-6 R3.3/CIP-007-6 R4/CIP-008-6 R2.3 · ISA/IEC 62443-2-4 SP.03.04/SP.09.04/SR 6.1/SP.09.07 · NIST SP 800-82 IR-4/CP-10/AU-9 · CMMC IR.2.093/RE.2.137/AU.3.045/IR.3.098. All Proposed.",
    pcms: ["REM-CR","RST-CR","CHK-CR","RCV-CR"],
    link: "/recovery-verification" as const,
  },
  {
    id: "FAM-AU",
    letter: "AU",
    name: "Autonomous Update Evidence",
    owner: "Guardian Posse™",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    tagline: "4 HMAC-chained receipts that seal the Nucleus update pipeline end-to-end — because FAM-OP's CBK.3 flags stale codebooks but has no receipt for what happens when the update runs (GP-#258–#261). UPD-CR seals the arriving update package (hash, signing key, source repo, SBOM delta, solicited flag) before it is applied — a package signed by an adversarial key diverges UPD.2; an unsolicited update that arrived without a triggering CBK-CR stale flag is permanently flagged in UPD.4. DPU-CR seals the deployment to a specific site in a specific staged sequence — a canary bypass (all sites updated simultaneously, seq=1/1) diverges DPU.3; deployment to a site without an authorizing UPD-CR diverges DPU.1. VAL-CR seals the post-update state verification against an expected update profile — a failed validation is permanently recorded in VAL.3 and cannot be retried away without a RBK-CR rollback receipt. RBK-CR seals the rollback of a failed update — a rollback that doesn't actually restore the previous state diverges RBK.3; a spontaneous rollback with no corresponding VAL-CR failure diverges RBK.2. NERC CIP-010-3 R1.6/R2/R2.3 · ISA/IEC 62443-2-2/2-4 SR 7.7/SP.03.02/SP.03.05/SP.03.06 · NIST SP 800-82 CM-3/SI-7/CP-10 · CMMC CM.2.062/CM.3.068/SI.1.210/RE.2.137. All Proposed.",
    pcms: ["UPD-CR","DPU-CR","VAL-CR","RBK-CR"],
    link: "/autonomous-update" as const,
  },
  {
    id: "FAM-SC",
    letter: "SC",
    name: "Software Supply Chain Evidence",
    owner: "Guardian Posse™",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
    tagline: "4 HMAC-chained receipts that extend the Nucleus provenance chain upstream of FAM-NP's INS-CR — because INS-CR proves the binary arrived intact at the site, but FAM-SC proves it was clean before it arrived (GP-#262–#265). SBM-CR seals the software bill of materials at build time — an XZ-utils-style malicious dependency substitution changes one entry's hash in the dependency manifest, diverging SBM.2; a build with critical CVEs in the scan diverges SBM.4. BLD-CR seals the CI/CD pipeline provenance — a build executed on a developer's laptop or shadow build server diverges BLD.1 (unauthorized pipelineId); a build with an unexpected compiler version diverges BLD.3. SIG-CR seals the multi-party signing ceremony — a build shipped with only one of two required signatures diverges SIG.3; an unauthorized signer added to the ceremony diverges SIG.4; signing of a different artifact (bait-and-switch) is detected because SIG.1 re-commits the artifact hash. DEL-CR seals the delivery path from artifact registry to site — a compromised registry that swaps the artifact between signing and delivery produces a different hash at the delivery endpoint, diverging DEL.2 and directly connecting FAM-SC to FAM-NP INS-CR at the install origin. EO 14028 §4(e)/SLSA L2+/L3/NERC CIP-010-3 R1.6 · NIST SP 800-161r1/204D · CMMC CM.2.062/CM.3.068. All Proposed.",
    pcms: ["SBM-CR","BLD-CR","SIG-CR","DEL-CR"],
    link: "/supply-chain-evidence" as const,
  },
  {
    id: "FAM-PQ",
    letter: "PQ",
    name: "Post-Quantum Migration Evidence",
    owner: "Guardian Posse™",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/10",
    tagline: "4 HMAC-chained receipts that prove the Nucleus fleet migrated from HMAC-SHA-256 to ML-DSA-65 correctly under NSA CNSA 2.0 and NIST FIPS 204 — because PRV-CR sealed the old HMAC keys and key rotation is the highest-risk moment in a cryptographic infrastructure transition (GP-#266–#269). KRT-CR seals the atomic key rotation at each site — a rotation that provisions the new ML-DSA-65 key before revoking the old HMAC key produces gapSeconds<0 (dual-key window), diverging KRT.3; a rotation to a non-CNSA-2.0 algorithm diverges KRT.2. EPO-CR seals the exact epoch boundary — a gap between oldEpochEnd and newEpochStart (no valid algorithm for N hours) diverges EPO.3; an overlap where both algorithms are simultaneously valid diverges EPO.4. ALG-CR seals the fleet-wide migration completion check — any site still running HMAC-SHA-256 after the migration deadline is permanently enumerated in ALG.3. PQV-CR seals a live challenge-response operational verification at each site — proving the ML-DSA-65 key is functional, not just provisioned in a keystore (browser: HMAC-SHA-384 structural proxy; real deployment requires PQC library). NSA CNSA 2.0/NIST FIPS 204/NIST SP 800-57 §8/SP 800-208 · DoD CMMC L3 SC.3.177 · NRC 10 CFR 73.54 · NERC CIP-006-6. All Proposed.",
    pcms: ["KRT-CR","EPO-CR","ALG-CR","PQV-CR"],
    link: "/pqc-migration-evidence" as const,
  },
  {
    id: "FAM-SP",
    letter: "SP",
    name: "Special Access Program Evidence",
    owner: "Guardian Posse™",
    color: "text-red-400",
    border: "border-red-500/30",
    bg: "bg-red-500/10",
    tagline: "4 HMAC-chained receipts that seal the DoD 5205.07 SAP lifecycle for TS-cleared weapons squadron programs — addressing the compliance gap the Nucleus chain had for classified system deployments (GP-#270–#273). IMPORTANT: Browser WebCrypto HMAC-SHA-256 is NOT a FIPS 140-3 validated module — this is a structural demonstration only; operational SAP deployment requires a CMVP-validated module within an accredited SCIF under DoD 8500.01 ATO. PAR-CR seals the Program Access Requirement approval chain per DoD 5205.07 Vol 1 §3.2 — OCA delegation per EO 13526 §1.3 is an affirmative theorem (PAR.3); a PAR approved without OCA delegation diverges permanently; compartment identifiers are committed as SHA-256 hashes only, never in plaintext. IND-CR seals the formal SEAD 6 indoctrination event — SSO identity, program elements briefed (hash), NDA acknowledgment, and crucially IND.4: the individual's Continuous Evaluation (CE) must have no open adverse items at time of indoctrination; indoctrinating someone with open CE adverse items is an immutable, permanent divergence. NTK-CR seals the per-access need-to-know determination per EO 13526 §4.1(e) — each access event requires an affirmative SSO NTK determination; NTK.4 makes 'I already have access' an insufficient basis; access without a valid IND-CR for those compartments diverges NTK.2. DEB-CR seals the debriefing and program access termination per DoD 5205.07 Vol 1 Ch 6 and SEAD 6 §III.C — DEB.4 detects debriefing during an active NTK window (individual was in the SCIF during termination); DEB.5 verifies CE is within the SEAD 6 maximum PR interval at termination. DoD 5205.07 Vol 1/2/3/4 · EO 13526 §1.1/§1.3/§3.7/§4.1(e)/§4.2/§4.3 · SEAD 6 §II.B/§III.C · NIST SP 800-53r5 AC-2/3/6 · CNSSI 1253F · DoD 8500.01 · FIPS 140-3 (required in production). All Proposed.",
    pcms: ["PAR-CR","IND-CR","NTK-CR","DEB-CR"],
    link: "/special-access-programs" as const,
  },
];

// ─── OT/ICS Live PFA Demo ─────────────────────────────────────────────────────

type PfaStep = { label: string; value: string; color: string };

function OtPfaDemo() {
  const [steps, setSteps] = useState<PfaStep[]>([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);

  const runDemo = async () => {
    if (running) return;
    setRunning(true);
    setDone(false);
    setSteps([]);

    const enc = new TextEncoder();
    const h = async (msg: string) => {
      const buf = await crypto.subtle.digest("SHA-256", enc.encode(msg));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
    };
    const hmac = async (key: string, msg: string) => {
      const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
      return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
    };

    const plcPUF = "demo-plc-puf-variance-001";
    const plcId = "PLC-001-OPENPLC";
    const fwVersion = "3.0.0";
    const fw = "OpenPLC Runtime v3 firmware binary";

    const addStep = (label: string, value: string, color: string) =>
      setSteps(s => [...s, { label, value, color }]);

    await new Promise(r => setTimeout(r, 80));
    const fwHash = await h(fw);
    addStep("SHA256(firmware)", fwHash.slice(0, 32) + "…", "text-amber-300");

    await new Promise(r => setTimeout(r, 120));
    const vendorSig = await h("OpenPLC-Vendor-Key:" + plcId);
    addStep("vendorSig = SHA256(vendorKey ∥ plcId)", vendorSig.slice(0, 32) + "…", "text-sky-300");

    await new Promise(r => setTimeout(r, 120));
    const enrollTag = await hmac(plcPUF, `PFA:${plcId}:${fwVersion}:${fwHash}:${vendorSig}:2026-07-11T00:00:00Z`);
    addStep("enrollTag = HMAC(plcPUF, PFA ∥ plcId ∥ fw ∥ …)", enrollTag.slice(0, 32) + "…", "text-emerald-300");

    await new Promise(r => setTimeout(r, 120));
    const badFwHash = await h("OpenPLC Runtime v3 firmware binary (TAMPERED)");
    const badTag = await hmac(plcPUF, `PFA:${plcId}:${fwVersion}:${badFwHash}:${vendorSig}:2026-07-11T00:00:00Z`);
    const detectable = enrollTag !== badTag;
    addStep(
      `Tamper check: original ≠ modified → ${detectable ? "DETECTED ✓" : "FAILED ✗"}`,
      badTag.slice(0, 32) + "…",
      detectable ? "text-emerald-400" : "text-red-400",
    );

    setRunning(false);
    setDone(true);
  };

  return (
    <div className="rounded-lg border border-orange-500/30 bg-black/20 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-orange-500/20 bg-orange-500/5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-orange-400 uppercase tracking-widest font-mono">Live PFA Demo</span>
          <span className="text-[13px] text-muted-foreground/60 font-mono">browser SubtleCrypto · non-secret key</span>
        </div>
        <button
          onClick={runDemo}
          disabled={running}
          className="text-[13px] font-mono uppercase tracking-widest font-bold px-3 py-1 rounded border border-orange-500/40 text-orange-300 bg-orange-500/10 hover:bg-orange-500/20 disabled:opacity-50 transition-colors"
        >
          {running ? "Running…" : done ? "▶ Run Again" : "▶ Run PFA Chain"}
        </button>
      </div>
      <div className="px-4 py-3 space-y-1.5 min-h-[80px]">
        {steps.length === 0 && !running && (
          <p className="text-[13px] text-muted-foreground/50 font-mono italic">
            Click "Run PFA Chain" to execute real HMAC-SHA256 in your browser.
          </p>
        )}
        <AnimatePresence>
          {steps.map((s, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col gap-0.5"
            >
              <span className="text-[13px] text-muted-foreground/70 font-mono">{s.label}</span>
              <span className={`text-[13px] font-mono font-bold ${s.color} pl-2`}>{s.value}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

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

const AI_INSPECTOR_CHAINS = [
  { id:'AIG', name:'AI Inference Governance', color:'text-cyan-400', border:'border-cyan-500/30', bg:'bg-cyan-500/10', gp:'GP-#234–#239', stage:'Inference', link:'/ai-governance-chain', problem:'Employer controls inference logs — model version can be swapped silently.', receipts:['INF-CR','MVR-SR','DEC-AR','EXP-CR','GOV-BR','AIA-PR'] },
  { id:'TDP', name:'Training Data Provenance', color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/10', gp:'GP-#240–#245', stage:'Training Data', link:'/ai-training-data-chain', problem:'Amazon 2018 — training data provenance entirely internal, no external audit path.', receipts:['DSC-CR','LAB-SR','SPL-AR','BIA-CR','PRV-BR','TDA-PR'] },
  { id:'MDS', name:'Model Drift Surveillance', color:'text-blue-400', border:'border-blue-500/30', bg:'bg-blue-500/10', gp:'GP-#246–#251', stage:'Deployment', link:'/ai-model-drift-chain', problem:'FDA AI/ML SaMD — manufacturer holds the monitoring data; threshold retroactively adjustable.', receipts:['DRF-CR','PER-SR','THR-AR','RTG-CR','SRV-BR','MDS-PR'] },
  { id:'AEX', name:'Explainability & Contestation', color:'text-pink-400', border:'border-pink-500/30', bg:'bg-pink-500/10', gp:'GP-#252–#257', stage:'Decision Output', link:'/ai-explainability-chain', problem:'Apple Card 2019 — Goldman adverse action codes self-reported, no chain from model to explanation.', receipts:['CFD-CR','ADV-SR','CON-AR','AUD-CR','EXP-BR','AEX-PR'] },
  { id:'ARI', name:'AI Incident Reporting', color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/10', gp:'GP-#258–#263', stage:'Incident Response', link:'/ai-incident-chain', problem:'Epic 2021 — racial disparity found internally, no public incident report sealed at detection.', receipts:['INC-CR','SEV-SR','NTF-AR','REM-CR','IRI-BR','ARI-PR'] },
  { id:'APV', name:'AI Procurement Audit', color:'text-indigo-400', border:'border-indigo-500/30', bg:'bg-indigo-500/10', gp:'GP-#264–#269', stage:'Procurement', link:'/ai-procurement-chain', problem:'COMPAS 2016 — Northpointe never disclosed model or training data to Broward County.', receipts:['VND-CR','BNK-SR','LOC-AR','CTR-CR','PRC-BR','APV-PR'] },
];

function AiGovModal({ onClose }: { onClose: () => void }) {
  const [t, setT] = useState(0);
  const [activeFam, setActiveFam] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);
  useEffect(() => { const id = setInterval(() => setActiveFam(p => (p + 1) % 6), 1100); return () => clearInterval(id); }, []);

  // close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm"/>
      <div
        className="relative w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-xl border border-primary/20 bg-[#0a0a14] shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 p-6 pb-4 border-b border-border/30">
          <div>
            <p className="text-[13px] uppercase tracking-[0.3em] text-primary/60 font-mono mb-1">Guardian Posse™ VeriGate · Trusted Policy Core</p>
            <h2 className="text-xl font-bold font-mono text-white">AI Governance Kernel</h2>
            <p className="text-xs text-muted-foreground mt-1">6 Inspector-Chain Modules · GP-#234–#269 · Every autonomous decision sealed before it affects OT or enterprise systems</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/ai-governance-kernel"
              className="flex items-center gap-1.5 border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary text-[13px] font-mono uppercase tracking-widest px-3 py-1.5 rounded transition-colors"
            >
              <Network className="w-3 h-3" />
              Full Kernel
            </a>
            <button onClick={onClose} className="p-2 rounded border border-border/40 hover:bg-white/5 text-muted-foreground hover:text-white transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Radial graphic */}
        <div className="relative bg-[#070710] border-b border-border/20" style={{ height: 380 }}>
          <svg width="100%" height="380" viewBox="0 0 1280 380" preserveAspectRatio="xMidYMid meet">
            <AiGovRadialSvg t={t} activeFam={activeFam} cx={640} cy={190} scale={0.47} />
          </svg>

          {/* Stat pills across the bottom */}
          <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-6">
            {[
              { v:'6', l:'Kernel Modules' },
              { v:'36', l:'Innovations · GP-#234–#269' },
              { v:'7', l:'Lifecycle Stages' },
              { v:'GPC-CR', l:'Trust Root' },
            ].map(s => (
              <div key={s.l} className="text-center">
                <p className="text-base font-black font-mono text-cyan-400">{s.v}</p>
                <p className="text-[8px] text-white/30 uppercase tracking-wider">{s.l}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Chain cards */}
        <div className="p-6">
          <p className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">Kernel modules — each seals a governance gap that exists in every AI deployment today</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {AI_INSPECTOR_CHAINS.map(chain => (
              <a key={chain.id} href={chain.link}
                className={`block rounded-lg border ${chain.border} ${chain.bg} p-4 hover:brightness-110 transition-all group`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <span className={`text-[13px] font-bold font-mono ${chain.color} uppercase tracking-widest`}>FAM-{chain.id}</span>
                    <p className="text-xs font-bold text-white/80 leading-tight mt-0.5">{chain.name}</p>
                  </div>
                  <ArrowRight className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${chain.color} opacity-0 group-hover:opacity-100 transition-opacity`}/>
                </div>
                <p className="text-[13px] text-muted-foreground/70 leading-relaxed mb-2 line-clamp-2">
                  <span className="text-orange-300/80 font-bold">Gap: </span>{chain.problem}
                </p>
                <div className="flex flex-wrap gap-1">
                  {chain.receipts.map(r => (
                    <span key={r} className={`text-[8px] font-mono ${chain.color} opacity-60 border border-current/20 px-1 rounded`}>{r}</span>
                  ))}
                </div>
                <p className={`text-[8px] font-mono ${chain.color} opacity-40 mt-2`}>{chain.gp} · {chain.stage}</p>
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function NeurPacHowItWorks() {
  const [activeInnovation, setActiveInnovation] = useState<string | null>(null);
  const [activeFamily, setActiveFamily] = useState<string | null>(null);
  const [showAiGovModal, setShowAiGovModal] = useState(false);
  const active = PCM_INNOVATIONS.find((p) => p.id === activeInnovation);
  const activeFamGroup = FAMILY_GROUPS.find((f) => f.id === activeFamily);

  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    if (!hash) return;
    if (PCM_INNOVATIONS.some((p) => p.id === hash)) {
      setActiveInnovation(hash);
      requestAnimationFrame(() => {
        document
          .getElementById("pcm-innovations")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      {showAiGovModal && <AiGovModal onClose={() => setShowAiGovModal(false)} />}

      <main className="container mx-auto px-4 md:px-8 pt-28 pb-16 max-w-4xl">

        {/* ── Animated Hero ─────────────────────────────────────────────────── */}
        <div className="relative rounded-3xl overflow-hidden border border-primary/20 bg-[#030d17] mb-10 mt-4">

          {/* PCM cell dot-grid background */}
          <div className="absolute inset-0 pointer-events-none" style={{
            backgroundImage: [
              "linear-gradient(rgba(0,229,255,.055) 1px, transparent 1px)",
              "linear-gradient(90deg, rgba(0,229,255,.055) 1px, transparent 1px)",
              "linear-gradient(rgba(0,229,255,.018) 1px, transparent 1px)",
              "linear-gradient(90deg, rgba(0,229,255,.018) 1px, transparent 1px)",
              "radial-gradient(circle at center, rgba(0,229,255,.20) 1px, transparent 2px)",
            ].join(", "),
            backgroundSize: "32px 32px, 32px 32px, 16px 16px, 16px 16px, 32px 32px",
          }} />

          {/* Radial decay rings — PCM cell chain expanding */}
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.div key={i}
              className="absolute rounded-full border border-primary/15 pointer-events-none"
              style={{
                width: 120 + i * 130, height: 120 + i * 130,
                left: "50%", top: "50%",
                marginLeft: -(60 + i * 65), marginTop: -(60 + i * 65),
              }}
              animate={{ scale: [0.92, 1.08, 0.92], opacity: [0.18, 0.05, 0.18] }}
              transition={{ duration: 5.5, repeat: Infinity, delay: i * 0.75, ease: "easeInOut" }}
            />
          ))}

          {/* Scrolling PCM node stream */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <svg viewBox="0 0 2400 80" className="absolute" style={{ width: "200%", top: "50%", transform: "translateY(-50%)", height: "80px" }} aria-hidden="true">
              <motion.g animate={{ x: ["0%", "-50%"] }} transition={{ duration: 9, repeat: Infinity, ease: "linear" }}>
                {Array.from({ length: 24 }, (_, i) => (
                  <circle key={i} cx={i * 100} cy={40} r={i % 5 === 0 ? 4 : i % 3 === 0 ? 3 : 2}
                    fill={i % 4 === 0 ? "#00E5FF" : i % 4 === 1 ? "#0AA6F1" : i % 4 === 2 ? "#7C3AED" : "rgba(0,229,255,0.3)"}
                    opacity={i % 5 === 0 ? 0.9 : 0.55} />
                ))}
              </motion.g>
            </svg>
          </div>

          {/* Amber glow — patent anchor accent */}
          <div className="absolute top-0 right-0 w-72 h-72 rounded-full bg-amber-500/5 blur-3xl pointer-events-none" />
          {/* Violet glow — crypto chain accent */}
          <div className="absolute bottom-0 left-0 w-80 h-56 rounded-full bg-violet-500/6 blur-3xl pointer-events-none" />

          {/* Scrolling wave — translateX, no SVG morphing */}
          <div className="absolute bottom-0 left-0 right-0 h-14 overflow-hidden opacity-[0.13] pointer-events-none">
            <svg viewBox="0 0 2400 45" className="absolute bottom-0" style={{ width: "200%", height: "100%" }} preserveAspectRatio="none">
              <motion.g animate={{ x: ["0%", "-50%"] }} transition={{ duration: 11, repeat: Infinity, ease: "linear" }}>
                <path d="M0,25 C150,5 300,42 450,25 C600,5 750,42 900,25 C1050,5 1200,42 1350,25 C1500,5 1650,42 1800,25 C1950,5 2100,42 2250,25 C2400,5 2400,42 2400,25 L2400,45 L0,45 Z" fill="rgb(0,229,255)" />
              </motion.g>
            </svg>
          </div>

          {/* Hero content */}
          <div className="relative z-10 px-7 pt-10 pb-14 md:px-12">

            {/* Staggered badge pills */}
            <motion.div className="flex flex-wrap gap-2 mb-5"
              variants={{ show: { transition: { staggerChildren: 0.09 } } }}
              initial="hidden" animate="show">
              {[
                { text: "Guardian Posse™",           cls: "border-primary/40 bg-primary/10 text-primary" },
                { text: "PCM-I → PCM-LXXXVIII",      cls: "border-amber-500/40 bg-amber-500/10 text-amber-300" },
                { text: "VeriGate Governance Chain",  cls: "border-violet-500/40 bg-violet-500/10 text-violet-300" },
                { text: "Honest Posture",             cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" },
              ].map((b) => (
                <motion.span key={b.text}
                  variants={{ hidden: { opacity: 0, x: -14 }, show: { opacity: 1, x: 0 } }}
                  className={`text-[13px] font-mono uppercase tracking-widest border rounded px-2.5 py-1 ${b.cls}`}>
                  {b.text}
                </motion.span>
              ))}
            </motion.div>

            {/* Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.38, duration: 0.5 }}
              className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05] mb-4">
              AI Governer
              <sup className="font-mono text-lime-400 text-[0.45em] tracking-wider align-super">RTOS</sup>
              {" —"}<br />
              <span className="text-primary">How It Works.</span>
            </motion.h1>

            {/* Sub-copy */}
            <motion.p
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.52, duration: 0.45 }}
              className="text-sm text-muted-foreground leading-relaxed max-w-2xl mb-6">
              Ninety-eight interlocking innovations across two product lines: 70 Guardian Posse Nucleus codec
              innovations (PCM-I–LXVIII) taking sensor telemetry from raw phase-change silicon through compression,
              CRTA chain tagging, and VeriGate gate verification — plus 28 PCM
              <sup className="font-mono text-lime-400 text-[0.6em] tracking-wider align-super">rtos</sup>
              {" "}hardware-compliance innovations rooting attestation in physical PCM MLC resistance states.
              OT/RTOS bridge · AI Governance bridge (25 receipts) · PQC × RTOS (ML-DSA-65 / ML-KEM-768) · Production SDK integrity.
            </motion.p>

            {/* CTA buttons */}
            <motion.div
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.66, duration: 0.4 }}
              className="flex flex-wrap gap-3">
              <Link href="/neurpac-telemetry"
                className="inline-flex items-center gap-2 border border-primary bg-primary/15 hover:bg-primary/25 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-primary font-bold transition-colors">
                <Play className="w-3.5 h-3.5" />
                Open Full Testbed
                <ArrowRight className="w-3 h-3" />
              </Link>
              <a href="#sdk-install"
                className="inline-flex items-center gap-2 border border-border/60 bg-muted/10 hover:bg-muted/20 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
                <Package className="w-3.5 h-3.5" />
                SDK Install Guide
              </a>
              <Link href="/verigate-atombeam"
                className="inline-flex items-center gap-2 border border-border/60 bg-muted/10 hover:bg-muted/20 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
                <BookOpen className="w-3.5 h-3.5" />
                GP Integration
              </Link>
            </motion.div>
          </div>
        </div>

        {/* ── Current Standing ─────────────────────────────────────────────── */}
        <div className="rounded-lg border border-primary/20 bg-primary/5 px-5 py-5 mb-16">
          <p className="text-xs font-mono uppercase tracking-[0.25em] text-primary/80 font-bold mb-4">
            Current Standing — PCM Attestation · OT/ICS Bridge · AI Governance
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {([
              { val: "70",     label: "PCMs in testbed",      sub: "PCM-I–XL + OT/RTOS + 25 CB + PQCB/RPKER", color: "text-primary" },
              { val: "5 / 5",  label: "OT/RTOS Implemented",  sub: "PFA · EWCR · CNTA · SISR · RTCR", color: "text-emerald-400" },
              { val: "25/25",  label: "AI Gov. Bridge",        sub: "HOR → FCPR · all receipts",    color: "text-violet-400" },
              { val: "6",      label: "AI Inspector Chains",   sub: "AIG · TDP · MDS · AEX · ARI · APV", color: "text-pink-400", link: "/ai-governance-chain" as const },
              { val: "Active", label: "EU Art. 22 gate",       sub: "Per-run Legal AI manifest",    color: "text-amber-300" },
              { val: "208",    label: "Portfolio inventions",  sub: "#01–#28 · #34–#336",           color: "text-primary" },
            ] as const).map((m) => (
              <div key={m.label} className="space-y-0.5">
                <p className={`text-2xl font-mono font-bold tracking-tight ${m.color}`}>{m.val}</p>
                <p className="text-[13px] font-bold text-foreground/80 uppercase tracking-wider leading-tight">{m.label}</p>
                {"link" in m ? (
                  <Link href={m.link} className={`text-[13px] font-mono ${m.color} opacity-70 hover:opacity-100 underline underline-offset-2`}>{m.sub}</Link>
                ) : (
                  <p className={`text-[13px] font-mono ${m.color} opacity-70`}>{m.sub}</p>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-primary/10 grid sm:grid-cols-2 gap-2">
            <div className="flex items-start gap-2">
              <span className="text-emerald-400 text-xs shrink-0 mt-0.5">✓</span>
              <p className="text-[13px] text-muted-foreground/80 leading-relaxed">
                <span className="text-emerald-400 font-bold">PCM-OT-I–IV now Implemented</span> — real Web Crypto HMAC-SHA256 (browser-safe); moved from scaffolded this sprint. PLC firmware anchor, EWS change receipt chain, control network topology anchor, SIS receipt chain.
              </p>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-violet-400 text-xs shrink-0 mt-0.5">✓</span>
              <p className="text-[13px] text-muted-foreground/80 leading-relaxed">
                <span className="text-violet-400 font-bold">AI Governance Bridge</span> — 6 × 4 compliance matrix (VeriGate/PCM/Legal AI/Enclave/PCM-OT/HACR × EU AI Act/NIST AI RMF/ISO 42001/CISA AI); EU Art. 22 oversight flag in every Legal AI run manifest.
              </p>
            </div>
          </div>
        </div>

        {/* ── AI Governance Map trigger ─────────────────────────────────────── */}
        <button
          onClick={() => setShowAiGovModal(true)}
          className="w-full mb-10 rounded-xl border border-violet-500/25 bg-violet-500/5 hover:bg-violet-500/10 transition-all group px-6 py-5 text-left"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {/* Mini radial preview (static SVG) */}
              <div className="relative shrink-0 w-14 h-14">
                <svg width="56" height="56" viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r="27" fill="rgba(34,211,238,0.04)" stroke="rgba(34,211,238,0.15)" strokeWidth="0.8"/>
                  <circle cx="28" cy="28" r="12" fill="rgba(34,211,238,0.08)" stroke="rgba(34,211,238,0.35)" strokeWidth="0.8"/>
                  {[0,60,120,180,240,300].map((deg, i) => {
                    const r = (deg * Math.PI) / 180;
                    const colors = ['#818cf8','#a78bfa','#60a5fa','#22d3ee','#f472b6','#fb923c'];
                    return (
                      <g key={i}>
                        <line x1={28 + 12*Math.cos(r)} y1={28 + 12*Math.sin(r)} x2={28 + 24*Math.cos(r)} y2={28 + 24*Math.sin(r)} stroke={colors[i]} strokeWidth="0.8" opacity="0.6"/>
                        <circle cx={28 + 25*Math.cos(r)} cy={28 + 25*Math.sin(r)} r="2.5" fill={colors[i]} opacity="0.7"/>
                      </g>
                    );
                  })}
                  <text x="28" y="31" textAnchor="middle" fontSize="5" fontFamily="monospace" fill="rgba(34,211,238,0.9)" fontWeight="800">AGK</text>
                </svg>
              </div>
              <div>
                <p className="text-[13px] font-mono uppercase tracking-[0.3em] text-violet-400/70 mb-0.5">Trusted Policy Core</p>
                <p className="text-sm font-bold text-white/90 leading-tight">AI Governance Kernel — 6 Inspector-Chain Modules</p>
                <p className="text-[13px] text-muted-foreground/60 mt-0.5">
                  Every autonomous decision sealed before it affects OT or enterprise systems · GP-#234–#269
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden sm:flex flex-col items-end gap-1">
                <div className="flex gap-1">
                  {['#818cf8','#a78bfa','#60a5fa','#22d3ee','#f472b6','#fb923c'].map(c => (
                    <div key={c} className="w-2 h-2 rounded-full" style={{ backgroundColor: c }}/>
                  ))}
                </div>
                <p className="text-[13px] text-white/25 font-mono">6 modules · 36 innovations · GPC-CR root</p>
              </div>
              <div className="flex items-center gap-1.5 border border-violet-500/30 bg-violet-500/10 group-hover:bg-violet-500/20 text-violet-300 text-[13px] font-mono uppercase tracking-widest px-3 py-1.5 rounded transition-colors">
                <Network className="w-3 h-3" />
                Open Kernel
              </div>
            </div>
          </div>
        </button>

        {/* ── §0 Family Showcase ────────────────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§0 — Portfolio overview"
            title="66 innovations — 14 families + 6 AI inspector chains"
            sub="Click any family card to expand all innovations in that family. The 6 AI Inspector Chain families (AIG/TDP/MDS/AEX/ARI/APV) each address a real-world regulatory gap an inspector cannot close today — model version tampering, training data opacity, drift suppression, post-hoc explanation fraud, unreported incidents, unverifiable vendor claims — each sealed with a CRTA chain that is adversarially verifiable before the result reaches any operator-controlled system."
          />

          {/* Family cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-4">
            {FAMILY_GROUPS.map((fam) => (
              <button
                key={fam.id}
                onClick={() => setActiveFamily((cur) => (cur === fam.id ? null : fam.id))}
                className={[
                  "text-left rounded-lg border transition-all duration-150 p-4",
                  fam.border,
                  activeFamily === fam.id ? fam.bg + " ring-1 ring-current/30" : "bg-transparent hover:" + fam.bg,
                ].join(" ")}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className={`text-2xl font-serif font-bold ${fam.color} opacity-50`}>{fam.letter}</span>
                  {"problemSolved" in fam && fam.problemSolved && (
                    <span className="text-[13px] font-bold text-orange-300 border border-orange-500/40 px-1 py-0.5 rounded bg-orange-500/10 uppercase tracking-wide leading-none">
                      ★ Solved
                    </span>
                  )}
                </div>
                <p className={`text-xs font-bold ${fam.color} mb-1 leading-tight`}>{fam.name}</p>
                {"owner" in fam && (
                  <span className={`inline-block text-[13px] font-mono font-bold border px-1.5 py-0.5 rounded uppercase tracking-wide leading-none mb-1 ${fam.color} border-current/30 bg-current/5`}>
                    {(fam as { owner: string }).owner}
                  </span>
                )}
                <p className="text-[13px] text-muted-foreground/70 leading-snug line-clamp-3">{fam.tagline}</p>
                <p className={`text-[13px] font-mono ${fam.color} mt-2 opacity-60`}>{fam.pcms.length} innovations</p>
              </button>
            ))}
          </div>

          {/* Expanded family panel */}
          <AnimatePresence>
            {activeFamGroup && (
              <motion.div
                key={activeFamGroup.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className={`rounded-lg border ${activeFamGroup.border} ${activeFamGroup.bg} px-5 py-5 space-y-4 mb-4`}>
                  {/* Panel header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className={`text-3xl font-serif font-bold ${activeFamGroup.color} opacity-40`}>{activeFamGroup.letter}</span>
                      <div>
                        <p className={`text-sm font-bold ${activeFamGroup.color}`}>
                          Family {activeFamGroup.letter} — {activeFamGroup.name}
                        </p>
                        {"owner" in activeFamGroup && (
                          <span className={`inline-block text-[13px] font-mono font-bold border px-1.5 py-0.5 rounded uppercase tracking-wide leading-none mt-0.5 mr-2 ${activeFamGroup.color} border-current/30 bg-current/5`}>
                            {(activeFamGroup as { owner: string }).owner}
                          </span>
                        )}
                        <p className="text-xs text-muted-foreground/70 mt-0.5">{activeFamGroup.pcms.length} innovations</p>
                      </div>
                      {"problemSolved" in activeFamGroup && activeFamGroup.problemSolved && (
                        <span className="text-xs font-bold text-orange-300 border border-orange-500/40 px-2 py-1 rounded bg-orange-500/10 uppercase tracking-widest font-mono">
                          Problem #1 Solved
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => setActiveFamily(null)}
                      className="text-muted-foreground hover:text-foreground text-lg leading-none shrink-0 mt-0.5"
                    >
                      ×
                    </button>
                  </div>

                  {/* OT/ICS: problem + solution banner + live demo */}
                  {"problemSolved" in activeFamGroup && activeFamGroup.problemSolved && (
                    <div className="space-y-3">
                      <div className="rounded border border-red-500/30 bg-red-500/8 px-4 py-3">
                        <p className="text-xs font-bold text-red-300 uppercase tracking-widest mb-1">The Problem</p>
                        <p className="text-xs text-muted-foreground/80 leading-relaxed">
                          Unauthorized PLC firmware modifications cannot be detected after the fact using ICS vendors'
                          native tools. An attacker who can write firmware leaves no evidence in existing historian logs.
                          This is the single largest gap in IEC 62443-2-2 SR 3.4 and 10 CFR 73.54 compliance.
                        </p>
                      </div>
                      <div className="rounded border border-emerald-500/30 bg-emerald-500/8 px-4 py-3 space-y-2">
                        <p className="text-xs font-bold text-emerald-300 uppercase tracking-widest">Solution — PCM-OT-I (PFA)</p>
                        <p className="text-xs text-muted-foreground/80 leading-relaxed">
                          At commissioning:{" "}
                          <code className="text-emerald-300">enrollTag = HMAC(plcPUF, "PFA" ∥ plcId ∥ fwVersion ∥ SHA256(fw) ∥ vendorSig ∥ ts)</code>.
                          The PUF is physical hardware crystallization variance — only that specific PLC can produce a
                          valid tag. Any post-commissioning firmware change breaks SHA256(fw), making the stored
                          enrollTag unforgeable without the original hardware.
                        </p>
                      </div>
                      <OtPfaDemo />
                    </div>
                  )}

                  {/* Innovation cards grid */}
                  <div className="grid md:grid-cols-2 gap-3">
                    {activeFamGroup.pcms.map((pcmId) => {
                      const pcm = PCM_INNOVATIONS.find((p) => p.id === pcmId);
                      if (!pcm) return null;
                      return (
                        <div key={pcmId} className={`rounded border ${pcm.border} bg-black/20 px-3 py-3 space-y-1.5`}>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-xs font-bold font-mono ${pcm.color}`}>{pcm.id}</span>
                            <span className="text-xs text-foreground/80">{pcm.label}</span>
                            <span className="ml-auto text-[13px] font-mono text-muted-foreground/55 border border-border/30 px-1.5 py-0.5 rounded shrink-0">
                              {pcm.patent}
                            </span>
                          </div>
                          <p className="text-[13px] text-muted-foreground/80 leading-relaxed">{pcm.detail}</p>
                          <div className="rounded bg-black/30 px-2 py-1.5 flex items-center gap-2">
                            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">Patented construction</span>
                            <span className={`text-[13px] font-mono ${pcm.color} opacity-60`}>{pcm.patent}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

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
            {["PCM Silicon", "Nucleus GQC", "CRTA Tag", "VeriGate Gate", "Audit Chain"].map((s, i, arr) => (
              <div key={s} className="flex items-center gap-3">
                <span className="text-muted-foreground/85">{s}</span>
                {i < arr.length - 1 && <ChevronRight className="w-3 h-3 shrink-0" />}
              </div>
            ))}
          </div>
        </section>

        {/* ── §2 PCM Innovations ────────────────────────────────────────────── */}
        <section id="pcm-innovations" className="mb-16">
          <SectionHead
            label="§2 — PCM-I through PCM-OT-IV"
            title="Innovations — click any to expand"
            sub="PCM-I–VIII: individual innovations. PCM-IX–XII: Isabelle/HOL compositions. PCM-XIII–XIV: drift/biometric. PCM-XV–XXIII: video &amp; quality. PCM-XXIV–XXXV: gap closures. PCM-XXXVI–XXXVII (PLPC, LWQP): post-quantum asymmetric provenance. PCM-XL (HACR): CNSA 2.0 hash-agility. PCM-OT-I–IV (Family R): OT/ICS bridge — PLC firmware, EWS receipt, topology Merkle, SIS chain. PCM-XLI–LXIV (Family CB): 24 AI Governance compliance receipts mapping EU AI Act Art. 13/22, NIST AI RMF, ISO 42001, and CISA AI. Sprint 7: PCM-LXV (PQCB) ML-DSA-65 × CB bridge, PCM-LXVI (RTCR) RTOS task-bound CRTA, PCM-LXVII (FCPR) formal predicate receipt, PCM-LXVIII (RPKER) ML-KEM-768 × RTOS — first Q × R cross-family invention. Sprint 8: PCM-LXIX–LXXII (FAM-S) rtosPCM Codec Core — MLC cell-state encoder, wear entropy, RTOS write attestation, formal correctness predicate. PCM-LXXIII–LXXVI (FAM-T) rtosPCM CRTA chains — state-transition, wear-epoch, multi-level cell receipt, read-disturb attestation. Sprint 9: PCM-LXXVII–LXXX (FAM-U) rtosPCM VeriGate — hardware anchor, freshness gate, integrity seal, cross-protocol bridge (GP-#89–#100). Sprint 10: PCM-LXXXI–LXXXIV (FAM-V) rtosPCM Production Bridge — HAL firmware attestation, array consensus, scrub-cycle receipt, cold-boot continuity. PCM-LXXXV–LXXXVIII (FAM-W) rtosPCM Lifecycle &amp; Compliance — cell retirement, dual-time anchor, firmware update migration, compliance audit bundle (GP-#101–#108). Sprint 11: PCM-LXXXIX–XCII (FAM-X) rtosPCM Power-Adaptive Encoding — power budget receipt, wear-cost encoding, thermal headroom throttle, efficiency cascade. PCM-XCIII–XCVI (FAM-Y) rtosPCM Production SDK Integrity — SDK binary anchor, version matrix receipt, update channel binding, self-verification close (GP-#109–#116)."
          />

          {/* Badge grid — clickable */}
          <div className="flex flex-wrap gap-2 mb-6">
            {PCM_INNOVATIONS.map((p) => (
              <button
                key={p.id}
                id={p.id}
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
                  <div className="rounded border border-border/30 bg-black/30 px-3 py-2 flex items-center gap-2">
                    <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">Patented construction</span>
                    <span className={`text-[13px] font-mono ${active.color} opacity-60`}>{active.patent}</span>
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
                Each row is a frame from the Nucleus codec pipeline. The PCM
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
              Open Full Nucleus Testbed — All 4 Mission Profiles
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </section>

        {/* ── §5 Next innovations roadmap ──────────────────────────────────── */}
        <section className="mb-16">
          <SectionHead
            label="§5 — Roadmap"
            title="Roadmap items with Isabelle proofs written"
            sub="Each item closes a gap in the current PCM-I–OT-IV system. Theorems are source-level claims; promotion to the honesty gate requires Isabelle build + 0-sorry confirmation."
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
                file: "Nucleus/DriftDetection_Properties.thy",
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
                file: "Nucleus/BiometricBinding_Properties.thy",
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
                    "PCM-OT-I–IV implemented — real Web Crypto, browser-safe (this sprint)",
                    "AI Governance Bridge live — EU AI Act / NIST AI RMF / ISO 42001 / CISA AI matrix",
                    "EU Art. 22 oversight flag wired into every Legal AI run manifest",
                  ],
                  check: "✓",
                  checkColor: "text-emerald-400",
                },
                {
                  title: "What it is NOT",
                  items: [
                    "Not the licensed Nucleus production codec",
                    "Not on-device / certified RTOS execution",
                    "Patents #01–#28 submitted 2026-07-07; #34–#43 submitted 2026-07-07; #34–#336 portfolio expanding (208 total, 38 filed) — no grants yet",
                    "OT/ICS bridge: PCM-OT-I–IV patents in preparing stage (not yet submitted)",
                    "AI Governance: ISO 42001 self-assessed only; EU Art. 6 high-risk classification not filed",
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
              Launch the full Nucleus testbed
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
                Nucleus Testbed — Full Dashboard
                <ArrowRight className="w-3 h-3" />
              </Link>
              <Link
                href="/verigate-atombeam"
                className="inline-flex items-center gap-2 border border-border bg-muted/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                Guardian Posse Integration Guide
              </Link>
              <Link
                href="/verigate"
                className="inline-flex items-center gap-2 border border-border bg-muted/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                VeriGate Spec
              </Link>
              <Link
                href="/cyber-ai-governance"
                className="inline-flex items-center gap-2 border border-violet-500/40 bg-violet-500/5 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-violet-400 hover:bg-violet-500/15 transition-colors"
              >
                AI Governance Bridge
              </Link>
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
