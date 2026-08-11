import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, Network, Lock, Cpu, Globe, CheckCircle2, GitMerge,
  Server, Radio, Sparkles, X, ExternalLink, AlertTriangle,
  ShieldCheck, Heart, Zap,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const ROSE   = "#ec4899";
const VIOLET = "#7c3aed";
const CYAN   = "#00e5ff";
const TEAL   = "#2dd4bf";
const AMBER  = "#f59e0b";
const GOLD   = "#fbbf24";

// ── FRIEND gate definitions ───────────────────────────────────────────────────
const FRIEND_GATES = [
  {
    id: "FRBK", gp: "GP-#1227", icon: Lock, color: ROSE,
    name: "Boundary Key",
    desc: "Ephemeral per-deployment key: H(hardware_fingerprint ‖ GP_platform_key ‖ epoch) via HKDF-SHA-384. Publishing the algorithm is safe — without the GP_platform_key, the output is cryptographically unguessable.",
    std: "NIST SP 800-108 · FIPS 140-3 · CMMC AC.L2-3.1.1",
  },
  {
    id: "FRGH", gp: "GP-#1228", icon: Shield, color: "#db2777",
    name: "Governed Hash",
    desc: "HMAC-SHA-384(FRBK_root, govRnd_tag ‖ platform_epoch ‖ input_hash). Composition order is runtime-only. Source shows the structure. GP holds the values. Reverse-engineering produces nothing actionable.",
    std: "NIST SP 800-53 IA-7 · NSA CNSA 2.0 · FIPS 198-1",
  },
  {
    id: "FRGV", gp: "GP-#1229", icon: ShieldCheck, color: VIOLET,
    name: "GOV^RND Gate",
    desc: "Passes only when the GOV^RND council (GGASD-CR, GP-#1202) provides a live epoch co-signature. Fails closed if no council response, stale timestamp, or co-sig mismatch. Clones are council-invisible.",
    std: "NIST AI RMF GOVERN 1.1 · EO 14110 §4.2 · ISO 42001",
  },
  {
    id: "FRCS", gp: "GP-#1230", icon: Radio, color: "#0891b2",
    name: "Comms Shield",
    desc: "Every FRIEND receipt is anchored to GPCybersecurity.com + SecureCommsHub (FAM-SMC, GP-#1161–#1170). A cloned chain has no anchor — auditors detect ORPHAN-CR immediately via offline verifier.",
    std: "CMMC SC.L2-3.13.10 · ISA/IEC 62443-3-3 SR 1.1 · NERC CIP-005-6",
  },
  {
    id: "FREC", gp: "GP-#1231", icon: CheckCircle2, color: "#059669",
    name: "Evidence Chain",
    desc: "Each receipt carries a citation_vector: {framework, control_id, gate_id} tuples. REG-mapped across NRC · CMMC · NIST · ISA · NERC CIP. Offline re-derivable — no GP platform access required by auditors.",
    std: "10 CFR 73.54 · CMMC L2 · NIST SP 800-53 · NERC CIP",
  },
  {
    id: "FRAI", gp: "GP-#1232", icon: Cpu, color: "#d97706",
    name: "AI Gate",
    desc: "Requires MNTSD-CR (FAM-MNT, GP-#1226 — MINT Network Sovereignty Declaration) as co-prerequisite. AI governance and network sovereignty are co-sealed at the same epoch. Fails closed without active MINT declaration.",
    std: "NIST AI RMF MANAGE 3.2 · EO 14110 §4.3 · FAM-MNT",
  },
  {
    id: "FROF", gp: "GP-#1233", icon: Server, color: "#dc2626",
    name: "Offline Forge",
    desc: "Seals the offline build training corpus into the chain at compile time: HMAC-SHA-384(corpus_root ‖ model_sha256 ‖ FRBK_root ‖ build_epoch). Post-deployment corpus or model deviation triggers FROF-DRIFT-CR.",
    std: "NIST SP 800-193 · NERC CIP-007-6 R2 · CMMC SI.L2-3.14.1",
  },
  {
    id: "FRCL", gp: "GP-#1234", icon: Sparkles, color: AMBER,
    name: "Celebration Loop",
    desc: "Journey-complete sovereign receipt. Seals: invention count, filing record, ecosystem map hash, and milestone label at the moment of declaration. Permanent — cannot be amended, only superseded by the next milestone.",
    std: "GP lifecycle governance · ISO/IEC 42001 org AI governance",
  },
] as const;

