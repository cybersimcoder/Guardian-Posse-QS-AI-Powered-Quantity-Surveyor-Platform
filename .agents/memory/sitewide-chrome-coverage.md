---
name: Sitewide chrome coverage across artifacts
description: Where a "truly sitewide" footer/badge must be wired per artifact — public routes do NOT all flow through one layout.
---

When asked to put chrome (footer badge, banner, etc.) on EVERY public route across the
six web artifacts, do NOT assume a single shared layout covers everything. Coverage
differs per artifact and several public routes bypass the main layout:

- **atombeam-grid**: render once in `App.tsx` after `<Router/>` (inside WouterRouter) → covers all routes incl. NotFound. Do NOT put it only in Home.
- **autospec / kojie-tools**: a shared `Layout`/app-level footer wraps the route switch → one placement covers all incl. NotFound.
- **guardian-qs**: AppLayout only wraps authed `/app/*`. Public surfaces bypass it: the anon landing is `PaywallGate` (needs its own badge) and bypass routes `/about /trust /careers /downloads /ai-console` route raw — wrap them in a `PublicShell`.
- **verified-legal-ai**: shared `Footer` only renders on `/`, `/legal`, `/process`. Clerk `SignInPage`/`SignUpPage` (`/sign-in/*?`, `/sign-up/*?`) and NotFound do NOT render Footer — add badge directly to those.
- **kojie-talent-scout**: AppLayout only wraps `/app/*`. Public pages (`Home`, `Jobs` [standalone], `Vertical`, `legal`, `Match`, `Bundle`, `Auth` `/auth`, NotFound) each route directly and need their own footer/badge.

**Why:** A naive "add to the shared layout" left ~half the public routes uncovered and
failed review twice. Auth pages, paywall landings, standalone job boards, and NotFound
are the usual escapees.

**How to apply:** Before claiming sitewide coverage, enumerate the route switch of each
artifact and check which routes render the shared layout vs. route raw. Place a small
shared `SdvosbBadge`-style component per artifact (artifacts don't share a UI lib) and
add it to every non-layout route. Watch for accidentally inserting a footer inside a
list-row sub-component instead of the page root (causes per-row duplication).
