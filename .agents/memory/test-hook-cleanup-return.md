---
name: Test hook cleanup returns
description: Avoid accidental Vitest cleanup callbacks when resetting mocks in setup hooks.
---

Use block-bodied setup hooks when resetting or configuring a mock; do not
implicitly return the mock function.

**Why:** In this workspace's Vitest, a function returned from a setup hook is a
cleanup callback. Returning a configured mock can invoke it at teardown. A
rejected mock then looks like an uncaught application error even when the test's
own rejection handling and assertions succeeded.

**How to apply:** When failures point to the line constructing a mocked error,
check setup-hook return values before changing production error handling.
Keep mock resets inside braces without a returned callable.
