import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Cpu, Network, Shield, Zap, GitMerge, Route, CheckCircle2,
  ChevronDown, ChevronUp, ArrowRight, Link2, Activity, Lock,
  Brain, Radio
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase, apiHeaders } from "@/lib/api";

/* ── FAM-AIR — AI Intelligence Router ─────────────────────────────────────
 * GP-#1643–#1652 | Next free: #1653
 *
 * The intelligence layer above SPN. AI inference requests routed through
 * the sovereign mesh with every routing decision as a GP receipt.
 *
 * AIRSD-CR = SHA-256(AIRGF-CR ∥ SPNSD-CR ∥ CRTA-CR ∥ requestHash)
 *
 * Every inference — from domain matching through failover — is a receipt.
 * The mesh IS the AI governance layer.
 * ─────────────────────────────────────────────────────────────────────── */

const INVENTIONS = [
  {
    code: "AIRDI-CR", gp: "#1643",
    title: "AI Routing Decision Receipt",
    color: "#818cf8",
    description: "Every AI inference request that enters the SPN mesh issues AIRDI-CR: the routing decision receipt. Binds the requestId, ingress nodeId, selected egress nodeId, routing policy (lowest-latency / highest-quality / geofenced), and the SPNPR-CR hash for the chosen route. Without a valid AIRDI-CR, the destination node rejects the inference payload — routing decisions cannot be made outside the receipt chain.",
    claims: [
      "AIRDI.1 Routing binding: sha256(requestId ∥ ingressNode ∥ egressNode ∥ policy ∥ SPNPR-CR)",
      "AIRDI.2 Policy attestation: routing policy sealed at decision time; policy changes require new AIRDI-CR",
      "AIRDI.3 SPN dependency: SPNPR-CR from the active routing table embedded in receipt",
    ],
    standards: ["NIST AI RMF 2.0 MAP-2.3 (AI risk routing)", "RFC 4271 §9 (route selection)", "CMMC L2 SC.3.177"],
  },
  {
    code: "AIRSM-CR", gp: "#1644",
    title: "AI Semantic Match Receipt",
    color: "#6366f1",
    description: "Before dispatching an inference request, AIRSM-CR proves that the selected node's model capabilities semantically match the request domain. The match score is computed as cosine similarity between the request embedding and the node's registered capability embedding (from SPNDI-CR domain inventory). AIRSM-CR prevents misrouting: a nuclear safety AI request cannot be routed to a node registered for financial compliance.",
    claims: [
      "AIRSM.1 Semantic binding: sha256(requestEmbeddingHash ∥ capabilityEmbeddingHash ∥ similarity_score)",
      "AIRSM.2 Minimum threshold: similarity_score ≥ 0.72 required for AIRSM-CR issuance",
      "AIRSM.3 Domain isolation: requests with similarity_score < 0.40 to ALL nodes trigger DOMAIN_MISMATCH",
    ],
    standards: ["NIST AI RMF 2.0 MAP-1.5 (AI capability context)", "EU AI Act Art. 9 (risk management)", "ISO 42001 §6.1.2"],
  },
  {
    code: "AIRQA-CR", gp: "#1645",
    title: "AI Quality Attestation Receipt",
    color: "#4f46e5",
    description: "AIRQA-CR seals the quality profile of the model being dispatched: model_id, benchmark_scores (accuracy, calibration, robustness), last_evaluation_epoch, and quality_tier (PRODUCTION / EXPERIMENTAL / PROVISIONAL). An EXPERIMENTAL model can only be dispatched for non-critical requests. A PROVISIONAL model cannot be dispatched at all without human override receipt. AIRQA-CR is the quality gate before any inference executes.",
    claims: [
      "AIRQA.1 Quality binding: sha256(model_id ∥ benchmark_root ∥ quality_tier ∥ eval_epoch)",
      "AIRQA.2 Tier enforcement: PROVISIONAL dispatch requires human_override_receipt",
      "AIRQA.3 Staleness gate: eval_epoch > 30 days triggers QUALITY_STALE flag",
    ],
    standards: ["FDA AI/ML SCP §5 (performance monitoring)", "EU AI Act Art. 15 (accuracy)", "NIST AI RMF 2.0 MEASURE-2.5"],
  },
  {
    code: "AIRMD-CR", gp: "#1646",
    title: "AI Model Dispatch Receipt",
    color: "#7c3aed",
    description: "The moment of inference authorization. AIRMD-CR binds: AIRDI-CR (routing), AIRSM-CR (semantic match), AIRQA-CR (quality), the model's MIA-CR (model identity attestation from the AI governance chain), and the inference payload hash. This is the 'ignition receipt' — the chain of custody from routing decision through quality gate to actual model execution. A compromised model cannot execute without a matching MIA-CR.",
    claims: [
      "AIRMD.1 Dispatch chain: sha256(AIRDI-CR ∥ AIRSM-CR ∥ AIRQA-CR ∥ MIA-CR ∥ payloadHash)",
      "AIRMD.2 MIA-CR dependency: model identity must be attested before dispatch",
      "AIRMD.3 Atomic authorization: AIRMD-CR is generated atomically with inference start",
    ],
    standards: ["NIST AI RMF 2.0 GOVERN-1.7", "21 CFR Part 11 §11.10 (audit trail)", "FedRAMP AU-2"],
  },
  {
    code: "AIRGV-CR", gp: "#1647",
    title: "AI Governance Verification Receipt",
    color: "#9333ea",
    description: "The bridge between the FAM-AIR routing chain and the AI Governance Evidence chain. AIRGV-CR embeds the CRTA-CR (Cryptographic Runtime Telemetry Attestation) from the executing inference, binding the routing receipt chain to the per-run governance receipt. Every inference routed through FAM-AIR is simultaneously a node in the AI governance chain — routing and governance are inseparable.",
    claims: [
      "AIRGV.1 Governance bridge: sha256(AIRMD-CR ∥ CRTA-CR ∥ MIA-CR ∥ IAR-CR)",
      "AIRGV.2 CRTA dependency: CRTA-CR must be issued within 500ms of AIRMD-CR",
      "AIRGV.3 Dual-chain anchor: AIRGV-CR is valid in both the routing audit log and the AI governance audit log",
    ],
    standards: ["NIST AI RMF 2.0 MANAGE-1.3 (incident response)", "HIPAA §164.312(b) (audit controls)", "NERC CIP-007-6"],
  },
  {
    code: "AIRLB-CR", gp: "#1648",
    title: "AI Load Balance Receipt",
    color: "#a855f7",
    description: "For mesh-wide load distribution, AIRLB-CR seals the load balance decision: which nodes are available, their current queue depths, the selected node's queue depth at decision time, and the balance algorithm (weighted round-robin / least-connections / capacity-weighted). AIRLB-CR prevents load concentration attacks: an adversary cannot artificially fill a preferred node's queue to force routing to a compromised node.",
    claims: [
      "AIRLB.1 Balance binding: sha256(candidateNodes ∥ queueDepths ∥ selectedNode ∥ algorithm ∥ ts)",
      "AIRLB.2 Anti-concentration: selected node's queue depth must be < 80% of capacity",
      "AIRLB.3 Freshness: AIRLB-CR valid for one inference only (single-use binding)",
    ],
    standards: ["NIST SP 800-207 §3.3 (resource governance)", "CMMC L2 SC.3.177", "FedRAMP SC-5 (DoS Protection)"],
  },
  {
    code: "AIRFC-CR", gp: "#1649",
    title: "AI Failover Chain Receipt",
    color: "#c026d3",
    description: "When the primary inference node becomes unavailable after AIRMD-CR issuance, AIRFC-CR governs the failover: binding the original AIRMD-CR hash, the failure signal (SPNHB-CR REVOKED or timeout), the new destination node, and the re-routing receipt. The failover chain maintains inference accountability — even a failed-and-retried inference has a complete receipt chain from first routing decision through failover to final execution.",
    claims: [
      "AIRFC.1 Failover chain: sha256(original_AIRMD-CR ∥ failure_signal ∥ new_nodeId ∥ AIRDI-CR_v2)",
      "AIRFC.2 Maximum failovers: 3 per inference request; 4th failure triggers INFERENCE_ABORTED",
      "AIRFC.3 Accountability preservation: AIRFC-CR inherits and extends the original routing receipt chain",
    ],
    standards: ["NIST SP 800-53 SI-17 (fail-safe procedures)", "FedRAMP CP-10", "ISO 22301 §8.4.4 (recovery)"],
  },
  {
    code: "AIRRL-CR", gp: "#1650",
    title: "AI Response Latency Receipt",
    color: "#db2777",
    description: "The SLA attestation for inference latency. AIRRL-CR seals: inference_start_ts, inference_complete_ts, total_latency_ms, SLA_tier (REALTIME / INTERACTIVE / BATCH), and SLA_met (boolean). Issued by the executing node immediately on inference completion. AIRRL-CR is the evidence primitive for SLA dispute resolution — it's a tamper-evident record of exactly how long the inference took, signed by the executing mesh node.",
    claims: [
      "AIRRL.1 Latency binding: sha256(nodeId ∥ requestId ∥ start_ts ∥ complete_ts ∥ SLA_tier)",
      "AIRRL.2 SLA violation flag: SLA_met=false triggers automatic POAM entry in the AI governance audit",
      "AIRRL.3 Node co-signature: executing node's SPNMR-CR co-signs the latency receipt",
    ],
    standards: ["NIST AI RMF 2.0 MEASURE-2.7 (performance monitoring)", "EU AI Act Art. 15 §4", "FedRAMP SA-8"],
  },
  {
    code: "AIRGF-CR", gp: "#1651",
    title: "AI Intelligence Router Fusion Receipt",
    color: "#e11d48",
    description: "The fusion receipt for the entire FAM-AIR chain. K_air = HMAC-SHA256(AIRDI-CR, requestId ∥ ts). AIRGF-CR = HMAC(K_air, AIRSM-CR ∥ AIRQA-CR ∥ AIRMD-CR ∥ AIRGV-CR ∥ AIRLB-CR ∥ AIRFC-CR ∥ AIRRL-CR). A complete AI governance audit for one inference can be verified from AIRGF-CR alone — seven invention heads fused into one tamper-evident hash.",
    claims: [
      "AIRGF.1 Seven-head fusion: HMAC(K_air, concat(SM∥QA∥MD∥GV∥LB∥FC∥RL))",
      "AIRGF.2 Key derivation: K_air = HMAC(AIRDI-CR, requestId ∥ ts) — routing-bound key",
      "AIRGF.3 Audit surface: single primitive for per-inference governance audits",
    ],
    standards: ["NIST SP 800-108 (Key Derivation)", "RFC 2104 (HMAC)", "CMMC L2 AU.2.042"],
  },
  {
    code: "AIRSD-CR", gp: "#1652",
    title: "AI Intelligence Router Declaration",
    color: "#f43f5e",
    description: "Terminal receipt of FAM-AIR. AIRSD-CR = SHA-256(AIRGF-CR ∥ SPNSD-CR ∥ CRTA-CR ∥ requestHash). The inclusion of both SPNSD-CR and CRTA-CR is the architectural anchor: AI routing cannot be declared without the sovereign mesh AND the AI governance chain. A single AIRSD-CR gives a FedRAMP or CMMC auditor cryptographic proof that this AI inference: (1) was routed through an authenticated mesh, (2) ran on an attested model, (3) was governed by the AI transparency chain, and (4) met its SLA.",
    claims: [
      "AIRSD.1 Dual dependency: SHA-256(AIRGF-CR ∥ SPNSD-CR ∥ CRTA-CR ∥ requestHash)",
      "AIRSD.2 Mesh binding: SPNSD-CR embeds Ω₁–Ω₄ from VGS — all four inner-chain codewords transitively present",
      "AIRSD.3 ATO evidence: standalone compliance primitive for FedRAMP, CMMC, and EU AI Act audits",
    ],
    standards: ["NIST AI RMF 2.0 GOVERN-1.2", "EU AI Act Art. 13 (transparency)", "FedRAMP SA-9 · CMMC L2 SC.3.177 · NERC CIP-005-6"],
  },
];

