// HomeNetworkSovereignty.tsx — FAM-HNS (GP-#1613–#1622)
// Bridges FAM-VSF (Sovereign Site Composer) × FAM-MNT (MINT Networking)
// across the full OSI stack with an Industrial DMZ for home network cybersecurity.
// The "Grandma's house" sovereignty suite.

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wifi, ShieldCheck, Lock, Router, Network, Globe, Server,
  Activity, AlertTriangle, CheckCircle2, XCircle, Layers,
  RefreshCw, Send, BadgeCheck, Fingerprint, Hash, Eye,
  Smartphone, Tv, Thermometer, HardDrive, PhoneCall,
  ChevronDown, ChevronUp, Home, Zap, Shield, Download, Printer, FileText,
} from "lucide-react";
import { getApiBase } from "@/lib/api";
import { createHnsReport, type HnsReport } from "@/lib/hns-report";

// ── Palette ──────────────────────────────────────────────────────────────────
const TEAL   = "#14b8a6";
const CYAN   = "#06b6d4";
const GREEN  = "#22c55e";
const AMBER  = "#f59e0b";
const ROSE   = "#f43f5e";
const VIOLET = "#8b5cf6";
const PINK   = "#ec4899";
const BG     = "#030d0d";
const CARD   = "#061212";
const BORDER = "#0f2323";

// ── Reveal animation ─────────────────────────────────────────────────────────
const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.5 },
};

// ── 10 Inventions ─────────────────────────────────────────────────────────────
const INVENTIONS = [
  { code: "HNSVB-CR",  gp: "GP-#1613", title: "VSF-MNT Bridge Receipt",            color: VIOLET },
  { code: "HNSL1-CR",  gp: "GP-#1614", title: "Layer 1 Physical Attestation",      color: GREEN  },
  { code: "HNSL2-CR",  gp: "GP-#1615", title: "Layer 2 VLAN Sovereignty Gate",     color: TEAL   },
  { code: "HNSZN-CR",  gp: "GP-#1616", title: "IDMZ Zone Placement Receipt",       color: CYAN   },
  { code: "HNSL47-CR", gp: "GP-#1617", title: "L4–L7 Session Governance",          color: VIOLET },
  { code: "HNSIOT-CR", gp: "GP-#1618", title: "IoT Device Sovereignty Receipt",    color: AMBER  },
  { code: "HNSGM-CR",  gp: "GP-#1619", title: "Grandma Mode Receipt",              color: PINK   },
  { code: "HNSTL-CR",  gp: "GP-#1620", title: "Telemetry Loop Receipt",            color: CYAN   },
  { code: "HNSGF-CR",  gp: "GP-#1621", title: "Home Network Governance Fusion",    color: TEAL   },
  { code: "HNSSD-CR",  gp: "GP-#1622", title: "Home Network Sovereign Declaration", color: GREEN },
];

// ── OSI Stack definition ─────────────────────────────────────────────────────
const OSI_LAYERS = [
  { layer: 7, name: "Application",  receipt: "HNSL47-CR", color: VIOLET,
    sub: "DNS sovereignty (RPZ + DoH) · HTTP/S governance · IoT protocol enforcement (MQTT, CoAP)" },
  { layer: 6, name: "Presentation", receipt: "HNSL47-CR", color: VIOLET,
    sub: "TLS 1.3 cipher governance · certificate pinning · rogue CA detection" },
  { layer: 5, name: "Session",      receipt: "HNSL47-CR", color: CYAN,
    sub: "TLS session governance · port-knock admin access · anomaly scoring" },
  { layer: 4, name: "Transport",    receipt: "HNSL47-CR", color: CYAN,
    sub: "TCP/UDP inspection · port policy enforcement · state table governance" },
  { layer: 3, name: "Network",      receipt: "HNSZN-CR",  color: TEAL,
    sub: "IDMZ placement anchor · routing policy hash · two-firewall topology enforcement" },
  { layer: 2, name: "Data Link",    receipt: "HNSL2-CR",  color: TEAL,
    sub: "VLAN segmentation (IoT/Personal/Trusted) · MAC allowlist · rogue device quarantine" },
  { layer: 1, name: "Physical",     receipt: "HNSL1-CR",  color: GREEN,
    sub: "Wire integrity fingerprint · RF spectrum attestation · physical port MAC sovereignty" },
];

// ── VLAN zones ───────────────────────────────────────────────────────────────
const VLANS = [
  { name: "IoT VLAN",      id: 100, cidr: "192.168.100.0/24", color: ROSE,   icon: Wifi,
    devices: ["Smart TV", "Ring Doorbell", "Nest Thermostat", "Alexa Echo", "Smart Plugs"],
    policy: "No access to Personal or Trusted VLANs. DNS filtered. Internet egress on allowlist only." },
  { name: "Personal VLAN", id: 1,   cidr: "192.168.1.0/24",   color: CYAN,   icon: Smartphone,
    devices: ["Laptops", "Phones", "Tablets", "Gaming Consoles"],
    policy: "Can reach Trusted VLAN for file sharing. Blocked from IoT management interfaces." },
  { name: "Trusted VLAN",  id: 10,  cidr: "192.168.10.0/24",  color: GREEN,  icon: ShieldCheck,
    devices: ["Grandma's Laptop", "Approved Family Devices", "NAS / Backups"],
    policy: "Highest trust tier. Full DNS resolution. Priority QoS. Guardian-monitored." },
];

// ── IoT device categories ────────────────────────────────────────────────────
const IOT_CATEGORIES = [
  { icon: Tv,          name: "Entertainment",  examples: "Smart TV · Streaming stick · Soundbar",                  receipt: "HNSIOT-CR" },
  { icon: Thermometer, name: "Climate / Safety", examples: "Thermostat · Smoke detector · Water sensor",           receipt: "HNSIOT-CR" },
  { icon: Wifi,        name: "Security Cameras",examples: "Doorbell cam · Indoor camera · Motion sensor",          receipt: "HNSIOT-CR" },
  { icon: Zap,         name: "Smart Plugs / Lighting", examples: "Smart outlets · Hue bulbs · Light strips",       receipt: "HNSIOT-CR" },
  { icon: HardDrive,   name: "Voice Assistants", examples: "Alexa · Google Home · Apple HomePod",                  receipt: "HNSIOT-CR" },
  { icon: Server,      name: "Routers / Hubs",   examples: "Zigbee coordinator · Z-Wave hub · Matter bridge",      receipt: "HNSZN-CR" },
];

