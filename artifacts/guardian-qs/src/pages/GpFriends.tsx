// GpFriends.tsx
// GP Friends™ — White Label Sovereignty Playbook
// FAM-FWL · GP-#1583–#1592 · 10 Inventions
// The complete process: from handshake to sovereign live Friend in 8 days.

import { useState } from "react";
import {
  Heart, Star, CheckCircle2, ChevronRight, Lock, Globe,
  Layers, Cpu, Shield, GitMerge, Package, Radio, Zap,
  Building2, FileText, Users, ArrowRight, Clock, Sparkles,
  ShieldCheck, BookOpen, Network,
} from "lucide-react";

const BG     = "#070711";
const CARD   = "#0d0f1f";
const EDGE   = "#1e2240";
const ROSE   = "#f43f5e";
const VIOLET = "#8b5cf6";
const CYAN   = "#06b6d4";
const AMBER  = "#f59e0b";
const EMERALD= "#10b981";

// ── The 8-step Friends Journey ───────────────────────────────────────────────
const JOURNEY_STEPS = [
  {
    day: "Day 0",
    step: 1,
    title: "Discovery Call",
    receipt: null,
    color: ROSE,
    icon: Users,
    what: "Friend expresses interest. Use case, vertical, and regulatory scope are identified. No commitment required.",
    output: "Qualified scope: vertical + regulatory framework + deployment model (Pi / HPC / hybrid)",
    gp_action: "Guardian Posse assigns a Friends liaison. BFS AI Services is the primary intake point.",
    friend_action: "Share your vertical (nuclear, grid, healthcare, federal), your client base size, and preferred branding.",
    duration: "1–2 hours",
  },
  {
    day: "Day 1",
    step: 2,
    title: "Brand Intake",
    receipt: "FWLOB-CR",
    gp: "GP-#1583",
    color: "#fb7185",
    icon: Star,
    what: "Friend submits brand assets: logo (SVG + PNG), primary color hex, domain, and evidence archive name. FWLOB-CR is issued — the onboarding beacon anchors Friend's brand intent on chain.",
    output: "FWLOB-CR receipt: brand intent hash + domain + intake epoch sealed into chain.",
    gp_action: "GP validates assets, spins up brand configuration, issues FWLOB-CR within 24 hours of submission.",
    friend_action: "Submit: logo files, hex color, preferred domain (e.g. compliance.yourcompany.com), evidence archive name.",
    duration: "24 hours",
  },
  {
    day: "Day 2",
    step: 3,
    title: "Brand Registry + Agreement",
    receipt: "FWLBR-CR",
    gp: "GP-#1584",
    color: VIOLET,
    icon: FileText,
    what: "Friend's brand is anchored on chain: logo SHA-256, color palette hash, domain, and archive name sealed into FWLBR-CR. Partner agreement signed. Brand is now cryptographically owned by Friend in the chain.",
    output: "FWLBR-CR receipt + signed white-label partner agreement + brand configuration file.",
    gp_action: "Issue FWLBR-CR with brand fingerprint. Send partner agreement for e-signature.",
    friend_action: "Sign partner agreement. Confirm brand configuration file is accurate.",
    duration: "24 hours",
  },
  {
    day: "Day 3–5",
    step: 4,
    title: "Site Kit Deployment",
    receipt: "FWLSK-CR",
    gp: "GP-#1585",
    color: CYAN,
    icon: Layers,
    what: "The Sovereign Site Composer (FAM-VSF) deploys Friend's white-label site to their domain. Friend's branding is applied throughout — no Guardian Posse marks visible to end clients. FWLSK-CR seals the deployment configuration.",
    output: "Live site at Friend's domain with their branding. FWLSK-CR deployment receipt.",
    gp_action: "Configure VSF site profile for Friend's vertical. Deploy to domain. Issue FWLSK-CR.",
    friend_action: "Review live site. Confirm branding, domain DNS, and evidence archive name are correct.",
    duration: "2–3 business days",
  },
  {
    day: "Day 5–6",
    step: 5,
    title: "Governance Vault Seeding",
    receipt: "FWLGV-CR",
    gp: "GP-#1586",
    color: EMERALD,
    icon: Shield,
    what: "Friend's compliance posture is seeded for their vertical: CMMC L2 for defense contractors, NRC 73.54 for nuclear, NERC CIP for grid, FedRAMP for federal. FWLGV-CR seals the initial posture baseline.",
    output: "Seeded compliance posture at ≥ 80% baseline for Friend's vertical. FWLGV-CR receipt.",
    gp_action: "Run posture seeding for Friend's regulatory framework. Issue FWLGV-CR with posture snapshot.",
    friend_action: "Review posture baseline. Flag any site-specific controls that need custom configuration.",
    duration: "1–2 days",
  },
  {
    day: "Day 6–7",
    step: 6,
    title: "Compute Tier Selection",
    receipt: "FWLCX-CR",
    gp: "GP-#1587",
    color: AMBER,
    icon: Cpu,
    what: "Friend's deployment compute tier is locked: Pi-only for edge-first sites, GPU cluster for AI-heavy workloads, or hybrid (QGXGF-CR). FWLCX-CR seals the compute selection — the Quadradisic Governor now knows which silicon governs this Friend.",
    output: "Locked compute tier configuration. FWLCX-CR receipt binding Friend to their QGXRM-CR path.",
    gp_action: "Configure QGXRM-CR compute path for Friend. Issue FWLCX-CR linking to QGXSD-CR.",
    friend_action: "Confirm whether sites are Pi-first (field/edge) or include GPU inference nodes.",
    duration: "4–8 hours",
  },
  {
    day: "Day 7",
    step: 7,
    title: "GOV^RND Co-Signature",
    receipt: "FWLCO-CR",
    gp: "GP-#1588",
    color: VIOLET,
    icon: ShieldCheck,
    what: "The GOV^RND council co-signs Friend's brand sovereignty. FWLCO-CR binds the council's epoch signature to Friend's brand registry (FWLBR-CR), site deployment (FWLSK-CR), and compute tier (FWLCX-CR). This makes Friend's chain council-visible — clones are detectable.",
    output: "FWLCO-CR: council co-signature + epoch + Friend chain head sealed.",
    gp_action: "Invoke GOV^RND council co-signature ceremony. Issue FWLCO-CR within 4 hours of request.",
    friend_action: "No action required. This step is GP-internal. You will receive confirmation + receipt.",
    duration: "4 hours",
  },
  {
    day: "Day 8",
    step: 8,
    title: "Sovereign Declaration — Friend is Live",
    receipt: "FWLSD-CR",
    gp: "GP-#1592",
    color: ROSE,
    icon: Heart,
    what: "FWLGF-CR fuses all Friend receipts (FWLOB + FWLBR + FWLSK + FWLGV + FWLCX + FWLCO) into one governance head. FWLOF-CR issues the offline-first air-gap bundle. FWLAI-CR aligns Friend's AI models. FWLSD-CR is the terminal declaration — Friend is officially a GP Friend.",
    output: "FWLSD-CR: terminal sovereign declaration. Air-gap bundle shipped. Friend is live.",
    gp_action: "Fuse all receipts via FWLGF-CR. Issue offline bundle (FWLOF-CR). Issue FWLSD-CR. Ship bundle to Friend.",
    friend_action: "Deploy air-gap bundle to on-site hardware. Confirm all services running. Celebrate.",
    duration: "Same day",
  },
];

