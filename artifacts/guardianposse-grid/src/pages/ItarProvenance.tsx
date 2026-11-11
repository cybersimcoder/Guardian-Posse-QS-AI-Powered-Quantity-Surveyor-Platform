// ItarProvenance.tsx  — FAM-IP ITAR & Export Artifact Provenance
// GP-#593–#596  ·  PCM-CCCCLXXX–CCCCLXXXIII

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, FileText, ShieldCheck, ArrowRight, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';

const fade = { hidden:{ opacity:0, y:14 }, show:{ opacity:1, y:0, transition:{ duration:0.35 } } };

function djb2(s: string) { let h=5381; for(let i=0;i<s.length;i++) h=((h<<5)+h)^s.charCodeAt(i); return (h>>>0).toString(16).padStart(8,'0'); }
function mockTag(s: string) { return djb2(s).slice(0,8)+djb2(s+'|ip').slice(0,4)+'…'+djb2(s+'|x').slice(-4); }

// ── ITAR requirement coverage ─────────────────────────────────────────────────

const ITAR_REQS = [
  { section:'§ 122.5',  title:'Records maintenance',           receipt:'IP-TC-CR',  status:'COVERED', note:'Custody records tamper-evident, per-session' },
  { section:'§ 123.9',  title:'TAA/MLA authorization',         receipt:'IP-AB-CR',  status:'COVERED', note:'License numbers bound to access grants' },
  { section:'§ 120.17', title:'Deemed export (foreign natl.)', receipt:'IP-AB-CR',  status:'COVERED', note:'Boundary seals citizenship/license state per epoch' },
  { section:'§ 125',    title:'Technical data exports',        receipt:'IP-XF-CR',  status:'COVERED', note:'Every transmission receipted as export event' },
  { section:'§ 123',    title:'Export license utilization',    receipt:'IP-XF-CR',  status:'COVERED', note:'Cumulative utilization tracked per line item' },
  { section:'§ 127.12', title:'Voluntary disclosure',          receipt:'IP-RC-CR',  status:'COVERED', note:'Receipt chain bounds violation scope' },
  { section:'§ 122',    title:'Annual registration',           receipt:'IP-RC-CR',  status:'COVERED', note:'Annual certification bound to chain evidence' },
  { section:'§ 127.6',  title:'DDTC audit',                   receipt:'IP-TC-CR',  status:'COVERED', note:'Chain root covers full audit period' },
  { section:'EAR § 758',title:'AES / export clearance',       receipt:'IP-XF-CR',  status:'COVERED', note:'Dual-use export events receipted under ECRA' },
  { section:'EAR § 762',title:'EAR recordkeeping',            receipt:'IP-RC-CR',  status:'COVERED', note:'EAR dual-use overlay in annual cert receipt' },
];

// ── Export transaction demo ───────────────────────────────────────────────────

interface ExportEvent {
  hash: string; ts: string; epoch: number;
  license: string; usml: string; endUser: string; endUse: string;
}

