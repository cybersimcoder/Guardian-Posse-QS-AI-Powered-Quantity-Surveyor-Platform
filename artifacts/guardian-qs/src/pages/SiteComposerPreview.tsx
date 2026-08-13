/**
 * SiteComposerPreview.tsx
 * Route: /site-composer-preview
 *
 * Let a BFS contact (or any partner prospect) type their brand name,
 * pick a color, and instantly see a mock Guardian QS dashboard
 * rendered under their brand tokens — all client-side, no backend.
 *
 * Shareable URL: encodes brand params into ?b=<base64> query string
 * so the link can be forwarded to a team without any server state.
 */

import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { Link } from "wouter";
import { getApiBase } from "@/lib/api";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, CheckCircle2, AlertTriangle, TrendingUp,
  Upload, Link2, Copy, Check, ArrowRight, Cpu, Lock,
  BarChart3, Activity, FileText, Network, Layers, X,
  ChevronRight, Hash, Zap,
} from "lucide-react";
import {
  type BrandParams,
  SHARE_URL_LIMIT_BYTES,
  SVG_LOGO_STRIP_BYTES,
  LOGO_STRIP_BYTES,
} from "../lib/siteComposerShareLink";

// ── helpers ──────────────────────────────────────────────────────────────────

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return null;
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
}

/** Lightness 0–1 of an sRGB hex colour */
function lightness(hex: string): number {
  const c = hexToRgb(hex);
  if (!c) return 0.5;
  return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(file);
  });
}

/** 512 KB file → ~683 KB base64 data URL; keep inline below this limit */
const INLINE_LOGO_MAX_FILE_BYTES = 512 * 1024;

interface EncodeOptions {
  /** When set the logo is stored server-side; only the token goes in the URL. */
  logoToken?: string;
}

interface DecodedParams extends Partial<BrandParams> {
  logoToken?: string;
}

// Local encodeParams supports the logoToken server-storage path introduced by
// task #800.  It also applies the same SVG / binary strip thresholds as the
// pure library helper (SVG_LOGO_STRIP_BYTES / LOGO_STRIP_BYTES) so that a
// large inline SVG can never inflate the share URL past the 8 KB limit (#809).
function encodeParams(p: BrandParams, opts: EncodeOptions = {}): string {
  const toEncode: Record<string, string> = {
    n: p.name,
    c: p.color,
  };
  if (opts.logoToken) {
    toEncode.t = opts.logoToken; // server-stored path
  } else if (p.logoDataUrl) {
    // Apply strip thresholds: SVG capped at 2 KB, binary at 10 KB.
    const isSvg = p.logoDataUrl.startsWith("data:image/svg+xml");
    const threshold = isSvg ? SVG_LOGO_STRIP_BYTES : LOGO_STRIP_BYTES;
    if (p.logoDataUrl.length < threshold) {
      toEncode.l = p.logoDataUrl; // inline path — within safe threshold
    }
    // Logo exceeds threshold: omit 'l' entirely; the page will show the
    // 8 KB warning and the user can switch to server-stored or remove it.
  }
  return btoa(unescape(encodeURIComponent(JSON.stringify(toEncode))));
}

function decodeParams(raw: string): DecodedParams {
  try {
    const obj = JSON.parse(decodeURIComponent(escape(atob(raw)))) as {
      n?: string; c?: string; l?: string; t?: string;
    };
    return {
      name: obj.n ?? "",
      color: obj.c ?? "#6366F1",
      logoDataUrl: obj.l ?? "",
      logoToken: obj.t ?? "",
    };
  } catch {
    return {};
  }
}

// ── Mock compliance data ──────────────────────────────────────────────────────

const MOCK_CONTROLS = [
  { id: "AC-1",  label: "Access Control Policy",         status: "pass" as const,  score: 98 },
  { id: "AU-2",  label: "Audit Event Logging",            status: "pass" as const,  score: 94 },
  { id: "CM-6",  label: "Configuration Baseline",         status: "warn" as const,  score: 76 },
  { id: "IA-5",  label: "Authenticator Management",       status: "pass" as const,  score: 91 },
  { id: "SI-3",  label: "Malicious Code Protection",      status: "pass" as const,  score: 97 },
  { id: "SC-28", label: "Protection of Data at Rest",     status: "warn" as const,  score: 81 },
  { id: "IR-4",  label: "Incident Handling",              status: "pass" as const,  score: 89 },
  { id: "RA-5",  label: "Vulnerability Scanning",         status: "pass" as const,  score: 93 },
];

