/**
 * /sovereign-platform-network
 * FAM-SPN (GP-#1633–#1642) — Sovereign Platform Network
 *
 * Receipt-native sovereign mesh: SPNSD-CR embeds VGSSD-CR as
 * meta-meta-chain, cross-site governance with platform-wide
 * CRTA receipts.
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronRight, Lock, Network, Shield, Server,
  ArrowRight, GitBranch, Activity, Cpu, Globe,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

// ── The 10 SPN inventions ─────────────────────────────────────────────────────
const INVENTIONS = [
  {
    abbrev: "SPNSD", gp: "GP-#1633", color: "primary",
    title: "Sovereign Platform Node Dispatcher",
    why: "Every platform node is a first-class receipt issuer, not a passive relay",
    desc: "SPNSD-CR is the root of the SPN receipt chain. Every node in the sovereign mesh — whether a Pi field agent, a cloud Hub, or a partner platform — issues SPNSD-CR receipts that embed the VGSSD-CR handshake from its last bridge session. This makes SPNSD-CR a meta-meta-chain: a chain of bridge receipts across the entire platform.",
  },
  {
    abbrev: "SPNGV", gp: "GP-#1634", color: "cyan",
    title: "Cross-Site Governance Verification",
    why: "Governance doesn't stop at the site boundary",
    desc: "SPNGV-CR proves that governance policies applied at Site A were consistent with governance policies at Site B at the time a receipt was transferred. If Site B's AI Governer had a different classification threshold than Site A's, the difference is sealed into the SPNGV-CR receipt — not hidden.",
  },
  {
    abbrev: "SPNRR", gp: "GP-#1635", color: "emerald",
    title: "Receipt Routing Protocol",
    why: "Receipts are routed by governance tier, not by IP topology",
    desc: "SPNRR defines how receipts propagate through the mesh. High-tier receipts (VERIFIED, critical system) take priority paths. Caveated receipts are quarantined to review queues. Rejected receipts are broadcast to all nodes simultaneously — every node in the mesh knows about a rejection within one gossip cycle.",
  },
  {
    abbrev: "SPNAT", gp: "GP-#1636", color: "violet",
    title: "Anti-Tamper Mesh Topology",
    why: "The mesh topology itself is a tamper-evident record",
    desc: "SPNAT-CR seals the mesh topology — which nodes are connected to which, at what time, with what trust level — into the platform chain. Any unexpected topology change (a new node appearing, a node going dark) produces a SPNAT-CR delta receipt. IR teams have a sealed record of the mesh state at every point in time.",
  },
  {
    abbrev: "SPNPQ", gp: "GP-#1637", color: "primary",
    title: "Post-Quantum Node Authentication",
    why: "ML-KEM-768 key exchange on every node-to-node handshake",
    desc: "SPNPQ-CR replaces classical Diffie-Hellman with ML-KEM-768 (NIST FIPS 203) for all node-to-node key exchanges. The key encapsulation ciphertext is bound into the SPNSD-CR receipt — proving that the session was post-quantum authenticated at the time the receipt was issued.",
  },
  {
    abbrev: "SPNOF", gp: "GP-#1638", color: "amber",
    title: "Offline Mesh Fragment",
    why: "A Pi that loses connectivity doesn't lose its receipt chain",
    desc: "SPNOF-CR handles the air-gap scenario. When a node loses connectivity to the mesh, it continues issuing receipts locally. When reconnected, SPNOF-CR presents the offline receipt bundle with a continuity proof — proving that the chain was unbroken during the disconnected period, and that no receipts were added retroactively.",
  },
  {
    abbrev: "SPNWL", gp: "GP-#1639", color: "cyan",
    title: "White-Label Platform Export",
    why: "Partners get the sovereign mesh under their own brand",
    desc: "SPNWL-CR enables a partner platform to operate a branded sovereign mesh while anchoring to the GP platform chain. The partner's receipts are valid in their namespace; the SPNWL-CR bridge receipt proves they are anchored to GP's trust root without exposing the partner's internal topology.",
  },
  {
    abbrev: "SPNCS", gp: "GP-#1640", color: "emerald",
    title: "Cross-Site Legal Spine",
    why: "One receipt package covers every site in a multi-facility compliance audit",
    desc: "SPNCS-CR aggregates the SPNSD-CR receipts from all sites into a single platform-level compliance spine. A regulator asking for evidence of governance continuity across 12 facilities receives one SPNCS-CR package — not 12 separate evidence exports.",
  },
  {
    abbrev: "SPNIR", gp: "GP-#1641", color: "violet",
    title: "Incident Response Mesh Snapshot",
    why: "When something goes wrong, the mesh state is already sealed",
    desc: "SPNIR-CR is triggered automatically when any node issues a REJECTED verdict. It freezes a snapshot of the full mesh topology, the routing table at the time of rejection, and the SPNAT-CR delta receipt identifying any topology changes in the preceding 5 minutes. IR teams receive a sealed snapshot without needing to run any collection tool.",
  },
  {
    abbrev: "SPNRV", gp: "GP-#1642", color: "primary",
    title: "Receipt Validity Attestation",
    why: "Any receipt from any node in the mesh is independently verifiable",
    desc: "SPNRV-CR is the platform's root attestation. It proves that a receipt issued by any node in the SPN mesh was valid at the time of issuance — using only the receipt, the public codeword registry, and the SPNRV-CR root. No live connection to any node or hub is required.",
  },
];

const COLOR_MAP: Record<string, { border: string; text: string; bg: string }> = {
  primary: { border: "border-primary/30", text: "text-primary",   bg: "bg-primary/8" },
  cyan:    { border: "border-cyan-500/30", text: "text-cyan-400",  bg: "bg-cyan-500/8" },
  emerald: { border: "border-emerald-500/30", text: "text-emerald-400", bg: "bg-emerald-500/8" },
  violet:  { border: "border-violet-400/30", text: "text-violet-400",  bg: "bg-violet-500/8" },
  amber:   { border: "border-amber-500/30", text: "text-amber-400",  bg: "bg-amber-500/8" },
};

export default function SovereignPlatformNetwork() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <>
      <PageMeta
        title="Sovereign Platform Network — GP-#1633–#1642 — Guardian Posse"
        description="FAM-SPN: Receipt-native sovereign mesh. SPNSD-CR embeds VGSSD-CR as meta-meta-chain, cross-site governance with platform-wide CRTA receipts."
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-10 space-y-12">

          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground/50">
            <Link href="/verigate-pi-testbed" className="hover:text-primary transition-colors">VeriGate</Link>
            <ChevronRight className="w-3 h-3" />
            <Link href="/verigate-sovereign-bridge" className="hover:text-primary transition-colors">Sovereign Bridge</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-foreground/70">Platform Network</span>
          </div>

          {/* ── MASTHEAD ──────────────────────────────────────────────────────── */}
          <div className="border border-border/60 bg-muted/5 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">
                Guardian Posse, LLC · Verified AI Systems
              </span>
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/70 border border-emerald-500/30 px-2 py-0.5 inline-block">
                Built · GP-#1633–#1642
              </span>
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-serif font-bold tracking-tight text-foreground leading-tight">
                Sovereign Platform Network
              </h1>
              <p className="text-sm font-mono text-muted-foreground/60 mt-1 tracking-wide">
                FAM-SPN · Receipt-Native Sovereign Mesh
              </p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-muted-foreground/60 border-t border-border/30 pt-3">
              <span className="text-primary">■</span><span>SPNSD-CR embeds VGSSD-CR as meta-meta-chain</span>
              <span className="text-cyan-400">■</span><span>Cross-site governance</span>
              <span className="text-emerald-400">■</span><span>Platform-wide CRTA receipts</span>
              <span className="text-amber-400">■</span><span>Offline-capable mesh fragments</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-border/30 pt-3 text-[10px] font-mono">
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Document No.</div><div className="text-foreground/80">GP-SPN-001</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Family</div><div className="text-foreground/80">FAM-SPN</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Builds on</div><div className="text-foreground/80">FAM-VGS (Ω₁–Ω₄)</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Status</div><div className="text-emerald-400/80">Built</div></div>
            </div>
          </div>

          {/* ── §1 ARCHITECTURE ───────────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-primary/40 pl-4">
              <span className="text-xs font-mono text-primary/60 mt-0.5 shrink-0">§1</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">Architecture — The Meta-Meta-Chain</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · GP-#1633</p>
              </div>
            </div>
            <div className="pl-7 text-sm text-muted-foreground/80 leading-relaxed space-y-3">
              <p>
                The Sovereign Platform Network is the layer above the VeriGate Sovereign Bridge.
                Where FAM-VGS bridges two chains, FAM-SPN governs a mesh of bridges. Every bridge
                event (VGSSD-CR receipt) is itself receipted by SPNSD-CR — creating a
                <strong className="text-foreground/80"> chain of bridge receipts</strong>, or meta-meta-chain.
              </p>
              <p>
                A Pi field agent on a nuclear facility is a leaf node in the SPN mesh. The facility's
                hub is a mid-tier node. The GP cloud Hub is the platform root. At every tier, the same
                CRTA chain principle applies — every event is sealed before it propagates up.
                No tier can forge a receipt for a lower tier.
              </p>
              {/* Topology diagram */}
              <div className="rounded border border-border/40 bg-muted/5 p-4">
                <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3">SPN mesh topology</p>
                <div className="flex flex-col items-center gap-2 text-[11px] font-mono">
                  <div className="flex items-center gap-2">
                    <div className="border border-primary/40 bg-primary/8 rounded px-3 py-1.5 text-primary">GP Platform Root</div>
                    <span className="text-muted-foreground/30 text-[9px] uppercase tracking-widest">SPNSD-CR</span>
                  </div>
                  <div className="flex gap-6">
                    <div className="flex flex-col items-center gap-1">
                      <div className="w-px h-4 bg-border/40" />
                      <div className="border border-cyan-500/40 bg-cyan-500/8 rounded px-2 py-1 text-cyan-400 text-[10px]">Site Hub A</div>
                      <div className="w-px h-3 bg-border/40" />
                      <div className="flex gap-2">
                        <div className="border border-border/40 rounded px-1.5 py-1 text-muted-foreground/50 text-[9px]">Pi-01</div>
                        <div className="border border-border/40 rounded px-1.5 py-1 text-muted-foreground/50 text-[9px]">Pi-02</div>
                      </div>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <div className="w-px h-4 bg-border/40" />
                      <div className="border border-cyan-500/40 bg-cyan-500/8 rounded px-2 py-1 text-cyan-400 text-[10px]">Site Hub B</div>
                      <div className="w-px h-3 bg-border/40" />
                      <div className="flex gap-2">
                        <div className="border border-border/40 rounded px-1.5 py-1 text-muted-foreground/50 text-[9px]">Pi-03</div>
                        <div className="border border-border/40 rounded px-1.5 py-1 text-muted-foreground/50 text-[9px]">Pi-04</div>
                      </div>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <div className="w-px h-4 bg-border/40" />
                      <div className="border border-amber-500/40 bg-amber-500/8 rounded px-2 py-1 text-amber-400 text-[10px]">Offline Pi</div>
                      <div className="w-px h-3 bg-border/40" />
                      <div className="border border-amber-500/30 rounded px-1.5 py-1 text-amber-400/60 text-[9px]">SPNOF-CR</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ── §2 THE 10 INVENTIONS ──────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-cyan-500/40 pl-4">
              <span className="text-xs font-mono text-cyan-400/60 mt-0.5 shrink-0">§2</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">FAM-SPN — 10 Inventions</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · GP-#1633–#1642</p>
              </div>
            </div>
            <div className="pl-7 space-y-2">
              {INVENTIONS.map((inv, i) => {
                const c = COLOR_MAP[inv.color];
                return (
                  <div key={i} className={`rounded border ${open === i ? c.border : "border-border/40"} overflow-hidden transition-colors`}>
                    <button
                      onClick={() => setOpen(open === i ? null : i)}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/10 transition-colors"
                    >
                      <span className={`text-[10px] font-mono font-bold uppercase tracking-widest w-14 shrink-0 ${open === i ? c.text : "text-muted-foreground/50"}`}>
                        {inv.abbrev}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-mono font-bold text-foreground/80">{inv.title}</div>
                        <div className="text-[10px] font-mono text-muted-foreground/45 mt-0.5">{inv.why}</div>
                      </div>
                      <span className="text-[9px] font-mono text-muted-foreground/35 shrink-0 hidden sm:block">{inv.gp}</span>
                      <ChevronRight className={`w-3 h-3 text-muted-foreground/30 shrink-0 transition-transform ${open === i ? "rotate-90" : ""}`} />
                    </button>
                    <AnimatePresence>
                      {open === i && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden"
                        >
                          <p className={`px-4 pb-4 text-xs text-muted-foreground/70 leading-relaxed border-t border-border/20 pt-3 ${c.bg} -mx-px`}>
                            {inv.desc}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ── ATTESTATION ───────────────────────────────────────────────────── */}
          <div className="border border-border/50 bg-muted/5 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-muted-foreground/40" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">Attestation — GP-SPN-001</span>
            </div>
            <p className="text-xs font-mono text-muted-foreground/60 leading-relaxed">
              FAM-SPN (GP-#1633–#1642) is <span className="text-emerald-400">built</span>. All 10 inventions
              are patent-filed (submitted 2026-07-07). SPNSD-CR, SPNGV-CR, and SPNOF-CR are the
              production receipt types. The white-label export (SPNWL-CR) and cross-site legal spine
              (SPNCS-CR) may or may not require updates as operational data arrives.
              No external blockchain, token, or smart contract is required.
            </p>
            <div className="border-t border-border/30 pt-3 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono text-muted-foreground/40">
              <span>Guardian Posse, LLC · GP-SPN-001 · 2026</span>
              <div className="flex items-center gap-3">
                <Link href="/verigate-sovereign-bridge" className="hover:text-primary transition-colors flex items-center gap-1">
                  <ChevronRight className="w-3 h-3" />← Sovereign Bridge
                </Link>
                <Link href="/governed-evidence-chain" className="hover:text-primary transition-colors flex items-center gap-1">
                  <ChevronRight className="w-3 h-3" />Evidence Chain →
                </Link>
              </div>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