function ExportTransactionDemo() {
  const [event, setEvent] = useState<ExportEvent | null>(null);
  const [busy, setBusy] = useState(false);

  const generate = () => {
    setBusy(true);
    setTimeout(() => {
      const ts = Date.now();
      setEvent({
        hash: mockTag(`itar-export-${ts}`),
        ts: new Date().toISOString().slice(0,19).replace('T',' '),
        epoch: 440 + Math.floor(Math.random()*15),
        license: `MDE-${(Math.random()*90000+10000).toFixed(0)}`,
        usml: `USML Cat. VIII(a) — Aircraft Systems`,
        endUser: `NATO Ally (authorized foreign establishment)`,
        endUse: `Defense — airworthiness certification test data`,
      });
      setBusy(false);
    }, 900);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={generate} disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg border border-orange-500/40 bg-orange-500/10 px-4 py-2 text-xs font-semibold text-orange-300 hover:bg-orange-500/20 disabled:opacity-40 transition-all">
          {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
          {busy ? 'Sealing IP-XF-CR receipt…' : 'Generate Export Transaction Receipt'}
        </button>
        {event && <button onClick={() => setEvent(null)} className="text-[13px] font-mono text-muted-foreground/40 hover:text-muted-foreground/70 transition-colors">Reset</button>}
      </div>

      {/* Simulated export form */}
      <div className="rounded-xl border border-border/30 bg-muted/5 p-5 space-y-3">
        <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-2">Export Event (Simulated) — 22 CFR § 125 / § 123</p>
        {[
          { label:'USML Category',     value:'Category VIII(a) — Aircraft Systems (defense article)' },
          { label:'Export Type',       value:'Electronic — technical data transmission (encrypted channel)' },
          { label:'Approx. License',   value:'MDE-XXXXXXX (TAA, State Dept. authorized)' },
          { label:'End-User',          value:'NATO Ally — foreign establishment with ITAR authorization' },
          { label:'End-Use',           value:'Defense — airworthiness certification test data' },
          { label:'Custody Prior',     value:'IP-TC-CR receipted: all prior access events chain-bound' },
        ].map(r => (
          <div key={r.label} className="grid grid-cols-[170px_1fr] gap-2">
            <span className="text-[13px] font-mono text-muted-foreground/40">{r.label}</span>
            <span className="text-xs text-foreground/60">{r.value}</span>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {event && (
          <motion.div initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0, y:10 }}
            className="rounded-2xl border border-orange-500/40 bg-orange-500/8 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Lock className="w-4 h-4 text-orange-400" />
              <span className="text-sm font-bold text-orange-300">IP-XF-CR — Export Transaction Receipt Sealed</span>
              <span className="ml-auto text-[13px] font-mono text-orange-400/60">GP-#595 · PCM-CCCCLXXXII</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div className="rounded-lg border border-orange-500/20 bg-background/40 p-3">
                <p className="text-[13px] font-mono text-muted-foreground/40 mb-1">Receipt Tag</p>
                <p className="text-[13px] font-mono text-orange-400">{event.hash}</p>
              </div>
              <div className="rounded-lg border border-orange-500/20 bg-background/40 p-3">
                <p className="text-[13px] font-mono text-muted-foreground/40 mb-1">License (simulated)</p>
                <p className="text-sm font-bold text-orange-400">{event.license}</p>
              </div>
              <div className="rounded-lg border border-orange-500/20 bg-background/40 p-3">
                <p className="text-[13px] font-mono text-muted-foreground/40 mb-1">Chain Epoch</p>
                <p className="text-xl font-black text-orange-400">#{event.epoch}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div><span className="font-mono text-muted-foreground/40">USML: </span><span className="text-foreground/60">{event.usml}</span></div>
              <div><span className="font-mono text-muted-foreground/40">End-user: </span><span className="text-foreground/60">{event.endUser}</span></div>
              <div><span className="font-mono text-muted-foreground/40">End-use: </span><span className="text-foreground/60">{event.endUse}</span></div>
              <div><span className="font-mono text-muted-foreground/40">Timestamp: </span><span className="text-foreground/60">{event.ts}</span></div>
            </div>
            <p className="text-[13px] font-mono text-orange-400/50 mt-3 text-center">
              DDTC-auditable from chain root · IP-TC-CR custody chain bound · IP-RC-CR annual cert covers this transaction
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const FAM_IP = [
  { gp:'GP-#593', code:'IP-TC-CR', pcm:'PCM-CCCCLXXX',    title:'Technical Data Custody Receipt',          standard:'ITAR 22 CFR § 122.5 · § 127.6 · NIST SP 800-171 IA-2/IA-4 · EAR 15 CFR § 762 · DFARS 252.204-7012', desc:'Seals every USML technical data access event — who, what, when, where, under what authorization. Custody records tamper-evident from the chain root. DDTC audits answered without reconstructing logs.', color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/5', icon:<FileText className="w-4 h-4" /> },
  { gp:'GP-#594', code:'IP-AB-CR', pcm:'PCM-CCCCLXXXI',   title:'Authorization Boundary Receipt',           standard:'ITAR 22 CFR § 120.17 (deemed export) · § 123.9 (TAA/MLA) · DDTC compliance · EAR 15 CFR § 734.13', desc:'Seals authorization boundary per epoch — persons, citizenship, license numbers. Deemed-export violations are detectable without a site audit. TAA/MLA license numbers bound to specific access grants.', color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/5', icon:<ShieldCheck className="w-4 h-4" /> },
  { gp:'GP-#595', code:'IP-XF-CR', pcm:'PCM-CCCCLXXXII',  title:'Export Transaction Receipt',               standard:'ITAR 22 CFR § 123 · § 125 · EAR 15 CFR § 758 · AES filing requirements · ECRA § 1742', desc:'Seals every export transaction — physical and electronic. License line item utilization tracked cumulatively. DDTC auditors verify any transaction from the chain without paper records.', color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/5', icon:<Lock className="w-4 h-4" /> },
  { gp:'GP-#596', code:'IP-RC-CR', pcm:'PCM-CCCCLXXXIII', title:'Regulatory Compliance Certification Receipt', standard:'ITAR 22 CFR § 122 (registration) · § 127.12 (voluntary disclosure) · EAR 15 CFR § 764.5 · ECRA § 1742', desc:'Seals the annual compliance certification — full year covered by IP-TC-CR, IP-AB-CR, and IP-XF-CR receipts. Voluntary disclosure receipts bound violation scope. EAR dual-use overlay under ECRA.', color:'text-emerald-400', border:'border-emerald-500/30', bg:'bg-emerald-500/5', icon:<CheckCircle2 className="w-4 h-4" /> },
];

export default function ItarProvenance() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-orange-950/15 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[13px] font-mono border border-orange-500/50 text-orange-400 rounded px-2 py-1">FAM-IP · GP-#593–#596</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">PCM-CCCCLXXX–CCCCLXXXIII</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">4 INVENTIONS · ZERO THIRD-PARTY IP</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            ITAR Artifact<br />
            <span className="text-orange-500">Provenance Chain</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            ITAR (22 CFR Parts 120–130) requires defense contractors to maintain verifiable custody
            records for all USML technical data — every access, every authorization, every export.
            The receipt chain makes custody records tamper-evident and DDTC-auditable from a single root.
          </p>
          <div className="flex flex-wrap gap-5 justify-center">
            {[
              { label:'Self-reported log files', val:'Alterable',   sub:'cannot be trusted retroactively', bad:true  },
              { label:'Chain custody records',   val:'Tamper-evident', sub:'hash-chain detects any change', bad:false },
              { label:'DDTC audit time',         val:'< 1 day',    sub:'full history from chain root',    bad:false },
            ].map(s => (
              <div key={s.label} className={`rounded-xl border p-4 min-w-[150px] text-center ${s.bad?'border-red-500/20 bg-red-500/5':'border-orange-500/20 bg-orange-500/5'}`}>
                <p className={`text-2xl font-black ${s.bad?'text-red-400':'text-orange-400'}`}>{s.val}</p>
                <p className="text-[13px] text-muted-foreground/60 mt-1">{s.sub}</p>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Export Transaction Demo */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-1">Interactive Demo · IP-XF-CR</p>
          <h2 className="text-xl font-bold">Export Transaction Receipt Generator</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Simulate an ITAR-controlled technical data export — the receipt seals all § 123 / § 125
            required fields into a tamper-evident chain record. DDTC auditors verify from the chain root.
          </p>
        </div>
        <ExportTransactionDemo />
      </section>

      {/* ITAR Coverage */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-5">
          <h2 className="text-lg font-bold">ITAR & EAR Requirement Coverage</h2>
          <p className="text-xs text-muted-foreground mt-1">Every major DDTC / BIS requirement covered by a specific receipt type.</p>
        </div>
        <div className="rounded-xl border border-border/30 overflow-hidden">
          <div className="grid grid-cols-[90px_1fr_100px_80px] gap-0 text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest bg-muted/20 px-4 py-2 border-b border-border/20">
            <span>Section</span><span>Requirement</span><span>Receipt</span><span>Status</span>
          </div>
          {ITAR_REQS.map((row, i) => (
            <div key={row.section} className={`grid grid-cols-[90px_1fr_100px_80px] gap-0 px-4 py-2.5 items-start ${i%2===0?'bg-background':'bg-muted/5'} border-b border-border/10 last:border-0`}>
              <span className="text-[13px] font-mono font-bold text-foreground/60">{row.section}</span>
              <div className="pr-3">
                <p className="text-xs text-foreground/70">{row.title}</p>
                <p className="text-[13px] text-muted-foreground/40">{row.note}</p>
              </div>
              <span className="text-[13px] font-mono text-orange-400/80">{row.receipt}</span>
              <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-400" /><span className="text-[13px] font-mono text-emerald-400">{row.status}</span></span>
            </div>
          ))}
        </div>
      </section>

      {/* FAM-IP Inventions */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">FAM-IP · GP-#593–#596</p>
          <h2 className="text-2xl font-bold">ITAR Provenance Inventions</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }}
          initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {FAM_IP.map(inv => (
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
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-1 leading-relaxed">{inv.standard}</p>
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
            { label:'CMMC C3PAO Evidence',   href:'/cmmc-c3pao',       sub:'32 CFR Part 170 evidence',  color:'text-violet-400' },
            { label:'Cyber Insurance',        href:'/cyber-insurance',  sub:'ACORD 800 chain coverage',  color:'text-rose-400'   },
            { label:'Continuous ATO (cATO)', href:'/continuous-ato',   sub:'Federal auth engine',       color:'text-emerald-400'},
            { label:'Federal ATO Package',   href:'/fed-ato-package',  sub:'FedRAMP/FISMA compression', color:'text-orange-400' },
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
