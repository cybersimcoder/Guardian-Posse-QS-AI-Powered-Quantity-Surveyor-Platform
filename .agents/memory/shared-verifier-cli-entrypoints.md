---
name: Shared verifier CLI entrypoints
description: Prevent shared browser/Node verifiers from running their CLI when bundled into the API
---

Standalone verifiers reused by the API must distinguish their own CLI launch
from a bundled application entry point.

**Why:** ESM bundling can replace a dependency's `import.meta.url` with the
bundle entry URL. Comparing only that value with `process.argv[1]` can then
mistake ordinary API startup for an offline verifier invocation and set a
failure exit code. Source-module tests alone do not exercise this behavior.

**How to apply:** Keep Node-only CLI work behind both the standalone verifier
filename check and an exact entry-URL comparison, with no unconditional
top-level Node imports or CLI execution in the browser path. Test importing
the packaged verifier alongside a packaged producer and confirm that import
neither executes the CLI nor changes the application exit status.
