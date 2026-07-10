import { Link } from "wouter";
import {
  TEAM,
  ARKTOS_TEAM,
  INCOMING,
  LEVELS,
  LEVEL_ORDER,
  memberAverage,
  memberCapabilityCount,
  type Level,
  type TeamMember,
  type IncomingMember,
} from "@/data/team";

function initials(name: string): string {
  return name
    .replace(/\([^)]*\)/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const PRINT_TITLE = "Guardian Posse × Ark-Tos Cybersecurity Team Capability Matrix — GP-TCM-001";

function downloadDossier() {
  const original = document.title;
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    document.title = original;
    window.removeEventListener("afterprint", restore);
  };
  document.title = PRINT_TITLE;
  window.addEventListener("afterprint", restore);
  // Fallback: some browsers/webviews don't fire `afterprint`.
  window.setTimeout(restore, 60000);
  window.print();
}

function IncomingCard({ member }: { member: IncomingMember }) {
  return (
    <section
      className="border-2 border-dashed border-border bg-card/40"
      data-testid={`incoming-${member.id}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-dashed border-border px-5 py-2 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
        <span>Guardian Posse Team · Capability Dossier</span>
        <span className="text-amber-300/90">Joining soon</span>
      </div>
      <div className="flex items-center gap-5 px-5 md:px-10 py-7">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-dashed border-primary/40 bg-primary/5 font-mono text-2xl font-bold text-primary/92">
          {initials(member.name)}
        </div>
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground/90">
            {member.name}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {member.role ?? "Role to be announced"} — dossier coming soon.
          </p>
        </div>
      </div>
    </section>
  );
}

function LevelLadder({ level }: { level: Level }) {
  return (
    <div className="flex items-center gap-0.5" aria-hidden="true">
      {LEVEL_ORDER.map((l) => (
        <span
          key={l}
          className={`h-1.5 w-5 rounded-sm ${l <= level ? LEVELS[level].bar : "bg-border"}`}
        />
      ))}
    </div>
  );
}

function LevelBadge({ level }: { level: Level }) {
  const m = LEVELS[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-mono uppercase tracking-widest ${m.badge}`}
      data-testid={`level-badge-${m.key}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.key} · {m.label}
    </span>
  );
}

function MemberDossier({ member, org = "Guardian Posse Team" }: { member: TeamMember; org?: string }) {
  const avg = memberAverage(member);
  const capCount = memberCapabilityCount(member);

  return (
    <section className="border-2 border-border bg-card" data-testid={`member-${member.id}`}>
      {/* Identity bar */}
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
        <span>{org} · Capability Dossier</span>
        <span className={member.basis === "resume" ? "text-emerald-300/90" : "text-amber-300/90"}>
          {member.basis === "resume"
            ? "Résumé-backed record"
            : member.certifications.length > 0 || member.education.length > 0
              ? "Self-reported · credentials listed"
              : "Self-reported · record pending"}
        </span>
      </div>

      {/* Header */}
      <div className="px-5 md:px-10 py-8">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          <div className="flex items-start gap-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-primary/60 bg-primary/10 font-mono text-2xl font-bold text-primary">
              {member.initials ?? initials(member.name)}
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-[0.35em] text-primary mb-1.5">
                {member.role}
              </div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight leading-tight">
                {member.name}
              </h2>
              <p className="text-muted-foreground text-sm mt-2 max-w-xl leading-relaxed">
                {member.tagline}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs font-mono uppercase tracking-widest text-muted-foreground">
                {member.location && <span>{member.location}</span>}
                {member.clearance && (
                  <span className="text-emerald-300/90">{member.clearance}</span>
                )}
                {member.personnelReliability && (
                  <span className="text-sky-300/90">{member.personnelReliability}</span>
                )}
                {member.yearsExperience !== undefined && (
                  <span>{member.yearsExperience}+ yrs experience</span>
                )}
                {member.yearsManagement !== undefined && (
                  <span>{member.yearsManagement} yrs management</span>
                )}
                {member.yearsMilitary !== undefined && (
                  <span>{member.yearsMilitary}-yr veteran</span>
                )}
              </div>
            </div>
          </div>

          {/* Quick metrics */}
          <div className="grid grid-cols-3 gap-px bg-border border border-border shrink-0">
            <div className="bg-card px-4 py-3 text-center">
              <div className="font-mono text-xl font-bold text-primary">{avg.toFixed(1)}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                Avg level
              </div>
            </div>
            <div className="bg-card px-4 py-3 text-center">
              <div className="font-mono text-xl font-bold text-foreground">{capCount}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                Capabilities
              </div>
            </div>
            <div className="bg-card px-4 py-3 text-center">
              <div className="font-mono text-xl font-bold text-foreground">
                {member.certifications.length}
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                Certs
              </div>
            </div>
          </div>
        </div>

        <p className="text-sm text-foreground/93 leading-relaxed mt-6 max-w-3xl border-l-2 border-primary/40 pl-4">
          {member.summary}
        </p>
      </div>

      {/* Signature achievements */}
      <div className="border-t border-border px-5 md:px-10 py-6">
        <h3 className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
          Signature Achievements
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-px bg-border border border-border">
          {member.highlights.map((h, i) => (
            <div key={i} className="bg-card px-4 py-4">
              <div className="font-mono text-2xl font-bold text-primary leading-none">
                {h.metric}
              </div>
              <div className="text-xs text-muted-foreground mt-2 leading-snug">{h.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Capability matrix */}
      <div className="border-t border-border px-5 md:px-10 py-6">
        <h3 className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
          Capability Matrix
        </h3>
        <div className="space-y-6">
          {member.domains.map((domain) => (
            <div key={domain.id} data-testid={`domain-${domain.id}`}>
              <div className="flex items-center gap-3 mb-2">
                <span className="h-1.5 w-1.5 bg-primary" />
                <h4 className="text-sm font-bold uppercase tracking-wider">{domain.name}</h4>
                <div className="h-px flex-1 bg-border" />
              </div>
              <div className="border border-border divide-y divide-border">
                {domain.capabilities.map((cap) => (
                  <div
                    key={cap.name}
                    className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] gap-2 md:gap-6 px-4 py-3 hover:bg-background/40 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-semibold">{cap.name}</div>
                      <div className="text-xs text-muted-foreground mt-1 leading-snug">
                        {cap.evidence}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 md:flex-col md:items-end md:gap-1.5 md:justify-center">
                      <LevelBadge level={cap.level} />
                      <LevelLadder level={cap.level} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Certifications + Core skills */}
      <div className="border-t border-border grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border">
        <div className="px-5 md:px-10 py-6">
          <h3 className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            Certifications
          </h3>
          {member.certifications.length > 0 ? (
            <ul className="space-y-2.5">
              {member.certifications.map((c) => (
                <li key={c.abbr} className="flex items-baseline gap-3">
                  <span className="font-mono text-xs font-bold text-primary shrink-0 w-20">
                    {c.abbr}
                  </span>
                  <span className="text-sm text-foreground/90 leading-snug">
                    {c.name}
                    {c.issuer && (
                      <span className="text-muted-foreground"> · {c.issuer}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground/88 italic">
              None on file — record pending.
            </p>
          )}
        </div>
        <div className="px-5 md:px-10 py-6">
          <h3 className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            Core Skills
          </h3>
          <div className="flex flex-wrap gap-2">
            {member.coreSkills.map((s) => (
              <span
                key={s}
                className="text-xs font-mono uppercase tracking-wider border border-border bg-background/50 px-2.5 py-1 text-muted-foreground"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Education + Recognition */}
      <div className="border-t border-border grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border">
        <div className="px-5 md:px-10 py-6">
          <h3 className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            Education
          </h3>
          {member.education.length > 0 ? (
            <ul className="space-y-4">
              {member.education.map((e, i) => (
                <li key={i}>
                  <div className="text-sm font-semibold">{e.degree}</div>
                  {e.field && (
                    <div className="text-xs text-muted-foreground mt-0.5">{e.field}</div>
                  )}
                  <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground/80 mt-1">
                    {e.institution}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground/88 italic">
              Not yet on file — record pending.
            </p>
          )}
        </div>
        <div className="px-5 md:px-10 py-6">
          <h3 className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-4">
            Recognition
          </h3>
          {member.recognition.length > 0 ? (
            <ul className="space-y-2.5">
              {member.recognition.map((r, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-foreground/90">
                  <span className="mt-1.5 h-1.5 w-1.5 bg-primary shrink-0" />
                  <span className="leading-snug">{r}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground/88 italic">
              Not yet on file — record pending.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default function TeamMatrix() {
  const issued = new Date().getFullYear();

  return (
    <div className="team-matrix-doc min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/team" className="flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 bg-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase">
              team matrix
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Link href="/cmmc" className="hover:text-foreground transition-colors">
              CMMC Map
            </Link>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← Guardian Posse™
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">
        {/* Masthead */}
        <article className="border-2 border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span>Guardian Posse, LLC × Ark-Tos Cybersecurity</span>
            <span className="text-amber-300/90">Team Capability Matrix</span>
          </div>
          <div className="px-5 md:px-10 py-8 text-center">
            <div className="text-xs font-mono uppercase tracking-[0.35em] text-primary mb-4">
              People · Capabilities · Evidence
            </div>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]">
              Guardian Posse <span className="text-muted-foreground">×</span> Ark-Tos
              Cybersecurity Team Capability Matrix
            </h1>
            <p className="text-base md:text-lg text-foreground/90 mt-3 max-w-2xl mx-auto">
              Who does the work, what they can do, and the verifiable record behind
              every rating.
            </p>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-4 border-t border-border divide-x divide-y md:divide-y-0 divide-border text-center">
            {[
              { k: "Document No.", v: "GP-TCM-001" },
              { k: "Revision", v: "rev. A" },
              { k: "Issued", v: `${issued}` },
              { k: "Members", v: `${TEAM.length + ARKTOS_TEAM.length}` },
            ].map((m) => (
              <div key={m.k} className="px-3 py-3">
                <dt className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  {m.k}
                </dt>
                <dd className="font-mono text-sm font-semibold mt-0.5">{m.v}</dd>
              </div>
            ))}
          </dl>
        </article>

        {/* Download action */}
        <div className="no-print mt-4 flex justify-end">
          <button
            type="button"
            onClick={downloadDossier}
            data-testid="button-download-dossier"
            className="inline-flex items-center gap-2 border border-primary/60 bg-primary/10 px-4 py-2 text-xs font-mono uppercase tracking-[0.2em] text-primary transition-colors hover:bg-primary/20"
          >
            ↓ Download document (PDF)
          </button>
        </div>

        {/* Legend */}
        <div className="mt-6 border border-border bg-card px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground">
              Proficiency scale
            </span>
            <div className="flex flex-wrap items-center gap-4">
              {LEVEL_ORDER.map((l) => (
                <div key={l} className="flex items-center gap-2">
                  <LevelBadge level={l} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Honesty note */}
        <div className="mt-4 border-l-2 border-amber-500/60 bg-amber-500/5 px-4 py-3 text-sm leading-relaxed text-amber-100/90 [&_strong]:text-amber-200">
          <strong>How to read this.</strong> Proficiency levels are a{" "}
          <strong>self-assessment</strong>, not a certification or a third-party
          rating. Each dossier is labelled by provenance:{" "}
          <span className="text-emerald-200">résumé-backed</span> entries are
          grounded in a verifiable career record, while{" "}
          <span className="text-amber-200">self-reported</span> entries reflect a
          member's stated specialization — and may list real credentials — while
          full record verification is still pending. Every capability lists the
          basis for its level so claims can be checked, not just asserted.
        </div>

        {/* Members */}
        <div className="mt-8 space-y-10">
          {TEAM.map((member) => (
            <MemberDossier key={member.id} member={member} />
          ))}
        </div>

        {/* Ark-Tos Cybersecurity team */}
        {ARKTOS_TEAM.length > 0 && (
          <div className="mt-14">
            <div className="border-2 border-primary/40 bg-card px-5 py-4 mb-6">
              <div className="text-xs font-mono uppercase tracking-[0.35em] text-primary mb-1.5">
                Named Partner
              </div>
              <h2 className="text-xl md:text-2xl font-bold tracking-tight">
                Ark-Tos Cybersecurity Team
              </h2>
              <p className="text-sm text-muted-foreground mt-1.5 max-w-2xl">
                A separate, named-partner team in the Guardian Posse™ network —
                KAIROS agentic AI, offensive cybersecurity and forensics, and federal
                strategy and capture management.
              </p>
            </div>
            <div className="space-y-10">
              {ARKTOS_TEAM.map((member) => (
                <MemberDossier key={member.id} member={member} org="Ark-Tos Cybersecurity Team" />
              ))}
            </div>
          </div>
        )}

        {/* Incoming members */}
        {INCOMING.length > 0 && (
          <div className="mt-10">
            <div className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-3">
              Joining the roster
            </div>
            <div className="space-y-6">
              {INCOMING.map((member) => (
                <IncomingCard key={member.id} member={member} />
              ))}
            </div>
          </div>
        )}

        {/* Roadmap note */}
        <div className="mt-10 border border-dashed border-border bg-card/50 px-5 py-6 text-center">
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-2">
            More of the team, coming
          </div>
          <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
            This matrix grows as the Guardian Posse team is added. Use{" "}
            <span className="text-foreground">Download document (PDF)</span> above
            to save the current roster as a shareable document.
          </p>
        </div>
      </main>

      <footer className="py-10 border-t border-border bg-background text-center text-xs font-mono text-muted-foreground flex flex-col items-center gap-4">
        <div className="flex items-center gap-3 text-sm uppercase tracking-wider">
          <span className="font-bold text-foreground">Guardian Posse&trade;</span>
          <span className="text-muted-foreground">×</span>
          <span className="font-bold text-foreground">Ark-Tos</span>
        </div>
        <div className="opacity-90">
          A product in the Verified AI Systems family. &copy; {issued} Guardian
          Posse, LLC ·{" "}
          <a
            href="https://kojie.works"
            target="_blank"
            rel="noreferrer"
            className="hover:text-foreground underline decoration-muted-foreground/30 underline-offset-4 transition-colors"
          >
            kojie.works
          </a>
        </div>
      </footer>
    </div>
  );
}
