/**
 * FAM-ZKP — Zero-Knowledge Proof Attestation Suite  (GP-#1703–#1712)
 *
 * Ten cryptographic inventions that allow any party to prove their
 * composite attestation score satisfies a threshold, a policy, or a
 * regulatory control — without revealing any individual receipt,
 * accumulator value, or identity of tested controls.
 *
 * "Prove you are compliant. Reveal nothing."
 *
 * Patent application: GP-NP-60 (non-provisional, filed 2026-08-01).
 * Extends: GP-NP-28 (Trust Monoid), GP-NP-59 (FAM-ACA Extensions).
 */

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Lock, Eye, EyeOff, ShieldCheck, CheckCircle2, AlertTriangle,
  ChevronDown, ChevronUp, Zap, Hash, Scale, Network,
  FileCheck2, Users, Clock, Globe, GitMerge, Layers, Brain,
} from "lucide-react";

// ── Invention registry ────────────────────────────────────────────────────────

const PILLARS = ["Proof", "Privacy", "Compliance", "Federation"] as const;
type Pillar = typeof PILLARS[number];

const PILLAR_COLORS: Record<Pillar, string> = {
  "Proof":       "#a78bfa",  // violet
  "Privacy":     "#06b6d4",  // cyan
  "Compliance":  "#10b981",  // emerald
  "Federation":  "#f59e0b",  // amber
};

