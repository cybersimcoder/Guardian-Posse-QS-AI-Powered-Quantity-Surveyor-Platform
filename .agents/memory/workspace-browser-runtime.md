---
name: Workspace browser runtime
description: Run local browser checks without assuming Playwright downloaded its own Chromium.
---

For browser checks in this workspace, discover an existing system Chromium before
trying to download a Playwright-managed browser. Pass the discovered executable
explicitly when the installed Playwright package cannot find its expected browser.

**Why:** The workspace's Playwright package expected a browser revision absent from
its cache, while the existing system Chromium ran the same public-route checks
successfully. Installing a second browser was unnecessary.

**How to apply:** Check the current executable with `command -v chromium`; do not
assume a saved system path or browser revision still exists. This is a runtime
selection rule only, never permission to bypass sign-in or weaken app security.
