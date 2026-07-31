/**
 * GovernanceFlowModal.tsx
 * Full-screen animated simulation of a governed AI decision flowing through
 * every Guardian Posse capability — Input → PCM^RTOS → VeriGate → Governer
 * → SpiderClaw → Evidence → Compliance → Legal → CRTA Seal.
 *
 * "Run Simulation" triggers a live animated packet moving stage-by-stage.
 * Each stage issues its receipt code. The final panel accumulates the chain.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Play, RotateCcw, ChevronRight, CheckCircle2,
  Cpu, Shield, Network, ShieldCheck, Scale, Activity,
  Database, Lock, Zap, FileText, ArrowRight, Radio,
  Layers, GitMerge, Atom, Server, Copy, Check,
} from "lucide-react";

// ─── Stage definitions ────────────────────────────────────────────────────────

interface Stage {
  id: string;
  label: string;
  sub: string;
  receipt: string;
  family: string;
  description: string;
  color: string;
  icon: React.ElementType;
  durationMs: number;
}

const STAGES: Stage[] = [
  {
    id: "input",
    label: "Raw Input",
    sub: "AI inference request",
    receipt: "INPUT-CR",
    family: "Platform",
    description: "AI decision, sensor reading, or trade signal arrives at the gateway. Input hash + timestamp bound to the request.",
    color: "#94A3B8",
    icon: Activity,
    durationMs: 900,
  },
  {
    id: "pcm",
    label: "PCM^RTOS Encoder",
    sub: "Nucleus codec · 82% compression",
    receipt: "NFSC-CR",
    family: "FAM-NCCS",
    description: "Nucleus PCM^RTOS compresses the payload 82%. Codec lock receipt issued — compression ratio, seed hash, and field-server ID all bound.",
    color: "#00E5FF",
    icon: Cpu,
    durationMs: 1100,
  },
  {
    id: "vg-a",
    label: "VeriGate Gate A",
    sub: "7-layer structural check",
    receipt: "VGA-CR",
    family: "FAM-VG2",
    description: "Seven structural layers verified: schema, type, range, dependency, version, signature, and temporal ordering. Gate A passes or the chain halts.",
    color: "#00E5FF",
    icon: Layers,
    durationMs: 1000,
  },
  {
    id: "vg-b",
    label: "VeriGate Gate B",
    sub: "6-layer semantic check",
    receipt: "VGB-CR",
    family: "FAM-VG2",
    description: "Six semantic layers verified: intent coherence, context binding, adversarial pattern check, CRTA replay guard, drift threshold, and provenance assertion.",
    color: "#818CF8",
    icon: Shield,
    durationMs: 1000,
  },
  {
    id: "governer",
    label: "AI Governer",
    sub: "Agent governance attestation",
    receipt: "GGAV-CR",
    family: "FAM-GGA",
    description: "Gov^rnd agent governance chain verifies the AI actor's authorization scope, decision bounds, and chain authority. Agent-watches-agent receipt issued.",
    color: "#F59E0B",
    icon: ShieldCheck,
    durationMs: 1200,
  },
  {
    id: "spiderclaw",
    label: "SpiderClaw Relay",
    sub: "Network enforcement · mTLS relay",
    receipt: "SC2VG-CR",
    family: "FAM-SC2",
    description: "SpiderClaw V2 enforcement node intercepts the relay. mTLS-verified. Unauthorized C2 commands blocked. Relay chain receipt issued before any data leaves the node.",
    color: "#10B981",
    icon: Network,
    durationMs: 900,
  },
  {
    id: "pi-mesh",
    label: "Pi³ Telemetry",
    sub: "Field agent heartbeat · air-gap ready",
    receipt: "PCTHB-CR",
    family: "FAM-PCT",
    description: "Pi field agents receive the governed payload via the sovereign mesh. Each node issues a heartbeat receipt binding its hardware ID, firmware hash, and chain position.",
    color: "#10B981",
    icon: Radio,
    durationMs: 900,
  },
  {
    id: "evidence",
    label: "Evidence Vault",
    sub: "HMAC-keyed audit record",
    receipt: "EVCC-CR",
    family: "FAM-EVC",
    description: "Evidence Collection chain seals the HMAC-keyed audit record. Tamper-evident. The record is bound to the SpiderClaw relay receipt and the Governer attestation.",
    color: "#8B5CF6",
    icon: Database,
    durationMs: 1000,
  },
  {
    id: "compliance",
    label: "Compliance Posture",
    sub: "CMMC L2 · FedRAMP · NERC CIP",
    receipt: "OICDB-CR",
    family: "FAM-OIC",
    description: "OTComply Intelligence Hub updates the compliance posture dashboard. 95.5% CMMC L2 coverage. Relevant controls satisfied by this chain event are auto-marked.",
    color: "#3B82F6",
    icon: FileText,
    durationMs: 1000,
  },
  {
    id: "legal",
    label: "Secure Law Infrastructure",
    sub: "Legal chain · ABA + NIST bundle",
    receipt: "SLNB-CR",
    family: "FAM-SLI",
    description: "Verified Legal AI generates a per-decision regulatory evidence bundle: ABA compliance note, NIST AI RMF mapping, and EU AI Act category assertion — all bound to the chain.",
    color: "#0EA5E9",
    icon: Scale,
    durationMs: 1100,
  },
  {
    id: "seal",
    label: "CRTA Root Seal",
    sub: "Chain-of-custody · tamper-evident",
    receipt: "CRTA-CR",
    family: "PCM^RTOS",
    description: "Cryptographic Root Trust Anchor closes the chain. Every receipt from Input → Legal is Merkle-bound. The CRTA receipt is the single verifiable proof of the entire governed event.",
    color: "#00E5FF",
    icon: Lock,
    durationMs: 1300,
  },
];

type StageStatus = "idle" | "active" | "done";

// ─── Main component ───────────────────────────────────────────────────────────

interface Props { open: boolean; onClose: () => void; autoStart?: boolean }

export function GovernanceFlowModal({ open, onClose, autoStart }: Props) {
  const [statuses, setStatuses] = useState<Record<string, StageStatus>>({});
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [copied, setCopied] = useState(false);
  const timerRefs = useRef<ReturnType<typeof setTimeout>[]>([]);
  const chainPanelRef = useRef<HTMLDivElement>(null);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [open, onClose]);

  // Auto-start when opened via ?sim=1
  useEffect(() => {
    if (open && autoStart) {
      // Small delay so the modal can finish mounting/animating
      const t = setTimeout(() => runSim(), 300);
      return () => clearTimeout(t);
    }
  // runSim is stable (wrapped in useCallback with no deps that change)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, autoStart]);

  // Reset all state on close (clear timers + stop any in-progress run)
  useEffect(() => {
    if (!open) {
      timerRefs.current.forEach(clearTimeout);
      timerRefs.current = [];
      setStatuses({});
      setRunning(false);
      setDone(false);
      setActiveIdx(-1);
      setCopied(false);
    }
  }, [open]);

  const reset = useCallback(() => {
    timerRefs.current.forEach(clearTimeout);
    timerRefs.current = [];
    setStatuses({});
    setRunning(false);
    setDone(false);
    setActiveIdx(-1);
  }, []);

  const runSim = useCallback(() => {
    reset();
    setRunning(true);

    let elapsed = 0;
    STAGES.forEach((stage, i) => {
      // Activate stage
      const t1 = setTimeout(() => {
        setActiveIdx(i);
        setStatuses(s => ({ ...s, [stage.id]: "active" }));
      }, elapsed);
      timerRefs.current.push(t1);

      elapsed += stage.durationMs;

      // Complete stage
      const t2 = setTimeout(() => {
        setStatuses(s => ({ ...s, [stage.id]: "done" }));
        if (chainPanelRef.current) {
          chainPanelRef.current.scrollTop = chainPanelRef.current.scrollHeight;
        }
      }, elapsed);
      timerRefs.current.push(t2);

      elapsed += 200; // brief pause between stages
    });

    // Finish
    const tDone = setTimeout(() => {
      setRunning(false);
      setDone(true);
      setActiveIdx(-1);
    }, elapsed + 200);
    timerRefs.current.push(tDone);
  }, [reset]);

  const doneStages = STAGES.filter(s => statuses[s.id] === "done");

  if (!open) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex flex-col bg-background/97 backdrop-blur-sm overflow-hidden"
          style={{ background: "rgba(5,15,30,0.97)" }}
        >
          {/* ── Header ── */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-border/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                <GitMerge className="w-4 h-4 text-primary" />
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-primary">
                  Guardian Posse™ · End-to-End Governance
                </div>
                <h2 className="text-lg font-bold text-foreground leading-tight">
                  Governance Flow Simulator
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {!running && done && (
                <button
                  onClick={() => {
                    const url = new URL(window.location.href);
                    url.searchParams.set("sim", "1");
                    navigator.clipboard.writeText(url.toString()).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    });
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all border border-primary/40 hover:border-primary/70"
                  style={{ background: "rgba(0,229,255,0.07)", color: "#00E5FF" }}
                  title="Copy shareable link"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied!" : "Copy share link"}
                </button>
              )}
              {!running && (
                <button
                  onClick={done ? reset : runSim}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all"
                  style={{
                    background: done
                      ? "rgba(255,255,255,0.08)"
                      : "linear-gradient(135deg,#0ea5e9,#00E5FF)",
                    color: done ? "rgba(255,255,255,0.7)" : "#071929",
                  }}
                >
                  {done ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {done ? "Run Again" : "Run Simulation"}
                </button>
              )}
              {running && (
                <div className="flex items-center gap-2 px-4 py-2 rounded-lg border border-primary/30 text-xs font-mono text-primary">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  Simulating…
                </div>
              )}
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-white/8 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ── Body ── */}
          <div className="flex-1 overflow-hidden flex flex-col lg:flex-row gap-0 min-h-0">

            {/* Left: Pipeline stages */}
            <div className="flex-1 overflow-y-auto px-4 md:px-6 py-5 min-h-0">
              {!running && !done && (
                <div className="flex flex-col items-center justify-center py-10 gap-4 text-center">
                  <div className="w-16 h-16 rounded-full border border-primary/25 bg-primary/8 flex items-center justify-center">
                    <Play className="w-7 h-7 text-primary" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-foreground mb-1">
                      Watch a governed AI decision flow live
                    </p>
                    <p className="text-sm text-muted-foreground max-w-md">
                      11 stages. 11 cryptographic receipts. One tamper-evident chain.
                      Every Guardian Posse capability in sequence — from raw input to CRTA root seal.
                    </p>
                  </div>
                  <button
                    onClick={runSim}
                    className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold"
                    style={{ background: "linear-gradient(135deg,#0ea5e9,#00E5FF)", color: "#071929" }}
                  >
                    <Play className="w-4 h-4" />
                    Start Governance Simulation
                  </button>
                </div>
              )}

              {(running || done) && (
                <div className="space-y-2 max-w-3xl mx-auto">
                  {STAGES.map((stage, i) => {
                    const status = statuses[stage.id] ?? "idle";
                    const isActive = status === "active";
                    const isDone = status === "done";
                    const isIdle = status === "idle";
                    const Icon = stage.icon;

                    return (
                      <motion.div
                        key={stage.id}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{
                          opacity: isIdle ? 0.35 : 1,
                          x: 0,
                        }}
                        transition={{ duration: 0.3, delay: i * 0.03 }}
                        className="rounded-xl border transition-all duration-300 p-3"
                        style={{
                          borderColor: isActive
                            ? stage.color
                            : isDone
                            ? `${stage.color}40`
                            : "rgba(255,255,255,0.07)",
                          backgroundColor: isActive
                            ? `${stage.color}12`
                            : isDone
                            ? `${stage.color}06`
                            : "transparent",
                          boxShadow: isActive
                            ? `0 0 20px ${stage.color}25`
                            : undefined,
                        }}
                      >
                        <div className="flex items-center gap-3">
                          {/* Status icon */}
                          <div
                            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all duration-300"
                            style={{
                              backgroundColor: isActive || isDone
                                ? `${stage.color}20`
                                : "rgba(255,255,255,0.04)",
                              borderWidth: 1,
                              borderStyle: "solid",
                              borderColor: isActive || isDone
                                ? stage.color
                                : "rgba(255,255,255,0.10)",
                            }}
                          >
                            {isDone ? (
                              <CheckCircle2
                                className="w-4 h-4"
                                style={{ color: stage.color }}
                              />
                            ) : isActive ? (
                              <motion.div
                                animate={{ scale: [1, 1.15, 1] }}
                                transition={{ duration: 0.6, repeat: Infinity }}
                              >
                                <Icon
                                  className="w-4 h-4"
                                  style={{ color: stage.color }}
                                />
                              </motion.div>
                            ) : (
                              <Icon className="w-4 h-4 text-muted-foreground/30" />
                            )}
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="text-sm font-semibold transition-colors duration-300"
                                style={{
                                  color: isActive || isDone
                                    ? "#ffffff"
                                    : "rgba(255,255,255,0.35)",
                                }}
                              >
                                {stage.label}
                              </span>
                              <span
                                className="text-[10px] font-mono px-1.5 py-0.5 rounded border transition-all duration-300"
                                style={{
                                  color: isActive || isDone
                                    ? stage.color
                                    : "rgba(255,255,255,0.15)",
                                  borderColor: isActive || isDone
                                    ? `${stage.color}40`
                                    : "rgba(255,255,255,0.08)",
                                  backgroundColor: isActive || isDone
                                    ? `${stage.color}10`
                                    : "transparent",
                                }}
                              >
                                {stage.family}
                              </span>
                              {(isActive || isDone) && (
                                <motion.span
                                  initial={{ opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                                  style={{
                                    color: "#071929",
                                    backgroundColor: stage.color,
                                  }}
                                >
                                  {stage.receipt}
                                </motion.span>
                              )}
                            </div>
                            {(isActive || isDone) && (
                              <motion.p
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                transition={{ duration: 0.3 }}
                                className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed"
                              >
                                {stage.description}
                              </motion.p>
                            )}
                            {isIdle && (
                              <p className="text-[10px] text-muted-foreground/30">{stage.sub}</p>
                            )}
                          </div>

                          {/* Progress indicator */}
                          {isActive && (
                            <motion.div
                              animate={{ opacity: [0.4, 1, 0.4] }}
                              transition={{ duration: 0.8, repeat: Infinity }}
                              className="shrink-0 flex gap-0.5"
                            >
                              {[0, 1, 2].map(d => (
                                <motion.span
                                  key={d}
                                  animate={{ scaleY: [0.4, 1, 0.4] }}
                                  transition={{ duration: 0.8, delay: d * 0.15, repeat: Infinity }}
                                  className="w-0.5 h-3 rounded-full"
                                  style={{ backgroundColor: stage.color }}
                                />
                              ))}
                            </motion.div>
                          )}
                          {isDone && (
                            <ArrowRight
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: stage.color, opacity: 0.5 }}
                            />
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Chain receipt panel */}
            <div className="lg:w-80 xl:w-96 border-t lg:border-t-0 lg:border-l border-border/30 flex flex-col shrink-0 min-h-0">
              <div className="px-4 py-3 border-b border-border/30 shrink-0">
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">
                  Chain Receipt — Live
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground">
                    {doneStages.length} / {STAGES.length} receipts issued
                  </span>
                  {running && (
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  )}
                </div>
                {/* Progress bar */}
                <div className="mt-2 h-1 rounded-full bg-white/6 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: "linear-gradient(90deg,#0ea5e9,#00E5FF)" }}
                    animate={{ width: `${(doneStages.length / STAGES.length) * 100}%` }}
                    transition={{ duration: 0.4 }}
                  />
                </div>
              </div>

              {/* Receipt list */}
              <div
                ref={chainPanelRef}
                className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5 min-h-0"
              >
                <AnimatePresence>
                  {doneStages.map((stage, i) => (
                    <motion.div
                      key={stage.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="flex items-center gap-2 p-2 rounded-lg"
                      style={{ backgroundColor: `${stage.color}08`, border: `1px solid ${stage.color}18` }}
                    >
                      <span className="text-[9px] font-mono text-muted-foreground/40 w-5 shrink-0 tabular-nums">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span
                        className="text-[10px] font-mono font-bold shrink-0"
                        style={{ color: stage.color }}
                      >
                        {stage.receipt}
                      </span>
                      <span className="text-[9px] text-muted-foreground/60 truncate flex-1">
                        {stage.label}
                      </span>
                      <CheckCircle2
                        className="w-3 h-3 shrink-0"
                        style={{ color: stage.color, opacity: 0.7 }}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>

                {doneStages.length === 0 && !running && (
                  <div className="text-center py-8 text-muted-foreground/30 text-xs font-mono">
                    Receipts will appear here
                  </div>
                )}
              </div>

              {/* Final CRTA seal */}
              {done && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="mx-4 mb-4 rounded-xl border border-primary/35 bg-primary/8 p-4 shrink-0"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Lock className="w-4 h-4 text-primary" />
                    <span className="text-xs font-bold text-primary">CRTA Chain Sealed</span>
                  </div>
                  <div className="space-y-1 mb-3">
                    {[
                      { label: "Receipts bound", value: `${STAGES.length} / ${STAGES.length}` },
                      { label: "Chain integrity", value: "Merkle-verified" },
                      { label: "Tamper-evident", value: "HMAC-SHA256" },
                      { label: "Audit trail", value: "Legally defensible" },
                    ].map(({ label, value }) => (
                      <div key={label} className="flex justify-between text-[10px]">
                        <span className="text-muted-foreground font-mono">{label}</span>
                        <span className="text-primary font-mono font-semibold">{value}</span>
                      </div>
                    ))}
                  </div>
                  <div className="text-[9px] font-mono text-muted-foreground/40 border-t border-border/30 pt-2 leading-relaxed">
                    "Can you prove what your AI did?" — Yes.
                    This chain is the answer.
                  </div>
                </motion.div>
              )}
            </div>
          </div>

          {/* ── Footer ── */}
          <div className="px-6 py-3 border-t border-border/30 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-4 flex-wrap">
              {[
                { color: "#00E5FF", label: "PCM^RTOS · VeriGate" },
                { color: "#10B981", label: "SpiderClaw · Pi Mesh" },
                { color: "#8B5CF6", label: "Evidence · Compliance" },
                { color: "#0EA5E9", label: "Legal AI · CRTA Seal" },
              ].map(({ color, label }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
                  <span className="text-[9px] font-mono text-muted-foreground/50">{label}</span>
                </div>
              ))}
            </div>
            <div className="text-[9px] font-mono text-muted-foreground/30">
              Guardian Posse™ · {STAGES.length} capability stages · CRTA-anchored
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
