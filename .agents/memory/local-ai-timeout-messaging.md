---
name: Local-model AI timeout messaging
description: Two durable lessons for any route that maps a fetch-timeout exception to an HTTP timeout response, plus how to keep a long local-model wait from looking frozen.
---

An abort-driven timeout helper's error text is an implementation detail, not
a stable API — a route's string match for detecting "this was a timeout"
must match the exact wording the helper throws (e.g. "timed out" vs
"timeout"), or real timeouts silently fall through to a generic 500 instead
of a proper 504.

**Why:** discovered because a route matched `"timeout"` but the helper threw
`"...timed out after Xs"` — every real timeout returned a bare 500. Only
caught by a test that forced a real abort (via a configurable timeout
override), not by reading the code.

**How to apply:** when adding timeout detection around any abort-based fetch
wrapper, either grep the exact throw message first, or make the timeout
budget configurable via env var so tests can force a real abort in
milliseconds instead of waiting out a multi-second/minute production budget.
Compute the effective timeout value once (outside the try block) and reuse
it both for the request and for any user-facing "timed out after Ns"
message — don't hardcode the default separately in the catch handler, or
the message drifts from reality once the budget becomes tunable.

Separately: a local model can take 10-20x longer than a hosted one. A
loading spinner with static copy reads as "frozen" well before that.

**Update:** a public mode-exposure endpoint now exists, so the frontend no
longer has to guess via elapsed time — it can know ahead of the request
whether the backend is local and show that expectation immediately. Each
frontend artifact ports its own small hook rather than sharing a package
(each artifact is a separate frontend package); keep the fetch-result cache
keyed by the caller's own API base, not a single global, so a session that
ever talks to more than one backend can't leak one backend's mode into
another's lookup. When adding any new AI-calling panel, wire this in from
the start rather than falling back to pure elapsed-time staging.
