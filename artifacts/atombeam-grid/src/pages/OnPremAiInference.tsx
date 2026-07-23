import { useState } from "react";
import { Header } from "@/components/Header";
import { PageMeta } from "@/components/PageMeta";
import {
  REGISTERED_MODELS, STATES, runOnPremEpoch, cgdsTransition, muvgValidate,
  fbiaFallback,
  type ConnectivityState, type OnPremEpochResult, type CgdsReceipt, type MuvgReceipt,
} from "@/lib/nucleusOnPremInference";

const INVENTIONS = [
  { abbrev: "OPIG", gp: "GP-#681", pcm: "PCM-DLXVIII", c: "cyan",   title: "On-Prem Inference Gate",                 desc: "AI output cannot be acted upon without a valid opigTag. Input hash, output hash, and model hash all bound in one CRTA receipt before any downstream action executes. Zero cloud dependency at inference time." },
  { abbrev: "MSRG", gp: "GP-#682", pcm: "PCM-DLXIX",   c: "violet", title: "Model State Receipt Gate",               desc: "Model weights hashed (SHA-256) and receipted before each inference call. Any inference attempt with an unreceipted model hash is blocked. Closes the model substitution attack — adversarial weight replacement produces a detectable hash mismatch." },
  { abbrev: "CGDS", gp: "GP-#683", pcm: "PCM-DLXX",    c: "cyan",   title: "Connected/Gap/Disconnected State Machine", desc: "Three-state governance: CONNECTED (full inference), GAP (local inference, last sync age-tracked), DISCONNECTED (deterministic fallback only). Every state transition is a CRTA receipt. The governance chain never breaks — state determines inference route." },
  { abbrev: "FBIA", gp: "GP-#684", pcm: "PCM-DLXXI",   c: "violet", title: "Fallback Inference Architecture",         desc: "When AI inference is unavailable, deterministic rule-based fallback activates — and the activation is receipted. Failure reason, fallback strategy, input, and output all sealed in the CRTA chain. No silent fallbacks in the architecture." },
  { abbrev: "AIDB", gp: "GP-#685", pcm: "PCM-DLXXII",  c: "cyan",   title: "AI Decision Boundary",                   desc: "Governance boundary between AI recommendation and autonomous action. GP-RTOS task executes only after verifying the aidbTag. Below the confidence threshold, human-in-the-loop is required. The executing task cannot skip the boundary without a scheduler violation." },
  { abbrev: "MUVG", gp: "GP-#686", pcm: "PCM-DLXXIII", c: "violet", title: "Model Update Validation Gate",            desc: "Any on-prem model update — weight delta, version bump, quantization change — requires receipted authorization before installation. Unauthorized model updates are blocked at the MSRG gate. Model provenance chain is auditable independently of inference receipts." },
  { abbrev: "LAIR", gp: "GP-#687", pcm: "PCM-DLXXIV",  c: "cyan",   title: "Local AI Inference Receipt Chain",        desc: "Complete chain of OPIG receipts across an operating period. A single period-head proves the entire operating period — receipt count, connectivity states, time range all sealed. Regulatory review requires reading one hash, not reconstructing every inference." },
  { abbrev: "OPSD", gp: "GP-#688", pcm: "PCM-DLXXV",   c: "violet", title: "On-Prem AI Inference Sovereignty Declaration", desc: "Seals all 7 FAM-OP receipt heads into one sovereignty artifact per period. Legal proof on-prem AI operated within governed bounds — without cloud dependency — throughout the period. Third-party verifiable with standard WebCrypto." },
  { abbrev: "AIML", gp: "GP-#694", pcm: "PCM-DLXXXI",  c: "cyan",   title: "AI Model Lineage Chain", desc: "The model's complete lineage — base model hash, fine-tuning delta, quantization params, training corpus hash prefix — is sealed in a CRTA chain before the first inference runs. Every model update chains prevAimlHead → nextAimlTag. 'The AI was a different version' is no longer an admissible defense — the lineage chain proves it was not." },
];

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

type Tab = 'demo' | 'inventions' | 'regulatory';

