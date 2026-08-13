/**
 * GP Home Network — Sovereign Pi Product Page
 * GP-#2100–#2109 · FAM-GHN · GP-NP-121 (preparing)
 *
 * The customer-facing product page for the GP Home Network Pi.
 * Covers: what it is, what's in the box, the 10 inventions,
 * download/purchase flow, error code lookup, and documentation.
 */

import { useState } from "react";
import { Shield, Wifi, Lock, Zap, Server, Globe, Download, ChevronRight, CheckCircle, AlertTriangle, HelpCircle } from "lucide-react";

// ── Error code knowledge base ─────────────────────────────────────────────────
const ERROR_CODES: Record<string, { title: string; fix: string }> = {
  "ERR-WAN-001":       { title: "No internet detected at first boot", fix: "Check that an ethernet cable is connected between the Pi and your ISP router. Try a different cable or port." },
  "ERR-VPN-001":       { title: "OpenVPN server restart failed", fix: "SSH into the Pi and run: sudo journalctl -u openvpn-server@gp-home -n 50. Common cause: port 1194/UDP is blocked by your ISP." },
  "ERR-DISK-001":      { title: "Disk usage critical (>90%)", fix: "Remove old logs: sudo journalctl --vacuum-size=200M. Consider a larger SD card (64 GB+ recommended)." },
  "ERR-TEMP-001":      { title: "CPU temperature critical (>80°C)", fix: "Ensure the Pi has adequate airflow. Add a heatsink or active cooling. Never enclose without ventilation." },
  "ERR-MEM-001":       { title: "Memory usage critical (>90%)", fix: "Restart the Pi: sudo reboot. If recurring, contact GP support — may indicate a memory leak in a running service." },
  "ERR-DASH-001":      { title: "Dashboard failed to restart", fix: "SSH in and run: sudo systemctl status gp-home-dashboard. Then: sudo node /opt/gp-home/dashboard-server.js to see the error." },
  "ERR-INTEGRITY-001": { title: "File tamper detected", fix: "Run: sudo bash /opt/gp-home/update-agent.sh --apply to restore verified binaries. If the issue persists, reflash the SD card." },
  "ERR-UPDATE-SIG":    { title: "Bundle signature invalid", fix: "The downloaded update bundle failed signature verification. It was rejected and not applied. Try the update again. If repeated, contact GP support." },
  "ERR-NET-001":       { title: "Network interface not detected", fix: "Check that the ethernet cable is securely connected. Try: sudo ip link show on the Pi to list interfaces." },
  "WARN-VPN-001":      { title: "OpenVPN not running on start", fix: "Likely a port conflict. Check: sudo ss -tulnp | grep 1194. Ensure no other VPN service is using port 1194." },
};

// ── Invention table ───────────────────────────────────────────────────────────
const INVENTIONS = [
  { gp: "GP-#2100", receipt: "GHNFB-CR",   title: "First-Boot Sovereign Provisioning", desc: "Orchestrates all provisioning in a single idempotent script on first boot." },
  { gp: "GP-#2101", receipt: "GHNVPN-CR",  title: "OpenVPN Auto-Provisioning + QR",    desc: "EasyRSA PKI generated locally. No GP involvement. QR code for mobile import." },
  { gp: "GP-#2102", receipt: "GHNDASH-CR", title: "Local Sovereign Management Dashboard", desc: "Browser-based management at gp-home.local:3000. Zero npm, no cloud." },
  { gp: "GP-#2103", receipt: "GHNDNS-CR",  title: "Dynamic DNS Sovereign Bridge",       desc: "DuckDNS / Cloudflare / No-IP cron integration. .ovpn files auto-updated." },
  { gp: "GP-#2104", receipt: "GHNDIAG-CR", title: "Self-Diagnostic Integrity Daemon",   desc: "Health checks every 60 s. Auto-heals failed services. CRTA receipt on every check." },
  { gp: "GP-#2105", receipt: "GHNLIC-CR",  title: "Offline License Activation",         desc: "Whop license validation with 7-day offline grace period. Never abrupt lockout." },
  { gp: "GP-#2106", receipt: "GHNWUP-CR",  title: "Home Network Sovereign Update Protocol", desc: "WUP extension for home devices. Binary bundles only — no source code." },
  { gp: "GP-#2107", receipt: "GHNIMG-CR",  title: "Sovereign Image Builder",            desc: "Reproducible Raspberry Pi OS image CI. SBOM manifest on every build." },
  { gp: "GP-#2108", receipt: "GHNVLAN-CR", title: "VLAN Governance Auto-Configuration", desc: "3-zone iptables enforcement: IoT / Personal / Trusted. Idempotent, reboot-safe." },
  { gp: "GP-#2109", receipt: "GHNQR-CR",   title: "Quantum-Sealed Home Network Declaration", desc: "PQ-sealed CRTA chain declaration binding all 10 inventions to the device identity." },
];

