---
name: Screenshot proxy vs /api-server routing for api-server calls
description: Why frontend api-server calls "fail" (502) under screenshots and at the dev-domain root, but work in prod and through the vite proxy
---

# /api-server is a vite-dev-proxy prefix, NOT a top-level artifact path

In this pnpm monorepo, web artifacts call the api-server via an `API_BASE` that
resolves to `/api-server/api/` in **dev** and `/api/` in **prod**. This convention
is identical across every web artifact (kojie-tools, atombeam-grid,
kojie-talent-scout, verified-legal-ai) and is the established, correct pattern.

The api-server artifact's real `previewPath` is **`/api`** (see
`artifacts/api-server/.replit-artifact/artifact.toml`, `paths = ["/api", ...]`,
`localPort = 8080`). There is **no** artifact registered at `/api-server`. The
`/api-server` prefix only exists as a **vite dev-server proxy rule** inside each
web artifact's `vite.config.ts` (`"/api-server/api"` → `http://localhost:8080`,
rewrite strips `/api-server`).

## What actually resolves (verified by curl on the real dev-domain)
- `localhost:8080/api/rp/docs` → 200 (server healthy; reliable backend check)
- `https://<dev-domain>/api/rp/docs` → 200 (api-server previewPath `/api`)
- `https://<dev-domain>/kojie-tools/api-server/api/rp/docs` → 200 (request transits
  the kojie-tools vite server, whose proxy handles the `/api-server` prefix)
- `https://<dev-domain>/api-server/api/rp/docs` → **502** (root `/api-server` maps
  to no artifact; the dev-domain proxy does NOT rewrite it)

The browser builds the URL as `${window.location.origin}/api-server/api/...`, which
is **root-relative** (origin has no base path). So in the dev workspace preview /
screenshot it can hit the root `/api-server` → 502. In **prod** the `API_BASE`
PROD branch uses `/api`, which routes straight to the api-server → 200. So
production is unaffected; the engine/page deliverables that are client-side work
regardless of corpus reachability.

**Correction to earlier note:** the shell CAN reach the dev-domain proxy (returns
real 200/502, not mTLS HTTP 000). And the dev-domain does NOT implement an
`/api-server`→`/api` rewrite at the root — only the per-artifact vite proxy does,
and only when the request is nested under that artifact's base path.

## How to apply
- Do NOT "fix" the 502 by prepending `BASE_URL` or changing `API_BASE`. In prod
  that yields `/<artifact>/api/...` (e.g. `/kojie-tools/api/...`), which the
  api-server (previewPath `/api`) does NOT serve → it would break the deployed app.
- To verify a frontend→api feature: (1) `localhost:8080/api/...` → 200,
  (2) `https://<dev-domain>/api/...` → 200 (prod path), (3) the code uses the same
  `API_BASE` as other working calls, (4) tsc + build pass. A 502 banner in the
  app_preview screenshot or at the dev-domain root `/api-server/...` is a routing
  artifact, not a backend bug.
