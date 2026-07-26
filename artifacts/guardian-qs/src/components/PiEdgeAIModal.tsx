/**
 * PiEdgeAIModal — Pi Sovereign Edge AI Inference × GP-RTOS
 *
 * Fourth Pi-family gateway card modal.
 * Covers Pi clusters running quantized models offline, GP-RTOS scheduling,
 * CRTA-attested outputs, SpiderClaw governance layer, Nucleus aggregation.
 *
 * Chains: FAM-GOA GP-#1085–#1124, SpiderClaw Local AI, FAM-PCT GP-#1264–#1271
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, BrainCircuit, Cpu, ShieldCheck, Zap, Lock, CheckCircle2, AlertTriangle,
  ArrowRight, Layers, Cloud, WifiOff, ChevronRight, Globe,
} from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
}

const GATE_COLORS = [
  { gate: "TSOV", label: "Task-Scope Overlap Validation", desc: "Inference task sandbox — model weights and input token window cannot be overwritten mid-inference by a concurrent task", color: "border-violet-500/30 text-violet-300 bg-violet-500/8" },
  { gate: "ISRI", label: "Input Sanitization Receipt Issuance", desc: "Every prompt hash is chained before the model sees it — input tampering is detectable before output is attested", color: "border-violet-500/30 text-violet-300 bg-violet-500/8" },
  { gate: "MSOV", label: "Model-State Oversight Validation", desc: "No cross-boundary write between inference epochs — inference state is bounded to its scheduling slot", color: "border-violet-500/30 text-violet-300 bg-violet-500/8" },
  { gate: "TPRF", label: "Timestamp Proof of Receipt Finality", desc: "Output receipt is sealed with a monotonic epoch timestamp — post-dated or replayed inference receipts are rejected", color: "border-violet-500/30 text-violet-300 bg-violet-500/8" },
];

const MODELS = [
  { model: "Phi-3 mini (3.8B)", hw: "Pi 5 · 8 GB RAM", speed: "~8 tok/s", use: "Classification, triage, short Q&A" },
  { model: "Llama 3.1 8B Q4", hw: "Pi 5 cluster (2–4 nodes)", speed: "~4 tok/s", use: "Document drafting, regulatory mapping" },
  { model: "Mistral 7B Instruct", hw: "Pi 5 cluster (2–4 nodes)", speed: "~5 tok/s", use: "Instruction-following, structured output" },
  { model: "Gemma 2B", hw: "Pi 4 · 4 GB RAM", speed: "~12 tok/s", use: "Rapid edge classification, sensor tagging" },
];

const COMPARE = [
  { label: "Cloud dependency", cloud: "Always required", sovereign: "None — runs fully offline" },
  { label: "Inference receipt", cloud: "Vendor logs (opaque)", sovereign: "CRTA-signed, auditable by construction" },
  { label: "Latency (4k token prompt)", cloud: "Varies with network", sovereign: "Bounded by GP-RTOS task deadline" },
  { label: "Failure mode", cloud: "Silent timeout", sovereign: "Receipt fails closed — never silently skips" },
  { label: "Data leaves the device", cloud: "Yes — prompt + output", sovereign: "Never — model runs local" },
  { label: "Audit chain", cloud: "Provider-controlled", sovereign: "Nucleus-aggregated, owner-controlled hash" },
];

const USE_CASES = [
  { icon: ShieldCheck, title: "Field Inspection AI", desc: "Pi camera + Phi-3 mini classifies observations on-device. Receipt chains to Nucleus. Zero cloud exposure for site-sensitive imagery.", color: "text-violet-400" },
  { icon: Zap,         title: "Voice-to-Action at the Edge", desc: "Whisper.cpp transcribes voice commands locally. Llama 3.1 routes them to the correct GP-RTOS task. Receipt proves the command was parsed as intended.", color: "text-fuchsia-400" },
  { icon: Lock,        title: "Disconnected Compliance Checks", desc: "SpiderClaw RAG engine on Pi clusters runs NIST/CMMC compliance queries against local regulatory documents — no internet required.", color: "text-purple-400" },
  { icon: Layers,      title: "Submarine & Air-Gap Deployments", desc: "Full inference stack fits in a hardened Pi 5 enclosure. Works inside Faraday cages, underwater housings, and RF-denied environments.", color: "text-indigo-400" },
];

const overlay = {
  hidden: { opacity: 0 },
  show:   { opacity: 1, transition: { duration: 0.22 } },
  exit:   { opacity: 0, transition: { duration: 0.18 } },
};
const panel = {
  hidden: { opacity: 0, y: 60 },
  show:   { opacity: 1, y: 0,  transition: { type: "spring" as const, stiffness: 280, damping: 28 } },
  exit:   { opacity: 0, y: 40, transition: { duration: 0.18 } },
};

export function PiEdgeAIModal({ open, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={overlay} initial="hidden" animate="show" exit="exit"
          className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-0 sm:p-4"
          onClick={e => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            variants={panel} initial="hidden" animate="show" exit="exit"
            className="relative w-full sm:max-w-5xl bg-[#07080f] border border-violet-500/25 rounded-t-2xl sm:rounded-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* ─── Header ─────────────────────────────────────── */}
            <div className="flex items-start gap-3 px-5 py-4 border-b border-violet-500/20 bg-violet-950/20 shrink-0">
              <div className="w-9 h-9 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <BrainCircuit className="w-4 h-4 text-violet-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400 mb-0.5">
                  FAM-GOA GP-#1085–#1124 · SpiderClaw Local AI · FAM-PCT GP-#1264–#1271
                </p>
                <h2 className="text-base font-bold text-foreground leading-tight">
                  Pi Sovereign Edge AI × GP-RTOS — <span className="text-violet-400">Field Intelligence Without the Cloud</span>
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                  FAM-GOA GP-#1085–#1124 · SpiderClaw Local AI · 4 receipts · Phi-3 mini / Llama 3.1 / Mistral 7B · CRTA-attested · Zero cloud dependency
                </p>
              </div>
              <button onClick={onClose} className="shrink-0 text-muted-foreground hover:text-foreground transition-colors p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ─── Scrollable body ─────────────────────────────── */}
            <div className="overflow-y-auto flex-1 px-5 py-6 space-y-8">

              {/* Lead */}
              <div className="rounded-xl border border-violet-500/20 bg-violet-950/15 p-5">
                <p className="text-sm leading-relaxed text-foreground/90">
                  <span className="text-violet-400 font-semibold">The root problem with cloud AI in the field:</span> every prompt you send leaves the device, and every response arrives on a vendor's schedule. In a submarine, air-gap, or RF-denied environment there is no schedule — the connection doesn't exist.{" "}
                  <span className="text-violet-300 font-medium">Raspberry Pi 5 clusters running quantized models via Ollama change that equation.</span>{" "}
                  GP-RTOS schedules each inference as a bounded real-time task. SpiderClaw governs inference quality on-device. Nucleus aggregates CRTA-attested receipts from the field.{" "}
                  The cloud never has to know a query happened.
                </p>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { val: "0",       unit: "cloud calls", label: "Fully sovereign inference — zero external API dependency" },
                  { val: "4B–8B",   unit: "param models", label: "Quantized Q4/Q5 — fits Pi 5 RAM, runs at usable inference speed" },
                  { val: "CRTA",    unit: "every output", label: "Cryptographic receipt on every inference result — auditable by construction" },
                  { val: "GP-RTOS", unit: "hard deadline", label: "Inference task is a bounded real-time scheduling slot, not a hope" },
                ].map(s => (
                  <div key={s.val} className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3.5 text-center">
                    <div className="text-xl font-black text-violet-400 font-mono">{s.val}</div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-violet-300/70 mb-1">{s.unit}</div>
                    <div className="text-[11px] text-muted-foreground leading-snug">{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Architecture flow */}
              <div>
                <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Architecture Flow</h3>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: "Pi 5 Cluster",      sub: "Ollama local server",     color: "text-violet-400 border-violet-500/30 bg-violet-500/8" },
                    { label: "GP-RTOS Scheduler",  sub: "bounded inference task",  color: "text-fuchsia-400 border-fuchsia-500/30 bg-fuchsia-500/8" },
                    { label: "SpiderClaw Govern",  sub: "on-device QA layer",      color: "text-purple-400 border-purple-500/30 bg-purple-500/8" },
                    { label: "CRTA Receipt",        sub: "output attested + sealed",color: "text-indigo-400 border-indigo-500/30 bg-indigo-500/8" },
                    { label: "Nucleus Hub",         sub: "chain aggregation",       color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/8" },
                  ].map((node, i, arr) => (
                    <div key={node.label} className="flex items-center gap-2">
                      <div className={`rounded-lg border px-3 py-2 text-center ${node.color}`}>
                        <div className="text-[11px] font-bold font-mono">{node.label}</div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">{node.sub}</div>
                      </div>
                      {i < arr.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                    </div>
                  ))}
                </div>
              </div>

              {/* Quantized model table */}
              <div>
                <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Supported Quantized Models — Pi 5 Hardware</h3>
                <div className="rounded-xl border border-violet-500/20 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-violet-500/20 bg-violet-500/8">
                        {["Model", "Hardware", "Speed", "Best Use"].map(h => (
                          <th key={h} className="text-left px-3 py-2.5 text-[10px] font-mono uppercase tracking-widest text-violet-400/70 font-normal">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {MODELS.map((row, i) => (
                        <tr key={row.model} className={`border-b border-violet-500/10 ${i % 2 === 0 ? "bg-violet-500/3" : ""}`}>
                          <td className="px-3 py-2.5 font-mono text-violet-300 font-semibold">{row.model}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{row.hw}</td>
                          <td className="px-3 py-2.5 font-mono text-violet-300/70">{row.speed}</td>
                          <td className="px-3 py-2.5 text-foreground/80">{row.use}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[10px] text-muted-foreground mt-2 font-mono">
                  Speed estimates on Pi 5 8GB with llama.cpp Q4_K_M. Cluster speeds scale near-linearly with node count for token generation.
                </p>
              </div>

              {/* GP-RTOS on the inference node */}
              <div className="rounded-xl border border-violet-600/20 bg-gradient-to-br from-violet-950/20 to-fuchsia-950/10 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <Cpu className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-foreground">GP-RTOS on the Inference Node — Why Linux Scheduling Can't Govern AI Output</h3>
                    <p className="text-[12px] text-muted-foreground mt-1 leading-relaxed">
                      Linux's CFS scheduler will preempt a running inference task for a competing process — a sensor read, a file flush, a network keepalive. When that preemption happens mid-token-generation the output timestamp is ambiguous: did the inference complete in epoch N, or did the task resume in epoch N+1? Under Linux best-effort scheduling, you can't prove which. A receipt sealed against an ambiguous epoch is unprovable.
                    </p>
                    <p className="text-[12px] text-muted-foreground mt-2 leading-relaxed">
                      GP-RTOS runs the inference call as a dedicated priority task with a hard deadline. If the inference doesn't complete before the epoch closes, the task fails closed and raises a chain alert — it never silently produces an unattested output. The receipt timestamp is provably within the task window or it doesn't exist.
                    </p>
                  </div>
                </div>

                {/* 4 gates */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                  {GATE_COLORS.map(g => (
                    <div key={g.gate} className={`rounded-lg border p-2.5 ${g.color}`}>
                      <div className="text-[10px] font-mono font-bold uppercase tracking-widest mb-1">{g.gate}</div>
                      <div className="text-[10px] font-semibold mb-1 leading-snug">{g.label}</div>
                      <div className="text-[10px] text-muted-foreground leading-snug">{g.desc}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Use cases */}
              <div>
                <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Use Cases — Disconnected Field AI</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {USE_CASES.map(uc => (
                    <div key={uc.title} className="rounded-xl border border-violet-500/15 bg-violet-500/5 p-4 flex gap-3">
                      <uc.icon className={`w-4 h-4 shrink-0 mt-0.5 ${uc.color}`} />
                      <div>
                        <div className={`text-xs font-bold mb-1 ${uc.color}`}>{uc.title}</div>
                        <div className="text-[11px] text-muted-foreground leading-relaxed">{uc.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sovereign vs cloud comparison */}
              <div>
                <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Sovereign Pi Edge AI vs. Cloud AI — Side by Side</h3>
                <div className="rounded-xl border border-violet-500/20 overflow-hidden">
                  <div className="grid grid-cols-3 border-b border-violet-500/20 bg-violet-500/8">
                    {["Attribute", <span className="flex items-center gap-1.5"><Cloud className="w-3 h-3" /> Cloud AI</span>, <span className="flex items-center gap-1.5"><WifiOff className="w-3 h-3 text-violet-400" /> Sovereign Pi AI</span>].map((h, i) => (
                      <div key={i} className="px-3 py-2.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{h}</div>
                    ))}
                  </div>
                  {COMPARE.map((row, i) => (
                    <div key={row.label} className={`grid grid-cols-3 border-b border-violet-500/10 text-xs ${i % 2 === 0 ? "bg-violet-500/3" : ""}`}>
                      <div className="px-3 py-2.5 text-muted-foreground font-medium">{row.label}</div>
                      <div className="px-3 py-2.5 text-orange-400/80">{row.cloud}</div>
                      <div className="px-3 py-2.5 text-violet-300 font-medium">{row.sovereign}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* SpiderClaw governance layer */}
              <div className="rounded-xl border border-fuchsia-500/20 bg-fuchsia-950/10 p-5">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-fuchsia-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-bold text-fuchsia-400 mb-2">SpiderClaw — On-Device AI Governance Layer</h3>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      SpiderClaw V2 runs on the same Pi cluster as the inference engine. It is the on-device quality and governance layer: it scores inference output quality before the receipt is sealed, routes failed quality checks to a secondary model or raises an alert, and maintains a local RAG context window built from your field documents. The inference chain is SpiderClaw → GP-RTOS task → quantized model → CRTA receipt → Nucleus aggregation. SpiderClaw never sends your data to a central server — it governs locally and reports the receipt hash up the chain.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["SpiderClaw V2 on-device", "Local RAG context", "Quality gate before receipt", "GPCybersecurity.com governance chain", "Nucleus aggregation"].map(tag => (
                        <span key={tag} className="text-[10px] font-mono px-2 py-1 rounded bg-fuchsia-500/10 border border-fuchsia-500/20 text-fuchsia-300/80">{tag}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Patent chain */}
              <div className="rounded-xl border border-violet-500/15 bg-card/30 p-5">
                <h3 className="text-[10px] font-mono uppercase tracking-widest text-violet-400 mb-3">Patent Chain Coverage</h3>
                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  {[
                    { fam: "FAM-GOA", range: "GP-#1085–#1124", desc: "Governed Offline Agent — 40 inventions covering sovereign offline AI deployment, on-device governance, and disconnected relay chains" },
                    { fam: "SpiderClaw Local AI", range: "5 inventions", desc: "RAG / Model Shootout / Jobs / RelayChat / ContextMeter — all running as on-device SpiderClaw workloads" },
                    { fam: "FAM-PCT", range: "GP-#1264–#1271", desc: "Pi³ Telemetry Mesh — 8 inventions covering Pi field agent hardware, ingest, SSE, and mesh relay to Nucleus" },
                  ].map(p => (
                    <div key={p.fam} className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3">
                      <div className="font-mono text-violet-400 font-bold text-[11px] mb-0.5">{p.fam}</div>
                      <div className="font-mono text-[10px] text-violet-300/70 mb-1">{p.range}</div>
                      <div className="text-[11px] text-muted-foreground leading-snug">{p.desc}</div>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground mt-3 font-mono">
                  All patents submitted 2026-07-07 — stage: submitted. Filing record in ARCHITECTURE.md.
                </p>
              </div>

              {/* Honest posture */}
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-950/20 px-4 py-3">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[11px] text-muted-foreground font-mono leading-relaxed">
                  <span className="text-amber-400 font-bold">HONEST POSTURE:</span> Quantized 4–8B models produce shorter, less citation-dense responses than GPT-5 on the same prompt. GP-RTOS portability is proven on a FreeRTOS POSIX simulator (5/5 PASS). On-target embedded deployment and latency benchmarks on specific Pi hardware variants are partner-owned steps. Model speed figures are reference estimates on Pi 5 8GB with Q4_K_M quantization; actual throughput depends on thermal conditions and concurrent task load.
                </p>
              </div>

              {/* CTAs */}
              <div className="flex flex-wrap gap-3 pb-2">
                <a
                  href="/spiderclaw-local-ai"
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-500/15 border border-violet-500/35 text-violet-300 font-semibold text-sm hover:bg-violet-500/25 transition-all"
                >
                  <BrainCircuit className="w-4 h-4" />
                  SpiderClaw Local AI
                  <ChevronRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="/on-prem-deploy"
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-fuchsia-500/10 border border-fuchsia-500/25 text-fuchsia-300 font-semibold text-sm hover:bg-fuchsia-500/18 transition-all"
                >
                  <Cpu className="w-4 h-4" />
                  On-Prem Deploy Guide
                  <ChevronRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="/pi-telemetry"
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-violet-500/20 text-muted-foreground font-medium text-sm hover:border-violet-500/40 hover:text-violet-300 transition-all"
                >
                  <Globe className="w-4 h-4" />
                  Pi Telemetry Mesh
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