const INVENTIONS = [
  {
    code: "ZKPGA-CR", gp: "#1703", pillar: "Proof" as Pillar, Icon: ShieldCheck,
    title: "ZK Global Accumulator Score Proof",
    subtitle: "Prove composite score ≥ threshold without revealing any receipt",
    desc: "A prover holding a full receipt set and the composite accumulator Acc = (S, W) generates a zero-knowledge proof π that exp(S/W) ≥ τ — without revealing S, W, any individual receipt, or the exact score. The verifier checks π against the published Merkle root and threshold τ alone. The proof is sound (cannot be forged without a genuine score ≥ τ) and zero-knowledge (reveals nothing beyond the boolean claim). This is the first ZK-native wrapper over the GP-NP-28 composition algebra.",
    contrast: "Current composite disclosure: the verifier must receive all leaf receipts or the full accumulator to recompute the score. A compliance auditor learns which controls were tested, which failed, and the exact score — all of which may be operationally sensitive.",
    proofNote: "π = ZK-SNARK( witness: (S, W, {rᵢ}), public: (R_root, τ), statement: exp(S/W) ≥ τ ∧ Merkle-verify({rᵢ}, R_root) )",
    claims: ["Proof is zero-knowledge — verifier learns only 'score ≥ τ'", "Soundness bound ≤ 2^−128 under standard assumptions", "Proof commitment anchored to Merkle root — cannot prove against different receipt set", "ZKPGA-CR receipt binds proof hash + threshold + Merkle root"],
    frameworks: ["NIST SP 800-53 CA-7", "CMMC L2 CA.3.162", "FedRAMP CA-7"],
  },
  {
    code: "ZKPPL-CR", gp: "#1704", pillar: "Privacy" as Pillar, Icon: EyeOff,
    title: "ZK Policy Predicate Proof",
    subtitle: "Prove a policy is satisfied without revealing which receipts satisfy it",
    desc: "Given a policy predicate π_k over proof-obligation IDs (e.g., 'all CMMC AC controls pass'), a prover generates a ZK proof that the sub-composite over matching receipts satisfies the policy threshold — without revealing which receipts match the predicate, the count of matching receipts, or the sub-composite accumulator value. This eliminates the disclosure requirement from the ACAPX-CR selective policy disclosure, replacing receipt revelation with a cryptographic proof.",
    contrast: "ACAPX-CR (FAM-ACA System 7) already avoids disclosing non-matching receipts — but still requires disclosing all matching receipts to the policy verifier. ZKPPL-CR proves the policy is satisfied without disclosing any receipt.",
    proofNote: "π = ZK-SNARK( witness: ({rᵢ : π_k(rᵢ.proofObId)}, Acc_{P_k}), public: (R_nested, π_k_hash, τ_k), statement: Acc_{P_k} = ⊕{matching rᵢ} ∧ score(Acc_{P_k}) ≥ τ_k )",
    claims: ["No matching receipt is disclosed to the policy verifier", "Policy predicate is committed as π_k_hash — cannot prove against different policy", "ZK proof replaces Merkle sibling path disclosure in ACAPX-CR", "ZKPPL-CR receipt records policy hash, threshold, and proof commitment"],
    frameworks: ["W3C Verifiable Credentials (ZK selective disclosure)", "CMMC L2 CA.3.162", "ISO/IEC 27001 A.18"],
  },
  {
    code: "ZKPRC-CR", gp: "#1705", pillar: "Proof" as Pillar, Icon: Scale,
    title: "ZK Score Range Proof",
    subtitle: "Prove score is within [τ_low, τ_high] without revealing the exact value",
    desc: "A prover generates a range proof π_range asserting τ_low ≤ exp(S/W) ≤ τ_high — revealing neither the exact score nor the accumulator components. This supports scenarios where a contract requires compliance within a band (e.g., 80%–95%) without disclosing whether the score is 80.1% or 94.9%, protecting competitive intelligence about operational security posture. Built on a Bulletproofs-style range proof over the logarithmic accumulator representation.",
    contrast: "Disclosing an exact compliance score to a counterparty reveals operational security posture — a score of 81% tells an adversary exactly which weaknesses to probe. A range claim reveals only the contractual compliance band.",
    proofNote: "π_range = Bulletproof( witness: (S, W), public: (R_root, τ_low, τ_high), range: τ_low ≤ exp(S/W) ≤ τ_high )",
    claims: ["Exact composite score not disclosed — only membership in [τ_low, τ_high]", "Bulletproof construction — proof size O(log n) in number of receipts", "Supports open-ended ranges (τ_low = 0 for ≥ τ_high, τ_high = 1 for ≤ τ_low)", "ZKPRC-CR receipt commits range bounds and proof hash"],
    frameworks: ["NIST AI RMF MANAGE-3", "CMMC L2 CA.3.162", "FedRAMP AU-6"],
  },
  {
    code: "ZKPFT-CR", gp: "#1706", pillar: "Privacy" as Pillar, Icon: Lock,
    title: "ZK Floor Threshold Proof",
    subtitle: "Prove no hard failures occurred without revealing which controls were tested",
    desc: "The no-laundering floor in GP-NP-28 asserts that any hard-failed receipt bounds the composite to ε_hard^(wⱼ/W). A prover generates a ZK proof that no receipt in the composition is below the hard floor — proving the absence of hard failures — without revealing any individual receipt, its reliability value, or its proof-obligation identifier. A verifier learns only that 'no hard failure exists in this composite' without learning which controls were tested or what their scores were.",
    contrast: "Even passing a compliance audit reveals the scope: which controls were evaluated. For classified or operational deployments, the set of tested controls is itself sensitive. ZKPFT-CR proves no hard failure without disclosing the control scope.",
    proofNote: "π = ZK-SNARK( witness: {rᵢ}, public: (R_root, ε_hard), statement: ∀ rᵢ: rᵢ.r > ε_hard ∧ Merkle-verify({rᵢ}, R_root) )",
    claims: ["No receipt reliability value disclosed", "No proof-obligation identifier disclosed — control scope is hidden", "Hard failure absence proven cryptographically", "ZKPFT-CR receipt: proof hash + ε_hard used + Merkle root"],
    frameworks: ["NIST SP 800-172 (CUI)", "CMMC L2 CA.2.157", "DoD IL4/IL5 scope protection"],
  },
  {
    code: "ZKPXD-CR", gp: "#1707", pillar: "Federation" as Pillar, Icon: Globe,
    title: "ZK Cross-Domain Federation Proof",
    subtitle: "Prove cross-domain normalized composite satisfies threshold without revealing domains",
    desc: "In a federated deployment (ACAXN-CR, FAM-ACA System 2), each domain contributes normalized receipts. A prover generates a ZK proof that the global normalized composite satisfies the threshold — without revealing: which domains contributed, the per-domain receipt counts, the per-domain reliability values, or the normalization parameters of any individual domain. A cross-organizational counterparty learns only that the combined posture of all contributing domains meets the contractual threshold.",
    contrast: "Cross-domain composite disclosure reveals which organizations are part of the attestation consortium. In sensitive supply-chain contexts, the identity of contributing domains may itself be classified or commercially sensitive.",
    proofNote: "π = ZK-SNARK( witness: ({domain_i}, {Acc_{domain_i}}, {N_i}), public: (R_global, τ_global), statement: Normalize(⊕ Acc_{domain_i}) ≥ τ_global )",
    claims: ["Participating domain identities not disclosed to verifier", "Per-domain receipt counts and reliabilities hidden", "Normalization parameters are private witnesses", "ZKPXD-CR receipt: proof hash + global threshold + global root"],
    frameworks: ["NIST SP 800-207 (Zero Trust Federation)", "CMMC L2 AC.2.006", "NATO STANAG 4774"],
  },
  {
    code: "ZKPTD-CR", gp: "#1708", pillar: "Proof" as Pillar, Icon: Clock,
    title: "ZK Temporal Decay Validity Proof",
    subtitle: "Prove time-decayed composite still meets threshold without revealing receipt ages",
    desc: "Temporal decay (ACATD-CR, FAM-ACA System 1) attenuates receipt reliability with age. A prover generates a ZK proof that the current-time-decayed composite satisfies the threshold — without revealing individual emission timestamps, decay half-lives, or the count of receipts that have decayed significantly. The verifier learns only that 'after applying temporal decay at the current time, the score still satisfies τ' — not which receipts are fresh and which are aged.",
    contrast: "Disclosing emission timestamps reveals the operational cadence of a security program — when specific controls were last verified. For adversaries, knowing that certain controls were last checked 25 days ago is actionable intelligence about attack windows.",
    proofNote: "π = ZK-SNARK( witness: ({rᵢ}, {t_e,i}, {τ_decay,i}), public: (R_root, t_now, τ), statement: ⊕{r_eff,i} ≥ τ where r_eff,i = decay(rᵢ.r, t_now − t_e,i, τ_decay,i) )",
    claims: ["Individual emission timestamps hidden from verifier", "Decay half-lives not disclosed", "Proof valid at the declared t_now — cannot be replayed at a different time", "ZKPTD-CR receipt: proof hash, t_now committed, Merkle root"],
    frameworks: ["NIST SP 800-137 (ISCM)", "CMMC L2 AU.3.045", "FedRAMP AU-11 temporal"],
  },
  {
    code: "ZKPDG-CR", gp: "#1709", pillar: "Privacy" as Pillar, Icon: GitMerge,
    title: "ZK Dependency Graph Integrity Proof",
    subtitle: "Prove no DAG contamination without revealing the dependency structure",
    desc: "DAG dependency contamination (ACADG-CR, FAM-ACA System 3) propagates hard failures through causal receipt chains. A prover generates a ZK proof that 'no receipt in the DAG is contaminated by a hard-failed ancestor' — without revealing the DAG adjacency structure, the identity of any dependency edge, or the receipt identifiers. The verifier learns only that no causal contamination exists in the current composite, not which systems depend on which other systems.",
    contrast: "Disclosing the DAG structure reveals the architecture of the attested pipeline — which subsystem outputs feed which other subsystems. This is often sensitive IP or operational security information.",
    proofNote: "π = ZK-SNARK( witness: (DAG, {rᵢ}, {r_contaminated,i}), public: (R_root, ε_hard), statement: ∀ i: r_contaminated,i = r_nominal,i ∧ Merkle-verify({rᵢ}, R_root) )",
    claims: ["DAG adjacency structure not disclosed", "Dependency edge identifiers hidden", "Proof asserts no contamination propagation without revealing topology", "ZKPDG-CR receipt: proof hash + ε_hard + Merkle root"],
    frameworks: ["NIST SP 800-161 (SCRM)", "CMMC L2 CM.2.061", "DO-178C software independence"],
  },
  {
    code: "ZKPMJ-CR", gp: "#1710", pillar: "Federation" as Pillar, Icon: Users,
    title: "ZK Multi-Party Joint Proof",
    subtitle: "Prove joint quorum is satisfied without revealing either party's sub-composite",
    desc: "Mutual joint attestation (ACAMJ-CR, FAM-ACA System 6) requires both parties to independently satisfy their own thresholds. A ZK joint proof allows the two parties to jointly produce a single proof π_joint asserting both C_A ≥ τ_A and C_B ≥ τ_B — without either party revealing their sub-composite to the other or to the verifier. Using a two-party ZK computation protocol, each party contributes a partial proof; the joint proof is formed by composing the partial proofs. Neither party learns the other's score.",
    contrast: "Current joint attestation (ACAMJ-CR) requires each party to disclose their sub-composite accumulator to a joint composition service. Even if the service is trusted, the sub-composite reveals operational posture. ZKPMJ-CR eliminates this disclosure.",
    proofNote: "π_joint = 2PC-ZK( (witness_A: (S_A, W_A, {r_A,i}), witness_B: (S_B, W_B, {r_B,i})), public: (R_A, R_B, τ_A, τ_B), statement: C_A ≥ τ_A ∧ C_B ≥ τ_B )",
    claims: ["Neither party's sub-composite revealed to verifier or to each other", "Two-party ZK computation — no trusted third party", "Both quorum thresholds cryptographically enforced in the joint proof", "ZKPMJ-CR receipt: joint proof hash + both roots + both thresholds"],
    frameworks: ["NIST SP 800-53 CA-2 (independence)", "CMMC L2 CA.2.157", "DoD JCIDS multi-contractor assessment"],
  },
  {
    code: "ZKPRM-CR", gp: "#1711", pillar: "Compliance" as Pillar, Icon: FileCheck2,
    title: "ZK Regulatory Control Proof",
    subtitle: "Prove a specific control is satisfied without revealing the receipt set",
    desc: "Regulatory mapping sub-composites (ACARM-CR, FAM-ACA System 9) provide per-control accumulators derived from receipts whose regulatory controls field references (framework_id, control_id). A prover generates a ZK proof that the sub-composite for (CMMC-L2, AC.1.001) satisfies τ_{AC.1.001} — without disclosing the receipts that reference that control, their count, their reliability values, or any other control's satisfaction status. A C3PAO verifying one specific control learns nothing about any other control.",
    contrast: "ACARM-CR selective disclosure requires sending the auditor all receipts for the queried control. A sophisticated auditor can infer from receipt patterns which assets exist and how they are assessed. ZKPRM-CR proves the control is satisfied with zero receipt disclosure.",
    proofNote: "π = ZK-SNARK( witness: ({rᵢ : (F,C) ∈ rᵢ.regulatoryControls}, Acc_{F,C}), public: (M_reg, (F,C), τ_{F,C}), statement: Acc_{F,C} = ⊕{matching rᵢ} ∧ score(Acc_{F,C}) ≥ τ_{F,C} )",
    claims: ["No receipt for this control is disclosed to the auditor", "Count and identities of receipts referencing this control are hidden", "Other controls' satisfaction status completely hidden from per-control verifier", "ZKPRM-CR receipt: proof hash + (F,C) pair + threshold + manifest root"],
    frameworks: ["CMMC L2 (all 110 practices)", "FedRAMP Moderate (325 controls)", "NERC CIP-007-6", "NIST AI RMF 2.0"],
  },
  {
    code: "ZKPSD-CR", gp: "#1712", pillar: "Proof" as Pillar, Icon: Hash,
    title: "ZK Proof Sovereignty Declaration",
    subtitle: "Terminal receipt binding all nine ZKP systems into a single sovereignty proof",
    desc: "The ZKPSD-CR is the terminal receipt of the FAM-ZKP family, binding all nine ZK proof systems into a single sovereignty declaration: ZKPSD-CR = SHA-256(ZKPGA-CR ∥ ZKPPL-CR ∥ ZKPRC-CR ∥ ZKPFT-CR ∥ ZKPXD-CR ∥ ZKPTD-CR ∥ ZKPDG-CR ∥ ZKPMJ-CR ∥ ZKPRM-CR). The declaration commits to the ZK proof system parameters, the proving key hash, the verifying key hash, and the circuit identifier — establishing that the ZK proofs are reproducible and auditable by any party with the proving/verifying keys, even though they reveal no receipt content.",
    contrast: "A ZK proof that cannot itself be audited replaces one trust problem with another. ZKPSD-CR proves the proof system is sound by committing to the circuit, the keys, and all nine proof type receipts — the entire FAM-ZKP implementation is verifiable without being a black box.",
    proofNote: "ZKPSD-CR = SHA-256(∥ all 9 ZKP receipts ∥ proving_key_hash ∥ verifying_key_hash ∥ circuit_id)",
    claims: ["Binds all 9 FAM-ZKP extension receipts", "Commits to proving key, verifying key, and circuit identifier", "Proof system auditable without revealing any receipt content", "Related application: GP-NP-60 (non-provisional, filed 2026-08-01)"],
    frameworks: ["GP-NP-28 (Trust Monoid)", "GP-NP-59 (FAM-ACA)", "GP-NP-60 (this family)"],
  },
];

