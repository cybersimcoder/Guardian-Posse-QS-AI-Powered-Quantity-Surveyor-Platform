import React from 'react';
import { Check, Lock, Plus, RotateCw } from 'lucide-react';

export type DeploymentPreset = {
  id: string; name: string; description: string;
  products: readonly string[]; targets: readonly string[];
  optionalProducts: readonly string[]; optionalTargets: readonly string[];
};
export type DeploymentProfileValue = { profileId: string; products: string[]; targets: string[] };

type Props = {
  presets: readonly DeploymentPreset[];
  productNames: Record<string, string>;
  targetNames: Record<string, string>;
  value: DeploymentProfileValue | null;
  onChange: (v: DeploymentProfileValue) => void;
  disabled: boolean; loading: boolean; error: string;
  onRetry: () => void; onSave: () => void; busy: boolean; dirty: boolean;
};

const FOREST = '#13302b';
const GOLD = '#c9a24a';
const baseline = (p: DeploymentPreset): DeploymentProfileValue => ({ profileId: p.id, products: [...p.products], targets: [...p.targets] });

export function DeploymentProfileEditor(props: Props) {
  const { presets, productNames, targetNames, value, onChange, disabled, loading, error, onRetry, onSave, busy, dirty } = props;
  const preset = presets.find(p => p.id === value?.profileId) ?? null;

  const shell = 'overflow-hidden rounded-2xl border bg-card';
  if (loading) return <section className={shell} aria-busy="true" aria-label="Loading deployment profiles" data-testid="profile-editor-loading">
    <div className="h-20 animate-pulse" style={{ background: FOREST }} />
    <div className="grid gap-3 p-5 sm:grid-cols-2">{[0, 1, 2, 3].map(i => <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />)}</div>
  </section>;
  if (error) return <section className={shell + ' p-6'} data-testid="profile-editor-error">
    <p className="font-mono text-[11px] uppercase tracking-[.2em] text-destructive">Profiles unavailable</p>
    <p role="alert" className="mt-2 text-sm">{error}</p>
    <button type="button" onClick={onRetry} data-testid="button-retry-profiles" className="mt-4 inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm"><RotateCw className="h-3.5 w-3.5" />Retry</button>
  </section>;
  if (!presets.length) return <section className={shell + ' border-dashed p-6 text-center'} data-testid="profile-editor-empty">
    <p className="font-mono text-[11px] uppercase tracking-[.2em] text-muted-foreground">No deployment profiles</p>
    <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">The service has not published any deployment profiles for this workspace.</p>
  </section>;

  const lock = disabled || busy;
  const toggle = (kind: 'products' | 'targets', id: string) => {
    if (!value || lock) return;
    const cur = value[kind];
    onChange({ ...value, [kind]: cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id] });
  };

  const Group = ({ kind, title, required, optional, names }: { kind: 'products' | 'targets'; title: string; required: readonly string[]; optional: readonly string[]; names: Record<string, string> }) =>
    <fieldset className="min-w-0" data-testid={`group-${kind}`}>
      <legend className="mb-2 font-mono text-[11px] uppercase tracking-[.18em] text-muted-foreground">{title}</legend>
      <ul className="flex flex-wrap gap-2">
        {required.map(id => <li key={id} data-testid={`required-${kind}-${id}`} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#f3efe2]" style={{ background: FOREST }}>
          <Lock className="h-3 w-3" style={{ color: GOLD }} aria-hidden />{names[id] ?? id}<span className="sr-only">(required)</span></li>)}
        {optional.map(id => { const on = !!value?.[kind].includes(id); return <li key={id}>
          <button type="button" aria-pressed={on} disabled={lock} onClick={() => toggle(kind, id)} data-testid={`toggle-${kind}-${id}`}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
            style={on ? { borderColor: GOLD, background: `${GOLD}22` } : { borderStyle: 'dashed' }}>
            {on ? <Check className="h-3 w-3" style={{ color: '#8a6a1f' }} /> : <Plus className="h-3 w-3 opacity-60" />}{names[id] ?? id}<span className="opacity-60">optional</span></button></li>; })}
      </ul>
      {!required.length && !optional.length && <p className="text-xs text-muted-foreground">None for this profile.</p>}
    </fieldset>;

  return <section className={shell} data-testid="profile-editor">
    <header className="relative px-5 py-5 text-[#f3efe2] sm:px-6" style={{ background: `linear-gradient(120deg, ${FOREST}, #1d4a40)` }}>
      <p className="font-mono text-[11px] uppercase tracking-[.22em]" style={{ color: GOLD }}>Deployment profile</p>
      <h2 className="mt-1 text-xl font-semibold tracking-tight">Deploy exactly what this customer needs</h2>
      <p className="mt-1 max-w-xl text-sm opacity-80">Choose a scale, from a quiet home appliance to a Nucleus data center. Locked items are the required baseline.</p>
    </header>

    <div role="group" aria-label="Deployment profiles" className="grid gap-px bg-border sm:grid-cols-2">
      {presets.map((p, i) => { const on = preset?.id === p.id; return <button key={p.id} type="button" aria-pressed={on} disabled={lock}
        onClick={() => !on && onChange(baseline(p))} data-testid={`button-profile-${p.id}`}
        className="relative bg-card p-4 text-left transition-colors hover:bg-secondary/40 disabled:cursor-not-allowed disabled:opacity-60" style={on ? { background: `${GOLD}14` } : undefined}>
        <span className="absolute inset-x-0 top-0 h-0.5 transition-opacity" style={{ background: GOLD, opacity: on ? 1 : 0 }} />
        <span className="flex items-baseline justify-between gap-2"><strong className="text-sm">{p.name}</strong><span className="font-mono text-[10px] text-muted-foreground">{String(i + 1).padStart(2, '0')}</span></span>
        <span className="mt-1 block text-xs text-muted-foreground">{p.description}</span>
        <span className="mt-2 block font-mono text-[10px] text-muted-foreground">{p.products.length} req. products / {p.targets.length} req. targets</span>
      </button>; })}
    </div>
    <p className="px-5 pt-4 text-xs text-muted-foreground">SpiderClaw is a required baseline service. A dedicated collector is separate hardware and is not required by these profiles.</p>
    {!preset && <p className="p-5 text-sm text-muted-foreground">Choose a profile to see its product and hardware requirements.</p>}

    {preset && value && <div className="space-y-5 p-5 sm:p-6">
      <Group kind="products" title="Products" required={preset.products} optional={preset.optionalProducts} names={productNames} />
      <Group kind="targets" title="Targets" required={preset.targets} optional={preset.optionalTargets} names={targetNames} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-xs text-muted-foreground" data-testid="status-profile-dirty" role="status">{busy ? 'Saving profile' : dirty ? 'Unsaved changes. Saving requires a new launch approval.' : 'Profile matches the saved configuration.'}</p>
        <div className="flex gap-2">
          <button type="button" disabled={lock} onClick={() => onChange(baseline(preset))} data-testid="button-profile-reset" className="rounded-md border px-3 py-2 text-sm disabled:opacity-50">Reset to baseline</button>
          <button type="button" disabled={lock || !dirty} onClick={onSave} data-testid="button-profile-save" className="rounded-md px-4 py-2 text-sm font-semibold text-[#f3efe2] disabled:opacity-40" style={{ background: FOREST }}>{busy ? 'Saving' : 'Save profile'}</button>
        </div>
      </div>
    </div>}
  </section>;
}
