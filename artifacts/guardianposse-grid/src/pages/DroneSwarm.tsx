// DroneSwarm.tsx
// PCM^rtos × Drone Swarm Autonomous Mission Chain
// FAM-DS inventions GP-#150–#155 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Radio, Navigation, Video, MapPin, ArrowRight, Crosshair,
  Battery, Wind, Flame,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|ds');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-indigo-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — swarm radar ───────────────────────────────────────────────────────

function HeroSwarmGrid() {
  const [nodes, setNodes] = useState(() =>
    Array.from({ length: 8 }, (_, i) => ({ x: 20 + i * 10 + Math.random() * 8, y: 30 + Math.random() * 40 }))
  );
  const [sweep, setSweep] = useState(0);
  useEffect(() => {
    const sid = setInterval(() => setSweep(a => (a + 2) % 360), 35);
    const nid = setInterval(() => {
      setNodes(prev => prev.map(n => ({
        x: Math.max(5, Math.min(95, n.x + (Math.random() - 0.5) * 3)),
        y: Math.max(5, Math.min(95, n.y + (Math.random() - 0.5) * 3)),
      })));
    }, 800);
    return () => { clearInterval(sid); clearInterval(nid); };
  }, []);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <svg className="absolute inset-0 w-full h-full opacity-20" viewBox="0 0 100 100" preserveAspectRatio="none">
          {[20, 35, 50].map(r => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="rgb(99,102,241)" strokeWidth="0.3" />)}
          <line x1="50" y1="50"
            x2={50 + 50 * Math.cos((sweep - 90) * Math.PI / 180)}
            y2={50 + 50 * Math.sin((sweep - 90) * Math.PI / 180)}
            stroke="rgb(99,102,241)" strokeWidth="0.6" opacity="0.7" />
          {nodes.map((n, i) => (
            <g key={i}>
              <circle cx={n.x} cy={n.y} r="1.2" fill="rgb(129,140,248)" />
              <circle cx={n.x} cy={n.y} r="3" fill="none" stroke="rgb(129,140,248)" strokeWidth="0.3" opacity="0.5" />
            </g>
          ))}
          {nodes.map((n, i) => i < nodes.length - 1 && (
            <line key={`l${i}`} x1={n.x} y1={n.y} x2={nodes[i+1].x} y2={nodes[i+1].y}
              stroke="rgb(99,102,241)" strokeWidth="0.2" opacity="0.4" />
          ))}
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-indigo-500/15"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','700px'], height:['30px','700px'], opacity:[0.4,0] }}
            transition={{ duration:5, repeat:Infinity, delay:n*1.25, ease:'linear' }} />
        ))}
      </div>
    </>
  );
}

// ── FAM-DS innovations ───────────────────────────────────────────────────────

