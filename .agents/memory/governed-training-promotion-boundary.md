---
name: Governed training promotion boundary
description: Distinguishes usage evidence, approved training candidates, executed training, and certified training receipts.
---

Platform tool usage may create append-only, hash-only evidence and a reviewable training candidate. Human approval may promote it only to `approved-for-training`; neither state means a model was trained or changed.

**Why:** Analytics, corpus approval, model execution, and Training Configuration Receipt certification are distinct acts. Collapsing them into “automatic learning” would overstate what happened and bypass review and custody controls.

**How to apply:** Emit bounded events only from authenticated server-side actions with authoritative resource ownership. Persist domain-separated SHA-256 identifiers, serialize the append chain in one transaction, and require explicit review plus a versioned dataset manifest.

Hash-only events are not trainable bytes. A real run must use a separately retained and approved corpus generation, reverify its immutable source and manifest hashes, and bind the deterministic staged-dataset derivation into the job and receipt.

Training targets must present current, canonical Ed25519-signed capability evidence tied to an admin-pinned key. Local execution is fail-closed to the measured target, fixed command, no-egress OS sandbox, private run root, bounded process group, and contained immutable output.

Lease ownership gates every publish and certification transition. Durable keyed TCR issuance and final job state must commit atomically in one database transaction; post-commit event projection cannot redefine whether certification occurred.

The requested LSOA company-spreadsheet workflow includes GUI file inputs, questions about workbook operations, and Overwatch. This is desired product scope, not proof of existing workbook ingestion or monitoring.

**Why:** The user asked how to train LSOA on company spreadsheet operations while using the GUI for file inputs and questions.

**How to apply:** Separate local workbook grounding and read-only change monitoring from approved training examples, an executed model-training run, and authority to modify business records. Preserve explicit approval for every corrective change.

The user wants SpiderClaw to understand GP software and CMMC-related remediation
and evidence collection, including approved active mitigation rather than
monitoring alone; a small local model is an acceptable candidate to evaluate.

**Why:** This is an operational product objective, not permission to declare a
searched corpus approved, assert a model effective, or activate corrective tools.

**How to apply:** Evaluate software-specific, source-cited assistance separately
from actual fine-tuning and from each target-bound mitigation adapter. Retain the
existing per-corrective-change approval policy until explicitly changed.