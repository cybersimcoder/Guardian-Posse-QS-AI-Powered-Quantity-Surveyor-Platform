---
name: Native process lifecycle completion
description: IPC-loss completion and evidence limits for native supervised effects.
---

Do not depend solely on Node's aggregate ChildProcess close event to settle a
native job after IPC loss. A real disconnect qualification in this workspace
left that event pending even after the process group had exited.

**Why:** An unsettled lifecycle can strand an executor, prevent shutdown and
omit terminal evidence despite the worker no longer running.

**How to apply:** Qualify IPC loss with real subprocesses; combine process exit
and drained output with a bounded watchdog. Confirm the process group is gone
before calling a result stopped; preserve UNKNOWN if termination is unverified.
This runtime observation is not an independent OS access observer.