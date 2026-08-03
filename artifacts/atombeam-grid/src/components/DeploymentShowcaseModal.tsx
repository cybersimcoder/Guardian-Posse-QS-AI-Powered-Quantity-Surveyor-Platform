// DeploymentShowcaseModal.tsx
// Two-tab modal: Capability overview + Pi deployment guide
// Used by every showcase card on the landing page

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Cpu, Shield, Eye, Radio, Film, Zap,
  ShieldCheck, Terminal, ArrowRight, Copy, Check,
  Download, ExternalLink,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL ?? "/";

export interface ShowcaseCard {
  id: string;
  title: string;
  tagline: string;
  desc: string;
  color: string;
  icon: "cpu" | "shield" | "eye" | "radio" | "film" | "zap";
  metrics: [string, string, string];
  points: [string, string, string];
  piSteps: [string, string, string];
  piCommand: string;
  links: { label: string; href: string; external?: boolean }[];
}

// ── Icon map ──────────────────────────────────────────────────────────────────
const ICON_MAP = {
  cpu:    Cpu,
  shield: Shield,
  eye:    Eye,
  radio:  Radio,
  film:   Film,
  zap:    Zap,
};

// ── Animated hero flow SVG (generic — color themed) ───────────────────────────
function HeroFlowSvg({ color }: { color: string }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 200);
    return () => clearInterval(t);
  }, []);

  function djb2(s: string) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return h >>> 0;
  }

  const inputNodes = [16, 27, 38].map((y, i) => ({
    y,
    active: djb2(`in-${i}-${Math.floor(tick / 14)}`) % 3 !== 0,
    pulse: ((tick * 0.7 + i * 18) % 100) / 100,
  }));

  const outputNodes = [16, 27, 38].map((y, i) => ({
    y,
    active: djb2(`out-${i}-${Math.floor(tick / 10)}`) % 4 !== 0,
  }));

  const flowDots = [0, 1, 2, 3, 4].map(i => {
    const phase = ((tick * 0.5 + i * 20) % 100) / 100;
    const lane = [16, 21.5, 27, 32.5, 38][i];
    return { x: 15 + phase * 70, y: lane, opacity: Math.sin(phase * Math.PI) };
  });

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 100 55" preserveAspectRatio="none">
        {/* Grid lines */}
        {[25, 50, 75].map(x => (
          <line key={x} x1={x} y1="5" x2={x} y2="50" stroke={color} strokeWidth="0.07" opacity="0.2" />
        ))}

        {/* Input nodes */}
        {inputNodes.map((n, i) => (
          <g key={i}>
            <circle cx="12" cy={n.y} r="2.5" fill={color}
              fillOpacity={n.active ? 0.2 : 0.05} stroke={color} strokeWidth="0.4" opacity={n.active ? 0.9 : 0.3} />
            {n.active && (
              <circle cx="12" cy={n.y} r={2.5 + n.pulse * 3} fill="none"
                stroke={color} strokeWidth="0.25" opacity={0.4 * (1 - n.pulse)} />
            )}
            <line x1="14.5" y1={n.y} x2="40" y2="27"
              stroke={color} strokeWidth="0.2" opacity={n.active ? 0.3 : 0.1} />
          </g>
        ))}

        {/* Core processor */}
        <circle cx="50" cy="27" r="8" fill={color} fillOpacity="0.08"
          stroke={color} strokeWidth="0.6" opacity="0.7" />
        <circle cx="50" cy="27" r="5" fill={color} fillOpacity="0.12"
          stroke={color} strokeWidth="0.4" opacity="0.5" />
        {/* Spinning ring */}
        {[0, 60, 120, 180, 240, 300].map((deg, i) => {
          const rad = (deg + tick * 2) * Math.PI / 180;
          return (
            <circle key={i}
              cx={50 + Math.cos(rad) * 6.5}
              cy={27 + Math.sin(rad) * 6.5}
              r="0.7" fill={color} opacity={0.3 + (i % 2) * 0.2} />
          );
        })}
        <text x="50" y="27.8" textAnchor="middle" fontSize="3.5"
          fill={color} opacity="0.9" fontWeight="bold" fontFamily="monospace">GP</text>

        {/* Output nodes */}
        {outputNodes.map((n, i) => (
          <g key={i}>
            <line x1="60" y1="27" x2="85.5" y2={n.y}
              stroke={color} strokeWidth="0.2" opacity={n.active ? 0.3 : 0.1} />
            <rect x="86" y={n.y - 3} width="10" height="6" rx="0.6"
              fill={color} fillOpacity={n.active ? 0.12 : 0.03}
              stroke={color} strokeWidth="0.35" opacity={n.active ? 0.9 : 0.3} />
            <text x="91" y={n.y + 0.6} textAnchor="middle" fontSize="1.8"
              fill={color} opacity={n.active ? 0.8 : 0.3} fontFamily="monospace">CR</text>
          </g>
        ))}

        {/* Flow dots */}
        {flowDots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r="0.8"
            fill={color} opacity={d.opacity * 0.7} />
        ))}

        <text x="50" y="51" textAnchor="middle" fontSize="2"
          fill={color} opacity="0.3" fontFamily="monospace">
          SOVEREIGN · CHAIN-PROVABLE · RECEIPT-ROOTED
        </text>
      </svg>

      {/* Pulse rings */}
      {[0, 1].map(n => (
        <motion.div key={n} className="absolute rounded-full pointer-events-none"
          style={{ top: "45%", left: "50%", transform: "translate(-50%,-50%)",
            border: `1px solid ${color}18` }}
          animate={{ width: ["20px", "600px"], height: ["20px", "600px"], opacity: [0.5, 0] }}
          transition={{ duration: 5, repeat: Infinity, delay: n * 2.5, ease: "linear" }} />
      ))}
    </div>
  );
}