// ── ZK Circuit Model ─────────────────────────────────────────────────────────

type Particle = { id: number; x: number; y: number; targetX: number; targetY: number; t: number; color: string; gateIdx: number };

const RECEIPT_NODES = [
  { id: "r1", label: "R₁", y: 12 },
  { id: "r2", label: "R₂", y: 24 },
  { id: "r3", label: "R₃", y: 36 },
  { id: "r4", label: "R₄", y: 48 },
  { id: "r5", label: "R₅", y: 60 },
  { id: "r6", label: "R₆", y: 72 },
  { id: "r7", label: "R₇", y: 84 },
];

const GATE_NODES = [
  { id: "g1", label: "⊕", x: 38, y: 20, color: "#a78bfa" },
  { id: "g2", label: "⊕", x: 38, y: 48, color: "#a78bfa" },
  { id: "g3", label: "⊕", x: 38, y: 76, color: "#a78bfa" },
  { id: "g4", label: "ZK", x: 62, y: 34, color: "#06b6d4" },
  { id: "g5", label: "ZK", x: 62, y: 64, color: "#06b6d4" },
  { id: "g6", label: "π",  x: 82, y: 50, color: "#10b981" },
];

const GATE_CONNECTIONS = [
  [0, 3], [1, 3], [2, 3], // r1-r3 → g1
  [1, 4], [2, 4], [3, 4], // r2-r4 → g2 (shared for cross-links)
  [4, 5], [3, 5], [5, 5], [6, 5], // r5-r7 → g3
  [6, 7], [7, 7],   // g1,g2 → g4
  [8, 9], [7, 9],   // g2,g3 → g5
  [10, 11], [9, 11], // g4,g5 → π
];

