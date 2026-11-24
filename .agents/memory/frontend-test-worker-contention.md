---
name: Frontend test worker contention
description: Import-smoke timeout diagnosis in the multi-artifact workspace.
---

Bound frontend test worker parallelism when many managed application workflows are running.

**Why:** Default suite fan-out exhausted shared resources and caused otherwise passing module-import smoke tests to exceed their timeout. The identical affected files passed with two workers, without changing assertions or application code.

**How to apply:** Inspect failures before changing code. For import-time resource contention, use a bounded worker count such as `--maxWorkers=2` and a realistic import timeout. Preserve assertion failures and separately disclose any unresolved hanging suite; a successful narrower run is not an all-tests pass.

Scoped typechecks must retain the application's ambient type context.

**Why:** Moving a temporary validation config outside its application changes
type-library discovery and can produce false missing-Node or ImportMeta errors.
Those are validation-context problems, not evidence of a product regression.

**How to apply:** Preserve the app's type resolution and Vite ambient declarations,
rebuild generated library declarations before leaf checks, and distinguish a
passing changed-component check from a full-app typecheck that exceeded its budget.

Do not carry worker flags forward blindly across test-runner major versions.

**Why:** An older minimum-worker flag was removed in Vitest 4 and failed before
any tests ran, even though bounded maximum-worker execution was still supported.

**How to apply:** Use the installed runner's help for version-specific flags.
An unknown-option error is not a failed assertion or a reason to change product code.

Treat simultaneous preview startup failures with Go `newosproc` / `errno=11`
as shared process/thread contention before changing Vite configuration.

**Why:** Build-tool thread exhaustion can stop several frontend services while
the API remains healthy; available memory alone does not exclude this failure.

**How to apply:** Check current process/thread limits and startup logs, avoid
launching all test and preview workflows together, and recover affected services
in small batches once capacity is available. Verify the rendered preview;
restored services do not turn historical failed checks into passing checks.

For measurement-oriented integration tests, confirm that a passing run actually
emits the intended evidence.

**Why:** The API suite can suppress test console output on success even when
the same output appears on failure. A green summary does not retain the
measurements.

**How to apply:** Use an explicitly selected, private evidence file rather than
relying on reporter console output, even with `--silent=false`. Check the
expected observation records as well as the exit status. Keep test evidence
restricted to generated or otherwise cleared observations.

An outer test timeout does not extend Testing Library's DOM-query timeout.

**Why:** FileReader-driven refusal rendering could miss the default one-second
query wait under concurrent validation despite a much longer enclosing test
limit.

**How to apply:** Give asynchronous DOM waits a realistic bounded deadline and
retain exact result assertions. Include a deliberately delayed read rather than
silencing failures or replacing the file-verification path with a mock result.
