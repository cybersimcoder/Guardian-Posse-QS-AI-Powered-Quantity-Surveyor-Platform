import { useState } from "react";
import { Header } from "@/components/Header";
import { PageMeta } from "@/components/PageMeta";
import {
  assessLinkHealth, selectC2Params, runC2Epoch, jamrReceipt, camaAlert, dltgHandoff,
  type MissionTier, type C2EpochResult, type JamrReceipt, type CamaReceipt, type DltgReceipt,
} from "@/lib/nucleusC2LinkIntelligence";
import { C2EdgeBridgePanel } from "@/components/C2EdgeBridgePanel";

const INVENTIONS = [
  { abbrev: "LACG", gp: "GP-#673", pcm: "PCM-DLX",   c: "cyan",   title: "Link-Adaptive Compression Governance",   desc: "AI reads SNR, bandwidth, and latency before each epoch and selects codec params optimized for link survivability. When bandwidth drops below 200 kbps, 8KB window + depth 4 activates automatically — receipted." },
  { abbrev: "JAMR", gp: "GP-#674", pcm: "PCM-DLXI",  c: "violet", title: "Jamming-Resistant Compression Receipt",   desc: "RF jamming detection (SNR drop >6 dB in <500ms) triggers receipted emergency strategy switch before the next transmission. The jamming event and detection timestamp are sealed in the CRTA chain — legally admissible evidence." },
  { abbrev: "MTCG", gp: "GP-#675", pcm: "PCM-DLXII", c: "cyan",   title: "Mission-Tier Compression Governance",     desc: "FLASH/IMMEDIATE/PRIORITY/ROUTINE drives codec parameters independently of GP-RTOS task priority. FLASH gets 4KB window, depth 2, <2ms codec latency. Tier-driven strategy is a governance event — separate from RTCA scheduling." },
  { abbrev: "LBCE", gp: "GP-#676", pcm: "PCM-DLXIII",c: "violet", title: "Link Budget Compression Epoch",           desc: "Each epoch is sealed with the complete link budget: allocated bits, payload bits, receipt overhead bits, efficiency index. An epoch where efficiency drops >20% below baseline is an LBCE_MISS governance event." },
  { abbrev: "CLAS", gp: "GP-#677", pcm: "PCM-DLXIV", c: "cyan",   title: "C2 Link Attestation Seal",                desc: "Per-transmission receipt: link state (SNR, BER, latency) + active codec params + payload digest all sealed together. Any single transmission auditable without full epoch reconstruction. FRE 901/902 ready." },
  { abbrev: "DLTG", gp: "GP-#678", pcm: "PCM-DLXV",  c: "violet", title: "Disconnected Link Transition Governance", desc: "Connected → disconnected transition is a first-class governance event. Last connected receipt head sealed, disconnected epoch declared, chain continues in offline mode. Gap duration is receipted on reconnect — admissible evidence." },
  { abbrev: "CAMA", gp: "GP-#679", pcm: "PCM-DLXVI", c: "cyan",   title: "Compression Anomaly Mission Alert",       desc: "AI monitors actual ratio vs. expected for current payload class. Drop >25% triggers CAMA_ALERT receipt — may indicate adversarial high-entropy payload injection into the C2 stream. Compression-layer intrusion detection." },
  { abbrev: "C3SD", gp: "GP-#680", pcm: "PCM-DLXVII",c: "violet", title: "C2 Link Intelligence Sovereignty Declaration", desc: "Seals all 7 FAM-C3 receipt heads into one sovereignty artifact per operating period — including any disconnected intervals. Legal proof the C2 link was AI-governed, anomaly-monitored, and receipt-chained throughout." },
  { abbrev: "RPPG", gp: "GP-#695", pcm: "PCM-DLXXXII", c: "cyan", title: "RTOS Priority Preemption Governance", desc: "When a higher-priority GP-RTOS task preempts an AI inference task mid-execution on the C2 link, the preemption is a CRTA event. The partial AI output is sealed as DISCARDED — it cannot be used. The AI task restarts from a clean state. Deliberately injecting high-priority traffic to preempt AI inference at a critical output boundary produces a statistically anomalous RPPG_FREQ pattern — detectable and receipted." },
];