const FEATURES = [
  { icon: Shield,   label: "Zero cloud dependency",       desc: "Runs entirely offline after first activation." },
  { icon: Lock,     label: "No source code shipped",       desc: "Compiled binaries and bundled dist only." },
  { icon: Wifi,     label: "OpenVPN + WireGuard ready",    desc: "Auto-provisioned on first boot. QR code for mobile." },
  { icon: Globe,    label: "Dynamic DNS included",         desc: "Stay reachable even when your home IP changes." },
  { icon: Server,   label: "VLAN segmentation",            desc: "IoT, Personal, and Trusted zones enforced." },
  { icon: Zap,      label: "Self-healing daemon",          desc: "Auto-restarts failed services, monitors temperature." },
];

const STEPS = [
  "Flash the GP Home Network image to a 32 GB+ SD card using Raspberry Pi Imager",
  "Insert the card into your Raspberry Pi 5 and power it on",
  "From any device on your home network, open: http://gp-home.local:3000",
  "Follow the 5-step wizard — takes about 3 minutes",
  "Scan the QR code to add the VPN on your phone",
  "Done — your sovereign home network is live",
];

export default function GpHomeNetworkPage() {
  const [errorQuery, setErrorQuery] = useState("");
  const [errorResult, setErrorResult] = useState<null | { code: string; title: string; fix: string }>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "inventions" | "errorcodes" | "docs">("overview");

  function lookupError() {
    const code = errorQuery.trim().toUpperCase();
    const match = ERROR_CODES[code];
    setErrorResult(match ? { code, ...match } : null);
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white">
      {/* Hero */}
      <div className="border-b border-[#1e2035]">
        <div className="max-w-5xl mx-auto px-6 py-16">
          <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-3 py-1 mb-6">
            <span className="text-xs font-mono text-emerald-400">GP-#2100–#2109 · FAM-GHN · GP-NP-121</span>
          </div>
          <h1 className="text-4xl font-bold mb-4 tracking-tight">GP Home Network</h1>
          <p className="text-xl text-slate-400 mb-8 max-w-2xl">
            A sovereign, plug-and-play home network Pi. No cloud. No source code exposure. No support call required.
            Managed from your browser at <span className="font-mono text-emerald-400">gp-home.local:3000</span>.
          </p>
          <div className="flex flex-wrap gap-3">
            <button className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 transition text-sm font-medium">
              <Download size={15} /> Download Image
            </button>
            <button className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-500/10 border border-violet-500/30 text-violet-400 hover:bg-violet-500/20 transition text-sm font-medium">
              Purchase License <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-[#1e2035] sticky top-0 bg-[#0a0a0f] z-10">
        <div className="max-w-5xl mx-auto px-6 flex gap-0">
          {(["overview", "inventions", "errorcodes", "docs"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`px-5 py-3.5 text-sm border-b-2 transition capitalize ${
                activeTab === t
                  ? "border-emerald-400 text-emerald-400"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              {t === "errorcodes" ? "Error Codes" : t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10">

        {/* OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-10">
            {/* Features */}
            <div>
              <h2 className="text-lg font-semibold mb-5">What's included</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {FEATURES.map((f) => (
                  <div key={f.label} className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <f.icon size={15} className="text-emerald-400" />
                      <span className="text-sm font-medium">{f.label}</span>
                    </div>
                    <p className="text-xs text-slate-400">{f.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Requirements */}
            <div className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg p-6">
              <h2 className="text-sm font-mono text-slate-500 uppercase tracking-widest mb-4">Requirements</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {[
                  ["Hardware",   "Raspberry Pi 5 (4 GB or 8 GB)"],
                  ["SD card",    "32 GB+ (64 GB recommended)"],
                  ["Network",    "Ethernet connection to your router"],
                  ["Power",      "Official Pi 5 USB-C power supply (5V/5A)"],
                  ["License",    "GP Home Network license (one-time or subscription)"],
                  ["Setup time", "~3 minutes via browser wizard"],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-3">
                    <span className="text-slate-500 w-24 shrink-0 font-mono text-xs">{k}</span>
                    <span className="text-slate-300">{v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Setup steps */}
            <div>
              <h2 className="text-lg font-semibold mb-5">Setup — 6 steps, ~3 minutes</h2>
              <div className="space-y-3">
                {STEPS.map((step, i) => (
                  <div key={i} className="flex gap-4 items-start">
                    <div className="w-7 h-7 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-mono text-emerald-400">{i + 1}</span>
                    </div>
                    <p className="text-sm text-slate-300 pt-1">{step}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Architecture */}
            <div className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg p-6">
              <h2 className="text-sm font-mono text-slate-500 uppercase tracking-widest mb-4">Architecture</h2>
              <pre className="text-xs font-mono text-slate-300 leading-relaxed overflow-x-auto">{`ISP Modem ──► Raspberry Pi 5 (GP Home Network) ──► Home LAN
                       │
                       ├─ Dashboard:  http://gp-home.local:3000
                       ├─ OpenVPN:    port 1194/UDP (remote access)
                       ├─ WireGuard:  port 51820/UDP (optional)
                       ├─ Zones:      IoT · Personal · Trusted
                       └─ Updates:    WUP binary pull from GP servers`}</pre>
            </div>

            {/* Security posture */}
            <div className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg p-6">
              <h2 className="text-sm font-mono text-slate-500 uppercase tracking-widest mb-4">Security Posture</h2>
              <div className="space-y-2">
                {[
                  ["Source code",    "NEVER shipped — compiled binaries and bundled dist only"],
                  ["PKI",            "Generated locally on the Pi — never leaves the device"],
                  ["Sessions",       "HMAC-SHA256 signed, rotated on every boot"],
                  ["Updates",        "GP-signed binary bundles — signature verified before apply"],
                  ["Tamper guard",   "SHA-256 manifest checked every 15 minutes"],
                  ["Regulatory",     "NIST SP 800-53 SC-12/13 · IEC 62443 §4.3.3.6 · CMMC SC.L2-3.13.10"],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-3 py-1 border-b border-[#13131f] last:border-0">
                    <span className="text-slate-500 w-32 shrink-0 font-mono text-xs">{k}</span>
                    <span className="text-sm text-slate-300">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* INVENTIONS */}
        {activeTab === "inventions" && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 mb-6">
              <div className="text-xs font-mono text-slate-500 bg-[#0f0f1a] border border-[#1e2035] rounded px-3 py-1.5">
                10 inventions · GP-NP-121 (preparing) · Regulatory: NIST SP 800-53 / IEC 62443 / CMMC Level 2
              </div>
            </div>
            {INVENTIONS.map((inv) => (
              <div key={inv.gp} className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg p-4 flex gap-4">
                <div className="shrink-0">
                  <div className="text-xs font-mono text-violet-400 mb-1">{inv.gp}</div>
                  <div className="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded px-2 py-0.5">{inv.receipt}</div>
                </div>
                <div>
                  <div className="text-sm font-medium mb-1">{inv.title}</div>
                  <div className="text-xs text-slate-400">{inv.desc}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ERROR CODES */}
        {activeTab === "errorcodes" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold mb-2">Error Code Lookup</h2>
              <p className="text-sm text-slate-400 mb-4">
                Enter an error code from your dashboard (e.g. <span className="font-mono text-amber-400">ERR-VPN-001</span>) to see the fix.
                No support call required.
              </p>
              <div className="flex gap-3">
                <input
                  type="text"
                  value={errorQuery}
                  onChange={(e) => setErrorQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && lookupError()}
                  placeholder="ERR-VPN-001"
                  className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg px-4 py-2.5 text-sm font-mono flex-1 text-white outline-none focus:border-emerald-500"
                />
                <button onClick={lookupError} className="px-5 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm hover:bg-emerald-500/20 transition">
                  Look up
                </button>
              </div>
              {errorResult && (
                <div className="mt-4 bg-[#0f0f1a] border border-emerald-500/20 rounded-lg p-5">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle size={15} className="text-amber-400" />
                    <span className="font-mono text-sm text-amber-400">{errorResult.code}</span>
                  </div>
                  <div className="font-medium mb-2">{errorResult.title}</div>
                  <div className="text-sm text-slate-300 leading-relaxed">{errorResult.fix}</div>
                </div>
              )}
              {errorQuery && !errorResult && (
                <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                  <HelpCircle size={14} /> Code not found — try the full code (e.g. ERR-VPN-001)
                </div>
              )}
            </div>

            {/* All codes */}
            <div>
              <h2 className="text-sm font-mono text-slate-500 uppercase tracking-widest mb-4">All Error Codes</h2>
              <div className="space-y-3">
                {Object.entries(ERROR_CODES).map(([code, { title, fix }]) => (
                  <div key={code} className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`font-mono text-xs px-2 py-0.5 rounded border ${code.startsWith("ERR") ? "text-red-400 border-red-500/30 bg-red-500/10" : "text-amber-400 border-amber-500/30 bg-amber-500/10"}`}>{code}</span>
                      <span className="text-sm font-medium">{title}</span>
                    </div>
                    <p className="text-xs text-slate-400 ml-1">{fix}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* DOCS */}
        {activeTab === "docs" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { title: "Quick Start Guide",         desc: "Flash, power on, open wizard — full walkthrough with screenshots.",   icon: Zap },
                { title: "VPN Setup — Mobile",        desc: "Import .ovpn or scan QR code on iOS/Android. Tested on OpenVPN Connect.", icon: Wifi },
                { title: "VPN Setup — Desktop",       desc: "Import .ovpn on macOS, Windows, Linux using Tunnelblick or OpenVPN.",  icon: Lock },
                { title: "Dynamic DNS Setup",         desc: "Configure DuckDNS (free), Cloudflare, or No-IP for remote access.",   icon: Globe },
                { title: "VLAN Configuration",        desc: "Understand IoT / Personal / Trusted zones and how to add devices.",   icon: Server },
                { title: "OTA Update Guide",          desc: "How updates work — check, apply, and rollback procedures.",            icon: Download },
              ].map((doc) => (
                <div key={doc.title} className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg p-5 hover:border-slate-600 transition cursor-pointer group">
                  <div className="flex items-start gap-3">
                    <doc.icon size={16} className="text-emerald-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-sm font-medium mb-1 group-hover:text-emerald-400 transition">{doc.title}</div>
                      <div className="text-xs text-slate-400">{doc.desc}</div>
                    </div>
                    <ChevronRight size={14} className="text-slate-600 ml-auto mt-0.5 group-hover:text-slate-400 transition" />
                  </div>
                </div>
              ))}
            </div>

            {/* Regulatory mapping */}
            <div className="bg-[#0f0f1a] border border-[#1e2035] rounded-lg p-6">
              <h2 className="text-sm font-mono text-slate-500 uppercase tracking-widest mb-4">Regulatory Mapping</h2>
              <div className="space-y-2 text-sm">
                {[
                  ["NIST SP 800-53", "SC-12/13 (Crypto), IA-5 (Auth), SI-2/7 (Integrity), CM-6"],
                  ["IEC 62443",      "§4.3.3.6 (Network Segmentation / VLAN isolation)"],
                  ["CMMC Level 2",   "SC.L2-3.13.1/5/6/10 · IA.L2-3.5.1 · SI.L2-3.14.1"],
                  ["EO 14028",       "§4 SBOM — every image build produces a signed SBOM manifest"],
                  ["NIST CSF",       "Protect → PR.AC, PR.DS, PR.IP; Detect → DE.CM"],
                ].map(([std, controls]) => (
                  <div key={std} className="flex gap-3 py-2 border-b border-[#13131f] last:border-0">
                    <span className="text-violet-400 font-mono text-xs w-36 shrink-0">{std}</span>
                    <span className="text-slate-300 text-xs">{controls}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-5">
              <div className="flex gap-2 items-start">
                <AlertTriangle size={14} className="text-amber-400 mt-0.5 shrink-0" />
                <div className="text-xs text-slate-300">
                  <span className="font-medium text-amber-400">Support policy</span><br />
                  GP Home Network is designed to be self-supporting. Most issues are resolved via the dashboard,
                  error code lookup, or OTA update. GP does not provide one-on-one remote support for home network deployments.
                  For enterprise deployments with dedicated support, see the <span className="text-emerald-400">Forward Plan Engine</span> or
                  contact your GP representative.
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* CRTA footer */}
      <div className="border-t border-[#1e2035] mt-10 py-6">
        <div className="max-w-5xl mx-auto px-6 flex items-center justify-between text-xs font-mono text-slate-600">
          <span>FAM-GHN · GP-#2100–#2109 · GP-NP-121</span>
          <span>NIST SP 800-53 · IEC 62443 · CMMC L2</span>
        </div>
      </div>
    </div>
  );
}
