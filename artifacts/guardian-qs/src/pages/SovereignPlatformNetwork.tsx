import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Network, GitMerge, Shield, Radio, Globe, Lock, Zap,
  ChevronDown, ChevronUp, ArrowRight, CheckCircle2, Link2,
  Layers, Server, Wifi
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase, apiHeaders } from "@/lib/api";

/* ── FAM-SPN — Sovereign Platform Network ─────────────────────────────
 * GP-#1633–#1642 | Next free: #1643
 *
 * The network layer above VGS. Sovereign sites discover, register, and
 * route receipts through a mesh where every peer announcement, heartbeat,
 * and federated chain event carries its own GP receipt. SPNSD-CR embeds
 * VGSSD-CR — you cannot declare the platform network without the bridge.
 * ─────────────────────────────────────────────────────────────────────── */

const INVENTIONS = [
  {
    code: "SPNDI-CR", gp: "#1633",
    title: "Sovereign Platform Discovery Inventory",
    color: "#22c55e",
    description: "Every sovereign site that joins the network first issues a SPNDI-CR: a signed inventory of its domain (GP receipt types supported), public codeword hash, mesh public key, and connectivity endpoint. This is the mesh enrollment handshake — no site can receive routed receipts without a valid SPNDI-CR on record.",
    claims: ["SPNDI.1 Domain inventory binding: sha256(supported_receipts ∥ meshPubKey ∥ endpoint)", "SPNDI.2 Enrollment epoch: monotonic counter prevents replay", "SPNDI.3 Zero-knowledge domain proof: site proves receipt capability without disclosing private chain state"],
    standards: ["NIST SP 800-207 (Zero Trust Architecture)", "RFC 8555 (ACME Certificate Management)", "CMMC L2 IA.3.083"],
  },
  {
    code: "SPNMR-CR", gp: "#1634",
    title: "Mesh Registration Receipt",
    color: "#16a34a",
    description: "After SPNDI-CR enrollment, the mesh coordinator issues SPNMR-CR: a cryptographic acknowledgment that the site is now a registered node. SPNMR-CR binds the site's meshNodeId, its SPNDI-CR hash, and the coordinator's HMAC signature. Without SPNMR-CR, a site's routing table entries are rejected by all other nodes.",
    claims: ["SPNMR.1 Coordinator co-signature: HMAC-SHA256(coordKey, SPNDI-CR ∥ meshNodeId ∥ ts)", "SPNMR.2 Node index: sequential uint64 mesh position", "SPNMR.3 Revocation hook: SPNMR-CR can be invalidated by coordinator; all routes citing the node are purged"],
    standards: ["RFC 5280 (X.509 Certificate Profile)", "NIST SP 800-57 (Key Management)", "FedRAMP IA-3"],
  },
  {
    code: "SPNPR-CR", gp: "#1635",
    title: "Peer Route Receipt",
    color: "#15803d",
    description: "Each edge in the mesh routing table is a SPNPR-CR. When site A learns a route to site B, it issues SPNPR-CR binding: A's meshNodeId, B's meshNodeId, the route metric (hop count + latency attestation), and an expiry epoch. A stale or unsigned SPNPR-CR causes route invalidation, preventing unauthorized re-routing.",
    claims: ["SPNPR.1 Route binding: sha256(srcNode ∥ dstNode ∥ metric ∥ epoch)", "SPNPR.2 Freshness gate: epoch must be within ±3 heartbeat intervals", "SPNPR.3 Metric attestation: latency claim signed by intermediate relay"],
    standards: ["RFC 4271 (BGP-4)", "NIST SP 800-189 (Secure Routing)", "NERC CIP-005-6 R2"],
  },
  {
    code: "SPNCW-CR", gp: "#1636",
    title: "Cross-Chain Codeword Routing",
    color: "#14532d",
    description: "The bridge between the VGS codeword lattice and the SPN routing layer. SPNCW-CR binds a VGS codeword (Ω₁–Ω₄ or VGSSD-CR) to a mesh destination node, enabling receipt-type-based routing. A site publishing VGSSD-CR receipts can be found via its codeword — no need to know the physical endpoint.",
    claims: ["SPNCW.1 Codeword-to-node binding: sha256(codeword ∥ meshNodeId ∥ ts)", "SPNCW.2 Multi-codeword: one node may register up to 64 codewords", "SPNCW.3 VGS dependency: SPNCW-CR includes VGSSD-CR as parent_receipt"],
    standards: ["Named Data Networking (NDN) architecture", "RFC 8792 (Wrapped Lines)", "CMMC L2 SC.3.177"],
  },
  {
    code: "SPNHB-CR", gp: "#1637",
    title: "Liveness Heartbeat Receipt",
    color: "#059669",
    description: "Every 60 seconds, each mesh node issues SPNHB-CR: a signed liveness attestation binding nodeId, epoch, and a short proof-of-work nonce. Nodes that miss three consecutive heartbeats are flagged DEGRADED; five misses triggers REVOKED with automatic route invalidation. This prevents ghost nodes from holding routing table entries indefinitely.",
    claims: ["SPNHB.1 Liveness proof: sha256(nodeId ∥ epoch ∥ nonce) with leading-zero PoW", "SPNHB.2 Degradation ladder: ACTIVE → DEGRADED → REVOKED (3/5 miss threshold)", "SPNHB.3 Recovery: node must re-enroll via SPNDI-CR after REVOKED state"],
    standards: ["RFC 3261 (SIP OPTIONS keepalive)", "NIST SP 800-53 SC-5 (DoS Protection)", "FedRAMP AU-12"],
  },
  {
    code: "SPNRC-CR", gp: "#1638",
    title: "Route Certificate Receipt",
    color: "#047857",
    description: "A SPNRC-CR is the path-validation proof for a multi-hop route. For a receipt travelling A→B→C, SPNRC-CR binds the ordered list of SPNPR-CR hashes, the total hop count, and the path integrity hash. The destination site verifies SPNRC-CR before accepting any routed receipt — a tampered intermediate hop invalidates the certificate.",
    claims: ["SPNRC.1 Path binding: sha256(SPNPR-CR[0] ∥ SPNPR-CR[1] ∥ ... ∥ SPNPR-CR[n])", "SPNRC.2 Hop ceiling: maximum 7 hops (analogous to BGP TTL)", "SPNRC.3 Source attestation: originating site's SPNMR-CR included in certificate root"],
    standards: ["RFC 4272 (BGP Security Vulnerabilities)", "NIST SP 800-57 Part 3", "NERC CIP-007-6 R4"],
  },
  {
    code: "SPNFC-CR", gp: "#1639",
    title: "Federated Chain Receipt",
    color: "#065f46",
    description: "When two organizations each operate sovereign meshes, SPNFC-CR enables cross-org federation without sharing private chain state. Each org's mesh coordinator co-signs SPNFC-CR with their respective coordKeys. The federated receipt is valid at both boundary nodes but does not reveal either org's internal routing topology.",
    claims: ["SPNFC.1 Dual co-signature: HMAC(coordKeyA, payload) ∥ HMAC(coordKeyB, payload)", "SPNFC.2 Topology concealment: internal nodeIds are hashed before federation", "SPNFC.3 Scope boundary: federated receipts cannot propagate more than one org-hop"],
    standards: ["NIST SP 800-207 §4 (Multi-Cloud Zero Trust)", "CMMC L2 AC.2.006", "FedRAMP CA-3 (Interconnection Agreements)"],
  },
  {
    code: "SPNRL-CR", gp: "#1640",
    title: "Receipt Relay Receipt",
    color: "#10b981",
    description: "When a GP receipt (VGSSD-CR, ARCS-CR, CMMC evidence, etc.) is forwarded across the SPN mesh, SPNRL-CR wraps it: binding the inner receipt's hash, the relay path's SPNRC-CR, and a freshness assertion. The destination verifies the relay wrapper independently of the inner receipt — a valid SPNRL-CR proves the receipt arrived via an authenticated path.",
    claims: ["SPNRL.1 Relay wrapper: sha256(innerReceiptHash ∥ SPNRC-CR ∥ relayEpoch)", "SPNRL.2 Freshness bound: relay must complete within 5× heartbeat interval", "SPNRL.3 Integrity separation: SPNRL-CR invalid does not invalidate inner receipt"],
    standards: ["RFC 5652 (Cryptographic Message Syntax)", "NIST SP 800-177 (Email Authentication)", "FedRAMP SI-8"],
  },
  {
    code: "SPNGF-CR", gp: "#1641",
    title: "Sovereign Platform Fusion Receipt",
    color: "#34d399",
    description: "The fusion receipt for the entire SPN state. SPNGF-CR is computed as HMAC(K_spn, heads) where K_spn = HMAC-SHA256(SPNDI-CR, meshId ∥ ts) and heads = SPNMR ∥ SPNPR ∥ SPNCW ∥ SPNHB ∥ SPNRC ∥ SPNFC ∥ SPNRL. A platform-wide governance audit can verify all seven invention heads from a single SPNGF-CR without reading individual records.",
    claims: ["SPNGF.1 Seven-head fusion: HMAC(K_spn, concat(7 invention heads))", "SPNGF.2 Key derivation: K_spn embeds SPNDI-CR — fusion key is discovery-bound", "SPNGF.3 Audit surface: SPNGF-CR is the single attestation primitive for SPN platform audits"],
    standards: ["NIST SP 800-108 (Key Derivation)", "RFC 2104 (HMAC)", "CMMC L2 AU.2.042"],
  },
  {
    code: "SPNSD-CR", gp: "#1642",
    title: "Sovereign Platform Network Declaration",
    color: "#6ee7b7",
    description: "The terminal receipt of FAM-SPN. SPNSD-CR is computed as SHA-256(SPNGF-CR ∥ VGSSD-CR ∥ meshRoot ∥ siteCount). The inclusion of VGSSD-CR is the architectural anchor: the platform network cannot be declared without the VGS bridge — meaning all four inner-chain codewords (Ω₁–Ω₄) are transitively embedded in the network declaration.",
    claims: ["SPNSD.1 VGS dependency: SHA-256(SPNGF-CR ∥ VGSSD-CR ∥ meshRoot ∥ siteCount)", "SPNSD.2 Transitive codeword binding: Ω₁–Ω₄ embedded via VGSSD-CR", "SPNSD.3 ATO evidence: SPNSD-CR is a standalone compliance primitive for FedRAMP and CMMC mesh audits"],
    standards: ["NIST SP 800-207 (Zero Trust)", "FedRAMP SA-9 (External Services)", "CMMC L2 SC.3.177 · NERC CIP-005-6"],
  },
];