const TIERS: MissionTier[] = ['FLASH', 'IMMEDIATE', 'PRIORITY', 'ROUTINE'];
const TIER_COLORS: Record<MissionTier, string> = {
  FLASH: 'text-red-400 bg-red-500/10 border-red-500/30',
  IMMEDIATE: 'text-orange-400 bg-orange-500/10 border-orange-500/30',
  PRIORITY: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
  ROUTINE: 'text-slate-400 bg-slate-700 border-slate-600',
};

function Tag({ c, children }: { c?: string; children: React.ReactNode }) {
  const cls = c === 'violet' ? 'bg-violet-500/10 text-violet-400 border border-violet-500/20' : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20';
  return <span className={`inline-block px-2 py-0.5 rounded text-xs font-mono ${cls}`}>{children}</span>;
}

function HashBox({ label, value, c = 'cyan' }: { label: string; value: string; c?: string }) {
  const cls = c === 'violet' ? 'border-violet-500/30 bg-violet-900/10' : 'border-cyan-500/30 bg-cyan-900/10';
  return (
    <div className={`rounded-lg border p-3 ${cls}`}>
      <div className="text-xs text-slate-500 mb-1 font-mono uppercase tracking-widest">{label}</div>
      <div className="text-xs font-mono break-all text-slate-300 leading-relaxed">{value}</div>
    </div>
  );
}

type Tab = 'demo' | 'inventions' | 'regulatory' | 'bridge';

