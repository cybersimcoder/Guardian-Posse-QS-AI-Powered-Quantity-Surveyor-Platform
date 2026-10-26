import { VERTICALS } from '@/lib/verticals';
import { useActiveVertical } from '@/hooks/use-active-vertical';

export function VerticalSwitcher({ compact = false }: { compact?: boolean }) {
  const { verticalId, setVertical } = useActiveVertical();
  return (
    <div className={`flex flex-wrap gap-2 ${compact ? '' : 'justify-center'}`}>
      {VERTICALS.map(v => (
        <button
          key={v.id}
          onClick={() => setVertical(v.id)}
          className={`px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider border transition-colors ${
            verticalId === v.id
              ? 'bg-primary/15 border-primary text-primary'
              : 'bg-card/40 border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'
          }`}
          data-testid={`vertical-switcher-${v.id}`}
        >
          {v.shortName}
        </button>
      ))}
    </div>
  );
}
