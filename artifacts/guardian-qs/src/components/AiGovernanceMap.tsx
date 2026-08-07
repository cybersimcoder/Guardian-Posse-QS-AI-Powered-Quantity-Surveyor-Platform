// AiGovernanceMap.tsx
// AI Governance Platform Map — same orbit / tab / detail motion as GpPlatformMap
// No stats bar (duplicate). No links (broken). Detail panel = expanded FAM card grid.

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ── Layer data ─────────────────────────────────────────────────────────────────
const LAYERS = [
  {
    id: "aigovernor",
    label: "AI GOVERNOR",
    color: "#00E5FF",
    cx: 50, cy: 12,
    breadcrumb: "AI GOVERNER™ · RUNTIME ENFORCEMENT · GP CHAIN",
    title: "AI Governor™ Runtime",
    desc: "Every AI decision passes through the Governor before delivery. Prompt, context, model, output — each sealed into a cryptographic receipt that cannot be altered after the fact.",
    families: 10,
    cards: [
      {
        fam: "FAM-AIPT", gp: "GP-#1035–#1044",
        title: "AI Governance Pen Test Chain",
        body: "10-gate proof suite. NIST AI RMF 96→98%, FedRAMP 92→94%, CISA CPG 93→96%, CIS 93→96%.",
        tags: ["AIPT-CR", "AIPF-CR", "AISEC-CR"],
      },
      {
        fam: "FAM-GGA", gp: "GP-#1195–#1202",
        title: "Gov^rnd Agent Governance Chain",
        body: "First cryptographic agent-watches-agent chain. Distributed audit over multi-agent inference sessions.",
        tags: ["GGAD-CR", "GGAV-CR", "GGASD-CR"],
      },
      {
        fam: "FAM-AGMF", gp: "GP-#1998–#2002",
        title: "Argument-Graph Mutation Firewall",
        body: "5-mutation parallel engine. Fragility Score 0–100. Every mutation receipted before AI responds.",
        tags: ["AGMF-CR", "FS-CR", "MM-CR"],
      },
      {
        fam: "FAM-GDT", gp: "GP-#1069–#1075",
        title: "AI Governor Deployment Tool",
        body: "Deploys AI Governor runtime to any node. Receipted install, version-locked, air-gap ready.",
        tags: ["GDTD-CR", "GDTV-CR", "GDTA-CR"],
      },
    ],
  },
  {
    id: "auditchain",
    label: "AUDIT CHAIN",
    color: "#8B5CF6",
    cx: 84, cy: 28,
    breadcrumb: "HASH CHAIN · MERKLE ROOT · CRTA ANCHOR",
    title: "Real-Time Audit Chain",
    desc: "Every AI interaction is hash-chained at the moment of generation — not assembled retroactively. CRTA anchors provide a single root auditors can verify offline without touching the live system.",
    families: 8,
    cards: [
      {
        fam: "FAM-CRTA", gp: "GP-#975–#985",
        title: "Compliance CRTA Anchor",
        body: "CRTA-anchored compliance receipts. Every audit event hash-chained at generation. Court-admissible provenance.",
        tags: ["CRTA-CR", "CRTV-CR", "CRTS-CR"],
      },
      {
        fam: "FAM-LAG", gp: "GP-#1854–#1883",
        title: "Log Aggregation Suite",
        body: "30-system log aggregation into a unified Merkle-anchored receipt chain. SIEM-ready export.",
        tags: ["LGSR-CR", "LGES-CR", "LGBD-CR"],
      },
      {
        fam: "FAM-GPWB", gp: "GP-#2005–#2009",
        title: "GP Writing Platform Bridge",
        body: "CRTA provenance on every AI-written document. 3-agent content governance layer anchors each output.",
        tags: ["GPWB-CR", "CGOV-CR", "CPRV-CR"],
      },
      {
        fam: "FAM-VCR", gp: "GP-#1723–#1742",
        title: "Video Codec RTOS Audit",
        body: "GOP-level Merkle anchoring on every encoded frame. Temporal chain sealed per CRTA specification.",
        tags: ["RVSE-CR", "NVCE-CR", "VFAK-CR"],
      },
    ],
  },
  {
    id: "policygate",
    label: "POLICY GATE",
    color: "#F59E0B",
    cx: 87, cy: 68,
    breadcrumb: "GOV POLICY · RULE ENGINE · ACCESS CONTROL",
    title: "Governance Policy Gate",
    desc: "Policies are enforced at the model boundary — not as post-hoc filters. Role, clearance, use-case, and regulatory context are evaluated per-request and encoded into the receipt.",
    families: 7,
    cards: [
      {
        fam: "FAM-PCLC", gp: "GP-#860–#869",
        title: "PCM Level Cybersecurity",
        body: "CL-0 through CL-IV stacked compliance levels. PCM-DCCVII–DCCXVI. Maturity-gated governance.",
        tags: ["CLC0-CR", "CLCE-CR", "CLCSD-CR"],
      },
      {
        fam: "FAM-ZTA", gp: "GP-#1894–#1903",
        title: "Zero Trust Architecture",
        body: "ML-DSA-65 on PQPI node. Every access decision receipted. Zero implicit trust paths exist.",
        tags: ["ZTDR-CR", "ZTIA-CR", "ZTPA-CR"],
      },
      {
        fam: "FAM-CMO", gp: "GP-#1924–#1933",
        title: "Compliance Mesh Orchestration",
        body: "4-framework enforcement mesh. CMMC + NERC CIP + NIST + ISO 27001 policy gates unified at the boundary.",
        tags: ["CMOA-CR", "CMOF-CR", "CMOD-CR"],
      },
      {
        fam: "FAM-RBAC", gp: "GP-#750–#760",
        title: "Role-Based Access Control Chain",
        body: "Per-role, per-clearance access receipted at every gate. Cannot be bypassed without a chain break.",
        tags: ["RBAC-CR", "RBAV-CR", "RBAS-CR"],
      },
    ],
  },
  {
    id: "verigate",
    label: "VERIGATE",
    color: "#10B981",
    cx: 50, cy: 88,
    breadcrumb: "VERIGATE · LEGAL SEAL · OUTPUT ATTESTATION",
    title: "VeriGate Output Sealing",
    desc: "AI outputs are sealed by VeriGate before delivery to any downstream consumer. The seal includes model identity, prompt hash, and governance receipt — making AI outputs legally attestable.",
    families: 5,
    cards: [
      {
        fam: "FAM-VG2", gp: "GP-#1272–#1279",
        title: "VeriGate² Dual Gate",
        body: "Gate A: 7-layer structural check. Gate B: 6-layer semantic check. Handshake-bound CRTA receipt at crossing.",
        tags: ["VGR-CR", "VGQ-CR", "VGSD-CR"],
      },
      {
        fam: "FAM-LIGF", gp: "GP-#2003–#2004",
        title: "Legal Image Forensics",
        body: "3-agent AI forgery detection (GPT/Gemini/Claude). GovernanceWitness cross-examines. Every output sealed.",
        tags: ["LIGF-CR", "AIFG-CR"],
      },
      {
        fam: "FAM-NCA", gp: "GP-#1673–#1682",
        title: "Nucleus Codec Attestation",
        body: "NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR streams converge at the VeriGate seal. Codec sovereignty closed.",
        tags: ["NCASD-CR", "NCAGF-CR", "CWESD-CR"],
      },
      {
        fam: "FAM-GPWAI", gp: "GP-#2009",
        title: "GP Writing AI Output Gate",
        body: "AI-written output sealed with VeriGate before delivery. Source, model, and prompt are all receipted.",
        tags: ["GPWAI-CR", "CRTA-CR"],
      },
    ],
  },
  {
    id: "evidencevault",
    label: "EVIDENCE VAULT",
    color: "#EF4444",
    cx: 13, cy: 68,
    breadcrumb: "OSCAL EXPORT · ATO PACKAGE · COURT-READY",
    title: "AI Evidence Vault",
    desc: "Every governance receipt is aggregated into ATO packages, OSCAL exports, and court-ready evidence bundles — generated continuously, not assembled the week before an audit.",
    families: 9,
    cards: [
      {
        fam: "FAM-RMF", gp: "GP-#1837–#1846",
        title: "SSP/SAR RMF Bridge",
        body: "Full NIST RMF cycle: SSP → SAR → POAM → ATO → Inheritance. Every stage receipted.",
        tags: ["SSPC-CR", "SSPV-CR", "SAPC-CR"],
      },
      {
        fam: "FAM-STG", gp: "GP-#1827–#1836",
        title: "STIG Compliance Chain",
        body: "STIG findings auto-mapped and receipted. POAM auto-generated. Audit package assembled without manual effort.",
        tags: ["STGB-CR", "STGO-CR", "STGF-CR"],
      },
      {
        fam: "FAM-CCB", gp: "GP-#1807–#1816",
        title: "Compliance Chain Bridge",
        body: "Cross-framework evidence relay. CMMC ↔ NERC CIP ↔ NIST. Every cross-walk receipted.",
        tags: ["RTIR-CR", "VPCR-CR", "CXCB-CR"],
      },
      {
        fam: "FAM-EVC", gp: "GP-#1460–#1470",
        title: "Evidence Vault Chain",
        body: "Tamper-evident evidence store. Every item sealed on ingest, chain-verified on export.",
        tags: ["EVCA-CR", "EVCV-CR", "EVCS-CR"],
      },
    ],
  },
  {
    id: "compliancemap",
    label: "COMPLIANCE",
    color: "#F97316",
    cx: 16, cy: 28,
    breadcrumb: "NIST AI RMF · EU AI ACT · CMMC AI CONTROLS",
    title: "AI Compliance Mapping",
    desc: "Receipts auto-map to NIST AI RMF, EU AI Act risk categories, and CMMC AI governance controls. Every finding, every gap, every remediation — traceable to a chain-anchored receipt.",
    families: 6,
    cards: [
      {
        fam: "FAM-OTN", gp: "GP-#1934–#1943",
        title: "OT Network Sovereignty",
        body: "IEC 62443 + NERC CIP + NRC. Every OT zone transition receipted. Network sovereignty maintained at every layer.",
        tags: ["OTNZ-CR", "OTNC-CR", "OTNA-CR"],
      },
      {
        fam: "FAM-MELO", gp: "GP-#865–#894",
        title: "MELODY Governance Framework",
        body: "SOC2 org layer — CC1, CC2, CC3, CC5, CC6, CC9. 10 inventions from policy to evidence export.",
        tags: ["MECS-CR", "MEFR-CR", "MEFS-CR"],
      },
      {
        fam: "FAM-NC2", gp: "GP-#885–#895",
        title: "NERC CIP Extension",
        body: "Full CIP-002 through CIP-014 coverage. Every control receipted against a running OT topology.",
        tags: ["NC2A-CR", "NC2B-CR", "NC2C-CR"],
      },
      {
        fam: "FAM-CMO", gp: "GP-#1924–#1933",
        title: "Compliance Mesh Orchestration",
        body: "4-framework mesh: CMMC + NERC CIP + NIST + ISO 27001. Unified evidence spine across all frameworks.",
        tags: ["CMOA-CR", "CMOR-CR", "CMOV-CR"],
      },
    ],
  },
] as const;