const DS_INNOVATIONS = [
  {
    id:'GP-#150', code:'DST-CR', family:'FAM-DS',
    title:'Drone Swarm Telemetry CRTA Receipt',
    standard:'DoD JAIC AI Principles · STANAG 4671',
    desc:'Per-node telemetry batch (GPS position, attitude, altitude, velocity, battery) compressed by Nucleus PCM and sealed as a wear-epoch-rooted CRTA receipt before SpiderClaw relay. Spoofed or tampered node telemetry diverges the chain — detected at the next mission log verification, not post-crash forensics.',
    ext:'Extends SpiderClaw C2P-CR relay chain (GP-#138)',
    color:'text-indigo-400', border:'border-indigo-500/30', bg:'bg-indigo-500/6',
    icon:<Navigation className="w-5 h-5" />,
  },
  {
    id:'GP-#151', code:'SMR-SR', family:'FAM-DS',
    title:'Swarm Mission Receipt',
    standard:'DoD JAIC AI Principles · MIL-STD-1553',
    desc:'N-of-M cross-node consensus receipt binding each autonomous swarm decision. Extends Nucleus cross-node consensus (#31) with relay-level PCM receipts — a swarm decision is only receipted when N nodes independently agree. Minority-corrupted nodes cannot drive the mission outcome.',
    ext:'Extends Nucleus cross-node consensus (GP-#31) + ZCR-SR (GP-#139)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<Radio className="w-5 h-5" />,
  },
  {
    id:'GP-#152', code:'ISR-CR', family:'FAM-DS',
    title:'ISR Frame Integrity CRTA Receipt',
    standard:'DoD RMF · STANAG 4609 MISB',
    desc:'EO/IR video frames from drone payload sealed as a VeriGate-compatible CRTA receipt per frame batch. Extends VeriGate GOP Merkle + CRTA chain — reconnaissance imagery carries cryptographic provenance from sensor to ground station. Frame substitution or injection diverges the chain.',
    ext:'Extends VeriGate GOP Merkle (GP-#02) + CRTA frame chain',
    color:'text-cyan-400', border:'border-cyan-500/30', bg:'bg-cyan-500/6',
    icon:<Video className="w-5 h-5" />,
  },
  {
    id:'GP-#153', code:'GEO-AR', family:'FAM-DS',
    title:'Geofence Attestation Receipt',
    standard:'FAA AC 21-50 · DoD JAIC AI Principles',
    desc:'Geofence boundary compliance (within/breach/exclusion-zone) sealed per mission epoch as a PCM wear-epoch-rooted attestation receipt. No geofence constraint can be silently bypassed and removed from the mission log — the GEO-AR receipt chain persists the compliance state across the full mission timeline.',
    ext:'Extends SpiderClaw RoE-BR authorization pattern (GP-#141)',
    color:'text-emerald-400', border:'border-emerald-500/30', bg:'bg-emerald-500/6',
    icon:<MapPin className="w-5 h-5" />,
  },
  {
    id:'GP-#154', code:'ROE-DR', family:'FAM-DS',
    title:'Rules of Engagement Decision Receipt',
    standard:'DoD Directive 3000.09 · JAIC AI Principles',
    desc:'Extends SpiderClaw RoE-BR (#141) into autonomous swarm decisions. Each RoE-constrained autonomous action (engagement/abort/hold/reacquire) gets a decision receipt sealed before execution — the chain proves what the swarm was authorized to do and what it actually did, per DoD Directive 3000.09 autonomous weapons accountability.',
    ext:'Extends SpiderClaw RoE-BR (GP-#141) into autonomous execution',
    color:'text-red-400', border:'border-red-500/30', bg:'bg-red-500/6',
    icon:<Crosshair className="w-5 h-5" />,
  },
  {
    id:'GP-#155', code:'MSL-BR', family:'FAM-DS',
    title:'Mission Log Bridge Receipt',
    standard:'DoD RMF · STANAG 4671 · FAA AC 21-50',
    desc:'Fuses DST + SMR + ISR + GEO receipts into a single mission log bridge receipt per epoch. bridgeHash = sha256(dstRoot ∥ smrRoot ∥ isrRoot ∥ geoRoot ∥ wearEpoch). Complete autonomous mission provenance — telemetry, consensus, imagery, and geofence compliance — in one receipt.',
    ext:'Bridges FAM-DS DST + SMR + ISR + GEO into GPC-CR cross-domain',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<GitMerge className="w-5 h-5" />,
  },
];

// ── Swarm telemetry demo ─────────────────────────────────────────────────────

const NODE_IDS = ['WASP-1','WASP-2','WASP-3','WASP-4','WASP-5','WASP-6','WASP-7','WASP-8'];
type NodeStatus = 'NOMINAL' | 'MARGINAL' | 'SPOOFED' | 'LOST';
type FlightMode = 'HOVER' | 'TRANSIT' | 'SENSOR' | 'RTL';

interface SwarmNode {
  id: string;
  lat: number; lon: number; alt: number;
  battery: number;
  velocity: number;
  status: NodeStatus;
  geofence: 'IN-BOUNDS' | 'BREACH' | 'EXCLUSION';
  flightMode: FlightMode;
  powerDrawW: number;
  drainRatePctPerMin: number;
  timeToEmptyMin: number;
  airDensityKgM3: number;
}

interface MissionTick {
  tick: number;
  nodes: SwarmNode[];
  consensus: number;
  dstTag: string;
  smrTag: string;
  verdict: 'RELAYED' | 'REJECTED';
  roeDecision: 'HOLD' | 'REACQUIRE' | 'ABORT' | 'ENGAGE';
}

const ROE_DECISIONS = ['HOLD','REACQUIRE','ABORT','ENGAGE'] as const;
const ROE_CLS: Record<string, string> = {
  HOLD:'text-emerald-400', REACQUIRE:'text-amber-400', ABORT:'text-orange-400', ENGAGE:'text-red-400'
};

