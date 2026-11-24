import type { ReactNode } from "react";
import { Cloud, Radio, Building2, FileCheck2, UserCheck, ArrowLeftRight, Tag } from "lucide-react";

type Node = {
  id: string;
  title: string;
  sub: string;
  icon: ReactNode;
  href?: string;
  cta?: string;
  /** desktop placement, percent of the stage (left/top) */
  pos: string;
  active?: boolean;
};

const ic = "h-9 w-9 text-cyan-200";
const NODES: Node[] = [
  {
    id: "hub", title: "Hub", sub: "System coordination", href: "/kojie", cta: "Open Hub",
    pos: "md:left-[2%] md:top-[6%]",
    icon: (
      <span className="relative flex items-center justify-center">
        <Cloud className="h-10 w-10 text-cyan-100" strokeWidth={1.4} />
        <svg viewBox="0 0 60 28" className="ml-2 h-9 w-14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          {[4, 22, 40].map((x, i) => (
            <g key={x} className="text-cyan-200">
              <rect x={x} y={i === 1 ? 2 : 7} width="14" height={i === 1 ? 24 : 19} rx="2" />
              <path d={`M${x + 3} ${i === 1 ? 9 : 13}h8M${x + 3} ${i === 1 ? 14 : 18}h8`} />
            </g>
          ))}
        </svg>
      </span>
    ),
  },
  {
    id: "codec", title: "Encode \u2194 decode", sub: "Shared, versioned codebooks. Nucleus is the compression/codec.",
    pos: "md:left-[33%] md:top-[0%]",
    icon: (
      <span className="flex items-center gap-2 text-cyan-200">
        <Tag className="h-7 w-7" strokeWidth={1.4} />
        <ArrowLeftRight className="h-8 w-8" strokeWidth={1.4} />
        <Tag className="h-7 w-7 -scale-x-100" strokeWidth={1.4} />
      </span>
    ),
  },
  {
    id: "edge", title: "Edge \u00B7 optional", sub: "Relay layer, if deployed", href: "/sovereign-hub", cta: "Edge control",
    pos: "md:right-[2%] md:top-[6%]", active: true,
    icon: <Radio className={ic} strokeWidth={1.4} />,
  },
  {
    id: "pi", title: "Pi infrastructure", sub: "Deployment-specific label, per deployment", href: "/guardianposse-grid/pi-fleet", cta: "Add a Pi",
    pos: "md:right-[2%] md:bottom-[6%]",
    icon: <Building2 className={ic} strokeWidth={1.4} />,
  },
  {
    id: "evidence", title: "Evidence & review", sub: "Incident / SSP records. Human approval stays explicit.", href: "/ai-governance-evidence/", cta: "Open Evidence",
    pos: "md:left-[2%] md:bottom-[6%]",
    icon: (
      <span className="flex items-center gap-2 text-cyan-200">
        <FileCheck2 className="h-9 w-9" strokeWidth={1.4} />
        <UserCheck className="h-9 w-9" strokeWidth={1.4} />
      </span>
    ),
  },
];

