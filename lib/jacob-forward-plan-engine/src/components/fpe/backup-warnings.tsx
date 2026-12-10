/** Server-supplied source limits remain visible beside imported backup patterns. */
export function BackupWarnings({ pattern }: { pattern: unknown }) {
  if (!pattern || typeof pattern !== 'object' || !('source_warnings' in pattern)) return null;
  const warnings = pattern.source_warnings;
  if (!Array.isArray(warnings)) return null;
  const notes = warnings.filter((value): value is string => typeof value === 'string');
  if (!notes.length) return null;
  return (
    <details className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs" data-testid="cobra-backup-warnings" onClick={e => e.stopPropagation()}>
      <summary className="cursor-pointer font-semibold text-amber-400">Cobra backup — source limits and import notes</summary>
      <ul className="mt-2 space-y-2 text-muted-foreground">
        {notes.map((note, index) => <li key={index} className="break-all">{note}</li>)}
      </ul>
    </details>
  );
}