// ── Grandma Mode alert templates ─────────────────────────────────────────────
const GM_ALERTS = [
  { technical: "Unauthorized MAC address detected on VLAN 1 — quarantine initiated", plain: "A device I don't recognize tried to join your network. I blocked it.", level: "amber" },
  { technical: "HNSTL-CR anomaly: outbound DNS query volume exceeds 3σ threshold",   plain: "Something on your network is acting unusual. Your family has been notified.", level: "amber" },
  { technical: "HNSL1-CR RF beacon: rogue access point detected on channel 6",        plain: "Someone nearby may be trying to trick your devices. Stay on your normal WiFi.", level: "red" },
  { technical: "All systems nominal — HNSGF-CR posture: green",                       plain: "Your home network is safe. Everything looks good.", level: "green" },
];

// ── Component ─────────────────────────────────────────────────────────────────
export default function HomeNetworkSovereignty() {
  const [expandedLayer, setExpandedLayer]   = useState<number | null>(null);
  const [expandedVlan,  setExpandedVlan]    = useState<number | null>(null);
  const [expandedAlert, setExpandedAlert]   = useState<number | null>(null);
  const [deployOpen,    setDeployOpen]      = useState(false);
  const [lockdownMode,  setLockdownMode]    = useState<"idle" | "confirming" | "locked">("idle");
  const [postureLight,  setPostureLight]    = useState<"green" | "amber" | "red">("green");
  const [reportHomeId, setReportHomeId] = useState("");
  const [report, setReport] = useState<HnsReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Deploy form state
  const [deployForm, setDeployForm] = useState({
    homeId: "", guardianEmail: "", grandmaDeviceMac: "",
    vsfSiteHash: "", mintTopologyHash: "",
  });
  const [deploying, setDeploying]   = useState(false);
  const [deployResult, setDeployResult] = useState<{
    hnsvbReceipt: string; hnsznReceipt: string; hnsgmReceipt: string; hnsgfReceipt: string;
  } | null>(null);
  const [deployError, setDeployError] = useState<string | null>(null);

  const handleDeploy = useCallback(async () => {
    setDeploying(true);
    setDeployError(null);
    try {
      const token = localStorage.getItem("gp_token");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`${getApiBase()}/api/hns/deploy`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          homeId: deployForm.homeId.trim(),
          guardianEmail: deployForm.guardianEmail.trim(),
          grandmaDeviceMac: deployForm.grandmaDeviceMac.trim(),
          vsfSiteHash: deployForm.vsfSiteHash.trim() || undefined,
          mintTopologyHash: deployForm.mintTopologyHash.trim() || undefined,
        }),
      });
      const d = await res.json();
      if (!d.ok) throw new Error(d.error ?? "Deploy failed");
      setDeployResult(d);
    } catch (e: unknown) {
      setDeployError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setDeploying(false);
    }
  }, [deployForm]);

  const handleLoadReport = useCallback(async () => {
    const homeId = reportHomeId.trim();
    if (!homeId) return;
    setReportLoading(true);
    setReportError(null);
    setReport(null);
    try {
      const token = localStorage.getItem("gp_token");
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${getApiBase()}/api/hns/posture/${encodeURIComponent(homeId)}`, {
        headers,
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : `Could not load HNS receipts (HTTP ${res.status}).`);
      }
      setReport(await createHnsReport(data));
    } catch (e: unknown) {
      setReportError(e instanceof Error ? e.message : "Unable to create the report.");
    } finally {
      setReportLoading(false);
    }
  }, [reportHomeId]);

  const handleDownloadReport = useCallback(() => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hns-report-${report.homeId.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [report]);

  const handleLockdown = useCallback(async () => {
    if (lockdownMode === "idle") { setLockdownMode("confirming"); return; }
    if (lockdownMode === "confirming") {
      setPostureLight("red");
      setLockdownMode("locked");
      if (deployForm.homeId) {
        try {
          const token = localStorage.getItem("gp_token");
          const hdrs: Record<string, string> = { "Content-Type": "application/json" };
          if (token) hdrs["Authorization"] = `Bearer ${token}`;
          await fetch(`${getApiBase()}/api/hns/grandma-lockdown`, {
            method: "POST",
            headers: hdrs,
            credentials: "include",
            body: JSON.stringify({ homeId: deployForm.homeId }),
          });
        } catch { /* fire and forget */ }
      }
    }
  }, [lockdownMode, deployForm.homeId]);

  return (
    <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0" }}>

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b" style={{ borderColor: BORDER }}>
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[700px] h-[400px] rounded-full opacity-12 blur-3xl"
               style={{ background: `radial-gradient(ellipse, ${TEAL}, transparent)` }} />
          <div className="absolute top-0 right-1/4 w-[500px] h-[300px] rounded-full opacity-8 blur-3xl"
               style={{ background: `radial-gradient(ellipse, ${VIOLET}, transparent)` }} />
        </div>
        <div className="relative mx-auto max-w-5xl px-4 pt-16 pb-14 text-center">
          <motion.div {...reveal} className="flex flex-wrap items-center justify-center gap-2 mb-8">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: `${TEAL}18`, border: `1px solid ${TEAL}50`, color: TEAL }}>
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: TEAL }} />
              FAM-HNS · GP-#1613–#1622
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: `${VIOLET}15`, border: `1px solid ${VIOLET}40`, color: VIOLET }}>
              VSF × MNT Bridge
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: `${GREEN}15`, border: `1px solid ${GREEN}40`, color: GREEN }}>
              <Activity className="w-3 h-3" /> 10 inventions · submitted
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: `${PINK}15`, border: `1px solid ${PINK}40`, color: PINK }}>
              <Home className="w-3 h-3" /> Grandma Mode
            </span>
          </motion.div>

          <motion.h1 {...reveal} className="text-4xl sm:text-6xl font-display font-bold leading-tight mb-5">
            Home Network{" "}
            <span style={{ color: TEAL }}>Sovereignty</span>
          </motion.h1>

          <motion.p {...reveal}
            className="text-lg sm:text-xl text-slate-300/80 max-w-3xl mx-auto leading-relaxed mb-3">
            Every layer. Every device. Every family member — protected by cryptographic receipts
            from the physical wire all the way to the end user, anchored by an Industrial DMZ
            that no rogue device can cross without a GP-signed receipt.
          </motion.p>

          <motion.p {...reveal} className="text-sm font-mono mb-10" style={{ color: `${TEAL}bb` }}>
            HNSVB-CR · HNSL1-CR · HNSL2-CR · HNSZN-CR · HNSL47-CR · HNSIOT-CR · HNSGM-CR · HNSTL-CR · HNSGF-CR · HNSSD-CR
          </motion.p>

          <motion.div {...reveal} className="flex flex-wrap justify-center gap-4">
            <button
              onClick={() => setDeployOpen(true)}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl font-bold text-base transition-all hover:scale-105"
              style={{
                background: `linear-gradient(135deg, ${TEAL}, ${CYAN})`,
                color: "#030d0d",
                boxShadow: `0 0 36px ${TEAL}40`,
              }}
            >
              <ShieldCheck className="w-5 h-5" />
              Deploy Home Network Config
            </button>
            <a href="/mint-networking"
               className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: `${TEAL}50`, color: TEAL, background: `${TEAL}10` }}>
              <Network className="w-4 h-4" /> MINT Networking
            </a>
            <a href="/sovereign-site-composer"
               className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: `${VIOLET}50`, color: VIOLET, background: `${VIOLET}10` }}>
              <Layers className="w-4 h-4" /> Site Composer
            </a>
          </motion.div>
        </div>
      </section>

      {/* ── VSF × MNT Bridge ─────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <motion.div {...reveal}>
          <div className="text-xs font-mono uppercase tracking-widest mb-6 flex items-center gap-2" style={{ color: VIOLET }}>
            <Hash className="w-3.5 h-3.5" /> HNSVB-CR — VSF × MNT Bridge Receipt
          </div>
          <div className="rounded-2xl border p-6" style={{ background: CARD, borderColor: `${VIOLET}30` }}>
            <div className="grid sm:grid-cols-3 gap-4 items-center">
              {/* VSF */}
              <div className="rounded-xl border p-4 text-center" style={{ borderColor: `${VIOLET}40`, background: `${VIOLET}08` }}>
                <Layers className="w-8 h-8 mx-auto mb-2" style={{ color: VIOLET }} />
                <div className="font-bold text-sm" style={{ color: VIOLET }}>Sovereign Site Composer</div>
                <div className="text-xs text-slate-500 font-mono mt-1">FAM-VSF · VSFSD-CR</div>
                <div className="text-[11px] text-slate-600 mt-2">Site configuration hash. Every page, every route, every white-label context — sealed.</div>
              </div>

              {/* Bridge arrow */}
              <div className="flex flex-col items-center gap-2">
                <div className="text-xs font-mono text-slate-500 mb-1">countersigned by both chains</div>
                <div className="w-full h-px" style={{ background: `linear-gradient(90deg, ${VIOLET}, ${TEAL})` }} />
                <div className="rounded-xl border px-3 py-2 text-center w-full"
                     style={{ borderColor: `${TEAL}50`, background: `${TEAL}08` }}>
                  <div className="text-xs font-mono font-bold" style={{ color: TEAL }}>HNSVB-CR</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">GP-#1613 · Bridge Receipt</div>
                  <div className="text-[10px] text-slate-600 mt-1 font-mono break-all">
                    HMAC-SHA256(K_home,<br />VSFSD-CR ‖ MNTSD-CR)
                  </div>
                </div>
                <div className="w-full h-px" style={{ background: `linear-gradient(90deg, ${TEAL}, ${VIOLET})` }} />
              </div>

              {/* MNT */}
              <div className="rounded-xl border p-4 text-center" style={{ borderColor: `${TEAL}40`, background: `${TEAL}08` }}>
                <Network className="w-8 h-8 mx-auto mb-2" style={{ color: TEAL }} />
                <div className="font-bold text-sm" style={{ color: TEAL }}>MINT Networking</div>
                <div className="text-xs text-slate-500 font-mono mt-1">FAM-MNT · MNTSD-CR</div>
                <div className="text-[11px] text-slate-600 mt-2">L3 topology receipt. Every switch, every route, every VLAN — cryptographically governed.</div>
              </div>
            </div>

            <p className="text-sm text-slate-400 mt-5 leading-relaxed text-center">
              HNSVB-CR is the first receipt in the Home Network Sovereignty chain. It proves that the
              site topology (from VSF) and the network governance (from MNT) were composed together
              under the same K_home key — so no configuration drift can occur between the site layer
              and the network layer without invalidating both receipts simultaneously.
            </p>
          </div>
        </motion.div>
      </section>

      {/* ── OSI Stack Tower ──────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-xl font-display font-bold mb-2">OSI Sovereignty Stack</h2>
          <p className="text-sm text-slate-500 mb-6">
            Every layer from the physical wire to the application protocol carries its own GP receipt.
            The IDMZ enforcement lives at Layer 3 (HNSZN-CR) and is cryptographically anchored to every
            layer above and below it.
          </p>
        </motion.div>

        <div className="grid sm:grid-cols-[1fr_2fr] gap-4 items-start">
          {/* Stack column */}
          <div className="flex flex-col gap-2">
            {/* IDMZ overlay label */}
            <div className="text-[10px] font-mono uppercase tracking-widest text-center mb-1" style={{ color: AMBER }}>
              ← IDMZ enforcement boundary (HNSZN-CR) →
            </div>
            {OSI_LAYERS.map((l, i) => (
              <motion.button
                key={l.layer}
                initial={{ opacity: 0, x: -12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06 }}
                onClick={() => setExpandedLayer(expandedLayer === l.layer ? null : l.layer)}
                className="w-full rounded-xl border px-4 py-3 text-left transition-all hover:scale-[1.02]"
                style={{
                  background: expandedLayer === l.layer ? `${l.color}12` : CARD,
                  borderColor: expandedLayer === l.layer ? `${l.color}50` : BORDER,
                  boxShadow: l.layer === 3 ? `0 0 12px ${AMBER}20` : undefined,
                }}
              >
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0"
                        style={{ background: `${l.color}20`, color: l.color }}>
                    L{l.layer}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">{l.name}</div>
                    <div className="text-[10px] font-mono mt-0.5" style={{ color: l.color }}>{l.receipt}</div>
                  </div>
                  <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: l.color }} />
                </div>
                <AnimatePresence>
                  {expandedLayer === l.layer && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <p className="text-xs text-slate-400 mt-2 pt-2 border-t leading-relaxed"
                         style={{ borderColor: BORDER }}>{l.sub}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.button>
            ))}
            <div className="text-[10px] font-mono text-center mt-2 text-slate-600">
              L1 = wire · L7 = user · IDMZ @ L3
            </div>
          </div>

          {/* IDMZ topology diagram */}
          <motion.div {...reveal} className="rounded-2xl border p-5"
                      style={{ background: CARD, borderColor: BORDER }}>
            <div className="text-xs font-mono uppercase tracking-widest mb-4 flex items-center gap-2" style={{ color: AMBER }}>
              <Shield className="w-3.5 h-3.5" /> HNSZN-CR — IDMZ Topology (Two-Firewall True DMZ)
            </div>

            {/* Horizontal flow diagram */}
            <div className="space-y-3">
              {/* Internet */}
              <div className="rounded-xl border px-3 py-2.5 text-center"
                   style={{ borderColor: `${ROSE}40`, background: `${ROSE}08` }}>
                <Globe className="w-5 h-5 mx-auto mb-1" style={{ color: ROSE }} />
                <div className="text-xs font-bold" style={{ color: ROSE }}>Internet</div>
                <div className="text-[10px] text-slate-600">Untrusted — all inbound traffic suspicious</div>
              </div>

              {/* Arrow down */}
              <div className="flex justify-center">
                <div className="flex flex-col items-center gap-0.5">
                  <div className="w-px h-4" style={{ background: AMBER }} />
                  <div className="text-[9px] font-mono" style={{ color: AMBER }}>inspected</div>
                </div>
              </div>

              {/* Firewall A */}
              <div className="rounded-xl border px-3 py-2.5 text-center"
                   style={{ borderColor: `${AMBER}40`, background: `${AMBER}08` }}>
                <ShieldCheck className="w-5 h-5 mx-auto mb-1" style={{ color: AMBER }} />
                <div className="text-xs font-bold" style={{ color: AMBER }}>Firewall A (Ingress)</div>
                <div className="text-[10px] text-slate-500">Stateful inspection · IPS · DDoS protection</div>
                <div className="text-[9px] font-mono mt-0.5" style={{ color: AMBER }}>HNSZN-CR anchors FW-A ruleset hash</div>
              </div>

              {/* DMZ zone */}
              <div className="rounded-xl border-2 px-3 py-3 text-center"
                   style={{ borderColor: `${AMBER}60`, background: `${AMBER}05`, borderStyle: "dashed" }}>
                <div className="text-xs font-bold mb-1" style={{ color: AMBER }}>DMZ — Screened Subnet</div>
                <div className="grid grid-cols-3 gap-2 text-[9px]">
                  {["Web Proxy", "DNS Relay", "Mail Gateway"].map(s => (
                    <div key={s} className="rounded px-1.5 py-1" style={{ background: `${AMBER}12`, color: "#cbd5e1" }}>{s}</div>
                  ))}
                </div>
                <div className="text-[9px] text-slate-600 mt-1.5">
                  No DMZ service can initiate connections to the home interior. HNSZN-CR enforces this.
                </div>
              </div>

              {/* Firewall B */}
              <div className="rounded-xl border px-3 py-2.5 text-center"
                   style={{ borderColor: `${TEAL}40`, background: `${TEAL}08` }}>
                <ShieldCheck className="w-5 h-5 mx-auto mb-1" style={{ color: TEAL }} />
                <div className="text-xs font-bold" style={{ color: TEAL }}>Firewall B (Egress)</div>
                <div className="text-[10px] text-slate-500">VLAN enforcement · DNS sinkholes · QoS</div>
                <div className="text-[9px] font-mono mt-0.5" style={{ color: TEAL }}>HNSZN-CR countersigns FW-B ruleset hash</div>
              </div>

              {/* VLANs */}
              <div className="grid grid-cols-3 gap-2">
                {VLANS.map(v => (
                  <div key={v.id} className="rounded-xl border px-2 py-2 text-center"
                       style={{ borderColor: `${v.color}40`, background: `${v.color}08` }}>
                    <div className="text-[10px] font-bold" style={{ color: v.color }}>{v.name}</div>
                    <div className="text-[9px] font-mono text-slate-600 mt-0.5">VLAN {v.id}</div>
                    <div className="text-[9px] font-mono text-slate-400">{v.cidr}</div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── VLAN detail ──────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-xl font-display font-bold mb-2">
            Three-VLAN Segmentation — HNSL2-CR
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            A compromised smart TV cannot reach Grandma's laptop. A rogue IoT device cannot
            see the personal VLAN. Each boundary is enforced by MAC allowlist governance
            and auto-quarantine to a honeypot VLAN on violation.
          </p>
          <div className="grid sm:grid-cols-3 gap-4">
            {VLANS.map((v, i) => (
              <div key={i}>
                <button
                  className="w-full rounded-2xl border p-5 text-left transition-all hover:scale-[1.01]"
                  style={{ background: CARD, borderColor: expandedVlan === i ? `${v.color}50` : BORDER }}
                  onClick={() => setExpandedVlan(expandedVlan === i ? null : i)}
                >
                  <v.icon className="w-6 h-6 mb-3" style={{ color: v.color }} />
                  <div className="font-bold mb-0.5" style={{ color: v.color }}>{v.name}</div>
                  <div className="text-xs font-mono text-slate-500 mb-1">VLAN {v.id} · {v.cidr}</div>
                  <div className="text-xs text-slate-500">
                    {v.devices.slice(0, 3).join(" · ")}
                    {v.devices.length > 3 && " + more"}
                  </div>
                </button>
                <AnimatePresence>
                  {expandedVlan === i && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-b-2xl border border-t-0 p-4 text-xs"
                           style={{ borderColor: `${v.color}30`, background: `${v.color}05` }}>
                        <div className="text-slate-400 mb-2">All devices:</div>
                        <div className="flex flex-wrap gap-1 mb-3">
                          {v.devices.map(d => (
                            <span key={d} className="px-2 py-0.5 rounded text-[10px] font-mono"
                                  style={{ background: `${v.color}12`, color: v.color }}>
                              {d}
                            </span>
                          ))}
                        </div>
                        <div className="text-slate-500 leading-relaxed">{v.policy}</div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── IoT Device Sovereignty ───────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-xl font-display font-bold mb-2">
            IoT Device Sovereignty — HNSIOT-CR
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            Every smart home device is registered to its VLAN at onboarding. Firmware integrity
            is checked against the HNSIOT-CR receipt. Unauthorized devices are quarantined
            before they can speak on any VLAN. Protocol governance covers MQTT, CoAP, Zigbee, and Z-Wave.
          </p>
          <div className="grid sm:grid-cols-3 gap-3">
            {IOT_CATEGORIES.map((cat, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="rounded-xl border p-4"
                style={{ background: CARD, borderColor: BORDER }}>
                <cat.icon className="w-5 h-5 mb-2" style={{ color: AMBER }} />
                <div className="font-semibold text-sm mb-1">{cat.name}</div>
                <div className="text-[11px] text-slate-500 mb-2">{cat.examples}</div>
                <div className="inline-flex items-center gap-1 text-[9px] font-mono px-2 py-0.5 rounded"
                     style={{ background: `${AMBER}12`, color: AMBER }}>
                  <Fingerprint className="w-2.5 h-2.5" /> {cat.receipt}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── Grandma Mode ─────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-xl font-display font-bold mb-2 flex items-center gap-2">
            <Home className="w-5 h-5" style={{ color: PINK }} />
            Grandma Mode — HNSGM-CR
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            Enterprise-grade protection with a neighborhood-friendly interface. Every
            cryptographic event is translated into plain English. One button locks everything
            down and notifies the family guardian immediately.
          </p>

          <div className="grid sm:grid-cols-2 gap-6">
            {/* Traffic light posture */}
            <div className="rounded-2xl border p-6 flex flex-col items-center"
                 style={{ background: CARD, borderColor: BORDER }}>
              <div className="text-xs font-mono uppercase tracking-widest mb-4 text-slate-500">
                Live Posture — HNSGF-CR
              </div>

              {/* Traffic light */}
              <div className="flex flex-col items-center gap-2 mb-5 p-4 rounded-2xl"
                   style={{ background: "#030a09", border: `1px solid ${BORDER}` }}>
                {(["green", "amber", "red"] as const).map(color => (
                  <button
                    key={color}
                    onClick={() => setPostureLight(color)}
                    className="w-14 h-14 rounded-full transition-all hover:scale-105"
                    style={{
                      background: postureLight === color
                        ? color === "green" ? GREEN : color === "amber" ? AMBER : ROSE
                        : "#1e2f2f",
                      boxShadow: postureLight === color
                        ? `0 0 20px ${color === "green" ? GREEN : color === "amber" ? AMBER : ROSE}60`
                        : "none",
                      opacity: postureLight === color ? 1 : 0.3,
                    }}
                  />
                ))}
              </div>

              <div className="text-center">
                <div className="text-xl font-bold mb-1"
                     style={{ color: postureLight === "green" ? GREEN : postureLight === "amber" ? AMBER : ROSE }}>
                  {postureLight === "green" && "Your network is safe ✓"}
                  {postureLight === "amber" && "Unusual activity detected"}
                  {postureLight === "red"   && "Emergency lockdown active"}
                </div>
                <div className="text-sm text-slate-400">
                  {postureLight === "green" && "Everything looks good. All devices are on their proper network."}
                  {postureLight === "amber" && "Something unusual is happening. Your family has been notified."}
                  {postureLight === "red"   && "All network traffic has been blocked. Your guardian is on the way."}
                </div>
              </div>
            </div>

            {/* Alert translations + lockdown */}
            <div className="space-y-3">
              <div className="text-xs font-mono uppercase tracking-widest mb-3 text-slate-500">
                Plain-Language Alert Translations
              </div>
              {GM_ALERTS.map((alert, i) => (
                <button key={i}
                  className="w-full rounded-xl border p-3 text-left transition-all hover:scale-[1.01]"
                  style={{
                    background: expandedAlert === i ? `${alert.level === "green" ? GREEN : alert.level === "amber" ? AMBER : ROSE}08` : CARD,
                    borderColor: expandedAlert === i ? `${alert.level === "green" ? GREEN : alert.level === "amber" ? AMBER : ROSE}40` : BORDER,
                  }}
                  onClick={() => setExpandedAlert(expandedAlert === i ? null : i)}
                >
                  <div className="flex items-start gap-2">
                    <span className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                          style={{ background: alert.level === "green" ? GREEN : alert.level === "amber" ? AMBER : ROSE }} />
                    <div>
                      <div className="text-sm font-semibold">{alert.plain}</div>
                      <AnimatePresence>
                        {expandedAlert === i && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                          >
                            <div className="text-[10px] font-mono text-slate-600 mt-1.5 leading-relaxed">{alert.technical}</div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </button>
              ))}

              {/* Emergency lockdown button */}
              <div className="mt-4">
                {lockdownMode === "locked" ? (
                  <div className="rounded-xl border p-4 text-center"
                       style={{ borderColor: `${ROSE}50`, background: `${ROSE}10` }}>
                    <XCircle className="w-8 h-8 mx-auto mb-2" style={{ color: ROSE }} />
                    <div className="font-bold text-sm" style={{ color: ROSE }}>Lockdown Active — HNSGM-CR issued</div>
                    <div className="text-xs text-slate-500 mt-1">Guardian notified · All traffic blocked · Contact GP to release</div>
                  </div>
                ) : (
                  <button
                    onClick={handleLockdown}
                    className="w-full rounded-xl border p-4 font-bold text-sm transition-all hover:scale-[1.01]"
                    style={{
                      borderColor: lockdownMode === "confirming" ? `${ROSE}70` : `${ROSE}40`,
                      background: lockdownMode === "confirming" ? `${ROSE}15` : `${ROSE}08`,
                      color: ROSE,
                    }}
                  >
                    {lockdownMode === "idle" && <><AlertTriangle className="w-4 h-4 inline mr-2" />Lock Everything Down</>}
                    {lockdownMode === "confirming" && <><AlertTriangle className="w-4 h-4 inline mr-2" />Tap again to confirm lockdown</>}
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ── 10 Inventions ────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-xl font-display font-bold mb-6">
            FAM-HNS — 10 Patent Inventions (GP-#1613–#1622)
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map((inv, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, x: i % 2 === 0 ? -10 : 10 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.04 }}
                className="rounded-xl border p-4 flex items-center gap-3"
                style={{ background: CARD, borderColor: `${inv.color}25` }}>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                     style={{ background: `${inv.color}15`, border: `1px solid ${inv.color}30` }}>
                  <CheckCircle2 className="w-4 h-4" style={{ color: inv.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-mono text-xs font-bold" style={{ color: inv.color }}>{inv.code}</div>
                  <div className="text-sm font-semibold">{inv.title}</div>
                  <div className="text-[10px] text-slate-600 font-mono">{inv.gp}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <div className="w-1.5 h-1.5 rounded-full" style={{ background: GREEN }} />
                  <span className="text-[10px] font-mono" style={{ color: GREEN }}>submitted</span>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── Governance Fusion Formula ────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}
          className="rounded-2xl border p-6"
          style={{ background: `${TEAL}06`, borderColor: `${TEAL}30` }}>
          <div className="text-xs font-mono uppercase tracking-widest mb-3 flex items-center gap-2" style={{ color: TEAL }}>
            <Activity className="w-3.5 h-3.5" /> HNSGF-CR — Home Network Governance Fusion Formula
          </div>
          <code className="text-xs font-mono text-slate-300 leading-loose block">
            HNSGF-CR = HMAC-SHA256(K_home,<br />
            &nbsp;&nbsp;HNSVB-CR ‖ HNSL1-CR ‖ HNSL2-CR ‖ HNSZN-CR<br />
            &nbsp;&nbsp;‖ HNSL47-CR ‖ HNSIOT-CR ‖ HNSGM-CR ‖ HNSTL-CR)
          </code>
          <p className="text-xs text-slate-500 mt-3">
            K_home = home deployment key issued at HNSVB-CR signing time.{" "}
            HNSGF-CR is the authoritative posture token for this home network deployment —
            it is embedded into ATO evidence packages, family guardian alerts, and
            GPCybersecurity.com audit reports. HNSSD-CR closes over HNSGF-CR as the
            terminal sovereign declaration.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {INVENTIONS.slice(0, 8).map(inv => (
              <span key={inv.code}
                    className="px-2 py-0.5 rounded text-[9px] font-mono"
                    style={{ background: `${inv.color}12`, color: inv.color, border: `1px solid ${inv.color}25` }}>
                {inv.code}
              </span>
            ))}
            <span className="px-2 py-0.5 rounded text-[9px] font-mono"
                  style={{ background: `${GREEN}12`, color: GREEN, border: `1px solid ${GREEN}25` }}>
              → HNSSD-CR
            </span>
          </div>
        </motion.div>
      </section>

      {/* ── Downloadable / printable evidence report ────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <div className="rounded-2xl border p-6" style={{ background: CARD, borderColor: `${CYAN}35` }}>
            <div className="flex items-center gap-2 mb-2" style={{ color: CYAN }}>
              <FileText className="w-4 h-4" />
              <h2 className="text-xl font-display font-bold">Home Network Evidence Report</h2>
            </div>
            <p className="text-sm text-slate-400 mb-5">
              Load persisted HNS receipts and event receipts from the authenticated posture API. This report does not invent receipts or attest to hardware liveness.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <label className="flex-1">
                <span className="text-xs text-slate-400 mb-1 block">Home ID</span>
                <input
                  data-testid="input-hns-report-home-id"
                  className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                  style={{ borderColor: BORDER }}
                  placeholder="Enter the deployed Home ID"
                  value={reportHomeId}
                  onChange={e => { setReportHomeId(e.target.value); setReport(null); setReportError(null); }}
                />
              </label>
              <button
                data-testid="button-load-hns-report"
                onClick={handleLoadReport}
                disabled={reportLoading || !reportHomeId.trim()}
                className="self-end px-5 py-2.5 rounded-lg font-semibold text-sm disabled:opacity-50"
                style={{ background: `${CYAN}18`, border: `1px solid ${CYAN}50`, color: CYAN }}
              >
                {reportLoading ? <><RefreshCw className="w-4 h-4 inline mr-2 animate-spin" />Loading receipts…</> : "Load report"}
              </button>
            </div>
            {reportError && (
              <div data-testid="status-hns-report-error" role="alert" className="rounded-lg border px-4 py-3 mt-4 text-sm"
                   style={{ borderColor: `${ROSE}40`, background: `${ROSE}10`, color: ROSE }}>
                {reportError}
              </div>
            )}
          </div>
        </motion.div>

        {report && (
          <>
            <style>{`
              @media print {
                body * { visibility: hidden !important; }
                #hns-report-document, #hns-report-document * { visibility: visible !important; }
                #hns-report-document { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; color: #111 !important; background: #fff !important; border: 0 !important; }
                #hns-report-document * { color: #111 !important; background: transparent !important; border-color: #bbb !important; box-shadow: none !important; }
                .hns-report-controls { display: none !important; }
              }
            `}</style>
            <div id="hns-report-document" className="rounded-2xl border p-6 mt-5" style={{ background: CARD, borderColor: BORDER }}>
              <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                <div>
                  <div className="text-xs uppercase tracking-widest font-mono" style={{ color: CYAN }}>Guardian QS · FAM-HNS evidence snapshot</div>
                  <h3 data-testid="text-hns-report-home-id" className="text-2xl font-bold mt-1">Home {report.homeId}</h3>
                  <div data-testid="text-hns-report-captured-at" className="text-xs font-mono text-slate-400 mt-1">Captured from API: {report.capturedAt}</div>
                </div>
                <div className="hns-report-controls flex gap-2">
                  <button data-testid="button-download-hns-report" onClick={handleDownloadReport}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold"
                    style={{ color: CYAN, border: `1px solid ${CYAN}50`, background: `${CYAN}10` }}>
                    <Download className="w-4 h-4" /> Download JSON
                  </button>
                  <button data-testid="button-print-hns-report" onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold"
                    style={{ color: TEAL, border: `1px solid ${TEAL}50`, background: `${TEAL}10` }}>
                    <Printer className="w-4 h-4" /> Print
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 mb-5">
                <div className="rounded-xl border p-4" style={{ borderColor: BORDER }}>
                  <div className="text-[10px] uppercase tracking-widest font-mono text-slate-500 mb-2">API posture snapshot</div>
                  <div data-testid="text-hns-report-posture" className="text-sm">Posture: {report.posture.value ?? "not supplied"}</div>
                  <div className="text-sm">Lockdown active: {report.posture.lockdownActive === null ? "not supplied" : report.posture.lockdownActive ? "yes" : "no"}</div>
                  <div className="text-xs text-slate-500 mt-2">Deployment updated: {report.posture.updatedAt ?? "not supplied"}</div>
                  <div className="text-xs text-slate-500">Deployed: {report.posture.deployedAt ?? "not supplied"}</div>
                </div>
                <div data-testid="status-sovereign-pi-heartbeat" className="rounded-xl border p-4" style={{ borderColor: `${AMBER}45`, background: `${AMBER}07` }}>
                  <div className="text-[10px] uppercase tracking-widest font-mono mb-2" style={{ color: AMBER }}>Sovereign Pi / service heartbeat: UNAVAILABLE</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{report.sovereignPiHeartbeat.explanation}</p>
                  <p className="text-xs text-slate-400 leading-relaxed mt-2"><strong>Setup guidance:</strong> {report.sovereignPiHeartbeat.setupGuidance}</p>
                </div>
              </div>

              <div className="text-xs uppercase tracking-widest font-mono text-slate-400 mb-2">API-recorded receipt values</div>
              <p className="text-xs text-amber-300/80 mb-3">
                These values were returned by the authenticated HNS posture API. The API does not expose receipt-signature verification; listed values are not represented as independently verified signatures.
              </p>
              {report.receipts.length ? (
                <div className="space-y-3">
                  {report.receipts.map((receipt, index) => (
                    <div key={`${receipt.source}-${receipt.code}-${index}`} data-testid={`card-hns-receipt-${index}`}
                      className="rounded-xl border p-4" style={{ borderColor: BORDER }}>
                      <div className="flex flex-wrap justify-between gap-2 mb-2">
                        <span className="font-mono text-xs font-bold" style={{ color: receipt.source === "event" ? VIOLET : TEAL }}>
                          {receipt.code} · {receipt.source === "event" ? "event log" : "deployment record"}
                        </span>
                        <span className="text-[10px] text-slate-500">{receipt.eventType ? `${receipt.eventType} · ` : ""}{receipt.recordedAt ?? "record time not supplied"}</span>
                      </div>
                      <div data-testid={`text-hns-receipt-value-${index}`} className="font-mono text-[11px] break-all text-slate-200">{receipt.value}</div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-3">Locally calculated SHA-256 of exact receipt text</div>
                      <div data-testid={`text-hns-receipt-hash-${index}`} className="font-mono text-[11px] break-all" style={{ color: CYAN }}>{receipt.sha256OfReceiptText}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p data-testid="text-hns-no-receipts" className="rounded-xl border p-4 text-sm text-slate-400" style={{ borderColor: BORDER }}>
                  The API returned no deployment or event receipt values for this home.
                </p>
              )}

              <div className="rounded-xl border p-4 mt-5" style={{ borderColor: `${GREEN}45`, background: `${GREEN}06` }}>
                <div className="text-[10px] uppercase tracking-widest font-mono mb-2" style={{ color: GREEN }}>Locally calculated report digest · SHA-256</div>
                <div data-testid="text-hns-report-digest" className="font-mono text-xs break-all text-slate-200">{report.reportDigestSha256}</div>
                <p data-testid="text-hns-report-digest-scope" className="text-xs text-slate-400 mt-2">{report.reportDigestScope}</p>
              </div>
              <p className="text-[10px] font-mono text-slate-500 mt-4">Source: {report.source}. Report capture time is local to the browser. The report digest does not make the source receipts independently verified.</p>
            </div>
          </>
        )}
      </section>

      {/* ── Deploy Modal ─────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {deployOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.80)" }}
            onClick={(e) => { if (e.target === e.currentTarget) { setDeployOpen(false); setDeployResult(null); setDeployError(null); } }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-2xl border p-6 relative max-h-[90vh] overflow-y-auto"
              style={{ background: CARD, borderColor: `${TEAL}50` }}
            >
              <button
                onClick={() => { setDeployOpen(false); setDeployResult(null); setDeployError(null); }}
                className="absolute top-4 right-4 text-slate-500 hover:text-slate-300"
              >✕</button>

              {deployResult ? (
                <div className="text-center py-6">
                  <ShieldCheck className="w-14 h-14 mx-auto mb-4" style={{ color: TEAL }} />
                  <h3 className="text-xl font-bold mb-2">Home Network Deployed</h3>
                  <p className="text-sm text-slate-400 mb-5">
                    All 7 OSI layers are now governed. IDMZ is active. Grandma Mode is armed.
                    Guardian notification sent.
                  </p>
                  <div className="space-y-2 text-left">
                    {[
                      { label: "HNSVB-CR Bridge", value: deployResult.hnsvbReceipt, color: VIOLET },
                      { label: "HNSZN-CR IDMZ",   value: deployResult.hnsznReceipt, color: TEAL   },
                      { label: "HNSGM-CR Grandma", value: deployResult.hnsgmReceipt, color: PINK  },
                      { label: "HNSGF-CR Fusion",  value: deployResult.hnsgfReceipt, color: GREEN  },
                    ].map(r => (
                      <div key={r.label} className="rounded-xl border p-3"
                           style={{ borderColor: `${r.color}30`, background: `${r.color}06` }}>
                        <div className="text-[10px] font-mono text-slate-500 mb-0.5">{r.label}</div>
                        <div className="text-[11px] font-mono break-all" style={{ color: r.color }}>{r.value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                         style={{ background: `${TEAL}20`, border: `1px solid ${TEAL}50` }}>
                      <ShieldCheck className="w-4 h-4" style={{ color: TEAL }} />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg">Deploy Home Network Config</h3>
                      <p className="text-xs text-slate-500 font-mono">HNSVB-CR → HNSZN-CR → HNSGM-CR</p>
                    </div>
                  </div>

                  {deployError && (
                    <div className="rounded-lg border px-4 py-3 mb-4 text-sm"
                         style={{ borderColor: `${ROSE}40`, background: `${ROSE}10`, color: ROSE }}>
                      {deployError}
                    </div>
                  )}

                  <div className="space-y-4">
                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Home ID *</span>
                      <input className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                             style={{ borderColor: BORDER }}
                             placeholder="GRANDMA-HOME-001"
                             value={deployForm.homeId}
                             onChange={e => setDeployForm(f => ({ ...f, homeId: e.target.value }))} />
                    </label>

                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Family Guardian Email</span>
                      <input className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                             style={{ borderColor: BORDER }}
                             placeholder="guardian@family.com"
                             value={deployForm.guardianEmail}
                             onChange={e => setDeployForm(f => ({ ...f, guardianEmail: e.target.value }))} />
                    </label>

                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Grandma's Device MAC Address</span>
                      <input className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none font-mono"
                             style={{ borderColor: BORDER }}
                             placeholder="AA:BB:CC:DD:EE:FF"
                             value={deployForm.grandmaDeviceMac}
                             onChange={e => setDeployForm(f => ({ ...f, grandmaDeviceMac: e.target.value }))} />
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs text-slate-400 mb-1 block">VSF Site Hash (optional)</span>
                        <input className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none font-mono"
                               style={{ borderColor: BORDER }}
                               placeholder="VSFSD-CR hash…"
                               value={deployForm.vsfSiteHash}
                               onChange={e => setDeployForm(f => ({ ...f, vsfSiteHash: e.target.value }))} />
                      </label>
                      <label className="block">
                        <span className="text-xs text-slate-400 mb-1 block">MINT Topology Hash (optional)</span>
                        <input className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none font-mono"
                               style={{ borderColor: BORDER }}
                               placeholder="MNTSD-CR hash…"
                               value={deployForm.mintTopologyHash}
                               onChange={e => setDeployForm(f => ({ ...f, mintTopologyHash: e.target.value }))} />
                      </label>
                    </div>

                    <button
                      onClick={handleDeploy}
                      disabled={deploying || !deployForm.homeId.trim()}
                      className="w-full py-3 rounded-xl font-bold text-sm transition-all hover:scale-[1.01] disabled:opacity-50"
                      style={{
                        background: `linear-gradient(135deg, ${TEAL}, ${CYAN})`,
                        color: "#030d0d",
                        boxShadow: `0 0 24px ${TEAL}30`,
                      }}
                    >
                      {deploying ? <><RefreshCw className="w-4 h-4 inline mr-2 animate-spin" />Deploying…</> : <><ShieldCheck className="w-4 h-4 inline mr-2" />Deploy &amp; Issue Receipts</>}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Links ────────────────────────────────────────────────────────────── */}
      <section className="border-t py-10" style={{ borderColor: BORDER, background: "#040f0f" }}>
        <div className="mx-auto max-w-5xl px-4">
          <div className="flex flex-wrap gap-4 justify-center">
            <a href="/mint-networking"
               className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: `${TEAL}50`, color: TEAL, background: `${TEAL}10` }}>
              <Network className="w-4 h-4" /> MINT Networking
            </a>
            <a href="/sovereign-site-composer"
               className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: `${VIOLET}50`, color: VIOLET, background: `${VIOLET}10` }}>
              <Layers className="w-4 h-4" /> Sovereign Site Composer
            </a>
            <a href="/sovereign-composer"
               className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: `${CYAN}50`, color: CYAN, background: `${CYAN}10` }}>
              <Lock className="w-4 h-4" /> Sovereign Composer (CO Process)
            </a>
            <a href="/sovereign-site-composer"
               className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: `${GREEN}50`, color: GREEN, background: `${GREEN}10` }}>
              <BadgeCheck className="w-4 h-4" /> ARCS Self-Certification
            </a>
          </div>
          <p className="text-center text-[11px] font-mono text-slate-400 mt-6">
            FAM-HNS · GP-#1613–#1622 · PCM^RTOS-compatible · VSF × MNT bridge · All submissions 2026-08-01
          </p>
        </div>
      </section>

    </div>
  );
}
