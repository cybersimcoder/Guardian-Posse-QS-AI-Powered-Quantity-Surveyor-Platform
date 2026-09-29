---
name: Mac Hub sibling preview environment
description: Why some built Mac Hub web previews fail while other previews stay live.
---

Each Mac Hub sibling `vite preview` process must receive its own `PORT` and
`BASE_PATH`. Some sibling Vite configs require both values and fail before
listening; other configs provide defaults, so a missing value causes a partial
web-surface failure rather than an all-or-nothing outage.

**Why:** On a physical Mac, five built sibling sites failed before Vite was
ready while two stayed live. Their dependency imports resolved; the installed
startup script passed `PORT` but not `BASE_PATH` on the serve line. Passing
both to each process restored the listeners and a fresh receipt marked the
required web surfaces READY.

**How to apply:** Diagnose the installed Mac startup script, not just the
newer workspace copy. Check build presence, Vite readiness, and strict versus
fallback config behavior before editing. Preserve all required web checks,
reload only after syntax validation, and use live HTTP plus a fresh receipt
to determine readiness.