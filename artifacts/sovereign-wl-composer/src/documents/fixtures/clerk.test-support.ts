// Disposable browser fixture only. Never imported by documents-main.tsx.
export function useUser() {
  return { user: { primaryEmailAddress: { emailAddress: document.cookie.includes("fixtureIdentity=reader")
    ? "reader@example.test" : "owner@example.test" } }, isLoaded: true };
}
export function useClerk() {
  return { signOut: async () => { document.cookie = "fixtureIdentity=; Max-Age=0; path=/"; window.location.reload(); } };
}
