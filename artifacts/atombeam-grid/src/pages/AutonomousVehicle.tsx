// AutonomousVehicle.tsx
// PCM^rtos × Autonomous Vehicle Sensor Fusion Chain
// FAM-AV inventions GP-#168–#173 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Navigation, Video, Radio, Crosshair, ArrowRight, AlertTriangle,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|av');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-cyan-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — LIDAR point-cloud grid ────────────────────────────────────────────

function HeroLidarGrid() {
  const [dots, setDots] = useState(() =>
    Array.from({length:60},(_,i) => ({ x:sf(5,95,`x${i}`), y:sf(5,95,`y${i}`), r:sf(0.8,2.4,`r${i}`) }))
  );
  useEffect(()=>{
    const id = setInterval(()=>{
      setDots(prev=>prev.map((d,i)=>({
        x: Math.max(3,Math.min(97,d.x+(sf(-1,1,`mx${i}${Date.now()%1000}`)- 0.5))),
        y: Math.max(3,Math.min(97,d.y+(sf(-1,1,`my${i}${Date.now()%1000}`)- 0.5))),
        r: d.r,
      })));
    }, 500);
    return ()=>clearInterval(id);
  },[]);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden">
        <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {[15,30,45].map(r=><circle key={r} cx="50" cy="50" r={r} fill="none" stroke="rgb(34,211,238)" strokeWidth="0.2" strokeDasharray="2 3"/>)}
          <line x1="50" y1="0" x2="50" y2="100" stroke="rgb(34,211,238)" strokeWidth="0.15" opacity="0.5"/>
          <line x1="0" y1="50" x2="100" y2="50" stroke="rgb(34,211,238)" strokeWidth="0.15" opacity="0.5"/>
          {dots.map((d,i)=>(
            <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="rgb(34,211,238)" opacity="0.6"/>
          ))}
          <circle cx="50" cy="50" r="2" fill="rgb(34,211,238)" opacity="0.9"/>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n=>(
          <motion.div key={n} className="absolute rounded-full border border-cyan-500/12"
            style={{top:'50%',left:'50%',transform:'translate(-50%,-50%)'}}
            animate={{width:['30px','700px'],height:['30px','700px'],opacity:[0.4,0]}}
            transition={{duration:5,repeat:Infinity,delay:n*1.25,ease:'linear'}}/>
        ))}
      </div>
    </>
  );
}

// ── FAM-AV innovations ───────────────────────────────────────────────────────

