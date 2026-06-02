---
name: Screenshot proxy vs dev-domain /api-server rewrite
description: Why frontend API calls "fail" under the app_preview screenshot tool but work for real users in this monorepo
---

# localhost:80 screenshot proxy does NOT rewrite /api-server → /api

In this pnpm monorepo, web artifacts call the api-server via an `API_BASE` that
resolves to `/api-server/api/` in dev and `/api/` in prod. This convention is
identical across every web artifact (atombeam-grid, kojie-talent-scout,
verified-legal-ai) and is the established, correct pattern.

**The trap:** the `screenshot` tool (app_preview) captures via `http://localhost:80/...`.
That localhost:80 workspace proxy routes the api-server at `/api` (per each
artifact.toml `paths = ["/api"]`) but does NOT implement the `/api-server/` →
`/api/` rewrite. So:
- `curl localhost:80/api/legal-verify/...` → 200
- `curl localhost:80/api-server/api/legal-verify/...` → 502
- The real dev-domain (mTLS) proxy AND production DO implement the `/api-server/`
  rewrite, so the same call works for real users.

Result: a page that fetches from `API_BASE` shows "Failed to load" / 502 in the
**screenshot**, even though the backend is healthy (200 on `localhost:8080`) and
the feature works in a real browser.

**Why:** the screenshot proxy and the dev-domain proxy are different layers with
different path maps; only the dev-domain/prod layer knows the `/api-server` slug
prefix.

**How to apply:** Do NOT "fix" this by changing `API_BASE` — that breaks the real
dev-domain and prod convention shared by all artifacts. To verify a frontend→api
feature, trust: (1) backend returns 200 on `localhost:8080/api/...`, (2) the code
uses the same `API_BASE` as other working calls in that file, (3) tsc + tests
pass. The screenshot's API failure is an environment artifact, not a bug. The
shell cannot reach the dev-domain proxy either (mTLS → curl HTTP 000), so
`localhost:8080` is the reliable backend check.