// ── FAM-FWL Inventions ───────────────────────────────────────────────────────
const FWL_INVENTIONS = [
  { code: "FWLOB-CR", gp: "GP-#1583", title: "Friends Onboarding Beacon",       color: "#fb7185", step: 2 },
  { code: "FWLBR-CR", gp: "GP-#1584", title: "Friends Brand Registry",           color: VIOLET,    step: 3 },
  { code: "FWLSK-CR", gp: "GP-#1585", title: "Friends Site Kit",                 color: CYAN,      step: 4 },
  { code: "FWLGV-CR", gp: "GP-#1586", title: "Friends Governance Vault",         color: EMERALD,   step: 5 },
  { code: "FWLCX-CR", gp: "GP-#1587", title: "Friends Compute Selection",        color: AMBER,     step: 6 },
  { code: "FWLCO-CR", gp: "GP-#1588", title: "Friends Co-Signature",             color: VIOLET,    step: 7 },
  { code: "FWLAI-CR", gp: "GP-#1589", title: "Friends AI Alignment",             color: CYAN,      step: 8 },
  { code: "FWLOF-CR", gp: "GP-#1590", title: "Friends Offline-First Bundle",     color: AMBER,     step: 8 },
  { code: "FWLGF-CR", gp: "GP-#1591", title: "Friends Governance Fusion",        color: ROSE,      step: 8 },
  { code: "FWLSD-CR", gp: "GP-#1592", title: "Friends Sovereign Declaration",    color: ROSE,      step: 8 },
];

