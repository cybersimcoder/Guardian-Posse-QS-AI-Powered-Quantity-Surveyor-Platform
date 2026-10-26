/**
 * FAM-SVE — Sovereign Video Engine
 * GP-#1964–#1973 · Patent GP-NP-144 (preparing)
 */

import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Zap, Shield, DollarSign, Cpu, Lock, BarChart3, CheckCircle2, AlertTriangle, RefreshCw, Play } from "lucide-react";
import {
  sveEncode,
  sveEconomyEncode,
  sveDecode,
  computeCPS,
  cpsToColor,
  cpsToBadge,
  type SveMode,
  type SveResult,
  type TileResult,
} from "@/lib/sovereignVideoEngine";

// ── Sample payloads ──────────────────────────────────────────────────────────

const SAMPLES: Record<string, { label: string; description: string; generate: () => Uint8Array }> = {
  video_static: {
    label: "Static Scene (background)",
    description: "Uniform background — very high CPS, mostly SKIP tiles",
    generate: () => {
      const d = new Uint8Array(8192);
      for (let i = 0; i < d.length; i++) d[i] = 60 + Math.floor(Math.sin(i / 200) * 5);
      return d;
    },
  },
  video_motion: {
    label: "High-Motion Frame",
    description: "Complex motion data — low CPS, lossless path engaged",
    generate: () => {
      const d = new Uint8Array(8192);
      for (let i = 0; i < d.length; i++) d[i] = (i * 137 + 31) % 256;
      return d;
    },
  },
  robot_lidar: {
    label: "Robot LiDAR Stream",
    description: "Sparse point cloud — many zeros → high savings",
    generate: () => {
      const d = new Uint8Array(8192).fill(0);
      for (let i = 0; i < 200; i++) {
        const pos = Math.floor(Math.random() * d.length);
        d[pos] = Math.floor(Math.random() * 200) + 50;
      }
      return d;
    },
  },
  surveillance: {
    label: "Surveillance Clip",
    description: "Mixed content — static background + moving object",
    generate: () => {
      const d = new Uint8Array(8192);
      // Background: uniform
      d.fill(128, 0, 6000);
      // Moving object region: noisy
      for (let i = 6000; i < d.length; i++) d[i] = (i * 53) % 256;
      return d;
    },
  },
  medical_scan: {
    label: "Medical Imaging Frame",
    description: "CT/MRI slice — lossless mode preserves clinical accuracy",
    generate: () => {
      const d = new Uint8Array(8192);
      for (let i = 0; i < d.length; i++) {
        d[i] = Math.round(128 + 100 * Math.sin(i / 50) * Math.cos(i / 80));
      }
      return d;
    },
  },
};

// ── CPS Heatmap ──────────────────────────────────────────────────────────────

function CpsHeatmap({ tiles }: { tiles: TileResult[] }) {
  const cols = Math.ceil(Math.sqrt(tiles.length));
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-400">CPS per tile — green = compressible, red = high-fidelity required</p>
      <div
        className="flex flex-wrap gap-0.5 rounded overflow-hidden"
        style={{ maxWidth: Math.min(cols * 22, 440) }}
      >
        {tiles.map((t) => (
          <div
            key={t.tileIndex}
            title={`Tile ${t.tileIndex}: CPS ${t.cps} → ${t.mode.toUpperCase()} (${(t.ratio * 100).toFixed(0)}%)`}
            className="w-5 h-5 rounded-sm flex items-center justify-center text-[6px] font-bold text-white cursor-default select-none"
            style={{ backgroundColor: cpsToColor(t.cps) }}
          >
            {cpsToBadge(t.cps).slice(0, 1)}
          </div>
        ))}
      </div>
      <div className="flex gap-4 text-xs text-slate-400">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded" style={{ backgroundColor: cpsToColor(95) }} /> SKIP</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded" style={{ backgroundColor: cpsToColor(60) }} /> Q2/Q4</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded" style={{ backgroundColor: cpsToColor(15) }} /> LOSSLESS</span>
      </div>
    </div>
  );
}

// ── Receipt Chain ─────────────────────────────────────────────────────────────