function ZkCircuitModel() {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [proofReady, setProofReady] = useState(false);
  const [proofFlash, setProofFlash] = useState(false);
  const [tick, setTick] = useState(0);
  const pid = useRef(0);

  const allNodes = [
    ...RECEIPT_NODES.map((n, i) => ({ id: n.id, x: 10, y: n.y, label: n.label, color: "#a78bfa", kind: "receipt" as const, idx: i })),
    ...GATE_NODES.map((n, i) => ({ id: n.id, x: n.x, y: n.y, label: n.label, color: n.color, kind: "gate" as const, idx: i + RECEIPT_NODES.length })),
    { id: "proof", x: 92, y: 50, label: "✓", color: "#10b981", kind: "output" as const, idx: RECEIPT_NODES.length + GATE_NODES.length },
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setTick(n => n + 1);
      setParticles(prev => {
        const next = prev.map(p => ({ ...p, t: p.t + 0.04 })).filter(p => p.t < 1);
        // Emit a new particle occasionally
        if (Math.random() > 0.4) {
          const fromIdx = Math.floor(Math.random() * RECEIPT_NODES.length);
          const from = allNodes[fromIdx];
          const gateIdx = Math.floor(Math.random() * 3);
          const to = allNodes[RECEIPT_NODES.length + gateIdx];
          next.push({ id: ++pid.current, x: from.x, y: from.y, targetX: to.x, targetY: to.y, t: 0, color: "#a78bfa", gateIdx });
        }
        // Gate → ZK gate
        if (Math.random() > 0.5) {
          const fromGate = allNodes[RECEIPT_NODES.length + Math.floor(Math.random() * 3)];
          const toZk = allNodes[RECEIPT_NODES.length + 3 + Math.floor(Math.random() * 2)];
          next.push({ id: ++pid.current, x: fromGate.x, y: fromGate.y, targetX: toZk.x, targetY: toZk.y, t: 0, color: "#06b6d4", gateIdx: -1 });
        }
        // ZK → proof
        if (Math.random() > 0.65) {
          const fromZk = allNodes[RECEIPT_NODES.length + 3 + Math.floor(Math.random() * 2)];
          const toPi = allNodes[RECEIPT_NODES.length + 5];
          next.push({ id: ++pid.current, x: fromZk.x, y: fromZk.y, targetX: toPi.x, targetY: toPi.y, t: 0, color: "#10b981", gateIdx: -1 });
        }
        return next;
      });
    }, 100);
    return () => clearInterval(interval);
  }, []);

  // Flash proof output periodically
  useEffect(() => {
    const t = setInterval(() => {
      setProofFlash(true);
      setProofReady(true);
      setTimeout(() => setProofFlash(false), 600);
    }, 3500);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="relative w-full rounded-2xl border border-violet-500/20 bg-[#080812] overflow-hidden" style={{ height: 320 }}>
      {/* Title bar */}
      <div className="absolute top-0 left-0 right-0 flex items-center gap-2 px-4 py-2.5 border-b border-violet-500/15 bg-violet-900/10 z-10">
        <Lock className="w-3.5 h-3.5 text-violet-400" />
        <span className="text-[11px] font-mono font-bold text-violet-300 uppercase tracking-widest">ZK Proof Circuit — Prover Simulation</span>
        <span className="ml-auto text-[10px] font-mono text-slate-600">inputs hidden · proof public</span>
      </div>

      <svg viewBox="0 0 100 100" className="w-full h-full pt-8" preserveAspectRatio="xMidYMid meet">
        {/* Background grid */}
        <defs>
          <pattern id="zkgrid" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M 5 0 L 0 0 0 5" fill="none" stroke="rgba(167,139,250,0.04)" strokeWidth="0.15"/>
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#zkgrid)" />

        {/* Receipt → Gate wires */}
        {RECEIPT_NODES.map((r, i) => {
          const gateIdx = i < 3 ? 0 : i < 5 ? 1 : 2;
          const gate = GATE_NODES[gateIdx];
          return (
            <line key={r.id}
              x1={13} y1={r.y} x2={gate.x - 3} y2={gate.y}
              stroke="rgba(167,139,250,0.12)" strokeWidth="0.3" strokeDasharray="1.5 1" />
          );
        })}

        {/* Gate → ZK wires */}
        {[0, 1].map(i => {
          const from = GATE_NODES[i];
          const to = GATE_NODES[3 + i];
          return <line key={`gz${i}`} x1={from.x + 2.5} y1={from.y} x2={to.x - 3} y2={to.y}
            stroke="rgba(6,182,212,0.15)" strokeWidth="0.3" strokeDasharray="1.5 1" />;
        })}
        {/* g3 → g5 */}
        <line x1={GATE_NODES[2].x + 2.5} y1={GATE_NODES[2].y} x2={GATE_NODES[4].x - 3} y2={GATE_NODES[4].y}
          stroke="rgba(6,182,212,0.15)" strokeWidth="0.3" strokeDasharray="1.5 1" />

        {/* ZK → π wires */}
        {[3, 4].map(i => {
          const from = GATE_NODES[i];
          return <line key={`zp${i}`} x1={from.x + 2.5} y1={from.y} x2={GATE_NODES[5].x - 3} y2={GATE_NODES[5].y}
            stroke="rgba(16,185,129,0.15)" strokeWidth="0.3" strokeDasharray="1.5 1" />;
        })}
        {/* π → output */}
        <line x1={GATE_NODES[5].x + 2.5} y1={GATE_NODES[5].y} x2={88} y2={50}
          stroke="rgba(16,185,129,0.25)" strokeWidth="0.5" strokeDasharray="2 0.8" />

        {/* Receipt nodes (locked) */}
        {RECEIPT_NODES.map((r) => (
          <g key={r.id}>
            <rect x={6} y={r.y - 3.5} width={8} height={7} rx="1.5"
              fill="rgba(167,139,250,0.08)" stroke="rgba(167,139,250,0.35)" strokeWidth="0.35" />
            <text x={10} y={r.y + 1.2} textAnchor="middle" fontSize="2.8" fill="#a78bfa" fontWeight="bold">
              🔒
            </text>
          </g>
        ))}

        {/* Label: "hidden inputs" */}
        <text x={10} y={95} textAnchor="middle" fontSize="2" fill="rgba(167,139,250,0.4)">receipts</text>
        <text x={10} y={98} textAnchor="middle" fontSize="1.8" fill="rgba(167,139,250,0.3)">(hidden)</text>

        {/* Accumulate gates */}
        {GATE_NODES.slice(0, 3).map((g) => (
          <g key={g.id}>
            <circle cx={g.x} cy={g.y} r={3.2} fill="rgba(167,139,250,0.10)" stroke={g.color} strokeWidth="0.4" />
            <text x={g.x} y={g.y + 1.1} textAnchor="middle" fontSize="3.5" fill={g.color} fontWeight="bold">{g.label}</text>
          </g>
        ))}

        {/* ZK gates */}
        {GATE_NODES.slice(3, 5).map((g) => (
          <g key={g.id}>
            <rect x={g.x - 3.5} y={g.y - 3.2} width={7} height={6.4} rx="1.2"
              fill="rgba(6,182,212,0.08)" stroke={g.color} strokeWidth="0.4" />
            <text x={g.x} y={g.y + 1.1} textAnchor="middle" fontSize="2.8" fill={g.color} fontWeight="bold">{g.label}</text>
          </g>
        ))}

        {/* π node */}
        {(() => {
          const g = GATE_NODES[5];
          return (
            <g key="pi">
              <circle cx={g.x} cy={g.y} r={4} fill="rgba(16,185,129,0.12)" stroke={g.color} strokeWidth="0.5" />
              {proofFlash && (
                <motion.circle cx={g.x} cy={g.y} r={4}
                  animate={{ r: [4, 7, 4], opacity: [0.6, 0, 0.6] }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  fill="none" stroke="#10b981" strokeWidth="0.5" />
              )}
              <text x={g.x} y={g.y + 1.2} textAnchor="middle" fontSize="3.2" fill={g.color} fontWeight="bold">π</text>
            </g>
          );
        })()}

        {/* Output node */}
        <g>
          <rect x={88} y={45} width={10} height={10} rx="2"
            fill={proofReady ? "rgba(16,185,129,0.18)" : "rgba(16,185,129,0.04)"}
            stroke={proofReady ? "#10b981" : "rgba(16,185,129,0.3)"}
            strokeWidth="0.5" />
          <text x={93} y={51.5} textAnchor="middle" fontSize="3.5" fill={proofReady ? "#10b981" : "rgba(16,185,129,0.3)"} fontWeight="bold">
            {proofReady ? "✓" : "…"}
          </text>
        </g>
        <text x={93} y={59} textAnchor="middle" fontSize="1.8" fill="rgba(16,185,129,0.6)">score ≥ τ</text>
        <text x={93} y={62} textAnchor="middle" fontSize="1.8" fill="rgba(16,185,129,0.6)">PROVEN</text>

        {/* Particles flowing through circuit */}
        {particles.map(p => {
          const x = p.x + (p.targetX - p.x) * p.t;
          const y = p.y + (p.targetY - p.y) * p.t;
          return <circle key={p.id} cx={x} cy={y} r="0.8" fill={p.color} opacity={0.9 - p.t * 0.4} />;
        })}
      </svg>

      {/* Legend */}
      <div className="absolute bottom-0 left-0 right-0 flex items-center gap-4 px-4 py-2 border-t border-violet-500/10 bg-[#080812]/80">
        {[
          { color: "#a78bfa", label: "Receipt inputs (locked)" },
          { color: "#06b6d4", label: "ZK computation gates" },
          { color: "#10b981", label: "Proof output (public)" },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
            <span className="text-[9px] font-mono text-slate-500">{label}</span>
          </div>
        ))}
        <span className="ml-auto text-[9px] font-mono text-slate-600">ZKPGA-CR · browser simulation</span>
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function ZkpAttestationSuite() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<Pillar | "All">("All");

  const toggle = (code: string) =>
    setExpanded(prev => (prev === code ? null : code));

  const visible = activeFilter === "All"
    ? INVENTIONS
    : INVENTIONS.filter(i => i.pillar === activeFilter);

  return (
    <div className="min-h-screen bg-[#06060f] text-slate-100">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-slate-800 bg-gradient-to-br from-[#06060f] via-[#0a0a18] to-[#060612]">
        <div className="absolute inset-0 opacity-12"
          style={{ backgroundImage: "radial-gradient(circle at 25% 45%, #7c3aed 0%, transparent 55%), radial-gradient(circle at 75% 55%, #0891b2 0%, transparent 50%)" }} />
        <div className="relative max-w-6xl mx-auto px-6 py-16">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-violet-600/20 border border-violet-500/30">
              <EyeOff className="w-6 h-6 text-violet-400" />
            </div>
            <span className="text-xs font-mono text-violet-400 uppercase tracking-widest">
              FAM-ZKP · GP-#1703–#1712 · Patent GP-NP-60 · Filed 2026-08-01
            </span>
          </div>
          <h1 className="text-4xl font-bold text-white mb-3 leading-tight">
            Zero-Knowledge Proof<br />
            <span className="text-violet-400">Attestation Suite</span>
          </h1>
          <p className="text-slate-400 text-lg max-w-3xl mb-6">
            Prove you are compliant. Reveal nothing. Nine ZK proof systems wrap the GP-NP-28
            composition algebra — each letting any party prove a compliance threshold, policy,
            range, or regulatory control is satisfied without disclosing a single receipt,
            accumulator value, or control identity.
          </p>
          <div className="flex flex-wrap gap-3">
            {[
              { label: "10 Inventions", icon: Zap, color: "violet" },
              { label: "9 ZK Proof Systems", icon: Lock, color: "cyan" },
              { label: "GP-NP-60 Filed", icon: FileCheck2, color: "emerald" },
              { label: "Extends GP-NP-28 + GP-NP-59", icon: GitMerge, color: "sky" },
            ].map(({ label, icon: Icon, color }) => (
              <span key={label}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium bg-${color}-500/10 border border-${color}-500/30 text-${color}-300`}>
                <Icon className="w-3.5 h-3.5" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── ZK Circuit Model ── */}
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="mb-3 flex items-center gap-2">
          <Brain className="w-4 h-4 text-violet-400" />
          <span className="text-xs font-mono text-violet-400 uppercase tracking-widest">Live ZK Proof Circuit Simulation</span>
        </div>
        <ZkCircuitModel />
      </div>

      {/* ── Foundation badge ── */}
      <div className="max-w-6xl mx-auto px-6 pb-6">
        <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-5 flex gap-4 items-start">
          <Lock className="w-5 h-5 text-violet-400 mt-0.5 shrink-0" />
          <div>
            <div className="text-sm font-semibold text-violet-300 mb-1">
              Foundation: GP-NP-28 (Trust Monoid) + GP-NP-59 (FAM-ACA Extensions)
            </div>
            <p className="text-sm text-slate-400">
              Each FAM-ZKP invention wraps one or more GP-NP-28 / FAM-ACA properties in a
              zero-knowledge proof, replacing "share the receipts to prove compliance" with
              "verify the proof, learn nothing else." The proofs are sound under standard
              cryptographic assumptions (SNARKs, Bulletproofs, 2PC-ZK) and reference the
              same Merkle roots as the underlying composition algebra — enabling mixed
              deployments where some verifiers receive receipts and others receive ZK proofs.
            </p>
          </div>
        </div>
      </div>

      {/* ── Pillar filter ── */}
      <div className="max-w-6xl mx-auto px-6 pb-4">
        <div className="flex flex-wrap gap-2">
          {(["All", ...PILLARS] as const).map(p => (
            <button key={p}
              onClick={() => setActiveFilter(p as Pillar | "All")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all
                ${activeFilter === p
                  ? "bg-violet-600 border-violet-500 text-white"
                  : "bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-500"
                }`}>
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* ── Invention cards ── */}
      <div className="max-w-6xl mx-auto px-6 pb-16 space-y-4">
        {visible.map((inv, idx) => {
          const isOpen = expanded === inv.code;
          const color = PILLAR_COLORS[inv.pillar];
          return (
            <motion.div key={inv.code}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
              <button
                onClick={() => toggle(inv.code)}
                className="w-full text-left p-5 flex items-start gap-4 hover:bg-slate-800/40 transition-colors">
                <div className="p-2.5 rounded-lg shrink-0 mt-0.5"
                  style={{ backgroundColor: `${color}18`, border: `1px solid ${color}30` }}>
                  <inv.Icon className="w-5 h-5" style={{ color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap mb-1">
                    <span className="font-mono text-xs font-bold" style={{ color }}>{inv.code}</span>
                    <span className="text-xs text-slate-500 font-mono">GP-{inv.gp}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full border"
                      style={{ color, borderColor: `${color}40`, backgroundColor: `${color}10` }}>
                      {inv.pillar}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-white leading-snug">{inv.title}</div>
                  <div className="text-sm text-slate-400 mt-0.5">{inv.subtitle}</div>
                </div>
                {isOpen
                  ? <ChevronUp className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
                  : <ChevronDown className="w-4 h-4 text-slate-500 shrink-0 mt-1" />}
              </button>

              <AnimatePresence>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}>
                    <div className="px-5 pb-6 pt-1 border-t border-slate-800 space-y-4">
                      <p className="text-sm text-slate-300 leading-relaxed">{inv.desc}</p>

                      {/* ZK Proof statement */}
                      <div className="rounded-lg bg-slate-800/60 border border-slate-700 px-4 py-3">
                        <div className="text-xs text-slate-500 uppercase tracking-wide mb-1.5 font-semibold">Proof Statement</div>
                        <code className="text-xs text-violet-300 break-all leading-relaxed block">{inv.proofNote}</code>
                      </div>

                      {/* Contrast */}
                      <div className="rounded-lg border border-amber-900/30 bg-amber-900/10 px-4 py-3">
                        <div className="flex gap-2 items-start">
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-semibold text-amber-400 mb-1">Without this ZK proof</div>
                            <p className="text-xs text-amber-200/80">{inv.contrast}</p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <div className="text-xs text-slate-500 uppercase tracking-wide mb-2 font-semibold">Key Claims</div>
                          <ul className="space-y-1.5">
                            {inv.claims.map(c => (
                              <li key={c} className="flex gap-2 text-xs text-slate-300">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color }} />
                                {c}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500 uppercase tracking-wide mb-2 font-semibold">Regulatory Coverage</div>
                          <div className="flex flex-wrap gap-1.5">
                            {inv.frameworks.map(f => (
                              <span key={f}
                                className="text-xs px-2 py-0.5 rounded border text-slate-400 border-slate-700 bg-slate-800/60">
                                {f}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>

      {/* ── Terminal receipt ── */}
      <div className="max-w-6xl mx-auto px-6 pb-16">
        <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-6">
          <div className="flex items-center gap-3 mb-4">
            <Hash className="w-5 h-5 text-violet-400" />
            <span className="font-mono text-sm text-violet-300 font-bold">ZKPSD-CR (GP-#1712)</span>
            <span className="text-xs text-slate-500">ZK Proof Sovereignty Declaration</span>
          </div>
          <code className="block text-xs text-violet-300 leading-loose break-all">
            ZKPSD-CR = SHA-256(<br />
            &nbsp;&nbsp;ZKPGA-CR&nbsp;&nbsp;{"//"} ZK Global Accumulator Score Proof<br />
            &nbsp;&nbsp;∥ ZKPPL-CR&nbsp;{"//"} ZK Policy Predicate Proof<br />
            &nbsp;&nbsp;∥ ZKPRC-CR&nbsp;{"//"} ZK Score Range Proof<br />
            &nbsp;&nbsp;∥ ZKPFT-CR&nbsp;{"//"} ZK Floor Threshold Proof<br />
            &nbsp;&nbsp;∥ ZKPXD-CR&nbsp;{"//"} ZK Cross-Domain Federation Proof<br />
            &nbsp;&nbsp;∥ ZKPTD-CR&nbsp;{"//"} ZK Temporal Decay Validity Proof<br />
            &nbsp;&nbsp;∥ ZKPDG-CR&nbsp;{"//"} ZK Dependency Graph Integrity Proof<br />
            &nbsp;&nbsp;∥ ZKPMJ-CR&nbsp;{"//"} ZK Multi-Party Joint Proof<br />
            &nbsp;&nbsp;∥ ZKPRM-CR&nbsp;{"//"} ZK Regulatory Control Proof<br />
            &nbsp;&nbsp;∥ proving_key_hash ∥ verifying_key_hash ∥ circuit_id<br />
            )
          </code>
          <p className="text-xs text-slate-400 mt-4">
            The ZK proof system itself is auditable — the circuit, proving key, and verifying key
            are committed in ZKPSD-CR so any party can verify the proof system is sound
            without examining any receipt. Related application:{" "}
            <span className="text-violet-300 font-mono">GP-NP-60</span> (non-provisional, filed 2026-08-01).
          </p>
        </div>
      </div>
    </div>
  );
}
