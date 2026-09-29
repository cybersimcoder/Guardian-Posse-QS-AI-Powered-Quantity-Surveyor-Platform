---
name: Mac Hub toolchain selection
description: Keep the Mac Hub shell and login service on the same compatible Node and pnpm versions.
---

When a Mac has multiple Node installations or pnpm managed separately from Node,
verify the exact Node/pnpm pair used by both the installer and its LaunchAgent.
Do not assume that prepending Homebrew's default bin directory preserves the
working runtime. A user-owned Corepack shim must also be in the service PATH,
not just the interactive shell.

**Why:** On an actual Mac Hub, Homebrew's default Node 20 ran pnpm 11 and
failed on the missing built-in `node:sqlite`, while the separately installed
Node 22 could run a prepared pnpm 10. The installer's original login-service
PATH would have selected the broken pair again after login.

**How to apply:** Check versions under the service's effective PATH before
installing or declaring readiness. Prefer scoped version selection over
changing the user's global Homebrew links.

The user's interactive Mac shell has also lacked `/usr/bin` and `/bin` in its
effective PATH, making even `grep`, `head`, `cut`, `tr`, and `curl` unavailable by
bare name while the Hub LaunchAgent remained separately registered.

**Why:** A failing interactive diagnostic can be a shell PATH problem rather
than a Hub outage; the launchd plist carries a distinct service PATH.

**How to apply:** For read-only Mac diagnostics, invoke stock macOS tools via
absolute `/usr/bin` paths. Do not change the global Node/Homebrew selection or
infer the service's PATH from the interactive shell's missing commands.