function ReceiptChain({ result }: { result: SveResult }) {
  const gops = result.encoded.gops.slice(0, 8);
  return (
    <div className="space-y-2">
      {gops.map((g, i) => (
        <div key={i} className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50 text-xs">
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-cyan-400 font-bold">GOP #{g.gopIndex}</span>
            <span className="text-slate-400">{g.frameCount} frame{g.frameCount !== 1 ? "s" : ""} · motion {(g.motionScore * 100).toFixed(0)}%</span>
          </div>
          <div className="font-mono text-slate-400 text-[10px] break-all">
            <span className="text-green-400">merkle://</span>{g.merkleRoot}
          </div>
          <div className="font-mono text-slate-400 text-[10px] break-all mt-0.5">
            <span className="text-blue-400">crta://</span>{g.crtaTag}
          </div>
          <div className="font-mono text-slate-400 text-[10px] mt-0.5">
            <span className="text-yellow-400">recover://</span>{g.recoverySeed.slice(0, 32)}…
          </div>
        </div>
      ))}
      {result.encoded.gops.length > 8 && (
        <p className="text-xs text-slate-500 text-center">… {result.encoded.gops.length - 8} more GOPs</p>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SovereignVideoEngine() {
  const [mode, setMode] = useState<SveMode>("balanced");
  const [powerWatts, setPowerWatts] = useState(5);
  const [costPerGB, setCostPerGB] = useState(0.023);
  const [selectedSample, setSelectedSample] = useState("video_static");
  const [customText, setCustomText] = useState("");
  const [result, setResult] = useState<SveResult | null>(null);
  const [decodeResult, setDecodeResult] = useState<{ chainVerified: boolean; merkleVerified: boolean; tamperEvidence: string } | null>(null);
  const [tab, setTab] = useState<"overview" | "heatmap" | "gops" | "receipt" | "decode">("overview");
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const runEncode = useCallback(async () => {
    setRunning(true);
    setResult(null);
    setDecodeResult(null);
    const t0 = performance.now();

    const input = customText
      ? new TextEncoder().encode(customText)
      : SAMPLES[selectedSample].generate();

    const r = await sveEncode(input, {
      mode,
      powerBudgetWatts: powerWatts,
      costPerGB,
      key: "gp-sve-demo",
    });

    setElapsed(performance.now() - t0);
    setResult(r);
    setRunning(false);
    setTab("overview");
  }, [mode, powerWatts, costPerGB, selectedSample, customText]);

  const runDecode = useCallback(async () => {
    if (!result) return;
    const d = await sveDecode(result.encoded, true);
    setDecodeResult({
      chainVerified: d.chainVerified,
      merkleVerified: d.merkleVerified,
      tamperEvidence: d.tamperEvidence,
    });
    setTab("decode");
  }, [result]);

  const allTiles = result?.encoded.gops.flatMap(g => g.tileResults) ?? [];
  const receipt = result?.convergenceReceipt;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Header */}
      <div className="border-b border-slate-800/60 bg-slate-950/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Sovereign Video Engine</h1>
            <p className="text-xs text-slate-400">FAM-SVE · GP-#1964–#1973 · GP-NP-144 (preparing)</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="px-2 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded text-[10px] font-mono text-emerald-400">
              CPS-DRIVEN
            </span>
            <span className="px-2 py-1 bg-cyan-500/10 border border-cyan-500/30 rounded text-[10px] font-mono text-cyan-400">
              CRTA-SEALED
            </span>
            <span className="px-2 py-1 bg-violet-500/10 border border-violet-500/30 rounded text-[10px] font-mono text-violet-400">
              LOSSLESS-MIX
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* Left — Controls */}
        <div className="space-y-6">

          {/* Mode selector */}
          <div className="bg-slate-900/60 rounded-2xl border border-slate-800/60 p-5">
            <h2 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-400" /> Encoding Mode
            </h2>
            <div className="grid grid-cols-1 gap-2">
              {(["speed", "balanced", "lossless"] as SveMode[]).map(m => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`px-4 py-3 rounded-xl text-sm font-medium border transition-all text-left ${
                    mode === m
                      ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                      : "bg-slate-800/40 border-slate-700/40 text-slate-400 hover:border-slate-600"
                  }`}
                >
                  <div className="font-semibold capitalize">{m}</div>
                  <div className="text-xs opacity-70 mt-0.5">
                    {m === "speed" && "Max compression · lowest power · robots/edge"}
                    {m === "balanced" && "Quality + savings · default for most uses"}
                    {m === "lossless" && "Zero loss · medical/legal/archival"}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Power budget */}
          <div className="bg-slate-900/60 rounded-2xl border border-slate-800/60 p-5">
            <h2 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-yellow-400" /> Power Budget
            </h2>
            <div className="space-y-3">
              <div className="flex justify-between text-xs text-slate-400">
                <span>1W (ultra-low / robot)</span>
                <span className="text-yellow-300 font-semibold">{powerWatts}W</span>
                <span>15W (desktop)</span>
              </div>
              <input
                type="range" min={1} max={15} step={0.5}
                value={powerWatts}
                onChange={e => setPowerWatts(Number(e.target.value))}
                className="w-full accent-yellow-400"
              />
              <p className="text-xs text-slate-500">
                Lower power → larger tiles → fewer ops → more aggressive skip
              </p>
            </div>
          </div>

          {/* Cost target */}
          <div className="bg-slate-900/60 rounded-2xl border border-slate-800/60 p-5">
            <h2 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-green-400" /> Storage Cost ($/GB)
            </h2>
            <div className="space-y-3">
              <div className="flex justify-between text-xs text-slate-400">
                <span>$0.001</span>
                <span className="text-green-300 font-semibold">${costPerGB.toFixed(3)}/GB</span>
                <span>$0.100</span>
              </div>
              <input
                type="range" min={0.001} max={0.100} step={0.001}
                value={costPerGB}
                onChange={e => setCostPerGB(Number(e.target.value))}
                className="w-full accent-green-400"
              />
              <p className="text-xs text-slate-500">
                Economy Mode selects the cheapest path that hits your budget
              </p>
            </div>
          </div>

          {/* Sample selector */}
          <div className="bg-slate-900/60 rounded-2xl border border-slate-800/60 p-5">
            <h2 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-400" /> Input Data
            </h2>
            <div className="space-y-2">
              {Object.entries(SAMPLES).map(([k, s]) => (
                <button
                  key={k}
                  onClick={() => { setSelectedSample(k); setCustomText(""); }}
                  className={`w-full px-3 py-2 rounded-lg text-xs text-left border transition-all ${
                    selectedSample === k && !customText
                      ? "bg-blue-500/20 border-blue-500/40 text-blue-300"
                      : "bg-slate-800/40 border-slate-700/40 text-slate-400 hover:border-slate-600"
                  }`}
                >
                  <div className="font-semibold">{s.label}</div>
                  <div className="opacity-60 mt-0.5">{s.description}</div>
                </button>
              ))}
            </div>
            <div className="mt-3">
              <textarea
                value={customText}
                onChange={e => setCustomText(e.target.value)}
                placeholder="Or paste your own text / binary data here…"
                rows={3}
                className="w-full bg-slate-800/60 border border-slate-700/50 rounded-lg px-3 py-2 text-xs text-slate-300 placeholder-slate-600 resize-none focus:outline-none focus:border-slate-500"
              />
            </div>
          </div>

          {/* Run button */}
          <button
            onClick={runEncode}
            disabled={running}
            className="w-full py-4 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-bold text-white text-sm transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
          >
            {running ? <><RefreshCw className="w-4 h-4 animate-spin" /> Encoding…</> : <><Play className="w-4 h-4" /> Run SVE Encode</>}
          </button>
        </div>

        {/* Right — Results */}
        <div className="lg:col-span-2 space-y-6">

          {/* Invention callouts */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { icon: <BarChart3 className="w-4 h-4" />, title: "CPS Scoring", sub: "SVEB GP-#1965", color: "emerald" },
              { icon: <Zap className="w-4 h-4" />, title: "Bit Allocator", sub: "SVEC GP-#1966", color: "cyan" },
              { icon: <Lock className="w-4 h-4" />, title: "Lossless Mix", sub: "SVEE GP-#1968", color: "violet" },
              { icon: <Cpu className="w-4 h-4" />, title: "Power Budget", sub: "SVEF GP-#1969", color: "yellow" },
              { icon: <Shield className="w-4 h-4" />, title: "Decode Verify", sub: "SVEH GP-#1971", color: "blue" },
              { icon: <DollarSign className="w-4 h-4" />, title: "Economy Mode", sub: "SVEI GP-#1972", color: "green" },
            ].map((inv, i) => (
              <div key={i} className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-3">
                <div className={`text-${inv.color}-400 mb-1`}>{inv.icon}</div>
                <div className="text-xs font-semibold text-slate-200">{inv.title}</div>
                <div className="text-[10px] font-mono text-slate-500">{inv.sub}</div>
              </div>
            ))}
          </div>

          {/* Results panel */}
          <AnimatePresence mode="wait">
            {!result && !running && (
              <motion.div
                key="idle"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="bg-slate-900/40 border border-slate-800/40 rounded-2xl p-12 text-center"
              >
                <Zap className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-500 text-sm">Select a sample and click <strong className="text-slate-400">Run SVE Encode</strong></p>
                <p className="text-slate-600 text-xs mt-1">Each tile is scored, routed, compressed, and CRTA-sealed in real time</p>
              </motion.div>
            )}

            {running && (
              <motion.div
                key="running"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="bg-slate-900/40 border border-emerald-500/20 rounded-2xl p-12 text-center"
              >
                <RefreshCw className="w-10 h-10 text-emerald-400 mx-auto mb-3 animate-spin" />
                <p className="text-emerald-300 text-sm font-medium">SVE encoding in progress…</p>
                <p className="text-slate-500 text-xs mt-1">Scoring tiles · allocating bits · sealing CRTA chain</p>
              </motion.div>
            )}

            {result && !running && (
              <motion.div
                key="result"
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                {/* Stats bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Compression", value: result.compressionRatio, color: "emerald" },
                    { label: "Space Saved", value: result.savingsPercent, color: "green" },
                    { label: "Encode Time", value: `${elapsed.toFixed(0)}ms`, color: "cyan" },
                    { label: "Est. Power", value: `${result.estimatedWatts.toFixed(1)}W`, color: "yellow" },
                  ].map((s, i) => (
                    <div key={i} className="bg-slate-900/80 border border-slate-800/60 rounded-xl p-4 text-center">
                      <div className={`text-2xl font-bold text-${s.color}-400`}>{s.value}</div>
                      <div className="text-xs text-slate-500 mt-1">{s.label}</div>
                    </div>
                  ))}
                </div>

                {/* Tile breakdown */}
                <div className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-4 flex gap-6 justify-around text-center">
                  <div>
                    <div className="text-lg font-bold text-red-400">{result.losslessTileCount}</div>
                    <div className="text-xs text-slate-500">Lossless tiles</div>
                  </div>
                  <div>
                    <div className="text-lg font-bold text-yellow-400">{result.lossTileCount}</div>
                    <div className="text-xs text-slate-500">Quantized tiles</div>
                  </div>
                  <div>
                    <div className="text-lg font-bold text-emerald-400">{result.skipTileCount}</div>
                    <div className="text-xs text-slate-500">Skipped tiles</div>
                  </div>
                  <div>
                    <div className="text-lg font-bold text-cyan-400">{result.encoded.gopCount}</div>
                    <div className="text-xs text-slate-500">GOPs sealed</div>
                  </div>
                  <div>
                    <div className="text-lg font-bold text-green-400">
                      ${(result.estimatedCostSavingPerGB).toFixed(4)}
                    </div>
                    <div className="text-xs text-slate-500">$/GB saved</div>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 bg-slate-900/60 rounded-xl p-1 border border-slate-800/50">
                  {(["overview", "heatmap", "gops", "receipt", "decode"] as const).map(t => (
                    <button
                      key={t}
                      onClick={() => setTab(t)}
                      className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                        tab === t
                          ? "bg-slate-700 text-white"
                          : "text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      {t === "overview" ? "Overview" : t === "heatmap" ? "CPS Map" : t === "gops" ? "GOPs" : t === "receipt" ? "Receipt" : "Verify"}
                    </button>
                  ))}
                </div>

                {/* Tab content */}
                <div className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-5">
                  {tab === "overview" && receipt && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <div className="text-slate-500 text-xs mb-1">Original</div>
                          <div className="font-mono text-slate-200">{receipt.originalBytes.toLocaleString()} bytes</div>
                        </div>
                        <div>
                          <div className="text-slate-500 text-xs mb-1">Compressed</div>
                          <div className="font-mono text-emerald-400">{receipt.compressedBytes.toLocaleString()} bytes</div>
                        </div>
                        <div>
                          <div className="text-slate-500 text-xs mb-1">Total tiles</div>
                          <div className="font-mono text-slate-200">{receipt.totalTiles}</div>
                        </div>
                        <div>
                          <div className="text-slate-500 text-xs mb-1">Mode</div>
                          <div className="font-mono text-cyan-400 capitalize">{receipt.mode}</div>
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500 text-xs mb-2">CPS histogram (tile distribution)</div>
                        <div className="flex gap-1 items-end h-16">
                          {receipt.cpsHistogram.map((count, i) => {
                            const max = Math.max(...receipt.cpsHistogram, 1);
                            return (
                              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                                <div
                                  className="w-full rounded-t"
                                  style={{
                                    height: `${Math.max(4, (count / max) * 56)}px`,
                                    backgroundColor: cpsToColor(i * 10 + 5),
                                  }}
                                />
                                <span className="text-[8px] text-slate-600">{i * 10}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="bg-slate-800/60 rounded-lg p-3 font-mono text-[10px] text-slate-400 break-all">
                        <span className="text-emerald-400">SVE-CHAIN-HEAD: </span>{receipt.chainHead}
                      </div>
                      <div className="text-xs text-slate-500">
                        Issued: {new Date(receipt.issuedAt).toLocaleString()}
                      </div>
                    </div>
                  )}

                  {tab === "heatmap" && (
                    <CpsHeatmap tiles={allTiles.slice(0, 256)} />
                  )}

                  {tab === "gops" && (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-400">
                        GOP lengths adapt to motion — short GOPs (4 frames) for fast motion, long GOPs (16) for static scenes.
                      </p>
                      {result.encoded.gops.slice(0, 12).map((g, i) => (
                        <div key={i} className="flex items-center gap-3 text-xs">
                          <span className="font-mono text-cyan-400 w-12">GOP #{g.gopIndex}</span>
                          <div className="flex-1 bg-slate-800/60 rounded h-5 overflow-hidden">
                            <div
                              className="h-full rounded transition-all"
                              style={{
                                width: `${Math.max(5, g.motionScore * 100)}%`,
                                backgroundColor: g.motionScore > 0.5 ? "#f97316" : g.motionScore > 0.2 ? "#eab308" : "#22c55e",
                              }}
                            />
                          </div>
                          <span className="text-slate-400 w-20 text-right">
                            motion {(g.motionScore * 100).toFixed(0)}% · {g.tileResults.length} tiles
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {tab === "receipt" && (
                    <ReceiptChain result={result} />
                  )}

                  {tab === "decode" && (
                    <div className="space-y-4">
                      <p className="text-xs text-slate-400">
                        SVEH (GP-#1971) verifies the CRTA chain and Merkle root of every GOP before
                        a single byte is decoded. Tampered streams are rejected with evidence.
                      </p>
                      <button
                        onClick={runDecode}
                        className="px-5 py-3 bg-blue-500/20 border border-blue-500/40 rounded-xl text-sm text-blue-300 font-medium hover:bg-blue-500/30 transition-all flex items-center gap-2"
                      >
                        <Shield className="w-4 h-4" /> Run Sovereign Decode Verifier
                      </button>
                      {decodeResult && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
                          className={`rounded-xl border p-4 ${
                            decodeResult.chainVerified && decodeResult.merkleVerified
                              ? "bg-green-500/10 border-green-500/30"
                              : "bg-red-500/10 border-red-500/30"
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-2">
                            {decodeResult.chainVerified && decodeResult.merkleVerified
                              ? <CheckCircle2 className="w-5 h-5 text-green-400" />
                              : <AlertTriangle className="w-5 h-5 text-red-400" />
                            }
                            <span className={`font-semibold text-sm ${
                              decodeResult.chainVerified && decodeResult.merkleVerified
                                ? "text-green-400" : "text-red-400"
                            }`}>
                              {decodeResult.chainVerified && decodeResult.merkleVerified
                                ? "Verification PASSED" : "Verification FAILED"}
                            </span>
                          </div>
                          <p className="text-xs font-mono text-slate-300">{decodeResult.tamperEvidence}</p>
                          <div className="mt-2 flex gap-4 text-xs">
                            <span className={decodeResult.chainVerified ? "text-green-400" : "text-red-400"}>
                              CRTA chain: {decodeResult.chainVerified ? "✓" : "✗"}
                            </span>
                            <span className={decodeResult.merkleVerified ? "text-green-400" : "text-red-400"}>
                              Merkle roots: {decodeResult.merkleVerified ? "✓" : "✗"}
                            </span>
                          </div>
                        </motion.div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* What makes this different */}
          <div className="bg-slate-900/40 border border-slate-800/40 rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-200 mb-4">Why This Is Genuinely Different</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-400">
              {[
                { title: "Posture-first bit allocation", body: "Every tile gets a CPS score. The score drives all decisions. No DCT applied uniformly — each tile gets exactly the treatment it needs." },
                { title: "Per-tile lossless/lossy mix", body: "Clinical edges and text tiles route lossless. Uniform background tiles skip entirely. One bitstream, provably mixed, with receipts." },
                { title: "Power-envelope API", body: "Tell the codec your watt budget. It adjusts tile size, skip thresholds, and GOP length to stay within budget. No other codec has this." },
                { title: "Cost-as-input", body: "Feed in your $/GB storage cost. Economy Mode selects the cheapest path that meets your quality floor. Storage cost is a first-class codec input." },
                { title: "CRTA-sealed GOPs", body: "Every GOP carries a Merkle root over tile receipts and a recovery seed. Tampered or dropped streams are cryptographically detectable before decode." },
                { title: "Works first time", body: "Three modes: speed / balanced / lossless. One API. Sensible defaults for robots, surveillance, medical, and storage — no expert tuning required." },
              ].map((p, i) => (
                <div key={i} className="space-y-1">
                  <div className="font-semibold text-slate-300">{p.title}</div>
                  <div>{p.body}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
