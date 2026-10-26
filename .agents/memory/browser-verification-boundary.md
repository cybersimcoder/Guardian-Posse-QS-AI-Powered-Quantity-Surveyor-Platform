---
name: Browser verification boundary
description: Keep native signature verification out of browser import graphs without substituting browser mocks or polyfills.
---

Shared verification libraries must keep browser and native verification entry points separate. Do not rely on unused exports being tree-shaken, or add browser mocks for native cryptography and filesystem access.

**Why:** Rollup resolves re-exported modules before removing unused exports. A native-only verifier can therefore break a production browser build even when no page calls it. Silencing that failure with mocks would undermine verification integrity.

**How to apply:** Bundle the browser entry in a regression check that rejects Node built-ins, while testing the native entry independently for valid signatures and tamper rejection. Preserve native verification authority rather than moving it into UI code merely to satisfy a bundler.
