import { motion } from 'framer-motion';
import {
  Scale,
  CheckCircle2,
  AlertTriangle,
  CircleSlash,
  Info,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';

/**
 * Legal Posture — a formal legal/spec instrument for the AtomBeam × Energration
 * offering, authored under the SAME verification discipline the Verified Legal AI
 * engine enforces (draft → four independent audit agents → deterministic
 * reconciliation), and using its verdict vocabulary: Verified / Caveated /
 * Abstained. Verdicts and confidence shown here are authored editorial
 * assessments applying that rubric — NOT live engine output. Run the live engine
 * for machine-audited answers.
 */

type Verdict = 'verified' | 'caveated' | 'abstained' | 'disclosure';

const VERDICT: Record<
  Verdict,
  { label: string; icon: typeof CheckCircle2; cls: string; dot: string }
> = {
  verified: {
    label: 'Verified',
    icon: CheckCircle2,
    cls: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300',
    dot: 'text-emerald-400',
  },
  caveated: {
    label: 'Caveated',
    icon: AlertTriangle,
    cls: 'border-amber-400/40 bg-amber-400/10 text-amber-300',
    dot: 'text-amber-400',
  },
  abstained: {
    label: 'Abstained',
    icon: CircleSlash,
    cls: 'border-sky-400/40 bg-sky-400/10 text-sky-300',
    dot: 'text-sky-400',
  },
  disclosure: {
    label: 'Disclosure',
    icon: Info,
    cls: 'border-violet-400/40 bg-violet-400/10 text-violet-300',
    dot: 'text-violet-400',
  },
};

type Article = {
  no: number;
  title: string;
  kicker: string;
  verdict: Verdict;
  confidence: string;
  body: React.ReactNode;
  authorities?: { id: string; href: string; note: string }[];
  caveat?: string;
};

const ARTICLES: Article[] = [
  {
    no: 1,
    title: 'Intellectual Property Standing',
    kicker: 'Patent estate is public record',
    verdict: 'verified',
    confidence: 'High — grounded in USPTO public records',
    body: (
      <>
        The compaction technology is the subject of <strong>issued USPTO patents</strong>{' '}
        spanning the codebook architecture, asymmetric compression/security, and
        neural-network compression. The verdict here records only the{' '}
        <strong>existence, issuance, and assignment</strong> of these public authorities —
        verifiable before any integration; whether they "protect," confer enforceable
        "standing," or read on a given deployment is a legal conclusion reserved to counsel.
        No black-box or trade-secret claim is made for the core method.
      </>
    ),
    authorities: [
      { id: 'US11232076B2', href: 'https://patents.google.com/patent/US11232076B2/en', note: 'Bandwidth-efficient cryptographic data transfer · granted Jan 2022' },
      { id: 'US12407364B2', href: 'https://patents.google.com/patent/US12407364B2/en', note: 'Asymmetric compression / security · granted Sep 2025' },
      { id: 'US12199643B1', href: 'https://patents.google.com/patent/US12199643B1/en', note: 'Controllable lossy compression (VQ-VAE) · granted Jan 2025' },
    ],
    caveat:
      'Verdict covers existence and public availability of the cited authorities only; it does not opine on validity, infringement, freedom-to-operate, or claim scope, which require counsel.',
  },
  {
    no: 2,
    title: 'Program-Name & Affiliation Usage',
    kicker: 'Alignment targets, not endorsements',
    verdict: 'caveated',
    confidence: 'Moderate — names denote alignment, not relationship',
    body: (
      <>
        Program and platform names referenced on this site (e.g. NIWC Pacific /
        Atlantic, PMW 160, NMT, SubHDR, CANES, NIEF) denote{' '}
        <strong>alignment targets</strong> — where the transport primitive could
        apply — not endorsements, sponsorships, contracts, or in-place integrations.
        No government or third-party affiliation, partnership, or certification is
        represented.
      </>
    ),
    caveat:
      'Any contract, sponsorship, or authority-to-operate must be evidenced by a separate written instrument; none is implied by name reference.',
  },
  {
    no: 3,
    title: 'Performance & Capability Representations',
    kicker: 'Estimates and disclosures, scoped honestly',
    verdict: 'caveated',
    confidence: 'Moderate — disclosed / estimated, not fielded guarantees',
    body: (
      <>
        Bandwidth and ROI figures are <strong>mathematical estimates</strong> from
        payload profiles; throughput multipliers are <strong>AtomBeam-disclosed</strong>,
        not independently re-derived here. Maritime-terminal compatibility and any
        synthetic-surrogate result validate the <em>pipeline</em>, not a fielded
        system. Each figure on this site carries its own Built / Measured / Proposed /
        Synthetic seal.
      </>
    ),
    caveat:
      'These representations may or may not require updates or revision as operational data arrives, and are not a fielded performance guarantee absent separate written validation per deployment.',
  },
  {
    no: 4,
    title: 'Regulatory & Certification Status',
    kicker: 'Abstention over a confident guess',
    verdict: 'abstained',
    confidence: 'Abstain — insufficient verified support to claim certification',
    body: (
      <>
        NeurPac is <strong>not represented</strong> as flight-critical, deterministic,
        RTOS-certified, safety-certified, FIPS-validated, or certification-ready in any
        vertical. Consistent with the engine's discipline, we{' '}
        <strong>abstain</strong> rather than assert a status we cannot verify. DOE /
        sensitive deployments typically require codebook generation inside approved secure
        enclaves or air-gapped environments, per the governing program or security authority.
      </>
    ),
    caveat:
      'Certification or accreditation, where required, must be obtained through the relevant authority; nothing here substitutes for that process.',
  },
  {
    no: 5,
    title: 'Nature of This Instrument',
    kicker: 'Methodology demonstration — not legal advice',
    verdict: 'disclosure',
    confidence: 'Disclosure — read before relying',
    body: (
      <>
        This document is a <strong>verification-methodology demonstration</strong>,
        not the practice of law and <strong>not legal advice</strong>. Verdicts and
        confidence labels above are <strong>authored editorial assessments</strong>{' '}
        applying the Verified Legal AI rubric — they are not live engine output. For a
        machine-audited answer (draft → four independent agents → deterministic
        reconciliation, with abstention preferred over a confident guess), run the
        engine itself.
      </>
    ),
  },
];

const AGENTS = [
  { k: 'Citation Verifier', v: 'Does each authority actually exist and stand for the proposition claimed?' },
  { k: 'Good-Law Citator', v: 'Is each surviving authority still good law — not overruled, vacated, superseded?' },
  { k: 'Adversarial Reviewer', v: 'Argue the opposing side: missing exceptions, overreach, jurisdictional dependence.' },
  { k: 'Provenance & Confidence', v: 'Assemble the audit trail; prefer abstention over a confident guess when support is thin.' },
];

export function LegalPosture() {
  return (
    <section
      id="legal"
      data-testid="section-legal"
      className="py-24 bg-background border-t border-border relative overflow-hidden scroll-mt-20"
    >
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-violet-500/5 blur-[140px] rounded-full pointer-events-none" />

      <div className="container mx-auto px-6 max-w-5xl relative z-10">
        {/* Masthead */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="border border-border bg-card/40 rounded-xl p-6 md:p-10 backdrop-blur-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-6 border-b border-border/60">
            <div className="inline-flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-widest">
              <Scale className="w-4 h-4" /> Guardian Posse, LLC · Verified AI Systems
            </div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-amber-300">
              Unclassified // Methodology Demonstration
            </div>
          </div>

          <h2 className="text-3xl md:text-5xl font-bold font-serif leading-[1.05] mb-4">
            Legal Posture &{' '}
            <span className="text-gradient-volt italic">Stated Assertions.</span>
          </h2>

          {/* Prominent editorial / non-live qualifier */}
          <div
            data-testid="legal-editorial-badge"
            className="inline-flex items-start gap-2.5 mb-5 px-4 py-2.5 rounded-lg border border-amber-400/40 bg-amber-400/10"
          >
            <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-300" />
            <span className="text-sm text-amber-200 leading-snug">
              <strong>Editorial assessment using the engine's rubric.</strong> The live
              Verified Legal AI engine was <strong>not</strong> executed on this page; verdicts
              and confidence below are authored judgments, not machine-audited output.
            </span>
          </div>

          <p className="text-foreground/85 text-lg md:text-xl leading-relaxed max-w-3xl mb-8">
            A formal statement of the offering's legal posture, framed using the same verdict
            rubric as our{' '}
            <a
              href="/verified-legal-ai/"
              data-testid="link-verified-legal-inline"
              className="text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary transition-colors"
            >
              Verified Legal AI
            </a>{' '}
            engine — every assertion below carries an explicit verdict and an honest scope.
            For a machine-audited answer, run the live engine.
          </p>

          {/* Metadata row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-border/60 border border-border/60 rounded-lg overflow-hidden font-mono">
            {[
              { l: 'Document No.', v: 'GP-ABG-LEGAL-01' },
              { l: 'Revision', v: 'A' },
              { l: 'Issued', v: String(new Date().getFullYear()) },
              { l: 'Status', v: 'Statement of current posture' },
            ].map((m) => (
              <div key={m.l} className="bg-card/60 px-4 py-3">
                <div className="text-[10px] uppercase tracking-widest text-foreground/60 mb-1">{m.l}</div>
                <div className="text-sm text-foreground leading-snug">{m.v}</div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Recitals + verdict legend */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-7 border border-border bg-card/40 rounded-xl p-6 backdrop-blur-sm"
          >
            <div className="text-[11px] font-mono uppercase tracking-widest text-foreground/70 mb-3">
              Recitals
            </div>
            <p className="text-base text-foreground/85 leading-relaxed">
              WHEREAS Guardian Posse, LLC presents the AtomBeam × Energration offering to
              utilities, federal, and maritime evaluators; and WHEREAS our house posture is
              <strong> strict honesty</strong> — precise about what is built, measured,
              proposed, or synthetic; NOW THEREFORE the assertions below are presented as a
              statement of <strong>current capability and legal posture</strong> — and not
              as a representation of fielded performance, certification, or legal advice.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-5 border border-border bg-card/40 rounded-xl p-6 backdrop-blur-sm"
          >
            <div className="text-[11px] font-mono uppercase tracking-widest text-foreground/70 mb-3">
              Verdict vocabulary
            </div>
            <div className="space-y-2.5">
              {(Object.keys(VERDICT) as Verdict[]).map((v) => {
                const V = VERDICT[v];
                const Icon = V.icon;
                return (
                  <div key={v} className="flex items-start gap-2.5">
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${V.dot}`} />
                    <span className="text-sm text-foreground/80 leading-snug">
                      <span className="text-foreground font-semibold">{V.label}</span> —{' '}
                      {v === 'verified' && 'editorially assessed as supported by cited public records.'}
                      {v === 'caveated' && 'true within an explicit, stated scope.'}
                      {v === 'abstained' && 'insufficient verified support; we decline to claim it.'}
                      {v === 'disclosure' && 'read-before-relying note about this instrument.'}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>

        {/* Method strip — the four audit agents */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mt-6 border border-border bg-card/40 rounded-xl p-6 backdrop-blur-sm"
        >
          <div className="text-[11px] font-mono uppercase tracking-widest text-foreground/70 mb-1">
            Rubric referenced · the engine's draft → four-agent audit → deterministic reconciliation discipline
          </div>
          <div className="text-[11px] text-foreground/55 mb-4 normal-case tracking-normal font-sans">
            Shown for reference — this is the discipline the live engine runs; it was not executed to produce the assertions below.
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-border/60 border border-border/60 rounded-lg overflow-hidden">
            {AGENTS.map((a, i) => (
              <div key={a.k} className="bg-card/60 px-4 py-4">
                <div className="font-mono text-[11px] text-violet-300 mb-1.5">
                  {String(i + 1).padStart(2, '0')} · {a.k}
                </div>
                <div className="text-sm text-foreground/80 leading-snug">{a.v}</div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Numbered Articles */}
        <div className="mt-6 space-y-5">
          {ARTICLES.map((art, i) => {
            const V = VERDICT[art.verdict];
            const Icon = V.icon;
            return (
              <motion.article
                key={art.no}
                data-testid={`legal-article-${art.no}`}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.05 }}
                className="border border-border bg-card/40 rounded-xl p-6 md:p-8 backdrop-blur-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                  <div className="flex items-start gap-4">
                    <span className="font-mono text-2xl text-primary font-bold leading-none mt-0.5">
                      §{art.no}
                    </span>
                    <div>
                      <h3 className="text-xl md:text-2xl font-bold font-serif leading-tight">
                        {art.title}
                      </h3>
                      <div className="text-[11px] font-mono uppercase tracking-widest text-foreground/60 mt-1">
                        {art.kicker}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-mono uppercase tracking-widest ${V.cls}`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${V.dot}`} />
                    {V.label}
                  </span>
                </div>

                <div className="border-l-2 border-border pl-5 md:pl-6">
                  <div className="text-[11px] font-mono uppercase tracking-widest text-foreground/55 mb-3">
                    Confidence · {art.confidence}
                  </div>
                  <p className="text-base text-foreground/85 leading-relaxed">{art.body}</p>

                  {art.authorities && (
                    <div className="mt-5 border border-border/60 rounded-lg divide-y divide-border/60">
                      <div className="px-4 py-2 text-[10px] font-mono uppercase tracking-widest text-foreground/60">
                        Cited authorities · public USPTO records
                      </div>
                      {art.authorities.map((au) => (
                        <a
                          key={au.id}
                          href={au.href}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2.5 flex items-start justify-between gap-3 hover:bg-primary/[0.03] transition-colors group"
                        >
                          <span className="font-mono text-xs text-primary inline-flex items-center gap-1.5 shrink-0">
                            {au.id}
                            <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-70 transition-opacity" />
                          </span>
                          <span className="text-xs text-foreground/70 text-right leading-snug">
                            {au.note}
                          </span>
                        </a>
                      ))}
                    </div>
                  )}

                  {art.caveat && (
                    <div className="mt-4 flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400/80" />
                      <p className="text-sm text-foreground/70 leading-relaxed">
                        <span className="font-mono uppercase tracking-widest text-[10px] text-foreground/55 mr-1.5">
                          Caveat ·
                        </span>
                        {art.caveat}
                      </p>
                    </div>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* Attestation block */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mt-6 border border-border bg-card/40 rounded-xl p-6 md:p-8 backdrop-blur-sm flex flex-col md:flex-row md:items-center gap-6"
        >
          <div className="flex-1">
            <div className="inline-flex items-center gap-2 text-foreground mb-3">
              <ShieldCheck className="w-5 h-5 text-primary" />
              <span className="font-mono text-xs uppercase tracking-widest">Attestation</span>
            </div>
            <p className="text-sm text-foreground/80 leading-relaxed">
              The foregoing is issued in good faith as a statement of current legal posture.
              No certification, partnership, customer, or performance number is fabricated;
              each capability claim on this site carries its own honest seal. Verdicts and
              confidence are authored editorial assessments and{' '}
              <strong>may or may not require updates or revision</strong> as operational data
              and authorities evolve. This is not legal advice.
            </p>
            <div className="mt-4 font-mono text-[11px] text-foreground/60">
              — Guardian Posse, LLC · GP-ABG-LEGAL-01 · Rev. A · {new Date().getFullYear()}
            </div>
          </div>
          <a
            href="/verified-legal-ai/"
            data-testid="link-verified-legal-cta"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-xs shrink-0 shadow-[0_0_30px_rgba(212,255,0,0.2)] hover:shadow-[0_0_45px_rgba(212,255,0,0.35)]"
          >
            Run the Verified Legal AI <ArrowUpRight className="w-4 h-4" />
          </a>
        </motion.div>
      </div>
    </section>
  );
}