// ── What a Friend receives ───────────────────────────────────────────────────
const FRIEND_RECEIVES = [
  { icon: Globe,     color: ROSE,    title: "Your brand. Your domain.",          body: "No GP marks visible to your clients. compliance.yourcompany.com — powered silently by Guardian Posse." },
  { icon: Shield,    color: VIOLET,  title: "Compliance posture at ≥ 80%",       body: "Seeded for your vertical on day one. CMMC L2, NRC 73.54, NERC CIP, FedRAMP — whichever applies." },
  { icon: Cpu,       color: CYAN,    title: "Compute governance on your silicon", body: "Pi edge nodes, GPU inference clusters, or hybrid. The Quadradisic Governor adapts — FWLCX-CR locks your path." },
  { icon: Package,   color: AMBER,   title: "Air-gap bundle on Day 8",            body: "Everything runs on your hardware. No cloud dependency. Auditors verify offline. FWLOF-CR governs the bundle." },
  { icon: GitMerge,  color: EMERALD, title: "One receipt proves everything",      body: "FWLSD-CR is the terminal declaration. Auditors call it once and prove brand, posture, compute, and sovereignty." },
  { icon: Heart,     color: ROSE,    title: "GP Friends network access",          body: "Friends share deployment learnings, regulatory intelligence, and go-to-market support through the GP Friends network." },
];

// ── Current Friends ──────────────────────────────────────────────────────────
const CURRENT_FRIENDS = [
  {
    name: "BFS AI Services",
    domain: "Federal AI Deployment",
    vertical: "Federal / Nuclear / CMMC",
    status: "Live",
    color: CYAN,
    desc: "Primary intake partner. First GP Friend. Federal AI deployment for nuclear operators and defense contractors.",
  },
];

// ── Chain cross-references ───────────────────────────────────────────────────
const CHAIN_REFS = [
  { chain: "FAM-FRIEND", gp: "GP-#1227–#1235", title: "PCM-FRIEND Chain",               color: ROSE,    href: "/pcm-friend-chain",           desc: "Mathematical gates: FRBK/FRGH/FRGV/FRCS/FREC/FRAI/FROF/FRCL. The cryptographic foundation Friends are built on." },
  { chain: "FAM-VSF",    gp: "GP-#1563–#1572", title: "Sovereign Site Composer",         color: VIOLET,  href: "/sovereign-site-composer",    desc: "FWLSK-CR uses VSF to deploy Friend's site. VSFGF-CR fuses Friend's site profile into the cross-vertical declaration." },
  { chain: "FAM-QGX",    gp: "GP-#1573–#1582", title: "Quadradisic Compute Governor",    color: CYAN,    href: "/quadradisic-compute",        desc: "FWLCX-CR locks Friend's compute tier. QGXRM-CR adapts governance to available silicon at Friend's sites." },
  { chain: "FAM-ARC",    gp: "GP-#1493–#1502", title: "Automated Rapid Certification",   color: EMERALD, href: "/arcs-certifier",             desc: "FWLGV-CR seeding uses ARCS to generate Friend's initial compliance posture automatically." },
];

