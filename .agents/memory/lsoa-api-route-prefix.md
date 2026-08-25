---
name: LSOA API route prefix
description: Production and workspace previews use different same-origin API path prefixes for the LSOA product page.
---

LSOA browser requests must use `/api` in production and `/api-server/api` only in the
path-routed development preview. A production custom domain routes `/api-server/api/...`
to the web-app fallback HTML, so installer downloads silently become `<!DOCTYPE html>` files.

**Why:** The API server exposes the installer at `/api/lsoa/install.sh` and
`/api/lsoa/install.ps1` in production, while the Replit workspace proxy uses the
artifact-prefixed development route.

**How to apply:** Use an environment-aware same-origin API prefix for LSOA fetch calls and
terminal-download URLs. The prefix already includes `/api` in production, so append `/lsoa/...`,
never `/api/lsoa/...`. Keep terminal commands absolute by prepending `window.location.origin`.