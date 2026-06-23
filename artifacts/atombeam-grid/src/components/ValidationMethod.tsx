import {
  METHOD,
  METHOD_INTRO,
  PATH_INTRO,
  PROJECTIONS,
  LIKELIHOOD_META,
  currentContext,
} from "@/data/dronesValidation";

function MethodStepRow({ step }: { step: (typeof METHOD)[number] }) {
  return (
    <li className="border border-border bg-background/40 p-5">
      <div className="flex items-baseline gap-3 mb-3">
        <span className="font-mono text-xs text-primary/80">{step.k}</span>
        <span className="font-bold text-foreground">{step.name}</span>
      </div>
      <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <div className="sm:col-span-2">
          <dt className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">
            Grounded in
          </dt>
          <dd className="text-muted-foreground leading-relaxed">{step.basis}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-1">
            Produces
          </dt>
          <dd className="text-muted-foreground leading-relaxed">{step.produces}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-mono uppercase tracking-widest text-amber-300/80 mb-1">
            Pass gate
          </dt>
          <dd className="text-muted-foreground leading-relaxed">{step.gate}</dd>
        </div>
        <div className="sm:col-span-2 border-t border-border/40 pt-3">
          <dt className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">
            Duplicatable because
          </dt>
          <dd className="text-muted-foreground leading-relaxed">{step.reusable}</dd>
        </div>
      </dl>
    </li>
  );
}

function ProjectionCard({ p }: { p: (typeof PROJECTIONS)[number] }) {
  const m = LIKELIHOOD_META[p.likelihood];
  return (
    <div className="border border-border bg-background/40 p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="font-mono text-xs text-muted-foreground/70 mr-2">{p.step}</span>
          <span className="font-bold text-foreground">{p.action}</span>
        </div>
        <span
          className={`shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-mono uppercase tracking-widest ${m.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
          {m.label}
        </span>
      </div>

      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-1">
            Projected movement
          </div>
          <p className="text-muted-foreground leading-relaxed">{p.movesTo}</p>
        </div>
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">
            Expected artifact
          </div>
          <p className="text-muted-foreground leading-relaxed">{p.evidence}</p>
        </div>
      </div>

      <div className="border-t border-border/40 pt-3 text-sm">
        <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">
          Why this projection
        </div>
        <p className="text-muted-foreground leading-relaxed">{p.rationale}</p>
      </div>

      <div className="text-sm">
        <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300/80 mb-1">
          Gated by
        </div>
        <ul className="space-y-1">
          {p.blockers.map((b) => (
            <li key={b} className="text-xs text-muted-foreground flex gap-2">
              <span className="text-amber-400/60">·</span>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ValidationMethod() {
  const ctx = currentContext();

  return (
    <div className="flex flex-col gap-12">
      {/* The method */}
      <div>
        <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">{METHOD_INTRO}</p>
        <ol className="space-y-3">
          {METHOD.map((s) => (
            <MethodStepRow key={s.k} step={s} />
          ))}
        </ol>
      </div>

      {/* Context-aware path forward */}
      <div>
        <h3 className="font-serif text-xl font-bold mb-2">Path forward — from where this repo stands</h3>

        {/* Derived context, so the projections stay honest to the data */}
        <div className="mb-5 border-l-2 border-primary/40 bg-primary/5 pl-4 py-3 max-w-3xl text-sm text-muted-foreground leading-relaxed">
          <span className="font-mono uppercase tracking-widest text-[10px] text-foreground/70 mr-2">
            Current context
          </span>
          {ctx.summary}
        </div>

        <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">{PATH_INTRO}</p>

        {/* Likelihood legend */}
        <div className="grid sm:grid-cols-3 gap-3 mb-8">
          {(["well-founded", "plausible", "contingent"] as const).map((l) => {
            const m = LIKELIHOOD_META[l];
            return (
              <div key={l} className="border border-border bg-background/40 p-3">
                <span
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-mono uppercase tracking-widest ${m.badge}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
                  {m.label}
                </span>
                <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{m.blurb}</p>
              </div>
            );
          })}
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          {PROJECTIONS.map((p) => (
            <ProjectionCard key={p.step} p={p} />
          ))}
        </div>
      </div>

      {/* Honest boundary on the projections */}
      <div className="border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 max-w-3xl text-sm">
        <p className="text-amber-200/90 font-semibold mb-1">On these projections.</p>
        <p className="text-muted-foreground leading-relaxed">
          A projection is a reasoned expectation about an engineering step under current context &mdash;
          not a commitment, a schedule, or a prediction of any certification verdict. Certification
          outcomes are owned by assessors (DER/ODA, safety assessor, C3PAO) and the hardware and
          operating-org partners; nothing here forecasts their decisions.
        </p>
      </div>
    </div>
  );
}
