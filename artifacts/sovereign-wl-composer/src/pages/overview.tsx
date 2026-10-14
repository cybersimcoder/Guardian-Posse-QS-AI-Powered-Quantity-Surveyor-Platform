import { useState } from 'react';
import { Link } from 'wouter';
import { ArrowRight, ArrowUpRight, Blocks, FileCheck2, Radar, ShieldCheck, Sparkles, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DeploymentDialog } from '@/components/deployment-dialog';
import { INITIAL_AUTOMATIONS, INITIAL_MODULES, INITIAL_READINESS, SOC2_CRITERIA } from '@/lib/data';
import { useWorkspaceStore } from '@/lib/use-workspace';

const pathways = [
  { n: '01', title: 'Govern decisions', detail: 'AI provenance, policy context and evidence review', href: '/ai-governance-evidence/' },
  { n: '02', title: 'Observe the edge', detail: 'Fleet operations and cybersecurity signals', href: '/pi-fleet' },
  { n: '03', title: 'Work within boundaries', detail: 'CUI, legal and customer workflows in their own products', href: '/modules' },
];

export default function OverviewPage() {
  const { config, isLoaded } = useWorkspaceStore();
  const [deployDialogOpen, setDeployDialogOpen] = useState(false);

  if (!isLoaded) return <div className="p-6 md:p-10 space-y-6 animate-pulse" aria-label="Loading workspace overview"><div className="h-40 rounded-2xl bg-muted" /><div className="h-36 rounded-2xl bg-muted" /></div>;

  const selectedModules = INITIAL_MODULES.filter(m => config.enabledModuleIds.includes(m.id));
  const selectedAutomations = INITIAL_AUTOMATIONS.filter(a => config.enabledAutomationIds.includes(a.id));
  const dryRuns = selectedAutomations.filter(a => config.automationModes[a.id] === 'dry-run');
  const blockedChecks = INITIAL_READINESS.filter(c => c.state === 'blocked');
  const reviewChecks = INITIAL_READINESS.filter(c => c.state === 'review');
  const securityStatus = blockedChecks.length > 0 ? 'blocked' : reviewChecks.length > 0 ? 'review' : 'ready';
  const assessedCount = SOC2_CRITERIA.filter(c => c.status === 'self-assessed').length;

  return (
    <main className="max-w-7xl mx-auto w-full p-4 md:p-8 lg:p-10 space-y-8 md:space-y-10">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-[#172a39] text-[#f5f3e9] p-6 md:p-10 lg:p-12">
        <div aria-hidden="true" className="absolute inset-0 opacity-30 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 80% 12%, #d7a95f 1px, transparent 1px)', backgroundSize: '24px 24px', maskImage: 'linear-gradient(to left, black, transparent 75%)' }} />
        <div className="relative grid lg:grid-cols-[1.3fr_.7fr] gap-8 lg:gap-12 items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[.22em] text-[#e1ba7f] mb-5">Sovereign WL Composer / Customer workspace</p>
            <h1 className="text-3xl md:text-5xl lg:text-[3.65rem] leading-[1.08] font-semibold tracking-tight max-w-2xl">One front door.<br /><span className="text-[#e1ba7f]">Distinct trust boundaries.</span></h1>
            <p className="text-[#d0d9d9] mt-6 max-w-xl text-sm md:text-base leading-relaxed">Explore the Guardian Posse capability portfolio for {config.organizationName}. Compose a local workspace preview, review readiness, then enter each governed product through its own access boundary.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/modules" className="inline-flex items-center gap-2 rounded-lg bg-[#dfb579] px-5 py-3 text-sm font-semibold text-[#172a39] hover:bg-[#f0ca90] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f0ca90]" data-testid="link-explore-capabilities">Explore capabilities <ArrowRight className="size-4" /></Link>
              <Button variant="outline" onClick={() => setDeployDialogOpen(true)} data-testid="button-deploy-configuration" className="border-[#80929a] bg-transparent text-[#f5f3e9] hover:bg-[#ffffff]/10 hover:text-[#f5f3e9]">Review deployment request</Button>
              {import.meta.env.VITE_GP_AUTH_MODE === 'local' && <a href={`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}workspace.html?native=1`} className="inline-flex items-center gap-2 rounded-lg border border-[#80929a] px-5 py-3 text-sm font-semibold text-[#f5f3e9] hover:bg-[#ffffff]/10" data-testid="link-local-console">Open installed system console <ArrowUpRight className="size-4" /></a>}
              <Link href="/launch" className="inline-flex items-center gap-2 rounded-lg border border-[#e1ba7f] px-5 py-3 text-sm font-semibold text-[#e1ba7f] hover:bg-[#ffffff]/10" data-testid="link-create-launch">Create and launch your workspace <ArrowUpRight className="size-4" /></Link>
            </div>
          </div>
          <div className="relative rounded-2xl border border-[#829198]/40 bg-[#ffffff]/5 p-5 md:p-6 backdrop-blur-sm" role="img" aria-label="Composer connects to separate governed product boundaries; it does not provision those products">
            <div className="text-[10px] font-mono uppercase tracking-[.18em] text-[#e1ba7f] mb-5">Boundary model</div>
            <div className="flex items-center gap-3 rounded-xl bg-[#e9dfca] px-4 py-3 text-[#172a39] font-semibold text-sm"><span className="flex size-7 items-center justify-center rounded-md bg-[#172a39] text-[#e1ba7f] font-mono text-xs">GP</span> Workspace composer</div>
            <div className="ml-7 h-5 border-l border-dashed border-[#e1ba7f]/70" />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-[#829198]/50 bg-[#172a39] p-3"><Sparkles className="size-4 text-[#e1ba7f] mb-3" /> Evidence & AI</div>
              <div className="rounded-lg border border-[#829198]/50 bg-[#172a39] p-3"><Radar className="size-4 text-[#e1ba7f] mb-3" /> Fleet & cyber</div>
              <div className="rounded-lg border border-[#829198]/50 bg-[#172a39] p-3"><ShieldCheck className="size-4 text-[#e1ba7f] mb-3" /> Isolated CUI</div>
              <div className="rounded-lg border border-[#829198]/50 bg-[#172a39] p-3"><Workflow className="size-4 text-[#e1ba7f] mb-3" /> Business systems</div>
            </div>
            <p className="text-[11px] text-[#b6c5c9] mt-4 leading-relaxed">Links expose product entry points. Access, entitlement and deployment are handled separately.</p>
          </div>
        </div>
      </section>

      <DeploymentDialog open={deployDialogOpen} onOpenChange={setDeployDialogOpen} config={config} readinessChecks={INITIAL_READINESS} securityStatus={securityStatus} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {[
          { label: 'Selected in preview', value: `${selectedModules.length} / ${INITIAL_MODULES.length}`, note: 'Not licensed or provisioned', icon: Blocks },
          { label: 'Automation selections', value: String(selectedAutomations.length), note: `${dryRuns.length} marked dry-run`, icon: Workflow },
          { label: 'Readiness snapshot', value: securityStatus === 'ready' ? 'Ready in sample' : 'Review', note: `${blockedChecks.length} blocked · ${reviewChecks.length} review`, icon: ShieldCheck },
          { label: 'SOC 2 mapping', value: `${assessedCount} / ${SOC2_CRITERIA.length}`, note: 'Self-assessed categories', icon: FileCheck2 },
        ].map(item => <div key={item.label} className="rounded-2xl border border-border bg-card p-4 md:p-5" data-testid={`metric-${item.label.toLowerCase().replaceAll(' ', '-')}`}>
          <div className="flex justify-between gap-2 items-center text-muted-foreground"><span className="font-mono text-[10px] md:text-xs uppercase tracking-wider">{item.label}</span><item.icon className="size-4 shrink-0" /></div>
          <div className="mt-5 text-xl md:text-2xl font-semibold tracking-tight text-foreground">{item.value}</div>
          <p className="text-xs text-muted-foreground mt-1">{item.note}</p>
        </div>)}
      </div>

      <section className="grid lg:grid-cols-[.65fr_1.35fr] gap-5 md:gap-8">
        <div className="lg:pt-4">
          <p className="font-mono text-xs tracking-[.2em] uppercase text-amber-700 mb-3">Portfolio / 01—03</p>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight leading-tight">A deliberate path from selection to operation.</h2>
          <p className="text-muted-foreground text-sm leading-relaxed mt-4">The Composer coordinates discovery and local configuration. Evidence, authorization and operational actions stay with their source products.</p>
          <Link href="/security" className="inline-flex gap-2 items-center mt-6 text-sm font-semibold text-foreground underline underline-offset-4" data-testid="link-review-security">Review security boundaries <ArrowUpRight className="size-4" /></Link>
        </div>
        <div className="divide-y divide-border rounded-2xl border border-border bg-card overflow-hidden">
          {pathways.map(item => <Link key={item.n} href={item.href} className="group flex items-start gap-4 md:gap-6 p-5 md:p-6 hover:bg-muted/50 transition-colors" data-testid={`link-pathway-${item.n}`}>
            <span className="font-mono text-xs text-amber-700 pt-1">{item.n}</span><span className="flex-1"><strong className="block font-semibold text-base md:text-lg">{item.title}</strong><span className="text-sm text-muted-foreground">{item.detail}</span></span><ArrowUpRight className="size-4 mt-1 text-muted-foreground group-hover:text-foreground" />
          </Link>)}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-[#e9eee9] dark:bg-card p-6 md:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div><p className="font-mono text-[11px] uppercase tracking-widest text-amber-800 dark:text-amber-400 mb-2">Fleet / Governed operations</p><h2 className="text-xl md:text-2xl font-semibold">Edge visibility belongs in the fleet control plane.</h2><p className="text-sm text-muted-foreground mt-2 max-w-xl">Inventory, alerts, enrollment and command receipts require their own server-enforced workspace access. A preview selection is not live node state.</p></div>
        <Link href="/pi-fleet" className="shrink-0 inline-flex items-center justify-center gap-2 rounded-lg bg-[#172a39] px-5 py-3 text-sm font-semibold text-[#f5f3e9] hover:bg-[#2c4755]" data-testid="link-pi-fleet">Open fleet view <ArrowUpRight className="size-4" /></Link>
      </section>

      <section>
        <div className="flex items-end justify-between gap-4 mb-4"><div><p className="font-mono text-[11px] uppercase tracking-widest text-amber-700 mb-2">Workspace selection</p><h2 className="text-xl md:text-2xl font-semibold">Selected module previews</h2></div><Link href="/modules" className="text-sm font-medium inline-flex items-center gap-1 hover:underline" data-testid="link-configure-modules">View capability map <ArrowRight className="size-4" /></Link></div>
        {selectedModules.length ? <div className="grid md:grid-cols-2 gap-3">{selectedModules.map(mod => <a key={mod.id} href={mod.route} className="rounded-xl border border-border bg-card p-5 flex justify-between items-start gap-4 hover:border-amber-600 transition-colors" data-testid={`link-overview-module-${mod.id}`}><span><strong className="block">{mod.name}</strong><span className="text-xs text-muted-foreground">{mod.product} · Product access separate</span></span><ArrowUpRight className="size-4 shrink-0" /></a>)}</div> : <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground text-sm">No modules selected for this local preview. <Link href="/modules" className="underline text-foreground" data-testid="link-empty-modules">Browse capabilities</Link></div>}
      </section>
    </main>
  );
}