export default function OnPremAiInference() {
  const [tab, setTab] = useState<Tab>('demo');
  const [connState, setConnState] = useState<ConnectivityState>('CONNECTED');
  const [modelIdx, setModelIdx] = useState(0);
  const [inputText, setInputText] = useState("Payload: CMMC Level 2 telemetry batch — 847 structured JSON records, sensor type LIDAR, mission ISR-ALPHA-7, epoch 3. Classify payload entropy and select optimal compression parameters.");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<OnPremEpochResult | null>(null);

  const [transRunning, setTransRunning] = useState(false);
  const [transition, setTransition] = useState<CgdsReceipt | null>(null);
  const [nextState, setNextState] = useState<ConnectivityState>('GAP');

  const [updateRunning, setUpdateRunning] = useState(false);
  const [updateResult, setUpdateResult] = useState<MuvgReceipt | null>(null);

  async function runEpoch() {
    setRunning(true); setResult(null);
    try { setResult(await runOnPremEpoch(inputText, connState, modelIdx, 1)); }
    finally { setRunning(false); }
  }

  async function runTransition() {
    setTransRunning(true);
    try {
      const reasons: Record<string, string> = {
        'CONNECTED→GAP': 'cloud-sync endpoint unreachable: timeout 5000ms',
        'GAP→DISCONNECTED': 'local model age exceeded threshold: 72h without sync',
        'DISCONNECTED→GAP': 'partial connectivity restored: local inference available',
        'GAP→CONNECTED': 'full connectivity restored: cloud sync successful',
        'CONNECTED→DISCONNECTED': 'network interface down: hardware fault',
        'DISCONNECTED→CONNECTED': 'full connectivity restored after maintenance',
      };
      const r = await cgdsTransition(connState, nextState, reasons[`${connState}→${nextState}`] || 'manual override', 0, result?.msrg.msrgTag || '');
      setTransition(r);
      setConnState(nextState);
    } finally { setTransRunning(false); }
  }

  async function runModelUpdate() {
    setUpdateRunning(true);
    try {
      const prev = REGISTERED_MODELS[modelIdx]!;
      const newIdx = (modelIdx + 1) % REGISTERED_MODELS.length;
      const next = { ...REGISTERED_MODELS[newIdx]!, version: prev.version.replace(/\d+$/, v => String(+v + 1)) };
      const r = await muvgValidate(prev, next, 'authorized-ota-sync-v1', result?.opig.opigTag || '');
      setUpdateResult(r);
      setModelIdx(newIdx);
    } finally { setUpdateRunning(false); }
  }

  const stateColor: Record<ConnectivityState, string> = {
    CONNECTED: 'border-green-500/30 bg-green-900/10 text-green-400',
    GAP: 'border-yellow-500/30 bg-yellow-900/10 text-yellow-400',
    DISCONNECTED: 'border-red-500/30 bg-red-900/10 text-red-400',
  };

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white">
      <PageMeta
        title="On-Prem AI Inference Governance — FAM-OP | Guardian Posse Nucleus"
        description="AI Governer inference runs on-prem without cloud connectivity. Model weights hashed before every call. Fallbacks are governance events. 8 inventions: OPIG, MSRG, CGDS, FBIA, AIDB, MUVG, LAIR, OPSD-CR. GP-#681–#688."
        canonical="https://kojie.works/guardianposse-grid/on-prem-ai-inference"
        keywords="on-premises AI inference, model state receipt, disconnected AI governance, OPIG MSRG CGDS FBIA AIDB MUVG, FAM-OP, air-gap AI"
      />
      <Header />

      <div className="border-b border-slate-800 bg-[#080c18]">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
            <span>AI GOVERNER</span><span className="text-slate-700">→</span>
            <span>ON-PREM DEPLOY</span><span className="text-slate-700">→</span>
            <span className="text-cyan-400">ON-PREM AI INFERENCE</span>
          </div>
          <div className="flex gap-2"><Tag>FAM-OP</Tag><Tag>GP-#681–#688</Tag><Tag c="violet">PCM-DLXVIII–DLXXV</Tag></div>
        </div>
      </div>

      {/* Hero */}
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="flex flex-wrap gap-2 mb-5">
          <Tag>9 inventions</Tag><Tag>GP-#681–#694</Tag><Tag c="violet">PCM-DLXVIII–DLXXXI</Tag>
          <Tag c="violet">No cloud dependency at inference time</Tag>
        </div>
        <h1 className="text-5xl md:text-6xl font-black mb-4 leading-tight">
          <span className="text-cyan-400">On-Prem AI.</span><br />
          <span className="text-white">Every Decision Receipted.</span>
        </h1>
        <p className="text-violet-300 text-xl font-medium mb-5">Model weights hashed before every call. Fallbacks are governance events. Disconnected mode keeps the chain.</p>
        <p className="text-slate-300 text-lg max-w-3xl leading-relaxed mb-8">
          <strong className="text-white">FAM-OP</strong> governs the AI inference engine on-prem — no cloud call needed at runtime.
          The{" "}<span className="text-cyan-400 font-semibold">model weights are hashed and receipted before each inference</span>.
          Every connectivity state transition is a CRTA receipt. When the AI goes offline, a deterministic fallback activates —
          and the fallback activation is itself a governance event. The governance chain never breaks.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl">
          {[
            { val: "Zero", sub: "cloud calls required at inference time", c: "cyan" },
            { val: "MSRG", sub: "blocks model substitution attacks", c: "violet" },
            { val: "3-State", sub: "connected/gap/disconnected chain", c: "cyan" },
            { val: "OPSD-CR", sub: "legal proof for full operating period", c: "violet" },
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
          {(['demo', 'inventions', 'regulatory'] as Tab[]).map((t, i) => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-4 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-cyan-400 text-cyan-400' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
              {['① On-Prem Demo', '② 8 Inventions', '③ Regulatory'][i]}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-12">

        {tab === 'demo' && (
          <div className="space-y-8">
            {/* Controls */}
            <div className="rounded-2xl border border-slate-700 bg-slate-800/30 p-6 space-y-5">
              <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest">On-Prem Inference Configuration</div>

              {/* Connectivity state */}
              <div>
                <div className="text-xs text-slate-400 mb-2 uppercase tracking-widest">Connectivity State</div>
                <div className="grid grid-cols-3 gap-3">
                  {(Object.keys(STATES) as ConnectivityState[]).map(s => (
                    <button key={s} onClick={() => setConnState(s)}
                      className={`rounded-xl border p-3 text-left transition-colors ${connState === s ? stateColor[s] : 'border-slate-700 text-slate-500 hover:border-slate-500'}`}>
                      <div className="font-bold text-sm mb-1">{STATES[s].label}</div>
                      <div className="text-xs opacity-80">{STATES[s].inferenceRoute}</div>
                    </button>
                  ))}
                </div>
                <div className="mt-2 text-xs text-slate-500 font-mono">{STATES[connState].description}</div>
              </div>

              {/* Model selector */}
              <div>
                <div className="text-xs text-slate-400 mb-2 uppercase tracking-widest">Active Model (MSRG-gated)</div>
                <div className="flex gap-2 flex-wrap">
                  {REGISTERED_MODELS.map((m, i) => (
                    <button key={m.modelId} onClick={() => setModelIdx(i)}
                      className={`px-3 py-2 rounded-lg border text-xs transition-colors ${modelIdx === i ? 'border-cyan-500/40 bg-cyan-900/10 text-cyan-300' : 'border-slate-700 text-slate-400 hover:border-slate-500'}`}>
                      <div className="font-mono font-bold">{m.modelId}</div>
                      <div className="text-slate-500">{m.version} · {m.quantization}</div>
                    </button>
                  ))}
                </div>
              </div>

              <textarea className="w-full rounded-lg border border-slate-600 bg-slate-900 text-sm text-slate-300 p-3 font-mono h-20 resize-none focus:outline-none focus:border-cyan-500/60"
                value={inputText} onChange={e => setInputText(e.target.value)} />

              <button onClick={runEpoch} disabled={running}
                className="px-8 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-sm disabled:opacity-50 transition-colors">
                {running ? '⚡ Running on-prem inference…' : '⚡ Run On-Prem Inference'}
              </button>
            </div>

            {result && (
              <div className="space-y-5">
                {result.usedFallback && (
                  <div className="rounded-xl border border-yellow-500/30 bg-yellow-900/10 p-4">
                    <div className="flex items-center gap-2 mb-1"><Tag c="violet">FBIA</Tag><span className="text-sm font-bold text-yellow-400">Fallback Inference Activated</span></div>
                    <p className="text-xs text-slate-400">CGDS state is DISCONNECTED — AI inference suspended. Deterministic static lookup table active. Fallback activation is receipted in the chain.</p>
                  </div>
                )}

                {/* MSRG + OPIG */}
                <div className="grid md:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-violet-500/20 bg-violet-900/5 p-5 space-y-3">
                    <div className="flex items-center gap-2"><Tag c="violet">MSRG</Tag><span className="text-sm font-semibold text-white">Model State Receipt</span><span className="ml-auto text-xs text-slate-500">{result.msrg.latencyUs}μs</span></div>
                    <div className="grid grid-cols-2 gap-2">
                      {[['Model ID', result.msrg.modelId], ['Version', result.msrg.modelVersion], ['Integrity', result.msrg.passed ? 'PASSED ✓' : 'FAILED ✗'], ['Model Hash', result.msrg.modelHash]].map(([k,v]) => (
                        <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500">{k}</div><div className={`font-mono text-xs font-bold truncate ${v === 'PASSED ✓' ? 'text-green-400' : 'text-violet-300'}`}>{v}</div></div>
                      ))}
                    </div>
                    <HashBox label="MSRG CRTA Tag" value={result.msrg.msrgTag} c="violet" />
                  </div>
                  <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-5 space-y-3">
                    <div className="flex items-center gap-2"><Tag>OPIG</Tag><span className="text-sm font-semibold text-white">On-Prem Inference Gate</span></div>
                    <div className="rounded-lg bg-slate-900/50 border border-slate-700 p-3">
                      <div className="text-xs text-slate-500 mb-1 font-mono">AI RECOMMENDATION</div>
                      <div className="text-xs text-cyan-300 font-mono leading-relaxed">{result.opig.recommendation}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[['Confidence', `${(result.opig.confidence * 100).toFixed(0)}%`], ['Latency', `${result.opig.inferenceLatencyMs.toFixed(2)}ms`], ['Seq No', String(result.opig.seqNo)], ['Input Hash', result.opig.inputHash]].map(([k,v]) => (
                        <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500">{k}</div><div className="font-mono text-xs text-cyan-300 font-bold truncate">{v}</div></div>
                      ))}
                    </div>
                    <HashBox label="OPIG CRTA Tag" value={result.opig.opigTag} />
                  </div>
                </div>

                {/* AIDB */}
                <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-5 space-y-3">
                  <div className="flex items-center gap-2"><Tag>AIDB</Tag><span className="text-sm font-semibold text-white">AI Decision Boundary</span></div>
                  <div className="flex items-center gap-4">
                    <div className={`px-4 py-2 rounded-xl border text-sm font-black ${result.aidb.actionGate === 'AUTONOMOUS' ? 'border-green-500/30 bg-green-900/10 text-green-400' : 'border-orange-500/30 bg-orange-900/10 text-orange-400'}`}>
                      {result.aidb.actionGate === 'AUTONOMOUS' ? '✓ AUTONOMOUS — confidence above threshold' : '⚠ HUMAN_REQUIRED — confidence below threshold'}
                    </div>
                    <div className="text-xs text-slate-400">Threshold: {(result.aidb.confidenceThreshold * 100).toFixed(0)}% · Task: {result.aidb.executingTaskId}</div>
                  </div>
                  <HashBox label="AIDB CRTA Tag" value={result.aidb.aidbTag} />
                </div>

                {/* OPSD */}
                <div className="rounded-2xl border border-violet-500/30 bg-violet-900/5 p-5 space-y-3">
                  <div className="flex items-center gap-2"><Tag c="violet">OPSD-CR</Tag><span className="text-sm font-semibold text-white">On-Prem AI Sovereignty Declaration</span><span className="ml-auto text-xs text-slate-500">{result.opsd.ts}</span></div>
                  <div className="grid md:grid-cols-3 gap-2">
                    {Object.entries(result.opsd.heads).map(([k, v]) => (
                      <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2"><div className="text-xs text-slate-500 font-mono uppercase">{k}</div><div className="text-xs font-mono text-violet-300 truncate">{v.slice(0, 20)}…</div></div>
                    ))}
                  </div>
                  <HashBox label="OPSD Sovereignty Tag (HMAC-SHA-384)" value={result.opsd.opsdTag} c="violet" />
                </div>

                {/* Transition + Model Update */}
                <div className="grid md:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-slate-700 bg-slate-800/20 p-5 space-y-3">
                    <Tag>CGDS</Tag>
                    <div className="text-sm font-semibold text-white">Connectivity State Transition</div>
                    <div className="flex gap-2 items-center text-sm">
                      <span className={`px-2 py-1 rounded text-xs font-bold border ${stateColor[connState]}`}>{connState}</span>
                      <span className="text-slate-500">→</span>
                      <select value={nextState} onChange={e => setNextState(e.target.value as ConnectivityState)}
                        className="px-3 py-1.5 rounded bg-slate-800 border border-slate-600 text-slate-300 text-xs font-mono">
                        {(Object.keys(STATES) as ConnectivityState[]).filter(s => s !== connState).map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <button onClick={runTransition} disabled={transRunning}
                      className="w-full py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs font-bold hover:bg-cyan-500/20 disabled:opacity-50 transition-colors">
                      {transRunning ? 'Issuing CGDS receipt…' : 'Issue CGDS Transition Receipt'}
                    </button>
                    {transition && <HashBox label="CGDS CRTA Tag" value={transition.cgdsTag.slice(0, 64) + '…'} />}
                  </div>
                  <div className="rounded-2xl border border-slate-700 bg-slate-800/20 p-5 space-y-3">
                    <Tag c="violet">MUVG</Tag>
                    <div className="text-sm font-semibold text-white">Model Update Validation</div>
                    <p className="text-xs text-slate-400">Simulate an authorized model update — new version requires MUVG receipt before it can execute.</p>
                    <button onClick={runModelUpdate} disabled={updateRunning}
                      className="w-full py-2 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-300 text-xs font-bold hover:bg-violet-500/20 disabled:opacity-50 transition-colors">
                      {updateRunning ? 'Validating model update…' : '↑ Simulate Model Update'}
                    </button>
                    {updateResult && (
                      <div className="space-y-2">
                        <div className="text-xs text-slate-400 font-mono">{updateResult.deltaDescription}</div>
                        <HashBox label="MUVG CRTA Tag" value={updateResult.muvgTag.slice(0, 64) + '…'} c="violet" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'inventions' && (
          <div className="space-y-6">
            <div><h2 className="text-2xl font-bold mb-2">8 Inventions — FAM-OP On-Prem AI Inference Governance</h2>
              <p className="text-slate-400">All 8 require owning the full inference stack on-prem. Competitors using cloud AI APIs (OpenAI, Anthropic, Google Vertex) cannot implement OPIG (no local model), MSRG (no weight access), CGDS (no offline mode), or FBIA (no visible fallback path).</p></div>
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

            {/* Cloud AI vs On-Prem */}
            <div className="rounded-2xl border border-slate-700 bg-slate-800/20 p-6">
              <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest mb-4">Why Cloud AI APIs Cannot Implement These</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-700">
                    <th className="text-left py-2 px-3 text-xs text-slate-500 font-mono uppercase">Invention</th>
                    <th className="text-left py-2 px-3 text-xs text-slate-500 font-mono uppercase">Requires</th>
                    <th className="text-left py-2 px-3 text-xs text-slate-500 font-mono uppercase">Cloud AI (OpenAI/Vertex)</th>
                    <th className="text-left py-2 px-3 text-xs text-slate-500 font-mono uppercase">FAM-OP On-Prem</th>
                  </tr></thead>
                  <tbody>
                    {[
                      { inv: "OPIG", req: "Local model access + CRTA receipt before action", them: "API call — no local model, no receipt", us: "On-prem inference gated by opigTag before any action" },
                      { inv: "MSRG", req: "Access to weight tensor for hashing", them: "Model weights opaque — cloud managed", us: "SHA-256 of weights receipted before every call" },
                      { inv: "CGDS", req: "Three-state offline governance", them: "Offline = broken — no fallback chain", us: "Disconnected mode with FBIA fallback + chain continuity" },
                      { inv: "FBIA", req: "Visible fallback path, receipted", them: "Fallback is a 500 error — no receipt", us: "Deterministic fallback receipted with failure reason" },
                      { inv: "AIDB", req: "GP-RTOS task boundary enforcement", them: "No task boundary — AI output is direct API response", us: "Action requires aidbTag + RTOS task verification" },
                      { inv: "MUVG", req: "Local model update with weight hash verification", them: "Model updates managed by cloud provider — invisible", us: "Every weight change receipted — unauthorized blocked" },
                    ].map(r => (
                      <tr key={r.inv} className="border-b border-slate-800">
                        <td className="py-3 px-3"><Tag>{r.inv}</Tag></td>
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

        {tab === 'regulatory' && (
          <div className="space-y-6">
            <div><h2 className="text-2xl font-bold mb-2">Regulatory Mapping — FAM-OP</h2>
              <p className="text-slate-400">On-prem AI inference governance maps directly to AI risk management, DoD AI adoption requirements, and data sovereignty frameworks.</p></div>
            <div className="grid md:grid-cols-2 gap-6">
              {[
                { fw: "EO 14110 / NIST AI RMF", c: "cyan", items: [
                  { std: "EO 14110 §4.2", cov: "OPSD-CR is the on-prem AI governance artifact — chain of custody for every AI decision during the operating period" },
                  { std: "NIST AI RMF GOVERN 1.1", cov: "AIDB + OPIG enforce AI decision accountability — action provably derived from receipted inference" },
                  { std: "NIST AI RMF Measure 2.5", cov: "MSRG + LAIR measure model integrity per-inference — weight integrity tracked across operating period" },
                  { std: "NIST AI RMF Manage 4.1", cov: "FBIA + CGDS manage AI unavailability — receipted fallback with full audit of degraded-mode operation" },
                ]},
                { fw: "EU AI Act", c: "violet", items: [
                  { std: "Art. 9 — Risk Management", cov: "CGDS three-state machine satisfies risk management continuity — governance chain never breaks" },
                  { std: "Art. 12 — Record-Keeping", cov: "OPIG + LAIR provide record of every AI inference call with input/output binding — Art. 12 satisfied" },
                  { std: "Art. 13 — Transparency", cov: "OPSD-CR is self-contained and third-party verifiable — transparency without exposing model weights" },
                  { std: "Art. 14 — Human Oversight", cov: "AIDB confidence gate enforces human-in-loop below threshold — human oversight is a CRTA receipt" },
                ]},
                { fw: "ISO/IEC 42001:2023", c: "cyan", items: [
                  { std: "§8.4 — AI Risk Treatment", cov: "MSRG model substitution gate + MUVG update validation are the primary AI risk treatment artifacts" },
                  { std: "§9.3 — Performance Evaluation", cov: "LAIR period chain is the AI performance audit artifact — receipt count and state history in one hash" },
                  { std: "§10.2 — Continual Improvement", cov: "MUVG receipts prove improvement path — every model update authorized and traceable" },
                  { std: "§6.1 — Risk Assessment", cov: "FBIA fallback rate from LAIR chain quantifies AI reliability — receipted evidence, not estimates" },
                ]},
                { fw: "CMMC / MIL-STD", c: "violet", items: [
                  { std: "CMMC CM.L2-3.4.3", cov: "MUVG model update governance = software change management requirement satisfied at inference layer" },
                  { std: "CMMC AU.L2-3.3.1", cov: "OPIG + LAIR is the AI audit log — every inference call with input hash, output hash, model version" },
                  { std: "MIL-STD-3007F", cov: "FAM-OP on-prem stack is cloud-independent — satisfies DoD data sovereignty requirements for classified environments" },
                  { std: "CMMC SC.L2-3.13.9", cov: "CGDS DISCONNECTED state governance satisfies network connection controls for air-gapped systems" },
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
      </div>
    </div>
  );
}
