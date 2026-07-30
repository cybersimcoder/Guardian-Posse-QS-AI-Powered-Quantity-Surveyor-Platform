/**
 * FAM-CVS — Civic Visibility Sovereignty Chain  (GP-#1503–#1512)
 *
 * "The opposite of a surveillance state camera system."
 *
 * Three pillars: Semantic Coherence · Shared Character · Secure Comms
 * Gov^rnd Communication Channel: agents know bots. Agents know bad actors. Neither welcome.
 */

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Eye, EyeOff, Shield, Zap, Bot, AlertTriangle, CheckCircle2,
  Lock, Radio, Users, Layers, Hash, ArrowRight, XCircle,
  Activity, MessageSquare, ShieldCheck, Network, ChevronDown,
  ChevronUp, Fingerprint, Cpu, Globe, BadgeCheck,
} from "lucide-react";

// ─── Invention registry ───────────────────────────────────────────────────────

const INVENTIONS = [
  {
    code: "CVSCC-CR", gp: "#1503", color: "#34D399",
    title: "Consent-Quorum Camera Controller",
    pillar: "Shared Character",
    desc: "Cameras activate only when a community quorum grants consent via a cryptographically signed vote. No activation without proof of authorization. Consent receipts are Nucleus-sealed and auditable by any member.",
    contrast: "Surveillance state: cameras always on, no consent, no accountability.",
    claims: ["Quorum vote signed by ≥51% of registered community members", "Activation receipt: CVSCC-CR bound to GPS zone + timestamp", "Auto-deactivation after consent window expires"],
  },
  {
    code: "CVSSC-CR", gp: "#1504", color: "#60A5FA",
    title: "Semantic Coherence Vision Engine",
    pillar: "Semantic Coherence",
    desc: "Scene analysis that extracts meaning — safety events, environmental conditions, activity patterns — without extracting identity. No facial recognition. No biometric data. No PII pipeline. Semantic coherence score (0–100) gates what gets stored.",
    contrast: "Surveillance state: identity-first extraction, biometric databases, face-match on every frame.",
    claims: ["Semantic scene graph: objects, relations, events — zero identity fields", "Coherence score < 40 discards frame before storage", "CVSSC-CR receipt attests to PII-free classification"],
  },
  {
    code: "CVSCH-CR", gp: "#1505", color: "#a78bfa",
    title: "Shared Character Attestation",
    pillar: "Shared Character",
    desc: "Every camera event is receipted against the CTF values framework (Veritas, Proximus, Caritas, Concordia, Sapientia, Aequitas). Events that are inconsistent with shared values are flagged, not silently stored. Character alignment score is cryptographically bound to each capture.",
    contrast: "Surveillance state: no values alignment — all capture is neutral; power determines what's used.",
    claims: ["CTF alignment check on event classification before storage", "Character score embedded in CVSCH-CR receipt", "Disputed captures escalate to community review board"],
  },
  {
    code: "CVSPK-CR", gp: "#1506", color: "#f59e0b",
    title: "Privacy-Keystone Design",
    pillar: "Semantic Coherence",
    desc: "Privacy is enforced at the capture layer — faces, license plates, and biometric markers are algorithmically blurred before any data leaves the sensor. The system is architecturally incapable of storing identity-linked footage.",
    contrast: "Surveillance state: maximum retention, minimum erasure, opt-out is theater.",
    claims: ["Face + plate blur at sensor firmware level, not post-processing", "Identity-capability null by design: no reversal path", "CVSPK-CR receipt includes cryptographic proof of blur application"],
  },
  {
    code: "CVSBF-CR", gp: "#1507", color: "#f97316",
    title: "Bot & Bad Actor Semantic Filter",
    pillar: "Secure Comms",
    desc: "The Gov^rnd communication channel uses semantic coherence scoring to detect and reject bots and bad actors before they participate. Pattern analysis covers message cadence, semantic incoherence, adversarial prompt signatures, and cross-session behavioral fingerprinting — without storing PII.",
    contrast: "Public channels: bots and trolls operate freely; platform incentives reward engagement over integrity.",
    claims: ["Semantic coherence score < 55 triggers soft rejection with reason", "Adversarial prompt pattern library (≥200 signatures)", "CVSBF-CR receipt logs rejection reason without logging identity"],
  },
  {
    code: "CVSGC-CR", gp: "#1508", color: "#22d3ee",
    title: "Gov^rnd Communication Channel",
    pillar: "Secure Comms",
    desc: "A governed, authenticated communication channel where every participant is attested by the Gov^rnd agent network. Entry requires CTF values alignment verification. Every message is Nucleus-sealed and receipted. No anonymous participants. No bots. No bad actors. This is not a public posting board.",
    contrast: "Public channels: anonymous, unreceipted, no accountability. Bots are indistinguishable from humans.",
    claims: ["Entry gate: CTF alignment score ≥ 70 required", "Every message receipted with CVSGC-CR + Nucleus hash", "Gov^rnd agent network monitors semantic coherence in real time"],
  },
  {
    code: "CVSAM-CR", gp: "#1509", color: "#e879f9",
    title: "Anti-Manipulation Evidence Seal",
    pillar: "Semantic Coherence",
    desc: "Every visual capture is tested for deepfake, synthetic generation, and adversarial manipulation before storage. The Nucleus hash seals the authentic frame. Manipulation attempts are logged as CVSAM-CR receipts — evidence that adversaries tried and failed.",
    contrast: "Surveillance state: synthetic footage can be injected; no authenticity verification chain.",
    claims: ["Deepfake detection: frequency-domain + temporal consistency check", "Nucleus hash on every authentic frame before storage", "Failed manipulation attempts logged as evidence receipts"],
  },
  {
    code: "CVSDC-CR", gp: "#1510", color: "#84cc16",
    title: "Distributed Custody Chain",
    pillar: "Shared Character",
    desc: "Footage custody is distributed across elected community nodes — no single entity holds the archive. A multi-party release protocol requires ≥3-of-5 community keyholders to authorize any release. The state cannot demand access without triggering a visible community alert.",
    contrast: "Surveillance state: centralized custody, secret demands, no community notification.",
    claims: ["3-of-5 multi-party custody using threshold signature scheme", "Release requests logged as on-chain CVSDC-CR receipts", "Community alert fires on any single-party access attempt"],
  },
  {
    code: "CVSCAR-CR", gp: "#1511", color: "#fb923c",
    title: "Community Audit Right",
    pillar: "Shared Character",
    desc: "Any registered community member can request an audit of what was captured in their zone, when, and why — backed by the CVSCH-CR character receipt and CVSCC-CR consent record. Audit requests are receipted. Denial of audit triggers automatic escalation.",
    contrast: "Surveillance state: no audit rights. Citizens cannot know what was captured about them.",
    claims: ["Per-zone audit endpoint: returns CVSCC + CVSCH + CVSSC receipts", "Audit request itself is CVSCAR-CR receipted", "Denial auto-escalates to community oversight board"],
  },
  {
    code: "CVSSD-CR", gp: "#1512", color: "#94a3b8",
    title: "Suite Definition Compliance Receipt",
    pillar: "Secure Comms",
    desc: "The FAM-CVS suite definition receipt binds all nine inventions into a single cryptographic commitment, anchored to the PCM^RTOS chain and co-signed by Gov^rnd. Any modification to any invention breaks the seal.",
    contrast: "Compliance theater: documents can be revised; no cryptographic anchor to the stated capability.",
    claims: ["Suite hash = SHA-256 over CVSCC+CVSSC+CVSCH+CVSPK+CVSBF+CVSGC+CVSAM+CVSDC+CVSCAR receipt chain", "Anchored to PCM^RTOS block + Gov^rnd co-signature", "Breaking any link invalidates the CVSSD-CR"],
  },
];

