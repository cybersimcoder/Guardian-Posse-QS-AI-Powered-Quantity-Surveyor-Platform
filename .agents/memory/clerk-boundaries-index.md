---
name: Clerk trust and runtime boundaries
description: Topic pointers for live MFA, browser telemetry, preview proxy isolation, API-session identity and React coupling.
---

- [Live MFA admin gate](clerk-mfa-admin-gate.md) — verify MFA state per request; do not assume all admin routes have the same gate.
- [Browser telemetry access](clerk-browser-telemetry-access.md) — use verified Clerk sessions, not a client-supplied user ID.
- [Preview proxy isolation](clerk-preview-proxy-isolation.md) — distinguish development loading from production proxy routing.
- [API-session identity](clerk-api-session-identity.md) — retain the verified subject during session exchange.
- [React runtime coupling](clerk-react-runtime-coupling.md) — shared React patch requirements can tighten with Clerk SDK updates.
- [Synthetic Clerk trial identities](clerk-synthetic-trial-identities.md) — reserved example.com addresses work for rehearsal; .invalid addresses may fail provider validation.
