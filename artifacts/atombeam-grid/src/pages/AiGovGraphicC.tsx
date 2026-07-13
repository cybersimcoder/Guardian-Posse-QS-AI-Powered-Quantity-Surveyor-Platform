// AI Governance × PCM — Variant C: Radial Hub
// PCM CRTA chain at center, 6 FAM-* inspector chains radiating outward

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function tag(s: string) {
  return djb2(s).toString(16).padStart(8,'0').slice(0,8) + '…' + djb2(s+'r').toString(16).slice(-4);
}

const FAMILIES = [
  { id:'APV', name:'AI Procurement\nAudit', color:'#818cf8', receipt:'APV-PR', stage:'Procurement', angle: -30, gp:'GP-#264–#269' },
  { id:'TDP', name:'Training Data\nProvenance', color:'#a78bfa', receipt:'TDP-PR', stage:'Training Data', angle: 30, gp:'GP-#240–#245' },
  { id:'MDS', name:'Model Drift\nSurveillance', color:'#60a5fa', receipt:'MDS-PR', stage:'Deployment', angle: 90, gp:'GP-#246–#251' },
  { id:'AIG', name:'AI Inference\nGovernance', color:'#22d3ee', receipt:'AIG-PR', stage:'Inference', angle: 150, gp:'GP-#234–#239' },
  { id:'AEX', name:'Explainability &\nContestation', color:'#f472b6', receipt:'AEX-PR', stage:'Decision Output', angle: 210, gp:'GP-#252–#257' },
  { id:'ARI', name:'AI Incident\nReporting', color:'#fb923c', receipt:'ARI-PR', stage:'Incident Report', angle: 270, gp:'GP-#258–#263' },
];

const toRad = (deg: number) => (deg * Math.PI) / 180;

