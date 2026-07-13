// SeismicChain.tsx
// PCM^rtos × Earthquake Early Warning & Facility Response Chain
// FAM-EEW inventions GP-#276–#281 (preparing)
// Real-world problem: USGS ShakeAlert last-mile accountability gap · IBC/CBC seismic compliance · facility actuator liability

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap,
  ArrowRight, AlertTriangle, Radio, BarChart2, Building2, FileText,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|eew');
  return h.toString(16).padStart(8,'0') + djb2(d+'ew').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroEEW() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);

  const pWave = (x: number, t: number) => 12 * Math.sin((x / 40 - t / 18)) * Math.exp(-Math.abs(x - 180) / 120);
  const sWave = (x: number, t: number) => 22 * Math.sin((x / 28 - t / 12)) * Math.exp(-Math.abs(x - 340) / 90);

  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden flex items-center justify-center">
        <svg width="680" height="110" viewBox="0 0 680 110">
          {/* Baseline */}
          <line x1="20" y1="55" x2="660" y2="55" stroke="rgba(239,68,68,0.2)" strokeWidth="0.8"/>
          {/* Seismograph waveform */}
          <polyline
            points={Array.from({length:120},(_,i)=>{
              const x = 20 + i*5.3;
              const pw = pWave(i*5, t);
              const sw = sWave(i*5, t);
              return `${x},${55 + pw + sw}`;
            }).join(' ')}
            fill="none" stroke="rgba(239,68,68,0.5)" strokeWidth="1.5"/>
          {/* P-wave marker */}
          <line x1="195" y1="20" x2="195" y2="90" stroke="rgba(239,68,68,0.4)" strokeWidth="1" strokeDasharray="3 3"/>
          <text x="198" y="32" fontSize="7" fill="rgba(239,68,68,0.6)" fontFamily="monospace">P-wave</text>
          {/* S-wave marker */}
          <line x1="350" y1="20" x2="350" y2="90" stroke="rgba(251,146,60,0.4)" strokeWidth="1" strokeDasharray="3 3"/>
          <text x="353" y="32" fontSize="7" fill="rgba(251,146,60,0.6)" fontFamily="monospace">S-wave</text>
          {/* Station nodes */}
          {[60, 200, 350, 490, 630].map((x, i) => (
            <circle key={i} cx={x} cy={i<2?48:i<4?62:55} r="4" fill="rgba(239,68,68,0.1)" stroke="rgba(239,68,68,0.4)" strokeWidth="1"
              opacity={0.5+Math.sin(t/22+i)*0.3}/>
          ))}
          {/* CRTA receipt badge */}
          <rect x="590" y="38" width="70" height="18" rx="3" fill="rgba(239,68,68,0.05)" stroke="rgba(239,68,68,0.25)" strokeWidth="0.8"/>
          <text x="625" y="50" fontSize="6" fill="rgba(239,68,68,0.6)" textAnchor="middle" fontFamily="monospace">PWT-CR→ACA</text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-red-500/10"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','900px'], height:['30px','900px'], opacity:[0.35,0] }}
            transition={{ duration:5, repeat:Infinity, delay:n*1.25, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const EEW_INNOVATIONS = [
  {
    id:'GP-#276', code:'PWT-CR', family:'FAM-EEW',
    title:'P-Wave Onset CRTA Tag',
    standard:'USGS ShakeAlert · ASCE 7-22 · IEEE 693 Seismic Qualification',
    desc:'The first-arrival P-wave onset time, amplitude envelope, dominant frequency, and seismic station identifier — sealed into a CRTA receipt within a sub-10ms attestation window of sensor trigger. The fundamental accountability gap in USGS ShakeAlert is that the alert generation chain from seismic sensor to alert issuance has no adversarially verifiable evidence binding: any intermediate node can modify onset times, amplitudes, or station identifiers without producing a detectable divergence. The 2001 Nisqually earthquake (Mw 6.8, Washington State) caused $305 million in damage — facilities that had seismic shutoff systems could not prove to their insurers that the shutoffs had actually activated in response to the seismic event and not independently. The PWT-CR seals the raw P-wave onset data at the sensor node: the onset timestamp (UTC with sub-ms precision), the seismic station FDSN network/station code, the vertical-component amplitude at onset, and the dominant frequency — binding all four into a CRTA receipt that propagates forward to magnitude estimation and alert relay.',
    ext:'Extends NeurPac CRTA iterative chain (GP-#154)',
    color:'text-red-400', border:'border-red-500/30', bg:'bg-red-500/6',
    icon:<Radio className="w-5 h-5"/>,
  },
  {
    id:'GP-#277', code:'MEC-CR', family:'FAM-EEW',
    title:'Magnitude Estimate Chain Receipt',
    standard:'USGS ShakeAlert ML · ANSS · Pacific NW Seismic Network',
    desc:'Real-time moment magnitude (Mw) estimate, the 95% confidence interval on the estimate, the algorithm version used (FinDer/EPIC/G-larmS/Point Source), the number of contributing stations, and the estimate latency from P-wave onset — sealed per estimate update cycle. ShakeAlert issues magnitude estimates that update as more stations contribute data — each update can revise the magnitude significantly. The 2011 Virginia earthquake (Mw 5.8) was initially estimated at 5.4 by some algorithms, causing facilities using the lower estimate to not activate their seismic protocols. The MEC-CR seals each magnitude estimate at the time it was issued: the algorithm version, the station count contributing to that estimate, the confidence interval, and the estimate latency. A facility that activated its seismic response protocol based on an Mw 6.2 estimate can prove to its insurer that the estimate it received was Mw 6.2 with a specific confidence interval at a specific latency — not a later-revised Mw 5.8 that might fall below its response threshold.',
    ext:'Extends VeriGate consensus receipt family (GP-#027)',
    color:'text-rose-400', border:'border-rose-500/30', bg:'bg-rose-500/6',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#278', code:'ACA-CR', family:'FAM-EEW',
    title:'Actuator Command Attestation',
    standard:'FEMA P-2090 · IBC §1613 · OES Facility Response Plan',
    desc:'The actuator command identifier (elevator hold, gas shutoff, rail brake, fire door release, HVAC isolation), the command timestamp, the receiving facility identifier, the alert identifier that triggered the command, and the actuator acknowledgment status — sealed per command issuance. A hospital in a seismic zone is required to have a seismic response plan under FEMA P-2090 and California Office of Emergency Services requirements. When an earthquake occurs, the hospital must be able to demonstrate that its seismic response protocols activated correctly — but without adversarially verifiable evidence of the command chain from ShakeAlert alert to facility actuator, the hospital cannot prove to regulators or insurers that the activation was triggered by the seismic event and occurred at the claimed time. The ACA-CR seals the full command chain: which alert triggered it, what the command was, when it was issued, and whether the actuator acknowledged — binding the ShakeAlert alert ID, the facility identifier, and the actuator response into one tamper-evident receipt.',
    ext:'Extends OPM-CR compliance manifest (GP-#162)',
    color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/6',
    icon:<Building2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#279', code:'SRB-CR', family:'FAM-EEW',
    title:'ShakeAlert Relay Binding',
    standard:'USGS ShakeAlert DM · FDSN · ANSS Backbone',
    desc:'The official USGS ShakeAlert decision module (DM) alert identifier, the alert version (since ShakeAlert updates alerts as more data arrives), the message latency from P-wave onset to alert delivery, the relay node identifier, and the delivery timestamp at the facility receiving node — sealed per alert relay. The ShakeAlert system issues alerts through a relay chain: USGS Decision Module → regional relay nodes → facility receiving systems. Each relay node can introduce latency, modify alert parameters, or drop alert updates. The accountability gap at each relay node is that there is no adversarially verifiable evidence binding the USGS alert ID to the specific alert version and parameters that the facility actually received. The SRB-CR closes this gap: the USGS alert ID, the alert version, the parameters as received at the facility node, and the delivery latency are sealed at the facility receiving node — producing a receipt that a USGS or FEMA investigator can use to verify the relay chain integrity after an event.',
    ext:'Extends NeurPac CRTA iterative chain (GP-#154)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<Zap className="w-5 h-5"/>,
  },
  {
    id:'GP-#280', code:'SIT-CR', family:'FAM-EEW',
    title:'Seismic Intensity Compliance Tag',
    standard:'IBC §1613 · ASCE 7-22 · CBC · FEMA P-2090',
    desc:'The Modified Mercalli Intensity (MMI) at the facility location, the mapped seismic design category (SDC A through F) per ASCE 7-22 and the 2022 IBC, the mapped spectral acceleration values (Ss and S1) from the USGS National Seismic Hazard Model, and whether the observed seismic intensity exceeded the facility\'s design basis — sealed per seismic event. Building code seismic compliance requires that a facility\'s structural system be designed for the seismic design category (SDC) at its location. When an earthquake occurs and damages a facility, the facility owner faces potential liability if the observed shaking exceeded the design basis — but insurers and regulators need adversarially verifiable evidence of what the actual MMI was at the facility location, mapped against the IBC/ASCE 7 design parameters the facility was built to. The SIT-CR seals the event MMI at the facility GPS coordinates, the USGS ShakeMap version used to estimate it, and the comparison against the facility\'s SDC design parameters — producing a compliance tag that binds the observed seismic intensity to the applicable building code requirements.',
    ext:'Extends ZeroClaw GPC-CR deployment attestation (GP-#143)',
    color:'text-yellow-400', border:'border-yellow-500/30', bg:'bg-yellow-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
  {
    id:'GP-#281', code:'MSC-CR', family:'FAM-EEW',
    title:'Multi-Station Consensus Receipt',
    standard:'USGS ShakeAlert · ANSS · Pacific NW Seismic Network · SCSN',
    desc:'The N-of-M contributing station set, the individual PWT-CR receipt roots from each contributing station, the consensus magnitude and location estimate, the Byzantine fault tolerance status (how many stations could fail or produce erroneous data without changing the consensus), and the consensus latency — sealed per ShakeAlert alert issuance. Single-sensor seismic alarms produce unacceptable false alarm rates — the USGS ShakeAlert system requires data from multiple stations before issuing an alert. The accountability gap is that without adversarially verifiable evidence of which stations contributed to a specific alert, a facility receiving the alert cannot verify that the alert met the minimum station-count threshold or that the contributing stations were not producing erroneous data. The MSC-CR seals the exact contributing station set for each alert: the PWT-CR root from each contributing station, the Byzantine fault tolerance status (N contributing stations, M required for consensus, K erroneous stations tolerated), and the consensus confidence interval — binding the multi-station consensus into one receipt that a USGS or FEMA investigator can verify as adversarially sound.',
    ext:'Bridges all FAM-EEW receipts into unified seismic event root',
    color:'text-emerald-400', border:'border-emerald-500/30', bg:'bg-emerald-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
];

type AlertStatus = 'NOMINAL'|'WATCH'|'WARNING'|'ALERT';
const ALT_CLS: Record<AlertStatus,string> = {
  NOMINAL:'text-emerald-400', WATCH:'text-yellow-400', WARNING:'text-orange-400', ALERT:'text-red-400 font-bold',
};

interface EewTick {
  tick: number;
  station: string;
  mw: number;
  mwConf: number;
  mmi: number;
  alertLatencyMs: number;
  stationsContributing: number;
  actuatorCmd: string;
  alertId: string;
  pwtTag: string;
  mecTag: string;
  mscTag: string;
  status: AlertStatus;
  verdict: 'NOMINAL'|'ALERT';
}

const STATIONS = ['PNSN.SEA','SCSN.LAF','USGS.BKS','ANSS.DEC','PNSN.YEL','SCSN.OAK'];
const ACTUATORS = ['Elevator hold','Gas shutoff','Rail brake','HVAC isolate','Fire door release','Overhead crane stop'];

function buildEewTick(tick: number): EewTick {
  const station = STATIONS[djb2(`st-${tick}`) % 6];
  const mw = sf(2.1, 7.8, `mw-${tick}`);
  const mwConf = sf(0.12, 0.55, `mc-${tick}`);
  const mmi = Math.min(12, Math.round(mw * 1.5 - 0.8 + sf(-0.5, 0.5, `mi-${tick}`)));
  const alertLatencyMs = Math.round(sf(3.2, 28.0, `al-${tick}`) * 100) / 100;
  const stationsContributing = 2 + (djb2(`sc-${tick}`) % 8);
  const actuatorCmd = ACTUATORS[djb2(`ac-${tick}`) % 6];
  const alertId = 'SA-' + djb2(`ai-${tick}`).toString(16).toUpperCase().slice(0,8);
  const pwtTag = mockTag(`PWT-${tick}-${station}-${mw.toFixed(3)}`);
  const mecTag = mockTag(`MEC-${tick}-${pwtTag}-${stationsContributing}`);
  const mscTag = mockTag(`MSC-${tick}-${mecTag}-${alertId}`);
  const status: AlertStatus = mw >= 6.5 ? 'ALERT' : mw >= 5.0 ? 'WARNING' : mw >= 3.5 ? 'WATCH' : 'NOMINAL';
  return { tick, station, mw, mwConf, mmi, alertLatencyMs, stationsContributing, actuatorCmd, alertId, pwtTag, mecTag, mscTag, status, verdict: mw >= 5.0 ? 'ALERT' : 'NOMINAL' };
}

function SeismicDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<EewTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildEewTick(t), ...prev].slice(0, 18)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1700); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/8 px-3 py-1 text-xs font-mono text-red-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>PWT-CR · MEC-CR · ACA-CR · SRB-CR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Earthquake Early Warning Gate — ShakeAlert Attestation Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">P-wave onset · magnitude estimate · actuator command · ShakeAlert relay binding · multi-station consensus per seismic event</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-red-500/40 text-red-400 hover:bg-red-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'Mw Estimate', value:`Mw ${latest.mw.toFixed(1)}`, cls:latest.mw>=6.5?'text-red-400 font-bold':latest.mw>=5?'text-orange-400':latest.mw>=3.5?'text-yellow-400':'text-emerald-400', sub:`±${latest.mwConf.toFixed(2)} 95% CI`, alarm:latest.mw>=5 },
            { label:'MMI at Facility', value:`MMI ${latest.mmi}`, cls:latest.mmi>=8?'text-red-400 font-bold':latest.mmi>=6?'text-orange-400':latest.mmi>=4?'text-yellow-400':'text-emerald-400', sub:`ASCE 7-22 SDC: ${latest.mmi>=8?'F':latest.mmi>=6?'D/E':latest.mmi>=4?'C':'A/B'}`, alarm:latest.mmi>=6 },
            { label:'Alert Latency', value:`${latest.alertLatencyMs.toFixed(1)}ms`, cls:latest.alertLatencyMs>20?'text-orange-400':latest.alertLatencyMs>12?'text-yellow-400':'text-emerald-400', sub:`${latest.stationsContributing} stations · ${latest.station}`, alarm:latest.alertLatencyMs>20 },
            { label:'Actuator Command', value:latest.actuatorCmd, cls:latest.verdict==='ALERT'?'text-red-400 font-bold':'text-muted-foreground', sub:`Alert ${latest.alertId}`, alarm:latest.verdict==='ALERT' },
          ].map(({ label, value, cls, sub, alarm }) => (
            <div key={label} className={`rounded-xl border p-4 ${alarm ? 'border-red-500/40 bg-red-500/5' : 'border-border/40 bg-muted/5'}`}>
              <p className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-wider mb-1">{label}</p>
              <p className={`font-mono text-sm font-bold ${cls}`}>{value}</p>
              <p className="text-[10px] text-muted-foreground/60 mt-1">{sub}</p>
            </div>
          ))}
        </div>
      )}

      {latest && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/4 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">MSC-CR Receipt — USGS ShakeAlert / IBC §1613 Facility View</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='NOMINAL'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.status}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'pwtTag',   v:latest.pwtTag,   cls:'text-red-400' },
              { k:'mecTag',   v:latest.mecTag,   cls:'text-rose-400' },
              { k:'mscTag',   v:latest.mscTag,   cls:'text-emerald-400' },
              { k:'alertId',  v:latest.alertId,  cls:'text-amber-400' },
              { k:'stations', v:`${latest.stationsContributing}-of-6 contributing · BFT: ${Math.max(0,latest.stationsContributing-3)}-fault tolerant`, cls:'' },
              { k:'actuator', v:latest.verdict==='ALERT'?`${latest.actuatorCmd} — COMMANDED`:'no command issued', cls:latest.verdict==='ALERT'?'text-red-400 font-bold':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">MSC-CR chain log — seismic event receipt per alert cycle</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">PWT+MEC+ACA+SRB · CRTA per ShakeAlert</span>
        </div>
        <div className="max-h-52 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.22 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-red-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='NOMINAL'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.status}</span>
                <span className="shrink-0 font-mono">Mw {m.mw.toFixed(1)}</span>
                <span className="shrink-0 text-muted-foreground/60">MMI {m.mmi}</span>
                <span className="shrink-0 text-muted-foreground/60">{m.alertLatencyMs.toFixed(1)}ms</span>
                {m.verdict==='ALERT' && <span className="shrink-0 text-red-400 font-bold text-[10px]">⚠ ALERT</span>}
                <span className="text-red-400/70 truncate">{m.mscTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'USGS ShakeAlert DM', clause:'Alert ID binding — sensor to alert relay chain', pcm:'SRB-CR', id:'GP-#279', color:'text-amber-400' },
  { std:'USGS ShakeAlert ML', clause:'Magnitude estimate confidence interval per station set', pcm:'MEC-CR', id:'GP-#277', color:'text-rose-400' },
  { std:'ASCE 7-22 §11', clause:'Seismic Design Category mapping per observed MMI', pcm:'SIT-CR', id:'GP-#280', color:'text-yellow-400' },
  { std:'IBC §1613', clause:'Site seismic intensity vs. design basis compliance', pcm:'SIT-CR', id:'GP-#280', color:'text-yellow-400' },
  { std:'FEMA P-2090', clause:'Facility seismic response plan activation evidence', pcm:'ACA-CR', id:'GP-#278', color:'text-orange-400' },
  { std:'IEEE 693', clause:'Seismic qualification of substation equipment', pcm:'PWT-CR', id:'GP-#276', color:'text-red-400' },
  { std:'ANSS Backbone', clause:'Multi-station consensus Byzantine fault tolerance', pcm:'MSC-CR', id:'GP-#281', color:'text-emerald-400' },
  { std:'Pacific NW Seismic Network', clause:'P-wave onset attestation per FDSN station', pcm:'PWT-CR', id:'GP-#276', color:'text-red-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-EEW PWT + MEC + ACA + SRB', to:'MSC-CR · GP-#281', desc:'P-wave onset receipts from N contributing stations, the magnitude estimate confidence receipt, the facility actuator command receipt, and the ShakeAlert relay binding sealed into one multi-station consensus receipt per alert. A FEMA investigator reviewing facility response compliance after an earthquake gets one chain receipt per event: which stations contributed, what Mw estimate they produced, what alert the facility received, and what actuator commands were issued — all sealed at the time each event occurred, all bridging into one seismic event root.', color:'border-emerald-500/30 text-emerald-400' },
  { from:'FAM-EEW ACA-CR + SIT-CR', to:'Facility Liability Compliance Root', desc:'Actuator command receipts forward to seismic intensity compliance tags: the actuator command timestamp in ACA-CR can be compared against the P-wave arrival at the facility location in PWT-CR to verify the response time. The SIT-CR confirms whether the observed MMI at the facility location exceeded the facility\'s seismic design category — giving insurers and regulators adversarially verifiable evidence of both the event intensity and the facility response timing.', color:'border-orange-500/30 text-orange-400' },
  { from:'FAM-EEW MSC-CR + ZeroClaw GPC-CR', to:'Critical Infrastructure Cross-Domain Root', desc:'Seismic early warning bridges into GPC-CR alongside pipeline integrity, nuclear water wells, and power grid chains. A critical infrastructure protection analyst reviewing cross-system seismic response can verify that pipeline isolation commands (FAM-PLK LZR-CR), power grid protection relay activations (FAM-PG), and facility actuator commands (FAM-EEW ACA-CR) all occurred in the correct sequence after the confirmed seismic event — all from one cross-domain root.', color:'border-red-500/30 text-red-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'USGS ShakeAlert Alert ID Binding — Sensor to Relay', receipt:'SRB-CR', color:'text-amber-400' },
    { std:'ASCE 7-22 Seismic Design Category SDC A–F Mapping', receipt:'SIT-CR', color:'text-yellow-400' },
    { std:'IBC §1613 Site Seismic Intensity vs Design Basis', receipt:'SIT-CR', color:'text-yellow-400' },
    { std:'FEMA P-2090 Facility Seismic Response Plan', receipt:'ACA-CR', color:'text-orange-400' },
    { std:'IEEE 693 Seismic Qualification of Substations', receipt:'PWT-CR', color:'text-red-400' },
    { std:'ANSS Backbone Multi-Station Byzantine Consensus', receipt:'MSC-CR', color:'text-emerald-400' },
    { std:'USGS ShakeAlert ML Magnitude Confidence Interval', receipt:'MEC-CR', color:'text-rose-400' },
    { std:'Pacific NW Seismic Network P-Wave Onset FDSN', receipt:'PWT-CR', color:'text-red-400' },
  ];
  const [pos, setPos] = useState(0);
  useEffect(() => { const id = setInterval(() => setPos(p => p - 1), 30); return () => clearInterval(id); }, []);
  const repeated = [...items, ...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-red-500/15 py-2.5 mb-10 bg-red-500/3">
      <div className="flex gap-10 whitespace-nowrap text-[11px] font-mono" style={{ transform:`translateX(${pos % 960}px)`, transition:'none' }}>
        {repeated.map((item, i) => (
          <span key={i} className="flex items-center gap-2 shrink-0">
            <span className={item.color}>{item.receipt}</span>
            <span className="text-muted-foreground/50">·</span>
            <span className="text-muted-foreground/60">{item.std}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function SeismicChain() {
  const [open, setOpen] = useState<string|null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header/>
      <main className="pt-20">

        {/* Hero */}
        <section className="relative min-h-[38vh] flex items-center overflow-hidden border-b border-border/30">
          <HeroEEW/>
          <div className="relative z-10 max-w-5xl mx-auto px-6 py-14">
            <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration:0.5 }}
              className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/8 px-3 py-1 text-xs font-mono text-red-400 mb-5">
              <Radio className="w-3 h-3"/>
              FAM-EEW · GP-#276–#281 · USGS ShakeAlert · IBC §1613
            </motion.div>
            <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ duration:0.5, delay:0.05 }}
              className="text-4xl sm:text-5xl font-black tracking-tight mb-4">
              Earthquake Early<br/><span className="text-red-400">Warning Chain</span>
            </motion.h1>
            <motion.p variants={fade} initial="hidden" animate="show" transition={{ duration:0.5, delay:0.1 }}
              className="text-base text-muted-foreground max-w-2xl mb-2">
              P-wave onset · magnitude estimate · facility actuator command · ShakeAlert relay binding · multi-station consensus — all attested per event, sealed into one IBC/ASCE-compliant seismic response bundle.
            </motion.p>
            <motion.p variants={fade} initial="hidden" animate="show" transition={{ duration:0.5, delay:0.15 }}
              className="text-xs text-muted-foreground/60 max-w-2xl font-mono">
              The problem: USGS ShakeAlert has no adversarially verifiable evidence binding the seismic sensor to the facility actuator command. Facilities cannot prove to insurers or regulators that their seismic response protocols activated correctly in response to the actual seismic event — or that the alert they received was the official USGS alert and not a relay artifact.
            </motion.p>

            <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration:0.5, delay:0.2 }}
              className="flex flex-wrap gap-4 mt-7">
              {[
                { label:'6 Innovations', sub:'GP-#276–#281' },
                { label:'ShakeAlert Binding', sub:'USGS DM relay chain' },
                { label:'IBC §1613', sub:'Seismic design compliance' },
                { label:'Last-Mile Gap', sub:'Sensor→actuator attested' },
              ].map(({ label, sub }) => (
                <div key={label} className="border border-red-500/20 rounded-lg px-4 py-2.5 bg-red-500/5">
                  <p className="text-sm font-bold text-red-400">{label}</p>
                  <p className="text-[10px] font-mono text-muted-foreground/60">{sub}</p>
                </div>
              ))}
            </motion.div>
          </div>
        </section>

        <ComplianceTicker/>

        {/* Demo */}
        <SeismicDemo/>

        {/* Innovations */}
        <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
          <div className="mb-7">
            <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/40 mb-1">FAM-EEW — Earthquake Early Warning Chain</p>
            <h2 className="text-2xl font-bold">6 Innovations — GP-#276 through GP-#281</h2>
          </div>
          <div className="flex flex-col gap-3">
            {EEW_INNOVATIONS.map((inv) => (
              <motion.div key={inv.id} variants={fade} initial="hidden" whileInView="show" viewport={{ once:true }}
                className={`rounded-xl border ${inv.border} ${inv.bg} overflow-hidden`}>
                <button
                  type="button"
                  className="w-full text-left px-5 py-4 flex items-start gap-4"
                  onClick={() => setOpen(open===inv.id?null:inv.id)}
                >
                  <div className={`mt-0.5 shrink-0 ${inv.color}`}>{inv.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className={`text-[10px] font-mono uppercase tracking-widest ${inv.color}`}>{inv.id} · {inv.code}</span>
                      <span className="text-[9px] font-mono text-muted-foreground/40 uppercase tracking-wider border border-border/40 rounded px-1.5 py-px">preparing</span>
                    </div>
                    <p className="font-bold text-sm mt-0.5">{inv.title}</p>
                    <p className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">{inv.standard}</p>
                  </div>
                  <ArrowRight className={`w-4 h-4 shrink-0 mt-1 text-muted-foreground/40 transition-transform ${open===inv.id?'rotate-90':''}`}/>
                </button>
                <AnimatePresence>
                  {open===inv.id && (
                    <motion.div initial={{ height:0, opacity:0 }} animate={{ height:'auto', opacity:1 }} exit={{ height:0, opacity:0 }} transition={{ duration:0.2 }}>
                      <div className="px-5 pb-5 border-t border-border/20 pt-4">
                        <p className="text-sm text-muted-foreground/85 leading-relaxed mb-3">{inv.desc}</p>
                        <p className="text-[10px] font-mono text-muted-foreground/40">{inv.ext}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Chain bridges */}
        <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/40 mb-5">Chain Bridges</p>
          <div className="flex flex-col gap-4">
            {CHAIN_BRIDGES.map((b, i) => (
              <div key={i} className={`rounded-xl border ${b.color} bg-background/40 p-5`}>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-[10px] font-mono text-muted-foreground/50">{b.from}</span>
                  <ArrowRight className="w-3 h-3 text-muted-foreground/40"/>
                  <span className={`text-[10px] font-mono font-bold ${b.color.split(' ')[1]}`}>{b.to}</span>
                </div>
                <p className="text-xs text-muted-foreground/75 leading-relaxed">{b.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Compliance table */}
        <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/40 mb-5">Regulatory Coverage</p>
          <div className="rounded-xl border border-border/40 overflow-hidden">
            <div className="grid grid-cols-4 gap-0 px-4 py-2 border-b border-border/40 text-[9px] font-mono uppercase tracking-widest text-muted-foreground/40">
              <span>Standard</span><span>Clause</span><span>Receipt</span><span>Patent</span>
            </div>
            {COMPLIANCE_ROWS.map((row, i) => (
              <div key={i} className={`grid grid-cols-4 gap-0 px-4 py-2.5 text-[11px] font-mono border-b border-border/20 last:border-0 ${i%2===0?'bg-muted/3':''}`}>
                <span className="text-muted-foreground/70 truncate pr-2">{row.std}</span>
                <span className="text-muted-foreground/60 truncate pr-2">{row.clause}</span>
                <span className={`font-bold ${row.color}`}>{row.pcm}</span>
                <span className="text-muted-foreground/50">{row.id}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Honesty footer */}
        <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
          <div className="rounded-xl border border-border/40 bg-muted/5 p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-muted-foreground/50 mt-0.5 shrink-0"/>
              <div className="space-y-2 text-xs text-muted-foreground/65 leading-relaxed">
                <p><strong className="text-foreground/80">What this page demonstrates:</strong> Browser-simulated PCM receipt chain for earthquake early warning attestation. The demo generates deterministic mock tags (djb2 hash, not cryptographic) illustrating the receipt structure — not real seismic sensor data or USGS ShakeAlert alerts.</p>
                <p><strong className="text-foreground/80">What FAM-EEW claims:</strong> The six innovations describe novel receipt-chain architectures for binding seismic sensor readings to facility actuator commands with adversarially verifiable evidence. All six are in "preparing" stage — patent applications not yet filed.</p>
                <p><strong className="text-foreground/80">What FAM-EEW does not claim:</strong> This system does not replace USGS ShakeAlert, does not provide earthquake prediction capability, does not certify seismic structural compliance, and does not constitute an approved early warning system under any federal or state seismic program. Seismic Design Category determinations require a licensed structural engineer using site-specific ground motion analysis per ASCE 7-22.</p>
                <p><strong className="text-foreground/80">USGS ShakeAlert reference:</strong> ShakeAlert is an operational product of the USGS Advanced National Seismic System. FAM-EEW addresses the accountability gap in the relay chain from USGS alert issuance to facility actuator response — it is not affiliated with, endorsed by, or approved by USGS.</p>
                <p><strong className="text-foreground/80">Nisqually and Virginia earthquake references:</strong> Factual descriptions drawn from USGS event records and published NTSB/FEMA after-action reports. Damage figures reflect published estimates and are cited for context, not as benchmarks for FAM-EEW performance.</p>
              </div>
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
