import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

export function MetricTile({
  label,
  value,
  sublabel,
  icon: Icon,
  accent,
  testId,
}: {
  label: string;
  value: string;
  sublabel?: string;
  icon?: LucideIcon;
  accent?: string;
  testId?: string;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-lg border border-card-border bg-card p-4"
      data-testid={testId}
    >
      <div
        className="absolute inset-x-0 top-0 h-0.5"
        style={{ backgroundColor: accent ? `hsl(${accent})` : 'hsl(var(--border))' }}
      />
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        {Icon && (
          <Icon
            className="h-4 w-4 shrink-0"
            style={{ color: accent ? `hsl(${accent})` : 'hsl(var(--muted-foreground))' }}
          />
        )}
      </div>
      <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
        {value}
      </div>
      {sublabel && (
        <div className="mt-1 text-xs text-muted-foreground">{sublabel}</div>
      )}
    </div>
  );
}

export function SectionLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground',
        className,
      )}
    >
      <span className="h-px w-3 bg-primary/60" />
      {children}
    </div>
  );
}
