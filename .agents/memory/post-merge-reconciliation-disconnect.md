---
name: Post-merge reconciliation disconnect
description: How to interpret an unexpected runner disconnect when workflow reconciliation restarts project services.
---

# Post-merge reconciliation disconnect

An `UNEXPECTED_DISCONNECT` returned by the post-merge runner is not by itself proof that the setup script failed. If workflows restart immediately afterward and setup-produced artifacts have fresh timestamps, reconciliation may have completed far enough to restart the services before the runner could return its result.

**Why:** A successful setup run was followed by workflow restarts, but the callback lost its connection and returned no log paths. Treating that transport failure as a script failure would have caused redundant full setup runs and obscured the actual validation result.

**How to apply:** After this specific disconnect, check whether configured workflows were reconciled, inspect the changed artifacts/timestamps, run the failing validation directly, and verify the primary service health. Retry the full runner only when those side effects do not show that setup progressed successfully.