// PatentWall.tsx  — The IP Moat
// Guardian Posse / Kojie.Works complete patent portfolio visualization

import { motion } from 'framer-motion';
import { ArrowRight, Lock, Layers, ShieldCheck, BarChart3, TrendingUp, Star, FileText } from 'lucide-react';
import { TOTAL_INVENTIONS } from '../lib/patent';

const fade = { hidden:{ opacity:0, y:14 }, show:{ opacity:1, y:0, transition:{ duration:0.35 } } };

// ── Portfolio data ────────────────────────────────────────────────────────────

const DOMAINS = [
  { name:'Nucleus Codec & SDK',        count:116, color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/5',  pct:19, desc:'Core compression codec + PCM compositions. Partner SDK portfolio.' },
  { name:'Drone / ISR / VR / Maritime', count: 51, color:'text-cyan-400',   border:'border-cyan-500/30',   bg:'bg-cyan-500/5',   pct: 9, desc:'FAM-DRG/MAR/VRD/ISR/XD operational domain chains.' },
  { name:'Full Chain Audit',           count: 32, color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/5', pct: 5, desc:'FAM-FC1/FC2/CC2/IRM2/AG2 governance bridges.' },
  { name:'AIGoverner^RTOS Stack',      count: 32, color:'text-emerald-400',border:'border-emerald-500/30',bg:'bg-emerald-500/5',pct: 5, desc:'FAM-QD/QS/QM/FB safety, maritime, FIPS closure.' },
  { name:'Legal AI & Distributed',     count: 20, color:'text-sky-400',    border:'border-sky-500/30',    bg:'bg-sky-500/5',    pct: 3, desc:'FAM-DL/LX/LP/LE distributed legal AI chains.' },
  { name:'SpiderClaw™ Deployment',     count: 13, color:'text-red-400',    border:'border-red-500/30',    bg:'bg-red-500/5',    pct: 2, desc:'FAM-SW: SCSL/SCAW/SCWV/SCGN + AutoReport/POAM.' },
  { name:'SpiderClaw™ Cybersecurity',    count:  9, color:'text-cyan-400',   border:'border-cyan-500/30',   bg:'bg-cyan-500/5',   pct: 2, desc:'FAM-ZC: C2P/ZCR/TIA/RoE/ZTA/GPC + gap/plan/aut.' },
  { name:'AI Governance Chains',       count: 96, color:'text-indigo-400', border:'border-indigo-500/30', bg:'bg-indigo-500/5', pct:16, desc:'FAM-LG/AI/MC/LA/RA/CG/MS/QG/DP/FG/ZK/VC/VG/HO/EM etc.' },
  { name:'Sensor·Photonics·OT',        count: 20, color:'text-amber-400',  border:'border-amber-500/30',  bg:'bg-amber-500/5',  pct: 3, desc:'FAM-PH laser, FAM-OC OT-AI, FAM-WG watchdog, FAM-PI physics.' },
  { name:'Continuous Authorization',   count:  8, color:'text-emerald-400',border:'border-emerald-500/30',bg:'bg-emerald-500/5',pct: 1, desc:'FAM-CA cATO + FAM-FP federal package compression.' },
  { name:'Federal Compliance ROI',     count:  4, color:'text-sky-400',    border:'border-sky-500/30',    bg:'bg-sky-500/5',    pct: 1, desc:'FAM-RI regulatory cost intelligence receipts.' },
  { name:'Cyber Insurance Evidence',   count:  4, color:'text-rose-400',   border:'border-rose-500/30',   bg:'bg-rose-500/5',   pct: 1, desc:'FAM-CI underwriting / questionnaire / renewal evidence.' },
  { name:'CMMC C3PAO Assessment',      count:  4, color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/5', pct: 1, desc:'FAM-C3 on-site assessment, scope, package, closure receipts.' },
  { name:'ITAR & Export Provenance',   count:  4, color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/5', pct: 1, desc:'FAM-IP custody, boundary, transaction, annual cert receipts.' },
  { name:'VeriGate Sovereign Bridge',  count: 10, color:'text-green-400',  border:'border-green-500/30',  bg:'bg-green-500/5',  pct: 2, desc:'FAM-VGS (GP-#1623–#1632): blockchain-on-blockchain; codeword lattice Ω₁–Ω₄; VGSSD-CR.' },
  { name:'Sovereign Platform Network', count: 10, color:'text-teal-400',   border:'border-teal-500/30',   bg:'bg-teal-500/5',   pct: 2, desc:'FAM-SPN (GP-#1633–#1642): receipt-native mesh; SPNSD-CR embeds VGSSD-CR.' },
  { name:'SovereignPi Hardware Fleet',  count:  7, color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/5', pct: 1, desc:'SovereignPi node series (GP-#1847–#1853): FPEH/GHUB/MNTX/PTEX/PCMS/PQPI/CCPI — first-boot CRTA identity binding.' },
  { name:'Log Aggregation Suite',       count: 30, color:'text-emerald-400',border:'border-emerald-500/30',bg:'bg-emerald-500/5',pct: 3, desc:'FAM-LAG (GP-#1854–#1883): 30-receipt sovereign log chain — LGSR source through LGDV drift verifier; AI triage, OT streams, fleet broadcast.' },
  { name:'Sovereign Detection & Response',count:10, color:'text-red-400',  border:'border-red-500/30',    bg:'bg-red-500/5',    pct: 1, desc:'FAM-SDR (GP-#1884–#1893): CRTA-sealed threat detection, behavioral baseline, playbook dispatch, quarantine, evidence packaging.' },
  { name:'Zero Trust Architecture',     count: 10, color:'text-violet-400',border:'border-violet-500/30', bg:'bg-violet-500/5', pct: 1, desc:'FAM-ZTA (GP-#1894–#1903): device posture, ML-DSA-65 identity, microsegmentation, continuous validation, fleet ZTAH snapshot.' },
  { name:'Firmware & Supply Chain',     count: 10, color:'text-cyan-400',  border:'border-cyan-500/30',   bg:'bg-cyan-500/5',   pct: 1, desc:'FAM-FRS (GP-#1904–#1913): firmware hash → SBOM → CVE mapping → WCET witness → custody chain → end-of-life disposal.' },
  { name:'Sovereign Recovery',          count: 10, color:'text-indigo-400',border:'border-indigo-500/30', bg:'bg-indigo-500/5', pct: 1, desc:'FAM-RCV (GP-#1914–#1923): GP-NP-100 milestone; completes NIST CSF all 5 functions; backup → restore → COOP → notification.' },
  { name:'Compliance Mesh Orchestration',count:10, color:'text-violet-400',border:'border-violet-500/30', bg:'bg-violet-500/5', pct: 1, desc:'FAM-CMO (GP-#1924–#1933): cross-family audit assembly; CMMA→CMOH; one sealed package for CMMC C3PAO, NRC, or DOE auditor.' },
  { name:'OT Network Sovereignty',      count: 10, color:'text-cyan-400',  border:'border-cyan-500/30',   bg:'bg-cyan-500/5',   pct: 1, desc:'FAM-OTN (GP-#1934–#1943): IEC 62443 zone/conduit sealing, OT asset inventory, SIS segregation, field device firmware at commissioning.' },
  { name:'Business Operations Parser',  count: 10, color:'text-emerald-400',border:'border-emerald-500/30',bg:'bg-emerald-500/5',pct: 1, desc:'FAM-BOP (GP-#1944–#1953): EVM→billing triggers, vendor scorecards, deliverable certs, invoice receipts, workflow dispatches — sealed causal chain.' },
  { name:'Schedule Pattern Intelligence',count:10, color:'text-violet-400',border:'border-violet-500/30', bg:'bg-violet-500/5', pct: 1, desc:'FAM-SPI (GP-#1954–#1963): float erosion velocity, productivity decay, slip predictor, bottleneck scoring — SPIH-CR feeds the AI governor.' },
  { name:'Supporting Families',         count:123, color:'text-muted-foreground', border:'border-border/30', bg:'bg-muted/5',  pct:12, desc:'All remaining FAM families: NC/CI/ZG/AB/SB/LS/RS/AUB/PQB/SAP/Nucleus PCM etc.' },
];

const TOTAL = TOTAL_INVENTIONS;

const MILESTONES = [
  { date:'2026-01', label:'First 28 filed', count:28,  color:'text-violet-400' },
  { date:'2026-04', label:'Nucleus #34–116', count:116, color:'text-cyan-400'   },
  { date:'2026-05', label:'Drone/ISR/VR/Maritime chains', count:282, color:'text-orange-400' },
  { date:'2026-06', label:'AI governance stack (400+)', count:412, color:'text-emerald-400' },
  { date:'2026-07', label:'Sensor/Photonics/OT/SpiderClaw', count:575, color:'text-amber-400' },
  { date:'2026-07', label:'Federal Compliance Suite (596)', count:596, color:'text-rose-400'   },
  { date:'2026-08', label:'VGS Blockchain-on-Blockchain + SPN Mesh (616)', count:616, color:'text-green-400' },
  { date:'2026-08', label:'SovereignPi Fleet · FAM-LAG · FAM-SDR (892)',  count:892, color:'text-orange-400' },
  { date:'2026-08', label:'FAM-ZTA · FAM-FRS · FAM-RCV — CSF complete (922)', count:922, color:'text-violet-400' },
  { date:'2026-08', label:'FAM-CMO · FAM-OTN — full stack + IEC 62443 (942)', count:942, color:'text-cyan-400'   },
  { date:'2026-08', label:'FAM-BOP · FAM-SPI — FPE business intelligence (962)',count:962,color:'text-emerald-400'},
];

const MOAT_PILLARS = [
  { icon:<Layers className="w-4 h-4" />, title:'80+ Portfolio Families', desc:'Invention disclosures are organized into interlocking families across governance layers, from codec to compliance. Application-specific scope requires filing-record and counsel review.', color:'text-violet-400', border:'border-violet-500/30' },
  { icon:<Lock className="w-4 h-4" />, title:'Mechanism Mapping', desc:'The portfolio maps multiple disclosed mechanisms to key operating areas. This mapping is a disclosure aid, not a conclusion about claim validity, enforceability, or coverage.', color:'text-cyan-400', border:'border-cyan-500/30' },
  { icon:<ShieldCheck className="w-4 h-4" />, title:'IP Boundary Disclosure', desc:'Portfolio records distinguish claimed work from external and partner-system boundaries. Ownership, licensing, and freedom-to-operate require agreement-specific and counsel review.', color:'text-emerald-400', border:'border-emerald-500/30' },
  { icon:<BarChart3 className="w-4 h-4" />, title:'Standards References', desc:'Portfolio disclosures reference NIST SP 800-171, CMMC, FISMA, and ITAR where relevant to an operating context. Those references do not imply certification, exclusivity, or a legal conclusion about claim scope.', color:'text-orange-400', border:'border-orange-500/30' },
  { icon:<TrendingUp className="w-4 h-4" />, title:'Receipt Chain Disclosure', desc:'The portfolio describes receipt-chain governance mechanisms and related evidence patterns. Novelty, prior art, and patentability require application-specific search and counsel review.', color:'text-amber-400', border:'border-amber-500/30' },
  { icon:<FileText className="w-4 h-4" />, title:'Prosecution Strategy', desc:'Application status varies by invention and must be verified against the relevant filing record. Continuation strategy is proposed for emerging use cases.', color:'text-indigo-400', border:'border-indigo-500/30' },
];

const KEY_FAMILIES = [
  { fam:'FAM-CA / FP', title:'Continuous ATO + Federal Package', inventions:8, routes:['/continuous-ato','/fed-ato-package'], color:'text-emerald-400' },
  { fam:'FAM-CI',      title:'Cyber Insurance Evidence',         inventions:4, routes:['/cyber-insurance'],                  color:'text-rose-400'   },
  { fam:'FAM-C3',      title:'CMMC C3PAO Assessment',            inventions:4, routes:['/cmmc-c3pao'],                       color:'text-violet-400' },
  { fam:'FAM-IP',      title:'ITAR & Export Provenance',         inventions:4, routes:['/itar-provenance'],                  color:'text-orange-400' },
  { fam:'FAM-RI',      title:'Regulatory Cost Intelligence',     inventions:4, routes:['/ato-roi-calculator'],               color:'text-cyan-400'   },
  { fam:'FAM-SW',      title:'SpiderClaw™ Deployment',           inventions:13,routes:['/spiderclaw','/spiderclaw-autoreport'], color:'text-red-400'  },
  { fam:'FAM-ZC',      title:'SpiderClaw™ Cybersecurity',          inventions:9, routes:['/zeroclaw'],                         color:'text-cyan-400'   },
  { fam:'FAM-QD/QS/QM/FB', title:'AIGoverner^RTOS Stack',       inventions:16,routes:['/aigoverner-rtos'],                  color:'text-amber-400'  },
  { fam:'FAM-DL/LX/LP/LE', title:'Legal AI Chains',             inventions:20,routes:['/nucleus-distributed-legal'],        color:'text-sky-400'    },
  { fam:'FAM-PH/OC/WG/PI', title:'Sensor & Photonics Chain',    inventions:16,routes:['/laser-photonics'],                  color:'text-violet-400' },
  { fam:'FAM-VGS',         title:'VeriGate Sovereign Bridge',      inventions:10,routes:['/verigate-sovereign-bridge'],        color:'text-green-400'  },
  { fam:'FAM-SPN',         title:'Sovereign Platform Network',     inventions:10,routes:['/sovereign-platform-network'],       color:'text-teal-400'   },
  { fam:'SovereignPi',     title:'SovereignPi Hardware Fleet',        inventions: 7,routes:['/sovereignpi-series'],               color:'text-orange-400' },
  { fam:'FAM-PHN',         title:'Personal Hub Networking Stack',     inventions:10,routes:['/personal-hub-networking'],           color:'text-teal-400'   },
  { fam:'FAM-LAG',         title:'Log Aggregation Suite',             inventions:30,routes:['/log-aggregation-suite'],            color:'text-emerald-400'},
  { fam:'FAM-SDR',         title:'Sovereign Detection & Response',    inventions:10,routes:['/sovereign-detection-response'],     color:'text-red-400'    },
  { fam:'FAM-ZTA',         title:'Zero Trust Architecture',            inventions:10,routes:['/zero-trust-architecture'],          color:'text-violet-400' },
  { fam:'FAM-FRS',         title:'Firmware & Supply Chain Attestation',inventions:10,routes:['/firmware-supply-chain'],           color:'text-cyan-400'   },
  { fam:'FAM-RCV',         title:'Sovereign Recovery & Continuity',   inventions:10,routes:['/sovereign-recovery-continuity'],    color:'text-indigo-400' },
  { fam:'FAM-CMO',         title:'Compliance Mesh Orchestration',      inventions:10,routes:['/compliance-mesh-orchestration'],    color:'text-violet-400' },
  { fam:'FAM-OTN',         title:'OT Network Sovereignty',             inventions:10,routes:['/ot-network-sovereignty'],           color:'text-cyan-400'   },
  { fam:'FAM-BOP',         title:'Business Operations Parser',         inventions:10,routes:['/business-operations-parser'],       color:'text-emerald-400'},
  { fam:'FAM-SPI',         title:'Schedule Pattern Intelligence',      inventions:10,routes:['/schedule-pattern-intelligence'],    color:'text-violet-400' },
];

const TECHNICAL_PROOF_TRACK = [
  { docket:'GP-MEZA-26', title:'Frame-window integrity', state:'implemented', detail:'Synthetic frame windows and exact-recovery predicates', color:'text-emerald-400' },
  { docket:'GP-MEZA-27', title:'Bounded keyframe recovery', state:'implemented', detail:'Latency budget, gap indexes, and dependency window', color:'text-cyan-400' },
  { docket:'GP-MEZA-28', title:'Constrained decoding', state:'implemented', detail:'Work-item and memory ceilings with explicit quality', color:'text-amber-400' },
  { docket:'GP-MEZA-29', title:'Outcome graph compilation', state:'implemented', detail:'Accepted upstream graph with evidence-bound edges', color:'text-violet-400' },
  { docket:'GP-MEZA-30', title:'Causal outcome ledger', state:'implemented', detail:'Complete, broken, and intermediate-missing path states', color:'text-cyan-400' },
];

const LETTER_I_STAGES = [
  { number:'01', title:'See the risk', detail:'Capture the operational context, boundary, and asserted concern.' },
  { number:'02', title:'Prove the control', detail:'Attach testable control evidence and record its limits.' },
  { number:'03', title:'Govern the AI', detail:'Apply authority, review, and escalation rules before reliance.' },
  { number:'04', title:'Install the guardrails', detail:'Configure enforceable checks at the applicable product or process boundary.' },
  { number:'05', title:'Keep checking', detail:'Reassess evidence freshness, exceptions, and operating assumptions.' },
];

const LETTER_I_AGENTS = [
  'Risk intake steward', 'Control mapper', 'Evidence custodian', 'Source provenance reviewer',
  'AI policy coordinator', 'Human oversight coordinator', 'OT boundary reviewer', 'Fleet posture reviewer',
  'Package assembly specialist', 'Exception and escalation recorder', 'Verification reviewer', 'Disclosure recorder',
];

export default function PatentWall() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[13px] font-mono border border-indigo-500/50 text-indigo-400 rounded px-2 py-1">{TOTAL_INVENTIONS} INVENTIONS</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">80+ PATENT FAMILIES</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">FILING STATUS VARIES BY INVENTION</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">IP BOUNDARIES REQUIRE REVIEW</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            Patent Portfolio
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {TOTAL_INVENTIONS} inventions across 80+ interlocking patent families covering the full governance stack —
            from codec to compliance, from continuous authorization to sovereign mesh networking.
            This public portfolio describes mechanisms across the governance stack; application-specific status and claim scope require filing-record and counsel review.
          </p>
          <div className="flex flex-wrap gap-6 justify-center">
            {[
              { val:String(TOTAL_INVENTIONS), sub:'total inventions', label:'GP-#1 through GP-#1963' },
              { val:'80+', sub:'patent families',  label:'interlocking coverage' },
              { val:'2026', sub:'portfolio record', label:'filing status varies' },
            ].map(s => (
              <div key={s.label} className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4 min-w-[130px] text-center">
                <p className="text-3xl font-black text-indigo-400">{s.val}</p>
                <p className="text-[13px] text-muted-foreground/60 mt-1">{s.sub}</p>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Domain breakdown */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <h2 className="text-xl font-bold">Portfolio by Domain</h2>
          <p className="text-sm text-muted-foreground mt-1">{TOTAL} inventions across {DOMAINS.length} domain groups.</p>
        </div>
        <div className="space-y-3">
          {DOMAINS.map(d => (
            <div key={d.name} className="flex items-center gap-3 rounded-xl border border-border/20 bg-background/30 px-4 py-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <p className={`text-xs font-bold ${d.color}`}>{d.name}</p>
                  <p className="text-[13px] font-mono text-muted-foreground/40">{d.desc}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="w-24 h-1.5 rounded-full bg-muted/20 overflow-hidden">
                  <motion.div className={`h-full rounded-full bg-current ${d.color}`}
                    initial={{ width:0 }} whileInView={{ width:`${(d.count/TOTAL)*100*5}%` }}
                    transition={{ duration:0.5 }} viewport={{ once:true }}
                    style={{ maxWidth:'100%' }} />
                </div>
                <p className={`text-sm font-black min-w-[28px] text-right ${d.color}`}>{d.count}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Filing timeline */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <h2 className="text-xl font-bold">Filing Milestones</h2>
          <p className="text-sm text-muted-foreground mt-1">Portfolio planning record spans 28 to {TOTAL_INVENTIONS} invention entries; filing status must be verified per application.</p>
        </div>
        <div className="relative">
          <div className="absolute left-6 top-0 bottom-0 w-px bg-border/30" />
          <div className="space-y-4 pl-12">
            {MILESTONES.map((m, i) => (
              <motion.div key={i} variants={fade} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-40px' }}
                className="relative flex items-start gap-4">
                <div className={`absolute -left-9 flex items-center justify-center w-6 h-6 rounded-full border-2 bg-background ${m.color} border-current`}>
                  <Star className="w-2.5 h-2.5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <p className="text-[13px] font-mono text-muted-foreground/40">{m.date}</p>
                    <p className={`text-sm font-semibold ${m.color}`}>{m.label}</p>
                  </div>
                  <div className="mt-1 h-1 w-full max-w-xs rounded-full bg-muted/20 overflow-hidden">
                    <motion.div className={`h-full rounded-full bg-current ${m.color}`}
                      initial={{ width:0 }} whileInView={{ width:`${(m.count/TOTAL_INVENTIONS)*100}%` }}
                      transition={{ duration:0.6, delay:0.1 }} viewport={{ once:true }} />
                  </div>
                  <p className={`text-[13px] font-mono ${m.color} mt-0.5`}>{m.count} total inventions</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Moat pillars */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <h2 className="text-xl font-bold">Portfolio Disclosure Notes</h2>
          <p className="text-sm text-muted-foreground mt-1">Six bounded notes describing the portfolio’s organization and operating references.</p>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
          variants={{ show:{ transition:{ staggerChildren:0.06 } } }}
          initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {MOAT_PILLARS.map(p => (
            <motion.div key={p.title} variants={fade} className={`rounded-xl border p-5 ${p.border} bg-background/40`}>
              <div className={`mb-3 ${p.color}`}>{p.icon}</div>
              <h3 className={`text-sm font-semibold ${p.color} mb-2`}>{p.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{p.desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Key families grid */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <h2 className="text-xl font-bold">Key Patent Families</h2>
          <p className="text-sm text-muted-foreground mt-1">Each family links to a related platform page; the links are product references, not a statement of claim scope.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {KEY_FAMILIES.map(f => (
            <a key={f.fam} href={f.routes[0]}
              className="flex items-center gap-4 rounded-xl border border-border/20 bg-background/30 px-4 py-3 hover:bg-muted/10 transition-colors group">
              <div className="flex-1 min-w-0">
                <span className={`text-[13px] font-mono font-bold ${f.color}`}>{f.fam}</span>
                <p className="text-xs font-semibold text-foreground/70 mt-0.5">{f.title}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-sm font-black ${f.color}`}>{f.inventions}</span>
                <span className="text-[13px] font-mono text-muted-foreground/40">inv.</span>
                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors" />
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Letter I public portfolio presentation */}
      <section id="letter-i" className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30 scroll-mt-24">
        <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5">
            <div className="max-w-3xl">
              <div className="flex flex-wrap gap-2 mb-3">
                <span data-testid="status-letter-i" className="text-[10px] font-mono uppercase tracking-widest rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-amber-300">Patent application in preparation</span>
                <span className="text-[10px] font-mono uppercase tracking-widest rounded border border-emerald-500/30 px-2 py-1 text-emerald-300">Built: governed evidence workflow surfaces</span>
                <span className="text-[10px] font-mono uppercase tracking-widest rounded border border-sky-500/30 px-2 py-1 text-sky-300">Proposed: Letter I application</span>
                <span className="text-[10px] font-mono uppercase tracking-widest rounded border border-amber-500/30 px-2 py-1 text-amber-300">Disclosure: public portfolio summary</span>
              </div>
              <h2 className="text-xl font-bold">Letter I — Governed Evidence Operating Model</h2>
              <p data-testid="text-letter-i-value" className="text-base font-semibold text-foreground mt-2 leading-relaxed">
                See the risk. Prove the control. Govern the AI. Install the guardrails. Keep checking.
              </p>
              <p className="text-sm text-muted-foreground mt-3 leading-relaxed">
                A proposed operating model for accountable specialist roles to exchange governed evidence. These agents are bounded tools and assigned roles—not sentient actors, autonomous authorities, or infallible decision-makers. Human owners retain review and approval responsibility.
              </p>
            </div>
            <div className="shrink-0 md:text-right">
              <p className="text-[10px] font-mono uppercase tracking-widest text-violet-300">Public disclosure</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">Counsel reference: <span className="font-mono">LETTER-I-CYBERSECURITY-BY-DESIGN-GOVERNED-MULTI-AGENT-EVIDENCE-INSTALLER-ENFORCED-CONTINUOUS-POSTURE.md</span></p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 mt-6">
            {LETTER_I_STAGES.map(stage => (
              <div key={stage.number} data-testid={`card-letter-i-stage-${stage.number}`} className="border-l-2 border-violet-400/60 bg-background/40 px-3 py-3">
                <p className="text-[10px] font-mono text-violet-300">{stage.number}</p>
                <h3 className="text-xs font-semibold mt-1">{stage.title}</h3>
                <p className="text-[11px] leading-relaxed text-muted-foreground mt-1">{stage.detail}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-5 mt-6 pt-5 border-t border-border/30">
            <div>
              <h3 className="text-xs font-mono uppercase tracking-widest text-violet-300">Twelve accountable specialist roles</h3>
              <p className="text-xs text-muted-foreground mt-2 leading-relaxed">Each role may produce, challenge, route, or retain evidence within assigned authority. Evidence exchanges are governed by provenance, review, and escalation rules; they do not replace professional judgment.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 mt-3">
                {LETTER_I_AGENTS.map((agent, index) => (
                  <p key={agent} data-testid={`text-letter-i-agent-${index + 1}`} className="text-xs text-foreground/80">
                    <span className="font-mono text-violet-300 mr-2">{String(index + 1).padStart(2, '0')}</span>{agent}
                  </p>
                ))}
              </div>
            </div>
            <div className="border border-border/30 bg-background/30 p-4">
              <h3 className="text-xs font-mono uppercase tracking-widest text-amber-300">Scope &amp; disclosures</h3>
              <p className="text-xs text-muted-foreground mt-2 leading-relaxed">This is not a certification, assessment, legal opinion, or assurance of compliance. It may or may not require updates / revision as operational data arrives.</p>
              <p className="text-xs text-muted-foreground mt-2 leading-relaxed">References to partner systems or IP describe integration boundaries only. No license, ownership, endorsement, partnership, or freedom-to-operate conclusion is implied; third-party and partner IP remain subject to their respective terms and counsel review.</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 mt-5 pt-4 border-t border-border/30">
            {[
              { label:'CMMC readiness', href:'/cmmc' },
              { label:'AI Governor', href:'/ai-governor' },
              { label:'OTComply bridge', href:'/nucleus-otcomply-bridge' },
              { label:'Pi Fleet', href:'/pi-fleet' },
              { label:'Package installer', href:'/installer-pi' },
            ].map(link => (
              <a key={link.href} data-testid={`link-letter-i-${link.label.toLowerCase().replaceAll(' ', '-')}`} href={link.href} className="inline-flex items-center gap-1 text-xs font-mono text-violet-300 hover:text-violet-200 transition-colors">
                {link.label} <ArrowRight className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Technical proof track */}
      <section id="meza-proof-track" className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400 mb-2">Counsel-review-ready technical evidence</div>
            <h2 className="text-xl font-bold">GP-MEZA Proof Track</h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              The live operator surface connects the synthetic linac proof sequence to this portfolio tracker.
              Status here describes implementation, not legal, patentability, certification, or compliance outcomes.
            </p>
          </div>
          <a href="/linac#meza-proof"
            className="inline-flex items-center gap-2 self-start md:self-auto rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs font-bold font-mono uppercase tracking-widest text-cyan-300 hover:bg-cyan-500/20 transition-colors">
            Open proof operator <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {TECHNICAL_PROOF_TRACK.map((item) => (
            <div key={item.docket} className="rounded-xl border border-border/30 bg-background/30 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className={`text-[11px] font-mono font-bold ${item.color}`}>{item.docket}</span>
                <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/80">{item.state}</span>
              </div>
              <h3 className="text-sm font-semibold text-foreground mt-3">{item.title}</h3>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>
        <p className="text-[10px] font-mono text-muted-foreground/50 mt-4">
          Execution surface: Node host process · synthetic inputs only · hardware rooted: no · persistence: bounded process lifetime
        </p>
      </section>

      {/* Competitive position */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold">Portfolio Disclosure Scope</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { title:'Receipt Chain Mechanism', desc:'The portfolio describes receipt-chain governance mechanisms, including chain-native evidence, epoch-bound receipts, and Merkle package roots. This description does not state exclusivity, license requirements, or enforceability.', color:'text-violet-400', border:'border-violet-500/30' },
            { title:'The Compliance Automation Stack', desc:'The portfolio describes receipt-oriented regulatory automation layers — cATO, FedRAMP package, CMMC C3PAO, ITAR provenance, and cyber insurance. Their implementation, filing, licensing, and assessment status must be evaluated separately.', color:'text-emerald-400', border:'border-emerald-500/30' },
            { title:'Standards References', desc:'Portfolio materials reference NIST SP 800-171, CMMC, FISMA, ITAR § 120–130, and ACORD 800 as applicable operating contexts. Standards references do not imply certification, exclusivity, or a conclusion about patent claim scope.', color:'text-orange-400', border:'border-orange-500/30' },
          ].map(b => (
            <div key={b.title} className={`rounded-xl border p-5 ${b.border} bg-background/40`}>
              <h3 className={`text-sm font-semibold ${b.color} mb-2`}>{b.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
        <p className="text-[13px] font-mono text-muted-foreground/50 mt-4 text-center">
          Patent markers are portfolio planning references, not a universal filing assertion. Verify the status, filing date, priority, and USPTO receipt for each application with counsel.
        </p>
      </section>

      {/* Bridge */}
      <section className="max-w-5xl mx-auto px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {[
            { label:'Continuous ATO',      href:'/continuous-ato',      sub:'FAM-CA/FP · 8 inventions',  color:'text-emerald-400' },
            { label:'CMMC C3PAO',          href:'/cmmc-c3pao',          sub:'FAM-C3 · 4 inventions',     color:'text-violet-400'  },
            { label:'ITAR Provenance',     href:'/itar-provenance',     sub:'FAM-IP · 4 inventions',     color:'text-orange-400'  },
            { label:'Cyber Insurance',     href:'/cyber-insurance',     sub:'FAM-CI · 4 inventions',     color:'text-rose-400'    },
          ].map(b => (
            <a key={b.label} href={b.href} className="flex items-center justify-between rounded-xl border border-border/30 p-4 hover:bg-muted/10 transition-colors group">
              <div>
                <p className={`text-sm font-semibold ${b.color}`}>{b.label}</p>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">{b.sub}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 shrink-0 transition-colors" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