const TOPOLOGY_LAYERS = [
  { layer: "Layer 1 — Discovery", receipt: "SPNDI-CR", desc: "Sites register domain inventory + mesh public key" },
  { layer: "Layer 2 — Registration", receipt: "SPNMR-CR", desc: "Coordinator issues cryptographic node identity" },
  { layer: "Layer 3 — Routing Table", receipt: "SPNPR-CR", desc: "Authenticated per-edge routing entries" },
  { layer: "Layer 4 — Codeword Index", receipt: "SPNCW-CR", desc: "VGS Ω-codewords mapped to mesh nodes" },
  { layer: "Layer 5 — Liveness", receipt: "SPNHB-CR", desc: "Continuous 60s heartbeat PoW attestation" },
  { layer: "Layer 6 — Path Certificates", receipt: "SPNRC-CR", desc: "Multi-hop path integrity proof (max 7 hops)" },
  { layer: "Layer 7 — Federation", receipt: "SPNFC-CR", desc: "Cross-org mesh without topology disclosure" },
  { layer: "Layer 8 — Relay", receipt: "SPNRL-CR", desc: "Receipt forwarding with authenticated path wrapper" },
];

const CROSS_LINKS = [
  { label: "VeriGate Sovereign Bridge", href: "/guardian-qs/verigate-sovereign-bridge", badge: "VGSSD-CR", desc: "Codeword lattice providing Ω₁–Ω₄ for SPN routing", color: "#22c55e" },
  { label: "Home Network Sovereignty", href: "/guardian-qs/home-network-sovereignty", badge: "HNSSD-CR", desc: "FAM-HNS OSI mesh — SPN node archetype for home sites", color: "#14b8a6" },
  { label: "MINT Networking", href: "/guardian-qs/mint-networking", badge: "MNTSD-CR", desc: "L3 switch governance feeding SPN peer routing tables", color: "#14b8a6" },
  { label: "Sovereign Site Composer™", href: "/guardian-qs/sovereign-site-composer", badge: "VSFSD-CR", desc: "Per-site receipt fusion — each VSF site is one SPN node", color: "#8b5cf6" },
];