export function SoftwareFlowGraphic() {
  return (
    <section
      className="relative z-[1] border-b border-cyan-500/20 bg-[#07182b]"
      data-testid="software-flow-graphic"
      aria-labelledby="software-flow-title"
    >
      <div className="qs-landing-inner py-12">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="software-flow-title" className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            From coordination to review, and back
          </h2>
          <a
            href="/sovereign-hub"
            data-testid="link-flow-edge-control-center"
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-300 px-5 py-3 text-sm font-bold text-[#07182b] hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            <Radio className="h-5 w-5" aria-hidden="true" />
            Edge Control Center <span aria-hidden="true">&rarr;</span>
          </a>
        </div>

        <div className="mt-6 rounded-3xl border border-cyan-400/25 bg-[#0a1f36] p-4 sm:p-6">
          <p className="text-center text-[11px] font-mono uppercase tracking-[0.25em] text-cyan-300/80">
            Clockwise conceptual flow
          </p>

          <div className="relative mt-4 md:h-[720px]">
            {/* Decorative loop (desktop) */}
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 1000 640"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 hidden h-full w-full md:block"
            >
              <defs>
                <marker id="flow-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0L10 5L0 10z" fill="#67d3ee" />
                </marker>
              </defs>
              <g fill="none" stroke="#67d3ee" strokeOpacity="0.7" strokeWidth="2.5" strokeDasharray="3 10" strokeLinecap="round">
                <path d="M300 130 Q330 60 370 50" markerEnd="url(#flow-arrow)" />
                <path d="M630 50 Q690 60 720 130" markerEnd="url(#flow-arrow)" />
                <path d="M860 330 Q880 400 860 450" markerEnd="url(#flow-arrow)" />
                <path d="M720 590 Q600 600 540 590" markerEnd="url(#flow-arrow)" />
                <path d="M300 590 Q200 590 140 560" strokeOpacity="0" />
                <path d="M140 450 Q110 380 140 330" markerEnd="url(#flow-arrow)" />
              </g>
            </svg>

            <ol className="relative z-10 grid list-none gap-4 p-0 md:block md:h-full">
              {NODES.map((n, i) => (
                <li
                  key={n.id}
                  data-testid={`flow-node-${n.id}`}
                  className={`flex flex-col items-center rounded-xl border bg-[#0d2540] p-5 text-center md:absolute md:w-[27%] ${n.pos} ${
                    n.active ? "border-cyan-300/80 border-2" : "border-cyan-400/30"
                  }`}
                >
                  <span className="sr-only">Step {i + 1}: </span>
                  <div className="mb-3 flex h-16 w-full items-center justify-center rounded-lg border border-cyan-400/15 bg-[#12304f]" aria-hidden="true">
                    {n.icon}
                  </div>
                  <h3 className="text-lg font-display font-bold text-foreground">{n.title}</h3>
                  <p className="text-sm text-cyan-100/75">{n.sub}</p>
                  {n.href && (
                    <a href={n.href} data-testid={`flow-link-${n.id}`} className="mt-3 text-sm font-medium text-cyan-300 hover:underline">
                      {n.cta} &rarr;
                    </a>
                  )}
                </li>
              ))}
              <li
                data-testid="flow-node-core"
                className="flex flex-col items-center justify-center rounded-3xl border-2 border-cyan-300/60 bg-[#07182b] p-6 text-center md:absolute md:left-1/2 md:top-1/2 md:aspect-square md:w-[30%] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-full md:p-4"
              >
                <span className="mb-2 h-2.5 w-2.5 rounded-full bg-cyan-300" aria-hidden="true" />
                <h3 className="text-2xl font-display font-bold text-foreground">PCM RTOS</h3>
                <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-300">Governance coordination</p>
                <p className="mt-2 text-sm text-foreground/75">
                  Nucleus (codec) + SpiderClaw (governed tools). Human approval stays explicit.
                </p>
              </li>
              <li
                data-testid="flow-feedback"
                className="mx-auto rounded-full border border-cyan-300/40 bg-[#0d2540] px-4 py-2 text-center text-[11px] font-mono uppercase tracking-widest text-cyan-200 md:absolute md:bottom-[3%] md:left-1/2 md:-translate-x-1/2"
              >
                Review feeds governance at the Hub
              </li>
            </ol>
          </div>
        </div>

        <nav aria-label="Operational links" className="mt-6 flex flex-wrap gap-3" data-testid="flow-operational-links">
          <a href="/kojie" data-testid="link-guardian-posse-hub" className="rounded-lg bg-cyan-300 px-4 py-2 text-sm font-bold text-[#07182b] hover:opacity-90">
            Guardian Posse Hub
          </a>
          <a href="/guardianposse-grid/pi-fleet" data-testid="link-add-a-pi" className="rounded-lg border border-cyan-300/60 px-4 py-2 text-sm font-bold text-cyan-200 hover:bg-cyan-300/10">
            Add a Pi
          </a>
        </nav>

        <p className="mt-5 max-w-3xl text-xs text-foreground/60">
          Conceptual topology only. It is not live telemetry and does not indicate a connection, authorization,
          approval, or production qualification. &ldquo;Pi infrastructure&rdquo; is a deployment-specific label, not a
          vendor, hardware, or product designation.
        </p>
      </div>
    </section>
  );
}

export default SoftwareFlowGraphic;
