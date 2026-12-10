import { useSyncExternalStore } from 'react';

type ClerkWindow = Window & { Clerk?: { user?: { id?: string }; session?: { id?: string } } };

function hash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return `${value.length}:${h >>> 0}`;
}

/** Cache partition only. The server, not decoded browser data, authenticates the request. */
export function ownerSessionSnapshot() {
  if (typeof window === 'undefined') return 'unavailable';
  let token: string | null = null;
  try { token = window.localStorage.getItem('gp_token'); } catch { /* fail closed below */ }
  const clerk = (window as ClerkWindow).Clerk;
  const subject = clerk?.user?.id ?? '';
  const session = clerk?.session?.id ?? '';
  const cookies = document.cookie.split(';').map(part => part.trim());
  const clerkCookies = cookies.filter(part => /^(?:__session|__clerk|__client_uat|__clerk_db_jwt)=/.test(part)).sort().join(';');
  // Prefer the active Clerk identity over a potentially stale stored platform token.
  if (subject && session) return `clerk:${hash(`${subject}:${session}:${clerkCookies}`)}`;
  if (clerkCookies) return `clerk-cookie:${hash(clerkCookies)}`;
  if (token) return `platform:${hash(token)}`;
  return 'unavailable';
}

function subscribe(callback: () => void) {
  const timer = window.setInterval(callback, 250);
  window.addEventListener('focus', callback);
  window.addEventListener('storage', callback);
  document.addEventListener('visibilitychange', callback);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', callback);
    window.removeEventListener('storage', callback);
    document.removeEventListener('visibilitychange', callback);
  };
}

export function useOwnerSessionScope() {
  return useSyncExternalStore(subscribe, ownerSessionSnapshot, () => 'unavailable');
}