import { Link } from 'wouter';
import { ShieldCheck, FileCheck, Lock, BookOpen, ArrowRight, ExternalLink } from 'lucide-react';

const CHAIN_STEPS = [
  {
    id: 'MIA-CR',
    label: 'Model Integrity Anchor',
    patent: 'GP-#222',
    pcm: 'PCM-CXIII',
    color: 'border-cyan-500/50 bg-cyan-500/5 text-cyan-400',
    dotColor: 'bg-cyan-400',
    icon: ShieldCheck,
    question: 'Was the deployed model the approved one?',
    desc: 'Seals model artifact hash + inference config into the HMAC chain at each deployment. Silent binary swaps or config changes diverge the tag at the exact deployment tick.',
    maps: ['EU AI Act Art. 9(7)', 'NIST MAP 1.5', 'CMMC AC.3.017'],
  },
  {
    id: 'IAR-CR',
    label: 'Inference Audit Receipt',
    patent: 'GP-#223',
    pcm: 'PCM-CXIV',
    color: 'border-violet-500/50 bg-violet-500/5 text-violet-400',
    dotColor: 'bg-violet-400',
    icon: FileCheck,
    question: 'What exact input/output did this inference produce?',
    desc: 'Binds the precise input/output pair of every AI inference into a tamper-evident receipt. The output cannot be substituted without breaking the chain.',
    maps: ['EU AI Act Art. 13', 'NIST MEASURE 2.5', 'ISO 42001 §9'],
  },
  {
    id: 'ACL-CR',
    label: 'Access Control Ledger',
    patent: 'GP-#224',
    pcm: 'PCM-CXV',
    color: 'border-amber-500/50 bg-amber-500/5 text-amber-400',
    dotColor: 'bg-amber-400',
    icon: Lock,
    question: 'Was this requestor authorized for this scope at this time?',
    desc: 'Records the authorization scope and requestor identity at inference time. Retro-authorization attempts diverge from the chain.',
    maps: ['EU AI Act Art. 10(5)', 'NIST GOVERN 1.1', 'CISA AI Lifecycle'],
  },
  {
    id: 'RDP-CR',
    label: 'Regulatory Deployment Posture',
    patent: 'GP-#225',
    pcm: 'PCM-CXVI',
    color: 'border-rose-500/50 bg-rose-500/5 text-rose-400',
    dotColor: 'bg-rose-400',
    icon: BookOpen,
    question: 'What was the governance posture at inference time?',
    desc: 'Seals the active regulatory mapping (EU AI Act / NIST AI RMF / ISO 42001 / CISA) into the chain. Governance posture is provable at any audit checkpoint.',
    maps: ['EU AI Act Art. 17', 'NIST GOVERN 6.1', 'ISO 42001 §6.2'],
  },
];

const FRAMEWORKS = [
  { name: 'EU AI Act', color: 'border-blue-500/30 text-blue-300 bg-blue-500/5' },
  { name: 'NIST AI RMF', color: 'border-cyan-500/30 text-cyan-300 bg-cyan-500/5' },
  { name: 'ISO/IEC 42001', color: 'border-violet-500/30 text-violet-300 bg-violet-500/5' },
  { name: 'CISA AI Lifecycle', color: 'border-amber-500/30 text-amber-300 bg-amber-500/5' },
];