type LayerId = typeof LAYERS[number]["id"];

const HUB = { cx: 50, cy: 50, r: 9 };

// ── Animated orbit SVG ─────────────────────────────────────────────────────────
function OrbitSvg({ activeId, onSelect }: {
  activeId: LayerId | null;
  onSelect: (id: LayerId) => void;
}) {
  const [ms, setMs] = useState(() => performance.now());
  const rafRef = useRef<number>(0);
  useEffect(() => {
    let running = true;
    function loop() {
      if (!running) return;
      setMs(performance.now());
      rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);
    return () => { running = false; cancelAnimationFrame(rafRef.current); };
  }, []);

  return (
    <svg viewBox="0 0 100 100" className="w-full" style={{ maxHeight: 380 }}>
      {LAYERS.map((d, i) => {
        const active = activeId === d.id;
        const phase = ((ms / 2800 + i / LAYERS.length) % 1);
        const dotX = d.cx + (HUB.cx - d.cx) * phase;
        const dotY = d.cy + (HUB.cy - d.cy) * phase;
        return (
          <g key={d.id}>
            <line
              x1={d.cx} y1={d.cy} x2={HUB.cx} y2={HUB.cy}
              stroke={d.color}
              strokeWidth={active ? 0.55 : 0.22}
              opacity={active ? 0.75 : 0.28}
              strokeDasharray="1.4 2.2"
            />
            <circle cx={dotX} cy={dotY} r={0.85} fill={d.color} opacity={0.75} />
          </g>
        );
      })}

      {/* Hub glow rings */}
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r + 3}
        fill="#6366f1" fillOpacity="0.03" stroke="#6366f1" strokeWidth="0.18" />
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r + 1.2}
        fill="#6366f1" fillOpacity="0.05" stroke="#6366f1" strokeWidth="0.28" />
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r}
        fill="#6366f1" fillOpacity="0.12" stroke="#6366f1" strokeWidth="0.55" />

      {/* Spinning ring dots */}
      {[0, 60, 120, 180, 240, 300].map(deg => {
        const rad = (deg + (ms / 6000) * 360) * Math.PI / 180;
        return (
          <circle key={deg}
            cx={HUB.cx + Math.cos(rad) * (HUB.r + 1.8)}
            cy={HUB.cy + Math.sin(rad) * (HUB.r + 1.8)}
            r="0.55" fill="#6366f1" opacity="0.55" />
        );
      })}

      {/* Shield icon in hub */}
      <path
        d={`M ${HUB.cx} ${HUB.cy - 5.5} L ${HUB.cx + 4.2} ${HUB.cy - 3.5} L ${HUB.cx + 4.2} ${HUB.cy + 1} Q ${HUB.cx + 4.2} ${HUB.cy + 5} ${HUB.cx} ${HUB.cy + 6} Q ${HUB.cx - 4.2} ${HUB.cy + 5} ${HUB.cx - 4.2} ${HUB.cy + 1} L ${HUB.cx - 4.2} ${HUB.cy - 3.5} Z`}
        fill="#6366f1" fillOpacity="0.18" stroke="#6366f1" strokeWidth="0.42"
      />
      <polyline
        points={`${HUB.cx - 1.8},${HUB.cy + 0.3} ${HUB.cx - 0.4},${HUB.cy + 1.8} ${HUB.cx + 2},${HUB.cy - 1.5}`}
        fill="none" stroke="#6366f1" strokeWidth="0.7" strokeLinecap="round" strokeLinejoin="round"
        opacity="0.85"
      />

      {/* Hub labels */}
      <text x={HUB.cx} y={HUB.cy + 12.8} textAnchor="middle"
        fontSize="2.3" fill="#6366f1" fontWeight="bold" fontFamily="monospace">
        AI GOV™
      </text>
      <text x={HUB.cx} y={HUB.cy + 16.5} textAnchor="middle"
        fontSize="1.7" fill="#6366f1" opacity="0.55" fontFamily="monospace">
        Enforcement Engine
      </text>

      {/* Layer nodes */}
      {LAYERS.map(d => {
        const active = activeId === d.id;
        const r = 7.5;
        const fs = d.label.length > 9 ? 1.68 : 2.1;
        return (
          <g key={d.id} onClick={() => onSelect(d.id)} style={{ cursor: "pointer" }}>
            {active && (
              <circle cx={d.cx} cy={d.cy} r={r + 2.8}
                fill={d.color} fillOpacity="0.07" stroke={d.color} strokeWidth="0.22" />
            )}
            <circle cx={d.cx} cy={d.cy} r={r}
              fill={d.color} fillOpacity={active ? 0.18 : 0.08}
              stroke={d.color} strokeWidth={active ? 0.6 : 0.32} />
            <path
              d={`M ${d.cx} ${d.cy - 3.6} L ${d.cx + 2.5} ${d.cy - 2.2} L ${d.cx + 2.5} ${d.cy + 0.4} Q ${d.cx + 2.5} ${d.cy + 2.8} ${d.cx} ${d.cy + 3.4} Q ${d.cx - 2.5} ${d.cy + 2.8} ${d.cx - 2.5} ${d.cy + 0.4} L ${d.cx - 2.5} ${d.cy - 2.2} Z`}
              fill={d.color} fillOpacity={active ? 0.38 : 0.18}
              stroke={d.color} strokeWidth="0.25"
            />
            <text x={d.cx} y={d.cy + 6} textAnchor="middle"
              fontSize={fs} fill={d.color} fontWeight="bold"
              fontFamily="monospace" opacity={active ? 1 : 0.78}>
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────
export default function AiGovernanceMap() {
  const [activeId, setActiveId] = useState<LayerId>("aigovernor");
  const active = LAYERS.find(d => d.id === activeId)!;

  return (
    <div className="relative mx-auto max-w-5xl px-4 sm:px-6 py-12">

      {/* Orbit graph */}
      <div className="max-w-md mx-auto mb-5">
        <OrbitSvg activeId={activeId} onSelect={setActiveId} />
      </div>

      {/* Tab strip */}
      <div className="flex flex-wrap gap-2 justify-center mb-6">
        {LAYERS.map(d => (
          <button
            key={d.id}
            onClick={() => setActiveId(d.id)}
            className="px-3.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-all"
            style={{
              borderColor: activeId === d.id ? d.color : `${d.color}28`,
              background: activeId === d.id ? `${d.color}16` : "transparent",
              color: activeId === d.id ? d.color : `${d.color}70`,
              boxShadow: activeId === d.id ? `0 0 14px ${d.color}18` : "none",
            }}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* Detail panel */}
      <AnimatePresence mode="wait">
        <motion.div
          key={active.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.16 }}
          className="rounded-2xl border p-5 sm:p-6"
          style={{
            borderColor: `${active.color}30`,
            background: `${active.color}06`,
            boxShadow: `0 0 40px ${active.color}0a`,
          }}
        >
          {/* Header row */}
          <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-widest mb-1.5" style={{ color: active.color }}>
                {active.breadcrumb}
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-foreground mb-2">{active.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{active.desc}</p>
            </div>
            <div className="shrink-0 pt-1">
              <div className="px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold"
                style={{ background: `${active.color}16`, color: active.color, border: `1px solid ${active.color}38` }}>
                {active.families} Patent Families
              </div>
            </div>
          </div>

          {/* FAM card grid */}
          <div className="grid sm:grid-cols-2 gap-3">
            {active.cards.map((card, i) => (
              <motion.div
                key={card.fam}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05, duration: 0.18 }}
                className="rounded-xl border p-4"
                style={{ background: "#0b0c1e", borderColor: "#1a1c38" }}
              >
                {/* Card header */}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                    style={{ background: `${active.color}18`, color: active.color, border: `1px solid ${active.color}35` }}>
                    {card.fam}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground/50">{card.gp}</span>
                </div>
                {/* Title + body */}
                <div className="font-semibold text-sm text-foreground mb-1.5">{card.title}</div>
                <div className="text-xs text-muted-foreground/75 leading-relaxed mb-3">{card.body}</div>
                {/* Receipt tags */}
                <div className="flex flex-wrap gap-1.5">
                  {card.tags.map(tag => (
                    <span key={tag}
                      className="text-[10px] font-mono px-2 py-0.5 rounded"
                      style={{ background: "#ffffff08", color: "#94a3b8", border: "1px solid #ffffff12" }}>
                      {tag}
                    </span>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
