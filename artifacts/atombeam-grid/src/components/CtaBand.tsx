import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  BookOpen,
  PlaySquare,
  X,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { API_BASE } from '@/lib/api';

type Intent = 'demo' | 'spec' | 'pilot';

const INTENTS: Record<
  Intent,
  {
    icon: typeof Calendar;
    label: string;
    title: string;
    subtitle: string;
    cta: string;
    source: string;
    magnet: string | null;
    specFile: string | null;
    accent: string;
  }
> = {
  demo: {
    icon: Calendar,
    label: 'Book a Technical Demo',
    title: 'Book a Technical Demo',
    subtitle:
      'Talk to Guardian Posse Engineering about AI governance for your critical infrastructure. We will reach out within one business day.',
    cta: 'Request Demo',
    source: 'cta-book-demo',
    magnet: null,
    specFile: null,
    accent: 'border-primary/40',
  },
  spec: {
    icon: BookOpen,
    label: 'Request the Governance Spec',
    title: 'Get the Governance Spec',
    subtitle:
      'Receive the VeriGate technical specification (VG-SPEC-001) and the AI Governance receipt chain documentation — delivered to your inbox and auto-downloaded now.',
    cta: 'Send Me the Spec',
    source: 'cta-spec-sheet',
    magnet: 'verigate-spec',
    specFile: 'testbed/neurpac-measurement-report.pdf',
    accent: 'border-sky-400/40',
  },
  pilot: {
    icon: PlaySquare,
    label: 'Start a Pilot — 30 Days',
    title: 'Start a 30-Day Governance Pilot',
    subtitle:
      'Guardian Posse Engineering deploys the FAM-AG receipt chain on your AI inference infrastructure. No commitment required — see every inference governed and receipted on your actual systems.',
    cta: 'Start My Pilot',
    source: 'cta-pilot-30',
    magnet: null,
    specFile: null,
    accent: 'border-primary/60',
  },
};

type Status = 'idle' | 'loading' | 'success' | 'error';

interface FormState {
  name: string;
  email: string;
  company: string;
  message: string;
}

