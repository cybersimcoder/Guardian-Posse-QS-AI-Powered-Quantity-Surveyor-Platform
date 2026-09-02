---
name: Sovereign release integrity generation
description: Release-order rule for keeping the Sovereign Package trust root aligned with production build outputs.
---

Regenerate the Sovereign Package delivered-file integrity inventory after the final API, governed SDK, and AI Governance Evidence production builds. Treat any drift as a release blocker rather than bypassing verification.

**Why:** Content-hashed frontend and API filenames change during production builds. A stale inventory can reference a deleted bundle or an obsolete digest, causing the installer to stop before activation and making all downstream readiness observations unavailable.

**How to apply:** Complete production builds first, generate the inventory and manifest trust-root digest once, then run the drift check and package preflight. Do not rebuild an inventoried artifact afterward without regenerating the inventory.