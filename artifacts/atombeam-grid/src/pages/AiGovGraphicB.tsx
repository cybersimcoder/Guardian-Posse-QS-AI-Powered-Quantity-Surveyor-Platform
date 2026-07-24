// AI Governance × PCM — Variant B: Coverage Matrix
// FAM-* families (rows) × AI lifecycle stages (columns) heatmap

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function tag(s: string) {
  return djb2(s).toString(16).padStart(8,'0').slice(0,6) + '…';
}

const FAMILIES = [
  { id:'APV', name:'AI Procurement Audit', color:'#818cf8', border:'border-indigo-500/40', bg:'bg-indigo-500', patents:'GP-#264–#269', receipts:['VND-CR','BNK-SR','LOC-AR','CTR-CR','PRC-BR','APV-PR'] },
  { id:'TDP', name:'Training Data Provenance', color:'#a78bfa', border:'border-violet-500/40', bg:'bg-violet-500', patents:'GP-#240–#245', receipts:['TDH-CR','SRC-CR','LBL-CR','SLS-CR','TDC-BR','TDP-PR'] },
  { id:'MDS', name:'Model Drift Surveillance', color:'#60a5fa', border:'border-blue-500/40', bg:'bg-blue-500', patents:'GP-#246–#251', receipts:['MDR-CR','DVR-CR','PSR-CR','RCR-CR','MDB-BR','MDS-PR'] },
  { id:'AIG', name:'AI Inference Governance', color:'#22d3ee', border:'border-cyan-500/40', bg:'bg-cyan-500', patents:'GP-#234–#239', receipts:['INF-CR','QUO-CR','EMB-CR','CTX-CR','IGC-BR','AIG-PR'] },
  { id:'AEX', name:'Explainability & Contestation', color:'#f472b6', border:'border-pink-500/40', bg:'bg-pink-500', patents:'GP-#252–#257', receipts:['EXP-CR','CNT-CR','ALT-CR','AFR-CR','EXB-BR','AEX-PR'] },
  { id:'ARI', name:'AI Incident Reporting', color:'#fb923c', border:'border-orange-500/40', bg:'bg-orange-500', patents:'GP-#258–#263', receipts:['INC-CR','ESC-CR','REM-CR','RCA-CR','IRB-BR','ARI-PR'] },
];

const STAGES = [
  { label:'Procurement', sub:'Vendor eval' },
  { label:'Training Data', sub:'Data sourcing' },
  { label:'Model Training', sub:'Fit + eval' },
  { label:'Deployment', sub:'Release gate' },
  { label:'Inference', sub:'Per-decision' },
  { label:'Decision', sub:'Output + XAI' },
  { label:'Incident', sub:'Failure resp.' },
  { label:'GPC-CR Root', sub:'Bundle' },
];

// coverage[famIdx][stageIdx] = receipt code or null
const COVERAGE: (string|null)[][] = [
  ['VND-CR',  null,     null,     'CTR-CR', null,     null,     null,     'APV-PR'],
  [null,      'TDH-CR', 'LBL-CR', null,     null,     null,     null,     'TDP-PR'],
  [null,      null,     'MDR-CR', 'DVR-CR', 'PSR-CR', null,     null,     'MDS-PR'],
  [null,      null,     null,     null,     'INF-CR', 'QUO-CR', null,     'AIG-PR'],
  [null,      null,     null,     null,     null,     'EXP-CR', 'CNT-CR', 'AEX-PR'],
  [null,      null,     null,     null,     null,     null,     'INC-CR', 'ARI-PR'],
];

