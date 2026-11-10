import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, FolderPlus, FolderOpen, Database, Plug, UserCheck, FileSearch, CalendarDays } from "lucide-react";
import { useListProjects, getListProjectsQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { START_PROJECT_HREF, rememberStartProjectIntent } from "@/lib/startProjectIntent";

export const PROJECT_FLOW = [
  {
    n: "1",
    icon: FolderPlus,
    title: "Create or select a project",
    body: "A project is the container for your work. Everything you add later is scoped to it and to your account.",
  },
  {
    n: "2",
    icon: Database,
    title: "Add data you have approved",
    body: "Upload files, photos or measurements you are allowed to share. Nothing is pulled in without you adding it or connecting a source.",
  },
  {
    n: "3",
    icon: Plug,
    title: "Use the connected tools",
    body: "Surveys, calculators, schedules and compliance tools open inside the project and read the data you added there. Not every app imports data automatically; each tool says what it reads.",
  },
  {
    n: "4",
    icon: UserCheck,
    title: "Review AI suggestions",
    body: "AI proposes; people decide. Model agreement or a recorded approval is evidence for review, not permission to execute anything.",
  },
];

export function StartHere({ onBrowse }: { onBrowse: () => void }) {
  const reduce = useReducedMotion();
  const { userEmail, userId, authSource, isSignedIn } = useAuth();
  const signedIn = isSignedIn && !!userId;
  const { data: projects, isLoading } = useListProjects({
    query: { enabled: signedIn, queryKey: [...getListProjectsQueryKey(), { entryOwner: userId, authSource }], retry: false },
  });
  const recent = Array.isArray(projects) ? projects.slice(0, 3) : [];

  return (
    <section
      id="start-project"
      data-testid="home-start-here"
      aria-labelledby="start-here-title"
      className="relative z-[1] border-b border-border/40 bg-[#081226]/90"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8 py-14">
        <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-primary mb-3">Start here · Projects first</p>
        <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
          <div>
            <h2 id="start-here-title" className="text-3xl sm:text-4xl font-bold leading-tight max-w-2xl">
              Start a project. Your data flows from there.
            </h2>
            <p className="mt-3 max-w-xl text-base text-foreground/75 leading-relaxed">
              Your project workflow begins here. Create a project, add the data you have approved,
              and the connected tools inside that project can work with it. You stay the decision-maker.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={START_PROJECT_HREF}
                onClick={rememberStartProjectIntent}
                data-testid="link-start-project"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <FolderPlus aria-hidden="true" className="h-4 w-4" />
                Start a project
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </a>
              <a
                href="/dashboard"
                data-testid="link-open-existing-project"
                className="inline-flex items-center gap-2 rounded-lg border border-primary/50 px-5 py-3 text-sm font-semibold text-primary hover:bg-primary/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <FolderOpen aria-hidden="true" className="h-4 w-4" />
                Open an existing project
              </a>
            </div>
            <p className="mt-3 text-xs text-foreground/55" data-testid="text-start-project-signin">
              {signedIn
                ? "You are signed in. Start a project opens the project creation form."
                : "Sign-in is required. After signing in you land on the project creation form."}
            </p>

            {signedIn && (
              <div className="mt-6" data-testid="start-recent-projects">
                {isLoading ? (
                  <div className="space-y-2" aria-hidden="true">
                    {[0, 1].map((i) => <div key={i} className="h-10 rounded-lg bg-foreground/5 animate-pulse motion-reduce:animate-none" />)}
                  </div>
                ) : recent.length > 0 ? (
                  <>
                    <p className="text-[11px] font-mono uppercase tracking-widest text-foreground/55 mb-2">Your recent projects</p>
                    <ul className="space-y-2">
                      {recent.map((p) => (
                        <li key={p.id}>
                          <a
                            href={`/projects/${p.id}`}
                            data-testid={`link-recent-project-${p.id}`}
                            className="group flex items-center justify-between rounded-lg border border-border/60 bg-[#0d1830] px-4 py-2.5 text-sm hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <span className="truncate">{p.name}</span>
                            <ArrowRight aria-hidden="true" className="h-4 w-4 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>
            )}
          </div>

          <ol className="relative space-y-3" data-testid="project-flow-steps" aria-label="How a project works">
            <span aria-hidden="true" className="absolute left-[1.15rem] top-4 bottom-4 w-px bg-gradient-to-b from-primary/60 via-primary/25 to-[#FFB800]/40" />
            {PROJECT_FLOW.map((s, i) => {
              const Icon = s.icon;
              return (
                <motion.li
                  key={s.n}
                  initial={reduce ? false : { opacity: 0, x: 16 }}
                  whileInView={reduce ? undefined : { opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.45, delay: i * 0.09, ease: "easeOut" }}
                  className="relative flex gap-4 rounded-xl border border-border/60 bg-[#0d1830] p-4"
                >
                  <span className="relative z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full border border-primary/50 bg-[#081226] font-mono text-sm text-primary">{s.n}</span>
                  <div>
                    <h3 className="flex items-center gap-2 text-base font-bold">
                      <Icon aria-hidden="true" className="h-4 w-4 text-[#FFB800]" />
                      {s.title}
                    </h3>
                    <p className="mt-1 text-sm text-foreground/70 leading-relaxed">{s.body}</p>
                  </div>
                </motion.li>
              );
            })}
          </ol>
        </div>

        <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-border/40 pt-6 text-sm">
          <span className="text-foreground/55">Not ready yet?</span>
          <a href="/radiological-survey-demo" data-testid="link-start-radiological-demo" className="inline-flex items-center gap-1.5 font-semibold text-primary">
            <FileSearch aria-hidden="true" className="h-4 w-4" /> See the survey-to-evidence demo
          </a>
          <a href="#next-section" onClick={onBrowse} data-testid="link-start-browse" className="inline-flex items-center gap-1.5 font-semibold text-primary">
            Browse applications <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </a>
          <a href="https://calendly.com/guardianposse/30min" target="_blank" rel="noopener noreferrer" data-testid="link-start-calendly" className="inline-flex items-center gap-1.5 font-semibold text-primary">
            <CalendarDays aria-hidden="true" className="h-4 w-4" /> Book a call
          </a>
        </div>
      </div>
    </section>
  );
}
