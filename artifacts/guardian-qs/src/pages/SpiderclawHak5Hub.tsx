/**
 * SpiderClaw™ Hak5 Cybersecurity Training Hub
 * Trains SpiderClaw as a red-team specialist using Hak5 tooling knowledge.
 * Hub mode: routes AI to local Ollama. Cloud mode: uses GP AI proxy.
 */

import { useState, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import {
  Wifi, Usb, HardDrive, Radio, Server, Monitor, Keyboard, Camera,
  Shield, Terminal, ChevronRight, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle2, Cpu, Lock, Zap, BookOpen,
  Activity, Target, ExternalLink,
} from "lucide-react";

const API = getApiBase();

// ── Hub mode detection ────────────────────────────────────────────────────────
function isHubMode(): boolean {
  return typeof window !== "undefined" && window.location.hostname === "localhost";
}

// ── Hak5 tool definitions ─────────────────────────────────────────────────────
const HAK5_TOOLS = [
  {
    id: "wifi-pineapple",
    name: "WiFi Pineapple",
    icon: Wifi,
    color: "text-amber-400",
    bg: "bg-amber-500/10 border-amber-500/30",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    model: "MK7",
    category: "Wireless Recon",
    cmmc: ["AC.L1-3.1.2", "SC.L2-3.13.8"],
    nist: ["PR.AC-3", "DE.CM-7"],
    tagline: "Man-in-the-middle platform for 802.11 wireless audits",
    techniques: [
      "Open AP broadcasting for client association",
      "PineAP suite: deauth, beacon flood, association monitor",
      "Evil portal for credential capture in authorized pen tests",
      "Passive recon: clients.db survey of nearby SSIDs",
      "Module ecosystem: Wifite, airodump-ng, hostapd-wpe",
    ],
    cmmc_map: "Tests AC.L1-3.1.2 wireless access controls and SC.L2-3.13.8 encrypted sessions.",
    defense: "WPA3-Enterprise + RADIUS, no open APs, 802.1X supplicant enforcement.",
    gp_receipt: "WIFI-PINEAPPLE-CR",
  },
  {
    id: "bash-bunny",
    name: "Bash Bunny",
    icon: Usb,
    color: "text-emerald-400",
    bg: "bg-emerald-500/10 border-emerald-500/30",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    model: "Mark II",
    category: "USB Attack Platform",
    cmmc: ["PE.L1-3.10.1", "AC.L2-3.1.18"],
    nist: ["PR.AC-2", "DE.AE-2"],
    tagline: "Multi-vector USB attack platform for authorized access testing",
    techniques: [
      "HID (keyboard) attack payloads — runs as trusted keyboard",
      "Mass storage combined with HID for dual-vector drops",
      "RNDIS/CDC Ethernet for network-over-USB pivoting",
      "QuickCreds — Responder over USB Ethernet for NTLM capture",
      "Payload library: Windows/Linux/macOS credential exfil tests",
    ],
    cmmc_map: "Validates PE.L1-3.10.1 physical access controls and AC.L2-3.1.18 USB device restrictions.",
    defense: "USB port blocking policies, device whitelists, endpoint USB class restrictions.",
    gp_receipt: "BASH-BUNNY-CR",
  },
  {
    id: "shark-jack",
    name: "Shark Jack",
    icon: HardDrive,
    color: "text-cyan-400",
    bg: "bg-cyan-500/10 border-cyan-500/30",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    model: "v1 / Chain",
    category: "Network Recon",
    cmmc: ["SC.L1-3.13.1", "CA.L2-3.12.1"],
    nist: ["ID.AM-1", "DE.CM-1"],
    tagline: "Plug-in network reconnaissance and loot capture device",
    techniques: [
      "Auto-DHCP network scan on connect — nmap, arp-scan",
      "Passive packet capture to PCAP for CRTA-chain analysis",
      "loot-sync.sh automatic PCAP push to GP Hub /pcap/upload",
      "Chain mode for serial Ethernet injection in rack deployments",
      "Credential intercept: Responder, tcpdump -w /loot/",
    ],
    cmmc_map: "Exposes SC.L1-3.13.1 network boundary gaps and CA.L2-3.12.1 monitoring blind spots.",
    defense: "802.1X port authentication, network access control (NAC), ARP inspection.",
    gp_receipt: "SHARK-JACK-CR",
  },
  {
    id: "packet-squirrel",
    name: "Packet Squirrel",
    icon: Radio,
    color: "text-violet-400",
    bg: "bg-violet-500/10 border-violet-500/30",
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    model: "Mark II",
    category: "Passive Capture",
    cmmc: ["AU.L2-3.3.1", "SI.L2-3.14.6"],
    nist: ["DE.CM-1", "PR.DS-5"],
    tagline: "Passive in-line packet capture and VPN tunnel pivot",
    techniques: [
      "Transparent in-line sniffing — zero footprint on target network",
      "OpenVPN pivot: tunnel captured traffic to external analysis host",
      "DNSMasq DNS logging for domain intel without ARP poisoning",
      "PCAP rotation with loot-sync.sh — auto-pushes to GP Hub",
      "Selective capture: BPF filters for targeted protocol analysis",
    ],
    cmmc_map: "Maps AU.L2-3.3.1 audit logging gaps and SI.L2-3.14.6 passive reconnaissance surface.",
    defense: "Encrypted DNS (DoH/DoT), mTLS enforcement, anomalous Ethernet passthrough alerting.",
    gp_receipt: "PACKET-SQUIRREL-CR",
  },
  {
    id: "lan-turtle",
    name: "LAN Turtle",
    icon: Server,
    color: "text-rose-400",
    bg: "bg-rose-500/10 border-rose-500/30",
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    model: "v3",
    category: "Network Persistence",
    cmmc: ["AC.L2-3.1.3", "CM.L2-3.4.6"],
    nist: ["PR.AC-4", "DE.AE-3"],
    tagline: "Covert network implant for remote access and persistence",
    techniques: [
      "AutoSSH persistent reverse SSH tunnel through firewalls",
      "Meterpreter payload staging over USB-Ethernet bridge",
      "DNS tunneling for C2 traffic bypassing egress filters",
      "Module: SSHKeyHarvest — authorized_keys sweep",
      "Cron-based persistence with watchdog restart",
    ],
    cmmc_map: "Tests AC.L2-3.1.3 least-privilege enforcement and CM.L2-3.4.6 change management gaps.",
    defense: "Egress DNS filtering, SSH gateway with jump hosts only, USB-Ethernet class blocking.",
    gp_receipt: "LAN-TURTLE-CR",
  },
  {
    id: "usb-rubber-ducky",
    name: "USB Rubber Ducky",
    icon: Keyboard,
    color: "text-orange-400",
    bg: "bg-orange-500/10 border-orange-500/30",
    badge: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    model: "2022 Edition",
    category: "HID Injection",
    cmmc: ["PE.L1-3.10.1", "AC.L1-3.1.1"],
    nist: ["PR.AC-2", "PR.AT-1"],
    tagline: "Keystroke injection tool that runs as a trusted HID keyboard",
    techniques: [
      "DuckyScript 3.0: conditional logic, variable loops, randomization",
      "Exfil via DNS A-record queries (data encoded in hostname)",
      "PowerShell/bash dropper in under 3 seconds on unlocked session",
      "Recon payload: systeminfo, ipconfig/ifconfig → clipboard paste",
      "Delay-and-wait for UAC / OS detection before execution",
    ],
    cmmc_map: "Demonstrates PE.L1-3.10.1 physical access impact and AC.L1-3.1.1 unauthorized access paths.",
    defense: "Auto-lock policy ≤2 min, HID device restriction GPO, Yubikey PIV physical auth.",
    gp_receipt: "USB-RUBBER-DUCKY-CR",
  },
  {
    id: "signal-owl",
    name: "Signal Owl",
    icon: Radio,
    color: "text-sky-400",
    bg: "bg-sky-500/10 border-sky-500/30",
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    model: "v1",
    category: "RF Recon",
    cmmc: ["SC.L2-3.13.16", "CA.L2-3.12.3"],
    nist: ["DE.CM-7", "ID.AM-5"],
    tagline: "Software-defined radio recon platform for RF spectrum surveys",
    techniques: [
      "RTL-SDR passive RF capture: 24 MHz–1766 MHz spectrum survey",
      "Bluetooth 5.0 sniffing with ubertooth-one module",
      "Zigbee / Z-Wave IoT device discovery in OT environments",
      "GPS spoofing detection via timing anomaly correlation",
      "SIGINT log push to GP Hub for CRTA chain attestation",
    ],
    cmmc_map: "Identifies SC.L2-3.13.16 wireless gaps and CA.L2-3.12.3 RF monitoring coverage.",
    defense: "TEMPEST shielding, RF emission audits, Zigbee/Z-Wave network segmentation from OT.",
    gp_receipt: "SIGNAL-OWL-CR",
  },
  {
    id: "key-croc",
    name: "KeyCroc",
    icon: Keyboard,
    color: "text-pink-400",
    bg: "bg-pink-500/10 border-pink-500/30",
    badge: "bg-pink-500/15 text-pink-300 border-pink-500/30",
    model: "v1",
    category: "Hardware Keylogger",
    cmmc: ["AU.L2-3.3.2", "PE.L1-3.10.3"],
    nist: ["DE.CM-3", "PR.DS-1"],
    tagline: "Keylogger with pattern-triggered payload execution",
    techniques: [
      "Inline USB keyboard logger — zero system footprint",
      "Pattern triggers: execute payload on detected keyword sequence",
      "WiFi exfil: ships captured keystrokes to remote listener",
      "HID combo: log + inject simultaneously on trigger match",
      "Physical asset audit: expose keyboards without endpoint protection",
    ],
    cmmc_map: "Tests AU.L2-3.3.2 physical audit gaps and PE.L1-3.10.3 physical protection controls.",
    defense: "Encrypted keyboards, physical port locks, endpoint keystroke monitoring (UEBA).",
    gp_receipt: "KEY-CROC-CR",
  },
  {
    id: "screen-crab",
    name: "Screen Crab",
    icon: Monitor,
    color: "text-teal-400",
    bg: "bg-teal-500/10 border-teal-500/30",
    badge: "bg-teal-500/15 text-teal-300 border-teal-500/30",
    model: "v1",
    category: "Video Intelligence",
    cmmc: ["PE.L1-3.10.2", "AU.L2-3.3.1"],
    nist: ["DE.CM-3", "PR.DS-5"],
    tagline: "HDMI pass-through screen capture for visual intelligence ops",
    techniques: [
      "Transparent HDMI pass-through — zero user-visible indication",
      "Interval screenshot capture with local storage or WiFi exfil",
      "OCR trigger: capture when specific keywords visible on screen",
      "PII surface mapping: flags SSNs, card numbers, passwords in view",
      "Supply-chain audit: verify screen content integrity in locked rooms",
    ],
    cmmc_map: "Uncovers PE.L1-3.10.2 workspace exposure and AU.L2-3.3.1 screen audit gaps.",
    defense: "Privacy screens, camera-out policies, HDMI port locking, secure workstation rooms.",
    gp_receipt: "SCREEN-CRAB-CR",
  },
];

// ── Category tag colors ───────────────────────────────────────────────────────
const CAT_COLORS: Record<string, string> = {
  "Wireless Recon":     "bg-amber-900/40 text-amber-300 border-amber-700/30",
  "USB Attack Platform":"bg-emerald-900/40 text-emerald-300 border-emerald-700/30",
  "Network Recon":      "bg-cyan-900/40 text-cyan-300 border-cyan-700/30",
  "Passive Capture":    "bg-violet-900/40 text-violet-300 border-violet-700/30",
  "Network Persistence":"bg-rose-900/40 text-rose-300 border-rose-700/30",
  "HID Injection":      "bg-orange-900/40 text-orange-300 border-orange-700/30",
  "RF Recon":           "bg-sky-900/40 text-sky-300 border-sky-700/30",
  "Hardware Keylogger": "bg-pink-900/40 text-pink-300 border-pink-700/30",
  "Video Intelligence": "bg-teal-900/40 text-teal-300 border-teal-700/30",
};

// ── Tool card ─────────────────────────────────────────────────────────────────
function ToolCard({ tool }: { tool: typeof HAK5_TOOLS[0] }) {
  const [open, setOpen] = useState(false);
  const Icon = tool.icon;

  return (
    <div className={`rounded-xl border ${tool.bg} overflow-hidden transition-all`}>
      {/* Header row */}
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 p-4 text-left hover:bg-white/3 transition-colors"
      >
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tool.bg} border ${tool.bg.split(" ")[1]} shrink-0`}>
          <Icon className={`w-4.5 h-4.5 ${tool.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-white text-sm">{tool.name}</span>
            <span className="text-[9px] font-mono text-muted-foreground/40">({tool.model})</span>
            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${CAT_COLORS[tool.category] ?? "bg-slate-800 text-slate-300 border-slate-700"}`}>
              {tool.category}
            </span>
          </div>
          <p className="text-xs text-muted-foreground/70 truncate">{tool.tagline}</p>
        </div>
        <div className="shrink-0 text-muted-foreground/40">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Expanded content */}
      {open && (
        <div className="border-t border-border/30 p-4 space-y-4">

          {/* Techniques */}
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-2">
              Techniques · SpiderClaw Training Vectors
            </div>
            <ul className="space-y-1.5">
              {tool.techniques.map(t => (
                <li key={t} className="flex items-start gap-2 text-xs text-foreground/80">
                  <ChevronRight className="w-3 h-3 text-muted-foreground/40 mt-0.5 shrink-0" />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          {/* CMMC / NIST mapping */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-background/40 border border-border/30 p-3">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-2">CMMC Controls</div>
              <div className="flex flex-wrap gap-1">
                {tool.cmmc.map(c => (
                  <span key={c} className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-900/30 text-cyan-300 border border-cyan-700/30">{c}</span>
                ))}
              </div>
            </div>
            <div className="rounded-lg bg-background/40 border border-border/30 p-3">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-2">NIST CSF</div>
              <div className="flex flex-wrap gap-1">
                {tool.nist.map(n => (
                  <span key={n} className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-violet-900/30 text-violet-300 border border-violet-700/30">{n}</span>
                ))}
              </div>
            </div>
          </div>

          {/* Defense posture */}
          <div className="rounded-lg bg-background/40 border border-border/30 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-1.5">
              <Shield className="w-3 h-3" /> Defensive posture
            </div>
            <p className="text-xs text-foreground/75">{tool.defense}</p>
          </div>

          {/* CMMC compliance map */}
          <div className="rounded-lg bg-background/40 border border-border/30 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-1.5">
              <CheckCircle2 className="w-3 h-3 text-emerald-400/60" /> CMMC evidence map
            </div>
            <p className="text-xs text-foreground/75">{tool.cmmc_map}</p>
          </div>

          {/* GP receipt tag */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-muted-foreground/40">GP chain receipt:</span>
            <span className="px-2 py-0.5 rounded border text-[10px] font-mono bg-emerald-900/20 text-emerald-400 border-emerald-700/30">
              {tool.gp_receipt}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── AI Specialist trainer ─────────────────────────────────────────────────────
function Hak5Trainer() {
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const hubMode = isHubMode();

  const ask = useCallback(async () => {
    if (!query.trim()) return;
    setLoading(true);
    setAnswer("");
    try {
      const systemPrompt = `You are SpiderClaw™, Guardian Posse's cybersecurity red-team specialist, trained on Hak5 tooling for authorized penetration testing and compliance evidence gathering in CMMC/NIST-regulated environments.

You know:
- WiFi Pineapple (MK7): 802.11 wireless audits, PineAP suite, evil portal, client association
- Bash Bunny (Mark II): HID + mass storage attacks, QuickCreds, multi-vector USB payloads  
- Shark Jack: network recon, PCAP capture, loot-sync.sh → GP Hub chain
- Packet Squirrel (MK2): passive inline sniffing, VPN pivot, DNS logging
- LAN Turtle (v3): AutoSSH persistence, DNS tunneling, SSHKeyHarvest
- USB Rubber Ducky: DuckyScript 3.0, HID injection, data exfil via DNS
- Signal Owl: RTL-SDR RF survey, Bluetooth/Zigbee sniffing, SIGINT
- KeyCroc: hardware keylogging, pattern-trigger payloads, WiFi exfil
- Screen Crab: HDMI pass-through capture, OCR triggers, PII surface mapping

Every finding maps to CMMC/NIST controls and produces a GP chain receipt (CRTA). You are operating in an ${hubMode ? "OFFLINE HUB (air-gapped)" : "cloud"} environment.

Respond with: tool technique used, CMMC control tested, defensive recommendation, and GP chain receipt ID.`;

      const r = await fetch(`${API}api/spiderclaw/agent/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: query, system: systemPrompt }),
      });
      const d = await r.json();
      setAnswer(d.answer ?? d.error ?? "No response from SpiderClaw agent.");
    } catch {
      setAnswer("SpiderClaw agent unreachable. Ensure the API server is running.");
    } finally {
      setLoading(false);
    }
  }, [query, hubMode]);

  const QUICK_ASKS = [
    "How do I run a WiFi Pineapple scan in a CMMC L2 assessment?",
    "What Bash Bunny payload tests physical access controls for CMMC PE.L1?",
    "How does loot-sync.sh push Shark Jack PCAPs to the GP Hub?",
    "Map LAN Turtle techniques to NIST CSF Detect function.",
  ];

  return (
    <div className="rounded-xl border border-border bg-background/60 p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Target className="w-4 h-4 text-cyan-400" />
        <span className="font-bold text-sm">Ask SpiderClaw™ — Hak5 Specialist</span>
        <span className={`ml-auto px-2 py-0.5 rounded text-[10px] font-mono border ${
          hubMode
            ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
            : "bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
        }`}>
          {hubMode ? "OFFLINE · Local AI" : "CLOUD · GP AI Proxy"}
        </span>
      </div>

      {/* Quick asks */}
      <div className="flex flex-wrap gap-2">
        {QUICK_ASKS.map(q => (
          <button
            key={q}
            onClick={() => setQuery(q)}
            className="text-[10px] font-mono px-2 py-1 rounded border border-border/50 bg-background/50 text-muted-foreground/70 hover:text-foreground hover:border-border transition-colors"
          >
            {q.length > 50 ? q.slice(0, 50) + "…" : q}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === "Enter" && !e.shiftKey && ask()}
          placeholder="Ask about Hak5 tooling, CMMC mapping, or defense posture…"
          className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
        />
        <button
          onClick={ask}
          disabled={loading || !query.trim()}
          className="px-4 py-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-sm font-medium hover:bg-cyan-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? "…" : "Ask"}
        </button>
      </div>

      {answer && (
        <div className="rounded-lg bg-background/60 border border-border/40 p-4">
          <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400/60 mb-2">
            SpiderClaw™ Response
          </div>
          <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">{answer}</p>
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function SpiderclawHak5Hub() {
  const [filter, setFilter] = useState<string>("All");
  const hubMode = isHubMode();

  const categories = ["All", ...Array.from(new Set(HAK5_TOOLS.map(t => t.category)))];
  const visible = filter === "All" ? HAK5_TOOLS : HAK5_TOOLS.filter(t => t.category === filter);

  return (
    <div className="min-h-screen bg-[#030810] text-white">
      <div className="max-w-5xl mx-auto px-5 py-8 space-y-8">

        {/* ── Header ── */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/8 text-cyan-400 text-[11px] font-mono uppercase tracking-widest">
              <Shield className="w-3 h-3" /> SpiderClaw™ · Hak5 Red Team Hub
            </div>
            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-mono ${
              hubMode
                ? "border-amber-500/30 bg-amber-500/8 text-amber-400"
                : "border-emerald-500/30 bg-emerald-500/8 text-emerald-400"
            }`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
              {hubMode ? "Hub Mode · Offline AI" : "Cloud Mode · GP AI Proxy"}
            </div>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white">
            Hak5 Cybersecurity Training
          </h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            SpiderClaw™ trained as a red-team specialist across all 9 Hak5 tools.
            Every technique maps to CMMC and NIST controls — authorized pen tests generate
            chain receipts that feed directly into the GP evidence archive.
          </p>

          {/* Stats bar */}
          <div className="flex flex-wrap gap-4 pt-1">
            {[
              { label: "Tools", value: "9", color: "text-cyan-400" },
              { label: "CMMC Controls", value: "14", color: "text-violet-400" },
              { label: "NIST Functions", value: "8", color: "text-emerald-400" },
              { label: "GP Chain Receipts", value: "9", color: "text-amber-400" },
            ].map(s => (
              <div key={s.label} className="flex items-center gap-1.5">
                <span className={`text-xl font-bold ${s.color}`}>{s.value}</span>
                <span className="text-xs text-muted-foreground/60">{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Threat posture summary ── */}
        <div className="rounded-xl border border-border bg-background/40 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-rose-400" />
            <span className="text-sm font-semibold">Red Team Assessment Framework</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { phase: "Recon", tools: "WiFi Pineapple · Shark Jack · Signal Owl", color: "text-amber-400", border: "border-amber-500/25" },
              { phase: "Access", tools: "Bash Bunny · Rubber Ducky · LAN Turtle", color: "text-rose-400", border: "border-rose-500/25" },
              { phase: "Persist", tools: "LAN Turtle · KeyCroc · Screen Crab", color: "text-violet-400", border: "border-violet-500/25" },
              { phase: "Evidence", tools: "loot-sync.sh → GP Hub → CRTA chain", color: "text-emerald-400", border: "border-emerald-500/25" },
            ].map(p => (
              <div key={p.phase} className={`rounded-lg border ${p.border} bg-background/40 p-3`}>
                <div className={`text-xs font-bold ${p.color} mb-1`}>{p.phase}</div>
                <div className="text-[10px] text-muted-foreground/60 leading-relaxed">{p.tools}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── AI Trainer ── */}
        <Hak5Trainer />

        {/* ── Category filter ── */}
        <div>
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40">Filter:</span>
            {categories.map(c => (
              <button
                key={c}
                onClick={() => setFilter(c)}
                className={`px-3 py-1 rounded-full text-[11px] font-mono border transition-colors ${
                  filter === c
                    ? "bg-primary/15 border-primary/40 text-primary"
                    : "bg-background/40 border-border/40 text-muted-foreground/60 hover:text-foreground hover:border-border"
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {/* ── Tool cards ── */}
          <div className="space-y-3">
            {visible.map(tool => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        </div>

        {/* ── Footer links ── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          {[
            { href: "/spiderclaw-agent-hub", label: "SpiderClaw Agent Hub" },
            { href: "/spiderclaw-skill-packs", label: "Skill Pack Ingestor" },
            { href: "/loot", label: "PCAP Loot Viewer" },
            { href: "/spiderclaw-offline-ops", label: "Offline Ops" },
          ].map(l => (
            <a
              key={l.href}
              href={l.href}
              className="flex items-center gap-1.5 text-xs text-muted-foreground/60 hover:text-foreground transition-colors"
            >
              <ExternalLink className="w-3 h-3" /> {l.label}
            </a>
          ))}
          <div className="ml-auto flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground/30">
            <Lock className="w-3 h-3" />
            <span>Authorized use only · CMMC/NIST-mapped · GP chain receipt per op</span>
          </div>
        </div>

      </div>
    </div>
  );
}
