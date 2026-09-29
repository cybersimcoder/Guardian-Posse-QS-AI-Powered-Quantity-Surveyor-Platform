---
name: VeriGate historical relay markers
description: Why old production relayed statuses must not be interpreted as GP evidence acceptance
---

Older published VeriGate builds marked receipts `relayed` without a receiver-bound acknowledgement. Never retroactively promote those historical statuses to GP acceptance based only on a sender marker, a checksum, or a successful check-in. Preserve the original ledger rows and project a separate acceptance classification.

**Why:** A read-only production audit on 2026-09-29 found historical `relayed` rows with empty acknowledgement objects and no device-key records. Neither their remote persistence nor source authority can be established from the sender database.

**How to apply:** When reconciling or publishing receipt changes, require the receiver's retained record to bind the exact receipt ID and digest to a stable acknowledgement before describing it as accepted. Stronger custody or independent-verdict claims additionally require receiver-side source and raw-input proof. Verify the deployed build rather than assuming development safeguards are live.