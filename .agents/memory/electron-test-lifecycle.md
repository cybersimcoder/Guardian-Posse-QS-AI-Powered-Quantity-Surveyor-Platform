---
name: Electron test fixture lifecycle
description: Native IPC fixture cleanup and model checks can hide the original error.
---

Keep Electron fakes aligned with the approved preload contract, and settle
pending native calls while the renderer and temporary home still exist.

**Why:** A missing fixed notification listener caused a native model fixture to
fail during initialization. Cleanup then raced pending file writes and renderer
callbacks, masking the original error with a directory-removal failure and
late DOM exceptions. Short readiness waits also failed under broad-suite load.

**How to apply:** Preserve the original failure, drain pending operations before
teardown/restart, and use bounded readiness waits with bounded test concurrency.
Model only the approved fixed event hooks; do not relax IPC security tests into
allowing generic channels. Fixture success never qualifies real OS key storage,
installed GUI behavior or actual model execution.
