---
name: PostHog + Clerk cross-artifact analytics
description: PostHog analytics infrastructure installed across all 5 artifacts; Clerk SSO added to atombeam-grid. Graceful no-op when VITE_POSTHOG_KEY absent.
---

# Cross-Artifact Analytics + SSO

## PostHog
- `posthog-js` installed in all 5 artifacts (verified-legal-ai, atombeam-grid, guardian-qs, kojie-talent-scout, kojie-tools)
- Each artifact has `src/lib/analytics.ts` with: `initPostHog()`, `identifyUser()`, `resetUser()`, `trackEvent()`
- `initPostHog()` called in each artifact's `main.tsx` (or App.tsx for atombeam-grid)
- Gracefully no-ops when `VITE_POSTHOG_KEY` is absent
- `VITE_POSTHOG_HOST` defaults to `https://us.i.posthog.com`

**To activate PostHog:**
1. Sign up at posthog.com (free tier)
2. Create a project, get the API key
3. Add `VITE_POSTHOG_KEY=phc_xxx` as a Replit Secret (shared across all artifacts)

## Clerk SSO (atombeam-grid)
- `@clerk/react` installed in atombeam-grid and kojie-tools
- atombeam-grid App.tsx: `ClerkProvider` wraps everything (conditional on key existing)
- `PostHogIdentifier` component inside ClerkProvider links Clerk userId to PostHog on sign-in
- `proxyUrl={import.meta.env.VITE_CLERK_PROXY_URL}` passed (undefined = direct Clerk API in dev)
- Other apps (guardian-qs, kojie-talent-scout): custom auth remains; PostHog tracks anonymously

**Why:** Domain-scoped Clerk session cookie means signing into any app makes the session available everywhere. PostHog cookie (`ph_distinct_id`) is similarly domain-scoped — same user tracked across all apps automatically.

## Identity Linking Pattern
```tsx
function PostHogIdentifier() {
  const { user, isSignedIn } = useUser();
  useEffect(() => {
    if (isSignedIn && user) {
      identifyUser(user.id, { email, name, app: "appname" });
    }
  }, [isSignedIn, user]);
  return null;
}
```
Place inside `<ClerkProvider>`, outside `<Router>`.
