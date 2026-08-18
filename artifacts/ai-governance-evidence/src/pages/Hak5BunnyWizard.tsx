/**
 * Hak5 Device Intelligence — FAM-BBW  GP-#2385–#2394
 * ─────────────────────────────────────────────────────────────────────────────
 * Production operator console for all six Hak5 field devices.
 * Works from the hub browser OR a deployed fleet Pi (loot-sync.sh + udev).
 *
 * Tabs:
 *   Radar          — SSE live telemetry + USB session feed
 *   Workshop       — Switch wizard (real HTBG-CR governor calls) + editor
 *   Loot           — Evidence vault + drag-and-drop upload from device drive
 *   Campaigns      — Test campaign manager, CRTA-sealed receipts
 *   Field Guide    — All 6 devices: arming, LEDs, loot types + Fleet Pi commands
 */

import { useState, useEffect, useCallback, useRef, DragEvent } from "react";
import {
  Usb, Wifi, Radio, Server, Cable, Eye,
  Play, Square, ChevronRight, AlertTriangle, CheckCircle2,
  Shield, Terminal, FileText, Download, Zap,
  ArrowRight, RefreshCw, Lock, BookOpen, Target,
  Plus, Save, Trash2, Copy, Activity, Package,
  Upload, MapPin, Cpu, Network, Antenna,
} from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface DeviceSession {
  id: number;
  session_id: string;
  device: string;
  vid: string;
  pid: string;
  mode: string;
  hostname: string | null;
  os: string | null;
  reported_at: string;
  closed_at: string | null;
  payload_id: number | null;
  crta_tag: string | null;
}

interface PayloadTemplate {
  id: string;
  name: string;
  description: string;
  device: string;
  loot_class: string;
  cmmc: string[];
  nist: string[];
  preview?: string;
}

interface SavedPayload {
  id: number;
  name: string;
  description: string;
  device: string;
  slot: string;
  script: string;
  cmmc_tags: string[] | null;
  nist_tags: string[] | null;
  authored_by: string | null;
  created_at: string;
}

interface LootItem {
  id: number;
  campaign_id: number | null;
  session_id: string | null;
  filename: string;
  loot_class: string | null;
  cmmc_tags: string[] | null;
  nist_tags: string[] | null;
  sha256: string;
  size_bytes: number;
  collected_at: string;
}

interface Campaign {
  id: number;
  name: string;
  description: string | null;
  scope: string | null;
  status: string;
  loot_count: number;
  crta_tag: string | null;
  created_at: string;
  closed_at: string | null;
}

interface SseEvent {
  ts: string;
  schema?: string;
  deviceType?: string;
  label?: string;
  wcetCompliant?: boolean;
  pcmRatio?: number;
  windowId?: string;
  eventsInWindow?: number;
  // BBW device events (broadcast by usb-report → broadcastDeviceEvent)
  bbwEvent?:   "attach" | "detach";
  bbwDevice?:  string;
  bbwMode?:    string;
  bbwSession?: string;
  bbwHost?:    string | null;
}

type SwitchState = "idle" | "detected" | "loading" | "ready" | "executing" | "done";
type TabId = "radar" | "workshop" | "loot" | "campaigns" | "guide";

// ── Device metadata ───────────────────────────────────────────────────────────

const DEVICES = [
  {
    id: "bash-bunny",
    name: "Bash Bunny",
    icon: Usb,
    color: "emerald",
    tagline: "USB HID + storage attack platform",
    arming: "Slide switch to MIDDLE position (Position 3) when plugging in",
    modes: ["arming — switch middle, shows up as drive", "hid — keyboard/mouse injection active", "hid+storage — dual mode", "ecm_ethernet — appears as network adapter"],
    leds: [
      { color: "🟡", label: "Yellow solid", meaning: "Booting" },
      { color: "🟣", label: "Magenta pulse", meaning: "Arming mode — ready to load payloads" },
      { color: "🔵", label: "Blue solid", meaning: "Payload executing" },
      { color: "🟢", label: "Green solid", meaning: "Payload finished successfully" },
      { color: "🔴", label: "Red solid", meaning: "Error — check payload.txt syntax" },
    ],
    loot: "F:\\loot\\ on the Bash Bunny drive (switch back to arming to retrieve)",
    collect: "Use loot-sync.sh or drag-and-drop files to Loot Vault below",
  },
  {
    id: "wifi-pineapple",
    name: "WiFi Pineapple",
    icon: Wifi,
    color: "amber",
    tagline: "WiFi auditing & evil-twin access point",
    arming: "Power on via USB or battery. Access web UI at http://172.16.42.1",
    modes: ["AP mode — creates rogue access points", "Client mode — connects to target networks", "Recon mode — passive WiFi scanning"],
    leds: [
      { color: "🔵", label: "Blue solid", meaning: "Booted, management accessible" },
      { color: "🟢", label: "Green blink", meaning: "Attack module active" },
      { color: "🔴", label: "Red blink", meaning: "Error or no internet" },
    ],
    loot: "Download from web UI at http://172.16.42.1 → Recon → Export, or SSH root@172.16.42.1",
    collect: "loot-sync.sh auto-detects Pineapple at 172.16.42.1 and SCP-pulls modules/ + pineap.log",
  },
  {
    id: "shark-jack",
    name: "Shark Jack",
    icon: Activity,
    color: "orange",
    tagline: "Inline Ethernet LAN tap & network recon",
    arming: "Slide switch UP for Arming Mode — appears as USB-ethernet at 172.16.24.1",
    modes: ["arming (switch UP) — accessible via SSH", "attack (switch DOWN) — runs payload on plug-in", "off (middle) — powered down"],
    leds: [
      { color: "🔵", label: "Blue blink", meaning: "Booting" },
      { color: "🟡", label: "Yellow blink", meaning: "Attack payload running" },
      { color: "🟢", label: "Green solid", meaning: "Payload complete — loot ready" },
      { color: "🔴", label: "Red blink", meaning: "Error" },
    ],
    loot: "SSH pull: ssh root@172.16.24.1  (password: hak5shark)",
    collect: "loot-sync.sh auto-detects SharkJack at 172.16.24.1 and SCP-pulls /root/loot/",
  },
  {
    id: "packet-squirrel",
    name: "Packet Squirrel",
    icon: Radio,
    color: "pink",
    tagline: "Passive network packet capture & VPN pivot",
    arming: "Hold button while plugging in — LED turns blue. Mounts as /media/pi/squirrel",
    modes: ["tcpdump — passive PCAP capture", "wireshark — remote capture via SSH", "vpn — OpenVPN tunnel through target LAN", "arming — load payloads and retrieve loot"],
    leds: [
      { color: "🔵", label: "Blue solid", meaning: "Arming mode — mounts as drive" },
      { color: "🟢", label: "Green solid", meaning: "tcpdump/capture active" },
      { color: "🟡", label: "Yellow", meaning: "VPN connecting" },
      { color: "🔴", label: "Red blink", meaning: "Error" },
    ],
    loot: "PCAPs in /loot, /captures, or /pcap on the mounted drive",
    collect: "loot-sync.sh --device squirrel — uploads PCAPs to hub automatically",
  },
  {
    id: "lan-turtle",
    name: "LAN Turtle",
    icon: Server,
    color: "cyan",
    tagline: "Covert inline network backdoor & pivot",
    arming: "Plug in between target machine and switch — SSH to 172.16.32.1",
    modes: ["relay — routes traffic through attacker connection", "mitmf — man-in-the-middle intercept", "nmap — background network recon"],
    leds: [
      { color: "🟢", label: "Green solid", meaning: "Online — modules running" },
    ],
    loot: "SSH: ssh root@172.16.32.1  then check /tmp/loot/ and module logs",
    collect: "loot-sync.sh auto-detects LAN Turtle at 172.16.32.1 and SCP-pulls /tmp/loot/",
  },
  {
    id: "omg-cable",
    name: "O.M.G. Cable",
    icon: Cable,
    color: "violet",
    tagline: "WiFi-connected HID keystroke injection cable",
    arming: "Connect to target machine. O.M.G. creates its own WiFi AP named 'O.MG'",
    modes: ["implant — active, WiFi AP up, keylog/inject ready", "charging — passive, looks like a normal cable"],
    leds: [],   // No external LED — status via web UI
    loot: "Connect to 'O.MG' WiFi AP → http://mg.lol/keylog (or http://192.168.0.1/keylog) for keystroke captures",
    collect: "1) Join O.MG WiFi AP  2) Browse http://mg.lol/keylog  3) Download log  4) Drag to Loot Vault. No fixed IP — AP address shown in Cable's web UI under 'Network'.",
  },
] as const;

const DEVICE_ICONS: Record<string, React.ElementType> = {
  "bash-bunny":     Usb,
  "omg-cable":      Cable,
  "shark-jack":     Activity,
  "wifi-pineapple": Wifi,
  "lan-turtle":     Server,
  "packet-squirrel":Radio,
  "unknown":        Package,
};

const DEVICE_COLORS: Record<string, string> = {
  "bash-bunny":     "text-emerald-400",
  "omg-cable":      "text-violet-400",
  "shark-jack":     "text-orange-400",
  "wifi-pineapple": "text-amber-400",
  "lan-turtle":     "text-cyan-400",
  "packet-squirrel":"text-pink-400",
  "unknown":        "text-slate-400",
};

const COLOR_RING: Record<string, string> = {
  emerald: "border-emerald-500/40 bg-emerald-500/8",
  amber:   "border-amber-500/40 bg-amber-500/8",
  orange:  "border-orange-500/40 bg-orange-500/8",
  pink:    "border-pink-500/40 bg-pink-500/8",
  cyan:    "border-cyan-500/40 bg-cyan-500/8",
  violet:  "border-violet-500/40 bg-violet-500/8",
};

const COLOR_TEXT: Record<string, string> = {
  emerald: "text-emerald-400",
  amber:   "text-amber-400",
  orange:  "text-orange-400",
  pink:    "text-pink-400",
  cyan:    "text-cyan-400",
  violet:  "text-violet-400",
};

// ─────────────────────────────────────────────────────────────────────────────

// ── NetworkDevicePanels — Pineapple + Shark Jack + LAN Turtle live receipt viewer

interface NetReceipt {
  ts: string;
  tag?: string;
  data?: Record<string, unknown>;
  rtos?: Record<string, unknown>;
  [k: string]: unknown;
}

