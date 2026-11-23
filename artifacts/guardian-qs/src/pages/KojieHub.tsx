/**
 * KOJIE HUB — Personal Command Center
 * Gated to James "Kojie" Collins' three email addresses only.
 * PCM^RTOS + Nucleus + GP_RTOS + SpiderClaw + Automations + Secure Comms
 */

import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { FullHubInstallFlow } from "@/components/FullHubInstallFlow";
import { InstallationStart } from "@/components/InstallationStart";
import { GridPiBridge } from "@/components/GridPiBridge";
import { resolveHubUrl } from "@/lib/hubUrl";
import { useState, useEffect, useCallback } from "react";
import { useLocation, Link } from "wouter";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
// NOTE: Do NOT import useClerk/useUser from @clerk/react directly in page
// components — those hooks throw on the Pi (no ClerkProvider). Use useAuth()
// from @/lib/authContext instead, which is always safe.
import {
  Cpu, Radio, ShieldCheck, Zap, Terminal, Download, RefreshCw,
  CheckCircle2, ExternalLink, Mail,
  Wifi, Globe, Lock, Activity, ChevronRight, Copy, Check,
  Send, FlaskConical, FileCode2, Layers, Network, Key, Star,
  GitMerge, AlertTriangle, WifiOff, ArrowLeftRight,
  BookOpen, Atom, Thermometer, Droplets, Gauge, ShieldAlert,
  Monitor, Laptop, HardDrive, Server as ServerIcon,
  Heart, Plane, BrainCircuit, Search, X as XIcon, ScanLine,
  Target, Usb, Play, Settings, Hash, Clock,
} from "lucide-react";
import { useAuth, isOfflineMode } from "@/lib/authContext";
import { LocalHubFleetView } from "@/components/LocalHubFleetView";
import { NucleusOperatorTelemetry } from "@/components/NucleusOperatorTelemetry";
import { isSuperAdminEmail } from "@workspace/admin-emails";
import { getApiBase, apiHeaders } from "@/lib/api";
import FleetDeployTab from "@/components/FleetDeployTab";
import { VerigateOperationalEvidencePanel } from "@/components/VerigateOperationalEvidencePanel";
import { HubDemoProfileNote } from "@/components/HubDemoProfileNote";
import { EdgePresencePanel } from "@/components/EdgePresencePanel";
import { GlobalFleetPanel } from "@/components/GlobalFleetPanel";
import { GovernanceFlowModal } from "@/components/GovernanceFlowModal";
import { Trefoil } from "@workspace/brand-tokens/Trefoil";

const KOJIE_EMAILS = new Set([
  "cpweaeo@gmail.com",
  "kojie@kojie.works",
  "kojie@guardianposse.com",
  "travis@guardianposse.com",
]);

const API = getApiBase();

// ── Small helpers ──────────────────────────────────────────────────────────────

function StatusDot({ ok, loading }: { ok?: boolean; loading?: boolean }) {
  if (loading) return <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />;
  if (ok === true)  return <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400" />;
  if (ok === false) return <span className="inline-block w-2.5 h-2.5 rounded-full bg-rose-500" />;
  return <span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-600" />;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <button onClick={copy} className="p-1.5 rounded hover:bg-white/10 transition-colors text-slate-400 hover:text-slate-200">
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

// ── Authenticated install-script helpers ───────────────────────────────────────
// The /api/kojie/pi/script endpoint requires auth. These helpers generate a
// 30-minute signed URL (via the signed-url endpoint) so curl commands and
// download links work on a headless Pi without a browser session.

async function fetchSignedInstallUrl(
  target: string,
  getApiToken: () => Promise<string | null>,
): Promise<string> {
  const token = await getApiToken();
  if (!token) throw new Error("Could not verify the current signed-in session. Sign in again and retry.");
  const r = await fetch(
    `${API}/api/kojie/pi/script/signed-url?target=${encodeURIComponent(target)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!r.ok) {
    const d = await r.json().catch(() => null) as { error?: string } | null;
    throw new Error(d?.error ?? "Failed to generate install token");
  }
  const d = await r.json() as { scriptUrl: string };
  return d.scriptUrl;
}

// POSIX single-quote every argument in the Edge shell command. In particular,
// double quotes do NOT stop Bash from evaluating $() or backticks in a URL.
export function shellQuoteArg(value: string): string {
  return `'${value.replace(/'/g, `'\"'\"'`)}'`;
}