const CHAIN_PROGRESSION = [
  { label: "SPN Mesh", receipt: "SPNSD-CR", desc: "Authenticated routing layer (FAM-SPN)", color: "#10b981" },
  { label: "Route Decision", receipt: "AIRDI-CR", desc: "Which node handles this request", color: "#818cf8" },
  { label: "Semantic Match", receipt: "AIRSM-CR", desc: "Domain capability verified", color: "#6366f1" },
  { label: "Quality Gate", receipt: "AIRQA-CR", desc: "Model quality tier checked", color: "#4f46e5" },
  { label: "Dispatch", receipt: "AIRMD-CR", desc: "Model identity + payload authorized", color: "#7c3aed" },
  { label: "Governance", receipt: "AIRGV-CR", desc: "CRTA-CR bridged from AI governance chain", color: "#9333ea" },
  { label: "SLA Attestation", receipt: "AIRRL-CR", desc: "Latency sealed on completion", color: "#db2777" },
  { label: "Declaration", receipt: "AIRSD-CR", desc: "Terminal: SPNSD-CR ∥ CRTA-CR ∥ requestHash", color: "#f43f5e" },
];

const CROSS_LINKS = [
  { label: "Sovereign Platform Network", href: "/sovereign-platform-network", badge: "SPNSD-CR", desc: "The mesh routing layer FAM-AIR runs on top of", color: "#10b981" },
  { label: "VeriGate Sovereign Bridge", href: "/verigate-sovereign-bridge", badge: "VGSSD-CR", desc: "Codeword lattice — transitively embedded via SPNSD-CR", color: "#22c55e" },
  { label: "AI Transparency Chain", href: "/ai-transparency", badge: "AITSD-CR", desc: "FAM-AIT: NIST AI RMF + EU AI Act evidence chain", color: "#818cf8" },
  { label: "AI Governer", href: "/ai-governer", badge: "CRTA-CR", desc: "Runtime telemetry attestation embedded in AIRGV-CR", color: "#06b6d4" },
];

