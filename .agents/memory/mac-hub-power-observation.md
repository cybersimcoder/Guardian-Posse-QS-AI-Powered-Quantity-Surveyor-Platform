---
name: Mac Hub power observations
description: Why on-disk launch policy and live awake supervision must be verified separately
---

Changing a LaunchAgent plist on disk does not reload an already-running job.
Treat configured power supervision and effective power supervision as separate
observations. Neither proves Hub health or production acceptance.

**Why:** Maintenance must preserve the operator's working Hub. A correct plist
can coexist with an older running process, and another application's caffeinate
assertions do not show that the Hub itself is protected.

**How to apply:** Bind live observations to the existing user-owned Hub job,
its actual executable and its own power assertions. Reject stale or ambiguous
effects rather than declaring an idempotent success from configuration alone.
Keep FileVault recovery/unlock and whole-Hub health as separate acceptance steps.

A successful shutdown-tool return is not sufficient evidence that launchd
registration and its process group are already gone. A registered job without
a PID is still registered. Restoring a plist while observing the old PID does
not cancel a previously requested shutdown.

**Why:** A physical maintenance run passed the shutdown command but still saw a
job entry at the next observation; its recovery label overstated runtime
restoration from a configuration restore and one PID snapshot.

**How to apply:** Model delayed transitions in source fixtures, poll registration
and process-group exit separately, and keep restored configuration distinct from
observed live-job recovery. Verify the explicit GUI domain on the physical Mac;
do not assume the caller's default launchctl namespace proves that target.