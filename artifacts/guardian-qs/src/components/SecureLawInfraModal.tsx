/**
 * SecureLawInfraModal.tsx — FAM-SLI Secure Law Infrastructure
 *
 * Nucleus Codec + PCM^RTOS governance applied to the full legal data path.
 * Law is secure not because the application says so — but because the data
 * transport and the inference kernel are both governed and receipt-chained.
 *
 * Patent chain: FAM-SLI GP-#1280–#1287
 *   SLNB-CR · SLRK-CR · SLVC-CR · SLSI-CR · SLAR-CR · SLPQ-CR · SLCC-CR · SLISD-CR
 *
 * Production page: /verified-legal-ai/secure-law-infrastructure
 */

import { AnimatePresence, motion } from "framer-motion";
import { resolveHubUrl } from "@/lib/hubUrl";
import {
  X, Scale, Database, Cpu, Lock, Shield, FileCheck, Key,
  Link2, Layers, ArrowRight, Activity, Timer, GitMerge,
  ExternalLink, AlertTriangle,
} from "lucide-react";

interface Props { open: boolean; onClose: () => void; }

// ── Palette ───────────────────────────────────────────────────────────────────
const DATA      = "#38bdf8"; // sky   — data layer
const KERNEL    = "#a78bfa"; // violet — inference kernel
const TRANSPORT = "#34d399"; // emerald — transport
const CHAIN     = "#00c8a0"; // primary teal — chain layer

// ── Stack layers ──────────────────────────────────────────────────────────────
const STACK = [
  { gp: "GP-#1285", receipt: "SLPQ-CR",  label: "Attorney-Client Channel",   sub: "ML-KEM-768 + Nucleus codec · post-quantum",   color: TRANSPORT },
  { gp: "GP-#1282", receipt: "SLVC-CR",  label: "Legal Evidence Vault",      sub: "Nucleus at-rest compression + sealing",        color: DATA      },
  { gp: "GP-#1280", receipt: "SLNB-CR",  label: "Corpus Ingestion Boundary", sub: "Nucleus codec gate — pre-inference",           color: DATA      },
  { gp: "GP-#1281", receipt: "SLRK-CR",  label: "RTOS Inference Kernel",     sub: "PCM^RTOS bounded task dispatch per step",      color: KERNEL    },
  { gp: "GP-#1283", receipt: "SLSI-CR",  label: "Session Isolation",         sub: "RTOS memory-level boundary — fault receipts",  color: KERNEL    },
  { gp: "GP-#1284", receipt: "SLAR-CR",  label: "Inference Audit Chain",     sub: "Step-linked receipts — externally replayable", color: CHAIN     },
  { gp: "GP-#1286", receipt: "SLCC-CR",  label: "Chain-of-Custody Codec",    sub: "Nucleus handoff sealing intake → delivery",    color: CHAIN     },
  { gp: "GP-#1287", receipt: "SLISD-CR", label: "Sovereign Declaration",     sub: "Merkle root · GOV^RND co-signed",              color: CHAIN     },
];

// ── Prior art gap table ───────────────────────────────────────────────────────
const GAPS = [
  {
    gap: "Application-layer receipt chains",
    without: "Output receipts prove the result was not tampered with after generation. They say nothing about whether the corpus fed into the AI was clean at ingestion.",
    with: "SLNB-CR seals every document at the Nucleus codec boundary before any AI model contact. A tampered corpus produces a receipt mismatch before inference begins.",
    receipt: "SLNB-CR",
    color: DATA,
  },
  {
    gap: "Monolithic inference functions",
    without: "Legal AI treats inference as a single call. No per-step governance, no bounded window, no record of which internal step produced which output fragment.",
    with: "SLRK-CR treats each reasoning step — citation retrieval, good-law check, adversarial probe, calibration, verdict — as a bounded PCM^RTOS task with a hard deadline and a receipt.",
    receipt: "SLRK-CR",
    color: KERNEL,
  },
  {
    gap: "Software-level session isolation",
    without: "Multi-tenant platforms isolate sessions in software. No hardware memory boundary prevents context bleed between clients on the same inference node.",
    with: "SLSI-CR enforces RTOS task-level memory boundaries. Cross-session access triggers a fault receipt — not a silent permit. Privilege is enforced at the kernel level.",
    receipt: "SLSI-CR",
    color: KERNEL,
  },
  {
    gap: "Classical-encryption attorney channels",
    without: "TLS 1.3 protects comms today. It is vulnerable to harvest-now-decrypt-later: nation-states storing encrypted legal traffic for future quantum decryption.",
    with: "SLPQ-CR applies ML-KEM-768 (NIST FIPS 203) with ephemeral session keys. Stored ciphertext cannot be decrypted by a future quantum adversary.",
    receipt: "SLPQ-CR",
    color: TRANSPORT,
  },
];

