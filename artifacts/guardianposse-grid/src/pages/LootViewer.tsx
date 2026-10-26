/**
 * Guardian Posse™ — Hak5 Loot Viewer
 * Shows loot artifacts ingested from SharkJack, Bash Bunny, and Packet Squirrel.
 * Each artifact carries an AI-generated CMMC/NIST compliance mapping and CRTA tag.
 *
 * Access: global loot and PCAP records require a GP platform superadmin token.
 * The shared machine API key and ordinary Clerk/customer sessions grant no read access.
 *
 * Route: /loot-viewer
 */

import { useState, useEffect, useCallback } from "react";
import { API_BASE } from "@/lib/api";
import {
  Download, Radio, RefreshCw, ShieldAlert,
  Database, AlertTriangle, ChevronDown, ChevronUp, Package,
  Wifi, HardDrive, Cpu, Lock,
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
  /** SHA-256 of all stored file bytes. */
  sha256: string;
  capturedAt: string;
  nodeId?: string;
}

// ── Flag badge ────────────────────────────────────────────────────────────────
const FLAG_COLORS: Record<string, string> = {
  "credential-exposure":         "bg-red-900/40 text-red-300 border-red-700/40",
  "network-map":                 "bg-orange-900/40 text-orange-300 border-orange-700/40",
  "unauthorized-access-attempt": "bg-red-900/40 text-red-300 border-red-700/40",
  "pii-risk":                    "bg-yellow-900/40 text-yellow-300 border-yellow-700/40",
  "configuration-data":          "bg-blue-900/40 text-blue-300 border-blue-700/40",
  "manual-review-required":      "bg-slate-800/60 text-slate-400 border-slate-600/40",
};

