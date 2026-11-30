// Disposable browser fixture only. Never imported by documents-main.tsx.
import { createElement, Fragment, useSyncExternalStore, type ReactNode } from "react";
function identity() { return /(?:^|; )fixtureIdentity=([^;]*)/.exec(document.cookie)?.[1] ?? ""; }
function subscribe(fn: () => void) { window.addEventListener("fixture-identity", fn); return () => window.removeEventListener("fixture-identity", fn); }
export function useAuth() {
  const id = useSyncExternalStore(subscribe, identity);
  return { isLoaded: true, isSignedIn: !!id, userId: id || null };
}
export function ClerkProvider({ children }: { children: ReactNode }) { return createElement(Fragment, null, children); }
export function SignIn({ forceRedirectUrl }: { forceRedirectUrl: string }) {
  return createElement("a", { href: forceRedirectUrl, "data-testid": "fixture-sign-in", onClick: () => {
    document.cookie = "fixtureIdentity=owner; path=/";
  } }, "Synthetic sign-in (not Clerk)");
}
export function publishableKeyFromHost(_host: string, key: string) { return key; }
export function useUser() {
  const { userId } = useAuth();
  return { user: { primaryEmailAddress: { emailAddress: `${userId || 'signed-out'}@example.test` } }, isLoaded: true };
}
export function useClerk() {
  return { signOut: async () => { document.cookie = "fixtureIdentity=; Max-Age=0; path=/"; window.dispatchEvent(new Event("fixture-identity")); } };
}
