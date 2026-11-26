---
name: Jacob desktop recovery boundary
description: Preserve evidence and destination authority when recovering desktop receipts or switching Hubs.
---

Receipt recovery must not rerun inference, invent historical outcomes, expand raw
chat retention, or rewrite authenticated history to make verification pass.
Recover only what independently verifiable retained evidence supports; disclose
older gaps that cannot be reconstructed.

**Why:** The desktop has both a Governor completion history and a separate
relayable receipt history. An interruption between them is a custody gap, not
permission to repeat a completed action. The operator approved a conservative
hardening approach after this distinction was explained.

**How to apply:** Keep incomplete or damaged original evidence available for
review. Distinguish a verifiable completion from successful receipt delivery.
Synthetic adapters establish source behavior, not native keychain or hardware
qualification.

A Hub credential belongs to its exact destination. An unbound legacy credential
or lost first-issued credential must not be silently adopted, rotated, or replaced
to restore an apparently connected state.

**Why:** A session can register successfully while its receipt credential remains
unusable. Switching endpoints must not silently change credential authority.

**How to apply:** Preserve scoped credentials and stop new sends on opt-out;
cancellation does not undo requests already accepted by the receiver. Credential
recovery requires verified retained state or an explicitly authorized Hub process.
