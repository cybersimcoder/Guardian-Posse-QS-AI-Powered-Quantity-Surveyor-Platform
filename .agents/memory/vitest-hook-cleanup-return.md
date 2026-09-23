---
name: Vitest hook cleanup return
description: Why mock reset hooks should not return the mock function
---

Vitest treats a function returned from a setup hook as a cleanup callback. Do not use a concise arrow body that returns the result of a mock reset when the result is the mock function. Use a block body with no return.

**Why:** An HTTP route test unexpectedly invoked a mocked database call with no arguments during Vitest's cleanup phase, after the request assertions had run. The resulting error appeared to come from the route until the cleanup stack was examined.

**How to apply:** For `beforeEach` or similar hooks that call `mockReset`, `mockClear`, or a chain returning a function, wrap the call in braces and discard its return value.