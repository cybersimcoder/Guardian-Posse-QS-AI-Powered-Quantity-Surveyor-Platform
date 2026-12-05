// Home.tsx — Grid operator workspace entry. Operational entry points only.
import { Link } from "wouter";
import { ArrowUpRight, HardDriveDownload, Radio, FileCheck2, Code2, Lock } from "lucide-react";
import { JacobCommandHome } from "@/components/JacobCommandHome";
import { LOCAL_HUB_MODE } from "@/lib/api";
import { PageMeta } from "@/components/PageMeta";
import { PiOperationsBridge } from "@/components/PiOperationsBridge";
import { ProjectPath } from "@workspace/brand-tokens/ProjectPath";
import { GRID_NAV, type GridNavItem } from "@/components/grid-nav";
import { GridSiblingLink } from "@/components/GridSiblingLink";

const BASE = import.meta.env.BASE_URL ?? "/";
const ICONS: Record<string, typeof Radio> = {
  install: HardDriveDownload, fleet: Radio, verify: FileCheck2, build: Code2, comms: Lock,
};

function EntryLink({ item }: { item: GridNavItem }) {
  const body = (
    <>
      <span className="gw-link-title flex items-center gap-1.5 text-[0.9rem]">
        {item.label}
        {item.sibling && <><ArrowUpRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" /><span className="gw-tag ml-1">Guardian QS</span></>}
      </span>
      <span className="block text-[0.8rem] text-muted-foreground mt-1 leading-snug">{item.desc}</span>
    </>
  );
  const tid = `link-home-${item.href.slice(1).replace(/\//g, "-")}`;
  return item.sibling
    ? <GridSiblingLink href={item.href} className="gw-link" data-testid={tid}>{body}</GridSiblingLink>
    : <Link href={item.href} className="gw-link" data-testid={tid}>{body}</Link>;
}

export default function Home() {
  // The command center group is rendered by JacobCommandHome above.
  const workspaces = GRID_NAV.filter(g => g.id !== "command");
  const groups = LOCAL_HUB_MODE
    ? workspaces.map(g => g.id === "fleet"
        ? { ...g, items: [...g.items, { label: "Local Hub Evidence", href: "/local-hub-evidence", desc: "Evidence recorded by this local Hub" }] }
        : g)
    : workspaces;

  return (
    <>
      <PageMeta
        title="PCM RTOS — Jacob’s command center"
        description="Jacob guides SpiderClaw, compliance and evidence actions in one place, with a plain-English log of what each action recorded."
      />
      <div id="main-content" className="gp-qs-brand gw-stage min-h-[100dvh] text-foreground">
        <JacobCommandHome />

        <section className="mx-auto max-w-[76rem] px-5 sm:px-8 py-12" aria-labelledby="workspaces-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
            <div>
              <p className="gw-eyebrow mb-2">Workspaces</p>
              <h2 id="workspaces-heading" className="gw-display text-[2rem] leading-tight">Where do you need to work?</h2>
            </div>
            <p className="text-[0.8rem] text-muted-foreground max-w-sm">
              Each tool shows only what it has recorded or what you run. Using these tools does not by itself establish compliance; each deployment still needs its own assessment.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            {groups.map((g, i) => {
              const Icon = ICONS[g.id] ?? Radio;
              const span = i < 2 ? "lg:col-span-3" : "lg:col-span-2";
              return (
                <section key={g.id} className={`gw-panel p-2 ${span}`} aria-labelledby={`ws-${g.id}`} data-testid={`panel-workspace-${g.id}`}>
                  <header className="flex items-start gap-3 px-3 pt-3 pb-3 border-b border-[hsl(var(--gp-forest-border)/0.6)] mb-1">
                    <Icon className="w-5 h-5 mt-0.5 text-[hsl(var(--gp-forest-gold))] shrink-0" aria-hidden="true" />
                    <div>
                      <h3 id={`ws-${g.id}`} className="gw-display text-[1.35rem] leading-none">{g.label}</h3>
                      <p className="text-[0.78rem] text-muted-foreground mt-1.5">{g.summary}</p>
                    </div>
                  </header>
                  <ul>
                    {g.items.map(item => <li key={item.href}><EntryLink item={item} /></li>)}
                  </ul>
                </section>
              );
            })}
          </div>
        </section>

        <section className="border-y border-[var(--gp-nuclear-rule)] bg-[hsl(var(--gp-forest-panel)/0.6)]" data-testid="grid-project-path">
          <div className="mx-auto max-w-[76rem] px-5 sm:px-8 py-10">
            {LOCAL_HUB_MODE ? (
              <p className="gp-scope-note" data-testid="text-local-project-path">
                This is a local Hub. Projects, approved inputs and review evidence are managed in Guardian QS on this Hub.{" "}
                <a href={`${BASE}installer-pi#pi-operations`} className="underline underline-offset-4 gw-focus">Open sibling workspaces through QS Hub</a>.
              </p>
            ) : (
              <ProjectPath heading="Projects first. Tools serve the project." />
            )}
          </div>
        </section>

        <PiOperationsBridge />

        <section className="mx-auto max-w-[76rem] px-5 sm:px-8 py-12">
          <div className="gw-panel p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <p className="gw-eyebrow mb-2">Deployment questions</p>
              <h2 className="gw-display text-[1.7rem] leading-tight">Scoping an install for your site?</h2>
              <p className="text-[0.85rem] text-muted-foreground mt-2 max-w-xl">
                Tell us about the environment, connectivity and review requirements. We reply by email.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/contact" className="gw-btn gw-btn-gold" data-testid="link-home-contact">Contact Guardian Posse</Link>
              <a href="https://guardianposse.com" className="gw-btn gw-btn-line" data-testid="link-home-gp">guardianposse.com</a>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
