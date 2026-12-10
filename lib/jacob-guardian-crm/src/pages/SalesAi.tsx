// SalesAi.tsx — GP Sales AI · CMMC Level 1 Governed Sales Intelligence
// CUI data · Zapier ingestion → GP Relay → Local AI → VeriGate receipt chain

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera, Mic, FileText, Shield, Brain, ShieldCheck,
  Zap, ArrowRight, Check, Lock, HardDrive, Building2,
  Radio, CheckCheck, Star, Package, ChevronRight,
  Wifi, AlertCircle, Hash, Clock, User, Phone,
  DollarSign, MapPin, X as XIcon, MessageSquare, Layers,
} from "lucide-react";
import { Link } from "wouter";
import { SalesEnclaveIntake } from "@/components/cui/EnclaveOperations";
import ContactJourney from "@/components/ContactJourney";
import LiveSalesExample from "@/components/LiveSalesExample";
import GovernedSalesAi from "@/components/GovernedSalesAi";

// ── Helpers ───────────────────────────────────────────────────────────────────
function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function shortHash(seed: string): string {
  const a = djb2(seed).toString(16).padStart(8, "0");
  const b = djb2(seed + "|cui").toString(16).slice(0, 6);
  return `${a}${b}…${djb2(seed + "z").toString(16).slice(-4)}`;
}

// ── Types ─────────────────────────────────────────────────────────────────────
interface ExtractedEntity { type: string; value: string; icon: typeof User }
interface RelayEvent { label: string; detail: string; done: boolean; color: string }

// ── Entity extractor (client-side, no AI call) ────────────────────────────────
function extractEntities(text: string): ExtractedEntity[] {
  const entities: ExtractedEntity[] = [];
  const phoneMatch = text.match(/\b(\+?1?\s*[-.]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})\b/);
  if (phoneMatch) entities.push({ type: "Phone", value: phoneMatch[1], icon: Phone });
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) entities.push({ type: "Email", value: emailMatch[0], icon: User });
  const dollarMatch = text.match(/\$[\d,]+(?:\.\d{2})?(?:[Kk]|M)?|\b\d+[Kk]\b|\b\d+\s*(?:thousand|million)\b/i);
  if (dollarMatch) entities.push({ type: "Deal Value", value: dollarMatch[0], icon: DollarSign });
  const nameMatch = text.match(/\b([A-Z][a-z]+ [A-Z][a-z]+)\b/);
  if (nameMatch) entities.push({ type: "Contact", value: nameMatch[1], icon: User });
  const cityMatch = text.match(/\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?,\s*[A-Z]{2})\b/);
  if (cityMatch) entities.push({ type: "Location", value: cityMatch[1], icon: MapPin });
  const dateMatch = text.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:,?\s*\d{4})?|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/i);
  if (dateMatch) entities.push({ type: "Date", value: dateMatch[0], icon: Clock });
  return entities;
}

// ── Step-by-step relay simulation ─────────────────────────────────────────────
const RELAY_STEPS: Omit<RelayEvent, "done">[] = [
  { label: "Zapier webhook received",       detail: "Bearer token validated · TLS 1.3",     color: "text-primary" },
  { label: "GP Relay ingestion",            detail: "CUI tag applied · payload encrypted",  color: "text-amber-400"  },
  { label: "SpiderClaw Local AI",           detail: "Entity extraction · note structured",  color: "text-cyan-400"   },
  { label: "CMMC L1 access gate",           detail: "AC.L1-3.1.1 · authorized rep verified",color: "text-emerald-400"},
  { label: "VeriGate CRTA receipt sealed",  detail: "HMAC-SHA-256 · immutable attestation", color: "text-primary"    },
];