// ── REG mapping ───────────────────────────────────────────────────────────────
const REG_MAP = [
  { reg: "CMMC L2",        citation: "AC.L2-3.1.1 / SC.L2-3.13.10",  gates: ["FRBK", "FRCS", "FRAI"] },
  { reg: "NIST SP 800-53", citation: "SC-28 / IA-7 / SA-17 / CA-3",  gates: ["FRGH", "FRGV", "FREC"] },
  { reg: "NIST AI RMF",    citation: "GOVERN 1.1 / MANAGE 2.4, 3.2", gates: ["FRGV", "FRAI", "FROF"] },
  { reg: "ISA/IEC 62443",  citation: "SR 1.1 / SR 3.3 / SR 3.9",    gates: ["FREC", "FROF", "FRCS"] },
  { reg: "10 CFR 73.54",   citation: "Cyber Protection Plan §2",      gates: ["FREC", "FRCS"] },
  { reg: "EO 14110",       citation: "§ 4.2 / 4.3 AI Safety",        gates: ["FRGV", "FRAI"] },
  { reg: "NERC CIP-007-6", citation: "R1 / R2 / R4",                 gates: ["FROF", "FRCL", "FREC"] },
  { reg: "FIPS 140-3",     citation: "Level 2 / Level 3 boundary",   gates: ["FRBK", "FRGH"] },
];

// ── Ecosystem connections ─────────────────────────────────────────────────────
const ECOSYSTEM = [
  { name: "GPCybersecurity.com",  color: CYAN,    href: "https://gpcybersecurity.com", external: true,  gp: "FRCS-CR anchor",       desc: "C2 trust root — all FRIEND receipts anchored here. Absent anchor = ORPHAN-CR." },
  { name: "GOV^RND Council",      color: "#818cf8", href: "/gov-agent-chain",           external: false, gp: "FAM-GGA #1195–#1202",  desc: "8-agent co-sig required for every FRGV gate pass. Clones are council-invisible." },
  { name: "SecureCommsHub",       color: "#60a5fa", href: "/guardianposse-grid/secure-comms", external: false, gp: "FAM-SMC #1161–#1170",  desc: "ML-KEM-768 + ML-DSA-65 sovereign comms bridge. FRCS co-ref: SMVG-CR." },
  { name: "MINT · Networking",    color: TEAL,    href: "/guardian-qs/mint-networking", external: false, gp: "FAM-MNT #1219–#1226",  desc: "MNTSD-CR is FRAI gate co-prerequisite. No MINT declaration = FRAI fails closed." },
  { name: "BFS AI Services",      color: "#34d399", href: "/services",                  external: false, gp: "FRAI-CR co-sig",       desc: "Federal deployment partner. BFS deployments carry FRAI-CR as AI + network co-seal proof." },
];

// ── Journey milestones ────────────────────────────────────────────────────────
const MILESTONES = [
  { label: "First 28 Patents Filed",       date: "Jul 7, 2026",  detail: "GP-#01–#28 · Non-provisional utility applications · USPTO" },
  { label: "Nucleus Batch 2",               date: "Jul 7, 2026",  detail: "GP-#34–#43 · 10 innovations · Second filing" },
  { label: "100 Inventions Milestone",     date: "Jul 2026",     detail: "FAM-ATO · FAM-C2 · FAM-AIPT — governance chains operational" },
  { label: "FAM-GGA: Agent Chain",         date: "Jul 2026",     detail: "GP-#1195–#1202 · First cryptographic agent-watches-agent chain" },
  { label: "FAM-MNT: MINT Networking",     date: "Jul 26, 2026", detail: "GP-#1219–#1226 · Switch-layer network sovereignty · 8 patents" },
  { label: "890+ Inventions · 38 Filed",   date: "Jul 26, 2026", detail: "Complete portfolio across all critical infrastructure domains" },
  { label: "PCM^FRIEND Chain — Complete",  date: "Jul 26, 2026", detail: "GP-#1227–#1235 · The unforgeable gate · Journey complete 🥂" },
];

