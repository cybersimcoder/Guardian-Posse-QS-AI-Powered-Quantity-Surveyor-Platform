import { useState } from "react";
import { Header } from "@/components/Header";
import { PageMeta } from "@/components/PageMeta";
import {
  runGovernedEvidenceChain,
  type GovernedEvidenceResult, type MediaClass,
} from "@/lib/nucleusGovernedEvidence";

const INVENTIONS = [
  {
    abbrev: "VGSC", gp: "GP-#689", pcm: "PCM-DLXXVI", c: "cyan",
    title: "VeriGate Sensor-to-Chain",
    why: "Closes the pre-capture attack window",
    desc: "The governance chain starts at the GP-RTOS sensor capture task — not at post-processing. vgscTag is issued at the RTOS monotonic tick count at the moment of capture. An adversary who swaps video BEFORE VeriGate sees it cannot produce a valid vgscTag. First chain receipt is the root of all downstream evidence.",
  },
  {
    abbrev: "AECC", gp: "GP-#690", pcm: "PCM-DLXXVII", c: "violet",
    title: "AI Evidence Classification Chain",
    why: "Verification rigor is AI-determined, not manually set",
    desc: "The AI Governer classifies incoming media — bodycam, courtroom, ISR, surveillance, structural — before VeriGate sets verification parameters. The classification receipt is issued before parameters are applied. An auditor can prove what thresholds were in effect and that they were AI-determined from content analysis.",
  },
  {
    abbrev: "VRTG", gp: "GP-#691", pcm: "PCM-DLXXVIII", c: "cyan",
    title: "VeriGate Real-Time Frame Guard",
    why: "Proves WHEN verification happened, not just what was verified",
    desc: "Frame verification runs as a GP-RTOS task with a receipted deadline. vrtgTag seals: frame ID, RTOS task priority, deadline, actual duration, pHash value, Hamming delta. A VRTG_MISS receipt fires if the task overruns its deadline — potential flooding attack. Creates a forensic timeline of verification, not just a verification log.",
  },
  {
    abbrev: "ACAS", gp: "GP-#692", pcm: "PCM-DLXXIX", c: "violet",
    title: "AI Chain Anomaly Sentinel",
    why: "Chain attacks produce court-ready evidence autonomously",
    desc: "The AI Governer monitors the VeriGate chain for pHash drift, chain gaps, Merkle root divergence, and timing anomalies. When anomaly score exceeds threshold, ACAS automatically generates a Nucleus legal brief and seals its hash into acasTag. The brief is generated before a human is notified — preserving the exact chain state at detection moment.",
  },
  {
    abbrev: "NGEV", gp: "GP-#693", pcm: "PCM-DLXXX", c: "cyan",
    title: "Nucleus Governed Evidence Vault",
    why: "One compromised layer cannot produce valid evidence",
    desc: "Evidence validity requires receipts from all four governance layers: VeriGate chain head, RTOS task receipt, AI classification receipt, ACAS sentinel state. ngevTag = HMAC of all four heads. If any single layer is forged or bypassed, the vault seal is invalid. One hash commits the entire chain for court submission under FRE 901/902.",
  },
  {
    abbrev: "VGMT", gp: "GP-#696", pcm: "PCM-DLXXXIII", c: "violet",
    title: "VeriGate Multi-Node Dissent Receipt",
    why: "Disagreement between VeriGate nodes is irrefutably sealed — not suppressed",
    desc: "When two VeriGate nodes independently evaluate the same payload and reach different verdicts, both are receipted. The minority verdict is preserved in the chain — not discarded. Consensus uses the higher-confidence result; the dissent creates an adversarial audit trail. An adversary who compromises one VeriGate node to produce a favorable verdict cannot suppress the other node's receipt — the dissent is already sealed. A security liability becomes a security property.",
  },
  {
    abbrev: "NLCR", gp: "GP-#697", pcm: "PCM-DLXXXIV", c: "cyan",
    title: "Nucleus Legal Chain Recovery",
    why: "FRCP Rule 37 compliant gap recovery — cryptographic, not paper",
    desc: "When the evidence chain has a gap, the recovery is itself a governance event. A named authority signs an NLCR receipt sealing the gap window (gapStart, gapEnd, reason) alongside the recovery response. The gap is not hidden — it is cryptographically documented. FRCP Rule 37 allows chain recovery when properly documented; NLCR makes 'properly documented' mean receipted by a registered authority. Unauthorized chain recovery produces no valid nlcrTag.",
  },
  {
    abbrev: "CHWR", gp: "GP-#716", pcm: "PCM-DCIII", c: "violet",
    title: "Chain Head Witness Receipt",
    why: "Distributed fork detection without a central log",
    desc: "In multi-node VeriGate deployments, two nodes independently maintaining separate chains have no mechanism to prove agreement — or divergence — without a central authority. CHWR enables mutual witnessing: node A seals node B's current chain head alongside its own, and vice versa. chwrTag = HMAC(chwrKey, {nodeId, witnessNodeId, selfHead, witnessHead, witnessTimestamp, prevTag}). A divergence is detectable from chwrTag mismatch across reciprocal receipts. No shared secret, no central log needed. Two nodes witnessing each other is sufficient for distributed fork detection.",
  },
  {
    abbrev: "VGCP", gp: "GP-#718", pcm: "PCM-DCV", c: "cyan",
    title: "VeriGate Cross-Protocol Bridge Receipt",
    why: "Protocol translation is an unreceipted attack surface",
    desc: "When a governed payload crosses a protocol boundary — MQTT to gRPC, WebSocket to REST, UDP to TCP — the source-protocol receipt has no cryptographic relationship to the destination-protocol payload. A man-in-the-middle at the gateway can substitute the payload without invalidating either receipt. VGCP seals the translation event: vgcpTag = HMAC(vgcpKey, {sourceProtocol, destProtocol, payloadHash, translatorId, translationTimestamp, sourceReceiptHead, prevTag}). Source and destination receipts are bound through vgcpTag. Cross-protocol transit is a receipted governance event — not an unauditied handoff.",
  },
];

