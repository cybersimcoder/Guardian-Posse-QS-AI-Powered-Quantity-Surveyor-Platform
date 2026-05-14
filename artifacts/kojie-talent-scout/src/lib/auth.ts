import { useEffect, useState } from "react";

const TOKEN_KEY = "kojie_ts_token";
const EMAIL_KEY = "kojie_ts_email";
const ADMIN_KEY = "kojie_ts_is_admin";

export type Session = { token: string; email: string; isAdmin: boolean } | null;

const listeners = new Set<() => void>();
function emit() { listeners.forEach((fn) => fn()); }

export function getSession(): Session {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem(TOKEN_KEY);
  const email = localStorage.getItem(EMAIL_KEY);
  const isAdmin = localStorage.getItem(ADMIN_KEY) === "1";
  if (!token || !email) return null;
  return { token, email, isAdmin };
}

export function setSession(s: { token: string; email: string; isAdmin: boolean }) {
  localStorage.setItem(TOKEN_KEY, s.token);
  localStorage.setItem(EMAIL_KEY, s.email);
  localStorage.setItem(ADMIN_KEY, s.isAdmin ? "1" : "0");
  emit();
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
  localStorage.removeItem(ADMIN_KEY);
  emit();
}

export function useSession(): Session {
  const [session, setSessionState] = useState<Session>(() => getSession());
  useEffect(() => {
    const update = () => setSessionState(getSession());
    listeners.add(update);
    const onStorage = (e: StorageEvent) => {
      if (e.key === TOKEN_KEY || e.key === EMAIL_KEY || e.key === ADMIN_KEY) update();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(update);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return session;
}

export function authHeaders(): Record<string, string> {
  const s = getSession();
  return s ? { Authorization: `Bearer ${s.token}` } : {};
}
