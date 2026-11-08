---
name: Cross-artifact navigation links (kojie.works monorepo)
description: How to link from one web artifact to a sibling artifact without breaking the wouter base path
---

# Linking between sibling web artifacts

Development-plugin assets need both artifact-prefixed browser URLs and matching
middleware routing; changing only the injected HTML can turn a root-path 502
into a scoped 404.

**Why:** The development banner injected a root-level script outside the evidence
artifact's proxy path, while its own middleware matched only the unprefixed URL.
A visually working sign-in page still logged a resource error.

**How to apply:** Check actual network responses, not just a screenshot or an
HTTP 200 that may contain the SPA fallback. Preserve the development tool while
adapting both sides of its path contract when the app is mounted below root.

Navigation regressions must validate cross-app destinations against the owning
app's actual route declarations, not just assert that an expected URL string
appears in the source.

**Why:** A previous navigation contract preserved nonexistent setup aliases and
passed while both installation links were broken for the operator.

**How to apply:** Check featured, desktop and mobile entries together; retain
the destination's authentication and readiness boundaries. An API namespace is
not evidence of a browser route.

Native Grid-to-QS handoffs require an explicitly selected QS origin, including its actual port. A Grid frontend origin or API port is not the QS frontend address.

**Why:** Native Hub frontends can run on separate ports, with operator-overridden QS ports. Root-relative Grid-to-QS links can silently open the wrong app even though the same links work under the hosted path proxy.

**How to apply:** Keep hosted cross-app links root-relative. In explicit local-Hub mode, require a validated HTTP(S) origin before enabling QS handoffs; retain Grid tools when it is missing. Treat a saved address as a navigation preference, never discovered host identity, authenticated enrollment, or command authority.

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

# Root-mounted Guardian QS is not a prefixed sibling

Native Apps availability must be checked independently of the primary Hub page.
Keep fixed-port links and listeners aligned; preserve loopback/gateway exposure
rather than treating LAN navigation support as permission to expose services.

**Why:** The operator reported that the main page loaded while every Apps
destination failed. A successful primary-page check cannot establish sibling
service availability, and `localhost` refers to the browser's computer.

**How to apply:** Check each configured listener and the browser destination
separately. Support Mac Bonjour navigation without treating its name as trusted
identity. Keep actual installed-target failures unresolved until observed there.

Guardian QS is mounted at `/`, not `/guardian-qs/`. From another artifact, use
the canonical root route for its pages. A legacy `/guardian-qs/...` link may
appear to enter the correct app but can fall through to its 404 after sign-in:
normalizing a path in the outer router does not normalize the location used by
the inner Wouter route table.

**Why:** the SovereignPi demo menu pointed to a legacy prefixed alias while the
page route was registered at the root; the outer app selected its gated router
but the inner router still matched the prefixed path.

**How to apply:** navigate cross-artifact with a full browser navigation to the
canonical root path, and keep old prefixed URLs redirected before gated route
matching. Do not treat a sign-in screen on a deep link as proof that its
post-auth route matches.

# Screenshotting min-h-screen hero pages

The atombeam-grid Home hero is vertically centered in a `min-h-screen`
container, so increasing the screenshot viewport height just grows the hero and
pushes lower sections to stay right at the bottom edge — you cannot capture
mid/lower-page sections with the app_preview screenshot tool (no scroll offset).
Verify lower-page components via tsc + console (no React errors) + logic review
instead of expecting a screenshot to reach them.