// ── Pi board SVG ──────────────────────────────────────────────────────────────
function PiBoardSvg({ color, steps, activeStep }: { color: string; steps: [string,string,string]; activeStep: number }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 120);
    return () => clearInterval(t);
  }, []);

  return (
    <svg className="w-full opacity-70" viewBox="0 0 100 55" style={{ maxHeight: 180 }}>
      {/* Board outline */}
      <rect x="5" y="5" width="60" height="40" rx="1.5"
        fill={color} fillOpacity="0.04" stroke={color} strokeWidth="0.4" />
      {/* GPIO pins */}
      {[0,1,2,3,4,5,6,7].map(i => (
        <rect key={i} x="3" y={8 + i * 4.2} width="2.5" height="2" rx="0.2"
          fill={color} fillOpacity={activeStep >= 0 ? 0.7 : 0.3} />
      ))}
      {/* CPU */}
      <rect x="15" y="13" width="16" height="16" rx="0.8"
        fill={color} fillOpacity="0.1" stroke={color} strokeWidth="0.5" />
      <text x="23" y="22" textAnchor="middle" fontSize="3"
        fill={color} opacity="0.9" fontWeight="bold">Pi</text>
      <text x="23" y="26" textAnchor="middle" fontSize="1.8"
        fill={color} opacity="0.55" fontFamily="monospace">GP</text>
      {/* Activity LEDs */}
      {[0,1,2].map(i => (
        <circle key={i} cx={37 + i * 5} cy="11" r="1.2"
          fill={i <= activeStep ? color : "#334155"}
          opacity={i <= activeStep ? 0.9 : 0.3} />
      ))}
      {/* Network port */}
      <rect x="50" y="24" width="12" height="7" rx="0.5"
        fill={color} fillOpacity="0.06" stroke={color} strokeWidth="0.3" />
      <text x="56" y="28.5" textAnchor="middle" fontSize="2"
        fill={color} opacity="0.6" fontFamily="monospace">ETH</text>
      {/* USB */}
      {[0,1].map(i => (
        <rect key={i} x={50} y={34 + i * 4.5} width="12" height="3" rx="0.3"
          fill={color} fillOpacity="0.06" stroke={color} strokeWidth="0.25" />
      ))}
      {/* SD card */}
      <rect x="10" y="43" width="8" height="3" rx="0.3"
        fill={color} fillOpacity={activeStep >= 0 ? 0.3 : 0.1}
        stroke={color} strokeWidth="0.3" />
      <text x="14" y="45.2" textAnchor="middle" fontSize="1.5"
        fill={color} opacity="0.7" fontFamily="monospace">SD</text>

      {/* Step indicators */}
      {steps.map((step, i) => (
        <g key={i}>
          <circle cx={75 + 0} cy={12 + i * 14} r="4"
            fill={i <= activeStep ? color : "transparent"}
            fillOpacity="0.15" stroke={color} strokeWidth="0.4"
            opacity={i <= activeStep ? 1 : 0.35} />
          <text x={75} y={12.8 + i * 14} textAnchor="middle" fontSize="3.5"
            fill={color} opacity={i <= activeStep ? 0.9 : 0.35} fontWeight="bold">{i + 1}</text>
          <text x={82} y={12.8 + i * 14} fontSize="2.2"
            fill={color} opacity={i <= activeStep ? 0.75 : 0.3}
            fontFamily="sans-serif">{step.slice(0, 18)}{step.length > 18 ? "…" : ""}</text>
        </g>
      ))}
    </svg>
  );
}

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyButton({ text, color }: { text: string; color: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono transition-all"
      style={{ borderColor: `${color}40`, color: copied ? color : "#6b7280",
        background: copied ? `${color}12` : "transparent" }}
    >
      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      {copied ? "copied" : "copy"}
    </button>
  );
}

