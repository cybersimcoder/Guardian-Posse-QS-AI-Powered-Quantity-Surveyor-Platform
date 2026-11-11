import { useCallback, useSyncExternalStore } from 'react';
import { VERTICALS, getVertical, type Vertical } from '@/lib/verticals';

const DEFAULT_ID = 'grid';
const PARAM = 'v';

function isValid(id: string | null | undefined): id is string {
  return !!id && VERTICALS.some(v => v.id === id);
}

function readUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_ID;
  const url = new URL(window.location.href);
  const q = url.searchParams.get(PARAM);
  if (isValid(q)) return q;
  // Back-compat: also accept legacy #v=... hash form.
  const m = url.hash.match(/(?:^|[#&])v=([a-z_]+)/i);
  if (m && isValid(m[1])) return m[1];
  return DEFAULT_ID;
}

function writeUrl(id: string) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.set(PARAM, id);
  // Strip legacy hash form (#v=... or #section&v=...) so it can't override.
  if (/[#&]v=/i.test(url.hash)) {
    url.hash = url.hash
      .replace(/[#&]v=[a-z_]+/gi, (m) => (m.startsWith('#') ? '#' : ''))
      .replace(/^#&/, '#');
    if (url.hash === '#') url.hash = '';
  }
  history.replaceState(null, '', url.toString());
}

let currentId: string = typeof window === 'undefined' ? DEFAULT_ID : readUrl();
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

function getSnapshot(): string {
  return currentId;
}

function getServerSnapshot(): string {
  return DEFAULT_ID;
}

if (typeof window !== 'undefined') {
  const sync = () => {
    const next = readUrl();
    if (next !== currentId) { currentId = next; emit(); }
  };
  window.addEventListener('hashchange', sync);
  window.addEventListener('popstate', sync);
}

export function useActiveVertical(): { vertical: Vertical; setVertical: (id: string) => void; verticalId: string } {
  const verticalId = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setVertical = useCallback((id: string) => {
    if (!isValid(id)) return;
    if (id === currentId) return;
    writeUrl(id);
    currentId = id;
    emit();
  }, []);

  return { vertical: getVertical(verticalId), setVertical, verticalId };
}
