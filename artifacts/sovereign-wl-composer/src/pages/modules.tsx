import { ArrowUpRight, BrainCircuit, BriefcaseBusiness, DatabaseZap, FileLock2, FolderKanban, Gavel, Radar, ShieldCheck, Waypoints } from 'lucide-react';
import { Link } from 'wouter';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useCanonicalCatalog } from '@/components/customer-setup/use-setup-data';
import { formatTerms } from '@/components/customer-setup/setup-logic';
import { INITIAL_MODULES } from '@/lib/data';
import { useWorkspaceStore } from '@/lib/use-workspace';

const domains = [
  { id: 'ai', number: '01', title: 'AI governance', subtitle: 'Decision provenance and policy review', href: '/ai-governance-evidence/', icon: BrainCircuit, tone: 'bg-[#dce7e4] dark:bg-emerald-900/20', tag: 'Evidence system of record' },
  { id: 'fleet', number: '02', title: 'Fleet visibility', subtitle: 'Edge inventory, alerts and governed commands', href: '/pi-fleet', icon: Radar, tone: 'bg-[#e8e5d9] dark:bg-amber-900/20', tag: 'Server-scoped operations' },
  { id: 'cyber', number: '03', title: 'Cybersecurity', subtitle: 'Host signals and control mapping for review', href: '/guardianposse-grid/spiderclaw-standalone', icon: ShieldCheck, tone: 'bg-[#e6e8e1] dark:bg-slate-800/60', tag: 'Separate integration' },
  { id: 'evidence', number: '04', title: 'Evidence', subtitle: 'Receipts and governed proof context', href: '/guardianposse-grid/', icon: DatabaseZap, tone: 'bg-[#e1e8eb] dark:bg-slate-800/60', tag: 'Product-native records' },
  { id: 'cui', number: '05', title: 'CUI boundary', subtitle: 'Dedicated enclave requirements and isolation', href: '/ai-governance-evidence/cui-enclave', icon: FileLock2, tone: 'bg-[#eee2d4] dark:bg-amber-900/20', tag: 'Separate provisioning' },
  { id: 'crm', number: '06', title: 'CRM', subtitle: 'Customer relationships and business development', href: '/guardian-crm/', icon: BriefcaseBusiness, tone: 'bg-[#e6e2eb] dark:bg-slate-800/60', tag: 'Source product' },
  { id: 'legal', number: '07', title: 'Legal', subtitle: 'Verified legal research and review workflows', href: '/verified-legal-ai/', icon: Gavel, tone: 'bg-[#ebe6df] dark:bg-slate-800/60', tag: 'Source product' },
  { id: 'projects', number: '08', title: 'Project controls', subtitle: 'Planning, forecasting and constraint visibility', href: '/forward-plan-engine/', icon: FolderKanban, tone: 'bg-[#dee8e0] dark:bg-emerald-900/20', tag: 'Source product' },
];

