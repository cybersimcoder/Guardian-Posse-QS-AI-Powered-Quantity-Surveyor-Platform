---
name: Governed training promotion boundary
description: Distinguishes usage evidence, approved training candidates, executed training, and certified training receipts.
---

Platform tool usage may create append-only, hash-only evidence and a reviewable training candidate. Human approval may promote it only to `approved-for-training`; neither state means a model was trained or changed.

**Why:** Analytics, corpus approval, model execution, and Training Configuration Receipt certification are distinct acts. Collapsing them into “automatic learning” would overstate what happened and bypass review and custody controls.

**How to apply:** Require authenticated evidence submission, idempotency, explicit review, and a versioned dataset manifest. Call the model updated only after a separate training process actually runs and its exact configuration and dataset hash receive a TCR.