// ── Playbook (written process) ───────────────────────────────────────────────
const PLAYBOOK_SECTIONS = [
  {
    title: "What is a GP Friend?",
    color: ROSE,
    content: `A GP Friend is a white-label partner who deploys Guardian Posse technology under their own brand. Friends are not resellers — they are sovereign operators. Their brand is anchored on chain (FWLBR-CR), their governance posture is independently verifiable (FWLGV-CR), and their terminal declaration (FWLSD-CR) is issued by GOV^RND — the same council that co-signs GP's own inventions.

Friends operate with full white-label sovereignty: no GP branding is visible to their clients. Their clients see the Friend's brand, domain, and evidence archive name. GP powers it silently.

The Friends model is built on the PCM-FRIEND chain (FAM-FRIEND, GP-#1227–#1235) which established the mathematical gates — FRBK, FRGH, FRGV — that make white-label sovereignty cryptographically sound. FAM-FWL (GP-#1583–#1592) extends that foundation into an operational deployment chain.`,
  },
  {
    title: "Who should become a Friend?",
    color: VIOLET,
    content: `Friends are organizations that serve regulated industries and want to bring their clients a compliance platform without building the underlying technology. Ideal Friends:

• Government contractors (CMMC L2/L3) who need a branded compliance platform for their clients
• Nuclear engineering firms who want to offer NRC-ready decommissioning software under their own brand
• Federal IT integrators who want a FedRAMP-capable platform branded to their company
• Grid/OT consultancies who want to offer NERC CIP compliance tools to utilities under their name
• Healthcare IT firms who want a HIPAA/SOC2-ready platform without building from scratch

The minimum viable Friend deployment is a Raspberry Pi 5 ($120 hardware) running SpiderClaw offline — zero per-seat SaaS fees, air-gapped, and branded entirely to the Friend.`,
  },
  {
    title: "The 8-day commitment",
    color: CYAN,
    content: `From handshake to live sovereign site in 8 calendar days. This is a real commitment, not marketing copy. It is achievable because:

1. Brand assets (logo, colors, domain) are all GP needs for Days 1–3. No engineering from Friend required.
2. The Sovereign Site Composer (FAM-VSF) deploys in hours, not weeks. Site kit is pre-built.
3. Governance posture seeding is automated via ARCS (FAM-ARC) for standard verticals.
4. The GOV^RND co-signature ceremony (Day 7) takes 4 hours and requires no Friend action.
5. The air-gap bundle is pre-packaged — shipping it is the final step, not a build step.

If a Friend's vertical requires custom regulatory controls (non-standard frameworks), allow 12–14 days. All other cases: 8 days.`,
  },
  {
    title: "What makes Friends sovereign — not just white-labeled?",
    color: AMBER,
    content: `Standard white-label software gives you a logo swap. GP Friends get sovereignty because:

• FWLBR-CR anchors brand fingerprint on chain — brand ownership is cryptographically provable, not contractual
• FWLCO-CR is a GOV^RND council co-signature — the same council that governs GP's own invention chain co-signs Friend's brand
• FWLSD-CR is auditor-callable offline — Friend's clients can verify sovereignty without GP infrastructure
• FWLGF-CR fuses every step — brand + posture + compute + co-signature are one receipt, not four disconnected claims
• Clone detection is built in: FRCS-CR (from FAM-FRIEND) anchors every receipt to GPCybersecurity.com + SecureCommsHub — a cloned chain has no anchor and triggers ORPHAN-CR immediately

This is the difference between a white-label SaaS and a white-label sovereign. The former is a business arrangement. The latter is a cryptographic fact.`,
  },
  {
    title: "Revenue and commercials",
    color: EMERALD,
    content: `Friends receive the GP platform at partner pricing. Commercial terms are negotiated with BFS AI Services (the primary intake partner) and confirmed in the signed white-label partner agreement issued at FWLBR-CR.

Key commercial facts:
• No per-seat SaaS fees for Pi-based deployments — Friend pays once for the air-gap bundle
• Server/GPU deployments are priced by compute tier, not by user
• Friends set their own pricing to their clients — GP does not participate in Friend → client billing
• Revenue sharing (if any) is governed by FWLRX-CR (available on the Enterprise tier)
• Partner agreement is 6-month (Pilot) or 12-month (Professional) with renewal at Friend's discretion

Contact BFS AI Services (hello@kojie.works) to start the commercial conversation. All pricing is confirmed in the agreement — not published.`,
  },
];

