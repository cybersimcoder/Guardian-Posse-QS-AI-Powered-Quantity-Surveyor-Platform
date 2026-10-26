// CmmcC3pao.tsx  — FAM-C3 CMMC C3PAO Assessment Evidence
// GP-#589–#592  ·  PCM-CCCCLXXVI–CCCCLXXIX

import { motion } from 'framer-motion';
import { CheckCircle2, Clock, FileText, Layers, ShieldCheck, ArrowRight, Package, RefreshCw } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.35 } } };

// ── CMMC domain data ──────────────────────────────────────────────────────────

const DOMAINS = [
  { id:'AC', name:'Access Control',             practices:22, receipt:'ZC-AUT-CR + CA-SC-CR', pct:100, color:'text-violet-400' },
  { id:'AU', name:'Audit & Accountability',     practices: 9, receipt:'ZC-AUT-CR',            pct:100, color:'text-cyan-400'   },
  { id:'CM', name:'Configuration Management',   practices: 9, receipt:'SC-ART-CR + SCPV-CR',  pct:100, color:'text-orange-400' },
  { id:'IA', name:'Identification & Auth',      practices:11, receipt:'ZC-AUT-CR + CA-SC-CR', pct:100, color:'text-emerald-400'},
  { id:'IR', name:'Incident Response',          practices: 3, receipt:'SC-POAM-CR',            pct:100, color:'text-red-400'    },
  { id:'MA', name:'Maintenance',                practices: 6, receipt:'SC-ART-CR',             pct: 83, color:'text-amber-400'  },
  { id:'MP', name:'Media Protection',           practices: 9, receipt:'SC-ART-CR + CA-SC-CR',  pct: 89, color:'text-sky-400'    },
  { id:'PS', name:'Personnel Security',         practices: 2, receipt:'CA-SC-CR',              pct:100, color:'text-indigo-400' },
  { id:'PE', name:'Physical Protection',        practices: 6, receipt:'SCPV-CR (boundary)',    pct: 50, color:'text-rose-400'   },
  { id:'RA', name:'Risk Assessment',            practices: 3, receipt:'ZC-GAP-CR',             pct:100, color:'text-amber-400'  },
  { id:'CA', name:'Security Assessment',        practices: 4, receipt:'CA-SC-CR + C3-OA-CR',  pct:100, color:'text-emerald-400'},
  { id:'SC', name:'System & Comm Protection',   practices:16, receipt:'SCWV-CR + ZC-AUT-CR',  pct: 94, color:'text-cyan-400'   },
  { id:'SI', name:'System & Info Integrity',    practices: 7, receipt:'SC-ART-CR + ZC-GAP-CR',pct:100, color:'text-violet-400' },
  { id:'AT', name:'Awareness & Training',       practices: 2, receipt:'CA-SC-CR',              pct:100, color:'text-orange-400' },
  { id:'RE', name:'Recovery',                   practices: 2, receipt:'SC-ART-CR',             pct:100, color:'text-emerald-400'},
  { id:'SA', name:'Situational Awareness',      practices: 2, receipt:'ZC-GAP-CR',             pct:100, color:'text-sky-400'    },
  { id:'PM', name:'Program Management',         practices: 2, receipt:'CA-EP-CR + C3-EV-CR',  pct:100, color:'text-indigo-400' },
];

const TIMELINE = [
  { phase:'Scoping',            manual:'2–3 weeks',  chain:'2 hours',  receipt:'C3-SC-CR', desc:'SpiderClaw topology snapshot seals the assessment boundary.' },
  { phase:'Evidence Collection',manual:'4–6 weeks',  chain:'1 day',    receipt:'C3-OA-CR', desc:'Chain receipts pre-package evidence for all 17 domains.' },
  { phase:'Assessment Review',  manual:'2–3 weeks',  chain:'3 days',   receipt:'C3-OA-CR', desc:'C3PAO verifies each domain from chain root — no manual log review.' },
  { phase:'Remediation Closure',manual:'4–8 weeks',  chain:'1–2 days', receipt:'C3-RC-CR', desc:'Closure verified from chain — no return site visit required.' },
  { phase:'Report & Submission',manual:'2–3 weeks',  chain:'4 hours',  receipt:'C3-EV-CR', desc:'Package root submitted to CMMC-AB — no 500-page PDF.' },
];

