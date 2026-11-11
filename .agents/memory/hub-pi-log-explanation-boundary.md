---
name: Hub and Pi log explanation boundary
description: Scope and authority limits for human-readable operational log explanations.
---

Human-readable AI log explanations are scoped to Hub and Pi operational logs, not GitHub build/test logs. Preserve original entries and present interpretation separately, with uncertainty and suggested human checks.

**Why:** The user explicitly selected Hub and Pi logs when asked which logs should receive AI explanations. Raw evidence and AI interpretation serve different purposes.

**How to apply:** Use a separate local-only, on-demand explanation path. Do not silently use the existing general log Q&A provider, which can be hosted. Missing local AI must remain visibly unavailable. Explanations never grant repair authority, verify root cause, change severity, or establish compliance or device identity.