// Flight-mode power draw constants (W) for a Group-2 UAS (~10 kg AUW)
const POWER_DRAW_BY_MODE: Record<FlightMode, [number, number]> = {
  HOVER:   [280, 340],
  TRANSIT: [180, 240],
  SENSOR:  [230, 280],
  RTL:     [200, 250],
};

function buildMissionTick(tick: number): MissionTick {
  const nodes: SwarmNode[] = NODE_IDS.map(id => {
    const status: NodeStatus =
      djb2(`st-${id}-${tick}`) % 20 === 0 ? 'SPOOFED' :
      djb2(`st-${id}-${tick}`) % 12 === 0 ? 'MARGINAL' :
      djb2(`st-${id}-${tick}`) % 40 === 0 ? 'LOST' : 'NOMINAL';
    const geofence: SwarmNode['geofence'] =
      status === 'SPOOFED' && djb2(`geo-${id}-${tick}`) % 3 === 0 ? 'EXCLUSION' :
      djb2(`geo-${id}-${tick}`) % 8 === 0 ? 'BREACH' : 'IN-BOUNDS';
    const battery = Math.round(sf(12, 98, `bat-${id}-${tick}`));
    const velocity = Math.round(sf(8, 45, `vel-${id}-${tick}`));
    const alt = Math.round(sf(150, 450, `alt-${id}-${tick}`));
    // Flight mode derived from velocity + battery
    const flightMode: FlightMode = battery < 18 ? 'RTL' :
      velocity < 12 ? 'HOVER' : velocity > 35 ? 'TRANSIT' : 'SENSOR';
    // Air density decreases ~0.12% per 10 m from ISA 1.225 at sea level
    const airDensityKgM3 = Math.round((1.225 * Math.exp(-alt / 8500)) * 1000) / 1000;
    // Power draw: higher at lower air density (rotors must spin faster)
    const [dMin, dMax] = POWER_DRAW_BY_MODE[flightMode];
    const densityPenalty = (1.225 - airDensityKgM3) / 1.225;
    const powerDrawW = Math.round(sf(dMin, dMax, `pwr-${id}-${tick}`) * (1 + densityPenalty * 0.18));
    // Drain rate: power / battery capacity (Wh); assume 500 Wh pack → % per min
    const packWh = 500;
    const drainRatePctPerMin = Math.round((powerDrawW / (packWh * 60)) * 100 * 1000) / 1000;
    const timeToEmptyMin = battery > 0 ? Math.round(battery / drainRatePctPerMin) : 0;
    return {
      id, lat: sf(34.0, 34.2, `lat-${id}-${tick}`),
      lon: sf(-117.5, -117.3, `lon-${id}-${tick}`),
      alt,
      battery,
      velocity,
      status, geofence,
      flightMode, powerDrawW, drainRatePctPerMin, timeToEmptyMin, airDensityKgM3,
    };
  });
  const nominal = nodes.filter(n => n.status === 'NOMINAL').length;
  const consensus = Math.round(nominal / nodes.length * 100);
  const sig = nodes.map(n => `${n.id}:${n.lat.toFixed(3)}:${n.alt}`).join('|');
  const dstTag = mockTag(`DST-${tick}-${sig}`);
  const smrTag = mockTag(`SMR-${tick}-${dstTag}-${consensus}`);
  const verdict: MissionTick['verdict'] = nodes.some(n => n.status === 'SPOOFED') && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'RELAYED';
  const roeDecision = ROE_DECISIONS[djb2(`roe-${tick}`) % 4];
  return { tick, nodes, consensus, dstTag, smrTag, verdict, roeDecision };
}

const STATUS_CLS: Record<NodeStatus, string> = {
  NOMINAL:  'text-emerald-400 border-emerald-500/40 bg-emerald-500/6',
  MARGINAL: 'text-amber-400 border-amber-500/40 bg-amber-500/6',
  SPOOFED:  'text-red-400 border-red-500/40 bg-red-500/6',
  LOST:     'text-slate-400 border-slate-500/40 bg-slate-500/6',
};

function SwarmDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<MissionTick[]>([]);
  const tickRef = useRef(0);

  const runTick = useCallback(() => {
    const t = ++tickRef.current;
    const m = buildMissionTick(t);
    setTick(t);
    setHistory(prev => [m, ...prev].slice(0, 16));
  }, []);

  useEffect(() => {
    runTick();
    if (!running) return;
    const id = setInterval(runTick, 1500);
    return () => clearInterval(id);
  }, [running, runTick]);

  const latest = history[0];
  const avgConsensus = history.length ? Math.round(history.reduce((s, m) => s + m.consensus, 0) / history.length) : 0;

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/8 px-3 py-1 text-xs font-mono text-indigo-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse" />
            DST-CR · SMR-SR · GEO-AR chain · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Swarm Mission Gate — Telemetry Chain Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">8-node WASP swarm · GPS/attitude · N-of-M consensus · DST-CR receipt per epoch</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)}
            className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-indigo-500/40 text-indigo-400 hover:bg-indigo-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {/* Node grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 mb-5">
        {(latest?.nodes ?? []).map(n => (
          <div key={n.id} className={`rounded-xl border p-2.5 space-y-1.5 text-center ${STATUS_CLS[n.status]}`}>
            <p className="font-mono text-[13px] font-bold">{n.id}</p>
            <p className="font-mono text-[13px] text-muted-foreground/60">{n.alt}m</p>
            <p className="font-mono text-[13px]">{n.battery}%🔋</p>
            <div className={`text-[13px] font-mono border rounded px-1 py-px ${STATUS_CLS[n.status]}`}>{n.status}</div>
            {n.geofence !== 'IN-BOUNDS' && (
              <div className="text-[13px] font-mono text-red-400">{n.geofence}</div>
            )}
          </div>
        ))}
      </div>

      {/* ── Power Budget & Battery Drain Panel ── */}
      {latest && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/4 p-5 mb-5">
          <div className="flex items-center gap-2 mb-4">
            <Battery className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold tracking-wider text-amber-400">SWARM POWER BUDGET · BATTERY DRAIN · AIR DENSITY</span>
            <span className="ml-auto text-[13px] font-mono text-muted-foreground/50">Group-2 UAS · 500 Wh pack · ~10 kg AUW</span>
          </div>

          {/* Aggregate stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            {(() => {
              const active = latest.nodes.filter(n => n.status !== 'LOST');
              const totalW = active.reduce((s, n) => s + n.powerDrawW, 0);
              const avgDrain = active.length ? active.reduce((s, n) => s + n.drainRatePctPerMin, 0) / active.length : 0;
              const critCount = latest.nodes.filter(n => n.battery < 20).length;
              const avgAirDens = active.length ? active.reduce((s, n) => s + n.airDensityKgM3, 0) / active.length : 1.225;
              return [
                { label: 'Swarm draw', value: `${(totalW / 1000).toFixed(2)} kW`, sub: `${active.length} active nodes`, color: 'text-amber-400' },
                { label: 'Avg drain rate', value: `${avgDrain.toFixed(3)}%/min`, sub: 'across active nodes', color: 'text-orange-400' },
                { label: 'Critical battery', value: `${critCount} nodes`, sub: '< 20% — RTL imminent', color: critCount > 0 ? 'text-red-400' : 'text-emerald-400' },
                { label: 'Avg air density', value: `${avgAirDens.toFixed(3)} kg/m³`, sub: 'ISA = 1.225 kg/m³', color: avgAirDens < 1.18 ? 'text-amber-400' : 'text-sky-400' },
              ];
            })().map(s => (
              <div key={s.label} className="rounded-lg border border-border/40 bg-background/50 p-3 text-center">
                <div className={`text-lg font-bold font-mono ${s.color}`}>{s.value}</div>
                <div className="text-[13px] font-mono text-muted-foreground mt-0.5">{s.label}</div>
                <div className="text-[8px] font-mono text-muted-foreground/50 mt-0.5">{s.sub}</div>
              </div>
            ))}
          </div>

          {/* Per-node power + drain table */}
          <div className="rounded-lg border border-border/40 overflow-hidden">
            <div className="grid grid-cols-12 px-3 py-1.5 border-b border-border/40 bg-muted/10 text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60">
              <span className="col-span-2">Node</span>
              <span className="col-span-2">Mode</span>
              <span className="col-span-2 text-right">Draw (W)</span>
              <span className="col-span-2 text-right">Drain %/min</span>
              <span className="col-span-2 text-right">TTE (min)</span>
              <span className="col-span-2 text-right">ρ (kg/m³)</span>
            </div>
            {latest.nodes.map(n => {
              const modeColor: Record<FlightMode, string> = {
                HOVER: 'text-amber-400', TRANSIT: 'text-sky-400', SENSOR: 'text-violet-400', RTL: 'text-red-400'
              };
              return (
                <div key={n.id} className={`grid grid-cols-12 px-3 py-1.5 text-[13px] font-mono border-b border-border/20 last:border-0 ${n.status === 'LOST' ? 'opacity-30' : ''}`}>
                  <span className="col-span-2 font-bold">{n.id}</span>
                  <span className={`col-span-2 ${modeColor[n.flightMode]}`}>{n.flightMode}</span>
                  <span className="col-span-2 text-right">{n.powerDrawW}</span>
                  <span className={`col-span-2 text-right ${n.drainRatePctPerMin > 0.06 ? 'text-amber-400' : ''}`}>{n.drainRatePctPerMin.toFixed(3)}</span>
                  <span className={`col-span-2 text-right ${n.timeToEmptyMin < 10 ? 'text-red-400 font-bold' : n.timeToEmptyMin < 20 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {n.status === 'LOST' ? '—' : n.timeToEmptyMin}
                  </span>
                  <span className={`col-span-2 text-right ${n.airDensityKgM3 < 1.18 ? 'text-amber-400' : 'text-muted-foreground/60'}`}>{n.airDensityKgM3.toFixed(3)}</span>
                </div>
              );
            })}
          </div>

          {/* Air density note */}
          <div className="flex items-start gap-2 mt-3 text-[13px] font-mono text-muted-foreground/60">
            <Wind className="w-3 h-3 shrink-0 mt-0.5 text-sky-400/60" />
            <span>
              Air density ρ drops with altitude (ISA lapse ~1.2% per 100 m). Lower ρ requires higher rotor RPM
              to generate lift — raising power draw 8–18% per 0.05 kg/m³ below ISA. Bound into DST-CR receipt
              alongside battery state so drain-rate anomalies are detectable at chain audit.
            </span>
            <Flame className="w-3 h-3 shrink-0 mt-0.5 text-orange-400/60 ml-2" />
            <span>TTE &lt; 10 min triggers RTL and RoE-DR receipt (GP-#154).</span>
          </div>
        </div>
      )}

      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="rounded-xl border border-border/40 bg-muted/5 p-5">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">Mission Posture</p>
            <div className="flex items-end gap-3 mb-3">
              <span className={`text-4xl font-bold font-mono ${latest.consensus >= 75 ? 'text-emerald-400' : latest.consensus >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                {latest.consensus}%
              </span>
              <span className="text-sm text-muted-foreground mb-1">N-of-M consensus</span>
            </div>
            <div className="h-2 bg-muted/20 rounded-full overflow-hidden mb-3">
              <motion.div className={`h-full rounded-full ${latest.consensus >= 75 ? 'bg-emerald-500' : latest.consensus >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                animate={{ width:`${latest.consensus}%` }} transition={{ duration:0.5 }} />
            </div>
            <div className="grid grid-cols-2 gap-1 text-[13px] font-mono">
              <div className="flex justify-between"><span className="opacity-50">Nominal</span><span>{latest.nodes.filter(n=>n.status==='NOMINAL').length}/8</span></div>
              <div className="flex justify-between"><span className="opacity-50">Spoofed</span><span className="text-red-400">{latest.nodes.filter(n=>n.status==='SPOOFED').length}</span></div>
              <div className="flex justify-between"><span className="opacity-50">Session avg</span><span>{avgConsensus}%</span></div>
              <div className="flex justify-between"><span className="opacity-50">RoE</span><span className={ROE_CLS[latest.roeDecision]}>{latest.roeDecision}</span></div>
            </div>
          </div>
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">DST-CR Receipt</p>
              <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='RELAYED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
            </div>
            <div className="space-y-1.5 text-[13px] font-mono">
              {[
                { k:'dstTag', v:latest.dstTag, cls:'text-indigo-400' },
                { k:'smrTag', v:latest.smrTag, cls:'text-violet-400' },
                { k:'receipt',v:'DST-CR · FAM-DS · GP-#150', cls:'text-sky-400' },
                { k:'standard',v:'STANAG 4671 · DoD JAIC', cls:'' },
              ].map(({ k, v, cls }) => (
                <div key={k} className="flex justify-between gap-4">
                  <span className="text-muted-foreground/50 shrink-0">{k}</span>
                  <span className={`truncate ${cls}`}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">DST-CR mission log</span>
          <span className="text-[13px] font-mono text-muted-foreground/40">8-node WASP · PCM-compressed · CRTA per epoch</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[13px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-indigo-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[13px] ${m.verdict==='RELAYED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${m.consensus>=75?'text-emerald-400':m.consensus>=50?'text-amber-400':'text-red-400'}`}>{m.consensus}%</span>
                <span className={`shrink-0 ${ROE_CLS[m.roeDecision]}`}>{m.roeDecision}</span>
                <span className="text-indigo-400/80 truncate">{m.smrTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{m.nodes.filter(n=>n.status==='SPOOFED').length}S</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

// ── Compliance + bridges ─────────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { std:'DoD JAIC AI Principles',  clause:'Traceable autonomous decisions',  pcm:'DST-CR', id:'GP-#150', color:'text-indigo-400' },
  { std:'STANAG 4671',             clause:'UAS airworthiness data integrity', pcm:'DST-CR', id:'GP-#150', color:'text-indigo-400' },
  { std:'MIL-STD-1553',            clause:'Data bus integrity / N-of-M',     pcm:'SMR-SR', id:'GP-#151', color:'text-violet-400' },
  { std:'STANAG 4609 MISB',        clause:'ISR imagery provenance',          pcm:'ISR-CR', id:'GP-#152', color:'text-cyan-400' },
  { std:'DoD RMF',                 clause:'ISR system authorization',        pcm:'ISR-CR', id:'GP-#152', color:'text-cyan-400' },
  { std:'FAA AC 21-50',            clause:'Geofence compliance evidence',    pcm:'GEO-AR', id:'GP-#153', color:'text-emerald-400' },
  { std:'DoD Directive 3000.09',   clause:'Autonomous weapons accountability',pcm:'ROE-DR', id:'GP-#154', color:'text-red-400' },
  { std:'DoD JAIC AI Principles',  clause:'Meaningful human control chain',  pcm:'ROE-DR', id:'GP-#154', color:'text-red-400' },
  { std:'DoD RMF · STANAG 4671',   clause:'Mission log completeness',        pcm:'MSL-BR', id:'GP-#155', color:'text-sky-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-DS DST + SMR + ISR + GEO', to:'MSL-BR · GP-#155', desc:'Four swarm receipt families fused into a unified Mission Log Bridge Receipt. bridgeHash = sha256(dstRoot ∥ smrRoot ∥ isrRoot ∥ geoRoot ∥ wearEpoch). Complete autonomous mission provenance — telemetry, consensus, imagery, and geofence — in one receipt.', color:'border-sky-500/30 text-sky-400' },
  { from:'SpiderClaw C2P-CR + RoE-BR + FAM-DS ROE-DR', to:'Autonomous RoE Chain', desc:'SpiderClaw relay authorization chain (GP-#138–141) extended into autonomous execution decisions. Each swarm action receipted by both the C2 authority and the executing node — closing the accountability gap in DoD Directive 3000.09.', color:'border-red-500/30 text-red-400' },
  { from:'FAM-DS MSL-BR #155 + FAM-SC #149 + FAM-ZC #143', to:'GPC-CR Cross-Domain', desc:'Guardian Posse Cross-Domain root spans drone mission + SCADA sensor + SpiderClaw cyber chains. One receipt for the full operational domain — air, ground, and cyber — per wear epoch.', color:'border-violet-500/30 text-violet-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'DoD JAIC AI Principles', receipt:'DST-CR', color:'text-indigo-400' },
    { std:'STANAG 4671 UAS',        receipt:'SMR-SR', color:'text-violet-400' },
    { std:'STANAG 4609 MISB',       receipt:'ISR-CR', color:'text-cyan-400' },
    { std:'FAA AC 21-50 Geofence',  receipt:'GEO-AR', color:'text-emerald-400' },
    { std:'DoD Directive 3000.09',  receipt:'ROE-DR', color:'text-red-400' },
    { std:'DoD RMF Mission Log',    receipt:'MSL-BR', color:'text-sky-400' },
    { std:'MIL-STD-1553 Data Bus',  receipt:'SMR-SR', color:'text-violet-400' },
    { std:'DoD JAIC Traceable AI',  receipt:'ROE-DR', color:'text-red-400' },
  ];
  const all = [...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div className="flex gap-6 w-max" animate={{ x:['0%','-50%'] }} transition={{ duration:30, repeat:Infinity, ease:'linear' }}>
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className={`font-mono text-[13px] uppercase tracking-widest ${item.color}`}>{item.std}</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[13px] text-foreground/60">{item.receipt}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export default function DroneSwarm() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroSwarmGrid />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/8 px-4 py-1.5 text-xs font-mono text-indigo-400 mb-6">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            FAM-DS · GP-#150–#155 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay:0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Drone <span className="text-indigo-400">Swarm</span> Mission Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Compressed Telemetry · N-of-M Consensus Receipts · RoE Decision Chain
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Every drone node's telemetry batch compressed by Nucleus PCM and sealed as a CRTA receipt
            before SpiderClaw relay. Spoofed nodes diverge the chain. Autonomous RoE decisions are
            receipted before execution — closing DoD Directive 3000.09 accountability.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-DS Inventions','DoD JAIC AI','STANAG 4671','DoD Dir. 3000.09','SpiderClaw C2 Bridge'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-indigo-500/40 rounded-full px-3 py-1 text-xs font-mono text-indigo-400 bg-indigo-500/6">
                <ShieldCheck className="w-3 h-3" />{label}
              </span>
            ))}
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <SwarmDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/8 px-4 py-1.5 text-xs font-mono text-indigo-400 mb-4">
            <Zap className="w-3.5 h-3.5" />FAM-DS — 6 swarm chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Drone Swarm Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {DS_INNOVATIONS.map(inv => (
            <motion.div key={inv.id} variants={fade} className={`rounded-2xl border p-5 space-y-3 hover:bg-muted/8 transition-colors ${inv.border} ${inv.bg}`}>
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.id}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/50">{inv.family}</span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                <p className="text-[13px] font-mono text-muted-foreground/60 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              <p className={`text-[13px] font-mono ${inv.color} opacity-70`}>{inv.ext}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-bold text-center mb-6">Cross-Domain Chain Bridges</h2>
        <div className="space-y-4">
          {CHAIN_BRIDGES.map(b => (
            <div key={b.to} className={`rounded-xl border p-5 ${b.color}`}>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-mono text-muted-foreground/60">{b.from}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-mono font-bold">{b.to}</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-bold text-center mb-6">Compliance Mapping</h2>
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <div className="grid grid-cols-12 px-4 py-2 border-b border-border/40 bg-muted/10 text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60">
            <span className="col-span-4">Standard</span><span className="col-span-4">Clause</span><span className="col-span-2">Receipt</span><span className="col-span-2 text-right">Patent</span>
          </div>
          {COMPLIANCE_ROWS.map((r, i) => (
            <div key={i} className={`grid grid-cols-12 px-4 py-2.5 text-[13px] border-b border-border/20 last:border-0 ${i%2===0?'bg-muted/3':''}`}>
              <span className="col-span-4 font-mono text-foreground/70">{r.std}</span>
              <span className="col-span-4 text-muted-foreground">{r.clause}</span>
              <span className={`col-span-2 font-mono font-bold ${r.color}`}>{r.pcm}</span>
              <span className={`col-span-2 text-right font-mono ${r.color}`}>{r.id}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
        <div className="flex items-start gap-3 rounded-xl border border-border/30 bg-muted/5 p-5">
          <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground/70">Honesty tier. </span>
            Demo is browser-simulated — no live drone telemetry or real swarm traffic flows through it.
            FAM-DS inventions GP-#150–#155 are in <span className="font-mono text-indigo-400">preparing</span> stage.
            Node names (WASP-1…8) are illustrative. Production deployment requires server-side Nucleus
            integration with the swarm's ground control station data pipeline.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Drone Swarm Chain · FAM-DS · GP-#150–#155 · DoD JAIC · STANAG 4671
      </footer>
    </div>
  );
}