interface KnownDevice {
  id: number;
  device_name: string;
  device_type: string;
  expected_ip: string;
  actual_ip: string | null;
  mac_address: string | null;
  interface_type: string;
  subnet_cidr: string;
  notes: string | null;
  trusted: boolean;
  node_id: string;
  registered_at: string;
  last_seen_at: string | null;
}

/** Returns "online" | "recent" | "stale" | "never" based on last_seen_at */
function deviceOnlineStatus(last: string | null): "online" | "recent" | "stale" | "never" {
  if (!last) return "never";
  const age = Date.now() - new Date(last).getTime();
  if (age < 5 * 60 * 1000)   return "online";   // < 5 min
  if (age < 60 * 60 * 1000)  return "recent";   // < 1 hr
  return "stale";
}

const STATUS_COLOR: Record<string, string> = {
  online: "text-emerald-400",
  recent: "text-amber-400",
  stale:  "text-red-400",
  never:  "text-slate-600",
};
const STATUS_DOT: Record<string, string> = {
  online: "bg-emerald-400",
  recent: "bg-amber-400",
  stale:  "bg-red-400",
  never:  "bg-slate-700",
};
const STATUS_LABEL: Record<string, string> = {
  online: "Online",
  recent: "Recent",
  stale:  "Offline",
  never:  "Not seen",
};
const DEVICE_TYPE_ICON: Record<string, string> = {
  "lan-turtle":     "🐢",
  "wifi-pineapple": "🍍",
  "bash-bunny":     "🐰",
  "shark-jack":     "🦈",
};

