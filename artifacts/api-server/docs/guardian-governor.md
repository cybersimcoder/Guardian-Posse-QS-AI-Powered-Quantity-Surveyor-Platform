# Guardian Governor evidence boundary

Governor receipts are project-scoped, sequence-ordered SHA-256 hash chains.
Each receipt stores the canonical JSON preimage fields and predecessor hash;
the evidence endpoint exports all first-class entities and the chain head.
`pnpm verify:guardian-governor-offline <export.json>` verifies this chain
without a database or network (0 valid, 1 mismatch, 2 malformed).

This is self-contained hash-chain verification only. It is not an independent
signature, nonrepudiation proof, certification, or external anchoring system.
Without an external head anchor, removal of the newest tail cannot be detected.

Execution has a deliberate v1 crash boundary: the proposal is durably marked
`executing` before the deterministic adapter runs outside the transaction. A
process crash at that point may leave an executing row; recovery may safely
mark stale executing work `failed` because the shipped adapters are deterministic
validation adapters and have no external side effects. Successful and failed
finalization always writes its Governor receipt in the same transaction.

An hourly-safe (one-minute cadence) recovery pass reclaims `executing` rows
older than 15 minutes under the same project lock, marks them `failed`, and
writes an atomic `execution.recovery` receipt. Database failures are isolated
and do not prevent unrelated schedulers or products from starting.