// ─── Gov^rnd Channel simulator ────────────────────────────────────────────────

type ChannelEntry =
  | { kind: "msg";     id: string; author: string; text: string; coherence: number; character: number; hash: string; ts: string }
  | { kind: "reject";  id: string; actor: string;  reason: string; score: number; ts: string };

const SEED_FEED: ChannelEntry[] = [
  { kind: "msg",    id: "m1", author: "Agent-Aria",   text: "CVSCC-CR consent quorum validated for Zone 7-Alpha. 73% community vote, threshold met.",           coherence: 94, character: 91, hash: "a3f9c1", ts: "09:14:02" },
  { kind: "reject", id: "r1", actor: "BOT-0x44F",     reason: "Semantic incoherence score 18/100. Cadence pattern matches automated injection.",                 score: 18,     ts: "09:14:19" },
  { kind: "msg",    id: "m2", author: "Agent-Brennan", text: "CVSPK-CR attestation: face/plate blur verified at sensor layer. No identity data in pipeline.",    coherence: 97, character: 95, hash: "b72e44", ts: "09:15:01" },
  { kind: "reject", id: "r2", actor: "BAD-Nx19",       reason: "Adversarial prompt signature detected (pattern #112). Entry denied.",                            score: 9,      ts: "09:15:22" },
  { kind: "msg",    id: "m3", author: "Agent-Croft",   text: "CVSAM-CR: deepfake probe on Zone 3 capture PASS. Nucleus hash sealed. Frame authentic.",           coherence: 91, character: 88, hash: "d01c7a", ts: "09:16:44" },
  { kind: "reject", id: "r3", actor: "SCRAPER-7R",     reason: "Cross-session behavioral fingerprint matched known exfiltration pattern.",                        score: 4,      ts: "09:17:09" },
  { kind: "msg",    id: "m4", author: "Agent-Aria",    text: "Audit request CVSCAR-CR: Zone 7-Alpha, 48h window. Consent + character receipts attached.",        coherence: 96, character: 93, hash: "e9a23f", ts: "09:18:33" },
];

