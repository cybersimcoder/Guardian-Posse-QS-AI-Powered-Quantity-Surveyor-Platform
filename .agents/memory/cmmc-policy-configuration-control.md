---
name: CMMC policy configuration control
description: Durable rule for linking CMMC policy documents to the configuration management plan.
---

Every CMMC policy document must be represented as a controlled configuration item in the configuration management plan with a stable plan reference and a bidirectional UI link.

**Why:** Policy approval and CMMC evidence review need version, impact, approval, supersession, and traceability controls. A policy that exists only in the evidence register can drift outside the established change-control process.

**How to apply:** Preserve immutable policy content and hashes. Backfill or add configuration-management metadata rather than silently rewriting an existing policy version. Treat the CM-plan relationship as documentation governance only; it never proves implementation or changes a practice score.