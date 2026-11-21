---
name: Native process lifecycle completion
description: IPC-loss completion and evidence limits for native supervised effects.
---

A shell tool timeout does not prove that its Python/Git descendants stopped.
Source-promotion commands require bounded subprocess calls and one active writer.

**Why:** A timed-out foreground fetch continued and later prepared its branch.
An overlapping retry could otherwise mistake late side effects for new state.

**How to apply:** Inspect the exact process and resulting refs/index before
retrying or changing source metadata; never assume a timeout rolled work back.

A managed development workflow can report a port conflict while a stale child still serves the same artifact.

**Why:** Failed workflow restarts left Node listeners bound to the configured API and frontend ports.

**How to apply:** Identify the socket owner and verify its executable and exact artifact working directory before stopping that listener. Preserve configured ports and unrelated services; do not kill all Node processes or change routing to hide the conflict.

Do not depend solely on Node's aggregate ChildProcess close event to settle a
native job after IPC loss. A real disconnect qualification in this workspace
left that event pending even after the process group had exited.

**Why:** An unsettled lifecycle can strand an executor, prevent shutdown and
omit terminal evidence despite the worker no longer running.

**How to apply:** Qualify IPC loss with real subprocesses; combine process exit
and drained output with a bounded watchdog. Confirm the process group is gone
before calling a result stopped; preserve UNKNOWN if termination is unverified.
This runtime observation is not an independent OS access observer.

Cold process-group qualification must distinguish stable identity from volatile
scheduler observations and enumeration order.

**Why:** A real isolated-child CI check intermittently rejected an unchanged
group when consecutive OS observations differed only in running/sleeping state.
Other branches passing the same check did not establish that the comparison was
correct; a deterministic synthetic state transition reproduced the defect.

**How to apply:** Preserve last-moment identity, ownership and membership
verification, but do not equate scheduler state or row order with identity.
Require both an unchanged-identity positive case and changed-identity/membership
negative cases rather than retrying CI until a race disappears.

Treat component-control preparation and its initial native introduction as
separate authority scopes. API-only restart approval never authorizes replacing
the shared Hub supervisor or retroactively adopting an unmanaged legacy child.

**Why:** An existing API can share a parent with field services while lacking
any component handoff channel. Killing it and launching another process does
not preserve that parent's lifecycle ownership, environment or recovery contract.

**How to apply:** Keep legacy installations unchanged until a separately scoped
transition is approved and qualified. Only an already-installed controller may
exercise its bounded component handoff. Preserve the previous launch lane;
source-to-compiled changes require their own qualification, not a restart label.

Treat a live isolated-build worker adopted by PID 1, alongside a RUNNING
receipt, as supervision-unverified rather than a supervised build still progressing.

**Why:** Mac field observations showed continuing dependency activity from an
adopted worker while a separate attempt had failed. Receipt state and log growth
did not establish that the original builder could advance or record completion.

**How to apply:** Verify current process identity and exclusive group membership
before any authorized stop. Conditional approval to stop a newer duplicate does
not authorize stopping the remaining older worker. Preserve stale receipts;
use a separately eligible recorded failure for retained-store recovery.

Separate test-runner startup/completion failures from assertion failures.

**Why:** In this workspace, the Node worker-based test runner repeatedly timed
out without emitting TAP, while the same modules completed and reported their
assertions when run directly. The runner's underlying failure was not established.

**How to apply:** Preserve the timeout as a runner limitation, not a failing
assertion or a passing suite. A direct-module check can qualify those same
assertions without proving that the worker-based workflow is healthy. Keep
different test files in separate processes when their global mocks require it.

Python supervisors should defer signal cancellation until they own the returned
child handle, and test real signal delivery rather than only mocked exceptions.

**Why:** Selector loops can consume InterruptedError from a signal handler as
retryable EINTR, leaving a purportedly interrupted worker running to its normal
deadline. Raising during subprocess construction also risks losing the owned
child handle before cleanup can use it.

**How to apply:** Let the signal handler request cancellation; observe that
request in the bounded supervision loop, finish owned-group cleanup, and retain
an explicit interrupted or termination-unknown outcome. Never infer cancellation
from receipt of a signal alone.

Never signal an owned process group after its reserved leader has been reaped,
including from exception recovery.

**Why:** Keeping a leader unreaped reserves its PID/PGID; after wait completes,
the OS can reuse that identity. A later pipe-drain or cleanup failure does not
restore signal authority over the old numeric ID.

**How to apply:** Guard every group-signal path using cached lifecycle state
without polling/reaping early. Exercise an exception after successful reap and
retain an unverified outcome rather than attempting another group kill.