---
name: Mac offline runtime qualification
description: Durable macOS APFS, PostgreSQL, pnpm dependency-floor, and launcher-drift lessons from native Apple Silicon Jacob qualification.
---

# Mac Offline Runtime Qualification

- **macOS APFS case-insensitive TypeScript collisions:** Never keep sibling `.ts` and `.tsx` files whose basenames differ only in letter case (e.g., `nucleusBusinessCase.ts` vs `NucleusBusinessCase.tsx`). Linux builds succeed, while macOS APFS resolves `.ts` first and breaks `tsc`.
  **Why:** Native Apple Silicon qualification caught `TS2305` on `guardian-qs` typecheck even though Linux CI passed.
  **How to apply:** Name sibling model and component files distinctly (e.g., `*Model.ts` vs `*.tsx`).

- **Homebrew PostgreSQL on macOS requires `LC_ALL=C`:** Disposable `pg_ctl` startup on macOS fails with `FATAL: postmaster became multithreaded during startup` unless `LC_ALL=C` is exported.
  **Why:** CoreFoundation locale initialization spawns threads before PostgreSQL forks.
  **How to apply:** Always export `LC_ALL=C` in non-interactive macOS PostgreSQL qualification harnesses.

- **Confined `pnpm install` vs `build-artifact-inventory.json` and `dependency_floor()`:**
  - Running `pnpm install` inside `hub-runtime` replaces the custom `nucleus-field` launcher with pnpm's bin shim, tripping `verify_rows()` inventory drift.
  - `pptxgenjs@4.0.1` declares `image-size` in its `package.json` but omits it from `pnpm-lock.yaml`, causing `jacob_runtime.py`'s `dependency_floor()` to fail closed on an otherwise working offline runtime.
  - `@electron-internal/extract-zip@1.0.5` ships Linux/Windows `.node` binaries alongside `index.darwin-universal.node`.
  **Why:** Observed directly during confined Apple Silicon `node_modules` materialization.
  **How to apply:** Treat these three as explicit pre-signing packaging gaps rather than weakening verification checks.
