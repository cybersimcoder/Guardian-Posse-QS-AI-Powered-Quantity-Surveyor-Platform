import { ArrowUpRight, Check, CircleAlert, Fingerprint, KeyRound, LockKeyhole, Radar, Server, ShieldCheck } from 'lucide-react';
import { Link } from 'wouter';
import { Badge } from '@/components/ui/badge';
import { INITIAL_READINESS } from '@/lib/data';
import { useWorkspaceStore } from '@/lib/use-workspace';

const integrations = [
  { title: 'SpiderClaw evidence collection', detail: 'Inventory and control mapping for supported customer-owned Linux systems. This Composer does not install SpiderClaw. Collected signals require independent review; they are not compliance findings.', route: '/guardianposse-grid/spiderclaw-standalone', label: 'Review package scope', icon: Radar },
  { title: 'PCM cybersecurity governance', detail: 'Explore receipt and policy context in Grid. A displayed receipt is not a hardware attestation, assessment approval or cross-product license.', route: '/guardianposse-grid/', label: 'Explore Grid', icon: Fingerprint },
  { title: 'AI / evidence record', detail: 'AI decision provenance belongs to the evidence product. This Composer view does not replicate its evidence ledger or authorize model operations.', route: '/ai-governance-evidence/', label: 'Explore evidence', icon: ShieldCheck },
];

