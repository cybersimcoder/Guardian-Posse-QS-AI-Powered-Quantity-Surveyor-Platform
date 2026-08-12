/**
 * Guardian Posse™ — Hak5 Loot Viewer
 * Shows loot artifacts ingested from SharkJack, Bash Bunny, and Packet Squirrel.
 * Each artifact carries an AI-generated CMMC/NIST compliance mapping and CRTA tag.
 *
 * Route: /loot-viewer
 */

import { useState, useEffect, useCallback } from "react";
import { API_BASE } from "@/lib/api";
import {
  Download, Radio, RefreshCw, ShieldAlert, FileSearch,
  Database, AlertTriangle, ChevronDown, ChevronUp, Package,
  Wifi, HardDrive, Cpu,
} from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────
interface LootArtifact {
  id: string;
  timestamp: string;
  device: string;
  fileCount: number;
  nodeId: string;
  summary: string;
  complianceFlags: string[];
  cmmc: string[];
  nist: string[];
  crtaTag: string;
  createdAt: string;
}

interface PcapFile {
  filename: string;
  sizeBytes: number;
  sha256: string;
  capturedAt: string;
  nodeId?: string;
}

// ── Device icon mapping ──────────────────────────────────────────────────────
function DeviceIcon({ device }: { device: string }) {
  const d = device.toLowerCase();
  if (d.includes("sharkjack"))     return <Wifi className="w-4 h-4 text-rose-400" />;
  if (d.includes("bunny"))         return <Cpu className="w-4 h-4 text-violet-400" />;
  if (d.includes("squirrel"))      return <HardDrive className="w-4 h-4 text-amber-400" />;
  if (d.includes("pineapple"))     return <Radio className="w-4 h-4 text-orange-400" />;
  return <Package className="w-4 h-4 text-zinc-400" />;
}

function deviceColor(device: string): string {
  const d = device.toLowerCase();
  if (d.includes("sharkjack")) return "rose";
  if (d.includes("bunny"))     return "violet";
  if (d.includes("squirrel"))  return "amber";
  if (d.includes("pineapple")) return "orange";
  return "zinc";
}

const FLAG_STYLES: Record<string, string> = {
  "credential-exposure":       "bg-red-950/30 border-red-800/40 text-red-400",
  "network-map":               "bg-amber-950/30 border-amber-800/40 text-amber-400",
  "unauthorized-access-attempt": "bg-rose-950/30 border-rose-800/40 text-rose-400",
  "pii-risk":                  "bg-purple-950/30 border-purple-800/40 text-purple-400",
  "configuration-data":        "bg-blue-950/30 border-blue-800/40 text-blue-400",
  "manual-review-required":    "bg-zinc-900/60 border-zinc-700/40 text-zinc-400",
};

