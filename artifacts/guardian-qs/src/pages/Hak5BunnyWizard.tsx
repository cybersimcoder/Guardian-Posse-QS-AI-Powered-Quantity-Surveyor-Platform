/**
 * Hak5 Bash Bunny Wizard — FAM-BBW  GP-#2385–#2394
 * Compliance-grade USB red-team workflow for authorized platform testing.
 *
 * Tabs:
 *   USB Radar        — LSOA hotplug feed, live device status
 *   Payload Workshop — Template picker, DuckyScript editor, switch wizard
 *   Loot Vault       — Evidence collection viewer, CMMC/NIST auto-tags
 *   Campaigns        — Test campaign manager, CRTA-sealed receipts
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Usb, Wifi, Radio, Server, Cable, Eye, EyeOff, Play, Square,
  ChevronRight, ChevronDown, AlertTriangle, CheckCircle2, Clock,
  Shield, Terminal, FileText, Download, Layers, Zap,
  ArrowRight, RefreshCw, Lock, Unlock, BookOpen, Target,
  ToggleLeft, ToggleRight, Plus, Save, Trash2, Copy,
  Activity, Package,
} from "lucide-react";
import { getApiBase } from "@/lib/api";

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
  preview: string;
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

// ── Switch position wizard states (BBWC) ──────────────────────────────────────
type SwitchState = "idle" | "detected" | "loading" | "ready" | "executing" | "done";

// ── Device icon map ───────────────────────────────────────────────────────────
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

// ─────────────────────────────────────────────────────────────────────────────

export default function Hak5BunnyWizard() {
  const [tab, setTab] = useState<"radar"|"workshop"|"loot"|"campaigns">("radar");
  const [devices, setDevices]     = useState<DeviceSession[]>([]);
  const [templates, setTemplates] = useState<PayloadTemplate[]>([]);
  const [payloads, setPayloads]   = useState<SavedPayload[]>([]);
  const [loot, setLoot]           = useState<LootItem[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState<string|null>(null);

  // Workshop state
  const [selTemplate, setSelTemplate] = useState<string|null>(null);
  const [script, setScript]           = useState("");
  const [payloadName, setPayloadName] = useState("");
  const [payloadSlot, setPayloadSlot] = useState<"payload1"|"payload2">("payload1");
  const [payloadDevice, setPayloadDevice] = useState("bash-bunny");
  const [switchState, setSwitchState] = useState<SwitchState>("idle");
  const [switchLog, setSwitchLog]     = useState<string[]>([]);
  const [selPayload, setSelPayload]   = useState<SavedPayload|null>(null);

  // Loot state
  const [selLoot, setSelLoot]         = useState<number|null>(null);
  const [lootDetail, setLootDetail]   = useState<Record<string,unknown>|null>(null);
  const [selCampaign, setSelCampaign] = useState<number|null>(null);

  // Campaign form
  const [campName, setCampName]   = useState("");
  const [campDesc, setCampDesc]   = useState("");
  const [campScope, setCampScope] = useState("");

  const pollRef = useRef<ReturnType<typeof setInterval>|null>(null);

  // ── Data fetchers ────────────────────────────────────────────────────────────

  const fetchDevices = useCallback(async () => {
    try {
      const r = await fetch(`${API}/hak5-bbw/devices`);
      if (r.ok) setDevices((await r.json()).devices ?? []);
    } catch { /* silent */ }
  }, []);

  const fetchTemplates = useCallback(async () => {
    const r = await fetch(`${API}/hak5-bbw/templates`);
    if (r.ok) setTemplates((await r.json()).templates ?? []);
  }, []);

  const fetchPayloads = useCallback(async () => {
    const r = await fetch(`${API}/hak5-bbw/payloads`);
    if (r.ok) setPayloads((await r.json()).payloads ?? []);
  }, []);

  const fetchLoot = useCallback(async () => {
    const qs = selCampaign ? `?campaign_id=${selCampaign}` : "";
    const r  = await fetch(`${API}/hak5-bbw/loot${qs}`);
    if (r.ok) setLoot((await r.json()).loot ?? []);
  }, [selCampaign]);

  const fetchCampaigns = useCallback(async () => {
    const r = await fetch(`${API}/hak5-bbw/campaigns`);
    if (r.ok) setCampaigns((await r.json()).campaigns ?? []);
  }, []);

  useEffect(() => {
    fetchDevices();
    fetchTemplates();
    fetchPayloads();
    fetchLoot();
    fetchCampaigns();
    // Poll radar every 8s
    pollRef.current = setInterval(fetchDevices, 8000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchDevices, fetchTemplates, fetchPayloads, fetchLoot, fetchCampaigns]);

  useEffect(() => { fetchLoot(); }, [selCampaign, fetchLoot]);

  // ── Template load ────────────────────────────────────────────────────────────

  async function loadTemplate(id: string) {
    setSelTemplate(id);
    const r = await fetch(`${API}/hak5-bbw/templates/${id}`);
    if (r.ok) {
      const { template } = await r.json();
      setScript(template.script);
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: payloadName,
          device: payloadDevice,
          slot: payloadSlot,
          script,
          template_id: selTemplate ?? undefined,
          cmmc_tags: tpl?.cmmc,
          nist_tags: tpl?.nist,
        }),
      });
      if (r.ok) { await fetchPayloads(); setError(null); }
      else setError("Save failed");
    } finally { setLoading(false); }
  }

  // ── Switch wizard (BBWC) ─────────────────────────────────────────────────────

  function advanceSwitch() {
    setSwitchState(s => {
      const next: Record<SwitchState,SwitchState> = {
        idle: "detected", detected: "loading", loading: "ready",
        ready: "executing", executing: "done", done: "idle",
      };
      const n = next[s];
      const msgs: Record<SwitchState,string> = {
        detected: "🔌 Bash Bunny detected in ARMING mode (middle switch position)",
        loading:  `📂 Payload "${payloadName || "selected"}" staged to ${payloadSlot}`,
        ready:    "✅ Payload loaded. Move switch to PAYLOAD position when ready.",
        executing:"⚡ Execution in progress — monitor target for LED changes",
        done:     "🏁 Sequence complete. Retrieve loot from F:\\loot\\ and upload below.",
        idle:     "🔄 Wizard reset",
      };
      setSwitchLog(l => [...l, `[${new Date().toLocaleTimeString()}] ${msgs[n]}`]);
      return n;
    });
  }

  function resetSwitch() {
    setSwitchState("idle");
    setSwitchLog([]);
  }

  // ── Loot detail ──────────────────────────────────────────────────────────────

  async function viewLootItem(id: number) {
    setSelLoot(id);
    const r = await fetch(`${API}/hak5-bbw/loot/${id}`);
    if (r.ok) setLootDetail((await r.json()).item);
  }

  // ── Campaign actions ─────────────────────────────────────────────────────────

  async function createCampaign() {
    if (!campName) return;
    setLoading(true);
    try {
      const r = await fetch(`${API}/hak5-bbw/campaigns`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: campName, description: campDesc, scope: campScope }),
      });
      if (r.ok) { setCampName(""); setCampDesc(""); setCampScope(""); await fetchCampaigns(); }
    } finally { setLoading(false); }
  }

  async function closeCampaign(id: number) {
    const r = await fetch(`${API}/hak5-bbw/campaigns/${id}/close`, { method: "POST" });
    if (r.ok) await fetchCampaigns();
  }

  // ── Copy script ──────────────────────────────────────────────────────────────
  function copyScript() { navigator.clipboard.writeText(script); }

  // ── Render ───────────────────────────────────────────────────────────────────

  const armingDevice = devices.find(d => d.mode === "arming" && !d.closed_at);

  const TABS = [
    { id: "radar",     label: "USB Radar",        icon: Activity },
    { id: "workshop",  label: "Payload Workshop",  icon: Terminal },
    { id: "loot",      label: "Loot Vault",        icon: FileText },
    { id: "campaigns", label: "Campaigns",         icon: Target },
  ] as const;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <div className="border-b border-slate-800 bg-slate-900/80 px-6 py-4">
        <div className="flex items-center gap-3">
          <Usb className="w-6 h-6 text-emerald-400" />
          <div>
            <h1 className="text-lg font-bold text-white">Bash Bunny Wizard</h1>
            <p className="text-xs text-slate-400">GP-#2385–#2394 · FAM-BBW · Authorized compliance testing only</p>
          </div>
          {armingDevice && (
            <div className="ml-auto flex items-center gap-2 bg-emerald-500/15 border border-emerald-500/40 rounded-lg px-3 py-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-sm font-medium text-emerald-300">Bash Bunny in ARMING mode</span>
              <span className="text-xs text-emerald-500">{armingDevice.hostname ?? "local"}</span>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mt-3">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                tab === t.id
                  ? "bg-emerald-600/20 text-emerald-300 border border-emerald-500/30"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              }`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-6">
        {error && (
          <div className="mb-4 flex items-center gap-2 bg-red-500/15 border border-red-500/30 rounded-lg px-4 py-3 text-red-300 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
            <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-300">✕</button>
          </div>
        )}

        {/* ── USB RADAR ─────────────────────────────────────────────────── */}
        {tab === "radar" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Live Device Feed</h2>
              <button onClick={fetchDevices} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200">
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>

            {/* LSOA agent curl snippet */}
            <div className="bg-slate-900 border border-slate-700 rounded-lg p-4">
              <p className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">LSOA Agent USB Reporter — add to your hotplug script</p>
              <pre className="text-xs text-emerald-300 overflow-x-auto whitespace-pre-wrap">{`# On Linux (udev rule or manual):
curl -sX POST \\
  -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"vid":"f000","pid":"ff00","hostname":"'$(hostname)'","os":"linux","event":"attach"}' \\
  https://$GP_HUB/hak5-bbw/usb-report

