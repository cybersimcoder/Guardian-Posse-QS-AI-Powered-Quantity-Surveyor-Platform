/**
 * FAM-ACA — Attestation Composition Algebra Extensions  (GP-#1693–#1702)
 *
 * Nine extension systems layered over the GP-NP-28 Trust Monoid composition
 * algebra: temporal decay, cross-domain normalization, DAG dependency
 * contamination, forward-integrity revocation, selective partial disclosure,
 * mutual joint attestation, policy-indexed sub-composites, receipt chain
 * compression, and regulatory mapping sub-composites.
 *
 * Patent application: GP-NP-59 (non-provisional, filed 2026-08-01).
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Clock, Globe, GitMerge, ShieldCheck, Lock, Users, BookOpen,
  Layers, ClipboardList, Hash, ChevronDown, ChevronUp,
  CheckCircle2, AlertTriangle, Zap, Database, RefreshCw,
  Activity, FileCheck2, Network, Brain, Cpu,
} from "lucide-react";

// ── Invention registry ────────────────────────────────────────────────────────

const PILLARS = ["Time", "Federation", "Provenance", "Disclosure", "Compliance"] as const;
type Pillar = typeof PILLARS[number];

const PILLAR_COLORS: Record<Pillar, string> = {
  "Time":       "#6366f1",   // indigo
  "Federation": "#0ea5e9",   // sky
  "Provenance": "#f59e0b",   // amber
  "Disclosure": "#10b981",   // emerald
  "Compliance": "#8b5cf6",   // violet
};

const INVENTIONS = [
  {
    code: "ACATD-CR", gp: "#1693", pillar: "Time" as Pillar, Icon: Clock,
    title: "Temporal Decay Composition",
    subtitle: "Time-indexed reliability attenuation with preserved no-laundering floor",
    desc: "Every receipt carries an emission timestamp committed within its content-address hash. When composing at current time t_now, the effective reliability is attenuated by φ(Δt) = exp(−ln2/τ · Δt) — decaying from 1.0 at emission toward ε_hard as age grows without bound. An old receipt can never elevate a composite above what a fresh hard failure would allow. The decay function and half-life τ are committed inside the Merkle root so any verifier can re-derive all attenuated accumulators offline.",
    contrast: "Standard composition (GP-NP-28) treats a 30-day-old receipt identically to one emitted one second ago. An adversary who cannot defeat a live check can substitute a legitimate but aged receipt.",
    algebraNote: "r_eff = max(ε_hard, r · φ(Δt, τ)) — no-laundering floor preserved for all Δt ≥ 0",
    claims: ["φ(0) = 1 — no attenuation at emission", "φ non-increasing — older receipts never amplified", "φ(∞) → ε_hard — infinitely old receipt equals a hard failure", "Decay function committed in manifest covered by Merkle root"],
    frameworks: ["NIST AI RMF GOVERN-1.4", "CMMC L2 AU.3.045", "FedRAMP AU-11"],
  },
  {
    code: "ACAXN-CR", gp: "#1694", pillar: "Federation" as Pillar, Icon: Globe,
    title: "Cross-Domain Normalization",
    subtitle: "Incommensurable domain floors mapped to a canonical global scale",
    desc: "In a federated deployment spanning organizations each with their own calibrated ε_hard and weight scale, direct ⊕-composition of domain-local accumulators is mathematically unsound. The normalization transform r̃ = ε_hard_global^(ln r / ln ε_hard_i) maps domain-local reliabilities to the global scale such that: a domain-local hard failure maps to the global floor; a perfect pass maps to 1; and the commutative-monoid homomorphism is preserved. Normalized accumulators compose identically to same-domain receipts and are offline-re-derivable.",
    contrast: "Without normalization, a domain with ε_hard = 0.01 contributes a 'hard failure' receipt at 0.01 while another domain's hard failure sits at 0.0001 — the first looks 100× better even though both represent the worst possible outcome in their domain.",
    algebraNote: "r̃ = ε_hard_global^(ln r / ln ε_hard_i)  ·  w̃ = w · (ln ε_hard_i / ln ε_hard_global)",
    claims: ["Domain-local hard failure maps exactly to global ε_hard", "Domain-local perfect pass maps to 1", "Commutative-monoid homomorphism preserved post-normalization", "Normalization parameters committed in ACAXN-CR receipt"],
    frameworks: ["NIST SP 800-207 (Zero Trust)", "CMMC L2 AC.2.006", "ISO 27001 A.8"],
  },
  {
    code: "ACADG-CR", gp: "#1695", pillar: "Provenance" as Pillar, Icon: GitMerge,
    title: "DAG Dependency Contamination",
    subtitle: "Causal floor propagation through receipt dependency graphs",
    desc: "Each receipt may carry dependency edges naming the receipts whose verified outputs were consumed to produce the attested payload. These edges form a DAG. A topological post-order traversal computes contaminated reliability for each node: r_contaminated = min(r_nominal, floor of the deepest ancestor sub-DAG). A hard failure at any ancestor bounds all causally downstream receipts regardless of their own nominal pass. This is the data provenance fact encoded algebraically: if A was compromised and B's payload was derived from A's output, B's reliability cannot exceed A's composite floor.",
    contrast: "GP-NP-28 flat-multiset composition assumes independence. Two receipts that look good individually may both attest to outputs derived from a compromised predecessor — the flat composition misses the causal contamination entirely.",
    algebraNote: "r_contaminated(B) = min(r_B, ε_hard^(w_A / W_A_subtree))  for all ancestors A that hard-fail",
    claims: ["DAG adjacency stored in receipt content-address fields", "Post-order topological traversal computes contaminated reliability", "Hard ancestor failure bounds all downstream contributions", "ACADG-CR records contamination paths and applied reliabilities"],
    frameworks: ["NIST SP 800-161 (Supply Chain Risk Mgmt)", "CMMC L2 CM.2.061", "NERC CIP-013"],
  },
  {
    code: "ACAFI-CR", gp: "#1696", pillar: "Provenance" as Pillar, Icon: ShieldCheck,
    title: "Forward-Integrity with Revocation",
    subtitle: "Hash-chained root sequence enabling historical validity proofs after revocation",
    desc: "Composite roots are organized into a time-ordered sequence where each root record embeds the SHA-256 hash of the prior record, forming a tamper-evident chain. When a receipt is revoked, a forward-integrity proof consists of: (a) Merkle inclusion proving the receipt was in the historical root, (b) a revocation record with timestamp after the historical root, and (c) the hash chain from the historical root to the current root. Any verifier can confirm the historical composite was valid at time of composition even after the revocation, without replaying the producing pipeline.",
    contrast: "Without a root chain, any revocation forces rejection of all composites that included the revoked receipt — destroying the historical compliance record even for periods when the receipt was legitimately valid.",
    algebraNote: "R_k = H(receipts_k ∥ prev=H(R_{k-1}))  —  forward-integrity proof = (Merkle-inclusion, t_rev > t_k, chain R_k → R_current)",
    claims: ["Each root record commits predecessor root hash", "Revocation record carries timestamp and signed assertion", "Forward-integrity proof proves t_rev > t_anchor without retroactive alteration", "ACAFI-CR records root chain position and known revocations"],
    frameworks: ["NIST SP 800-57 (key revocation)", "FedRAMP IA-3", "CMMC L2 IA.3.083"],
  },
  {
    code: "ACASP-CR", gp: "#1697", pillar: "Disclosure" as Pillar, Icon: Lock,
    title: "Selective Partial Accumulator Proof",
    subtitle: "Verifiable subset disclosure without revealing undisclosed receipts",
    desc: "A prover holding all n leaf receipts generates a partial accumulator proof for a disclosed subset: (a) the subset's accumulator Acc(L_sub) = ⊕ of disclosed receipts; (b) a Merkle sibling path from each disclosed receipt's leaf hash to the composite root. A verifier holding only the disclosed receipts independently recomputes the accumulator and verifies each sibling path terminates at the root — confirming the subset's contribution to the composite without receiving or learning anything about undisclosed receipts. Auditors can verify per-framework compliance without full receipt disclosure.",
    contrast: "GP-NP-28 offline re-derivation requires all leaves. Sharing a composite with an external auditor currently means sharing all receipts, potentially including sensitive receipts from unrelated systems.",
    algebraNote: "Verifier confirms: ∀ rᵢ ∈ L_sub, Merkle-path(H(rᵢ)) → R  ∧  ⊕(L_sub) = Acc(L_sub) declared",
    claims: ["Partial accumulator proof carries disclosed accumulator + Merkle paths only", "Verifier needs only disclosed receipts — no undisclosed receipt required", "Sibling path verifies root membership without exposing sibling receipt content", "ACASP-CR records root used and leaf set identifiers of disclosed subset"],
    frameworks: ["W3C VC selective disclosure", "CMMC L2 AU.2.042", "FedRAMP AU-3"],
  },
  {
    code: "ACAMJ-CR", gp: "#1698", pillar: "Federation" as Pillar, Icon: Users,
    title: "Mutual Joint Attestation",
    subtitle: "Cross-organizational quorum with independent per-party floor certificates",
    desc: "Two independent parties each compute a sub-composite from disjoint receipt sets and generate a signed quorum certificate asserting their own threshold is met (C_A ≥ τ_A, C_B ≥ τ_B) — independently, without sharing receipts. A joint root is formed by ⊕-composing the sub-composites with both quorum certificates as Merkle leaves. The joint root is invalid if either certificate is absent or invalid. Neither party's passing receipts can compensate for the other party's failure of its own independently evaluated threshold.",
    contrast: "A single combined composite lets Party A's high scores numerically compensate for Party B's failures. A regulator requiring independent attestation from two parties (e.g., operator + C3PAO) cannot be satisfied by a flat composite alone.",
    algebraNote: "Joint root valid iff: cert_A.valid ∧ cert_B.valid  —  Acc_AB = Acc_A ⊕ Acc_B  —  certs are Merkle leaves",
    claims: ["Sub-composites computed independently without receipt sharing", "Quorum certificates are signed assertions included as Merkle leaves", "Joint root formation gated on both quorum certificates being valid", "ACAMJ-CR records both sub-composite accumulators and quorum thresholds"],
    frameworks: ["NIST SP 800-53 CA-2 (assessment independence)", "CMMC L2 CA.2.157", "FedRAMP CA-2"],
  },
  {
    code: "ACAPX-CR", gp: "#1699", pillar: "Compliance" as Pillar, Icon: BookOpen,
    title: "Policy-Indexed Sub-Composites",
    subtitle: "Multi-policy simultaneous attestation from a single leaf set",
    desc: "A policy manifest defines predicates over receipt proof-obligation identifiers. For each policy, a sub-composite accumulator is derived by composing only matching receipts. A nested Merkle structure simultaneously commits to the global composite and every policy sub-composite from the same leaf set. A policy-specific verifier receives only the receipts whose proof-obligation IDs satisfy that policy's predicate, re-derives the policy sub-composite, verifies its Merkle inclusion, and confirms the policy threshold — without receiving receipts irrelevant to the policy.",
    contrast: "A single composite score answers 'how compliant is this system overall?' but cannot answer 'prove CMMC AC.1.001 is satisfied' or 'prove FedRAMP AC-2 is satisfied' as separate sub-composites from the same leaf set.",
    algebraNote: "Acc_{P_k} = ⊕{ Acc(rᵢ) : π_k(rᵢ.proofObId) = true }  —  nested Merkle commits to all P_k simultaneously",
    claims: ["Policy manifest with proof-obligation predicates committed in ACAPX-CR", "Per-policy sub-composite derivable from matching receipts only", "Nested Merkle root commits all policy sub-composites simultaneously", "Policy verifier receives only policy-relevant receipts"],
    frameworks: ["NIST AI RMF MANAGE-4", "CMMC L2 CA.3.162", "FedRAMP CA-7"],
  },
  {
    code: "ACACC-CR", gp: "#1700", pillar: "Time" as Pillar, Icon: Layers,
    title: "Receipt Chain Compression",
    subtitle: "k-receipt windows compressed into summary receipts without leaf retention",
    desc: "A closed window of k sequential receipts is compressed into a summary receipt carrying: (a) the window composite accumulator Acc(W) = ⊕ of all k receipts; (b) a snapshot Merkle root over the window leaf hashes; (c) a no-laundering validity certificate proving the floor held throughout the window; and (d) window boundaries and receipt count. The summary receipt participates in subsequent compositions by contributing Acc(W) via the ⊕ operator, identically to composing all k originals. Verifiers with the original k receipts can re-derive Acc(W) and M_W to confirm the summary.",
    contrast: "Without compression, an online system accumulates receipts unboundedly over months of operation. An offline verifier auditing a year's history must replay hundreds of thousands of receipts. Compression makes long-running compliance chains practically auditable.",
    algebraNote: "r_W contributes Acc(W) = ⊕{r₁…rₖ}  —  M_W = Merkle(H(r₁)…H(rₖ))  —  validity cert: ∀ hard-fail rⱼ, score(W) ≤ bound(rⱼ)",
    claims: ["Summary receipt carries window accumulator + snapshot Merkle root + validity cert", "Subsequent compositions use summary accumulator identically to original window", "No-laundering validity certificate proves floor held throughout window", "ACACC-CR records k, time window, and snapshot Merkle root for re-derivation"],
    frameworks: ["NIST SP 800-92 (log management)", "FedRAMP AU-11", "CMMC L2 AU.3.045"],
  },
  {
    code: "ACARM-CR", gp: "#1701", pillar: "Compliance" as Pillar, Icon: ClipboardList,
    title: "Regulatory Mapping Sub-Composites",
    subtitle: "Per-control evidence accumulators from extended proof-obligation identifiers",
    desc: "Each receipt's proof-obligation identifier is extended with a list of (framework_id, control_id) regulatory references. A regulatory accumulator function derives, for each (framework_id, control_id) pair, the sub-composite of all receipts referencing that control. A compliance manifest maps every pair to its sub-composite accumulator and satisfaction threshold, and is Merkle-committed alongside the global composite root. An auditor for control (F, C) receives only the relevant receipts, re-derives the control sub-composite, verifies Merkle inclusion in the manifest, and confirms satisfaction — without seeing all receipts.",
    contrast: "Current compliance evidence: manually assembled control narratives cross-referencing receipts by hand. An automated per-control sub-composite makes 'show me the cryptographic evidence for CMMC AC.1.001' a one-command offline query.",
    algebraNote: "Acc_{F,C} = ⊕{ Acc(rᵢ) : (F,C) ∈ rᵢ.regulatoryControls }  —  manifest committed as Merkle leaf in global root",
    claims: ["Proof-obligation IDs extended with (framework_id, control_id) list", "Regulatory accumulator derives per-control sub-composites", "Compliance manifest Merkle-committed alongside global root", "Auditor for one control receives only relevant receipts"],
    frameworks: ["CMMC L2 (all 110 NIST 800-171 practices)", "FedRAMP Moderate", "NERC CIP-007-6", "NIST AI RMF 2.0", "10 CFR 73.54"],
  },
  {
    code: "ACASD-CR", gp: "#1702", pillar: "Compliance" as Pillar, Icon: Hash,
    title: "Sovereignty Declaration",
    subtitle: "Terminal receipt binding all nine extension systems into one content-addressed handle",
    desc: "The ACASD-CR receipt is the terminal receipt of the FAM-ACA family. It binds all nine extension receipts into a single sovereignty declaration: ACASD-CR = SHA-256(ACATD-CR ∥ ACAXN-CR ∥ ACADG-CR ∥ ACAFI-CR ∥ ACASP-CR ∥ ACAMJ-CR ∥ ACAPX-CR ∥ ACACC-CR ∥ ACARM-CR). Any independent verifier can start from this single content-addressed handle and derive all nine extension receipts, and transitively the GP-NP-28 base composition algebra, offline without replaying any producing pipeline.",
    contrast: "Without a terminal receipt, verifying the complete ACA implementation requires knowing which extension systems are in scope and assembling them independently. ACASD-CR provides a single unforgeable entry point.",
    algebraNote: "ACASD-CR = SHA-256(∥ all 9 extension receipts)  —  transitively commits to GP-NP-28 base algebra",
    claims: ["Binds all 9 FAM-ACA extension receipts into single SHA-256 commitment", "Provides single offline-derivable handle for complete ACA implementation", "Related application: GP-NP-59 (non-provisional, filed 2026-08-01)"],
    frameworks: ["GP-NP-28 (base composition algebra)", "GP-NP-59 (this family)", "GP-NP-01 (CRTA)"],
  },
];

// ── Component ─────────────────────────────────────────────────────────────────

export default function AcaExtensions() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<Pillar | "All">("All");

  const toggle = (code: string) =>
    setExpanded(prev => (prev === code ? null : code));

  const visible = activeFilter === "All"
    ? INVENTIONS
    : INVENTIONS.filter(i => i.pillar === activeFilter);

  return (
    <div className="min-h-screen bg-[#0a0a14] text-slate-100">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-slate-800 bg-gradient-to-br from-[#0a0a14] via-[#0d0d1f] to-[#0a0a1a]">
        <div className="absolute inset-0 opacity-10"
          style={{ backgroundImage: "radial-gradient(circle at 30% 40%, #6366f1 0%, transparent 55%), radial-gradient(circle at 70% 60%, #8b5cf6 0%, transparent 55%)" }} />
        <div className="relative max-w-6xl mx-auto px-6 py-16">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-indigo-500/20 border border-indigo-500/30">
              <Hash className="w-6 h-6 text-indigo-400" />
            </div>
            <span className="text-xs font-mono text-indigo-400 uppercase tracking-widest">
              FAM-ACA · GP-#1693–#1702 · Patent GP-NP-59 · Filed 2026-08-01
            </span>
          </div>
          <h1 className="text-4xl font-bold text-white mb-3 leading-tight">
            Attestation Composition<br />
            <span className="text-indigo-400">Algebra Extensions</span>
          </h1>
          <p className="text-slate-400 text-lg max-w-3xl mb-6">
            Nine extension systems layered over the GP-NP-28 Trust Monoid — solving temporal decay,
            cross-domain federation, causal contamination, revocation integrity, selective disclosure,
            multi-party quorum, policy-indexed sub-compositing, historical compression, and per-control
            regulatory evidence.
          </p>
          <div className="flex flex-wrap gap-3">
            {[
              { label: "10 Inventions", icon: Zap, color: "indigo" },
              { label: "9 Extension Systems", icon: Layers, color: "violet" },
              { label: "GP-NP-59 Filed", icon: FileCheck2, color: "emerald" },
              { label: "Extends GP-NP-28", icon: GitMerge, color: "sky" },
            ].map(({ label, icon: Icon, color }) => (
              <span key={label}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium
                  bg-${color}-500/10 border border-${color}-500/30 text-${color}-300`}>
                <Icon className="w-3.5 h-3.5" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── GP-NP-28 Foundation badge ── */}
      <div className="max-w-6xl mx-auto px-6 py-6">
        <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-5 flex gap-4 items-start">
          <Brain className="w-5 h-5 text-indigo-400 mt-0.5 shrink-0" />
          <div>
            <div className="text-sm font-semibold text-indigo-300 mb-1">
              Foundation: GP-NP-28 — Attestation Composition Algebra (Trust Monoid)
            </div>
            <p className="text-sm text-slate-400">
              GP-NP-28 defines the ⊕ commutative monoid over <code className="text-indigo-300">(S, W)</code> accumulators,
              the Merkle carrier for offline re-derivation, the no-laundering severity floor
              (<code className="text-indigo-300">T ≤ ε_hard^(wⱼ/W)</code> under any hard fail),
              and the adversarial-verifier duality. This family extends that algebra without
              modifying its fundamental properties — all nine systems are pre-processors,
              post-processors, or parallel projections over the GP-NP-28 core.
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
                  ? "bg-indigo-600 border-indigo-500 text-white"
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
              {/* Card header */}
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

              {/* Expanded content */}
              <AnimatePresence>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}>
                    <div className="px-5 pb-6 pt-1 border-t border-slate-800 space-y-4">
                      {/* Description */}
                      <p className="text-sm text-slate-300 leading-relaxed">{inv.desc}</p>

                      {/* Algebra note */}
                      <div className="rounded-lg bg-slate-800/60 border border-slate-700 px-4 py-3">
                        <div className="text-xs text-slate-500 uppercase tracking-wide mb-1.5 font-semibold">Algebra</div>
                        <code className="text-xs text-indigo-300 break-all">{inv.algebraNote}</code>
                      </div>

                      {/* Contrast */}
                      <div className="rounded-lg border border-amber-900/30 bg-amber-900/10 px-4 py-3">
                        <div className="flex gap-2 items-start">
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-semibold text-amber-400 mb-1">Without this extension</div>
                            <p className="text-xs text-amber-200/80">{inv.contrast}</p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Claims */}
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
                        {/* Frameworks */}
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
            <span className="font-mono text-sm text-violet-300 font-bold">ACASD-CR (GP-#1702)</span>
            <span className="text-xs text-slate-500">Sovereignty Declaration</span>
          </div>
          <code className="block text-xs text-violet-300 leading-loose break-all">
            ACASD-CR = SHA-256(<br />
            &nbsp;&nbsp;ACATD-CR&nbsp;&nbsp;{"//"} Temporal Decay Composition<br />
            &nbsp;&nbsp;∥ ACAXN-CR&nbsp;{"//"} Cross-Domain Normalization<br />
            &nbsp;&nbsp;∥ ACADG-CR&nbsp;{"//"} DAG Dependency Contamination<br />
            &nbsp;&nbsp;∥ ACAFI-CR&nbsp;{"//"} Forward-Integrity Revocation<br />
            &nbsp;&nbsp;∥ ACASP-CR&nbsp;{"//"} Selective Partial Accumulator Proof<br />
            &nbsp;&nbsp;∥ ACAMJ-CR&nbsp;{"//"} Mutual Joint Attestation<br />
            &nbsp;&nbsp;∥ ACAPX-CR&nbsp;{"//"} Policy-Indexed Sub-Composites<br />
            &nbsp;&nbsp;∥ ACACC-CR&nbsp;{"//"} Receipt Chain Compression<br />
            &nbsp;&nbsp;∥ ACARM-CR&nbsp;{"//"} Regulatory Mapping Sub-Composites<br />
            )
          </code>
          <p className="text-xs text-slate-400 mt-4">
            Single content-addressed handle from which all nine extension receipts, and transitively
            the GP-NP-28 base composition algebra, are independently derivable offline.
            Related application: <span className="text-violet-300 font-mono">GP-NP-59</span> (non-provisional, filed 2026-08-01).
          </p>
        </div>
      </div>
    </div>
  );
}
