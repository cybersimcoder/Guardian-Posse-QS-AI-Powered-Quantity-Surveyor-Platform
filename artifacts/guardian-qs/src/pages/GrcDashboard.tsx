/**
 * GrcDashboard.tsx — GP Route Codec + Compression-First Posture + Free Model RAG
 * FAM-GRC · FAM-CPP · FAM-FDA · GP-#2370–#2379 · Patent Pending · Filed 2026-08-15
 *
 * The unified compression + intelligence command center.
 * Every SSP/SAR/IR byte compressed, sealed, and served to domain-adapted free models.
 */

import { useState, useEffect, useCallback } from "react";
import {
  Zap, Shield, ShieldCheck, Database, Radio, Brain,
  RefreshCcw, CheckCircle, XCircle, Upload, Download,
  ChevronRight, Lock, Cpu, Activity, BookOpen, Send,
  BarChart3, Layers, Wifi, WifiOff, AlertTriangle
} from "lucide-react";
import { apiHeaders, getApiBase } from "@/lib/api";

// ── Design tokens ─────────────────────────────────────────────────────────────
const BG     = "#030810";
const CARD   = "#080f1e";
const BORDER = "rgba(0,229,255,0.12)";
const CYAN   = "#00e5ff";
const GREEN  = "#22c55e";
const GOLD   = "#d4f01e";
const VIOLET = "#8b5cf6";
const AMBER  = "#f59e0b";
const RED    = "#ef4444";
const PINK   = "#ec4899";

// ── CPS colour ────────────────────────────────────────────────────────────────
function cpsColor(cps: number) {
  return cps >= 70 ? GREEN : cps >= 40 ? AMBER : RED;
}

