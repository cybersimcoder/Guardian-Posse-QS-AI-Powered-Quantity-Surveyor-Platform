---
name: Sovereign release integrity generation
description: Release-order rule for keeping the Sovereign Package trust root aligned with production build outputs.
---

Regenerate the Sovereign Package delivered-file integrity inventory after the final API, governed SDK, and AI Governance Evidence production builds. Treat any build-input, delivered-file, or trust-root drift as a release blocker rather than bypassing verification. Keep generated runtime files in one authoritative inventory; component records must not duplicate their hashes.

**Why:** Content-hashed frontend and API filenames change during production builds. A stale inventory can reference deleted chunks or even preserve an invalid compiled import after source is fixed. Duplicate declarations can disagree with the authoritative inventory, and an offline archive can boot-fail if runtime-loaded manifest data is omitted.

**How to apply:** Use one ordered release build: SDK, governed web, API, build-input fingerprint, delivered-file inventory, trust-root drift check, production readiness boot, then archive inspection. Include runtime-loaded governance data in offline packages. Re-evaluate on-disk archive freshness after every completed build rather than retaining a resolved in-memory build promise.

Release-build package selectors must fail if no package matches.

**Why:** pnpm can return success for a nonexistent filtered package, silently
skipping its build while later release steps continue with old outputs.

**How to apply:** Verify the package's actual name and use
`pnpm --fail-if-no-match --filter <package> run build` in release chains.
Do not generate the shared inventory concurrently with any build that clears
or rewrites its inputs.