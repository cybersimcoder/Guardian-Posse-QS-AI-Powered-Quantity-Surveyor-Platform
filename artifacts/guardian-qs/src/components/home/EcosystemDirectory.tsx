import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, KeyRound, PlayCircle } from "lucide-react";
import { resolveHubUrl } from "@/lib/hubUrl";
import {
  DESTINATION_GROUPS,
  KIND_META,
  destinationTestId,
  type DestinationKind,
} from "./ecosystemData";

export interface SimulationAction {
  label: string;
  description: string;
  onOpen: () => void;
}

function KindBadge({ kind }: { kind: DestinationKind }) {
  const m = KIND_META[kind];
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider ${m.className}`}>
      {m.label}
    </span>
  );
}

export function EcosystemDirectory({ simulations }: { simulations: SimulationAction[] }) {
  const reduce = useReducedMotion();
  return (
    <section data-testid="home-full-library" className="relative z-[1] border-b border-border/40">
      <div className="qs-landing-inner py-12">
        <div data-testid="home-library-surface" className="space-y-12">
          <header className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#FFB800] mb-3">Platform navigation</p>
              <h2 className="text-3xl sm:text-4xl font-bold leading-tight max-w-2xl">
                Explore the Guardian Posse ecosystem.
              </h2>
              <p className="mt-3 text-base text-foreground/70 max-w-2xl leading-relaxed">
                Find the application for your workflow. Each listing explains its purpose and whether it opens a
                demo, workspace, product overview or setup guide. Pricing, licensing and readiness live on the{" "}
                <a href="/products" className="text-primary underline underline-offset-4">product catalogue</a>.
              </p>
            </div>
            <ul className="flex flex-wrap gap-2 lg:max-w-sm lg:justify-end" aria-label="Link types">
              {(Object.keys(KIND_META) as DestinationKind[]).map((k) => (
                <li key={k} className="flex items-center gap-2" title={KIND_META[k].hint}>
                  <KindBadge kind={k} />
                </li>
              ))}
            </ul>
          </header>

          {DESTINATION_GROUPS.map((g, gi) => (
            <div key={g.id} id={`hub-${g.id}`} data-destination-group={g.id} className="grid gap-5 lg:grid-cols-[15rem_1fr]">
              <div className="lg:pt-2">
                <span className="font-mono text-xs text-foreground/40">{String(gi + 1).padStart(2, "0")}</span>
                <h3 className="mt-1 text-lg font-bold leading-snug">{g.title}</h3>
                <p className="mt-2 text-sm text-foreground/60 leading-relaxed">{g.lede}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {g.items.map((d) => {
                  const descId = `dest-desc-${destinationTestId(d)}`;
                  return (
                    <motion.a
                      key={d.href}
                      href={resolveHubUrl(d.href)}
                      data-testid={destinationTestId(d)}
                      aria-label={d.label}
                      aria-describedby={descId}
                      initial={false}
                      whileHover={reduce ? undefined : { y: -2 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="group relative flex flex-col rounded-xl border border-border/70 bg-[#0d1830]/90 p-5 transition-colors hover:border-primary/60 hover:bg-[#10203d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <KindBadge kind={d.kind} />
                        <ArrowUpRight aria-hidden="true" className="h-4 w-4 text-foreground/40 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none" />
                      </div>
                      <span className="text-base font-semibold text-foreground group-hover:text-primary transition-colors">{d.label}</span>
                      <span id={descId} className="mt-1.5 text-sm text-foreground/70 leading-relaxed flex-1">
                        {d.purpose}
                        <span className="mt-3 block border-t border-border/50 pt-3 text-xs text-foreground/55">
                          <span className="font-mono uppercase tracking-wider text-foreground/40">Opens </span>
                          {d.opens}
                        </span>
                      </span>
                      {d.signIn && (
                        <span className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-foreground/50">
                          <KeyRound aria-hidden="true" className="h-3 w-3" /> Sign-in required
                        </span>
                      )}
                    </motion.a>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="rounded-2xl border border-dashed border-[#FFB800]/40 bg-[#FFB800]/[0.04] p-6 sm:p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-3 mb-2">
              <h3 className="text-lg font-bold">Interactive tools</h3>
              <span className="text-[10px] font-mono uppercase tracking-widest text-[#FFB800]">Previews · calculators · information</span>
            </div>
            <p className="text-sm text-foreground/65 leading-relaxed max-w-3xl mb-5">
              Open a walkthrough, calculator, partner overview or installation instructions in a dialog.
              Simulated outcomes are not live device evidence. Installation and operational acceptance require their own checks.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {simulations.map((s, index) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={s.onOpen}
                  aria-label={s.label}
                  aria-describedby={`home-interactive-${index}`}
                  className="rounded-lg border border-border bg-[#0d1830] p-4 text-left text-sm text-foreground hover:border-[#FFB800]/60 hover:text-[#FFB800] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="inline-flex items-center gap-2 font-semibold"><PlayCircle aria-hidden="true" className="h-4 w-4" /> {s.label}</span>
                  <span id={`home-interactive-${index}`} className="mt-2 block text-xs leading-relaxed text-foreground/65">{s.description}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