const MOCK_FRAMEWORKS = [
  { name: "CMMC L2",         cov: 94 },
  { name: "NIST CSF 2.0",    cov: 91 },
  { name: "FedRAMP Mod",     cov: 88 },
  { name: "NERC CIP v7",     cov: 85 },
];

const MOCK_RECENT = [
  { ts: "08:14:02", event: "VeriGate receipt sealed",        kind: "ok"   as const },
  { ts: "08:13:55", event: "PCM⁴ codec attestation issued",  kind: "ok"   as const },
  { ts: "08:13:47", event: "Anomaly detected — AC-2 drift",  kind: "warn" as const },
  { ts: "08:12:09", event: "ARCS self-cert PASS",             kind: "ok"   as const },
  { ts: "08:11:34", event: "Bundle snapshot captured",        kind: "ok"   as const },
];

// ── Brand Preview Dashboard ───────────────────────────────────────────────────

function MockDashboard({ brand }: { brand: BrandParams }) {
  const { name, color, logoDataUrl } = brand;
  const onDark = lightness(color) < 0.6;
  const textOnBrand = onDark ? "#ffffff" : "#0a0a0a";
  const dimColor  = `${color}99`;
  const faintBg   = `${color}12`;
  const faintBorder = `${color}30`;

  const displayName = name.trim() || "Your Brand";

  return (
    <div
      className="rounded-2xl overflow-hidden border"
      style={{ background: "#07091a", borderColor: "#1a1f3a" }}
      aria-label={`${displayName} branded dashboard preview`}
    >
      {/* ── Mock Nav ── */}
      <nav
        className="flex items-center justify-between px-5 py-3 border-b"
        style={{ background: `${color}18`, borderColor: faintBorder }}
      >
        <div className="flex items-center gap-2.5">
          {logoDataUrl ? (
            <img src={logoDataUrl} alt={displayName} className="h-7 w-7 rounded object-contain" />
          ) : (
            <div
              className="w-7 h-7 rounded flex items-center justify-center text-[11px] font-black"
              style={{ background: color, color: textOnBrand }}
            >
              {displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <span className="font-bold text-sm text-white tracking-tight">{displayName}</span>
          <span
            className="text-[8px] font-mono px-1.5 py-0.5 rounded uppercase tracking-widest"
            style={{ background: faintBg, color, border: `1px solid ${faintBorder}` }}
          >
            Governance Suite
          </span>
        </div>
        <div className="flex items-center gap-4">
          {["Dashboard", "Compliance", "Evidence", "Reports"].map(item => (
            <span
              key={item}
              className="text-[11px] font-medium text-white/50 hidden sm:inline cursor-default"
            >
              {item}
            </span>
          ))}
          <div
            className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold"
            style={{ background: color, color: textOnBrand }}
          >
            BF
          </div>
        </div>
      </nav>

      {/* ── Hero strip ── */}
      <div
        className="px-5 py-5 border-b"
        style={{ background: `linear-gradient(135deg, ${color}22 0%, transparent 70%)`, borderColor: "#1a1f3a" }}
      >
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div
              className="text-[9px] font-mono tracking-[0.25em] uppercase mb-1"
              style={{ color: dimColor }}
            >
              {displayName} · Governance Posture
            </div>
            <h2 className="text-xl font-black text-white leading-tight">
              Compliance Command Center
            </h2>
            <p className="text-xs text-white/45 mt-1 max-w-sm">
              Live sovereignty receipts · VeriGate Merkle root ·{" "}
              <span style={{ color }}>PCM⁴ certified</span>
            </p>
          </div>
          <div className="flex gap-3">
            {[
              { label: "Overall Posture", value: "91%",   icon: ShieldCheck },
              { label: "Controls Passing", value: "6/8",  icon: CheckCircle2 },
              { label: "Receipts (24h)",   value: "1,847", icon: Hash },
            ].map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="text-center px-3 py-2 rounded-lg border"
                style={{ background: faintBg, borderColor: faintBorder }}
              >
                <Icon size={12} style={{ color }} className="mx-auto mb-0.5" />
                <div className="text-sm font-black text-white">{value}</div>
                <div className="text-[8px] text-white/35 font-mono whitespace-nowrap">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-0 divide-y md:divide-y-0 md:divide-x" style={{ borderColor: "#1a1f3a" }}>

        {/* Controls list */}
        <div className="md:col-span-2 p-4 space-y-2">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck size={13} style={{ color }} />
            <span className="text-[10px] font-mono uppercase tracking-widest text-white/40">Control Status</span>
          </div>
          {MOCK_CONTROLS.map(c => (
            <div
              key={c.id}
              className="flex items-center gap-3 px-3 py-2 rounded-lg"
              style={{ background: c.status === "warn" ? "#f59e0b0a" : "#07091a", border: `1px solid ${c.status === "warn" ? "#f59e0b25" : "#1a1f3a"}` }}
            >
              {c.status === "pass"
                ? <CheckCircle2 size={11} style={{ color }} />
                : <AlertTriangle size={11} style={{ color: "#f59e0b" }} />
              }
              <span className="text-[10px] font-mono text-white/30 w-10 flex-shrink-0">{c.id}</span>
              <span className="text-xs text-white/65 flex-1 truncate">{c.label}</span>
              <div className="flex items-center gap-1.5">
                <div className="w-16 h-1 rounded-full" style={{ background: "#1a1f3a" }}>
                  <div
                    className="h-1 rounded-full"
                    style={{ width: `${c.score}%`, background: c.status === "warn" ? "#f59e0b" : color }}
                  />
                </div>
                <span className="text-[9px] font-mono" style={{ color: c.status === "warn" ? "#f59e0b" : dimColor }}>
                  {c.score}%
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Side panels */}
        <div className="p-4 space-y-5" style={{ borderColor: "#1a1f3a" }}>

          {/* Framework coverage */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 size={13} style={{ color }} />
              <span className="text-[10px] font-mono uppercase tracking-widest text-white/40">Frameworks</span>
            </div>
            {MOCK_FRAMEWORKS.map(f => (
              <div key={f.name} className="mb-2.5">
                <div className="flex justify-between mb-1">
                  <span className="text-[10px] text-white/50 font-mono">{f.name}</span>
                  <span className="text-[10px] font-bold font-mono" style={{ color }}>{f.cov}%</span>
                </div>
                <div className="h-1 rounded-full" style={{ background: "#1a1f3a" }}>
                  <div className="h-1 rounded-full transition-all" style={{ width: `${f.cov}%`, background: color }} />
                </div>
              </div>
            ))}
          </div>

          {/* Recent events */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Activity size={13} style={{ color }} />
              <span className="text-[10px] font-mono uppercase tracking-widest text-white/40">Live Feed</span>
            </div>
            {MOCK_RECENT.map((e, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <span className="text-[9px] font-mono text-white/20 w-14 flex-shrink-0">{e.ts}</span>
                <div className="flex items-start gap-1">
                  {e.kind === "ok"
                    ? <CheckCircle2 size={9} className="mt-0.5 flex-shrink-0" style={{ color }} />
                    : <AlertTriangle size={9} className="mt-0.5 flex-shrink-0" style={{ color: "#f59e0b" }} />
                  }
                  <span className="text-[10px] text-white/45 leading-tight">{e.event}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Brand token indicator */}
          <div
            className="rounded-lg border px-3 py-2.5 text-center"
            style={{ background: faintBg, borderColor: faintBorder }}
          >
            <div className="text-[8px] font-mono uppercase tracking-widest mb-1" style={{ color: dimColor }}>
              White-Label Tokens Active
            </div>
            <div
              className="inline-flex items-center gap-1.5 text-[10px] font-bold rounded-full px-2.5 py-1"
              style={{ background: color, color: textOnBrand }}
            >
              <Zap size={9} />
              {displayName}
            </div>
          </div>
        </div>
      </div>

      {/* Footer chrome */}
      <div
        className="px-5 py-2.5 border-t flex items-center justify-between"
        style={{ borderColor: "#1a1f3a", background: "#06081670" }}
      >
        <span className="text-[8px] font-mono text-white/20 uppercase tracking-widest">
          {displayName} · Powered by Guardian Posse™ · VeriGate CRTA sealed
        </span>
        <div className="flex items-center gap-1">
          <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: color }} />
          <span className="text-[8px] font-mono" style={{ color: dimColor }}>LIVE</span>
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

const DEFAULT_COLOR = "#6366F1";

export default function SiteComposerPreview() {
  // Parse query params on load
  const [brand, setBrand] = useState<BrandParams>(() => {
    if (typeof window === "undefined") return { name: "", color: DEFAULT_COLOR, logoDataUrl: "" };
    const sp = new URLSearchParams(window.location.search);
    const raw = sp.get("b");
    if (raw) {
      const decoded = decodeParams(raw);
      return {
        name: decoded.name ?? "",
        color: decoded.color ?? DEFAULT_COLOR,
        logoDataUrl: decoded.logoDataUrl ?? "",
      };
    }
    return { name: "", color: DEFAULT_COLOR, logoDataUrl: "" };
  });

  const [copied, setCopied] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [logoToken, setLogoToken] = useState<string>("");
  const [logoStorageMsg, setLogoStorageMsg] = useState<string>("");
  const [logoStoring, setLogoStoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // On mount: if the URL contains a token, fetch the logo from the server
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const raw = sp.get("b");
    if (!raw) return;
    const decoded = decodeParams(raw);
    if (!decoded.logoToken) return;
    const token = decoded.logoToken;
    setLogoToken(token);
    const apiBase = getApiBase();
    fetch(`${apiBase}/api/brand-logo/${token}`)
      .then(r => r.json())
      .then((data: { dataUrl?: string; expiresAt?: string; error?: string }) => {
        if (data.dataUrl) {
          setBrand(b => ({ ...b, logoDataUrl: data.dataUrl! }));
          if (data.expiresAt) {
            const exp = new Date(data.expiresAt);
            const days = Math.ceil((exp.getTime() - Date.now()) / 86400000);
            setLogoStorageMsg(`Logo stored — link works for ${days} more day${days !== 1 ? "s" : ""}`);
          }
        } else if (data.error) {
          setLogoStorageMsg("Stored logo has expired — please re-upload");
        }
      })
      .catch(() => setLogoStorageMsg("Could not load stored logo"));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Compute share URL info reactively — drives both the URL sync and the
  // 8 KB warning banner.  Uses the local encodeParams so logoToken is
  // correctly reflected in the byte-length check.
  const shareInfo = useMemo(() => {
    if (typeof window === "undefined") return null;
    const encoded = encodeParams(brand, { logoToken: logoToken || undefined });
    const url = new URL(window.location.href);
    url.searchParams.set("b", encoded);
    const urlStr = url.toString();
    const byteLength = new TextEncoder().encode(urlStr).length;
    return { url: urlStr, byteLength, overLimit: byteLength > SHARE_URL_LIMIT_BYTES };
  }, [brand, logoToken]);

  // Sync brand params to URL without pushing history
  useEffect(() => {
    if (!shareInfo) return;
    if (!brand.name && brand.color === DEFAULT_COLOR && !brand.logoDataUrl && !logoToken) return;
    window.history.replaceState(null, "", shareInfo.url);
  }, [brand, logoToken, shareInfo]);

  const handleLogoUpload = useCallback(async (file: File) => {
    setLogoError("");
    setLogoStorageMsg("");
    if (!file.type.startsWith("image/")) {
      setLogoError("Please upload a PNG, JPG, SVG, or WebP image.");
      return;
    }

    const dataUrl = await readFileAsDataUrl(file);

    if (file.size > INLINE_LOGO_MAX_FILE_BYTES) {
      // Large logo: store server-side and embed a short token in the URL
      setLogoStoring(true);
      try {
        const apiBase = getApiBase();
        const res = await fetch(`${apiBase}/api/brand-logo`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dataUrl }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          setLogoError(err.error ?? "Failed to store logo — try a smaller file.");
          setLogoStoring(false);
          return;
        }
        const { token, expiresAt } = (await res.json()) as { token: string; expiresAt: string };
        setLogoToken(token);
        setBrand(b => ({ ...b, logoDataUrl: dataUrl }));
        const exp = new Date(expiresAt);
        const days = Math.ceil((exp.getTime() - Date.now()) / 86400000);
        setLogoStorageMsg(`Logo stored — link will work for ${days} day${days !== 1 ? "s" : ""}`);
      } catch {
        setLogoError("Could not reach the server. Try a logo under 512 KB.");
      } finally {
        setLogoStoring(false);
      }
    } else {
      // Small logo: embed directly in the URL as base64
      setLogoToken("");
      setBrand(b => ({ ...b, logoDataUrl: dataUrl }));
      setLogoStorageMsg("Logo embedded in link (inline)");
    }
  }, []);

  async function copyShareLink() {
    if (!shareInfo) return;
    await navigator.clipboard.writeText(shareInfo.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  const hasContent = brand.name.trim().length > 0 || brand.color !== DEFAULT_COLOR || brand.logoDataUrl.length > 0;
  const shareLinkOverLimit = shareInfo?.overLimit ?? false;

  const accentColor = brand.color || DEFAULT_COLOR;
  const faintBg     = `${accentColor}12`;
  const faintBorder = `${accentColor}30`;

  return (
    <div className="min-h-screen" style={{ background: "#050810", color: "#e2e8f0" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "2rem 1.5rem 5rem" }}>

        {/* ── Page header ── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-8"
        >
          <div className="flex flex-wrap gap-2 mb-4">
            <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: "#8b5cf6", color: "#8b5cf6", background: "rgba(139,92,246,0.08)" }}>
              SITE COMPOSER
            </span>
            <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: "#1e2240", color: "#94a3b8" }}>
              WHITE-LABEL PREVIEW
            </span>
            <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: "#1e2240", color: "#94a3b8" }}>
              CLIENT-SIDE · NO BACKEND
            </span>
          </div>

          <h1 className="text-3xl md:text-4xl font-black mb-3 tracking-tight">
            Brand Your{" "}
            <span style={{ color: "#8b5cf6" }}>Governance Suite</span>
          </h1>
          <p className="text-base text-slate-300 max-w-xl">
            Enter your brand name, pick your color, and see an instant preview of your
            white-label compliance dashboard — exactly as your customers would see it.
          </p>

          <div className="flex gap-3 mt-4 flex-wrap">
            <Link href="/sovereign-site-composer">
              <a className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors">
                <ChevronRight size={12} className="rotate-180" />
                Site Composer
              </a>
            </Link>
            <span className="text-white/30">·</span>
            <Link href="/bfs-partner-capstone">
              <a className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors">
                BFS Partner Brief
                <ChevronRight size={12} />
              </a>
            </Link>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ── Left: Brand Form ── */}
          <motion.div
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.05 }}
            className="lg:col-span-1 space-y-5"
          >
            {/* Brand name */}
            <div
              className="rounded-xl border p-5 space-y-3"
              style={{ background: "#0d0f1f", borderColor: "#1e2240" }}
            >
              <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-slate-400">
                Step 1 · Brand Name
              </div>
              <input
                type="text"
                placeholder="BFS Governance Suite"
                value={brand.name}
                maxLength={60}
                onChange={e => setBrand(b => ({ ...b, name: e.target.value }))}
                className="w-full bg-transparent border rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/20 outline-none focus:ring-1 transition-all"
                style={{
                  borderColor: brand.name ? accentColor + "60" : "#1e2240",
                  // @ts-expect-error ring color via style
                  "--tw-ring-color": accentColor + "40",
                }}
              />
              <p className="text-[11px] text-slate-400">
                This name appears in the nav bar, footer, and all partner-facing surfaces.
              </p>
            </div>

            {/* Primary color */}
            <div
              className="rounded-xl border p-5 space-y-3"
              style={{ background: "#0d0f1f", borderColor: "#1e2240" }}
            >
              <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-slate-400">
                Step 2 · Primary Brand Color
              </div>
              <div className="flex items-center gap-3">
                <label className="cursor-pointer relative">
                  <div
                    className="w-10 h-10 rounded-lg border-2 transition-all"
                    style={{ background: accentColor, borderColor: accentColor }}
                  />
                  <input
                    type="color"
                    value={brand.color}
                    onChange={e => setBrand(b => ({ ...b, color: e.target.value }))}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                </label>
                <input
                  type="text"
                  value={brand.color}
                  onChange={e => {
                    const v = e.target.value;
                    if (/^#[0-9a-f]{0,6}$/i.test(v)) setBrand(b => ({ ...b, color: v.length === 7 ? v : b.color }));
                  }}
                  className="flex-1 bg-transparent border rounded-lg px-3 py-2 text-sm font-mono text-white/80 outline-none focus:ring-1 transition-all"
                  style={{ borderColor: "#1e2240", "--tw-ring-color": accentColor + "40" } as React.CSSProperties}
                  maxLength={7}
                  placeholder="#6366F1"
                />
              </div>

              {/* Preset swatches */}
              <div className="flex gap-2 flex-wrap">
                {[
                  { label: "Indigo",  hex: "#6366F1" },
                  { label: "Violet",  hex: "#8B5CF6" },
                  { label: "Cyan",    hex: "#06B6D4" },
                  { label: "Emerald", hex: "#10B981" },
                  { label: "Amber",   hex: "#F59E0B" },
                  { label: "Rose",    hex: "#F43F5E" },
                  { label: "Blue",    hex: "#3B82F6" },
                  { label: "Slate",   hex: "#64748B" },
                ].map(s => (
                  <button
                    key={s.hex}
                    title={s.label}
                    onClick={() => setBrand(b => ({ ...b, color: s.hex }))}
                    className="w-6 h-6 rounded-full border-2 transition-all hover:scale-110"
                    style={{
                      background: s.hex,
                      borderColor: brand.color === s.hex ? "#ffffff80" : "transparent",
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Logo upload */}
            <div
              className="rounded-xl border p-5 space-y-3"
              style={{ background: "#0d0f1f", borderColor: "#1e2240" }}
            >
              <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-slate-400">
                Step 3 · Logo <span className="text-white/40">(optional)</span>
              </div>

              {brand.logoDataUrl ? (
                <div className="flex items-center gap-3">
                  <img
                    src={brand.logoDataUrl}
                    alt="Brand logo"
                    className="h-10 w-10 rounded-lg object-contain"
                    style={{ background: faintBg, border: `1px solid ${faintBorder}` }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-white/60">Logo uploaded</div>
                    <div className="text-[10px] text-slate-400">Appears in nav bar and receipt headers</div>
                  </div>
                  <button
                    onClick={() => {
                      setBrand(b => ({ ...b, logoDataUrl: "" }));
                      setLogoToken("");
                      setLogoStorageMsg("");
                    }}
                    className="text-white/30 hover:text-white/70 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={logoStoring}
                  className="w-full flex flex-col items-center gap-2 py-5 rounded-lg border border-dashed transition-all hover:border-white/30 disabled:opacity-60 disabled:cursor-wait"
                  style={{ borderColor: "#1e2240" }}
                >
                  <Upload size={18} className="text-white/25" />
                  <span className="text-xs text-slate-400">
                    {logoStoring ? "Storing logo…" : "Click to upload PNG, SVG, JPG, or WebP"}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Under 512 KB — embedded in link · Over 512 KB — stored for 7 days
                  </span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) handleLogoUpload(f);
                  e.target.value = "";
                }}
              />
              {logoError && <p className="text-[10px] text-amber-400">{logoError}</p>}
              {logoStorageMsg && !logoError && (
                <p className="text-[10px] flex items-center gap-1.5" style={{ color: accentColor + "cc" }}>
                  <Check size={10} />
                  {logoStorageMsg}
                </p>
              )}
            </div>

            {/* Share button */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={copyShareLink}
              disabled={!hasContent || shareLinkOverLimit}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition-all disabled:opacity-30 disabled:cursor-not-allowed"
              style={{ background: hasContent ? accentColor : "#1e2240", color: hasContent ? (lightness(accentColor) < 0.6 ? "#fff" : "#000") : "#4b5563" }}
            >
              <AnimatePresence mode="wait">
                {copied ? (
                  <motion.span
                    key="ok"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="flex items-center gap-2"
                  >
                    <Check size={14} /> Link copied!
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="flex items-center gap-2"
                  >
                    <Link2 size={14} /> Share this preview
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            {/* URL length warning — shown when the encoded URL would exceed
                the 8 KB proxy-safe limit (task #802) */}
            {shareLinkOverLimit && (
              <div
                className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5"
                role="alert"
                aria-live="polite"
                style={{ background: "#f59e0b0d", borderColor: "#f59e0b40" }}
              >
                <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" style={{ color: "#f59e0b" }} />
                <div>
                  <p className="text-[11px] font-semibold" style={{ color: "#f59e0b" }}>
                    Share link too long
                  </p>
                  <p className="text-[10px] text-slate-300 mt-0.5 leading-snug">
                    The encoded URL exceeds the {SHARE_URL_LIMIT_BYTES / 1024} KB proxy-safe limit
                    ({shareInfo?.byteLength ?? 0} bytes).
                    Remove the logo or shorten the brand name to restore a reliable link.
                  </p>
                </div>
              </div>
            )}

            <p className="text-[10px] text-slate-500 text-center px-2">
              {logoToken
                ? "Logo is stored server-side — the link is good for 7 days. Brand name and color are always embedded in the URL."
                : "Brand tokens are encoded directly in the URL — forward it to your team for an instant branded preview."}
            </p>

            {/* Next steps hint */}
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{ background: faintBg, borderColor: faintBorder }}
            >
              <div className="text-[9px] font-mono uppercase tracking-widest" style={{ color: accentColor + "99" }}>
                Ready to go further?
              </div>
              <div className="space-y-2">
                {[
                  { label: "Request a live install demo",     href: "/bfs-partner-capstone" },
                  { label: "Explore all site profiles",       href: "/sovereign-site-composer" },
                  { label: "Review white-label program",      href: "/whitelabel-program" },
                ].map(({ label, href }) => (
                  <Link key={href} href={href}>
                    <a
                      className="flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors group"
                    >
                      <ArrowRight size={11} style={{ color: accentColor }} className="flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
                      {label}
                    </a>
                  </Link>
                ))}
              </div>
            </div>
          </motion.div>

          {/* ── Right: Live preview ── */}
          <motion.div
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="lg:col-span-2"
          >
            <div className="sticky top-4">
              <div className="flex items-center justify-between mb-3">
                <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-slate-400">
                  Live Preview · Updates as you type
                </div>
                {hasContent && (
                  <div
                    className="flex items-center gap-1.5 text-[9px] font-mono px-2 py-1 rounded-full border"
                    style={{ borderColor: accentColor + "40", color: accentColor, background: faintBg }}
                  >
                    <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: accentColor }} />
                    Tokens applied
                  </div>
                )}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${brand.name}::${brand.color}::${brand.logoDataUrl.slice(0, 20)}`}
                  initial={{ opacity: 0.7, scale: 0.995 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2 }}
                >
                  <MockDashboard brand={brand} />
                </motion.div>
              </AnimatePresence>

              {/* Capability footnote */}
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { icon: Layers,   label: "CSS var injection",   sub: "Zero flicker" },
                  { icon: Lock,     label: "VeriGate sealed",      sub: "Receipts live" },
                  { icon: Cpu,      label: "PCM⁴ certified",       sub: "WCET-bounded" },
                  { icon: Network,  label: "Air-gap ready",        sub: "Offline first" },
                ].map(({ icon: Icon, label, sub }) => (
                  <div
                    key={label}
                    className="text-center px-2 py-2.5 rounded-lg border"
                    style={{ background: "#0d0f1f", borderColor: "#1e2240" }}
                  >
                    <Icon size={12} style={{ color: accentColor }} className="mx-auto mb-1" />
                    <div className="text-[9px] font-bold text-slate-300">{label}</div>
                    <div className="text-[8px] font-mono text-slate-500">{sub}</div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