function NetworkDevicePanels({
  apiBase,
  sseEvents,
}: {
  apiBase: string;
  sseEvents: SseEvent[];
}) {
  const [pineapple, setPineapple]     = useState<NetReceipt[]>([]);
  const [shark, setShark]             = useState<NetReceipt[]>([]);
  const [turtle, setTurtle]           = useState<NetReceipt[]>([]);
  const [bunny, setBunny]             = useState<NetReceipt[]>([]);
  const [knownDevices, setKnownDevices] = useState<KnownDevice[]>([]);
  const [loading, setLoading]         = useState(true);
  const [copied, setCopied]           = useState<string | null>(null);

  async function fetchReceipts() {
    setLoading(true);
    try {
      const [pR, sR, tR, bR, regR] = await Promise.all([
        fetch(`${apiBase}/api/hak5-rtos/receipts?schema=HTBF-CR`, { headers: apiHeaders() }),
        fetch(`${apiBase}/api/hak5-rtos/receipts?schema=HTBC-CR`, { headers: apiHeaders() }),
        fetch(`${apiBase}/api/hak5-rtos/receipts?schema=HTBE-CR`, { headers: apiHeaders() }),
        fetch(`${apiBase}/api/hak5-rtos/receipts?schema=HTBG-CR`, { headers: apiHeaders() }),
        fetch(`${apiBase}/api/hak5-rtos/device-registry`, {
          headers: apiHeaders(),
        }).catch(() => null),
      ]);
      if (pR.ok) { const j = await pR.json(); setPineapple(j.receipts ?? []); }
      if (sR.ok) { const j = await sR.json(); setShark(j.receipts ?? []); }
      if (tR.ok) { const j = await tR.json(); setTurtle(j.receipts ?? []); }
      if (bR.ok) { const j = await bR.json(); setBunny(j.receipts ?? []); }
      if (regR?.ok) { const j = await regR.json(); setKnownDevices(j.devices ?? []); }
    } catch { /* offline fallback */ } finally { setLoading(false); }
  }

  // Hydrate from ring buffer on mount
  useEffect(() => { fetchReceipts(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Also watch SSE stream for live events and prepend them without re-fetching
  useEffect(() => {
    const last = sseEvents[sseEvents.length - 1];
    if (!last) return;
    if (last.schema === "HTBF-CR") setPineapple(prev => [last as unknown as NetReceipt, ...prev.slice(0, 19)]);
    if (last.schema === "HTBC-CR") setShark(prev => [last as unknown as NetReceipt, ...prev.slice(0, 19)]);
    if (last.schema === "HTBE-CR") setTurtle(prev => [last as unknown as NetReceipt, ...prev.slice(0, 19)]);
    if (last.schema === "HTBG-CR") setBunny(prev => [last as unknown as NetReceipt, ...prev.slice(0, 19)]);
  }, [sseEvents]);

  function copyCmd(cmd: string, key: string) {
    navigator.clipboard.writeText(cmd).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  }

  const pineappleCmd = `# WiFi Pineapple RF survey → Hub (run from Pi on 172.16.42.1 net):
curl -sX POST \\
  -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"'$(hostname)'-'$(date +%s)'","apCount":12,"clientCount":4,"rogueApCount":0,"channelCount":11,"topSsids":["Home-Net"],"durationSec":30}' \\
  $GP_HUB_URL/api/hak5-rtos/pineapple-rf`;

  const sharkCmd = `# Shark Jack inline packet gate → Hub (run from Pi after loot-sync):
curl -sX POST \\
  -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"'$(hostname)'-'$(date +%s)'","captureId":"SJ-'$(date +%s)'","packetCount":1800,"byteCount":204800,"topProtos":["TCP","ARP","DNS"]}' \\
  $GP_HUB_URL/api/hak5-rtos/shark-gate`;

  const turtleCmd = `# LAN Turtle — download & run full scan from Hub (Pi one-liner):
curl -sH "Authorization: Bearer $PENTEST_API_KEY" \\
  $GP_HUB_URL/api/hak5-rtos/scripts/turtle-scan | bash

# Manual receipt (no script needed):
curl -sX POST -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"'$(hostname)'-'$(date +%s)'","subnet":"192.168.1.0/24","deviceCount":8,"rogueDeviceCount":0,"topProtocols":["TCP","ARP","DNS"],"durationSec":30}' \\
  $GP_HUB_URL/api/hak5-rtos/turtle-relay`;

  const bunnyCmd = `# Bash Bunny — download & run relay from Hub (Pi one-liner):
curl -sH "Authorization: Bearer $PENTEST_API_KEY" \\
  $GP_HUB_URL/api/hak5-rtos/scripts/bunny-relay | bash

# Manual stage receipt (no script needed):
curl -sX POST -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"'$(hostname)'-'$(date +%s)'","stage":1,"stageLabel":"Switch-1 Stage 1","approved":true}' \\
  $GP_HUB_URL/api/hak5-rtos/bunny-governor`;

  const latestP  = pineapple[0] as NetReceipt | undefined;
  const latestS  = shark[0]    as NetReceipt | undefined;
  const latestT  = turtle[0]   as NetReceipt | undefined;
  const latestB  = bunny[0]    as NetReceipt | undefined;

  // buildHtbReceipt spreads opts.data to the top level — fields live directly
  // on the receipt object, NOT nested under a .data key.
  const pRtos = latestP?.rtos as Record<string, unknown> | undefined;
  const sRtos = latestS?.rtos as Record<string, unknown> | undefined;

  const rogueCount  = (latestP?.rogueApCount as number)    ?? 0;
  const pVerdict    = latestP?.verdict as string | undefined;
  const sharkPkts   = latestS?.packetCount as number | undefined;
  const sharkBytes  = latestS?.byteCount   as number | undefined;
  const tRogue      = (latestT?.rogueDeviceCount as number) ?? 0;
  const tVerdict    = latestT?.verdict  as string   | undefined;
  const tDevices    = latestT?.deviceCount as number | undefined;
  const tSuspicious = latestT?.suspiciousHosts as string[] | undefined;
  const bVerdict    = latestB?.verdict  as string | undefined;
  const bApproved   = latestB?.approved as boolean | undefined;
  const bStage      = latestB?.stage    as number | undefined;
  const bPayloadId  = latestB?.payloadId as string | undefined;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
          <Antenna className="w-3.5 h-3.5 text-cyan-400" />
          Network Devices — Live Receipts
        </h2>
        <button
          onClick={fetchReceipts}
          disabled={loading}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 disabled:opacity-40"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {/* ── Fleet Device Registry ─────────────────────────────────────────── */}
      <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-violet-400" />
            <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Fleet Device Registry
            </span>
            <span className="text-[10px] text-slate-600 font-mono bg-slate-800 rounded px-1.5 border border-slate-700">
              {knownDevices.length} trusted
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] text-slate-600">
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" /> &lt;5 min</span>
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" /> &lt;1 hr</span>
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-red-400 inline-block" /> offline</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {knownDevices.length === 0 ? (
            <div className="col-span-full text-xs text-slate-600 text-center py-3">
              Registry loading — run <span className="font-mono text-slate-500">gp-device-register.sh</span> on your Mac Mini to populate
            </div>
          ) : knownDevices.map((dev) => {
            const status = deviceOnlineStatus(dev.last_seen_at);
            const icon = DEVICE_TYPE_ICON[dev.device_type] ?? "📡";
            return (
              <div key={dev.id} className={`rounded-lg border p-3 space-y-2 ${
                status === "online"  ? "bg-emerald-500/5 border-emerald-500/25" :
                status === "recent"  ? "bg-amber-500/5 border-amber-500/20" :
                status === "stale"   ? "bg-red-500/5 border-red-500/20" :
                                      "bg-slate-800/40 border-slate-700/40"
              }`}>
                <div className="flex items-center gap-2">
                  <span className="text-base">{icon}</span>
                  <span className="text-xs font-semibold text-white truncate">{dev.device_name}</span>
                  <span className={`ml-auto w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[status]}`} title={STATUS_LABEL[status]} />
                </div>
                <div className="text-[10px] text-slate-400 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Expected</span>
                    <span className="font-mono text-slate-300">{dev.expected_ip}</span>
                  </div>
                  {dev.actual_ip && dev.actual_ip !== dev.expected_ip && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Actual</span>
                      <span className="font-mono text-amber-300">{dev.actual_ip}</span>
                    </div>
                  )}
                  {dev.mac_address && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">MAC</span>
                      <span className="font-mono text-slate-400 truncate max-w-[100px]">{dev.mac_address}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600">Interface</span>
                    <span className="text-slate-400">{dev.interface_type}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Status</span>
                    <span className={STATUS_COLOR[status]}>{STATUS_LABEL[status]}</span>
                  </div>
                  {dev.last_seen_at && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Last seen</span>
                      <span className="text-slate-500">{new Date(dev.last_seen_at).toLocaleTimeString()}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* One-liner to register all devices from Mac Mini */}
        <div className="pt-1 border-t border-slate-800">
          <div className="text-[10px] text-slate-600 mb-1">Register all devices from Mac Mini (pings each device + updates last_seen):</div>
          <pre className="text-[10px] font-mono text-slate-500 bg-slate-950 border border-slate-800 rounded p-2 overflow-x-auto whitespace-pre select-all">
{`curl -sH "Authorization: Bearer $PENTEST_API_KEY" \\
  $GP_HUB_URL/api/hak5-rtos/scripts/device-register | bash`}
          </pre>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* ── WiFi Pineapple ──────────────────────────────────────── */}
        <div className={`rounded-xl border p-4 space-y-3 ${
          latestP
            ? rogueCount > 0 ? "bg-red-500/10 border-red-500/40" : "bg-emerald-500/8 border-emerald-500/30"
            : "bg-slate-900 border-slate-800"
        }`}>
          <div className="flex items-center gap-2">
            <Wifi className={`w-4 h-4 shrink-0 ${rogueCount > 0 ? "text-red-400" : latestP ? "text-emerald-400" : "text-slate-600"}`} />
            <span className="text-sm font-semibold text-white">WiFi Pineapple</span>
            <span className="ml-auto text-[10px] font-mono bg-slate-800 border border-slate-700 rounded px-1.5 text-slate-400">HTBF-CR</span>
          </div>

          {latestP ? (
            <div className="space-y-1.5 text-xs">
              <div className={`font-semibold ${rogueCount > 0 ? "text-red-300" : "text-emerald-300"}`}>
                {pVerdict ?? (rogueCount > 0 ? `ALERT — ${rogueCount} rogue AP(s)` : "CLEAR")}
              </div>
              <div className="text-slate-400 grid grid-cols-2 gap-x-4 gap-y-0.5">
                <span>APs: <span className="text-slate-200">{String(latestP?.apCount ?? "—")}</span></span>
                <span>Clients: <span className="text-slate-200">{String(latestP?.clientCount ?? "—")}</span></span>
                <span>Channels: <span className="text-slate-200">{String(latestP?.channelCount ?? "—")}</span></span>
                <span>Duration: <span className="text-slate-200">{String(latestP?.durationSec ?? "—")}s</span></span>
                {pRtos && (
                  <>
                    <span>WCET: <span className={pRtos.wcetCompliant ? "text-emerald-300" : "text-red-300"}>{pRtos.wcetCompliant ? "PASS" : "FAIL"}</span></span>
                    <span>PCM×: <span className="text-slate-200">{String(pRtos.pcmRatio ?? "—")}</span></span>
                  </>
                )}
              </div>
              <div className="flex items-center justify-between mt-1">
                <span className="font-mono text-[10px] text-slate-600 truncate">{(latestP.tag as string)?.slice(0,16)}…</span>
                <span className="text-[10px] text-slate-600">{new Date(latestP.ts as string).toLocaleTimeString()}</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-600 text-center py-2">No Pineapple scans yet — run sync or paste curl below</div>
          )}

          <div className="relative">
            <pre className="text-[10px] text-slate-500 bg-slate-950 border border-slate-800 rounded p-2 overflow-x-auto whitespace-pre-wrap select-all leading-relaxed">
              {`curl -sX POST -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"pi-1","apCount":12,"rogueApCount":0}' \\
  $GP_HUB_URL/api/hak5-rtos/pineapple-rf`}
            </pre>
            <button
              onClick={() => copyCmd(pineappleCmd, "pineapple")}
              className="absolute top-1.5 right-1.5 text-[10px] text-slate-500 hover:text-slate-300 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5"
            >{copied === "pineapple" ? "✓ Copied" : "Full cmd"}</button>
          </div>
        </div>

        {/* ── Shark Jack ──────────────────────────────────────────── */}
        <div className={`rounded-xl border p-4 space-y-3 ${
          latestS ? "bg-cyan-500/8 border-cyan-500/30" : "bg-slate-900 border-slate-800"
        }`}>
          <div className="flex items-center gap-2">
            <Network className={`w-4 h-4 shrink-0 ${latestS ? "text-cyan-400" : "text-slate-600"}`} />
            <span className="text-sm font-semibold text-white">Shark Jack v1</span>
            <span className="ml-auto text-[10px] font-mono bg-slate-800 border border-slate-700 rounded px-1.5 text-slate-400">HTBC-CR</span>
          </div>

          {latestS ? (
            <div className="space-y-1.5 text-xs">
              <div className="font-semibold text-cyan-300">GATE: {String(latestS?.captureId ?? "—")}</div>
              <div className="text-slate-400 grid grid-cols-2 gap-x-4 gap-y-0.5">
                <span>Packets: <span className="text-slate-200">{sharkPkts?.toLocaleString() ?? "—"}</span></span>
                <span>Bytes: <span className="text-slate-200">{sharkBytes ? `${(sharkBytes/1024).toFixed(1)} KB` : "—"}</span></span>
                {Array.isArray(latestS?.topProtos) && (
                  <span className="col-span-2">Protos: <span className="text-slate-200">{(latestS!.topProtos as string[]).join(" · ")}</span></span>
                )}
                {Array.isArray(latestS?.suspiciousIps) && (latestS!.suspiciousIps as string[]).length > 0 && (
                  <span className="col-span-2 text-amber-400">Suspicious: {(latestS!.suspiciousIps as string[]).join(", ")}</span>
                )}
                {sRtos && (
                  <>
                    <span>WCET: <span className={sRtos.wcetCompliant ? "text-emerald-300" : "text-red-300"}>{sRtos.wcetCompliant ? "PASS" : "FAIL"}</span></span>
                    <span>PCM×: <span className="text-slate-200">{String(sRtos.pcmRatio ?? "—")}</span></span>
                  </>
                )}
              </div>
              <div className="flex items-center justify-between mt-1">
                <span className="font-mono text-[10px] text-slate-600 truncate">{(latestS.tag as string)?.slice(0,16)}…</span>
                <span className="text-[10px] text-slate-600">{new Date(latestS.ts as string).toLocaleTimeString()}</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-600 text-center py-2">No Shark Jack captures yet — plug in + run loot-sync or paste curl below</div>
          )}

          <div className="relative">
            <pre className="text-[10px] text-slate-500 bg-slate-950 border border-slate-800 rounded p-2 overflow-x-auto whitespace-pre-wrap select-all leading-relaxed">
              {`curl -sX POST -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"pi-1","packetCount":1800,"byteCount":204800}' \\
  $GP_HUB_URL/api/hak5-rtos/shark-gate`}
            </pre>
            <button
              onClick={() => copyCmd(sharkCmd, "shark")}
              className="absolute top-1.5 right-1.5 text-[10px] text-slate-500 hover:text-slate-300 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5"
            >{copied === "shark" ? "✓ Copied" : "Full cmd"}</button>
          </div>
        </div>

        {/* ── Bash Bunny ──────────────────────────────────────────── */}
        <div className={`rounded-xl border p-4 space-y-3 ${
          latestB
            ? bApproved === false ? "bg-red-500/10 border-red-500/40" : "bg-emerald-500/8 border-emerald-500/30"
            : "bg-slate-900 border-slate-800"
        }`}>
          <div className="flex items-center gap-2">
            <Usb className={`w-4 h-4 shrink-0 ${bApproved === false ? "text-red-400" : latestB ? "text-emerald-400" : "text-slate-600"}`} />
            <span className="text-sm font-semibold text-white">Bash Bunny</span>
            <span className="ml-auto text-[10px] font-mono bg-slate-800 border border-slate-700 rounded px-1.5 text-slate-400">HTBG-CR</span>
          </div>

          {latestB ? (
            <div className="space-y-1.5 text-xs">
              <div className={`font-semibold ${bApproved === false ? "text-red-300" : "text-emerald-300"}`}>
                {bVerdict ?? (bApproved === false ? "BLOCKED by RTOS" : "APPROVED")}
              </div>
              <div className="text-slate-400 grid grid-cols-2 gap-x-4 gap-y-0.5">
                {bPayloadId && (
                  <span className="col-span-2">ID: <span className="text-slate-200 font-mono">{bPayloadId}</span></span>
                )}
                <span>Stage: <span className="text-slate-200">{bStage ?? "—"}</span></span>
                <span>Status: <span className={bApproved === false ? "text-red-300" : "text-emerald-300"}>{bApproved === false ? "BLOCKED" : "OK"}</span></span>
              </div>
              <div className="flex items-center justify-between mt-1">
                <span className="font-mono text-[10px] text-slate-600 truncate">{(latestB.tag as string)?.slice(0,16)}…</span>
                <span className="text-[10px] text-slate-600">{new Date(latestB.ts as string).toLocaleTimeString()}</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-600 text-center py-2">No Bunny events yet — run relay script or paste curl below</div>
          )}

          <div className="relative">
            <pre className="text-[10px] text-slate-500 bg-slate-950 border border-slate-800 rounded p-2 overflow-x-auto whitespace-pre-wrap select-all leading-relaxed">
              {`curl -sH "Authorization: Bearer $PENTEST_API_KEY" \\
  $GP_HUB_URL/api/hak5-rtos/scripts/bunny-relay | bash`}
            </pre>
            <button
              onClick={() => copyCmd(bunnyCmd, "bunny")}
              className="absolute top-1.5 right-1.5 text-[10px] text-slate-500 hover:text-slate-300 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5"
            >{copied === "bunny" ? "✓ Copied" : "Full cmd"}</button>
          </div>
        </div>
      </div>

      {/* ── LAN Turtle — full-width row ──────────────────────────────────────── */}
      <div className={`rounded-xl border p-4 space-y-3 ${
        latestT
          ? tRogue > 0 ? "bg-red-500/10 border-red-500/40" : "bg-violet-500/8 border-violet-500/30"
          : "bg-slate-900 border-slate-800"
      }`}>
        <div className="flex items-center gap-2">
          <Server className={`w-4 h-4 shrink-0 ${tRogue > 0 ? "text-red-400" : latestT ? "text-violet-400" : "text-slate-600"}`} />
          <span className="text-sm font-semibold text-white">LAN Turtle</span>
          <span className="text-[10px] text-slate-500 ml-1">— inline crossover scan</span>
          <span className="ml-auto text-[10px] font-mono bg-slate-800 border border-slate-700 rounded px-1.5 text-slate-400">HTBE-CR</span>
        </div>

        {latestT ? (
          <div className="space-y-2">
            <div className={`text-xs font-semibold ${tRogue > 0 ? "text-red-300" : "text-violet-300"}`}>
              {tVerdict ?? "RELAY OK"}
            </div>
            <div className="grid grid-cols-4 gap-x-6 gap-y-1 text-xs text-slate-400">
              <span>Subnet: <span className="text-slate-200">{String(latestT?.subnet || "—")}</span></span>
              <span>Devices: <span className="text-slate-200">{tDevices ?? "—"}</span></span>
              <span>Rogue: <span className={tRogue > 0 ? "text-red-300 font-semibold" : "text-emerald-300"}>{tRogue}</span></span>
              <span>Duration: <span className="text-slate-200">{String(latestT?.durationSec ?? "—")}s</span></span>
              {Array.isArray(latestT?.topProtocols) && (latestT!.topProtocols as string[]).length > 0 && (
                <span className="col-span-2">Protocols: <span className="text-slate-200">{(latestT!.topProtocols as string[]).join(" · ")}</span></span>
              )}
              {Array.isArray(latestT?.openPortsFound) && (latestT!.openPortsFound as string[]).length > 0 && (
                <span className="col-span-2">Open ports: <span className="text-slate-200">{(latestT!.openPortsFound as string[]).slice(0,6).join(", ")}</span></span>
              )}
            </div>
            {Array.isArray(tSuspicious) && tSuspicious.length > 0 && (
              <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1">
                ⚠ Suspicious hosts: {tSuspicious.join(", ")}
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-slate-600">{(latestT.tag as string)?.slice(0,20)}…</span>
              <span className="text-[10px] text-slate-600">{new Date(latestT.ts as string).toLocaleTimeString()}</span>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-600 text-center py-2">
            No Turtle scans yet — run <code className="text-violet-400">gp-turtle-scan.sh</code> on Pi1 or paste the curl below
          </div>
        )}

        <div className="relative">
          <pre className="text-[10px] text-slate-500 bg-slate-950 border border-slate-800 rounded p-2 overflow-x-auto whitespace-pre-wrap select-all leading-relaxed">
            {`# Pi one-liner — download & run full scan from Hub:
curl -sH "Authorization: Bearer $PENTEST_API_KEY" \\
  $GP_HUB_URL/api/hak5-rtos/scripts/turtle-scan | bash`}
          </pre>
          <button
            onClick={() => copyCmd(turtleCmd, "turtle")}
            className="absolute top-1.5 right-1.5 text-[10px] text-slate-500 hover:text-slate-300 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5"
          >{copied === "turtle" ? "✓ Copied" : "Full cmd"}</button>
        </div>
      </div>

      {(pineapple.length > 0 || shark.length > 0 || turtle.length > 0) && (
        <div className="text-[10px] text-slate-600 text-right">
          {pineapple.length} Pineapple · {shark.length} Shark Jack · {turtle.length} LAN Turtle receipts in buffer (last 20 each)
        </div>
      )}
    </div>
  );
}

export default function Hak5BunnyWizard() {
  const [tab, setTab] = useState<TabId>("radar");

  // Data state
  const [devices, setDevices]     = useState<DeviceSession[]>([]);
  const [templates, setTemplates] = useState<PayloadTemplate[]>([]);
  const [payloads, setPayloads]   = useState<SavedPayload[]>([]);
  const [loot, setLoot]           = useState<LootItem[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState<string|null>(null);
  const [banner, setBanner]       = useState<string|null>(null);

  // SSE telemetry
  const [sseEvents, setSseEvents] = useState<SseEvent[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const sseRef = useRef<EventSource|null>(null);

  // Workshop state
  const [selTemplate, setSelTemplate]   = useState<string|null>(null);
  const [script, setScript]             = useState("");
  const [payloadName, setPayloadName]   = useState("");
  const [payloadSlot, setPayloadSlot]   = useState<"payload1"|"payload2">("payload1");
  const [payloadDevice, setPayloadDevice] = useState("bash-bunny");
  const [switchState, setSwitchState]   = useState<SwitchState>("idle");
  const [switchLog, setSwitchLog]       = useState<string[]>([]);
  const [switchWorking, setSwitchWorking] = useState(false);
  const [sessionId]                     = useState(() => `BBW-${Math.random().toString(36).slice(2,10).toUpperCase()}`);

  // Loot state
  const [selLoot, setSelLoot]         = useState<number|null>(null);
  const [lootDetail, setLootDetail]   = useState<Record<string,unknown>|null>(null);
  const [selCampaign, setSelCampaign] = useState<number|null>(null);
  const [dragOver, setDragOver]       = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string|null>(null);
  const [uploadLootClass, setUploadLootClass] = useState("patch-audit");

  // Campaign form
  const [campName, setCampName]   = useState("");
  const [campDesc, setCampDesc]   = useState("");
  const [campScope, setCampScope] = useState("");

  // Guide state
  const [guideDevice, setGuideDevice] = useState<string>("bash-bunny");

  const pollRef = useRef<ReturnType<typeof setInterval>|null>(null);

  // ── SSE connection ───────────────────────────────────────────────────────────

  useEffect(() => {
    const es = new EventSource(`${API}/hak5-rtos/stream`);
    sseRef.current = es;

    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (e) => {
      try {
        const ev: SseEvent = JSON.parse(e.data);
        setSseEvents(prev => [...prev.slice(-99), ev]);
      } catch { /* ignore */ }
    };

    return () => { es.close(); setSseConnected(false); };
  }, []);

  // ── Wizard auto-advance from SSE device events ───────────────────────────────
  // Watches the SSE stream for BBW device events broadcast by the LSOA agent's
  // usb-report calls. Advances the wizard automatically so the operator never
  // has to click "Advance" for hardware events — only for the one physical action
  // they control (moving the switch).

  const switchStateRef = useRef<SwitchState>("idle");
  switchStateRef.current = switchState;  // keep in sync without closure staleness

  useEffect(() => {
    const latest = sseEvents[sseEvents.length - 1];
    if (!latest?.bbwEvent || latest.bbwDevice !== "bash-bunny") return;

    const state  = switchStateRef.current;
    const mode   = latest.bbwMode ?? "";
    const host   = latest.bbwHost ? ` on ${latest.bbwHost}` : "";
    const t      = () => `[${new Date().toLocaleTimeString()}]`;

    if (latest.bbwEvent === "attach") {
      if (mode === "arming" && state === "idle") {
        // Bash Bunny just plugged in — jump straight to detected
        setSwitchState("detected");
        setSwitchLog([`${t()} 🔌 Bash Bunny detected${host} (arming mode) — select a template and click Advance to stage the payload`]);
        setTab("workshop");
        return;
      }
      if ((mode === "hid" || mode === "hid+storage" || mode === "ecm_ethernet") &&
          (state === "loading" || state === "ready")) {
        // Switch was moved to position 1 or 2 — device is now executing
        setSwitchState("executing");
        setSwitchLog(l => [...l,
          `${t()} ⚡ Auto-detected: Bash Bunny switched to ${mode.toUpperCase()} mode — payload is executing`,
          `${t()} Watch LED: BLUE = running · GREEN = done · RED = error`,
        ]);
        return;
      }
      if (mode === "arming" && state === "executing") {
        // Device returned to arming mode — payload finished, loot is ready
        setSwitchState("done");
        setSwitchLog(l => [...l,
          `${t()} ✅ Bash Bunny back in arming mode — payload complete`,
          `${t()} Loot is available at F:\\loot\\ — drag files to the Loot Vault or let loot-sync.sh collect automatically`,
        ]);
        stopPushPoll();
        fetchLoot();
        return;
      }
    }

    if (latest.bbwEvent === "detach" && (state === "executing" || state === "ready")) {
      setSwitchLog(l => [...l, `${t()} 🔌 Device disconnected — check LED status then re-attach in arming mode`]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sseEvents]);

  // ── Data fetchers ────────────────────────────────────────────────────────────

  const fetchDevices = useCallback(async () => {
    try {
      const r = await fetch(`${API}/hak5-bbw/devices`, { headers: apiHeaders() });
      if (r.ok) setDevices((await r.json()).devices ?? []);
    } catch { /* silent — Pi might be offline */ }
  }, []);

  const fetchTemplates = useCallback(async () => {
    try {
      const r = await fetch(`${API}/hak5-bbw/templates`, { headers: apiHeaders() });
      if (r.ok) setTemplates((await r.json()).templates ?? []);
    } catch { /* silent */ }
  }, []);

  const fetchPayloads = useCallback(async () => {
    try {
      const r = await fetch(`${API}/hak5-bbw/payloads`, { headers: apiHeaders() });
      if (r.ok) setPayloads((await r.json()).payloads ?? []);
    } catch { /* silent */ }
  }, []);

  const fetchLoot = useCallback(async () => {
    try {
      const qs = selCampaign ? `?campaign_id=${selCampaign}` : "";
      const r  = await fetch(`${API}/hak5-bbw/loot${qs}`, { headers: apiHeaders() });
      if (r.ok) setLoot((await r.json()).loot ?? []);
    } catch { /* silent */ }
  }, [selCampaign]);

  const fetchCampaigns = useCallback(async () => {
    try {
      const r = await fetch(`${API}/hak5-bbw/campaigns`, { headers: apiHeaders() });
      if (r.ok) setCampaigns((await r.json()).campaigns ?? []);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchDevices();
    fetchTemplates();
    fetchPayloads();
    fetchLoot();
    fetchCampaigns();
    pollRef.current = setInterval(fetchDevices, 8000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchDevices, fetchTemplates, fetchPayloads, fetchLoot, fetchCampaigns]);

  useEffect(() => { fetchLoot(); }, [selCampaign, fetchLoot]);

  // ── Banner helper ────────────────────────────────────────────────────────────

  const flash = (msg: string) => {
    setBanner(msg);
    setTimeout(() => setBanner(null), 4000);
  };

  // ── Template load ────────────────────────────────────────────────────────────

  async function loadTemplate(id: string) {
    setSelTemplate(id);
    const r = await fetch(`${API}/hak5-bbw/templates/${id}`, { headers: apiHeaders() });
    if (r.ok) {
      const { template } = await r.json();
      setScript(template.script ?? "");
      setPayloadName(template.name);
      setPayloadDevice(template.device);
    }
  }

  // ── Save payload ─────────────────────────────────────────────────────────────

  async function savePayload() {
    if (!payloadName || !script) { setError("Name and script required"); return; }
    setLoading(true); setError(null);
    try {
      const tpl = templates.find(t => t.id === selTemplate);
      const r = await fetch(`${API}/hak5-bbw/payloads`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ name: payloadName, device: payloadDevice, slot: payloadSlot, script, template_id: selTemplate ?? undefined, cmmc_tags: tpl?.cmmc, nist_tags: tpl?.nist }),
      });
      if (r.ok) { await fetchPayloads(); flash("✓ Payload saved"); }
      else setError("Save failed");
    } finally { setLoading(false); }
  }

  // ── Switch wizard — real governor calls + auto-push ──────────────────────────

  // Push-status polling ref
  const pushIdRef = useRef<number | null>(null);
  const pushPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopPushPoll() {
    if (pushPollRef.current) { clearInterval(pushPollRef.current); pushPollRef.current = null; }
  }

  function pollPushStatus(pushId: number) {
    stopPushPoll();
    pushPollRef.current = setInterval(async () => {
      try {
        const r = await fetch(`${API}/hak5-bbw/push-status/${pushId}`, { headers: apiHeaders() });
        if (!r.ok) return;
        const { status, written_path } = await r.json();
        if (status === "written") {
          stopPushPoll();
          setSwitchLog(l => [...l,
            `[${new Date().toLocaleTimeString()}] ✅ LSOA agent wrote payload to ${written_path ?? "device"} — move switch to PAYLOAD position when ready`,
          ]);
        } else if (status === "failed") {
          stopPushPoll();
          const slotDir = payloadSlot === "payload2" ? "switch2" : "switch1";
          setSwitchLog(l => [...l,
            `[${new Date().toLocaleTimeString()}] ⚠ Agent write failed — copy script manually to F:\\payloads\\${slotDir}\\payload.txt`,
          ]);
        }
      } catch { /* silent */ }
    }, 3000);
    setTimeout(() => stopPushPoll(), 120_000);
  }

  async function advanceSwitch() {
    const stageMap: Record<SwitchState, { next: SwitchState; stage: number; label: string; msg: string }> = {
      idle:      { next: "detected",  stage: 1, label: "device-detected",  msg: "🔌 Bash Bunny detected. Move switch to MIDDLE (arming) position." },
      detected:  { next: "loading",   stage: 2, label: "payload-staging",  msg: `📂 Staging payload "${payloadName || "selected"}" to ${payloadSlot}…` },
      loading:   { next: "ready",     stage: 3, label: "payload-loaded",   msg: "✅ Payload staged. Move switch to PAYLOAD position when ready." },
      ready:     { next: "executing", stage: 4, label: "switch-moved",     msg: "⚡ Switch moved — payload executing. Watch LED: BLUE = running, GREEN = done." },
      executing: { next: "done",      stage: 5, label: "loot-ready",       msg: "🏁 Execution complete. Move switch back to ARMING to retrieve loot from F:\\loot\\" },
      done:      { next: "idle",      stage: 6, label: "wizard-reset",     msg: "🔄 Wizard reset. Ready for next run." },
    };

    const { next, stage, label, msg } = stageMap[switchState];
    setSwitchWorking(true);

    // Stage 2 (detected → loading): auto-push script to the Bash Bunny via LSOA agent.
    // If no agent is running the push goes into the queue and the operator copies manually —
    // no regression, the manual fallback instruction still shows.
    if (stage === 2 && script && armingDevice) {
      try {
        const pr = await fetch(`${API}/hak5-bbw/push-payload`, {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({
            session_id:   armingDevice.session_id,
            slot:         payloadSlot,
            script,
            payload_name: payloadName || "payload",
          }),
        });
        if (pr.ok) {
          const { push_id, crta_tag } = await pr.json();
          pushIdRef.current = push_id;
          const slotDir = payloadSlot === "payload2" ? "switch2" : "switch1";
          setSwitchLog(l => [...l,
            `[${new Date().toLocaleTimeString()}] 📤 Push queued → F:\\payloads\\${slotDir}\\payload.txt · ${crta_tag}`,
            `[${new Date().toLocaleTimeString()}]    Waiting for LSOA agent to confirm write… (or copy manually if no agent)`,
          ]);
          pollPushStatus(push_id);
        }
      } catch { /* no connectivity — manual fallback shown in instruction panel */ }
    }

    // Governor receipt for stages 2–5 (HTBG-CR)
    let receiptLine = "";
    if (stage >= 2 && stage <= 5) {
      try {
        const r = await fetch(`${API}/hak5-bbw/stage`, {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({ sessionId, payloadName, stage, stageLabel: label, approved: true, slot: payloadSlot }),
        });
        if (r.ok) {
          const { htbg_cr } = await r.json();
          receiptLine = ` · ${htbg_cr}`;
        }
      } catch { /* governor offline — still advance */ }
    }

    setSwitchLog(l => [...l, `[${new Date().toLocaleTimeString()}] ${msg}${receiptLine}`]);
    setSwitchState(next);
    setSwitchWorking(false);

    if (next === "done") { stopPushPoll(); await fetchLoot(); }
  }

  function resetSwitch() { setSwitchState("idle"); setSwitchLog([]); stopPushPoll(); }

  // ── Loot detail ──────────────────────────────────────────────────────────────

  async function viewLootItem(id: number) {
    setSelLoot(id);
    const r = await fetch(`${API}/hak5-bbw/loot/${id}`, { headers: apiHeaders() });
    if (r.ok) setLootDetail((await r.json()).item);
  }

  // ── Loot file upload (drag-and-drop or file picker) ──────────────────────────

  async function uploadFile(file: File) {
    setUploadProgress(`Reading ${file.name}…`);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const content = ev.target?.result as string;
      if (!content) { setUploadProgress("Read error"); return; }
      setUploadProgress(`Uploading ${file.name}…`);
      try {
        const r = await fetch(`${API}/hak5-bbw/loot/browser`, {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({
            filename: file.name,
            content: btoa(content),
            encoding: "base64",
            loot_class: uploadLootClass,
            campaign_id: selCampaign ?? undefined,
          }),
        });
        if (r.ok) {
          const { sha256 } = await r.json();
          flash(`✓ ${file.name} uploaded — SHA-256: ${sha256.slice(0,12)}…`);
          await fetchLoot();
        } else {
          flash(`⚠ Upload failed for ${file.name}`);
        }
      } catch { flash("⚠ Network error during upload"); }
      setUploadProgress(null);
    };
    reader.readAsBinaryString(file);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault(); setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) uploadFile(files[0]);
  }

  // ── Campaign actions ─────────────────────────────────────────────────────────

  async function createCampaign() {
    if (!campName) return; setLoading(true);
    try {
      const r = await fetch(`${API}/hak5-bbw/campaigns`, {
        method: "POST", headers: apiHeaders(),
        body: JSON.stringify({ name: campName, description: campDesc, scope: campScope }),
      });
      if (r.ok) { setCampName(""); setCampDesc(""); setCampScope(""); await fetchCampaigns(); }
    } finally { setLoading(false); }
  }

  async function closeCampaign(id: number) {
    const r = await fetch(`${API}/hak5-bbw/campaigns/${id}/close`, { method: "POST", headers: apiHeaders() });
    if (r.ok) { await fetchCampaigns(); flash("✓ Campaign sealed with BBWQ-CR receipt"); }
  }

  // ── Misc helpers ─────────────────────────────────────────────────────────────

  const armingDevice = devices.find(d => d.mode === "arming" && !d.closed_at);
  const activeDevices = devices.filter(d => !d.closed_at);

  const TABS: { id: TabId; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: "radar",     label: "Radar",        icon: Activity, badge: activeDevices.length || undefined },
    { id: "workshop",  label: "Workshop",     icon: Terminal },
    { id: "loot",      label: "Loot Vault",   icon: FileText, badge: loot.length || undefined },
    { id: "campaigns", label: "Campaigns",    icon: Target },
    { id: "guide",     label: "Field Guide",  icon: BookOpen },
  ];

  const guideInfo = DEVICES.find(d => d.id === guideDevice) ?? DEVICES[0];

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <div className="border-b border-slate-800 bg-slate-900/80 px-6 py-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-emerald-400" />
            <div>
              <h1 className="text-lg font-bold text-white leading-tight">Hak5 Device Intelligence</h1>
              <p className="text-xs text-slate-500">FAM-BBW · Authorized compliance testing only</p>
            </div>
          </div>

          {/* SSE indicator */}
          <div className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded-md border ${sseConnected ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-slate-800 border-slate-700 text-slate-500"}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${sseConnected ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
            {sseConnected ? "Live telemetry" : "Telemetry offline"}
          </div>

          {armingDevice && (
            <div className="ml-auto flex items-center gap-2 bg-emerald-500/15 border border-emerald-500/40 rounded-lg px-3 py-1.5 animate-pulse">
              <Usb className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-medium text-emerald-300">Bash Bunny in ARMING mode</span>
              <button
                onClick={() => { setTab("workshop"); setSwitchState("detected"); setSwitchLog([`[${new Date().toLocaleTimeString()}] 🔌 Bash Bunny detected on ${armingDevice.hostname ?? "local"} — ready to load payload`]); }}
                className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-0.5 rounded font-medium"
              >
                Open Wizard →
              </button>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mt-3">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                tab === t.id
                  ? "bg-emerald-600/20 text-emerald-300 border border-emerald-500/30"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
              {t.badge !== undefined && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center bg-emerald-600 text-white text-[10px] font-bold rounded-full px-1">
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Banner */}
      {banner && (
        <div className="mx-6 mt-3 flex items-center gap-2 bg-emerald-500/15 border border-emerald-500/30 rounded-lg px-4 py-2 text-emerald-300 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {banner}
        </div>
      )}

      <div className="p-6">
        {error && (
          <div className="mb-4 flex items-center gap-2 bg-red-500/15 border border-red-500/30 rounded-lg px-4 py-3 text-red-300 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
            <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-300">✕</button>
          </div>
        )}

        {/* ── RADAR ───────────────────────────────────────────────────────── */}
        {tab === "radar" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {/* Device session list */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">USB Sessions</h2>
                  <button onClick={fetchDevices} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200">
                    <RefreshCw className="w-3 h-3" /> Refresh
                  </button>
                </div>

                {devices.length === 0 ? (
                  <div className="bg-slate-900 border border-dashed border-slate-700 rounded-xl p-8 text-center">
                    <Usb className="w-8 h-8 text-slate-700 mx-auto mb-3" />
                    <p className="text-sm text-slate-500 mb-1">No devices reported yet</p>
                    <p className="text-xs text-slate-600">Plug in a Hak5 device and run the LSOA USB reporter, or see Field Guide for setup</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {devices.map(d => {
                      const Icon = DEVICE_ICONS[d.device] ?? Package;
                      const color = DEVICE_COLORS[d.device] ?? "text-slate-400";
                      return (
                        <div key={d.id} className={`flex items-center gap-3 border rounded-lg px-4 py-3 transition-colors ${
                          d.mode === "arming" && !d.closed_at ? "bg-emerald-500/10 border-emerald-500/40" :
                          d.closed_at ? "bg-slate-900/40 border-slate-800 opacity-50" :
                          "bg-slate-900 border-slate-700"
                        }`}>
                          <Icon className={`w-5 h-5 shrink-0 ${color}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium text-white capitalize text-sm">{d.device.replace(/-/g," ")}</span>
                              <span className={`text-xs px-2 py-0.5 rounded border font-mono ${
                                d.mode === "arming" ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" :
                                "bg-slate-800 text-slate-400 border-slate-700"
                              }`}>{d.mode}</span>
                              {d.closed_at && <span className="text-xs text-slate-600">disconnected</span>}
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5 font-mono">
                              VID:{d.vid} PID:{d.pid}
                              {d.hostname && ` · ${d.hostname}`}
                              {d.os && ` (${d.os})`}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs text-slate-500">{new Date(d.reported_at).toLocaleTimeString()}</div>
                            {d.mode === "arming" && !d.closed_at && (
                              <button
                                onClick={() => { setTab("workshop"); setSwitchState("detected"); setSwitchLog([`[${new Date().toLocaleTimeString()}] 🔌 Bash Bunny on ${d.hostname ?? "local"}`]); }}
                                className="mt-1 text-xs bg-emerald-700 hover:bg-emerald-600 text-white px-2 py-0.5 rounded font-medium"
                              >
                                Wizard →
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* SSE live feed */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Live Telemetry</h2>
                  <button onClick={() => setSseEvents([])} className="text-xs text-slate-600 hover:text-slate-400">Clear</button>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 h-72 overflow-y-auto font-mono text-xs space-y-1">
                  {sseEvents.length === 0 ? (
                    <div className="text-slate-700 text-center pt-12">Waiting for telemetry events…</div>
                  ) : (
                    [...sseEvents].reverse().map((ev, i) => (
                      <div key={i} className={`flex items-start gap-2 ${ev.schema === "HTBI-CR" ? "text-slate-700" : "text-slate-400"}`}>
                        <span className="text-slate-700 shrink-0">{new Date(ev.ts).toLocaleTimeString()}</span>
                        {ev.schema !== "HTBI-CR" ? (
                          <span className={ev.wcetCompliant === false ? "text-red-400" : "text-emerald-400"}>
                            [{ev.schema ?? "EVT"}] {ev.deviceType ?? ""} {ev.label ?? ""}
                            {ev.pcmRatio !== undefined && ` PCM×${ev.pcmRatio}`}
                          </span>
                        ) : (
                          <span>♡ window {ev.windowId?.slice(-6)} · {ev.eventsInWindow ?? 0} events</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* ── Network Device Live Panels (Pineapple + Shark Jack) ──────── */}
            <NetworkDevicePanels apiBase={API} sseEvents={sseEvents} />

            {/* Quick setup snippet */}
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                <Network className="w-3.5 h-3.5" /> LSOA Agent USB Reporter — paste into your hotplug script or run once
              </p>
              <pre className="text-xs text-emerald-300 overflow-x-auto whitespace-pre-wrap select-all">{`# Linux (udev rule or manual — runs when any Hak5 device plugs in):
curl -sX POST \\
  -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"vid":"f000","pid":"ff00","hostname":"'$(hostname)'","os":"linux","event":"attach"}' \\
  $GP_HUB_URL/hak5-bbw/usb-report

# macOS (run once after plugging in a Bash Bunny):
system_profiler SPUSBDataType -json | python3 gp-usb-watcher.py --hub $GP_HUB_URL`}</pre>
            </div>
          </div>
        )}

        {/* ── WORKSHOP ────────────────────────────────────────────────────── */}
        {tab === "workshop" && (
          <div className="space-y-5">
            {/* Switch wizard */}
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <Usb className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Bash Bunny Switch Wizard</h2>
                <span className="text-xs text-slate-600 font-mono ml-auto">Session: {sessionId}</span>
              </div>

              {/* Progress steps */}
              <div className="flex items-center gap-1 mb-4 overflow-x-auto pb-1">
                {(["idle","detected","loading","ready","executing","done"] as SwitchState[]).map((s, i, arr) => (
                  <div key={s} className="flex items-center gap-1 shrink-0">
                    <div className={`px-2 py-1 rounded text-xs font-medium border ${
                      switchState === s ? "bg-emerald-600/30 border-emerald-500/60 text-emerald-300" :
                      arr.indexOf(switchState) > i ? "bg-slate-800 border-slate-600 text-slate-500" :
                      "bg-slate-900 border-slate-800 text-slate-700"
                    }`}>
                      {s.charAt(0).toUpperCase()+s.slice(1)}
                    </div>
                    {i < arr.length - 1 && <ArrowRight className="w-3 h-3 text-slate-800 shrink-0" />}
                  </div>
                ))}
              </div>

              {/* Current instruction — "SWITCH NOW" gets a big callout */}
              {switchState === "ready" ? (
                <div className="rounded-xl p-4 mb-3 border-2 border-amber-400/70 bg-amber-500/15 animate-pulse">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-2xl">🎯</span>
                    <span className="text-lg font-bold text-amber-300 tracking-wide">MOVE SWITCH NOW</span>
                  </div>
                  <p className="text-sm text-amber-200 leading-relaxed">
                    Payload is on the device. Slide the switch to <strong>POSITION 1</strong> (or 2 for the second slot).
                    The wizard will auto-advance the moment the LSOA agent detects the mode change.
                    You don't need to click anything — just flip the switch.
                  </p>
                  <p className="text-xs text-amber-400/70 mt-2 font-mono">
                    LED: YELLOW solid = booting · BLUE flashing = payload running · GREEN = done · RED = error
                  </p>
                </div>
              ) : (
                <div className={`rounded-lg p-4 mb-3 border ${
                  switchState === "executing" ? "bg-blue-500/10 border-blue-500/40" :
                  switchState === "done"      ? "bg-emerald-500/10 border-emerald-500/40" :
                  "bg-slate-800 border-slate-700"
                }`}>
                  <p className={`text-sm font-medium ${
                    switchState === "executing" ? "text-blue-300" :
                    switchState === "done"      ? "text-emerald-300" :
                    "text-slate-300"
                  }`}>
                    {switchState === "idle"     && "→ Plug Bash Bunny in MIDDLE position (arming mode). Wizard auto-advances when detected."}
                    {switchState === "detected" && "→ Device detected. Select a template below, enter a payload name, then click Advance to push the payload."}
                    {switchState === "loading"  && "→ Payload push queued. LSOA agent is writing to F:\\payloads\\switch1\\payload.txt — confirm in the log below, then click Advance."}
                    {switchState === "executing" && "⚡ Payload executing — LED is BLUE. Wizard auto-advances when the device switches back to arming mode."}
                    {switchState === "done"     && "✅ Complete. Loot is on the device at F:\\loot\\ — drag files to the Loot Vault, or loot-sync.sh will collect automatically."}
                  </p>
                </div>
              )}

              {/* Governor log */}
              {switchLog.length > 0 && (
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 mb-3 max-h-32 overflow-y-auto font-mono text-xs text-slate-400 space-y-1">
                  {switchLog.map((l,i) => <div key={i} className={i === switchLog.length-1 ? "text-emerald-400" : ""}>{l}</div>)}
                </div>
              )}

              <div className="flex gap-2">
                {switchState !== "idle" && (
                  <button onClick={resetSwitch} className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 border border-slate-700 rounded-md">
                    <Square className="w-3 h-3" /> Reset
                  </button>
                )}
                <button
                  onClick={advanceSwitch}
                  disabled={switchWorking}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium text-white disabled:opacity-50 ${
                    switchState === "done"      ? "bg-slate-600 hover:bg-slate-500" :
                    switchState === "ready"     ? "bg-amber-600 hover:bg-amber-500" :
                    switchState === "executing" ? "bg-blue-600 hover:bg-blue-500" :
                    "bg-emerald-600 hover:bg-emerald-500"
                  }`}
                >
                  {switchWorking ? <><RefreshCw className="w-4 h-4 animate-spin" /> Working…</> :
                   switchState === "done"      ? <><RefreshCw className="w-4 h-4" /> Reset Wizard</> :
                   switchState === "ready"     ? <><Zap className="w-4 h-4" /> Move Switch Now</> :
                   <><ChevronRight className="w-4 h-4" /> Advance</>}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Template picker */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Payload Templates</h3>
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {templates.map(t => (
                    <button
                      key={t.id}
                      onClick={() => loadTemplate(t.id)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                        selTemplate === t.id
                          ? "bg-emerald-600/15 border-emerald-500/40 text-emerald-300"
                          : "bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs font-medium">{t.name}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded border font-mono ${
                          t.device === "bash-bunny" ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" :
                          "bg-violet-500/15 text-violet-400 border-violet-500/30"
                        }`}>{t.device.replace(/-/g," ")}</span>
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-1">{t.description}</p>
                      {(t.cmmc?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {t.cmmc.slice(0,2).map(c => (
                            <span key={c} className="text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1 rounded font-mono">{c}</span>
                          ))}
                        </div>
                      )}
                    </button>
                  ))}
                  {payloads.length > 0 && (
                    <>
                      <div className="text-xs text-slate-700 uppercase tracking-wider pt-2 pb-1">Saved</div>
                      {payloads.map(p => (
                        <button
                          key={p.id}
                          onClick={() => { setScript(p.script); setPayloadName(p.name); setPayloadDevice(p.device); setPayloadSlot(p.slot as "payload1"|"payload2"); }}
                          className="w-full text-left p-2.5 rounded-lg border border-slate-700 bg-slate-800/40 hover:border-slate-500 text-slate-400 text-xs"
                        >
                          <span className="font-medium text-slate-300">{p.name}</span>
                          <span className="ml-2 opacity-60">{p.slot}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>

              {/* Script editor */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">DuckyScript / BunnyScript Editor</h3>
                  <button onClick={() => navigator.clipboard.writeText(script)} className="p-1.5 rounded text-slate-500 hover:text-slate-300 hover:bg-slate-800" title="Copy">
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={payloadName}
                    onChange={e => setPayloadName(e.target.value)}
                    placeholder="Payload name"
                    className="bg-slate-800 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                  <div className="flex gap-2">
                    <select value={payloadSlot} onChange={e => setPayloadSlot(e.target.value as "payload1"|"payload2")}
                      className="flex-1 bg-slate-800 border border-slate-700 rounded-md px-2 py-1.5 text-xs text-slate-200 focus:outline-none">
                      <option value="payload1">Slot 1</option>
                      <option value="payload2">Slot 2</option>
                    </select>
                    <select value={payloadDevice} onChange={e => setPayloadDevice(e.target.value)}
                      className="flex-1 bg-slate-800 border border-slate-700 rounded-md px-2 py-1.5 text-xs text-slate-200 focus:outline-none">
                      <option value="bash-bunny">Bash Bunny</option>
                      <option value="omg-cable">O.M.G. Cable</option>
                    </select>
                  </div>
                </div>
                <textarea
                  value={script}
                  onChange={e => setScript(e.target.value)}
                  placeholder="Select a template above, or write your own DuckyScript / BunnyScript…"
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-emerald-300 font-mono placeholder-slate-700 focus:outline-none focus:border-emerald-700 resize-none min-h-48"
                  spellCheck={false}
                />
                <div className="flex gap-2">
                  <button onClick={savePayload} disabled={loading || !payloadName || !script}
                    className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white px-3 py-1.5 rounded-md text-xs font-medium">
                    <Save className="w-3.5 h-3.5" />
                    {loading ? "Saving…" : "Save Payload"}
                  </button>
                  <button onClick={() => { setScript(""); setPayloadName(""); setSelTemplate(null); }}
                    className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 border border-slate-700 px-3 py-1.5 rounded-md text-xs">
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── LOOT VAULT ──────────────────────────────────────────────────── */}
        {tab === "loot" && (
          <div className="space-y-4">
            {/* Drag-and-drop upload */}
            <div
              className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
                dragOver ? "border-emerald-400 bg-emerald-500/10" : "border-slate-700 hover:border-slate-500"
              }`}
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => { const el = document.createElement("input"); el.type="file"; el.onchange=(e)=>{ const f=(e.target as HTMLInputElement).files?.[0]; if(f)uploadFile(f); }; el.click(); }}
            >
              {uploadProgress ? (
                <div className="flex items-center justify-center gap-2 text-sm text-emerald-400">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  {uploadProgress}
                </div>
              ) : (
                <>
                  <Upload className="w-7 h-7 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm text-slate-400 font-medium">Drag loot files here, or click to browse</p>
                  <p className="text-xs text-slate-600 mt-1">Drop files directly from F:\loot\ on the Bash Bunny drive — they upload instantly to the vault</p>
                  <div className="flex items-center justify-center gap-2 mt-3">
                    <select
                      value={uploadLootClass}
                      onChange={e => { e.stopPropagation(); setUploadLootClass(e.target.value); }}
                      onClick={e => e.stopPropagation()}
                      className="bg-slate-800 border border-slate-700 rounded-md px-2 py-1 text-xs text-slate-300 focus:outline-none"
                    >
                      {["patch-audit","network-survey","usb-history","credential-recon","software-inventory","user-accounts","autorun-check","firewall-state"].map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <span className="text-xs text-slate-600">loot class</span>
                    {campaigns.length > 0 && (
                      <select
                        value={selCampaign ?? ""}
                        onChange={e => { e.stopPropagation(); setSelCampaign(e.target.value ? parseInt(e.target.value,10) : null); }}
                        onClick={e => e.stopPropagation()}
                        className="bg-slate-800 border border-slate-700 rounded-md px-2 py-1 text-xs text-slate-300 focus:outline-none"
                      >
                        <option value="">No campaign</option>
                        {campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Vault ({loot.length} items)</h2>
              <button onClick={fetchLoot} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 border border-slate-700 px-2 py-1.5 rounded-md">
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Loot list */}
              <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
                {loot.length === 0 && (
                  <div className="text-center text-slate-600 py-10 text-sm">
                    No loot yet. Run a payload and drag the output files here.
                  </div>
                )}
                {loot.map(item => (
                  <button
                    key={item.id}
                    onClick={() => viewLootItem(item.id)}
                    className={`w-full text-left border rounded-lg px-4 py-3 transition-colors ${
                      selLoot === item.id ? "bg-amber-500/10 border-amber-500/40" : "bg-slate-900 border-slate-800 hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-sm font-medium text-slate-200 font-mono truncate">{item.filename}</span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {item.loot_class && (
                        <span className="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 rounded">{item.loot_class}</span>
                      )}
                      {(item.cmmc_tags ?? []).slice(0,2).map(c => (
                        <span key={c} className="text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1 rounded font-mono">{c}</span>
                      ))}
                    </div>
                    <div className="text-xs text-slate-600 mt-1 font-mono">
                      {(item.size_bytes/1024).toFixed(1)} KB · {new Date(item.collected_at).toLocaleString()}
                    </div>
                  </button>
                ))}
              </div>

              {/* Loot detail */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                {lootDetail ? (
                  <>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-semibold text-slate-400 font-mono truncate">
                        {(lootDetail as {filename:string}).filename}
                      </h3>
                      <button
                        onClick={() => {
                          const el = document.createElement("a");
                          const blob = new Blob([(lootDetail as {content:string}).content],{type:"text/plain"});
                          el.href = URL.createObjectURL(blob);
                          el.download = (lootDetail as {filename:string}).filename;
                          el.click();
                        }}
                        className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 shrink-0"
                      >
                        <Download className="w-3 h-3" /> Download
                      </button>
                    </div>
                    {((lootDetail as {cmmc_tags:string[]|null}).cmmc_tags ?? []).length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-1">
                        {((lootDetail as {cmmc_tags:string[]}).cmmc_tags).map(c => (
                          <span key={c} className="text-xs bg-blue-500/10 text-blue-300 border border-blue-500/25 px-2 py-0.5 rounded font-mono flex items-center gap-1">
                            <Shield className="w-3 h-3" />{c}
                          </span>
                        ))}
                        {((lootDetail as {nist_tags:string[]|null}).nist_tags ?? []).map(n => (
                          <span key={n} className="text-xs bg-purple-500/10 text-purple-300 border border-purple-500/25 px-2 py-0.5 rounded font-mono">{n}</span>
                        ))}
                      </div>
                    )}
                    <pre className="text-xs text-slate-300 font-mono bg-slate-950 border border-slate-800 rounded-lg p-3 overflow-auto max-h-72 whitespace-pre-wrap">
                      {(lootDetail as {content:string}).content.slice(0, 8000)}
                    </pre>
                    <p className="text-xs text-slate-600 mt-2 font-mono">SHA-256: {(lootDetail as {sha256:string}).sha256}</p>
                  </>
                ) : (
                  <div className="text-center text-slate-600 py-16 text-sm">Select an item to view</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── CAMPAIGNS ───────────────────────────────────────────────────── */}
        {tab === "campaigns" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {/* New campaign form */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">New Test Campaign</h3>
                <input
                  value={campName}
                  onChange={e => setCampName(e.target.value)}
                  placeholder="Campaign name (e.g. CMMC-L2 USB Controls Test)"
                  className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                />
                <textarea
                  value={campDesc}
                  onChange={e => setCampDesc(e.target.value)}
                  placeholder="Objective"
                  rows={2}
                  className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500 resize-none"
                />
                <input
                  value={campScope}
                  onChange={e => setCampScope(e.target.value)}
                  placeholder="Scope — authorized hosts only"
                  className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                />
                <button onClick={createCampaign} disabled={!campName || loading}
                  className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white px-4 py-2 rounded-md text-sm font-medium">
                  <Plus className="w-4 h-4" />
                  {loading ? "Creating…" : "Create Campaign"}
                </button>
              </div>

              {/* Campaign list */}
              <div className="space-y-2">
                {campaigns.length === 0 && <div className="text-center text-slate-500 py-12 text-sm">No campaigns yet.</div>}
                {campaigns.map(c => (
                  <div key={c.id} className={`border rounded-lg px-4 py-3 ${c.status === "active" ? "bg-slate-900 border-slate-700" : "bg-slate-900/40 border-slate-800 opacity-70"}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`w-2 h-2 rounded-full ${c.status === "active" ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
                      <span className="font-medium text-slate-200">{c.name}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded border ${c.status === "active" ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : "bg-slate-800 text-slate-500 border-slate-700"}`}>{c.status}</span>
                    </div>
                    {c.scope && <p className="text-xs text-slate-500 mb-1">{c.scope}</p>}
                    <div className="flex items-center gap-3 mt-2">
                      <span className="text-xs text-slate-500">{c.loot_count} loot items</span>
                      <span className="text-xs text-slate-600">{new Date(c.created_at).toLocaleDateString()}</span>
                    </div>
                    {c.status === "active" && (
                      <button onClick={() => closeCampaign(c.id)}
                        className="mt-2 flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 border border-amber-500/30 px-2 py-1 rounded">
                        <Lock className="w-3 h-3" /> Close & Seal (BBWQ-CR)
                      </button>
                    )}
                    {c.crta_tag && (
                      <div className="mt-2 text-xs font-mono text-slate-600 bg-slate-950 rounded px-2 py-1 break-all">CRTA: {c.crta_tag}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* CMMC coverage */}
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">CMMC/NIST Coverage — collected loot evidence</h3>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id:"PE.L1-3.10.1", label:"Physical access"  },
                  { id:"AC.L2-3.1.18", label:"USB controls"     },
                  { id:"IA.L1-3.5.1",  label:"Credential audit" },
                  { id:"CM.L2-3.4.1",  label:"SW inventory"     },
                  { id:"SI.L1-3.14.1", label:"Patch baseline"   },
                  { id:"SC.L1-3.13.1", label:"Firewall state"   },
                  { id:"CM.L2-3.4.6",  label:"Autorun gate"     },
                  { id:"SC.L2-3.13.8", label:"Network exposure" },
                ].map(ctrl => {
                  const covered = loot.some(l => (l.cmmc_tags ?? []).includes(ctrl.id));
                  return (
                    <div key={ctrl.id} className={`rounded-lg px-3 py-2 border ${covered ? "bg-emerald-500/10 border-emerald-500/30" : "bg-slate-800 border-slate-700"}`}>
                      <div className={`text-xs font-mono font-medium ${covered ? "text-emerald-300" : "text-slate-600"}`}>{ctrl.id}</div>
                      <div className={`text-xs mt-0.5 ${covered ? "text-emerald-400" : "text-slate-600"}`}>{ctrl.label}</div>
                      {covered && <CheckCircle2 className="w-3 h-3 text-emerald-400 mt-1" />}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── FIELD GUIDE ─────────────────────────────────────────────────── */}
        {tab === "guide" && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              {/* Device selector */}
              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Select Device</h2>
                {DEVICES.map(d => {
                  const Icon = d.icon;
                  const active = guideDevice === d.id;
                  return (
                    <button
                      key={d.id}
                      onClick={() => setGuideDevice(d.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? `${COLOR_RING[d.color]} border-${d.color}-500/40`
                          : "bg-slate-900 border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? COLOR_TEXT[d.color] : "text-slate-500"}`} />
                      <div>
                        <div className={`text-sm font-medium ${active ? "text-white" : "text-slate-400"}`}>{d.name}</div>
                        <div className="text-xs text-slate-600 line-clamp-1">{d.tagline}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Device detail */}
              <div className="col-span-2 space-y-4">
                <div className={`border rounded-xl p-5 ${COLOR_RING[guideInfo.color]}`}>
                  <div className="flex items-center gap-3 mb-4">
                    <guideInfo.icon className={`w-7 h-7 ${COLOR_TEXT[guideInfo.color]}`} />
                    <div>
                      <h2 className="text-lg font-bold text-white">{guideInfo.name}</h2>
                      <p className={`text-sm ${COLOR_TEXT[guideInfo.color]}`}>{guideInfo.tagline}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Arming Mode</p>
                      <p className="text-slate-300 text-xs leading-relaxed">{guideInfo.arming}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Collect Loot</p>
                      <p className="text-slate-300 text-xs leading-relaxed">{guideInfo.collect}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Modes */}
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Operating Modes</p>
                    <ul className="space-y-2">
                      {guideInfo.modes.map((m, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs">
                          <ChevronRight className={`w-3 h-3 mt-0.5 shrink-0 ${COLOR_TEXT[guideInfo.color]}`} />
                          <span className="text-slate-300">{m}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* LEDs */}
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">LED Colors</p>
                    {guideInfo.leds.length === 0 ? (
                      <p className="text-xs text-slate-600">No LED — check status at the device's web UI.</p>
                    ) : (
                      <ul className="space-y-2">
                        {guideInfo.leds.map((l, i) => (
                          <li key={i} className="text-xs">
                            <span className="mr-1">{l.color}</span>
                            <span className="text-slate-400 font-medium">{l.label}</span>
                            <span className="text-slate-500"> — {l.meaning}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Fleet Pi deployment */}
            <div className="border border-slate-700 rounded-xl overflow-hidden">
              <div className="bg-slate-800/60 px-4 py-3 flex items-center gap-2 border-b border-slate-700">
                <MapPin className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-200">Fleet Pi Deployment — auto-sync any Hak5 device back to this hub</h3>
              </div>
              <div className="p-4 space-y-4 bg-slate-900">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Deploy a GP Pentest Pi that automatically detects Hak5 devices via udev, collects loot, and POSTs it back to your hub — works even when the Pi has no GUI. Run loot-sync.sh manually, or let udev trigger it on every plug-in.
                </p>

                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">1 — Install GP Pentest Pi (one-time, on the Pi)</p>
                    <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-emerald-300 overflow-x-auto select-all">{`# On the Pi (Raspberry Pi OS Lite, Debian, or Ubuntu):
curl -fsSL https://gpcybersecurity.com/scripts/install-pentest-pi.sh | bash -s -- \\
  --api-key YOUR_PENTEST_API_KEY \\
  --hub-url https://your-hub.replit.app

# Installs to /opt/spiderclaw/
# Provisions key in /opt/spiderclaw/.env  (chmod 600)`}</pre>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">2 — Start USB watcher (auto-advances wizard when you plug in)</p>
                    <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-sky-300 overflow-x-auto select-all">{`# Copy scripts to the Pi first:
scp scripts/pentest/gp-usb-watcher.py   pi@your-pi:/opt/spiderclaw/
scp scripts/pentest/gp-push-consumer.py pi@your-pi:/opt/spiderclaw/

# Run on the Pi (or the operator's Mac/Windows machine):
python3 /opt/spiderclaw/gp-usb-watcher.py \\
  --hub-url https://your-hub.replit.app \\
  --api-key YOUR_PENTEST_API_KEY

# Separate terminal — writes payloads to the Bash Bunny drive automatically:
python3 /opt/spiderclaw/gp-push-consumer.py \\
  --hub-url https://your-hub.replit.app \\
  --api-key YOUR_PENTEST_API_KEY`}</pre>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">3 — Sync loot manually (any time after running a payload)</p>
                    <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-amber-300 overflow-x-auto select-all">{`# Auto-detects all 5 network-connected devices + USB mounts:
bash /opt/spiderclaw/loot-sync.sh --hub-url $GP_HUB_URL --device auto

# Force a specific device:
bash /opt/spiderclaw/loot-sync.sh --hub-url $GP_HUB_URL --device bashbunny
bash /opt/spiderclaw/loot-sync.sh --hub-url $GP_HUB_URL --device pineapple
bash /opt/spiderclaw/loot-sync.sh --hub-url $GP_HUB_URL --device lanturtle
bash /opt/spiderclaw/loot-sync.sh --hub-url $GP_HUB_URL --device sharkjack
bash /opt/spiderclaw/loot-sync.sh --hub-url $GP_HUB_URL --device squirrel`}</pre>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">4 — udev auto-sync on plug-in (Pi Linux only)</p>
                    <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-300 overflow-x-auto select-all">{`# /etc/udev/rules.d/99-gp-loot-sync.rules
SUBSYSTEM=="block", ACTION=="add", ENV{ID_FS_LABEL}=="BASHBUNNY", \\
  RUN+="/bin/bash /opt/spiderclaw/loot-sync.sh --device bashbunny"

SUBSYSTEM=="block", ACTION=="add", ENV{ID_FS_LABEL}=="squirrel", \\
  RUN+="/bin/bash /opt/spiderclaw/loot-sync.sh --device squirrel"

# Reload rules:
sudo udevadm control --reload-rules && sudo udevadm trigger`}</pre>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">5 — Manual USB radar report (curl, any host)</p>
                    <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-300 overflow-x-auto select-all">{`# Reports to Radar tab immediately (use gp-usb-watcher.py for auto):
curl -sX POST \\
  -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"vid":"f000","pid":"ff00","hostname":"'$(hostname)'","os":"linux","event":"attach"}' \\
  $GP_HUB_URL/hak5-bbw/usb-report`}</pre>
                  </div>
                </div>

                <div className="flex items-start gap-2 bg-amber-500/8 border border-amber-500/25 rounded-lg px-3 py-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                  <p className="text-xs text-amber-400">Authorized compliance testing only. Always obtain written permission before deploying Hak5 devices on any network or system.</p>
                </div>
              </div>
            </div>

            {/* Quick loot commands per device */}
            {guideInfo.id === "shark-jack" && (
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">SharkJack — quick SSH pull</p>
                <pre className="text-xs text-emerald-300 overflow-x-auto select-all">{`# Enter arming mode (switch UP), then:
ssh root@172.16.24.1          # password: hak5shark
ls /root/loot/                # verify loot folder

# Or pull all loot at once:
scp -o StrictHostKeyChecking=no -r root@172.16.24.1:/root/loot/ ./sharkjack-loot/`}</pre>
              </div>
            )}
            {guideInfo.id === "wifi-pineapple" && (
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">WiFi Pineapple — pull recon data</p>
                <pre className="text-xs text-emerald-300 overflow-x-auto select-all">{`# Access management UI:
open http://172.16.42.1          # or http://172.16.42.1:1471

# SSH pull recon logs:
ssh root@172.16.42.1
ls /pineapple/modules/           # installed modules
cat /pineapple/modules/recon/data/  # probe requests, SSIDs

# Pull all module data:
scp -r root@172.16.42.1:/pineapple/modules/ ./pineapple-loot/`}</pre>
              </div>
            )}
            {guideInfo.id === "lan-turtle" && (
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">LAN Turtle — access & retrieve</p>
                <pre className="text-xs text-emerald-300 overflow-x-auto select-all">{`# SSH into the Turtle (appears as USB-ethernet at 172.16.32.1):
ssh root@172.16.32.1          # password: hak5turtle

# Check running modules:
turtle modules list
turtle modules status

# Pull loot:
scp -r root@172.16.32.1:/tmp/loot/ ./lan-turtle-loot/`}</pre>
              </div>
            )}
            {guideInfo.id === "omg-cable" && (
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">O.M.G. Cable — web UI access</p>
                <pre className="text-xs text-emerald-300 overflow-x-auto select-all">{`# Connect your Mac/laptop to the O.MG WiFi access point
# Default SSID: O.MG  · Password: on device label

# Then open the web UI:
open http://mg.lol             # management interface
open http://mg.lol/keylog      # keystroke capture log
open http://mg.lol/payloads    # payload manager

# Download keylog programmatically:
curl http://mg.lol/api/keylog > omg_keylog_$(date +%s).txt`}</pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