# On macOS (IOKit watcher):
system_profiler SPUSBDataType -json | python3 gp-usb-watcher.py --report`}</pre>
            </div>

            {/* Device list */}
            <div className="space-y-2">
              {devices.length === 0 && (
                <div className="text-center text-slate-500 py-12 text-sm">
                  No USB devices reported yet. Start the LSOA agent USB watcher or use the curl snippet above.
                </div>
              )}
              {devices.map(d => {
                const Icon = DEVICE_ICONS[d.device] ?? Package;
                const color = DEVICE_COLORS[d.device] ?? "text-slate-400";
                return (
                  <div key={d.id} className={`flex items-center gap-4 border rounded-lg px-4 py-3 transition-colors ${
                    d.mode === "arming" && !d.closed_at
                      ? "bg-emerald-500/10 border-emerald-500/40"
                      : d.closed_at
                      ? "bg-slate-900/40 border-slate-800 opacity-60"
                      : "bg-slate-900 border-slate-700"
                  }`}>
                    <Icon className={`w-5 h-5 ${color}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-white capitalize">{d.device.replace("-"," ")}</span>
                        <span className={`text-xs px-2 py-0.5 rounded border font-mono ${
                          d.mode === "arming" ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" :
                          "bg-slate-800 text-slate-400 border-slate-700"
                        }`}>{d.mode}</span>
                        {d.closed_at && <span className="text-xs text-slate-500">disconnected</span>}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 font-mono">
                        VID:{d.vid} PID:{d.pid}
                        {d.hostname && ` · ${d.hostname}`}
                        {d.os && ` (${d.os})`}
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 text-right">
                      {new Date(d.reported_at).toLocaleTimeString()}
                    </div>
                    {d.mode === "arming" && !d.closed_at && (
                      <button
                        onClick={() => { setTab("workshop"); setSwitchState("detected"); setSwitchLog([`[${new Date().toLocaleTimeString()}] 🔌 Bash Bunny detected on ${d.hostname ?? "local"}`]); }}
                        className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-3 py-1.5 rounded-md font-medium"
                      >
                        <Terminal className="w-3 h-3" /> Open Wizard
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Device guide */}
            <div className="grid grid-cols-3 gap-3 mt-4">
              {[
                { device:"bash-bunny", icon: Usb,      color:"emerald", modes:["arming (middle)","hid","hid+storage","ecm_ethernet"] },
                { device:"omg-cable",  icon: Cable,     color:"violet",  modes:["implant","charging"] },
                { device:"shark-jack", icon: Activity,  color:"orange",  modes:["attack","passive"] },
              ].map(g => (
                <div key={g.device} className="bg-slate-900 border border-slate-800 rounded-lg p-3">
                  <div className={`flex items-center gap-2 mb-2 text-${g.color}-400`}>
                    <g.icon className="w-4 h-4" />
                    <span className="text-sm font-medium capitalize">{g.device.replace("-"," ")}</span>
                  </div>
                  <ul className="space-y-1">
                    {g.modes.map(m => (
                      <li key={m} className="text-xs text-slate-500 font-mono">{m}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── PAYLOAD WORKSHOP ──────────────────────────────────────────── */}
        {tab === "workshop" && (
          <div className="space-y-5">
            {/* Switch Position Wizard (BBWC) */}
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">
                Switch Position Wizard (BBWC)
              </h2>

              {/* State machine steps */}
              <div className="flex items-center gap-1 mb-4 overflow-x-auto pb-1">
                {(["idle","detected","loading","ready","executing","done"] as SwitchState[]).map((s, i, arr) => (
                  <div key={s} className="flex items-center gap-1 shrink-0">
                    <div className={`px-2 py-1 rounded text-xs font-medium border ${
                      switchState === s
                        ? "bg-emerald-600/30 border-emerald-500/60 text-emerald-300"
                        : arr.indexOf(switchState) > i
                        ? "bg-slate-800 border-slate-600 text-slate-400 opacity-60"
                        : "bg-slate-900 border-slate-700 text-slate-600"
                    }`}>
                      {s.charAt(0).toUpperCase()+s.slice(1)}
                    </div>
                    {i < arr.length - 1 && <ArrowRight className="w-3 h-3 text-slate-700 shrink-0" />}
                  </div>
                ))}
              </div>

              {/* Current state instruction */}
              <div className={`rounded-lg p-4 mb-3 border ${
                switchState === "ready" ? "bg-amber-500/10 border-amber-500/40" :
                switchState === "executing" ? "bg-blue-500/10 border-blue-500/40" :
                switchState === "done" ? "bg-emerald-500/10 border-emerald-500/40" :
                "bg-slate-800 border-slate-700"
              }`}>
                <p className={`text-sm font-medium ${
                  switchState === "ready" ? "text-amber-300" :
                  switchState === "executing" ? "text-blue-300" :
                  switchState === "done" ? "text-emerald-300" :
                  "text-slate-300"
                }`}>
                  {switchState === "idle"      && "→ Plug Bash Bunny in MIDDLE (arming) position, then click Advance"}
                  {switchState === "detected"  && "→ Device detected in arming mode. Select a payload below, then click Advance to stage it."}
                  {switchState === "loading"   && "→ Copy the script to payload.txt on the Bash Bunny (F:\\payloads\\switch1\\payload.txt), then click Advance."}
                  {switchState === "ready"     && "⚠ PAYLOAD LOADED. Move the switch to POSITION 1 or 2 when ready to execute. Click Advance when switch is moved."}
                  {switchState === "executing" && "⚡ Payload executing. Watch the target machine and LED color on the Bunny (CYAN = running, GREEN = success, RED = error)."}
                  {switchState === "done"      && "✅ Done! Retrieve loot from F:\\loot\\ on the Bash Bunny drive, then upload to Loot Vault below."}
                </p>
              </div>

              {/* Wizard log */}
              {switchLog.length > 0 && (
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 mb-3 max-h-28 overflow-y-auto font-mono text-xs text-slate-400 space-y-1">
                  {switchLog.map((l,i) => <div key={i}>{l}</div>)}
                </div>
              )}

              <div className="flex gap-2">
                {switchState !== "idle" && (
                  <button onClick={resetSwitch}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 border border-slate-700 rounded-md">
                    <Square className="w-3 h-3" /> Reset
                  </button>
                )}
                <button onClick={advanceSwitch}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium text-white ${
                    switchState === "done" ? "bg-slate-600 hover:bg-slate-500" :
                    switchState === "ready" ? "bg-amber-600 hover:bg-amber-500 animate-pulse" :
                    "bg-emerald-600 hover:bg-emerald-500"
                  }`}>
                  {switchState === "done" ? <><RefreshCw className="w-4 h-4" /> Reset Wizard</> :
                   switchState === "ready" ? <><Zap className="w-4 h-4" /> Move Switch Now</> :
                   <><ChevronRight className="w-4 h-4" /> Advance</>}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Template picker */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Payload Templates (BBWB)</h3>
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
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
                        }`}>{t.device.replace("-"," ")}</span>
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2">{t.description}</p>
                      {t.cmmc.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {t.cmmc.map(c => (
                            <span key={c} className="text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1 rounded font-mono">{c}</span>
                          ))}
                        </div>
                      )}
                    </button>
                  ))}
                  {/* Saved payloads */}
                  {payloads.length > 0 && (
                    <>
                      <div className="text-xs text-slate-600 uppercase tracking-wider pt-2 pb-1">Saved Payloads</div>
                      {payloads.map(p => (
                        <button
                          key={p.id}
                          onClick={() => { setSelPayload(p); setScript(p.script); setPayloadName(p.name); setPayloadDevice(p.device); setPayloadSlot(p.slot as "payload1"|"payload2"); }}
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
                  <div className="flex gap-1">
                    <button onClick={copyScript} className="p-1.5 rounded text-slate-500 hover:text-slate-300 hover:bg-slate-800" title="Copy">
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Payload meta */}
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
                      <option value="payload1">Payload 1</option>
                      <option value="payload2">Payload 2</option>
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
                  placeholder="Select a template or write your own DuckyScript / BunnyScript payload…"
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-emerald-300 font-mono placeholder-slate-700 focus:outline-none focus:border-emerald-700 resize-none min-h-48"
                  spellCheck={false}
                />

                <div className="flex gap-2">
                  <button onClick={savePayload} disabled={loading || !payloadName || !script}
                    className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white px-3 py-1.5 rounded-md text-xs font-medium">
                    <Save className="w-3.5 h-3.5" />
                    {loading ? "Saving…" : "Save Payload"}
                  </button>
                  <button onClick={() => { setScript(""); setPayloadName(""); setSelTemplate(null); setSelPayload(null); }}
                    className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 border border-slate-700 px-3 py-1.5 rounded-md text-xs">
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                </div>
              </div>
            </div>

            {/* GP Writing bridge notice */}
            <div className="bg-violet-500/10 border border-violet-500/30 rounded-lg px-4 py-3 flex items-start gap-3">
              <BookOpen className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-violet-300">GP Writing Payload Composer (BBWF)</p>
                <p className="text-xs text-violet-400 mt-0.5">
                  Describe what you want the payload to do in plain English, and the GP Writing bridge will draft the BunnyScript for you.
                  Go to the GP Writing page → select "BunnyScript Payload" template → paste the generated script here.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── LOOT VAULT ───────────────────────────────────────────────────── */}
        {tab === "loot" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Loot Vault (BBWD/BBWE)</h2>
              <div className="flex gap-2">
                <select
                  value={selCampaign ?? ""}
                  onChange={e => setSelCampaign(e.target.value ? parseInt(e.target.value,10) : null)}
                  className="bg-slate-800 border border-slate-700 rounded-md px-2 py-1.5 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="">All campaigns</option>
                  {campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <button onClick={fetchLoot} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 border border-slate-700 px-2 py-1.5 rounded-md">
                  <RefreshCw className="w-3 h-3" /> Refresh
                </button>
              </div>
            </div>

            {/* Upload loot hint */}
            <div className="bg-slate-900 border border-slate-700 rounded-lg p-4">
              <p className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">Upload loot from Bash Bunny (LSOA agent or manual curl)</p>
              <pre className="text-xs text-amber-300 overflow-x-auto whitespace-pre-wrap">{`# From your LSOA agent after syncing the loot folder:
curl -sX POST \\
  -H "Authorization: Bearer $PENTEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "filename": "compliance_recon_20260815.json",
    "content": "'$(cat loot/compliance_recon_*.json | base64)'",
    "loot_class": "patch-audit",
    "campaign_id": 1
  }' \\
  https://$GP_HUB/hak5-bbw/loot`}</pre>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Loot list */}
              <div className="space-y-2">
                {loot.length === 0 && (
                  <div className="text-center text-slate-500 py-8 text-sm">
                    No loot collected yet. Run a payload and upload results.
                  </div>
                )}
                {loot.map(item => (
                  <button
                    key={item.id}
                    onClick={() => viewLootItem(item.id)}
                    className={`w-full text-left border rounded-lg px-4 py-3 transition-colors ${
                      selLoot === item.id
                        ? "bg-amber-500/10 border-amber-500/40"
                        : "bg-slate-900 border-slate-800 hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <FileText className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-sm font-medium text-slate-200 font-mono">{item.filename}</span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {item.loot_class && (
                        <span className="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 rounded">{item.loot_class}</span>
                      )}
                      {(item.cmmc_tags ?? []).map(c => (
                        <span key={c} className="text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1 rounded font-mono">{c}</span>
                      ))}
                    </div>
                    <div className="text-xs text-slate-600 mt-1.5 font-mono">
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
                      <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider font-mono">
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
                        className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
                      >
                        <Download className="w-3 h-3" /> Download
                      </button>
                    </div>
                    {/* CMMC/NIST evidence tags */}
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
                    <pre className="text-xs text-slate-300 font-mono bg-slate-950 border border-slate-800 rounded-lg p-3 overflow-auto max-h-96 whitespace-pre-wrap">
                      {(lootDetail as {content:string}).content}
                    </pre>
                    <p className="text-xs text-slate-600 mt-2 font-mono">SHA-256: {(lootDetail as {sha256:string}).sha256}</p>
                  </>
                ) : (
                  <div className="text-center text-slate-600 py-12 text-sm">
                    Select a loot item to view its contents
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── CAMPAIGNS ────────────────────────────────────────────────────── */}
        {tab === "campaigns" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {/* New campaign form */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">New Test Campaign (BBWI)</h3>
                <input
                  value={campName}
                  onChange={e => setCampName(e.target.value)}
                  placeholder="Campaign name (e.g. CMMC-L2 USB Controls Test)"
                  className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                />
                <textarea
                  value={campDesc}
                  onChange={e => setCampDesc(e.target.value)}
                  placeholder="Description / objective"
                  rows={2}
                  className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500 resize-none"
                />
                <input
                  value={campScope}
                  onChange={e => setCampScope(e.target.value)}
                  placeholder="Scope (e.g. HQ workstations, authorized hosts only)"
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
                {campaigns.length === 0 && (
                  <div className="text-center text-slate-500 py-12 text-sm">No campaigns yet.</div>
                )}
                {campaigns.map(c => (
                  <div key={c.id} className={`border rounded-lg px-4 py-3 ${
                    c.status === "active"
                      ? "bg-slate-900 border-slate-700"
                      : "bg-slate-900/40 border-slate-800 opacity-70"
                  }`}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`w-2 h-2 rounded-full ${c.status === "active" ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
                      <span className="font-medium text-slate-200">{c.name}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded border ${
                        c.status === "active"
                          ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                          : "bg-slate-800 text-slate-500 border-slate-700"
                      }`}>{c.status}</span>
                    </div>
                    {c.scope && <p className="text-xs text-slate-500 mb-1">{c.scope}</p>}
                    <div className="flex items-center gap-3 mt-2">
                      <span className="text-xs text-slate-500">{c.loot_count} loot items</span>
                      <span className="text-xs text-slate-600">{new Date(c.created_at).toLocaleDateString()}</span>
                      {c.crta_tag && (
                        <span className="text-xs font-mono text-emerald-600">BBWQ-CR:{c.crta_tag.slice(0,12)}…</span>
                      )}
                    </div>
                    {c.status === "active" && (
                      <button
                        onClick={() => closeCampaign(c.id)}
                        className="mt-2 flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 border border-amber-500/30 px-2 py-1 rounded"
                      >
                        <Lock className="w-3 h-3" /> Close & Seal (BBWQ-CR)
                      </button>
                    )}
                    {c.crta_tag && (
                      <div className="mt-2 text-xs font-mono text-slate-600 bg-slate-950 rounded px-2 py-1 break-all">
                        CRTA: {c.crta_tag}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Compliance summary */}
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">CMMC/NIST Coverage Summary (BBWE)</h3>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id:"PE.L1-3.10.1", label:"Physical access",   cat:"PE" },
                  { id:"AC.L2-3.1.18", label:"USB controls",      cat:"AC" },
                  { id:"IA.L1-3.5.1",  label:"Credential audit",  cat:"IA" },
                  { id:"CM.L2-3.4.1",  label:"SW inventory",      cat:"CM" },
                  { id:"SI.L1-3.14.1", label:"Patch baseline",    cat:"SI" },
                  { id:"SC.L1-3.13.1", label:"Firewall state",    cat:"SC" },
                  { id:"CM.L2-3.4.6",  label:"Autorun gate",      cat:"CM" },
                  { id:"SC.L2-3.13.8", label:"Network exposure",  cat:"SC" },
                ].map(ctrl => {
                  const covered = loot.some(l => (l.cmmc_tags ?? []).includes(ctrl.id));
                  return (
                    <div key={ctrl.id} className={`rounded-lg px-3 py-2 border ${
                      covered ? "bg-emerald-500/10 border-emerald-500/30" : "bg-slate-800 border-slate-700"
                    }`}>
                      <div className={`text-xs font-mono font-medium ${covered ? "text-emerald-300" : "text-slate-500"}`}>{ctrl.id}</div>
                      <div className={`text-xs mt-0.5 ${covered ? "text-emerald-400" : "text-slate-600"}`}>{ctrl.label}</div>
                      {covered && <CheckCircle2 className="w-3 h-3 text-emerald-400 mt-1" />}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