function GenerateInstallLinkButton({
  target,
  filename,
  curlPrefix = "",
  curlSuffix = "",
  className = "",
  edgeHubUrl,
}: {
  target: string;
  filename: string;
  curlPrefix?: string;
  curlSuffix?: string;
  className?: string;
  edgeHubUrl?: string;
}) {
  const { getApiToken } = useAuth();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const cmd = signedUrl
    ? target === "mac-mini-edge"
      ? edgeHubUrl && parseMacMiniHubUrl(edgeHubUrl) === edgeHubUrl
        ? `curl -fsSL ${shellQuoteArg(signedUrl)} | HUB_URL=${shellQuoteArg(edgeHubUrl)} bash`
        : null
      : `curl -fsSL "${signedUrl}" | ${curlPrefix}bash${curlSuffix}`
    : null;

  async function generate() {
    setGenerating(true);
    setErr(null);
    try {
      if (target === "mac-mini-edge" && (!edgeHubUrl || parseMacMiniHubUrl(edgeHubUrl) !== edgeHubUrl)) {
        throw new Error("Enter a validated HTTPS Hub URL before generating an Edge command.");
      }
      const url = await fetchSignedInstallUrl(target, getApiToken ?? (async () => null));
      setSignedUrl(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error");
    } finally {
      setGenerating(false);
    }
  }

  if (!signedUrl) {
    return (
      <div className={`flex flex-col gap-2 ${className}`}>
        <button
          onClick={generate}
          disabled={generating}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
        >
          <Key className="w-3.5 h-3.5" />
          {generating ? "Generating…" : "Generate Install Command"}
        </button>
        {err && <p className="text-xs text-rose-400">{err}</p>}
        <p className="text-[10px] text-slate-600 text-center">Generates a 30-min signed link — runs on your Pi without a Kojie session</p>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {/* Signed curl command */}
      <div className="rounded-lg bg-slate-900/80 border border-emerald-800/50 p-3">
        <div className="text-[10px] text-emerald-600 mb-1.5 font-mono uppercase tracking-wide flex items-center gap-1.5">
          <Key className="w-2.5 h-2.5" />Signed · expires in 30 min
        </div>
        <div className="flex items-center gap-2">
          <code className="text-xs text-emerald-300 font-mono flex-1 break-all">{cmd}</code>
          <button
            onClick={() => { navigator.clipboard.writeText(cmd!).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }}
            className="p-1.5 rounded hover:bg-white/10 transition-colors text-slate-400 hover:text-slate-200"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
      {/* Signed download link */}
      <a
        href={signedUrl}
        download={filename}
        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-semibold transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        Download Script
      </a>
      <button onClick={generate} className="text-[10px] text-slate-600 hover:text-slate-400 transition-colors">
        Regenerate link
      </button>
    </div>
  );
}

/** A pairing-enabled Mac Mini installer must contact a TLS Hub reachable from
 * the Mac Mini itself. Never insert an HTTP default into a signed command. */
export function parseMacMiniHubUrl(input: string): string | null {
  // Validate the *raw* input too: URL() normalizes Unicode IDNs and treats
  // backslashes as separators, both of which obscure what an operator typed.
  if (!/^https:\/\/[^/?#]+\/?$/.test(input) || input !== input.trim() || /[^\x21-\x7E]/.test(input) ||
      /[`"'$(){};|&<>\\%]/.test(input)) return null;
  try {
    const url = new URL(input);
    const hostname = url.hostname;
    const dnsLabel = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
    const safeHost = hostname.length <= 253 && (
      hostname.startsWith("[")
        ? /^\[[0-9A-Fa-f:.]+\]$/.test(hostname) // URL() also validates IPv6 syntax
        : hostname.split(".").every(label => dnsLabel.test(label) && !label.toLowerCase().startsWith("xn--"))
    );
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password ||
        (url.port !== "" && (Number(url.port) < 1 || Number(url.port) > 65535)) ||
        url.pathname !== "/" || url.search || url.hash || !safeHost ||
        hostname.toLowerCase() === "localhost" || hostname.toLowerCase().endsWith(".localhost") ||
        hostname.startsWith("127.") || ["0.0.0.0", "[::1]"].includes(hostname.toLowerCase())) return null;
    return url.origin;
  } catch { return null; }
}

export function MacMiniEdgeInstall() {
  const [hubUrl, setHubUrl] = useState("");
  const origin = parseMacMiniHubUrl(hubUrl);
  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-slate-300">
        HTTPS Hub URL reachable from the Mac Mini
        <input data-testid="input-mac-mini-hub-url" type="url" value={hubUrl} onChange={event => setHubUrl(event.target.value)}
          placeholder="https://hub.example.org:8080" autoComplete="url" spellCheck={false}
          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none" />
      </label>
      {!origin ? (
        <div>
          <button type="button" disabled data-testid="button-edge-command-requires-https"
            className="w-full rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white opacity-50">
            Generate Install Command
          </button>
          <p role="status" data-testid="status-edge-hub-url" className="mt-1.5 text-xs text-amber-300">
            {hubUrl.trim()
              ? "Use a valid HTTPS Hub origin (no path, credentials or localhost). HTTP cannot be used for Edge pairing."
              : "Enter an explicit TLS-enabled HTTPS Hub URL before generating the Mac Mini Edge command."}
          </p>
        </div>
      ) : (
        <GenerateInstallLinkButton key={origin} target="mac-mini-edge"
          filename="gp-mac-mini-edge-install.sh" edgeHubUrl={origin} />
      )}
      <p className="text-[11px] leading-relaxed text-slate-500">
        Confirm this HTTPS address resolves and its TLS certificate is trusted <strong className="text-slate-300">on the Mac Mini</strong>.
        Run the signed command there; when the installer prints its Node ID, create a one-time credential on this Hub and paste it into the Mac Mini&apos;s hidden pairing prompt within 5 minutes.
      </p>
    </div>
  );
}

function SectionHeader({ icon: Icon, label, color = "amber" }: { icon: React.ComponentType<{ className?: string }>; label: string; color?: string }) {
  const colors: Record<string, string> = {
    amber:   "text-amber-400 border-amber-800/60",
    cyan:    "text-cyan-400 border-cyan-800/60",
    emerald: "text-emerald-400 border-emerald-800/60",
    violet:  "text-violet-400 border-violet-800/60",
    orange:  "text-orange-400 border-orange-800/60",
    rose:    "text-rose-400 border-rose-800/60",
    sky:     "text-sky-400 border-sky-800/60",
  };
  const cls = colors[color] ?? colors.amber;
  return (
    <div className={`flex items-center gap-2.5 pb-3 mb-4 border-b ${cls}`}>
      <Icon className={`w-5 h-5 ${cls.split(" ")[0]}`} />
      <h2 className={`text-sm font-bold uppercase tracking-widest ${cls.split(" ")[0]}`}>{label}</h2>
    </div>
  );
}

// ── System status card ─────────────────────────────────────────────────────────

type SystemStatus = {
  label: string; ok: boolean; latencyMs: number; data?: unknown; error?: string; detail?: string;
};

type StatusResult = {
  upCount: number; total: number; systems: SystemStatus[];
  receipt?: { type: string; hmac: string; ts: string };
};

// ── ARCS cert types ────────────────────────────────────────────────────────────
type ArcsCertData = {
  node: string;
  existingCert: "found" | "none";
  /** ISO timestamp from the stored cert file — use this for freshness checks, not `ts` */
  certIssuedAt: string | null;
  status: string;
  ts: string;  // response generation time only — not the cert issuance time
  tag: string;
};

type ArcsScoreData = {
  score: number;
  threshold: number;
  pass: boolean;
  source: string;
  ts: string;
};

// CERTIFIED    = score.pass AND cert file found AND certIssuedAt < 24 h ago
// STALE        = score.pass AND cert file found BUT certIssuedAt missing/invalid/≥ 24 h
// UNCERTIFIED  = no cert file OR score below threshold
//
// NOTE: We deliberately use `cert.certIssuedAt` (the timestamp written into the
// stored cert file by the Pi installer) — NOT `cert.ts` (the response generation
// time, which is always "now").  Using `cert.ts` would make every cert look fresh.
function deriveArcsBadge(
  cert: ArcsCertData | null,
  score: ArcsScoreData | null,
): "CERTIFIED" | "STALE" | "UNCERTIFIED" {
  if (!cert || !score) return "UNCERTIFIED";
  if (!score.pass) return "UNCERTIFIED";
  if (cert.existingCert !== "found") return "UNCERTIFIED";
  // No issuance timestamp stored → treat as stale (safer than assuming fresh)
  if (!cert.certIssuedAt) return "STALE";
  try {
    const issuedAt = new Date(cert.certIssuedAt).getTime();
    if (isNaN(issuedAt)) return "STALE";
    if (Date.now() - issuedAt > 24 * 60 * 60 * 1000) return "STALE";
  } catch { return "STALE"; }
  return "CERTIFIED";
}

function ArcsBadge({
  cert,
  score,
}: {
  cert: ArcsCertData | null;
  score: ArcsScoreData | null;
}) {
  const badge = deriveArcsBadge(cert, score);

  const styles = {
    CERTIFIED:   { bg: "bg-emerald-900/50 border-emerald-600/50", text: "text-emerald-300", dot: "bg-emerald-400", icon: "✓" },
    STALE:       { bg: "bg-amber-900/40 border-amber-600/50",   text: "text-amber-300",   dot: "bg-amber-400",   icon: "⚠" },
    UNCERTIFIED: { bg: "bg-rose-900/40 border-rose-700/50",     text: "text-rose-300",    dot: "bg-rose-500",    icon: "✕" },
  };
  const s = styles[badge];

  const scoreVal = score?.score ?? null;
  const ts = cert?.ts ?? score?.ts ?? null;
  const timeStr = ts
    ? new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className={`rounded-lg border ${s.bg} px-3 py-2 flex items-center gap-2.5 text-xs`}>
      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${s.dot}`} />
      <span className={`font-bold font-mono tracking-wide ${s.text}`}>
        {s.icon} ARCS {badge}
      </span>
      {scoreVal !== null && (
        <span className="text-slate-400 font-mono">
          · Score {scoreVal}/{score?.threshold ?? 75}
        </span>
      )}
      {timeStr && (
        <span className="text-slate-500 ml-auto truncate hidden sm:block">{timeStr}</span>
      )}
    </div>
  );
}

// ── Mesh topology types ────────────────────────────────────────────────────────
type MeshPeer = {
  node_id: string; label: string; crta_identity: string;
  ip_address: string | null; mesh_port: number; status: string;
  last_seen: string | null;
};
type MeshLink = {
  node_a: string; node_b: string; kx_receipt: string;
  status: string; established_at: string; last_active: string | null;
};
type MeshPartition = {
  id: number; reporting_node: string; lost_peer: string;
  partition_hash: string; detected_at: string; rejoined_at: string | null;
};
type MeshTopology = {
  ok: boolean; meshHealthy: boolean;
  peers: MeshPeer[]; links: MeshLink[]; partitions: MeshPartition[];
  offlineQueue: Array<{ node_id: string; total: string }>;
  summary: {
    totalPeers: number; activePeers: number; activeLinks: number;
    pendingOfflineReceipts: number; openPartitions: number;
  };
  receipt?: { type: string; topologyHash: string; sdReceipt: string; ts: string };
};

function SystemCard({ s }: { s: SystemStatus }) {
  return (
    <div className={`rounded-xl border p-4 flex flex-col gap-2 ${s.ok ? "border-emerald-800/50 bg-emerald-950/20" : "border-rose-800/50 bg-rose-950/20"}`}>
      <div className="flex items-center justify-between">
        <span className="text-slate-200 text-sm font-semibold">{s.label}</span>
        <StatusDot ok={s.ok} />
      </div>
      <div className="text-xs text-slate-500">
        {s.ok ? s.detail ?? `${s.latencyMs} ms` : s.error ?? "offline"}
      </div>
    </div>
  );
}

// ── Auth-gated training pack download button ──────────────────────────────────
// The /api/kojie/training-pack/:domain endpoint now requires auth. We fetch
// the JSONL blob with the Clerk Bearer token and trigger a browser download
// rather than using a plain <a href> (which would return 401).

function TrainingPackButton({ domain }: { domain: string }) {
  const [state, setState] = useState<"idle" | "loading" | "err">("idle");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  async function download() {
    setState("loading");
    setErrMsg(null);
    try {
      const res = await fetch(`${API}/api/kojie/training-pack/${encodeURIComponent(domain)}`, {
        headers: apiHeaders(),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(d?.error ?? `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gp-training-${domain}.jsonl`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "Download failed");
      setState("err");
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        onClick={download}
        disabled={state === "loading"}
        className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 text-xs font-semibold transition-colors"
        title={`Download JSONL training pack for ${domain}`}
      >
        {state === "loading"
          ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" />Downloading…</>
          : <><BookOpen className="w-3.5 h-3.5" />Training Data</>}
      </button>
      {state === "err" && errMsg && (
        <span className="text-[10px] text-rose-400">{errMsg}</span>
      )}
    </div>
  );
}

// ── Installation Tab ──────────────────────────────────────────────────────────
// Two clear flows: Hub (full platform) and Edge (field agent / relay).
// Authoritative location — other UI sections link here rather than duplicating.

const REPO_URL = "https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform";
const SPIDERCLAW_INSTALL = "curl -fsSL https://kojie.works/spiderclaw/install.sh | bash";
const DCSA_TARGETS = [
  { platform: "Linux",   target: "dcsa-linux",   icon: Terminal,   badge: "systemd",        desc: "Installs as a systemd service on any Debian/Ubuntu host. Auto-starts on boot." },
  { platform: "macOS",   target: "dcsa-mac",     icon: Laptop,     badge: "launchd",        desc: "LaunchDaemon on macOS 12+. Runs at boot, survives user logout." },
  { platform: "Windows", target: "dcsa-windows", icon: Monitor,    badge: "Task Scheduler", desc: "Windows Task Scheduler task — runs at system startup, no UI required." },
];

// Small inline code block with copy button
function CmdBlock({ cmd, label, mono = true }: { cmd: string; label?: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      {label && <p className="text-slate-500 text-[10px] font-mono uppercase tracking-wide">{label}</p>}
      <div className="flex items-center gap-2 rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2.5">
        <code className={`flex-1 text-xs text-emerald-300 break-all select-all ${mono ? "font-mono" : ""}`}>{cmd}</code>
        <button
          onClick={() => navigator.clipboard.writeText(cmd).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}
          className="p-1 rounded hover:bg-white/10 text-slate-500 hover:text-slate-200 flex-shrink-0 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
}

// Numbered step row
function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-400 mt-0.5">{n}</div>
      <div className="flex-1 min-w-0">
        <p className="text-slate-300 text-xs font-bold mb-2">{title}</p>
        {children}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Hub install flows — one per platform
// ──────────────────────────────────────────────────────────────────────────────

function HubMacFlow() {
  return <div className="space-y-3">
    <a className="text-xs text-emerald-300 underline" href="/full-hub-install">
      Open the public installation guide without command-center access
    </a>
    <FullHubInstallFlow apiBase={API} />
  </div>;
}

function HubWindowsFlow() {
  return (
    <div className="space-y-4 pt-1">
      <p className="text-slate-500 text-xs leading-relaxed">
        Full hub stack on Windows 10 22H2 / Windows 11 / Server 2019+.
        Installs PostgreSQL, Ollama, Node.js, pnpm via winget (Chocolatey fallback).
        Run in an <strong className="text-slate-300">Admin PowerShell</strong> window.
      </p>
      <div className="space-y-4">
        <Step n={1} title="Clone the repo (one time)">
          <CmdBlock cmd={`git clone ${REPO_URL} guardian-qs`} label="PowerShell or Git Bash:" />
          <CmdBlock cmd="cd guardian-qs" />
        </Step>
        <Step n={2} title="Run the Windows hub installer (Admin PowerShell)">
          <CmdBlock cmd="powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows-hub.ps1" />
          <p className="text-slate-600 text-[10px] mt-1.5">Options: <code className="font-mono">-Port 8080</code> · <code className="font-mono">-Model llama3.2:3b</code> · <code className="font-mono">-NoModelPull</code> · <code className="font-mono">-UpdateUrl</code></p>
        </Step>
        <Step n={3} title="Add your Clerk key">
          <CmdBlock cmd="VITE_CLERK_PUBLISHABLE_KEY=pk_test_…" label="open .env.offline and set:" />
        </Step>
        <Step n={4} title="Start the hub">
          <CmdBlock cmd="scripts\offline\start.bat" />
          <p className="text-slate-600 text-[10px] mt-1.5">Opens at <code className="font-mono">http://localhost:8080</code></p>
        </Step>
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 text-[10px] text-slate-500 space-y-0.5">
        <p className="font-semibold text-slate-400 mb-1">What the script installs automatically</p>
        <p>① winget → Node.js 20 · pnpm · Git&nbsp;&nbsp; ② PostgreSQL 16 (Windows service)</p>
        <p>③ Ollama + model pull&nbsp;&nbsp; ④ GP repo build + .env.offline</p>
        <p>⑤ Task Scheduler entry — runs on system startup</p>
      </div>
    </div>
  );
}

function HubLinuxFlow() {
  return (
    <div className="space-y-4 pt-1">
      <p className="text-slate-500 text-xs leading-relaxed">
        Full hub stack on Ubuntu 22.04 LTS / Debian 12 / Raspberry Pi OS (64-bit).
        Installs Node.js, PostgreSQL, Ollama, pnpm, nginx, and a <strong className="text-slate-300">systemd service</strong>.
        Raspberry Pi 4 / 5 supported — auto-selects AI model by available RAM.
      </p>
      <div className="space-y-4">
        <Step n={1} title="Clone the repo (one time)">
          <CmdBlock cmd={`git clone ${REPO_URL} guardian-qs`} />
          <CmdBlock cmd="cd guardian-qs" />
        </Step>
        <Step n={2} title="Run the installer">
          <CmdBlock cmd="bash scripts/offline/install.sh" />
          <p className="text-slate-600 text-[10px] mt-1.5">Options: <code className="font-mono">--port 8080</code> · <code className="font-mono">--db-url postgresql://…</code> · <code className="font-mono">--repair</code></p>
        </Step>
        <Step n={3} title="Add your Clerk key">
          <CmdBlock cmd="VITE_CLERK_PUBLISHABLE_KEY=pk_test_…" label="open .env.offline and set:" />
          <p className="text-slate-600 text-[10px] mt-1.5">Or set <code className="font-mono">CLERK_SECRET_KEY</code> for server-side auth.</p>
        </Step>
        <Step n={4} title="Start the hub">
          <CmdBlock cmd="bash scripts/offline/start.sh" />
          <p className="text-slate-600 text-[10px] mt-1.5">Starts API server · Nucleus encoder/decoder · UI. Runs on port 8080 by default.</p>
        </Step>
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 text-[10px] text-slate-500 space-y-0.5">
        <p className="font-semibold text-slate-400 mb-1">What the script installs automatically</p>
        <p>① curl | bash → Node.js 20 LTS via NodeSource · pnpm</p>
        <p>② apt → PostgreSQL 16 + schema push&nbsp;&nbsp; ③ Ollama (model auto-sized)</p>
        <p>④ pnpm install + build&nbsp;&nbsp; ⑤ nginx on :80/:8080&nbsp;&nbsp; ⑥ systemd auto-start</p>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Edge install flows
// ──────────────────────────────────────────────────────────────────────────────

function EdgePiFlow() {
  return (
    <div className="space-y-4 pt-1">
      <p className="text-slate-500 text-xs leading-relaxed">
        Turns a Raspberry Pi 4/5 into a <strong className="text-slate-300">CRTA-signed field sensor</strong> that ships
        telemetry to your hub every 10 seconds. Lightweight — 4 packages, no Ollama, no Postgres.
        Hub must already be running before the edge agent comes online.
      </p>
      <div className="space-y-4">
        <Step n={1} title="Know your Hub IP first">
          <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-3 py-2 text-xs text-slate-400">
            After running the Hub installer, check <code className="font-mono text-slate-300">cat hub-info.env</code> on the hub machine.
            The Pi connect commands are printed there. <code className="font-mono text-slate-300">HUB_URL=http://&lt;HUB-IP&gt;:8080</code>
          </div>
        </Step>
        <Step n={2} title="Generate a 30-minute signed install URL, then run it on the Pi">
          <GenerateInstallLinkButton
            target="pi2"
            filename="gp-pi2-install.sh"
            curlPrefix="sudo "
            curlSuffix=" -- --hub-url=http://HUB-IP:8080"
          />
          <p className="text-slate-600 text-[10px] mt-1.5">Replace <code className="font-mono">HUB-IP</code> with the IP shown in hub-info.env</p>
        </Step>
        <Step n={3} title="Verify the agent is reporting">
          <CmdBlock cmd="systemctl status gp-agent" label="on the Pi:" />
          <p className="text-slate-600 text-[10px] mt-1.5">First CRTA receipt appears on the hub within 30 seconds of install.</p>
        </Step>
      </div>
      <div className="rounded-lg border border-amber-800/30 bg-amber-950/10 p-3 text-[10px] text-slate-500 space-y-0.5">
        <p className="font-semibold text-amber-300 mb-1">Pi2 field agent — what it does</p>
        <p>• Sends signed CRTA receipts every 10 s binding CPU, memory, and uptime</p>
        <p>• Forwards any domain sensor data (GPIO, USB, SDR) to the hub receipt chain</p>
        <p>• Queues receipts locally when hub is unreachable — drains on reconnect</p>
        <p className="pt-1 text-slate-600">For domain-specific agents (nuclear, OT, drone…) →{" "}
          <span className="text-amber-400">Pi Installer &amp; Scripts tab</span>
        </p>
      </div>
    </div>
  );
}

function EdgeMacMiniFlow() {
  return (
    <div className="space-y-4 pt-1">
      <p className="text-slate-500 text-xs leading-relaxed">
        Turns a Mac Mini into a <strong className="text-slate-300">LAN relay</strong> — nginx proxy to hub, PCM^RTOS codec
        bridge, 60-second heartbeat beacons. Pi fleet talks to the Mac Mini; Mac Mini proxies to the hub.
        No Ollama, no Postgres — relay only.
      </p>
      <div className="space-y-4">
        <Step n={1} title="Generate a 30-minute signed install URL, then run it">
          <MacMiniEdgeInstall />
        </Step>
        <Step n={2} title="Point your Pi fleet at the Mac Mini">
          <CmdBlock cmd="HUB_URL=http://MAC-MINI-IP:8090" label="on each Pi, in hub-info.env or as env var:" />
          <p className="text-slate-600 text-[10px] mt-1.5">The Mac Mini proxies all <code className="font-mono">/api/*</code> calls transparently to the hub — no data stored on the relay.</p>
        </Step>
      </div>
      <div className="rounded-lg border border-purple-800/30 bg-purple-950/10 p-3 text-[10px] text-slate-500 space-y-0.5">
        <p className="font-semibold text-purple-300 mb-1">Mac Mini edge — what it does</p>
        <p>• nginx on :8090 — transparent proxy to hub :8080</p>
        <p>• PCM^RTOS codec bridge — compresses telemetry before relay</p>
        <p>• 60 s heartbeat beacons (MEDGE-CR) anchored to the chain</p>
        <p>• LaunchAgent auto-start — no sudo, survives reboots</p>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Main InstallationTab
// ──────────────────────────────────────────────────────────────────────────────

type InstallMode = "hub" | "edge";
type HubPlatform = "mac" | "windows" | "linux";
type EdgePlatform = "pi" | "macmini";

type InstallProcess = InstallMode | "pi";

function InstallProcessNav({
  active,
  onSelect,
}: {
  active: InstallProcess;
  onSelect: (process: InstallProcess) => void;
}) {
  const processes: {
    id: InstallProcess;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "hub",  label: "Hub Installer",        sub: "Core platform",        icon: ServerIcon },
    { id: "edge", label: "Edge Server Installer", sub: "Relay or field node",   icon: Network },
    { id: "pi",   label: "Pi Installer",          sub: "SovereignPi deployments", icon: Cpu },
  ];

  return (
    <section id="kojie-install-process" aria-label="Installation process" className="scroll-mt-6 rounded-2xl border border-amber-800/40 bg-amber-950/10 p-4">
      <div className="mb-3">
        <p className="text-amber-300 text-sm font-bold uppercase tracking-wide">Installation process</p>
        <p className="text-slate-500 text-xs mt-1">Choose the deployment layer, then follow its installation steps and receipt path.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {processes.map(process => {
          const Icon = process.icon;
          const selected = active === process.id;
          return (
            <button
              key={process.id}
              onClick={() => onSelect(process.id)}
              aria-current={selected ? "step" : undefined}
              className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                selected
                  ? "border-amber-500/70 bg-amber-900/30 text-amber-200 shadow"
                  : "border-slate-700/60 bg-slate-900/50 text-slate-400 hover:border-amber-700/60 hover:text-slate-200"
              }`}
            >
              <Icon className={`w-5 h-5 flex-shrink-0 ${selected ? "text-amber-400" : "text-slate-500"}`} />
              <span className="min-w-0">
                <span className="block text-xs font-bold">{process.label}</span>
                <span className={`block text-[10px] mt-0.5 ${selected ? "text-amber-200/70" : "text-slate-600"}`}>{process.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function InstallationTab({
  mode,
  onModeChange,
  onSwitchToScripts,
  preferredEdgePlatform,
}: {
  mode: InstallMode;
  onModeChange: (mode: InstallMode) => void;
  onSwitchToScripts: () => void;
  preferredEdgePlatform: EdgePlatform;
}) {
  const [hubPlatform, setHubPlatform] = useState<HubPlatform>("mac");
  const [edgePlatform, setEdgePlatform] = useState<EdgePlatform>("pi");
  useEffect(() => { setEdgePlatform(preferredEdgePlatform); }, [preferredEdgePlatform]);

  const hubPlatforms: { id: HubPlatform; label: string; icon: React.ComponentType<{ className?: string }>; sub: string }[] = [
    { id: "mac",     label: "macOS",   icon: Laptop,    sub: "MacBook · Mac Mini · Mac Studio" },
    { id: "windows", label: "Windows", icon: Monitor,   sub: "Windows 10/11 · Server 2019+" },
    { id: "linux",   label: "Linux / Pi", icon: Terminal, sub: "Ubuntu · Debian · Raspberry Pi OS" },
  ];

  const edgePlatforms: { id: EdgePlatform; label: string; icon: React.ComponentType<{ className?: string }>; sub: string }[] = [
    { id: "pi",      label: "Pi Field Agent", icon: Cpu,     sub: "Raspberry Pi 4/5 · CRTA sensor" },
    { id: "macmini", label: "Mac Mini Edge",  icon: ServerIcon, sub: "LAN relay · codec bridge" },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-red-800/40 bg-red-950/10 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-red-300 text-xs font-bold uppercase tracking-wider">Security Operations Package</p>
            <h3 className="mt-1 text-lg font-bold text-slate-100">Pen Testing Pi + HAK5 integrations</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Generate the short-lived, authenticated installer for the governed Pi penetration-testing node.
              The package retains passive and active tiers, HAK5 device support, offline C2, integrity
              verification, and signed receipts.
            </p>
          </div>
          <div className="w-full lg:w-[28rem]">
            <GenerateInstallLinkButton
              target="pentest-pi"
              filename="gp-pentest-pi-install.sh"
              curlPrefix="sudo "
            />
            <a
              href="/pentest-pi"
              className="mt-2 flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-red-800/60 bg-red-950/30 text-red-200 hover:bg-red-900/40 text-xs font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Pen Testing Pi + HAK5 Command Center
            </a>
          </div>
        </div>
      </section>

      {/* ── HUB section ────────────────────────────────────────────────── */}
      {mode === "hub" && (
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <ServerIcon className="w-4 h-4 text-emerald-400" />
            <span className="text-emerald-300 font-bold text-sm uppercase tracking-wide">Hub Installer</span>
            <span className="text-slate-600 text-xs ml-1">PostgreSQL · Ollama · API server · CRTA chain</span>
          </div>

          {/* Platform selector */}
          <div className="grid grid-cols-3 gap-2">
            {hubPlatforms.map(p => (
              <button key={p.id} onClick={() => setHubPlatform(p.id)}
                className={`rounded-xl border p-3 flex flex-col items-center gap-1.5 transition-all text-center ${
                  hubPlatform === p.id
                    ? "border-emerald-600/70 bg-emerald-950/20 text-emerald-300"
                    : "border-slate-700/50 bg-slate-900/40 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                }`}>
                <p.icon className={`w-5 h-5 ${hubPlatform === p.id ? "text-emerald-400" : "text-slate-500"}`} />
                <span className="text-xs font-bold">{p.label}</span>
                <span className="text-[9px] text-slate-600 leading-tight">{p.sub}</span>
              </button>
            ))}
          </div>

          {/* Platform-specific steps */}
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/30 p-5">
            {hubPlatform === "mac"     && <HubMacFlow />}
            {hubPlatform === "windows" && <HubWindowsFlow />}
            {hubPlatform === "linux"   && <HubLinuxFlow />}
          </div>

          {/* Divider — background agents */}
          <div className="pt-2 border-t border-slate-800">
            <div className="flex items-center gap-2 mb-3">
              <Monitor className="w-4 h-4 text-violet-400" />
              <span className="text-violet-300 font-bold text-xs uppercase tracking-wide">Desktop Sovereign Agent (DCSA) — background workstation governance</span>
              <span className="ml-auto text-xs font-mono text-slate-600">FAM-DCSA · GP-#1428–#1437</span>
            </div>
            <p className="text-slate-500 text-xs mb-3 leading-relaxed">
              Separate from the hub install — runs silently on any workstation and generates per-platform CRTA receipts (DCSAL-CR, DCSAM-CR).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {DCSA_TARGETS.map(t => (
                <div key={t.platform} className="rounded-xl border border-violet-800/50 bg-violet-950/10 p-4 flex flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <t.icon className="w-4 h-4 text-violet-400" />
                    <span className="text-slate-200 text-xs font-bold">{t.platform}</span>
                    <span className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border border-violet-700/40 text-violet-300 bg-violet-950/40 uppercase">{t.badge}</span>
                  </div>
                  <span className="text-slate-500 text-xs">{t.desc}</span>
                  <GenerateInstallLinkButton target={t.target} filename={`gp-${t.target}-install.sh`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── EDGE section ───────────────────────────────────────────────── */}
      {mode === "edge" && (
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-amber-400" />
            <span className="text-amber-300 font-bold text-sm uppercase tracking-wide">Edge Server Installer</span>
            <span className="text-slate-600 text-xs ml-1">Field sensor or LAN relay — connects to hub over LAN</span>
          </div>

          {/* Edge type selector */}
          <div className="grid grid-cols-2 gap-2">
            {edgePlatforms.map(p => (
              <button key={p.id} onClick={() => setEdgePlatform(p.id)}
                className={`rounded-xl border p-3 flex flex-col items-center gap-1.5 transition-all text-center ${
                  edgePlatform === p.id
                    ? "border-amber-600/70 bg-amber-950/20 text-amber-300"
                    : "border-slate-700/50 bg-slate-900/40 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                }`}>
                <p.icon className={`w-5 h-5 ${edgePlatform === p.id ? "text-amber-400" : "text-slate-500"}`} />
                <span className="text-xs font-bold">{p.label}</span>
                <span className="text-[9px] text-slate-600 leading-tight">{p.sub}</span>
              </button>
            ))}
          </div>

          {/* Edge-specific steps */}
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/30 p-5">
            {edgePlatform === "pi"      && <EdgePiFlow />}
            {edgePlatform === "macmini" && <EdgeMacMiniFlow />}
          </div>

          {/* Domain-specific agents callout */}
          <div className="rounded-xl border border-amber-800/30 bg-amber-950/10 p-4 flex items-start gap-3">
            <Zap className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-amber-300 text-xs font-bold mb-1">Domain-specific edge agents</p>
              <p className="text-slate-500 text-xs leading-relaxed">
                Nuclear D&D · DOE · OT SCADA · SFP Guardian · Medical Device · ARCS Certifier · Drone C2 · Linac Safety · Water SCADA…
                Each ships its own receipt chain, regulation mapping, and training pack.
              </p>
              <button
                onClick={onSwitchToScripts}
                className="mt-2 text-amber-400 hover:text-amber-300 text-xs font-bold underline underline-offset-2 transition-colors"
              >
                Open Pi Installer &amp; Scripts tab →
              </button>
            </div>
          </div>

          {/* SpiderClaw quick install */}
          <div className="pt-2 border-t border-slate-800">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className="text-emerald-300 font-bold text-xs uppercase tracking-wide">SpiderClaw™ — one-command governance agent</span>
              <span className="ml-auto text-xs font-mono text-slate-600">FAM-SC2 · GP-#1163–#1172</span>
            </div>
            <p className="text-slate-500 text-xs mb-3 leading-relaxed">
              Install SpiderClaw alongside any edge node. First HMAC-signed CMMC receipt appears within 2 minutes.
            </p>
            <CmdBlock cmd={SPIDERCLAW_INSTALL} label="Linux · Raspberry Pi 4+:" />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {["CMMC L1–L2", "NRC CDA", "ITAR provenance", "CRTA-anchored"].map(tag => (
                <span key={tag} className="px-2 py-0.5 rounded-full bg-slate-800/60 border border-slate-700/40 text-xs font-mono text-slate-400">{tag}</span>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ── Pi download card ───────────────────────────────────────────────────────────

const PI_META: Record<"pi1" | "pi2", { subtitle: string; badge: string; curlPrefix: string; footer: string; color: string }> = {
  pi1: {
    subtitle: "Full Hub — Node.js · PostgreSQL · Ollama · SpiderClaw · nginx",
    badge: "HUB",
    curlPrefix: "sudo",
    footer: "Installs full GP stack · auto-selects AI model by RAM · auto-starts on boot",
    color: "bg-amber-600 hover:bg-amber-500",
  },
  pi2: {
    subtitle: "Field Agent — CRTA-signed telemetry → Pi1 hub",
    badge: "SENSOR",
    curlPrefix: "sudo",
    footer: "Lightweight · 4 system packages · sends sensor data to Pi1 every 10 s",
    color: "bg-sky-700 hover:bg-sky-600",
  },
};

function MacHubCard() {
  return (
    <div className="rounded-xl border border-sky-800/50 bg-sky-950/10 p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-sky-950/60 border border-sky-700/50 flex items-center justify-center">
          <Monitor className="w-4.5 h-4.5 text-sky-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="text-slate-100 font-bold text-sm">MacBook Pro Hub</div>
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-sky-900/50 text-sky-300 border border-sky-700/40">HUB</span>
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-800/60 text-slate-400 border border-slate-700/40">macOS</span>
          </div>
          <div className="text-slate-500 text-xs mt-0.5 truncate">Full Hub — Homebrew · PostgreSQL · Ollama · nginx · LaunchAgents</div>
        </div>
      </div>

      <div className="rounded-lg bg-slate-900/40 border border-slate-800/60 p-3 text-xs text-slate-400 space-y-1">
        <div className="font-semibold text-slate-300 mb-1">Installs automatically:</div>
        <div>① Node.js 20 + PostgreSQL 16 &nbsp;② Ollama (local AI, no cloud)</div>
        <div>③ GP bundle + .env.offline &nbsp;&nbsp;④ nginx web UI on :8080</div>
        <div>⑤ LaunchAgents (auto-start on login, no sudo required)</div>
        <div className="text-slate-500 pt-0.5">Requires: macOS 13+ · <a href="https://brew.sh" target="_blank" rel="noreferrer" className="text-sky-500 hover:text-sky-400 underline underline-offset-2">Homebrew</a></div>
      </div>

      <GenerateInstallLinkButton
        target="mac-hub"
        filename="gp-mac-hub-install.sh"
        curlPrefix=""
      />

      <div className="text-xs text-slate-500 text-center">
        Apple Silicon (arm64) + Intel · auto-selects AI model by RAM · opens GUI at http://&lt;MAC-IP&gt;:8080/
      </div>
    </div>
  );
}

function MacMiniEdgeCard() {
  return (
    <div className="rounded-xl border border-purple-800/50 bg-purple-950/10 p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-purple-950/60 border border-purple-700/50 flex items-center justify-center">
          <Monitor className="w-4.5 h-4.5 text-purple-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="text-slate-100 font-bold text-sm">Mac Mini Edge</div>
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-purple-900/50 text-purple-300 border border-purple-700/40">EDGE</span>
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-800/60 text-slate-400 border border-slate-700/40">macOS</span>
          </div>
          <div className="text-slate-500 text-xs mt-0.5 truncate">Edge Relay — nginx proxy → hub · PCM^RTOS codec bridge · LAN-first</div>
        </div>
      </div>

      <div className="rounded-lg bg-slate-900/40 border border-slate-800/60 p-3 text-xs text-slate-400 space-y-1">
        <div className="font-semibold text-slate-300 mb-1">Lightweight edge profile:</div>
        <div>① Node.js 20 + nginx only &nbsp;② No Ollama/DB (relays to hub)</div>
        <div>③ All Pi /api/* calls proxied → hub &nbsp;④ 60 s heartbeat beacons</div>
        <div>⑤ LaunchAgent auto-start · port 8090</div>
        <div className="text-slate-500 pt-0.5">Hub pairing requires an explicit Mac Mini-reachable HTTPS origin.</div>
      </div>

      <MacMiniEdgeInstall />

      <div className="text-xs text-slate-500 text-center">
        Pi fleet → Mac Mini Edge (LAN) → Hub or Cloud · transparent relay, no data stored
      </div>
    </div>
  );
}

function HomeNetworkPiCard() {
  return (
    <div className="rounded-xl border border-emerald-800/50 bg-emerald-950/10 p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-emerald-950/60 border border-emerald-700/50 flex items-center justify-center">
          <Network className="w-4.5 h-4.5 text-emerald-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-slate-100 font-bold text-sm">GHN Home Network Pi</div>
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-emerald-900/50 text-emerald-300 border border-emerald-700/40">GHN</span>
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-800/60 text-slate-400 border border-slate-700/40">FAM-GHN</span>
          </div>
          <div className="text-slate-500 text-xs mt-0.5 truncate">Firewall · DNS/DHCP · WireGuard · Zero-NPM Dashboard · CRTA posture chain</div>
        </div>
      </div>

      <div className="rounded-lg bg-slate-900/40 border border-slate-800/60 p-3 text-xs text-slate-400 space-y-1">
        <div className="font-semibold text-slate-300 mb-1">Installs automatically:</div>
        <div>① UFW firewall + IP forwarding (GHNFB)</div>
        <div>② WireGuard VPN peer template (GHNVPN)</div>
        <div>③ dnsmasq DNS/DHCP server (GHNDNS)</div>
        <div>④ Zero-NPM dashboard on :9090 (GHNDASH)</div>
        <div>⑤ CRTA posture receipts → hub every 5 min (GHNLIC)</div>
        <div>⑥ QR provisioning beacon (GHNQR)</div>
      </div>

      <GenerateInstallLinkButton
        target="ghn-home-network"
        filename="gp-ghn-home-network-install.sh"
      />

      <div className="text-xs text-slate-500 text-center">
        GP-#2100–#2109 · GP-NP-121 · Raspberry Pi OS (arm64/armhf) · no cloud required
      </div>
    </div>
  );
}

function PiCard({ target, label }: { target: "pi1" | "pi2"; label: string }) {
  const meta = PI_META[target];

  return (
    <div className="rounded-xl border border-amber-800/50 bg-amber-950/10 p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-amber-950/60 border border-amber-700/50 flex items-center justify-center">
          <Cpu className="w-4.5 h-4.5 text-amber-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="text-slate-100 font-bold text-sm">{label}</div>
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-amber-900/50 text-amber-300 border border-amber-700/40">{meta.badge}</span>
          </div>
          <div className="text-slate-500 text-xs mt-0.5 truncate">{meta.subtitle}</div>
        </div>
      </div>

      {/* What gets installed */}
      {target === "pi1" && (
        <div className="rounded-lg bg-slate-900/40 border border-slate-800/60 p-3 text-xs text-slate-400 space-y-1">
          <div className="font-semibold text-slate-300 mb-1">Installs automatically:</div>
          <div>① Node.js 20 LTS + pnpm &nbsp;② PostgreSQL + schema</div>
          <div>③ Ollama + AI model (auto-sized by RAM)</div>
          <div>④ GP repo clone + full build</div>
          <div>⑤ nginx web UI on :80 &nbsp;⑥ systemd auto-start</div>
        </div>
      )}
      {target === "pi2" && (
        <div className="rounded-lg bg-slate-900/40 border border-slate-800/60 p-3 text-xs text-slate-400">
          <div className="font-semibold text-slate-300 mb-1">Before running:</div>
          Set <code className="text-emerald-300">HUB_URL=http://&lt;PI1-IP&gt;:8080</code> or pass <code className="text-emerald-300">--hub-url=</code>
        </div>
      )}

      <GenerateInstallLinkButton
        target={target}
        filename={`gp-${target}-install.sh`}
        curlPrefix={meta.curlPrefix ? `${meta.curlPrefix} ` : ""}
      />

      <div className="text-xs text-slate-500 text-center">{meta.footer}</div>
    </div>
  );
}

// ── Specialized Pi Deploy Card ─────────────────────────────────────────────────

type DomainTarget =
  | "nuclear-dnd" | "doe-facility" | "ot-sensor" | "sfp-guardian"
  | "arcs-certifier" | "arcs-mesh-monitor"
  | "medical-device-sentinel" | "biosensor-gateway"
  | "drone-c2-station" | "linac-safety-monitor"
  | "mcp-doc-server" | "mcp-relay-bridge"
  | "water-scada-sentinel" | "chemical-safety-monitor"
  // SovereignPi Hardware Series — GP-#1847–#1853
  | "fpe-harvest-pi" | "gp-hub-pi" | "mint-pi" | "pentest-pi-elite"
  | "pcm-signal-pi" | "postquantum-pi" | "cmmc-pi"
  // FAM-PHN Personal Hub Networking — GP-#2010–#2019
  | "personal-hub-networking-pi";

interface DeployCardProps {
  target: DomainTarget;
  label: string;
  description: string;
  family: string;
  gpRange: string;
  useCase: string;
  regulations: string[];
  trainingPack?: string;
  color: "red" | "blue" | "violet" | "orange" | "teal" | "rose" | "sky" | "green";
  icon: React.ComponentType<{ className?: string }>;
  arcsCert?: ArcsCertData | null;
  arcsScore?: ArcsScoreData | null;
}

function DeployCard({ target, label, description, family, gpRange, useCase, regulations, trainingPack, color, icon: Icon, arcsCert, arcsScore }: DeployCardProps) {

  const palette: Record<string, { border: string; bg: string; icon: string; badge: string; btn: string }> = {
    red:    { border: "border-red-800/50",    bg: "bg-red-950/10",    icon: "bg-red-950/60 border-red-700/50 text-red-400",    badge: "bg-red-950/40 text-red-300 border-red-700/40",    btn: "bg-red-700 hover:bg-red-600" },
    blue:   { border: "border-blue-800/50",   bg: "bg-blue-950/10",   icon: "bg-blue-950/60 border-blue-700/50 text-blue-400",  badge: "bg-blue-950/40 text-blue-300 border-blue-700/40",  btn: "bg-blue-700 hover:bg-blue-600" },
    violet: { border: "border-violet-800/50", bg: "bg-violet-950/10", icon: "bg-violet-950/60 border-violet-700/50 text-violet-400", badge: "bg-violet-950/40 text-violet-300 border-violet-700/40", btn: "bg-violet-700 hover:bg-violet-600" },
    orange: { border: "border-orange-800/50", bg: "bg-orange-950/10", icon: "bg-orange-950/60 border-orange-700/50 text-orange-400", badge: "bg-orange-950/40 text-orange-300 border-orange-700/40", btn: "bg-orange-700 hover:bg-orange-600" },
    teal:   { border: "border-teal-800/50",   bg: "bg-teal-950/10",   icon: "bg-teal-950/60 border-teal-700/50 text-teal-400",     badge: "bg-teal-950/40 text-teal-300 border-teal-700/40",     btn: "bg-teal-700 hover:bg-teal-600" },
    rose:   { border: "border-rose-800/50",   bg: "bg-rose-950/10",   icon: "bg-rose-950/60 border-rose-700/50 text-rose-400",     badge: "bg-rose-950/40 text-rose-300 border-rose-700/40",     btn: "bg-rose-700 hover:bg-rose-600" },
    sky:    { border: "border-sky-800/50",    bg: "bg-sky-950/10",    icon: "bg-sky-950/60 border-sky-700/50 text-sky-400",        badge: "bg-sky-950/40 text-sky-300 border-sky-700/40",        btn: "bg-sky-700 hover:bg-sky-600" },
    green:  { border: "border-green-800/50",  bg: "bg-green-950/10",  icon: "bg-green-950/60 border-green-700/50 text-green-400",  badge: "bg-green-950/40 text-green-300 border-green-700/40",  btn: "bg-green-700 hover:bg-green-600" },
  };
  const p = palette[color];

  return (
    <div className={`rounded-xl border ${p.border} ${p.bg} p-5 flex flex-col gap-4`}>
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-lg border flex items-center justify-center flex-shrink-0 ${p.icon}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-slate-100 font-bold text-sm">{label}</div>
          <div className="text-slate-400 text-xs mt-0.5">{description}</div>
        </div>
      </div>

      {/* Patent badge */}
      <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${p.badge} text-xs`}>
        <span className="font-bold">{family}</span>
        <span className="text-slate-500">·</span>
        <span className="font-mono">{gpRange}</span>
      </div>

      {/* Use case */}
      <div className="text-xs text-slate-400 leading-relaxed">{useCase}</div>

      {/* Regulations */}
      <div className="flex flex-wrap gap-1.5">
        {regulations.map(r => (
          <span key={r} className="px-2 py-0.5 rounded-full bg-slate-800/60 border border-slate-700/40 text-xs font-mono text-slate-400">{r}</span>
        ))}
      </div>

      {/* ARCS cert status badge */}
      {(arcsCert !== undefined || arcsScore !== undefined) && (
        <ArcsBadge cert={arcsCert ?? null} score={arcsScore ?? null} />
      )}

      <GenerateInstallLinkButton
        target={target}
        filename={`gp-${target}-install.sh`}
        className="mt-1"
      />

      {/* Training pack — auth-gated download */}
      {trainingPack && (
        <TrainingPackButton domain={trainingPack} />
      )}
    </div>
  );
}

// ── Compliance link card ───────────────────────────────────────────────────────

function ComplianceCard({
  label, sub, href, badge, color = "emerald"
}: { label: string; sub: string; href: string; badge: string; color?: string }) {
  const [, setLoc] = useLocation();
  const colors: Record<string, string> = {
    emerald: "border-emerald-800/50 bg-emerald-950/20 hover:border-emerald-600/60",
    sky:     "border-sky-800/50 bg-sky-950/20 hover:border-sky-600/60",
    amber:   "border-amber-800/50 bg-amber-950/20 hover:border-amber-600/60",
    violet:  "border-violet-800/50 bg-violet-950/20 hover:border-violet-600/60",
    orange:  "border-orange-800/50 bg-orange-950/20 hover:border-orange-600/60",
  };
  const cls = colors[color] ?? colors.emerald;
  const resolvedHref = resolveHubUrl(href);
  const isExternal = href.startsWith("http");
  const isCrossArtifact = href.startsWith("/guardianposse-grid/");
  const handleClick = () => {
    if (isExternal) window.open(href, "_blank");
    else if (isCrossArtifact || resolvedHref !== href) window.location.href = resolvedHref;
    else setLoc(href);
  };
  return (
    <button
      onClick={handleClick}
      className={`rounded-xl border p-4 text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${cls}`}
    >
      <div>
        <div className="flex items-center gap-2 mb-1">
          <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-200 text-sm font-semibold">{label}</span>
          <span className="font-mono text-xs px-1.5 py-0.5 rounded border text-slate-400 bg-slate-900/60 border-slate-700">{badge}</span>
        </div>
        <p className="text-slate-500 text-xs">{sub}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-slate-600 flex-shrink-0" />
    </button>
  );
}

// ── Quick-link button ──────────────────────────────────────────────────────────

function QuickLink({ label, path, href, icon: Icon, color = "violet" }: {
  label: string; path?: string; href?: string; icon: React.ComponentType<{ className?: string }>; color?: string
}) {
  const [, setLoc] = useLocation();
  const colors: Record<string, string> = {
    violet: "border-violet-800/50 bg-violet-950/20 hover:border-violet-600/60 text-violet-300",
    cyan:   "border-cyan-800/50 bg-cyan-950/20 hover:border-cyan-600/60 text-cyan-300",
    indigo: "border-indigo-800/50 bg-indigo-950/20 hover:border-indigo-600/60 text-indigo-300",
    teal:   "border-teal-800/50 bg-teal-950/20 hover:border-teal-600/60 text-teal-300",
    rose:   "border-rose-800/50 bg-rose-950/20 hover:border-rose-600/60 text-rose-300",
  };
  const cls = colors[color] ?? colors.violet;
  const handleClick = () => {
    if (href) { window.location.href = resolveHubUrl(href); }
    else if (path) { setLoc(path); }
  };
  return (
    <button
      onClick={handleClick}
      className={`rounded-xl border p-4 flex flex-col items-center gap-2.5 transition-all cursor-pointer ${cls}`}
    >
      <Icon className="w-5 h-5" />
      <span className="text-xs font-semibold text-center leading-tight">{label}</span>
    </button>
  );
}

// ── Hub search / category metadata ────────────────────────────────────────────

const CATEGORY_CHIPS = [
  { id: "all",      label: "🗂 All",       active: "bg-amber-700 text-white border-amber-600",   inactive: "text-slate-400 border-slate-700 hover:text-slate-200 hover:border-amber-700/50" },
  { id: "edge",     label: "🖥 Edge / Pi", active: "bg-blue-700 text-white border-blue-600",     inactive: "text-slate-400 border-slate-700 hover:text-slate-200 hover:border-blue-600/50" },
  { id: "security", label: "🛡 Security",  active: "bg-rose-700 text-white border-rose-600",     inactive: "text-slate-400 border-slate-700 hover:text-slate-200 hover:border-rose-600/50" },
  { id: "comms",    label: "📡 Comms",     active: "bg-violet-700 text-white border-violet-600", inactive: "text-slate-400 border-slate-700 hover:text-slate-200 hover:border-violet-600/50" },
  { id: "platform", label: "⚙ Platform",  active: "bg-cyan-700 text-white border-cyan-600",     inactive: "text-slate-400 border-slate-700 hover:text-slate-200 hover:border-cyan-600/50" },
];

const SECTIONS_META = [
  { id: "sovereignpi",  label: "SovereignPi Hardware Series",    cats: ["edge"],                kws: ["sovereign","pi","hardware","fpeh","ghub","mntx","ptex","pcms","pqpi","ccpi","fpe","hub","mint","pentest","pcm","postquantum","cmmc","series","1847","1848","1849","1850","1851","1852","1853"], desc: "7 production-ready SovereignPi hardware nodes — GP-#1847–#1853", color: "amber", isNew: true as const },
  { id: "log-agg",     label: "Log Aggregation & Intelligence",  cats: ["compliance","ai"],     kws: ["log","aggregation","search","sift","ai","anomaly","nerc","nrc","cmmc","fedramp","iec62443","timeframe","effect","causal","impact","oscal","siem","alert","webhook","1854","1883","fam-lag"], desc: "30-invention log intelligence suite — timeframe/effect search, AI Q&A, NERC CIP/NRC/CMMC compliance mapping", color: "amber", isNew: true as const },
  { id: "pi-deploy",    label: "Pi Installer & Deploy Center",    cats: ["edge"],                kws: ["pi","deploy","nuclear","doe","medical","drone","water","linac","arcs","mcp","radiation","scada"],   desc: "One-click install scripts for all Pi deployment types",         color: "amber"  },
  { id: "desktop-dcsa", label: "Desktop Cybersecurity Sovereign", cats: ["security","edge"],     kws: ["desktop","linux","macos","windows","dcsa","firewall","sovereign","agent"],                          desc: "FAM-DCSA — Linux, macOS, Windows sovereign agents",             color: "violet" },
  { id: "mac-wifi",     label: "Mac Mini — WiFi Network Defense", cats: ["security"],            kws: ["wifi","wireless","mac","mini","802.11","wpa","ap","rogue","aircrack","airport","network","evil"],   desc: "Passive 802.11 monitoring + rogue AP detection on M4 Mac Mini", color: "blue",  isNew: true  },
  { id: "pi-mesh",      label: "Pi Sovereign Mesh",               cats: ["edge"],                kws: ["mesh","network","pmn","peers","topology","partition","gossip"],                                     desc: "FAM-PMN — live mesh topology and receipt chain",                color: "cyan"   },
  { id: "pcm-testbed",  label: "PCM^RTOS + Nucleus Testbed",      cats: ["platform"],            kws: ["pcm","rtos","nucleus","testbed","codec","spiderclaw","runner"],                                     desc: "110 test runners — PCM + Nucleus + SpiderClaw",                 color: "cyan"   },
  { id: "compliance",   label: "Compliance Command",              cats: ["security"],            kws: ["cmmc","fedramp","nerc","soc2","spiderclaw","ato","compliance","nist"],                              desc: "SpiderClaw-mapped compliance across all frameworks",             color: "emerald"},
  { id: "secure-comms", label: "Secure Comms",                    cats: ["comms"],               kws: ["messenger","relay","pq","mint","frequency","telemetry","comms","quantum"],                         desc: "Family-grade PQ secure communications",                          color: "violet" },
  { id: "automations",  label: "Automations",                     cats: ["comms"],               kws: ["zapier","gmail","resend","notify","webhook","automation","email"],                                  desc: "Zapier, Gmail, Resend integrations",                             color: "orange" },
  { id: "gp-rtos",      label: "GP_RTOS + PCM Patent Chain",      cats: ["platform"],            kws: ["rtos","patent","freertos","pcm","invention","gp_rtos","harness"],                                  desc: "1437 inventions, FreeRTOS POSIX harness, Raspberry Pi ready",   color: "sky"    },
  { id: "verigate",     label: "VeriGate + AuthentiAAD",          cats: ["security","platform"], kws: ["verigate","authentiaad","compliance","vcg","crta","trade","governance"],                           desc: "VCG Trade Governance, AuthentiAAD Speed, Compliance Hub",       color: "rose"   },
  { id: "pen-test",     label: "Pen Testing Pi",                  cats: ["security"],            kws: ["pentest","hak5","pcap","nmap","c2","findings","pen","test","exploit"],                             desc: "FAM-PTP — offline Pi pen test node with 10 CRTA receipts",      color: "red",   href: "/pentest-pi" },
] as const;

type SectionMeta = typeof SECTIONS_META[number];

type FleetNode = {
  receiptType: string;
  label: string;
  gpRef: string;
  nodeId: string | null;
  crtaHash: string | null;
  lastSeen: string | null;
  ipAddress: string | null;
  stale: boolean;
  neverSeen: boolean;
  ageMs?: number;
};
export default function KojieHub() {
  useEffect(() => { document.title = "Guardian Posse Hub — AI Governance & AI Cybersecurity"; }, []);
  const { userEmail, getApiToken } = useAuth();
  const { isLoaded, isSignedIn, apiSessionStatus } = useAuth();
  const [, setLoc] = useLocation();

  const isKojie = KOJIE_EMAILS.has((userEmail ?? "").toLowerCase());
  const isSuperAdmin = isSuperAdminEmail(userEmail ?? "");

  const [status, setStatus] = useState<StatusResult | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [mesh, setMesh] = useState<MeshTopology | null>(null);
  const [meshLoading, setMeshLoading] = useState(false);
  const [meshError, setMeshError] = useState<string | null>(null);

  const [arcsCert, setArcsCert] = useState<ArcsCertData | null>(null);
  const [arcsScore, setArcsScore] = useState<ArcsScoreData | null>(null);

  // Pentest fleet state
  type PentestNodeRow = {
    node_id: string; hostname: string; platform: string; arch?: string;
    ip_address?: string; agent_version?: string; pentest_pi_mode?: boolean;
    first_seen?: string; last_seen?: string; last_checkin?: string;
    engagement_id?: string; tier?: string; c2_port?: number;
    tools_installed?: boolean; msf_installed?: boolean;
    crta_hash?: string; arcs_score?: number;
  };
  type PentestFleetData = { ok: boolean; count: number; nodes: PentestNodeRow[]; ts: string };
  type PentestFleetStatus = {
    ok: boolean; active: number; recent: number; total: number;
    airgap_total?: number; airgap_acks_pending?: number;
  };
  const [pentestNodes, setPentestNodes] = useState<PentestFleetData | null>(null);
  const [pentestFleetStatus, setPentestFleetStatus] = useState<PentestFleetStatus | null>(null);
  const [pentestNodesLoading, setPentestNodesLoading] = useState(false);

  // WUP air-gap fleet state
  type WupNodeRow = {
    node_id: string; wl_id: string; current_version: string;
    target_version: string | null; last_ack_at: string | null;
    ack_status: string | null; last_release_id: string | null;
    ip_addr: string | null; hostname: string | null;
    wupsd_cr: string | null; is_airgap: boolean;
    days_since_ack: number | null; acks_pending: boolean;
  };
  type WupFleetData = { nodes: WupNodeRow[]; count: number };
  const [wupFleet, setWupFleet] = useState<WupFleetData | null>(null);
  const [selectedWupNode, setSelectedWupNode] = useState<string | null>(null);

  // Pentest install wizard state
  const [ptPlatform, setPtPlatform] = useState<"pentest-pi" | "pentest-linux" | "pentest-mac">("pentest-pi");
  const [ptWithMsf, setPtWithMsf] = useState(false);
  const [ptSkipTools, setPtSkipTools] = useState(false);
  const [ptTier, setPtTier] = useState<"home" | "enterprise" | "ot" | "nuclear">("enterprise");
  // ── ARCS re-certification state ─────────────────────────────────────────────
  type RecertReceipt = {
    id?: number;
    node_id: string;
    receipt_id: string;
    score: number;
    passed: boolean;
    phase_results: Array<{ phase: string; ok: boolean; error?: string }>;
    tag: string;
    created_at: string;
  };
  type RecertApiReceipt = {
    receiptId: string;
    nodeId: string;
    score: number;
    passed: boolean;
    phases: Array<{ phase: string; ok: boolean; error?: string }>;
    tag: string;
    ts: string;
  };
  const [recertLoading, setRecertLoading] = useState<Record<string, boolean>>({});
  const [recertReceipts, setRecertReceipts] = useState<RecertReceipt[]>([]);
  const [recertHistoryLoading, setRecertHistoryLoading] = useState(false);
  const [recertLatest, setRecertLatest] = useState<Record<string, RecertApiReceipt>>({});

  const loadRecertHistory = useCallback(async () => {
    setRecertHistoryLoading(true);
    try {
      const token = await getApiToken?.();
      if (!token) return;
      const authHeaders: HeadersInit = { Authorization: `Bearer ${token}` };
      const r = await fetch(`${API}/api/kojie/pi/recertify/history?limit=20`, { headers: authHeaders });
      const d = await r.json();
      if (d?.ok && Array.isArray(d.receipts)) setRecertReceipts(d.receipts as RecertReceipt[]);
    } catch { /* silent */ } finally { setRecertHistoryLoading(false); }
  }, [getApiToken]);

  const triggerRecertify = useCallback(async (nodeId: string) => {
    setRecertLoading(prev => ({ ...prev, [nodeId]: true }));
    try {
      const token = typeof localStorage !== "undefined" ? (localStorage.getItem("gp_token") ?? "") : "";
      const authHeaders: HeadersInit = token
        ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
        : { "Content-Type": "application/json" };
      const r = await fetch(
        `${API}/api/kojie/pi/recertify?nodeId=${encodeURIComponent(nodeId)}`,
        { method: "POST", headers: authHeaders },
      );
      const d = await r.json();
      if (d?.ok && d.receipt) {
        setRecertLatest(prev => ({ ...prev, [nodeId]: d.receipt as RecertApiReceipt }));
        // Refresh history list
        await loadRecertHistory();
      }
    } catch { /* silent */ } finally {
      setRecertLoading(prev => ({ ...prev, [nodeId]: false }));
    }
  }, [loadRecertHistory]);

  const [notifyState, setNotifyState] = useState<"idle" | "sending" | "ok" | "err">("idle");
  const [notifyMsg, setNotifyMsg] = useState("");
  const [activeTab, setActiveTabState] = useState<"installation" | "pi-scripts" | "fleet-deploy">(() => {
    const requested = new URLSearchParams(window.location.search).get("workspace");
    return requested === "pi-scripts" || requested === "fleet-deploy" ? requested : "installation";
  });
  const [legacyInstallOpen, setLegacyInstallOpen] = useState(false);
  const setActiveTab = (tab: typeof activeTab) => {
    setActiveTabState(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("workspace", tab);
    window.history.replaceState(window.history.state, "", url);
  };
  const [installMode, setInstallMode] = useState<InstallMode>("hub");
  const [preferredEdgePlatform, setPreferredEdgePlatform] = useState<EdgePlatform>("pi");
  const [showGovModal, setShowGovModal] = useState(false);
  const [showSovereignPi, setShowSovereignPi] = useState(false);
  const [hubCategory, setHubCategory] = useState<string>("all");
  const [hubSearch, setHubSearch] = useState("");

  const q = hubSearch.toLowerCase().trim();
  const filteredSections = (SECTIONS_META as readonly SectionMeta[]).filter(s => {
    const catMatch = hubCategory === "all" || (s.cats as readonly string[]).includes(hubCategory);
    const kwMatch = !q || (s.kws as readonly string[]).some(k => k.includes(q)) || s.label.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q);
    return catMatch && kwMatch;
  });
  const isFiltering = !!q || hubCategory !== "all";

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const r = await fetch(`${API}/api/kojie/status`);
      if (!r.ok) throw new Error(`Service observations unavailable (HTTP ${r.status}).`);
      const d = await r.json();
      if (!d || !Array.isArray(d.systems)) throw new Error("Service observations returned an invalid response.");
      setStatus(d);
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : "Service observations unavailable.");
    } finally { setStatusLoading(false); }
  }, []);

  const loadMesh = useCallback(async () => {
    setMeshLoading(true);
    setMeshError(null);
    try {
      const r = await fetch(`${API}/api/pi-mesh/topology`);
      if (!r.ok) throw new Error(`Mesh observations unavailable (HTTP ${r.status}).`);
      const d = await r.json();
      if (!d || !Array.isArray(d.peers) || !Array.isArray(d.links) ||
          !Array.isArray(d.partitions) || !Array.isArray(d.offlineQueue) ||
          !d.summary || !["totalPeers", "activePeers", "activeLinks", "pendingOfflineReceipts", "openPartitions"]
            .every(key => typeof d.summary[key] === "number")) {
        throw new Error("Mesh observations returned an incomplete response.");
      }
      setMesh(d);
    } catch (error) {
      setMeshError(error instanceof Error ? error.message : "Mesh observations unavailable.");
    } finally { setMeshLoading(false); }
  }, []);

  const loadArcsCert = useCallback(async () => {
    try {
      const [certRes, scoreRes] = await Promise.all([
        fetch(`${API}/api/arc/node-cert`),
        fetch(`${API}/api/arc/score`),
      ]);
      const certData = await certRes.json();
      const scoreData = await scoreRes.json();
      if (certData?.ok) setArcsCert(certData as ArcsCertData);
      if (scoreData?.ok) setArcsScore(scoreData as ArcsScoreData);
    } catch { /* silent — badge shows UNCERTIFIED */ }
  }, []);

  const loadPentestNodes = useCallback(async () => {
    setPentestNodesLoading(true);
    try {
      const token = await getApiToken?.();
      if (!token) return;
      const authHeaders: HeadersInit = { Authorization: `Bearer ${token}` };
      const [nodesRes, statusRes, wupRes] = await Promise.all([
        fetch(`${API}/api/kojie/pentest/nodes`, { headers: authHeaders }),
        fetch(`${API}/api/kojie/pentest/status`, { headers: authHeaders }),
        fetch(`${API}/wup/fleet`, { headers: authHeaders }).catch(() => null),
      ]);
      const nd = await nodesRes.json();
      const sd = await statusRes.json();
      if (nd?.ok) setPentestNodes(nd);
      if (sd?.ok) setPentestFleetStatus(sd);
      if (wupRes?.ok) {
        const wd = await wupRes.json().catch(() => null);
        if (wd?.nodes) setWupFleet(wd as WupFleetData);
      }
    } catch { /* silent */ } finally { setPentestNodesLoading(false); }
  }, [getApiToken]);

  useEffect(() => {
    if (isKojie) { loadStatus(); loadMesh(); loadArcsCert(); }
  }, [isKojie, loadStatus, loadMesh, loadArcsCert]);
  useEffect(() => {
    if (isKojie && isLoaded && isSignedIn && apiSessionStatus === "ready") {
      void loadPentestNodes(); void loadRecertHistory();
    }
  }, [isKojie, isLoaded, isSignedIn, apiSessionStatus, loadPentestNodes, loadRecertHistory]);

  // ── Computed install wizard command ─────────────────────────────────────────
  const ptFlags = [
    ...(ptWithMsf    ? ["--with-msf"]                    : []),
    ...(ptSkipTools  ? ["--skip-tools"]                   : []),
    ptTier !== "enterprise" ? [`--pi-tier=${ptTier}`]     : [],
  ].flat();
  // Appended to the generated curl | bash command so user-selected toggles are honoured.
  const ptFlagSuffix = ptFlags.length ? ` -s -- ${ptFlags.join(" ")}` : "";

  const sendTestNotification = async () => {
    setNotifyState("sending");
    try {
      const r = await fetch(`${API}/api/kojie/notify/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "resend", email: userEmail }),
      });
      const d = await r.json();
      if (d.ok) {
        setNotifyState("ok");
        setNotifyMsg("Test email sent via Resend ✓");
      } else {
        setNotifyState("err");
        setNotifyMsg(d.error ?? "Send failed");
      }
    } catch (e) {
      setNotifyState("err");
      setNotifyMsg(e instanceof Error ? e.message : "Network error");
    }
    setTimeout(() => setNotifyState("idle"), 5000);
  };

  // ── Auth gate ────────────────────────────────────────────────────────────────
  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#070711]">
        <div className="w-8 h-8 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#070711]">
        <div className="text-center">
          <Lock className="w-10 h-10 text-amber-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-cyan-300 mb-2">Guardian Posse Hub</h1>
          <p className="text-slate-300 font-semibold mb-2">Sign in required</p>
          <button onClick={() => setLoc("/sign-in?redirect_url=/kojie")} className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold">Sign In</button>
        </div>
      </div>
    );
  }

  if (!isKojie) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#070711]">
        <div className="text-center max-w-sm">
          <ShieldCheck className="w-10 h-10 text-rose-400 mx-auto mb-4" />
          <h1 className="text-slate-200 font-bold mb-2">Guardian Posse Hub — Restricted Access</h1>
          <p className="text-slate-500 text-sm">This area is restricted to authorized Guardian Posse identities.</p>
        </div>
      </div>
    );
  }

  // ── Authenticated KOJIE view ─────────────────────────────────────────────────
  return (
    <div className="gp-nuclear-brand gp-forest-stage min-h-screen text-slate-100" data-testid="page-kojie-hub">
      <details className="mx-auto max-w-6xl px-6 pt-4">
        <summary className="cursor-pointer text-xs text-slate-400">Advanced navigation and native diagnostics</summary>
      <NucleusOperatorTelemetry compact />
      <div className="mx-auto max-w-6xl px-6 pt-4"><NativeBridgeResults /></div>
      <nav aria-label="Guardian Posse Hub tools" className="mx-auto max-w-6xl px-6 pt-4 flex flex-wrap gap-4 text-sm text-cyan-300">
        <Link href="/">Guardian Posse home</Link>
        <Link href="/pi-crossover-provision">Add a Pi</Link>
        <Link href="/full-hub-install">Full Hub installation</Link>
        <Link href="/pi-telemetry">Pi telemetry</Link>
        <Link href="/sovereign-hub">Edge Control Center</Link>
        <Link href="/kojie-tools/audit-trail">PCM Chain</Link>
        <Link href="/trust">Trust</Link>
        <Link href="/nucleus-codec-attestation">Nucleus</Link>
        <Link href="/about">About</Link>
      </nav>
      <div className="mx-auto max-w-6xl px-6 pt-4">
        <Link href="/hub-governance" data-testid="link-hub-governance" className="text-sm text-amber-300 underline">
          Open Mac Hub Operator View
        </Link>
        <span className="mx-3 text-slate-600">|</span>
        <Link href="/governance-chains" data-testid="link-governance-chains" className="text-sm text-amber-300 underline">Governance Chains</Link>
        <span className="mx-3 text-slate-600">|</span>
        <Link href="/verigate-admission" data-testid="link-verigate-admission" className="text-sm text-amber-300 underline">VeriGate Admission Prep</Link>
      </div>
      </details>
      {/* ── Identity Banner ────────────────────────────────────────────────── */}
      <div className="gp-forest-panel gp-green-chrome px-6 py-8">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 shrink-0 rounded-2xl bg-cyan-950/70 border border-cyan-700/60 flex items-center justify-center p-2">
              <img src="/guardian-posse-logo.png" alt="Guardian Posse" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-3 mb-1">
                <Trefoil size={26} />
                <h1 className="gp-forest-display gp-forest-gold text-4xl font-bold">Guardian Posse Hub</h1>
              </div>
              <p className="gp-forest-mint text-sm">AI Governance · AI Cybersecurity</p>
              <p className="text-slate-400 text-xs mt-1">MacBook Pro decoder Hub · Mac mini / Mac Studio alternative · Pi 1 and Pi 2 · product installation guides.</p>
            </div>
          </div>
          <div className="text-xs text-slate-400">
            <p>Authorized operator workspace</p>
            <p className="mt-1">Commercially licensed Guardian Posse tools</p>
            <a href={resolveHubUrl("/sovereign-wl-composer/launch")} data-testid="link-operator-white-label" className="gp-forest-gold mt-3 inline-flex rounded-md border border-current px-3 py-2 font-semibold hover:bg-white/10">White Label Workspaces</a>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8 space-y-10">

        <details className="rounded-xl border border-slate-800 p-4">
          <summary className="cursor-pointer text-sm text-slate-300">Operational status, Edge and legacy setup navigation</summary>
          <div className="mt-4 space-y-6">
        <GridPiBridge />

        {/* ── Family Status ───────────────────────────────────────────────── */}
        <section>
          <SectionHeader icon={Activity} label="Service observations" color="cyan" />
          <p className="mt-2 mb-3 text-xs text-slate-400">API observations do not prove native installation, device authority or production acceptance.</p>
          {statusError && <p role="alert" className="mb-3 text-xs text-rose-300">{statusError}{status ? " Showing the last successful snapshot; current state is unknown." : " Current state is unknown."}</p>}
          <div className="flex items-center justify-between mb-4">
            {status && !statusLoading && Array.isArray(status.systems) && (
              <div className="flex items-center gap-2">
                <StatusDot ok={status.upCount === status.total} />
                <span className="text-sm text-slate-400">{status.upCount}/{status.total} systems online</span>
              </div>
            )}
            {!status && !statusLoading && <div />}
            <button
              onClick={loadStatus}
              disabled={statusLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {statusLoading && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 h-20 animate-pulse" />
              ))}
            </div>
          )}

          {status && !statusLoading && Array.isArray(status.systems) && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {status.systems.map((s) => <SystemCard key={s.label} s={s} />)}
              {/* Static GP_RTOS card — harness runs via script, not a live endpoint */}
              <div className="rounded-xl border border-amber-800/50 bg-amber-950/20 p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-200 text-sm font-semibold">GP_RTOS Harness</span>
                  <span className="text-xs text-slate-400 font-mono">REFERENCE</span>
                </div>
                <div className="text-xs text-slate-500">Hosted harness reference; no current target result in this card.</div>
              </div>
              <div className="rounded-xl border border-cyan-800/50 bg-cyan-950/20 p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-200 text-sm font-semibold">PCM^RTOS Testbed</span>
                  <span className="text-xs text-slate-400 font-mono">REFERENCE</span>
                </div>
                <div className="text-xs text-slate-500">Nucleus + PCM testbed; live qualification is separate.</div>
              </div>
            </div>
          )}

          {status?.receipt && (
            <div className="mt-3 rounded-lg bg-slate-900/60 border border-slate-800 p-3 flex items-center gap-3">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              <span className="font-mono text-xs text-slate-500">
                {status.receipt.type} · hmac: {status.receipt.hmac.slice(0, 16)}… · {status.receipt.ts}
              </span>
            </div>
          )}
        </section>

        <EdgePresencePanel onOpenEdgeInstall={() => {
          setLegacyInstallOpen(true);
          setActiveTab("installation");
          setInstallMode("edge");
          setPreferredEdgePlatform("macmini");
          window.setTimeout(() => document.getElementById("kojie-install-process")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
        }} />

        {/* ── Unified installation process ──────────────────────────────────── */}
        <InstallProcessNav
          active={activeTab === "pi-scripts" ? "pi" : installMode}
          onSelect={process => {
            if (process === "pi") {
              setActiveTab("pi-scripts");
              window.setTimeout(() => document.getElementById("hub-section-pi-deploy")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
            } else {
              setLegacyInstallOpen(true);
              setInstallMode(process);
              setActiveTab("installation");
            }
          }}
        />
          </div>
        </details>

        {/* ── Hub Tab Switcher ─────────────────────────────────────────────── */}
        <Tabs value={activeTab} onValueChange={value => setActiveTab(value as typeof activeTab)}>
        <TabsList aria-label="Hub workspaces" className="flex h-auto w-full gap-1 p-1 rounded-xl bg-slate-900/60 border border-slate-800">
          {([
             { id: "installation" as const, label: "Installation",  sub: "Hub · Edge · installers" },
             { id: "pi-scripts"   as const, label: "Pi Installer & Scripts",    sub: "Deploy cards · training packs" },
            { id: "fleet-deploy" as const, label: "Fleet Deploy",  sub: "Nodes · configuration" },
          ] as const).map(tab => (
            <TabsTrigger key={tab.id} value={tab.id}
              className={`flex-1 min-w-0 whitespace-normal py-2.5 px-2 rounded-lg text-xs font-bold transition-all flex flex-col items-center gap-0.5 data-[state=active]:bg-cyan-700 data-[state=active]:text-white ${
                activeTab === tab.id
                  ? "bg-cyan-700 text-white shadow"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
              }`}>
              <span>{tab.label}</span>
              <span className={`hidden sm:block text-[10px] font-normal ${activeTab === tab.id ? "text-cyan-200/70" : "text-slate-500"}`}>{tab.sub}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ── Installation Tab ─────────────────────────────────────────────── */}
        {activeTab === "installation" && (
          <TabsContent value="installation">
          <InstallationStart
            onOpenAdvanced={() => setActiveTab("pi-scripts")}
            macFlow={<FullHubInstallFlow apiBase={API} />}
          />
          <details open={legacyInstallOpen} onToggle={event => setLegacyInstallOpen(event.currentTarget.open)}
            className="mt-6 rounded-xl border border-slate-800 p-3">
            <summary className="cursor-pointer text-xs font-semibold text-slate-300">Edge, Pi and legacy installation options</summary>
          <InstallationTab
            mode={installMode}
            onModeChange={setInstallMode}
            preferredEdgePlatform={preferredEdgePlatform}
            onSwitchToScripts={() => {
              setActiveTab("pi-scripts");
              window.setTimeout(() => document.getElementById("hub-section-pi-deploy")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
            }}
          />
          </details>
          </TabsContent>
        )}

        {/* ── Fleet Deploy Tab ─────────────────────────────────────────────── */}
        {activeTab === "fleet-deploy" && (
          <TabsContent value="fleet-deploy">
          <FleetDeployTab userEmail={userEmail ?? ""} API={API} />
          </TabsContent>
        )}

        {activeTab === "pi-scripts" && (<TabsContent value="pi-scripts">

        {/* ── Hub Search + Category Filter ─────────────────────────────────── */}
        <div className="space-y-3">
          {/* Search input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={hubSearch}
              onChange={e => setHubSearch(e.target.value)}
              placeholder="Search sections — Pi, WiFi, compliance, comms, patent…"
              className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-slate-900/60 border border-slate-700 text-slate-200 text-sm placeholder-slate-600 focus:outline-none focus:border-amber-600/60 transition-colors"
            />
            {hubSearch && (
              <button onClick={() => setHubSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors">
                <XIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category chips */}
          <div className="flex flex-wrap gap-2">
            {CATEGORY_CHIPS.map(c => (
              <button key={c.id} onClick={() => setHubCategory(c.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${hubCategory === c.id ? c.active : c.inactive}`}>
                {c.label}
              </button>
            ))}
          </div>

          {/* Filtered results index */}
          {isFiltering && (
            <div className="space-y-2 pt-1">
              <p className="text-slate-500 text-xs font-semibold uppercase tracking-wide">
                {filteredSections.length} section{filteredSections.length !== 1 ? "s" : ""} match
                {hubCategory !== "all" ? ` · ${CATEGORY_CHIPS.find(c => c.id === hubCategory)?.label}` : ""}
                {q ? ` · "${hubSearch}"` : ""}
              </p>
              {filteredSections.length === 0 ? (
                <p className="text-slate-600 text-sm">No sections match — try a different term or click <button className="text-amber-400 hover:text-amber-300 underline" onClick={() => { setHubSearch(""); setHubCategory("all"); }}>All</button>.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {filteredSections.map(s => {
                    const isNew = "isNew" in s && s.isNew;
                    const href = "href" in s ? s.href as string : undefined;
                    return (
                      <button key={s.id}
                        onClick={() => {
                          if (href) { window.open(href, "_blank"); return; }
                          setHubSearch(""); setHubCategory("all");
                          setTimeout(() => document.getElementById(`hub-section-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
                        }}
                        className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all hover:bg-slate-800/60 ${isNew ? "border-amber-600/50 bg-amber-950/10" : "border-slate-700/50 bg-slate-900/40"}`}>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-100 text-xs font-bold leading-tight">{s.label}</span>
                            {isNew && <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-700/80 text-amber-200 uppercase tracking-wide">NEW</span>}
                            {href && <ExternalLink className="w-2.5 h-2.5 text-slate-500 flex-shrink-0" />}
                          </div>
                          <div className="text-slate-500 text-[10px] mt-0.5 leading-tight">{s.desc}</div>
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {(s.cats as readonly string[]).map(cat => (
                              <span key={cat} className="text-[9px] font-mono px-1 py-0.5 rounded border border-slate-700 text-slate-500">{cat}</span>
                            ))}
                          </div>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-600 flex-shrink-0 mt-0.5" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Pi Installer & Deploy Center ──────────────────────────────────── */}
        <section id="hub-section-pi-deploy" className="flex flex-col gap-8">
           <SectionHeader icon={Cpu} label="Pi Installer & Deploy Center — Sovereign Edge Intelligence" color="amber" />
          <p className="text-slate-500 text-sm -mt-4">
            One-click install scripts for every Pi deployment type. Each script installs the domain-specific PCM^RTOS agent, wires systemd auto-start, and begins generating patent-chain receipts immediately.
            Navigate here on your Pi to download — or copy the curl one-liner.
          </p>

          {/* ── SovereignPi Hardware Series — collapsible ──────────────────── */}
          <div id="hub-section-sovereignpi">
            <button
              onClick={() => setShowSovereignPi(v => !v)}
              className="w-full flex items-center gap-2 rounded-xl border border-amber-800/40 bg-amber-950/10 hover:bg-amber-950/20 px-4 py-3 text-left transition-colors group"
            >
              <Star className="w-4 h-4 text-amber-400 flex-shrink-0" />
              <span className="text-amber-300 font-bold text-sm uppercase tracking-wide">SovereignPi Hardware Series</span>
              <span className="text-xs font-mono text-slate-500 ml-1">GP-#1847–#1853</span>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-700/80 text-amber-200 uppercase tracking-wide ml-1">NEW</span>
              <span className="ml-auto text-xs text-slate-500 group-hover:text-slate-300 transition-colors">
                {showSovereignPi ? "Hide 7 nodes ▲" : "Show 7 nodes ▼"}
              </span>
            </button>

            {showSovereignPi && (
              <div className="mt-4 space-y-4">
                <p className="text-slate-500 text-xs leading-relaxed">
                  7 purpose-built SovereignPi hardware nodes — each ships a dedicated agent, systemd service, and CRTA receipt chain.
                  Run the one-liner to be operational in under 5 minutes.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <DeployCard
                    target="fpe-harvest-pi"
                    label="FPE-HARVEST-Pi"
                    description="Forward Plan Engine data harvester — project metrics + simulation telemetry to hub every 30 s"
                    family="SovereignPi"
                    gpRange="GP-#1847"
                    useCase="Deploys alongside a Forward Plan Engine instance to harvest project schedule data, critical-path metrics, and simulation results in real time. Generates FPEH-CR receipts binding projectCount, activeSimulations, and criticalActivities to the PCM^RTOS chain. Fully offline-capable with queue-and-forward to hub when connectivity is restored."
                    regulations={["FPEH-CR", "FAM-PMN", "PCM^RTOS", "CRTA-anchored"]}
                    color="orange"
                    icon={Layers}
                    arcsCert={arcsCert}
                    arcsScore={arcsScore}
                  />
                  <DeployCard
                    target="gp-hub-pi"
                    label="GP-HUB-Pi Pro"
                    description="Full GP command hub node — all GP services on dedicated Pi hardware"
                    family="SovereignPi"
                    gpRange="GP-#1848"
                    useCase="Turns a Raspberry Pi 4/5 into a full Guardian Posse command hub: GP relay, PCM^RTOS receipt chain, mesh peer registry, and Nucleus encoder/decoder all run on-device. Generates GHUB-CR heartbeat receipts every 60 s binding uptime, memory posture, and mesh peer count. Acts as the anchor point for field agents in the same Pi mesh."
                    regulations={["GHUB-CR", "FAM-PMN", "PCM^RTOS", "GP Relay"]}
                    color="violet"
                    icon={ServerIcon}
                    arcsCert={arcsCert}
                    arcsScore={arcsScore}
                  />
                  <DeployCard
                    target="mint-pi"
                    label="MINT-Pi Industrial"
                    description="MINT sovereign mesh networking for industrial Pi deployments"
                    family="SovereignPi"
                    gpRange="GP-#1849"
                    useCase="Deploys the MINT networking stack on a Pi, continuously mapping every active network interface and generating MNTX-CR receipts that bind interface MAC addresses, IP assignments, and peer topology. Designed for industrial environments where network interface inventory must be continuously attested under NERC CIP-007 and IEC 62443."
                    regulations={["MNTX-CR", "FAM-PMN", "NERC CIP-007", "IEC 62443"]}
                    color="teal"
                    icon={Network}
                    arcsCert={arcsCert}
                    arcsScore={arcsScore}
                  />
                  <DeployCard
                    target="pentest-pi-elite"
                    label="PenTest-Pi Elite"
                    description="Enhanced pentest node — full HAK5 suite + PTEX-CR receipt chain"
                    family="SovereignPi"
                    gpRange="GP-#1850"
                    useCase="Extends the standard Pentest Pi with the full offensive toolkit (nmap, masscan, tcpdump, tshark, kismet, aircrack-ng, hashcat) and generates PTEX-CR receipts on every tool invocation. Each tool execution is attested before and after use — PTEX-CR binds tool inventory hash to the PCM^RTOS chain, auditable by name, version, and execution context. Designed for CMMC L2 scoped penetration testing."
                    regulations={["PTEX-CR", "CMMC L2 CA.2.157", "NIST SP 800-115", "PCI DSS 11.3"]}
                    color="red"
                    icon={Target}
                    arcsCert={arcsCert}
                    arcsScore={arcsScore}
                  />
                  <DeployCard
                    target="pcm-signal-pi"
                    label="PCM-SIGNAL-Pi"
                    description="PCM^RTOS signal processing + RF spectrum intelligence on Pi hardware"
                    family="SovereignPi"
                    gpRange="GP-#1851"
                    useCase="Deploys a PCM^RTOS signal processing agent that captures RF telemetry (RTL-SDR compatible), generates PCMS-CR receipts binding frequency, power, SNR, and codec bandwidth to the chain every 10 seconds. Designed for spectrum intelligence and PCM codec performance attestation in field deployments. Integrates with the Nucleus encoder/decoder for compressed telemetry relay."
                    regulations={["PCMS-CR", "PCM^RTOS", "FAA Part 15", "FCC CFR 47"]}
                    color="sky"
                    icon={Radio}
                    arcsCert={arcsCert}
                    arcsScore={arcsScore}
                  />
                  <DeployCard
                    target="postquantum-pi"
                    label="PostQuantum-Pi"
                    description="ML-KEM-768 + ML-DSA-65 sovereign key vault on Pi hardware — CNSA 2.0"
                    family="SovereignPi"
                    gpRange="GP-#1852"
                    useCase="Manages a post-quantum key vault directly on Pi hardware — ML-KEM-768 key encapsulation and ML-DSA-65 digital signature offline. Rotates session keys every hour and generates PQPI-CR receipts binding the key rotation count and seed hash to the PCM^RTOS chain. CNSA 2.0 ready: no cloud dependency, no third-party HSM. Seed material stays in a chmod 600 file on local flash."
                    regulations={["PQPI-CR", "CNSA 2.0", "NIST FIPS 203", "NIST FIPS 204"]}
                    color="violet"
                    icon={Key}
                    arcsCert={arcsCert}
                    arcsScore={arcsScore}
                  />
                  <DeployCard
                    target="cmmc-pi"
                    label="CMMC-Pi"
                    description="CMMC Level 2 continuous monitoring node — evidence chain every 5 min"
                    family="SovereignPi"
                    gpRange="GP-#1853"
                    useCase="Runs a continuous CMMC L2 assessment on the host Pi every 5 minutes: checks AC.L2-3.1.1 (no empty passwords), AU.L2-3.3.1 (auditd active), CM.L2-3.4.1 (packages current), IA.L2-3.5.3 (SSH key-only), and SC.L2-3.13.5 (firewall active). Generates CCPI-CR receipts binding passing/total practice count and per-practice results to the PCM^RTOS chain. Any regression fires a receipt immediately."
                    regulations={["CCPI-CR", "CMMC L2", "NIST SP 800-171", "DFARS 252.204-7012"]}
                    color="green"
                    icon={ShieldCheck}
                    arcsCert={arcsCert}
                    arcsScore={arcsScore}
                  />
                </div>
                {/* ── Live fleet attestation panel ─────────────────────────── */}
                <GlobalFleetPanel />
                <SovereignPiFleetPanel />
              </div>
            )}
          </div>

          {/* ── General Fleet ─────────────────────────────────────────────── */}
          {/* Pi1 / Pi2 install scripts embed live API keys — super-admin only */}
          {isSuperAdmin && (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Cpu className="w-4 h-4 text-amber-400" />
              <span className="text-amber-300 font-bold text-sm uppercase tracking-wide">General Fleet — FAM-PMN</span>
              <span className="ml-auto text-xs font-mono text-slate-500">GP-#1398–#1407</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <PiCard target="pi1" label="KOJIE Pi1 — Full Hub" />
              <PiCard target="pi2" label="KOJIE Pi2 — Field Agent" />
            </div>
          </div>
          )}

          {/* ── Personal Hub Networking — FAM-PHN ─────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Network className="w-4 h-4 text-teal-400" />
              <span className="text-teal-300 font-bold text-sm uppercase tracking-wide">Personal Hub Networking — FAM-PHN</span>
              <span className="ml-auto text-xs font-mono text-slate-500">GP-#2010–#2019</span>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-700/80 text-teal-200 uppercase tracking-wide ml-1">NEW</span>
            </div>
            <p className="text-slate-500 text-xs mb-4 leading-relaxed">
              Your own hardware on the chain. Installs WireGuard, nftables, and the PHNX-CR receipt daemon on your Pi.
              Every network interface, tunnel, firewall rule, and packet inspection event is sealed and sent to the hub every 5 minutes.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DeployCard
                target="personal-hub-networking-pi"
                label="Personal Hub Networking Pi"
                description="WireGuard + nftables + PHNX-CR posture receipts — your hardware, your chain"
                family="FAM-PHN"
                gpRange="GP-#2010–#2019"
                useCase="Turns your personal Raspberry Pi into a fully attested network hub. Installs WireGuard for post-quantum-ready tunnel attestation (WGAT-CR), nftables for firewall rule witnessing (HNFW-CR), bandwidth ledger (HBWL-CR), hardware identity lock (HSID-CR), and packet inspection (HPSI-CR). The gp-phn-agent systemd timer fires every 5 minutes and sends a PHNX-CR master posture receipt to the hub — sealing all 9 sub-receipts into one auditor-ready bundle. Your Pi serial + NIC MAC + hostname are triple-locked into HSID-CR at every boot. No cloud dependency. Patent pending: GP-NP-113."
                regulations={["NIST SP 800-53 CM-8", "NERC CIP-007-6", "CNSA 2.0", "NIST FIPS 203"]}
                color="teal"
                icon={Network}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
            </div>
          </div>

          {/* ── macOS Fleet ───────────────────────────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Monitor className="w-4 h-4 text-sky-400" />
              <span className="text-sky-300 font-bold text-sm uppercase tracking-wide">macOS Fleet — Full Hub · Edge Relay</span>
              <span className="ml-auto text-xs font-mono text-slate-500">Homebrew · LaunchAgents · PCM^RTOS</span>
              <button
                onClick={() => setShowGovModal(true)}
                className="ml-3 flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 px-3 py-1 text-xs font-semibold text-white transition-colors"
              >
                Run Governor Chain
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <MacHubCard />
              <MacMiniEdgeCard />
            </div>
          </div>

          {/* ── Nuclear D&D Monitor ────────────────────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Atom className="w-4 h-4 text-red-400" />
              <span className="text-red-300 font-bold text-sm uppercase tracking-wide">Nuclear D&D Monitor — FAM-NDP</span>
              <span className="ml-auto text-xs font-mono text-slate-500">GP-#1408–#1417</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DeployCard
                target="nuclear-dnd"
                label="Nuclear D&D Pi — Radiation Monitor"
                description="Geiger counter + contamination detector + waste package chain"
                family="FAM-NDP"
                gpRange="GP-#1408–#1417"
                useCase="Deploy at a D&D site to generate NRC-ready evidence chains: NDPRA radiation area receipts (10 CFR 835), NDPCS MARSSIM contamination survey anchors, NDPWP waste package custody chain (10 CFR 61), and NDPCA criticality monitoring attestation (ANSI/ANS-8.1). Fully offline-capable via NDPOF queue."
                regulations={["10 CFR 835", "10 CFR 61", "MARSSIM", "ANSI/ANS-8.1"]}
                trainingPack="nuclear-dnd"
                color="red"
                icon={Atom}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
              <DeployCard
                target="sfp-guardian"
                label="Spent Fuel Pool Guardian Pi"
                description="SFP temp · level · dose rate · neutron flux — 15-second safety poll"
                family="FAM-NDP"
                gpRange="GP-#1408, #1412"
                useCase="Safety-critical 15-second polling for Spent Fuel Pool parameters per post-Fukushima requirements. Generates NDPRA dose rate receipts citing 10 CFR 50.65(a)(2) and NDPCA neutron flux attestations per ANSI/ANS-8.1. Alerts on temperature >60°C (GDC-44) and level below minimum shielding depth."
                regulations={["10 CFR 50.65", "GDC-44", "10 CFR 50.54(hh)(2)", "ANSI/ANS-8.1"]}
                color="orange"
                icon={Droplets}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
            </div>
          </div>

          {/* ── DOE Facility Intelligence ──────────────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Thermometer className="w-4 h-4 text-blue-400" />
              <span className="text-blue-300 font-bold text-sm uppercase tracking-wide">DOE Facility Intelligence — FAM-DFI</span>
              <span className="ml-auto text-xs font-mono text-slate-500">GP-#1418–#1427</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DeployCard
                target="doe-facility"
                label="DOE Facility Intelligence Pi"
                description="OT monitoring · temperature/humidity · stack emissions · CMMC L2"
                family="FAM-DFI"
                gpRange="GP-#1418–#1427"
                useCase="Continuous DOE facility compliance: DFICA controlled-area access receipts (DOE Order 473.3), DFIOT OT network anomaly attestation (NERC CIP-007 + DOE 205.1C), DFITM environmental monitoring (10 CFR 50.65), DFIEE stack emission chain (DOE Order 450.2), and DFICM CMMC L2 continuous monitoring receipts — all anchored to PCM^RTOS."
                regulations={["DOE O 473.3", "DOE O 450.2", "DOE O 205.1C", "NERC CIP-007", "CMMC L2"]}
                trainingPack="doe-facility"
                color="blue"
                icon={Thermometer}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
              <DeployCard
                target="ot-sensor"
                label="OT Security Sensor Pi"
                description="Passive Modbus · DNP3 · IEC 61850 monitoring · scan detection"
                family="FAM-DFI"
                gpRange="GP-#1419"
                useCase="Passive industrial protocol monitoring using tcpdump on the OT network interface. Detects unexpected Modbus master IPs, DNP3 SAv5 bypass attempts, port scan patterns, and multi-protocol reconnaissance campaigns. Generates DFIOT-CR receipts citing NERC CIP-007 and CISA CPG 2.O before any alert action is taken — pre-incident evidence chain."
                regulations={["NERC CIP-007", "CISA CPG 2.O", "DOE O 205.1C", "10 CFR 73.54"]}
                trainingPack="ot-security"
                color="violet"
                icon={ShieldAlert}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
            </div>
          </div>

          {/* ── MCP Documentation Server ──────────────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <BookOpen className="w-4 h-4 text-indigo-400" />
              <span className="text-indigo-300 font-bold text-sm uppercase tracking-wide">MCP Documentation Server — Sovereign Doc Routing</span>
              <span className="ml-auto text-xs font-mono text-slate-500">FAM-ARC · FAM-PMN bridge</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DeployCard
                target="mcp-doc-server"
                label="MCP Documentation Server Pi"
                description="Model Context Protocol doc router · offline bundles · field-agent AI grounding"
                family="FAM-ARC"
                gpRange="GP-#1493–#1502"
                useCase="Runs a local Model Context Protocol (MCP) server that routes documentation queries from field AI agents (Cursor, Claude Desktop, local Ollama) to offline documentation bundles — GP patent families, CMMC L2 controls, NRC regulatory guides, IEC standards excerpts. Field engineers get AI-powered doc lookup without cloud connectivity. Generates MCP-REQ-CR receipts for every doc query, proving which knowledge bases grounded each AI response. Bridges to Pi1 hub to sync new doc bundles over the mesh."
                regulations={["MCP Protocol", "CMMC L2 AC.2.005", "NIST AI RMF GOVERN 1.7", "FAM-ARC"]}
                trainingPack="arcs-certification"
                color="teal"
                icon={ServerIcon}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
              <DeployCard
                target="mcp-relay-bridge"
                label="MCP-to-Relay Bridge Pi"
                description="GP relay ↔ MCP bridge · multi-agent doc mesh · CRTA-anchored query log"
                family="FAM-ARC"
                gpRange="GP-#1498"
                useCase="Extends the MCP Doc Server into a multi-node documentation mesh. Each Pi on the mesh registers its local doc bundles with the MCP-to-Relay Bridge, which maintains a federated index. When a field AI agent queries a document not available locally, the bridge relays the query (via GP relay, not cloud) to the nearest Pi that has the bundle. Every relay hop generates a MCP-RELAY-CR receipt, creating an auditable chain of which Pi served which knowledge to which AI agent."
                regulations={["MCP Protocol", "NIST SP 800-82", "FAM-PMN mesh", "FAM-ARC"]}
                color="sky"
                icon={Network}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
            </div>
          </div>

          {/* ── ARCS Rapid Certification ──────────────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <ShieldCheck className="w-4 h-4 text-teal-400" />
              <span className="text-teal-300 font-bold text-sm uppercase tracking-wide">ARCS Rapid Certification — FAM-ARC</span>
              <span className="ml-auto text-xs font-mono text-slate-500">GP-#1493–#1502</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DeployCard
                target="arcs-certifier"
                label="ARCS Node Certifier Pi"
                description="Self-certifying mesh node · CMMC L2 posture · ARCS-CR receipt chain"
                family="FAM-ARC"
                gpRange="GP-#1493–#1502"
                useCase="Deploy one ARCS Certifier Pi per mesh segment. On first boot it generates five chained receipts — hardware fingerprint (ARCSHW-CR), SBOM hash (ARCSSBOM-CR), secure-boot attestation (ARCSSB-CR), CMMC L2 pre-posture assessment (ARCSCM-CR), and sovereignty declaration (ARCSSD-CR). The Pi1 hub refuses telemetry relay from any node that has not yet posted a valid ARCS-CR chain. Inspired by DARPA ARCOS; adapted for edge Pi hardware under CMMC L2 and NIST SP 800-171."
                regulations={["CMMC L2", "NIST SP 800-171", "FIPS 140-2", "NIST SP 800-82"]}
                trainingPack="arcs-certification"
                color="teal"
                icon={ShieldCheck}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
              <DeployCard
                target="arcs-mesh-monitor"
                label="Pi Mesh Integrity Monitor"
                description="Topology watchdog · uncertified-node detection · ARCS-MESH-CR chain"
                family="FAM-ARC"
                gpRange="GP-#1498"
                useCase="Runs alongside Pi1 hub. Polls every registered mesh node every 60 seconds — records node count, connectivity graph hash, latency p95, and offline-queue depth. Generates ARCS-INTRUDER-CR if an uncertified node joins the mesh, ARCS-OFFLINE-CR if a certified node goes dark for more than 3 polls (citing NIST SP 800-82 Rev 3 §3.2.1 availability monitoring), and ARCS-BACKLOG-CR if any field node queue exceeds 500 entries."
                regulations={["NIST SP 800-82", "NERC CIP-005", "CMMC L2", "FAM-PMN"]}
                color="sky"
                icon={Network}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
            </div>
          </div>

          {/* ── Medical & Clinical Intelligence ───────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Heart className="w-4 h-4 text-rose-400" />
              <span className="text-rose-300 font-bold text-sm uppercase tracking-wide">Medical &amp; Clinical Intelligence — FAM-CIED · FAM-BCI · FAM-CGM</span>
              <span className="ml-auto text-xs font-mono text-slate-500">GP-#1288–#1317</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DeployCard
                target="medical-device-sentinel"
                label="Medical Device Security Pi"
                description="CIED pacemaker RF · BCI neural implant · passive MICS-band monitoring"
                family="FAM-CIED"
                gpRange="GP-#1288–#1297"
                useCase="Passive monitoring of Cardiac Implantable Electronic Devices (pacemakers, ICDs) on the 402–405 MHz MICS band and BCI neural implants on 2.4 GHz ISM. Uses RTL-SDR dongle for MICS capture — zero RF transmission, zero interference risk. Generates CIED-ANOMALY-CR on unauthorized pairing attempts and BCISC-CR for each neural data stream session. Maps to FDA 2023 cybersecurity guidance, IEC 62443-4-2 CR 6.2, and NIST IR 8228 IoT monitoring."
                regulations={["FDA Cyber 2023", "IEC 62443-4-2", "NIST IR 8228", "IEC 60601-1"]}
                trainingPack="medical-device"
                color="rose"
                icon={Heart}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
              <DeployCard
                target="biosensor-gateway"
                label="Closed-Loop Biosensor Gateway Pi"
                description="CGM · insulin pump · BCI — CGMCA-CR closed-loop command attestation"
                family="FAM-CGM"
                gpRange="GP-#1298–#1307"
                useCase="Captures Bluetooth LE CGM readings and insulin pump dose commands passively via BlueZ monitor mode. For every dose command it generates a CGMCA-CR receipt binding dose_units, glucose_mg_dl at time of command, and a safety gate result — PASS only if glucose > 70 mg/dL for non-correction boluses. Satisfies FDA 21st Century Cures Act AID (Automated Insulin Delivery) cybersecurity mandate: 'evidence that physiological state inputs were considered in closed-loop decisions.'"
                regulations={["FDA AID Cyber", "IEC 62304", "HIPAA §164.312", "21 CFR 820"]}
                trainingPack="medical-device"
                color="violet"
                icon={BrainCircuit}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
            </div>
          </div>

          {/* ── Water & Chemical Critical Infrastructure ───────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Droplets className="w-4 h-4 text-blue-400" />
              <span className="text-blue-300 font-bold text-sm uppercase tracking-wide">Water &amp; Chemical Critical Infrastructure — EPA / AWIA / PSM</span>
              <span className="ml-auto text-xs font-mono text-slate-500">FAM-DFI · FAM-OIC bridge</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DeployCard
                target="water-scada-sentinel"
                label="Water SCADA Sentinel Pi"
                description="AWIA 2018 · EPA CWS cyber · DNP3/Modbus OT monitoring · SCADA anomaly"
                family="FAM-DFI"
                gpRange="GP-#1418–#1427"
                useCase="Passive monitoring for water and wastewater treatment SCADA systems. Captures DNP3 and Modbus TCP traffic on the OT network segment, detecting unauthorized master-slave pairings, unexpected function code sequences, and out-of-range setpoint commands. Generates WSCADA-CR receipts mapped to America's Water Infrastructure Act (AWIA 2018) Section 2013 cybersecurity assessment requirements and EPA's 2021 cybersecurity guidance for community water systems (CWS). CISA ICS-CERT advisory CVE mapping included."
                regulations={["AWIA 2018 §2013", "EPA CWS Cyber 2021", "NIST SP 800-82", "CISA ICS"]}
                trainingPack="ot-security"
                color="blue"
                icon={Droplets}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
              <DeployCard
                target="chemical-safety-monitor"
                label="Chemical Safety Monitor Pi"
                description="PSM covered process · EPA RMP · OSHA 29 CFR 1910.119 · PHA evidence chain"
                family="FAM-DFI"
                gpRange="GP-#1419"
                useCase="Monitors process safety instrumented systems (SIS) at OSHA PSM-covered facilities handling highly hazardous chemicals. Subscribes to SIS I/O over Modbus or HART-IP, generating CHEM-SIS-CR receipts that document: safety function demand rate, proof test interval compliance, and SIL verification per IEC 61511. Maps to EPA Risk Management Program (RMP) 40 CFR Part 68 and OSHA 29 CFR 1910.119 (Process Safety Management). CHEM-PHA-CR receipts anchor Process Hazard Analysis evidence to the PCM^RTOS chain for 5-year PHA revalidation audits."
                regulations={["OSHA 29 CFR 1910.119", "EPA 40 CFR Part 68", "IEC 61511", "IEC 61508"]}
                trainingPack="ot-security"
                color="orange"
                icon={Thermometer}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
            </div>
          </div>

          {/* ── Site Surveillance & Comms ──────────────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Plane className="w-4 h-4 text-orange-400" />
              <span className="text-orange-300 font-bold text-sm uppercase tracking-wide">Site Surveillance &amp; Comms — FAM-DAC · FAM-LCC</span>
              <span className="ml-auto text-xs font-mono text-slate-500">GP-#1171–#1210</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DeployCard
                target="drone-c2-station"
                label="Drone C2 Ground Station Pi"
                description="MAVLink C2 · D&D site aerial survey · DACRH-CR flight receipt chain"
                family="FAM-DAC"
                gpRange="GP-#1203–#1210"
                useCase="Command-and-control ground node for autonomous drone inspection at nuclear D&D sites. Monitors MAVLink v2 telemetry (UDP 14550), generates DACML-CR (flight record), DACHS-CR (pre-flight health check), DACRH-CR (return-to-home), and DACJR-CR (FAA Part 107 airspace authorization). Sensor payloads — Geiger-Müller dose rate, thermal, LiDAR — are geo-tagged and anchored to PCM^RTOS. DACAC-CR generated automatically for any interlock trigger or GPS fence violation."
                regulations={["10 CFR 50.59", "FAA Part 107", "10 CFR 835", "MARSSIM"]}
                trainingPack="drone-c2"
                color="orange"
                icon={Plane}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
              <DeployCard
                target="linac-safety-monitor"
                label="Linac Beam Safety Monitor Pi"
                description="EPICS PV subscriber · interlock attestation · LCIL-CR pre-beam receipts"
                family="FAM-LCC"
                gpRange="GP-#1171–#1178"
                useCase="Connects to the accelerator control system via EPICS Channel Access (CA) or OPC-UA. Subscribes to BEAM_CURRENT_MA, BEAM_ENERGY_MEV, INTLK_STATUS, and DOSE_INTEGRATED process variables. Before each beam-on: generates LCIL-CR (interlock chain status — door, beam stop, ion chamber, dose monitor, emergency stop all verified), LCBC-CR (beam parameter record), and LCSF-CR (safety function anchor). Satisfies NRC 10 CFR 35.2063 radiation safety records and IEC 60601-2-1 §201.6.8 performance test documentation for medical LINACs and isotope production facilities."
                regulations={["IEC 60601-2-1", "10 CFR 35.2063", "NRC RG 8.29", "IEC 60601-1"]}
                color="green"
                icon={Zap}
                arcsCert={arcsCert}
                arcsScore={arcsScore}
              />
            </div>
          </div>

          {/* ── Training Data Hub ──────────────────────────────────────────── */}
          <div className="rounded-xl border border-emerald-800/40 bg-emerald-950/10 p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-lg bg-emerald-950/60 border border-emerald-700/50 flex items-center justify-center">
                <BookOpen className="w-4.5 h-4.5 text-emerald-400" />
              </div>
              <div>
                <div className="text-slate-100 font-bold text-sm">Training Data Hub — Model Fine-Tuning Packs</div>
                <div className="text-slate-500 text-xs">JSONL Q&A pairs for domain-specific model training · NRC · DOE · NERC CIP</div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { domain: "nuclear-dnd",        label: "Nuclear D&D",        desc: "10 CFR 835, MARSSIM, free-release, criticality",      family: "FAM-NDP", count: "10 Q&A pairs" },
                { domain: "doe-facility",        label: "DOE Facility",        desc: "DOE Orders, NERC CIP, CMMC L2, OT security",          family: "FAM-DFI", count: "10 Q&A pairs" },
                { domain: "ot-security",         label: "OT Security",         desc: "Modbus, DNP3, ICS anomaly, CISA guidance",            family: "FAM-DFI", count: "10 Q&A pairs" },
                { domain: "arcs-certification",  label: "ARCS Certification",  desc: "CMMC L2, NIST SP 800-171, FIPS 140-2, mesh integrity", family: "FAM-ARC",  count: "10 Q&A pairs" },
                { domain: "medical-device",      label: "Medical Device",      desc: "CIED, BCI, CGM, FDA cyber, IEC 62443, HIPAA",         family: "FAM-CIED", count: "10 Q&A pairs" },
                { domain: "drone-c2",            label: "Drone C2 & Linac",    desc: "MAVLink, FAA Part 107, EPICS, IEC 60601-2-1",         family: "FAM-DAC",  count: "10 Q&A pairs" },
              ].map(({ domain, label, desc, family, count }) => (
                <a
                  key={domain}
                  href={`${API}/api/kojie/training-pack/${domain}`}
                  download={`gp-training-${domain}.jsonl`}
                  className="flex flex-col gap-2 p-3 rounded-lg bg-slate-900/60 border border-slate-700/50 hover:border-emerald-600/50 transition-colors group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-slate-100 text-xs font-bold">{label}</span>
                    <span className="text-xs font-mono text-slate-500">{family}</span>
                  </div>
                  <div className="text-slate-500 text-xs">{desc}</div>
                  <div className="flex items-center gap-1.5 text-emerald-400 text-xs group-hover:text-emerald-300 transition-colors">
                    <Download className="w-3 h-3" />
                    <span>{count} · .jsonl</span>
                  </div>
                </a>
              ))}
            </div>
            <div className="mt-3 text-xs text-slate-600 text-center">
              Each pack is instruction-tuned JSONL format · drop directly into Axolotl / LLaMA-Factory / Unsloth
            </div>
          </div>
        </section>

        {/* ── Desktop Cybersecurity Sovereign ──────────────────────────────── */}
        <section id="hub-section-desktop-dcsa" className="flex flex-col gap-8">
          <SectionHeader icon={Monitor} label="Desktop Cybersecurity Sovereign — FAM-DCSA · GP-#1428–#1437" color="violet" />
          <p className="text-slate-500 text-sm -mt-4">
            One-script, end-to-end install. When this machine connects to the network it becomes your cybersecurity command post —
            PCM^RTOS receipts every 5 minutes, Nucleus-compressed telemetry, network topology mapping, firewall attestation, admin
            privilege audit, and process baseline. Fully offline-capable. <span className="text-violet-400">Choose your platform below.</span>
          </p>

          {/* ── Platform cards ─────────────────────────────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Linux */}
            {(() => {
              const platform = "linux";
              const scriptUrl = `${API}/api/kojie/desktop/script?platform=${platform}`;
              return (
                <div className="flex flex-col gap-3 rounded-xl border border-slate-700/60 bg-slate-900/40 p-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-orange-950/60 border border-orange-700/40 flex items-center justify-center flex-shrink-0">
                      <HardDrive className="w-5 h-5 text-orange-400" />
                    </div>
                    <div>
                      <div className="text-slate-100 font-bold text-sm">Linux</div>
                      <div className="text-slate-500 text-xs">bash + systemd · Debian/Ubuntu/RHEL/Arch</div>
                    </div>
                  </div>
                  <div className="text-slate-500 text-xs leading-relaxed">
                    Installs Node.js (auto-detects apt/dnf/yum/pacman), writes the DCSA agent, submits a DCSAI boot receipt, and
                    registers a <span className="font-mono text-orange-400">systemd</span> service that auto-starts on every reboot.
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["NIST 800-53", "CMMC L2", "CIS v8", "NERC CIP-007"].map(r => (
                      <span key={r} className="text-xs font-mono px-1.5 py-0.5 rounded border text-orange-300 bg-orange-950/40 border-orange-800/50">{r}</span>
                    ))}
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5">
                    <p className="text-slate-600 text-xs font-mono mb-1"># one-liner (requires KOJIE session or API key):</p>
                    <p className="text-slate-300 text-xs font-mono break-all select-all">
                      curl -fsSL "{scriptUrl}" | bash
                    </p>
                  </div>
                  <a href={scriptUrl} download="install.sh"
                    className="flex items-center justify-center gap-2 py-2 rounded-lg bg-orange-950/40 border border-orange-800/50 hover:bg-orange-900/40 transition-colors text-orange-300 text-sm font-semibold">
                    <Download className="w-4 h-4" />
                    Download Linux Script
                  </a>
                </div>
              );
            })()}

            {/* macOS */}
            {(() => {
              const platform = "macos";
              const scriptUrl = `${API}/api/kojie/desktop/script?platform=${platform}`;
              return (
                <div className="flex flex-col gap-3 rounded-xl border border-slate-700/60 bg-slate-900/40 p-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-blue-950/60 border border-blue-700/40 flex items-center justify-center flex-shrink-0">
                      <Laptop className="w-5 h-5 text-blue-400" />
                    </div>
                    <div>
                      <div className="text-slate-100 font-bold text-sm">macOS</div>
                      <div className="text-slate-500 text-xs">bash + launchd · Intel & Apple Silicon</div>
                    </div>
                  </div>
                  <div className="text-slate-500 text-xs leading-relaxed">
                    Installs Node.js via Homebrew/MacPorts or direct download, writes the DCSA agent, submits a DCSAI boot receipt,
                    and creates a <span className="font-mono text-blue-400">launchd</span> agent plist so the monitor starts at login.
                    pfctl firewall posture included.
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["NIST 800-53", "CMMC L2", "CIS v8", "macOS pfctl"].map(r => (
                      <span key={r} className="text-xs font-mono px-1.5 py-0.5 rounded border text-blue-300 bg-blue-950/40 border-blue-800/50">{r}</span>
                    ))}
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5">
                    <p className="text-slate-600 text-xs font-mono mb-1"># one-liner:</p>
                    <p className="text-slate-300 text-xs font-mono break-all select-all">
                      curl -fsSL "{scriptUrl}" | bash
                    </p>
                  </div>
                  <a href={scriptUrl} download="install-macos-monitor.sh"
                    className="flex items-center justify-center gap-2 py-2 rounded-lg bg-blue-950/40 border border-blue-800/50 hover:bg-blue-900/40 transition-colors text-blue-300 text-sm font-semibold">
                    <Download className="w-4 h-4" />
                    Download macOS Script
                  </a>
                </div>
              );
            })()}

            {/* Windows */}
            {(() => {
              const platform = "windows";
              const scriptUrl = `${API}/api/kojie/desktop/script?platform=${platform}`;
              return (
                <div className="flex flex-col gap-3 rounded-xl border border-slate-700/60 bg-slate-900/40 p-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-cyan-950/60 border border-cyan-700/40 flex items-center justify-center flex-shrink-0">
                      <Monitor className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div>
                      <div className="text-slate-100 font-bold text-sm">Windows</div>
                      <div className="text-slate-500 text-xs">PowerShell + Task Scheduler · Windows 10/11</div>
                    </div>
                  </div>
                  <div className="text-slate-500 text-xs leading-relaxed">
                    Installs Node.js via winget (or MSI fallback), writes the DCSA agent, submits a DCSAI boot receipt, and creates a
                    <span className="font-mono text-cyan-400"> Scheduled Task</span> (run as administrator) that starts at logon and system startup.
                    Windows Defender Firewall posture and UAC audit included.
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["NIST 800-53", "CMMC L2", "CIS v8", "Windows Defender FW"].map(r => (
                      <span key={r} className="text-xs font-mono px-1.5 py-0.5 rounded border text-cyan-300 bg-cyan-950/40 border-cyan-800/50">{r}</span>
                    ))}
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5">
                    <p className="text-slate-600 text-xs font-mono mb-1"># PowerShell (run as Admin):</p>
                    <p className="text-slate-300 text-xs font-mono break-all select-all">
                      iwr "{scriptUrl}" -OutFile gp-install.ps1; .\gp-install.ps1
                    </p>
                  </div>
                  <a href={scriptUrl} download="install-windows.ps1"
                    className="flex items-center justify-center gap-2 py-2 rounded-lg bg-cyan-950/40 border border-cyan-800/50 hover:bg-cyan-900/40 transition-colors text-cyan-300 text-sm font-semibold">
                    <Download className="w-4 h-4" />
                    Download PowerShell Script
                  </a>
                </div>
              );
            })()}
          </div>

          {/* ── FAM-DCSA patent strip ────────────────────────────────────────── */}
          <div className="rounded-xl border border-violet-800/30 bg-violet-950/10 p-4">
            <div className="flex items-center gap-2 mb-3">
              <ServerIcon className="w-4 h-4 text-violet-400" />
              <span className="text-violet-300 text-xs font-bold uppercase tracking-wide">FAM-DCSA · GP-#1428–#1437 · 10 Patents</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {[
                { code: "DCSAI",    gp: 1428, label: "Boot Attestation" },
                { code: "DCSANET",  gp: 1429, label: "Network Topology" },
                { code: "DCSAKEV",  gp: 1430, label: "KEV Intersection" },
                { code: "DCSAFP",   gp: 1431, label: "Firewall Posture" },
                { code: "DCSATC",   gp: 1432, label: "Nucleus Compress" },
                { code: "DCSACL",   gp: 1433, label: "TLS Cert Ledger" },
                { code: "DCSAAD",   gp: 1434, label: "Admin Privilege" },
                { code: "DCSAML",   gp: 1435, label: "Process Baseline" },
                { code: "DCSAOF",   gp: 1436, label: "Offline Queue" },
                { code: "DCSASD",   gp: 1437, label: "Sovereignty Desc" },
              ].map(({ code, gp, label }) => (
                <div key={code} className="flex flex-col gap-0.5 p-2 rounded-lg bg-slate-900/50 border border-slate-800">
                  <span className="text-violet-300 text-xs font-mono font-bold">{code}-CR</span>
                  <span className="text-slate-500 text-xs">GP-#{gp}</span>
                  <span className="text-slate-400 text-xs">{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Full offline stack option ────────────────────────────────────── */}
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/20 p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center">
                <ServerIcon className="w-4 h-4 text-slate-400" />
              </div>
              <div>
                <div className="text-slate-200 font-bold text-sm">Full Offline Stack Install</div>
                <div className="text-slate-500 text-xs">Complete self-hosted GP platform · PostgreSQL · API Server · Ollama · Nucleus · SpiderClaw</div>
              </div>
            </div>
            <p className="text-slate-500 text-xs mb-4 leading-relaxed">
              Beyond the agent — install the entire Guardian Posse platform locally. Postgres handles all evidence receipts on-prem,
              Ollama runs local AI inference, Nucleus encoder/decoder runs alongside the API server. Every capability you see in this Hub,
              fully air-gapped. Tested on Ubuntu 22.04 LTS, macOS 13+, Raspberry Pi OS.
            </p>

            {/* Step 0 — clone repo */}
            <div className="mb-3">
              <p className="text-slate-400 text-xs font-bold mb-1.5">
                <span className="text-slate-600 mr-2">Step 0</span> Get the repo
              </p>
              <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3 flex flex-col gap-2">
                <div>
                  <p className="text-slate-600 text-xs font-mono mb-1"># first time — clones into a folder named guardian-qs:</p>
                  <p className="text-slate-300 text-xs font-mono break-all select-all">git clone https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform guardian-qs</p>
                  <p className="text-slate-300 text-xs font-mono mt-0.5 select-all">cd guardian-qs</p>
                </div>
                <div className="border-t border-slate-800 pt-2">
                  <p className="text-slate-600 text-xs font-mono mb-1"># already cloned — just pull the latest:</p>
                  <p className="text-slate-300 text-xs font-mono select-all">cd guardian-qs &amp;&amp; git pull</p>
                </div>
              </div>
            </div>

            {/* Step 1 — install */}
            <div className="mb-3">
              <p className="text-slate-400 text-xs font-bold mb-1.5">
                <span className="text-slate-600 mr-2">Step 1</span> Install dependencies &amp; configure
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3">
                  <p className="text-slate-500 text-xs font-mono mb-1.5"># Linux / macOS:</p>
                  <p className="text-slate-300 text-xs font-mono break-all select-all">bash scripts/offline/install.sh</p>
                </div>
                <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3">
                  <p className="text-slate-500 text-xs font-mono mb-1.5"># Windows (PowerShell Admin):</p>
                  <p className="text-slate-300 text-xs font-mono break-all select-all">.\scripts\install-windows.ps1</p>
                </div>
              </div>
              <p className="text-slate-600 text-xs mt-2 text-center">
                Idempotent — safe to re-run · Supports --db-url, --port, --repair flags
              </p>
            </div>

            {/* ── Step 10 — Start the platform ───────────────────────────── */}
            <div className="mt-4 rounded-lg border border-slate-700/60 bg-slate-900/50 p-4">
              <p className="text-slate-300 text-xs font-bold mb-2 uppercase tracking-wide">Step 10 — Start the platform</p>
              <div className="rounded-md bg-slate-950/70 border border-slate-800 px-3 py-2 mb-3">
                <span className="text-emerald-400 font-mono text-xs">bash</span>
                <span className="text-slate-300 font-mono text-xs"> scripts/offline/start.sh</span>
              </div>
              <p className="text-slate-500 text-xs mb-3">This starts <span className="text-slate-200 font-semibold">four services</span> at once:</p>
              <div className="flex flex-col gap-2 mb-3">
                {[
                  { label: "API server",          url: "http://localhost:8080", desc: "handles data, relay, AI, and PCM^RTOS receipts" },
                  { label: "Nucleus Encoder",     url: "http://localhost:7340", desc: "GCQ codec encoder with CRTA receipt chain" },
                  { label: "Nucleus Decoder",     url: "http://localhost:7341", desc: "GCQ codec decoder with CRTA chain verification" },
                  { label: "Guardian QS interface", url: typeof window !== "undefined" ? window.location.origin : "http://localhost:5173", desc: "the main browser UI (this page)" },
                ].map(({ label, url, desc }) => (
                  <div key={label} className="flex items-baseline gap-2 text-xs">
                    <span className="text-slate-300 font-semibold w-36 flex-shrink-0">{label}</span>
                    <span className="font-mono text-slate-400 flex-shrink-0">{url}</span>
                    <span className="text-slate-600">— {desc}</span>
                  </div>
                ))}
              </div>
              <p className="text-slate-600 text-xs">After a few seconds open <span className="font-mono text-slate-400">{typeof window !== "undefined" ? window.location.origin : "http://localhost:5173"}</span> in your browser.</p>

              {/* Clerk key notice */}
              <div className="mt-3 rounded-md border border-amber-800/40 bg-amber-950/20 p-3">
                <p className="text-amber-300 text-xs font-bold mb-1">⚠ Before starting — add your Clerk key</p>
                <p className="text-slate-500 text-xs mb-2">
                  The browser UI requires a Clerk publishable key to show the login page.
                  Open <span className="font-mono text-slate-400">.env.offline</span> in the repo root and fill in:
                </p>
                <p className="text-slate-300 text-xs font-mono bg-slate-950/60 rounded px-2 py-1 select-all">
                  VITE_CLERK_PUBLISHABLE_KEY=pk_test_…
                </p>
                <p className="text-slate-600 text-xs mt-2">
                  Get your key at <span className="text-slate-400">dashboard.clerk.com → API Keys</span>, or copy it from Replit Secrets. Development keys (<span className="font-mono">pk_test_…</span>) work on localhost with no extra config.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Mac Mini M4 — WiFi Network Defense ──────────────────────────── */}
        <section id="hub-section-mac-wifi" className="flex flex-col gap-6">
          <SectionHeader icon={Wifi} label="Mac Mini M4 — WiFi Network Defense" color="blue" />
          <p className="text-slate-500 text-sm -mt-4">
            Turn your M4 Mac Mini into a passive WiFi security sentinel. No injection, no RF emission — only listening.
            Detects rogue APs, audits connected devices, and generates <span className="text-blue-400">WIFI-DEF-CR</span> CRTA receipts
            via the Pen Testing Pi automation engine.
          </p>

          {/* Capability grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                icon: ScanLine, color: "blue",
                title: "AP Discovery",
                desc: "airport -s scans all 2.4 GHz + 5 GHz channels. Builds a live SSID→BSSID map with signal strength and security mode (WPA2/WPA3/Open).",
                cmd: "/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport -s",
              },
              {
                icon: Network, color: "cyan",
                title: "Connected Device Audit",
                desc: "arp -a + nmap -sn enumerate every host on the local subnet. Generates a MAC→IP→hostname inventory for DHCP anomaly detection.",
                cmd: "sudo nmap -sn 192.168.1.0/24 -oN /tmp/gp-hosts.txt",
              },
              {
                icon: Wifi, color: "amber",
                title: "Rogue AP / Evil-Twin Detection",
                desc: "Compares all detected BSSIDs broadcasting your SSID against the known-good router MAC. Flags any evil-twin or misconfigured guest AP.",
                cmd: "# Automated by gp-wifi-defense.sh — no manual step needed",
              },
              {
                icon: Activity, color: "violet",
                title: "Passive Traffic Capture",
                desc: "tcpdump on the active WiFi interface captures probe requests, ARP spoofing patterns, and unencrypted broadcast traffic — zero injection.",
                cmd: "sudo tcpdump -i en0 -G 60 -W 1 -w /tmp/gp-wifi-$(date +%s).pcap",
              },
            ].map(({ icon: Icon, color, title, desc, cmd }) => (
              <div key={title} className={`rounded-xl border border-${color}-800/40 bg-${color}-950/10 p-4 flex flex-col gap-3`}>
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-lg bg-${color}-950/60 border border-${color}-700/40 flex items-center justify-center flex-shrink-0`}>
                    <Icon className={`w-4 h-4 text-${color}-400`} />
                  </div>
                  <span className={`text-${color}-300 font-bold text-sm`}>{title}</span>
                </div>
                <p className="text-slate-500 text-xs leading-relaxed">{desc}</p>
                <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-3 py-2">
                  <code className="text-xs font-mono text-slate-400 break-all">{cmd}</code>
                </div>
              </div>
            ))}
          </div>

          {/* Installer block */}
          <div className="rounded-xl border border-blue-800/40 bg-blue-950/10 p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <Download className="w-4 h-4 text-blue-400" />
              <span className="text-slate-200 font-bold text-sm">One-Command Installer — Mac Mini M4</span>
              <span className="ml-auto text-xs text-slate-500 font-mono">requires Homebrew</span>
            </div>
            {/* Installer — signed link (auth required) */}
            <div className="rounded-lg bg-slate-950/80 border border-blue-700/30 p-3">
              <p className="text-slate-600 text-[10px] font-mono mb-2">
                # Use the <span className="text-blue-300 font-bold">Generate Install Command</span> button below or in the Pi Deploy section.
                Install scripts embed API keys — a 30-min signed link is required.
              </p>
              <GenerateInstallLinkButton
                target="mac-wifi-defense"
                filename="gp-mac-wifi-defense-install.sh"
              />
            </div>
            {/* Manual fallback */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3">
                <p className="text-slate-600 text-xs font-mono mb-1.5"># Manual: install tools only</p>
                <code className="text-xs font-mono text-slate-300 select-all">brew install nmap tcpdump node</code>
              </div>
              <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3">
                <p className="text-slate-600 text-xs font-mono mb-1.5"># After install: edit known-router BSSID</p>
                <code className="text-xs font-mono text-slate-300 select-all">nano ~/.gp/wifi-defense/known-routers.json</code>
              </div>
            </div>
            <div className="rounded-lg border border-amber-800/30 bg-amber-950/10 p-3">
              <p className="text-amber-300 text-xs font-bold mb-1">⚠ macOS WiFi monitor mode note</p>
              <p className="text-slate-500 text-xs">Full 802.11 monitor mode requires a USB WiFi adapter (Alfa AWUS036ACH works on M4). Built-in en0 captures all management frames in normal mode — sufficient for AP discovery and rogue detection without a second adapter.</p>
            </div>
          </div>

          {/* CTA row */}
          <div className="flex flex-wrap gap-3">
            <a
              href="/pentest-pi"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold transition-colors"
            >
              <Terminal className="w-4 h-4" />
              Generate WiFi Defense Script
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </a>
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700/50 bg-slate-900/40 text-slate-400 text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Open Automation tab → select <span className="font-mono text-slate-200 mx-1">macOS (M-series)</span> + <span className="font-mono text-slate-200 mx-1">WiFi Defense</span>
            </div>
          </div>
        </section>

        {/* ── Pen Testing Command Center — FAM-PTP ────────────────────────── */}
        <section id="hub-section-pen-test">
          <SectionHeader icon={Target} label="Pen Testing Command Center — FAM-PTP · GP-#1766–#1775" color="rose" />

          {/* ── Row 1: Fleet status + Install Wizard ──────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">

            {/* Live Fleet Status */}
            <div className="rounded-xl border border-rose-800/40 bg-rose-950/10 p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ServerIcon className="w-4 h-4 text-rose-400" />
                  <span className="text-slate-200 font-bold text-sm">Live Pentest Fleet</span>
                </div>
                <button
                  onClick={loadPentestNodes}
                  disabled={pentestNodesLoading}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 text-xs transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${pentestNodesLoading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>

              {/* KPI row */}
              {pentestFleetStatus && (
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: "Active (10m)", val: pentestFleetStatus.active,        color: "emerald" },
                    { label: "Seen (24h)",   val: pentestFleetStatus.recent,        color: "amber"   },
                    { label: "Total Nodes",  val: pentestFleetStatus.total,         color: "rose"    },
                    { label: "Air-Gap",      val: pentestFleetStatus.airgap_total ?? 0, color: "sky" },
                  ].map(k => (
                    <div key={k.label} className={`rounded-lg border border-${k.color}-800/40 bg-${k.color}-950/20 p-2.5 text-center`}>
                      <div className={`text-${k.color}-300 text-lg font-black leading-none`}>{k.val}</div>
                      <div className="text-slate-500 text-[10px] mt-0.5">{k.label}</div>
                    </div>
                  ))}
                </div>
              )}
              {/* Air-gap acks-pending banner */}
              {pentestFleetStatus && (pentestFleetStatus.airgap_acks_pending ?? 0) > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-700/50 bg-amber-950/20 text-xs">
                  <WifiOff className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span className="text-amber-300 font-semibold">
                    {pentestFleetStatus.airgap_acks_pending} air-gap node{(pentestFleetStatus.airgap_acks_pending ?? 0) !== 1 ? "s" : ""} with unsynced receipts (&gt;30 days)
                  </span>
                </div>
              )}

              {/* Node list */}
              {pentestNodesLoading && (
                <div className="space-y-2">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-14 rounded-lg border border-slate-800 bg-slate-900/40 animate-pulse" />
                  ))}
                </div>
              )}

              {!pentestNodesLoading && pentestNodes && pentestNodes.nodes.length === 0 && (
                <div className="rounded-lg border border-slate-800 bg-slate-900/20 p-5 text-center">
                  <Target className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-slate-400 text-sm font-semibold mb-1">No nodes checked in yet</p>
                  <p className="text-slate-600 text-xs">Run the install wizard on the right to deploy your first pentest node.</p>
                </div>
              )}

              {!pentestNodesLoading && pentestNodes && pentestNodes.nodes.length > 0 && (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {pentestNodes.nodes.map(n => {
                    const lastSeen = n.last_seen ? new Date(n.last_seen) : null;
                    const minsAgo = lastSeen ? Math.floor((Date.now() - lastSeen.getTime()) / 60000) : null;
                    const isActive = minsAgo !== null && minsAgo < 10;
                    return (
                      <div key={n.node_id} className={`rounded-lg border p-3 flex items-center gap-3 ${isActive ? "border-emerald-800/40 bg-emerald-950/10" : "border-slate-700/40 bg-slate-900/20"}`}>
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isActive ? "bg-emerald-400 shadow-sm shadow-emerald-400/50" : "bg-slate-600"}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-slate-200 text-xs font-bold truncate">{n.hostname || n.node_id}</span>
                            <span className="text-slate-600 text-[10px] font-mono">{n.platform}</span>
                            {n.tier && <span className="text-rose-400 text-[10px] font-mono px-1 rounded bg-rose-950/40 border border-rose-800/30">{n.tier}</span>}
                            {n.msf_installed && <span className="text-purple-400 text-[10px] font-mono">MSF</span>}
                          </div>
                          <div className="text-slate-600 text-[10px] mt-0.5 font-mono truncate">
                            {n.ip_address && <span>{n.ip_address} · </span>}
                            {n.arcs_score !== undefined && <span>ARCS {n.arcs_score}% · </span>}
                            {lastSeen && <span>{minsAgo === 0 ? "just now" : `${minsAgo}m ago`}</span>}
                          </div>
                        </div>
                        <div className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${isActive ? "text-emerald-400 bg-emerald-950/50 border-emerald-800/40" : "text-slate-500 bg-slate-900/40 border-slate-700/40"}`}>
                          {isActive ? "ONLINE" : "OFFLINE"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ── WUP Air-Gap Nodes ──────────────────────────────────── */}
              {wupFleet && wupFleet.nodes.filter(n => n.is_airgap).length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-sky-400">
                    <WifiOff className="w-3 h-3" />
                    Air-Gap Nodes ({wupFleet.nodes.filter(n => n.is_airgap).length})
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {wupFleet.nodes.filter(n => n.is_airgap).map(n => {
                      const isExpanded = selectedWupNode === n.node_id;
                      return (
                        <div key={n.node_id}>
                          <button
                            onClick={() => setSelectedWupNode(isExpanded ? null : n.node_id)}
                            className={`w-full rounded-lg border p-2.5 flex items-center gap-2.5 text-left transition-colors ${
                              n.acks_pending
                                ? "border-amber-700/50 bg-amber-950/20 hover:bg-amber-950/30"
                                : "border-sky-800/40 bg-sky-950/10 hover:bg-sky-950/20"
                            }`}
                          >
                            <WifiOff className="w-3 h-3 text-sky-400 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-slate-200 text-xs font-bold truncate max-w-[120px]">
                                  {n.hostname || n.node_id}
                                </span>
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border text-sky-300 bg-sky-950/60 border-sky-700/60 uppercase tracking-wider flex-shrink-0">
                                  AIR-GAP
                                </span>
                                {n.acks_pending && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border text-amber-300 bg-amber-950/60 border-amber-700/60 uppercase tracking-wider flex-shrink-0 flex items-center gap-1">
                                    <AlertTriangle className="w-2.5 h-2.5" />
                                    ACKS PENDING
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-500 text-[10px] font-mono mt-0.5">
                                {n.days_since_ack !== null
                                  ? `Last sync ${n.days_since_ack}d ago`
                                  : "Never synced"}
                                {n.ack_status && ` · ${n.ack_status}`}
                              </div>
                            </div>
                            <ChevronRight className={`w-3 h-3 text-slate-600 flex-shrink-0 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                          </button>
                          {isExpanded && (
                            <div className="mt-1 ml-4 rounded-lg border border-slate-700/50 bg-slate-900/60 p-3 space-y-1.5 text-xs font-mono">
                              <div className="flex items-center gap-2">
                                <span className="text-slate-500 w-28 flex-shrink-0">Version</span>
                                <span className="text-emerald-300">{n.current_version || "unknown"}</span>
                              </div>
                              {n.last_release_id && (
                                <div className="flex items-center gap-2">
                                  <span className="text-slate-500 w-28 flex-shrink-0">Release ID</span>
                                  <span className="text-slate-300 truncate">{n.last_release_id}</span>
                                </div>
                              )}
                              {n.wupsd_cr && (
                                <div className="flex items-start gap-2">
                                  <span className="text-slate-500 w-28 flex-shrink-0">Bundle Hash</span>
                                  <span className="text-sky-300 break-all leading-relaxed">{n.wupsd_cr.slice(0, 32)}…</span>
                                  <CopyButton text={n.wupsd_cr} />
                                </div>
                              )}
                              {n.last_ack_at && (
                                <div className="flex items-center gap-2">
                                  <span className="text-slate-500 w-28 flex-shrink-0">Last Synced</span>
                                  <span className="text-slate-400">
                                    {new Date(n.last_ack_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Launch to full GUI */}
              <a
                href="/pentest-pi"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-auto flex items-center justify-center gap-2 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold transition-colors"
              >
                <Play className="w-4 h-4" />
                Open 8-Tab Command Center
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </a>
            </div>

            {/* ── Install Wizard ─────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-700/50 bg-slate-900/30 p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-rose-400" />
                <span className="text-slate-200 font-bold text-sm">Node Install Wizard</span>
                <span className="ml-auto text-[10px] text-slate-600 font-mono">FAM-PTP</span>
              </div>

              {/* Platform selector */}
              <div>
                <div className="text-slate-400 text-[10px] font-semibold uppercase tracking-wider mb-1.5">Platform</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { target: "pentest-pi"    as const, icon: "🥧", label: "Raspberry Pi",   sub: "Pi 4/5 · Pi OS Bookworm" },
                    { target: "pentest-linux" as const, icon: "🐧", label: "Linux Desktop",  sub: "Ubuntu / Debian / Fedora" },
                    { target: "pentest-mac"   as const, icon: "🍎", label: "macOS M-series", sub: "M1–M4 · Homebrew · launchd" },
                  ]).map(p => (
                    <button
                      key={p.target}
                      onClick={() => setPtPlatform(p.target)}
                      className={`rounded-lg border p-2.5 flex flex-col gap-1 text-left transition-all ${ptPlatform === p.target ? "border-rose-600/60 bg-rose-950/30 ring-1 ring-rose-600/30" : "border-slate-700/50 bg-slate-900/40 hover:border-rose-700/40"}`}
                    >
                      <span className="text-base leading-none">{p.icon}</span>
                      <span className={`text-xs font-bold ${ptPlatform === p.target ? "text-rose-300" : "text-slate-300"}`}>{p.label}</span>
                      <span className="text-[10px] text-slate-600 leading-tight">{p.sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Flag builder */}
              <div>
                <div className="text-slate-400 text-[10px] font-semibold uppercase tracking-wider mb-1.5">Options</div>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <button
                    onClick={() => setPtWithMsf(v => !v)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-all ${ptWithMsf ? "border-purple-600/60 bg-purple-950/30 text-purple-300" : "border-slate-700/50 bg-slate-900/40 text-slate-500 hover:border-slate-600"}`}
                  >
                    <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 ${ptWithMsf ? "bg-purple-600 border-purple-500" : "border-slate-600"}`}>
                      {ptWithMsf && <Check className="w-2.5 h-2.5 text-white" />}
                    </div>
                    --with-msf
                  </button>
                  <button
                    onClick={() => setPtSkipTools(v => !v)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-all ${ptSkipTools ? "border-amber-600/60 bg-amber-950/30 text-amber-300" : "border-slate-700/50 bg-slate-900/40 text-slate-500 hover:border-slate-600"}`}
                  >
                    <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 ${ptSkipTools ? "bg-amber-600 border-amber-500" : "border-slate-600"}`}>
                      {ptSkipTools && <Check className="w-2.5 h-2.5 text-white" />}
                    </div>
                    --skip-tools
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <Settings className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                  <span className="text-slate-500 text-[10px]">Tier:</span>
                  <select
                    value={ptTier}
                    onChange={e => setPtTier(e.target.value as typeof ptTier)}
                    className="flex-1 bg-slate-900/60 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-rose-600/50"
                  >
                    <option value="home">home — personal lab</option>
                    <option value="enterprise">enterprise — corp network (default)</option>
                    <option value="ot">ot — OT/ICS/SCADA</option>
                    <option value="nuclear">nuclear — DOE/NRC facility</option>
                  </select>
                </div>
              </div>

              {/* Signed install link (30-min token) */}
              <GenerateInstallLinkButton
                target={ptPlatform}
                filename={`gp-${ptPlatform}-install.sh`}
                curlPrefix="sudo "
                curlSuffix={ptFlagSuffix}
              />

              {/* Flags legend */}
              <div className="rounded-lg bg-slate-950/40 border border-slate-800 p-3 space-y-1.5">
                <div className="text-slate-600 text-[10px] font-semibold uppercase tracking-wider">Flag Reference</div>
                {[
                  { flag: "--with-msf",      desc: "Installs Metasploit Framework (adds ~2 GB, requires internet)" },
                  { flag: "--skip-tools",    desc: "Skip apt/brew tool install — reuses existing nmap/tcpdump/etc." },
                  { flag: "--pi-tier=<T>",   desc: "Sets engagement preset: home / enterprise / ot / nuclear" },
                  { flag: "--api-key=<K>",   desc: "Override PENTEST_API_KEY (injected automatically at download)" },
                  { flag: "-s -- <flags>",   desc: "Pass args to the script when piped through bash" },
                ].map(f => (
                  <div key={f.flag} className="flex gap-2">
                    <code className="text-rose-400 text-[10px] font-mono flex-shrink-0 w-32">{f.flag}</code>
                    <span className="text-slate-600 text-[10px] leading-tight">{f.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Row 2: Platform requirements ──────────────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
            {/* Raspberry Pi */}
            <div className="rounded-xl border border-red-800/40 bg-red-950/10 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🥧</span>
                <div>
                  <div className="text-red-300 text-xs font-bold">Raspberry Pi 4 / 5</div>
                  <div className="text-slate-600 text-[10px]">Pi OS 64-bit Bookworm · systemd</div>
                </div>
              </div>
              <div className="space-y-1">
                {[
                  "✓ nmap · masscan · tcpdump · tshark",
                  "✓ kismet · aircrack-ng · hashcat",
                  "✓ HAK5 udev rules (6 devices)",
                  "✓ gp-pcap-watcher.service (systemd)",
                  "✓ Offline C2 nginx on :8090",
                  "✓ PENTEST_PI_MODE=1 env",
                  "✓ PTPI-CR install receipt → VeriGate",
                  "~ Monitor mode: native via onboard WiFi",
                  "~ MSF optional via --with-msf flag",
                ].map(l => (
                  <div key={l} className={`text-[10px] font-mono ${l.startsWith("✓") ? "text-slate-400" : "text-slate-600"}`}>{l}</div>
                ))}
              </div>
              <div className="text-[10px] text-slate-600 mt-auto pt-1 border-t border-red-900/30">
                <span className="font-semibold">Prereq:</span> Fresh Pi OS install, SSH enabled, sudo access
              </div>
            </div>

            {/* Linux Desktop */}
            <div className="rounded-xl border border-blue-800/40 bg-blue-950/10 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🐧</span>
                <div>
                  <div className="text-blue-300 text-xs font-bold">Linux Desktop</div>
                  <div className="text-slate-600 text-[10px]">Ubuntu 22+ / Debian 12+ / Fedora 39+ · apt or dnf</div>
                </div>
              </div>
              <div className="space-y-1">
                {[
                  "✓ nmap · masscan · tcpdump · tshark",
                  "✓ kismet · aircrack-ng · hashcat",
                  "✓ HAK5 udev rules (all 6 devices)",
                  "✓ gp-pentest-linux.service (systemd)",
                  "✓ Offline C2 nginx on :8090",
                  "✓ PENTEST_PI_MODE=1 env",
                  "✓ PTPI-CR install receipt → VeriGate",
                  "~ Monitor mode: requires USB WiFi adapter",
                  "~ MSF optional via --with-msf flag",
                  "~ OT tier enables modbus-cli + scapy",
                ].map(l => (
                  <div key={l} className={`text-[10px] font-mono ${l.startsWith("✓") ? "text-slate-400" : "text-slate-600"}`}>{l}</div>
                ))}
              </div>
              <div className="text-[10px] text-slate-600 mt-auto pt-1 border-t border-blue-900/30">
                <span className="font-semibold">Prereq:</span> sudo access, internet for package install, systemd-based distro
              </div>
            </div>

            {/* macOS */}
            <div className="rounded-xl border border-slate-600/40 bg-slate-800/20 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🍎</span>
                <div>
                  <div className="text-slate-200 text-xs font-bold">macOS M-series</div>
                  <div className="text-slate-600 text-[10px]">M1–M4 · macOS 14+ · Homebrew · launchd</div>
                </div>
              </div>
              <div className="space-y-1">
                {[
                  "✓ brew install nmap tcpdump tshark",
                  "✓ brew install hashcat aircrack-ng",
                  "✓ HAK5 via USB — macOS drivers auto",
                  "✓ launchd plist (replaces systemd)",
                  "✓ ~/.gp/pentest.env config",
                  "✓ PTPI-CR install receipt → VeriGate",
                  "~ Monitor mode: USB adapter needed (Alfa AWUS036ACH)",
                  "~ built-in en0: management frames only",
                  "~ No MSF on Apple Silicon (VM recommended)",
                  "~ pfctl firewall rules applied per tier",
                ].map(l => (
                  <div key={l} className={`text-[10px] font-mono ${l.startsWith("✓") ? "text-slate-400" : "text-slate-600"}`}>{l}</div>
                ))}
              </div>
              <div className="text-[10px] text-slate-600 mt-auto pt-1 border-t border-slate-700/30">
                <span className="font-semibold">Prereq:</span> Homebrew installed, Terminal with Full Disk Access in Privacy settings
              </div>
            </div>
          </div>

          {/* ── Row 3: HAK5 Device Matrix + CRTA receipts ─────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">

            {/* HAK5 device registry */}
            <div className="rounded-xl border border-slate-700/50 bg-slate-900/30 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Usb className="w-4 h-4 text-rose-400" />
                <span className="text-slate-200 font-bold text-sm">HAK5 Device Registry</span>
                <span className="text-[10px] text-slate-600 ml-auto">HKAT-CR on attach</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {[
                  { device: "WiFi Pineapple",   vid: "0CF3", pid: "9271", role: "Rogue AP · deauth · MITM",        udev: "udev rule + auto-symlink" },
                  { device: "Bash Bunny",        vid: "1D6B", pid: "0104", role: "USB HID / RNDIS payload delivery", udev: "auto-detect serial mode" },
                  { device: "USB Rubber Ducky",  vid: "03EB", pid: "2402", role: "HID keystroke injection",          udev: "read-only mount guard" },
                  { device: "Shark Jack",        vid: "0403", pid: "6001", role: "LAN tap · passive harvest",        udev: "auto-start L2 scanner" },
                  { device: "Packet Squirrel",   vid: "0403", pid: "6001", role: "In-line packet intercept",         udev: "tcpdump auto-spawn" },
                  { device: "LAN Turtle",        vid: "0557", pid: "2008", role: "Covert tunnel · persistence",      udev: "gp-turtle.service start" },
                ].map(d => (
                  <div key={d.device} className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-rose-300 text-[11px] font-bold">{d.device}</span>
                        <span className="text-slate-600 text-[10px] font-mono">{d.vid}:{d.pid}</span>
                      </div>
                      <div className="text-slate-500 text-[10px] mt-0.5">{d.role}</div>
                    </div>
                    <div className="text-slate-600 text-[10px] text-right flex-shrink-0 max-w-28 leading-tight">{d.udev}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 10 CRTA Receipt Schemas */}
            <div className="rounded-xl border border-slate-700/50 bg-slate-900/30 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span className="text-slate-200 font-bold text-sm">10 CRTA Receipt Schemas</span>
                <span className="ml-auto text-xs font-mono text-slate-500">GP-#1766–#1775</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { code: "HKAT-CR",  gp: 1766, label: "HAK5 Device Attach",  stage: "entry" },
                  { code: "PCAP-CR",  gp: 1767, label: "Capture Start",        stage: "entry" },
                  { code: "L2SR-CR",  gp: 1768, label: "L2 Passive Harvest",   stage: "recon" },
                  { code: "L4AS-CR",  gp: 1769, label: "nmap Survey",          stage: "recon" },
                  { code: "PTSC-CR",  gp: 1770, label: "Scope Register",       stage: "scope" },
                  { code: "PTBB-CR",  gp: 1771, label: "BashBunny Task",       stage: "exploit" },
                  { code: "PTSC2-CR", gp: 1772, label: "C2 Dispatch",          stage: "exploit" },
                  { code: "RPCA-CR",  gp: 1773, label: "PCAP Archive",         stage: "evidence" },
                  { code: "VGPT-CR",  gp: 1774, label: "Finding Ingest",       stage: "evidence" },
                  { code: "PTKB-CR",  gp: 1775, label: "KB Entry",             stage: "evidence" },
                ].map(({ code, gp, label, stage }) => {
                  const stageColor = stage === "entry" ? "rose" : stage === "recon" ? "amber" : stage === "scope" ? "blue" : stage === "exploit" ? "purple" : "emerald";
                  return (
                    <div key={code} className="flex flex-col gap-0.5 p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                      <div className="flex items-center gap-1.5">
                        <span className="text-rose-300 text-[11px] font-mono font-bold">{code}</span>
                        <span className={`text-[8px] px-1 rounded border border-${stageColor}-800/40 text-${stageColor}-400 bg-${stageColor}-950/40`}>{stage}</span>
                      </div>
                      <span className="text-slate-600 text-[10px]">GP-#{gp}</span>
                      <span className="text-slate-500 text-[10px]">{label}</span>
                    </div>
                  );
                })}
              </div>
              <div className="rounded-lg bg-slate-950/40 border border-emerald-900/20 p-2.5">
                <div className="text-emerald-400 text-[10px] font-semibold mb-1">Chain-of-Custody Flow</div>
                <div className="flex items-center gap-1 flex-wrap">
                  {["HKAT-CR", "→", "PTSC-CR", "→", "PCAP-CR", "→", "L2SR-CR", "→", "L4AS-CR", "→", "PTBB-CR", "→", "VGPT-CR", "→", "RPCA-CR", "→", "VeriGate"].map((s, i) => (
                    <span key={i} className={`text-[10px] ${s === "→" ? "text-slate-400" : s === "VeriGate" ? "text-emerald-400 font-bold" : "text-slate-500 font-mono"}`}>{s}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ── Row 4: WiFi Defense + 8-Tab Command Center overview ─────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">

            {/* WiFi defense installer */}
            <div className="rounded-xl border border-blue-800/40 bg-blue-950/10 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-blue-400" />
                <span className="text-blue-300 font-bold text-sm">Mac Mini — WiFi Defense Daemon</span>
                <span className="ml-auto text-[10px] text-slate-600 font-mono">mac-wifi-defense</span>
              </div>
              <p className="text-slate-600 text-xs">
                Continuous AP scan + rogue detection + PCAP + VGPT-CR findings on M4 Mac Mini.
                Runs as a launchd agent. Editable known-routers allowlist at <code className="text-slate-400">~/.gp/wifi-defense/known-routers.json</code>.
              </p>
              <GenerateInstallLinkButton
                target="mac-wifi-defense"
                filename="gp-mac-wifi-defense-install.sh"
              />
              <a
                href="/pentest-pi"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-700/50 bg-slate-900/40 hover:border-blue-700/40 text-slate-400 hover:text-blue-300 text-xs font-semibold transition-colors"
              >
                <Terminal className="w-3.5 h-3.5" />
                Automation tab → WiFi Defense
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
              <div className="rounded-lg border border-blue-900/30 bg-blue-950/10 p-2.5">
                <div className="text-blue-400 text-[10px] font-semibold mb-1.5">What it does</div>
                {[
                  "Scans for all visible SSIDs every 30 s (macOS airport framework)",
                  "Compares against your known-routers.json allowlist",
                  "Flags any BSSID that wasn't there on last boot as ROGUE-AP",
                  "Captures management frames on en0 → .pcap archive",
                  "Posts VGPT-CR finding to VeriGate evidence bridge",
                  "Alerts via GP notify channel on new rogue detection",
                ].map(l => (
                  <div key={l} className="flex gap-1.5 text-[10px] text-slate-500">
                    <span className="text-blue-600 flex-shrink-0">•</span>
                    <span>{l}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 8-Tab Command Center overview */}
            <div className="rounded-xl border border-rose-800/40 bg-rose-950/10 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span className="text-rose-300 font-bold text-sm">8-Tab Command Center</span>
                <span className="ml-auto text-[10px] text-slate-600 font-mono">/pentest-pi</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { tab: "Status",     desc: "Node health · CRTA receipt browser · uptime",    icon: "⬤" },
                  { tab: "Engagement", desc: "Define scope CIDR/host list → PTSC-CR gate",      icon: "🎯" },
                  { tab: "Devices",    desc: "HAK5 attach register · per-device HKAT-CR",       icon: "🔌" },
                  { tab: "Capture",    desc: "Passive PCAP start/stop · RPCA-CR archive",       icon: "📡" },
                  { tab: "Scan",       desc: "L2 passive harvest · scoped nmap L4 survey",      icon: "🔍" },
                  { tab: "C2",         desc: "Task dispatch queue · live result stream",         icon: "📟" },
                  { tab: "Findings",   desc: "Severity triage (Critical→Info) · VGPT-CR",      icon: "🐛" },
                  { tab: "Automation", desc: "MCP bash generator · per-platform scenarios",     icon: "⚙" },
                ].map(t => (
                  <div key={t.tab} className="flex items-start gap-1.5 p-2 rounded-lg bg-slate-900/50 border border-slate-800">
                    <span className="text-xs flex-shrink-0 mt-0.5">{t.icon}</span>
                    <div>
                      <div className="text-rose-400 text-[10px] font-bold leading-none mb-0.5">{t.tab}</div>
                      <div className="text-slate-500 text-[10px] leading-tight">{t.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
              <a
                href="/pentest-pi"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-auto flex items-center justify-center gap-2 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold transition-colors"
              >
                <Play className="w-4 h-4" />
                Launch Command Center
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </a>
            </div>
          </div>
        </section>

        {/* ── Pi Sovereign Mesh Network — FAM-PMN ─────────────────────────── */}
        <section id="hub-section-pi-mesh">
          <SectionHeader icon={GitMerge} label="Pi Sovereign Mesh — FAM-PMN · GP-#1398–#1407" color="cyan" />
          {meshError && <p role="alert" className="mt-2 text-xs text-rose-300">{meshError}{mesh ? " Showing the previous snapshot; current state is unknown." : ""}</p>}

          {/* Mesh status bar */}
          <div className="flex items-center justify-between mb-4">
            {mesh && !meshLoading && (
              <div className="flex items-center gap-3">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${mesh.meshHealthy ? "bg-emerald-950/60 text-emerald-300 border border-emerald-700/50" : mesh.summary.totalPeers > 0 ? "bg-amber-950/60 text-amber-300 border border-amber-700/50" : "bg-slate-900/60 text-slate-400 border border-slate-700"}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${mesh.meshHealthy ? "bg-emerald-400" : mesh.summary.totalPeers > 0 ? "bg-amber-400" : "bg-slate-500"}`} />
                  {mesh.meshHealthy ? "MESH HEALTHY" : mesh.summary.totalPeers > 0 ? "MESH DEGRADED" : "NO PEERS YET"}
                </span>
                <span className="text-slate-500 text-xs">{mesh.summary.activePeers} peers · {mesh.summary.activeLinks} links</span>
                {mesh.summary.pendingOfflineReceipts > 0 && (
                  <span className="text-amber-400 text-xs font-mono">{mesh.summary.pendingOfflineReceipts} offline receipts queued</span>
                )}
              </div>
            )}
            {!mesh && !meshLoading && <div />}
            <button
              onClick={loadMesh}
              disabled={meshLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${meshLoading ? "animate-spin" : ""}`} />
              Refresh Mesh
            </button>
          </div>

          {/* Topology diagram */}
          {(meshLoading || !mesh) ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              {[...Array(3)].map((_, i) => <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 h-24 animate-pulse" />)}
            </div>
          ) : (
            <div className="mb-4">
              {/* Live topology: peers + links */}
              {mesh.peers.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-6 text-center">
                  <WifiOff className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                  <p className="text-slate-400 text-sm font-semibold mb-1">No mesh peers registered yet</p>
                  <p className="text-slate-600 text-xs">Install Pi1 and Pi2 using the scripts below. They will auto-discover each other via UDP broadcast on boot.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {mesh.peers.map(p => {
                    const nodeRecertLoading = recertLoading[p.node_id] ?? false;
                    const latestRecert = recertLatest[p.node_id];
                    return (
                    <div key={p.node_id} className={`rounded-xl border p-4 flex flex-col gap-2 ${p.status === "active" ? "border-emerald-800/50 bg-emerald-950/10" : "border-slate-700/50 bg-slate-900/20"}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-200 text-sm font-bold">{p.label || p.node_id}</span>
                        <span className={`text-xs font-mono px-1.5 py-0.5 rounded border ${p.status === "active" ? "text-emerald-400 bg-emerald-950/60 border-emerald-800" : "text-slate-500 bg-slate-900/40 border-slate-700"}`}>
                          {p.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-slate-500 text-xs font-mono truncate">{p.node_id}</div>
                      {p.ip_address && <div className="text-slate-600 text-xs">IP: {p.ip_address} · Port: {p.mesh_port}</div>}
                      <div className="text-slate-400 text-xs font-mono">CRTA: {p.crta_identity?.slice(0, 16)}…</div>
                      {p.last_seen && <div className="text-slate-600 text-xs">Last seen: {new Date(p.last_seen).toLocaleTimeString()}</div>}
                      {/* Last ARCSD-CR receipt summary */}
                      {latestRecert && (
                        <div className={`rounded-lg px-2 py-1 text-xs font-mono border ${latestRecert.passed ? "border-emerald-800/50 bg-emerald-950/20 text-emerald-400" : "border-amber-800/50 bg-amber-950/20 text-amber-400"}`}>
                          {latestRecert.passed ? "✓" : "⚠"} ARCSD-CR · score {latestRecert.score}/75 · {new Date(latestRecert.ts).toLocaleTimeString()}
                        </div>
                      )}
                      {/* Re-certify action */}
                      <button
                        onClick={() => triggerRecertify(p.node_id)}
                        disabled={nodeRecertLoading}
                        className="mt-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-700/50 bg-cyan-950/30 hover:bg-cyan-950/60 text-cyan-300 text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Re-run ARCS certification for this node and issue a fresh ARCSD-CR receipt"
                      >
                        <RefreshCw className={`w-3 h-3 ${nodeRecertLoading ? "animate-spin" : ""}`} />
                        {nodeRecertLoading ? "Certifying…" : "Re-certify (ARCS)"}
                      </button>
                    </div>
                    );
                  })}

                  {/* Hub node (always present) */}
                  <div className="rounded-xl border border-cyan-800/50 bg-cyan-950/10 p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-200 text-sm font-bold">Guardian Posse Hub</span>
                      <span className="text-xs font-mono px-1.5 py-0.5 rounded border text-cyan-400 bg-cyan-950/60 border-cyan-800">ONLINE</span>
                    </div>
                    <div className="text-slate-500 text-xs font-mono">hub-server</div>
                    <div className="text-slate-600 text-xs">Cloud relay point · PMNBR bridge target</div>
                  </div>
                </div>
              )}

              {/* Active links */}
              {mesh.links.length > 0 && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                  {mesh.links.map(l => (
                    <div key={`${l.node_a}-${l.node_b}`} className={`rounded-lg border p-3 flex items-center gap-3 ${l.status === "active" ? "border-emerald-800/40 bg-emerald-950/10" : l.status === "partitioned" ? "border-rose-800/40 bg-rose-950/10" : "border-slate-700/40 bg-slate-900/20"}`}>
                      <ArrowLeftRight className={`w-4 h-4 flex-shrink-0 ${l.status === "active" ? "text-emerald-400" : l.status === "partitioned" ? "text-rose-400" : "text-slate-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="text-slate-200 text-xs font-mono">{l.node_a} ↔ {l.node_b}</div>
                        <div className="text-slate-600 text-xs">KX: {l.kx_receipt?.slice(0, 12)}… · {l.status}</div>
                      </div>
                      <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${l.status === "active" ? "text-emerald-400" : l.status === "partitioned" ? "text-rose-400" : "text-slate-500"}`}>
                        {l.status === "active" ? "DIRECT" : l.status === "partitioned" ? "SPLIT" : l.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Partition history */}
              {mesh.partitions.filter(p => !p.rejoined_at).length > 0 && (
                <div className="mt-3 rounded-xl border border-rose-800/40 bg-rose-950/10 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span className="text-rose-300 text-xs font-bold">Open Partitions (PMNPA)</span>
                  </div>
                  {mesh.partitions.filter(p => !p.rejoined_at).map(p => (
                    <div key={p.id} className="text-xs text-slate-400 font-mono">
                      {p.reporting_node} lost {p.lost_peer} · {new Date(p.detected_at).toLocaleString()}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 10-invention patent grid */}
          <div className="rounded-xl border border-cyan-800/40 bg-cyan-950/10 p-4">
            <div className="flex items-center gap-2 mb-3">
              <Network className="w-4 h-4 text-cyan-400" />
              <span className="text-cyan-300 text-sm font-bold">FAM-PMN — 10 Inventions · GP-#1398–#1407</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {[
                { code: "PMNSD",     gp: 1398, label: "Node Discovery" },
                { code: "PMNKX",     gp: 1399, label: "Key Exchange" },
                { code: "PMNRG",     gp: 1400, label: "Gossip Chain" },
                { code: "PMNOL",     gp: 1401, label: "Offline Queue" },
                { code: "PMNBR",     gp: 1402, label: "Bridge Relay" },
                { code: "PMNQS",     gp: 1403, label: "Quorum Gate" },
                { code: "PMNHB",     gp: 1404, label: "Health Beacon" },
                { code: "PMNPA",     gp: 1405, label: "Partition Alert" },
                { code: "PMNRM",     gp: 1406, label: "Receipt Merge" },
                { code: "PMNSD-CR",  gp: 1407, label: "Sovereignty Desc" },
              ].map(inv => (
                <div key={inv.code} className="rounded-lg bg-slate-900/60 border border-slate-800 p-2 text-center">
                  <div className="text-cyan-300 font-bold text-xs leading-none">{inv.code}</div>
                  <div className="text-slate-600 text-xs mt-0.5">GP-#{inv.gp}</div>
                  <div className="text-slate-500 text-xs mt-0.5 leading-tight">{inv.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Mesh receipt */}
          {mesh?.receipt && (
            <div className="mt-3 rounded-lg bg-slate-900/60 border border-slate-800 p-3 flex items-center gap-3">
              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
              <span className="font-mono text-xs text-slate-500">
                {mesh.receipt.type} · topo:{mesh.receipt.topologyHash.slice(0, 12)}… · {mesh.receipt.ts}
              </span>
            </div>
          )}
        </section>

        {/* ── ARCS Re-certification Compliance Dashboard ──────────────────── */}
        <section id="hub-section-arcs-recert">
          <SectionHeader icon={ShieldCheck} label="ARCS Re-certification Dashboard — ARCSD-CR · GP-#1502" color="cyan" />

          <div className="flex items-center justify-between mb-4">
            <p className="text-slate-500 text-xs">
              Remote re-certification receipts for SovereignPi nodes. Each entry is a fresh ARCSD-CR issued
              by the hub without SSH access to the device.
            </p>
            <button
              onClick={loadRecertHistory}
              disabled={recertHistoryLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50 shrink-0 ml-4"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${recertHistoryLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {recertHistoryLoading && recertReceipts.length === 0 ? (
            <div className="grid grid-cols-1 gap-2">
              {[...Array(3)].map((_, i) => <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 h-16 animate-pulse" />)}
            </div>
          ) : recertReceipts.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-6 text-center">
              <ShieldCheck className="w-8 h-8 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400 text-sm font-semibold mb-1">No re-certification receipts yet</p>
              <p className="text-slate-600 text-xs">
                Click <span className="font-mono text-cyan-500">Re-certify (ARCS)</span> on a mesh node above to issue the first ARCSD-CR receipt.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/20">
              <table className="w-full text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Node ID</th>
                    <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Receipt ID</th>
                    <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Score</th>
                    <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Result</th>
                    <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Phases</th>
                    <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Issued At</th>
                    <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">HMAC Tag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {recertReceipts.map((r, i) => {
                    const phases = Array.isArray(r.phase_results) ? r.phase_results : [];
                    const passedPhases = phases.filter(p => p.ok).length;
                    return (
                      <tr key={r.id ?? i} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 text-cyan-400 max-w-[160px] truncate">{r.node_id}</td>
                        <td className="py-2.5 px-3 text-slate-400 max-w-[140px] truncate">{r.receipt_id}</td>
                        <td className="py-2.5 px-3">
                          <span className={`font-bold ${r.score >= 75 ? "text-emerald-400" : "text-amber-400"}`}>
                            {r.score}/75
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${r.passed ? "bg-emerald-900/50 text-emerald-300 border border-emerald-800" : "bg-amber-900/50 text-amber-300 border border-amber-800"}`}>
                            {r.passed ? "PASS" : "WARN"}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">
                          {phases.length > 0
                            ? `${passedPhases}/${phases.length} (${phases.map(p => p.phase + (p.ok ? "✓" : "✗")).join(" ")})`
                            : "—"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {r.created_at ? new Date(r.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 max-w-[120px] truncate">{r.tag?.slice(0, 16)}…</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Re-certify from this panel (by node ID) */}
          {mesh && mesh.peers.length > 0 && (
            <div className="mt-4 rounded-xl border border-cyan-800/30 bg-cyan-950/10 p-4">
              <div className="flex items-center gap-2 mb-3">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                <span className="text-cyan-300 text-sm font-bold">Quick Re-certify by Node</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {mesh.peers.map(p => {
                  const loading = recertLoading[p.node_id] ?? false;
                  const latest = recertLatest[p.node_id];
                  return (
                    <button
                      key={p.node_id}
                      onClick={() => triggerRecertify(p.node_id)}
                      disabled={loading}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 ${
                        latest?.passed
                          ? "border-emerald-700/50 bg-emerald-950/30 hover:bg-emerald-950/60 text-emerald-300"
                          : "border-cyan-700/50 bg-cyan-950/30 hover:bg-cyan-950/60 text-cyan-300"
                      }`}
                      title={latest ? `Last: score ${latest.score}/75 · ${new Date(latest.ts).toLocaleString()}` : "No ARCSD-CR on file — click to issue"}
                    >
                      <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                      {p.label || p.node_id}
                      {latest && (
                        <span className={`ml-1 font-mono text-[10px] ${latest.passed ? "text-emerald-400" : "text-amber-400"}`}>
                          {latest.score}/75
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* ── PCM^RTOS + Nucleus Testbed ──────────────────────────────────── */}
        <section id="hub-section-pcm-testbed">
          <SectionHeader icon={FlaskConical} label="PCM^RTOS + Nucleus Testbed" color="cyan" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <a
              href={resolveHubUrl("/guardianposse-grid/pcm-testbed")}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-cyan-800/50 bg-cyan-950/20 hover:border-cyan-600/60 p-5 flex flex-col gap-3 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-cyan-300 font-bold text-sm">PCM Integration Testbed</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <p className="text-slate-500 text-xs">110 runners · PCM^RTOS + rtosPCM · GP-PATENT_1–PATENT_128</p>
              <span className="text-xs font-mono px-2 py-0.5 rounded border border-cyan-800 text-cyan-400 bg-cyan-950/60 w-fit">PCM INTEGRATION TESTBED</span>
            </a>

            <button
              onClick={() => setLoc("/spiderclaw-v2")}
              className="rounded-xl border border-violet-800/50 bg-violet-950/20 hover:border-violet-600/60 p-5 flex flex-col gap-3 transition-all text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-violet-300 font-bold text-sm">SpiderClaw V2 — SC2VG Bridge</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <p className="text-slate-500 text-xs">Cross-platform sovereignty · PCM^RTOS on hot path · 10 inventions</p>
              <span className="text-xs font-mono px-2 py-0.5 rounded border border-violet-800 text-violet-400 bg-violet-950/60 w-fit">FAM-SC2 · GP-#1255</span>
            </button>

            <button
              onClick={() => setLoc("/ai-governer")}
              className="rounded-xl border border-amber-800/50 bg-amber-950/20 hover:border-amber-600/60 p-5 flex flex-col gap-3 transition-all text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-amber-300 font-bold text-sm">AI Governer + Nuclear Cyberstack</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <p className="text-slate-500 text-xs">PCM^RTOS nuclear chain · FAM-QPCM · 10 inventions</p>
              <span className="text-xs font-mono px-2 py-0.5 rounded border border-amber-800 text-amber-400 bg-amber-950/60 w-fit">FAM-QPCM · GP-#1141</span>
            </button>
          </div>
        </section>

        {/* ── Compliance Command ──────────────────────────────────────────── */}
        <section id="hub-section-compliance">
          <SectionHeader icon={ShieldCheck} label="Compliance Command — SpiderClaw Mapped" color="emerald" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <ComplianceCard label="CMMC Level 2 Evidence Hub"    sub="110 practices · SpiderClaw automated evidence" href="/spiderclaw-cmmc-l2"         badge="CMMC L2"     color="emerald" />
            <ComplianceCard label="SpiderClaw Compliance Portal" sub="Unified compliance portal · all frameworks"    href="/spiderclaw-compliance-portal" badge="SC PORTAL"  color="emerald" />
            <ComplianceCard label="SpiderClaw Compliance Repo"   sub="CRTA-anchored posture · VeriGate gate"         href="/spiderclaw-compliance-repo"   badge="CRTA"       color="sky"     />
            <ComplianceCard label="FedRAMP + NERC CIP Evidence"  sub="Continuous ATO · NERC CIP 89-90%"              href="/guardianposse-grid/compliance-hub"   badge="FedRAMP"    color="amber"   />
            <ComplianceCard label="CMMC Coach"                   sub="SpiderClaw-powered CMMC L2 coach"              href="/spiderclaw-cmmc-coach"               badge="AI COACH"   color="violet"  />
            <ComplianceCard label="SOC2 Readiness"               sub="FAM-MELO · MELODY governance framework"        href="/guardianposse-grid/soc2-readiness"   badge="SOC2"       color="orange"  />
          </div>
        </section>

        {/* ── Secure Comms ────────────────────────────────────────────────── */}
        <section id="hub-section-secure-comms">
          <SectionHeader icon={Radio} label="Secure Comms — Family Network" color="violet" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <QuickLink label="Sovereign Messenger"  href="/guardianposse-grid/sovereign-messenger-service" icon={Lock}    color="violet" />
            <QuickLink label="PQ Messenger Hub"     href="/guardianposse-grid/pq-messenger"                icon={Network} color="cyan"   />
            <QuickLink label="SpiderClaw Relay"     path="/spiderclaw-relay"                               icon={Wifi}    color="teal"   />
            <QuickLink label="Frequency Sovereignty" href="/guardianposse-grid/secure-comms#fam-fs"        icon={Radio}   color="indigo" />
            <QuickLink label="MINT Networking"      path="/mint-networking"                                icon={Layers}  color="teal"   />
            <QuickLink label="Secure Meet"          href="/guardianposse-grid/secure-meet"                 icon={Globe}   color="violet" />
            <QuickLink label="Pi Telemetry Mesh"    path="/pi-telemetry"                                   icon={Cpu}     color="cyan"   />
            <QuickLink label="Relay Node Status"    path="/spiderclaw-v2"                                  icon={Activity} color="rose"   />
          </div>
        </section>

        {/* ── Automations ─────────────────────────────────────────────────── */}
        <section id="hub-section-automations">
          <SectionHeader icon={Zap} label="Automations — Zapier · Gmail · Resend" color="orange" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

            {/* Zapier */}
            <div className="rounded-xl border border-orange-800/50 bg-orange-950/10 p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2.5">
                <Zap className="w-5 h-5 text-orange-400" />
                <span className="font-bold text-sm text-orange-300">Zapier Webhook</span>
              </div>
              <p className="text-slate-500 text-xs">
                Bearer-token endpoint wired to Guardian Posse relay. Activate via Zapier automation when a trigger fires.
              </p>
              <div className="rounded-lg bg-slate-900/80 border border-slate-700/50 p-3">
                <div className="text-xs text-slate-500 mb-1 font-mono uppercase tracking-wide">Endpoint</div>
                <div className="flex items-center gap-2">
                  <code className="text-xs text-orange-300 font-mono flex-1 break-all">{API}/api/relay/zapier/activate</code>
                  <CopyButton text={`${API}/api/relay/zapier/activate`} />
                </div>
              </div>
              <button
                onClick={() => setLoc("/spiderclaw-v2")}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-orange-700/50 hover:bg-orange-950/40 text-orange-300 text-xs font-semibold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" /> View Relay Config
              </button>
            </div>

            {/* Gmail */}
            <div className="rounded-xl border border-sky-800/50 bg-sky-950/10 p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2.5">
                <Mail className="w-5 h-5 text-sky-400" />
                <span className="font-bold text-sm text-sky-300">Gmail Automations</span>
              </div>
              <p className="text-slate-500 text-xs">
                GMAIL_APP_PASSWORD wired. Recruiter mail-scheduler polls INBOX every 5 min. Secure comms notifications use Gmail as secondary channel.
              </p>
              <div className="rounded-lg bg-slate-900/80 border border-slate-700/50 p-3 flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                <span className="text-xs text-slate-400">Gmail integration active · polling every 5 min</span>
              </div>
              <button
                onClick={() => setLoc("/automations")}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-sky-700/50 hover:bg-sky-950/40 text-sky-300 text-xs font-semibold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Automations Dashboard
              </button>
            </div>

            {/* Resend */}
            <div className="rounded-xl border border-emerald-800/50 bg-emerald-950/10 p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2.5">
                <Send className="w-5 h-5 text-emerald-400" />
                <span className="font-bold text-sm text-emerald-300">Resend</span>
              </div>
              <p className="text-slate-500 text-xs">
                Transactional email via Resend SDK. OTPs, notifications, PCM family check-ins. Sends to your three authorized addresses.
              </p>

              {notifyState !== "idle" && (
                <div className={`rounded-lg p-2.5 text-xs font-mono ${notifyState === "ok" ? "bg-emerald-950/40 text-emerald-300" : notifyState === "err" ? "bg-rose-950/40 text-rose-300" : "bg-slate-900/60 text-slate-400"}`}>
                  {notifyState === "sending" ? "Sending…" : notifyMsg}
                </div>
              )}

              <button
                onClick={sendTestNotification}
                disabled={notifyState === "sending"}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Send Family Check-In
              </button>
            </div>
          </div>
        </section>

        {/* ── GP_RTOS + PCM Patent Chain ───────────────────────────────────── */}
        <section id="hub-section-gp-rtos">
          <SectionHeader icon={Terminal} label="GP_RTOS + PCM Patent Chain" color="sky" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-sky-800/50 bg-sky-950/10 p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2.5 mb-1">
                <Terminal className="w-4.5 h-4.5 text-sky-400" />
                <span className="font-bold text-sm text-sky-300">GP_RTOS Native Harness</span>
                <span className="font-mono text-xs px-1.5 py-0.5 rounded border text-emerald-400 bg-emerald-950/60 border-emerald-800">5/5 PASS</span>
              </div>
              <p className="text-slate-500 text-xs">
                FreeRTOS POSIX simulator · bundled SHA-256 · FreeRTOSConfig.h static-alloc trap · Raspberry Pi ready. Build runs on Nix.
              </p>
              <div className="rounded-lg bg-slate-900/80 border border-slate-700/50 p-3">
                <div className="text-xs text-slate-500 mb-1 font-mono uppercase tracking-wide">Build command</div>
                <div className="flex items-center gap-2">
                  <code className="text-xs text-sky-300 font-mono flex-1">pnpm --filter @workspace/scripts run gp-rtos:build</code>
                  <CopyButton text="pnpm --filter @workspace/scripts run gp-rtos:build" />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-amber-800/50 bg-amber-950/10 p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2.5 mb-1">
                <FileCode2 className="w-4.5 h-4.5 text-amber-400" />
                <span className="font-bold text-sm text-amber-300">PCM Patent Chain</span>
                <span className="font-mono text-xs px-1.5 py-0.5 rounded border text-amber-400 bg-amber-950/60 border-amber-800">GP-#1–#1437</span>
              </div>
              <p className="text-slate-500 text-xs">
                1437 inventions across 75+ families. Nucleus encoder/decoder on hot path. VeriGate compliance gate. CRTA-anchored receipts on every output.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Patents Filed", val: "1437" },
                  { label: "Families",      val: "75+" },
                  { label: "Next GP-#",     val: "1408" },
                ].map((m) => (
                  <div key={m.label} className="rounded-lg bg-slate-900/60 border border-slate-800 p-2.5 text-center">
                    <div className="text-amber-300 font-bold text-lg leading-none">{m.val}</div>
                    <div className="text-slate-600 text-xs mt-1">{m.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── VeriGate + AuthentiAAD ───────────────────────────────────────── */}
        <section id="hub-section-verigate">
          <SectionHeader icon={Key} label="VeriGate + AuthentiAAD" color="rose" />
          <HubDemoProfileNote />
          <VerigateOperationalEvidencePanel />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button onClick={() => setLoc("/vcg-trade-governance")}
              className="rounded-xl border border-rose-800/50 bg-rose-950/10 hover:border-rose-600/60 p-5 flex flex-col gap-2 text-left transition-all">
              <span className="text-rose-300 font-bold text-sm">VCG Trade Governance</span>
              <p className="text-slate-500 text-xs">VeriGate + PCM^RTOS · VTGWR win rate as cryptographic claim</p>
              <span className="text-xs font-mono text-rose-400">FAM-VTG · GP-#1368</span>
            </button>
            <a href={resolveHubUrl("/kojie-tools/authentiaad-speed")} target="_blank" rel="noopener noreferrer"
              className="rounded-xl border border-amber-800/50 bg-amber-950/10 hover:border-amber-600/60 p-5 flex flex-col gap-2 text-left transition-all cursor-pointer">
              <div className="flex items-center justify-between">
                <span className="text-amber-300 font-bold text-sm">AuthentiAAD Speed</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <p className="text-slate-500 text-xs">FAM-ADVD · 4 engines · GSCR grand score · Collusion + Readiness tabs</p>
              <span className="text-xs font-mono text-amber-400">GP-#1378–#1437 · 60 inventions</span>
            </a>
            <button onClick={() => setLoc("/compliance-hub")}
              className="rounded-xl border border-emerald-800/50 bg-emerald-950/10 hover:border-emerald-600/60 p-5 flex flex-col gap-2 text-left transition-all">
              <span className="text-emerald-300 font-bold text-sm">Compliance Hub</span>
              <p className="text-slate-500 text-xs">CMMC + FedRAMP + NERC CIP · 5 families · full evidence chain</p>
              <span className="text-xs font-mono text-emerald-400">CRTA-anchored · VeriGate gate</span>
            </button>
          </div>
        </section>
        <section id="hub-section-field-tools">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-violet-300 font-bold text-sm uppercase tracking-wide">Field Tools</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button onClick={() => setLoc("/loot")}
              className="rounded-xl border border-violet-800/50 bg-violet-950/10 hover:border-violet-600/60 p-5 flex flex-col gap-2 text-left transition-all">
              <span className="text-violet-300 font-bold text-sm">Field Captures</span>
              <p className="text-slate-500 text-xs">HaK5 / OMG Cable loot sync · AI compliance mapping · CMMC+NIST control chips</p>
              <span className="text-xs font-mono text-violet-400">POST /api/loot/ingest</span>
            </button>
            <button onClick={() => setLoc("/family-demo")}
              className="rounded-xl border border-sky-800/50 bg-sky-950/10 hover:border-sky-600/60 p-5 flex flex-col gap-2 text-left transition-all">
              <span className="text-sky-300 font-bold text-sm">Family Demo</span>
              <p className="text-slate-500 text-xs">6-node live fleet · Cloud Hub · MacBook Hub · Mac Mini Edge · Pi1 · Pi2 · Pi Pentest</p>
              <span className="text-xs font-mono text-sky-400">Live health polling · CRTA chain</span>
            </button>
          </div>
        </section>
        </TabsContent>)}
        </Tabs>

      {showGovModal && (
        <GovernanceFlowModal
          open={showGovModal}
          onClose={() => setShowGovModal(false)}
          autoStart
        />
      )}

      </div>
    </div>
  );
}

type FleetResponse = {
  ok: boolean;
  fleet: FleetNode[];
  summary: { total: number; live: number; stale: number; unseen: number };
  generatedAt: string;
};

function formatAgeShort(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)}s ago`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)}m ago`;
  return `${Math.round(ms / 3_600_000)}h ago`;
}

function SovereignPiFleetPanel() {
  return isOfflineMode
    ? <LocalHubFleetView title="Live Pi Fleet Attestation" embedded />
    : <LegacySovereignPiFleetPanel />;
}

function LegacySovereignPiFleetPanel() {
  const [fleet, setFleet] = useState<FleetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${API}/api/pi-telemetry/sovereignpi-fleet`, {
        headers: apiHeaders(), credentials: "include", cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFleet(await res.json() as FleetResponse);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "fetch failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="rounded-xl border border-amber-800/40 bg-amber-950/10 p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Activity className="w-4 h-4 text-amber-400" />
        <span className="text-amber-300 font-bold text-sm uppercase tracking-wide">Live Fleet Attestation</span>
        {fleet && (
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs font-mono text-emerald-400">{fleet.summary.live} live</span>
            {fleet.summary.stale > 0 && <span className="text-xs font-mono text-amber-400">{fleet.summary.stale} stale</span>}
            {fleet.summary.unseen > 0 && <span className="text-xs font-mono text-slate-500">{fleet.summary.unseen} unseen</span>}
          </div>
        )}
        <button onClick={() => void load()} disabled={loading} className="p-1.5 rounded hover:bg-white/10 transition-colors disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 text-slate-400 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {err && (
        <div className="text-xs text-rose-400 font-mono bg-rose-950/30 border border-rose-800/40 rounded-lg px-3 py-2 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          {err}
        </div>
      )}

      {loading && !fleet ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-14 rounded-lg bg-slate-800/30 animate-pulse" />
          ))}
        </div>
      ) : fleet ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {fleet.fleet.map(node => {
            const status = node.neverSeen ? "unseen" : node.stale ? "stale" : "live";
            const dotCls = status === "live" ? "bg-emerald-400 animate-pulse" : status === "stale" ? "bg-amber-400" : "bg-slate-600";
            const borderCls = status === "live" ? "border-emerald-800/40 bg-emerald-950/15" : status === "stale" ? "border-amber-700/40 bg-amber-950/15" : "border-slate-700/30 bg-slate-900/20";
            const labelCls = status === "live" ? "text-emerald-300" : status === "stale" ? "text-amber-300" : "text-slate-500";
            return (
              <div key={node.receiptType} className={`rounded-lg border ${borderCls} px-3 py-2 flex flex-col gap-1`}>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotCls}`} />
                  <span className={`text-xs font-semibold ${labelCls}`}>{node.label}</span>
                  <span className="ml-auto text-[10px] font-mono text-slate-500 px-1.5 py-0.5 rounded bg-slate-800/50 border border-slate-700/30">{node.receiptType}</span>
                </div>
                <div className="flex items-center gap-3 text-[10px] font-mono text-slate-500 pl-4">
                  {node.nodeId ? (
                    <span className="truncate">{node.nodeId}</span>
                  ) : (
                    <span className="italic">no heartbeat yet</span>
                  )}
                  {node.ageMs !== undefined && (
                    <span className="flex items-center gap-1 ml-auto flex-shrink-0">
                      <Clock className="w-2.5 h-2.5" />
                      {formatAgeShort(node.ageMs)}
                    </span>
                  )}
                </div>
                {node.crtaHash && (
                  <div className="flex items-center gap-1.5 pl-4 text-[9px] font-mono text-slate-600">
                    <Hash className="w-2.5 h-2.5 flex-shrink-0" />
                    <span className="truncate">{node.crtaHash.slice(0, 20)}…</span>
                  </div>
                )}
                {node.stale && !node.neverSeen && (
                  <div className="flex items-center gap-1 pl-4 text-[10px] text-amber-500">
                    <AlertTriangle className="w-2.5 h-2.5 flex-shrink-0" />
                    No heartbeat &gt;5 min
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="text-[10px] font-mono text-slate-600">
        Auto-refreshes every 30 s · Stale threshold: 5 min · Full view in Guardian CRM → SovereignPi Fleet
      </div>
    </div>
  );
}
