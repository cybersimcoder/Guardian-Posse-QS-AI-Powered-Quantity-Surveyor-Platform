/**
 * MINT Networking · Guardian QS
 *
 * Mission Improvements for Networking Technologies — FAM-MNT · GP-#1219–#1226
 * Layer 3 distribution switch governance chain for manufacturing and OT networks.
 * Easy install. GP relay built in. No VPN. Not agreeable. Governed.
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Network, Shield, ShieldCheck, Radio, Cpu, Zap, Activity,
  ArrowRight, ArrowUpRight, ChevronDown, ChevronUp,
  CheckCircle2, GitMerge, Lock, AlertTriangle, Server,
  Layers, Terminal, Wifi, Database, Cable,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const TEAL = "#14b8a6";
const SKY  = "#38bdf8";
const EME  = "#34d399";
const AMB  = "#F59E0B";
const ROSE = "#fb7185";

// ── Invention data ────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  icon: React.ReactNode;
}

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1219", code: "MNTLS-CR", title: "Network Layer Sovereignty Receipt",
    gap: "A Layer 3 switch's configuration state is polled by NMS tools but never cryptographically chained per-epoch — unauthorized config changes are detectable only if the NMS was watching at the exact moment. Post-event tampering leaves no forensic artifact.",
    chain: "MINT seals (switch_id_hash, config_hash, vlan_table_hash, acl_hash, routing_table_hash, epoch) via SNMP v3 / SSH / RESTCONF + HMAC + prevMntlsTag per epoch. Config drift beyond tolerance issues CONFIG-DRIFT-CR and triggers a GP relay alert within the epoch window.",
    std: "ISA/IEC 62443-3-3 · NIST SP 800-82 Rev.3 · NERC CIP-007 · Cisco IOS-XE RESTCONF · Arista eAPI · NSA CNSA 2.0 · EO 14110",
    icon: <Server className="w-4 h-4" />,
  },
  {
    gp: "GP-#1220", code: "MNTVR-CR", title: "VLAN Routing Attestation Receipt",
    gap: "Per-VLAN routing tables define inter-zone reachability in every manufacturing network but are never receipted — an unauthorized static route injection or VLAN reassignment creates a persistent lateral movement path that NMS tools log as a config event without governance chain.",
    chain: "Seals (vlan_id, route_table_hash, gateway_hash, epoch) per VLAN per epoch with HMAC + prevMntvr{vlan}Tag. A cross-VLAN route change without a current MNTVR-CR issues ROUTE-UNAUTH-CR and triggers relay alert. Bilateral acknowledgment required for inter-zone routing additions.",
    std: "ISA/IEC 62443-3-3 SR 5.1 · NIST SP 800-82 · NIST SP 800-53 SC-7 · IEEE 802.1Q · Purdue Model Zone 3/4 · NSA CNSA 2.0",
    icon: <Network className="w-4 h-4" />,
  },
  {
    gp: "GP-#1221", code: "MNTOB-CR", title: "OT/IT Boundary Governance Receipt",
    gap: "The OT/IT boundary (IDMZ) is the single most critical governance point in any manufacturing network — yet every traffic crossing is logged as a firewall event with no cryptographic receipt. Retroactive proof that a crossing was authorized is impossible without proprietary system access.",
    chain: "Seals (src_zone, dst_zone, traffic_class_hash, authorization_hash, epoch, crossing_count) per epoch + prevMntobTag. Unauthorized zone crossing issues BOUNDARY-BREACH-CR. Machine-readable by ISA/IEC 62443 assessors and NERC CIP auditors without proprietary system access.",
    std: "ISA/IEC 62443-3-3 SR 5.1 · NIST SP 800-82 · NERC CIP-005 · IEC 62351 · Purdue Model IDMZ · NIST SP 800-53 SC-7 · EO 14110",
    icon: <Shield className="w-4 h-4" />,
  },
  {
    gp: "GP-#1222", code: "MNTSC-CR", title: "Segment Change Chain Receipt",
    gap: "Network segment modifications (VLAN add/remove, ACL change, port reassignment, STP topology change) are the most common attack vector in manufacturing networks — yet they are logged as CLI commands without a chained receipt that binds the change, authorizing credential, and resulting state.",
    chain: "Every segment modification seals (change_type, change_hash, authorizing_id_hash, pre_state_hash, post_state_hash, epoch) within a 60-second receipt window. Missed window issues CHANGE-UNAUTH-CR. prevMntscTag chains all segment changes into a single auditable sequence per switch.",
    std: "ISA/IEC 62443-3-3 SR 3.6 · NIST SP 800-82 · NIST SP 800-53 CM-3 / CM-6 · NERC CIP-010 · IEEE 802.1D STP · NSA CNSA 2.0",
    icon: <GitMerge className="w-4 h-4" />,
  },
  {
    gp: "GP-#1223", code: "MNTRL-CR", title: "Relay Bridge Network Receipt",
    gap: "OT networks are deliberately isolated from cloud connectivity — yet governance reporting requires egress. Existing solutions require VPN tunnels, DMZ proxy servers, or proprietary cloud agents, adding complexity and new attack surfaces. No solution receipts the relay handshake itself.",
    chain: "MINT issues MNTRL-CR for every GP relay handshake and telemetry batch egress event: seals (relay_id_hash, telemetry_batch_hash, epoch, egress_latency_ms) + prevMntrlTag. Relay credential provisioned at install time. RELAY-GAP-CR issued if egress misses epoch window. No VPN required.",
    std: "ISA/IEC 62443-2-1 · NIST SP 800-82 · NIST SP 800-53 CA-3 · NERC CIP-005 (ESP boundary) · NSA CNSA 2.0 · EO 14110",
    icon: <Radio className="w-4 h-4" />,
  },
  {
    gp: "GP-#1224", code: "MNTAR-CR", title: "Access Control Receipt",
    gap: "Port-level MAC/IP access control is enforced by 802.1X or static ACLs but never receipted as a per-epoch sovereignty event — an unauthorized device that wins a race condition or exploits a brief policy gap leaves no chained forensic artifact beyond a syslog entry.",
    chain: "Seals (port_id, mac_hash, ip_hash, auth_method, authorization_hash, epoch) per port per epoch + prevMntar{port}Tag. Unauthorized MAC triggers MNTAR-BREACH-CR within one epoch and quarantines the port via MNTSC-CR. Machine-readable by ISA/IEC 62443 and CMMC L2 access control assessors.",
    std: "ISA/IEC 62443-3-3 SR 1.1 · IEEE 802.1X · NIST SP 800-82 · NIST SP 800-53 AC-3 · NERC CIP-007-6 R4 · CMMC L2 AC.L2-3.1.1",
    icon: <Lock className="w-4 h-4" />,
  },
  {
    gp: "GP-#1225", code: "MNTFW-CR", title: "Firmware Version Chain Receipt",
    gap: "Switch firmware versions are tracked in asset databases but never cryptographically chained — a firmware downgrade attack or unauthorized update is detectable only if the NMS polled at the exact moment of change. The resulting firmware state carries no chain of custody.",
    chain: "Seals (switch_id_hash, firmware_version_hash, vendor_sig_hash, epoch) at each boot and each polling epoch + prevMntfwTag. Firmware version change without authorized MNTFW-CR issues FIRMWARE-DRIFT-CR and suspends automated provisioning via MNTSC-CR until receipted.",
    std: "ISA/IEC 62443-2-3 · NIST SP 800-193 · NIST SP 800-82 · NERC CIP-007-6 R2 · CMMC L2 SI.L2-3.14.1 · NSA CNSA 2.0",
    icon: <Cpu className="w-4 h-4" />,
  },
  {
    gp: "GP-#1226", code: "MNTSD-CR", title: "MINT Network Sovereignty Declaration",
    gap: "No single artifact aggregates all Layer 3 network chain receipts into a machine-verifiable sovereignty declaration readable by ISA/IEC 62443, NERC CIP, and CMMC auditors without proprietary system access.",
    chain: "7 FAM-MNT roots → Merkle root · dual ML-DSA-65 co-sig (network_authority + GP_platform) · prevMntsdTag for multi-year continuity. Machine-readable by ISA/IEC 62443, NIST SP 800-82, NERC CIP, and CMMC Level 2 authorities without system access.",
    std: "ISA/IEC 62443 (all parts) · NIST SP 800-82 Rev.3 · NERC CIP · CMMC Level 2 · NIST SP 800-53 · NSA CNSA 2.0 · EO 14110",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── Chain flow ────────────────────────────────────────────────────────────────
function ChainFlow() {
  const steps = ["MNTLS-CR","MNTVR-CR","MNTOB-CR","MNTSC-CR","MNTRL-CR","MNTAR-CR","MNTFW-CR","MNTSD-CR"];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1.5">
          <span className="font-bold px-2 py-0.5 rounded text-teal-300"
            style={{ background: `${TEAL}15`, border: `1px solid ${TEAL}30` }}>{s}</span>
          {i < steps.length - 1 && <span style={{ color: `${TEAL}50` }}>→</span>}
        </div>
      ))}
    </div>
  );
}

// ── Invention accordion ───────────────────────────────────────────────────────
function InvCard({ inv }: { inv: Inv }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-border/60 bg-card/60 cursor-pointer hover:border-teal-500/30 hover:bg-card transition-all"
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1.5 rounded-lg shrink-0 bg-teal-500/10 text-teal-400">{inv.icon}</div>
          <span className="font-mono text-[10px] text-teal-400 shrink-0 font-bold">{inv.gp}</span>
          <span className="font-mono text-[11px] text-slate-300 shrink-0 font-bold">{inv.code}</span>
          <span className="text-xs text-slate-400 truncate">{inv.title}</span>
        </div>
        {open
          ? <ChevronUp className="w-3.5 h-3.5 shrink-0 text-teal-400" />
          : <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-600" />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body"
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-teal-500/12"
          >
            <div className="px-4 pb-4 pt-3 space-y-2.5">
              <div className="text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-300 font-semibold">Gap: </span>{inv.gap}
              </div>
              <div className="text-xs leading-relaxed" style={{ color: `${TEAL}cc` }}>
                <span className="font-semibold">Chain: </span>{inv.chain}
              </div>
              <div className="font-mono text-[9px] text-slate-600 pt-1">{inv.std}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Install step ──────────────────────────────────────────────────────────────
function InstallStep({ n, title, body, code }: { n: string; title: string; body: string; code?: string }) {
  return (
    <div className="flex gap-4">
      <div className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold text-teal-400"
        style={{ background: `${TEAL}15`, border: `1px solid ${TEAL}35` }}>{n}</div>
      <div className="flex-1 pb-6">
        <p className="text-sm font-semibold text-white mb-1">{title}</p>
        <p className="text-xs text-slate-400 leading-relaxed mb-2">{body}</p>
        {code && (
          <pre className="text-[11px] font-mono rounded-lg px-4 py-3 overflow-x-auto"
            style={{ background: `${TEAL}08`, border: `1px solid ${TEAL}20`, color: `${TEAL}dd` }}>
            {code}
          </pre>
        )}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function MintNetworking() {
  return (
    <div className="min-h-screen bg-background pb-24">

      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-border/40 bg-card/40">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background:
            "radial-gradient(900px 500px at 5% -10%, rgba(20,184,166,0.09), transparent 65%)," +
            "radial-gradient(700px 400px at 95% 110%, rgba(56,189,248,0.04), transparent 65%)" }} />
        <div className="relative max-w-5xl mx-auto px-6 py-12">
          <div className="flex items-center gap-2 mb-4">
            <Network className="w-4 h-4 text-teal-400" />
            <span className="text-xs font-mono uppercase tracking-widest text-teal-400">
              MINT · FAM-MNT · GP-#1219–#1226 · Mission Improvements for Networking Technologies
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white mb-3 leading-tight">
            Layer 3 Governance for{" "}
            <span style={{ color: TEAL }}>Manufacturing Networks</span>
          </h1>
          <p className="text-sm font-mono tracking-widest text-teal-400/70 mb-4">
            Easy install. GP relay built in. No VPN. Not monitored. Governed.
          </p>
          <p className="text-lg text-slate-300 leading-relaxed max-w-2xl mb-6">
            Manufacturing floors run on aging Layer 3 distribution switches with no chain
            of custody for configuration changes, boundary crossings, or firmware state.
            Existing solutions are too complicated, too segmented, and provide monitoring
            without governance. MINT sits adjacent to your L3 switch via SNMP/SSH/REST,
            issues a GP receipt for every sovereign network event, and reports to the
            cloud through the GP relay — no VPN, no proprietary agent, 15-minute install.
          </p>
          <div className="flex flex-wrap gap-2.5 mb-6">
            {[
              { label: "GP-#1219–#1226 · FAM-MNT", color: "bg-teal-500/10 border-teal-500/30 text-teal-300" },
              { label: "8 inventions · stage: preparing", color: "bg-slate-800/80 border-slate-700 text-slate-400" },
              { label: "ISA/IEC 62443 · NIST SP 800-82 · NERC CIP", color: "bg-sky-500/10 border-sky-500/30 text-sky-300" },
              { label: "ML-DSA-65 dual co-sig · NSA CNSA 2.0", color: "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" },
              { label: "CMMC Level 2 · SNMP v3 / SSH / RESTCONF", color: "bg-amber-500/10 border-amber-500/30 text-amber-300" },
            ].map(b => (
              <span key={b.label} className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${b.color}`}>
                {b.label}
              </span>
            ))}
          </div>
          <ChainFlow />
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-12">

        {/* ── The problem ── */}
        <section className="rounded-2xl border p-7" style={{ borderColor: `${TEAL}25`, background: `${TEAL}04` }}>
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-4">
            What MINT replaces on the manufacturing floor
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {[
              { icon: <AlertTriangle className="w-4 h-4" />, color: ROSE,
                title: "Monitoring without governance",
                body: "NMS and SIEM tools log network events but issue no cryptographic chain of custody. A VLAN change, a route injection, or a firmware downgrade leaves a syslog entry — not a receipted, auditable sovereignty event. MINT issues a GP receipt for every L3 change." },
              { icon: <Layers className="w-4 h-4" />, color: AMB,
                title: "Segmented solutions, no unified chain",
                body: "802.1X for access control, a separate SIEM for config changes, a third tool for firmware tracking, and none of them talk to each other. MINT issues a single FAM-MNT chain that aggregates all seven event types into one MNTSD-CR sovereignty declaration." },
              { icon: <Cable className="w-4 h-4" />, color: SKY,
                title: "VPN-dependent reporting",
                body: "Getting governance data out of an OT island requires VPN tunnels, DMZ proxy servers, or proprietary cloud agents — each a new attack surface. MINT uses the GP relay: a single outbound credential, no inbound ports, MNTRL-CR receipts the egress itself." },
              { icon: <Server className="w-4 h-4" />, color: TEAL,
                title: "Outdated equipment, no upgrade path",
                body: "Most manufacturing L3 switches support SNMP v3 and SSH regardless of age. MINT works with any switch from any vendor that exposes SNMP, SSH, or REST — no proprietary agent on the switch, no firmware requirement, no forklift upgrade." },
            ].map(g => (
              <div key={g.title} className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2" style={{ color: g.color }}>
                  {g.icon}
                  <span className="font-semibold text-sm">{g.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{g.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Architecture ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            MINT architecture · Layer 3 distribution switch governance
          </div>
          <div className="grid sm:grid-cols-3 gap-4 mb-6">
            {[
              { icon: <Cpu className="w-5 h-5" />, color: TEAL,
                label: "MINT Agent",
                sub: "Raspberry Pi 4 or industrial PC",
                detail: "Runs adjacent to the L3 switch. Polls via SNMP v3 / SSH / REST. Issues GP receipts locally. No proprietary firmware required. Works with Cisco, Juniper, Arista, HP, and any 802.1Q-compliant device." },
              { icon: <Network className="w-5 h-5" />, color: SKY,
                label: "L3 Distribution Switch",
                sub: "Any vendor · SNMP v3 / SSH / RESTCONF",
                detail: "No agent on the switch. No firmware change. MINT reads state externally and issues governance receipts for every epoch — config, VLANs, routing tables, ACLs, firmware version, port MAC tables." },
              { icon: <Radio className="w-5 h-5" />, color: EME,
                label: "GP Relay Egress",
                sub: "No VPN · single outbound credential",
                detail: "GP relay carries MNTRL-CR-receipted telemetry batches to the cloud. Single outbound HTTPS credential provisioned at install time. No inbound ports opened. RELAY-GAP-CR issued if egress misses epoch." },
            ].map(a => (
              <div key={a.label} className="rounded-xl border border-border/50 bg-background/60 p-4 flex flex-col gap-3">
                <div className="flex items-center gap-2" style={{ color: a.color }}>
                  {a.icon}
                  <span className="font-semibold text-sm text-white">{a.label}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500">{a.sub}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{a.detail}</p>
              </div>
            ))}
          </div>

          {/* Zone diagram */}
          <div className="rounded-xl p-4 font-mono text-[11px] text-slate-400 leading-relaxed"
            style={{ background: `${TEAL}06`, border: `1px solid ${TEAL}20` }}>
            <div className="mb-2 text-teal-400 font-bold text-[10px] uppercase tracking-widest">Purdue Model Integration</div>
            <div className="space-y-1">
              <div className="flex items-center gap-3"><span className="text-slate-600 w-24 shrink-0">L4 Enterprise</span><span style={{ color: `${TEAL}80` }}>─────</span><span>ERP · Business systems · MNTOB-CR receipts every L4↔L3 crossing</span></div>
              <div className="flex items-center gap-3"><span className="text-slate-600 w-24 shrink-0">IDMZ</span><span style={{ color: `${TEAL}80` }}>─────</span><span className="text-teal-400 font-bold">← MNTOB-CR boundary gate · MNTVR-CR routing attestation</span></div>
              <div className="flex items-center gap-3"><span className="text-slate-600 w-24 shrink-0">L3 Switch</span><span style={{ color: `${TEAL}80` }}>─────</span><span className="text-white">← MINT Agent · MNTLS/MNTSC/MNTAR/MNTFW receipts issued here</span></div>
              <div className="flex items-center gap-3"><span className="text-slate-600 w-24 shrink-0">L2 OT Network</span><span style={{ color: `${TEAL}80` }}>─────</span><span>PLCs · HMIs · SCADA · protected by boundary receipts above</span></div>
            </div>
          </div>
        </section>

        {/* ── GP tech integration ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            Existing GP technology MINT plugs into
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { icon: <Radio className="w-4 h-4" />, color: EME,
                label: "GP Relay",
                link: "/guardian-qs/",
                gp: "GP relay infrastructure",
                body: "MINT uses the same GP relay your other products run on. MNTRL-CR receipts every egress batch. Single outbound credential. No new infrastructure." },
              { icon: <Shield className="w-4 h-4" />, color: ROSE,
                label: "FAM-SMC Sovereign Messenger",
                link: "/guardian-qs/sovereign-messenger-service",
                gp: "GP-#1161–#1170",
                body: "Out-of-band C2 channel for MINT agent configuration and emergency governance commands. SMSA-CR seals every command to the MINT agent." },
              { icon: <Zap className="w-4 h-4" />, color: AMB,
                label: "FAM-DAC Comms Chain",
                link: "/guardian-qs/fam-dac",
                gp: "GP-#1203–#1210",
                body: "MINT's relay bridge pattern mirrors DACAC-CR bilateral session seals — the same architecture that governs drone A2C comms now governs OT network egress." },
              { icon: <Cpu className="w-4 h-4" />, color: TEAL,
                label: "Offline / Pi Deploy",
                link: "/guardian-qs/spiderclaw-pi-deploy",
                gp: "FAM-GOA offline gate",
                body: "MINT installs with the same offline installer pattern as Pi Deploy. Air-gap compatible. No cloud access required during install. GP relay credential provisioned via local config file." },
              { icon: <Activity className="w-4 h-4" />, color: SKY,
                label: "SIEM Bridge",
                link: "/guardian-qs/siem-bridge",
                gp: "FAM-SIEM families",
                body: "MNTLS/MNTSC receipts forward to the GP SIEM bridge. Existing SOC tooling receives GP-receipted network events without integration rework." },
              { icon: <Database className="w-4 h-4" />, color: "#a78bfa",
                label: "SpiderClaw OT Compliance",
                link: "/guardian-qs/zeroclaw-platforms",
                gp: "GP-#138–#143",
                body: "MNTSD-CR feeds SpiderClaw compliance evidence hub. ISA/IEC 62443 L3 switch governance evidence generated automatically per epoch." },
            ].map(t => (
              <Link key={t.label} href={t.link}>
                <div className="group rounded-xl border border-border/50 bg-background/60 p-4 flex flex-col gap-2 hover:border-teal-500/30 hover:bg-card transition-all cursor-pointer">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2" style={{ color: t.color }}>
                      {t.icon}
                      <span className="font-semibold text-sm text-white">{t.label}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-teal-400 transition-colors" />
                  </div>
                  <p className="font-mono text-[9px] text-slate-600">{t.gp}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{t.body}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── 8 Inventions ── */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-display font-semibold text-white">FAM-MNT · 8 Inventions</h2>
            <span className="text-xs font-mono text-slate-500">GP-#1219–#1226</span>
          </div>
          <div className="space-y-2.5">
            {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
          </div>
        </section>

        {/* ── Install flow ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            MINT install flow · Raspberry Pi 4 or industrial PC · ~15 minutes
          </div>
          <div className="relative">
            <div className="absolute left-3.5 top-0 bottom-0 w-px" style={{ background: `${TEAL}25` }} />
            <InstallStep n="1" title="Provision hardware"
              body="Any Linux SBC or industrial PC connected to the same management VLAN as your L3 distribution switch. Raspberry Pi 4 (4 GB) is sufficient for most manufacturing environments."
              code="# Tested on: Raspberry Pi 4, BeagleBone, Intel NUC, Siemens IPC\n# Requires: Debian/Ubuntu Linux, 2 GB RAM, LAN access to switch management port" />
            <InstallStep n="2" title="Run the MINT installer"
              body="Single-script install. Downloads the MINT daemon, configures SNMP v3 or SSH credentials, generates a GP relay credential, and provisions the first epoch."
              code="curl -fsSL https://gpcybersecurity.com/mint/install.sh | bash\n# Or offline: ./mint-install.sh --switch-ip 10.0.0.1 --relay-id <your-relay-id>" />
            <InstallStep n="3" title="First MNTLS-CR issued within 30 seconds"
              body="MINT polls the switch, seals the full config state, and issues the first Network Layer Sovereignty Receipt. The GP relay delivers it to your Guardian QS dashboard automatically." />
            <InstallStep n="4" title="Ongoing governance — no intervention required"
              body="MINT polls each epoch (configurable: 5–60 minutes), issues receipts for any state changes, fires breach receipts on unauthorized events, and forwards all governance evidence to the GP relay." />
          </div>

          {/* Vendor compatibility */}
          <div className="mt-4 rounded-xl p-4 font-mono text-[10px] text-slate-500"
            style={{ background: `${TEAL}05`, border: `1px solid ${TEAL}15` }}>
            <div className="text-teal-400 font-bold mb-2 uppercase tracking-widest">Switch compatibility</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {["Cisco Catalyst / IOS-XE (RESTCONF + SNMP)", "Juniper EX Series (NETCONF + SNMP)", "Arista EOS (eAPI + SNMP)", "HP/Aruba (AOS-Switch + SNMP)", "Dell EMC Networking OS (SNMP v3)", "Extreme Networks (SNMP v3)", "Brocade/Ruckus (SNMP v3)", "Any 802.1Q switch via SNMP v3"].map(v => (
                <div key={v} className="flex items-center gap-1.5 text-slate-400">
                  <CheckCircle2 className="w-3 h-3 shrink-0 text-teal-500" />
                  <span>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Standards ── */}
        <section className="rounded-xl border border-border/50 bg-card/30 p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-600 mb-4">
            Regulatory & standards alignment
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { framework: "ISA/IEC 62443", pillars: "Parts 2-1, 2-3, 3-3 · SR 1.1, 3.6, 5.1",
                color: TEAL, note: "MNTLS/MNTSC/MNTOB receipts close the ISA/IEC 62443 gap between configuration management (2-1), patch management (2-3), and zone boundary access (3-3 SR 5.1)" },
              { framework: "NIST SP 800-82 Rev.3", pillars: "ICS Security · all OT control categories",
                color: SKY, note: "MINT provides the configuration management, access control, and boundary protection receipt evidence required by NIST SP 800-82 — machine-readable without system access" },
              { framework: "NERC CIP", pillars: "CIP-005 (ESP boundary) · CIP-007 (systems security) · CIP-010 (config management)",
                color: EME, note: "MNTOB-CR OT/IT boundary receipts satisfy CIP-005 Electronic Security Perimeter requirements; MNTSC-CR + MNTFW-CR satisfy CIP-010 configuration change management" },
              { framework: "CMMC Level 2", pillars: "AC.L2-3.1.1 · CM-3 / CM-6 · SI.L2-3.14.1",
                color: AMB, note: "MNTAR-CR port access sovereignty satisfies CMMC AC.L2-3.1.1; MNTFW-CR firmware chain satisfies SI.L2-3.14.1; MNTSD-CR aggregation provides Level 2 evidence package" },
            ].map(f => (
              <div key={f.framework} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2" style={{ color: f.color }}>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-sm font-semibold text-white">{f.framework}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500">{f.pillars}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{f.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Cross-links ── */}
        <section className="flex flex-wrap gap-4">
          <Link href="/zeroclaw-platforms">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/8 text-amber-300 text-sm font-semibold hover:bg-amber-500/15 transition-colors cursor-pointer">
              <Shield className="w-4 h-4" />SpiderClaw OT Compliance<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/siem-bridge">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/30 bg-sky-500/8 text-sky-300 text-sm font-semibold hover:bg-sky-500/15 transition-colors cursor-pointer">
              <Activity className="w-4 h-4" />SIEM Receipt Bridge<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/spiderclaw-pi-deploy">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-teal-500/30 bg-teal-500/8 text-teal-300 text-sm font-semibold hover:bg-teal-500/15 transition-colors cursor-pointer">
              <Cpu className="w-4 h-4" />Pi / Offline Deploy<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/fam-dac">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/8 text-cyan-300 text-sm font-semibold hover:bg-cyan-500/15 transition-colors cursor-pointer">
              <Radio className="w-4 h-4" />FAM-DAC Comms Chain<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <a href="/guardianposse-grid/">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 text-emerald-300 text-sm font-semibold hover:bg-emerald-500/15 transition-colors cursor-pointer">
              <Network className="w-4 h-4" />Guardian Posse PCM^RTOS<ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </a>
        </section>

        {/* ── Receipt strip ── */}
        <section className="rounded-xl px-6 py-4" style={{ border: `1px solid ${TEAL}20`, background: `${TEAL}04` }}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="font-mono text-[10px] text-slate-500">
              FAM-MNT · MINT Network Sovereignty · GP-#1219–#1226 · 8 inventions · stage: preparing · submitted 2026-07-26
            </div>
            <div className="flex flex-wrap gap-2">
              {["MNTLS-CR","MNTVR-CR","MNTOB-CR","MNTSC-CR","MNTRL-CR","MNTAR-CR","MNTFW-CR","MNTSD-CR"].map(c => (
                <span key={c} className="font-mono text-[9px] px-1.5 py-0.5 rounded text-teal-400"
                  style={{ background: `${TEAL}10`, border: `1px solid ${TEAL}25` }}>{c}</span>
              ))}
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