export default function SovereignAiRouter() {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [routeStatus, setRouteStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [routeError, setRouteError] = useState("");
  const [routeResult, setRouteResult] = useState<Record<string, unknown> | null>(null);

  async function runRouteDemo() {
    setRouteStatus("loading");
    setRouteError(""); setRouteResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/air/route`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: `req-${Date.now()}`,
          domain: "nuclear-safety",
          slaTarget: "REALTIME",
          modelTier: "PRODUCTION",
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) throw new Error(data.error ?? `Routing request failed (${res.status}).`);
      setRouteResult(data);
      setRouteStatus("done");
    } catch (error) {
      setRouteError(error instanceof Error ? error.message : "Routing request could not be completed.");
      setRouteStatus("error");
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="mx-auto max-w-5xl px-6 py-6" aria-label="Routing availability">
        <p className="text-sm text-muted-foreground">The routing architecture below is a capability specification. Live model selection is unavailable until a qualified routing engine is connected; this check does not execute inference or issue routing receipts.</p>
        <button type="button" onClick={runRouteDemo} disabled={routeStatus === "loading"}
          className="mt-3 rounded border px-4 py-2 disabled:opacity-50">
          {routeStatus === "loading" ? "Checking routing availability…" : "Check routing availability"}
        </button>
        {routeError && <p role="alert" className="mt-3 text-sm text-red-500">{routeError}</p>}
        {routeStatus === "done" && routeResult && <pre aria-label="Routing response">{JSON.stringify(routeResult, null, 2)}</pre>}
      </section>
      <SiteMeta
        title="AI Intelligence Router — FAM-AIR | Guardian QS"
        description="FAM-AIR: 10-invention AI routing chain where every inference decision, semantic match, quality gate, and SLA attestation is a GP receipt. AIRSD-CR embeds both SPNSD-CR and CRTA-CR — the mesh IS the AI governance layer."
      />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/40">
        <div className="pointer-events-none absolute inset-0" style={{
          background: "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(129,140,248,0.09) 0%, transparent 70%)"
        }} />
        <div className="relative mx-auto max-w-5xl px-6 py-20 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-violet-500/30 bg-violet-500/5 text-violet-400 text-xs font-mono mb-6">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
            FAM-AIR · GP-#1643–#1652 · AI Intelligence Router
          </div>

          <h1 className="text-5xl sm:text-7xl font-display font-black tracking-tight mb-6">
            <span className="text-foreground">AI Intelligence</span>{" "}
            <span style={{ background: "linear-gradient(135deg, #818cf8 0%, #a855f7 50%, #f43f5e 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
              Router
            </span>
          </h1>

          <p className="text-xl text-slate-300 max-w-3xl mx-auto leading-relaxed mb-4">
            The intelligence layer above SPN. AI inference requests routed through the sovereign
            mesh with every routing decision, semantic match, quality gate, and SLA attestation
            as a cryptographic receipt. <strong className="text-violet-300">The mesh IS the AI governance layer.</strong>
          </p>

          <p className="text-sm font-mono text-violet-400/50 mb-8">
            AIRDI-CR · AIRSM-CR · AIRQA-CR · AIRMD-CR · AIRGV-CR · AIRLB-CR · AIRFC-CR · AIRRL-CR · AIRGF-CR · AIRSD-CR
          </p>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-violet-500/30 bg-violet-500/8 text-sm font-mono text-violet-300">
            <Lock className="h-4 w-4" />
            AIRSD-CR = SHA-256(AIRGF-CR ∥{" "}
            <span className="text-emerald-300 font-bold">SPNSD-CR</span>
            {" "}∥{" "}
            <span className="text-cyan-300 font-bold">CRTA-CR</span>
            {" "}∥ requestHash)
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Routing and AI governance are cryptographically inseparable. Ω₁–Ω₄ transitively bound via SPNSD-CR.
          </p>
        </div>
      </section>

      {/* ── Chain progression ── */}
      <section className="border-b border-border/40 py-16 px-6">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-violet-400/60 mb-2">Inference Chain — 8 Layers</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">From request to receipt. Every step attested.</h2>
          </div>
          <div className="grid gap-3">
            {CHAIN_PROGRESSION.map((step, i) => (
              <motion.div
                key={step.receipt}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.07 }}
                className="flex items-center gap-4 p-4 rounded-xl border border-white/8 hover:bg-white/3 transition-colors"
              >
                <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                     style={{ background: `${step.color}15`, border: `1px solid ${step.color}30` }}>
                  <span className="text-[10px] font-bold" style={{ color: step.color }}>{i}</span>
                </div>
                <span className="text-[11px] font-mono font-bold w-28 shrink-0" style={{ color: step.color }}>{step.receipt}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-300">{step.label}</p>
                  <p className="text-[11px] text-slate-500">{step.desc}</p>
                </div>
                {i === 0 && <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-emerald-400/30 text-emerald-300 shrink-0">MESH</span>}
                {i === 7 && <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-rose-400/30 text-rose-300 shrink-0">TERMINAL</span>}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 10 inventions ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-violet-400/60 mb-2">10 Patent Inventions · GP-#1643–#1652</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">Every inference decision. Receipted.</h2>
          </div>
          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const open = expanded === i;
              return (
                <motion.div key={inv.code} initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }} transition={{ duration: 0.4, delay: i * 0.04 }}
                  className="rounded-xl border border-white/8 overflow-hidden">
                  <button onClick={() => setExpanded(open ? null : i)}
                    className="w-full flex items-center gap-4 p-4 text-left hover:bg-white/3 transition-colors">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                         style={{ background: `${inv.color}15`, border: `1px solid ${inv.color}30` }}>
                      <Brain className="h-4 w-4" style={{ color: inv.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[11px] font-mono font-bold" style={{ color: inv.color }}>{inv.code}</span>
                        <span className="text-[10px] font-mono text-slate-600">GP-{inv.gp}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-200">{inv.title}</p>
                    </div>
                    {open ? <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />}
                  </button>
                  <AnimatePresence>
                    {open && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                        <div className="px-5 pb-5 pt-1 border-t border-white/5 space-y-4">
                          <p className="text-sm text-slate-300 leading-relaxed">{inv.description}</p>
                          <div>
                            <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400/60 mb-2">Patent Claims</p>
                            <ul className="space-y-1">
                              {inv.claims.map(c => (
                                <li key={c} className="flex items-start gap-2 text-xs text-slate-400">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-violet-400 shrink-0 mt-0.5" />
                                  <span className="font-mono">{c}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {inv.standards.map(s => (
                              <span key={s} className="text-[10px] font-mono px-2 py-0.5 rounded border border-violet-500/20 text-violet-400/70">{s}</span>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Cross-links ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-violet-400/60 mb-2">Related Innovations</p>
            <h2 className="text-2xl font-display font-bold">FAM-AIR connects two GP chains.</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {CROSS_LINKS.map((cl) => (
              <a key={cl.badge} href={cl.href}
                data-governance-link=""
                className="flex items-start gap-4 p-5 rounded-xl border hover:opacity-90 transition-all group"
                style={{ borderColor: `${cl.color}25`, background: `${cl.color}05` }}>
                <div className="p-2 rounded-lg shrink-0" style={{ background: `${cl.color}12`, border: `1px solid ${cl.color}25` }}>
                  <Link2 className="h-4 w-4" style={{ color: cl.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p data-governance-link-label="" className="text-sm font-semibold text-slate-200 transition-colors">{cl.label}</p>
                    <span className="text-[10px] font-mono shrink-0" style={{ color: cl.color }}>{cl.badge}</span>
                  </div>
                  <p className="text-xs text-slate-500">{cl.desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-600 group-hover:text-slate-400 transition-colors shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ── Live route demo ── */}
      <section className="py-16 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-500/20 mb-5">
            <Route className="w-6 h-6 text-violet-400" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Live inference routing</h2>
          <p className="text-sm text-slate-400 mb-6 max-w-lg mx-auto leading-relaxed">
            Submit an AI request to the routing chain. Receive all 10 receipts — from AIRDI-CR routing decision
            through AIRSD-CR terminal declaration — in a single chain.
          </p>
          {routeStatus === "idle" && (
            <button onClick={runRouteDemo}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-semibold text-sm transition-all"
              style={{ background: "#818cf815", border: "1px solid #818cf840", color: "#818cf8", boxShadow: "0 0 20px rgba(129,140,248,0.12)" }}>
              <Brain className="h-4 w-4" />
              Route inference request → AIRSD-CR
            </button>
          )}
          {routeStatus === "loading" && (
            <div className="flex items-center justify-center gap-3 text-violet-400">
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                <Activity className="h-5 w-5" />
              </motion.div>
              <span className="text-sm font-mono">Routing through mesh…</span>
            </div>
          )}
          {routeStatus === "done" && routeResult && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              className="text-left rounded-xl border border-violet-500/20 bg-violet-500/5 p-5">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 className="h-4 w-4 text-violet-400" />
                <span className="text-sm font-semibold text-violet-300">Inference routed · AIRSD-CR issued</span>
              </div>
              <pre className="text-[10px] font-mono text-slate-400 overflow-auto max-h-64 leading-relaxed">
                {JSON.stringify(routeResult, null, 2)}
              </pre>
              <button onClick={() => { setRouteStatus("idle"); setRouteResult(null); }}
                className="mt-3 text-xs font-mono text-slate-500 hover:text-slate-300 transition-colors">← Reset</button>
            </motion.div>
          )}
          <p className="text-[10px] font-mono text-slate-600 mt-8">
            AIRDI-CR · AIRSM-CR · AIRQA-CR · AIRMD-CR · AIRGV-CR · AIRLB-CR · AIRFC-CR · AIRRL-CR · AIRGF-CR · AIRSD-CR
            <br />GP-#1643–#1652 · Filed 2026-08-01 · Guardian Posse IP
          </p>
        </div>
      </section>
    </div>
  );
}
