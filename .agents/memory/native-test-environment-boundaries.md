---
name: Native test environment boundaries
description: Separate native fixture startup failures and broken host probes from product acceptance.
---

Keep mocked native boot dependencies aligned with actual Electron APIs; never
weaken production initialization merely because an integration fixture omitted
an API. A rejected asynchronous boot can leave a fixture waiting for a window
that will never load and hide its useful failure behind a test timeout.

**Why:** Adding local native Help exposed this fixture failure pattern.
**How to apply:** Inspect bounded test output and update the fixture contract;
an all-tests-finished process-exit option can expose failures obscured by handles,
but does not establish GUI or physical-platform acceptance.

File-ordered Node test output can stop before a stalled worker while later
workers have already completed. Isolate the next file under an external deadline
before attributing the hang to the last printed assertion.

**Why:** A rejected native startup left a fixture waiting for `loadFile` and
holding its HTTP listener open; the aggregate output hid the useful startup
failure until the worker was isolated.
**How to apply:** Route the original startup rejection into the fixture's bounded
readiness wait, register resource cleanup when resources are acquired, and prove
natural process exit. Keep unknown native actions fail-closed; correct a missing
governance classification rather than bypassing registration in the test.

Recheck the host's listener inspector directly before diagnosing product
lifecycle failures. The workspace-provided Linux `lsof` has been observed
aborting with allocator corruption even for an unused-port query.

**Why:** That environment failure makes correctly fail-closed Unix controllers
refuse operation; it is not evidence that listener ownership is unnecessary.
**How to apply:** Retain the refusal, record the environment limitation, and
rerun on a working inspector/approved target. Never replace ownership evidence
with an assumed-empty listener list merely to make tests pass.

Out-of-process inventory includes its own inspector while that snapshot is
captured. Do not treat that temporary child as an application that must remain
alive or as a reason graceful stop can never complete.

**Why:** An in-process fixture can miss a deterministic production-only
postcondition failure caused by the observer itself.
**How to apply:** Bind any exclusion to the exact spawned, reaped helper identity;
retain other descendants and listener ownership, and model the helper in fixtures.

A synthetic signal emitted inside a package-manager/runtime wrapper can still
trigger external child termination and a wrapper's forced-kill fallback.

**Why:** A broadcast to every injected Node process does not establish
cooperative, data-preserving application shutdown; a listener-only fixture also
misses background workers and persistent-resource teardown.
**How to apply:** Require explicit application-owned draining and resource
cleanup with real-wrapper regressions. Keep execution admission blocked until
that path is implemented; never infer no-force behavior from the broker alone.

A framework's resource-close method is not automatically a graceful drain.

**Why:** The frontend development server's built-in close routine destroys open
sockets. Replacing a synthetic signal with that method alone would still allow
unfinished requests to be dropped despite a controller containing no kill calls.
**How to apply:** Qualify admission closure and active HTTP/WebSocket completion
before framework cleanup. Keep full-launcher and physical acceptance separate
from isolated application and wrapper fixtures; retain the execution gate when
any required application has no qualified adapter.

Wait for tracked socket close events, not just the `closed` property, before
declaring a connection set drained.

**Why:** Node can expose `socket.closed === true` before delivering its close
event. Skipping that event left the application's owned-connection set nonempty
at finalization, correctly rejecting cleanup despite apparent HTTP completion.
**How to apply:** Remove ownership on the close event and join the remaining
tracked events before releasing resources. Separately qualify framework cleanup:
an empty connection set alone does not prove its background work has finished.
