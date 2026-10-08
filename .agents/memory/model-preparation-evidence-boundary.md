---
name: Model preparation evidence boundary
description: Trust rules for discipline-grounded context customization and actual LoRA preparation evidence.
---

Model preparation may be activated only from evidence signed by a separately authorized, pre-enrolled target identity. Context customization and LoRA training remain distinct: LoRA evidence must bind the exact staged base model, exact staged training corpus, approval/evaluation artifacts, and complete adapter output.

The preparation path's passing evaluation metadata is a **pre-training gate**, not a post-training result. Native use of a trained model needs a separate human-reviewed post-training evaluation tied to the adapter output and the exact imported Ollama digest, followed by a separately trusted operator decision.

A locally decoded Hub HMAC ticket is not an authenticated plan. Before a native Mac uses an enrolled target signing key or starts training from a Hub export, it must authenticate the exact ready ticket against the operator-selected HTTPS Hub. If the Hub is unavailable, block; an air-gapped alternative requires a separately pinned offline-verifiable Hub signing authority.

**Why:** A caller-chosen signing key proves only self-possession, while hashing mutable source paths before execution leaves TOCTOU gaps. A receipt hash without an independently trusted signature is only a self-check, not execution authenticity. Pre-run evaluation cannot prove how the eventual trained weights behave. The HMAC secret stays on the Hub, so inspecting ticket claims on the Mac cannot distinguish a real plan from a forged one.

**How to apply:** Keep enrollment separate from planning; bind the registered target and all expected input hashes into the plan; authenticate the plan before reading the key or starting the worker; train only from private read-only staged copies; sign the completed receipt on target; re-hash copied outputs before activation. Require the separate post-run review and tested rollback before switching the native agent.

Customer-facing PCM/VeriGate model handoffs require demonstrated effectiveness
for the actual assigned task, not merely a model name, prompt or generic benchmark.

**Why:** The user explicitly requires any supplied model to be effectively
trained for its task. Receipt-navigation work does not authorize inventing
training or claiming that an existing advisory model is qualified.

**How to apply:** Define the permitted task and held-out evaluation thresholds
before choosing a model. Retain exact-digest task-quality, evidence-fabrication,
scope-isolation, refusal and offline results with independent review and operator
approval. For unchanged pretrained weights, preserve provenance without claiming
GP performed training; for fine-tuning, require the approved corpus and actual
executed run. Missing or unevaluated evidence remains unqualified.