const MEDIA_CLASS_COLORS: Record<MediaClass, string> = {
  courtroom:    'text-purple-400 bg-purple-500/10 border-purple-500/30',
  bodycam:      'text-blue-400 bg-blue-500/10 border-blue-500/30',
  structural:   'text-orange-400 bg-orange-500/10 border-orange-500/30',
  isr:          'text-cyan-400 bg-cyan-500/10 border-cyan-500/30',
  surveillance: 'text-slate-400 bg-slate-700 border-slate-600',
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

function Step({ n, label, abbrev, active, done, c = 'cyan' }: { n: number; label: string; abbrev: string; active: boolean; done: boolean; c?: string }) {
  const ring = done ? (c === 'cyan' ? 'border-cyan-500 bg-cyan-500/10' : 'border-violet-500 bg-violet-500/10') : active ? 'border-yellow-400 bg-yellow-400/5 animate-pulse' : 'border-slate-700 bg-slate-800/30';
  const numCls = done ? (c === 'cyan' ? 'bg-cyan-500 text-black' : 'bg-violet-500 text-white') : active ? 'bg-yellow-400 text-black' : 'bg-slate-700 text-slate-400';
  return (
    <div className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition-all ${ring}`}>
      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${numCls}`}>{done ? '✓' : n}</div>
      <div>
        <div className={`text-xs font-mono font-bold ${done ? (c === 'cyan' ? 'text-cyan-400' : 'text-violet-400') : active ? 'text-yellow-300' : 'text-slate-500'}`}>{abbrev}</div>
        <div className="text-xs text-slate-400">{label}</div>
      </div>
    </div>
  );
}

type Tab = 'demo' | 'inventions' | 'evidence-law';

