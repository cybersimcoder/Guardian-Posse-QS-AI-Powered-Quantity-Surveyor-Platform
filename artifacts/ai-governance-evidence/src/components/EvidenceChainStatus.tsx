import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Package,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { getApiBase } from '@/lib/api';

type EvidenceCapture = {
  id: string;
  controlId: string;
  controlTitle: string;
  artifact: string;
  artifactType: string;
  hash: string;
  evccTag: string;
  ts: string;
};

type RegistryControl = {
  id: string;
  title: string;
  status: string;
  gpReceipt?: string;
  poamId?: string;
};

type EvidenceChainStatusProps = {
  automationReceipt?: string | null;
  className?: string;
};

type ChainData = {
  captures: EvidenceCapture[];
  controls: RegistryControl[];
  controlsCovered: number;
  totalControls: number;
};

const emptyData: ChainData = {
  captures: [],
  controls: [],
  controlsCovered: 0,
  totalControls: 110,
};

function short(value?: string | null) {
  return value ? `${value.slice(0, 12)}…` : 'Not linked';
}

export default function EvidenceChainStatus({
  automationReceipt,
  className = '',
}: EvidenceChainStatusProps) {
  const base = getApiBase();
  const [data, setData] = useState<ChainData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [feedResponse, healthResponse, registryResponse] = await Promise.all([
        fetch(`${base}/api/otcomply/intelligence/evidence/feed`, { credentials: 'include' }),
        fetch(`${base}/api/otcomply/intelligence/evidence/health`, { credentials: 'include' }),
        fetch(`${base}/api/otcomply/intelligence/control-registry`, { credentials: 'include' }),
      ]);

      if (!feedResponse.ok || !healthResponse.ok || !registryResponse.ok) {
        throw new Error('One or more evidence-chain sources are unavailable.');
      }

      const [feed, health, registry] = await Promise.all([
        feedResponse.json(),
        healthResponse.json(),
        registryResponse.json(),
      ]);

      setData({
        captures: feed.feed ?? [],
        controls: (registry.families ?? []).flatMap((family: { controls?: RegistryControl[] }) => family.controls ?? []),
        controlsCovered: health.controlsCovered ?? 0,
        totalControls: health.total ?? 110,
      });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Evidence chain unavailable.');
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const latestCapture = data.captures[0];
  const mappedControl = useMemo(
    () => data.controls.find((control) => control.id === latestCapture?.controlId),
    [data.controls, latestCapture?.controlId],
  );

  const reviewComplete = mappedControl?.status === 'MET';

  const stages = [
    {
      label: 'Automation',
      value: automationReceipt ? short(automationReceipt) : 'No automation receipt linked',
      detail: automationReceipt ? 'CRTA event available' : 'Manual evidence may still be captured',
      complete: Boolean(automationReceipt),
      icon: Activity,
    },
    {
      label: 'Evidence artifact',
      value: latestCapture ? latestCapture.controlId : 'No capture available',
      detail: latestCapture ? `${latestCapture.artifactType} · hash ${short(latestCapture.hash)}` : 'Capture evidence to begin the chain',
      complete: Boolean(latestCapture),
      icon: FileCheck2,
    },
    {
      label: 'Control mapping',
      value: mappedControl?.id ?? 'Not linked',
      detail: mappedControl ? `Exact registry match · ${mappedControl.gpReceipt ?? 'receipt pending'}` : 'Requires a canonical CMMC control ID',
      complete: Boolean(mappedControl),
      icon: ShieldCheck,
    },
    {
      label: 'Review decision',
      value: mappedControl?.status ?? 'Not reviewed',
      detail: mappedControl?.poamId
        ? `POA&M ${mappedControl.poamId}`
        : reviewComplete
          ? 'Completion is registry-controlled'
          : 'Evidence does not automatically mark a control MET',
      complete: reviewComplete,
      icon: reviewComplete ? CheckCircle2 : AlertTriangle,
    },
    {
      label: 'Assessment package',
      value: 'Available on demand',
      detail: 'Package is re-derived from current reviewed state',
      complete: Boolean(latestCapture && mappedControl),
      icon: Package,
    },
  ];

  return (
    <section className={`rounded-xl border border-primary/20 bg-card/40 p-4 ${className}`} aria-label="OTComply evidence chain">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold">OTComply Evidence Chain</h2>
            <span className="rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] text-primary">
              evidence ≠ completion
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Automation can collect and seal evidence, but a control is complete only after its mapped evidence is reviewed
            and the authoritative registry records the decision.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-muted-foreground">
            {data.controlsCovered}/{data.totalControls} controls with evidence in 90 days
          </span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded border border-border p-1.5 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            aria-label="Refresh evidence chain"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      ) : (
        <div className="mt-4 grid gap-2 md:grid-cols-5">
          {stages.map((stage, index) => {
            const Icon = stage.icon;
            return (
              <div key={stage.label} className="relative rounded-lg border border-border/60 bg-background/40 p-3">
                {index < stages.length - 1 && (
                  <span className="absolute -right-2 top-6 z-10 hidden text-border md:block">→</span>
                )}
                <div className="flex items-center gap-2">
                  <Icon className={`h-3.5 w-3.5 ${stage.complete ? 'text-emerald-400' : 'text-amber-400'}`} />
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{stage.label}</span>
                </div>
                <p className="mt-2 truncate font-mono text-[11px] text-foreground" title={stage.value}>{stage.value}</p>
                <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{stage.detail}</p>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <Link href="/collect" className="rounded bg-primary px-3 py-1.5 font-semibold text-primary-foreground hover:opacity-90">
          Collect evidence
        </Link>
        <Link href="/registry" className="rounded border border-border px-3 py-1.5 text-muted-foreground hover:text-foreground">
          Review control registry
        </Link>
        <Link href="/evidence-provenance" className="rounded border border-border px-3 py-1.5 text-muted-foreground hover:text-foreground">
          Inspect custody
        </Link>
        <Link href="/packages" className="rounded border border-border px-3 py-1.5 text-muted-foreground hover:text-foreground">
          Build assessment package
        </Link>
      </div>
    </section>
  );
}