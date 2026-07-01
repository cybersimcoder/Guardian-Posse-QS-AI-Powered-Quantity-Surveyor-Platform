import {
  CERT_INTRO,
  CERT_OWNER_META,
  CERT_POSTURE_META,
  CERT_FAMILY_META,
  PIPELINE,
  PIPELINE_INTRO,
  PIPELINE_STATUS_META,
  DRONES_BOUNDARY,
  FLIGHT_CRITICAL_TIER,
  pipelineCounts,
  frameworksByFamily,
  type CertFramework,
} from "@/data/dronesCert";

const BASE = import.meta.env.BASE_URL;

function StageRow({ stage }: { stage: (typeof PIPELINE)[number] }) {
  const m = PIPELINE_STATUS_META[stage.status];
  return (
    <li className="border border-border bg-background/40 p-5 flex gap-4">
      <div className="font-mono text-sm text-muted-foreground/60 pt-0.5">
        {String(stage.n).padStart(2, "0")}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-foreground">{stage.title}</span>
          <span
            className={`shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-mono uppercase tracking-widest ${m.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
            {m.label}
          </span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{stage.body}</p>
        {stage.evidence && (
          <a
            href={`${BASE}${stage.evidence.href}`}
            className="mt-2 inline-block font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
          >
            {stage.evidence.label} →
          </a>
        )}
      </div>
    </li>
  );
}

function FrameworkCard({ fw }: { fw: CertFramework }) {
  const posture = CERT_POSTURE_META[fw.posture];
  const owner = CERT_OWNER_META[fw.owner];
  return (
    <div className="border border-border bg-background/40 p-5 rounded-none flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-bold text-foreground">{fw.short}</div>
          <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
            {fw.authority}
          </div>
        </div>
        <span
          className={`shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-mono uppercase tracking-widest ${posture.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${posture.dot}`} />
          {posture.label}
        </span>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">{fw.governs}</p>

      <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
        Owner:{" "}
        <span className="text-foreground/80 normal-case tracking-normal">{owner.label}</span>
      </div>

      {fw.haveToday.length > 0 && (
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-1.5">
            Have today (re-derivable)
          </div>
          <ul className="space-y-1">
            {fw.haveToday.map((h) => (
              <li key={h} className="text-xs text-muted-foreground flex gap-2">
                <span className="text-primary/60">✓</span>
                <span>{h}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300/80 mb-1.5">
          Needed to advance
        </div>
        <ul className="space-y-1">
          {fw.needed.map((n) => (
            <li key={n} className="text-xs text-muted-foreground flex gap-2">
              <span className="text-amber-400/60">·</span>
              <span>{n}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed border-t border-border/40 pt-3">
        {fw.note}
      </p>

      {fw.href && (
        <a
          href={`${BASE}${fw.href}`}
          className="font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
        >
          See the in-repo evidence →
        </a>
      )}
    </div>
  );
}

export function DronesCertPipeline() {
  const counts = pipelineCounts();
  const groups = frameworksByFamily();

  const tier = FLIGHT_CRITICAL_TIER;

  return (
    <div className="flex flex-col gap-12">
      {/* Flight-critical TARGET tier — distinct from the proven/scaffolded pipeline */}
      <div className="border border-amber-500/40 bg-amber-500/[0.04] rounded-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 px-5 py-3">
          <span className="font-bold text-foreground">{tier.label}</span>
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-mono uppercase tracking-widest border-amber-500/40 bg-amber-500/10 text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            {tier.status}
          </span>
        </div>
        <div className="px-5 py-4 flex flex-col gap-4 text-sm">
          <p className="text-muted-foreground leading-relaxed">
            <span className="text-[10px] font-mono uppercase tracking-widest text-foreground/70 mr-2">
              Target
            </span>
            {tier.targetRegimes}
          </p>
          <p className="text-muted-foreground leading-relaxed">
            <span className="text-[10px] font-mono uppercase tracking-widest text-foreground/70 mr-2">
              Today
            </span>
            {tier.todayScope}
          </p>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-1.5">
              Precondition met (re-derivable)
            </div>
            <p className="text-muted-foreground leading-relaxed flex gap-2">
              <span className="text-primary/60">✓</span>
              <span>{tier.metPrecondition}</span>
            </p>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300/80 mb-1.5">
              What it is not
            </div>
            <ul className="space-y-1">
              {tier.gaps.map((g) => (
                <li key={g} className="text-xs text-muted-foreground flex gap-2">
                  <span className="text-amber-400/60">·</span>
                  <span>{g}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed border-t border-amber-500/20 pt-3">
            {tier.boundary}
          </p>
          <a
            href={`${BASE}${tier.evidenceHref}`}
            className="font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
          >
            {tier.evidenceLabel} →
          </a>
        </div>
      </div>

      {/* Pipeline */}
      <div>
        <p className="text-muted-foreground leading-relaxed max-w-3xl mb-4">{PIPELINE_INTRO}</p>

        <div className="mb-6 grid grid-cols-3 gap-px bg-border border border-border text-center max-w-md">
          <div className="bg-background px-3 py-3">
            <div className="text-xl font-bold text-primary">{counts.proven}</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Proven
            </div>
          </div>
          <div className="bg-background px-3 py-3">
            <div className="text-xl font-bold text-sky-300">{counts.scaffolded}</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Scaffolded
            </div>
          </div>
          <div className="bg-background px-3 py-3">
            <div className="text-xl font-bold text-amber-300">{counts["not-started"]}</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Ahead
            </div>
          </div>
        </div>

        <ol className="space-y-3">
          {PIPELINE.map((s) => (
            <StageRow key={s.n} stage={s} />
          ))}
        </ol>
      </div>

      {/* Cert matrix */}
      <div>
        <h3 className="font-serif text-xl font-bold mb-2">Certification matrix</h3>
        <p className="text-muted-foreground leading-relaxed max-w-3xl mb-4">{CERT_INTRO}</p>

        {/* Posture legend */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
          {(["precondition", "scoped", "partner-owned", "not-started"] as const).map((p) => {
            const m = CERT_POSTURE_META[p];
            return (
              <div key={p} className="border border-border bg-background/40 p-3">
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

        {groups.map(({ family, items }) => (
          <div key={family} className="mb-8 last:mb-0">
            <h4 className="text-sm font-mono uppercase tracking-widest text-foreground border-b border-border pb-2 mb-4">
              {CERT_FAMILY_META[family].label}
            </h4>
            <div className="grid md:grid-cols-2 gap-4">
              {items.map((fw) => (
                <FrameworkCard key={fw.id} fw={fw} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* SDK integration kit */}
      <div>
        <h3 className="font-serif text-xl font-bold mb-2">VxWorks SDK integration kit</h3>
        <p className="text-muted-foreground leading-relaxed max-w-3xl mb-4">
          The "scaffolded" stage is real, reviewable templates committed at{" "}
          <code className="font-mono text-xs text-foreground">
            native/atombeam-codec-harness/vxworks
          </code>
          : a Downloadable Kernel Module (DKM) build profile, a Real-Time Process (RTP) build
          profile, and a thin integration header. They reference the freestanding core but
          require a licensed Wind River Workbench / VxWorks Source Build to compile — they are{" "}
          <strong className="text-foreground">not built in this repo</strong>.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          {[
            { f: "dkm/Makefile", d: "DKM kernel-module build profile (wr-cc, freestanding flags). Errors out if WIND_BASE is unset — a missing toolchain never reads as a build." },
            { f: "rtp/Makefile", d: "RTP user-space build profile over the same freestanding core." },
            { f: "include/abcodec_vxworks.h", d: "Task-entry wrapper sketch. Adds no OS calls to the verified core — all RTOS interaction stays in this layer." },
            { f: "PORT_NOTES.md", d: "The honest constraint list a port must satisfy: build-host ✓, integration layer, and what stays ahead on-target." },
          ].map((x) => (
            <div key={x.f} className="border border-border bg-background/40 p-4">
              <div className="font-mono text-xs text-foreground mb-1">{x.f}</div>
              <div className="text-xs text-muted-foreground leading-relaxed">{x.d}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Honest boundary */}
      <div className="border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 max-w-3xl text-sm">
        <p className="text-amber-200/90 font-semibold mb-1">Honest boundary.</p>
        <p className="text-muted-foreground leading-relaxed">{DRONES_BOUNDARY}</p>
      </div>
    </div>
  );
}