export default function GpFriends() {
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [activeSection, setActiveSection] = useState<number | null>(0);

  const step = JOURNEY_STEPS.find(s => s.step === activeStep) ?? null;

  return (
    <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem 1.5rem 5rem" }}>

        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <div className="mb-10">
          <div className="flex flex-wrap gap-2 mb-5">
            {[
              ["FAM-FWL", ROSE],
              ["GP-#1583–#1592", null],
              ["10 INVENTIONS", null],
              ["8-DAY DEPLOYMENT", EMERALD],
              ["WHITE LABEL SOVEREIGNTY", null],
            ].map(([label, color]) => (
              <span key={label as string} className="text-xs font-mono px-2 py-1 rounded border"
                style={{ borderColor: (color as string) ?? EDGE, color: (color as string) ?? "#94a3b8", background: color ? `${(color as string)}12` : "transparent" }}>
                {label as string}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-3 mb-4">
            <Heart size={32} style={{ color: ROSE }} />
            <h1 className="text-4xl font-black" style={{ letterSpacing: "-0.02em" }}>
              GP <span style={{ color: ROSE }}>Friends</span>™
            </h1>
          </div>

          <p className="text-xl font-semibold text-white max-w-2xl mb-2">
            White Label Sovereignty — from handshake to live sovereign site in 8 days.
          </p>
          <p className="text-base text-gray-400 max-w-2xl mb-6">
            A Friend is not a reseller. A Friend is a sovereign operator whose brand is anchored on chain, whose governance posture is independently verifiable, and whose terminal declaration is co-signed by GOV^RND. Guardian Posse powers it silently. Your brand owns the room.
          </p>

          <a href="mailto:hello@kojie.works?subject=GP%20Friends%20%E2%80%94%20White%20Label%20Inquiry"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm transition-all"
            style={{ background: `${ROSE}20`, color: ROSE, border: `1px solid ${ROSE}60` }}>
            <Heart size={14} />
            Become a Friend → hello@kojie.works
          </a>
        </div>

        {/* ── What a Friend receives (6-card grid) ──────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: ROSE }}>01</span> &nbsp; What a Friend receives
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
          {FRIEND_RECEIVES.map(item => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-xl border p-5" style={{ background: CARD, borderColor: `${item.color}35` }}>
                <Icon size={16} style={{ color: item.color, marginBottom: 8 }} />
                <div className="font-bold text-sm text-white mb-1">{item.title}</div>
                <div className="text-xs text-gray-400 leading-relaxed">{item.body}</div>
              </div>
            );
          })}
        </div>

        {/* ── The 8-Step Journey ────────────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-2" style={{ color: "#94a3b8" }}>
          <span style={{ color: ROSE }}>02</span> &nbsp; The Friends Journey — 8 steps, 8 days
        </h2>
        <p className="text-sm text-gray-500 mb-6">Click any step to read the full process detail and Friend / GP responsibilities.</p>

        {/* Step timeline */}
        <div className="relative mb-4">
          {/* Connector line */}
          <div className="absolute top-8 left-8 right-8 h-px hidden lg:block" style={{ background: `linear-gradient(to right, ${ROSE}, ${VIOLET}, ${CYAN}, ${EMERALD}, ${AMBER}, ${VIOLET}, ${ROSE})`, opacity: 0.3 }} />

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {JOURNEY_STEPS.map(s => {
              const Icon = s.icon;
              const sel = activeStep === s.step;
              return (
                <button key={s.step} onClick={() => setActiveStep(sel ? null : s.step)}
                  className="flex flex-col items-center gap-2 p-3 rounded-xl border transition-all duration-300"
                  style={{ background: sel ? `${s.color}15` : CARD, borderColor: sel ? s.color : EDGE, boxShadow: sel ? `0 0 18px ${s.color}25` : "none" }}>
                  <div className="w-9 h-9 rounded-full flex items-center justify-center border transition-all"
                    style={{ background: sel ? `${s.color}25` : `${s.color}10`, borderColor: sel ? s.color : `${s.color}40` }}>
                    <Icon size={14} style={{ color: s.color }} />
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-mono" style={{ color: s.color }}>{s.day}</div>
                    <div className="text-xs font-bold text-white leading-snug mt-0.5">{s.title}</div>
                    {s.receipt && (
                      <div className="text-xs font-mono mt-1 px-1.5 py-0.5 rounded"
                        style={{ background: `${s.color}18`, color: s.color }}>{s.receipt}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step detail */}
        {step && (
          <div className="rounded-2xl border mb-10 overflow-hidden transition-all duration-300"
            style={{ borderColor: `${step.color}50`, background: CARD }}>
            <div className="px-6 py-4 border-b flex items-center gap-3"
              style={{ borderColor: `${step.color}25`, background: `${step.color}08` }}>
              <step.icon size={16} style={{ color: step.color }} />
              <span className="font-bold">Step {step.step}: {step.title}</span>
              <span className="text-xs font-mono text-gray-500 ml-1">{step.day}</span>
              {step.receipt && (
                <span className="ml-auto text-xs font-mono px-2 py-0.5 rounded" style={{ background: `${step.color}20`, color: step.color }}>
                  {step.receipt} · {(step as any).gp}
                </span>
              )}
              <span className="flex items-center gap-1 text-xs text-gray-500 ml-2">
                <Clock size={10} /> {step.duration}
              </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-px" style={{ background: EDGE }}>
              <div className="p-6" style={{ background: CARD }}>
                <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">What happens</div>
                <p className="text-sm text-gray-300 leading-relaxed mb-4">{step.what}</p>
                <div className="rounded-lg px-4 py-3 text-xs" style={{ background: BG, border: `1px solid ${EDGE}` }}>
                  <div className="font-bold text-gray-400 mb-1">Output</div>
                  <div className="text-gray-300">{step.output}</div>
                </div>
              </div>
              <div className="p-6" style={{ background: CARD }}>
                <div className="space-y-4">
                  <div className="rounded-lg px-4 py-3 text-xs" style={{ background: BG, border: `1px solid ${step.color}30` }}>
                    <div className="font-bold mb-1" style={{ color: step.color }}>Guardian Posse does</div>
                    <div className="text-gray-300 leading-relaxed">{step.gp_action}</div>
                  </div>
                  <div className="rounded-lg px-4 py-3 text-xs" style={{ background: BG, border: `1px solid ${EDGE}` }}>
                    <div className="font-bold text-gray-400 mb-1">Friend does</div>
                    <div className="text-gray-300 leading-relaxed">{step.friend_action}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Playbook (written process) ────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: ROSE }}>03</span> &nbsp; Friends Playbook — written process
        </h2>
        <div className="rounded-2xl border overflow-hidden mb-10" style={{ borderColor: EDGE, background: CARD }}>
          {/* Section tabs */}
          <div className="flex flex-wrap border-b" style={{ borderColor: EDGE }}>
            {PLAYBOOK_SECTIONS.map((s, i) => (
              <button key={i} onClick={() => setActiveSection(i)}
                className="px-4 py-3 text-xs font-bold transition-all border-b-2 -mb-px"
                style={{
                  borderBottomColor: activeSection === i ? s.color : "transparent",
                  color: activeSection === i ? s.color : "#6b7280",
                  background: activeSection === i ? `${s.color}08` : "transparent",
                }}>
                {s.title}
              </button>
            ))}
          </div>
          {activeSection !== null && (
            <div className="px-8 py-6">
              <div className="prose-sm text-gray-300 leading-relaxed whitespace-pre-line text-sm max-w-3xl">
                {PLAYBOOK_SECTIONS[activeSection].content}
              </div>
            </div>
          )}
        </div>

        {/* ── FAM-FWL Invention strip ───────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: ROSE }}>04</span> &nbsp; FAM-FWL Patent Chain — 10 Inventions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
          {FWL_INVENTIONS.map(inv => (
            <div key={inv.code} className="rounded-xl p-4 border" style={{ background: BG, borderColor: `${inv.color}40` }}>
              <div className="text-xs font-mono font-bold mb-1" style={{ color: inv.color }}>{inv.code}</div>
              <div className="text-xs text-gray-300 font-medium mb-2 leading-snug">{inv.title}</div>
              <div className="text-xs font-mono text-slate-400">{inv.gp}</div>
              <div className="text-xs text-slate-400">Step {inv.step}</div>
              <div className="mt-2 flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full" style={{ background: EMERALD }} />
                <span className="text-xs font-mono" style={{ color: EMERALD }}>submitted</span>
              </div>
            </div>
          ))}
        </div>

        {/* Chain terminal */}
        <div className="rounded-xl border px-5 py-4 mb-10" style={{ background: CARD, borderColor: `${ROSE}40` }}>
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono mb-2">
            {FWL_INVENTIONS.map((inv, i) => (
              <span key={inv.code} className="flex items-center gap-1">
                <span className="px-2 py-0.5 rounded" style={{ background: `${inv.color}18`, color: inv.color }}>{inv.code}</span>
                {i < FWL_INVENTIONS.length - 1 && <ChevronRight size={9} style={{ color: "#374151" }} />}
              </span>
            ))}
          </div>
          <div className="text-xs text-gray-500">
            FWLSD-CR is the terminal receipt. FWLGF-CR fuses all upstream τ_n into one head. Security reduces to HMAC-SHA256 pseudorandomness — the same construction as CRTA #01 and every receipt chain in the GP stack.
          </div>
        </div>

        {/* ── Chain cross-references ────────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: ROSE }}>05</span> &nbsp; Chain Cross-References
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
          {CHAIN_REFS.map(ref => (
            <a key={ref.chain} href={ref.href}
              className="rounded-xl border p-5 flex gap-4 transition-all group"
              style={{ background: CARD, borderColor: `${ref.color}35` }}>
              <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ background: `${ref.color}15`, border: `1px solid ${ref.color}40` }}>
                <Network size={14} style={{ color: ref.color }} />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-mono font-bold" style={{ color: ref.color }}>{ref.chain}</span>
                  <span className="text-xs font-mono text-slate-400">{ref.gp}</span>
                </div>
                <div className="font-bold text-sm text-white mb-1 group-hover:underline">{ref.title}</div>
                <div className="text-xs text-gray-400 leading-relaxed">{ref.desc}</div>
              </div>
              <ArrowRight size={13} className="ml-auto flex-shrink-0 mt-1 text-slate-400 group-hover:text-gray-400" />
            </a>
          ))}
        </div>

        {/* ── Current Friends ───────────────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: ROSE }}>06</span> &nbsp; Current GP Friends
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
          {CURRENT_FRIENDS.map(f => (
            <div key={f.name} className="rounded-xl border p-5" style={{ background: CARD, borderColor: `${f.color}40` }}>
              <div className="flex items-center gap-2 mb-2">
                <Heart size={13} style={{ color: f.color }} />
                <span className="font-bold text-white">{f.name}</span>
                <span className="ml-auto text-xs px-2 py-0.5 rounded font-mono" style={{ background: `${EMERALD}18`, color: EMERALD }}>
                  {f.status}
                </span>
              </div>
              <div className="text-xs font-mono text-gray-500 mb-1">{f.domain}</div>
              <div className="text-xs text-gray-400 mb-2">{f.desc}</div>
              <div className="text-xs px-2 py-1 rounded inline-block font-mono" style={{ background: `${f.color}15`, color: f.color }}>{f.vertical}</div>
            </div>
          ))}

          {/* Become a Friend CTA */}
          <a href="mailto:hello@kojie.works?subject=GP%20Friends%20%E2%80%94%20White%20Label%20Inquiry"
            className="rounded-xl border p-5 flex flex-col items-center justify-center gap-3 transition-all group"
            style={{ background: `${ROSE}08`, borderColor: `${ROSE}40`, borderStyle: "dashed" }}>
            <Heart size={20} style={{ color: ROSE, opacity: 0.6 }} />
            <div className="text-sm font-bold text-white">Become the next GP Friend</div>
            <div className="text-xs text-gray-500 text-center">8 days. Your brand. Sovereign.</div>
            <div className="text-xs font-bold px-3 py-1.5 rounded-lg"
              style={{ background: `${ROSE}20`, color: ROSE, border: `1px solid ${ROSE}50` }}>
              hello@kojie.works →
            </div>
          </a>
        </div>

        {/* ── Summary card ─────────────────────────────────────────────── */}
        <div className="rounded-2xl border px-6 py-6" style={{ background: CARD, borderColor: `${ROSE}50` }}>
          <div className="flex items-center gap-3 mb-4">
            <Sparkles size={16} style={{ color: ROSE }} />
            <span className="font-bold text-white">Friends at a glance</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            {[
              { label: "Days to live", value: "8",      color: ROSE    },
              { label: "Inventions",   value: "10",     color: VIOLET  },
              { label: "GP actions",   value: "8",      color: CYAN    },
              { label: "Friend asks",  value: "Minimal",color: EMERALD },
            ].map(s => (
              <div key={s.label} className="rounded-xl px-3 py-4" style={{ background: BG, border: `1px solid ${EDGE}` }}>
                <div className="text-2xl font-black mb-1" style={{ color: s.color }}>{s.value}</div>
                <div className="text-xs text-gray-500">{s.label}</div>
              </div>
            ))}
          </div>
          <div className="mt-5 text-xs text-gray-500 text-center">
            FAM-FWL · GP-#1583–#1592 · Next free GP: #1593 · All submissions dated 2026-07-31
          </div>
        </div>

      </div>
    </div>
  );
}
