import { useSyncExternalStore } from 'react';
import { useSessionScope } from '@/lib/cyberSourcesApi';

const EVENT = 'gp-evidence-project-changed';
const key = (scope: string) => `gp-evidence-project:${scope}`;
function read(scope: string): number | null {
  if (scope === 'anonymous') return null;
  try {
    const value = Number(localStorage.getItem(key(scope)));
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  } catch { return null; }
}
function subscribe(update: () => void) {
  window.addEventListener(EVENT, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(EVENT, update);
    window.removeEventListener('storage', update);
  };
}

/** Shared preference, never authorization. Each surface revalidates against its own server list. */
export function useEvidenceProjectScope(
  projects: readonly { id: number }[] | undefined,
  fallback: number | null = null,
) {
  const scope = useSessionScope();
  const stored = useSyncExternalStore(subscribe, () => read(scope), () => null);
  const authorized = (id: number | null) => id !== null && projects?.some(p => p.id === id);
  const projectId = stored !== null ? (authorized(stored) ? stored : null) : authorized(fallback) ? fallback : null;
  const select = (id: number | null) => {
    if (scope === 'anonymous' || (id !== null && !authorized(id))) return;
    try {
      if (id === null) localStorage.removeItem(key(scope));
      else localStorage.setItem(key(scope), String(id));
    } catch { return; }
    window.dispatchEvent(new Event(EVENT));
  };
  return { projectId, select, scope, restoredDenied: stored !== null && !!projects && !authorized(stored) };
}
