import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from '@/components/ui/empty';
import { AlertOctagon, RadioTower, type LucideIcon } from 'lucide-react';

export function TableSkeleton({ rows = 8, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-1.5" data-testid="skeleton-table">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-3 w-3/4" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="grid gap-2 rounded-md border border-card-border bg-card/60 p-3"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}
        >
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="h-4 w-full" style={{ opacity: 1 - r * 0.03 }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="skeleton-cards">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-lg border border-card-border bg-card p-4">
          <Skeleton className="mb-3 h-3 w-16" />
          <Skeleton className="h-7 w-20" />
        </div>
      ))}
    </div>
  );
}

export function FpeEmptyState({
  icon: Icon = RadioTower,
  title,
  description,
  actionLabel,
  onAction,
  testId,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  testId?: string;
}) {
  return (
    <Empty className="border border-dashed border-card-border bg-card/40 py-16" data-testid={testId}>
      <EmptyHeader>
        <EmptyMedia variant="icon" className="bg-primary/10 text-primary">
          <Icon />
        </EmptyMedia>
        <EmptyTitle className="font-mono">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {actionLabel && onAction && (
        <Button onClick={onAction} data-testid="button-empty-action">
          {actionLabel}
        </Button>
      )}
    </Empty>
  );
}

export function FpeErrorState({
  title = 'Data feed interrupted',
  description = 'The platform could not reach the controls server. Retry the request.',
  onRetry,
  testId,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  testId?: string;
}) {
  return (
    <Empty className="border border-destructive/30 bg-destructive/5 py-16" data-testid={testId}>
      <EmptyHeader>
        <EmptyMedia variant="icon" className="bg-destructive/15 text-destructive">
          <AlertOctagon />
        </EmptyMedia>
        <EmptyTitle className="font-mono text-destructive">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} data-testid="button-retry">
          Retry
        </Button>
      )}
    </Empty>
  );
}
