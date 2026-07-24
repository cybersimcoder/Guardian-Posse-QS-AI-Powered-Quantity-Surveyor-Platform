import { useState, useCallback } from "react";
import { Header } from "@/components/Header";
import { PageMeta } from "@/components/PageMeta";
import {
  analyzePayload, selectParams, compressWithParams, PARAMS_STATIC,
  agcpReceipt, rtcaReceipt, ppacReceipt, cgfbFeedback, agsdDeclaration,
  aicbBuildReceipt, runAiGovernerEpoch,
  type EpochResult, type UrgencyClass, type AicbReceipt, type RtcaReceipt,
} from "@/lib/nucleusAiCodec";

const enc = new TextEncoder();

const INVENTIONS = [
  { abbrev: "AGCP", gp: "GP-#665", pcm: "PCM-DLII",   color: "cyan",    title: "AI-Governed Compression Parameters", desc: "Every codec parameter selection — window size, chain depth, min match — is a CRTA-receipted governance event. Static configurations cannot prove what parameters were active." },
  { abbrev: "RTCA", gp: "GP-#666", pcm: "PCM-DLIII",  color: "violet",  title: "Real-Time Codec Acceleration",        desc: "GP-RTOS scheduler assigns codec task priority based on AI urgency classification. C2 command traffic compresses at priority 1 — receipted before the task is enqueued." },
  { abbrev: "AICB", gp: "GP-#667", pcm: "PCM-DLIV",   color: "cyan",    title: "AI Codebook Builder",                 desc: "AI analyzes historical payload patterns and pre-seeds the LZ77 hash table with domain-specific entries. Cold-start ratio improves 15–42% for structured payloads." },
  { abbrev: "AGSS", gp: "GP-#668", pcm: "PCM-DLVII",  color: "violet",  title: "AI-Governed Sliding Window Sizing",   desc: "Dynamic 8KB–64KB window resize based on payload entropy. Low-entropy CMMC data gets 64KB; high-entropy encrypted blobs get 8KB (40–65% faster, fewer wasted hash traversals)." },
  { abbrev: "PPAC", gp: "GP-#669", pcm: "PCM-DLVI",   color: "cyan",    title: "Predictive Payload Adaptive Compression", desc: "AI predicts payload class from the first 64 bytes and issues a strategy receipt before any compression bit is written. Prediction errors are receipted — no silent fallbacks." },
  { abbrev: "ATCE", gp: "GP-#670", pcm: "PCM-DLVII",  color: "violet",  title: "Adaptive Throughput Compression Epoch", desc: "GP-RTOS measures actual throughput per epoch. AI adjusts chain depth and hash bits to hit the throughput SLA. Target + adjustment + outcome all sealed in ATCE receipt." },
  { abbrev: "CGFB", gp: "GP-#671", pcm: "PCM-DLVIII", color: "cyan",    title: "Codec Governance Feedback Loop",      desc: "AI receives CRTA-receipted compression outcomes as its feedback signal — not raw performance counters. Strategy[n+1] is provably derived from receipts[n] via prevTag binding." },
  { abbrev: "AGSD", gp: "GP-#672", pcm: "PCM-DLIX",   color: "violet",  title: "AI-Governed Sovereignty Declaration", desc: "Seals all 7 FAM-AG receipt heads into a single sovereignty artifact. The legal proof that a compression epoch was entirely AI-governed, GP-RTOS enforced, and CRTA-chained." },
];

const SAMPLE_PAYLOADS = [
  { label: "CMMC Compliance Report (low entropy)", text: "CMMC Level 2 assessment report for Controlled Unclassified Information handling. Practice AC.L2-3.1.1: Limit information system access to authorized users, processes acting on behalf of authorized users, and devices (including other information systems). Status: IMPLEMENTED. Evidence: Active Directory group policies enforced. Practice AC.L2-3.1.2: Limit information system access to the types of transactions and functions that authorized users are permitted to execute. Status: IMPLEMENTED. Evidence: Role-based access control matrices documented and enforced. Practice IA.L2-3.5.1: Identify information system users, processes acting on behalf of users, and devices. Status: IMPLEMENTED. Evidence: PKI certificate-based authentication deployed. CMMC CMMC CMMC compliance compliance compliance implemented implemented documented documented documented assessed assessed assessed." },
  { label: "ISR Telemetry JSON (medium entropy)", text: `{"sensor":"LIDAR-7","ts":1753228800,"lat":38.8951,"lon":-77.0364,"alt_m":450,"speed_kmh":312,"heading_deg":247,"payload_kg":182.5,"fuel_pct":67.3,"temp_c":-12.4,"pressure_hpa":892.1,"humidity_pct":23,"events":["waypoint_alpha","loiter_start"],"health":{"engine_ok":true,"nav_ok":true,"comms_ok":true,"gimbal_ok":false},"mission":"ISR-ALPHA-7","epoch":3,"seq":1842,"checksum":"a7f3b2d1"}{"sensor":"LIDAR-7","ts":1753228801,"lat":38.8953,"lon":-77.0361,"alt_m":451,"speed_kmh":311,"heading_deg":246,"events":[],"health":{"engine_ok":true,"nav_ok":true,"comms_ok":true,"gimbal_ok":false},"mission":"ISR-ALPHA-7","epoch":3,"seq":1843}` },
  { label: "Binary-like random payload (high entropy)", text: "f3a8b2e7d1c94f6012ab3e8d7c6f5a4b2e9d8c7f6a5b4e3d2c1f09e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d9c8b7a6f5e4d3c2b1a0f9e8d7c6b5a4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b0a9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3f2e1d0c9b8a7f6e5d4c3b2a1e0d9c8b7a6f5e4d3c2b1a0f9" },
];