export default function AiGovGraphicB() {
  const [t, setT] = useState(0);
  const [pulse, setPulse] = useState<[number,number]|null>(null);
  useEffect(() => { const id = setInterval(() => setT(p => p+1), 60); return () => clearInterval(id); }, []);
  useEffect(() => {
    const covered: [number,number][] = [];
    COVERAGE.forEach((row, ri) => row.forEach((cell, ci) => { if(cell) covered.push([ri,ci]); }));
    let i = 0;
    const id = setInterval(() => { setPulse(covered[i % covered.length]); i++; }, 700);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="w-full h-screen bg-[#070710] overflow-hidden flex flex-col font-mono select-none p-6">

      {/* Title */}
      <div className="text-center mb-5">
        <p className="text-[13px] uppercase tracking-[0.35em] text-white/60 mb-1">Guardian Posse™ VeriGate</p>
        <h1 className="text-2xl font-black tracking-tight text-white">
          AI Governance <span className="text-cyan-400">Coverage Matrix</span>
        </h1>
        <p className="text-[13px] text-white/65 mt-1 tracking-wider">FAM-* Inspector Chains × AI Lifecycle Stages · CRTA Receipt per Cell</p>
      </div>

      {/* Matrix */}
      <div className="flex-1 flex flex-col">
        {/* Column headers */}
        <div className="flex mb-1 ml-[200px]">
          {STAGES.map((s, ci) => (
            <div key={ci} className={`flex-1 text-center px-1 ${ci === 7 ? 'bg-emerald-500/8 rounded-t border-t border-x border-emerald-500/20' : ''}`}>
              <p className="text-[13px] font-bold uppercase tracking-wider text-white/70 leading-tight">{s.label}</p>
              <p className="text-[8px] text-white/55">{s.sub}</p>
            </div>
          ))}
        </div>

        {/* Rows */}
        <div className="flex flex-col gap-1.5 flex-1">
          {FAMILIES.map((fam, ri) => (
            <div key={fam.id} className="flex items-center gap-2 flex-1">
              {/* Row label */}
              <div className="w-[196px] shrink-0 flex items-center gap-2 pr-3">
                <div className="w-1.5 h-full min-h-[36px] rounded-full" style={{ backgroundColor: fam.color + '60' }}/>
                <div>
                  <p className="text-[13px] font-bold" style={{ color: fam.color }}>FAM-{fam.id}</p>
                  <p className="text-[8px] text-white/65 leading-tight">{fam.name}</p>
                  <p className="text-[7px] text-white/45 mt-0.5 font-mono">{fam.patents}</p>
                </div>
              </div>

              {/* Cells */}
              {STAGES.map((_, ci) => {
                const receipt = COVERAGE[ri][ci];
                const isActive = pulse?.[0] === ri && pulse?.[1] === ci;
                const isRoot = ci === 7;
                return (
                  <div key={ci} className={`flex-1 h-full min-h-[52px] rounded border transition-all duration-300 flex flex-col items-center justify-center gap-0.5
                    ${receipt
                      ? isActive
                        ? `border-opacity-80 scale-105`
                        : `opacity-80`
                      : 'border-white/5 bg-white/2'
                    }
                    ${isRoot && receipt ? 'bg-emerald-500/8 border-emerald-500/30' : ''}
                  `}
                    style={receipt ? {
                      backgroundColor: isRoot ? undefined : `${fam.color}10`,
                      borderColor: isRoot ? undefined : isActive ? fam.color : `${fam.color}35`,
                      boxShadow: isActive ? `0 0 12px ${fam.color}35` : 'none',
                    } : {}}
                  >
                    {receipt ? (
                      <>
                        <p className="text-[13px] font-bold leading-none" style={{ color: isRoot ? '#10b981' : fam.color }}>{receipt}</p>
                        {isActive && (
                          <p className="text-[7px] font-mono text-white/55">{tag(`${ri}${ci}${Math.floor(t/12)}`)}</p>
                        )}
                        {!isActive && (
                          <div className="w-1 h-1 rounded-full mt-0.5" style={{ backgroundColor: isRoot ? '#10b98170' : `${fam.color}70` }}/>
                        )}
                      </>
                    ) : (
                      <div className="w-4 h-px bg-white/8"/>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Bottom stats */}
        <div className="flex justify-between items-end mt-3 ml-[200px]">
          {STAGES.map((_, ci) => {
            const count = COVERAGE.filter(row => row[ci] !== null).length;
            return (
              <div key={ci} className="flex-1 text-center">
                <p className={`text-[13px] font-bold ${ci === 7 ? 'text-emerald-400' : 'text-cyan-400'}`}>{count}</p>
                <p className="text-[7px] text-white/50">chain{count !== 1 ? 's' : ''}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom legend */}
      <div className="flex justify-center gap-5 mt-4 pb-1">
        {FAMILIES.map(f => (
          <div key={f.id} className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: f.color }}/>
            <span className="text-[13px] tracking-wider" style={{ color: f.color }}>FAM-{f.id}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
