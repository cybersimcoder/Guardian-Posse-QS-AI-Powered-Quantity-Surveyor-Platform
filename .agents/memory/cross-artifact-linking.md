---
name: Cross-artifact navigation links (kojie.works monorepo)
description: How to link from one web artifact to a sibling artifact without breaking the wouter base path
---

# Linking between sibling web artifacts

Each web artifact in this monorepo is path-routed (artifact.toml `router = "path"`,
`previewPath`/`BASE_PATH` like `/atombeam-grid/`, `/verified-legal-ai/`). The
React apps mount wouter with `base={import.meta.env.BASE_URL}`, so a wouter
`<Link href="/foo">` is **base-prefixed** to `/atombeam-grid/foo` — correct for
intra-app routes, wrong for cross-artifact links.

**Rule:** to link from one artifact to a *sibling* artifact, use a plain
root-relative `<a href="/verified-legal-ai/">` (and deep links like
`/verified-legal-ai/process`). Do NOT use wouter `<Link>` for cross-artifact
targets. Preserve the sibling artifact's registered trailing slash on its root
path: `/guardian-crm/` is valid while `/guardian-crm` returns 404 through the
path router. Deep links may omit a final slash when the target SPA route accepts
that form.

**Why:** plain `<a>` does a full browser navigation (not intercepted by wouter)
and root-relative paths resolve on the same origin in both dev (the dev-domain
proxy serves every artifact's `paths` under one origin) and prod (path routing
under kojie.works). Hardcoding `https://kojie.works/...` is unnecessary and
origin-brittle.

**How to apply:** existing in-artifact ecosystem links to whole sites still use
full external URLs (e.g. `https://energration.com`), but for a specific sibling
artifact use the root-relative path. Public destinations must be un-gated routes
(e.g. verified-legal-ai's `/process` is public, no Clerk gate).

# Screenshotting min-h-screen hero pages

The atombeam-grid Home hero is vertically centered in a `min-h-screen`
container, so increasing the screenshot viewport height just grows the hero and
pushes lower sections to stay right at the bottom edge — you cannot capture
mid/lower-page sections with the app_preview screenshot tool (no scroll offset).
Verify lower-page components via tsc + console (no React errors) + logic review
instead of expecting a screenshot to reach them.
