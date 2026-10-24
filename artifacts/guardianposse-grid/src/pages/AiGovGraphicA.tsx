// AI Governance × PCM — Variant A: Pipeline Flow
// Horizontal lifecycle pipeline with FAM-* inspector chains above, CRTA receipts below

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function tag(seed: string) {
  return djb2(seed).toString(16).padStart(8,'0') + '…' + djb2(seed+'x').toString(16).slice(-4);
}

const FAMILIES = [
  { id:'APV', label:'AI Procurement\nAudit', color:'#818cf8', hex:'#818cf8', stage:0, receipts:['VND-CR','CTR-CR','APV-PR'] },
  { id:'TDP', label:'Training Data\nProvenance', color:'#a78bfa', hex:'#a78bfa', stage:1, receipts:['TDC-CR','SRC-CR','TDP-PR'] },
  { id:'MDS', label:'Model Drift\nSurveillance', color:'#60a5fa', hex:'#60a5fa', stage:2, receipts:['MDR-CR','DFT-CR','MDS-PR'] },
  { id:'AIG', label:'AI Inference\nGovernance', color:'#22d3ee', hex:'#22d3ee', stage:3, receipts:['INF-CR','QUO-CR','AIG-PR'] },
  { id:'AEX', label:'Explainability &\nContestation', color:'#f472b6', hex:'#f472b6', stage:4, receipts:['EXP-CR','CNT-CR','AEX-PR'] },
  { id:'ARI', label:'AI Incident\nReporting', color:'#fb923c', hex:'#fb923c', stage:5, receipts:['INC-CR','ESC-CR','ARI-PR'] },
];

const STAGES = [
  { label:'PROCUREMENT', sub:'Vendor claim\nsealing', idx:0 },
  { label:'TRAINING\nDATA', sub:'Provenance\nchain', idx:1 },
  { label:'MODEL\nDEPLOYMENT', sub:'Drift baseline\nset', idx:2 },
  { label:'INFERENCE', sub:'Per-decision\nattestation', idx:3 },
  { label:'DECISION\nOUTPUT', sub:'Explainability\nreceipt', idx:4 },
  { label:'INCIDENT\nRESPONSE', sub:'Escalation\nchain', idx:5 },
  { label:'GPC-CR\nROOT', sub:'Cross-domain\nbundle', idx:6 },
];

