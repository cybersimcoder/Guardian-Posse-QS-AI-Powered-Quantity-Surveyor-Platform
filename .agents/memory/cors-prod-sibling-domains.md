---
name: CORS allowlist must cover every live deployment domain
description: api-server CORS rejected sibling prod domains; only the canonical host was whitelisted
---

The api-server enforces TWO layers on cookie-auth routes (`/api/legal-verify`, `/api/mps`):
1. A global `cors()` middleware with an `ALLOWED_ORIGINS` regex allowlist.
2. `mpsSameOriginGuard` — passes only when `Origin` host === request `Host` (or no Origin header, i.e. server-to-server/curl).

The deployment is reachable on MANY domains (getDeploymentInfo → primaryUrl + additionalUrls): kojieai.com (primary), kojie.works, kojak.works, guardianposse.com, *.replit.app. The frontend fetches `/api/...` same-origin, so a user on kojieai.com sends `Origin: https://kojieai.com`. If a live domain is missing from `ALLOWED_ORIGINS`, the CORS layer returns **HTTP 500 "CORS: origin ... not allowed"** and the browser fetch fails — symptom was "Failed to load the gate contract" on the published Verified Legal AI Process page.

**Why:** A client-side canonical-host redirect (→ kojie.works) does NOT save you — React fires the API call before the redirect completes, on the non-canonical host.

**How to apply:** Whenever a new custom domain is added to the deployment, add it to `ALLOWED_ORIGINS` in `artifacts/api-server/src/app.ts`. The same-origin guard then passes automatically because Origin host == Host. Verify with curl using **matching** `-H "Host: <domain>" -H "Origin: https://<domain>"` (mismatched Host/Origin gives a misleading 403 cross_origin_forbidden from the guard, NOT a CORS error). Code changes only reach production after a re-publish.