// ── FAM-SLI chain ─────────────────────────────────────────────────────────────
const SLI_CHAIN = [
  { gp: "GP-#1280", code: "SLNB-CR",  color: DATA,      title: "Secure Law Nucleus Boundary" },
  { gp: "GP-#1281", code: "SLRK-CR",  color: KERNEL,    title: "Secure Law RTOS Inference Kernel" },
  { gp: "GP-#1282", code: "SLVC-CR",  color: DATA,      title: "Secure Law Vault Compression" },
  { gp: "GP-#1283", code: "SLSI-CR",  color: KERNEL,    title: "Secure Law Session Isolation" },
  { gp: "GP-#1284", code: "SLAR-CR",  color: CHAIN,     title: "Secure Law Audit Receipt" },
  { gp: "GP-#1285", code: "SLPQ-CR",  color: TRANSPORT, title: "Secure Law Post-Quantum Channel" },
  { gp: "GP-#1286", code: "SLCC-CR",  color: CHAIN,     title: "Secure Law Chain-of-Custody Codec" },
  { gp: "GP-#1287", code: "SLISD-CR", color: CHAIN,     title: "FAM-SLI Sovereign Declaration" },
];

// ── RTOS policy gates ─────────────────────────────────────────────────────────
const SLI_GATES = [
  { code: "SLNB",  desc: "Document hash sealed at ingestion boundary — pre-inference, not post" },
  { code: "SLRK",  desc: "Each reasoning step is a bounded RTOS task — timeout issues a halt receipt" },
  { code: "SLSI",  desc: "Session memory region enforced at kernel level — cross-session fault receipt" },
  { code: "SLAR",  desc: "Step chain linked — deletion or reordering breaks the transcript verification" },
];