export default function ModulesPage() {
  const { config, isLoaded, toggleModule } = useWorkspaceStore();
  const catalogQ = useCanonicalCatalog();

  return <main className="max-w-7xl mx-auto w-full p-4 md:p-8 lg:p-10 space-y-10">
    <header className="border-b border-border pb-8 md:pb-10">
      <p className="font-mono text-xs uppercase tracking-[.2em] text-amber-700 mb-4">Capability atlas / Guardian Posse</p>
      <div className="grid lg:grid-cols-[1.2fr_.8fr] gap-8 items-end">
        <div><h1 className="text-3xl md:text-5xl font-semibold tracking-tight leading-[1.1]">A connected portfolio.<br /><span className="text-muted-foreground">Independent products.</span></h1><p className="mt-5 text-sm md:text-base text-muted-foreground max-w-2xl leading-relaxed">Explore a curated map of operational, evidentiary and regulated capabilities. Each destination has its own access and governance requirements.</p></div>
        <div className="rounded-xl bg-[#172a39] p-5 text-[#f5f3e9] border-l-4 border-[#d7a95f]"><p className="font-mono text-[10px] uppercase tracking-widest text-[#e1ba7f] mb-2">Important boundary</p><p className="text-sm leading-relaxed">Viewing a card does not grant a license. A local preview toggle only changes this Composer workspace selection; it does not provision, deploy or authorize the product.</p></div>
      </div>
    </header>

    <section aria-labelledby="capability-map-title">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5"><div><p className="font-mono text-[11px] uppercase tracking-widest text-amber-700 mb-2">Discover / 08 domains</p><h2 id="capability-map-title" className="text-2xl font-semibold tracking-tight">Capability map</h2></div><span className="text-xs text-muted-foreground">Destinations open source products or local fleet view</span></div>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
        {domains.map((domain, index) => <a key={domain.id} href={domain.id === 'fleet' ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}${domain.href}` : domain.href} className={`group relative flex min-h-52 flex-col rounded-2xl border border-border p-5 md:p-6 hover:border-[#b57936] hover:-translate-y-0.5 transition-transform ${domain.tone} ${index === 0 ? 'xl:col-span-2' : ''}`} data-testid={`link-capability-${domain.id}`}>
          <div className="flex items-start justify-between"><span className="font-mono text-xs text-muted-foreground">{domain.number} / 08</span><ArrowUpRight className="size-4 text-muted-foreground group-hover:text-foreground" /></div>
          <domain.icon className="size-8 mt-7 mb-4 text-[#243e4a] dark:text-[#e1ba7f]" strokeWidth={1.4} />
          <h3 className="font-semibold text-xl tracking-tight">{domain.title}</h3><p className="text-sm text-muted-foreground mt-1 leading-snug">{domain.subtitle}</p>
          <span className="mt-auto pt-5 font-mono text-[10px] uppercase tracking-wider text-[#52616a] dark:text-muted-foreground">{domain.tag}</span>
        </a>)}
      </div>
    </section>

    <section className="rounded-2xl border border-[#d3b991] bg-[#f1eadd] dark:bg-card p-6 md:p-8 grid lg:grid-cols-[.9fr_1.1fr] gap-6 items-center">
      <div><div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-400"><Waypoints className="size-4" /> GP-owned Nucleus</div><h2 className="mt-3 text-2xl md:text-3xl font-semibold tracking-tight">Governed compression,<br />not an automatic delivery path.</h2><p className="text-sm text-muted-foreground leading-relaxed mt-4">Nucleus compression remains a separate GP-owned lifecycle. Approved local operation requires a loopback Hub, an approved codec fingerprint and byte-for-byte decode-after-encode verification. No hosted fallback is implied.</p></div>
      <div className="rounded-xl border border-[#cdbd9d] dark:border-border bg-card/80 p-5 md:p-6">
        <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 text-center text-[11px] font-mono"><span className="rounded-lg border border-border p-3">Local input</span><span aria-hidden="true">→</span><span className="rounded-lg border border-border p-3">Approved codec</span><span aria-hidden="true">→</span><span className="rounded-lg border border-border p-3">Round-trip check</span></div>
        <p className="mt-4 text-xs text-muted-foreground leading-relaxed">Codebook-driven Full delivery is not represented as available. Candidate artifacts need independent approval; compression is never triggered by a Composer preview selection.</p>
        <a href="/lsoa-desktop-agent/" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4" data-testid="link-nucleus-product">Explore sovereign desktop agent <ArrowUpRight className="size-4" /></a>
      </div>
    </section>

    <section aria-labelledby="inventory-title">
      <p className="font-mono text-[11px] uppercase tracking-widest text-amber-700 mb-2">Canonical inventory</p>
      <h2 id="inventory-title" className="text-2xl font-semibold tracking-tight">Every offering, priced openly</h2>
      <p className="text-sm text-muted-foreground mt-2 mb-5 max-w-3xl">Commercial terms come from the published product catalogue. Delivery on Mac Hub, Pi and cloud is NOT VERIFIED here; viewing an offering never entitles it.</p>
      {catalogQ.isLoading ? <div className="grid md:grid-cols-2 gap-3 animate-pulse motion-reduce:animate-none" role="status" aria-label="Loading inventory">{[0, 1, 2, 3].map(i => <div key={i} className="h-40 rounded-xl bg-muted" />)}</div>
        : catalogQ.isError || catalogQ.data?.status === 'unavailable' ? <div role="alert" className="rounded-xl border border-destructive/40 p-5 text-sm flex flex-wrap items-center gap-3">{catalogQ.data?.status === 'unavailable' ? catalogQ.data.reason : 'The product catalogue could not be loaded.'}<button type="button" onClick={() => catalogQ.refetch()} className="underline min-h-11" data-testid="button-retry-inventory">Retry</button></div>
        : catalogQ.data?.offerings.length === 0 ? <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No offerings are published yet.</div>
        : <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{catalogQ.data?.offerings.map(o => <article key={o.id} className="rounded-xl border border-border bg-card p-5 flex flex-col" data-testid={`card-offering-${o.id}`}>
            <div className="flex justify-between gap-2"><span className="font-mono text-[10px] uppercase tracking-widest text-amber-700">{o.category}</span><Badge variant="outline" className="text-[10px]">{o.commercialStatus}</Badge></div>
            <h3 className="font-semibold text-lg mt-2">{o.name}</h3>
            <p className="text-sm text-muted-foreground mt-2 leading-snug">{o.description}</p>
            <dl className="mt-4 text-xs space-y-1"><div><dt className="inline font-mono uppercase text-muted-foreground">Price </dt><dd className="inline">{formatTerms(o.pricing).join('; ') || 'Not published'}</dd></div><div><dt className="inline font-mono uppercase text-muted-foreground">License </dt><dd className="inline">{formatTerms(o.licenseNotes).join('; ') || 'Not published'}</dd></div><div><dt className="inline font-mono uppercase text-muted-foreground">Evidence </dt><dd className="inline">{formatTerms(o.evidenceBoundary).join('; ') || 'Not published'}</dd></div></dl>
            <div className="mt-auto pt-4 flex items-center justify-between"><span className="text-[10px] font-mono text-muted-foreground">Delivery NOT VERIFIED</span><a href={o.href} className="inline-flex items-center gap-1 text-sm font-semibold hover:underline min-h-11" data-testid={`link-offering-${o.id}`}>Open <ArrowUpRight className="size-4" /></a></div>
          </article>)}</div>}
    </section>

    <section aria-labelledby="preview-title">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5"><div><p className="font-mono text-[11px] uppercase tracking-widest text-amber-700 mb-2">Local configuration</p><h2 id="preview-title" className="text-2xl font-semibold tracking-tight">Workspace preview selections</h2></div><Link href="/security" className="inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4" data-testid="link-module-security">Review readiness <ArrowUpRight className="size-4" /></Link></div>
      <p className="text-sm text-muted-foreground mb-5 max-w-3xl">These switches are stored in this Composer workspace only. “Selected” is not an entitlement, a running integration or a successful deployment. Confirm product access and readiness separately.</p>
      {!isLoaded && <p role="status" className="rounded-xl border border-border p-5 text-sm text-muted-foreground">Loading your account’s preview settings. The public product catalogue and product links remain available.</p>}
      <div className="grid md:grid-cols-2 gap-3">
        {(isLoaded ? INITIAL_MODULES : []).map(module => {
          const selected = config.enabledModuleIds.includes(module.id);
          return <article key={module.id} className={`rounded-xl border bg-card p-5 md:p-6 ${selected ? 'border-[#b57936]' : 'border-border'}`} data-testid={`card-module-${module.id}`}>
            <div className="flex items-start justify-between gap-4"><div><span className="font-mono text-[10px] uppercase tracking-widest text-amber-700">{module.category}</span><h3 className="text-lg font-semibold mt-2">{module.name}</h3><p className="text-xs text-muted-foreground mt-1">{module.product}</p></div><div className="flex flex-col items-end gap-1.5"><Switch checked={selected} onCheckedChange={checked => toggleModule(module.id, checked)} disabled={module.status !== 'available'} aria-label={`${selected ? 'Remove' : 'Select'} ${module.name} in local preview`} data-testid={`toggle-module-${module.id}`} /><span className="text-[10px] text-muted-foreground">{selected ? 'Selected' : 'Not selected'}</span></div></div>
            <p className="text-sm text-muted-foreground leading-relaxed mt-5">{module.description}</p>
            <div className="mt-5 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2"><Badge variant="outline" className="text-[10px]">{module.boundary}</Badge><Badge variant="outline" className="text-[10px]">{module.enclaveRequired ? 'Separate enclave required' : 'Access separate'}</Badge></div><a href={module.route} className="inline-flex items-center gap-1 text-sm font-semibold hover:underline" data-testid={`link-module-${module.id}`}>Visit product <ArrowUpRight className="size-4" /></a></div>
          </article>;
        })}
      </div>
    </section>
  </main>;
}