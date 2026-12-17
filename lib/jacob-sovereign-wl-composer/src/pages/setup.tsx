import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Lock, RefreshCw, ShieldQuestion } from 'lucide-react';
import { Link, useLocation, useSearch } from 'wouter';
import { createCustomerApi, useCustomerSession, type WorkspaceDetail } from '@/lib/customer-api';
import { useQuery } from '@tanstack/react-query';
import InstallationReceipts from '@/components/customer-setup/installation-receipts';
import PiComplianceIntelligence from '@/components/customer-setup/pi-compliance-intelligence';
import ReceiptDestinations from '@/components/customer-setup/receipt-destinations';
import {
  buildSetupChecklist, DEFAULT_SUPPORTED_INSTALLATION_PROFILE, deriveSetupStatus, parseSetupProgress,
  serializeSetupProgress, SPIDERCLAW_REQUIRED_CONNECTIONS, validateCustomerSetupConfig,
  type CustomerSetupConfig, type SetupStep,
} from '@/lib/customer-setup';
import { EMPTY, GUIDES, formKey as makeFormKey, nativeInstallCommand, parseForm, progressKey, type Form, type Guide } from '@/components/customer-setup/setup-logic';
import { useCanonicalCatalog, useManifest } from '@/components/customer-setup/use-setup-data';
import WorkspacePackage from '@/components/customer-setup/workspace-package';
import { ReadinessGateSwitch, type ReadinessGateStep } from '@/components/ReadinessGateSwitch';

const COMPOSER_READINESS_GATES: readonly ReadinessGateStep[] = [
  {
    id: 'launch-approved',
    label: 'Workspace deployment launch approved',
    requirement: 'Approve the saved deployment profile and target list in the Launch workflow.',
    evidenceSource: 'Saved deployment configuration → approved: true',
    fieldKey: 'launchApproved',
    unmetValue: false,
    metValue: true,
  },
  {
    id: 'signed-release-media',
    label: 'Signed release media & checksum verified',
    requirement: 'Verify exact SHA-256 package hashes and publisher signatures before installation.',
    evidenceSource: 'Release manifest + signature check → signedMediaVerified: true',
    fieldKey: 'signedMediaVerified',
    unmetValue: false,
    metValue: true,
  },
  {
    id: 'native-install-receipt',
    label: 'Native target installation & live receipt readback',
    requirement: 'Install on the native Hub/Pi target and record an immutable installation receipt.',
    evidenceSource: 'InstallationReceipts → verified native receipt hash',
    fieldKey: 'nativeInstallReceipt',
    unmetValue: null,
    metValue: 'sha256:4e91c8b2...a7f3',
  },
  {
    id: 'receiver-chain-acceptance',
    label: 'Receiver admission & governance chain verified',
    requirement: 'Pass VeriGate receiver admission and verify end-to-end receipt chain continuity.',
    evidenceSource: 'VeriGate admission + chain verifier → liveReadiness: VERIFIED',
    fieldKey: 'liveReadiness',
    unmetValue: 'NOT_VERIFIED',
    metValue: 'VERIFIED_SIMULATED',
  },
];

const guideFor = (s: SetupStep): Guide | undefined => GUIDES[s.id] ?? (s.offeringId ? {
  target: `Activation boundary for ${s.offeringId}.`, expected: 'Written confirmation of license and delivery channel.',
  blocker: 'Delivery for this offering is not verified.', recovery: 'Ask your operator for the delivery receipt first.',
} : undefined);