export default function AiGovGraphicA() {
  const [t, setT] = useState(0);
  const [activeTag, setActiveTag] = useState<number | null>(null);
  useEffect(() => {
    const id = setInterval(() => setT(p => p + 1), 50);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    let i = 0;
    const id = setInterval(() => { setActiveTag(i % 7); i++; }, 900);
    return () => clearInterval(id);
  }, []);

  const W = 1280, H = 800;
  const stageW = 148, stageGap = 28;
  const totalW = STAGES.length * stageW + (STAGES.length - 1) * stageGap;
  const startX = (W - totalW) / 2;
  const pipeY = H / 2 + 20;
  const stageX = (i: number) => startX + i * (stageW + stageGap) + stageW / 2;

  // particle along the pipeline spine
  const particleProgress = (t % 120) / 120;
  const particleX = startX + particleProgress * totalW;

  return (
    <div className="w-full h-screen bg-[#070710] overflow-hidden relative font-mono select-none">

      {/* Title */}
      <div className="absolute top-8 left-0 right-0 text-center z-10">
        <p className="text-[13px] uppercase tracking-[0.35em] text-white/60 mb-1">Guardian Posse™ VeriGate</p>
        <h1 className="text-2xl font-black tracking-tight text-white">
          AI Governance <span className="text-cyan-400">× PCM Chain</span>
        </h1>
        <p className="text-[13px] text-white/65 mt-1 tracking-wider">6 Inspector Chains · GP-#234–#269 · CRTA Receipt per Stage</p>
      </div>

      <svg width={W} height={H} className="absolute inset-0">
        {/* Pipeline spine */}
        <line x1={startX} y1={pipeY} x2={startX + totalW} y2={pipeY}
          stroke="rgba(34,211,238,0.15)" strokeWidth="2"/>

        {/* Travelling particle */}
        <circle cx={particleX} cy={pipeY} r="4" fill="#22d3ee" opacity={0.7}/>
        <circle cx={particleX} cy={pipeY} r="10" fill="none" stroke="#22d3ee" strokeWidth="1" opacity={0.2}/>

        {/* Secondary slower particle */}
        <circle cx={startX + ((t*0.3) % 120)/120 * totalW} cy={pipeY} r="2.5" fill="#818cf8" opacity={0.5}/>

        {STAGES.map((stage, i) => {
          const x = stageX(i);
          const fam = FAMILIES.find(f => f.stage === i);
          const color = fam ? fam.color : '#10b981';
          const isActive = activeTag === i;
          const isLast = i === 6;

          return (
            <g key={i}>
              {/* Connector line segment (before this node) */}
              {i > 0 && (
                <line
                  x1={stageX(i-1) + stageW/2 - 4} y1={pipeY}
                  x2={x - stageW/2 + 4} y2={pipeY}
                  stroke={`rgba(34,211,238,0.08)`} strokeWidth="1.5"/>
              )}

              {/* Stage node circle */}
              <circle cx={x} cy={pipeY} r={isActive ? 28 : 22}
                fill={`${color}18`} stroke={color}
                strokeWidth={isActive ? 2 : 1}
                opacity={isActive ? 1 : 0.6}
                style={{ transition: 'r 0.3s, opacity 0.3s' }}/>

              {/* Inner glow when active */}
              {isActive && (
                <circle cx={x} cy={pipeY} r={40}
                  fill="none" stroke={color} strokeWidth="1" opacity={0.15}/>
              )}

              {/* FAM badge above */}
              {fam && (
                <g>
                  <rect x={x - 44} y={pipeY - 130} width={88} height={48} rx={6}
                    fill={`${fam.color}12`} stroke={`${fam.color}40`} strokeWidth="1"/>
                  <text x={x} y={pipeY - 113} textAnchor="middle" fontSize="9" fontFamily="monospace"
                    fill={fam.color} fontWeight="700">FAM-{fam.id}</text>
                  {fam.label.split('\n').map((l, li) => (
                    <text key={li} x={x} y={pipeY - 100 + li*11} textAnchor="middle" fontSize="8" fontFamily="monospace" fill="rgba(255,255,255,0.55)">{l}</text>
                  ))}
                  {/* receipt badge */}
                  <rect x={x - 30} y={pipeY - 62} width={60} height={16} rx={3}
                    fill={`${fam.color}20`} stroke={`${fam.color}50`} strokeWidth="0.8"/>
                  <text x={x} y={pipeY - 52} textAnchor="middle" fontSize="7" fontFamily="monospace" fill={fam.color}>
                    {fam.receipts[1]}
                  </text>
                  {/* vertical connector from badge to node */}
                  <line x1={x} y1={pipeY - 45} x2={x} y2={pipeY - 28}
                    stroke={`${fam.color}35`} strokeWidth="1" strokeDasharray="3 2"/>
                </g>
              )}

              {/* Root node (last) different treatment */}
              {isLast && (
                <g>
                  <rect x={x - 44} y={pipeY - 130} width={88} height={48} rx={6}
                    fill={`#10b98118`} stroke={`#10b98140`} strokeWidth="1"/>
                  <text x={x} y={pipeY - 113} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="#10b981" fontWeight="700">GPC-CR</text>
                  <text x={x} y={pipeY - 100} textAnchor="middle" fontSize="8" fontFamily="monospace" fill="rgba(255,255,255,0.55)">Cross-domain</text>
                  <text x={x} y={pipeY - 89} textAnchor="middle" fontSize="8" fontFamily="monospace" fill="rgba(255,255,255,0.55)">root</text>
                  <rect x={x - 32} y={pipeY - 62} width={64} height={16} rx={3}
                    fill={`#10b98120`} stroke={`#10b98150`} strokeWidth="0.8"/>
                  <text x={x} y={pipeY - 52} textAnchor="middle" fontSize="7" fontFamily="monospace" fill="#10b981">GPC-CR · All</text>
                  <line x1={x} y1={pipeY - 45} x2={x} y2={pipeY - 28} stroke="#10b98135" strokeWidth="1" strokeDasharray="3 2"/>
                </g>
              )}

              {/* Stage label below */}
              {stage.label.split('\n').map((l, li) => (
                <text key={li} x={x} y={pipeY + 44 + li * 13} textAnchor="middle"
                  fontSize="9" fontFamily="monospace" fontWeight="700"
                  fill={isActive ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.5)'}>
                  {l}
                </text>
              ))}
              {stage.sub.split('\n').map((l, li) => (
                <text key={li} x={x} y={pipeY + 72 + li * 11} textAnchor="middle"
                  fontSize="7.5" fontFamily="monospace"
                  fill={isActive ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.25)'}>
                  {l}
                </text>
              ))}

              {/* Live receipt tag below (animated) */}
              {isActive && (
                <g>
                  <rect x={x - 55} y={pipeY + 98} width={110} height={20} rx={4}
                    fill="rgba(34,211,238,0.07)" stroke="rgba(34,211,238,0.3)" strokeWidth="0.8"/>
                  <text x={x} y={pipeY + 112} textAnchor="middle" fontSize="7" fontFamily="monospace" fill="rgba(34,211,238,0.8)">
                    {tag(`${i}-${Math.floor(t/18)}`)}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* CRTA chain spine label */}
        <text x={startX} y={pipeY + 148} fontSize="8" fontFamily="monospace" fill="rgba(34,211,238,0.4)" letterSpacing="2">
          CRTA CHAIN · PCM WEAR EPOCH · GP-#001 → GP-#269
        </text>

        {/* Bottom chain bar */}
        <rect x={startX} y={pipeY + 158} width={totalW} height={8} rx={4}
          fill="url(#chainGrad)" opacity={0.35}/>
        <defs>
          <linearGradient id="chainGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#818cf8"/>
            <stop offset="20%" stopColor="#a78bfa"/>
            <stop offset="40%" stopColor="#60a5fa"/>
            <stop offset="60%" stopColor="#22d3ee"/>
            <stop offset="80%" stopColor="#f472b6"/>
            <stop offset="100%" stopColor="#fb923c"/>
          </linearGradient>
        </defs>
      </svg>

      {/* Bottom legend */}
      <div className="absolute bottom-5 left-0 right-0 flex justify-center gap-5">
        {FAMILIES.map(f => (
          <div key={f.id} className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: f.color }}/>
            <span className="text-[13px] font-mono tracking-wider" style={{ color: f.color }}>FAM-{f.id}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-emerald-400"/>
          <span className="text-[13px] font-mono tracking-wider text-emerald-400">GPC-CR</span>
        </div>
      </div>
    </div>
  );
}