export default function SecurityPage() {
  const { config, isLoaded } = useWorkspaceStore();
  if (!isLoaded) return <div className="p-6 md:p-10 space-y-5 animate-pulse" aria-label="Loading security posture"><div className="h-40 rounded-2xl bg-muted" /><div className="h-64 rounded-2xl bg-muted" /></div>;

  const cuiSelected = config.enabledModuleIds.includes('cui-enclave');
  const reviewCount = INITIAL_READINESS.filter(check => check.state !== 'ready' && (check.id !== 'rc-cui' || cuiSelected)).length;

  return <main className="max-w-7xl mx-auto w-full p-4 md:p-8 lg:p-10 space-y-9">
    <header className="rounded-[1.75rem] overflow-hidden bg-[#172a39] text-[#f5f3e9] p-6 md:p-10 grid lg:grid-cols-[1.2fr_.8fr] gap-8 items-end">
      <div><p className="font-mono text-[11px] uppercase tracking-[.2em] text-[#e1ba7f] mb-5">Trust boundaries / Workspace review</p><h1 className="text-3xl md:text-5xl font-semibold tracking-tight leading-[1.08]">Know what is configured.<br /><span className="text-[#e1ba7f]">Know what is not.</span></h1><p className="mt-5 text-sm md:text-base leading-relaxed text-[#d0d9d9] max-w-xl">Review the Composer’s readiness snapshot and follow product boundaries for evidence, cybersecurity and isolated operations.</p></div>
      <div className="rounded-xl border border-[#829198]/50 p-5 bg-[#ffffff]/5"><div className="flex items-center justify-between gap-3"><span className="font-mono text-xs text-[#e1ba7f] uppercase tracking-wider">Review posture</span><CircleAlert className="size-5 text-[#e1ba7f]" /></div><p className="text-2xl font-semibold mt-4">{reviewCount} checks need review</p><p className="text-xs leading-relaxed text-[#b6c5c9] mt-2">Based on Composer sample readiness data, not a live compliance assessment or deployed-system verification.</p></div>
    </header>

    <section className="grid lg:grid-cols-[1.3fr_.7fr] gap-5 md:gap-6" aria-labelledby="readiness-title">
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="p-5 md:p-7 border-b border-border"><p className="font-mono text-[11px] uppercase tracking-widest text-amber-700 mb-2">01 / Configuration review</p><h2 id="readiness-title" className="text-2xl font-semibold">Readiness checks</h2><p className="text-sm text-muted-foreground mt-2">Displayed states come from the Composer’s configured readiness snapshot. Resolve actual deployment requirements through the owning service.</p></div>
        <div className="divide-y divide-border">
          {INITIAL_READINESS.map(check => {
            const cuiNotSelected = check.id === 'rc-cui' && !cuiSelected;
            const state = cuiNotSelected ? 'not selected' : check.state;
            return <div key={check.id} className="p-4 md:px-7 md:py-5 flex items-start gap-4" data-testid={`status-readiness-${check.id}`}>
              <div className={`size-8 rounded-lg shrink-0 flex items-center justify-center ${state === 'ready' ? 'bg-[#e2eee9] text-[#2d6658] dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-[#f5e8d7] text-[#9b6224] dark:bg-amber-900/30 dark:text-amber-300'}`}>{state === 'ready' ? <Check className="size-4" /> : <CircleAlert className="size-4" />}</div>
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{check.label}</h3><Badge variant="outline" className="text-[10px] uppercase tracking-wider">{state}</Badge></div><p className="text-xs text-muted-foreground leading-relaxed mt-1">{cuiNotSelected ? 'CUI preview is not selected. This does not verify that an enclave exists or is available.' : check.detail}</p></div>
            </div>;
          })}
        </div>
      </div>
      <div className="space-y-5">
        <div className="rounded-2xl border border-border bg-[#e9eee9] dark:bg-card p-6"><LockKeyhole className="size-6 text-[#243e4a] dark:text-[#e1ba7f]" /><p className="font-mono text-[11px] uppercase tracking-widest text-amber-700 mt-6">02 / Isolation model</p><h2 className="text-xl font-semibold mt-2">CUI is a separate boundary.</h2><p className="text-sm text-muted-foreground leading-relaxed mt-3">A CUI selection signals an intended requirement, not an active enclave. Dedicated tenancy, access controls and attestation must be established and verified outside this local preview.</p><div className="mt-5 rounded-lg border border-[#aebcb9] dark:border-border p-4 text-sm flex items-center gap-3"><Server className="size-4 shrink-0" /><span>Standard workspace</span><span className="ml-auto text-xs text-muted-foreground">Composer context</span></div><div className="ml-6 h-5 border-l border-dashed border-[#899c98]" /><div className="rounded-lg border border-[#bd9260] p-4 text-sm flex items-center gap-3"><LockKeyhole className="size-4 shrink-0" /><span>Dedicated CUI enclave</span><span className="ml-auto text-xs text-muted-foreground">{cuiSelected ? 'Review required' : 'Not selected'}</span></div><a href="/ai-governance-evidence/cui-enclave" className="inline-flex items-center gap-2 mt-5 text-sm font-semibold underline underline-offset-4" data-testid="link-cui-boundary">Review CUI product boundary <ArrowUpRight className="size-4" /></a></div>
        <div className="rounded-2xl border border-border bg-card p-6"><KeyRound className="size-6 text-amber-700" /><h2 className="text-lg font-semibold mt-4">Evidence is not a certificate.</h2><p className="text-sm text-muted-foreground mt-2 leading-relaxed">SOC 2 categories here are self-assessed mappings. They are not an audit report, issued certification or proof of a live hardware root of trust.</p><Link href="/compliance" className="inline-flex items-center gap-2 mt-4 text-sm font-semibold underline underline-offset-4" data-testid="link-security-compliance">View self-assessment <ArrowUpRight className="size-4" /></Link></div>
      </div>
    </section>

    <section aria-labelledby="integrations-title">
      <div className="mb-5"><p className="font-mono text-[11px] uppercase tracking-widest text-amber-700 mb-2">03 / Source systems</p><h2 id="integrations-title" className="text-2xl font-semibold">Cybersecurity signals, not certifications.</h2><p className="text-sm text-muted-foreground mt-2 max-w-2xl">These are product destinations, not automatically enabled integrations for {config.organizationName}.</p></div>
      <div className="grid md:grid-cols-3 gap-3">{integrations.map(item => <a key={item.title} href={item.route} className="group rounded-2xl border border-border bg-card p-5 md:p-6 flex flex-col hover:border-[#b57936] transition-colors" data-testid={`link-integration-${item.title.split(' ')[0].toLowerCase()}`}><item.icon className="size-6 text-[#243e4a] dark:text-[#e1ba7f]" strokeWidth={1.5} /><h3 className="font-semibold text-lg mt-6">{item.title}</h3><p className="text-sm text-muted-foreground leading-relaxed mt-2 flex-1">{item.detail}</p><span className="inline-flex gap-1.5 items-center text-sm font-semibold mt-6">{item.label} <ArrowUpRight className="size-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" /></span></a>)}</div>
    </section>
  </main>;
}