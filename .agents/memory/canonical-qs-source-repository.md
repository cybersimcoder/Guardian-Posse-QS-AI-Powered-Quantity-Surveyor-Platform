---
name: Canonical Guardian Posse QS source repository
description: The original QS repository and its master branch are the user's chosen integration and installation source.
---

Use `cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`
and its `master` branch as the canonical source-integration target.
The separate `guardian-posse-hub-nucleus-production` repository's `main`
branch is not what the user means by the main Guardian Posse QS source.

**Why:** The user explicitly identified the original repository and authorized
merging all workspace changes into it after the separate production repository
and the word “main” caused confusion.

**How to apply:** Name the repository and branch explicitly in handoffs. Read
live GitHub protections and integrate both histories without force pushes,
wholesale export overlays or resurrection of remote-deleted private uploads.
Source integration does not authorize changing physical Mac/Pi installations.
