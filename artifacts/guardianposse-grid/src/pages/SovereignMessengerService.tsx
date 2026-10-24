/**
 * Sovereign Messenger Service
 *
 * Brown Federal Services × Guardian Posse
 * Managed government-grade secure communications service.
 * VeriGate-sealed · GP Relay · Air-gap capable · CMMC L2/FedRAMP/NERC CIP
 *
 * FAM-SMC · GP-#1161–#1170
 */
import { Link } from "wouter";
import {
  Shield, Lock, Key, Users, Zap, Globe, Server,
  Network, Layers, WifiOff, FileText, CheckCircle2,
  ChevronRight, Eye, Radio, AlertTriangle, Building2,
  ArrowRight, ExternalLink,
} from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PageMeta } from "@/components/PageMeta";

const TIERS = [
  {
    name: "Essential",
    tag: "UNCLASS · CUI",
    color: "#00E5FF",
    sub: "Managed deployment",
    features: [
      "ML-KEM-768 + ML-DSA-65 group messaging",
      "VeriGate thread seal on every conversation",
      "GP zero-knowledge relay routing (SMRR-CR)",
      "CMMC Level 2 comms compliance receipts",
      "Per-session SMVG-CR + SMRR-CR audit trail",
      "SLA-backed uptime commitment (SMSA-CR)",
    ],
  },
  {
    name: "Professional",
    tag: "CMMC L2 · NERC CIP · C2",
    color: "#F97316",
    sub: "Program deployment",
    badge: "Most Deployed",
    features: [
      "All Essential features",
      "NERC CIP-005 ESP comms compliance (SMCC-CR)",
      "VeriGate C2 priority command bridge (SMC2-CR)",
      "Continuous compliance receipt stream",
      "ML-KEM-768 key rotation lifecycle (SMKO-CR)",
      "Identity continuity across devices + relay nodes",
      "OTComply compliance attestation binding",
    ],
  },
  {
    name: "Enterprise",
    tag: "Air-Gap · Nuclear · FedRAMP",
    color: "#818CF8",
    sub: "Full program governance",
    features: [
      "All Professional features",
      "Air-gap comms bridge receipt (SMAG-CR)",
      "NRC 10 CFR 73.54 nuclear comms compliance",
      "FedRAMP Moderate evidence package delivery",
      "FISA-compliant key escrow chain (SMKO-CR)",
      "Brown Federal managed deployment + SLA receipt",
      "Full audit trail delivery (SMAU-CR) for regulators",
    ],
  },
];

const INVENTIONS = [
  { gp: "GP-#1161", id: "SMVG-CR", Icon: Network, color: "#818CF8",
    title: "VeriGate Thread Seal", stage: "preparing",
    desc: "Every message thread rooted in a VeriGate CRTA receipt. Thread tampering chain-detectable without content access." },
  { gp: "GP-#1162", id: "SMRR-CR", Icon: Server, color: "#00E5FF",
    title: "Relay Store-and-Forward Sovereignty", stage: "preparing",
    desc: "GP zero-knowledge relay carries payload + sovereignty receipt. Server cannot decrypt content. Delivery proved without exposure." },
  { gp: "GP-#1163", id: "SMAG-CR", Icon: WifiOff, color: "#60A5FA",
    title: "Air-Gap Comms Bridge", stage: "preparing",
    desc: "Air-gap crossing sealed: entry time, carrier identity, classification, payload digest — without content exposure." },
  { gp: "GP-#1164", id: "SMSA-CR", Icon: FileText, color: "#34D399",
    title: "Service Agreement Comms Receipt", stage: "preparing",
    desc: "BFS/GP managed service SLA sealed per contract period. Uptime, key-rotation, audit delivery obligations committed." },
  { gp: "GP-#1165", id: "SMC2-CR", Icon: Zap, color: "#EF4444",
    title: "C2 Link Messenger Bridge", stage: "preparing",
    desc: "VeriGate C2 feeds session priority + command escalation. Priority commands sealed under ML-DSA-65. Override detectable." },
  { gp: "GP-#1166", id: "SMCC-CR", Icon: Shield, color: "#00FFC8",
    title: "Compliance-Continuous Messenger", stage: "preparing",
    desc: "CMMC L2 / FedRAMP / NERC CIP-005 flags sealed per session. Non-compliant session rejected before message delivery." },
  { gp: "GP-#1167", id: "SMKO-CR", Icon: Key, color: "#A78BFA",
    title: "Key Orchestration Messenger", stage: "preparing",
    desc: "ML-KEM-768 key rotation lifecycle; FISA-compliant escrow policy; deletion events sealed. Retention-beyond-epoch detectable." },
  { gp: "GP-#1168", id: "SMID-CR", Icon: Users, color: "#F59E0B",
    title: "Identity Continuity Messenger", stage: "preparing",
    desc: "Identity continuity across devices, relay nodes, air-gap crossings. ML-DSA-65 cross-device attestation sealed." },
  { gp: "GP-#1169", id: "SMAU-CR", Icon: Eye, color: "#60A5FA",
    title: "Audit Trail Messenger", stage: "preparing",
    desc: "Immutable per-thread audit chain (NIST AU-10). CMMC/FedRAMP evidence delivered without content disclosure." },
  { gp: "GP-#1170", id: "SMSD-CR", Icon: Globe, color: "#818CF8",
    title: "Sovereign Messenger Declaration", stage: "preparing",
    desc: "Master co-signed sovereignty receipt — BFS + Guardian Posse dual ML-DSA-65 — binding all 9 FAM-SMC chain roots." },
];

