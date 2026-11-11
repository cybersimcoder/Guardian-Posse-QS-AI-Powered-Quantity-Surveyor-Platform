---
name: Vitest vi.mock hoisting and variable scoping
description: Why vi.mock factory closures cannot safely reference module-level test variables, and the correct pattern for dynamic mock state.
---

# Vitest vi.mock hoisting and variable scoping

## The rule

`vi.mock` factories are **hoisted** to the top of the test file before any module-level code runs. Closures created *inside* a factory that reference module-level test variables (e.g., `let _session = { ... }`) result in `undefined` being read at call time — even though the variable appears to be in scope. The `vi.fn().mockImplementation(fn)` stores `fn`, and `fn` runs at test time when the variable *should* be initialized, but Vitest's hoisting isolation makes the reference unreliable.

**Symptom:** `pool.query` returns `undefined` (the default `vi.fn()` return) instead of the mocked value; route receives `undefined` and throws `TypeError: Cannot read properties of undefined (reading 'rowCount')`.

## Correct pattern

1. Use a bare `vi.fn()` in the factory — no `mockImplementation` inside the factory.
2. Import the mocked module in the test file (after `vi.mock` declarations).
3. Call `vi.mocked(mock.fn).mockImplementation(...)` in **`beforeEach`** — which runs in the normal test module scope where all variables are accessible.

```typescript
// ✅ Factory — only bare vi.fn()
vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn() },
}));

import { pool } from "@workspace/db";

beforeEach(() => {
  const currentSession = { cloud_fallback_enabled: true, ... };
  vi.mocked(pool.query).mockImplementation((sql: unknown) => {
    const q = (typeof sql === "string" ? sql : "").trim().toUpperCase();
    if (q.includes("LSOA_SESSIONS") && q.startsWith("SELECT")) {
      return Promise.resolve({ rows: [currentSession], rowCount: 1 }) as never;
    }
    return Promise.resolve({ rows: [], rowCount: 1 }) as never;
  });
});
```

**Why:** `beforeEach` closures capture local variables correctly. The factory closure does not.

## Additional note on `vi.hoisted()`

Variables can be shared between factory and test scope using `vi.hoisted()`:
```typescript
const { mockSession } = vi.hoisted(() => {
  let session = { ... };
  return { mockSession: session };
});
vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn().mockImplementation(() => Promise.resolve({ rows: [mockSession] })) },
}));
```
But `vi.hoisted()` does not support mutable references across tests easily. The `beforeEach` pattern is simpler and more reliable for per-test state.

Another setup-hook pitfall is documented in [hook cleanup returns](vitest-hook-cleanup-return.md): a concise arrow that returns a mock reset can register the mock as cleanup; use a block with no return.

## How to apply

Any time you write a Vitest test that mocks a module where the mock's behavior needs to vary per test (different DB row content, different session state, etc.), use `vi.fn()` in the factory and `vi.mocked(...).mockImplementation(...)` in `beforeEach`/individual test setup. This applies to all route integration tests that mock `@workspace/db`.

Set request-authentication mock implementations in `beforeEach`, even when they look constant.

**Why:** Suites with automatic mock reset clear implementations installed in `beforeAll` before the first test. Valid authenticated fixtures then misleadingly return 401 throughout the suite.

**How to apply:** Keep server/database lifecycle in `beforeAll`; restore request-time mock behavior per test. Do not change production authentication or weaken expected denials to accommodate reset mocks.

## Filesystem checks versus browser module URLs

Run pure filesystem source checks in the Node test environment and resolve paths from the artifact's working directory, not a browser-transformed module URL.

**Why:** Vite/jsdom can turn `import.meta.url` into a browser `/src/` URL. Resolving a filesystem path from that value produces false missing-file failures even when the source exists.

**How to apply:** Use the Node environment for source-coverage guards. Keep browser component behavior tests in jsdom; do not weaken their assertions to compensate for a filesystem URL mismatch.

## Credential-free cold tests

Tests must establish their own non-production fixture configuration before
importing modules that capture environment values. A later setup hook cannot
repair an already captured value.

**Why:** Authorization tests passed in the long-lived workspace by implicitly
using developer signing configuration, then failed in clean CI without
application credentials. Partial suite passes and teardown failures masked the
original missing-configuration error.

**How to apply:** Configure import-time fixtures through hoisted setup, restore
environment stubs after the suite, and make teardown safe if setup never
created a resource. Verify with application credentials absent; never provision
real signing keys merely to make an isolated software test pass.

## Cold import and render deadlines

Keep cold module loading separate from render assertions when qualifying the
large source graph. Import-only checks may have an explicit bounded import budget;
render checks must retain their own deadline and assertions.

**Why:** Cold source transformation exceeded the default five-second test deadline
even after limiting workers. Treating that as a rendering failure confused compiler
setup cost with application behavior.

**How to apply:** Load modules in a bounded setup hook before render checks, or use
an explicit bounded deadline for a genuinely import-only check. Keep import errors
fatal; do not skip failures or globally increase rendering deadlines to hide them.

## Browser teardown measurement isolation

When a lifecycle regression intentionally removes browser globals after unmount,
isolate unrelated animation callbacks from the component work being measured.

**Why:** Animation libraries can retain queued frame callbacks after unmount.
Removing `window` can make those callbacks fail independently of the delayed
React update under test, producing a misleading regression result.

**How to apply:** Keep the ordinary smoke test on real presentation dependencies.
In focused teardown tests, replace only the animation wrapper with inert
rendering, while retaining React, the component lifecycle, and controlled
asynchronous completions. Do not suppress Vitest's unhandled-error reporting.