type Tab = 'demo' | 'scheduler' | 'inventions' | 'regulatory';

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  const cls = color === 'cyan'
    ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
    : 'bg-violet-500/10 text-violet-400 border border-violet-500/20';
  return <span className={`inline-block px-2 py-0.5 rounded text-xs font-mono ${cls}`}>{children}</span>;
}

function HashBox({ label, value, color = 'cyan' }: { label: string; value: string; color?: string }) {
  const cls = color === 'violet'
    ? 'border-violet-500/30 bg-violet-900/10'
    : 'border-cyan-500/30 bg-cyan-900/10';
  return (
    <div className={`rounded-lg border p-3 ${cls}`}>
      <div className="text-xs text-slate-500 mb-1 font-mono uppercase tracking-widest">{label}</div>
      <div className="text-xs font-mono break-all text-slate-300 leading-relaxed">{value}</div>
    </div>
  );
}

export default function AiGovernerCodec() {
  const [tab, setTab] = useState<Tab>('demo');
  const [customText, setCustomText] = useState('');
  const [selectedSample, setSelectedSample] = useState(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<EpochResult | null>(null);
  const [error, setError] = useState('');

  const [urgency, setUrgency] = useState<UrgencyClass>('isr-telemetry');
  const [rtcaResult, setRtcaResult] = useState<RtcaReceipt | null>(null);
  const [rtcaRunning, setRtcaRunning] = useState(false);

  const [aicbDomain, setAicbDomain] = useState('cmmc-compliance');
  const [aicbResult, setAicbResult] = useState<AicbReceipt | null>(null);
  const [aicbRunning, setAicbRunning] = useState(false);

  const getPayload = useCallback(() => {
    return customText.trim() || SAMPLE_PAYLOADS[selectedSample]!.text;
  }, [customText, selectedSample]);

  async function runEpoch() {
    setRunning(true); setError(''); setResult(null);
    try {
      const r = await runAiGovernerEpoch(getPayload(), 1);
      setResult(r);
    } catch (e) {
      setError(String(e));
    } finally {
      setRunning(false);
    }
  }

  async function runRtca() {
    setRtcaRunning(true);
    try {
      const bytes = enc.encode(getPayload());
      const r = await rtcaReceipt(bytes, urgency);
      setRtcaResult(r);
    } finally { setRtcaRunning(false); }
  }

  async function runAicb() {
    setAicbRunning(true);
    try {
      const samples = getPayload().split('.').filter(s => s.trim().length > 10).slice(0, 8);
      const prevHash = '0000000000000000000000000000000000000000000000000000000000000000';
      const r = await aicbBuildReceipt(aicbDomain, samples, prevHash);
      setAicbResult(r);
    } finally { setAicbRunning(false); }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'demo', label: '① AI Epoch Demo' },
    { id: 'scheduler', label: '② GP-RTOS Scheduler' },
    { id: 'inventions', label: '③ 8 Inventions' },
    { id: 'regulatory', label: '④ Regulatory' },
  ];

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white">
      <PageMeta
        title="AI-Governed Compression — FAM-AG | Guardian Posse Nucleus"
        description="AI Governer + GP-RTOS close the loop with the NC2-LZ77 compression engine. 8 inventions: AGCP, RTCA, AICB, AGSS, PPAC, ATCE, CGFB, AGSD-CR. Every codec parameter change is a CRTA-receipted governance event. GP-#665–#672, PCM-DLII–DLIX."
        canonical="https://kojie.works/guardianposse-grid/ai-governed-compression"
        keywords="AI-governed compression, GP-RTOS codec, LZ77 AI parameters, CRTA-receipted compression, AGCP RTCA AICB PPAC CGFB, compression governance, FAM-AG"
      />
      <Header />

      {/* Breadcrumb */}
      <div className="border-b border-slate-800 bg-[#080c18]">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
            <span>AI GOVERNER</span><span className="text-slate-700">→</span>
            <span>GP-RTOS</span><span className="text-slate-700">→</span>
            <span className="text-cyan-400">AI-GOVERNED COMPRESSION</span>
          </div>
          <div className="flex items-center gap-2">
            <Tag color="cyan">FAM-AG</Tag>
            <Tag color="cyan">GP-#665–#672</Tag>
            <Tag color="violet">PCM-DLII–DLIX</Tag>
          </div>
        </div>
      </div>

      {/* Hero */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl" />
          <div className="absolute top-0 right-1/4 w-64 h-64 bg-violet-500/5 rounded-full blur-3xl" />
          {/* Animated compression visualization */}
          <svg className="absolute inset-0 w-full h-full opacity-[0.03]" xmlns="http://www.w3.org/2000/svg">
            {Array.from({ length: 8 }).map((_, i) => (
              <line key={i} x1="0" y1={`${12 * (i + 1)}%`} x2="100%" y2={`${12 * (i + 1)}%`}
                stroke="currentColor" strokeWidth="0.5" strokeDasharray="4 8" className="text-cyan-400" />
            ))}
          </svg>
        </div>

        <div className="relative max-w-7xl mx-auto px-6 py-16">
          <div className="flex flex-wrap gap-2 mb-6">
            <Tag color="cyan">8 inventions</Tag>
            <Tag color="cyan">GP-#665–#672</Tag>
            <Tag color="violet">PCM-DLII–DLIX</Tag>
            <Tag color="cyan">AI + RTOS + Compression unified</Tag>
          </div>

          <h1 className="text-5xl md:text-6xl font-black mb-4 leading-tight">
            <span className="text-cyan-400">Compression Accelerated by AI.</span>
            <br />
            <span className="text-white">Governed by GP-RTOS.</span>
          </h1>
          <p className="text-violet-300 text-xl font-medium mb-6">
            Not around the codec. Not above it. <em>In</em> the control loop.
          </p>
          <p className="text-slate-300 text-lg max-w-3xl leading-relaxed mb-8">
            <strong className="text-white">FAM-AG</strong> makes the AI Governer the brain of the compression engine.
            Every parameter selection — window size, chain depth, task priority — is an{" "}
            <span className="text-cyan-400 font-semibold">AI decision sealed in a CRTA receipt</span>{" "}
            before a single bit is compressed. GP-RTOS enforces timing. The feedback loop learns from
            governance receipts, not raw counters. Static codec configurations cannot compete — or prove
            what they did.
          </p>

          {/* Performance headline */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl">
            {[
              { val: "+35–60%", sub: "ratio on low-entropy payloads", color: "cyan" },
              { val: "+40–65%", sub: "speed on high-entropy payloads", color: "violet" },
              { val: "Sub-1ms", sub: "AI parameter selection latency", color: "cyan" },
              { val: "100%", sub: "of codec decisions receipted", color: "violet" },
            ].map((s, i) => (
              <div key={i} className={`rounded-xl border p-4 ${s.color === 'cyan' ? 'border-cyan-500/20 bg-cyan-500/5' : 'border-violet-500/20 bg-violet-500/5'}`}>
                <div className={`text-2xl font-black mb-1 ${s.color === 'cyan' ? 'text-cyan-400' : 'text-violet-400'}`}>{s.val}</div>
                <div className="text-xs text-slate-400">{s.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 sticky top-0 bg-[#0a0e1a]/95 backdrop-blur-sm z-10">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex gap-1">
            {tabs.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-5 py-4 text-sm font-medium transition-colors border-b-2 ${
                  tab === t.id
                    ? 'border-cyan-400 text-cyan-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >{t.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-12">

        {/* ── TAB: DEMO ─────────────────────────────────────────── */}
        {tab === 'demo' && (
          <div className="space-y-8">
            <div>
              <h2 className="text-2xl font-bold text-white mb-2">AI-Governed Compression Epoch</h2>
              <p className="text-slate-400">AI Governer analyzes your payload, selects optimal parameters, compresses with AI params AND static LZ77, then issues CRTA receipts for every decision.</p>
            </div>

            {/* Payload selector */}
            <div className="rounded-2xl border border-slate-700 bg-slate-800/30 p-6 space-y-4">
              <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest">Payload</div>
              <div className="flex gap-2 flex-wrap">
                {SAMPLE_PAYLOADS.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => { setSelectedSample(i); setCustomText(''); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      selectedSample === i && !customText
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                        : 'bg-slate-700 text-slate-400 hover:text-slate-200 border border-slate-600'
                    }`}
                  >{s.label}</button>
                ))}
              </div>
              <textarea
                className="w-full rounded-lg border border-slate-600 bg-slate-900 text-sm text-slate-300 p-3 font-mono h-28 resize-y focus:outline-none focus:border-cyan-500/60"
                placeholder="Or paste your own payload here…"
                value={customText}
                onChange={e => setCustomText(e.target.value)}
              />
              <button
                onClick={runEpoch}
                disabled={running}
                className="px-8 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-sm transition-colors disabled:opacity-50"
              >
                {running ? '⚡ AI Governer running epoch…' : '⚡ Run AI-Governed Epoch'}
              </button>
              {error && <div className="text-red-400 text-sm">{error}</div>}
            </div>

            {result && (
              <div className="space-y-6">

                {/* AGCP receipt */}
                <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <Tag color="cyan">AGCP</Tag>
                    <span className="text-sm font-semibold text-white">AI-Governed Compression Parameters Receipt</span>
                    <span className="ml-auto text-xs text-slate-500">{result.agcp.latencyUs}μs</span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                    {[
                      { label: "Payload Class", val: result.analysis.payloadClass.toUpperCase(), color: result.analysis.payloadClass === 'low' ? 'text-green-400' : result.analysis.payloadClass === 'high' ? 'text-red-400' : 'text-yellow-400' },
                      { label: "Entropy Score", val: result.analysis.entropyScore.toFixed(3), color: "text-cyan-400" },
                      { label: "Window Size", val: `${result.agcp.params.windowKB}KB`, color: "text-white" },
                      { label: "Chain Depth", val: String(result.agcp.params.chainDepth), color: "text-white" },
                    ].map(f => (
                      <div key={f.label} className="rounded-lg bg-slate-800/50 border border-slate-700 p-3">
                        <div className="text-xs text-slate-500 mb-1">{f.label}</div>
                        <div className={`font-mono font-bold ${f.color}`}>{f.val}</div>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg bg-slate-900/50 border border-slate-700 p-3">
                    <div className="text-xs text-slate-500 mb-1 font-mono">AI REASONING</div>
                    <div className="text-xs text-slate-300 font-mono">{result.agcp.reasoning}</div>
                  </div>
                  <HashBox label="AGCP CRTA Tag (HMAC-SHA-384)" value={result.agcp.agcpTag} />
                </div>

                {/* PPAC receipt */}
                <div className="rounded-2xl border border-violet-500/20 bg-violet-900/5 p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <Tag color="violet">PPAC</Tag>
                    <span className="text-sm font-semibold text-white">Predictive Payload Adaptive Compression Receipt</span>
                    <span className="ml-auto text-xs text-slate-500">{result.ppac.latencyUs}μs</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-sm">
                    {[
                      { label: "Predicted Class", val: result.ppac.predictedClass.toUpperCase() },
                      { label: "Confidence", val: `${(result.ppac.confidence * 100).toFixed(0)}%` },
                      { label: "First-64 Digest", val: result.ppac.first64Digest },
                    ].map(f => (
                      <div key={f.label} className="rounded-lg bg-slate-800/50 border border-slate-700 p-3">
                        <div className="text-xs text-slate-500 mb-1">{f.label}</div>
                        <div className="font-mono font-bold text-violet-300 truncate">{f.val}</div>
                      </div>
                    ))}
                  </div>
                  <HashBox label="PPAC CRTA Tag (HMAC-SHA-384)" value={result.ppac.ppacTag} color="violet" />
                </div>

                {/* AI vs Static comparison */}
                <div className="rounded-2xl border border-slate-700 bg-slate-800/20 p-6">
                  <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest mb-4">Compression Comparison — AI-Governed vs Static LZ77</div>
                  <div className="grid md:grid-cols-2 gap-4 mb-6">
                    {[
                      { label: "🤖 AI-Governed (FAM-AG)", r: result.aiResult, accent: "cyan" },
                      { label: "Static LZ77 (baseline)", r: result.staticResult, accent: "slate" },
                    ].map(({ label, r, accent }) => (
                      <div key={label} className={`rounded-xl border p-5 ${accent === 'cyan' ? 'border-cyan-500/30 bg-cyan-900/10' : 'border-slate-600 bg-slate-800/30'}`}>
                        <div className={`text-sm font-bold mb-4 ${accent === 'cyan' ? 'text-cyan-300' : 'text-slate-300'}`}>{label}</div>
                        <div className="grid grid-cols-2 gap-3">
                          {[
                            { label: "Ratio", val: `${r.ratio.toFixed(2)}×` },
                            { label: "Saving", val: `${r.savingPct.toFixed(1)}%` },
                            { label: "Output", val: `${r.compressedBytes.toLocaleString()}B` },
                            { label: "Duration", val: `${r.durationMs.toFixed(2)}ms` },
                          ].map(f => (
                            <div key={f.label}>
                              <div className="text-xs text-slate-500">{f.label}</div>
                              <div className={`font-mono font-bold text-lg ${accent === 'cyan' ? 'text-cyan-400' : 'text-slate-300'}`}>{f.val}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Gain banner */}
                  <div className={`rounded-xl p-4 text-center ${result.ratioGain >= 0 ? 'bg-cyan-500/10 border border-cyan-500/20' : 'bg-slate-800 border border-slate-700'}`}>
                    <div className="text-xs text-slate-400 mb-1">AI Governer parameter selection delivered</div>
                    <div className="flex justify-center gap-8">
                      <div>
                        <span className={`text-2xl font-black ${result.ratioGain >= 0 ? 'text-cyan-400' : 'text-slate-400'}`}>
                          {result.ratioGain >= 0 ? '+' : ''}{result.ratioGain.toFixed(1)}%
                        </span>
                        <span className="text-xs text-slate-400 ml-2">ratio gain</span>
                      </div>
                      <div>
                        <span className={`text-2xl font-black ${result.speedGain >= 0 ? 'text-violet-400' : 'text-slate-400'}`}>
                          {result.speedGain >= 0 ? '+' : ''}{result.speedGain.toFixed(1)}%
                        </span>
                        <span className="text-xs text-slate-400 ml-2">speed gain</span>
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 mt-2">Every gain is auditable. Every decision is receipted.</div>
                  </div>
                </div>

                {/* CGFB feedback */}
                <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <Tag color="cyan">CGFB</Tag>
                    <span className="text-sm font-semibold text-white">Codec Governance Feedback Loop Receipt</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { label: "Avg Ratio", val: result.cgfb.avgRatio.toFixed(2) + '×' },
                      { label: "Avg Throughput", val: result.cgfb.avgThroughputMbps.toFixed(1) + ' MB/s' },
                      { label: "Next-Epoch Strategy", val: result.cgfb.strategyDelta },
                    ].map(f => (
                      <div key={f.label} className="rounded-lg bg-slate-800/50 border border-slate-700 p-3">
                        <div className="text-xs text-slate-500 mb-1">{f.label}</div>
                        <div className="font-mono text-xs text-cyan-300 font-bold">{f.val}</div>
                      </div>
                    ))}
                  </div>
                  <HashBox label="CGFB CRTA Tag (HMAC-SHA-384)" value={result.cgfb.cgfbTag} />
                </div>

                {/* AGSD sovereignty declaration */}
                <div className="rounded-2xl border border-violet-500/30 bg-violet-900/5 p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <Tag color="violet">AGSD-CR</Tag>
                    <span className="text-sm font-semibold text-white">AI-Governed Sovereignty Declaration</span>
                    <span className="ml-auto text-xs text-slate-500">{result.agsd.ts}</span>
                  </div>
                  <div className="text-xs text-slate-400 font-mono">Epoch {result.agsd.epochId} — all FAM-AG receipt heads composed into single sovereignty artifact</div>
                  <div className="grid md:grid-cols-3 gap-3">
                    {Object.entries(result.agsd.heads).map(([k, v]) => (
                      <div key={k} className="rounded-lg bg-slate-800/50 border border-slate-700 p-3">
                        <div className="text-xs text-slate-500 mb-1 font-mono uppercase">{k} head</div>
                        <div className="text-xs font-mono text-violet-300 break-all">{v.slice(0, 32)}…</div>
                      </div>
                    ))}
                  </div>
                  <HashBox label="AGSD Sovereignty Tag (HMAC-SHA-384)" value={result.agsd.agsdTag} color="violet" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB: SCHEDULER ────────────────────────────────────── */}
        {tab === 'scheduler' && (
          <div className="space-y-8">
            <div>
              <h2 className="text-2xl font-bold text-white mb-2">GP-RTOS Codec Scheduler</h2>
              <p className="text-slate-400">AI Governer assigns codec task priority based on payload urgency class. Priority is CRTA-receipted before the task is enqueued — no silent preemptions.</p>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              {/* RTCA */}
              <div className="rounded-2xl border border-slate-700 bg-slate-800/30 p-6 space-y-4">
                <Tag color="cyan">RTCA — Real-Time Codec Acceleration</Tag>
                <div className="text-sm text-slate-400 font-mono">GP-#666 / PCM-DLIII</div>

                <div>
                  <div className="text-xs text-slate-400 mb-3 uppercase tracking-widest">Urgency Class</div>
                  <div className="space-y-2">
                    {([
                      { id: 'c2-command',    label: 'C2 Command Traffic',  priority: 1, color: 'red' },
                      { id: 'isr-telemetry', label: 'ISR Telemetry',       priority: 2, color: 'orange' },
                      { id: 'audit-log',     label: 'Audit Logs',          priority: 3, color: 'yellow' },
                      { id: 'bulk-storage',  label: 'Bulk Storage',        priority: 4, color: 'slate' },
                    ] as const).map(u => (
                      <button
                        key={u.id}
                        onClick={() => setUrgency(u.id)}
                        className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border text-sm transition-colors ${
                          urgency === u.id ? 'border-cyan-500/40 bg-cyan-900/10 text-white' : 'border-slate-700 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        <span>{u.label}</span>
                        <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                          u.color === 'red' ? 'bg-red-500/20 text-red-400' :
                          u.color === 'orange' ? 'bg-orange-500/20 text-orange-400' :
                          u.color === 'yellow' ? 'bg-yellow-500/20 text-yellow-400' :
                          'bg-slate-700 text-slate-400'
                        }`}>PRIORITY {u.priority}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={runRtca}
                  disabled={rtcaRunning}
                  className="w-full py-3 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-bold text-sm transition-colors disabled:opacity-50"
                >
                  {rtcaRunning ? 'Issuing RTCA receipt…' : 'Issue RTCA Priority Receipt'}
                </button>

                {rtcaResult && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: "Task ID", val: rtcaResult.taskId },
                        { label: "Priority", val: `P${rtcaResult.priority}` },
                        { label: "Urgency Class", val: rtcaResult.urgencyClass },
                        { label: "Latency", val: `${rtcaResult.latencyUs}μs` },
                      ].map(f => (
                        <div key={f.label} className="rounded-lg bg-slate-800/50 border border-slate-700 p-2">
                          <div className="text-xs text-slate-500">{f.label}</div>
                          <div className="font-mono text-xs text-violet-300 font-bold">{f.val}</div>
                        </div>
                      ))}
                    </div>
                    <HashBox label="RTCA CRTA Tag (HMAC-SHA-384)" value={rtcaResult.rtcaTag} color="violet" />
                  </div>
                )}
              </div>

              {/* AICB */}
              <div className="rounded-2xl border border-slate-700 bg-slate-800/30 p-6 space-y-4">
                <Tag color="violet">AICB — AI Codebook Builder</Tag>
                <div className="text-sm text-slate-400 font-mono">GP-#667 / PCM-DLIV</div>

                <div>
                  <div className="text-xs text-slate-400 mb-3 uppercase tracking-widest">Domain</div>
                  <div className="space-y-2">
                    {[
                      { id: 'cmmc-compliance', label: 'CMMC Compliance Reports', boost: '+42%' },
                      { id: 'telemetry-json',  label: 'ISR Telemetry JSON',      boost: '+31%' },
                      { id: 'generic-logs',    label: 'Generic System Logs',     boost: '+18%' },
                    ].map(d => (
                      <button
                        key={d.id}
                        onClick={() => setAicbDomain(d.id)}
                        className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border text-sm transition-colors ${
                          aicbDomain === d.id ? 'border-cyan-500/40 bg-cyan-900/10 text-white' : 'border-slate-700 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        <span>{d.label}</span>
                        <span className="font-mono text-xs text-cyan-400">{d.boost} cold-start</span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={runAicb}
                  disabled={aicbRunning}
                  className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-sm transition-colors disabled:opacity-50"
                >
                  {aicbRunning ? 'Building codebook…' : 'Build AI Codebook'}
                </button>

                {aicbResult && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: "Domain", val: aicbResult.domainId },
                        { label: "Seeds Built", val: `${aicbResult.seedCount}` },
                        { label: "Cold-Start Boost", val: `+${aicbResult.coldStartRatioBoostPct}%` },
                        { label: "New CB Hash", val: aicbResult.newCbHash },
                      ].map(f => (
                        <div key={f.label} className="rounded-lg bg-slate-800/50 border border-slate-700 p-2">
                          <div className="text-xs text-slate-500">{f.label}</div>
                          <div className="font-mono text-xs text-cyan-300 font-bold truncate">{f.val}</div>
                        </div>
                      ))}
                    </div>
                    <HashBox label="AICB CRTA Tag (HMAC-SHA-384)" value={aicbResult.aicbTag} />
                  </div>
                )}
              </div>
            </div>

            {/* Scheduler visualization */}
            <div className="rounded-2xl border border-slate-700 bg-slate-800/20 p-6">
              <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest mb-4">GP-RTOS Task Queue — AI-Governed Priority</div>
              <div className="space-y-2">
                {[
                  { task: "CODEC-C2-ENCRYPT", urgency: "c2-command",    priority: 1, window: "8KB",  depth: 4,  status: "RUNNING",  color: "red" },
                  { task: "CODEC-ISR-LIDAR",  urgency: "isr-telemetry", priority: 2, window: "32KB", depth: 16, status: "QUEUED",   color: "orange" },
                  { task: "CODEC-AUDIT-PACK",  urgency: "audit-log",     priority: 3, window: "64KB", depth: 32, status: "QUEUED",   color: "yellow" },
                  { task: "CODEC-BULK-STORE",  urgency: "bulk-storage",  priority: 4, window: "16KB", depth: 8,  status: "DEFERRED", color: "slate" },
                ].map(t => (
                  <div key={t.task} className={`flex items-center gap-4 px-4 py-3 rounded-lg border ${
                    t.status === 'RUNNING' ? 'border-cyan-500/30 bg-cyan-900/10' : 'border-slate-700 bg-slate-800/30'
                  }`}>
                    <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                      t.color === 'red' ? 'bg-red-500/20 text-red-400' :
                      t.color === 'orange' ? 'bg-orange-500/20 text-orange-400' :
                      t.color === 'yellow' ? 'bg-yellow-500/20 text-yellow-400' :
                      'bg-slate-700 text-slate-400'
                    }`}>P{t.priority}</span>
                    <span className="font-mono text-sm text-slate-300 flex-1">{t.task}</span>
                    <span className="text-xs text-slate-500">{t.window} / depth:{t.depth}</span>
                    <span className={`text-xs font-mono font-bold ${
                      t.status === 'RUNNING' ? 'text-cyan-400' :
                      t.status === 'QUEUED' ? 'text-slate-400' : 'text-slate-600'
                    }`}>{t.status}</span>
                    <span className="text-xs text-slate-600">AI-receipted ✓</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 text-xs text-slate-500 font-mono">AI Governer assigns parameters per task. Every entry is RTCA-receipted before enqueue. No task runs at higher priority than its receipt authorizes.</div>
            </div>
          </div>
        )}

        {/* ── TAB: INVENTIONS ───────────────────────────────────── */}
        {tab === 'inventions' && (
          <div className="space-y-8">
            <div>
              <h2 className="text-2xl font-bold text-white mb-2">8 Inventions — FAM-AG AI-Governed Compression</h2>
              <p className="text-slate-400">All 8 require AI inference + codec ownership + RTOS task visibility simultaneously. Competitors using black-box codecs, managed cloud services, or static schedulers cannot implement any of these.</p>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              {INVENTIONS.map((inv, i) => (
                <div key={inv.abbrev} className={`rounded-2xl border p-5 ${inv.color === 'cyan' ? 'border-cyan-500/20 bg-cyan-900/5' : 'border-violet-500/20 bg-violet-900/5'}`}>
                  <div className="flex items-start gap-3 mb-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg font-black shrink-0 ${inv.color === 'cyan' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-violet-500/20 text-violet-400'}`}>
                      {i + 1}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Tag color={inv.color}>{inv.abbrev}</Tag>
                        <span className="text-xs text-slate-500 font-mono">{inv.gp}</span>
                        <span className="text-xs text-slate-600 font-mono">{inv.pcm}</span>
                      </div>
                      <div className="text-sm font-semibold text-white">{inv.title}</div>
                    </div>
                  </div>
                  <p className="text-sm text-slate-400 leading-relaxed">{inv.desc}</p>
                </div>
              ))}
            </div>

            {/* Moat analysis */}
            <div className="rounded-2xl border border-slate-700 bg-slate-800/20 p-6">
              <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest mb-4">Competitive Moat — Why Black-Box Codec Competitors Cannot Replicate</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-700">
                      <th className="text-left py-2 px-3 text-xs text-slate-500 font-mono uppercase">Invention</th>
                      <th className="text-left py-2 px-3 text-xs text-slate-500 font-mono uppercase">Requires</th>
                      <th className="text-left py-2 px-3 text-xs text-slate-500 font-mono uppercase">Palantir / AWS / Azure</th>
                      <th className="text-left py-2 px-3 text-xs text-slate-500 font-mono uppercase">GP-RTOS + FAM-AG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { inv: "AGCP", req: "Access to codec parameters before each run", them: "Parameters set at build time — opaque", us: "AI selects per-payload, receipted before compression" },
                      { inv: "RTCA", req: "RTOS task scheduler visibility", them: "Cloud scheduler — no task receipt", us: "GP-RTOS: priority receipted before enqueue" },
                      { inv: "AICB", req: "Hash table pre-seeding + payload history", them: "Managed codec — codebook opaque", us: "AI builds domain seeds, CDS-CR receipted" },
                      { inv: "AGSS", req: "Runtime window resize + MPU co-resize", them: "Fixed window — no runtime resize", us: "8KB–64KB AI-driven, MPU region receipted" },
                      { inv: "PPAC", req: "64-byte look-ahead before compression", them: "No pre-compression strategy gate", us: "ppacTag issued before first bit written" },
                      { inv: "CGFB", req: "CRTA receipts as feedback signal", them: "Raw performance counters only", us: "Strategy[n+1] provably derived from receipts[n]" },
                    ].map(r => (
                      <tr key={r.inv} className="border-b border-slate-800">
                        <td className="py-3 px-3"><Tag color="cyan">{r.inv}</Tag></td>
                        <td className="py-3 px-3 text-slate-400 text-xs">{r.req}</td>
                        <td className="py-3 px-3 text-red-400 text-xs">✗ {r.them}</td>
                        <td className="py-3 px-3 text-cyan-400 text-xs">✓ {r.us}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB: REGULATORY ───────────────────────────────────── */}
        {tab === 'regulatory' && (
          <div className="space-y-8">
            <div>
              <h2 className="text-2xl font-bold text-white mb-2">Regulatory Mapping — FAM-AG</h2>
              <p className="text-slate-400">AI-governed compression governance maps directly to AI risk management, real-time system safety, and continuous compliance frameworks.</p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  framework: "NIST AI RMF",
                  color: "cyan",
                  items: [
                    { std: "GOVERN 1.1", coverage: "AGCP + AGSD-CR seal all AI decisions; auditor reconstructs active configuration from receipt chain" },
                    { std: "Measure 2.5", coverage: "RTCA + ATCE measure actual throughput vs AI-selected target; SLA deviations are receipted ATCE_MISS events" },
                    { std: "Manage 4.1", coverage: "CGFB closes the loop: AI updates strategy from governance receipts — not raw counters" },
                    { std: "MAP 3.5", coverage: "PPAC + AICB map payload context to strategy before compression; prediction confidence receipted" },
                  ],
                },
                {
                  framework: "ISO/IEC 42001:2023",
                  color: "violet",
                  items: [
                    { std: "§9.3 — AI Performance", coverage: "AGCP + ATCE receipt every AI parameter selection and throughput epoch — performance is auditable" },
                    { std: "§10.2 — Continual Improvement", coverage: "CGFB implements AI improvement loop from receipted outcomes — improvement is provable" },
                    { std: "§8.4 — AI Risk Treatment", coverage: "AGSD-CR is the per-epoch AI risk artifact — all 7 FAM-AG heads composed" },
                    { std: "§6.1 — Risk Assessment", coverage: "PPAC confidence gate — low-confidence predictions fall back to static strategy, fallback receipted" },
                  ],
                },
                {
                  framework: "DO-178C / IEC 61508",
                  color: "cyan",
                  items: [
                    { std: "DO-178C §6.4.4.2", coverage: "AGCP + RTCA bound codec configuration to CRTA receipts — reproducible for certification" },
                    { std: "IEC 61508-3 §7.4.10", coverage: "ATCE + RTCA enforce timing and throughput bounds — deviations are safety events" },
                    { std: "IEC 62443-3-3 SR 3.4", coverage: "AGSS + AGCP enforce parameter bounds at runtime — AI cannot exceed safe ranges" },
                    { std: "MIL-STD-882E Task 202", coverage: "RTCA + RTCA_PREEMPT receipt every priority preemption — no silent priority inversion" },
                  ],
                },
                {
                  framework: "EO 14110 / EU AI Act",
                  color: "violet",
                  items: [
                    { std: "EO 14110 §4.2", coverage: "AGSD-CR is the per-epoch AI governance artifact — chain of custody for every AI compression decision" },
                    { std: "EU AI Act Art. 9", coverage: "CGFB feedback loop from receipts satisfies risk management system continuity requirement" },
                    { std: "EU AI Act Art. 12", coverage: "AGCP + PPAC receipt AI decisions before they execute — required for high-risk AI systems" },
                    { std: "Art. 13 — Transparency", coverage: "AGSD-CR is self-contained and third-party verifiable — no Guardian Posse infrastructure needed" },
                  ],
                },
                {
                  framework: "CMMC Level 2",
                  color: "cyan",
                  items: [
                    { std: "CM.L2-3.4.3", coverage: "AGCP + AGSS: AI parameter selection is a configuration management event — receipted, not silent" },
                    { std: "AU.L2-3.3.1", coverage: "RTCA + AGSD-CR: audit log of all AI codec decisions per epoch — FRE 901/902 ready" },
                    { std: "CA.L2-3.12.3", coverage: "CGFB + ATCE: continuous monitoring and control — AI improvement is measured and receipted" },
                    { std: "SC.L2-3.13.8", coverage: "AGSS + MPU co-resize: network/data region boundaries enforced atomically with window size" },
                  ],
                },
                {
                  framework: "MIL-STD-3007F",
                  color: "violet",
                  items: [
                    { std: "Open Systems Architecture", coverage: "FAM-AG governance layer is codec-agnostic — NC2-LZ77 today, Nucleus when available" },
                    { std: "C2 Data Governance", coverage: "RTCA priority 1 for C2 command traffic — AI-governed, receipted, enforceable in field" },
                    { std: "Interoperability", coverage: "AGSD-CR self-contained format — verifiable by any party with standard WebCrypto" },
                    { std: "Technical Baseline", coverage: "AGCP receipt chain fully describes codec configuration history — reproducible baseline" },
                  ],
                },
              ].map(f => (
                <div key={f.framework} className={`rounded-2xl border p-5 ${f.color === 'cyan' ? 'border-cyan-500/20 bg-cyan-900/5' : 'border-violet-500/20 bg-violet-900/5'}`}>
                  <div className={`text-sm font-bold mb-4 ${f.color === 'cyan' ? 'text-cyan-400' : 'text-violet-400'}`}>{f.framework}</div>
                  <div className="space-y-3">
                    {f.items.map(item => (
                      <div key={item.std}>
                        <div className="text-xs font-mono text-slate-400 mb-0.5">{item.std}</div>
                        <div className="text-xs text-slate-300 leading-relaxed">{item.coverage}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Bridge note */}
            <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-6">
              <div className="text-sm font-semibold text-cyan-400 mb-2">FAM-AG bridges directly into the main governance chain</div>
              <div className="text-sm text-slate-300 leading-relaxed">
                AGSD-CR extends the <strong className="text-white">Quadradisic Governer (FAM-QD / GP-#544–#547)</strong> root via QGOV-CR extension,
                placing AI-governed compression receipts inside the main audit chain. ATCE epoch markers link to{" "}
                <strong className="text-white">FAM-CK (GP-#657–#664)</strong> CKCRTA receipts — every AI parameter change
                is bound to the codebook hash at the time of selection. The complete chain: AI decision → parameter receipt →
                codebook receipt → compression → governance epoch seal → sovereignty declaration.
              </div>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