const COMPLIANCE = [
  { label: "CMMC Level 2", coverage: "AU/SC/AC", note: "Full comms audit trail per AU.2.042 — no gaps", color: "#00FFC8" },
  { label: "FedRAMP Moderate", coverage: "SC Family", note: "SMCC-CR + SMAU-CR deliver SC/AU evidence packages", color: "#60A5FA" },
  { label: "NERC CIP-005", coverage: "ESP Comms", note: "SMCC-CR binds comms to Electronic Security Perimeter", color: "#F59E0B" },
  { label: "NRC 10 CFR 73.54", coverage: "Nuclear Comms", note: "FSNC-CR + SMAG-CR bridge nuclear facility comms compliance", color: "#EF4444" },
];

const DIFFERENTIATORS = [
  {
    Icon: Network,
    color: "#818CF8",
    title: "VeriGate-Sealed Threads",
    body: "Every message conversation is anchored to the VeriGate CRTA chain. A single SMVG-CR receipt proves thread integrity to any auditor — no platform access required. The VeriGate root cannot be back-filled.",
  },
  {
    Icon: Server,
    color: "#00E5FF",
    title: "GP Zero-Knowledge Relay",
    body: "The GP relay routes ciphertext it cannot decrypt. An SMRR-CR custody receipt seals relay node identity, delivery timestamp, and payload digest. Even a fully-compromised relay node cannot reconstruct session keys or plaintext.",
  },
  {
    Icon: WifiOff,
    color: "#60A5FA",
    title: "Air-Gap / Offline Bridge",
    body: "When the network is gone, the relay stores-and-forwards under an SMAG-CR receipt. The sovereignty chain bridges the gap — chain continuity is maintained across the crossing without exposing classification or content.",
  },
  {
    Icon: Zap,
    color: "#EF4444",
    title: "VeriGate C2 Command Priority",
    body: "Priority messages from the VeriGate C2 platform carry an SMC2-CR receipt. Session escalation, priority command injection, and C2 link authentication are sealed — unauthorized command promotion is chain-detectable.",
  },
];