function ContactModal({
  intent,
  onClose,
}: {
  intent: Intent;
  onClose: () => void;
}) {
  const cfg = INTENTS[intent];
  const Icon = cfg.icon;

  const [form, setForm] = useState<FormState>({
    name: '',
    email: '',
    company: '',
    message: '',
  });
  const [status, setStatus] = useState<Status>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  function set(key: keyof FormState, val: string) {
    setForm((f) => ({ ...f, [key]: val }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.email.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      setStatus('error');
      return;
    }
    setStatus('loading');
    setErrorMsg('');
    try {
      const res = await fetch(`${API_BASE}leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim() || undefined,
          email: form.email.trim().toLowerCase(),
          company: form.company.trim() || undefined,
          message: form.message.trim() || undefined,
          source: cfg.source,
          magnetDownloaded: cfg.magnet ?? undefined,
        }),
      });
      if (!res.ok && res.status !== 200) {
        throw new Error(`Server error ${res.status}`);
      }
      setStatus('success');
      if (cfg.specFile) {
        const a = document.createElement('a');
        a.href = `${import.meta.env.BASE_URL}${cfg.specFile}`;
        a.download = cfg.specFile.split('/').pop() ?? 'spec.pdf';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch (err) {
      setErrorMsg('Something went wrong — please try again or email us directly.');
      setStatus('error');
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      {/* Backdrop */}
      <motion.div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />

      {/* Panel */}
      <motion.div
        className={`relative w-full sm:max-w-lg bg-card border-2 ${cfg.accent} shadow-2xl`}
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-0.5">
                Guardian Posse Engineering
              </div>
              <h2 className="font-bold text-foreground text-base leading-tight">
                {cfg.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors mt-0.5 shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-5">
          {status === 'success' ? (
            <motion.div
              className="py-6 text-center"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
            >
              <CheckCircle2 className="w-10 h-10 text-primary mx-auto mb-3" />
              <p className="font-bold text-foreground text-lg mb-1">
                {intent === 'demo' && "Demo request received."}
                {intent === 'spec' && "Spec sheet on its way."}
                {intent === 'pilot' && "Pilot request received."}
              </p>
              <p className="text-muted-foreground text-sm">
                {intent === 'spec'
                  ? 'Your download should have started. Check your inbox shortly for the full package.'
                  : 'Guardian Posse Engineering will be in touch within one business day.'}
              </p>
              {intent === 'spec' && (
                <a
                  href={`${import.meta.env.BASE_URL}${cfg.specFile}`}
                  download
                  className="inline-flex items-center gap-1.5 mt-4 text-xs font-mono text-primary hover:underline"
                >
                  Download not starting? Click here ↓
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="mt-5 inline-flex items-center justify-center gap-1.5 border border-border px-4 py-2 text-sm font-medium hover:bg-muted transition-colors"
              >
                Close
              </button>
            </motion.div>
          ) : (
            <form onSubmit={submit} noValidate>
              <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                {cfg.subtitle}
              </p>

              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => set('name', e.target.value)}
                      placeholder="Jane Smith"
                      className="w-full bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/80 focus:outline-none focus:border-primary/60 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
                      Company
                    </label>
                    <input
                      type="text"
                      value={form.company}
                      onChange={(e) => set('company', e.target.value)}
                      placeholder="Acme Grid Co."
                      className="w-full bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/80 focus:outline-none focus:border-primary/60 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
                    Email <span className="text-primary">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => set('email', e.target.value)}
                    placeholder="jane@company.com"
                    className="w-full bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/80 focus:outline-none focus:border-primary/60 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
                    {intent === 'demo' && 'What would you like to see?'}
                    {intent === 'spec' && 'Anything specific you need covered?'}
                    {intent === 'pilot' && 'Tell us about your edge infrastructure'}
                  </label>
                  <textarea
                    value={form.message}
                    onChange={(e) => set('message', e.target.value)}
                    rows={3}
                    placeholder={
                      intent === 'pilot'
                        ? 'Link technology, number of nodes, bandwidth constraints...'
                        : 'Optional — any context helps us prepare.'
                    }
                    className="w-full bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/80 focus:outline-none focus:border-primary/60 transition-colors resize-none"
                  />
                </div>
              </div>

              {status === 'error' && (
                <div className="flex items-start gap-2 mt-3 text-xs text-red-400 border border-red-500/30 bg-red-500/10 px-3 py-2">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-border">
                <p className="text-xs text-muted-foreground/88 font-mono">
                  No spam. No commitment.
                </p>
                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold uppercase tracking-wide transition-all disabled:opacity-60 ${
                    intent === 'pilot'
                      ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_20px_rgba(0,229,255,0.2)] hover:shadow-[0_0_30px_rgba(0,229,255,0.3)]'
                      : 'bg-foreground text-background hover:bg-foreground/90'
                  }`}
                >
                  {status === 'loading' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  {status === 'loading' ? 'Sending…' : cfg.cta}
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

export function CtaBand() {
  const [activeIntent, setActiveIntent] = useState<Intent | null>(null);

  return (
    <>
      <section className="py-8 bg-primary/5 border-t border-b border-primary/20 relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-4xl h-64 bg-primary/10 blur-[120px] pointer-events-none" />

        <div className="container mx-auto px-6 max-w-6xl relative z-10">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="text-center md:text-left">
              <h2 className="text-2xl md:text-3xl font-bold mb-2 text-foreground">
                Govern your critical infrastructure AI.
              </h2>
              <p className="text-muted-foreground font-mono text-sm uppercase tracking-wider">
                Talk to Guardian Posse Engineering about AI governance for your infrastructure.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
              <button
                type="button"
                onClick={() => setActiveIntent('demo')}
                className="group flex items-center justify-center gap-2 bg-card border border-border hover:border-primary/50 hover:bg-primary/5 text-foreground px-6 py-4 rounded transition-all text-sm font-bold uppercase tracking-wide"
              >
                <Calendar className="w-4 h-4 text-primary" />
                Book a Technical Demo
              </button>

              <button
                type="button"
                onClick={() => setActiveIntent('spec')}
                className="group flex items-center justify-center gap-2 bg-card border border-border hover:border-primary/50 hover:bg-primary/5 text-foreground px-6 py-4 rounded transition-all text-sm font-bold uppercase tracking-wide"
              >
                <BookOpen className="w-4 h-4 text-primary" />
                Request the Spec Sheet
              </button>

              <button
                type="button"
                onClick={() => setActiveIntent('pilot')}
                className="group flex items-center justify-center gap-2 bg-primary text-primary-foreground px-6 py-4 rounded transition-all text-sm font-bold uppercase tracking-wide shadow-[0_0_20px_rgba(0,229,255,0.2)] hover:shadow-[0_0_30px_rgba(0,229,255,0.3)] hover:bg-primary/90"
              >
                <PlaySquare className="w-4 h-4" />
                Start a Pilot — 30 Days
              </button>
            </div>
          </div>
        </div>
      </section>

      <AnimatePresence>
        {activeIntent && (
          <ContactModal
            intent={activeIntent}
            onClose={() => setActiveIntent(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