export function AiGovernanceSection() {
  return (
    <section className="py-16 border-t border-border relative overflow-hidden bg-gradient-to-br from-card/60 to-background">
      <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
      <div className="absolute top-0 right-0 w-[700px] h-[500px] bg-violet-500/4 blur-[180px] rounded-full pointer-events-none" />

      <div className="container mx-auto px-6 max-w-6xl relative z-10">

        {/* Header */}
        <div className="mb-12">
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-violet-500/40 bg-violet-500/10 text-violet-300 text-xs font-mono uppercase tracking-widest font-bold">
              FAM-AG · AI Governance
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80">
              GP-#222–#225 · PCM-CXIII–CXVI · WebCrypto HMAC-SHA-256
            </span>
          </div>

          <div className="grid md:grid-cols-2 gap-8 items-start">
            <div>
              <h2 className="text-3xl md:text-5xl font-bold mb-4 leading-tight">
                Invention{' '}
                <span className="text-muted-foreground/40">→</span>{' '}
                <span className="text-violet-400">Receipt Chain</span>{' '}
                <span className="text-muted-foreground/40">→</span>{' '}
                <span className="text-cyan-400">Compliance</span>
              </h2>
              <p className="text-muted-foreground text-lg leading-relaxed">
                Every AI inference event is sealed into a four-step HMAC chain.
                Each step closes a different governance gap — model integrity, output binding,
                access authority, and regulatory posture — in a single provable receipt sequence.
              </p>
            </div>

            <div className="space-y-2 text-sm font-mono">
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Maps to 4 frameworks</div>
              {FRAMEWORKS.map(fw => (
                <div key={fw.name} className={`inline-flex items-center gap-2 mr-2 mb-2 px-3 py-1.5 rounded border ${fw.color} text-xs font-mono uppercase tracking-widest`}>
                  {fw.name}
                </div>
              ))}
              <p className="text-xs text-muted-foreground/80 leading-relaxed pt-2">
                Status: <span className="text-amber-400 font-semibold">preparing</span> — implementation live in browser; patent applications in preparation (GP-#222–#225).
              </p>
            </div>
          </div>
        </div>

        {/* Pipeline visual — horizontal on desktop */}
        <div className="mb-10">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-5 flex items-center gap-2">
            <span className="flex h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
            Live receipt chain — runs in browser via WebCrypto
          </div>

          {/* Chain flow */}
          <div className="flex flex-col lg:flex-row items-stretch gap-0">
            {CHAIN_STEPS.map((step, i) => (
              <div key={step.id} className="flex lg:flex-col items-stretch lg:items-center flex-1">
                {/* Card */}
                <div className={`flex-1 border ${step.color.split(' ')[0]} ${step.color.split(' ')[1]} rounded-xl p-5 relative`}>
                  {/* Step badge */}
                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[13px] font-mono uppercase tracking-widest border ${step.color} mb-3`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${step.dotColor}`} />
                    {step.id}
                  </div>

                  <h3 className="font-bold text-foreground text-sm leading-snug mb-1">{step.label}</h3>

                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-[13px] font-mono text-muted-foreground/70 uppercase tracking-widest">{step.patent}</span>
                    <span className="text-muted-foreground/30">·</span>
                    <span className="text-[13px] font-mono text-muted-foreground/70 uppercase tracking-widest">{step.pcm}</span>
                  </div>

                  <p className="text-xs text-muted-foreground/90 italic mb-3 leading-relaxed border-l-2 border-border/60 pl-2">
                    "{step.question}"
                  </p>

                  <p className="text-xs text-muted-foreground/80 leading-relaxed mb-4">{step.desc}</p>

                  <div className="space-y-1">
                    {step.maps.map(m => (
                      <div key={m} className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-widest">
                        → {m}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Arrow connector */}
                {i < CHAIN_STEPS.length - 1 && (
                  <div className="flex items-center justify-center p-2 shrink-0 text-muted-foreground/30">
                    <ArrowRight className="w-4 h-4 rotate-90 lg:rotate-0" />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Bridge tail */}
          <div className="mt-4 flex items-center gap-3 pl-2">
            <div className="h-px flex-1 bg-gradient-to-r from-rose-500/30 to-transparent" />
            <div className="border border-border/60 bg-card/60 rounded px-4 py-2 text-xs font-mono text-muted-foreground/80 uppercase tracking-widest">
              ACM-BR bridge → external SOC / governance chain
            </div>
          </div>
        </div>

        {/* Invention → Implementation breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
          {[
            {
              stage: '01 · Invention',
              title: 'Formal proof binding',
              desc: 'Each receipt property (artifact-binding, input-binding, auth-scope, posture-binding) is defined as a formal invariant before code is written.',
              accent: 'text-cyan-400 border-cyan-500/30',
            },
            {
              stage: '02 · Implementation',
              title: 'WebCrypto HMAC chain',
              desc: 'Four HMAC-SHA-256 functions run browser-safe and server-safe. The chain is chain-compatible with FAM-AC Authority Continuity via ACM-BR.',
              accent: 'text-violet-400 border-violet-500/30',
            },
            {
              stage: '03 · Compliance evidence',
              title: 'Framework mapping per run',
              desc: 'Every receipt carries a regulatory posture field. EU AI Act, NIST AI RMF, ISO 42001, and CISA citations are bound at inference time — not added post-hoc.',
              accent: 'text-amber-400 border-amber-500/30',
            },
          ].map(row => (
            <div key={row.stage} className={`border ${row.accent.split(' ')[1]} bg-card/40 rounded-xl p-5`}>
              <div className={`text-[13px] font-mono uppercase tracking-widest mb-2 font-bold ${row.accent.split(' ')[0]}`}>{row.stage}</div>
              <h4 className="font-bold text-foreground text-sm mb-2">{row.title}</h4>
              <p className="text-xs text-muted-foreground/85 leading-relaxed">{row.desc}</p>
            </div>
          ))}
        </div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-4">
          <Link
            href="/cyber-ai-governance"
            className="inline-flex items-center gap-2 bg-violet-600 text-white px-6 py-3 rounded font-bold text-xs uppercase tracking-widest hover:bg-violet-500 transition-colors"
          >
            AI Governance Bridge
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/ai-governance-chain"
            className="inline-flex items-center gap-2 border border-violet-500/40 text-violet-300 px-6 py-3 rounded font-bold text-xs uppercase tracking-widest hover:bg-violet-500/10 transition-colors"
          >
            Live chain demo
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/ai-governance-evidence"
            className="inline-flex items-center gap-2 border border-border text-muted-foreground px-6 py-3 rounded font-bold text-xs uppercase tracking-widest hover:text-foreground hover:border-foreground/30 transition-colors"
          >
            Evidence families
          </Link>
        </div>
      </div>
    </section>
  );
}