function FlagBadge({ flag }: { flag: string }) {
  const cls = FLAG_COLORS[flag] ?? "bg-slate-800/60 text-slate-400 border-slate-600/40";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono border ${cls}`}>
      {flag}
    </span>
  );
}

// ── Artifact card ─────────────────────────────────────────────────────────────
function ArtifactCard({ artifact }: { artifact: LootArtifact }) {
  const [expanded, setExpanded] = useState(false);
  const deviceColor = artifact.device === "BashBunny" ? "rose" :
                      artifact.device === "PacketSquirrel" ? "amber" : "violet";
  return (
    <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/20 overflow-hidden">
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-zinc-900/40 transition-colors text-left"
      >
        <Cpu className={`w-4 h-4 shrink-0 ${deviceColor === "rose" ? "text-rose-400" : deviceColor === "amber" ? "text-amber-400" : "text-violet-400"}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-zinc-200">{artifact.device}</span>
            <span className="text-[10px] font-mono text-zinc-500">node:{artifact.nodeId}</span>
            <span className="text-[10px] font-mono text-zinc-600">{artifact.fileCount} files</span>
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5 truncate">{artifact.summary}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-mono text-zinc-600">
            {new Date(artifact.createdAt).toLocaleDateString()}
          </span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5 text-zinc-600" /> : <ChevronDown className="w-3.5 h-3.5 text-zinc-600" />}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 border-t border-zinc-800/40 pt-3 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {artifact.complianceFlags.map(f => <FlagBadge key={f} flag={f} />)}
          </div>
          {(artifact.cmmc.length > 0 || artifact.nist.length > 0) && (
            <div className="flex gap-6 text-[10px] font-mono">
              {artifact.cmmc.length > 0 && (
                <div>
                  <div className="text-zinc-500 uppercase tracking-widest mb-1">CMMC L2</div>
                  <div className="flex flex-wrap gap-1">
                    {artifact.cmmc.map(c => <span key={c} className="px-1.5 py-0.5 rounded bg-emerald-950/30 border border-emerald-800/30 text-emerald-400">{c}</span>)}
                  </div>
                </div>
              )}
              {artifact.nist.length > 0 && (
                <div>
                  <div className="text-zinc-500 uppercase tracking-widest mb-1">NIST 800-171</div>
                  <div className="flex flex-wrap gap-1">
                    {artifact.nist.map(n => <span key={n} className="px-1.5 py-0.5 rounded bg-blue-950/30 border border-blue-800/30 text-blue-400">{n}</span>)}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-600">
            <Package className="w-3 h-3" />
            <span>{artifact.crtaTag}</span>
            <span className="ml-3 text-zinc-700">{artifact.id}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── PCAP File Row ────────────────────────────────────────────────────────────
// Downloads use the GP platform superadmin token; Clerk sessions and the
// machine API key are intentionally not read credentials for global PCAPs.
function PcapRow({
  pcap,
  getToken,
  onAccessDenied,
}: {
  pcap: PcapFile;
  getToken: () => Promise<string | null>;
  onAccessDenied: (status: 401 | 403) => void;
}) {
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      const token = await getToken();
      const r = await fetch(`${API_BASE}loot/pcap/download/${encodeURIComponent(pcap.filename)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (r.status === 401 || r.status === 403) {
        onAccessDenied(r.status);
        return;
      }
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
          <span className="truncate" title={`Full-file SHA-256: ${pcap.sha256}`}>sha256: {pcap.sha256.slice(0, 12)}…</span>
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
  const [access, setAccess] = useState<"checking" | "superadmin" | "unauthenticated" | "forbidden" | "unavailable">("checking");
  const [artifacts,  setArtifacts]  = useState<LootArtifact[]>([]);
  const [pcaps,      setPcaps]      = useState<PcapFile[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [filter,     setFilter]     = useState<string>("all");
  const getToken = useCallback(async () => localStorage.getItem("platform_token"), []);
  const onAccessDenied = useCallback((status: 401 | 403) => {
    if (status === 401) {
      localStorage.removeItem("platform_token");
      setAccess("unauthenticated");
    } else {
      setAccess("forbidden");
    }
  }, []);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("platform_token");
    if (!token) {
      setAccess("unauthenticated");
      return () => { active = false; };
    }
    fetch(`${API_BASE}platform/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async response => {
        if (!active) return;
        if (response.status === 401) {
          localStorage.removeItem("platform_token");
          setAccess("unauthenticated");
          return;
        }
        if (response.status === 403) {
          setAccess("forbidden");
          return;
        }
        if (!response.ok) {
          setAccess("unavailable");
          return;
        }
        const body = await response.json() as { user?: { role?: string } };
        setAccess(body.user?.role === "superAdmin" ? "superadmin" : "forbidden");
      })
      .catch(() => { if (active) setAccess("unavailable"); });
    return () => { active = false; };
  }, []);

  const fetchAll = useCallback(async () => {
    if (access !== "superadmin") return;
    setLoading(true);
    try {
      const token = await getToken();
      const headers: Record<string, string> = token
        ? { Authorization: `Bearer ${token}` }
        : {};

      const [lootRes, pcapRes] = await Promise.all([
        fetch(`${API_BASE}loot/list`, { headers }),
        fetch(`${API_BASE}loot/pcap/list`, { headers }),
      ]);
      if ([lootRes.status, pcapRes.status].includes(401)) {
        localStorage.removeItem("platform_token");
        setAccess("unauthenticated");
        return;
      }
      if ([lootRes.status, pcapRes.status].includes(403)) {
        setAccess("forbidden");
        return;
      }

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
  }, [access, getToken]);

  useEffect(() => { void fetchAll(); }, [fetchAll]);

  const devices: string[] = ["all", ...Array.from(new Set(artifacts.map((a: LootArtifact) => a.device)))];
  const visible: LootArtifact[] = filter === "all" ? artifacts : artifacts.filter((a: LootArtifact) => a.device === filter);

  // ── Global GP superadmin gate ─────────────────────────────────────────────
  if (access === "checking") {
    return <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center">Checking GP superadmin access…</div>;
  }
  if (access === "unauthenticated") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center">
        <div className="text-center max-w-sm">
          <Lock className="w-10 h-10 text-rose-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">GP superadmin sign-in required</h2>
          <p className="text-zinc-400 text-sm">
            Global loot metadata and PCAP bytes are restricted to GP superadmins. Customer/tenant sessions and the shared machine key do not grant access.
          </p>
          <a href="/platform-login" className="inline-block mt-4 text-rose-300 underline">Sign in to the local Hub</a>
        </div>
      </div>
    );
  }
  if (access === "forbidden") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center">
        <div className="text-center max-w-sm">
          <Lock className="w-10 h-10 text-amber-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">GP superadmin access required</h2>
          <p className="text-zinc-400 text-sm">
            This global evidence view is not customer-owned or tenant-scoped. Only the GP platform superadmin role can access it.
          </p>
        </div>
      </div>
    );
  }
  if (access === "unavailable") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center">
        <div className="text-center max-w-sm">
          <Lock className="w-10 h-10 text-amber-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">Unable to verify GP superadmin access</h2>
          <p className="text-zinc-400 text-sm">The Hub authorization service is unavailable. No global loot or PCAP data was loaded.</p>
        </div>
      </div>
    );
  }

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

        {/* Toolbar */}
        <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/30 p-4 mb-6 flex items-center gap-3 flex-wrap">
          <Wifi className="w-4 h-4 text-zinc-500 shrink-0" />
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest flex-1">
            Session authenticated · refresh to pull latest loot
          </span>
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
          <p className="text-[10px] text-zinc-600 mb-3">
            Hub-local filesystem only; retention and backups are host-managed. Autoscale instance disk is not durable cloud storage.
          </p>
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
              {pcaps.map((p: PcapFile) => (
                <PcapRow key={p.filename} pcap={p} getToken={getToken} onAccessDenied={onAccessDenied} />
              ))}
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
