---
name: Model preparation evidence boundary
description: Trust rules for discipline-grounded context customization and actual LoRA preparation evidence.
---

Model preparation may be activated only from evidence signed by a separately authorized, pre-enrolled target identity. Context customization and LoRA training remain distinct: LoRA evidence must bind the exact staged base model, exact staged training corpus, approval/evaluation artifacts, and complete adapter output.

**Why:** A caller-chosen signing key proves only self-possession, while hashing mutable source paths before execution leaves TOCTOU gaps. A receipt hash without an independently trusted signature is only a self-check, not execution authenticity.

**How to apply:** Keep enrollment separate from planning; bind the registered target and all expected input hashes into the plan; train only from private read-only staged copies; sign the completed receipt on target; re-hash copied outputs before activation.