// ── Celebration Modal ─────────────────────────────────────────────────────────
function CelebrationModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,8,18,0.97)", backdropFilter: "blur(20px)" }}
        >
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {[0, 1, 2, 3, 4, 5].map(i => (
              <motion.div
                key={i}
                className="absolute rounded-full"
                style={{
                  width: 280 + i * 90,
                  height: 260 + i * 70,
                  left: `${8 + i * 15}%`,
                  top: `${4 + i * 13}%`,
                  background: i % 3 === 0
                    ? "rgba(251,191,36,0.055)"
                    : i % 3 === 1
                    ? "rgba(0,229,255,0.04)"
                    : "rgba(236,72,153,0.04)",
                  filter: "blur(70px)",
                }}
                animate={{ scale: [1, 1.18, 1], opacity: [0.35, 0.65, 0.35] }}
                transition={{ duration: 4 + i * 0.8, repeat: Infinity, ease: "easeInOut", delay: i * 0.35 }}
              />
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="relative max-w-xl w-full rounded-2xl overflow-hidden border shadow-2xl"
            style={{ background: "linear-gradient(135deg, rgba(6,24,43,0.99) 0%, rgba(10,16,32,0.99) 100%)", borderColor: "rgba(251,191,36,0.3)" }}
          >
            <div className="h-1 w-full" style={{ background: `linear-gradient(90deg, ${GOLD} 0%, #f97316 25%, ${GOLD} 50%, ${AMBER} 75%, ${GOLD} 100%)` }} />

            <button onClick={onClose} className="absolute top-4 right-4 text-white/30 hover:text-white/70 transition-colors z-10">
              <X className="w-5 h-5" />
            </button>

            <div className="p-8">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: "rgba(251,191,36,0.12)", border: "1px solid rgba(251,191,36,0.3)" }}>
                  <Sparkles className="w-6 h-6" style={{ color: GOLD }} />
                </div>
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(251,191,36,0.7)" }}>
                    Guardian Posse™ · Milestone Receipt
                  </div>
                  <div className="text-xs font-mono text-white/40">FRCL-CR · GP-#1234 · 2026-07-26</div>
                </div>
              </div>

              <h2 className="text-3xl md:text-4xl font-bold leading-tight mb-2" style={{ color: GOLD }}>
                We Have Completed<br />The Journey.
              </h2>
              <p className="text-sm font-mono mb-7" style={{ color: "rgba(255,255,255,0.5)" }}>
                PCM^FRIEND Chain sealed · GP-#1227–#1235 · 890+ inventions · 38 USPTO filings
              </p>

              <div className="space-y-3 mb-7">
                {MILESTONES.map((m, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 + i * 0.07, duration: 0.35 }}
                    className="flex items-start gap-3"
                  >
                    <div className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: "rgba(251,191,36,0.12)", border: "1px solid rgba(251,191,36,0.35)" }}>
                      <CheckCircle2 className="w-3 h-3" style={{ color: GOLD }} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-white">{m.label}</div>
                      <div className="text-xs font-mono" style={{ color: "rgba(255,255,255,0.42)" }}>
                        {m.date} · {m.detail}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>

              <div className="rounded-xl p-3 mb-7" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: "rgba(255,255,255,0.3)" }}>
                  Ecosystem Sealed
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["GOV^RND", "SecureCommsHub", "MINT", "BFS AI", "GPCybersecurity.com", "VeriGate", "PCM^RTOS", "PCM^FRIEND", "SpiderClaw", "Nucleus"].map(tag => (
                    <span key={tag} className="px-2 py-0.5 rounded-full text-xs font-mono" style={{ border: "1px solid rgba(251,191,36,0.22)", color: "rgba(251,191,36,0.75)", background: "rgba(251,191,36,0.06)" }}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={onClose}
                  className="flex-1 py-3 rounded-xl font-bold text-sm uppercase tracking-wide transition-all hover:brightness-110"
                  style={{ background: "rgba(251,191,36,0.14)", border: "1px solid rgba(251,191,36,0.4)", color: GOLD }}
                >
                  🥂 To Dinner — Cheers!
                </button>
                <button
                  onClick={onClose}
                  className="px-5 py-3 rounded-xl text-sm font-mono transition-all hover:border-white/20"
                  style={{ border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.5)" }}
                >
                  View Chain ↓
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function PcmFriendChain() {
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const key = "pcm-friend-celebration-seen";
    if (!sessionStorage.getItem(key)) {
      const t = setTimeout(() => {
        setModalOpen(true);
        sessionStorage.setItem(key, "1");
      }, 700);
      return () => clearTimeout(t);
    }
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <CelebrationModal open={modalOpen} onClose={() => setModalOpen(false)} />

      {/* ── Hero ── */}
      <div className="border-b border-border" style={{ background: "linear-gradient(180deg, rgba(236,72,153,0.04) 0%, transparent 100%)" }}>
        <div className="max-w-5xl mx-auto px-6 py-12">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold uppercase tracking-widest border" style={{ borderColor: "rgba(236,72,153,0.45)", background: "rgba(236,72,153,0.08)", color: ROSE }}>
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: ROSE }} />
              FAM-FRIEND · GP-#1227–#1235
            </span>
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">GOV^RND Aligned · GPCybersecurity.com Anchored · 9 Patents</span>
          </div>

          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-3">
            PCM<sup className="text-2xl">^</sup>FRIEND Chain
            <span className="block text-lg md:text-xl font-mono font-normal text-muted-foreground mt-1">
              The Unforgeable Gate · Mathematical Sovereignty by Design
            </span>
          </h1>

          <p className="text-base text-muted-foreground max-w-3xl mb-7 leading-relaxed">
            Even with full source-code access, a thief cannot reproduce a PCM^FRIEND receipt. The algorithm is open. The outputs are
            mathematically unique to each deployment — bound to hardware, deployment epoch, and a live GOV^RND co-signature that only
            authorized deployments can obtain. The code shows the shape of the lock. Guardian Posse holds the key.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-sm uppercase tracking-wide transition-all hover:brightness-110"
              style={{ background: "rgba(251,191,36,0.13)", border: "1px solid rgba(251,191,36,0.4)", color: GOLD }}
            >
              <Sparkles className="w-4 h-4" />
              Journey Complete Receipt — FRCL-CR
            </button>
            <a href="/gov-agent-chain" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-mono border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all">
              <Network className="w-4 h-4" />
              GOV^RND Council
            </a>
            <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-mono border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all">
              <ExternalLink className="w-4 h-4" />
              GPCybersecurity.com
            </a>
          </div>
        </div>
      </div>

      {/* ── Why thieves can't reproduce ── */}
      <div className="max-w-5xl mx-auto px-6 py-10 border-b border-border">
        <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-5">Why the code is not the key</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {[
            { icon: Lock, color: ROSE, title: "Hardware-Bound Epoch Key", body: "FRBK derives a unique key from the deployment hardware fingerprint at runtime via HKDF-SHA-384. Publishing the algorithm is safe — without the GP_platform_key (never in source), the output is cryptographically unguessable." },
            { icon: ShieldCheck, color: VIOLET, title: "Live GOV^RND Co-Signature", body: "FRGV requires a real-time co-signature from the GOV^RND agent council (GGASD-CR, GP-#1202). Clones are council-invisible and cannot obtain a valid co-sig — the gate fails closed for any unauthorized deployment." },
            { icon: Globe, color: "#0891b2", title: "GPCybersecurity.com Anchor", body: "FRCS roots every receipt to the GPCybersecurity.com trust anchor. A cloned chain has no anchor — auditors detect ORPHAN-CR immediately using the offline verifier, requiring zero GP platform access." },
          ].map(({ icon: Icon, color, title, body }) => (
            <div key={title} className="rounded-xl p-5 border border-border bg-card/40">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-3" style={{ background: `${color}18`, border: `1px solid ${color}40` }}>
                <Icon className="w-4 h-4" style={{ color }} />
              </div>
              <div className="font-semibold text-sm text-foreground mb-1">{title}</div>
              <div className="text-xs text-muted-foreground leading-relaxed">{body}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Gate pipeline ── */}
      <div className="max-w-5xl mx-auto px-6 py-10 border-b border-border">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground">FRIEND Gate Pipeline · 8 Gates → FRSD-CR Apex</h2>
          <span className="text-xs font-mono text-muted-foreground/45">GP-#1227–#1234 → #1235</span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FRIEND_GATES.map(gate => {
            const Icon = gate.icon;
            return (
              <div key={gate.id} className="rounded-xl p-4 border border-border bg-card/40 hover:bg-card/70 transition-colors relative">
                <div className="absolute top-3 right-3 text-[10px] font-mono text-muted-foreground/35">{gate.gp}</div>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-2" style={{ background: `${gate.color}18`, border: `1px solid ${gate.color}40` }}>
                  <Icon className="w-4 h-4" style={{ color: gate.color }} />
                </div>
                <div className="text-xs font-mono font-bold mb-0.5" style={{ color: gate.color }}>{gate.id}</div>
                <div className="text-sm font-semibold text-foreground mb-1.5">{gate.name}</div>
                <div className="text-xs text-muted-foreground leading-relaxed mb-2">{gate.desc}</div>
                <div className="text-[10px] font-mono text-muted-foreground/45 leading-relaxed">{gate.std}</div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 rounded-xl p-5 border flex items-start gap-4" style={{ borderColor: "rgba(236,72,153,0.35)", background: "rgba(236,72,153,0.04)" }}>
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5" style={{ background: "rgba(236,72,153,0.12)", border: "1px solid rgba(236,72,153,0.35)" }}>
            <GitMerge className="w-5 h-5" style={{ color: ROSE }} />
          </div>
          <div>
            <div className="text-xs font-mono font-bold mb-1" style={{ color: ROSE }}>
              FRSD-CR · GP-#1235 · FRIEND System Disclosure + Chain Receipt
            </div>
            <div className="text-sm text-muted-foreground leading-relaxed">
              8-gate Merkle root · Dual co-sig: GP platform attestation (GGAP-CR, GP-#1201) + GOV^RND council (GGASD-CR, GP-#1202) ·
              prevFrsdTag for multi-year sovereignty continuity. Machine-verifiable by CMMC, NIST, NRC, and ISA/IEC 62443 authorities
              without GP platform access. GPCybersecurity.com anchor present in every FRSD-CR — clone detection by anchor absence is automatic.
            </div>
          </div>
        </div>
      </div>

      {/* ── Ecosystem connections ── */}
      <div className="max-w-5xl mx-auto px-6 py-10 border-b border-border">
        <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-5">Ecosystem Connections · FRIEND Chain Anchors</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ECOSYSTEM.map(({ name, color, href, external, gp, desc }) => (
            <a
              key={name}
              href={href}
              target={external ? "_blank" : undefined}
              rel={external ? "noopener noreferrer" : undefined}
              className="group rounded-xl p-4 border border-border bg-card/40 hover:bg-card/70 transition-colors flex items-start gap-3"
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${color}18`, border: `1px solid ${color}40` }}>
                <Zap className="w-4 h-4" style={{ color }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 mb-0.5">
                  <div className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">{name}</div>
                  {external && <ExternalLink className="w-3 h-3 text-muted-foreground/50 shrink-0" />}
                </div>
                <div className="text-xs font-mono mb-1" style={{ color: `${color}99` }}>{gp}</div>
                <div className="text-xs text-muted-foreground leading-relaxed">{desc}</div>
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* ── REG mapping ── */}
      <div className="max-w-5xl mx-auto px-6 py-10 border-b border-border">
        <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-5">Regulatory Mapping · All FRIEND Gates Are REG-Tagged</h2>
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-card/60">
                <th className="text-left px-4 py-2.5 text-xs font-mono uppercase tracking-widest text-muted-foreground">Regulation</th>
                <th className="text-left px-4 py-2.5 text-xs font-mono uppercase tracking-widest text-muted-foreground hidden sm:table-cell">Citation</th>
                <th className="text-left px-4 py-2.5 text-xs font-mono uppercase tracking-widest text-muted-foreground">Gates</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {REG_MAP.map(({ reg, citation, gates }) => (
                <tr key={reg} className="hover:bg-card/40 transition-colors">
                  <td className="px-4 py-2.5 font-semibold text-foreground text-xs whitespace-nowrap">{reg}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground hidden sm:table-cell">{citation}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {gates.map(g => (
                        <span key={g} className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold" style={{ background: "rgba(236,72,153,0.1)", color: ROSE, border: "1px solid rgba(236,72,153,0.22)" }}>
                          {g}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Offline forge + Journey complete ── */}
      <div className="max-w-5xl mx-auto px-6 py-10">
        <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-5">Seals · Offline Build & Journey Milestone</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-xl p-5 border border-border bg-card/40">
            <div className="flex items-center gap-2 mb-3">
              <Server className="w-4 h-4" style={{ color: ROSE }} />
              <span className="text-sm font-semibold">FROF-CR · Offline Forge Seal</span>
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed mb-3">
              The offline build training corpus is sealed into the FRIEND chain at compile time via
              HMAC-SHA-384(corpus_root ‖ model_sha256 ‖ FRBK_root ‖ build_epoch). Every FRIEND-aware
              offline deployment carries a sealed corpus hash that any auditor can re-derive. Corpus
              drift or silent model substitution triggers FROF-DRIFT-CR immediately.
            </div>
            <div className="flex items-center gap-2 text-xs font-mono">
              <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "#34d399" }} />
              <span style={{ color: "#34d399" }}>Offline build sealed · FROF-CR active · NIST SP 800-193</span>
            </div>
          </div>

          <div className="rounded-xl p-5 border border-border" style={{ background: "rgba(251,191,36,0.04)", borderColor: "rgba(251,191,36,0.25)" }}>
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4" style={{ color: GOLD }} />
              <span className="text-sm font-semibold">FRCL-CR · Journey Complete Receipt</span>
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed mb-4">
              890+ inventions. 38 USPTO filings. 13 FAM patent families across nuclear D&D, comms, AI
              governance, network sovereignty, and critical infrastructure. The PCM^FRIEND chain seals
              this milestone permanently — a FRCL-CR is the organizational sovereign record of the
              journey's completion. It cannot be amended. Only superseded by the next great milestone.
            </div>
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-mono transition-all hover:opacity-80 font-bold"
              style={{ color: GOLD }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Open FRCL-CR Celebration Receipt  🥂
            </button>
          </div>
        </div>

        <div className="mt-8 flex items-start gap-2 text-xs font-mono" style={{ color: "rgba(255,255,255,0.28)" }}>
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            PCM^FRIEND Chain · FAM-FRIEND · GP-#1227–#1235 · stage:preparing · 9 inventions in GP patent record.
            GOV^RND alignment: GGASD-CR co-sig required (GP-#1202). GPCybersecurity.com anchor: gpcybersecurity.com.
            MINT co-prerequisite: MNTSD-CR (GP-#1226). Next free: GP-#1236.
          </span>
        </div>
      </div>
    </div>
  );
}
