import type { ReactNode } from "react";
import { EvidenceIntakeActions } from "@workspace/jacob-shell";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowRight, ClipboardCheck, Database, FolderOpen, LockKeyhole, Network, Sparkles } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ReceiverQualificationPanel from "./ReceiverQualificationPanel";
import RouteGuide from "./RouteGuide";
import CollectionDirectory from "./CollectionDirectory";

const sections = [
  { value: "collection", label: "Collect evidence", icon: Database },
  { value: "governance", label: "Governance & review", icon: ClipboardCheck },
  { value: "custody", label: "Restricted custody", icon: LockKeyhole },
  { value: "connections", label: "Protected connections", icon: Network },
] as const;

function WorkspaceLink({ href, title, children, primary = false }: {
  href: string; title: string; children: ReactNode; primary?: boolean;
}) {
  return <Link href={href} data-testid={`link-workspace-${href.slice(1)}`}
    className={`group block rounded-xl border bg-card p-5 transition-colors hover:border-primary/70 hover:bg-sidebar-accent ${primary ? "border-primary/40" : "border-card-border"}`}>
    <h2 className="flex items-start justify-between gap-3 text-base font-semibold">
      {title}<ArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary transition-transform group-hover:translate-x-1" />
    </h2>
    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{children}</p>
  </Link>;
}

export default function EvidenceCollectionWorkspace({ intake, documents, custody, registry }: {
  intake: ReactNode; documents: ReactNode; custody: ReactNode; registry: ReactNode;
}) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const requested = new URLSearchParams(search).get("tab") ?? "collection";
  const section = sections.find(({ value }) => value === requested)?.value ?? "collection";
  const change = (tab: string) => {
    const params = new URLSearchParams(search);
    params.set("tab", tab);
    navigate(`/evidence-collection-center?${params}`);
  };
  return <main className="min-h-screen bg-background text-foreground pt-16 pb-16">
    <header className="evidence-masthead border-b border-border">
      <div className="mx-auto grid max-w-6xl items-end gap-6 px-4 py-9 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-3">
          <p className="text-xs font-mono tracking-widest uppercase text-primary">Jacob Evidence · Collection workspace</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Keep every source. Make the next request clearer.</h1>
          <p className="max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed">
            Collect from identified sources. Keep custody explicit. Review independently.
            Enforce the approved bounds before an action proceeds.
          </p>
        </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/jacob" data-testid="link-workspace-jacob"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md border border-primary/40 bg-primary/10 px-4 text-sm font-semibold text-primary hover:bg-primary/15">
              <Sparkles aria-hidden="true" className="size-4" /> Ask Jacob for a source-based guide
            </Link>
            <Link href="/dashboard" data-testid="link-workspace-projects"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              <FolderOpen aria-hidden="true" className="size-4" /> Select project &amp; pilot
            </Link>
          </div>
      </div>
    </header>
    <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
      <p className="rounded-md border-l-2 border-primary bg-card px-4 py-3 text-sm text-muted-foreground">
        Collected is not verified. Verified is not accepted. Accepted evidence is not execution authority.
      </p>
      <RouteGuide path="/evidence-collection-center" />
      <EvidenceIntakeActions />
      <Tabs value={section} onValueChange={change}>
        <TabsList aria-label="Evidence collection workflows" className="grid h-auto w-full grid-cols-2 gap-1.5 border border-border bg-card p-1.5 lg:grid-cols-4">
          {sections.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} data-testid={`tab-evidence-${value}`}
              className="min-h-12 justify-start gap-2 whitespace-normal border-b-2 border-transparent px-2 text-left text-xs sm:px-3 sm:text-sm hover:bg-secondary data-[state=active]:border-primary data-[state=active]:bg-sidebar-accent data-[state=active]:text-primary">
              <Icon aria-hidden="true" className="size-4 shrink-0" /> {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="collection" className="pt-6 space-y-7">
          <section className="grid sm:grid-cols-2 gap-4">
            <WorkspaceLink href="/cmmc-l2" title="CMMC collection workspace" primary>Gather practice-specific artifacts without turning collection status into a compliance determination.</WorkspaceLink>
            <WorkspaceLink href="/collect" title="Cybersecurity sources">Inspect collected artifacts for an authorized project and pilot. Sign-in required.</WorkspaceLink>
          </section>
          <section aria-label="Collection directory"><h2 className="mb-3 text-base font-semibold">Collection directory</h2><CollectionDirectory /></section>
          <details className="rounded-xl border border-card-border bg-card p-5">
            <summary className="font-medium cursor-pointer">Native signed-receipt intake</summary><div className="mt-5">{intake}</div>
          </details>
          <section>{documents}</section>
        </TabsContent>
        <TabsContent value="governance" className="pt-6 space-y-5">
          <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <WorkspaceLink href="/nuclear-compliance" title="Evidence qualification & review" primary>Bind sources to the exact project, pilot and requirement. Check references before submission and require independent acceptance.</WorkspaceLink>
            <WorkspaceLink href="/project-governance" title="Verify file checksums">Re-check file bytes against recorded digests and review provenance for governed projects.</WorkspaceLink>
            <WorkspaceLink href="/ai-governor" title="AI Governor enforcement">Review engineering bounds, exact-payload approval and execution receipts. Supplied inputs still require their own provenance.</WorkspaceLink>
          </section>
          <details className="rounded-xl border border-card-border bg-card p-5">
            <summary className="font-medium cursor-pointer">Control reference catalogue — not collected or assessed evidence</summary>
            <p className="text-xs text-amber-300 mt-3">Catalogue mappings and automation descriptions do not prove installed collectors, source verification, acceptance or certification.</p>
            <div className="mt-5">{registry}</div>
          </details>
        </TabsContent>
        <TabsContent value="custody" className="pt-6">{custody}</TabsContent>
        <TabsContent value="connections" className="pt-6"><ReceiverQualificationPanel /></TabsContent>
      </Tabs>
      <footer className="pt-6 border-t border-border text-sm text-muted-foreground leading-relaxed">
        Evidence supports a bounded review; it does not grant regulatory certification or replace an approved engineering basis.
        Demonstrations, simulations and static catalogue counts are not operational collection evidence.
      </footer>
    </div>
  </main>;
}