const SAMPLE_PAYLOADS = [
  { label: "Bodycam footage batch", text: "OFFICER-BODYCAM-UNIT-447: Frame sequence 001-120 @ 30fps. Location: 38.8951N 77.0364W. Officer ID: BPD-7734. Incident: 2026-07-23T14:30:00Z. Frame metadata: ISO 800, 1080p, H.264. Chain-of-custody tag: COC-2026-447-001." },
  { label: "Courtroom recording", text: "COURTROOM-A-RECORDER: USDC Eastern District of Virginia. Case No. 1:26-cv-0441. Presiding: Hon. R. Whitfield. Session: 2026-07-23 09:00 AM. Proceeding: Motion in limine. Witness: Dr. Anaya Kofi, AI Systems Expert. Frame seq: 0480-0960. Certified court reporter present." },
  { label: "ISR drone feed", text: "ISR-PLATFORM-RAVEN-7: Grid 38.52N 77.04W. Mission ID: ISR-ALPHA-07. Altitude: 1200ft AGL. Sensor: EO/IR FLIR. Frame seq: 4401-4480. Compression: H.265 CRF-28. Target tracks: 3 vehicles GRID-ALPHA. DTG: 231400ZJUL26. Classification: UNCLASSIFIED//FOUO." },
  { label: "Infrastructure inspection", text: "STRUCTURAL-SENSOR-NODE-12: Bridge inspection data. Asset: I-495 Capital Beltway, Span 7. Camera: 4K thermal+RGB. Frame batch: 2201-2280. Defect classifier active. Crack width threshold: 0.2mm. Corrosion detection: enabled. Inspector: PE-44701 certified. Report ID: INSP-2026-0723-12." },
];

