import { cn } from '@/lib/utils';
import { healthLabel, riskLabel, HEALTH_HSL, RISK_HSL } from '@/lib/fpe-format';
import { AlertTriangle, ShieldAlert, TriangleAlert } from 'lucide-react';

export function HealthBadge({
  status,
  className,
}: {
  status?: string | null;
  className?: string;
}) {
  const hsl = HEALTH_HSL[status ?? ''] ?? '215 14% 45%';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide',
        className,
      )}
      style={{
        color: `hsl(${hsl})`,
        borderColor: `hsl(${hsl} / 0.35)`,
        backgroundColor: `hsl(${hsl} / 0.1)`,
      }}
      data-testid={`badge-health-${status ?? 'unknown'}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: `hsl(${hsl})` }}
      />
      {healthLabel(status)}
    </span>
  );
}

export function RiskBadge({
  level,
  className,
}: {
  level?: string | null;
  className?: string;
}) {
  const hsl = RISK_HSL[level ?? ''] ?? '215 14% 45%';
  const Icon = level === 'critical' ? ShieldAlert : level === 'high' ? TriangleAlert : AlertTriangle;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide',
        className,
      )}
      style={{
        color: `hsl(${hsl})`,
        borderColor: `hsl(${hsl} / 0.35)`,
        backgroundColor: `hsl(${hsl} / 0.1)`,
      }}
      data-testid={`badge-risk-${level ?? 'unrated'}`}
    >
      {(level === 'high' || level === 'critical') && <Icon className="h-3 w-3" />}
      {riskLabel(level)}
    </span>
  );
}

export function CriticalMarker({ isCritical }: { isCritical?: boolean }) {
  if (!isCritical) return <span className="text-muted-foreground/50">—</span>;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-sm border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-destructive"
      data-testid="marker-critical"
    >
      Critical
    </span>
  );
}

/** Inline badge for use inside table rows and lists — alias for CriticalMarker when isCritical=true */
export function CriticalBadge({ className }: { className?: string } = {}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-sm border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-destructive',
        className,
      )}
      data-testid="badge-critical"
    >
      CRIT
    </span>
  );
}

export function IndexPill({
  value,
  label,
}: {
  value?: number | null;
  label: string;
}) {
  const tone =
    value === null || value === undefined
      ? 'watch'
      : value >= 1.0
        ? 'good'
        : value >= 0.92
          ? 'watch'
          : 'bad';
  const hsl = tone === 'good' ? HEALTH_HSL.green : tone === 'watch' ? HEALTH_HSL.yellow : HEALTH_HSL.red;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span
        className="font-mono text-lg font-bold tabular-nums"
        style={{ color: `hsl(${hsl})` }}
        data-testid={`text-index-${label.toLowerCase()}`}
      >
        {value === null || value === undefined ? '—' : value.toFixed(2)}
      </span>
    </div>
  );
}