function Field({ id, label, value, onChange, hint, error, mono = true }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string; error?: boolean; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-xs font-medium mb-1">{label}</label>
      <input id={id} value={value} onChange={e => onChange(e.target.value)} autoComplete="off" spellCheck={false} aria-invalid={error || undefined} aria-describedby={hint ? `${id}-hint` : undefined}
        className={`w-full min-h-11 rounded-md border bg-background px-3 text-sm ${mono ? 'font-mono' : ''} ${error ? 'border-destructive' : 'border-border'}`} data-testid={`input-${id}`} />
      {hint && <p id={`${id}-hint`} className="text-[11px] text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

function CopyCmd({ id, text }: { id: string; text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-stretch rounded-md bg-secondary text-secondary-foreground overflow-hidden min-w-0">
      <code className="flex-1 min-w-0 overflow-x-auto whitespace-pre px-3 py-2.5 font-mono text-xs" tabIndex={0} data-testid={`text-command-${id}`}>{text}</code>
      <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* blocked */ } }}
        className="px-3 min-h-11 text-xs font-medium border-l border-border hover:bg-background/50 flex items-center gap-1.5 shrink-0" data-testid={`button-copy-${id}`}>
        {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}<span aria-live="polite">{done ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}

export default function SetupPage() {
  const session = useCustomerSession();
  const search = useSearch();
  const [, navigate] = useLocation();
  const requestedWorkspace = new URLSearchParams(search).get('workspace') ?? undefined;
  const defaultProfile = DEFAULT_SUPPORTED_INSTALLATION_PROFILE;
  const spiderclaw = defaultProfile.requiredComponents[0];
  const catalogQ = useCanonicalCatalog();
  const manifest = useManifest(requestedWorkspace, true);
  const packageModel = { ...manifest,
    setWorkspaceSlug: (slug: string) => navigate(`/setup?workspace=${encodeURIComponent(slug)}`) };
  const config = { workspaceSlug: manifest.data?.workspace.slug ?? '',
    organizationName: manifest.data?.workspace.name ?? '' };
  const deployment = useQuery<WorkspaceDetail>({
    queryKey: ['setup-deployment', session.userId, config.workspaceSlug],
    enabled: !!session.userId && !!config.workspaceSlug,
    queryFn: () => createCustomerApi(session).workspace(config.workspaceSlug),
    staleTime: 0,
  });
  const savedDeployment = deployment.data?.deployment;
  const isLoaded = session.isLoaded;
  const storageKey = progressKey(session.userId, config.workspaceSlug);
  const formKey = makeFormKey(session.userId, config.workspaceSlug);
  const [form, setForm] = useState<Form>(EMPTY);
  const [selected, setSelected] = useState<string[]>([]);
  const [att, setAtt] = useState<Record<string, boolean>>({});
  const [hydrated, setHydrated] = useState('');

  // Reset and rehydrate on every owner/workspace change so nothing leaks across.
  useEffect(() => {
    if (!config.workspaceSlug) { setHydrated(''); return; }
    setHydrated('');
    let p = null; let f = EMPTY;
    try { const raw = localStorage.getItem(storageKey); p = raw ? parseSetupProgress(raw) : null; f = parseForm(localStorage.getItem(formKey)); } catch { /* unavailable */ }
    setSelected(p?.selectedOfferingIds ?? []); setAtt(p?.attestations ?? {}); setForm(f); setHydrated(storageKey);
  }, [storageKey, formKey, config.workspaceSlug]);

  useEffect(() => {
    if (!config.workspaceSlug || hydrated !== storageKey) return;
    try {
      localStorage.setItem(storageKey, serializeSetupProgress({ schemaVersion: 1, selectedOfferingIds: selected, attestations: att, updatedAt: new Date().toISOString() }));
      localStorage.setItem(formKey, JSON.stringify(form));
    } catch { /* ignore */ }
  }, [selected, att, form, storageKey, formKey, hydrated, config.workspaceSlug]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }));
  const catalog = catalogQ.data;
  const offerings = useMemo(() => (catalog?.status === 'available' ? catalog.offerings : []), [catalog]);
  const validSelected = selected.filter(id => offerings.some(o => o.id === id));
  const pentest = form.targets.pentestPi2 && form.targets.sovereignPi1;

  const built = useMemo(() => {
    const raw = {
      organizationName: config.organizationName, workspaceSlug: config.workspaceSlug, selectedOfferingIds: validSelected,
      targets: { ...form.targets, pentestPi2: pentest },
      hub: {
        port: /^\d+$/.test(form.port) ? Number(form.port) : NaN,
        modelRef: form.targets.macHub ? form.modelRef.trim() : 'not-applicable',
        ...(form.networkInterface.trim() ? { networkInterface: form.networkInterface.trim() } : {}),
        ...(form.networkSubnet.trim() ? { networkSubnet: form.networkSubnet.trim() } : {}),
        ...(form.advertiseHost.trim() ? { advertiseHost: form.advertiseHost.trim() } : {}),
      },
    };
    if (!form.targets.macHub) raw.hub.port = 1;
    const v = validateCustomerSetupConfig(raw);
    if (!v.valid) return { errors: v.errors, steps: [] as SetupStep[] };
    try { return { errors: [] as string[], steps: buildSetupChecklist(v.config as CustomerSetupConfig) }; }
    catch (e) { return { errors: [e instanceof Error ? e.message : 'Invalid configuration.'], steps: [] as SetupStep[] }; }
  }, [config.organizationName, config.workspaceSlug, validSelected, form, pentest]);

  const status = deriveSetupStatus({ steps: built.steps, attestations: att, releaseAccepted: false, preconditionsPassed: false, requiredEvidenceIds: [], evidence: [] });
  const { complete, total } = status.operatorProgress;
  const toggleOffering = (id: string) => setSelected(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const hubFieldError = (needle: string) => built.errors.some(e => e.toLowerCase().includes(needle));

  if (!isLoaded || (manifest.data && hydrated !== storageKey)) return <div className="p-6 md:p-10 space-y-4 animate-pulse motion-reduce:animate-none" role="status" aria-label="Loading setup guide"><div className="h-36 rounded-2xl bg-muted" /><div className="h-96 rounded-2xl bg-muted" /></div>;
  if (!manifest.data) return <main className="max-w-6xl mx-auto p-4 md:p-8 space-y-6">
    <h1 className="text-3xl font-semibold">Set up your workspace</h1>
    <p className="text-muted-foreground">Setup uses your saved, authorized workspace—not a browser preview profile.</p>
    <WorkspacePackage model={packageModel} />
    <Link href="/launch" className="inline-block rounded-md border px-4 py-3">Create or open a workspace</Link>
  </main>;

  return (
    <main className="max-w-6xl mx-auto w-full min-w-0 p-4 md:p-8 lg:p-10 space-y-8 break-words">
      <header className="border-b border-border pb-8">
        <p className="font-mono text-xs uppercase tracking-[.2em] text-warning mb-3">Setup guide / {config.workspaceSlug}</p>
          <h1 className="text-3xl md:text-5xl font-semibold tracking-tight leading-[1.1]">A required SpiderClaw baseline.<br /><span className="text-muted-foreground">Separate roles. Separate evidence.</span></h1>
        <p className="mt-4 text-sm md:text-base text-muted-foreground max-w-2xl">Commands unlock only when their inputs are valid. Ticking a box records that you did the work; it never proves the work is sound.</p>
      </header>

      {savedDeployment?.configuration && <section className="rounded-xl border bg-card p-5" aria-label="Saved deployment plan">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Saved workspace deployment</p>
        <h2 className="mt-1 text-xl font-semibold">{savedDeployment.presets.find(p => p.id === savedDeployment.configuration?.profileId)?.name}</h2>
        <p className="mt-2 text-sm">{savedDeployment.configuration.targets.map(target => savedDeployment.targetNames[target] ?? target).join(' · ')}</p>
        <p className="mt-2 text-sm text-muted-foreground">{savedDeployment.approved ? 'Launch approved.' : 'Launch approval required.'} This target list is an approved scope only after launch; installation and readiness are checked against separate evidence below.</p>
        <Link href={`/launch?workspace=${encodeURIComponent(config.workspaceSlug)}`} className="mt-2 inline-block text-sm font-medium underline">Review deployment</Link>
      </section>}
      {deployment.isError && <p role="alert" className="rounded-lg border p-3 text-sm">The saved deployment could not be checked. The checklist below is not the saved configuration.</p>}

      <section className="grid md:grid-cols-3 gap-3" aria-label="Status">
        <div className="rounded-xl border border-border bg-card p-5" data-testid="status-operator-progress">
          <p className="font-mono text-[10px] uppercase tracking-widest text-warning">Operator attestation</p>
          <p className="text-3xl font-semibold mt-2">{complete}<span className="text-muted-foreground text-lg"> / {total}</span></p>
          <p className="text-xs text-muted-foreground mt-1">Self-reported, stored in this browser for this account and workspace.</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5" data-testid="status-readiness">
          <p className="font-mono text-[10px] uppercase tracking-widest text-warning">Live readiness</p>
          <p className="text-xl font-semibold mt-2 flex items-center gap-2"><ShieldQuestion className="size-5" /> NOT VERIFIED</p>
          <p className="text-xs text-muted-foreground mt-1">A checklist or signed installation claim does not qualify a release or native target.</p>
        </div>
        <div className="rounded-xl bg-secondary text-secondary-foreground border-l-4 border-accent p-5" data-testid="status-manifest">
          <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Package manifest</p>
          <p className="text-sm mt-2 flex items-start gap-2">{manifest.data ? <Check className="size-4 mt-0.5 shrink-0" /> : <AlertTriangle className="size-4 mt-0.5 shrink-0" />}<span>{manifest.data ? `AVAILABLE · ${manifest.data.workspace.slug}. Full source package and saved SpiderClaw settings.` : manifest.reason}</span></p>
          <a href="#workspace-package" className="inline-block text-xs mt-2 text-accent underline">Inspect workspace package and activation handoff</a>
        </div>
      </section>

      <ReadinessGateSwitch
        id="composer-live-readiness"
        kind="NOT_VERIFIED"
        subject="WL Composer live readiness"
        gates={COMPOSER_READINESS_GATES}
      />

      <section aria-labelledby="jacob-handoff-title" className="rounded-xl border border-border bg-card p-5">
        <h2 id="jacob-handoff-title" className="text-lg font-semibold">Jacob · Sovereign Desktop Agent</h2>
        <p className="my-2 text-sm text-muted-foreground">Separate native desktop product. This setup does not install, brand, activate, or verify Jacob, its Ollama model, or its Local Machine Governor. SpiderClaw remains a separate evidence source.</p>
        <a href="/lsoa-desktop-agent/#capabilities" className="text-sm font-semibold underline" data-testid="link-jacob-product">Read Jacob’s requirements and capability status</a>
      </section>
      <WorkspacePackage model={packageModel} />
      <InstallationReceipts key={`receipts:${config.workspaceSlug}`} />
      <PiComplianceIntelligence key={`compliance:${config.workspaceSlug}`} />
      <ReceiptDestinations key={`destinations:${config.workspaceSlug}`} showModel />

      <section aria-labelledby="scope-title" className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-6">
        <h2 id="scope-title" className="text-xl font-semibold">Local installation checklist</h2>
        <p className="text-sm text-muted-foreground">These checklist inputs are stored in this browser. They do not edit the saved deployment profile or entitlements.</p>
        <section aria-labelledby="spiderclaw-baseline-title" className="rounded-xl border border-accent/50 bg-secondary/50 p-4 md:p-5 space-y-4" data-testid="required-spiderclaw-baseline">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-warning">{defaultProfile.name}</p>
              <h3 id="spiderclaw-baseline-title" className="mt-1 text-lg font-semibold">SpiderClaw is required</h3>
            </div>
            <span className="rounded-full border border-accent/60 px-3 py-1 text-xs font-semibold">Default on · required</span>
          </div>
          <p className="text-sm text-muted-foreground">This supported profile has no operator-facing disable switch for its SpiderClaw component. The baseline below is configuration intent only; it does not show that any target is installed, activated, supervised, connected, or enforcing policy.</p>
          <ul className="list-disc pl-5 text-sm space-y-1">
            <li>Supervisor: required, enabled by default, always-on, starts at boot, and configured to restart on failure.</li>
            <li>Health check: required and enabled by default; the existing Hub field-status probe is <code className="font-mono text-xs">{spiderclaw.healthCheck.hubFieldStatusProbe.path}</code> (expected HTTP {spiderclaw.healthCheck.hubFieldStatusProbe.expectedStatus}). Each local or dedicated agent needs separate target-local health-check configuration and target-bound live health evidence; this Composer does not declare an agent probe endpoint.</li>
          </ul>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-border bg-background/70 p-3 text-xs">
              <p className="font-semibold">{defaultProfile.roleRequirements.macHub.label} · integrated status</p>
              <p className="mt-1 text-muted-foreground">The Hub field-status probe is a status surface only. It is not a dedicated Pi agent enrollment, target mapping, or agent receipt.</p>
            </div>
            <div className="rounded-lg border border-border bg-background/70 p-3 text-xs">
              <p className="font-semibold">Sovereign Pi 1 and Pen Testing Pi 2 · local role agents</p>
              <p className="mt-1 text-muted-foreground">Each selected Pi role requires its own local SpiderClaw agent and connection to {SPIDERCLAW_REQUIRED_CONNECTIONS.join(', ')}. The dedicated collector does not replace those role requirements.</p>
            </div>
            <div className="rounded-lg border border-border bg-background/70 p-3 text-xs md:col-span-2">
              <p className="font-semibold">{defaultProfile.roleRequirements.spiderclawPi.label} · additional independent device</p>
              <p className="mt-1 text-muted-foreground">A separate Linux {defaultProfile.roleRequirements.spiderclawPi.architecture} collector agent and enrollment, in addition to selected Pi 1/Pi 2 and Mac Hub + Nucleus roles. Mac mini C2 Edge remains an independent role outside this Composer target selector; none of these devices is substituted for another.</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">This checklist does not prove start-to-finish receipt coverage, signed tracing of every application action, live connections, or effective network enforcement. Compliance mapping and evidence still require separate authorized review.</p>
        </section>
        <fieldset><legend className="text-xs text-muted-foreground mb-2">Deployment targets</legend>
          <div className="flex flex-wrap gap-2">
            {([['cloud', 'Cloud'], ['macHub', 'Mac Hub + Nucleus'], ['sovereignPi1', 'Sovereign Pi 1'], ['pentestPi2', 'Pen Testing Pi 2'], ['spiderclawPi', 'Dedicated SpiderClaw Pi · ARM64 · additional device']] as const).map(([k, label]) => {
              const disabled = k === 'pentestPi2' && !form.targets.sovereignPi1;
              const on = form.targets[k] && !disabled;
              return <label key={k} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm min-h-11 ${on ? 'border-accent bg-secondary' : 'border-border'} ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
                <input type="checkbox" className="size-4 accent-[#b57936]" disabled={disabled} checked={on}
                  onChange={e => setForm(f => ({ ...f, targets: { ...f.targets, [k]: e.target.checked, ...(k === 'sovereignPi1' && !e.target.checked ? { pentestPi2: false } : {}) } }))} data-testid={`toggle-target-${k}`} />{label}</label>;
            })}
          </div>
          {!form.targets.sovereignPi1 && <p className="text-xs text-muted-foreground mt-2">Pi 2 requires its Sovereign Pi 1 partner.</p>}
          <p className="text-xs text-muted-foreground mt-2">Targets start unselected. The dedicated SpiderClaw Pi is a separate additional-device plan; choosing or leaving it unselected does not remove the required SpiderClaw component baseline.</p>
        </fieldset>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {form.targets.macHub && <>
            <Field id="hub-port" label="Hub port" value={form.port} onChange={v => set('port', v)} error={hubFieldError('port')} hint="Integer 1 to 65535." />
            <Field id="hub-model" label="Hub model reference" value={form.modelRef} onChange={v => set('modelRef', v)} error={hubFieldError('model')} hint="Supplied by your operator. Not verified against any runtime." />
            <Field id="hub-interface" label="Network interface (optional)" value={form.networkInterface} onChange={v => set('networkInterface', v)} error={hubFieldError('interface')} />
            <Field id="hub-subnet" label="Network subnet (optional)" value={form.networkSubnet} onChange={v => set('networkSubnet', v)} error={hubFieldError('subnet')} hint="IPv4 CIDR, e.g. 192.168.1.0/24" />
            <Field id="hub-advertise" label="Advertise host (optional)" value={form.advertiseHost} onChange={v => set('advertiseHost', v)} error={hubFieldError('advertise')} hint="DNS hostname only." />
          </>}
          {form.targets.cloud && <Field id="workspace-host" label="Cloud workspace host" value={form.workspaceHost} onChange={v => set('workspaceHost', v)} />}
        </div>
        <p className="rounded-lg border border-border bg-muted/50 p-3 text-xs" data-testid="note-release-gate">Native Mac Hub, Sovereign Pi 1, Pen Testing Pi 2, and dedicated SpiderClaw Pi install commands are withheld. This Composer has no accepted signed release evidence; native readiness remains NOT_RELEASE_READY. Commands appear only after an accepted release and independently verified signed media are supplied by your operator.</p>

        {built.errors.length > 0 && <div role="alert" className="rounded-lg border border-destructive/50 p-4 text-sm space-y-1" data-testid="alert-config-errors">
          <p className="font-medium">The checklist is held until these are fixed:</p>
          <ul className="list-disc pl-5">{built.errors.map(e => <li key={e}>{e}</li>)}</ul></div>}

        <div>
          <p className="text-xs text-muted-foreground mb-2">Offerings you intend to use. Selection does not entitle or deliver anything; it is separate from and cannot disable the required SpiderClaw installation baseline.</p>
          {catalogQ.isLoading ? <div className="h-16 rounded bg-muted animate-pulse motion-reduce:animate-none" role="status" aria-label="Loading catalogue" /> :
            catalogQ.isError || catalog?.status === 'unavailable' ? <div role="alert" className="rounded-lg border border-destructive/50 p-4 text-sm flex flex-wrap items-center gap-3"><AlertTriangle className="size-4 shrink-0" /><span className="min-w-0">{catalog?.status === 'unavailable' ? catalog.reason : (catalogQ.error instanceof Error ? catalogQ.error.message : 'The catalogue could not be loaded.')}</span>
              <button type="button" onClick={() => catalogQ.refetch()} className="inline-flex items-center gap-1 underline min-h-11" data-testid="button-retry-catalog"><RefreshCw className="size-3.5" />Retry</button></div> :
            offerings.length === 0 ? <p className="text-sm text-muted-foreground">The catalogue is empty. See <Link href="/modules" className="underline">Modules</Link>.</p> :
            <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">{offerings.map(o => <label key={o.id} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm min-h-11 cursor-pointer ${selected.includes(o.id) ? 'border-accent bg-secondary' : 'border-border'}`}>
              <input type="checkbox" className="size-4 accent-[#b57936]" checked={selected.includes(o.id)} onChange={() => toggleOffering(o.id)} data-testid={`toggle-offering-${o.id}`} />{o.name}</label>)}</div>}
        </div>
      </section>

      <section aria-labelledby="steps-title">
        <h2 id="steps-title" className="text-xl font-semibold mb-4">Checklist</h2>
        {built.steps.length === 0 && <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground" data-testid="empty-checklist">No checklist yet. Complete the scope and values above.</div>}
        <ol className="space-y-3">
          {built.steps.map((step, i) => {
            const g = guideFor(step); const on = att[step.id] === true;
            const name = step.offeringId ? offerings.find(o => o.id === step.offeringId)?.name : undefined;
            const diag = g?.diagnostic?.(form);
            const installCommand = g?.native ? nativeInstallCommand({ releaseAccepted: false, signedMediaVerified: false }) : null;
            return <li key={step.id} className={`rounded-xl border bg-card p-4 md:p-5 ${on ? 'border-accent' : 'border-border'}`} data-testid={`step-${step.id}`}>
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs text-muted-foreground pt-1 w-6 shrink-0">{String(i + 1).padStart(2, '0')}</span>
                <div className="flex-1 min-w-0">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" className="size-5 mt-0.5 shrink-0 accent-[#b57936]" checked={on} onChange={e => setAtt(a => ({ ...a, [step.id]: e.target.checked }))} data-testid={`check-${step.id}`} />
                    <span className="font-medium text-sm md:text-base min-w-0">{name ? `Review activation boundary for ${name}` : step.title}<span className="block text-[11px] font-normal text-muted-foreground">I attest I did this. Not verified.</span></span>
                  </label>
                  {g && <div className="mt-4 space-y-3 md:pl-8 min-w-0">
                    {g.preconditions && <ul className="list-disc pl-5 text-xs space-y-1" data-testid={`preconditions-${step.id}`}>{g.preconditions.map(p => <li key={p}>{p}</li>)}</ul>}
                    {g.native && !installCommand && <p className="text-xs font-medium flex items-start gap-1.5 rounded-md border border-dashed border-border p-3" data-testid={`withheld-${step.id}`}><Lock className="size-3.5 mt-0.5 shrink-0" />Install command withheld. It appears only after an accepted release with independently verified signed media, supplied by your operator.</p>}
                    {installCommand && <CopyCmd id={step.id} text={installCommand} />}
                    {diag && <div className="space-y-1.5 min-w-0"><p className="text-[11px] text-muted-foreground">{diag.label}</p>
                      {diag.command ? <CopyCmd id={`${step.id}-diagnostic`} text={diag.command} /> : <p className="text-xs flex items-center gap-1.5" data-testid={`blocked-${step.id}`}><Lock className="size-3.5" />Copy locked. Fill in: {diag.missing.join('; ')}.</p>}</div>}
                    <dl className="grid md:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                      <div><dt className="font-mono uppercase tracking-wider text-muted-foreground">Target</dt><dd>{g.target}</dd></div>
                      <div><dt className="font-mono uppercase tracking-wider text-muted-foreground">Expected result</dt><dd>{g.expected}</dd></div>
                      <div><dt className="font-mono uppercase tracking-wider text-muted-foreground">Blocker</dt><dd>{g.blocker}</dd></div>
                      <div><dt className="font-mono uppercase tracking-wider text-muted-foreground">Recovery</dt><dd>{g.recovery}</dd></div>
                    </dl>
                  </div>}
                </div>
              </div>
            </li>;
          })}
        </ol>
        {built.steps.length > 0 && <button type="button" onClick={() => setAtt({})} className="mt-4 text-sm underline min-h-11" data-testid="button-reset-attestations">Clear my attestations</button>}
      </section>
    </main>
  );
}
