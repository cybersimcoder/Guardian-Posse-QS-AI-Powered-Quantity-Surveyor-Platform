---
name: GP-MEZA immutable evidence boundary
description: Defines the separation between patent materials and the tooling used to verify their engineering evidence.
---

Treat GP-MEZA patent packets, specifications, drawings, and portfolio records as immutable
evidence inputs when building portfolio verification tooling. Tooling may hash, inspect,
classify, test, and package those inputs, but must not repair or rewrite them.

**Why:** The intended work is to establish what the repository's tooling demonstrates for the
candidate mechanisms, not to edit patent disclosures until they fit a validator. Rewriting the
inputs would make the validator partly self-fulfilling and weaken the evidentiary boundary.

**How to apply:** Put reports and bundles outside `patent-filing/`, fail closed on mismatches,
classify legacy paths explicitly, and distinguish material integrity from executable
demonstration and from legal conclusions such as patentability or filing status.