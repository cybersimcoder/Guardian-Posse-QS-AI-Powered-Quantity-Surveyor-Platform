---
name: FPE-HARVEST-Pi governed demo boundary
description: Safety and trust boundary for the operator-approved Forward Plan Engine harvest demonstration.
---

The FPE-HARVEST-Pi first release is a narrow, simulated demo control plane. Its only permitted actions are start collection, pause collection, request a sanitized snapshot, and authorize advisory governance analysis; every request and decision is persisted with the verified operator identity, reason, time, and receipt.

**Why:** The demo must illustrate governed nuclear-cybersecurity and project-controls posture without creating an unbounded remote-execution path or presenting advisory material as operational authority.

**How to apply:** Require a fresh, chain-verified telemetry state plus an active enrolled Ed25519 key before a node can enter the demo path. Legacy unsigned telemetry is never launch-ready. Do not add remote shell/script execution, OT/plant control, schedule/cost mutation, release authorization, dose determination, or regulatory certification to this control plane. Only sanitized, receipt-linked snapshots may be passed to AI Governer, and its output remains advisory rather than human approval.