// ── Loot Artifact Card ───────────────────────────────────────────────────────
function ArtifactCard({ artifact }: { artifact: LootArtifact }) {
  const [expanded, setExpanded] = useState(false);
  const color = deviceColor(artifact.device);

  return (
    <div
      className={`rounded-xl border bg-zinc-950/60 transition-all ${
        color === "rose"   ? "border-rose-900/40" :
        color === "violet" ? "border-violet-900/40" :
        color === "amber"  ? "border-amber-900/40" :
        "border-zinc-800/50"
      }`}
    >
      {/* Header row */}
      <div className="p-4 flex items-start gap-3">
        <div className={`mt-0.5 p-1.5 rounded-lg ${
          color === "rose"   ? "bg-rose-950/40" :
          color === "violet" ? "bg-violet-950/40" :
          color === "amber"  ? "bg-amber-950/40" :
          "bg-zinc-900/60"
        }`}>
          <DeviceIcon device={artifact.device} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className={`text-xs font-bold font-mono uppercase tracking-wide ${
              color === "rose"   ? "text-rose-300" :
              color === "violet" ? "text-violet-300" :
              color === "amber"  ? "text-amber-300" :
              "text-zinc-200"
            }`}>
              {artifact.device}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-700/40 bg-zinc-900/40 text-zinc-500">
              {artifact.fileCount} file{artifact.fileCount !== 1 ? "s" : ""}
            </span>
            <span className="text-[10px] font-mono text-zinc-600 ml-auto">
              {new Date(artifact.createdAt).toLocaleString()}
            </span>
          </div>

          <p className="text-sm text-zinc-300 mb-2 leading-relaxed">{artifact.summary}</p>

          {/* Compliance flags */}
          {artifact.complianceFlags.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-2">
              {artifact.complianceFlags.map(f => (
                <span key={f}
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${FLAG_STYLES[f] ?? "bg-zinc-900/40 border-zinc-700/40 text-zinc-400"}`}>
                  {f}
                </span>
              ))}
            </div>
          )}

          {/* CMMC/NIST chips */}
          {(artifact.cmmc.length > 0 || artifact.nist.length > 0) && (
            <div className="flex flex-wrap gap-1">
              {artifact.cmmc.map(c => (
                <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-cyan-800/30 bg-cyan-950/20 text-cyan-400/80">
                  CMMC {c}
                </span>
              ))}
              {artifact.nist.map(n => (
                <span key={n} className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-blue-800/30 bg-blue-950/20 text-blue-400/80">
                  NIST {n}
                </span>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={() => setExpanded((prev: boolean) => !prev)}
          className="text-zinc-600 hover:text-zinc-300 transition-colors shrink-0"
        >
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Expanded: CRTA tag + metadata */}
      {expanded && (
        <div className="border-t border-zinc-800/40 px-4 py-3 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">CRTA Tag</span>
            <code className="text-[10px] font-mono text-emerald-400 bg-emerald-950/20 px-2 py-0.5 rounded border border-emerald-800/30">
              {artifact.crtaTag}
            </code>
          </div>
          <div className="flex items-center gap-4 text-[10px] font-mono text-zinc-600">
            <span>Node: {artifact.nodeId}</span>
            <span>ID: {artifact.id}</span>
            <span>Captured: {new Date(artifact.timestamp).toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── PCAP File Row ────────────────────────────────────────────────────────────
function PcapRow({ pcap, apiKey }: { pcap: PcapFile; apiKey: string }) {
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      const r = await fetch(`${API_BASE}loot/pcap/download/${encodeURIComponent(pcap.filename)}`, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = pcap.filename;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(`Download failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setDownloading(false);
    }
  };

  const fmt = (b: number) => b > 1e6 ? `${(b/1e6).toFixed(1)} MB` : `${(b/1024).toFixed(0)} KB`;

  return (
    <div className="flex items-center gap-3 rounded-lg border border-zinc-800/40 bg-zinc-900/20 px-3 py-2.5 hover:bg-zinc-900/40 transition-colors">
      <HardDrive className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-mono text-zinc-200 truncate">{pcap.filename}</div>
        <div className="text-[10px] font-mono text-zinc-500 flex gap-3 mt-0.5">
          <span>{fmt(pcap.sizeBytes)}</span>
          {pcap.nodeId && <span>node: {pcap.nodeId}</span>}
          <span className="truncate">sha256: {pcap.sha256.slice(0, 12)}…</span>
        </div>
      </div>
      <span className="text-[10px] font-mono text-zinc-600 shrink-0">
        {new Date(pcap.capturedAt).toLocaleTimeString()}
      </span>
      <button
        onClick={() => void download()}
        disabled={downloading}
        className="flex items-center gap-1 px-2 py-1 rounded border border-amber-800/40 bg-amber-950/20 text-amber-400 text-[10px] font-mono hover:bg-amber-950/40 transition-colors disabled:opacity-50"
      >
        <Download className="w-3 h-3" />
        {downloading ? "…" : ".pcap"}
      </button>
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────
export default function LootViewer() {
  const [artifacts,  setArtifacts]  = useState<LootArtifact[]>([]);
  const [pcaps,      setPcaps]      = useState<PcapFile[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [apiKey,     setApiKey]     = useState(() => localStorage.getItem("loot_api_key") ?? "");
  const [keyInput,   setKeyInput]   = useState(apiKey);
  const [filter,     setFilter]     = useState<string>("all");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = apiKey
        ? { Authorization: `Bearer ${apiKey}` }
        : {};

      const [lootRes, pcapRes] = await Promise.all([
        fetch(`${API_BASE}loot/list`, { headers }),
        fetch(`${API_BASE}loot/pcap/list`, { headers }),
      ]);

      if (lootRes.ok) {
        const d = await lootRes.json() as { artifacts?: LootArtifact[] };
        setArtifacts(d.artifacts ?? []);
      }
      if (pcapRes.ok) {
        const d = await pcapRes.json() as { pcaps?: PcapFile[] };
        setPcaps(d.pcaps ?? []);
      }
      setLastUpdate(new Date().toLocaleTimeString());
    } catch { /* network not reachable */ }
    finally { setLoading(false); }
  }, [apiKey]);

  useEffect(() => { void fetchAll(); }, [fetchAll]);

  const saveKey = () => {
    localStorage.setItem("loot_api_key", keyInput);
    setApiKey(keyInput);
  };

  const devices: string[] = ["all", ...Array.from(new Set(artifacts.map((a: LootArtifact) => a.device)))];
  const visible: LootArtifact[] = filter === "all" ? artifacts : artifacts.filter((a: LootArtifact) => a.device === filter);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pt-6 pb-24">
      <div className="max-w-4xl mx-auto px-6">

        {/* Header */}
        <div className="mb-8">
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-rose-400 mb-2">
            HKAT-CR · LOOT-CR · PCAP-CR
          </div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
            <ShieldAlert className="w-7 h-7 text-rose-500" />
            Hak5 Loot Viewer
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5">
            CMMC-mapped loot from SharkJack, Bash Bunny, and Packet Squirrel — every artifact CRTA-chained.
          </p>
        </div>

        {/* API key bar */}
        <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/30 p-4 mb-6 flex items-center gap-3 flex-wrap">
          <FileSearch className="w-4 h-4 text-zinc-500 shrink-0" />
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">API Key</span>
          <input
            type="password"
            value={keyInput}
            onInput={e => setKeyInput((e.target as HTMLInputElement).value)}
            placeholder="KOJIE_API_KEY (from .env.offline)"
            className="flex-1 min-w-48 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-rose-600"
          />
          <button onClick={saveKey}
            className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold transition-colors">
            Apply
          </button>
          <button onClick={() => void fetchAll()} disabled={loading}
            className={`p-1.5 rounded-lg border border-zinc-700 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors ${loading ? "animate-spin" : ""}`}>
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {lastUpdate && (
            <span className="text-[10px] font-mono text-zinc-600">updated {lastUpdate}</span>
          )}
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: "Loot Artifacts", value: artifacts.length, color: "rose" },
            { label: "PCAP Files",     value: pcaps.length,     color: "amber" },
            { label: "Devices Seen",   value: devices.length - 1, color: "violet" },
          ].map(s => (
            <div key={s.label} className={`rounded-xl border p-4 text-center ${
              s.color === "rose"   ? "border-rose-900/40 bg-rose-950/10" :
              s.color === "amber"  ? "border-amber-900/40 bg-amber-950/10" :
              "border-violet-900/40 bg-violet-950/10"
            }`}>
              <div className={`text-2xl font-bold font-mono ${
                s.color === "rose" ? "text-rose-300" : s.color === "amber" ? "text-amber-300" : "text-violet-300"
              }`}>{s.value}</div>
              <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Device filter tabs */}
        {devices.length > 1 && (
          <div className="flex gap-2 flex-wrap mb-5">
            {devices.map((d: string) => (
              <button key={d}
                onClick={() => setFilter(d)}
                className={`px-3 py-1.5 rounded-lg border text-[10px] font-mono uppercase tracking-widest transition-colors ${
                  filter === d
                    ? "border-rose-600/60 bg-rose-700/20 text-rose-300"
                    : "border-zinc-800/50 bg-zinc-900/20 text-zinc-500 hover:text-zinc-300"
                }`}>
                {d}
              </button>
            ))}
          </div>
        )}

        {/* Loot artifacts */}
        <section className="mb-8">
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 mb-3 flex items-center gap-1.5">
            <Database className="w-3 h-3" /> Loot Artifacts
            <span className="ml-auto">{visible.length} shown</span>
          </div>
          {visible.length === 0 ? (
            <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/20 py-16 text-center">
              <Radio className="w-8 h-8 text-zinc-700 mx-auto mb-3" />
              <p className="text-zinc-500 text-sm">No loot ingested yet</p>
              <p className="text-zinc-700 text-[11px] mt-1 leading-relaxed max-w-sm mx-auto">
                Plug a Bash Bunny or Packet Squirrel into the Pi2 node, then run:<br />
                <code className="font-mono text-zinc-500">bash scripts/offline/loot-sync.sh</code>
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visible.map((a: LootArtifact) => <ArtifactCard key={a.id} artifact={a} />)}
            </div>
          )}
        </section>

        {/* PCAP downloads */}
        <section>
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 mb-3 flex items-center gap-1.5">
            <HardDrive className="w-3 h-3 text-amber-400" />
            <span className="text-amber-400">PCAP Files</span>
            <span className="text-zinc-500">— captured by Pi2 field agent</span>
            <span className="ml-auto">{pcaps.length} files</span>
          </div>
          {pcaps.length === 0 ? (
            <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/20 py-10 text-center">
              <HardDrive className="w-7 h-7 text-zinc-700 mx-auto mb-2" />
              <p className="text-zinc-500 text-sm">No PCAP files on Hub yet</p>
              <p className="text-zinc-700 text-[11px] mt-1">
                Run <code className="font-mono">pcap_start</code> from SpiderClaw C2 dispatch, or plug in a Packet Squirrel and run loot-sync.sh
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {pcaps.map((p: PcapFile) => <PcapRow key={p.filename} pcap={p} apiKey={apiKey} />)}
            </div>
          )}
        </section>

        {/* Usage tip */}
        <div className="mt-8 flex items-start gap-2 bg-zinc-900/30 border border-zinc-800/40 rounded-xl px-4 py-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            <strong className="text-zinc-300">Demo tip:</strong> Plug the Bash Bunny (switch 3) or Packet Squirrel (Arming Mode) into the Pi2 USB port, then SSH into the Pi2 and run{" "}
            <code className="font-mono text-rose-400/80 text-[10px]">bash /opt/gp-pentest-pi/loot-sync.sh</code>.
            LOOT-CR receipt appears here within seconds. For SharkJack, flip to Arming Mode first — loot-sync.sh SSHs in automatically.
          </p>
        </div>
      </div>
    </div>
  );
}