// ── Modal ─────────────────────────────────────────────────────────────────────
interface Props { card: ShowcaseCard; onClose: () => void; }

export default function DeploymentShowcaseModal({ card, onClose }: Props) {
  const [tab, setTab] = useState<"capability" | "pi">("capability");
  const [piStep, setPiStep] = useState(0);
  const Icon = ICON_MAP[card.icon];

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  // Auto-advance Pi steps
  useEffect(() => {
    if (tab !== "pi") { setPiStep(0); return; }
    if (piStep >= 2) return;
    const t = setTimeout(() => setPiStep(s => Math.min(s + 1, 2)), 1400);
    return () => clearTimeout(t);
  }, [tab, piStep]);

  return (
    <motion.div className="fixed inset-0 z-[100] flex flex-col overflow-hidden"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}>
      <div className="absolute inset-0 bg-background/96 backdrop-blur-xl" onClick={onClose} />

      <motion.div className="relative z-10 flex flex-col w-full h-full overflow-hidden"
        initial={{ scale: 0.97, y: 18 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, y: 18 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>

        {/* ── Hero ── */}
        <div className="relative flex-shrink-0 overflow-hidden" style={{ minHeight: 260 }}>
          <HeroFlowSvg color={card.color} />

          <button onClick={onClose}
            className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-full border border-border/40 bg-background/80 text-muted-foreground hover:text-foreground transition-colors backdrop-blur-sm">
            <X className="w-4 h-4" />
          </button>

          <div className="relative z-10 flex flex-col items-center text-center px-6 pt-10 pb-8">
            {/* Badge */}
            <div className="inline-flex items-center gap-2 mb-4 rounded-full border px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest"
              style={{ borderColor: `${card.color}44`, background: `${card.color}0A`, color: card.color }}>
              <Icon className="w-3.5 h-3.5" />
              Guardian Posse™ · Deployment Showcase
            </div>

            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-2">
              <span style={{ color: card.color }}>{card.title}</span>
            </h1>
            <p className="text-base font-mono font-bold uppercase tracking-widest mb-3"
              style={{ color: `${card.color}99` }}>
              {card.tagline}
            </p>
            <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed mb-4">
              {card.desc}
            </p>

            {/* Metric pills */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {card.metrics.map(m => (
                <span key={m} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border"
                  style={{ color: card.color, borderColor: `${card.color}35`, background: `${card.color}09` }}>
                  <ShieldCheck className="w-3 h-3" />{m}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Tabs ── */}
        <div className="flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-background/92 backdrop-blur-sm border-b border-border/30 flex px-4">
            {(["capability", "pi"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-5 py-3 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${tab === t ? "border-b-[var(--tab-color)] text-[var(--tab-color)]" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                style={{ "--tab-color": card.color } as React.CSSProperties}>
                {t === "capability" ? "Capability" : "Pi Deployment"}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            {tab === "capability" && (
              <motion.div key="cap" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}
                className="max-w-4xl mx-auto px-4 py-8 space-y-6">

                {/* 3 key points */}
                <div className="space-y-3">
                  {card.points.map((point, i) => (
                    <div key={i} className="flex gap-3 rounded-xl border border-border/30 bg-card/30 p-4">
                      <div className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-xs font-black"
                        style={{ background: `${card.color}18`, color: card.color }}>{i + 1}</div>
                      <p className="text-sm text-foreground/80 leading-relaxed">{point}</p>
                    </div>
                  ))}
                </div>

                {/* White-label note */}
                <div className="rounded-xl border border-border/20 bg-muted/10 p-4">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-widest mb-1"
                    style={{ color: card.color }}>White Label Ready</div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Deploy under your brand. No Guardian Posse branding visible to end users. Your logo, your domain, your name — sovereignty infrastructure running underneath.
                  </p>
                </div>

                {/* Live tool links */}
                <div className="flex flex-wrap gap-3">
                  {card.links.map(link => (
                    <a key={link.label}
                      href={link.external ? link.href : `${BASE}${link.href}`}
                      target={link.external ? "_blank" : undefined}
                      rel={link.external ? "noreferrer" : undefined}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-mono font-bold transition-all hover:scale-[1.02]"
                      style={{ borderColor: `${card.color}45`, color: card.color,
                        background: `${card.color}0A` }}>
                      {link.label}
                      {link.external ? <ExternalLink className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                    </a>
                  ))}
                </div>
              </motion.div>
            )}

            {tab === "pi" && (
              <motion.div key="pi" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}
                className="max-w-4xl mx-auto px-4 py-8 space-y-6">

                {/* Pi board + steps */}
                <div className="grid sm:grid-cols-2 gap-5 items-start">
                  <div className="rounded-xl border border-border/20 bg-card/20 p-4">
                    <div className="text-[11px] font-mono font-bold uppercase tracking-widest mb-3"
                      style={{ color: card.color }}>Raspberry Pi Deployment</div>
                    <PiBoardSvg color={card.color} steps={card.piSteps} activeStep={piStep} />
                  </div>

                  <div className="space-y-3">
                    {card.piSteps.map((step, i) => (
                      <motion.div key={i}
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: i <= piStep ? 1 : 0.35, x: 0 }}
                        transition={{ delay: i * 0.15, duration: 0.25 }}
                        className="flex gap-3 rounded-lg border p-3 transition-all"
                        style={{
                          borderColor: i <= piStep ? `${card.color}40` : "rgba(255,255,255,0.06)",
                          background: i <= piStep ? `${card.color}07` : "transparent",
                        }}>
                        <div className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-black"
                          style={{ background: i <= piStep ? `${card.color}25` : "rgba(255,255,255,0.05)",
                            color: i <= piStep ? card.color : "#6b7280" }}>
                          {i + 1}
                        </div>
                        <p className="text-sm leading-snug"
                          style={{ color: i <= piStep ? undefined : "#6b7280" }}>{step}</p>
                      </motion.div>
                    ))}
                  </div>
                </div>

                {/* Command block */}
                <div className="rounded-xl border border-border/25 bg-black/30 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2 border-b border-border/20">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-3.5 h-3.5" style={{ color: card.color }} />
                      <span className="text-[11px] font-mono font-bold uppercase tracking-widest"
                        style={{ color: card.color }}>One-line install</span>
                    </div>
                    <CopyButton text={card.piCommand} color={card.color} />
                  </div>
                  <div className="px-4 py-3">
                    <code className="text-sm font-mono break-all" style={{ color: card.color }}>
                      {card.piCommand}
                    </code>
                  </div>
                </div>

                {/* Hardware note */}
                <div className="rounded-lg border border-border/20 bg-muted/10 px-4 py-3 text-xs text-muted-foreground leading-relaxed">
                  <span className="font-mono font-bold" style={{ color: card.color }}>Works on: </span>
                  Raspberry Pi 4B · Pi 5 · Pi Zero 2W · any ARM64 Linux · x86_64 edge node. Minimum 2 GB RAM. No cloud required. Air-gap ready.
                </div>

                {/* Links */}
                <div className="flex flex-wrap gap-3">
                  {card.links.map(link => (
                    <a key={link.label}
                      href={link.external ? link.href : `${BASE}${link.href}`}
                      target={link.external ? "_blank" : undefined}
                      rel={link.external ? "noreferrer" : undefined}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-mono font-bold transition-all hover:scale-[1.02]"
                      style={{ borderColor: `${card.color}45`, color: card.color,
                        background: `${card.color}0A` }}>
                      {link.label} <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}