// ── Demo component ─────────────────────────────────────────────────────────────
function LiveDemo() {
  const [note, setNote]           = useState("");
  const [running, setRunning]     = useState(false);
  const [stepIdx, setStepIdx]     = useState(-1);
  const [done, setDone]           = useState(false);
  const [entities, setEntities]   = useState<ExtractedEntity[]>([]);
  const [receiptTag, setReceiptTag] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function reset() {
    if (timerRef.current) clearTimeout(timerRef.current);
    setRunning(false); setStepIdx(-1); setDone(false);
    setEntities([]); setReceiptTag("");
  }

  function run() {
    if (!note.trim() || running) return;
    reset();
    setRunning(true);
    const extracted = extractEntities(note);
    setEntities(extracted);
    const receipt = shortHash(note + Date.now());
    setReceiptTag(receipt);

    RELAY_STEPS.forEach((_, i) => {
      timerRef.current = setTimeout(() => {
        setStepIdx(i);
        if (i === RELAY_STEPS.length - 1) {
          setTimeout(() => setDone(true), 500);
          setTimeout(() => setRunning(false), 600);
        }
      }, 420 * (i + 1));
    });
  }

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const PLACEHOLDERS = [
    "Met with John Smith at Acme Corp. Budget $120K. Follow up by 08/15. Phone 555-867-5309.",
    "Demo went well in Austin, TX. Sarah Lee is champion. Procurement $45K range.",
    "Left voicemail for Mike Johnson — interested in CMMC package. Call back Friday.",
  ];
  const [ph] = useState(() => PLACEHOLDERS[Math.floor(Math.random() * PLACEHOLDERS.length)]);

  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 md:p-8">
      <div className="flex items-center gap-2 mb-5">
        <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
          Simulation · not real sales activity · Zapier → GP Relay → Local AI → VeriGate Receipt
        </span>
      </div>

      {/* Input */}
      <div className="mb-4">
        <label className="block text-xs font-semibold text-foreground/60 mb-2 uppercase tracking-wider">
          Sales Note (voice transcript / typed note / photo OCR)
        </label>
        <textarea
          rows={3}
          value={note}
          onChange={e => { setNote(e.target.value); reset(); }}
          placeholder={ph}
          className="w-full rounded-lg border border-border/40 bg-background/60 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/50 resize-none font-mono"
        />
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <button
          onClick={run}
          disabled={!note.trim() || running}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold px-5 py-3 sm:py-2 hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed w-full sm:w-auto min-h-[44px]"
        >
          <Zap className="w-4 h-4" />
          {running ? "Processing…" : "Send via Zapier"}
        </button>
        {(done || stepIdx >= 0) && (
          <button onClick={reset} className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors px-3 w-full sm:w-auto min-h-[44px]">
            <XIcon className="w-3.5 h-3.5" /> Reset
          </button>
        )}
      </div>

      {/* Relay chain */}
      <AnimatePresence>
        {stepIdx >= 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="mb-6 space-y-2"
          >
            {RELAY_STEPS.map((step, i) => (
              <motion.div
                key={step.label}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: i <= stepIdx ? 1 : 0.25, x: 0 }}
                transition={{ duration: 0.25, delay: i * 0.05 }}
                className="flex items-center gap-3 font-mono text-[13px]"
              >
                <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                  i < stepIdx ? "bg-emerald-400/20 border border-emerald-400/50" :
                  i === stepIdx ? "bg-primary/20 border border-primary/50 animate-pulse" :
                  "bg-muted/20 border border-border/30"
                }`}>
                  {i < stepIdx
                    ? <Check className="w-3 h-3 text-emerald-400" />
                    : i === stepIdx
                    ? <span className="w-2 h-2 rounded-full bg-primary" />
                    : <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />
                  }
                </div>
                <div className="flex-1">
                  <span className={i <= stepIdx ? step.color : "text-muted-foreground/40"}>
                    {step.label}
                  </span>
                  <span className="text-muted-foreground/40 ml-2 text-[11px]">{step.detail}</span>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Results */}
      <AnimatePresence>
        {done && (
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            className="grid md:grid-cols-2 gap-4"
          >
            {/* Extracted entities */}
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 mb-3">
                AI-Extracted CRM Data
              </div>
              {entities.length > 0 ? (
                <ul className="space-y-2">
                  {entities.map((e, i) => {
                    const Icon = e.icon;
                    return (
                      <li key={i} className="flex items-center gap-2 text-sm">
                        <Icon className="w-3.5 h-3.5 text-emerald-400/70 shrink-0" />
                        <span className="text-muted-foreground/60 text-xs w-20 shrink-0">{e.type}</span>
                        <span className="text-foreground/90 font-medium truncate">{e.value}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground/50">
                  No structured entities detected. Raw note stored as CUI-tagged document.
                </p>
              )}
            </div>

            {/* CRTA receipt */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-primary mb-3 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> VeriGate CRTA Receipt
              </div>
              <div className="space-y-2 font-mono text-[12px]">
                <div className="flex gap-2">
                  <span className="text-muted-foreground/50 w-14 shrink-0">TAG</span>
                  <span className="text-primary/90 truncate">{receiptTag}</span>
                </div>
                <div className="flex gap-2">
                  <span className="text-muted-foreground/50 w-14 shrink-0">CUI</span>
                  <span className="text-amber-400">TAGGED · AC.L1 · MP.L1</span>
                </div>
                <div className="flex gap-2">
                  <span className="text-muted-foreground/50 w-14 shrink-0">RELAY</span>
                  <span className="text-emerald-400">GP-RELAY · VERIFIED</span>
                </div>
                <div className="flex gap-2">
                  <span className="text-muted-foreground/50 w-14 shrink-0">TIME</span>
                  <span className="text-foreground/70">{new Date().toISOString().replace("T", " ").slice(0, 19)} UTC</span>
                </div>
                <div className="flex gap-2">
                  <span className="text-muted-foreground/50 w-14 shrink-0">CHAIN</span>
                  <span className="text-emerald-400">IMMUTABLE · SEALED</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Page data ─────────────────────────────────────────────────────────────────
const STEPS = [
  {
    n: "01", icon: Camera, color: "text-primary", ring: "border-primary/30", bg: "bg-primary/8",
    title: "Capture",
    sub: "Zapier · Zero friction",
    body: "Snap a photo of a whiteboard, business card, or handwritten note. Leave a voice memo. Type a quick update. Zapier handles the ingestion — no app install required on the rep's device.",
  },
  {
    n: "02", icon: Shield, color: "text-amber-400", ring: "border-amber-400/30", bg: "bg-amber-400/8",
    title: "Relay",
    sub: "GP Relay · Bearer-authenticated",
    body: "Every payload flows through the GP Relay endpoint over TLS 1.3. Bearer token validates the rep. CUI tag is applied at ingestion. No data touches a public cloud unencrypted.",
  },
  {
    n: "03", icon: Brain, color: "text-cyan-400", ring: "border-cyan-400/30", bg: "bg-cyan-400/8",
    title: "Process",
    sub: "SpiderClaw Local AI · On-prem",
    body: "Transcription, entity extraction, and CRM structuring happen on your local AI model. No data leaves your network for processing. Contacts, deal values, dates, and follow-up tasks are extracted automatically.",
  },
  {
    n: "04", icon: ShieldCheck, color: "text-primary", ring: "border-primary/30", bg: "bg-primary/8",
    title: "Govern",
    sub: "VeriGate CRTA receipt · Immutable",
    body: "Every note, photo, and transcription gets a CRTA receipt sealed to the VeriGate chain. Tamper-evident, time-stamped, and independently verifiable offline. No vendor trust required — auditors re-derive the chain themselves.",
  },
];

const CMMC_PRACTICES = [
  {
    id: "AC.L1-3.1.1", family: "Access Control", coverage: 100,
    what: "Only authorized sales reps can access the relay and stored notes.",
    how: "GP Relay Bearer token + Clerk role gate — every access attempt is receipted.",
    color: "text-emerald-400", bar: "bg-emerald-400",
  },
  {
    id: "MP.L1-3.8.3", family: "Media Protection", coverage: 100,
    what: "Photos, voice files, and raw inputs are sanitized before storage.",
    how: "Local AI processes in-memory; raw media purged after extraction. MP receipt issued.",
    color: "text-cyan-400", bar: "bg-cyan-400",
  },
  {
    id: "PE.L1-3.10.1", family: "Physical Access", coverage: 85,
    what: "Physical access to the local AI host is logged and governed.",
    how: "On-prem deploy stack with boot manifest; physical access events trigger CRTA alert.",
    color: "text-amber-400", bar: "bg-amber-400",
  },
  {
    id: "SC.L1-3.13.1", family: "System & Comms", coverage: 100,
    what: "CUI data in transit is encrypted end-to-end.",
    how: "GP Relay TLS 1.3 ingress + Sovereign Messenger ML-KEM-768 for HQ transmission.",
    color: "text-primary", bar: "bg-primary",
  },
  {
    id: "SI.L1-3.14.1", family: "System Integrity", coverage: 100,
    what: "Every data touch is integrity-verified and tamper-detectable.",
    how: "CRTA receipt chain — a missing or broken receipt signals tampering before propagation.",
    color: "text-violet-400", bar: "bg-violet-400",
  },
];

const PRICING = [
  {
    tier: "Community", price: "$0", period: "/ forever", sub: "Up to 3 reps · 50 notes/mo",
    icon: Package, color: "text-primary", border: "border-primary/25", bg: "bg-primary/5",
    cta: "Start Free", ctaStyle: "border border-primary/40 text-primary hover:bg-primary/10",
    ctaHref: "mailto:kojie@guardianposse.com?subject=GP Sales AI Community",
    include: [
      "Zapier webhook ingestion",
      "GP Relay (3 rep seats)",
      "SpiderClaw Local AI entity extraction",
      "VeriGate CRTA receipt per note",
      "CMMC L1 AC + SC coverage",
      "50 notes / month",
    ],
    exclude: ["Voice transcription", "Photo OCR", "Sovereign Messenger comms", "Full CMMC L1 evidence package"],
  },
  {
    tier: "Professional", price: "$299", period: "/ mo", sub: "Up to 25 reps · Unlimited notes",
    icon: Shield, color: "text-primary", border: "border-2 border-primary", bg: "bg-primary/5",
    badge: "Most Popular",
    cta: "Get Professional", ctaStyle: "bg-primary text-background font-bold hover:opacity-90",
    ctaHref: "mailto:kojie@guardianposse.com?subject=GP Sales AI Professional",
    include: [
      "Everything in Community",
      "Voice transcription (Whisper local)",
      "Photo OCR + business card parsing",
      "Unlimited notes + storage",
      "Sovereign Messenger secure comms",
      "Full CMMC L1 evidence package (5 practices)",
      "CRM export (JSON / CSV)",
      "Email support · 5-day SLA",
    ],
    exclude: ["Dedicated relay endpoint", "GOV^RND co-signatures"],
  },
  {
    tier: "Enterprise", price: "Custom", period: "/ program", sub: "Unlimited reps · DOD / DOE eligible",
    icon: Building2, color: "text-violet-300", border: "border-violet-400/25", bg: "bg-violet-400/5",
    cta: "Contact for Pricing", ctaStyle: "border border-violet-400/40 text-violet-300 hover:bg-violet-400/10",
    ctaHref: "mailto:kojie@guardianposse.com?subject=GP Sales AI Enterprise",
    include: [
      "Everything in Professional",
      "Dedicated GP Relay endpoint",
      "GOV^RND co-sig on every receipt",
      "PCM^FRIEND boundary key (uncloneable)",
      "Air-gap / offline deployment",
      "CMMC L2 upgrade path",
      "BFS federal delivery vehicle eligible",
      "Dedicated integration engineer",
      "24h priority SLA",
    ],
    exclude: [],
  },
];

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Page ─────────────────────────────────────────────────────────────────────
export default function SalesAi() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <section className="relative py-24 px-6 overflow-hidden border-b border-border/20">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_0%,_rgba(0,229,255,0.07)_0%,_transparent_60%)] pointer-events-none" />
        <div className="max-w-5xl mx-auto relative z-10">
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}>
            <div className="flex flex-wrap items-center gap-2 mb-6">
              <span className="font-mono text-[12px] text-primary border border-primary/30 rounded px-2.5 py-1 uppercase tracking-widest">GP Sales AI</span>
              <span className="font-mono text-[12px] text-amber-400/70 border border-amber-400/20 rounded px-2.5 py-1">CMMC Level 1</span>
              <span className="font-mono text-[12px] text-primary/70 border border-primary/20 rounded px-2.5 py-1">CUI Governed</span>
              <span className="font-mono text-[12px] text-emerald-400/70 border border-emerald-400/20 rounded px-2.5 py-1">Zapier Native</span>
            </div>

            <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-5 leading-tight">
              Sales Intelligence.<br />
              <span className="text-primary">Governed.</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mb-8 leading-relaxed">
               Governed sales-note intake that treats operator-declared content as <strong className="text-foreground">CUI data</strong> from the moment of capture.
               The live control below sends typed notes directly to the zero-egress enclave for encrypted custody.
               Every accepted intake produces document, digest, lifecycle, and receipt metadata without returning plaintext to the CRM.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-10">
              {[
                { icon: Zap,          label: "Zapier Native",       sub: "Zero new app installs"      },
                { icon: Lock,         label: "CUI Secured",         sub: "CMMC L1 · 5 practices"     },
                { icon: Brain,        label: "Local AI Only",       sub: "Data never leaves your net" },
                { icon: ShieldCheck,  label: "CRTA Receipt",        sub: "Every note · tamper-evident"},
              ].map(({ icon: Icon, label, sub }) => (
                <div key={label} className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex items-start gap-3">
                  <Icon className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-primary">{label}</div>
                    <div className="text-[12px] text-muted-foreground/60 mt-0.5">{sub}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
               <a href="#enclave-intake"
                 className="inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold px-6 py-3 hover:bg-primary/90 transition-colors">
                 <Lock className="w-4 h-4" /> Open Secure Intake
              </a>
              <a href="#pricing"
                 className="inline-flex items-center gap-2 rounded-lg border border-border/50 text-foreground/80 text-sm font-semibold px-6 py-3 hover:border-primary/40 hover:text-primary transition-colors">
                See Pricing <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="py-10 px-6 border-b border-border/20" data-testid="section-live-bridge">
        <div className="max-w-5xl mx-auto space-y-2">
          <p className="text-xs font-mono text-muted-foreground">Live contact bridge: real CRM contacts, opportunities and logged meetings. The AI brief link opens the working brief generator.</p>
          <ContactJourney here="/sales-ai" title="Live contact bridge" />
          <Link href="/strategy-import-review" data-testid="link-sales-strategy-review" className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
            Review prepared contact strategy import (read-only) <ArrowRight className="w-4 h-4" />
          </Link>
          <LiveSalesExample />
          <GovernedSalesAi />
        </div>
      </section>

      <section id="enclave-intake" className="py-12 px-6 border-b border-border/20">
        <div className="max-w-5xl mx-auto">
          <SalesEnclaveIntake />
        </div>
      </section>

      {/* ── How It Works ────────────────────────────────────────────────── */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="mb-8 border border-amber-400/30 bg-amber-400/5 px-4 py-2 text-xs font-mono text-amber-300" data-testid="notice-illustrative">
            ILLUSTRATIVE MATERIAL BELOW: product description, coverage and pricing. Simulated flows are not recorded sales activity.
          </div>
          <motion.div variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }} transition={{ duration: 0.5 }} className="mb-12">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">How It Works</div>
            <h2 className="text-2xl md:text-3xl font-bold mb-3">Four steps. Zero new apps. Full governance.</h2>
            <p className="text-muted-foreground max-w-2xl leading-relaxed">
              Every sales interaction flows through the same receipt-chained pipeline your government clients require —
              without asking your reps to change a single habit.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-6">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <motion.div
                  key={s.n}
                  variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }}
                  transition={{ duration: 0.45, delay: i * 0.1 }}
                  className={`rounded-2xl border ${s.ring} ${s.bg} p-7`}
                >
                  <div className="flex items-start justify-between mb-5">
                    <div className={`rounded-xl border ${s.ring} p-3`}>
                      <Icon className={`w-6 h-6 ${s.color}`} />
                    </div>
                    <span className="font-display text-4xl font-bold text-muted-foreground/30 leading-none">{s.n}</span>
                  </div>
                  <h3 className={`text-xl font-bold mb-1 ${s.color}`}>{s.title}</h3>
                  <p className="text-xs font-mono text-muted-foreground/50 mb-3">{s.sub}</p>
                  <p className="text-sm text-foreground/75 leading-relaxed">{s.body}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── CMMC L1 Coverage ────────────────────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/20">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }} transition={{ duration: 0.5 }} className="mb-10">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400 mb-3">CMMC Level 1 · CUI Governance</div>
            <h2 className="text-2xl md:text-3xl font-bold mb-3">17 practices. 5 families. All covered.</h2>
            <p className="text-muted-foreground max-w-2xl leading-relaxed">
              CMMC Level 1 is the minimum baseline for handling CUI in a federal sales engagement.
              GP Sales AI provides cryptographic evidence for all 5 practice families —
              not just policy documents, but receipted attestations an auditor can independently verify.
            </p>
          </motion.div>

          <div className="space-y-5">
            {CMMC_PRACTICES.map((p, i) => (
              <motion.div
                key={p.id}
                variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="rounded-xl border border-border/30 bg-card/40 p-5"
              >
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="shrink-0 md:w-48">
                    <div className={`font-mono text-xs font-bold ${p.color} mb-0.5`}>{p.id}</div>
                    <div className="text-sm font-semibold text-foreground/80">{p.family}</div>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm text-foreground/70 mb-1"><strong className="text-foreground/90">What:</strong> {p.what}</p>
                    <p className="text-sm text-muted-foreground/60"><strong className="text-foreground/60">How:</strong> {p.how}</p>
                  </div>
                  <div className="shrink-0 md:w-28 text-right">
                    <div className={`text-2xl font-bold ${p.color} mb-1`}>{p.coverage}%</div>
                    <div className="w-full bg-foreground/10 rounded-full h-1.5">
                      <div className={`h-1.5 rounded-full ${p.bar}`} style={{ width: `${p.coverage}%` }} />
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <motion.div variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.4 }}
            className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/5 p-5 flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-sm text-muted-foreground/75">
              <strong className="text-amber-400">CUI boundary note:</strong> Sales notes referencing federal program requirements,
              government contacts, contract values, and technical specifications qualify as CUI under 32 CFR Part 2002.
              GP Sales AI applies CUI tagging at ingestion — before any processing occurs.
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── Pricing ─────────────────────────────────────────────────────── */}
      <section id="pricing" className="py-20 px-6 border-t border-border/20">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }} transition={{ duration: 0.5 }} className="text-center mb-14">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">Pricing</div>
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Start free. Scale with your pipeline.</h2>
            <p className="text-muted-foreground max-w-xl mx-auto leading-relaxed">
              Every tier runs on your local AI model — no data leaves your network.
              Upgrade when your program, team size, or compliance requirements demand it.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6 mb-12">
            {PRICING.map((plan, i) => {
              const Icon = plan.icon;
              return (
                <motion.div
                  key={plan.tier}
                  variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }}
                  transition={{ duration: 0.45, delay: i * 0.1 }}
                  className={`rounded-2xl ${plan.border} ${plan.bg} p-7 flex flex-col relative ${plan.tier === "Professional" ? "shadow-[0_0_50px_-15px_rgba(0,229,255,0.3)]" : ""}`}
                >
                  {"badge" in plan && plan.badge && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center gap-1 bg-primary text-background text-[11px] font-bold font-mono uppercase tracking-wider px-3 py-1 rounded-full">
                        <Star className="w-3 h-3" /> {plan.badge}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 mb-5">
                    <Icon className={`w-5 h-5 ${plan.color}`} />
                    <span className={`font-bold text-lg ${plan.color}`}>{plan.tier}</span>
                  </div>
                  <div className="mb-2">
                    <span className="text-4xl font-bold text-foreground">{plan.price}</span>
                    <span className="text-muted-foreground text-sm ml-2">{plan.period}</span>
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground/50 mb-6">{plan.sub}</p>
                  <ul className="space-y-2.5 text-sm text-muted-foreground flex-1 mb-8">
                    {plan.include.map(f => (
                      <li key={f} className="flex items-start gap-2">
                        <Check className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${plan.color}`} />
                        <span>{f}</span>
                      </li>
                    ))}
                    {plan.exclude.map(f => (
                      <li key={f} className="flex items-start gap-2 opacity-30">
                        <XIcon className="w-3.5 h-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <a href={plan.ctaHref}
                    className={`block text-center rounded-lg text-sm py-2.5 transition-all ${plan.ctaStyle}`}>
                    {plan.cta} →
                  </a>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Secure Comms Bridge ──────────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/20">
        <div className="max-w-5xl mx-auto space-y-8">
          <motion.div variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }}>
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-2 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5" /> Secure Comms Bridge · SCGR-CR GP-#1745
            </div>
            <h2 className="text-2xl font-bold mb-2">Sales AI → Sovereign Messenger</h2>
            <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
              Every governed sales note is available for secure transmission through the GP Sovereign Comms Hub.
              ML-KEM-768 key-encapsulation binds the note to your contact record — the relay chain carries it
              end-to-end with a VeriGate CRTA receipt. Zapier, MCP, and Slack bridge through the same sovereignty layer.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { icon: Radio, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
                label: "GP Relay", desc: "TLS 1.3 + ML-KEM-768 overlay. Every note routed through the sovereign relay endpoint." },
              { icon: Layers, color: "text-cyan-400", border: "border-cyan-400/30", bg: "bg-cyan-400/5",
                label: "MCP Context Bus", desc: "Model Context Protocol exposes sales records and entity extracts to connected AI agents in real-time." },
              { icon: MessageSquare, color: "text-yellow-400", border: "border-yellow-400/30", bg: "bg-yellow-400/5",
                label: "Slack Bridge", desc: "Slack messages route through GP Relay for sovereignty. Channel key derived from ML-KEM-768 session." },
            ].map(({ icon: Icon, color, border, bg, label, desc }) => (
              <motion.div key={label} variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }}
                className={`border p-5 space-y-3 ${border} ${bg}`}>
                <Icon className={`w-5 h-5 ${color}`} />
                <div className="text-sm font-semibold">{label}</div>
                <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
              </motion.div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/secure-comms"
              className="inline-flex items-center gap-2 border border-primary/50 bg-primary/5 text-primary text-xs font-mono font-bold px-5 py-2.5 hover:bg-primary/10 transition-colors">
              <Lock className="w-3.5 h-3.5" /> Open Secure Comms Hub
            </Link>
            <Link href="/meetings"
              className="inline-flex items-center gap-2 border border-border/50 text-foreground/70 text-xs font-mono px-5 py-2.5 hover:border-primary/30 transition-colors">
              Schedule Secure Meeting →
            </Link>
          </div>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/20">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="rounded-2xl border border-primary/20 bg-primary/5 p-10 flex flex-col md:flex-row items-center justify-between gap-8">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">Get Started</div>
              <h2 className="text-2xl md:text-3xl font-bold mb-3">
                Your first governed sales note<br />is 10 minutes away.
              </h2>
              <p className="text-muted-foreground text-sm max-w-lg leading-relaxed">
                Connect your Zapier account, point it at your GP Relay endpoint, and your notes are
                CMMC L1 governed from the first send. No infrastructure team required.
              </p>
            </div>
            <div className="flex flex-col gap-3 shrink-0">
              <a href="mailto:kojie@guardianposse.com?subject=GP Sales AI Demo"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold px-8 py-3 hover:bg-primary/90 transition-colors">
                <Zap className="w-4 h-4" /> Book a Demo
              </a>
              <a href="mailto:kojie@guardianposse.com?subject=GP Sales AI Community"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-border/40 text-foreground/70 text-sm px-8 py-3 hover:border-primary/40 transition-colors">
                Start Free
              </a>
            </div>
          </motion.div>
        </div>
      </section>

    </div>
  );
}