export default function SovereignMessengerService() {
  return (
    <div className="min-h-screen bg-[#050A14] text-white relative overflow-hidden">
      <PageMeta
        title="Sovereign Messenger Service — Brown Federal Services × Guardian Posse"
        description="Managed government-grade secure communications: VeriGate-sealed threads, GP zero-knowledge relay, air-gap comms bridge, CMMC L2/FedRAMP/NERC CIP-005 compliance. FAM-SMC GP-#1161–#1170."
        path="/sovereign-messenger-service"
      />
      <div className="pcm-grid-bg" />

      {/* ── Hero ──────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 pt-20 pb-14 px-4 text-center">
        {/* Co-brand badges */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#818CF8]/40 bg-[#818CF8]/10 text-[#818CF8] text-xs font-mono">
            <Building2 className="w-3.5 h-3.5" />
            Brown Federal Services
          </span>
          <span className="text-white/30 text-xs font-mono">×</span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono">
            <Shield className="w-3.5 h-3.5" />
            Guardian Posse™
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#F97316]/30 bg-[#F97316]/10 text-[#F97316] text-xs font-mono">
            <span className="w-2 h-2 rounded-full bg-[#F97316] animate-pulse" />
            Managed Service · FAM-SMC
          </span>
        </div>

        <h1 className="text-4xl md:text-6xl font-black leading-tight mb-4">
          Sovereign Messenger<br />
          <span className="text-[#818CF8]">as a Service</span>
        </h1>

        <p className="text-lg text-white/85 max-w-2xl mx-auto mb-3">
          Post-quantum secure messaging with VeriGate-sealed thread receipts, GP zero-knowledge relay,
          and air-gap bridge capability — managed and co-deployed by Brown Federal Services and Guardian Posse
          for government programs where every message is evidence.
        </p>
        <p className="text-sm text-white/60 max-w-xl mx-auto mb-8 font-mono">
          CMMC L2 · FedRAMP Moderate · NERC CIP-005 · NRC 10 CFR 73.54 · NSA CNSA 2.0 · ML-KEM-768 / ML-DSA-65
        </p>

        {/* Stats */}
        <div className="inline-grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {[
            { n: "10", l: "GP Patents", s: "FAM-SMC minted" },
            { n: "3", l: "Compliance Tiers", s: "CUI → Air-Gap" },
            { n: "Blind", l: "Relay Model", s: "Zero-knowledge" },
            { n: "Dual", l: "Authority Seal", s: "BFS + GP co-sign" },
          ].map(s => (
            <div key={s.l} className="border border-white/10 bg-white/[0.03] rounded-xl p-4 text-center min-w-[110px]">
              <div className="font-mono text-2xl font-black text-[#818CF8] leading-none mb-1">{s.n}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-white font-semibold mb-0.5">{s.l}</div>
              <div className="text-[11px] text-white/50">{s.s}</div>
            </div>
          ))}
        </div>

        {/* CTA row */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href="https://brownfederalservices.com"
            target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#818CF8] text-white font-black text-base hover:bg-[#6366F1] transition-colors"
          >
            <Building2 className="w-4 h-4" />
            Request Deployment via BFS
          </a>
          <Link href="/pq-messenger"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-[#00FFC8]/30 text-[#00FFC8] font-semibold text-sm hover:border-[#00FFC8]/60 transition-colors">
            PQ Messenger App
            <ChevronRight className="w-4 h-4" />
          </Link>
          <Link href="/secure-comms"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 text-white/80 font-semibold text-sm hover:border-white/40 transition-colors">
            Secure Comms Hub
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ── "Brown Federal deploys. Guardian Posse governs." ─────────────────── */}
      <section className="relative z-10 py-8 px-4 border-y border-white/8 bg-white/[0.02]">
        <div className="max-w-3xl mx-auto text-center">
          <p className="text-lg font-bold text-white/90 tracking-wide">
            Brown Federal Services deploys.<span className="text-[#818CF8] mx-2">·</span>Guardian Posse governs.
          </p>
          <p className="text-sm text-white/55 mt-2 font-mono">
            BFS brings DOE executive relationships and program controls. GP provides the cryptographic sovereignty layer — VeriGate receipts, GP relay, and compliance evidence — before any message reaches a regulator.
          </p>
        </div>
      </section>

      {/* ── Technical Differentiators ──────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <span className="text-xs font-mono text-[#818CF8]/70 uppercase tracking-widest">Architecture</span>
            <h2 className="text-2xl font-bold text-white mt-2">Four Sovereign Layers — No Weak Points</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {DIFFERENTIATORS.map(d => (
              <div key={d.title} className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
                <div className="flex items-start gap-4">
                  <div className="p-2.5 rounded-xl shrink-0" style={{ background: `${d.color}18` }}>
                    <d.Icon className="w-5 h-5" style={{ color: d.color }} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white mb-2">{d.title}</h3>
                    <p className="text-xs text-white/75 leading-relaxed">{d.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Service Tiers ─────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 bg-white/[0.02] border-y border-white/8">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <span className="text-xs font-mono text-[#00FFC8]/70 uppercase tracking-widest">Service Tiers</span>
            <h2 className="text-2xl font-bold text-white mt-2">Right-Sized for Your Program</h2>
            <p className="text-sm text-white/60 mt-2 max-w-lg mx-auto">
              All tiers include managed key operations, VeriGate thread seals, and GP relay. Upgrade at any point — receipts chain continuously across tier changes.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {TIERS.map(t => (
              <div key={t.name} className="rounded-xl border p-6 relative" style={{ borderColor: `${t.color}30`, background: `${t.color}06` }}>
                {t.badge && (
                  <div className="absolute -top-3 left-6">
                    <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-full border" style={{ color: t.color, borderColor: `${t.color}50`, background: `${t.color}18` }}>{t.badge}</span>
                  </div>
                )}
                <div className="mb-1">
                  <span className="text-[11px] font-mono uppercase tracking-widest" style={{ color: `${t.color}99` }}>{t.tag}</span>
                </div>
                <h3 className="text-lg font-black text-white mb-0.5" style={{ color: t.color }}>{t.name}</h3>
                <p className="text-xs text-white/50 font-mono mb-5">{t.sub}</p>
                <ul className="space-y-2.5">
                  {t.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-white/80">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: t.color }} />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Compliance Posture ────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <span className="text-xs font-mono text-[#F97316]/70 uppercase tracking-widest">Compliance Posture</span>
            <h2 className="text-2xl font-bold text-white mt-2">Evidence-First — Not Evidence-Later</h2>
            <p className="text-sm text-white/60 mt-2 max-w-lg mx-auto">
              Every compliance framework is satisfied by sealed receipts, not by system-access assertions. Auditors verify receipts with public keys only.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {COMPLIANCE.map(c => (
              <div key={c.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-5 flex items-start gap-4">
                <div className="p-2.5 rounded-xl shrink-0" style={{ background: `${c.color}15` }}>
                  <Shield className="w-5 h-5" style={{ color: c.color }} />
                </div>
                <div>
                  <div className="text-xs font-mono text-white/50 mb-0.5">{c.coverage}</div>
                  <h3 className="text-sm font-bold text-white mb-1">{c.label}</h3>
                  <p className="text-xs text-white/65 leading-relaxed">{c.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAM-SMC Patent Inventory ──────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 bg-white/[0.02] border-y border-white/8">
        <div className="max-w-6xl mx-auto">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-1 h-8 rounded-full bg-[#818CF8] shrink-0" />
              <div>
                <span className="text-[13px] font-mono font-bold uppercase tracking-[0.2em] text-[#818CF8]">FAM-SMC · GP-#1161–1170 · 10 inventions</span>
                <h2 className="text-lg font-bold text-white">Sovereign Messenger C2 Chain</h2>
              </div>
            </div>
            <p className="text-sm text-white/60 ml-4 pl-3 border-l border-white/10">
              10 pending patent claims. Every receipt is machine-readable and human-interpretable without platform access. 
              The SMSD-CR (GP-#1170) is co-signed by Brown Federal Services and Guardian Posse — dual ML-DSA-65 authority.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                <div className="flex items-start gap-4">
                  <div className="p-2.5 rounded-xl shrink-0" style={{ background: `${inv.color}18` }}>
                    <inv.Icon className="w-5 h-5" style={{ color: inv.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[13px] font-mono" style={{ color: `${inv.color}99` }}>{inv.gp} · {inv.id}</span>
                      <span className="text-[11px] font-mono text-white/40">stage: {inv.stage}</span>
                    </div>
                    <h3 className="text-sm font-bold text-white mb-1">{inv.title}</h3>
                    <p className="text-xs text-white/70 leading-relaxed">{inv.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 text-center">
            <Link href="/secure-comms#fam-smc"
              className="inline-flex items-center gap-2 text-sm text-[#818CF8] hover:text-white transition-colors font-mono">
              View full FAM-SMC family in Secure Comms Hub
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Connection Map ─────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-xs font-mono text-white/50 uppercase tracking-widest">Connected Platform</span>
            <h2 className="text-2xl font-bold text-white mt-2">Every GP Product Feeds the Service</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { href: "/verigate-pi-testbed", color: "#00FFC8", Icon: Shield, label: "VeriGate", sub: "Thread + relay receipt roots" },
              { href: "/pq-messenger", color: "#818CF8", Icon: Radio, label: "PQ Messenger", sub: "ML-KEM-768 group messaging app" },
              { href: "/secure-comms", color: "#F97316", Icon: Layers, label: "Secure Comms Hub", sub: "101 inventions, 12 families" },
              { href: "/pq-messenger-bridge", color: "#60A5FA", Icon: Network, label: "Messenger Bridge", sub: "Cross-platform relay bridge" },
              { href: "/offline-governance-proof", color: "#34D399", Icon: WifiOff, label: "Offline Governance", sub: "Air-gap proof chain" },
              { href: "/brown-ai-fde", color: "#F59E0B", Icon: Building2, label: "Brown AI FDE", sub: "BFS × GP federal programs" },
            ].map(l => (
              <Link key={l.label} href={l.href}
                className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06] transition-all group">
                <div className="p-2 rounded-lg shrink-0" style={{ background: `${l.color}18` }}>
                  <l.Icon className="w-4 h-4" style={{ color: l.color }} />
                </div>
                <div>
                  <div className="text-sm font-bold text-white group-hover:text-[#818CF8] transition-colors">{l.label}</div>
                  <div className="text-[11px] text-white/50">{l.sub}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ───────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-16 px-4 text-center border-t border-white/8">
        <PcmCellGrid className="opacity-10 mb-8 mx-auto max-w-xs" />
        <h2 className="text-3xl font-black text-white mb-3">
          Every message is evidence.<br />
          <span className="text-[#818CF8]">Govern it accordingly.</span>
        </h2>
        <p className="text-sm text-white/60 max-w-lg mx-auto mb-8 font-mono">
          SMSD-CR · GP-#1170 · Dual ML-DSA-65 authority seal · Brown Federal Services + Guardian Posse
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href="https://brownfederalservices.com"
            target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#818CF8] text-white font-black text-base hover:bg-[#6366F1] transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Contact Brown Federal Services
          </a>
          <Link href="/secure-comms"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-[#818CF8]/30 text-[#818CF8] font-semibold text-sm hover:border-[#818CF8]/60 transition-colors">
            Explore Secure Comms Hub
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