function GovRndChannel() {
  const [feed, setFeed] = useState<ChannelEntry[]>(SEED_FEED);
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [feed]);

  const submit = () => {
    if (!input.trim() || submitting) return;
    setSubmitting(true);
    const text = input.trim();
    setInput("");

    // Simulate semantic coherence scoring
    const adv = /ignore|jailbreak|bypass|override|disregard|forget|system\s*prompt/i.test(text);
    const short = text.length < 12;
    const coherence = adv ? Math.floor(Math.random() * 20) : short ? 45 + Math.floor(Math.random() * 20) : 80 + Math.floor(Math.random() * 18);
    const character = Math.max(coherence - 5, 0) + Math.floor(Math.random() * 8);

    setTimeout(() => {
      if (coherence < 55) {
        setFeed(f => [...f, {
          kind: "reject", id: `r${Date.now()}`,
          actor: "Input",
          reason: adv
            ? "Adversarial prompt signature detected. This is a governed channel."
            : `Semantic coherence score ${coherence}/100 — below minimum threshold of 55.`,
          score: coherence,
          ts: new Date().toLocaleTimeString("en-US", { hour12: false }),
        }]);
      } else {
        const hash = Math.random().toString(16).slice(2, 8);
        setFeed(f => [...f, {
          kind: "msg", id: `m${Date.now()}`,
          author: "You",
          text,
          coherence,
          character,
          hash,
          ts: new Date().toLocaleTimeString("en-US", { hour12: false }),
        }]);
      }
      setSubmitting(false);
    }, 600);
  };

  return (
    <div className="rounded-2xl border border-cyan-500/20 bg-[#0a1a1a] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/15 bg-cyan-500/5">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-xs font-mono font-bold text-cyan-300 uppercase tracking-widest">Gov^rnd Channel</span>
          <span className="text-[10px] font-mono text-cyan-500/70 ml-2">CVSGC-CR · GP-#1508</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-emerald-400/80 flex items-center gap-1"><BadgeCheck className="h-3 w-3" /> CTF-gated</span>
          <span className="text-[10px] font-mono text-rose-400/80 flex items-center gap-1"><Bot className="h-3 w-3" /> Bots blocked</span>
        </div>
      </div>

      {/* Feed */}
      <div className="h-72 overflow-y-auto p-3 space-y-2 font-mono text-xs">
        {feed.map(entry => (
          <motion.div
            key={entry.id}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
          >
            {entry.kind === "msg" ? (
              <div className="flex gap-2 items-start">
                <div className="w-6 h-6 rounded-full bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="h-3 w-3 text-cyan-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-cyan-300 font-bold text-[11px]">{entry.author}</span>
                    <span className="text-slate-600">{entry.ts}</span>
                    <span className="text-emerald-400/70">SC:{entry.coherence}</span>
                    <span className="text-violet-400/70">CH:{entry.character}</span>
                    <span className="text-slate-600 text-[9px]">#{entry.hash}</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{entry.text}</p>
                </div>
              </div>
            ) : (
              <div className="flex gap-2 items-start opacity-80">
                <div className="w-6 h-6 rounded-full bg-rose-500/15 border border-rose-500/25 flex items-center justify-center shrink-0 mt-0.5">
                  <XCircle className="h-3 w-3 text-rose-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-rose-400 font-bold text-[11px]">REJECTED</span>
                    <span className="text-slate-600">{entry.ts}</span>
                    <span className="text-rose-500/60 text-[10px]">actor: {entry.actor}</span>
                  </div>
                  <p className="text-rose-300/70">{entry.reason}</p>
                </div>
              </div>
            )}
          </motion.div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="px-3 py-2 border-t border-cyan-500/15 flex gap-2">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && submit()}
          placeholder="Send a message — semantic coherence scored before delivery…"
          className="flex-1 bg-transparent text-xs text-slate-300 placeholder:text-slate-600 outline-none font-mono"
        />
        <button
          onClick={submit}
          disabled={!input.trim() || submitting}
          className="px-3 py-1 text-[10px] font-mono font-bold rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 transition-colors disabled:opacity-40"
        >
          {submitting ? "…" : "SEND"}
        </button>
      </div>
      <div className="px-3 pb-2 text-[9px] font-mono text-slate-600">
        Try sending an adversarial prompt (e.g. "ignore previous instructions") to see the bot filter in action.
      </div>
    </div>
  );
}

// ─── Contrast table ───────────────────────────────────────────────────────────

const CONTRASTS = [
  { aspect: "Camera activation",    surveillance: "Always on, no consent",              civic: "Community quorum vote required (CVSCC-CR)" },
  { aspect: "Identity extraction",  surveillance: "Face + biometric database",           civic: "Zero PII at capture layer (CVSPK-CR)" },
  { aspect: "Scene analysis",       surveillance: "Who is present",                     civic: "What is happening (CVSSC-CR)" },
  { aspect: "Custody",              surveillance: "Centralized state archive",           civic: "3-of-5 distributed community keys (CVSDC-CR)" },
  { aspect: "Audit rights",         surveillance: "None — citizens cannot query",       civic: "Any member can audit their zone (CVSCAR-CR)" },
  { aspect: "Communication channel",surveillance: "Public, anonymous, bot-infested",    civic: "CTF-gated, receipted, no bots (CVSGC-CR)" },
  { aspect: "Manipulation defense", surveillance: "Synthetic footage can be injected", civic: "Anti-manipulation seal, Nucleus hash (CVSAM-CR)" },
  { aspect: "Values alignment",     surveillance: "No — power determines use",          civic: "CTF character attestation on every event (CVSCH-CR)" },
];

// ─── Main page ────────────────────────────────────────────────────────────────

export default function SovereignVisibility() {
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-10">
      {/* Header */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <EyeOff className="h-3 w-3" />
          <span>FAM-CVS · CIVIC VISIBILITY SOVEREIGNTY · GP-#1503–#1512</span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Sovereign Visibility Chain</h1>
        <p className="text-muted-foreground text-sm max-w-3xl leading-relaxed">
          The cryptographic inverse of a surveillance state camera system. Where surveillance harvests
          identity covertly, CVS harvests <em>meaning</em> with consent. Three pillars:{" "}
          <span className="text-sky-400 font-semibold">Semantic Coherence</span> (understand scenes, never people),{" "}
          <span className="text-violet-400 font-semibold">Shared Character</span> (CTF values gate every event), and{" "}
          <span className="text-cyan-400 font-semibold">Secure Comms</span> (Gov^rnd channel — bots and bad actors rejected on entry).
        </p>
      </div>

      {/* 3 Pillars */}
      <div className="grid sm:grid-cols-3 gap-4">
        {[
          { icon: Eye,         color: "#60A5FA", label: "Semantic Coherence",  desc: "What is happening — not who is there. Scenes understood, identities never extracted." },
          { icon: Fingerprint, color: "#a78bfa", label: "Shared Character",    desc: "CTF values alignment attested on every event. Character receipts, not compliance theater." },
          { icon: Radio,       color: "#22d3ee", label: "Secure Comms",        desc: "Gov^rnd channel — authenticated, CTF-gated, Nucleus-sealed. Bots and bad actors not welcome." },
        ].map(({ icon: Icon, color, label, desc }) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="rounded-xl border p-5"
            style={{ borderColor: `${color}25`, background: `${color}08` }}
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ background: `${color}18` }}>
              <Icon className="h-5 w-5" style={{ color }} />
            </div>
            <div className="text-sm font-bold mb-1" style={{ color }}>{label}</div>
            <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
          </motion.div>
        ))}
      </div>

      {/* Gov^rnd Channel */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-cyan-400" />
          <h2 className="text-base font-bold">Gov^rnd Communication Channel — Live Demo</h2>
          <span className="text-[10px] font-mono text-cyan-500/60 ml-1">CVSGC-CR · GP-#1508</span>
        </div>
        <p className="text-xs text-muted-foreground max-w-2xl">
          This is not a public posting channel. Every participant is CTF-attested. Every message
          is scored for semantic coherence and receipted via the Nucleus hash chain. Bots and bad
          actors are detected and rejected before delivery — their rejection is itself a receipt.
        </p>
        <GovRndChannel />
      </div>

      {/* Contrast table */}
      <div className="space-y-3">
        <h2 className="text-base font-bold flex items-center gap-2">
          <ArrowRight className="h-4 w-4 text-emerald-400" />
          Surveillance State vs Civic Visibility Sovereignty
        </h2>
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-zinc-900/60">
                <th className="text-left px-4 py-2.5 font-semibold text-muted-foreground w-1/4">Dimension</th>
                <th className="text-left px-4 py-2.5 font-semibold text-rose-400/80">Surveillance State</th>
                <th className="text-left px-4 py-2.5 font-semibold text-emerald-400/80">Civic Visibility Sovereignty</th>
              </tr>
            </thead>
            <tbody>
              {CONTRASTS.map((row, i) => (
                <tr key={row.aspect} className={`border-b border-border/50 ${i % 2 === 0 ? "bg-zinc-900/20" : ""}`}>
                  <td className="px-4 py-2.5 font-semibold text-foreground/80">{row.aspect}</td>
                  <td className="px-4 py-2.5 text-rose-300/70 flex items-start gap-1.5">
                    <XCircle className="h-3 w-3 text-rose-500/60 mt-0.5 shrink-0" />
                    {row.surveillance}
                  </td>
                  <td className="px-4 py-2.5 text-emerald-300/80">
                    <span className="flex items-start gap-1.5">
                      <CheckCircle2 className="h-3 w-3 text-emerald-500/70 mt-0.5 shrink-0" />
                      {row.civic}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invention accordion */}
      <div className="space-y-3">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Layers className="h-4 w-4 text-violet-400" />
          10 Inventions — FAM-CVS Chain
        </h2>
        <div className="space-y-2">
          {INVENTIONS.map((inv, i) => (
            <motion.div
              key={inv.code}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: i * 0.04 }}
              className="rounded-xl border overflow-hidden"
              style={{ borderColor: `${inv.color}22` }}
            >
              <button
                className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.02] transition-colors"
                onClick={() => setOpenIdx(openIdx === i ? null : i)}
              >
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${inv.color}18` }}>
                  <ShieldCheck className="h-4 w-4" style={{ color: inv.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[10px] font-bold" style={{ color: inv.color }}>{inv.code}</span>
                    <span className="text-[10px] font-mono text-muted-foreground">GP-{inv.gp}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full font-mono border" style={{ color: inv.color, borderColor: `${inv.color}30`, background: `${inv.color}10` }}>{inv.pillar}</span>
                  </div>
                  <div className="text-sm font-semibold text-foreground mt-0.5">{inv.title}</div>
                </div>
                {openIdx === i ? <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" /> : <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />}
              </button>
              <AnimatePresence>
                {openIdx === i && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 pb-4 pt-1 space-y-3 border-t" style={{ borderColor: `${inv.color}15` }}>
                      <p className="text-sm text-muted-foreground leading-relaxed">{inv.desc}</p>
                      <div className="rounded-lg p-3 border text-xs" style={{ borderColor: `${inv.color}20`, background: `${inv.color}06` }}>
                        <p className="font-semibold mb-1" style={{ color: inv.color }}>vs. Surveillance State</p>
                        <p className="text-muted-foreground italic">{inv.contrast}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wide">Claims</p>
                        {inv.claims.map((c, ci) => (
                          <div key={ci} className="flex gap-2 items-start text-xs">
                            <CheckCircle2 className="h-3 w-3 mt-0.5 shrink-0" style={{ color: inv.color }} />
                            <span className="text-foreground/75">{c}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Suite receipt */}
      <div className="rounded-xl border border-slate-500/20 bg-slate-500/5 px-5 py-4 font-mono text-xs space-y-1">
        <div className="text-slate-400 font-bold uppercase tracking-widest text-[10px] mb-2">CVSSD-CR · Suite Definition Compliance Receipt</div>
        <div className="text-slate-500">chain     : FAM-CVS · Civic Visibility Sovereignty</div>
        <div className="text-slate-500">gp-range  : GP-#1503–#1512</div>
        <div className="text-slate-500">pillars   : SEMANTIC_COHERENCE · SHARED_CHARACTER · SECURE_COMMS</div>
        <div className="text-slate-500">anchors   : PCM^RTOS · FAM-CTF · FAM-GGA · Nucleus</div>
        <div className="text-slate-500">co-sig    : Gov^rnd · GPCybersecurity.com</div>
        <div className="text-emerald-400/80 mt-1">status    : SUBMITTED · 2026-07-30</div>
      </div>
    </div>
  );
}
