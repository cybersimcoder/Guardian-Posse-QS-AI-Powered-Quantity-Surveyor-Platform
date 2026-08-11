/**
 * /personal-hub-networking
 * FAM-PHN — Personal Hub Networking Stack (GP-#2010–#2019)
 *
 * This is YOUR hardware. Your Pi. Your NIC. Your WireGuard key.
 * Every packet in or out of the hub is attested, sealed, and chained.
 * The hub speaks ONLY through provable tunnels.
 *
 * Patent application: GP-NP-113 (provisional, § 119(e))
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Network, ShieldCheck, Lock, Wifi, Cpu, Activity,
  Server, Eye, ArrowRight, ChevronDown, ChevronUp,
  Fingerprint, Radio, Globe, Zap, BarChart2,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

// ── The 10 PHN inventions ──────────────────────────────────────────────────────
const INVENTIONS = [
  {
    abbrev: "PHNI", gp: "GP-#2010", receipt: "PHNI-CR",
    icon: <Network className="w-5 h-5" />, color: "teal",
    title: "Personal Hub Network Interface Witness",
    role: "Seals every NIC, Wi-Fi, and LTE interface registration to the chain",
    why: "Your physical hardware is the trust root — not the software on top of it",
    desc: "When your personal Pi boots, PHNI-CR seals every active network interface: MAC address, assigned IP, link type (Ethernet/Wi-Fi/LTE), MTU, and link state. Any subsequent interface change — new Wi-Fi SSID, USB tethering plug-in, VPN tunnel up — fires a new PHNI-CR within three seconds. A regulator asking \"which interfaces were active at 14:32?\" gets an unforgeable answer straight from the Pi's own hardware inventory.",
    seal: "PHNI-n = HMAC(K, nodeId ∥ ifaceName ∥ macAddress ∥ assignedIp ∥ linkType ∥ mtu ∥ linkState ∥ issuedAt ∥ prevPhniTag)",
    standard: "NIST SP 800-53 CM-8 / NERC CIP-007-6 R1",
  },
  {
    abbrev: "WGAT", gp: "GP-#2011", receipt: "WGAT-CR",
    icon: <Lock className="w-5 h-5" />, color: "indigo",
    title: "WireGuard Attestation Receipt",
    role: "Seals every WireGuard peer handshake before a single byte flows",
    why: "A tunnel that opened but wasn't sealed could carry unsanctioned traffic",
    desc: "No WireGuard session on this hub carries live traffic until WGAT-CR seals it. At every peer handshake, WGAT captures the peer's public key fingerprint, the resolved endpoint IP, the allowed-IPs scope, the handshake timestamp, and the initiator identity hash. WGAT-CR is the certificate of authenticity for the tunnel — stored on-device and cross-linked to every downstream receipt that arrived over that session.",
    seal: "WGAT-n = HMAC(K, hubId ∥ peerPubKeyHash ∥ endpointIp ∥ allowedIpsHash ∥ initiatorHash ∥ handshakeAt ∥ issuedAt ∥ prevWgatTag)",
    standard: "NIST SP 800-77r1 / NSA CNSS Policy 15",
  },
  {
    abbrev: "HNFW", gp: "GP-#2012", receipt: "HNFW-CR",
    icon: <ShieldCheck className="w-5 h-5" />, color: "emerald",
    title: "Hub Network Firewall Witness",
    role: "Attests the nftables ruleset SHA-256 on every commit — drift is instant evidence",
    why: "A firewall nobody can prove hasn't changed is a firewall nobody should trust",
    desc: "HNFW-CR fires on every nftables/iptables ruleset commit: it captures the full ruleset SHA-256, the changeset diff hash, and the operator identity token. Any rule added, removed, or reordered produces a new receipt immediately — so an attacker who bypasses a rule also leaves a signed record that they did. On unauthorized change, the hub quarantines new inbound connections and broadcasts a HNFW-CR tamper alert to the fleet.",
    seal: "HNFW-n = HMAC(K, hubId ∥ rulesetHash ∥ changesetHash ∥ operatorToken ∥ ruleCount ∥ issuedAt ∥ prevHnfwTag)",
    standard: "NIST SP 800-41r1 / NERC CIP-007-6 R3 / CMMC SC.L2-3.13.5",
  },
  {
    abbrev: "MNAT", gp: "GP-#2013", receipt: "MNAT-CR",
    icon: <Globe className="w-5 h-5" />, color: "cyan",
    title: "Mesh NAT Traversal Attestation",
    role: "Seals STUN/hole-punch attempts before any peer-to-peer traffic flows",
    why: "NAT traversal is the handshake layer — it must be auditable or it's a backdoor",
    desc: "When two Pi nodes in different networks need to talk peer-to-peer, they negotiate NAT traversal using STUN binding discovery and hole-punching. MNAT-CR seals each attempt: the STUN server used, the discovered external IP:port, the peer endpoint, the hole-punch result (success/fail/timeout), and the round-trip latency. A failed hole-punch followed by a successful one at a different IP is an anomaly that the MNAT-CR chain makes immediately visible.",
    seal: "MNAT-n = HMAC(K, nodeId ∥ stunServer ∥ externalIpPort ∥ peerEndpoint ∥ holePunchResult ∥ latencyMs ∥ issuedAt ∥ prevMnatTag)",
    standard: "RFC 5389 STUN / IEC 62443-3-3 SR 1.13",
  },
  {
    abbrev: "PQTL", gp: "GP-#2014", receipt: "PQTL-CR",
    icon: <Zap className="w-5 h-5" />, color: "amber",
    title: "Post-Quantum Tunnel Ledger",
    role: "ML-KEM-768 session key negotiation sealed per tunnel — CNSA 2.0 at the hub",
    why: "Classical key exchange is harvest-now-decrypt-later vulnerable; this hub is not",
    desc: "Every hub-to-hub and hub-to-Pi session negotiates a fresh ML-KEM-768 encapsulation before any application data flows. PQTL-CR seals the session: algorithm (NIST FIPS 203), the ciphertext digest (never the key), session epoch, encapsulation latency, and whether the session inherited a prior PQ session. An NSA CNSA 2.0 audit of this hub receives a receipt chain proving every session was post-quantum secured — no classical fallback was ever accepted.",
    seal: "PQTL-n = HMAC(K, hubId ∥ sessionId ∥ kemAlgorithm ∥ ciphertextDigest ∥ sessionEpoch ∥ encapLatencyMs ∥ issuedAt ∥ prevPqtlTag)",
    standard: "NIST FIPS 203 · CNSA 2.0 · NSA CNSS Policy 15",
  },
  {
    abbrev: "HBWL", gp: "GP-#2015", receipt: "HBWL-CR",
    icon: <BarChart2 className="w-5 h-5" />, color: "sky",
    title: "Hub Bandwidth Ledger",
    role: "Attested bandwidth accounting: bytes in/out/dropped per interface per minute",
    why: "Data exfiltration hides in the bandwidth gap — a sealed ledger closes that gap",
    desc: "Every 60 seconds, HBWL-CR seals the traffic counters for each network interface: bytes received, bytes transmitted, packets dropped, and interface utilization percentage. When utilization spikes past a configurable threshold, an anomaly receipt fires immediately — before the next scheduled window. A forensic investigation can reconstruct the exact byte counts for any minute of the hub's lifetime from the HBWL-CR chain alone.",
    seal: "HBWL-n = HMAC(K, hubId ∥ ifaceName ∥ bytesRx ∥ bytesTx ∥ pktDropped ∥ utilizationPct ∥ windowStart ∥ issuedAt ∥ prevHbwlTag)",
    standard: "NIST SP 800-53 AU-12 / NERC CIP-007-6 R4",
  },
  {
    abbrev: "HSID", gp: "GP-#2016", receipt: "HSID-CR",
    icon: <Fingerprint className="w-5 h-5" />, color: "violet",
    title: "Hub Sovereign Identity Dock",
    role: "Hardware-bound boot attestation — Pi serial + NIC MAC + hostname triple-locked",
    why: "If someone swaps the hardware, the chain knows before the first packet leaves",
    desc: "At every boot, HSID-CR binds the hub's identity to its physical hardware: the Pi serial number (from /proc/cpuinfo), the MAC of the primary NIC, and the configured hostname. These three are triple-hashed into a sovereign identity token and sealed into PHNX-CR. Any replacement of the Pi board or NIC mid-deployment produces a HSID-CR mismatch receipt that reaches the hub operator before a single application-layer session is established.",
    seal: "HSID-n = HMAC(K, piSerial ∥ primaryMac ∥ hostname ∥ bootTimestamp ∥ kernelVersionHash ∥ issuedAt ∥ prevHsidTag)",
    standard: "NIST SP 800-155 / FISMA SI-7(1) / TCG TPM 2.0",
  },
  {
    abbrev: "HNRL", gp: "GP-#2017", receipt: "HNRL-CR",
    icon: <Radio className="w-5 h-5" />, color: "orange",
    title: "Hub Network Relay Bridge",
    role: "Attested relay tunnel from personal Pi hardware to the cloud hub — every hop sealed",
    why: "Relay traffic that isn't sealed is unaccountable traffic",
    desc: "When a personal Pi node cannot reach the hub directly, it routes through a GP sovereign relay. HNRL-CR seals every relay handshake: the relay node identity hash, the hop count, the measured round-trip latency, the queue depth at relay time, and whether the relay was the primary or a fallback node. The HNRL-CR chain gives you a complete provenance trace of every message that arrived via relay — including exactly which relay carried it.",
    seal: "HNRL-n = HMAC(K, sourceNodeId ∥ relayNodeHash ∥ destHubId ∥ hopCount ∥ latencyMs ∥ queueDepth ∥ relayType ∥ issuedAt ∥ prevHnrlTag)",
    standard: "NIST SP 800-53 SC-8 / IEC 62443-3-3 SR 4.1",
  },
  {
    abbrev: "HPSI", gp: "GP-#2018", receipt: "HPSI-CR",
    icon: <Eye className="w-5 h-5" />, color: "red",
    title: "Hub Packet Sovereignty Inspector",
    role: "Inline DPI with CRTA attestation on every suspicious flow",
    why: "Inspection that produces no evidence is inspection that can be disputed",
    desc: "HPSI runs inline deep packet inspection on every inbound flow crossing the hub boundary. Flows matching a sovereign pattern (known C2 signatures, unexpected port-protocol combinations, anomalous payload entropy) produce an HPSI-CR that seals the flow's five-tuple hash, the matching rule tag, the payload entropy score, and the disposition (allow/drop/quarantine). Every enforcement decision is receipted — so a denial-of-service dispute resolves to a signed chain of HPSI-CRs, not a he-said-she-said.",
    seal: "HPSI-n = HMAC(K, hubId ∥ flowHash ∥ matchRuleTag ∥ payloadEntropyScore ∥ disposition ∥ pktCount ∥ issuedAt ∥ prevHpsiTag)",
    standard: "NIST SP 800-94r1 / NERC CIP-007-6 R5 / CMMC SC.L2-3.13.6",
  },
  {
    abbrev: "PHNX", gp: "GP-#2019", receipt: "PHNX-CR",
    icon: <Cpu className="w-5 h-5" />, color: "primary",
    title: "Personal Hub Network Exchange Orchestrator",
    role: "Master posture receipt every 5 min — chains all 9 PHN receipts into one verdict",
    why: "A hub is either fully attested or it is not attested at all",
    desc: "Every five minutes, PHNX-CR assembles the complete hub network posture into a single master receipt. It chains PHNI → WGAT → HNFW → MNAT → PQTL → HBWL → HSID → HNRL → HPSI: interface count, active tunnel count, firewall rule hash, NAT traversal health, PQ session count, bandwidth anomalies, hardware identity match, relay hop usage, and DPI alert count. One PHNX-CR is the hub's signed attestation that its entire network stack was sovereign at that moment. A compliance auditor receives a PHNX-CR bundle, not a log file.",
    seal: "PHNX-n = HMAC(K, hubId ∥ phniTag ∥ wgatTag ∥ hnfwTag ∥ mnatTag ∥ pqtlTag ∥ hbwlTag ∥ hsidTag ∥ hnrlTag ∥ hpsiTag ∥ activeTunnels ∥ firewallRuleHash ∥ issuedAt ∥ prevPhnxTag)",
    standard: "NIST SP 800-137 / NIST SP 800-53 PL-8 / FISMA continuous monitoring",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  primary: { badge: "text-indigo-400",  border: "border-indigo-500/30",  bg: "bg-indigo-500/5",  icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400"  },
  teal:    { badge: "text-teal-400",    border: "border-teal-500/30",    bg: "bg-teal-500/5",    icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"    },
  indigo:  { badge: "text-indigo-400",  border: "border-indigo-500/30",  bg: "bg-indigo-500/5",  icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400"  },
  emerald: { badge: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/5", icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400" },
  cyan:    { badge: "text-cyan-400",    border: "border-cyan-500/30",    bg: "bg-cyan-500/5",    icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"    },
  amber:   { badge: "text-amber-400",   border: "border-amber-500/30",   bg: "bg-amber-500/5",   icon: "bg-amber-500/15 border-amber-500/30 text-amber-400"   },
  sky:     { badge: "text-sky-400",     border: "border-sky-500/30",     bg: "bg-sky-500/5",     icon: "bg-sky-500/15 border-sky-500/30 text-sky-400"     },
  violet:  { badge: "text-violet-400",  border: "border-violet-500/30",  bg: "bg-violet-500/5",  icon: "bg-violet-500/15 border-violet-500/30 text-violet-400"  },
  orange:  { badge: "text-orange-400",  border: "border-orange-500/30",  bg: "bg-orange-500/5",  icon: "bg-orange-500/15 border-orange-500/30 text-orange-400"  },
  red:     { badge: "text-red-400",     border: "border-red-500/30",     bg: "bg-red-500/5",     icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
};

// Chain display order for PHNX orchestration diagram
const CHAIN = ["PHNI","WGAT","HNFW","MNAT","PQTL","HBWL","HSID","HNRL","HPSI","PHNX"];

export default function PersonalHubNetworking() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find(i => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="Personal Hub Networking Stack — Guardian Posse"
        description="FAM-PHN: Your own hardware on the Pi Chain. 10 inventions that lock the hub's entire network layer with CRTA-sealed WireGuard tunnels, post-quantum key exchange, firewall attestation, and packet sovereignty inspection."
      />

      {/* ── Hero ──────────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-teal-950/25 via-indigo-950/10 to-background pointer-events-none" />
        {/* background grid shimmer */}
        <div className="absolute inset-0 pointer-events-none opacity-[0.03]"
          style={{ backgroundImage: "linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)", backgroundSize: "32px 32px" }} />

        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-teal-500/50 text-teal-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#2010–#2019</span>
            <span className="text-[12px] font-mono border border-indigo-500/40 text-indigo-400 rounded px-2 py-0.5">GP-NP-113</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">FAM-PHN</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-600/20 text-amber-300 border border-amber-600/30 uppercase tracking-wider">Patent Pending</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Personal Hub <span className="text-teal-400">Networking</span> Stack
          </h1>

          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            This is <em className="not-italic text-foreground font-semibold">your hardware</em> on the chain.
            Your Pi. Your NIC. Your WireGuard key. Every interface that joins the hub is attested at boot.
            Every tunnel is sealed before the first byte flows. Every firewall rule change is receipted before it takes effect.
            The hub speaks only through provable, post-quantum-secured tunnels —
            and a single{" "}
            <span className="font-mono text-teal-400">PHNX-CR</span> receipt proves it.
          </p>

          {/* live chain visualization */}
          <div className="mt-8 overflow-x-auto pb-2">
            <div className="flex items-center gap-1 min-w-max mx-auto justify-center">
              {CHAIN.map((abbrev, i) => {
                const inv = INVENTIONS.find(x => x.abbrev === abbrev);
                const isOrch = abbrev === "PHNX";
                return (
                  <div key={abbrev} className="flex items-center gap-1">
                    <button
                      onClick={() => setActive(active === abbrev ? null : abbrev)}
                      className={[
                        "rounded-lg px-2.5 py-1.5 text-[11px] font-mono font-bold border transition-all",
                        isOrch
                          ? "border-teal-500/60 bg-teal-500/10 text-teal-300 hover:bg-teal-500/20"
                          : "border-border/40 bg-muted/10 text-muted-foreground hover:bg-muted/20 hover:text-foreground",
                        active === abbrev ? "ring-2 ring-teal-500/40 scale-105" : "",
                      ].join(" ")}
                    >
                      {abbrev}-CR
                    </button>
                    {i < CHAIN.length - 1 && (
                      <span className="text-muted-foreground/30 text-xs">→</span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-muted-foreground/50 mt-2 text-center">Click any receipt to jump to its invention below</p>
          </div>
        </div>
      </section>

      {/* ── Body ──────────────────────────────────────────────────────────────── */}
      <div className="max-w-5xl mx-auto px-6 py-14 space-y-14">

        {/* ── What "Personal" Means ────────────────────────────────────────── */}
        <section className="rounded-2xl border border-teal-500/20 bg-teal-500/5 p-7 space-y-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 rounded-lg border border-teal-500/30 bg-teal-500/10 p-2 text-teal-400 flex-shrink-0">
              <Fingerprint className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-bold text-lg text-teal-300">What "Personal" Means on This Chain</h2>
              <p className="text-muted-foreground text-sm leading-relaxed mt-1">
                In every prior FAM family, the hub was a shared infrastructure node. FAM-PHN changes that: your personal Raspberry Pi — the one on your desk, in your truck, or mounted in your server rack — is the hardware that signs into the chain at first boot. Its MAC address. Its CPU serial. Its hostname.{" "}
                <strong className="text-foreground">That triple-lock is HSID-CR.</strong> From that moment, the hub network stack is attested to <em className="not-italic text-teal-300">your device's physical identity</em>, not a service account.
              </p>
              <p className="text-muted-foreground text-sm leading-relaxed mt-2">
                Every tunnel your Pi opens, every firewall rule it enforces, every packet it inspects — all nine PHN receipts trace back to that hardware-bound HSID-CR. Swap the board and the chain knows before your next WireGuard handshake completes.
              </p>
            </div>
          </div>
        </section>

        {/* ── Invention Cards ────────────────────────────────────────────── */}
        <section>
          <h2 className="font-bold text-xl mb-6">The 10 Inventions</h2>
          <div className="space-y-4">
            {INVENTIONS.map((inv) => {
              const c = COLOR_MAP[inv.color] ?? COLOR_MAP.primary;
              const isOpen = active === inv.abbrev;
              return (
                <motion.div
                  key={inv.abbrev}
                  layout
                  className={[
                    "rounded-xl border transition-colors overflow-hidden",
                    isOpen ? `${c.border} ${c.bg}` : "border-border/25 hover:border-border/50",
                  ].join(" ")}
                >
                  {/* header row */}
                  <button
                    onClick={() => setActive(isOpen ? null : inv.abbrev)}
                    className="w-full flex items-center gap-4 px-5 py-4 text-left"
                  >
                    <span className={`rounded-lg border p-2 flex-shrink-0 ${c.icon}`}>
                      {inv.icon}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-mono text-[11px] font-bold ${c.badge}`}>{inv.receipt}</span>
                        <span className="text-[10px] text-muted-foreground/50 font-mono">{inv.gp}</span>
                      </div>
                      <div className="font-semibold text-sm mt-0.5">{inv.title}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{inv.role}</div>
                    </div>
                    <span className="text-muted-foreground/50 flex-shrink-0">
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </button>

                  {/* expanded body */}
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="body"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-6 space-y-4 border-t border-border/20 pt-4">
                          {/* why */}
                          <div className="flex items-start gap-2">
                            <span className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-widest mt-0.5 flex-shrink-0">Why</span>
                            <p className="text-sm text-muted-foreground italic">"{inv.why}"</p>
                          </div>

                          {/* description */}
                          <p className="text-sm text-muted-foreground leading-relaxed">{inv.desc}</p>

                          {/* seal formula */}
                          <div className="rounded-lg bg-black/30 border border-border/20 px-4 py-3">
                            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase tracking-widest mb-1">Receipt Seal Formula</div>
                            <code className="text-[11px] text-teal-300 font-mono break-all">{inv.seal}</code>
                          </div>

                          {/* standard */}
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-3.5 h-3.5 text-muted-foreground/50 flex-shrink-0" />
                            <span className="text-xs text-muted-foreground/70">{inv.standard}</span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* ── PHNX Orchestration Diagram ───────────────────────────────────── */}
        <section className="rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-7">
          <div className="flex items-center gap-3 mb-5">
            <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-2 text-indigo-400">
              <Cpu className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-bold text-lg">PHNX-CR — The Master Posture Receipt</h2>
              <p className="text-sm text-muted-foreground">Every 5 minutes. One receipt. Nine sub-chains sealed inside it.</p>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-5">
            {INVENTIONS.slice(0, 9).map(inv => {
              const c = COLOR_MAP[inv.color] ?? COLOR_MAP.primary;
              return (
                <div key={inv.abbrev}
                  className={`rounded-lg border ${c.border} ${c.bg} px-3 py-2 text-center`}>
                  <div className={`font-mono text-[11px] font-bold ${c.badge}`}>{inv.abbrev}-CR</div>
                  <div className="text-[10px] text-muted-foreground/60 mt-0.5 leading-tight">{inv.role.split(" — ")[0]}</div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 justify-center mb-5">
            <div className="h-px flex-1 bg-indigo-500/20" />
            <span className="text-xs text-muted-foreground/50 font-mono">chained into</span>
            <div className="h-px flex-1 bg-indigo-500/20" />
          </div>

          <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-5 py-4 text-center">
            <div className="font-mono text-lg font-bold text-indigo-300">PHNX-CR</div>
            <div className="text-sm text-muted-foreground mt-1">Personal Hub Network Exchange Orchestrator</div>
            <div className="text-xs text-muted-foreground/60 mt-2 font-mono">
              activeTunnels · firewallRuleHash · pqSessionCount · hwIdentityMatch · dpiAlerts
            </div>
          </div>

          <p className="text-xs text-muted-foreground/70 leading-relaxed mt-5">
            A PHNX-CR bundle is what you hand an auditor. Not a log file. Not a screenshot of a dashboard.
            A cryptographically chained sequence of posture snapshots — each one signed by the hub's own hardware identity — proving the entire network stack was sovereign at every five-minute window of the audit period.
          </p>
        </section>

        {/* ── Patent / Filing Block ──────────────────────────────────────────── */}
        <section className="rounded-2xl border border-border/25 p-6 space-y-3">
          <div className="text-[10px] font-bold text-muted-foreground/50 uppercase tracking-widest">Patent Filing Record</div>
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            {[
              ["Application", "GP-NP-113 (provisional § 119(e))"],
              ["Coverage", "GP-#2010–#2019 · 10 inventions"],
              ["Receipt chain", "PHNI→WGAT→HNFW→MNAT→PQTL→HBWL→HSID→HNRL→HPSI→PHNX"],
              ["Stage", "submitted"],
              ["Standards grounded", "NIST SP 800-53, 800-137, 800-77r1, FIPS 203; NERC CIP-007; CNSA 2.0; IEC 62443"],
              ["Inventor", "Guardian Posse, LLC"],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <span className="text-muted-foreground/50 flex-shrink-0 min-w-[120px]">{k}</span>
                <span className="text-foreground/80 font-mono text-[12px]">{v}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ── Nav links ─────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3">
          {[
            { label: "← Pi Fleet Dashboard",  href: "/pi-fleet" },
            { label: "← SovereignPi Series",  href: "/sovereignpi-series" },
            { label: "Home Network Setup →",   href: "/home-network" },
            { label: "Zero Trust Architecture →", href: "/zero-trust-architecture" },
          ].map(({ label, href }) => (
            <Link key={href} href={href}
              className="flex items-center gap-2 rounded-xl border border-border/30 px-4 py-2.5 text-sm text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-all">
              {label}
            </Link>
          ))}
        </div>

      </div>
    </div>
  );
}