export default function C2LinkIntelligence() {
  const [tab, setTab] = useState<Tab>('demo');
  const [snr, setSnr] = useState(18);
  const [bw, setBw] = useState(512);
  const [latency, setLatency] = useState(120);
  const [tier, setTier] = useState<MissionTier>('PRIORITY');
  const [payload, setPayload] = useState("GRID REFERENCE ALPHA 7-NINER. CONTACT REPORT: VISUAL OBSERVED. COORDINATE 38.8951N 77.0364W. TOTAL COUNT 4. DIRECTION OF MOVEMENT NORTHEAST. DTG 231400ZJUL26. REPORT COMPLETE.");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<C2EpochResult | null>(null);
  const [jamming, setJamming] = useState<JamrReceipt | null>(null);
  const [jammingRunning, setJammingRunning] = useState(false);
  const [anomaly, setAnomaly] = useState<CamaReceipt | null>(null);
  const [anomalyRunning, setAnomalyRunning] = useState(false);
  const [dltg, setDltg] = useState<DltgReceipt | null>(null);

  async function runEpoch() {
    setRunning(true); setResult(null);
    try { setResult(await runC2Epoch(snr, bw, latency, tier, payload, 1)); }
    finally { setRunning(false); }
  }

  async function simulateJamming() {
    setJammingRunning(true);
    try {
      const emergencyParams = selectC2Params({ snrDb: 4, bandwidthKbps: 48, latencyMs: 600, berEstimate: 0.08, health: 'critical' }, 'FLASH');
      setJamming(await jamrReceipt(snr, snr - 11, 0.06, emergencyParams, result?.lacg.lacgTag || ''));
    } finally { setJammingRunning(false); }
  }

  async function simulateAnomaly() {
    setAnomalyRunning(true);
    try {
      const expected = result?.estimatedRatio ?? 2.1;
      setAnomaly(await camaAlert(expected, expected * 0.52, result?.clas.clasTag || ''));
    } finally { setAnomalyRunning(false); }
  }

  async function simulateDisconnect() {
    const head = result?.c3sd.c3sdTag || '0'.repeat(96);
    setDltg(await dltgHandoff(head, 2, 'link-layer-timeout: no ACK in 5000ms'));
  }

  const health = assessLinkHealth({ snrDb: snr, bandwidthKbps: bw, latencyMs: latency, berEstimate: 0, health: 'good' });
  const previewParams = selectC2Params({ snrDb: snr, bandwidthKbps: bw, latencyMs: latency, berEstimate: 0, health }, tier);
  const healthColor = { excellent: 'text-green-400', good: 'text-cyan-400', degraded: 'text-yellow-400', critical: 'text-red-400' }[health];

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white">
      <PageMeta
        title="C2 Link Intelligence — FAM-C3 | Guardian Posse Nucleus"
        description="AI Governer adapts the compression layer to live C2 link conditions before the first packet is sent. 8 inventions: LACG, JAMR, MTCG, LBCE, CLAS, DLTG, CAMA, C3SD-CR. GP-#673–#680, PCM-DLX–DLXVII."
      />
      <Header />

      <div className="border-b border-slate-800 bg-[#080c18]">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
            <span>AI GOVERNER</span><span className="text-slate-700">→</span>
            <span>GP-RTOS</span><span className="text-slate-700">→</span>
            <span className="text-cyan-400">C2 LINK INTELLIGENCE</span>
          </div>
          <div className="flex gap-2"><Tag>FAM-C3</Tag><Tag>GP-#673–#680</Tag><Tag c="violet">PCM-DLX–DLXVII</Tag></div>
        </div>
      </div>

      {/* Hero */}
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="flex flex-wrap gap-2 mb-5">
          <Tag>9 inventions</Tag><Tag>GP-#673–#695</Tag><Tag c="violet">PCM-DLX–DLXXXII</Tag>
          <Tag c="violet">Jamming is a governance event</Tag>
        </div>
        <h1 className="text-5xl md:text-6xl font-black mb-4 leading-tight">
          <span className="text-cyan-400">The C2 Link Is Now Governed.</span><br />
          <span className="text-white">Before the First Packet.</span>
        </h1>
        <p className="text-violet-300 text-xl font-medium mb-5">Link degradation. Jamming. Mission tier. All governance events.</p>
        <p className="text-slate-300 text-lg max-w-3xl leading-relaxed mb-8">
          <strong className="text-white">FAM-C3</strong> makes the AI Governer the first system that reads live C2 link conditions —
          SNR, bandwidth, latency, mission tier — and adapts the compression layer{" "}
          <span className="text-cyan-400 font-semibold">before the first packet is sent.</span>{" "}
          Jamming is a receipted governance event, not a silent degradation. The connected → disconnected
          transition has its own sovereignty seal. Every transmission is individually attested.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl">
          {[
            { val: "<2ms", sub: "FLASH tier codec latency", c: "cyan" },
            { val: "100%", sub: "transmissions individually attested", c: "violet" },
            { val: "8 inventions", sub: "no competitor has one", c: "cyan" },
            { val: "FRE 901", sub: "jamming receipts are evidence", c: "violet" },
          ].map(s => (
            <div key={s.val} className={`rounded-xl border p-4 ${s.c === 'cyan' ? 'border-cyan-500/20 bg-cyan-500/5' : 'border-violet-500/20 bg-violet-500/5'}`}>
              <div className={`text-2xl font-black mb-1 ${s.c === 'cyan' ? 'text-cyan-400' : 'text-violet-400'}`}>{s.val}</div>
              <div className="text-xs text-slate-400">{s.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 sticky top-0 bg-[#0a0e1a]/95 backdrop-blur-sm z-10">
        <div className="max-w-7xl mx-auto px-6 flex gap-1">
          {(['demo', 'inventions', 'regulatory', 'bridge'] as Tab[]).map((t, i) => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-4 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-cyan-400 text-cyan-400' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
              {['① Live C2 Epoch', '② 8 Inventions', '③ Regulatory', '④ Innovation Bridge'][i]}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-12">

        {tab === 'demo' && (
          <div className="space-y-8">
            {/* Link condition controls */}
            <div className="rounded-2xl border border-slate-700 bg-slate-800/30 p-6 space-y-5">
              <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest">Live Link Conditions</div>
              <div className="grid md:grid-cols-3 gap-6">
                <div>
                  <label className="text-xs text-slate-400 mb-2 block">SNR — <span className={`font-bold ${healthColor}`}>{snr} dB ({health})</span></label>
                  <input type="range" min={2} max={35} value={snr} onChange={e => setSnr(+e.target.value)} className="w-full accent-cyan-400" />
                  <div className="flex justify-between text-xs text-slate-600 mt-1"><span>2dB (jammed)</span><span>35dB (clear)</span></div>
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-2 block">Bandwidth — <span className="text-cyan-400 font-bold">{bw} kbps</span></label>
                  <input type="range" min={24} max={2048} step={24} value={bw} onChange={e => setBw(+e.target.value)} className="w-full accent-cyan-400" />
                  <div className="flex justify-between text-xs text-slate-600 mt-1"><span>24k</span><span>2048k</span></div>
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-2 block">Latency — <span className="text-cyan-400 font-bold">{latency} ms</span></label>
                  <input type="range" min={10} max={1200} step={10} value={latency} onChange={e => setLatency(+e.target.value)} className="w-full accent-cyan-400" />
                  <div className="flex justify-between text-xs text-slate-600 mt-1"><span>10ms</span><span>1200ms</span></div>
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-400 mb-2 uppercase tracking-widest">Mission Tier</div>
                <div className="flex gap-2 flex-wrap">
                  {TIERS.map(t => (
                    <button key={t} onClick={() => setTier(t)}
                      className={`px-4 py-2 rounded-lg border text-xs font-bold transition-colors ${tier === t ? TIER_COLORS[t] : 'border-slate-700 text-slate-500 hover:border-slate-500'}`}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* AI preview */}
              <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4">
                <div className="text-xs text-slate-500 mb-2 font-mono uppercase">AI Parameter Preview (before epoch runs)</div>
                <div className="flex flex-wrap gap-4">
                  {[
                    { label: 'Strategy', val: previewParams.strategy },
                    { label: 'Window', val: `${previewParams.windowKB}KB` },
                    { label: 'Chain Depth', val: String(previewParams.chainDepth) },
                    { label: 'Max Latency', val: `${previewParams.maxLatencyMs}ms` },
                  ].map(f => (
                    <div key={f.label}>
                      <div className="text-xs text-slate-500">{f.label}</div>
                      <div className="font-mono font-bold text-cyan-400 text-sm">{f.val}</div>
                    </div>
                  ))}
                </div>
              </div>

              <textarea className="w-full rounded-lg border border-slate-600 bg-slate-900 text-sm text-slate-300 p-3 font-mono h-20 resize-none focus:outline-none focus:border-cyan-500/60"
                value={payload} onChange={e => setPayload(e.target.value)} placeholder="C2 payload…" />

              <button onClick={runEpoch} disabled={running}
                className="px-8 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-sm disabled:opacity-50 transition-colors">
                {running ? '⚡ Running C2 epoch…' : '⚡ Run C2 Epoch'}
              </button>
            </div>

            {result && (
              <div className="space-y-5">
                {/* LACG + MTCG receipts */}
                <div className="grid md:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-5 space-y-3">
                    <div className="flex items-center gap-2"><Tag>LACG</Tag><span className="text-sm font-semibold text-white">Link-Adaptive Governance</span><span className="ml-auto text-xs text-slate-500">{result.lacg.latencyUs}μs</span></div>
                    <div className="grid grid-cols-2 gap-2">
                      {[['Link Health', result.link.health.toUpperCase()], ['SNR', `${result.link.snrDb}dB`], ['Bandwidth', `${result.link.bandwidthKbps}kbps`], ['Window', `${result.params.windowKB}KB`]].map(([k,v]) => (
                        <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500">{k}</div><div className="font-mono text-xs text-cyan-300 font-bold">{v}</div></div>
                      ))}
                    </div>
                    <HashBox label="LACG CRTA Tag" value={result.lacg.lacgTag} />
                  </div>
                  <div className="rounded-2xl border border-violet-500/20 bg-violet-900/5 p-5 space-y-3">
                    <div className="flex items-center gap-2"><Tag c="violet">MTCG</Tag><span className="text-sm font-semibold text-white">Mission-Tier Governance</span></div>
                    <div className={`inline-block px-4 py-2 rounded-lg border text-sm font-black ${TIER_COLORS[result.tier]}`}>{result.tier} — PRIORITY {result.mtcg.tierPriority}</div>
                    <div className="grid grid-cols-2 gap-2">
                      {[['Strategy', result.params.strategy], ['Max Latency', `${result.params.maxLatencyMs}ms`], ['Chain Depth', String(result.params.chainDepth)], ['Est. Ratio', `${result.estimatedRatio.toFixed(2)}×`]].map(([k,v]) => (
                        <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500">{k}</div><div className="font-mono text-xs text-violet-300 font-bold">{v}</div></div>
                      ))}
                    </div>
                    <HashBox label="MTCG CRTA Tag" value={result.mtcg.mtcgTag} c="violet" />
                  </div>
                </div>

                {/* CLAS + LBCE */}
                <div className="grid md:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-5 space-y-3">
                    <div className="flex items-center gap-2"><Tag>CLAS</Tag><span className="text-sm font-semibold text-white">Per-Transmission Attestation</span></div>
                    <div className="text-xs text-slate-400 font-mono">TX: {result.clas.txId} · SEQ: {result.clas.seqNo}</div>
                    <div className="text-xs text-slate-400 truncate font-mono">Payload: {result.clas.payloadDigest}</div>
                    <HashBox label="CLAS CRTA Tag" value={result.clas.clasTag} />
                  </div>
                  <div className="rounded-2xl border border-violet-500/20 bg-violet-900/5 p-5 space-y-3">
                    <div className="flex items-center gap-2"><Tag c="violet">LBCE</Tag><span className="text-sm font-semibold text-white">Link Budget Epoch</span></div>
                    <div className="grid grid-cols-2 gap-2">
                      {[['Allocated', `${(result.lbce.allocatedBits/1000).toFixed(0)}k bits`], ['Efficiency', `${result.lbce.linkEfficiencyPct.toFixed(1)}%`], ['Payload Bits', `${result.lbce.payloadBits}`], ['Receipt OH', `${result.lbce.receiptBits} bits`]].map(([k,v]) => (
                        <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500">{k}</div><div className="font-mono text-xs text-violet-300 font-bold">{v}</div></div>
                      ))}
                    </div>
                    <HashBox label="LBCE CRTA Tag" value={result.lbce.lbceTag} c="violet" />
                  </div>
                </div>

                {/* Simulations */}
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-red-500/20 bg-red-900/5 p-4 space-y-3">
                    <div className="text-xs font-bold text-red-400 uppercase tracking-widest">Simulate Jamming</div>
                    <p className="text-xs text-slate-400">SNR drops {snr}→{Math.max(2, snr-11)}dB. Emergency strategy activates.</p>
                    <button onClick={simulateJamming} disabled={jammingRunning}
                      className="w-full py-2 rounded-lg bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-bold hover:bg-red-500/30 disabled:opacity-50 transition-colors">
                      {jammingRunning ? 'Issuing JAMR receipt…' : '⚠ Simulate Jamming'}
                    </button>
                    {jamming && <div className="space-y-2">
                      <div className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500">Jamming Score</div><div className="font-mono text-xs text-red-400 font-bold">{jamming.jammingScore.toFixed(3)}</div></div>
                      <HashBox label="JAMR Receipt" value={jamming.jamrTag.slice(0, 48) + '…'} c="violet" />
                    </div>}
                  </div>
                  <div className="rounded-xl border border-orange-500/20 bg-orange-900/5 p-4 space-y-3">
                    <div className="text-xs font-bold text-orange-400 uppercase tracking-widest">Anomaly Detection</div>
                    <p className="text-xs text-slate-400">Ratio drops 48% — possible adversarial injection detected.</p>
                    <button onClick={simulateAnomaly} disabled={anomalyRunning}
                      className="w-full py-2 rounded-lg bg-orange-500/20 border border-orange-500/30 text-orange-300 text-xs font-bold hover:bg-orange-500/30 disabled:opacity-50 transition-colors">
                      {anomalyRunning ? 'Running CAMA…' : '🔍 Detect Anomaly'}
                    </button>
                    {anomaly && <div className="space-y-2">
                      <div className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500">Alert Level</div><div className={`font-mono text-xs font-bold ${anomaly.alertLevel === 'CRITICAL' ? 'text-red-400' : anomaly.alertLevel === 'HIGH' ? 'text-orange-400' : 'text-yellow-400'}`}>{anomaly.alertLevel}</div></div>
                      <div className="text-xs text-slate-400">{anomaly.possibleCause}</div>
                    </div>}
                  </div>
                  <div className="rounded-xl border border-slate-600 bg-slate-800/30 p-4 space-y-3">
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-widest">Disconnect Handoff</div>
                    <p className="text-xs text-slate-400">Link lost. Governance chain transitions to offline mode.</p>
                    <button onClick={simulateDisconnect}
                      className="w-full py-2 rounded-lg bg-slate-700 border border-slate-600 text-slate-300 text-xs font-bold hover:bg-slate-600 transition-colors">
                      🔌 Simulate Disconnect
                    </button>
                    {dltg && <div className="space-y-1">
                      <div className="text-xs text-slate-400 font-mono">Epoch {dltg.disconnectedEpochId} declared</div>
                      <div className="text-xs text-slate-500 font-mono truncate">{dltg.reason}</div>
                      <HashBox label="DLTG Receipt" value={dltg.dltgTag.slice(0, 48) + '…'} />
                    </div>}
                  </div>
                </div>

                {/* C3SD Sovereignty */}
                <div className="rounded-2xl border border-violet-500/30 bg-violet-900/5 p-5 space-y-3">
                  <div className="flex items-center gap-2"><Tag c="violet">C3SD-CR</Tag><span className="text-sm font-semibold text-white">C2 Link Sovereignty Declaration</span><span className="ml-auto text-xs text-slate-500">{result.c3sd.ts}</span></div>
                  <div className="grid md:grid-cols-4 gap-2">
                    {Object.entries(result.c3sd.heads).map(([k, v]) => (
                      <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500 font-mono uppercase">{k}</div><div className="text-xs font-mono text-violet-300 truncate">{v.slice(0, 16)}…</div></div>
                    ))}
                  </div>
                  <HashBox label="C3SD Sovereignty Tag (HMAC-SHA-384)" value={result.c3sd.c3sdTag} c="violet" />
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'inventions' && (
          <div className="space-y-6">
            <div><h2 className="text-2xl font-bold mb-2">8 Inventions — FAM-C3 AI-Governed C2 Link Intelligence</h2>
              <p className="text-slate-400">Every invention requires live access to C2 link metrics at the codec layer. Competitors using managed cloud codecs or standard compression libraries have no link-state visibility — these inventions are structurally inaccessible to them.</p></div>
            <div className="grid md:grid-cols-2 gap-5">
              {INVENTIONS.map((inv, i) => (
                <div key={inv.abbrev} className={`rounded-2xl border p-5 ${inv.c === 'cyan' ? 'border-cyan-500/20 bg-cyan-900/5' : 'border-violet-500/20 bg-violet-900/5'}`}>
                  <div className="flex items-start gap-3 mb-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg font-black shrink-0 ${inv.c === 'cyan' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-violet-500/20 text-violet-400'}`}>{i+1}</div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Tag c={inv.c}>{inv.abbrev}</Tag>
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
          </div>
        )}

        {tab === 'regulatory' && (
          <div className="space-y-6">
            <div><h2 className="text-2xl font-bold mb-2">Regulatory Mapping — FAM-C3</h2>
              <p className="text-slate-400">C2 link governance maps directly to military communications standards, real-time safety, and evidence admissibility frameworks.</p></div>
            <div className="grid md:grid-cols-2 gap-6">
              {[
                { fw: "MIL-STD / DoD", c: "cyan", items: [
                  { std: "MIL-STD-188-110D", cov: "LACG + JAMR adapt to link degradation before packet send — compliance with adaptive data rate requirements" },
                  { std: "MIL-STD-3007F", cov: "MTCG mission-tier dispatch + C3SD-CR open architecture sovereignty — interoperable and certifiable" },
                  { std: "MIL-STD-882E Task 202", cov: "JAMR receipts prove adversarial link events — risk analysis artifact for C2 safety cases" },
                  { std: "ACP 142 / JSOP Ch.5", cov: "MTCG FLASH/IMMEDIATE tiers match ACP 142 precedence — governance receipt maps to message precedence" },
                ]},
                { fw: "DO-178C / IEC 61508", c: "violet", items: [
                  { std: "DO-178C §6.4.4.2", cov: "LACG + MTCG bind codec configuration to CRTA receipts — reproducible for avionics certification" },
                  { std: "IEC 61508-3 §7.4.10", cov: "JAMR + CAMA enforce link condition bounds — deviations are receipted safety events" },
                  { std: "IEC 62443-3-3 SR 6.1", cov: "CAMA compression-layer intrusion detection — anomalous ratio = potential attack, receipted" },
                  { std: "IEC 62443-3-3 SR 3.4", cov: "DLTG governance chain continuity — no break in audit trail across connected/disconnected states" },
                ]},
                { fw: "NIST AI RMF / CMMC", c: "cyan", items: [
                  { std: "NIST AI RMF GOVERN 1.1", cov: "C3SD-CR seals all AI C2 decisions per epoch — auditor reconstructs AI behavior from receipts" },
                  { std: "NIST CSF PR.AC-5", cov: "DLTG + CLAS enforce network boundary integrity — every transition receipted" },
                  { std: "CMMC AU.L2-3.3.1", cov: "CLAS per-transmission attestation is the C2 audit log — every transmission individually provable" },
                  { std: "CMMC IR.L2-3.6.1", cov: "CAMA anomaly receipt is the incident detection artifact — admissible for IR reporting" },
                ]},
                { fw: "Evidence / Legal", c: "violet", items: [
                  { std: "FRE 901/902", cov: "JAMR jamming-event receipts are self-authenticating evidence of adversarial link interference" },
                  { std: "FRE 901/902", cov: "DLTG disconnect receipts prove duration and reason — admissible in chain-of-custody disputes" },
                  { std: "EO 14110 §4.2", cov: "C3SD-CR is the per-period AI governance artifact for C2 link intelligence decisions" },
                  { std: "EU AI Act Art. 12", cov: "LACG + MTCG receipt AI decisions before execution — Art. 12 logging requirement satisfied" },
                ]},
              ].map(f => (
                <div key={f.fw} className={`rounded-2xl border p-5 ${f.c === 'cyan' ? 'border-cyan-500/20 bg-cyan-900/5' : 'border-violet-500/20 bg-violet-900/5'}`}>
                  <div className={`text-sm font-bold mb-4 ${f.c === 'cyan' ? 'text-cyan-400' : 'text-violet-400'}`}>{f.fw}</div>
                  <div className="space-y-3">{f.items.map(item => (
                    <div key={item.std}><div className="text-xs font-mono text-slate-400 mb-0.5">{item.std}</div><div className="text-xs text-slate-300 leading-relaxed">{item.cov}</div></div>
                  ))}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'bridge' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold mb-2">Innovation Bridge — C2 Edge Status</h2>
              <p className="text-slate-400">Strict-honesty control panel for project-scoped Edge Nodes. Shows live proof of heartbeat, capabilities, and ledger reporting.</p>
            </div>
            <C2EdgeBridgePanel />
          </div>
        )}
      </div>
    </div>
  );
}
