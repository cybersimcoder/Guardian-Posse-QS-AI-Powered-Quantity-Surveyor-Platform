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
  { icon:<Layers className="w-4 h-4" />, title:'80+ Patent Families', desc:'Inventions organized into interlocking families — defeating one family does not clear the others. Each family covers a distinct governance layer from codec to compliance.', color:'text-violet-400', border:'border-violet-500/30' },
  { icon:<Lock className="w-4 h-4" />, title:'Overlapping Coverage', desc:'Multiple patents cover each key mechanism — claim-level redundancy ensures the moat holds even if individual claims are challenged. Depth protects where breadth fails.', color:'text-cyan-400', border:'border-cyan-500/30' },
  { icon:<ShieldCheck className="w-4 h-4" />, title:'Clean IP Ownership', desc:'Guardian Posse / Kojie.Works families contain zero third-party IP. Clear ownership boundaries prevent external IP from constraining platform licensing.', color:'text-emerald-400', border:'border-emerald-500/30' },
  { icon:<BarChart3 className="w-4 h-4" />, title:'Standards-Anchored Claims', desc:'Each claim is anchored to a specific federal standard (NIST SP 800-171, CMMC, FISMA, ITAR). Standards-anchored claims are harder to design around — the standard constrains the design space.', color:'text-orange-400', border:'border-orange-500/30' },
  { icon:<TrendingUp className="w-4 h-4" />, title:'First-Mover on Receipt Chain', desc:'The receipt chain governance model is a new category. There are no direct prior art competitors — the wall secures a novel mechanism, not a crowded space.', color:'text-amber-400', border:'border-amber-500/30' },
  { icon:<FileText className="w-4 h-4" />, title:'Prosecution Strategy', desc:'All inventions filed with § 119(e) provisional priority from 2026-07-07. Standard patent pending → granted track. Continuation strategy planned for emerging use cases.', color:'text-indigo-400', border:'border-indigo-500/30' },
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
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">§ 119(e) PRIORITY · 2026-07-07</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">ZERO THIRD-PARTY IP EXPOSURE</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            The IP Moat
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {TOTAL_INVENTIONS} inventions across 80+ interlocking patent families covering the full governance stack —
            from codec to compliance, from continuous authorization to sovereign mesh networking.
            A competitor cannot replicate the platform without navigating the entire wall.
          </p>
          <div className="flex flex-wrap gap-6 justify-center">
            {[
              { val:String(TOTAL_INVENTIONS), sub:'total inventions', label:'GP-#1 through GP-#1963' },
              { val:'80+', sub:'patent families',  label:'interlocking coverage' },
              { val:'2026', sub:'all filed',       label:'§ 119(e) priority date' },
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
          <p className="text-sm text-muted-foreground mt-1">Portfolio grew from 28 to {TOTAL_INVENTIONS} inventions in a single year.</p>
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
          <h2 className="text-xl font-bold">Why This Wall Holds</h2>
          <p className="text-sm text-muted-foreground mt-1">Six structural properties that make the portfolio a durable competitive moat.</p>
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
          <p className="text-sm text-muted-foreground mt-1">Each family links to its live platform page — the wall is the product.</p>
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
          <h2 className="text-xl font-bold">What the Wall Protects</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { title:'The Receipt Chain Mechanism', desc:'The core receipt-chain governance model — chain-native evidence, epoch-bound receipts, Merkle package roots — is the fundamental innovation. No competitor can deploy it without licensing the wall.', color:'text-violet-400', border:'border-violet-500/30' },
            { title:'The Compliance Automation Stack', desc:'Every regulatory automation layer — cATO, FedRAMP package, CMMC C3PAO, ITAR provenance, cyber insurance — is independently receipted and independently patented. Each layer is defensible individually and collectively.', color:'text-emerald-400', border:'border-emerald-500/30' },
            { title:'The Standards Anchor', desc:'Claims anchored to NIST SP 800-171, CMMC, FISMA, ITAR § 120–130, and ACORD 800 standards cannot be designed around by rewriting the product — the standard constrains the design space for every would-be competitor.', color:'text-orange-400', border:'border-orange-500/30' },
          ].map(b => (
            <div key={b.title} className={`rounded-xl border p-5 ${b.border} bg-background/40`}>
              <h3 className={`text-sm font-semibold ${b.color} mb-2`}>{b.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
        <p className="text-[13px] font-mono text-muted-foreground/50 mt-4 text-center">
          Patent markers indicate inventions at "preparing" stage — all filed 2026-07-07 with § 119(e) provisional priority. "Pending" on USPTO receipt.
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
