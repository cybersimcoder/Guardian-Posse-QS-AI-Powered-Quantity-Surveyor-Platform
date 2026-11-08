import { ArrowRight, FileSearch, Workflow, CalendarDays } from "lucide-react";

const STEPS = [
  {
    n: "1",
    icon: FileSearch,
    title: "See the proof point",
    body: "Open the radiological survey demo. It walks one fixed reference dataset from measurement to AI-assisted analysis to a review package, and labels what cryptography does and does not verify.",
    href: "/radiological-survey-demo",
    cta: "Open the demo",
    testId: "link-start-radiological-demo",
  },
  {
    n: "2",
    icon: Workflow,
    title: "Find the application for your team",
    body: "Scroll to the navigation below. Every link says what it is for and what opens, so you know whether you are heading to a demo, a workspace or a setup guide.",
    href: "#next-section",
    cta: "Browse applications",
    testId: "link-start-browse",
  },
  {
    n: "3",
    icon: CalendarDays,
    title: "Talk it through",
    body: "Book a 30-minute call. We build purpose-specific applications, so the conversation starts with your workflow, not a product list.",
    href: "https://calendly.com/guardianposse/30min",
    cta: "Book a call",
    testId: "link-start-calendly",
    external: true,
  },
];

export function StartHere({ onBrowse }: { onBrowse: () => void }) {
  return (
    <section data-testid="home-start-here" className="relative z-[1] border-b border-border/40 bg-[#081226]/80">
      <div className="mx-auto max-w-6xl px-5 sm:px-8 py-14">
        <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-primary mb-3">Start here</p>
        <h2 className="text-3xl sm:text-4xl font-bold leading-tight max-w-3xl">
          AI governance you can inspect. Three ways in.
        </h2>
        <p className="mt-3 max-w-2xl text-base text-foreground/70 leading-relaxed">
          Guardian Posse builds applications that keep AI work traceable: what went in, what the model suggested,
          who approved it and what was kept. People make the decisions. Nothing here certifies you automatically.
        </p>
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <li key={s.n} className="relative flex flex-col rounded-2xl border border-border/70 bg-[#0d1830] p-6">
                <div className="flex items-center gap-3 mb-4">
                  <span className="grid h-9 w-9 place-items-center rounded-full border border-primary/50 font-mono text-sm text-primary">{s.n}</span>
                  <Icon aria-hidden="true" className="h-5 w-5 text-[#FFB800]" />
                </div>
                <h3 className="text-lg font-bold mb-2">{s.title}</h3>
                <p className="text-sm text-foreground/70 leading-relaxed flex-1">{s.body}</p>
                <a
                  href={s.href}
                  onClick={s.testId === "link-start-browse" ? onBrowse : undefined}
                  data-testid={s.testId}
                  {...(s.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="group mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary"
                >
                  {s.cta}
                  <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