export default function AiGovGraphicC() {
  const [t, setT] = useState(0);
  const [activeFam, setActiveFam] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);
  useEffect(() => {
    const id = setInterval(() => setActiveFam(p => (p + 1) % 6), 1100);
    return () => clearInterval(id);
  }, []);

  const cx = 640, cy = 400;
  const innerR = 90;
  const midR = 210;
  const outerR = 310;

  return (
    <div className="w-full h-screen bg-[#070710] overflow-hidden relative font-mono select-none">

      {/* Title */}
      <div className="absolute top-7 left-0 right-0 text-center z-10">
        <p className="text-[10px] uppercase tracking-[0.35em] text-white/30 mb-1">Guardian Posse™ VeriGate</p>
        <h1 className="text-2xl font-black tracking-tight text-white">
          PCM <span className="text-cyan-400">Receipt Chain</span> Hub
        </h1>
        <p className="text-[11px] text-white/40 mt-1 tracking-wider">6 Inspector Chains · 36 Innovations · All Bridging to GPC-CR Root</p>
      </div>

      <svg width={1280} height={800} className="absolute inset-0">
        {/* Outer ring faint */}
        <circle cx={cx} cy={cy} r={outerR + 28} fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1"/>
        <circle cx={cx} cy={cy} r={midR + 24} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1"/>

        {/* Slow rotating inner ring */}
        <g style={{ transformOrigin:`${cx}px ${cy}px`, transform:`rotate(${t*0.12}deg)` }}>
          <circle cx={cx} cy={cy} r={innerR + 14} fill="none" stroke="rgba(34,211,238,0.06)" strokeWidth="1.5" strokeDasharray="4 8"/>
        </g>

        {FAMILIES.map((fam, i) => {
          const angleRad = toRad(fam.angle);
          const isActive = i === activeFam;

          // Spoke endpoints
          const mx = cx + midR * Math.cos(angleRad);
          const my = cy + midR * Math.sin(angleRad);
          const ox = cx + outerR * Math.cos(angleRad);
          const oy = cy + outerR * Math.sin(angleRad);

          // Travelling pulse along spoke
          const pulseProgress = (t % 60) / 60;
          const pulseX = cx + (innerR + pulseProgress * (outerR - innerR)) * Math.cos(angleRad);
          const pulseY = cy + (innerR + pulseProgress * (outerR - innerR)) * Math.sin(angleRad);

          // Label positioning
          const labelX = cx + (outerR + 52) * Math.cos(angleRad);
          const labelY = cy + (outerR + 52) * Math.sin(angleRad);

          // Receipt box positioning
          const boxW = 88, boxH = 22;
          const receiptX = cx + (midR - 12) * Math.cos(angleRad) - boxW/2;
          const receiptY = cy + (midR - 12) * Math.sin(angleRad) - boxH/2;

          return (
            <g key={fam.id}>
              {/* Spoke line */}
              <line x1={cx + innerR * Math.cos(angleRad)} y1={cy + innerR * Math.sin(angleRad)}
                    x2={ox} y2={oy}
                    stroke={isActive ? fam.color : `${fam.color}30`}
                    strokeWidth={isActive ? 1.5 : 1}
                    strokeDasharray={isActive ? undefined : "5 4"}/>

              {/* Pulse travelling outward */}
              {isActive && (
                <>
                  <circle cx={pulseX} cy={pulseY} r={5} fill={fam.color} opacity={0.8}/>
                  <circle cx={pulseX} cy={pulseY} r={10} fill="none" stroke={fam.color} strokeWidth="0.8" opacity={0.3}/>
                </>
              )}

              {/* Mid receipt box */}
              <rect x={receiptX} y={receiptY} width={boxW} height={boxH} rx={4}
                fill={`${fam.color}${isActive ? '22' : '0d'}`}
                stroke={`${fam.color}${isActive ? '70' : '30'}`} strokeWidth="0.8"/>
              <text x={cx + (midR - 12) * Math.cos(angleRad)} y={receiptY + 14}
                textAnchor="middle" fontSize="8" fontFamily="monospace"
                fill={isActive ? fam.color : `${fam.color}90`} fontWeight="700">
                {fam.receipt}
              </text>

              {/* Outer node */}
              <circle cx={ox} cy={oy} r={isActive ? 20 : 16}
                fill={`${fam.color}15`} stroke={fam.color}
                strokeWidth={isActive ? 1.5 : 0.8}
                opacity={isActive ? 1 : 0.5}/>
              {isActive && (
                <circle cx={ox} cy={oy} r={28} fill="none" stroke={fam.color} strokeWidth="0.5" opacity={0.2}/>
              )}
              <text x={ox} y={oy + 3} textAnchor="middle" fontSize="8" fontFamily="monospace"
                fontWeight="700" fill={isActive ? fam.color : `${fam.color}80`}>
                {fam.id}
              </text>

              {/* Labels */}
              {fam.name.split('\n').map((l, li) => (
                <text key={li} x={labelX} y={labelY - 8 + li * 13}
                  textAnchor="middle" fontSize="8.5" fontFamily="monospace"
                  fill={isActive ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.35)'}
                  fontWeight={isActive ? '700' : '400'}>
                  {l}
                </text>
              ))}
              <text x={labelX} y={labelY + 20} textAnchor="middle" fontSize="7" fontFamily="monospace"
                fill={isActive ? fam.color : `${fam.color}50`}>
                {fam.stage}
              </text>
              <text x={labelX} y={labelY + 31} textAnchor="middle" fontSize="6.5" fontFamily="monospace"
                fill="rgba(255,255,255,0.2)">
                {fam.gp}
              </text>

              {/* Live tag when active */}
              {isActive && (
                <g>
                  <rect x={labelX - 52} y={labelY + 36} width={104} height={16} rx={3}
                    fill="rgba(255,255,255,0.03)" stroke={`${fam.color}35`} strokeWidth="0.7"/>
                  <text x={labelX} y={labelY + 48} textAnchor="middle" fontSize="6.5" fontFamily="monospace" fill={`${fam.color}90`}>
                    {tag(`${fam.id}-${Math.floor(t/20)}`)}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Center PCM core */}
        {/* Outer glow rings */}
        <circle cx={cx} cy={cy} r={innerR + 10} fill="none" stroke="rgba(34,211,238,0.08)" strokeWidth="1.5"/>
        <circle cx={cx} cy={cy} r={innerR} fill="rgba(34,211,238,0.06)" stroke="rgba(34,211,238,0.4)" strokeWidth="1.5"/>

        {/* Center text */}
        <text x={cx} y={cy - 22} textAnchor="middle" fontSize="11" fontFamily="monospace" fontWeight="800" fill="rgba(34,211,238,0.95)">PCM</text>
        <text x={cx} y={cy - 8} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="rgba(255,255,255,0.6)">CRTA</text>
        <text x={cx} y={cy + 6} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="rgba(255,255,255,0.6)">CHAIN</text>
        <text x={cx} y={cy + 24} textAnchor="middle" fontSize="7" fontFamily="monospace" fill="rgba(34,211,238,0.5)">GPC-CR ROOT</text>
        <text x={cx} y={cy + 36} textAnchor="middle" fontSize="6.5" fontFamily="monospace" fill="rgba(255,255,255,0.25)">GP-#143</text>

        {/* Slow rotating center glow */}
        <circle cx={cx} cy={cy} r={innerR - 10}
          fill="none" stroke="rgba(34,211,238,0.15)" strokeWidth="3"
          strokeDasharray="20 60"
          style={{ transformOrigin:`${cx}px ${cy}px`, transform:`rotate(${-t*0.2}deg)` }}/>
      </svg>

      {/* Stats footer */}
      <div className="absolute bottom-5 left-0 right-0 flex justify-center gap-8 text-center">
        {[
          { label:'Inspector Chains', value:'6' },
          { label:'Innovations', value:'36', sub:'GP-#234–#269' },
          { label:'Lifecycle Stages', value:'7' },
          { label:'Cross-Domain Root', value:'GPC-CR', sub:'GP-#143' },
        ].map(s => (
          <div key={s.label}>
            <p className="text-xl font-black text-cyan-400">{s.value}</p>
            <p className="text-[9px] text-white/40 uppercase tracking-wider">{s.label}</p>
            {s.sub && <p className="text-[8px] text-white/20 font-mono">{s.sub}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