export default function GovernedEvidenceChain() {
  const [tab, setTab] = useState<Tab>('demo');
  const [sensorId, setSensorId] = useState('sensor-vgsc-alpha-001');
  const [frameId, setFrameId] = useState(1);
  const [payload, setPayload] = useState(SAMPLE_PAYLOADS[0]!.text);
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<GovernedEvidenceResult | null>(null);

  async function runChain() {
    setRunning(true); setResult(null); setStep(0);
    const steps = [1, 2, 3, 4, 5];
    const delays = [300, 280, 320, 340, 290];
    for (let i = 0; i < steps.length - 1; i++) {
      setStep(i + 1);
      await new Promise(r => setTimeout(r, delays[i]));
    }
    try {
      const r = await runGovernedEvidenceChain(sensorId, payload, frameId);
      setStep(5);
      await new Promise(r => setTimeout(r, 200));
      setResult(r);
      setStep(6);
    } finally { setRunning(false); }
  }

  const stepDefs = [
    { n: 1, label: 'Sensor capture → RTOS tick', abbrev: 'VGSC', c: 'cyan' as const },
    { n: 2, label: 'AI classifies media type', abbrev: 'AECC', c: 'violet' as const },
    { n: 3, label: 'Frame verification + deadline', abbrev: 'VRTG', c: 'cyan' as const },
    { n: 4, label: 'AI chain anomaly sentinel', abbrev: 'ACAS', c: 'violet' as const },
    { n: 5, label: 'N-of-4 evidence vault seal', abbrev: 'NGEV', c: 'cyan' as const },
  ];

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white">
      <PageMeta
        title="Governed Evidence Chain — FAM-GE | Guardian Posse Nucleus"
        description="VeriGate × Nucleus × GP-RTOS × AI Governer unified into one sensor-to-courtroom chain. Nine inventions: VGSC, AECC, VRTG, ACAS, NGEV, VGMT, NLCR, CHWR, VGCP. GP-#689–#718, PCM-DLXXVI–DCV. FRE 901/902 self-authenticating evidence."
        canonical="https://kojie.works/guardianposse-grid/governed-evidence-chain"
        keywords="governed evidence chain, VeriGate RTOS, AI evidence classification, sensor to courtroom, FRE 901 902 evidence, chain of custody AI, VGSC AECC VRTG ACAS NGEV, FAM-GE"
      />
      <Header />

      <div className="border-b border-slate-800 bg-[#080c18]">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
            <span>VERIGATE</span><span className="text-slate-700">×</span>
            <span>NUCLEUS</span><span className="text-slate-700">×</span>
            <span>GP-RTOS</span><span className="text-slate-700">×</span>
            <span className="text-cyan-400">AI GOVERNER</span>
          </div>
          <div className="flex gap-2"><Tag>FAM-GE</Tag><Tag>GP-#689–#693</Tag><Tag c="violet">PCM-DLXXVI–DLXXX</Tag></div>
        </div>
      </div>

      {/* Hero */}
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="flex flex-wrap gap-2 mb-5">
          <Tag>9 inventions</Tag><Tag>GP-#689–#718</Tag><Tag c="violet">PCM-DLXXVI–DCV</Tag>
          <Tag c="violet">FRE 901/902 self-authenticating</Tag>
        </div>
        <h1 className="text-5xl md:text-7xl font-black mb-4 leading-tight">
          <span className="text-cyan-400">Sensor to Courtroom.</span><br />
          <span className="text-white">One Unbroken Chain.</span>
        </h1>
        <p className="text-violet-300 text-xl font-medium mb-5">Five governance receipts. Zero trust gaps. No pre-capture window.</p>
        <p className="text-slate-300 text-lg max-w-3xl leading-relaxed mb-8">
          <strong className="text-white">FAM-GE</strong> is the four-way intersection no one has closed.
          VeriGate verifies integrity. GP-RTOS proves timing. AI Governer determines verification rigor from content.
          Nucleus produces the legal artifact. The chain starts{" "}
          <span className="text-cyan-400 font-semibold">at the sensor capture task</span> — before any human touches the data —
          and ends as a self-authenticating evidence vault under FRE 901/902.
          A compromised VeriGate chain, a manipulated RTOS clock, or a bypassed AI classifier
          each independently invalidates the vault seal.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl">
          {[
            { val: "VGSC", sub: "pre-capture window closed at RTOS tick", c: "cyan" },
            { val: "AECC", sub: "AI determines verification rigor", c: "violet" },
            { val: "ACAS", sub: "auto-generates legal brief on attack", c: "cyan" },
            { val: "4-of-4", sub: "governance layers required for valid evidence", c: "violet" },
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
          {(['demo', 'inventions', 'evidence-law'] as Tab[]).map((t, i) => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-4 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-cyan-400 text-cyan-400' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
              {['① Live Evidence Chain', '② 5 Inventions', '③ Evidence Law'][i]}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-12">

        {tab === 'demo' && (
          <div className="space-y-8">
            {/* Controls */}
            <div className="rounded-2xl border border-slate-700 bg-slate-800/30 p-6 space-y-5">
              <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest">Evidence Chain Configuration</div>

              {/* Sample payloads */}
              <div>
                <div className="text-xs text-slate-400 mb-2">Sample Media Scenarios</div>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_PAYLOADS.map((s, i) => (
                    <button key={i} onClick={() => setPayload(s.text)}
                      className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${payload === s.text ? 'border-cyan-500/40 text-cyan-300 bg-cyan-900/10' : 'border-slate-700 text-slate-400 hover:border-slate-500'}`}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Sensor ID</label>
                  <input value={sensorId} onChange={e => setSensorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-600 bg-slate-900 text-sm text-slate-300 px-3 py-2 font-mono focus:outline-none focus:border-cyan-500/60" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Frame ID</label>
                  <input type="number" value={frameId} onChange={e => setFrameId(+e.target.value)} min={1} max={9999}
                    className="w-full rounded-lg border border-slate-600 bg-slate-900 text-sm text-slate-300 px-3 py-2 font-mono focus:outline-none focus:border-cyan-500/60" />
                </div>
              </div>

              <textarea className="w-full rounded-lg border border-slate-600 bg-slate-900 text-sm text-slate-300 p-3 font-mono h-20 resize-none focus:outline-none focus:border-cyan-500/60"
                value={payload} onChange={e => setPayload(e.target.value)} />

              <button onClick={runChain} disabled={running}
                className="px-8 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-sm disabled:opacity-50 transition-colors">
                {running ? '⚡ Building evidence chain…' : '⚡ Run Full Evidence Chain'}
              </button>
            </div>

            {/* Pipeline progress */}
            {(running || result) && (
              <div className="rounded-2xl border border-slate-700 bg-slate-800/20 p-6 space-y-3">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-4">Chain Pipeline</div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  {stepDefs.map(s => (
                    <Step key={s.abbrev} {...s} active={step === s.n && running} done={step > s.n || (!running && step >= s.n)} />
                  ))}
                </div>
              </div>
            )}

            {result && (
              <div className="space-y-5">

                {/* VGSC */}
                <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-cyan-500 text-black flex items-center justify-center text-xs font-black">1</div>
                    <Tag>VGSC</Tag>
                    <span className="text-sm font-semibold text-white">VeriGate Sensor-to-Chain</span>
                    <span className="ml-auto text-xs text-green-400 font-mono">CHAIN ROOT ✓</span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {[
                      ['Sensor ID', result.vgsc.sensorId],
                      ['RTOS Tick', result.vgsc.rtosTickCount.toLocaleString()],
                      ['Capture Hash', result.vgsc.captureHash],
                      ['Capture Dur.', `${result.vgsc.captureDurationUs}μs`],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2">
                        <div className="text-xs text-slate-500">{k}</div>
                        <div className="font-mono text-xs text-cyan-300 font-bold truncate">{v}</div>
                      </div>
                    ))}
                  </div>
                  <HashBox label="VGSC Chain Root Tag (HMAC-SHA-384)" value={result.vgsc.vgscTag} />
                </div>

                {/* AECC */}
                <div className="rounded-2xl border border-violet-500/20 bg-violet-900/5 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-violet-500 text-white flex items-center justify-center text-xs font-black">2</div>
                    <Tag c="violet">AECC</Tag>
                    <span className="text-sm font-semibold text-white">AI Evidence Classification</span>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className={`px-4 py-2 rounded-xl border text-sm font-black uppercase ${MEDIA_CLASS_COLORS[result.aecc.mediaClass]}`}>
                      {result.aecc.mediaClass}
                    </div>
                    <div className="text-xs text-slate-400">Confidence: <span className="text-violet-400 font-bold">{(result.aecc.confidence * 100).toFixed(0)}%</span></div>
                    <div className="text-xs text-slate-400 font-mono">{result.aecc.thresholds.label}</div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      ['pHash Max Δ', String(result.aecc.thresholds.pHashMaxDelta)],
                      ['GOP Depth', String(result.aecc.thresholds.gopDepth)],
                      ['Chain Interval', String(result.aecc.thresholds.chainInterval)],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2">
                        <div className="text-xs text-slate-500">{k}</div>
                        <div className="font-mono text-xs text-violet-300 font-bold">{v}</div>
                      </div>
                    ))}
                  </div>
                  <HashBox label="AECC AI Classification Tag (HMAC-SHA-384)" value={result.aecc.aeccTag} c="violet" />
                </div>

                {/* VRTG */}
                <div className="rounded-2xl border border-cyan-500/20 bg-cyan-900/5 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-cyan-500 text-black flex items-center justify-center text-xs font-black">3</div>
                    <Tag>VRTG</Tag>
                    <span className="text-sm font-semibold text-white">VeriGate Real-Time Frame Guard</span>
                    <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded ${result.vrtg.verificationResult === 'PASS' ? 'text-green-400 bg-green-500/10' : result.vrtg.verificationResult === 'DEADLINE_MISS' ? 'text-yellow-400 bg-yellow-500/10' : 'text-red-400 bg-red-500/10'}`}>
                      {result.vrtg.verificationResult}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {[
                      ['Frame ID', String(result.vrtg.frameId)],
                      ['RTOS Priority', String(result.vrtg.rtosTaskPriority)],
                      ['Deadline', `${result.vrtg.deadlineUs}μs`],
                      ['Actual', `${result.vrtg.actualUs}μs`],
                      ['pHash', result.vrtg.pHashValue],
                      ['Hamming Δ', String(result.vrtg.hammingDelta)],
                      ['Threshold', `≤${result.aecc.thresholds.pHashMaxDelta}`],
                      ['Within Budget', result.vrtg.actualUs <= result.vrtg.deadlineUs ? 'YES ✓' : 'NO (MISS)'],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2">
                        <div className="text-xs text-slate-500">{k}</div>
                        <div className={`font-mono text-xs font-bold ${v === 'YES ✓' ? 'text-green-400' : k === 'Actual' && result.vrtg.actualUs > result.vrtg.deadlineUs ? 'text-yellow-400' : 'text-cyan-300'}`}>{v}</div>
                      </div>
                    ))}
                  </div>
                  <HashBox label="VRTG Frame Guard Tag (HMAC-SHA-384)" value={result.vrtg.vrtgTag} />
                </div>

                {/* ACAS */}
                <div className={`rounded-2xl border p-5 space-y-3 ${result.acas.alertLevel === 'NONE' ? 'border-slate-700 bg-slate-800/20' : 'border-orange-500/30 bg-orange-900/5'}`}>
                  <div className="flex items-center gap-2">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${result.acas.alertLevel === 'NONE' ? 'bg-slate-600 text-white' : 'bg-orange-500 text-black'}`}>4</div>
                    <Tag c="violet">ACAS</Tag>
                    <span className="text-sm font-semibold text-white">AI Chain Anomaly Sentinel</span>
                    <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded border ${
                      result.acas.alertLevel === 'NONE' ? 'text-green-400 bg-green-500/10 border-green-500/30' :
                      result.acas.alertLevel === 'CRITICAL' ? 'text-red-400 bg-red-500/10 border-red-500/30' :
                      'text-orange-400 bg-orange-500/10 border-orange-500/30'
                    }`}>{result.acas.alertLevel === 'NONE' ? 'NOMINAL' : result.acas.alertLevel}</span>
                  </div>
                  <div className="rounded-lg bg-slate-900/50 border border-slate-700 p-3">
                    <div className="text-xs text-slate-500 mb-1 font-mono uppercase">AI Sentinel Finding</div>
                    <div className="text-sm text-slate-300">{result.acas.finding}</div>
                  </div>
                  {result.acas.alertLevel !== 'NONE' && (
                    <div className="text-xs text-slate-400 font-mono">Nucleus Brief Hash: {result.acas.nucleusBriefHash}</div>
                  )}
                  <HashBox label="ACAS Sentinel Tag (HMAC-SHA-384)" value={result.acas.acasTag} c="violet" />
                </div>

                {/* NGEV */}
                <div className={`rounded-2xl border p-5 space-y-4 ${result.ngev.valid ? 'border-cyan-500/40 bg-cyan-900/5' : 'border-red-500/40 bg-red-900/5'}`}>
                  <div className="flex items-center gap-2">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${result.ngev.valid ? 'bg-cyan-500 text-black' : 'bg-red-500 text-white'}`}>5</div>
                    <Tag>NGEV</Tag>
                    <span className="text-sm font-semibold text-white">Nucleus Governed Evidence Vault</span>
                    <span className={`ml-auto text-sm font-black px-3 py-1 rounded-lg ${result.ngev.valid ? 'text-green-400 bg-green-500/10 border border-green-500/30' : 'text-red-400 bg-red-500/10 border border-red-500/30'}`}>
                      {result.ngev.valid ? `✓ VALID — ${result.ngev.nPresent}/${result.ngev.nRequired} layers` : `✗ INVALID — ${result.ngev.nPresent}/${result.ngev.nRequired} layers`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {[
                      ['VGSC Head', result.ngev.vgscHead],
                      ['AECC Head', result.ngev.aeccHead],
                      ['VRTG Head', result.ngev.vrtgHead],
                      ['ACAS Head', result.ngev.acasHead],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded bg-slate-800/50 border border-slate-700 p-2">
                        <div className="text-xs text-slate-500">{k}</div>
                        <div className="font-mono text-xs text-cyan-300 truncate">{v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg border border-cyan-500/20 bg-cyan-900/5 p-3">
                    <div className="text-xs text-slate-500 mb-1 font-mono uppercase">Evidence ID</div>
                    <div className="text-sm font-mono text-cyan-400">{result.ngev.evidenceId}</div>
                    <div className="text-xs text-slate-500 mt-1">{result.ngev.ts}</div>
                  </div>
                  <HashBox label="NGEV Vault Seal (HMAC-SHA-384) — FRE 901/902 Self-Authenticating" value={result.ngev.ngevTag} />
                  {result.ngev.valid && (
                    <div className="rounded-xl border border-green-500/20 bg-green-900/5 p-4">
                      <div className="text-sm font-bold text-green-400 mb-2">Court Submission Ready</div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        This NGEV vault seal is self-authenticating under FRE 901/902. It commits the complete VeriGate × GP-RTOS × AI Governer × Nucleus chain for this evidence period.
                        Any party with standard WebCrypto can verify the seal without access to GP infrastructure.
                        The seal is invalid if any of the four governance layers was compromised — a single forged layer cannot produce a valid ngevTag.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'inventions' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold mb-2">5 Inventions — FAM-GE Governed Evidence Chain</h2>
              <p className="text-slate-400 max-w-3xl">The four-way intersection: VeriGate (integrity) × GP-RTOS (timing) × AI Governer (rigor) × Nucleus (legal chain). Each invention closes a different trust gap that exists in every competing evidence system.</p>
            </div>

            {/* Why this vs Adobe CAI / Axon / etc */}
            <div className="rounded-2xl border border-slate-700 bg-slate-800/20 p-6">
              <div className="text-sm font-semibold text-slate-300 uppercase tracking-widest mb-4">The Trust Gaps FAM-GE Closes</div>
              <div className="grid md:grid-cols-2 gap-4">
                {[
                  { system: "Adobe Content Authenticity (CAI)", gap: "Upload-time credentials only — no RTOS task receipts, no AI-governed thresholds, no chain anomaly detection. Pre-upload manipulation is undetected." },
                  { system: "Axon/TASER Body-Worn Camera", gap: "Proprietary hash at capture — no public CRTA chain, no AI classification of verification parameters, no VRTG real-time task timing, no NGEV multi-layer vault." },
                  { system: "EnCase / FTK Forensics", gap: "Post-capture chain of custody — no sensor-to-chain RTOS receipt at capture moment. The pre-capture window is an open trust gap." },
                  { system: "AWS / Azure Cloud Evidence", gap: "Cloud-managed integrity — cloud provider's key material, cloud availability required for verification. NGEV requires WebCrypto only — no cloud dependency at verify time." },
                ].map(r => (
                  <div key={r.system} className="rounded-xl border border-slate-700 p-4">
                    <div className="text-sm font-semibold text-slate-300 mb-2">{r.system}</div>
                    <div className="text-xs text-red-400">✗ {r.gap}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid md:grid-cols-1 gap-5">
              {INVENTIONS.map((inv, i) => (
                <div key={inv.abbrev} className={`rounded-2xl border p-6 ${inv.c === 'cyan' ? 'border-cyan-500/20 bg-cyan-900/5' : 'border-violet-500/20 bg-violet-900/5'}`}>
                  <div className="flex items-start gap-4 mb-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl font-black shrink-0 ${inv.c === 'cyan' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-violet-500/20 text-violet-400'}`}>{i + 1}</div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Tag c={inv.c}>{inv.abbrev}</Tag>
                        <span className="text-xs text-slate-500 font-mono">{inv.gp}</span>
                        <span className="text-xs text-slate-600 font-mono">{inv.pcm}</span>
                        <span className={`ml-auto text-xs font-semibold ${inv.c === 'cyan' ? 'text-cyan-400' : 'text-violet-400'}`}>{inv.why}</span>
                      </div>
                      <div className="text-lg font-bold text-white">{inv.title}</div>
                    </div>
                  </div>
                  <p className="text-sm text-slate-400 leading-relaxed">{inv.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'evidence-law' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold mb-2">Evidence Law Mapping — FAM-GE</h2>
              <p className="text-slate-400">FAM-GE is the first AI + RTOS governance chain designed to satisfy digital evidence authenticity requirements under federal rules and to survive Daubert expert testimony challenges.</p>
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              {[
                { fw: "Federal Rules of Evidence", c: "cyan", items: [
                  { std: "FRE 901 — Authentication", cov: "NGEV vault seal is the authentication artifact. One hash commits the complete VeriGate × RTOS × AI × Nucleus chain. Any party can verify with standard WebCrypto." },
                  { std: "FRE 902 — Self-Authentication", cov: "NGEV seal is self-authenticating — no live GP infrastructure required at trial. Verification is deterministic from the seal alone." },
                  { std: "FRE 1001-1006 — Originals Rule", cov: "VGSC capture hash at RTOS tick IS the original evidence record. Copies are authenticated against vgscTag — tamper-evident by design." },
                  { std: "FRE 702 — Expert Testimony (Daubert)", cov: "AECC AI classification is receipted before verification parameters are set. Expert can testify: 'The AI selected these thresholds before verification ran — not after.'" },
                ]},
                { fw: "FRCP / Discovery", c: "violet", items: [
                  { std: "FRCP Rule 26(f)(3) — ESI Protocol", cov: "NGEV vault ID + period seal is the ESI production record. Chain of custody reconstructable from receipts without disclosing key material." },
                  { std: "FRCP Rule 37 — Spoliation", cov: "VGSC chain root at RTOS tick makes deletion detectable — a gap in the VGSC chain is a receipted event, not a silent omission." },
                  { std: "FRCP Rule 34 — ESI Production", cov: "LAIR + NGEV produce a period-chain receipt that satisfies ESI production without exposing full raw footage — summary is self-authenticating." },
                  { std: "Daubert Reliability Test", cov: "VRTG task deadline receipts prove testing methodology is deterministic — same inputs produce same verification result, independently testable." },
                ]},
                { fw: "CJIS / Criminal Justice", c: "cyan", items: [
                  { std: "CJIS Security Policy §5.4 — Audit", cov: "VGSC + VRTG + NGEV together satisfy criminal justice audit trail requirements — capture, verification, and vault all chained." },
                  { std: "CJIS §5.10 — Mobile Device", cov: "VGSC sensor capture over GP-RTOS satisfies mobile device evidence requirements — RTOS tick is spoof-resistant timing." },
                  { std: "NIST SP 800-101 Rev2 — Mobile Evidence", cov: "VGSC closes the pre-capture window identified in SP 800-101 as a known attack surface for mobile evidence collection." },
                  { std: "FBI RCFL Standards", cov: "ACAS anomaly detection satisfies forensic laboratory requirements for chain-of-custody monitoring — automated alert generation is receipted." },
                ]},
                { fw: "AI Governance + Regulatory", c: "violet", items: [
                  { std: "EO 14110 §4.2 — AI Accountability", cov: "AECC + NGEV together prove AI governance: AI classification is receipted before it acts, and AI output is in the evidence vault." },
                  { std: "EU AI Act Art. 9/12/14", cov: "AECC satisfies Art. 12 (AI decision logging), ACAS satisfies Art. 9 (risk monitoring), AIDB satisfies Art. 14 (human oversight gate)." },
                  { std: "NIST AI RMF GOVERN 1.1", cov: "NGEV vault proves AI operated within governed bounds during the evidence period — single chain head commits the full AI governance record." },
                  { std: "ISO/IEC 42001:2023 §9.3", cov: "LAIR of VRTG + AECC receipts satisfies performance evaluation requirements — AI system operation provable from period chain head." },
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
