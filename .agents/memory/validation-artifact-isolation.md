---
name: Validation artifact isolation
description: Prevent intentional package-tamper tests from racing read-only release checks.
---

Treat a suite that temporarily changes delivered development bytes as a writer,
even when it restores every file successfully. Hold exclusive access across
readiness, the suite body and the final freshness check. Read-only consumers can
share access with each other.

**Why:** A package-tamper integration test restored its files correctly and passed,
but a concurrent release check observed the deliberately altered archive and
reported stale integrity evidence. Every check passed independently. Refreshing
accepted hashes would conceal the race rather than fix it.

**How to apply:** Declare mutating validations explicitly at the outer build
wrapper, before child processes start. Keep preparation locking, readiness
rechecks and failure propagation. Verify both reader-before-writer and
writer-before-reader ordering. Do not repin historical recovery authority or
weaken integrity checks to make concurrent validation pass.

Separate disposable databases do not isolate shared archives or build outputs.
Keep mutation-sensitive tests serial and separate from concurrent assertion-only
module-import checks, even when every process owns its database.

**Why:** Database isolation prevents SQL collisions but cannot protect another
process reading files that a tamper test is temporarily changing.

**How to apply:** Require an exhaustive, duplicate-free file-coverage check when
partitioning a release suite. Treat any unfamiliar test body as serial.

Keep build-lock waiting and build preparation, including native test-database
compilation, outside the check's execution budget and execution-slot ownership. Bound the overall operation separately;
only the owning wrapper should retain the build-lock descriptor.

**Why:** An otherwise successful full API suite consumed most of its execution
budget while preparing builds, and a concurrent freshness check expired while
waiting for that suite's writer lock. Holding an execution slot while waiting
also delayed unrelated validations.

**How to apply:** Preserve writer isolation and the original checks and per-test
timeouts. Adjust a full-suite execution budget only with operator approval and
measured evidence that the complete suite exceeds the generic limit; do not
substitute partial results for a full pass. Acquire writer build access before a
check execution slot; admit readers jointly without waiting while holding either resource,
apply an overall hard deadline, and close inherited lock descriptors in child
checks and build tools. Temporary probe servers need bounded process-group
cleanup so shutdown hooks cannot turn a completed request into a hanging check.

## Long validation controller limit

The validation controller has its own polling deadline, independent of the
shell's execution deadline. Both 600-poll and 1,800-poll limits have been
observed; do not assume extending a shell timeout extends the controller's
lifetime.

**Why:** Full API checks returned `POLL_BUDGET_EXCEEDED` while tests were still
running; the controller terminated the serial lane before the shell deadline.
Build preparation and queue waiting can consume most of that controller budget.

**How to apply:** Check for an existing managed execution before launching a long
release check; adopt it rather than queueing a duplicate. Otherwise use a bounded
background shell. Retain the writer lock and test deadline, and inspect complete
coverage and final exit status. Do not repeatedly retry through the short
controller or increase test deadlines to compensate. A passing isolated import
after a full-suite timeout is not proof of the stall's cause or a full-suite pass.
When using that complete manual result for task closure, give the completion
callback an audited explanation and the retained zero-exit/full-coverage
evidence rather than treating a partial run as a pass. If synchronization
intervenes, compare executable sources and test tooling with the tested
snapshot before reusing the result. Generated-file conflicts alone do not
establish an application-code change; preserve the incoming generated versions
instead of hand-merging their contents.

## Keep small checks separate from release preparation

Test-clock timeouts do not bound synchronous child processes.

**Why:** A synchronous child-process call blocks the JavaScript event loop, so
the test runner's timeout callback cannot interrupt it. A longer suite budget
does not correct that protection gap or establish the cause of a past stall.

**How to apply:** Give external commands their own explicit deadlines and retain
an outer process-group deadline. For asynchronous command wrappers, account for
descendants retaining output pipes after the immediate child is terminated.
Report a passing isolated run separately from reproducing or fixing a suite stall.
Do not use the build-evidence preparer merely to lock a small declaration check.

**Why:** Preparation can rebuild multiple applications and regenerate published
reference assets before running the requested command. A short typecheck timeout
can therefore interrupt an unrelated build instead of measuring the typecheck.

**How to apply:** Use the validation budget for focused UI tests. For a
declaration-only check, acquire the existing build-output lock without invoking
release preparation. Reserve full preparation for checks that actually consume
the prepared artifacts, and allow its complete build time.

Freeze frontend edits and regenerate its catalogues/runbooks before starting
the final production build, including seemingly harmless copy changes.

**Why:** The build's source snapshot spans more than executable logic. Parallel
copy editing can finish compilation but correctly prevent provenance issuance,
forcing another complete frontend build.

**How to apply:** Finish the coherent source changes first. While the final
build runs, do not edit its sources or regenerate its included resources.
Do not bypass the changed-input guard or describe that rejected build as passed.

Prepare matching development builds before requesting completion when the full
API suite approaches the overall completion deadline. Keep all registered checks,
their execution limits and the final freshness comparison unchanged.

**Why:** Completion exhausted its overall deadline despite a passing API test
summary. Both application builds and repeated PostgreSQL fixture compilation
competed with the long test suite for that deadline; preparing only application
builds was insufficient. A longer shell timeout cannot extend an outer deadline.

**How to apply:** Separate build preparation from validation execution while
preserving input-freshness checks. Preparation success is not a substitute for
completion checks or installed-device acceptance. Cached compiler fixtures must
bind both build inputs and complete runtime bytes; cache reuse never skips the
actual tests.

Read-only validations must not hold build access while queued for an execution
slot. Admit them only when a slot and shared build access are both immediately
available, then recheck source freshness before executing.

**Why:** Shared build locks held across long execution-slot queues delayed the
exclusive full-suite writer enough to exhaust the outer completion deadline.
Build preparation alone could not resolve this scheduling delay.

**How to apply:** Never wait for one resource while reserving the other in
reader admission. Keep running readers isolated from writers, preserve the
writer's full-suite isolation, and ensure descendants inherit neither lock.

## Narrow derived test configurations explicitly

When deriving a focused Vite/Vitest configuration, replace the inherited test
include list rather than merging another include array into it.

**Why:** Vite's configuration merger concatenates arrays. Adding a narrow
include can leave the parent's broad source glob active and launch unrelated
tests instead of the intended focused checks.

**How to apply:** Override the test include property explicitly and pass exact
test paths for bounded checks. Do not interpret unrelated failures from an
accidentally broadened run as a verdict on the requested feature.