export default function SovereignPlatformNetwork() {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [meshStatus, setMeshStatus] = useState<"idle" | "loading" | "done">("idle");
  const [meshResult, setMeshResult] = useState<Record<string, unknown> | null>(null);

  async function runMeshDiscover() {
    setMeshStatus("loading");
    try {
      const res = await fetch(`${getApiBase()}/spn/discover`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ meshId: `mesh-${Date.now()}`, siteId: `site-demo-${Math.random().toString(36).slice(2, 8)}` }),
      });
      const data = await res.json();
      setMeshResult(data);
      setMeshStatus("done");
    } catch {
      setMeshStatus("idle");
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Sovereign Platform Network — FAM-SPN | Guardian QS"
        description="FAM-SPN: 10-invention mesh network where every peer announcement, heartbeat, and cross-org federation carries its own GP receipt. SPNSD-CR embeds VGSSD-CR — the network cannot be declared without the bridge."
      />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/40">
        <div className="pointer-events-none absolute inset-0" style={{
          background: "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(34,197,94,0.08) 0%, transparent 70%)"
        }} />
        <div className="relative mx-auto max-w-5xl px-6 py-20 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/5 text-emerald-400 text-xs font-mono mb-6">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            FAM-SPN · GP-#1633–#1642 · Sovereign Platform Network
          </div>

          <h1 className="text-5xl sm:text-7xl font-display font-black tracking-tight mb-6">
            <span className="text-foreground">Sovereign</span>{" "}
            <span style={{ background: "linear-gradient(135deg, #22c55e 0%, #10b981 50%, #6ee7b7 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
              Platform Network
            </span>
          </h1>

          <p className="text-xl text-slate-300 max-w-3xl mx-auto leading-relaxed mb-4">
            The network layer above VGS. Sovereign sites discover each other, route receipts through an
            authenticated mesh, and federate across organizations — without disclosing private chain state.
            Every peer announcement, heartbeat, and routing edge carries its own GP receipt.
          </p>

          <p className="text-sm font-mono text-emerald-400/50 mb-10">
            SPNDI-CR · SPNMR-CR · SPNPR-CR · SPNCW-CR · SPNHB-CR · SPNRC-CR · SPNFC-CR · SPNRL-CR · SPNGF-CR · SPNSD-CR
          </p>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/8 text-sm font-mono text-emerald-300">
            <Lock className="h-4 w-4" />
            SPNSD-CR = SHA-256(SPNGF-CR ∥{" "}
            <span className="text-green-300 font-bold">VGSSD-CR</span>
            {" "}∥ meshRoot ∥ siteCount)
          </div>
          <p className="text-xs text-slate-500 mt-2">
            The platform network declaration embeds VGSSD-CR — all four inner-chain codewords (Ω₁–Ω₄) are transitively bound.
          </p>
        </div>
      </section>

      {/* ── Network topology diagram ── */}
      <section className="border-b border-border/40 py-16 px-6">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-emerald-400/60 mb-2">8-Layer Mesh Architecture</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">Every edge in the network is a receipt.</h2>
          </div>

          <div className="grid gap-3">
            {TOPOLOGY_LAYERS.map((l, i) => (
              <motion.div
                key={l.receipt}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.06 }}
                className="flex items-center gap-4 p-4 rounded-xl border border-emerald-500/15 bg-emerald-500/3 hover:bg-emerald-500/6 transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <span className="text-[10px] font-bold text-emerald-400">{i + 1}</span>
                </div>
                <div className="w-32 shrink-0">
                  <span className="text-[11px] font-mono font-bold text-emerald-400">{l.receipt}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-300">{l.layer}</p>
                  <p className="text-[11px] text-slate-500">{l.desc}</p>
                </div>
                {i === 7 && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-emerald-400/30 text-emerald-300 shrink-0">TERMINAL</span>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 10 inventions ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-emerald-400/60 mb-2">10 Patent Inventions · GP-#1633–#1642</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">Receipt-native mesh networking.</h2>
          </div>

          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const open = expanded === i;
              return (
                <motion.div
                  key={inv.code}
                  initial={{ opacity: 0, y: 8 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.04 }}
                  className="rounded-xl border border-white/8 overflow-hidden"
                >
                  <button
                    onClick={() => setExpanded(open ? null : i)}
                    className="w-full flex items-center gap-4 p-4 text-left hover:bg-white/3 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                         style={{ background: `${inv.color}15`, border: `1px solid ${inv.color}30` }}>
                      <Network className="h-4 w-4" style={{ color: inv.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[11px] font-mono font-bold" style={{ color: inv.color }}>{inv.code}</span>
                        <span className="text-[10px] font-mono text-slate-600">GP-{inv.gp}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-200">{inv.title}</p>
                    </div>
                    {open ? <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />}
                  </button>

                  <AnimatePresence>
                    {open && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 pt-1 border-t border-white/5 space-y-4">
                          <p className="text-sm text-slate-300 leading-relaxed">{inv.description}</p>

                          <div>
                            <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/60 mb-2">Patent Claims</p>
                            <ul className="space-y-1">
                              {inv.claims.map(c => (
                                <li key={c} className="flex items-start gap-2 text-xs text-slate-400">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                  <span className="font-mono">{c}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {inv.standards.map(s => (
                              <span key={s} className="text-[10px] font-mono px-2 py-0.5 rounded border border-emerald-500/20 text-emerald-400/70">{s}</span>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Cross-links to related chains ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-emerald-400/60 mb-2">Related Innovations</p>
            <h2 className="text-2xl font-display font-bold">SPN builds on four GP chains.</h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {CROSS_LINKS.map((cl) => (
              <a
                key={cl.label}
                href={cl.href}
                className="flex items-start gap-4 p-5 rounded-xl border hover:opacity-90 transition-all group"
                style={{ borderColor: `${cl.color}25`, background: `${cl.color}05` }}
              >
                <div className="p-2 rounded-lg shrink-0" style={{ background: `${cl.color}12`, border: `1px solid ${cl.color}25` }}>
                  <Link2 className="h-4 w-4" style={{ color: cl.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-sm font-semibold text-slate-200 group-hover:text-white transition-colors">{cl.label}</p>
                    <span className="text-[10px] font-mono shrink-0" style={{ color: cl.color }}>{cl.badge}</span>
                  </div>
                  <p className="text-xs text-slate-500">{cl.desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-600 group-hover:text-slate-400 transition-colors shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ── Live mesh discover demo ── */}
      <section className="py-16 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-5">
            <Radio className="w-6 h-6 text-emerald-400" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Live mesh discovery</h2>
          <p className="text-sm text-slate-400 mb-6 max-w-lg mx-auto leading-relaxed">
            Issue a SPNDI-CR and receive SPNMR-CR enrollment. The mesh coordinator co-signs your node identity
            and returns all 10 receipt hashes in the chain.
          </p>

          {meshStatus === "idle" && (
            <button
              onClick={runMeshDiscover}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-semibold text-sm transition-all"
              style={{ background: "#22c55e15", border: "1px solid #22c55e40", color: "#22c55e", boxShadow: "0 0 20px rgba(34,197,94,0.12)" }}
            >
              <Wifi className="h-4 w-4" />
              Run SPNDI-CR → SPNMR-CR handshake
            </button>
          )}

          {meshStatus === "loading" && (
            <div className="flex items-center justify-center gap-3 text-emerald-400">
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                <Network className="h-5 w-5" />
              </motion.div>
              <span className="text-sm font-mono">Enrolling in mesh…</span>
            </div>
          )}

          {meshStatus === "done" && meshResult && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-left rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5"
            >
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span className="text-sm font-semibold text-emerald-300">Mesh enrollment complete · SPNMR-CR issued</span>
              </div>
              <pre className="text-[10px] font-mono text-slate-400 overflow-auto max-h-64 leading-relaxed">
                {JSON.stringify(meshResult, null, 2)}
              </pre>
              <button onClick={() => { setMeshStatus("idle"); setMeshResult(null); }}
                className="mt-3 text-xs font-mono text-slate-500 hover:text-slate-300 transition-colors">
                ← Reset
              </button>
            </motion.div>
          )}

          <p className="text-[10px] font-mono text-slate-600 mt-8">
            SPNDI-CR · SPNMR-CR · SPNPR-CR · SPNCW-CR · SPNHB-CR · SPNRC-CR · SPNFC-CR · SPNRL-CR · SPNGF-CR · SPNSD-CR
            <br />
            GP-#1633–#1642 · Filed 2026-08-01 · Guardian Posse IP
          </p>
        </div>
      </section>
    </div>
  );
}
