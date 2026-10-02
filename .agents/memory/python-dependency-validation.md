---
name: Python dependency validation
description: Immutable Nix Python installation failures and the distinction between downloaded packages and successful functional validation.
---

In this Node-first workspace, Python package installation can resolve and prepare dependencies but then fail because its selected site-packages directory is inside the immutable Nix store.

**Why:** Both the managed installer and UPM reached that same write-denied target. Initial dependency-skipped security tests hid genuine fixture failures that only appeared when real dependencies were imported.

**How to apply:** Check the installation result and actual imports, not resolution messages. Dependency-skipped tests are not functional validation. A test process may use already-downloaded package-manager artifacts without claiming that dependencies were installed for production; deployed hosts still need their declared dependencies and independent acceptance.