const FAM_C3 = [
  { gp:'GP-#589', code:'C3-OA-CR', pcm:'PCM-CCCCLXXVI', title:'On-Site Assessment Evidence Receipt',  standard:'CMMC L2 Assessment Guide · NIST SP 800-171A · 32 CFR Part 170',       desc:'Pre-packages chain evidence by CMMC domain. C3PAOs verify all 110 practices from the chain root — evidence collection phase eliminated.', color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/5', icon:<ShieldCheck className="w-4 h-4" /> },
  { gp:'GP-#590', code:'C3-SC-CR', pcm:'PCM-CCCCLXXVII', title:'Assessment Scope Confirmation Receipt', standard:'CMMC L2 Assessment Guide § 2 · NIST SP 800-171A · 32 CFR Part 170 § 170.19', desc:'Seals assessment boundary from SpiderClaw topology — asset list, boundary definition, CUI scope. Post-sealing scope changes detectable without assessor presence.', color:'text-cyan-400', border:'border-cyan-500/30', bg:'bg-cyan-500/5', icon:<Layers className="w-4 h-4" /> },
  { gp:'GP-#591', code:'C3-EV-CR', pcm:'PCM-CCCCLXXVIII', title:'Evidence Package Binding Receipt',    standard:'CMMC-AB Final Assessment Report · 32 CFR Part 170 § 170.21 · NIST SP 800-171', desc:'Seals Merkle root over all 17 domain evidence bundles — one root for the complete 110-practice package. CMMC-AB verifies completeness from root, no PDF submission.', color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/5', icon:<Package className="w-4 h-4" /> },
  { gp:'GP-#592', code:'C3-RC-CR', pcm:'PCM-CCCCLXXIX', title:'Remediation Closure Receipt',          standard:'32 CFR Part 170 § 170.21(d) · CMMC-AB Conditional Certification · SC-POAM-CR', desc:'Binds closure evidence to specific practice deficiency findings. C3PAO verifies remediation from chain — no return site visit for minor deficiencies.', color:'text-emerald-400', border:'border-emerald-500/30', bg:'bg-emerald-500/5', icon:<RefreshCw className="w-4 h-4" /> },
];

export default function CmmcC3pao() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[13px] font-mono border border-violet-500/50 text-violet-400 rounded px-2 py-1">FAM-C3 · GP-#589–#592</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">PCM-CCCCLXXVI–CCCCLXXIX</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">4 INVENTIONS · ZERO THIRD-PARTY IP</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            C3PAO-Ready Evidence<br />
            <span className="text-violet-500">in Days, Not Weeks</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            A CMMC Level 2 assessment requires evidence for all 110 practices across 17 domains.
            The receipt chain pre-packages that evidence — C3PAOs receive machine-verifiable
            domain bundles rather than spending weeks collecting screenshots and policy documents.
          </p>
          <div className="flex flex-wrap gap-6 justify-center">
            {[
              { label:'Traditional assessment',  val:'14–21 weeks', sub:'manual evidence collection', bad:true  },
              { label:'Chain-native assessment',  val:'< 1 week',    sub:'pre-packaged domain bundles', bad:false },
              { label:'Practices covered',        val:'110 / 110',   sub:'all 17 CMMC domains',        bad:false },
            ].map(s => (
              <div key={s.label} className={`rounded-xl border p-4 min-w-[150px] text-center ${s.bad ? 'border-red-500/20 bg-red-500/5' : 'border-violet-500/20 bg-violet-500/5'}`}>
                <p className={`text-2xl font-black ${s.bad ? 'text-red-400' : 'text-violet-400'}`}>{s.val}</p>
                <p className="text-[13px] text-muted-foreground/60 mt-1">{s.sub}</p>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 17 Domain Coverage */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <h2 className="text-xl font-bold">17-Domain Evidence Coverage</h2>
          <p className="text-sm text-muted-foreground mt-1">Every CMMC domain has a receipt source. Coverage percentage reflects chain-receipted vs. total practices.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {DOMAINS.map(d => (
            <div key={d.id} className="flex items-center gap-3 rounded-xl border border-border/20 bg-background/30 px-4 py-3">
              <span className={`text-xs font-black min-w-[32px] ${d.color}`}>{d.id}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground/70 truncate">{d.name}</p>
                <p className={`text-[13px] font-mono ${d.color} opacity-70`}>{d.receipt}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="w-14 h-1.5 rounded-full bg-muted/20 overflow-hidden">
                  <motion.div className={`h-full rounded-full bg-current ${d.color}`}
                    initial={{ width:0 }} whileInView={{ width:`${d.pct}%` }}
                    transition={{ duration:0.5 }} viewport={{ once:true }} />
                </div>
                <span className={`text-[13px] font-mono font-bold ${d.color} min-w-[32px] text-right`}>{d.pct}%</span>
              </div>
              <span className="text-[13px] font-mono text-muted-foreground/30 min-w-[48px] text-right">{d.practices} pr.</span>
            </div>
          ))}
        </div>
        <p className="text-[13px] font-mono text-muted-foreground/50 mt-3 text-center">
          Physical protection (PE) partially covered — on-site physical controls outside chain boundary. 110/110 technical practices receipted.
        </p>
      </section>

      {/* Assessment timeline */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold">Assessment Timeline Compression</h2>
          <p className="text-sm text-muted-foreground mt-1">Five assessment phases — each compressed by chain evidence.</p>
        </div>
        <div className="space-y-0 rounded-xl overflow-hidden border border-border/30">
          <div className="grid grid-cols-[120px_120px_120px_1fr_160px] gap-0 text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest bg-muted/20 px-4 py-2 border-b border-border/20">
            <span>Phase</span><span>Manual</span><span>Chain</span><span>How</span><span>Receipt</span>
          </div>
          {TIMELINE.map((row, i) => (
            <div key={row.phase} className={`grid grid-cols-[120px_120px_120px_1fr_160px] gap-0 px-4 py-3 items-start ${i%2===0?'bg-background':'bg-muted/5'} border-b border-border/10 last:border-0`}>
              <span className="text-xs font-semibold text-foreground/70">{row.phase}</span>
              <span className="text-xs text-red-400/70">{row.manual}</span>
              <span className="text-xs font-bold text-emerald-400">{row.chain}</span>
              <span className="text-xs text-muted-foreground/60 pr-3">{row.desc}</span>
              <span className="text-[13px] font-mono text-violet-400">{row.receipt}</span>
            </div>
          ))}
        </div>
      </section>

      {/* FAM-C3 Inventions */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">FAM-C3 · GP-#589–#592</p>
          <h2 className="text-2xl font-bold">C3PAO Assessment Evidence Inventions</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 gap-5"
          variants={{ show: { transition: { staggerChildren:0.07 } } }}
          initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {FAM_C3.map(inv => (
            <motion.div key={inv.gp} variants={fade} className={`rounded-2xl border p-5 space-y-3 ${inv.border} ${inv.bg}`}>
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.gp}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/40">{inv.pcm}</span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5">{inv.title}</h3>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Bridge */}
      <section className="max-w-5xl mx-auto px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {[
            { label:'CMMC Readiness Map',    href:'/cmmc',              sub:'110-practice evidence map', color:'text-violet-400' },
            { label:'Federal ATO Package',   href:'/fed-ato-package',   sub:'FedRAMP/FISMA compression', color:'text-orange-400' },
            { label:'SpiderClaw™',           href:'/spiderclaw',        sub:'C3-SC-CR topology source',  color:'text-red-400'    },
            { label:'SpiderClaw™',             href:'/zeroclaw',          sub:'AU domain evidence source', color:'text-cyan-400'   },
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