const AV_INNOVATIONS = [
  {
    id:'GP-#168', code:'LDR-CR', family:'FAM-AV',
    title:'LIDAR Sweep CRTA Receipt',
    standard:'UNECE WP.29 R155 §7.3 · ISO 21434 §9',
    desc:'Per-sweep point cloud hash sealed as a wear-epoch-rooted CRTA receipt. Extends VeriGate image anchor with spatial depth data — a spoofed obstacle insertion or deletion that causes a phantom braking command changes the LDR-CR tag at the scan cycle that processed the corrupted point cloud. NHTSA receives the hash, not the plaintiff\'s reconstruction.',
    ext:'Extends VeriGate image anchor (GP-#02)',
    color:'text-cyan-400', border:'border-cyan-500/30', bg:'bg-cyan-500/6',
    icon:<Crosshair className="w-5 h-5"/>,
  },
  {
    id:'GP-#169', code:'CAM-SR', family:'FAM-AV',
    title:'Camera Frame Sync Receipt',
    standard:'ISO 26262 ASIL-D §7 · UNECE WP.29 R155',
    desc:'Camera frame hashes (front-facing, left/right, rear) co-bound in a sync receipt per driving cycle. No single camera feed can be silently substituted between receipts — a spoofed feed used to fool perception during an incident changes the CAM root before the actuation, not after the airbag deploys.',
    ext:'Extends VeriGate CRTA frame chain + DIM-CR patient-bind pattern (GP-#158)',
    color:'text-blue-400', border:'border-blue-500/30', bg:'bg-blue-500/6',
    icon:<Video className="w-5 h-5"/>,
  },
  {
    id:'GP-#170', code:'CAN-CR', family:'FAM-AV',
    title:'CAN Bus Command CRTA Receipt',
    standard:'ISO 26262 ASIL-D §8 · SAE J3016 L4',
    desc:'Braking force, steering angle, throttle command, and ABS state sealed as a CRTA receipt before the command is actuated. A phantom braking command or steering injection — an attack class demonstrated against production vehicles in 2015 — changes the CAN-CR tag before the wheel moves. The receipt is the adversarially-verifiable black box.',
    ext:'Extends ZeroClaw C2P-CR command authorization pattern (GP-#138)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<Navigation className="w-5 h-5"/>,
  },
  {
    id:'GP-#171', code:'FUS-AR', family:'FAM-AV',
    title:'Sensor Fusion Attestation Receipt',
    standard:'ISO 21448 SOTIF · SAE J3016 L3/L4',
    desc:'Fused perception output (classified object list, ego-motion estimate, occupancy grid) sealed per decision cycle as a PCM wear-epoch-rooted attestation receipt. Today the decision the AV made is reconstructed from OEM logs — single-writer, manufacturer-controlled. The FUS-AR is the decision the vehicle actually made, hardware-rooted and adversarially verifiable.',
    ext:'Extends rtosPCM FAM-V HAR firmware attestation (GP-#101)',
    color:'text-fuchsia-400', border:'border-fuchsia-500/30', bg:'bg-fuchsia-500/6',
    icon:<Radio className="w-5 h-5"/>,
  },
  {
    id:'GP-#172', code:'ADB-BR', family:'FAM-AV',
    title:'Autonomous Decision Bridge Receipt',
    standard:'ISO 26262 ASIL-D · UNECE WP.29 R155',
    desc:'Bridges LIDAR + CAM + CAN + FUS receipts into a unified autonomous decision bridge receipt per epoch. bridgeHash = sha256(ldrRoot ∥ camRoot ∥ canRoot ∥ fusRoot ∥ wearEpoch). Complete sensor-to-actuator provenance in one receipt — NHTSA SGO 2021-01 compliance without depending on OEM-controlled event data recorders.',
    ext:'Bridges FAM-AV LDR + CAM + CAN + FUS',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#173', code:'SAE-CR', family:'FAM-AV',
    title:'SAE J3016 / WP.29 Compliance CRTA Receipt',
    standard:'SAE J3016 L3/L4 · UNECE WP.29 R155/R156',
    desc:'Cross-maps AV chain receipts to SAE J3016 autonomy level controls and UNECE WP.29 R155 (cybersecurity management) and R156 (software update management) requirements. Premarket type-approval cybersecurity evidence becomes a hardware-rooted receipt chain — not a self-reported CSMS document.',
    ext:'Bridges FAM-AV into GPC-CR cross-domain root (GP-#143)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

// ── AV sensor demo ───────────────────────────────────────────────────────────

type CanAction = 'CRUISE' | 'BRAKE' | 'STEER-L' | 'STEER-R' | 'E-STOP' | 'ACCEL';
type FusionConf = 'HIGH' | 'MEDIUM' | 'LOW' | 'DEGRADED';

const CA_CLS: Record<CanAction,string> = {
  CRUISE:'text-emerald-400', BRAKE:'text-red-400', 'STEER-L':'text-amber-400',
  'STEER-R':'text-amber-400', 'E-STOP':'text-red-500', ACCEL:'text-sky-400'
};
const FC_CLS: Record<FusionConf,string> = {
  HIGH:'text-emerald-400', MEDIUM:'text-amber-400', LOW:'text-orange-400', DEGRADED:'text-red-400'
};

interface AvTick {
  tick: number;
  lidarPoints: number;
  lidarTag: string;
  camFrames: { cam:string; hash:string; ok:boolean }[];
  canAction: CanAction;
  brakeForce: number;
  steerAngle: number;
  speed: number;
  objectsDetected: number;
  fusionConf: FusionConf;
  adbTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

const CAM_NAMES = ['FRONT','LEFT','RIGHT','REAR'];
const CAN_ACTIONS: CanAction[] = ['CRUISE','BRAKE','STEER-L','STEER-R','E-STOP','ACCEL'];
const FUS_CONFS: FusionConf[] = ['HIGH','HIGH','HIGH','MEDIUM','LOW','DEGRADED'];

function buildAvTick(tick: number): AvTick {
  const lidarPoints = Math.round(sf(60000,120000,`lp-${tick}`));
  const lidarTag = mockTag(`LDR-${tick}-${lidarPoints}`);
  const camFrames = CAM_NAMES.map(cam => {
    const ok = djb2(`cam-${cam}-${tick}`) % 15 !== 0;
    return { cam, hash: mockTag(`CAM-${cam}-${tick}`), ok };
  });
  const canAction: CanAction = CAN_ACTIONS[djb2(`can-${tick}`) % 6];
  const brakeForce = canAction==='BRAKE'||canAction==='E-STOP' ? Math.round(sf(20,100,`bf-${tick}`)) : Math.round(sf(0,5,`bf-${tick}`));
  const steerAngle = canAction.startsWith('STEER') ? Math.round(sf(5,35,`sa-${tick}`)) * (canAction==='STEER-L'?-1:1) : Math.round(sf(-3,3,`sa-${tick}`));
  const speed = Math.round(sf(0,75,`spd-${tick}`));
  const objectsDetected = Math.round(sf(0,18,`obj-${tick}`));
  const fusionConf: FusionConf = FUS_CONFS[djb2(`fc-${tick}`) % 6];
  const adbTag = mockTag(`ADB-${tick}-${lidarTag}-${canAction}`);
  const badCams = camFrames.filter(c=>!c.ok).length;
  const verdict: AvTick['verdict'] = (badCams>0||fusionConf==='DEGRADED') && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, lidarPoints, lidarTag, camFrames, canAction, brakeForce, steerAngle, speed, objectsDetected, fusionConf, adbTag, verdict };
}

function AvDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<AvTick[]>([]);
  const tickRef = useRef(0);

  const runTick = useCallback(()=>{ const t=++tickRef.current; setTick(t); setHistory(prev=>[buildAvTick(t),...prev].slice(0,16)); },[]);
  useEffect(()=>{ runTick(); if(!running)return; const id=setInterval(runTick,1500); return ()=>clearInterval(id); },[running,runTick]);

  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-3 py-1 text-xs font-mono text-cyan-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>LDR-CR · CAM-SR · CAN-CR · FUS-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">AV Sensor Gate — Driving Cycle Chain Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">LIDAR + 4-camera + CAN bus · sensor fusion · ADB-BR receipt per cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={()=>setRunning(v=>!v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running?'border-cyan-500/40 text-cyan-400 hover:bg-cyan-500/10':'border-border text-muted-foreground'}`}>
            {running?'⏸ PAUSE':'▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/4 p-4">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">LIDAR</p>
            <div className="space-y-1.5 text-[11px] font-mono">
              <div className="flex justify-between"><span className="opacity-50">Points</span><span>{latest.lidarPoints.toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="opacity-50">Objects</span><span>{latest.objectsDetected}</span></div>
              <div className="flex justify-between"><span className="opacity-50">LDR tag</span><span className="text-cyan-400 truncate ml-2">{latest.lidarTag}</span></div>
            </div>
          </div>
          <div className="rounded-xl border border-border/40 bg-muted/5 p-4">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">Camera Array</p>
            <div className="grid grid-cols-2 gap-1.5">
              {latest.camFrames.map(c=>(
                <div key={c.cam} className={`text-center rounded-lg border px-2 py-1.5 text-[10px] font-mono ${c.ok?'border-emerald-500/30 text-emerald-400 bg-emerald-500/6':'border-red-500/30 text-red-400 bg-red-500/6'}`}>
                  <div className="font-bold">{c.cam}</div>
                  <div className="opacity-60 truncate">{c.hash.slice(0,8)}</div>
                  <div>{c.ok?'OK':'FAULT'}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-violet-500/20 bg-violet-500/4 p-4">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">CAN + Fusion</p>
            <div className="space-y-1.5 text-[11px] font-mono">
              <div className="flex justify-between"><span className="opacity-50">Action</span><span className={CA_CLS[latest.canAction]}>{latest.canAction}</span></div>
              <div className="flex justify-between"><span className="opacity-50">Brake</span><span>{latest.brakeForce}%</span></div>
              <div className="flex justify-between"><span className="opacity-50">Steer</span><span>{latest.steerAngle}°</span></div>
              <div className="flex justify-between"><span className="opacity-50">Speed</span><span>{latest.speed} mph</span></div>
              <div className="flex justify-between"><span className="opacity-50">Fusion</span><span className={FC_CLS[latest.fusionConf]}>{latest.fusionConf}</span></div>
            </div>
          </div>
        </div>
      )}

      {latest && (
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/4 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">ADB-BR Receipt</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'adbTag', v:latest.adbTag, cls:'text-cyan-400' },
              { k:'receipt', v:'ADB-BR · FAM-AV · GP-#172', cls:'text-teal-400' },
              { k:'standard', v:'ISO 26262 ASIL-D · WP.29 R155', cls:'' },
              { k:'covers', v:'LDR+CAM+CAN+FUS receipts', cls:'text-violet-400' },
            ].map(({k,v,cls})=>(
              <div key={k} className="flex justify-between gap-2">
                <span className="text-muted-foreground/50 shrink-0">{k}</span>
                <span className={`truncate ${cls}`}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">ADB-BR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">LIDAR+CAM+CAN+FUS · CRTA per driving cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m,i)=>(
              <motion.div key={m.tick} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{duration:0.25}}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-cyan-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${CA_CLS[m.canAction]}`}>{m.canAction}</span>
                <span className={`shrink-0 ${FC_CLS[m.fusionConf]}`}>{m.fusionConf}</span>
                <span className="text-cyan-400/80 truncate">{m.adbTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{m.camFrames.filter(c=>!c.ok).length}CF</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'UNECE WP.29 R155 §7.3',  clause:'Cybersecurity threat analysis',   pcm:'LDR-CR', id:'GP-#168', color:'text-cyan-400' },
  { std:'ISO 21434 §9',           clause:'Vulnerability management',        pcm:'LDR-CR', id:'GP-#168', color:'text-cyan-400' },
  { std:'ISO 26262 ASIL-D §7',    clause:'Hardware safety requirements',    pcm:'CAM-SR', id:'GP-#169', color:'text-blue-400' },
  { std:'ISO 26262 ASIL-D §8',    clause:'Software safety requirements',    pcm:'CAN-CR', id:'GP-#170', color:'text-violet-400' },
  { std:'SAE J3016 L4',           clause:'ADS operational design domain',   pcm:'CAN-CR', id:'GP-#170', color:'text-violet-400' },
  { std:'ISO 21448 SOTIF',        clause:'Safety of intended functionality',pcm:'FUS-AR', id:'GP-#171', color:'text-fuchsia-400' },
  { std:'ISO 26262 ASIL-D',       clause:'Sensor fusion safety case',       pcm:'ADB-BR', id:'GP-#172', color:'text-teal-400' },
  { std:'UNECE WP.29 R155/R156',  clause:'Premarket type-approval CSMS',   pcm:'SAE-CR', id:'GP-#173', color:'text-sky-400' },
  { std:'NHTSA SGO 2021-01',      clause:'ADA crash reporting compliance',  pcm:'SAE-CR', id:'GP-#173', color:'text-sky-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-AV LDR + CAM + CAN + FUS', to:'ADB-BR · GP-#172', desc:'Four AV receipt families fused into a unified Autonomous Decision Bridge Receipt. bridgeHash = sha256(ldrRoot ∥ camRoot ∥ canRoot ∥ fusRoot ∥ wearEpoch). Complete sensor-to-actuator provenance — NHTSA SGO 2021-01 compliance without depending on OEM-controlled event data recorders.', color:'border-teal-500/30 text-teal-400' },
  { from:'FAM-AV CAN-CR + ZeroClaw C2P-CR', to:'Command Authorization Chain', desc:'CAN bus command receipts use the same ZeroClaw command authorization pattern — a phantom braking command or steering injection changes the CAN-CR tag before the wheel moves, using the same chain construction that guards the ZeroClaw C2 relay.', color:'border-violet-500/30 text-violet-400' },
  { from:'FAM-AV SAE-CR #173 + FAM-MD #161 + FAM-ZC #143', to:'GPC-CR Cross-Domain', desc:'Guardian Posse Cross-Domain root spans autonomous vehicle chain + medical device chain + ZeroClaw cyber chain. Both safety-critical embedded RTOS domains under one GPC receipt per wear epoch — ISO 26262 and IEC 62304 safety cases sharing a common hardware-rooted root.', color:'border-sky-500/30 text-sky-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'UNECE WP.29 R155 CSMS', receipt:'LDR-CR', color:'text-cyan-400' },
    { std:'ISO 26262 ASIL-D §7',   receipt:'CAM-SR', color:'text-blue-400' },
    { std:'ISO 26262 ASIL-D §8',   receipt:'CAN-CR', color:'text-violet-400' },
    { std:'SAE J3016 L4 ADS',      receipt:'FUS-AR', color:'text-fuchsia-400' },
    { std:'ISO 21448 SOTIF',       receipt:'FUS-AR', color:'text-fuchsia-400' },
    { std:'UNECE WP.29 R156 SUMS', receipt:'SAE-CR', color:'text-sky-400' },
    { std:'NHTSA SGO 2021-01',     receipt:'SAE-CR', color:'text-sky-400' },
    { std:'ISO 21434 §9 VMA',      receipt:'LDR-CR', color:'text-cyan-400' },
  ];
  const all = [...items,...items];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none"/>
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none"/>
      <motion.div className="flex gap-6 w-max" animate={{x:['0%','-50%']}} transition={{duration:30,repeat:Infinity,ease:'linear'}}>
        {all.map((item,i)=>(
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className={`font-mono text-[10px] uppercase tracking-widest ${item.color}`}>{item.std}</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[10px] text-foreground/60">{item.receipt}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export default function AutonomousVehicle() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroLidarGrid />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-4 py-1.5 text-xs font-mono text-cyan-400 mb-6">
            <Crosshair className="w-3.5 h-3.5 animate-pulse"/>FAM-AV · GP-#168–#173 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{delay:0.08}}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Autonomous <span className="text-cyan-400">Vehicle</span> Sensor Fusion Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.14}}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed LIDAR Sweeps · Camera Frame Receipts · CAN Bus Command Chain
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.22}}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Every sensor input sealed before the actuator fires. A phantom braking command or
            spoofed obstacle changes the chain before the wheel moves — not months later in
            discovery. NHTSA SGO 2021-01 compliance without depending on the OEM's
            own event data recorder.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.28}}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-AV Inventions','ISO 26262 ASIL-D','UNECE WP.29 R155','SAE J3016 L4','ZeroClaw CAN Bridge'].map(label=>(
              <span key={label} className="inline-flex items-center gap-1.5 border border-cyan-500/40 rounded-full px-3 py-1 text-xs font-mono text-cyan-400 bg-cyan-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.34}}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/25 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">The OEM controls the black box — that is the problem</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  NHTSA crash investigations rely on manufacturer-controlled event data recorders. The FAM-AV chain is
                  hardware-rooted and adversarially verifiable — the receipt is what the vehicle actually did,
                  not what the OEM's log says it did. CAN bus injection demonstrated on production vehicles in 2015.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <AvDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-4 py-1.5 text-xs font-mono text-cyan-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-AV — 6 autonomous vehicle chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Autonomous Vehicle Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{show:{transition:{staggerChildren:0.07}}}} initial="hidden" whileInView="show" viewport={{once:true,margin:'-60px'}}>
          {AV_INNOVATIONS.map(inv=>(
            <motion.div key={inv.id} variants={fade} className={`rounded-2xl border p-5 space-y-3 hover:bg-muted/8 transition-colors ${inv.border} ${inv.bg}`}>
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[10px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.id}</span>
                  <span className="text-[9px] font-mono text-muted-foreground/50">{inv.family}</span>
                </div>
              </div>
              <div>
                <span className={`text-[11px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                <p className="text-[10px] font-mono text-muted-foreground/60 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              <p className={`text-[10px] font-mono ${inv.color} opacity-70`}>{inv.ext}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-bold text-center mb-6">Cross-Domain Chain Bridges</h2>
        <div className="space-y-4">
          {CHAIN_BRIDGES.map(b=>(
            <div key={b.to} className={`rounded-xl border p-5 ${b.color}`}>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-mono text-muted-foreground/60">{b.from}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0"/>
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
          <div className="grid grid-cols-12 px-4 py-2 border-b border-border/40 bg-muted/10 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">
            <span className="col-span-4">Standard</span><span className="col-span-4">Clause</span><span className="col-span-2">Receipt</span><span className="col-span-2 text-right">Patent</span>
          </div>
          {COMPLIANCE_ROWS.map((r,i)=>(
            <div key={i} className={`grid grid-cols-12 px-4 py-2.5 text-[11px] border-b border-border/20 last:border-0 ${i%2===0?'bg-muted/3':''}`}>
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
          <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5"/>
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground/70">Honesty tier. </span>
            Demo is browser-simulated — no live vehicle telemetry, LIDAR data, or real CAN bus traffic.
            FAM-AV inventions GP-#168–#173 are in <span className="font-mono text-cyan-400">preparing</span> stage.
            Production deployment requires server-side rtosPCM integration with the vehicle's embedded
            RTOS firmware (AUTOSAR Classic/Adaptive) and CAN/Ethernet backbone data pipeline.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ AV Chain · FAM-AV · GP-#168–#173 · ISO 26262 · UNECE WP.29 R155 · SAE J3016
      </footer>
    </div>
  );
}