// ── Gauge ring ────────────────────────────────────────────────────────────────
function Gauge({ value, max = 100, size = 56, label }: { value: number; max?: number; size?: number; label?: string }) {
  const pct  = Math.min(1, value / max);
  const r    = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const fill = pct * circ;
  const color = value >= 70 ? GREEN : value >= 40 ? AMBER : RED;
  return (
    <div className="flex flex-col items-center gap-0.5">
      <svg width={size} height={size}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={BORDER} strokeWidth={4} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={4}
          strokeDasharray={`${fill} ${circ - fill}`} strokeLinecap="round"
          transform={`rotate(-90 ${size/2} ${size/2})`} />
        <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle"
          fontSize={size < 45 ? 9 : 11} fontWeight="700" fill={color} fontFamily="monospace">
          {value}
        </text>
      </svg>
      {label && <span style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", fontFamily: "monospace", textTransform: "uppercase", letterSpacing: 1 }}>{label}</span>}
    </div>
  );
}

// ── Types ─────────────────────────────────────────────────────────────────────
interface GrcStatus {
  ok: boolean;
  liveCodec?: { cps: number; mode: string; ratio: number };
  relay?: { direction: string; cnt: string; avg_cps: string }[];
  store?: { cnt: string; avg_cps: string; avg_ratio: string };
}

interface FdaStatus {
  ok: boolean;
  corpus?: { totalChunks: string; avgCps: string };
  inferences?: { total: string; avgLatencyMs: string };
  frameworks?: { framework: string; cnt: string }[];
  ollama?: { available: boolean };
  openai?: { available: boolean };
}

interface CorpusChunk {
  id: number;
  framework: string;
  section_id: string;
  title: string;
  tags: string[];
  cps: number;
  ingested_at: string;
}

interface RelayLog {
  id: number;
  direction: string;
  source_system: string;
  data_type: string;
  original_bytes: number;
  compressed_bytes: number;
  cps: number;
  seal_tag: string;
  verified: boolean;
  relayed_at: string;
}

// ── Main component ────────────────────────────────────────────────────────────
export default function GrcDashboard() {
  const BASE = getApiBase();

  async function commandFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${BASE}/api/${path}`, {
      ...options,
      credentials: "include",
      headers: apiHeaders(options.headers as Record<string, string> | undefined),
    });
    const payload = await response.json().catch(() => null) as ({ error?: string } & T) | null;
    if (!response.ok) throw new Error(payload?.error || `Command API returned HTTP ${response.status}`);
    if (!payload) throw new Error("Command API returned an empty response");
    return payload;
  }

  const [tab,        setTab]        = useState<"codec"|"posture"|"rag"|"relay">("codec");
  const [grcStatus,  setGrcStatus]  = useState<GrcStatus | null>(null);
  const [fdaStatus,  setFdaStatus]  = useState<FdaStatus | null>(null);
  const [chunks,     setChunks]     = useState<CorpusChunk[]>([]);
  const [relayLog,   setRelayLog]   = useState<RelayLog[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [flashMsg,   setFlashMsg]   = useState<{ ok: boolean; text: string } | null>(null);

  // Encode / decode / infer state
  const [encodeInput,  setEncodeInput]  = useState("");
  const [encodeResult, setEncodeResult] = useState<Record<string, unknown> | null>(null);
  const [decodeInput,  setDecodeInput]  = useState("");
  const [decodeSeal,   setDecodeSeal]   = useState("");
  const [decodeResult, setDecodeResult] = useState<Record<string, unknown> | null>(null);
  const [ragQuery,     setRagQuery]     = useState("");
  const [ragFramework, setRagFramework] = useState("");
  const [ragResult,    setRagResult]    = useState<Record<string, unknown> | null>(null);
  const [inferring,    setInferring]    = useState(false);

  const flash = (ok: boolean, text: string) => {
    setFlashMsg({ ok, text });
    setTimeout(() => setFlashMsg(null), 5000);
  };

  const fetchAll = useCallback(async () => {
    try {
      const [gs, fs, cs, rl] = await Promise.all([
        commandFetch<GrcStatus>("grc/status"),
        commandFetch<FdaStatus>("fda/status"),
        commandFetch<{ ok: boolean; chunks: CorpusChunk[] }>("fda/corpus/chunks"),
        commandFetch<{ ok: boolean; log: RelayLog[] }>("grc/relay-log"),
      ]);
      if (gs.ok)  setGrcStatus(gs);
      if (fs.ok)  setFdaStatus(fs);
      if (cs.ok)  setChunks(cs.chunks ?? []);
      if (rl.ok)  setRelayLog(rl.log ?? []);
    } catch { /* network */ }
    finally { setLoading(false); }
  }, [BASE]);

  useEffect(() => { fetchAll(); const t = setInterval(fetchAll, 30_000); return () => clearInterval(t); }, [fetchAll]);

  // ── Actions ──────────────────────────────────────────────────────────────
  async function handleEncode() {
    if (!encodeInput.trim()) return;
    let data: unknown;
    try { data = JSON.parse(encodeInput); } catch { data = encodeInput; }
    try {
      const d = await commandFetch<Record<string, unknown>>("grc/relay/encode", {
        method: "POST",
        body: JSON.stringify({ data, dataType: "manual" }),
      });
      setEncodeResult(d);
      flash(true, `Encoded · CPS ${d.cps} · ${d.originalBytes}B → ${d.compressedBytes}B · ${d.sealTag}`);
    } catch (error) {
      flash(false, error instanceof Error ? error.message : "Compression failed");
    }
  }

  async function handleDecode() {
    if (!decodeInput.trim() || !decodeSeal.trim()) return;
    try {
      const d = await commandFetch<Record<string, unknown>>("grc/relay/decode", {
        method: "POST",
        body: JSON.stringify({ compressed: decodeInput, sealTag: decodeSeal }),
      });
      setDecodeResult(d);
      flash(true, `Decoded + verified · receipt ${d.receiptId}`);
    } catch (error) {
      flash(false, error instanceof Error ? error.message : "Verification failed");
    }
  }

  async function handleInfer() {
    if (!ragQuery.trim()) return;
    setInferring(true);
    try {
      const d = await commandFetch<Record<string, unknown>>("fda/infer", {
        method: "POST",
        body: JSON.stringify({ query: ragQuery, framework: ragFramework || undefined, model: "gemma3:4b", k: 6 }),
      });
      setRagResult(d);
      flash(true, `Inference complete · ${d.chunksUsed} chunks · ${d.latencyMs}ms · ${String(d.model)}`);
    } catch (error) {
      flash(false, error instanceof Error ? error.message : "Inference failed");
    } finally {
      setInferring(false);
    }
  }

  // ── Layout ────────────────────────────────────────────────────────────────
  const TABS = [
    { id: "codec",   label: "Route Codec",        icon: <Zap size={13}/>        },
    { id: "posture", label: "Compression Posture", icon: <Shield size={13}/>     },
    { id: "rag",     label: "Domain RAG",          icon: <Brain size={13}/>      },
    { id: "relay",   label: "Relay Log",           icon: <Radio size={13}/>      },
  ] as const;

  const inbound  = grcStatus?.relay?.find(r => r.direction === "inbound");
  const outbound = grcStatus?.relay?.find(r => r.direction === "outbound");

  return (
    <div className="min-h-screen text-white" style={{ background: BG, fontFamily: "'Inter', sans-serif" }}>

      {/* ── Hero ── */}
      <div className="border-b" style={{ borderColor: BORDER, background: CARD }}>
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center border" style={{ background: `${CYAN}15`, borderColor: `${CYAN}40` }}>
                  <Layers size={20} style={{ color: CYAN }} />
                </div>
                <div>
                  <div className="text-xl font-bold text-white">Compression + Intelligence Layer</div>
                  <div className="text-[11px] font-mono" style={{ color: `${CYAN}80` }}>FAM-GRC · FAM-CPP · FAM-FDA · GP-#2370–#2379 · Patent Pending</div>
                </div>
              </div>
              <p className="text-sm max-w-2xl" style={{ color: "rgba(255,255,255,0.5)" }}>
                Every SSP, SAR, and IR byte compressed + CRTA-sealed before it crosses a boundary.
                Read = decompress + verify. Free local models answer GP-domain questions from a live corpus.
              </p>
            </div>
            <button onClick={() => { setLoading(true); fetchAll(); }}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-mono"
              style={{ borderColor: BORDER, color: "rgba(255,255,255,0.5)" }}>
              <RefreshCcw size={12} /> Refresh
            </button>
          </div>

          {/* ── KPI strip ── */}
          {!loading && (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 mt-6">
              {[
                { label: "Live CPS",       value: grcStatus?.liveCodec?.cps ?? 0,            color: cpsColor(grcStatus?.liveCodec?.cps ?? 0) },
                { label: "Relay Inbound",  value: inbound?.cnt ?? "0",                        color: CYAN    },
                { label: "Relay Outbound", value: outbound?.cnt ?? "0",                       color: VIOLET  },
                { label: "Stored Briefs",  value: grcStatus?.store?.cnt ?? "0",               color: GREEN   },
                { label: "Corpus Chunks",  value: fdaStatus?.corpus?.totalChunks ?? "0",      color: GOLD    },
                { label: "Inferences",     value: fdaStatus?.inferences?.total ?? "0",        color: PINK    },
              ].map(k => (
                <div key={k.label} className="rounded-xl border p-3" style={{ borderColor: BORDER, background: "#0a1020" }}>
                  <div className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: "rgba(255,255,255,0.35)" }}>{k.label}</div>
                  <div className="text-lg font-bold" style={{ color: k.color }}>{k.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Flash ── */}
      {flashMsg && (
        <div className="max-w-7xl mx-auto px-6 pt-4">
          <div className="rounded-lg border px-4 py-2.5 flex items-center justify-between text-xs font-mono"
            style={{ borderColor: flashMsg.ok ? `${GREEN}40` : `${RED}40`, background: flashMsg.ok ? `${GREEN}08` : `${RED}08`, color: flashMsg.ok ? GREEN : RED }}>
            <span>{flashMsg.ok ? <CheckCircle size={12} className="inline mr-2" /> : <XCircle size={12} className="inline mr-2" />}{flashMsg.text}</span>
            <button onClick={() => setFlashMsg(null)} className="opacity-50 hover:opacity-100">✕</button>
          </div>
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="border-b" style={{ borderColor: BORDER }}>
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex gap-0 overflow-x-auto">
            {TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className="flex items-center gap-2 px-4 py-3 text-xs font-mono uppercase tracking-widest border-b-2 transition-colors whitespace-nowrap"
                style={{ borderColor: tab === t.id ? CYAN : "transparent", color: tab === t.id ? CYAN : "rgba(255,255,255,0.4)" }}>
                {t.icon} {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">

        {/* ═══════════════ ROUTE CODEC TAB ═══════════════ */}
        {tab === "codec" && (
          <div className="space-y-6">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              FAM-GRC · GRC-CR · Nucleus encode/decode at route level · CRTA-sealed cross-site relay
            </div>

            {/* Live codec status */}
            {grcStatus?.liveCodec && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { label: "Compression Posture Score", value: grcStatus.liveCodec.cps, unit: "/ 100", color: cpsColor(grcStatus.liveCodec.cps) },
                  { label: "Compression Ratio", value: `${Math.round(grcStatus.liveCodec.ratio * 100)}%`, unit: "of original", color: CYAN },
                  { label: "Mode", value: grcStatus.liveCodec.mode, unit: "", color: VIOLET },
                ].map(k => (
                  <div key={k.label} className="rounded-2xl border p-5" style={{ borderColor: BORDER, background: CARD }}>
                    <div className="text-[10px] font-mono uppercase tracking-widest mb-2" style={{ color: "rgba(255,255,255,0.35)" }}>{k.label}</div>
                    <div className="text-2xl font-bold" style={{ color: k.color }}>{k.value}</div>
                    <div className="text-[10px] font-mono mt-0.5" style={{ color: "rgba(255,255,255,0.3)" }}>{k.unit}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Encode */}
            <div className="rounded-2xl border p-6 space-y-4" style={{ borderColor: BORDER, background: CARD }}>
              <div className="flex items-center gap-2">
                <Upload size={14} style={{ color: CYAN }} />
                <div className="font-bold text-sm text-white">Encode + Seal (GRC-ENCODE)</div>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded border" style={{ borderColor: `${CYAN}30`, color: CYAN }}>FAM-GRC GP-#2370</span>
              </div>
              <textarea
                value={encodeInput}
                onChange={e => setEncodeInput(e.target.value)}
                placeholder='{"type":"SSP","controlId":"AC.1.001","status":"implemented","evidence":"CRTA-sealed audit log 2026-08-15"}'
                rows={4}
                className="w-full rounded-lg border p-3 text-xs font-mono resize-none"
                style={{ borderColor: BORDER, background: "#0a1020", color: "rgba(255,255,255,0.8)" }}
              />
              <button onClick={handleEncode}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-bold transition-colors"
                style={{ background: `${CYAN}20`, border: `1px solid ${CYAN}40`, color: CYAN }}>
                <Zap size={12} /> Compress + Seal
              </button>
              {encodeResult && (
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <Gauge value={Number(encodeResult["cps"] ?? 0)} size={48} label="CPS" />
                    <div className="space-y-1">
                      <div className="text-[10px] font-mono" style={{ color: GREEN }}>{String(encodeResult["originalBytes"])}B → {String(encodeResult["compressedBytes"])}B</div>
                      <div className="text-[9px] font-mono break-all" style={{ color: "rgba(255,255,255,0.4)" }}>sealTag: {String(encodeResult["sealTag"])}</div>
                      <div className="text-[9px] font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>receiptId: {String(encodeResult["receiptId"])}</div>
                    </div>
                  </div>
                  <div className="rounded-lg border p-2 text-[9px] font-mono break-all" style={{ borderColor: BORDER, color: "rgba(255,255,255,0.4)" }}>
                    {String(encodeResult["compressed"])?.slice(0, 120)}…
                  </div>
                  <p className="text-[9px]" style={{ color: "rgba(255,255,255,0.25)" }}>
                    Send this compressed blob + sealTag to the receiving endpoint with header X-GP-GRC: &lt;sealTag&gt;
                  </p>
                </div>
              )}
            </div>

            {/* Decode */}
            <div className="rounded-2xl border p-6 space-y-4" style={{ borderColor: BORDER, background: CARD }}>
              <div className="flex items-center gap-2">
                <Download size={14} style={{ color: GREEN }} />
                <div className="font-bold text-sm text-white">Decode + Verify (GRC-DECODE)</div>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded border" style={{ borderColor: `${GREEN}30`, color: GREEN }}>CRTA-verify</span>
              </div>
              <input
                value={decodeSeal}
                onChange={e => setDecodeSeal(e.target.value)}
                placeholder="sealTag (from encode output)"
                className="w-full rounded-lg border p-2 text-xs font-mono"
                style={{ borderColor: BORDER, background: "#0a1020", color: "rgba(255,255,255,0.8)" }}
              />
              <textarea
                value={decodeInput}
                onChange={e => setDecodeInput(e.target.value)}
                placeholder="Paste compressed base64 blob here…"
                rows={3}
                className="w-full rounded-lg border p-3 text-xs font-mono resize-none"
                style={{ borderColor: BORDER, background: "#0a1020", color: "rgba(255,255,255,0.8)" }}
              />
              <button onClick={handleDecode}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-bold"
                style={{ background: `${GREEN}20`, border: `1px solid ${GREEN}40`, color: GREEN }}>
                <ShieldCheck size={12} /> Verify + Decode
              </button>
              {decodeResult && (
                <div className={`rounded-lg border p-3 text-xs font-mono`}
                  style={{ borderColor: decodeResult["ok"] ? `${GREEN}40` : `${RED}40`, background: decodeResult["ok"] ? `${GREEN}08` : `${RED}08`, color: decodeResult["ok"] ? GREEN : RED }}>
                  {decodeResult["ok"]
                    ? <><CheckCircle size={11} className="inline mr-1" />CRTA Verified · {JSON.stringify(decodeResult["data"], null, 2).slice(0, 300)}</>
                    : <><XCircle size={11} className="inline mr-1" />{String(decodeResult["error"])}</>
                  }
                </div>
              )}
            </div>

            {/* Protocol spec */}
            <div className="rounded-2xl border p-6" style={{ borderColor: BORDER, background: CARD }}>
              <div className="font-bold text-sm text-white mb-4">Cross-Site Protocol — gpcybersecurity.com ↔ guardian-qs</div>
              {[
                { route: "POST /grc/relay/encode",              dir: "OUT", desc: "Compress + seal any payload for outbound relay", color: VIOLET },
                { route: "POST /grc/relay/inbound",             dir: "IN",  desc: "Receive compressed SSP/SAR/IR from gpcybersecurity.com", color: CYAN  },
                { route: "POST /grc/relay/decode",              dir: "UTIL",desc: "Decode + verify a received compressed payload", color: GREEN },
                { route: "POST /grc/compress",                  dir: "STORE",desc: "Compress + seal for DB storage (FAM-CPP)", color: GOLD  },
                { route: "GET  /grc/compliance-brief/:type/:id",dir: "READ", desc: "Fetch stored brief — read = decompress + verify", color: AMBER },
                { route: "GET  /grc/status",                    dir: "INFO", desc: "Live codec health + CPS stats", color: "rgba(255,255,255,0.5)" },
              ].map(r => (
                <div key={r.route} className="flex items-start gap-3 py-2 border-t text-xs" style={{ borderColor: BORDER }}>
                  <span className="font-mono px-1.5 py-0.5 rounded text-[9px] shrink-0" style={{ background: `${r.color}20`, color: r.color }}>{r.dir}</span>
                  <code className="font-mono" style={{ color: CYAN }}>{r.route}</code>
                  <span style={{ color: "rgba(255,255,255,0.4)" }}>{r.desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══════════════ COMPRESSION POSTURE TAB ═══════════════ */}
        {tab === "posture" && (
          <div className="space-y-6">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              FAM-CPP · CPP-CR · Read = decompress + CRTA verify · CPS on every artifact
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* CPS Thresholds */}
              <div className="rounded-2xl border p-6 space-y-4" style={{ borderColor: BORDER, background: CARD }}>
                <div className="font-bold text-sm text-white">Compression Posture Score (CPS)</div>
                <div className="text-[11px]" style={{ color: "rgba(255,255,255,0.4)" }}>
                  0–100 measure of compression efficiency. Platform-enforced thresholds.
                </div>
                {[
                  { range: "70–100", label: "Platform Standard",    color: GREEN,  desc: "Payload accepted, stored compressed" },
                  { range: "40–69",  label: "Accepted + Flagged",   color: AMBER,  desc: "Accepted, queued for optimization" },
                  { range: "0–39",   label: "Refused",              color: RED,    desc: "Codec inflated payload — rejected" },
                ].map(t => (
                  <div key={t.range} className="flex items-start gap-3 p-3 rounded-xl border" style={{ borderColor: `${t.color}30`, background: `${t.color}08` }}>
                    <div className="shrink-0">
                      <div className="text-sm font-bold font-mono" style={{ color: t.color }}>{t.range}</div>
                      <div className="text-[9px] font-mono" style={{ color: t.color }}>{t.label}</div>
                    </div>
                    <div className="text-[10px]" style={{ color: "rgba(255,255,255,0.45)" }}>{t.desc}</div>
                  </div>
                ))}
              </div>

              {/* Read = Verify flow */}
              <div className="rounded-2xl border p-6 space-y-3" style={{ borderColor: BORDER, background: CARD }}>
                <div className="font-bold text-sm text-white">Read = Decompress + Verify</div>
                <div className="text-[11px]" style={{ color: "rgba(255,255,255,0.4)" }}>
                  The act of reading a compliance brief IS the cryptographic verification.
                </div>
                {[
                  { step: "1", action: "Pull compressed_payload + seal_tag from DB", color: CYAN   },
                  { step: "2", action: "CRTA HMAC verify seal_tag → integrity check",  color: VIOLET },
                  { step: "3", action: "Nucleus nc2Decode → original JSON",            color: GREEN  },
                  { step: "4", action: "Format as human-readable compliance brief",    color: GOLD   },
                  { step: "5", action: "Return { verified: true, data, sealTag, cps }", color: CYAN  },
                ].map(s => (
                  <div key={s.step} className="flex items-center gap-3 text-[11px]">
                    <div className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0"
                      style={{ background: `${s.color}20`, color: s.color }}>{s.step}</div>
                    <span style={{ color: "rgba(255,255,255,0.6)" }}>{s.action}</span>
                  </div>
                ))}
                <div className="mt-3 p-3 rounded-lg border text-[10px] font-mono" style={{ borderColor: `${GREEN}30`, background: `${GREEN}06`, color: GREEN }}>
                  <CheckCircle size={10} className="inline mr-1" />CRTA Verified · Nucleus Decoded · Data is cryptographically proven unmodified
                </div>
              </div>
            </div>

            {/* Artifacts in scope */}
            <div className="rounded-2xl border p-6" style={{ borderColor: BORDER, background: CARD }}>
              <div className="font-bold text-sm text-white mb-4">Compression-First Artifact Targets</div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] font-mono">
                  <thead>
                    <tr style={{ color: "rgba(255,255,255,0.35)" }}>
                      <th className="text-left py-2 pr-4">Data Type</th>
                      <th className="text-left py-2 pr-4">Route</th>
                      <th className="text-left py-2 pr-4">Avg Original</th>
                      <th className="text-left py-2">Target Compressed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { type: "SSP",              route: "POST /grc/relay/inbound", orig: "350 KB", target: "~90 KB",  color: CYAN   },
                      { type: "SAR",              route: "POST /grc/relay/inbound", orig: "120 KB", target: "~30 KB",  color: VIOLET },
                      { type: "IR Report",        route: "POST /grc/relay/inbound", orig: "45 KB",  target: "~12 KB",  color: GREEN  },
                      { type: "Evidence Bundle",  route: "GET  /grc/compliance-brief", orig: "95 KB", target: "~24 KB", color: GOLD  },
                      { type: "Schedule Snapshot",route: "POST /grc/compress",      orig: "180 KB", target: "~45 KB",  color: AMBER  },
                    ].map(r => (
                      <tr key={r.type} style={{ borderTop: `1px solid ${BORDER}` }}>
                        <td className="py-2 pr-4 font-bold" style={{ color: r.color }}>{r.type}</td>
                        <td className="py-2 pr-4" style={{ color: "rgba(255,255,255,0.5)" }}>{r.route}</td>
                        <td className="py-2 pr-4" style={{ color: "rgba(255,255,255,0.5)" }}>{r.orig}</td>
                        <td className="py-2" style={{ color: GREEN }}>{r.target}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════ DOMAIN RAG TAB ═══════════════ */}
        {tab === "rag" && (
          <div className="space-y-6">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              FAM-FDA · FDA-CR · GP corpus RAG → Ollama free inference · GP-#2376–#2379
            </div>

            {/* Model status */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl border p-5" style={{ borderColor: BORDER, background: CARD }}>
                <div className="flex items-center gap-2 mb-2">
                  {fdaStatus?.ollama?.available
                    ? <Wifi size={14} style={{ color: GREEN }} />
                    : <WifiOff size={14} style={{ color: RED }} />
                  }
                  <div className="font-bold text-sm text-white">Ollama (Local)</div>
                </div>
                <div className="text-xs font-mono" style={{ color: fdaStatus?.ollama?.available ? GREEN : RED }}>
                  {fdaStatus?.ollama?.available ? "Available — $0.00/inference" : "Not running — will use OpenAI fallback"}
                </div>
                <div className="text-[9px] font-mono mt-1" style={{ color: "rgba(255,255,255,0.25)" }}>ollama pull gemma3:4b to activate</div>
              </div>
              <div className="rounded-2xl border p-5" style={{ borderColor: BORDER, background: CARD }}>
                <div className="flex items-center gap-2 mb-2">
                  <BookOpen size={14} style={{ color: GOLD }} />
                  <div className="font-bold text-sm text-white">Corpus Chunks</div>
                </div>
                <div className="text-2xl font-bold" style={{ color: GOLD }}>{fdaStatus?.corpus?.totalChunks ?? "—"}</div>
                <div className="text-[10px] font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>avg CPS {fdaStatus?.corpus?.avgCps ?? "—"}</div>
              </div>
              <div className="rounded-2xl border p-5" style={{ borderColor: BORDER, background: CARD }}>
                <div className="flex items-center gap-2 mb-2">
                  <Activity size={14} style={{ color: PINK }} />
                  <div className="font-bold text-sm text-white">Inferences</div>
                </div>
                <div className="text-2xl font-bold" style={{ color: PINK }}>{fdaStatus?.inferences?.total ?? "—"}</div>
                <div className="text-[10px] font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>avg {fdaStatus?.inferences?.avgLatencyMs ?? "—"}ms</div>
              </div>
            </div>

            {/* Inference panel */}
            <div className="rounded-2xl border p-6 space-y-4" style={{ borderColor: BORDER, background: CARD }}>
              <div className="flex items-center gap-2">
                <Brain size={14} style={{ color: VIOLET }} />
                <div className="font-bold text-sm text-white">GP Domain Inference</div>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded border" style={{ borderColor: `${VIOLET}30`, color: VIOLET }}>RAG → Ollama/OpenAI</span>
              </div>
              <div className="flex gap-3">
                <input
                  value={ragFramework}
                  onChange={e => setRagFramework(e.target.value)}
                  placeholder="Framework filter (CMMC, NRC, NIST-800-53, GP, IEC-62443…)"
                  className="flex-1 rounded-lg border p-2 text-xs font-mono"
                  style={{ borderColor: BORDER, background: "#0a1020", color: "rgba(255,255,255,0.8)" }}
                />
              </div>
              <textarea
                value={ragQuery}
                onChange={e => setRagQuery(e.target.value)}
                placeholder="Ask a GP-domain question: 'What evidence do I need for CMMC IR.2.093?' or 'How does NRC 10 CFR 73.54 apply to our DCS?'"
                rows={3}
                className="w-full rounded-lg border p-3 text-xs font-mono resize-none"
                style={{ borderColor: BORDER, background: "#0a1020", color: "rgba(255,255,255,0.8)" }}
              />
              <button onClick={handleInfer} disabled={inferring}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-bold transition-colors disabled:opacity-40"
                style={{ background: `${VIOLET}20`, border: `1px solid ${VIOLET}40`, color: VIOLET }}>
                <Send size={12} /> {inferring ? "Inferring…" : "Infer (RAG → Free Model)"}
              </button>

              {ragResult && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {(ragResult["sources"] as string[] ?? []).map(s => (
                      <span key={s} className="text-[9px] font-mono px-2 py-0.5 rounded border"
                        style={{ borderColor: `${CYAN}30`, color: CYAN }}>{s}</span>
                    ))}
                  </div>
                  <div className="rounded-lg border p-4 text-xs whitespace-pre-wrap" style={{ borderColor: BORDER, background: "#0a1020", color: "rgba(255,255,255,0.8)", lineHeight: 1.7 }}>
                    {String(ragResult["response"])}
                  </div>
                  <div className="flex flex-wrap gap-4 text-[9px] font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                    <span>Model: {String(ragResult["model"])}</span>
                    <span>Chunks: {String(ragResult["chunksUsed"])}</span>
                    <span>Latency: {String(ragResult["latencyMs"])}ms</span>
                    <span style={{ color: ragResult["model"]?.toString().startsWith("ollama") ? GREEN : AMBER }}>
                      {ragResult["note"] ? String(ragResult["note"]) : ""}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Corpus browser */}
            <div className="rounded-2xl border p-6" style={{ borderColor: BORDER, background: CARD }}>
              <div className="font-bold text-sm text-white mb-4">GP Corpus ({chunks.length} chunks)</div>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {chunks.map(c => (
                  <div key={c.id} className="flex items-start justify-between gap-3 p-3 rounded-xl border" style={{ borderColor: BORDER }}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded" style={{ background: `${CYAN}15`, color: CYAN }}>{c.framework}</span>
                        <span className="text-[10px] font-mono" style={{ color: VIOLET }}>{c.section_id}</span>
                        <span className="text-[11px] text-white truncate">{c.title}</span>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {c.tags.slice(0, 4).map(t => (
                          <span key={t} className="text-[8px] font-mono px-1 rounded" style={{ background: `${GOLD}15`, color: GOLD }}>{t}</span>
                        ))}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <Gauge value={c.cps ?? 0} size={32} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════ RELAY LOG TAB ═══════════════ */}
        {tab === "relay" && (
          <div className="space-y-4">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              FAM-GRC · GRC-CR · All compressed relay events · CRTA-auditable
            </div>
            {relayLog.length === 0 ? (
              <div className="text-center py-20 text-sm font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                No relay events yet — use Encode or push from gpcybersecurity.com
              </div>
            ) : (
              <div className="space-y-3">
                {relayLog.map(r => (
                  <div key={r.id} className="rounded-xl border p-4" style={{ borderColor: r.verified ? `${GREEN}30` : `${RED}30`, background: r.verified ? `${GREEN}06` : `${RED}06` }}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {r.verified ? <ShieldCheck size={13} style={{ color: GREEN }} /> : <AlertTriangle size={13} style={{ color: RED }} />}
                        <span className="text-xs font-bold text-white">{r.data_type}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded border uppercase"
                          style={{ borderColor: r.direction === "inbound" ? `${CYAN}30` : `${VIOLET}30`, color: r.direction === "inbound" ? CYAN : VIOLET }}>
                          {r.direction}
                        </span>
                        <span className="text-[10px] font-mono" style={{ color: "rgba(255,255,255,0.4)" }}>{r.source_system}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Gauge value={r.cps ?? 0} size={34} />
                        <div className="text-right">
                          <div className="text-[10px] font-mono" style={{ color: "rgba(255,255,255,0.5)" }}>
                            {r.original_bytes ? `${r.original_bytes}B → ${r.compressed_bytes}B` : "—"}
                          </div>
                          <div className="text-[9px] font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                            {new Date(r.relayed_at).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="text-[9px] font-mono mt-1 break-all" style={{ color: "rgba(255,255,255,0.2)" }}>
                      seal: {r.seal_tag?.slice(0, 32)}…
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Patent footer ── */}
        <div className="text-[9px] font-mono uppercase tracking-widest pt-4 border-t" style={{ borderColor: BORDER, color: "rgba(255,255,255,0.2)" }}>
          Guardian Posse, LLC · FAM-GRC GP-#2370 GRC-CR · FAM-CPP GP-#2373 CPP-CR · FAM-FDA GP-#2376 FDA-CR ·
          Nucleus nc2-lz77-v2 · CRTA-sealed · All rights reserved · Patent Pending
        </div>
      </div>
    </div>
  );
}