export function SecureLawInfraModal({ open, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="fixed inset-x-0 bottom-0 md:inset-4 z-50 bg-[#080b0d] border border-border/60 rounded-t-2xl md:rounded-2xl overflow-hidden flex flex-col max-h-[96vh]"
            style={{ boxShadow: "0 0 80px 0 rgba(0,200,160,0.07), 0 32px 80px -20px rgba(0,0,0,0.9)" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 bg-[#0a0e12] shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-400/15 border border-emerald-400/30 flex items-center justify-center">
                  <Scale className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base text-white leading-none">
                    <span className="text-emerald-400">Secure Law</span>{" "}
                    <span className="text-cyan-400">Infrastructure</span>
                    <span className="ml-2 text-xs font-mono text-muted-foreground font-normal tracking-widest uppercase">FAM-SLI · GP-#1280–#1287</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                    Nucleus Codec + PCM^RTOS governance · full legal data path · 8 inventions · Filed 2026-07-27
                  </p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-white transition-colors" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">

              {/* Hero thesis */}
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-5">
                <p className="text-sm text-foreground/90 leading-relaxed">
                  <span className="font-bold text-emerald-400">The shift:</span>{" "}
                  Every legal AI platform today secures law at the{" "}
                  <span className="font-bold text-white">application layer</span> — output receipts
                  prove the result was not tampered with after generation. They say nothing about
                  whether the corpus feeding the AI was clean, whether the inference kernel ran each
                  reasoning step in a bounded governed way, or whether the attorney-client channel
                  survives a quantum adversary.{" "}
                  <span className="font-bold text-cyan-400">FAM-SLI drops two levels lower</span> —
                  into the Nucleus codec (data infrastructure) and PCM^RTOS (inference kernel).
                  Law is secure because every byte is codec-sealed, every reasoning step is a bounded
                  RTOS task with a receipt, and every handoff is a link in a cryptographic chain of custody.
                </p>
              </div>

              {/* Stats row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { value: "8",          label: "FAM-SLI inventions — GP-#1280–#1287",              color: "text-emerald-400", border: "border-emerald-400/20", bg: "bg-emerald-400/5" },
                  { value: "4",          label: "Stack layers — data · kernel · transport · chain", color: "text-cyan-400",    border: "border-cyan-400/20",    bg: "bg-cyan-400/5"    },
                  { value: "ML-KEM-768", label: "NIST FIPS 203 key encapsulation on attorney channel", color: "text-violet-400", border: "border-violet-400/20", bg: "bg-violet-400/5" },
                  { value: "<1ms",       label: "RTOS task-bounded inference step — halt on timeout", color: "text-amber-400",  border: "border-amber-400/20",   bg: "bg-amber-400/5"  },
                ].map(s => (
                  <div key={s.value} className={`rounded-xl border p-4 text-center ${s.border} ${s.bg}`}>
                    <div className={`text-xl font-black mb-1 font-mono ${s.color}`}>{s.value}</div>
                    <div className="text-[10px] text-muted-foreground leading-snug">{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Stack diagram */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-emerald-400" />
                  The Secure Law Infrastructure Stack
                </h3>
                <div className="space-y-1.5">
                  {STACK.map((layer, i) => (
                    <div
                      key={layer.gp}
                      className="rounded-lg border px-4 py-2.5 flex items-center gap-4"
                      style={{ borderColor: `${layer.color}25`, background: `${layer.color}06` }}
                    >
                      <div className="font-mono text-[10px] text-muted-foreground/40 w-3 shrink-0 text-right">{STACK.length - i}</div>
                      <div className="flex-1 min-w-0">
                        <div className="font-mono text-sm font-bold leading-none" style={{ color: layer.color }}>{layer.label}</div>
                        <div className="text-[10px] font-mono text-muted-foreground mt-0.5">{layer.sub}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border"
                          style={{ color: layer.color, borderColor: `${layer.color}40`, background: `${layer.color}08` }}>
                          {layer.receipt}
                        </span>
                        <span className="text-[9px] font-mono text-muted-foreground/40">{layer.gp}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] font-mono text-muted-foreground/50 mt-2 leading-relaxed">
                  Stack reads top-to-bottom: attorney channel → evidence vault → corpus boundary → RTOS kernel →
                  session isolation → inference audit chain → chain-of-custody codec → sovereign declaration.
                  SLISD-CR at the base binds all seven roots into one Merkle commitment.
                </p>
              </div>

              {/* PCM^RTOS kernel callout */}
              <div className="rounded-xl border border-violet-400/25 bg-violet-400/5 p-5">
                <div className="flex items-start gap-3">
                  <Timer className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-sm text-violet-400 mb-1">
                      PCM^RTOS on the Legal Inference Kernel — Why Monolithic Inference Cannot Govern Itself
                    </div>
                    <p className="text-xs text-foreground/80 leading-relaxed mb-3">
                      A legal AI platform that treats inference as a single function call cannot prove
                      which internal step produced which output fragment, cannot detect a step that was
                      silently skipped, and cannot bound the execution time of any individual reasoning step.
                      FAM-SLI maps every step — citation retrieval, good-law check, adversarial probe,
                      calibration, verdict binding — to a PCM^RTOS task dispatch. Each task has a bounded
                      window and a hard deadline. If the task does not close in time, it issues a timeout
                      receipt and halts — it never silently continues. The step sequence is a linked receipt
                      chain: a court can replay it against published model hashes.
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {SLI_GATES.map(g => (
                        <div key={g.code} className="rounded-lg border border-violet-400/20 bg-violet-400/8 px-3 py-2 text-center">
                          <div className="text-[11px] font-mono font-bold text-violet-400 mb-1">{g.code}</div>
                          <div className="text-[10px] text-foreground/60 leading-snug">{g.desc}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg border border-amber-400/20 bg-amber-400/5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <p className="text-[10px] text-foreground/60 font-mono leading-relaxed">
                        <span className="text-amber-400 font-bold">HONEST POSTURE:</span>{" "}
                        PCM^RTOS portability proven on FreeRTOS POSIX simulator (5/5 PASS). On-target embedded
                        integration and safety certification are partner-owned deployment steps. All eight
                        FAM-SLI patent applications filed 2026-07-27 — stage: submitted, not granted.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Prior art gap table */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Prior Art Gaps Closed</h3>
                <div className="space-y-1">
                  {GAPS.map(r => (
                    <div key={r.gap} className="border border-border/60 rounded-lg overflow-hidden">
                      <div className="px-4 py-2.5 border-b border-border/60 bg-background flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border"
                          style={{ color: r.color, borderColor: `${r.color}40`, background: `${r.color}08` }}>
                          {r.receipt}
                        </span>
                        <div className="text-[13px] font-mono font-bold text-foreground">{r.gap}</div>
                      </div>
                      <div className="grid grid-cols-2 divide-x divide-border/40">
                        <div className="p-3">
                          <div className="text-[9px] font-mono uppercase tracking-widest text-red-400 mb-1">Without FAM-SLI</div>
                          <p className="text-[12px] font-mono text-muted-foreground leading-relaxed">{r.without}</p>
                        </div>
                        <div className="p-3">
                          <div className="text-[9px] font-mono uppercase tracking-widest mb-1" style={{ color: r.color }}>FAM-SLI resolution</div>
                          <p className="text-[12px] font-mono text-muted-foreground leading-relaxed">{r.with}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* SLISD-CR bridge */}
              <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/5 p-5">
                <div className="flex items-start gap-3">
                  <GitMerge className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-sm text-cyan-400 mb-1">SLISD-CR · Sovereign Declaration · GP-#1287</div>
                    <p className="text-xs text-foreground/80 leading-relaxed mb-3">
                      Issued at deployment initialization, binding the root hashes of all seven preceding
                      FAM-SLI receipts into a single Merkle root, published to the GP relay and GOV^RND co-signed.
                      <code className="block mt-1.5 text-[10px] font-mono text-foreground/50 bg-black/30 rounded px-2 py-1">
                        sliRoot = sha256(slnbRoot ∥ slrkRoot ∥ slvcRoot ∥ slsiRoot ∥ slarRoot ∥ slpqRoot ∥ slccRoot ∥ epoch)
                      </code>
                      A compliance posture assertion backed by a cryptographic commitment — not a configuration flag.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {["SLNB-CR", "SLRK-CR", "SLVC-CR", "SLSI-CR", "SLAR-CR", "SLPQ-CR", "SLCC-CR"].map((r, i) => {
                        const colors = [DATA, KERNEL, DATA, KERNEL, CHAIN, TRANSPORT, CHAIN];
                        return (
                          <span key={r} className="text-[10px] font-mono px-2 py-0.5 rounded-full border"
                            style={{ color: colors[i], borderColor: `${colors[i]}35`, background: `${colors[i]}08` }}>
                            {r}
                          </span>
                        );
                      })}
                      <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40 self-center" />
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-cyan-400/35 bg-cyan-400/8 text-cyan-400 font-bold">SLISD-CR</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* FAM-SLI patent chain */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">FAM-SLI Patent Chain · Filed 2026-07-27</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {SLI_CHAIN.map(p => (
                    <div key={p.gp} className="flex items-start gap-2 px-3 py-2.5 rounded-lg border"
                      style={{ borderColor: `${p.color}20`, background: `${p.color}05` }}>
                      <span className="text-[9px] font-mono w-16 shrink-0 mt-0.5" style={{ color: p.color }}>{p.gp}</span>
                      <div>
                        <div className="text-[10px] font-mono font-bold text-muted-foreground">{p.code}</div>
                        <div className="text-[10px] text-foreground/50 leading-tight">{p.title}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[9px] text-muted-foreground/40 mt-2 font-mono italic">
                  Patent application filed 2026-07-27 · Stage: submitted — not granted.
                  "Patent Pending" requires USPTO filing receipt.
                </p>
              </div>

              {/* CTAs */}
              <div className="flex flex-wrap gap-3 pb-2">
                <a
                  href={resolveHubUrl("/verified-legal-ai/secure-law-infrastructure")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-400/15 border border-emerald-400/35 text-emerald-400 font-bold rounded-lg hover:bg-emerald-400/25 transition-all font-mono text-xs uppercase tracking-widest"
                >
                  <Scale className="w-4 h-4" />
                  Full Invention Disclosure
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={resolveHubUrl("/verified-legal-ai/")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-cyan-400/10 border border-cyan-400/30 text-cyan-400 font-bold rounded-lg hover:bg-cyan-400/20 transition-all font-mono text-xs uppercase tracking-widest"
                >
                  <Activity className="w-4 h-4" />
                  Verified Legal AI
                </a>
                <a
                  href={resolveHubUrl("/guardianposse-grid/gp-rtos")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-400/10 border border-violet-400/30 text-violet-400 font-bold rounded-lg hover:bg-violet-400/20 transition-all font-mono text-xs uppercase tracking-widest"
                >
                  <Cpu className="w-4 h-4" />
                  GP^RTOS
                </a>
                <a
                  href={resolveHubUrl("/guardianposse-grid/nucleus-codec")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-sky-400/10 border border-sky-400/30 text-sky-400 font-bold rounded-lg hover:bg-sky-400/20 transition-all font-mono text-xs uppercase tracking-widest"
                >
                  <Database className="w-4 h-4" />
                  Nucleus Codec
                </a>
              </div>

            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
