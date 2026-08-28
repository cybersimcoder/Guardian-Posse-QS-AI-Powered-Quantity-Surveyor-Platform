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

For candidate-specific executable demonstrations, keep each candidate's decision gate
separate from generic registries and receipt chains. Scheduler admission/provenance may
produce typed context for a later state gate, but it must not itself authorize a persistent
write. Persistent transitions require an atomic predecessor comparison plus authority,
write-class, policy-epoch, and replay checks.

**Why:** Existing dashboards, simulated dispatch, and generic CRTA receipts can prove useful
context without proving either the scheduler admission mechanism or an authorized atomic
state transition. Combining them would overstate the evidence.

**How to apply:** Exercise shared gate logic from tests and live tools, bind deterministic
proof records to hashes, and label host-process runs as simulator evidence rather than
MCU timing, WCET, certification, compliance, or patentability evidence.