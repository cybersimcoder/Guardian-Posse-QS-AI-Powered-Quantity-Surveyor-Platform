---
name: Mac Hub TypeScript reference outputs
description: Distinguish stale referenced declarations from a failed local source edit.
---

When a Mac Hub API typecheck reports many TS6305 errors, check its referenced
library declaration builds before attributing the failure to a source patch.
Building those references with TypeScript build mode and then rerunning the
full API typecheck is preferable to accepting only a syntax check.

**Why:** An older Mac source tree reported hundreds of TS6305 errors after a
narrow API middleware edit. Building its referenced declarations allowed the
unchanged full API typecheck to pass; the initial failure was not evidence
against the middleware edit.

**How to apply:** Use the Hub service's known-working Node/pnpm PATH, build
only the referenced TypeScript libraries, and rerun the existing API
typecheck. Do not infer runtime or installation readiness from typecheck
alone.