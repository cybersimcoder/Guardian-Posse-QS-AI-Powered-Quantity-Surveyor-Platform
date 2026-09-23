---
name: Model preparation evidence boundary
description: Trust rules for discipline-grounded context customization and actual LoRA preparation evidence.
---

Model preparation may be activated only from evidence signed by a separately authorized, pre-enrolled target identity. Context customization and LoRA training remain distinct: LoRA evidence must bind the exact staged base model, exact staged training corpus, approval/evaluation artifacts, and complete adapter output.

The preparation path's passing evaluation metadata is a **pre-training gate**, not a post-training result. Native use of a trained model needs a separate human-reviewed post-training evaluation tied to the adapter output and the exact imported Ollama digest, followed by a separately trusted operator decision.

**Why:** A caller-chosen signing key proves only self-possession, while hashing mutable source paths before execution leaves TOCTOU gaps. A receipt hash without an independently trusted signature is only a self-check, not execution authenticity. Pre-run evaluation cannot prove how the eventual trained weights behave.

**How to apply:** Keep enrollment separate from planning; bind the registered target and all expected input hashes into the plan; train only from private read-only staged copies; sign the completed receipt on target; re-hash copied outputs before activation. Require the separate post-run review and tested rollback before switching the native agent.