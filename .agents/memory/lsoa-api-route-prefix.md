---
name: LSOA API route prefix
description: Resolve the actual same-origin API prefix rather than assuming an artifact directory determines preview routing.
---

LSOA browser requests and terminal downloads must use the API prefix for the
current serving environment. Never assume an older preview prefix or the API
artifact's directory name determines its current proxy route.

**Why:** Preview routing can change independently of directory names. An
incorrect remembered prefix can return proxy errors or web-app fallback HTML,
silently producing an HTML file instead of an installer.

**How to apply:** Resolve preview paths from current artifact metadata and
verify a known endpoint. Use the application's environment-aware same-origin
API prefix for browser requests and download URLs; do not append `/api` again
when it is already included. Keep terminal commands absolute by prepending
`window.location.origin`.