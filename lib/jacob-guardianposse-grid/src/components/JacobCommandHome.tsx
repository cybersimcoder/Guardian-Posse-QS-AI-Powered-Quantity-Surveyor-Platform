// Jacob-led command center for the PCM RTOS home. Jacob explains and links;
// he does not run, approve or verify anything himself.
import { Link } from "wouter";
import { ArrowRight, ArrowUpRight, Bug, ShieldCheck, FileSearch } from "lucide-react";
import { COMMAND_GROUPS, externalActionHref, type CommandAction } from "@/lib/commandCenter";
import { GridSiblingLink } from "@/components/GridSiblingLink";
import { ActivityLog } from "@/components/ActivityLog";
import { LOCAL_HUB_MODE } from "@/lib/api";

const BASE = import.meta.env.BASE_URL ?? "/";
const GROUP_ICON = { spiderclaw: Bug, compliance: ShieldCheck, evidence: FileSearch } as const;
const DATA_TAG: Record<CommandAction["data"], string> = { live: "Your data", simulated: "Sample data", guide: "Guide" };
const APP_NAME = { evidence: "Evidence app", qs: "Guardian QS" } as const;

const STEPS = [
  { n: "1", title: "Pick a job", text: "Choose SpiderClaw, Compliance or Evidence below." },
  { n: "2", title: "Run it where it lives", text: "Each action keeps its own sign-in and approval steps." },
  { n: "3", title: "Read the log", text: "The activity log says, in plain English, what happened." },
];

function ActionLink({ action }: { action: CommandAction }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="gw-link-title flex items-center gap-1.5 text-[0.9rem]">
          {action.label}
          {action.app !== "grid" && <ArrowUpRight className="w-3.5 h-3.5 opacity-60" aria-label={`opens ${APP_NAME[action.app]}`} />}
        </span>
        <span className={`gw-tag ${action.data === "simulated" ? "!text-amber-200 !border-amber-300/50" : ""}`}>{DATA_TAG[action.data]}</span>
      </span>
      <span className="block text-[0.8rem] text-foreground/80 mt-1 leading-snug">{action.jacobSays}</span>
      <span className="block text-[0.72rem] text-muted-foreground mt-1">{action.gate}</span>
    </>
  );
  const tid = `link-cc-${action.id}`;
  if (action.app === "grid") return <Link href={action.path} className="gw-link" data-testid={tid}>{body}</Link>;
  if (action.app === "qs") return <GridSiblingLink href={action.path} showAddressHint={false} className="gw-link" data-testid={tid}>{body}</GridSiblingLink>;
  return <a href={externalActionHref(action.app, action.path)} className="gw-link" data-testid={tid}>{body}</a>;
}

export function JacobCommandHome() {
  return (
    <section className="cc-stage border-b border-[var(--gp-nuclear-rule)]" data-testid="jacob-command-home" aria-labelledby="cc-heading">
      <div className="mx-auto max-w-[76rem] px-5 sm:px-8 pt-10 md:pt-14 pb-12">
        <div className="cc-hero-grid">
          <div className="min-w-0">
            <p className="gw-eyebrow mb-3" data-testid="text-hero-mode">
              {LOCAL_HUB_MODE ? "PCM RTOS · Local Hub" : "PCM RTOS · Command center"}
            </p>
            <h1 id="cc-heading" className="gw-display text-[2.3rem] sm:text-[3rem] leading-[1.05] text-foreground">
              Hi, I’m Jacob.<br />
              <span className="cc-accent">Let’s get today’s work done.</span>
            </h1>
            <p className="mt-4 max-w-[38rem] text-[1rem] leading-relaxed text-foreground/85">
              SpiderClaw, compliance and evidence actions are all reachable from here. I’ll point you to each one and
              keep a plain-English log of what happened. I don’t approve anything for you, and an action works exactly
              as it does in its own app.
            </p>
            <ol className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="How the command center works" data-testid="list-cc-steps">
              {STEPS.map(s => (
                <li key={s.n} className="cc-step">
                  <span className="cc-step-n" aria-hidden="true">{s.n}</span>
                  <span className="block font-semibold text-[0.9rem]">{s.title}</span>
                  <span className="block text-[0.78rem] text-muted-foreground mt-0.5">{s.text}</span>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#command-center" className="gw-btn gw-btn-gold" data-testid="link-cc-start">See all actions <ArrowRight className="w-4 h-4" /></a>
              <a href="#activity-heading" className="gw-btn gw-btn-line" data-testid="link-cc-activity">Read the activity log</a>
            </div>
          </div>
          <figure className="cc-jacob order-first lg:order-none" aria-hidden="true">
            <img
              src={`${BASE}jacob-wave.webp`}
              alt=""
              className="w-full max-w-[19rem] mx-auto"
              data-testid="img-jacob"
            />
          </figure>
        </div>

        <nav id="command-center" aria-label="Command center" className="mt-12 grid gap-4 lg:grid-cols-3 scroll-mt-36" data-testid="nav-command-center">
          {COMMAND_GROUPS.map(g => {
            const Icon = GROUP_ICON[g.id];
            return (
              <section key={g.id} className="cc-card p-2" aria-labelledby={`cc-${g.id}`} data-testid={`panel-cc-${g.id}`}>
                <header className="flex items-start gap-3 px-3 pt-3 pb-3 border-b border-[hsl(var(--gp-forest-border)/0.5)] mb-1">
                  <Icon className="w-5 h-5 mt-0.5 cc-accent shrink-0" aria-hidden="true" />
                  <div>
                    <h2 id={`cc-${g.id}`} className="gw-display text-[1.4rem] leading-none">{g.label}</h2>
                    <p className="text-[0.78rem] text-muted-foreground mt-1.5">{g.summary}</p>
                  </div>
                </header>
                <ul>{g.actions.map(a => <li key={a.id}><ActionLink action={a} /></li>)}</ul>
              </section>
            );
          })}
        </nav>

        <div className="mt-6">
          <ActivityLog />
        </div>
      </div>
    </section>
  );
}
